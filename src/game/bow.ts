/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon Joust — WP-02 Warbow Auto-Targeting Little Sand Arrows System
 *
 * Replaces the old Chain Hook weapon with a nimble mounted Warbow that
 * automatically tracks the nearest enemy (Enemy Dragon or active Wingman
 * Monster) and looses rapid little physical sand arrows into WorkbookSandMatrix.
 */

import { hex } from 'pixelfx';
import { MaterialSlotId } from './types';
import { wrapDeltaX } from './customJoustPixelFx';
import {
  CELL_OWNER_PLAYER,
  materialSlotToGearCellMat,
  WorkbookSandMatrix,
} from '../simulation/WorkbookSandMatrix';

export type BowTargetKind = 'NONE' | 'ENEMY_DRAGON' | 'MONSTER';

export interface SandArrowProjectile {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  age: number;
  maxAge: number;
  targetKind: BowTargetKind;
  targetId: string | null;
}

export interface BowState {
  arrows: SandArrowProjectile[];
  cooldown: number;
  manualCooldown: number;
  aimAngle: number;
  drawPulse: number;
  nextArrowId: number;
}

export const BOW_AUTO_RANGE = 430;
export const BOW_AUTO_COOLDOWN = 1.15;
export const BOW_MANUAL_COOLDOWN = 0.78;
export const BOW_ARROW_SPEED = 520;
export const BOW_ARROW_GRAVITY = 285;
export const BOW_ARROW_AIR_DRAG = 0.55;
export const BOW_WIND_ACCEL_MULT = 28;
export const BOW_ARROW_MAX_AGE = 1.45;
export const BOW_HOMING_TURN_RATE = 0;
export const BOW_MAX_ACTIVE_ARROWS = 4;

export function createBowState(): BowState {
  return {
    arrows: [],
    cooldown: 0.65,
    manualCooldown: 0,
    aimAngle: 0,
    drawPulse: 0,
    nextArrowId: 1,
  };
}

export function resetBowState(bow: BowState): void {
  bow.arrows.length = 0;
  bow.cooldown = 0.65;
  bow.manualCooldown = 0;
  bow.drawPulse = 0;
}

export interface BowEnemyDragonRef {
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  hp: number;
  radius: number;
}

export interface BowMonsterRef {
  id: string;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  hp: number;
  isStunnedEgg: boolean;
}

export interface BowStepEvents {
  firedArrow?: { x: number; y: number; angle: number };
  struckEnemyDragonCount: number;
  enemyImpacts: { x: number; y: number }[];
  struckMonsterIds: string[];
  terrainImpacts: { x: number; y: number }[];
}

export interface BowTargetCandidate {
  kind: BowTargetKind;
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dist: number;
}

/**
 * Finds the nearest valid active enemy (Enemy Dragon or non-stunned Monster) within `maxRange`.
 */
export function findNearestBowTarget(params: {
  originX: number;
  originY: number;
  arenaW: number;
  maxRange: number;
  enemyDragon: BowEnemyDragonRef | null;
  monsters: readonly BowMonsterRef[];
  disableHorizontalWrap?: boolean;
}): BowTargetCandidate | null {
  const {
    originX,
    originY,
    arenaW,
    maxRange,
    enemyDragon,
    monsters,
    disableHorizontalWrap = false,
  } = params;

  let best: BowTargetCandidate | null = null;

  if (enemyDragon && enemyDragon.hp > 0) {
    const dx = disableHorizontalWrap
      ? enemyDragon.x - originX
      : wrapDeltaX(originX, enemyDragon.x, arenaW);
    const dy = enemyDragon.y - originY;
    const dist = Math.hypot(dx, dy);
    if (dist <= maxRange + enemyDragon.radius) {
      best = {
        kind: 'ENEMY_DRAGON',
        id: 'ENEMY_DRAGON',
        x: enemyDragon.x,
        y: enemyDragon.y,
        vx: enemyDragon.vx ?? 0,
        vy: enemyDragon.vy ?? 0,
        dist,
      };
    }
  }

  for (let i = 0; i < monsters.length; i++) {
    const m = monsters[i];
    if (m.isStunnedEgg || m.hp <= 0) continue;
    const dx = disableHorizontalWrap
      ? m.x - originX
      : wrapDeltaX(originX, m.x, arenaW);
    const dy = m.y - originY;
    const dist = Math.hypot(dx, dy);
    if (dist <= maxRange + 18 && (!best || dist < best.dist)) {
      best = {
        kind: 'MONSTER',
        id: m.id,
        x: m.x,
        y: m.y,
        vx: m.vx ?? 0,
        vy: m.vy ?? 0,
        dist,
      };
    }
  }

  return best;
}

/**
 * Steps the WP-02 Warbow auto-aiming & ballistic little sand arrow simulation.
 * Arrows are light, unguided projectiles once loosed — strongly affected by
 * gravity, aerodynamic drag, biome crosswinds, and thermal updrafts.
 */
export function stepBow(params: {
  bow: BowState;
  dt: number;
  anchorX: number;
  anchorY: number;
  facing: 1 | -1;
  arenaW: number;
  arenaH: number;
  enemyDragon: BowEnemyDragonRef | null;
  monsters: readonly BowMonsterRef[];
  autoFireEnabled?: boolean;
  manualTrigger?: boolean;
  pointerX?: number;
  pointerY?: number;
  disableHorizontalWrap?: boolean;
  /** Ambient arena crosswind velocity (from WorkbookSandMatrix.windVx) */
  windVx?: number;
  /** Optional sampler for local wind plumes / thermal updrafts (px/s² acceleration) */
  localWindAtArena?: (arenaX: number, arenaY: number) => { vx: number; vy: number };
  isSolidTerrainAtArena?: (arenaX: number, arenaY: number) => boolean;
}): BowStepEvents {
  const {
    bow,
    dt,
    anchorX,
    anchorY,
    facing,
    arenaW,
    arenaH,
    enemyDragon,
    monsters,
    autoFireEnabled = true,
    manualTrigger = false,
    pointerX,
    pointerY,
    disableHorizontalWrap = false,
    windVx = 0,
    localWindAtArena,
    isSolidTerrainAtArena,
  } = params;

  const events: BowStepEvents = {
    struckEnemyDragonCount: 0,
    enemyImpacts: [],
    struckMonsterIds: [],
    terrainImpacts: [],
  };

  bow.cooldown = Math.max(0, bow.cooldown - dt);
  bow.manualCooldown = Math.max(0, bow.manualCooldown - dt);
  bow.drawPulse = Math.max(0, bow.drawPulse - dt * 3.8);

  const nearest = findNearestBowTarget({
    originX: anchorX,
    originY: anchorY,
    arenaW,
    maxRange: BOW_AUTO_RANGE,
    enemyDragon,
    monsters,
    disableHorizontalWrap,
  });

  if (nearest) {
    // Modest short-range lead and partial gravity loft (intentionally does NOT compensate
    // for crosswind or long-range drop so arrows arc and drift realistically)
    const flightEst = Math.min(0.45, nearest.dist / BOW_ARROW_SPEED);
    const dx =
      (disableHorizontalWrap
        ? nearest.x - anchorX
        : wrapDeltaX(anchorX, nearest.x, arenaW)) +
      nearest.vx * flightEst * 0.35;
    const partialGravityLoft = Math.min(24, 0.22 * BOW_ARROW_GRAVITY * flightEst * flightEst);
    const dy = nearest.y - anchorY + nearest.vy * flightEst * 0.35 - partialGravityLoft;
    bow.aimAngle = Math.atan2(dy, dx);
  } else {
    bow.aimAngle = facing === 1 ? 0 : Math.PI;
  }

  const canAutoFire = autoFireEnabled && Boolean(nearest) && bow.cooldown <= 0;
  const canManualFire = manualTrigger && bow.manualCooldown <= 0;

  if ((canAutoFire || canManualFire) && bow.arrows.length < BOW_MAX_ACTIVE_ARROWS) {
    let fireAngle = bow.aimAngle;
    let lockedKind: BowTargetKind = nearest ? nearest.kind : 'NONE';
    let lockedId: string | null = nearest ? nearest.id : null;

    // If the user explicitly clicked in the arena with no closer target, aim toward pointer
    if (
      canManualFire &&
      !nearest &&
      pointerX !== undefined &&
      pointerY !== undefined
    ) {
      const pdx = disableHorizontalWrap
        ? pointerX - anchorX
        : wrapDeltaX(anchorX, pointerX, arenaW);
      const pdy = pointerY - anchorY;
      if (pdx * pdx + pdy * pdy > 9) {
        fireAngle = Math.atan2(pdy, pdx);
        bow.aimAngle = fireAngle;
      }
    } else if (canManualFire && !nearest) {
      const wideTarget = findNearestBowTarget({
        originX: anchorX,
        originY: anchorY,
        arenaW,
        maxRange: BOW_AUTO_RANGE * 1.25,
        enemyDragon,
        monsters,
        disableHorizontalWrap,
      });
      if (wideTarget) {
        const dx = disableHorizontalWrap
          ? wideTarget.x - anchorX
          : wrapDeltaX(anchorX, wideTarget.x, arenaW);
        const dy = wideTarget.y - anchorY;
        fireAngle = Math.atan2(dy, dx);
        bow.aimAngle = fireAngle;
        lockedKind = wideTarget.kind;
        lockedId = wideTarget.id;
      }
    }

    const spawnX = anchorX + Math.cos(fireAngle) * 14;
    const spawnY = anchorY + Math.sin(fireAngle) * 14;

    bow.arrows.push({
      id: bow.nextArrowId++,
      x: disableHorizontalWrap
        ? spawnX
        : ((spawnX % arenaW) + arenaW) % arenaW,
      y: spawnY,
      vx: Math.cos(fireAngle) * BOW_ARROW_SPEED,
      vy: Math.sin(fireAngle) * BOW_ARROW_SPEED,
      angle: fireAngle,
      age: 0,
      maxAge: BOW_ARROW_MAX_AGE,
      targetKind: lockedKind,
      targetId: lockedId,
    });

    bow.cooldown = BOW_AUTO_COOLDOWN;
    bow.manualCooldown = BOW_MANUAL_COOLDOWN;
    bow.drawPulse = 1.0;
    events.firedArrow = { x: spawnX, y: spawnY, angle: fireAngle };
  }

  // Advance every active little sand arrow under true ballistic gravity, drag & wind
  const dragFactor = Math.max(0.2, 1 - BOW_ARROW_AIR_DRAG * dt);
  for (let i = bow.arrows.length - 1; i >= 0; i--) {
    const arrow = bow.arrows[i];
    arrow.age += dt;
    if (arrow.age >= arrow.maxAge) {
      bow.arrows.splice(i, 1);
      continue;
    }

    // Aerodynamic drag slows arrows over distance, amplifying gravity drop & wind drift
    arrow.vx *= dragFactor;
    arrow.vy *= dragFactor;

    // Strong gravitational arc & ambient biome crosswind susceptibility
    arrow.vy += BOW_ARROW_GRAVITY * dt;
    if (windVx !== 0) {
      arrow.vx += windVx * BOW_WIND_ACCEL_MULT * dt;
    }
    if (localWindAtArena) {
      const localWind = localWindAtArena(arrow.x, arrow.y);
      arrow.vx += localWind.vx * dt;
      arrow.vy += localWind.vy * dt;
    }

    arrow.x += arrow.vx * dt;
    arrow.y += arrow.vy * dt;
    if (!disableHorizontalWrap) {
      arrow.x = ((arrow.x % arenaW) + arenaW) % arenaW;
    } else if (arrow.x < -20 || arrow.x > arenaW + 20) {
      bow.arrows.splice(i, 1);
      continue;
    }
    arrow.angle = Math.atan2(arrow.vy, arrow.vx);

    // Check hit against Enemy Dragon
    if (enemyDragon && enemyDragon.hp > 0) {
      const dx = disableHorizontalWrap
        ? enemyDragon.x - arrow.x
        : wrapDeltaX(arrow.x, enemyDragon.x, arenaW);
      const dy = enemyDragon.y - arrow.y;
      if (Math.hypot(dx, dy) <= enemyDragon.radius + 10) {
        events.struckEnemyDragonCount += 1;
        events.enemyImpacts.push({ x: arrow.x, y: arrow.y });
        bow.arrows.splice(i, 1);
        continue;
      }
    }

    // Check hit against active Wingman Monsters
    let hitMonster = false;
    for (let mIdx = 0; mIdx < monsters.length; mIdx++) {
      const m = monsters[mIdx];
      if (m.isStunnedEgg || m.hp <= 0) continue;
      const dx = disableHorizontalWrap
        ? m.x - arrow.x
        : wrapDeltaX(arrow.x, m.x, arenaW);
      const dy = m.y - arrow.y;
      if (Math.hypot(dx, dy) <= 22) {
        events.struckMonsterIds.push(m.id);
        hitMonster = true;
        break;
      }
    }
    if (hitMonster) {
      bow.arrows.splice(i, 1);
      continue;
    }

    // Check arena bounds or solid sand terrain impact
    if (
      arrow.y < 10 ||
      arrow.y > arenaH - 36 ||
      (isSolidTerrainAtArena && isSolidTerrainAtArena(arrow.x, arrow.y))
    ) {
      events.terrainImpacts.push({ x: arrow.x, y: arrow.y });
      bow.arrows.splice(i, 1);
    }
  }

  return events;
}

/**
 * Stamps all airborne WP-02 Warbow little sand arrows directly into WorkbookSandMatrix.
 * Each arrow is a miniature pixel-art projectile: metallic arrowhead, timber shaft,
 * and bright sand-spark fletching tail.
 */
export function stampBowArrowsToSandMatrix(params: {
  sandMatrix: WorkbookSandMatrix;
  bow: BowState;
  weaponMaterial: MaterialSlotId;
  owner?: number;
}): number {
  const {
    sandMatrix,
    bow,
    weaponMaterial,
    owner = CELL_OWNER_PLAYER,
  } = params;

  if (bow.arrows.length === 0) return 0;

  const gearMat = materialSlotToGearCellMat(weaponMaterial);
  const tipCol =
    weaponMaterial === 'MAT-01'
      ? hex('#f0b06e') >>> 0
      : weaponMaterial === 'MAT-03'
      ? hex('#fef08a') >>> 0
      : weaponMaterial === 'MAT-04'
      ? hex('#ffffff') >>> 0
      : hex('#e2e8f0') >>> 0;
  const shaftCol = hex('#b45309') >>> 0;
  const fletchCol = hex('#38bdf8') >>> 0;
  const sparkCol = hex('#fde047') >>> 0;

  const gridW = sandMatrix.width;
  let stamped = 0;

  // Compact little sand arrow pixels along local +X axis (tip at +2, fletching at -2)
  const arrowPixels: [number, number, number][] = [
    [2, 0, tipCol],
    [1, 0, tipCol],
    [1, -1, sparkCol],
    [1, 1, sparkCol],
    [0, 0, shaftCol],
    [-1, 0, shaftCol],
    [-2, 0, fletchCol],
    [-2, -1, fletchCol],
    [-2, 1, fletchCol],
  ];

  for (let i = 0; i < bow.arrows.length; i++) {
    const arrow = bow.arrows[i];
    const cx = Math.round(arrow.x / 4);
    const cy = Math.round(arrow.y / 4);
    const ca = Math.cos(arrow.angle);
    const sa = Math.sin(arrow.angle);

    for (let p = 0; p < arrowPixels.length; p++) {
      const [lx, ly, col] = arrowPixels[p];
      const rx = Math.round(lx * ca - ly * sa);
      const ry = Math.round(lx * sa + ly * ca);
      const gx = (((cx + rx) % gridW) + gridW) % gridW;
      const gy = cy + ry;
      sandMatrix.stampSpritePixel(gx, gy, gearMat, col, owner);
      stamped++;
    }
  }

  return stamped;
}
