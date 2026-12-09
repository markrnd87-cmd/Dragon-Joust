/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon-Joust V2 Engine — Aerial Flap-and-Glide & Height-Superiority Joust Kinematics
 *
 * Implements:
 * - Discrete upward wing-flap impulse, gravity, air drag, and sustained wing-glide lift
 * - Toroidal horizontal screen wrapping (`x = (x + 300) % 300`) in `WRAP_ARENA`
 * - Height-based joust lancing collision resolution (`resolveJoustLanceCollision`):
 *   * `|actorA.y - actorB.y| <= 2`: Equal-height lance clang -> elastic horizontal rebound
 *     (`vx = -vx * 1.1`) + 6 spark particles (`CellMat.Fire`/`CellMat.Lightning`) spawned in Layer 1
 *   * `actorA.y < actorB.y - 2`: `actorA` has the higher lance -> `actorA` wins the joust
 * - Automatic ledge landing hot-swap to `'GROUNDED'` when descending gently onto solid terrain
 */

import { CellMat } from '../../simulation/WorkbookSandMatrix';
import { MATERIAL_REGISTRY, MoveArchetype } from '../core/MaterialRegistry';
import { SandWorld } from '../core/SandWorld';
import { KinematicActor, KinematicsInput } from './KinematicsController';

export interface FlapGlideTuning {
  gravity: number;
  flapImpulse: number;
  maxFallSpeed: number;
  glideFallSpeed: number;
  maxRiseSpeed: number;
  horizontalAccel: number;
  airDrag: number;
  maxHorizontalSpeed: number;
  maxSafeLandingSpeed: number;
}

export const DEFAULT_FLAP_GLIDE_TUNING: FlapGlideTuning = {
  gravity: 0.14,
  flapImpulse: 2.35,
  maxFallSpeed: 3.4,
  glideFallSpeed: 0.65,
  maxRiseSpeed: -3.2,
  horizontalAccel: 0.24,
  airDrag: 0.96,
  maxHorizontalSpeed: 3.2,
  maxSafeLandingSpeed: 2.2,
};

export interface JoustCollisionResult {
  collided: boolean;
  outcome: 'NONE' | 'CLANG_REBOUND' | 'HIGHER_LANCE_WIN';
  winnerId: number | null;
  loserId: number | null;
  sparksSpawned: number;
}

/**
 * Checks whether cell `(logicalX, y)` provides solid ledge support (`STATIC` or dense `POWDER`).
 */
export function isSolidLedgeCell(world: SandWorld, logicalX: number, y: number): boolean {
  if (y >= world.memHeight) return true;
  if (y < 0) return false;
  const mat = world.getCell(logicalX, y);
  if (mat === CellMat.Empty) return false;
  const def = MATERIAL_REGISTRY[mat];
  return (
    def.archetype === MoveArchetype.STATIC ||
    (def.archetype === MoveArchetype.POWDER && def.density >= 40)
  );
}

/**
 * Advances a `'FLAP_GLIDE'` actor by 1 frame and checks for automatic ledge landing hot-swap.
 */
export function stepFlapGlideActor(
  world: SandWorld,
  actor: KinematicActor,
  input: KinematicsInput,
  tuning: FlapGlideTuning = DEFAULT_FLAP_GLIDE_TUNING
): void {
  // 1. Horizontal thrust & facing
  if (input.moveX !== 0) {
    actor.facing = input.moveX > 0 ? 1 : -1;
    actor.vx += input.moveX * tuning.horizontalAccel;
  }
  actor.vx *= tuning.airDrag;
  if (Math.abs(actor.vx) > tuning.maxHorizontalSpeed) {
    actor.vx = Math.sign(actor.vx) * tuning.maxHorizontalSpeed;
  }

  // 2. Vertical flap impulse, gravity & glide cap
  if (input.flapPressed) {
    actor.vy = Math.max(tuning.maxRiseSpeed, actor.vy - tuning.flapImpulse);
  } else {
    actor.vy = Math.min(tuning.maxFallSpeed, actor.vy + tuning.gravity);
  }

  actor.isGliding = Boolean(input.glideHeld && actor.vy > 0);
  if (actor.isGliding) {
    actor.vy = Math.min(actor.vy, tuning.glideFallSpeed);
  }

  // 3. Integrate coordinates with toroidal horizontal wrap in WRAP_ARENA
  const spanX = world.scrollMode === 'WRAP_ARENA' ? world.viewWidth : world.memWidth;
  actor.x = (((actor.x + actor.vx) % spanX) + spanX) % spanX;
  actor.y = Math.max(2, Math.min(world.memHeight - 2, actor.y + actor.vy));
  actor.airborneTicks++;

  // 4. Automatic ledge landing hot-swap to `'GROUNDED'` when descending gently onto solid terrain
  if (
    actor.canLandOnLedges &&
    !input.flapPressed &&
    actor.vy >= 0 &&
    actor.vy <= tuning.maxSafeLandingSpeed
  ) {
    const halfH = Math.floor(actor.height / 2);
    const footY = Math.floor(actor.y) + halfH + 1;
    const leftFootX = Math.floor(actor.x) - Math.max(1, Math.floor(actor.width / 4));
    const rightFootX = Math.floor(actor.x) + Math.max(1, Math.floor(actor.width / 4));

    if (
      isSolidLedgeCell(world, leftFootX, footY) &&
      isSolidLedgeCell(world, rightFootX, footY) &&
      !isSolidLedgeCell(world, Math.floor(actor.x), Math.floor(actor.y))
    ) {
      actor.mode = 'GROUNDED';
      actor.vy = 0;
      actor.airborneTicks = 0;
      actor.isGliding = false;
    }
  }
}

/**
 * Resolves a classic *Dragon Joust* height-superiority lance collision between two actors:
 * - If `|actorA.y - actorB.y| <= 2`: Equal-height clang! Elastic horizontal rebound (`vx = -vx * 1.1`)
 *   and spawns 6 spark particles (`CellMat.Fire` / `CellMat.Lightning`) in Layer 1 at the midpoint.
 * - If `actorA.y < actorB.y - 2`: `actorA` is higher (`y` is smaller) -> `actorA` wins the joust.
 * - If `actorB.y < actorA.y - 2`: `actorB` is higher -> `actorB` wins the joust.
 */
export function resolveJoustLanceCollision(
  world: SandWorld,
  actorA: KinematicActor,
  actorB: KinematicActor
): JoustCollisionResult {
  const spanX = world.scrollMode === 'WRAP_ARENA' ? world.viewWidth : world.memWidth;
  let dx = Math.abs(actorA.x - actorB.x);
  if (world.scrollMode === 'WRAP_ARENA' && dx > spanX / 2) {
    dx = spanX - dx;
  }
  const dy = Math.abs(actorA.y - actorB.y);
  const hitRadiusX = (actorA.width + actorB.width) * 0.5 + 2;
  const hitRadiusY = (actorA.height + actorB.height) * 0.5 + 2;

  if (dx > hitRadiusX || dy > hitRadiusY) {
    return {
      collided: false,
      outcome: 'NONE',
      winnerId: null,
      loserId: null,
      sparksSpawned: 0,
    };
  }

  const midX = Math.floor((actorA.x + actorB.x) * 0.5);
  const midY = Math.floor((actorA.y + actorB.y) * 0.5);

  if (Math.abs(actorA.y - actorB.y) <= 2) {
    // Equal-height clang: elastic horizontal rebound + 6 Layer-1 spark particles
    const speedA = Math.max(1.2, Math.abs(actorA.vx));
    const speedB = Math.max(1.2, Math.abs(actorB.vx));
    const dirA = actorA.x <= actorB.x ? -1 : 1;
    actorA.vx = dirA * speedA * 1.1;
    actorB.vx = -dirA * speedB * 1.1;

    const sparkOffsets: [number, number][] = [
      [-1, -1],
      [1, -1],
      [-2, 0],
      [2, 0],
      [-1, 1],
      [1, 1],
    ];
    let sparksSpawned = 0;
    for (let i = 0; i < sparkOffsets.length; i++) {
      const sx = midX + sparkOffsets[i][0];
      const sy = Math.max(0, Math.min(world.memHeight - 1, midY + sparkOffsets[i][1]));
      const sparkMat = i % 2 === 0 ? CellMat.Fire : CellMat.Lightning;
      world.setCell(
        sx,
        sy,
        sparkMat,
        0,
        12,
        undefined,
        sparkOffsets[i][0] * 1.4,
        sparkOffsets[i][1] * 1.2 - 0.8
      );
      sparksSpawned++;
    }

    return {
      collided: true,
      outcome: 'CLANG_REBOUND',
      winnerId: null,
      loserId: null,
      sparksSpawned,
    };
  }

  // Higher lance (smaller Y coordinate) wins!
  const aIsHigher = actorA.y < actorB.y - 2;
  const winner = aIsHigher ? actorA : actorB;
  const loser = aIsHigher ? actorB : actorA;

  // Give winner an upward bounce and push loser downward
  winner.vy = Math.min(winner.vy, -1.6);
  loser.vy = Math.max(loser.vy, 1.8);

  let sparksSpawned = 0;
  for (let i = 0; i < 4; i++) {
    const sx = midX + (i - 1);
    const sy = Math.max(0, Math.min(world.memHeight - 1, midY));
    world.setCell(sx, sy, CellMat.Fire, 0, 10, undefined, (i - 1.5) * 1.1, -1.2);
    sparksSpawned++;
  }

  return {
    collided: true,
    outcome: 'HIGHER_LANCE_WIN',
    winnerId: winner.id,
    loserId: loser.id,
    sparksSpawned,
  };
}
