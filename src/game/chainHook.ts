/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon Joust — Active WP-02 Chain-Harpoon / Chain Hook System
 *
 * Complete 4-state screen-wrap-aware grapple physics:
 *   IDLE -> EXTENDING -> LATCHED / RETRACTING -> IDLE
 *
 * Capabilities:
 * - Fires an aimed metallic harpoon hook from the rider's hand (auto-assisted toward
 *   targets in front on [C]/[K] press, or directly aimed when clicking the arena).
 * - Latches onto Enemy Dragons for mass-weighted reel-in & poise-breaking tugs
 *   (tapping Hook again while latched executes a Hard Yank burst!).
 * - Hooks Wingman Monsters (stunning/reeling active foes, or reeling Stunned Eggs straight in).
 * - Hooks Arena Pickups (Floating Crowns, Gems, Sheep, Roast Lamb, Invulnerable Metals, Bones)
 *   and reels them rapidly straight to the player dragon for instant capture!
 * - Stamps physical metallic chain links (GearBronze/Silver/Gold/DragonBone) & a barbed
 *   3-prong harpoon head directly into WorkbookSandMatrix.
 */

import { hex } from 'pixelfx';
import { MaterialSlotId } from './types';
import { wrapDeltaX } from './customJoustPixelFx';
import {
  CELL_OWNER_PLAYER,
  materialSlotToGearCellMat,
  WorkbookSandMatrix,
} from '../simulation/WorkbookSandMatrix';

export type ChainHookPhase = 'IDLE' | 'EXTENDING' | 'LATCHED' | 'RETRACTING';
export type ChainHookTargetKind = 'NONE' | 'ENEMY_DRAGON' | 'MONSTER' | 'PICKUP';

export interface ChainHookState {
  phase: ChainHookPhase;
  tipX: number;
  tipY: number;
  vx: number;
  vy: number;
  aimAngle: number;
  targetKind: ChainHookTargetKind;
  targetId: string | null;
  latchTimer: number;
  cooldown: number;
  yankCooldown: number;
  traveled: number;
}

export const CHAIN_HOOK_SPEED = 780;
export const CHAIN_HOOK_RETRACT_SPEED = 900;
export const CHAIN_HOOK_MAX_RANGE = 355;
export const CHAIN_HOOK_BREAK_DIST = 470;
export const CHAIN_HOOK_LATCH_DURATION = 2.4;
export const CHAIN_HOOK_COOLDOWN = 0.55;

export function createChainHookState(): ChainHookState {
  return {
    phase: 'IDLE',
    tipX: 0,
    tipY: 0,
    vx: 0,
    vy: 0,
    aimAngle: 0,
    targetKind: 'NONE',
    targetId: null,
    latchTimer: 0,
    cooldown: 0,
    yankCooldown: 0,
    traveled: 0,
  };
}

export function resetChainHookState(hook: ChainHookState): void {
  hook.phase = 'IDLE';
  hook.vx = 0;
  hook.vy = 0;
  hook.targetKind = 'NONE';
  hook.targetId = null;
  hook.latchTimer = 0;
  hook.traveled = 0;
}

export interface ChainHookAimCandidate {
  x: number;
  y: number;
  priority: number; // Higher = preferred (Enemy Dragon > Monster > Crown > Pickup)
}

/**
 * Computes the launch angle for the Chain Hook:
 * - If pointer coordinates are supplied (canvas click), aims directly toward pointer (wrap-aware).
 * - Otherwise picks the highest-priority target inside the forward ±60° cone within 390px,
 *   falling back to straight ahead along `facing`.
 */
export function computeChainHookAimAngle(params: {
  anchorX: number;
  anchorY: number;
  facing: 1 | -1;
  arenaW: number;
  pointerX?: number;
  pointerY?: number;
  candidates: readonly ChainHookAimCandidate[];
}): number {
  const { anchorX, anchorY, facing, arenaW, pointerX, pointerY, candidates } = params;

  if (pointerX !== undefined && pointerY !== undefined) {
    const dx = wrapDeltaX(anchorX, pointerX, arenaW);
    const dy = pointerY - anchorY;
    if (dx * dx + dy * dy > 16) {
      return Math.atan2(dy, dx);
    }
  }

  const baseAngle = facing === 1 ? 0 : Math.PI;
  let bestScore = -Infinity;
  let bestAngle = baseAngle;

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    const dx = wrapDeltaX(anchorX, c.x, arenaW);
    const dy = c.y - anchorY;
    const dist = Math.hypot(dx, dy);
    if (dist < 18 || dist > 395) continue;

    const ang = Math.atan2(dy, dx);
    let diff = ang - baseAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    if (Math.abs(diff) <= 1.05) {
      const score = c.priority * 200 - dist * 0.45 - Math.abs(diff) * 60;
      if (score > bestScore) {
        bestScore = score;
        bestAngle = ang;
      }
    }
  }

  return bestAngle;
}

export type ChainHookLaunchResult = 'FIRED' | 'HARD_YANK' | 'BUSY';

/**
 * Fires the Chain Hook from the rider's hand if IDLE, or triggers a Hard Yank burst if LATCHED.
 */
export function triggerChainHookAction(
  hook: ChainHookState,
  anchorX: number,
  anchorY: number,
  aimAngle: number
): ChainHookLaunchResult {
  if (hook.phase === 'LATCHED' && hook.yankCooldown <= 0) {
    hook.yankCooldown = 0.45;
    return 'HARD_YANK';
  }
  if (hook.phase !== 'IDLE' || hook.cooldown > 0) {
    return 'BUSY';
  }

  hook.phase = 'EXTENDING';
  hook.tipX = anchorX + Math.cos(aimAngle) * 18;
  hook.tipY = anchorY + Math.sin(aimAngle) * 18;
  hook.vx = Math.cos(aimAngle) * CHAIN_HOOK_SPEED;
  hook.vy = Math.sin(aimAngle) * CHAIN_HOOK_SPEED;
  hook.aimAngle = aimAngle;
  hook.targetKind = 'NONE';
  hook.targetId = null;
  hook.latchTimer = 0;
  hook.traveled = 18;
  return 'FIRED';
}

export interface ChainHookStepEvents {
  latchedEnemyDragon?: boolean;
  latchedMonsterId?: string;
  hookedPickupId?: string;
  reeledPickupId?: string;
  reeledMonsterId?: string;
  hitTerrain?: boolean;
  snapped?: boolean;
}

export interface ChainHookEnemyRef {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  mass: number;
  radius: number;
}

export interface ChainHookMonsterRef {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  isStunnedEgg: boolean;
}

export interface ChainHookPickupRef {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  armedNova?: boolean;
}

/**
 * Steps the 4-state Chain Hook simulation with screen-wrap-safe vector math,
 * mass-weighted tether reeling, pickup/egg retrieval, and solid-terrain clinks.
 */
export function stepChainHook(params: {
  hook: ChainHookState;
  dt: number;
  anchorX: number;
  anchorY: number;
  playerVx: number;
  playerVy: number;
  playerMass: number;
  arenaW: number;
  arenaH: number;
  enemyDragon: ChainHookEnemyRef | null;
  monsters: readonly ChainHookMonsterRef[];
  pickups: readonly ChainHookPickupRef[];
  isSolidTerrainAtArena: (arenaX: number, arenaY: number) => boolean;
}): {
  playerDvX: number;
  playerDvY: number;
  enemyDvX: number;
  enemyDvY: number;
  events: ChainHookStepEvents;
} {
  const {
    hook,
    dt,
    anchorX,
    anchorY,
    playerMass,
    arenaW,
    arenaH,
    enemyDragon,
    monsters,
    pickups,
    isSolidTerrainAtArena,
  } = params;

  hook.cooldown = Math.max(0, hook.cooldown - dt);
  hook.yankCooldown = Math.max(0, hook.yankCooldown - dt);

  let playerDvX = 0;
  let playerDvY = 0;
  let enemyDvX = 0;
  let enemyDvY = 0;
  const events: ChainHookStepEvents = {};

  if (hook.phase === 'IDLE') {
    return { playerDvX, playerDvY, enemyDvX, enemyDvY, events };
  }

  if (hook.phase === 'EXTENDING') {
    const stepDist = Math.hypot(hook.vx * dt, hook.vy * dt);
    hook.tipX = (((hook.tipX + hook.vx * dt) % arenaW) + arenaW) % arenaW;
    hook.tipY += hook.vy * dt;
    hook.traveled += stepDist;

    // 1. Check Enemy Dragon collision
    if (enemyDragon && enemyDragon.hp > 0) {
      const dx = wrapDeltaX(hook.tipX, enemyDragon.x, arenaW);
      const dy = enemyDragon.y - hook.tipY;
      if (Math.hypot(dx, dy) <= enemyDragon.radius + 14) {
        hook.phase = 'LATCHED';
        hook.targetKind = 'ENEMY_DRAGON';
        hook.targetId = 'ENEMY_DRAGON';
        hook.latchTimer = CHAIN_HOOK_LATCH_DURATION;
        hook.tipX = enemyDragon.x;
        hook.tipY = enemyDragon.y;
        events.latchedEnemyDragon = true;
        return { playerDvX, playerDvY, enemyDvX, enemyDvY, events };
      }
    }

    // 2. Check Monster / Stunned Egg collision
    for (let i = 0; i < monsters.length; i++) {
      const m = monsters[i];
      if (!m.isStunnedEgg && m.hp <= 0) continue;
      const dx = wrapDeltaX(hook.tipX, m.x, arenaW);
      const dy = m.y - hook.tipY;
      if (Math.hypot(dx, dy) <= 30) {
        hook.targetKind = 'MONSTER';
        hook.targetId = m.id;
        hook.tipX = m.x;
        hook.tipY = m.y;
        if (m.isStunnedEgg) {
          // Reel stunned egg directly into the dragon's mouth!
          hook.phase = 'RETRACTING';
        } else {
          hook.phase = 'LATCHED';
          hook.latchTimer = 1.4;
        }
        events.latchedMonsterId = m.id;
        return { playerDvX, playerDvY, enemyDvX, enemyDvY, events };
      }
    }

    // 3. Check Arena Pickups (Crowns, Gems, Sheep, Roast Lamb, Invulnerable Metals, Bones)
    for (let i = 0; i < pickups.length; i++) {
      const pk = pickups[i];
      if (pk.armedNova) continue;
      const dx = wrapDeltaX(hook.tipX, pk.x, arenaW);
      const dy = pk.y - hook.tipY;
      if (Math.hypot(dx, dy) <= 30) {
        hook.phase = 'RETRACTING';
        hook.targetKind = 'PICKUP';
        hook.targetId = pk.id;
        hook.tipX = pk.x;
        hook.tipY = pk.y;
        events.hookedPickupId = pk.id;
        return { playerDvX, playerDvY, enemyDvX, enemyDvY, events };
      }
    }

    // 4. Solid terrain hit or max range -> retract cleanly
    if (
      hook.tipY < 16 ||
      hook.tipY > arenaH - 36 ||
      isSolidTerrainAtArena(hook.tipX, hook.tipY)
    ) {
      hook.phase = 'RETRACTING';
      events.hitTerrain = true;
    } else if (hook.traveled >= CHAIN_HOOK_MAX_RANGE) {
      hook.phase = 'RETRACTING';
    }
    return { playerDvX, playerDvY, enemyDvX, enemyDvY, events };
  }

  if (hook.phase === 'LATCHED') {
    hook.latchTimer -= dt;
    if (hook.latchTimer <= 0) {
      hook.phase = 'RETRACTING';
      hook.targetKind = 'NONE';
      hook.targetId = null;
      return { playerDvX, playerDvY, enemyDvX, enemyDvY, events };
    }

    if (hook.targetKind === 'ENEMY_DRAGON') {
      if (!enemyDragon || enemyDragon.hp <= 0) {
        hook.phase = 'RETRACTING';
        hook.targetKind = 'NONE';
        hook.targetId = null;
        return { playerDvX, playerDvY, enemyDvX, enemyDvY, events };
      }
      hook.tipX = enemyDragon.x;
      hook.tipY = enemyDragon.y;
      const dx = wrapDeltaX(anchorX, enemyDragon.x, arenaW);
      const dy = enemyDragon.y - anchorY;
      const dist = Math.hypot(dx, dy);

      if (dist > CHAIN_HOOK_BREAK_DIST) {
        hook.phase = 'RETRACTING';
        hook.targetKind = 'NONE';
        hook.targetId = null;
        events.snapped = true;
        return { playerDvX, playerDvY, enemyDvX, enemyDvY, events };
      }

      if (dist > 64) {
        const nx = dx / dist;
        const ny = dy / dist;
        const totalMass = Math.max(1, playerMass + enemyDragon.mass);
        const enemyShare = playerMass / totalMass;
        const playerShare = enemyDragon.mass / totalMass;
        const tension = Math.min(540, 290 + (dist - 64) * 1.1);

        // Pull enemy toward player and player gently toward heavier enemy!
        enemyDvX = -nx * tension * Math.max(0.45, enemyShare) * dt;
        enemyDvY = -ny * tension * Math.max(0.45, enemyShare) * dt;
        playerDvX = nx * tension * playerShare * 0.55 * dt;
        playerDvY = ny * tension * playerShare * 0.55 * dt;
      }
      return { playerDvX, playerDvY, enemyDvX, enemyDvY, events };
    }

    if (hook.targetKind === 'MONSTER') {
      const mon = monsters.find((m) => m.id === hook.targetId);
      if (!mon || (!mon.isStunnedEgg && mon.hp <= 0)) {
        hook.phase = 'RETRACTING';
        hook.targetKind = 'NONE';
        hook.targetId = null;
        return { playerDvX, playerDvY, enemyDvX, enemyDvY, events };
      }
      if (mon.isStunnedEgg) {
        // Egg stunned while tethered -> reel it right in!
        hook.phase = 'RETRACTING';
        return { playerDvX, playerDvY, enemyDvX, enemyDvY, events };
      }
      hook.tipX = mon.x;
      hook.tipY = mon.y;
      const dx = wrapDeltaX(anchorX, mon.x, arenaW);
      const dy = mon.y - anchorY;
      const dist = Math.hypot(dx, dy);
      if (dist > CHAIN_HOOK_BREAK_DIST) {
        hook.phase = 'RETRACTING';
        hook.targetKind = 'NONE';
        hook.targetId = null;
        events.snapped = true;
      } else if (dist > 54) {
        mon.vx += (-dx / dist) * 460 * dt;
        mon.vy += (-dy / dist) * 460 * dt;
      }
      return { playerDvX, playerDvY, enemyDvX, enemyDvY, events };
    }
  }

  // RETRACTING
  const dxToAnchor = wrapDeltaX(hook.tipX, anchorX, arenaW);
  const dyToAnchor = anchorY - hook.tipY;
  const distToAnchor = Math.hypot(dxToAnchor, dyToAnchor);

  if (distToAnchor <= 38) {
    if (hook.targetKind === 'PICKUP' && hook.targetId) {
      events.reeledPickupId = hook.targetId;
    } else if (hook.targetKind === 'MONSTER' && hook.targetId) {
      events.reeledMonsterId = hook.targetId;
    }
    resetChainHookState(hook);
    hook.cooldown = CHAIN_HOOK_COOLDOWN;
    return { playerDvX, playerDvY, enemyDvX, enemyDvY, events };
  }

  const step = Math.min(distToAnchor, CHAIN_HOOK_RETRACT_SPEED * dt);
  hook.tipX =
    (((hook.tipX + (dxToAnchor / distToAnchor) * step) % arenaW) + arenaW) %
    arenaW;
  hook.tipY += (dyToAnchor / distToAnchor) * step;

  // Carry hooked Pickup or Stunned Monster smoothly along with the retracting hook tip!
  if (hook.targetKind === 'PICKUP' && hook.targetId) {
    const pk = pickups.find((p) => p.id === hook.targetId);
    if (pk) {
      pk.x = hook.tipX;
      pk.y = hook.tipY;
      pk.vx = 0;
      pk.vy = 0;
    } else {
      hook.targetKind = 'NONE';
      hook.targetId = null;
    }
  } else if (hook.targetKind === 'MONSTER' && hook.targetId) {
    const mon = monsters.find((m) => m.id === hook.targetId);
    if (mon && mon.isStunnedEgg) {
      mon.x = hook.tipX;
      mon.y = hook.tipY;
      mon.vx = 0;
      mon.vy = 0;
    } else {
      hook.targetKind = 'NONE';
      hook.targetId = null;
    }
  }

  return { playerDvX, playerDvY, enemyDvX, enemyDvY, events };
}

/**
 * Stamps physical metallic chain links & a 3-prong barbed harpoon hook head directly
 * into WorkbookSandMatrix (wrap-safe, metallurgy-tinted by weaponMaterial).
 */
export function stampChainHookToSandMatrix(params: {
  sandMatrix: WorkbookSandMatrix;
  hook: ChainHookState;
  anchorX: number;
  anchorY: number;
  weaponMaterial: MaterialSlotId;
  arenaW: number;
  animTime: number;
}): number {
  const { sandMatrix, hook, anchorX, anchorY, weaponMaterial, arenaW, animTime } =
    params;
  if (hook.phase === 'IDLE') return 0;

  const gearMat = materialSlotToGearCellMat(weaponMaterial);
  const linkLight =
    weaponMaterial === 'MAT-01'
      ? hex('#f0b06e') >>> 0
      : weaponMaterial === 'MAT-03'
      ? hex('#fef08a') >>> 0
      : weaponMaterial === 'MAT-04'
      ? hex('#f5f5f4') >>> 0
      : hex('#f1f5f9') >>> 0;
  const linkDark =
    weaponMaterial === 'MAT-01'
      ? hex('#7c3a14') >>> 0
      : weaponMaterial === 'MAT-03'
      ? hex('#a16207') >>> 0
      : weaponMaterial === 'MAT-04'
      ? hex('#a8a29e') >>> 0
      : hex('#64748b') >>> 0;
  const tipBright = hex('#ffffff') >>> 0;

  const dx = wrapDeltaX(anchorX, hook.tipX, arenaW);
  const dy = hook.tipY - anchorY;
  const dist = Math.max(8, Math.hypot(dx, dy));
  const steps = Math.max(6, Math.min(72, Math.round(dist / 5.5)));

  // Slack sag when extending/retracting, taut vibrating line when latched!
  const sagMag =
    hook.phase === 'LATCHED'
      ? Math.sin(animTime * 42) * 2.5
      : Math.min(14, dist * 0.055);

  let stamped = 0;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const sag = Math.sin(t * Math.PI) * sagMag;
    const wx = (((anchorX + dx * t) % arenaW) + arenaW) % arenaW;
    const wy = anchorY + dy * t + sag;
    const gx = Math.round(wx / 4);
    const gy = Math.round(wy / 4);
    const col = i % 2 === 0 ? linkLight : linkDark;
    sandMatrix.stampSpritePixel(gx, gy, gearMat, col, CELL_OWNER_PLAYER);
    stamped++;
    // Alternating double-wide oval chain link thickness
    if (i % 3 === 0) {
      sandMatrix.stampSpritePixel(gx, gy + 1, gearMat, linkDark, CELL_OWNER_PLAYER);
      stamped++;
    }
  }

  // Stamp barbed 3-prong harpoon hook head at tip
  const ang = Math.atan2(dy, dx);
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  const tipGx = Math.round(hook.tipX / 4);
  const tipGy = Math.round(hook.tipY / 4);
  const barbOffsets: [number, number, number][] = [
    [0, 0, tipBright],
    [1, 0, tipBright],
    [2, 0, tipBright],
    [-1, 0, linkLight],
    [0, -1, linkLight],
    [0, 1, linkLight],
    [-1, -2, linkDark],
    [-1, 2, linkDark],
  ];
  for (const [lx, ly, col] of barbOffsets) {
    const rx = Math.round(lx * ca - ly * sa);
    const ry = Math.round(lx * sa + ly * ca);
    sandMatrix.stampSpritePixel(
      tipGx + rx,
      tipGy + ry,
      gearMat,
      col,
      CELL_OWNER_PLAYER
    );
    stamped++;
  }

  return stamped;
}
