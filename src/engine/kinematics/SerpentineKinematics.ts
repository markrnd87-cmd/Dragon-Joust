/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon-Joust V2 Engine — 360° Articulated Serpentine Spine Kinematics (Snake.io / Noble Dragons)
 *
 * Implements:
 * - Fixed-arc-length spine solver (`SerpentineHistory`) walking backward along `pathHistory`
 *   so each body segment `k` sits at exact Euclidean arc-length `k * segmentSpacing`
 * - Layer-2 tail-to-head segment stamping into `world.entityMask`
 * - Snake.io Sand Eating (`eatCollectibleSandUnderHead`): consumes collectible Layer-1 materials
 *   (`RoastLamb`, `CinderAsh`, `InvulnMetal`, `Bone`, `Ember`) and increments `actor.growthPoints`
 * - Tail Bisection (`bisectSerpentineTail`): severs the serpent at segment `k` and calls
 *   `bakeEntityToWorldSand()` so segments `k..tail` crumble into physical Layer-1 falling sand!
 */

import { CellMat } from '../../simulation/WorkbookSandMatrix';
import { pickMaterialAbgrColor } from '../core/MaterialRegistry';
import { SandWorld } from '../core/SandWorld';
import { EntityManager } from '../entities/EntityManager';
import {
  buildDiscSpritePixels,
  stampEntityPixelMask,
} from '../entities/SpriteMaskStamp';
import { KinematicActor, KinematicsInput } from './KinematicsController';

export interface SerpentineSegmentPose {
  x: number;
  y: number;
  angleRad: number;
}

export interface SerpentineHistory {
  pathHistory: Array<{ x: number; y: number }>;
  maxHistoryLength: number;
  segmentCount: number;
  segmentSpacing: number;
  segmentRadius: number;
  headingRad: number;
  turnRateRad: number;
  speed: number;
  segmentPositions: SerpentineSegmentPose[];
}

const COLLECTIBLE_SERPENT_MATERIALS = new Set<number>([
  CellMat.RoastLamb,
  CellMat.CinderAsh,
  CellMat.InvulnMetal,
  CellMat.BoneShrapnel,
  CellMat.BoneToken,
  CellMat.MoltenSlag,
  CellMat.GemCrystal,
]);

export function createSerpentineHistory(
  startX: number,
  startY: number,
  segmentCount = 10,
  segmentSpacing = 5.0,
  segmentRadius = 3
): SerpentineHistory {
  const pathHistory: Array<{ x: number; y: number }> = [];
  const totalPoints = Math.max(64, Math.ceil(segmentCount * segmentSpacing) + 16);
  for (let i = 0; i < totalPoints; i++) {
    pathHistory.push({ x: startX - i * 1.0, y: startY });
  }
  const history: SerpentineHistory = {
    pathHistory,
    maxHistoryLength: 256,
    segmentCount,
    segmentSpacing,
    segmentRadius,
    headingRad: 0,
    turnRateRad: 0.14,
    speed: 1.8,
    segmentPositions: [],
  };
  solveSerpentineSpine(history);
  return history;
}

/**
 * Walks backward along `serp.pathHistory` accumulating Euclidean chord length so each segment
 * `k` (`0 .. segmentCount - 1`) is positioned at exact arc-length `k * segmentSpacing`.
 */
export function solveSerpentineSpine(serp: SerpentineHistory): SerpentineSegmentPose[] {
  const poses: SerpentineSegmentPose[] = [];
  const pts = serp.pathHistory;
  if (pts.length === 0) return poses;

  poses.push({
    x: pts[0].x,
    y: pts[0].y,
    angleRad: serp.headingRad,
  });

  let historyIdx = 0;
  let accumulatedArc = 0;

  for (let k = 1; k < serp.segmentCount; k++) {
    const targetArc = k * serp.segmentSpacing;

    while (historyIdx < pts.length - 1) {
      const p0 = pts[historyIdx];
      const p1 = pts[historyIdx + 1];
      const segLen = Math.hypot(p1.x - p0.x, p1.y - p0.y);

      if (accumulatedArc + segLen >= targetArc && segLen > 0.0001) {
        const t = (targetArc - accumulatedArc) / segLen;
        const sx = p0.x + (p1.x - p0.x) * t;
        const sy = p0.y + (p1.y - p0.y) * t;
        const angleRad = Math.atan2(p0.y - p1.y, p0.x - p1.x);
        poses.push({ x: sx, y: sy, angleRad });
        break;
      }

      accumulatedArc += segLen;
      historyIdx++;
    }

    if (poses.length <= k) {
      const tailPt = pts[pts.length - 1];
      poses.push({
        x: tailPt.x,
        y: tailPt.y,
        angleRad: serp.headingRad,
      });
    }
  }

  serp.segmentPositions = poses;
  return poses;
}

/**
 * Consumes collectible Layer-1 materials under the serpent's head (`radius + 1`),
 * increments `actor.growthPoints`, and grows `segmentCount` every 6 eaten pixels.
 */
export function eatCollectibleSandUnderHead(
  world: SandWorld,
  actor: KinematicActor,
  eatRadius = 4
): number {
  let eatenCount = 0;
  const r = Math.max(1, Math.round(eatRadius));
  const rSq = r * r;
  const headX = Math.floor(actor.x);
  const headY = Math.floor(actor.y);

  for (let dy = -r; dy <= r; dy++) {
    const ly = headY + dy;
    if (ly < 0 || ly >= world.memHeight) continue;
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > rSq) continue;
      const lx = headX + dx;
      const mat = world.getCell(lx, ly);
      if (COLLECTIBLE_SERPENT_MATERIALS.has(mat)) {
        world.setCell(lx, ly, CellMat.Empty);
        actor.growthPoints++;
        eatenCount++;
      }
    }
  }

  if (actor.serpentine && eatenCount > 0) {
    const bonusSegments = Math.floor(actor.growthPoints / 6);
    actor.serpentine.segmentCount = Math.min(28, Math.max(actor.serpentine.segmentCount, 8 + bonusSegments));
  }

  return eatenCount;
}

/**
 * Stamps all serpentine body segments from tail (`segmentCount - 1`) to head (`0`) into Layer 2.
 */
export function stampSerpentineToLayer2(
  world: SandWorld,
  actor: KinematicActor
): number {
  const serp = actor.serpentine;
  if (!serp) return 0;

  let totalSplashes = 0;
  const discPixels = buildDiscSpritePixels(
    serp.segmentRadius,
    actor.abgrColor,
    actor.bodyMaterial
  );

  for (let k = serp.segmentPositions.length - 1; k >= 0; k--) {
    const seg = serp.segmentPositions[k];
    const res = stampEntityPixelMask(world, {
      entityId: actor.id,
      logicalX: seg.x,
      y: seg.y,
      vx: actor.vx,
      vy: actor.vy,
      bodyMaterial: actor.bodyMaterial,
      abgrColor: actor.abgrColor,
      pixels: discPixels,
    });
    totalSplashes += res.splashCount;
  }

  return totalSplashes;
}

/**
 * Advances a `'SERPENTINE'` Noble Dragon actor by 1 tick:
 * - Smoothly steers `headingRad` toward `input.targetAngleRad` or `(input.moveX, input.moveY)`
 * - Prepends the new head position to `pathHistory` and solves fixed-arc-length segment poses
 * - Eats collectible sand under the head (`eatCollectibleSandUnderHead`)
 * - Stamps the articulated body from tail to head into Layer 2 (`world.entityMask`)
 */
export function stepSerpentineActor(
  world: SandWorld,
  actor: KinematicActor,
  input: KinematicsInput
): void {
  if (!actor.serpentine) {
    actor.serpentine = createSerpentineHistory(actor.x, actor.y, 10, 5.0, 3);
  }
  const serp = actor.serpentine;

  // 1. Steer heading angle with turn-rate cap
  if (input.targetAngleRad !== undefined) {
    let diff = input.targetAngleRad - serp.headingRad;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const clampedTurn = Math.max(-serp.turnRateRad, Math.min(serp.turnRateRad, diff));
    serp.headingRad += clampedTurn;
  } else if (input.moveX !== 0 || input.moveY !== 0) {
    const desiredAngle = Math.atan2(input.moveY, input.moveX);
    let diff = desiredAngle - serp.headingRad;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const clampedTurn = Math.max(-serp.turnRateRad, Math.min(serp.turnRateRad, diff));
    serp.headingRad += clampedTurn;
  }

  // 2. Advance head along heading vector
  actor.vx = Math.cos(serp.headingRad) * serp.speed;
  actor.vy = Math.sin(serp.headingRad) * serp.speed;
  actor.x += actor.vx;
  actor.y = Math.max(4, Math.min(world.memHeight - 5, actor.y + actor.vy));

  // Prepend head to pathHistory before wrapping so chord lengths stay continuous
  serp.pathHistory.unshift({ x: actor.x, y: actor.y });
  if (serp.pathHistory.length > serp.maxHistoryLength) {
    serp.pathHistory.pop();
  }

  // 3. Solve fixed-arc-length spine positions
  solveSerpentineSpine(serp);

  // 4. Consume collectible sand pixels under head
  eatCollectibleSandUnderHead(world, actor, serp.segmentRadius + 1);

  // 5. Stamp tail-to-head into Layer 2
  stampSerpentineToLayer2(world, actor);
}

/**
 * Tail Bisection (`bisectSerpentineTail`):
 * When an enemy lance or hazard cuts through segment `severSegmentIndex` (`1 <= k < segmentCount`),
 * all segments from `severSegmentIndex` down to the tail are severed and baked directly into
 * Layer 1 (`world.material`) as physical falling sand (`corpseMaterial`) via `bakeEntityToWorldSand`,
 * while the living serpent continues flying with `segmentCount = severSegmentIndex`.
 */
export function bisectSerpentineTail(
  world: SandWorld,
  actor: KinematicActor,
  severSegmentIndex: number,
  entityManager?: EntityManager
): number {
  const serp = actor.serpentine;
  if (
    !serp ||
    severSegmentIndex <= 0 ||
    severSegmentIndex >= serp.segmentPositions.length
  ) {
    return 0;
  }

  const discPixels = buildDiscSpritePixels(
    serp.segmentRadius,
    actor.abgrColor,
    actor.corpseMaterial
  );
  const severedCells: Array<{
    logicalX: number;
    y: number;
    mat: number;
    abgrColor: number;
    vx: number;
    vy: number;
  }> = [];

  for (let k = severSegmentIndex; k < serp.segmentPositions.length; k++) {
    const seg = serp.segmentPositions[k];
    for (let p = 0; p < discPixels.length; p++) {
      const px = discPixels[p];
      severedCells.push({
        logicalX: Math.round(seg.x) + px.dx,
        y: Math.round(seg.y) + px.dy,
        mat: actor.corpseMaterial,
        abgrColor: pickMaterialAbgrColor(actor.corpseMaterial, k + p),
        vx: actor.vx * 0.4 + (world.nextRandFloat() - 0.5) * 2.2,
        vy: -0.8 + (world.nextRandFloat() - 0.5) * 1.5,
      });
    }
  }

  // Truncate living serpent spine at `severSegmentIndex`
  serp.segmentCount = severSegmentIndex;
  serp.segmentPositions.length = severSegmentIndex;

  if (entityManager) {
    return entityManager.bakeEntityToWorldSand(world, actor.id, severedCells);
  }

  // Fallback direct Layer-1 bake if no EntityManager instance was passed
  let baked = 0;
  for (let i = 0; i < severedCells.length; i++) {
    const c = severedCells[i];
    world.setCell(
      c.logicalX,
      c.y,
      c.mat,
      0,
      undefined,
      c.abgrColor,
      c.vx,
      c.vy
    );
    baked++;
  }
  return baked;
}
