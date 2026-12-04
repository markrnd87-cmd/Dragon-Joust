/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon Joust — WP-03 Warhammer 360° Spin & Auto-Targeting Returning Projectile System
 *
 * Complete 4-state screen-wrap-aware weapon state machine:
 *   IDLE -> SPINNING_360 -> THROWN -> RETURNING -> IDLE
 *
 * Mechanics:
 * 1. Auto-Target Detection: While IDLE in the knight's hand, automatically detects the first
 *    enemy (Enemy Dragon or active Wingman Monster) that comes within short range
 *    (`WARHAMMER_AUTO_RANGE = 235` arena px), or triggers on manual weapon command.
 * 2. 360° Wind-Up Spin (`SPINNING_360`): The knight spins the Warhammer a full 360 degrees
 *    (`0 -> 2π` radians over `0.34s`) around their hand with a sweeping metallic arc.
 * 3. Homing Throw (`THROWN`): Upon completing the 360° spin, the hammer leaves the knight's
 *    hand as a high-velocity spinning projectile that auto-targets the locked enemy.
 * 4. Boomerang Return (`RETURNING`): After striking the target (or reaching short-range apex),
 *    the spinning hammer curves back through the air straight into the knight's hand.
 */

import { hex } from 'pixelfx';
import { MaterialSlotId } from './types';
import { wrapDeltaX } from './customJoustPixelFx';
import {
  CELL_OWNER_PLAYER,
  materialSlotToGearCellMat,
  WorkbookSandMatrix,
} from '../simulation/WorkbookSandMatrix';

export type WarhammerPhase = 'IDLE' | 'SPINNING_360' | 'THROWN' | 'RETURNING';
export type WarhammerTargetKind = 'NONE' | 'ENEMY_DRAGON' | 'MONSTER';

export interface WarhammerState {
  phase: WarhammerPhase;
  spinTimer: number;
  spinAngle: number;
  spinProgress: number; // 0.0 -> 1.0 during SPINNING_360
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingAtLaunch: 1 | -1;
  targetKind: WarhammerTargetKind;
  targetId: string | null;
  traveled: number;
  cooldown: number;
  hitIds: Set<string>;
}

export const WARHAMMER_AUTO_RANGE = 235;
export const WARHAMMER_SPIN_DURATION = 0.34;
export const WARHAMMER_SPIN_RADIUS = 26;
export const WARHAMMER_THROW_SPEED = 660;
export const WARHAMMER_RETURN_SPEED = 760;
export const WARHAMMER_MAX_THROW_RANGE = 275;
export const WARHAMMER_COOLDOWN = 0.85;
export const WARHAMMER_HOMING_TURN_RATE = 10.5;

export function createWarhammerState(): WarhammerState {
  return {
    phase: 'IDLE',
    spinTimer: 0,
    spinAngle: 0,
    spinProgress: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facingAtLaunch: 1,
    targetKind: 'NONE',
    targetId: null,
    traveled: 0,
    cooldown: 0,
    hitIds: new Set<string>(),
  };
}

export function resetWarhammerState(hammer: WarhammerState): void {
  hammer.phase = 'IDLE';
  hammer.spinTimer = 0;
  hammer.spinAngle = 0;
  hammer.spinProgress = 0;
  hammer.vx = 0;
  hammer.vy = 0;
  hammer.targetKind = 'NONE';
  hammer.targetId = null;
  hammer.traveled = 0;
  hammer.hitIds.clear();
}

export interface WarhammerEnemyDragonRef {
  x: number;
  y: number;
  hp: number;
  radius: number;
}

export interface WarhammerMonsterRef {
  id: string;
  x: number;
  y: number;
  hp: number;
  isStunnedEgg: boolean;
}

export interface WarhammerStepEvents {
  startedSpin360?: boolean;
  launchedProjectile?: boolean;
  struckEnemyDragon?: boolean;
  struckMonsterIds: string[];
  hitTerrain?: boolean;
  returnedToHand?: boolean;
}

interface TargetCandidate {
  kind: WarhammerTargetKind;
  id: string;
  x: number;
  y: number;
  dist: number;
}

/**
 * Finds the first/closest valid enemy within `maxRange` (wrap-aware).
 */
export function findNearestWarhammerTarget(params: {
  originX: number;
  originY: number;
  arenaW: number;
  maxRange: number;
  enemyDragon: WarhammerEnemyDragonRef | null;
  monsters: readonly WarhammerMonsterRef[];
}): TargetCandidate | null {
  const { originX, originY, arenaW, maxRange, enemyDragon, monsters } = params;
  let best: TargetCandidate | null = null;

  if (enemyDragon && enemyDragon.hp > 0) {
    const dx = wrapDeltaX(originX, enemyDragon.x, arenaW);
    const dy = enemyDragon.y - originY;
    const dist = Math.hypot(dx, dy);
    if (dist <= maxRange + enemyDragon.radius) {
      best = {
        kind: 'ENEMY_DRAGON',
        id: 'ENEMY_DRAGON',
        x: enemyDragon.x,
        y: enemyDragon.y,
        dist,
      };
    }
  }

  for (let i = 0; i < monsters.length; i++) {
    const m = monsters[i];
    if (m.isStunnedEgg || m.hp <= 0) continue;
    const dx = wrapDeltaX(originX, m.x, arenaW);
    const dy = m.y - originY;
    const dist = Math.hypot(dx, dy);
    if (dist <= maxRange + 18 && (!best || dist < best.dist)) {
      best = {
        kind: 'MONSTER',
        id: m.id,
        x: m.x,
        y: m.y,
        dist,
      };
    }
  }

  return best;
}

function resolveLockedTargetCoords(
  hammer: WarhammerState,
  enemyDragon: WarhammerEnemyDragonRef | null,
  monsters: readonly WarhammerMonsterRef[]
): { x: number; y: number } | null {
  if (hammer.targetKind === 'ENEMY_DRAGON' && enemyDragon && enemyDragon.hp > 0) {
    return { x: enemyDragon.x, y: enemyDragon.y };
  }
  if (hammer.targetKind === 'MONSTER' && hammer.targetId) {
    const m = monsters.find((mon) => mon.id === hammer.targetId);
    if (m && !m.isStunnedEgg && m.hp > 0) {
      return { x: m.x, y: m.y };
    }
  }
  return null;
}

/**
 * Steps the WP-03 Warhammer 360-degree spin & auto-targeting returning projectile simulation.
 */
export function stepWarhammer(params: {
  hammer: WarhammerState;
  dt: number;
  anchorX: number;
  anchorY: number;
  facing: 1 | -1;
  arenaW: number;
  arenaH: number;
  enemyDragon: WarhammerEnemyDragonRef | null;
  monsters: readonly WarhammerMonsterRef[];
  manualTrigger?: boolean;
  isSolidTerrainAtArena?: (arenaX: number, arenaY: number) => boolean;
}): WarhammerStepEvents {
  const {
    hammer,
    dt,
    anchorX,
    anchorY,
    facing,
    arenaW,
    arenaH,
    enemyDragon,
    monsters,
    manualTrigger = false,
    isSolidTerrainAtArena,
  } = params;

  const events: WarhammerStepEvents = {
    struckMonsterIds: [],
  };

  hammer.cooldown = Math.max(0, hammer.cooldown - dt);

  // 1. IDLE: Auto-trigger when any enemy enters short range (or on manual trigger)
  if (hammer.phase === 'IDLE') {
    hammer.x = anchorX;
    hammer.y = anchorY;
    if (hammer.cooldown > 0) {
      return events;
    }

    const nearTarget = findNearestWarhammerTarget({
      originX: anchorX,
      originY: anchorY,
      arenaW,
      maxRange: WARHAMMER_AUTO_RANGE,
      enemyDragon,
      monsters,
    });

    if (nearTarget || manualTrigger) {
      const target =
        nearTarget ??
        findNearestWarhammerTarget({
          originX: anchorX,
          originY: anchorY,
          arenaW,
          maxRange: WARHAMMER_MAX_THROW_RANGE + 55,
          enemyDragon,
          monsters,
        });

      hammer.phase = 'SPINNING_360';
      hammer.spinTimer = 0;
      hammer.spinProgress = 0;
      hammer.spinAngle = 0;
      hammer.facingAtLaunch = facing;
      hammer.targetKind = target ? target.kind : 'NONE';
      hammer.targetId = target ? target.id : null;
      hammer.traveled = 0;
      hammer.hitIds.clear();
      hammer.x = anchorX + facing * WARHAMMER_SPIN_RADIUS;
      hammer.y = anchorY;
      events.startedSpin360 = true;
    }
    return events;
  }

  // 2. SPINNING_360: Knight spins the Warhammer a full 360 degrees (0 -> 2π) around their hand
  if (hammer.phase === 'SPINNING_360') {
    hammer.spinTimer += dt;
    hammer.spinProgress = Math.min(1, hammer.spinTimer / WARHAMMER_SPIN_DURATION);
    // Full 360-degree rotation (2 * Math.PI radians)
    hammer.spinAngle = hammer.spinProgress * Math.PI * 2 * hammer.facingAtLaunch;
    hammer.x =
      (((anchorX + Math.cos(hammer.spinAngle) * WARHAMMER_SPIN_RADIUS) % arenaW) +
        arenaW) %
      arenaW;
    hammer.y = anchorY + Math.sin(hammer.spinAngle) * WARHAMMER_SPIN_RADIUS;

    // Close-quarters spin hitbox: if an enemy touches the 360° spinning hammer head, strike it!
    if (
      enemyDragon &&
      enemyDragon.hp > 0 &&
      !hammer.hitIds.has('SPIN_ENEMY_DRAGON')
    ) {
      const dx = wrapDeltaX(hammer.x, enemyDragon.x, arenaW);
      const dy = enemyDragon.y - hammer.y;
      if (Math.hypot(dx, dy) <= enemyDragon.radius + 16) {
        hammer.hitIds.add('SPIN_ENEMY_DRAGON');
        events.struckEnemyDragon = true;
      }
    }
    for (let i = 0; i < monsters.length; i++) {
      const m = monsters[i];
      if (m.isStunnedEgg || m.hp <= 0 || hammer.hitIds.has(`SPIN_${m.id}`)) continue;
      const dx = wrapDeltaX(hammer.x, m.x, arenaW);
      const dy = m.y - hammer.y;
      if (Math.hypot(dx, dy) <= 26) {
        hammer.hitIds.add(`SPIN_${m.id}`);
        events.struckMonsterIds.push(m.id);
      }
    }

    // Completed 360-degree spin -> release as an auto-targeting returning projectile!
    if (hammer.spinProgress >= 1) {
      let targetCoords = resolveLockedTargetCoords(hammer, enemyDragon, monsters);
      if (!targetCoords) {
        const fallback = findNearestWarhammerTarget({
          originX: anchorX,
          originY: anchorY,
          arenaW,
          maxRange: WARHAMMER_MAX_THROW_RANGE + 55,
          enemyDragon,
          monsters,
        });
        if (fallback) {
          hammer.targetKind = fallback.kind;
          hammer.targetId = fallback.id;
          targetCoords = { x: fallback.x, y: fallback.y };
        }
      }

      let launchAngle = facing === 1 ? 0 : Math.PI;
      if (targetCoords) {
        const dx = wrapDeltaX(anchorX, targetCoords.x, arenaW);
        const dy = targetCoords.y - anchorY;
        if (dx * dx + dy * dy > 4) {
          launchAngle = Math.atan2(dy, dx);
        }
      }

      hammer.phase = 'THROWN';
      hammer.x = anchorX + Math.cos(launchAngle) * 18;
      hammer.y = anchorY + Math.sin(launchAngle) * 18;
      hammer.vx = Math.cos(launchAngle) * WARHAMMER_THROW_SPEED;
      hammer.vy = Math.sin(launchAngle) * WARHAMMER_THROW_SPEED;
      hammer.traveled = 18;
      // Clear spin hit tags so the thrown projectile itself also delivers its primary impact
      hammer.hitIds.clear();
      events.launchedProjectile = true;
    }

    return events;
  }

  // 3. THROWN: Auto-targeting spinning projectile flying toward locked short-range enemy
  if (hammer.phase === 'THROWN') {
    hammer.spinAngle += 24 * dt * hammer.facingAtLaunch;

    // Auto-target homing steering toward locked (or nearest short-range) enemy
    let targetCoords = resolveLockedTargetCoords(hammer, enemyDragon, monsters);
    if (!targetCoords) {
      const reacquired = findNearestWarhammerTarget({
        originX: hammer.x,
        originY: hammer.y,
        arenaW,
        maxRange: WARHAMMER_AUTO_RANGE,
        enemyDragon,
        monsters,
      });
      if (reacquired) {
        hammer.targetKind = reacquired.kind;
        hammer.targetId = reacquired.id;
        targetCoords = { x: reacquired.x, y: reacquired.y };
      }
    }

    if (targetCoords) {
      const dx = wrapDeltaX(hammer.x, targetCoords.x, arenaW);
      const dy = targetCoords.y - hammer.y;
      const desiredAngle = Math.atan2(dy, dx);
      const currentAngle = Math.atan2(hammer.vy, hammer.vx);
      let diff = desiredAngle - currentAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const maxTurn = WARHAMMER_HOMING_TURN_RATE * dt;
      const newAngle =
        currentAngle + Math.max(-maxTurn, Math.min(maxTurn, diff));
      hammer.vx = Math.cos(newAngle) * WARHAMMER_THROW_SPEED;
      hammer.vy = Math.sin(newAngle) * WARHAMMER_THROW_SPEED;
    }

    const stepDist = Math.hypot(hammer.vx * dt, hammer.vy * dt);
    hammer.x = (((hammer.x + hammer.vx * dt) % arenaW) + arenaW) % arenaW;
    hammer.y += hammer.vy * dt;
    hammer.traveled += stepDist;

    // Check collision with Enemy Dragon
    if (
      enemyDragon &&
      enemyDragon.hp > 0 &&
      !hammer.hitIds.has('ENEMY_DRAGON')
    ) {
      const dx = wrapDeltaX(hammer.x, enemyDragon.x, arenaW);
      const dy = enemyDragon.y - hammer.y;
      if (Math.hypot(dx, dy) <= enemyDragon.radius + 18) {
        hammer.hitIds.add('ENEMY_DRAGON');
        events.struckEnemyDragon = true;
        hammer.phase = 'RETURNING';
        return events;
      }
    }

    // Check collision with Wingman Monsters
    for (let i = 0; i < monsters.length; i++) {
      const m = monsters[i];
      if (m.isStunnedEgg || m.hp <= 0 || hammer.hitIds.has(m.id)) continue;
      const dx = wrapDeltaX(hammer.x, m.x, arenaW);
      const dy = m.y - hammer.y;
      if (Math.hypot(dx, dy) <= 28) {
        hammer.hitIds.add(m.id);
        events.struckMonsterIds.push(m.id);
        hammer.phase = 'RETURNING';
        return events;
      }
    }

    // Check terrain bounce or max short-range reach -> curve back to knight's hand!
    if (
      hammer.y < 18 ||
      hammer.y > arenaH - 36 ||
      (isSolidTerrainAtArena && isSolidTerrainAtArena(hammer.x, hammer.y))
    ) {
      hammer.phase = 'RETURNING';
      events.hitTerrain = true;
      return events;
    }

    if (hammer.traveled >= WARHAMMER_MAX_THROW_RANGE) {
      hammer.phase = 'RETURNING';
      return events;
    }

    return events;
  }

  // 4. RETURNING: Curves back through the air straight to the knight's hand
  hammer.spinAngle += 24 * dt * hammer.facingAtLaunch;
  const dxToHand = wrapDeltaX(hammer.x, anchorX, arenaW);
  const dyToHand = anchorY - hammer.y;
  const distToHand = Math.hypot(dxToHand, dyToHand);

  if (distToHand <= 30) {
    resetWarhammerState(hammer);
    hammer.cooldown = WARHAMMER_COOLDOWN;
    hammer.x = anchorX;
    hammer.y = anchorY;
    events.returnedToHand = true;
    return events;
  }

  const returnStep = Math.min(distToHand, WARHAMMER_RETURN_SPEED * dt);
  const nx = dxToHand / distToHand;
  const ny = dyToHand / distToHand;
  hammer.vx = nx * WARHAMMER_RETURN_SPEED;
  hammer.vy = ny * WARHAMMER_RETURN_SPEED;
  hammer.x = (((hammer.x + nx * returnStep) % arenaW) + arenaW) % arenaW;
  hammer.y += ny * returnStep;

  // Can also clip an unhit enemy on the return flight back to the knight's hand
  if (
    enemyDragon &&
    enemyDragon.hp > 0 &&
    !hammer.hitIds.has('ENEMY_DRAGON')
  ) {
    const dx = wrapDeltaX(hammer.x, enemyDragon.x, arenaW);
    const dy = enemyDragon.y - hammer.y;
    if (Math.hypot(dx, dy) <= enemyDragon.radius + 16) {
      hammer.hitIds.add('ENEMY_DRAGON');
      events.struckEnemyDragon = true;
    }
  }

  for (let i = 0; i < monsters.length; i++) {
    const m = monsters[i];
    if (m.isStunnedEgg || m.hp <= 0 || hammer.hitIds.has(m.id)) continue;
    const dx = wrapDeltaX(hammer.x, m.x, arenaW);
    const dy = m.y - hammer.y;
    if (Math.hypot(dx, dy) <= 26) {
      hammer.hitIds.add(m.id);
      events.struckMonsterIds.push(m.id);
    }
  }

  return events;
}

/**
 * Stamps the spinning or airborne returning WP-03 Warhammer directly into WorkbookSandMatrix
 * (wrap-safe, metallurgy-tinted by weaponMaterial).
 */
export function stampWarhammerToSandMatrix(params: {
  sandMatrix: WorkbookSandMatrix;
  hammer: WarhammerState;
  anchorX: number;
  anchorY: number;
  weaponMaterial: MaterialSlotId;
  arenaW: number;
  owner?: number;
}): number {
  const {
    sandMatrix,
    hammer,
    anchorX,
    anchorY,
    weaponMaterial,
    arenaW,
    owner = CELL_OWNER_PLAYER,
  } = params;

  if (hammer.phase === 'IDLE') return 0;

  const gearMat = materialSlotToGearCellMat(weaponMaterial);
  const headBright =
    weaponMaterial === 'MAT-01'
      ? hex('#f0b06e') >>> 0
      : weaponMaterial === 'MAT-03'
      ? hex('#fef08a') >>> 0
      : weaponMaterial === 'MAT-04'
      ? hex('#ffffff') >>> 0
      : hex('#f8fafc') >>> 0;
  const headMid =
    weaponMaterial === 'MAT-01'
      ? hex('#b45309') >>> 0
      : weaponMaterial === 'MAT-03'
      ? hex('#eab308') >>> 0
      : weaponMaterial === 'MAT-04'
      ? hex('#d6d3d1') >>> 0
      : hex('#94a3b8') >>> 0;
  const shaftCol = hex('#78350f') >>> 0;
  const arcCol = hex('#fde047') >>> 0;

  let stamped = 0;
  const gridW = sandMatrix.width;

  // During SPINNING_360, stamp a glowing 360-degree spin arc around the knight's hand
  if (hammer.phase === 'SPINNING_360') {
    const arcRadiusGrid = Math.round(WARHAMMER_SPIN_RADIUS / 4);
    const centerGx = Math.round(anchorX / 4);
    const centerGy = Math.round(anchorY / 4);
    const maxSweptAngle = hammer.spinProgress * Math.PI * 2;
    const arcSamples = 16;
    for (let s = 0; s <= arcSamples; s++) {
      const a = (s / arcSamples) * maxSweptAngle * hammer.facingAtLaunch;
      const ax = (((centerGx + Math.round(Math.cos(a) * arcRadiusGrid)) % gridW) + gridW) % gridW;
      const ay = centerGy + Math.round(Math.sin(a) * arcRadiusGrid);
      sandMatrix.stampSpritePixel(
        ax,
        ay,
        gearMat,
        s >= arcSamples - 3 ? headBright : arcCol,
        owner
      );
      stamped++;
    }
  }

  // Stamp the rotating Warhammer sprite (handle + twin-faced heavy maul head) at (hammer.x, hammer.y)
  const hGx = Math.round(hammer.x / 4);
  const hGy = Math.round(hammer.y / 4);
  const ca = Math.cos(hammer.spinAngle);
  const sa = Math.sin(hammer.spinAngle);

  // Local coordinates: shaft along (-3..+1, 0), heavy warhammer head cross-block at (+1..+3, -2..+2)
  const hammerPixels: [number, number, number][] = [
    [-3, 0, shaftCol],
    [-2, 0, shaftCol],
    [-1, 0, shaftCol],
    [0, 0, headMid],
    [1, 0, headBright],
    [2, 0, headBright],
    [1, -1, headMid],
    [2, -1, headBright],
    [1, -2, headBright],
    [2, -2, headMid],
    [1, 1, headMid],
    [2, 1, headBright],
    [1, 2, headBright],
    [2, 2, headMid],
    [3, 0, headBright],
  ];

  for (const [lx, ly, col] of hammerPixels) {
    const rx = Math.round(lx * ca - ly * sa);
    const ry = Math.round(lx * sa + ly * ca);
    const gx = (((hGx + rx) % gridW) + gridW) % gridW;
    const gy = hGy + ry;
    sandMatrix.stampSpritePixel(gx, gy, gearMat, col, owner);
    stamped++;
  }

  return stamped;
}
