/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon Joust — Hitbox-Locked Custom PixelFX Breath Weapons & Abilities with
 * Live Cellular Falling-Sand Coupling & Combat Damage Evaluation (v3.1)
 *
 * Every custom PixelFxModule in this file:
 * 1. Anchors at exact local (0, 0) (dragon muzzle or rider center) with zero stock-dummy offset.
 * 2. Draws pixel-art visuals + additive light (`frame.color` and `frame.light`) that match the
 *    exact arena combat hitbox of:
 *    - Axis Z Breath Geometries: Z-01 Cone, Z-02 Wrapping Beam, Z-03 Mortar Orb, Z-04 Lingering Cloud
 *    - Axis Y 14 Dragon Elements: Y-C01..Y-P02 (including Y-M04 Tiger Stripe dual-color alternation)
 *    - Axis LH Left-Hand Relics: LH-01 Ward Shield, LH-02 Orbiting Orbs, LH-03 Vertical Staff, LH-04 Javelin
 *    - Axis W Noble Aura Wakes: W-A01 Cloud Mist, W-A02 Sea Water, W-A03 Wind Plume, W-A04 Rime-Ash
 *    - Axis WP Rider Weapons: WP-01 Sky-Lance, WP-02 Warbow, WP-03 Warhammer, WP-04 Broadsword
 * 3. Couples directly with `WorkbookSandMatrix` (`opts.sandMatrix`) during `update(dt, opts)` so
 *    every custom PixelFX animation deposits and reacts with real falling-sand pixels!
 */

import {
  bolt,
  clamp,
  fit,
  flare,
  hex,
  mix,
  PixelFxModule,
  Rng,
  sparkle,
  WHITE,
} from 'pixelfx';
import {
  CELL_OWNER_NEUTRAL,
  CellMat,
  dragonColorToCellMat,
  DragonSandAffinity,
  evaluateDragonSandContact,
  gemElementToCellMat,
  isSolidTerrainMat,
  materialSlotToGearCellMat,
  WorkbookSandMatrix,
} from '../simulation/WorkbookSandMatrix';
import {
  ArmourSlotId,
  ColorSlotId,
  EnvironmentId,
  GemElement,
  HeadSlotId,
  LeftHandFormId,
  MaterialSlotId,
  PropulsionSlotId,
  RiderLoadout,
  WeaponSlotId,
} from './types';

// ============================================================================
// 1. EXACT HITBOX CONSTANTS (SHARED BY PIXELFX PAINTER & COMBAT COLLISION)
// ============================================================================
// Note: 1 PixelFX grid unit = 4 Arena canvas pixels (300x170 <-> 1200x680)

export const BREATH_HITBOX_SPEC = {
  'Z-01': {
    // Horned Head: Tapered Wide-Angle Cone
    gridRange: 44, // 176px in 1200x680 arena
    arenaRange: 176,
    halfAngleRad: 0.34, // ~19.5 deg half-angle (39 deg total cone)
    durationSec: 0.85,
    tickIntervalSec: 0.22,
    baseDamage: 17,
    baseDamagePerTick: 17,
    poiseDamage: 20,
  },
  'Z-02': {
    // Frilled Head: Screen-Wrapping Focused Lance Beam
    gridRange: 135, // 540px in 1200x680 arena (wraps horizontally across 1200px)
    arenaRange: 540,
    maxLengthGrid: 135,
    maxLengthArena: 540,
    gridHalfWidth: 3.5, // 14px half-width in arena
    arenaHalfWidth: 16,
    durationSec: 0.6,
    tickIntervalSec: 0.19,
    baseDamage: 21,
    baseDamagePerTick: 21,
    poiseDamage: 24,
  },
  'Z-03': {
    // Heavy Maw Head: Gravity-Arcing Mortar Orb + Radial Cluster Detonation
    flightSpeedArena: 340,
    launchSpeedArena: 340,
    launchVyArena: -125,
    gravityArena: 390,
    orbRadiusGrid: 3.8,
    orbRadiusArena: 18,
    blastRadiusGrid: 14, // 56px blast radius in 1200x680 arena
    blastRadiusArena: 56,
    durationSec: 1.05,
    tickIntervalSec: 0.24,
    baseDamage: 32,
    baseDamagePerTick: 32,
    poiseDamage: 38,
  },
  'Z-04': {
    // Armored Crest Head: Lingering Elemental Gas Cloud
    forwardOffsetGrid: 20, // 80px ahead of mouth in arena
    forwardOffsetArena: 80,
    rxGrid: 22, // 88px horizontal radius in arena
    ryGrid: 13, // 52px vertical radius in arena
    rxArena: 88,
    ryArena: 52,
    durationSec: 1.9,
    tickIntervalSec: 0.28,
    baseDamage: 13,
    baseDamagePerTick: 13,
    poiseDamage: 15,
  },
} as const;

/**
 * Computes the Z-03 Heavy Maw Mortar launch velocity in arena px/sec for any 360-degree `aimAngle`.
 * Horizontal shots receive a classic upward mortar lob (`-95 * |cos(aimAngle)|`), whereas
 * straight-up (`-PI/2`) and straight-down (`+PI/2`) Noble shots fire cleanly along the head/body flow.
 */
export function computeMortarLaunchVelocity(aimAngle: number): { vx: number; vy: number } {
  const speed = BREATH_HITBOX_SPEC['Z-03'].launchSpeedArena;
  const horizontalBias = Math.abs(Math.cos(aimAngle));
  return {
    vx: Math.cos(aimAngle) * speed,
    vy: Math.sin(aimAngle) * speed - 95 * horizontalBias,
  };
}

export const RELIC_HITBOX_SPEC = {
  'LH-01': {
    // Elemental Ward Shield Arc
    radiusGrid: 13,
    radiusArena: 56,
    halfAngleRad: 1.15,
    durationSec: 1.6,
    contactDamage: 24,
    baseDamage: 24,
    poiseDamage: 38,
  },
  'LH-02': {
    // 3 Orbiting Elemental Satellites
    orbitRxGrid: 13,
    orbitRyGrid: 10,
    orbitRxArena: 52,
    orbitRyArena: 40,
    orbHitRadiusArena: 26,
    angularSpeed: 5.0,
    durationSec: 5.0,
    contactDamage: 16,
    baseDamage: 16,
    poiseDamage: 18,
  },
  'LH-03': {
    // Vertical Elemental Staff Pillar
    forwardOffsetGrid: 36, // 144px ahead of mount
    forwardOffsetArena: 144,
    halfWidthGrid: 7, // 28px half-width in arena
    halfWidthArena: 34,
    durationSec: 0.85,
    tickIntervalSec: 0.22,
    baseDamage: 30,
    poiseDamage: 32,
  },
  'LH-04': {
    // Screen-Wrapping Elemental Javelin Bolt
    speedArena: 580,
    speedArenaPerSec: 580,
    gridRange: 180,
    arenaRange: 720,
    hitRadiusArena: 24,
    durationSec: 1.4,
    baseDamage: 34,
    poiseDamage: 30,
  },
} as const;

// ============================================================================
// 2. ELEMENTAL DAMAGE & STATUS RULES (WORKBOOK SECTION 1.1 & 3.4)
// ============================================================================

export type CombatStatusKind =
  | 'BURN'
  | 'CHILL'
  | 'STUN'
  | 'SUPER_STUN'
  | 'CORRODE'
  | 'DRAIN_FOCUS'
  | 'SILVER_BANE';

export function colorSlotToStatusKind(colorId: ColorSlotId): CombatStatusKind {
  switch (colorId) {
    case 'Y-C01':
    case 'Y-M03':
    case 'Y-M04':
      return 'BURN';
    case 'Y-C02':
      return 'CHILL';
    case 'Y-C03':
      return 'STUN';
    case 'Y-C04':
      return 'CORRODE';
    case 'Y-R01':
    case 'Y-P01':
      return 'SILVER_BANE';
    case 'Y-R02':
    case 'Y-M01':
    case 'Y-P02':
      return 'DRAIN_FOCUS';
    case 'Y-R03':
    case 'Y-M02':
      return 'STUN';
    case 'Y-R04':
      return 'CHILL';
    default:
      return 'BURN';
  }
}

export function gemElementToStatusKind(element: GemElement | string): CombatStatusKind {
  switch (element) {
    case 'Fire':
      return 'BURN';
    case 'Frost':
      return 'CHILL';
    case 'Lightning':
      return 'STUN';
    case 'Venom':
      return 'CORRODE';
    case 'Holy':
      return 'SILVER_BANE';
    case 'Dark':
    case 'Bone':
      return 'DRAIN_FOCUS';
    case 'Arcane':
    case 'Void':
      return 'STUN';
    case 'Ghost':
      return 'CHILL';
    default:
      return 'BURN';
  }
}

/**
 * Calculates Workbook v3.1 elemental breath/ability combat damage, including:
 * - Color-Specific Dragon Sand Affinities (IMMUNE 0x to own color/breath, RESIST 0.35x,
 *   WEAK 1.55x vs counter-elements & Planar/Rare oppositions such as Cobalt vs Fire,
 *   Crimson vs Frost, Metal vs Lightning/Venom, Holy vs Dark/Ghost/Skeleton/Demon)
 * - Metallurgy Interactions (MAT-03 Gold 1.35x super-conductive Lightning damage & SUPER_STUN;
 *   MAT-04 Dragon Bone 0.75x insulated/acid-resistant reduction)
 * - Armour A-04 Runic Mantle (absorbs 30% of elemental breath damage into +12 Rider Focus)
 */
export function calculateElementalCombatDamage(params: {
  baseDamage: number;
  attackerLevel?: number;
  attackerColor?: ColorSlotId;
  attackColor?: ColorSlotId;
  attackerElement?: GemElement | string;
  attackElement?: GemElement | string;
  defenderColor: ColorSlotId;
  defenderSecondaryColor?: ColorSlotId;
  defenderLoadout?: RiderLoadout | null;
  defenderArmour?: ArmourSlotId | null;
  defenderArmourMaterial?: MaterialSlotId | null;
  defenderHelmetMaterial?: MaterialSlotId | null;
}): {
  finalDamage: number;
  poiseDamage: number;
  focusGainDefender: number;
  focusDeltaDefender: number;
  statusApplied: CombatStatusKind | undefined;
  isCritOpposition: boolean;
  isSuperEffective: boolean;
  isImmune: boolean;
  isResisted: boolean;
  affinity: DragonSandAffinity;
  incomingMat: CellMat;
} {
  const {
    baseDamage,
    attackerLevel = 1,
    defenderColor,
    defenderSecondaryColor,
    defenderLoadout,
  } = params;

  const attackerColor = params.attackerColor ?? params.attackColor;
  const attackerElement = params.attackerElement ?? params.attackElement;
  const defenderArmour = params.defenderArmour ?? defenderLoadout?.armour ?? null;
  const defenderArmourMaterial =
    params.defenderArmourMaterial ?? defenderLoadout?.armourMaterial ?? null;
  const defenderHelmetMaterial =
    params.defenderHelmetMaterial ?? defenderLoadout?.helmetMaterial ?? null;

  const incomingMat: CellMat = attackerColor
    ? dragonColorToCellMat(attackerColor)
    : attackerElement
    ? gemElementToCellMat(attackerElement)
    : CellMat.Fire;

  // 1. Evaluate Color-Specific Dragon Sand Immunity / Resistance / Weakness
  const sandEval = evaluateDragonSandContact(
    incomingMat,
    defenderColor,
    defenderSecondaryColor
  );

  if (sandEval.isImmune) {
    return {
      finalDamage: 0,
      poiseDamage: 0,
      focusGainDefender: 0,
      focusDeltaDefender: 0,
      statusApplied: undefined,
      isCritOpposition: false,
      isSuperEffective: false,
      isImmune: true,
      isResisted: false,
      affinity: 'IMMUNE',
      incomingMat,
    };
  }

  const levelScale = 1 + Math.max(0, attackerLevel - 1) * 0.06;
  let mult = levelScale * sandEval.damageMult;
  let isCritOpposition = sandEval.isSuperEffective;
  let statusApplied: CombatStatusKind | undefined = sandEval.isResisted
    ? undefined
    : attackerColor
    ? colorSlotToStatusKind(attackerColor)
    : attackerElement
    ? gemElementToStatusKind(attackerElement)
    : 'BURN';

  const isDarkAttack =
    attackerColor === 'Y-R02' ||
    attackerColor === 'Y-P02' ||
    attackerElement === 'Dark';
  const isLightningAttack =
    attackerColor === 'Y-C03' || attackerElement === 'Lightning';
  const isVenomAttack =
    attackerColor === 'Y-C04' || attackerElement === 'Venom';

  // 2. Metallurgy interactions (Section 3.5)
  const hasGoldGear =
    defenderArmourMaterial === 'MAT-03' || defenderHelmetMaterial === 'MAT-03';
  const hasDragonBoneGear =
    defenderArmourMaterial === 'MAT-04' && defenderHelmetMaterial === 'MAT-04';

  if (isLightningAttack) {
    if (hasGoldGear) {
      mult *= 1.35;
      statusApplied = 'SUPER_STUN';
      isCritOpposition = true;
    } else if (hasDragonBoneGear) {
      mult *= 0.75;
      statusApplied = undefined; // Insulated bone blocks lightning stun
    }
  }

  if (isVenomAttack && hasDragonBoneGear) {
    mult *= 0.75;
    statusApplied = undefined; // Acid-proof bone blocks poise corrosion
  }

  let focusGainDefender = 0;
  let focusDeltaDefender = isDarkAttack ? -8 : 0;
  if (defenderArmour === 'A-04') {
    // A-04 Runic Mantle converts 30% of incoming breath/elemental damage into Rider Focus
    mult *= 0.7;
    focusGainDefender = 12;
    focusDeltaDefender = 12;
  }

  const finalDamage = Math.max(1, Math.round(baseDamage * mult));
  const poiseDamage = Math.round(
    finalDamage * (isVenomAttack && statusApplied === 'CORRODE' ? 1.35 : 0.85)
  );

  return {
    finalDamage,
    poiseDamage,
    focusGainDefender,
    focusDeltaDefender,
    statusApplied,
    isCritOpposition,
    isSuperEffective: isCritOpposition,
    isImmune: false,
    isResisted: sandEval.isResisted,
    affinity: sandEval.affinity,
    incomingMat,
  };
}

// ============================================================================
// 3. PURE GEOMETRIC HITBOX EVALUATORS (1:1 WITH CUSTOM PIXELFX SHAPES)
// ============================================================================

/**
 * Computes shortest horizontal delta across the 1200px screen-wrapping Joust Arena.
 */
export function wrapDeltaX(fromX: number, toX: number, arenaWidth = 1200): number {
  let dx = toX - fromX;
  if (dx > arenaWidth / 2) dx -= arenaWidth;
  if (dx < -arenaWidth / 2) dx += arenaWidth;
  return dx;
}

/**
 * Evaluates whether a target `(targetX, targetY, targetRadius)` is inside the active
 * `Z-01..Z-04` Breath Weapon hitbox at `(originX, originY, aimAngle)`.
 */
export function evaluateBreathWeaponHitbox(params: {
  headSlot: HeadSlotId;
  originX: number;
  originY: number;
  aimAngle: number;
  targetX: number;
  targetY: number;
  targetRadius?: number;
  beamEffectiveLengthArena?: number;
  mortarCurrentX?: number;
  mortarCurrentY?: number;
  mortarOrbX?: number;
  mortarOrbY?: number;
  mortarDetonated?: boolean;
  arenaWidth?: number;
}): boolean {
  const {
    headSlot,
    originX,
    originY,
    aimAngle,
    targetX,
    targetY,
    targetRadius = 24,
    beamEffectiveLengthArena,
    mortarDetonated = false,
    arenaWidth = 1200,
  } = params;
  const mortarCurrentX = params.mortarCurrentX ?? params.mortarOrbX;
  const mortarCurrentY = params.mortarCurrentY ?? params.mortarOrbY;

  if (headSlot === 'Z-01') {
    // Z-01 Wide-Angle Cone sector check
    const spec = BREATH_HITBOX_SPEC['Z-01'];
    const dx = wrapDeltaX(originX, targetX, arenaWidth);
    const dy = targetY - originY;
    const dist = Math.hypot(dx, dy);
    if (dist > spec.arenaRange + targetRadius) return false;
    if (dist <= targetRadius * 0.85) return true;
    const angleToTarget = Math.atan2(dy, dx);
    let diff = angleToTarget - aimAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    // Allow angular slack proportional to targetRadius / dist
    const angularSlack = Math.atan2(targetRadius, Math.max(12, dist));
    return Math.abs(diff) <= spec.halfAngleRad + angularSlack;
  }

  if (headSlot === 'Z-02') {
    // Z-02 Screen-Wrapping Focused Ray Beam check
    const spec = BREATH_HITBOX_SPEC['Z-02'];
    const maxLen = beamEffectiveLengthArena ?? spec.arenaRange;
    const dirX = Math.cos(aimAngle);
    const dirY = Math.sin(aimAngle);

    // Step along ray in 16px increments with horizontal screen-wrap
    const steps = Math.ceil(maxLen / 16);
    for (let s = 0; s <= steps; s++) {
      const distAlong = Math.min(maxLen, s * 16);
      const bx = (((originX + dirX * distAlong) % arenaWidth) + arenaWidth) % arenaWidth;
      const by = originY + dirY * distAlong;
      const dx = wrapDeltaX(bx, targetX, arenaWidth);
      const dy = targetY - by;
      if (Math.hypot(dx, dy) <= spec.arenaHalfWidth + targetRadius) {
        return true;
      }
    }
    return false;
  }

  if (headSlot === 'Z-03') {
    // Z-03 Heavy Maw Mortar Orb (in-flight projectile OR radial detonation blast)
    const spec = BREATH_HITBOX_SPEC['Z-03'];
    const mx = mortarCurrentX ?? originX;
    const my = mortarCurrentY ?? originY;
    const dx = wrapDeltaX(mx, targetX, arenaWidth);
    const dy = targetY - my;
    const hitR = mortarDetonated ? spec.blastRadiusArena : spec.orbRadiusArena;
    return Math.hypot(dx, dy) <= hitR + targetRadius;
  }

  // Z-04 Armored Crest Lingering Elliptical Cloud
  const spec = BREATH_HITBOX_SPEC['Z-04'];
  const cloudCx =
    (((originX + Math.cos(aimAngle) * spec.forwardOffsetArena) % arenaWidth) +
      arenaWidth) %
    arenaWidth;
  const cloudCy = originY + Math.sin(aimAngle) * spec.forwardOffsetArena;
  const dx = wrapDeltaX(cloudCx, targetX, arenaWidth);
  const dy = targetY - cloudCy;
  const rx = spec.rxArena + targetRadius;
  const ry = spec.ryArena + targetRadius;
  return (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1.0;
}

/**
 * Evaluates whether a target `(targetX, targetY, targetRadius)` is inside the active
 * `LH-01..LH-04` Left-Hand Relic Ability hitbox.
 */
export function evaluateRelicAbilityHitbox(params: {
  form: LeftHandFormId;
  originX: number;
  originY: number;
  facing: 1 | -1;
  dragonScale?: number;
  animTime: number;
  targetX: number;
  targetY: number;
  targetRadius?: number;
  pillarTopY?: number;
  pillarBottomY?: number;
  javelinCurrentX?: number;
  javelinCurrentY?: number;
  javelinX?: number;
  javelinY?: number;
  arenaWidth?: number;
}): boolean {
  const {
    form,
    originX,
    originY,
    facing,
    dragonScale = 1,
    animTime,
    targetX,
    targetY,
    targetRadius = 24,
    pillarTopY = 16,
    pillarBottomY = 636,
    arenaWidth = 1200,
  } = params;
  const javelinCurrentX = params.javelinCurrentX ?? params.javelinX;
  const javelinCurrentY = params.javelinCurrentY ?? params.javelinY;

  if (form === 'LH-01') {
    // Forward shield arc around mount
    const spec = RELIC_HITBOX_SPEC['LH-01'];
    const dx = wrapDeltaX(originX, targetX, arenaWidth);
    const dy = targetY - originY;
    const dist = Math.hypot(dx, dy);
    if (dist > spec.radiusArena * Math.max(0.85, dragonScale) + targetRadius) return false;
    return facing === 1 ? dx >= -12 : dx <= 12;
  }

  if (form === 'LH-02') {
    // 3 Orbiting Satellites
    const spec = RELIC_HITBOX_SPEC['LH-02'];
    const scaleMult = Math.max(0.85, dragonScale);
    for (let s = 0; s < 3; s++) {
      const ang = animTime * spec.angularSpeed + (s * Math.PI * 2) / 3;
      const ox =
        (((originX + Math.cos(ang) * spec.orbitRxArena * scaleMult) % arenaWidth) +
          arenaWidth) %
        arenaWidth;
      const oy = originY + Math.sin(ang) * spec.orbitRyArena * scaleMult;
      const dx = wrapDeltaX(ox, targetX, arenaWidth);
      const dy = targetY - oy;
      if (Math.hypot(dx, dy) <= spec.orbHitRadiusArena + targetRadius * 0.7) {
        return true;
      }
    }
    return false;
  }

  if (form === 'LH-03') {
    // Vertical Staff Pillar (respecting unblocked vertical span [pillarTopY, pillarBottomY])
    const spec = RELIC_HITBOX_SPEC['LH-03'];
    const colX =
      (((originX + facing * spec.forwardOffsetArena) % arenaWidth) +
        arenaWidth) %
      arenaWidth;
    const dx = Math.abs(wrapDeltaX(colX, targetX, arenaWidth));
    if (dx > spec.halfWidthArena + targetRadius) return false;
    return (
      targetY + targetRadius >= pillarTopY &&
      targetY - targetRadius <= pillarBottomY
    );
  }

  // LH-04 Screen-Wrapping Javelin Bolt
  const spec = RELIC_HITBOX_SPEC['LH-04'];
  const jx = javelinCurrentX ?? originX + facing * 36;
  const jy = javelinCurrentY ?? originY;
  const dx = wrapDeltaX(jx, targetX, arenaWidth);
  const dy = targetY - jy;
  return Math.hypot(dx, dy) <= spec.hitRadiusArena + targetRadius;
}

// ============================================================================
// 4. ELEMENTAL VISUAL MOTIF OVERLAYS (DRAWN INSIDE ALL Z-01..Z-04 BREATHS)
// ============================================================================

function drawElementalSignatureMotif(
  p: any,
  r: Rng,
  colorSlot: ColorSlotId,
  x: number,
  y: number,
  u: number,
  C: number[],
  S: number[]
): void {
  const hot = C[8] ?? WHITE;
  const mid = C[6] ?? C[4];
  const deep = C[3] ?? C[2];

  switch (colorSlot) {
    case 'Y-C02': {
      // Cobalt Frost: Compact rime glint (no oversized crystal stars)
      p.px(x, y, hot);
      p.px(x + 1, y, mid);
      p.px(x, y - 1, mid);
      break;
    }
    case 'Y-C03': {
      // Gold Lightning: Tight 3px mini arc fork
      const bx = x + r.range(-3, 3);
      const by = y + r.range(-3, 3);
      p.line(x, y, bx, by, hot);
      break;
    }
    case 'Y-C04': {
      // Emerald Venom: Compact toxic droplet with specular pixel
      p.circle(x, y, 1.3 * (1 - u * 0.35), mid);
      p.px(x - 0.5, y - 0.5, hot);
      break;
    }
    case 'Y-R01':
    case 'Y-P01': {
      // Holy / Angel: Fine golden cross-mote
      sparkle(p, x, y, 1.6 * (1 - u * 0.35), WHITE, mid, 0.8);
      break;
    }
    case 'Y-R02':
    case 'Y-P02': {
      // Dark / Demon: Compact void mote with ember rim
      p.circle(x, y, 1.4 * (1 - u * 0.3), C[1]);
      p.px(x + 1, y, mid);
      break;
    }
    case 'Y-R03':
    case 'Y-M02': {
      // Arcane / Star Void: Crisp cosmic star pixel
      sparkle(p, x, y, 1.4, WHITE, mid, 0.75);
      break;
    }
    case 'Y-R04': {
      // Ghost: Soft spectral wisp mote
      p.disc(x, y, 2.0, mid, 0.35 * (1 - u));
      p.px(x, y, hot);
      break;
    }
    case 'Y-M01': {
      // Skeleton: Small bone-splinter tick
      p.line(x - 1, y - 1, x + 1, y + 1, hot);
      break;
    }
    case 'Y-M03': {
      // Metal: White-hot forge spark streak
      p.line(x - 2, y, x + 1, y, WHITE);
      break;
    }
    case 'Y-M04': {
      // Tiger Stripe: Dual-palette alternating ember mote
      const sHot = S[7] ?? mid;
      p.circle(x, y, 1.3, (u * 10) % 2 > 1 ? sHot : mid);
      break;
    }
    default: {
      // Y-C01 Crimson Fire: Crisp rising ember spark
      p.px(x, y, hot);
      p.light(x, y, mid, 0.55);
      break;
    }
  }
}

// ============================================================================
// 5. CUSTOM PIXELFX BREATH WEAPON FACTORY (Z-01..Z-04 x Y-C01..Y-P02)
// ============================================================================

export function createCustomBreathPixelFxModule(
  defaultHeadSlot: HeadSlotId,
  defaultColorSlot: ColorSlotId,
  defaultPalette: string[]
): PixelFxModule {
  const specZ01 = BREATH_HITBOX_SPEC['Z-01'];
  const specZ02 = BREATH_HITBOX_SPEC['Z-02'];
  const specZ03 = BREATH_HITBOX_SPEC['Z-03'];
  const specZ04 = BREATH_HITBOX_SPEC['Z-04'];

  return {
    meta: {
      name: `Dragon Joust Breath (${defaultHeadSlot} · ${defaultColorSlot})`,
      desc: 'Hitbox-locked Dragon Joust elemental breath weapon with cellular falling-sand emission.',
      tags: ['joust-breath', 'dragon', 'sand', defaultHeadSlot, defaultColorSlot],
      size: [180, 110],
      origin: [24, 55],
      duration: 1.15,
      loop: false,
      fps: 30,
      bg: 'dark',
      options: {
        palette: defaultPalette,
        secondaryPalette: [
          '#082f49',
          '#0c4a6e',
          '#0369a1',
          '#0284c7',
          '#38bdf8',
          '#7dd3fc',
          '#bae6fd',
          '#e0f2fe',
          '#ffffff',
        ],
        headSlot: defaultHeadSlot,
        colorSlot: defaultColorSlot,
        secondaryColorSlot: 'Y-C02' as ColorSlotId,
        seed: 17,
      },
    },

    create(o: Record<string, any>) {
      const headSlot: HeadSlotId = o.headSlot ?? defaultHeadSlot;
      const colorSlot: ColorSlotId = o.colorSlot ?? defaultColorSlot;
      const secondaryColorSlot: ColorSlotId = o.secondaryColorSlot ?? 'Y-C02';
      const C = fit(o.palette ?? defaultPalette, 9);
      const S = fit(o.secondaryPalette ?? o.palette ?? defaultPalette, 9);
      const r = new Rng(o.seed ?? 17);

      const matA = dragonColorToCellMat(colorSlot);
      const matB =
        colorSlot === 'Y-M04'
          ? dragonColorToCellMat(secondaryColorSlot)
          : matA;

      let t = 0;
      let sandAccumulator = 0.04;
      let lastBeamLenGrid: number = specZ02.gridRange;
      let mortarBlastX = 0;
      let mortarBlastY = 0;
      let mortarBlastTime: number | null = null;
      let mortarBlastStamped = false;
      const mortarTrail: { x: number; y: number }[] = [];

      const resolveAimAngle = (opts?: Record<string, any>): number => {
        if (opts?.aimAngle !== undefined) return opts.aimAngle;
        if (o.aimAngle !== undefined) return o.aimAngle;
        const flip = Boolean(opts?.flip ?? o.flip);
        return flip ? Math.PI : 0;
      };

      // World-space ballistic relative grid position for Z-03 Mortar (4 arena px = 1 grid cell)
      const sampleMortarBallisticRel = (
        elapsedSec: number,
        aimAngle: number
      ): { rx: number; ry: number } => {
        const vel = computeMortarLaunchVelocity(aimAngle);
        const vxGrid = vel.vx / 4;
        const vyGrid = vel.vy / 4;
        const gravGrid = specZ03.gravityArena / 4;
        return {
          rx: vxGrid * elapsedSec,
          ry: vyGrid * elapsedSec + 0.5 * gravGrid * elapsedSec * elapsedSec,
        };
      };

      // Pre-generate deterministic cone / cloud / mortar sub-particles so rendering is 60fps rock-solid
      const conePuffs = Array.from({ length: 28 }, (_, idx) => ({
        angleOffset: r.range(-specZ01.halfAngleRad * 0.92, specZ01.halfAngleRad * 0.92),
        speedFrac: r.range(0.62, 1.02),
        birthDelay: (idx / 28) * 0.38,
        life: r.range(0.36, 0.54),
        radius: r.range(1.8, 3.4),
        isSecondary: idx % 2 === 1 && colorSlot === 'Y-M04',
        drawMotif: idx % 3 === 0,
        phase: r.range(0, Math.PI * 2),
      }));

      const cloudBillows = Array.from({ length: 18 }, (_, idx) => {
        const ang = (idx / 18) * Math.PI * 2 + r.range(-0.18, 0.18);
        const radFrac = Math.sqrt(r.next());
        return {
          ox: Math.cos(ang) * specZ04.rxGrid * 0.74 * radFrac,
          oy: Math.sin(ang) * specZ04.ryGrid * 0.74 * radFrac,
          r: r.range(3.6, 6.2),
          freq: r.range(3.2, 5.8),
          phase: r.range(0, Math.PI * 2),
          isSecondary: idx % 2 === 1 && colorSlot === 'Y-M04',
          drawMotif: idx % 3 === 0,
        };
      });

      const mortarShards = Array.from({ length: 10 }, (_, idx) => {
        const ang = (idx / 10) * Math.PI * 2 + r.range(-0.12, 0.12);
        return {
          cos: Math.cos(ang),
          sin: Math.sin(ang),
          speed: r.range(14, 26),
          isSecondary: idx % 2 === 1 && colorSlot === 'Y-M04',
        };
      });

      return {
        update(dt: number, opts: Record<string, any> = o) {
          t += dt;
          sandAccumulator += dt;

          const aimAngle = resolveAimAngle(opts);
          const gx0 = Math.round(opts?.x ?? o.x ?? 0);
          const gy0 = Math.round(opts?.y ?? o.y ?? 0);

          if (headSlot === 'Z-03') {
            const fuseTime = 0.55;
            const syncedDetonated = opts?.mortarDetonated === true;
            const isDetonated = syncedDetonated || t >= fuseTime;
            const rel =
              opts?.mortarRelGx !== undefined && opts?.mortarRelGy !== undefined
                ? { rx: opts.mortarRelGx as number, ry: opts.mortarRelGy as number }
                : sampleMortarBallisticRel(Math.min(t, fuseTime), aimAngle);

            if (!isDetonated) {
              mortarBlastX = rel.rx;
              mortarBlastY = rel.ry;
              if (
                mortarTrail.length === 0 ||
                Math.hypot(
                  rel.rx - mortarTrail[mortarTrail.length - 1].x,
                  rel.ry - mortarTrail[mortarTrail.length - 1].y
                ) >= 2.2
              ) {
                mortarTrail.push({ x: rel.rx, y: rel.ry });
                if (mortarTrail.length > 8) mortarTrail.shift();
              }
            } else if (mortarBlastTime === null) {
              mortarBlastTime = t;
              mortarBlastX = rel.rx;
              mortarBlastY = rel.ry;
            }
          }

          // Live Falling-Sand Cellular Coupling when `opts.sandMatrix` is bound!
          const sandMatrix: WorkbookSandMatrix | undefined =
            opts?.sandMatrix ?? o.sandMatrix;
          if (!sandMatrix || sandAccumulator < 0.036) return;
          sandAccumulator = 0;

          const owner: number = opts?.owner ?? o.owner ?? CELL_OWNER_NEUTRAL;
          const isGhostOrArcane =
            matA === CellMat.GhostMist || matA === CellMat.ArcaneAether;

          if (headSlot === 'Z-01' && t <= 0.72) {
            // Deposit falling-sand particles smoothly inside the Z-01 Cone Hitbox
            const reach = Math.min(1, t / 0.34) * specZ01.gridRange;
            for (let k = 0; k < 3; k++) {
              const dist = sandMatrix.prng.range(4, Math.max(8, reach));
              const spread = sandMatrix.prng.range(
                -specZ01.halfAngleRad * 0.85,
                specZ01.halfAngleRad * 0.85
              );
              const ang = aimAngle + spread;
              const sx = gx0 + Math.cos(ang) * dist;
              const sy = gy0 + Math.sin(ang) * dist;
              const chosenMat = k % 2 === 1 ? matB : matA;
              const chosenCol = k % 2 === 1 ? S[6] : C[6];
              if (!isGhostOrArcane && sandMatrix.isSolidTerrain(sx, sy)) {
                continue;
              }
              sandMatrix.setCell(sx, sy, chosenMat, owner, 85, chosenCol);
            }
          } else if (headSlot === 'Z-02' && t <= 0.5) {
            // Cast Screen-Wrapping DDA Falling-Sand Beam along exact Z-02 ray
            const ddaRes = sandMatrix.castScreenWrappingDdaBeam({
              startX: gx0,
              startY: gy0,
              angle: aimAngle,
              lengthPx: specZ02.gridRange,
              matA,
              matB,
              owner,
              pierceSolidTerrain: isGhostOrArcane,
            });
            lastBeamLenGrid = Math.max(12, ddaRes.stepsTaken);
          } else if (headSlot === 'Z-03') {
            // Deposit falling-sand trail along Z-03 Mortar trajectory & single radial explosion on detonation
            const mx = gx0 + mortarBlastX;
            const my = gy0 + mortarBlastY;
            if (mortarBlastTime === null) {
              sandMatrix.setCell(mx, my, matA, owner, 95, C[7]);
            } else if (!mortarBlastStamped) {
              mortarBlastStamped = true;
              sandMatrix.stampRadialExplosion(
                Math.round(mx),
                Math.round(my),
                6,
                matA,
                owner
              );
            }
          } else if (headSlot === 'Z-04' && t <= 0.95) {
            // Seed cellular gas/mist inside the Z-04 elliptical cloud hitbox along aimAngle
            const cx = gx0 + Math.cos(aimAngle) * specZ04.forwardOffsetGrid;
            const cy = gy0 + Math.sin(aimAngle) * specZ04.forwardOffsetGrid;
            for (let k = 0; k < 3; k++) {
              const ang = sandMatrix.prng.range(0, Math.PI * 2);
              const rad = Math.sqrt(sandMatrix.prng.nextFloat());
              const sx = cx + Math.cos(ang) * specZ04.rxGrid * 0.8 * rad;
              const sy = cy + Math.sin(ang) * specZ04.ryGrid * 0.8 * rad;
              const chosenMat = k % 2 === 1 ? matB : matA;
              sandMatrix.setCell(sx, sy, chosenMat, owner, 125, C[5]);
            }
          }
        },

        draw(p: any, _tt?: number, opts: Record<string, any> = o) {
          const drawRng = new Rng((o.seed ?? 17) + Math.floor(t * 30));
          const gx = opts?.x ?? o.x ?? 0;
          const gy = opts?.y ?? o.y ?? 0;
          const liveAimAngle = resolveAimAngle(opts);

          if (headSlot === 'Z-01') {
            // ================================================================
            // Z-01 HORNED HEAD: TAPERED CONE BREATH JET (360° ROTATED TO aimAngle)
            // ================================================================
            const fadeOut = clamp(1 - Math.max(0, t - 0.68) / 0.34);
            if (fadeOut <= 0) return;

            // Lock painter directly to mouth `(gx, gy)` with full 360° `liveAimAngle`
            p.place(gx, gy, false, liveAimAngle);

            // Compact muzzle nozzle flare at jaws (0, 0)
            p.glow(2, 0, 8, C[6], 0.65 * fadeOut);
            flare(p, 2, 0, 4.8 * fadeOut, 0.85 * fadeOut, C);

            // Tapered central pressure jet expanding from narrow mouth nozzle into the cone core
            const coneReach = Math.min(1, t / 0.24) * specZ01.gridRange;
            p.beam(0, 0, coneReach * 0.68, 0, 1.8 * fadeOut, C[6], 0.55 * fadeOut);
            p.beam(0, 0, coneReach * 0.42, 0, 0.95 * fadeOut, C[8], 0.75 * fadeOut);

            // Organic billowing cone puffs expanding smoothly from narrow nozzle (0.26x) to wide front (1.05x)
            for (const puff of conePuffs) {
              const age = t - puff.birthDelay;
              if (age < 0 || age > puff.life) continue;
              const u = age / puff.life;
              const pal = puff.isSecondary ? S : C;
              const dist = u * specZ01.gridRange * puff.speedFrac;
              const nozzleTaper = 0.22 + 0.78 * Math.pow(u, 0.65);
              const wobble = Math.sin(t * 13 + puff.phase) * (0.4 + u * 1.8);
              const px = Math.cos(puff.angleOffset * nozzleTaper) * dist;
              const py = Math.sin(puff.angleOffset * nozzleTaper) * dist + wobble;
              const rad = puff.radius * (0.28 + u * 0.88) * fadeOut;

              const colIdx = clamp(Math.floor((1 - u * 0.75) * 8), 2, 8);
              p.disc(px, py, rad, pal[colIdx], (1 - u * 0.62) * 0.82 * fadeOut);
              if (u < 0.48) {
                p.circle(px, py, Math.max(0.7, rad * 0.45), pal[8]);
              }
              p.glow(px, py, rad * 1.6, pal[5], 0.28 * (1 - u) * fadeOut);

              if (puff.drawMotif) {
                drawElementalSignatureMotif(p, drawRng, colorSlot, px, py, u, pal, S);
              }
            }
          } else if (headSlot === 'Z-02') {
            // ================================================================
            // Z-02 FRILLED HEAD: FOCUSED LANCE BEAM (360° ROTATED TO aimAngle)
            // ================================================================
            const fadeOut = clamp(1 - Math.max(0, t - 0.48) / 0.32);
            if (fadeOut <= 0) return;

            p.place(gx, gy, false, liveAimAngle);

            const effectiveGridLen =
              opts?.beamEffectiveLengthGrid !== undefined
                ? Math.min(specZ02.gridRange, Math.max(12, opts.beamEffectiveLengthGrid))
                : lastBeamLenGrid;
            const beamLen = Math.min(1, t / 0.08) * effectiveGridLen;
            const pulse = 1 + Math.sin(t * 34) * 0.16;

            // Focused muzzle flash at dragon jaws (0, 0)
            p.glow(0, 0, 9, C[6], 0.75 * fadeOut);
            flare(p, 0, 0, 6 * pulse * fadeOut, 0.85 * fadeOut, C);

            // Crisp 3-layer needle lance beam without excessive glow wash
            p.beam(0, 0, beamLen, 0, 2.6 * pulse * fadeOut, C[4], 0.65 * fadeOut);
            p.beam(0, 0, beamLen, 0, 1.5 * pulse * fadeOut, C[6], 0.88 * fadeOut);
            p.beam(0, 0, beamLen, 0, 0.85 * fadeOut, WHITE, fadeOut);
            p.glowLine(0, 0, beamLen, 0, 4.5, C[5], 0.45 * fadeOut);

            // Tight helical filament & sparse elemental nodes along the beam shaft
            const path = bolt(drawRng, 0, 0, beamLen, 0, { jag: 0.045, depth: 4 });
            p.polyline(path, colorSlot === 'Y-M04' ? S[7] : C[8], 0.8 * fadeOut);

            for (let d = 18; d < beamLen; d += 26) {
              const pal = colorSlot === 'Y-M04' && Math.floor(d / 26) % 2 === 1 ? S : C;
              const wy = Math.sin(t * 22 + d * 0.18) * 1.4;
              drawElementalSignatureMotif(
                p,
                drawRng,
                colorSlot,
                d,
                wy,
                d / specZ02.gridRange,
                pal,
                S
              );
            }

            // Crisp beam tip impact flare
            flare(p, beamLen, 0, 5.5 * fadeOut, 0.85 * fadeOut, C);
          } else if (headSlot === 'Z-03') {
            // ================================================================
            // Z-03 HEAVY MAW: WORLD-GRAVITY 360° MORTAR ORB & CLUSTER BLAST
            // ================================================================
            p.place(gx, gy, false, 0);

            const fuseTime = 0.55;
            const isDetonated =
              mortarBlastTime !== null || opts?.mortarDetonated === true || t >= fuseTime;

            if (!isDetonated) {
              const rel =
                opts?.mortarRelGx !== undefined && opts?.mortarRelGy !== undefined
                  ? { rx: opts.mortarRelGx as number, ry: opts.mortarRelGy as number }
                  : sampleMortarBallisticRel(t, liveAimAngle);
              const mx = rel.rx;
              const my = rel.ry;

              // Cohesive tapered comet trail along the parabolic mortar arc
              for (let k = 0; k < mortarTrail.length; k++) {
                const pt = mortarTrail[k];
                const ageFrac = 1 - k / Math.max(1, mortarTrail.length);
                const pal = colorSlot === 'Y-M04' && k % 2 === 1 ? S : C;
                p.circle(
                  pt.x,
                  pt.y,
                  Math.max(0.8, 2.4 - ageFrac * 1.6),
                  pal[clamp(6 - Math.floor(ageFrac * 4), 2, 7)]
                );
              }

              // Dense volatile mortar plasma glob matching orbRadiusGrid (3.8px)
              p.glow(mx, my, 9, C[5], 0.72);
              p.circle(mx, my, 3.6, C[4]);
              p.circle(mx, my, 2.4, C[6]);
              p.circle(mx, my, 1.3, WHITE);
              sparkle(p, mx, my, 2.8, WHITE, C[7], 0.8);
            } else {
              // Clean Radial Cluster Detonation matching blastRadiusGrid (14px = 56px arena)
              const blastStart = mortarBlastTime ?? fuseTime;
              const bu = clamp((t - blastStart) / Math.max(0.24, 1.05 - blastStart));
              const fade = 1 - bu;
              const cx =
                opts?.mortarRelGx !== undefined ? (opts.mortarRelGx as number) : mortarBlastX;
              const cy =
                opts?.mortarRelGy !== undefined ? (opts.mortarRelGy as number) : mortarBlastY;
              const blastR = specZ03.blastRadiusGrid * (0.35 + 0.65 * Math.pow(bu, 0.55));

              p.glow(cx, cy, blastR * 1.35, C[5], 0.75 * fade);
              p.disc(cx, cy, blastR * 0.78, C[4], 0.45 * fade);
              p.ring(cx, cy, blastR, C[7], 0.9 * fade);
              if (bu < 0.3) {
                flare(p, cx, cy, 8.5 * (1 - bu / 0.3), 0.88, C);
              }

              for (const sh of mortarShards) {
                const pal = sh.isSecondary ? S : C;
                const sx = cx + sh.cos * sh.speed * bu * 0.6;
                const sy = cy + sh.sin * sh.speed * bu * 0.6 + bu * bu * 6;
                p.circle(sx, sy, 1.5 * fade, pal[7]);
                drawElementalSignatureMotif(p, drawRng, colorSlot, sx, sy, bu, pal, S);
              }
            }
          } else {
            // ================================================================
            // Z-04 ARMORED CREST: LINGERING ELEMENTAL GAS CLOUD ALONG aimAngle
            // ================================================================
            const fadeIn = clamp(t / 0.14);
            const fadeOut = clamp(1 - Math.max(0, t - 0.72) / 0.38);
            const alpha = fadeIn * fadeOut;
            if (alpha <= 0) return;

            p.place(gx, gy, false, 0);

            const cx = Math.cos(liveAimAngle) * specZ04.forwardOffsetGrid;
            const cy = Math.sin(liveAimAngle) * specZ04.forwardOffsetGrid;

            // Soft volumetric inner mist core (no hard geometric ellipse border ring)
            p.glow(cx, cy, specZ04.rxGrid * 0.95, C[5], 0.42 * alpha);

            for (const b of cloudBillows) {
              const pal = b.isSecondary ? S : C;
              const bx = cx + b.ox + Math.sin(t * b.freq + b.phase) * 2.1;
              const by = cy + b.oy + Math.cos(t * b.freq + b.phase) * 1.5;
              const br = b.r * (0.82 + 0.18 * Math.sin(t * 4.5 + b.phase)) * alpha;
              p.disc(bx, by, br, pal[4], 0.34 * alpha);
              p.disc(bx, by, br * 0.55, pal[6], 0.24 * alpha);
              if (b.drawMotif && Math.sin(t * 7 + b.phase) > 0.45) {
                drawElementalSignatureMotif(p, drawRng, colorSlot, bx, by, 0.4, pal, S);
              }
            }
          }
        },
      };
    },
  };
}

// ============================================================================
// 6. CUSTOM LEFT-HAND RELIC, NOBLE AURA & RIDER WEAPON PIXELFX MODULES
// ============================================================================

export const GEM_ELEMENT_PALETTES: Record<GemElement, string[]> = {
  Fire: [
    '#450a0a',
    '#7f1d1d',
    '#b91c1c',
    '#dc2626',
    '#f97316',
    '#fb923c',
    '#facc15',
    '#fef08a',
    '#ffffff',
  ],
  Frost: [
    '#082f49',
    '#0c4a6e',
    '#0369a1',
    '#0284c7',
    '#38bdf8',
    '#7dd3fc',
    '#bae6fd',
    '#e0f2fe',
    '#ffffff',
  ],
  Lightning: [
    '#1e1b4b',
    '#312e81',
    '#854d0e',
    '#ca8a04',
    '#eab308',
    '#facc15',
    '#fde047',
    '#fef9c3',
    '#ffffff',
  ],
  Venom: [
    '#052e16',
    '#14532d',
    '#166534',
    '#15803d',
    '#22c55e',
    '#84cc16',
    '#bef264',
    '#ecfccb',
    '#ffffff',
  ],
  Holy: [
    '#451a03',
    '#78350f',
    '#b45309',
    '#d97706',
    '#f59e0b',
    '#fcd34d',
    '#fde68a',
    '#fef3c7',
    '#ffffff',
  ],
  Dark: [
    '#090512',
    '#2e1065',
    '#4c1d95',
    '#6b21a8',
    '#9333ea',
    '#a855f7',
    '#c084fc',
    '#e9d5ff',
    '#ffffff',
  ],
  Arcane: [
    '#172554',
    '#1e3a8a',
    '#1d4ed8',
    '#2563eb',
    '#3b82f6',
    '#60a5fa',
    '#93c5fd',
    '#dbeafe',
    '#ffffff',
  ],
  Ghost: [
    '#0f172a',
    '#1e293b',
    '#334155',
    '#475569',
    '#64748b',
    '#94a3b8',
    '#cbd5e1',
    '#e2e8f0',
    '#ffffff',
  ],
};

export function getGemElementPalette(element: GemElement): string[] {
  return GEM_ELEMENT_PALETTES[element] ?? GEM_ELEMENT_PALETTES.Arcane;
}

export function createCustomRelicPixelFxModule(form: LeftHandFormId): PixelFxModule {
  return {
    meta: {
      name: `Dragon Joust Relic (${form})`,
      desc: 'Hitbox-locked Left-Hand Elemental Relic with cellular falling-sand coupling.',
      tags: ['joust-ability', 'relic', 'sand', form],
      size: [140, 140],
      origin: [70, 70],
      duration: form === 'LH-02' ? 2.4 : 1.1,
      loop: form === 'LH-02',
      fps: 30,
      bg: 'dark',
      options: {
        element: 'Arcane' as GemElement,
        seed: 29,
      },
    },

    create(o: Record<string, any>) {
      const element: GemElement = o.element ?? 'Arcane';
      const C = fit(
        Array.isArray(o.palette) && o.palette.length > 0
          ? o.palette
          : getGemElementPalette(element),
        9
      );
      const elemMat = gemElementToCellMat(element);
      let t = 0;
      let sandTick = 0.04;

      return {
        update(dt: number, opts: Record<string, any> = o) {
          t += dt;
          sandTick += dt;
          const sandMatrix: WorkbookSandMatrix | undefined =
            opts?.sandMatrix ?? o.sandMatrix;
          if (!sandMatrix || sandTick < 0.035) return;
          sandTick = 0;

          const gx = Math.round(opts?.x ?? o.x ?? 0);
          const gy = Math.round(opts?.y ?? o.y ?? 0);
          const flip = Boolean(opts?.flip ?? o.flip);
          const facing: 1 | -1 = flip ? -1 : 1;
          const owner: number = opts?.owner ?? o.owner ?? CELL_OWNER_NEUTRAL;

          if (form === 'LH-01') {
            // Stamp curved RelicWard shield arc + elemental sparks into falling-sand grid
            const rad = RELIC_HITBOX_SPEC['LH-01'].radiusGrid;
            for (let a = -1.05; a <= 1.05; a += 0.16) {
              const wx = gx + Math.round(Math.cos(a) * rad * facing);
              const wy = gy + Math.round(Math.sin(a) * rad);
              sandMatrix.setCell(wx, wy, CellMat.RelicWard, owner, 120, C[7]);
              if (sandMatrix.prng.nextFloat() < 0.28) {
                sandMatrix.setCell(wx + facing, wy, elemMat, owner, 65, C[6]);
              }
            }
          } else if (form === 'LH-02') {
            // 3 Orbiting Elemental Satellites shedding falling-sand motes
            const rx = RELIC_HITBOX_SPEC['LH-02'].orbitRxGrid;
            const ry = RELIC_HITBOX_SPEC['LH-02'].orbitRyGrid;
            for (let s = 0; s < 3; s++) {
              const ang = t * RELIC_HITBOX_SPEC['LH-02'].angularSpeed + (s * Math.PI * 2) / 3;
              const sx = gx + Math.round(Math.cos(ang) * rx);
              const sy = gy + Math.round(Math.sin(ang) * ry);
              sandMatrix.setCell(sx, sy, elemMat, owner, 80, C[7]);
            }
          } else if (form === 'LH-03' && t <= 0.65) {
            // Vertical Staff Column (blocked by TimberBough in ENV-04 unless Ghost!)
            const fromFloor =
              element === 'Fire' || element === 'Venom' || element === 'Dark';
            const startY = fromFloor ? sandMatrix.height - 12 : 4;
            const endY = fromFloor ? 4 : sandMatrix.height - 12;
            const stepY = fromFloor ? -1 : 1;
            for (let y = startY; y !== endY; y += stepY) {
              const existing = sandMatrix.getMat(gx, y);
              if (
                element !== 'Ghost' &&
                isSolidTerrainMat(existing, sandMatrix.cloudPhaseSolid)
              ) {
                break;
              }
              if (sandMatrix.prng.nextFloat() < 0.35) {
                const ox = Math.round(sandMatrix.prng.range(-3, 3));
                if (sandMatrix.getMat(gx + ox, y) === CellMat.Empty) {
                  sandMatrix.setCell(gx + ox, y, elemMat, owner, 85, C[6]);
                }
              }
            }
          } else if (form === 'LH-04' && t <= 0.85) {
            // Screen-Wrapping DDA Javelin trail
            const jx = gx + facing * Math.round(t * 145);
            for (let dx = -4; dx <= 2; dx++) {
              const wx = jx + dx * facing;
              if (
                element === 'Arcane' ||
                element === 'Ghost' ||
                !sandMatrix.isSolidTerrain(wx, gy)
              ) {
                sandMatrix.setCell(wx, gy, elemMat, owner, 75, C[7]);
              }
            }
          }
        },

        draw(p: any) {
          if (form === 'LH-01') {
            // LH-01 Ward Shield Arc (matches radiusGrid = 13px)
            const fade = clamp(1 - Math.max(0, t - 0.75) / 0.35);
            const rad = RELIC_HITBOX_SPEC['LH-01'].radiusGrid;
            p.glow(4, 0, rad * 1.35, C[5], 0.75 * fade);
            p.arc(0, 0, rad, 2.6, -1.1, 1.1, C[6], 0.9 * fade);
            p.arc(0, 0, rad + 1.2, 1.1, -0.95, 0.95, WHITE, fade);
            for (let k = -2; k <= 2; k++) {
              const ang = k * 0.45 + Math.sin(t * 8) * 0.08;
              const gx = Math.cos(ang) * rad;
              const gy = Math.sin(ang) * rad;
              sparkle(p, gx, gy, 2.5 * fade, WHITE, C[7], 0.85);
            }
          } else if (form === 'LH-02') {
            // LH-02 3 Orbiting Elemental Satellites (matches orbitRxGrid=13, orbitRyGrid=10)
            const rx = RELIC_HITBOX_SPEC['LH-02'].orbitRxGrid;
            const ry = RELIC_HITBOX_SPEC['LH-02'].orbitRyGrid;
            const w = RELIC_HITBOX_SPEC['LH-02'].angularSpeed;
            p.ellipse(0, 0, rx, ry, C[3], 0.18);

            for (let s = 0; s < 3; s++) {
              const ang = t * w + (s * Math.PI * 2) / 3;
              // Comet tail
              for (let tail = 1; tail <= 5; tail++) {
                const tang = ang - tail * 0.14;
                const tx = Math.cos(tang) * rx;
                const ty = Math.sin(tang) * ry;
                p.circle(tx, ty, Math.max(0.8, 2.4 - tail * 0.35), C[6 - tail]);
              }
              const ox = Math.cos(ang) * rx;
              const oy = Math.sin(ang) * ry;
              p.glow(ox, oy, 7, C[5], 0.85);
              p.circle(ox, oy, 2.8, C[6]);
              p.circle(ox, oy, 1.4, WHITE);
              sparkle(p, ox, oy, 3.2, WHITE, C[7], 0.9);
            }
          } else if (form === 'LH-03') {
            // LH-03 Vertical Staff Pillar (matches halfWidthGrid = 7px)
            const fade = clamp(1 - Math.max(0, t - 0.55) / 0.3);
            const hw = RELIC_HITBOX_SPEC['LH-03'].halfWidthGrid * fade;
            p.glowLine(0, -62, 0, 62, hw * 2.2, C[5], 0.8 * fade);
            p.beam(0, -62, 0, 62, hw * 0.85, C[4], 0.65 * fade);
            p.beam(0, -62, 0, 62, hw * 0.45, C[7], 0.9 * fade);
            p.beam(0, -62, 0, 62, 1.4, WHITE, fade);

            // Braided helical energy ribbons ascending/descending the pillar
            for (let y = -58; y <= 58; y += 6) {
              const hx = Math.sin(y * 0.18 - t * 24) * hw * 0.85;
              p.circle(hx, y, 1.6 * fade, C[8]);
              if (y % 18 === 0) {
                sparkle(p, -hx, y, 3 * fade, WHITE, C[6], 0.85);
              }
            }
          } else {
            // LH-04 Screen-Wrapping Elemental Javelin Bolt
            const fade = clamp(1 - Math.max(0, t - 0.75) / 0.35);
            const jx = Math.min(115, t * 145);
            p.glowLine(Math.max(0, jx - 28), 0, jx + 6, 0, 7, C[5], 0.85 * fade);
            p.beam(Math.max(0, jx - 24), 0, jx + 4, 0, 2.2 * fade, C[6], 0.9 * fade);
            p.beam(Math.max(0, jx - 16), 0, jx + 6, 0, 1.1 * fade, WHITE, fade);
            // Spearhead & fletched fins
            p.tri(jx + 7, 0, jx - 2, -3.5, jx - 2, 3.5, WHITE);
            p.line(jx - 14, 0, jx - 20, -4, C[7]);
            p.line(jx - 14, 0, jx - 20, 4, C[7]);
            flare(p, jx + 4, 0, 7 * fade, 0.9 * fade, C);
          }
        },
      };
    },
  };
}

export function createCustomNobleAuraPixelFxModule(
  propulsion: PropulsionSlotId
): PixelFxModule {
  const defaultPal =
    propulsion === 'W-A02'
      ? ['#082f49', '#0369a1', '#0284c7', '#0ea5e9', '#38bdf8', '#7dd3fc', '#bae6fd', '#e0f2fe', '#ffffff']
      : propulsion === 'W-A04'
      ? ['#431407', '#9a3412', '#ea580c', '#f97316', '#38bdf8', '#7dd3fc', '#bae6fd', '#fef08a', '#ffffff']
      : ['#1e293b', '#334155', '#475569', '#64748b', '#94a3b8', '#cbd5e1', '#e2e8f0', '#f8fafc', '#ffffff'];

  return {
    meta: {
      name: `Noble Aura Wake (${propulsion})`,
      desc: 'Serpentine Noble Dragon elemental wake with cellular falling-sand trail.',
      tags: ['joust-ability', 'noble-aura', 'sand', propulsion],
      size: [96, 64],
      origin: [48, 32],
      duration: 1.2,
      loop: true,
      fps: 30,
      bg: 'dark',
      options: {
        palette: defaultPal,
        propulsion,
        seed: 41,
      },
    },

    create(o: Record<string, any>) {
      const C = fit(o.palette ?? defaultPal, 9);
      let t = 0;
      let sandTick = 0.04;

      return {
        update(dt: number, opts: Record<string, any> = o) {
          t += dt;
          sandTick += dt;
          const sandMatrix: WorkbookSandMatrix | undefined =
            opts?.sandMatrix ?? o.sandMatrix;
          if (!sandMatrix || sandTick < 0.035) return;
          sandTick = 0;

          const gx = Math.round(opts?.x ?? o.x ?? 0);
          const gy = Math.round(opts?.y ?? o.y ?? 0);
          const flip = Boolean(opts?.flip ?? o.flip);
          const facing: 1 | -1 = flip ? -1 : 1;
          const owner: number = opts?.owner ?? o.owner ?? CELL_OWNER_NEUTRAL;

          for (let i = 0; i < 3; i++) {
            const wx = gx - facing * i * 3;
            const wy = gy + (i % 2 === 0 ? 1 : -1);
            if (propulsion === 'W-A01') {
              sandMatrix.setCell(wx, wy, CellMat.CloudMist, owner, 95, C[6]);
            } else if (propulsion === 'W-A02') {
              sandMatrix.setCell(wx, wy, CellMat.SeaWater, owner, 110, C[5]);
            } else if (propulsion === 'W-A03') {
              sandMatrix.setCell(wx, wy, CellMat.WindPlume, owner, 80, C[7]);
            } else {
              const mat = i % 2 === 0 ? CellMat.Frost : CellMat.CinderAsh;
              sandMatrix.setCell(wx, wy, mat, owner, 95, i % 2 === 0 ? C[5] : C[3]);
            }
          }
        },

        draw(p: any) {
          for (let i = 0; i < 8; i++) {
            const phase = t * 6 + i * 0.8;
            const x = -i * 4.2 + Math.cos(phase) * 2;
            const y = Math.sin(phase) * 4.5;
            const r = Math.max(1.5, 4.5 - i * 0.4);
            if (propulsion === 'W-A01') {
              // East Lung Buoyant Cloud Mist
              p.disc(x, y, r * 1.2, C[6], 0.45);
            } else if (propulsion === 'W-A02') {
              // South Sea Tidal Ribbon & Droplets
              p.circle(x, y, r * 0.8, C[5]);
              p.px(x - 1, y - 1, WHITE);
            } else if (propulsion === 'W-A03') {
              // West Feathered Serpent Slipstream Plume
              p.line(x + 3, y, x - 5, y + (i % 2 ? 2 : -2), C[7]);
            } else {
              // North Linnorm Dual Rime-Ice & Hot-Cinder Wake
              const isFrost = i % 2 === 0;
              if (isFrost) {
                sparkle(p, x, y, 2.8, WHITE, C[5], 0.8);
              } else {
                p.circle(x, y, 2.0, C[3]);
                p.light(x, y, C[3], 0.75);
              }
            }
          }
        },
      };
    },
  };
}

export function createCustomWeaponClashPixelFxModule(
  weapon: WeaponSlotId
): PixelFxModule {
  const defaultPal = [
    '#1e293b',
    '#475569',
    '#64748b',
    '#94a3b8',
    '#cbd5e1',
    '#facc15',
    '#fde047',
    '#fef08a',
    '#ffffff',
  ];

  return {
    meta: {
      name: `Rider Weapon Clash (${weapon})`,
      desc: 'Hitbox-locked Rider melee clash with physical metallic falling-sand sparks.',
      tags: ['joust-ability', 'weapon', 'sand', weapon],
      size: [96, 80],
      origin: [36, 40],
      duration: 0.48,
      loop: false,
      fps: 30,
      bg: 'dark',
      options: {
        palette: defaultPal,
        weaponMaterial: 'MAT-02' as MaterialSlotId,
        seed: 53,
      },
    },
    create(o: Record<string, any>) {
      const C = fit(o.palette ?? defaultPal, 9);
      const matSlot: MaterialSlotId = o.weaponMaterial ?? 'MAT-02';
      const gearMat = materialSlotToGearCellMat(matSlot);
      let t = 0;
      let spawnedSand = false;

      return {
        update(dt: number, opts: Record<string, any>) {
          t += dt;
          const sandMatrix: WorkbookSandMatrix | undefined =
            opts.sandMatrix ?? o.sandMatrix;
          if (sandMatrix && !spawnedSand) {
            spawnedSand = true;
            const gx = (opts.x ?? o.x ?? 0) * 4;
            const gy = (opts.y ?? o.y ?? 0) * 4;
            sandMatrix.spawnPhysicalSpriteDebris(
              gx,
              gy,
              gearMat,
              C[7],
              14,
              140,
              opts.owner ?? o.owner ?? CELL_OWNER_NEUTRAL
            );
          }
        },
        draw(p: any) {
          const u = clamp(t / 0.48);
          const fade = 1 - u;
          p.glow(8, 0, 18 * fade, C[6], 0.9 * fade);
          if (weapon === 'WP-01') {
            // Sky-Lance forward piercing shock-cone
            p.beam(-6, 0, 28 * (0.4 + 0.6 * u), 0, 2.5 * fade, WHITE, fade);
            p.arc(10, 0, 10 * u + 4, 2.0 * fade, -0.85, 0.85, C[6], fade);
          } else if (weapon === 'WP-02') {
            // Warbow bowstring twang arc + crisp sand-arrow streak
            p.arc(2, 0, 11, 2.2 * fade, -1.05, 1.05, C[5], fade);
            p.beam(4 + 14 * u, 0, 22 + 12 * u, 0, 1.8 * fade, WHITE, fade);
            p.circle(22 + 12 * u, 0, 1.6 * fade, C[6]);
          } else if (weapon === 'WP-03') {
            // Warhammer / Flail radial concussion wave
            p.ring(8, 0, 18 * u + 3, C[6], fade);
            p.ring(8, 0, 12 * u + 2, WHITE, fade);
          } else {
            // Broadsword crescent slash arc
            p.arc(4, 0, 16, 3.6 * fade, -1.25, 1.25, C[6], fade);
            p.arc(4, 0, 17, 1.5 * fade, -1.05, 1.05, WHITE, fade);
          }
          if (u < 0.35) {
            flare(p, 10, 0, 11 * (1 - u / 0.35), 0.95, C);
          }
        },
      };
    },
  };
}

// ============================================================================
// 5. ORIGINAL FULL-SCREEN BIOME WEATHER PIXELFX MODULES (300 x 170 ARENA FIT)
// ============================================================================

interface WeatherMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  size: number;
  layer: number; // 0 = far/dim, 1 = mid, 2 = near/bright
}

const BIOME_WEATHER_META: Record<
  EnvironmentId,
  { name: string; desc: string; palette: string[]; seed: number }
> = {
  'ENV-01': {
    name: 'Volcanic Caldera Embers & Ash',
    desc: 'Full-screen rising volcanic embers, heat haze, and drifting obsidian ash.',
    palette: ['#2c0a0a', '#57120e', '#9a2414', '#dc2626', '#f97316', '#fb923c', '#facc15', '#fef08a', '#ffffff'],
    seed: 9101,
  },
  'ENV-02': {
    name: 'Alpine Glacier Snowfall & Aurora',
    desc: 'Full-screen drifting snow flurries, ice crystal glints, and high glacial aurora.',
    palette: ['#082f49', '#0c4a6e', '#0369a1', '#0284c7', '#38bdf8', '#7dd3fc', '#bae6fd', '#e0f2fe', '#ffffff'],
    seed: 9102,
  },
  'ENV-03': {
    name: 'Storm Peaks Rain & Horizon Sheet Lightning',
    desc: 'Full-screen wind-swept rain streaks, storm gusts, and distant sky lightning.',
    palette: ['#0f172a', '#1e293b', '#334155', '#475569', '#64748b', '#38bdf8', '#93c5fd', '#e0f2fe', '#ffffff'],
    seed: 9103,
  },
  'ENV-04': {
    name: 'Acid Canopy Spores & Marsh Mist',
    desc: 'Full-screen canopy shafts, drifting toxic spores, and low glowing marsh mist.',
    palette: ['#052e16', '#14532d', '#166534', '#15803d', '#22c55e', '#4ade80', '#86efac', '#d9f99d', '#ffffff'],
    seed: 9104,
  },
  'ENV-05': {
    name: 'Pastoral Heartland Breeze & Golden Motes',
    desc: 'Full-screen warm meadow wind ribbons, sunlit pollen motes, and gentle fireflies.',
    palette: ['#1e3a1e', '#365314', '#4d7c0f', '#65a30d', '#a3e635', '#facc15', '#fde047', '#fef9c3', '#ffffff'],
    seed: 9105,
  },
  'ENV-06': {
    name: 'Dragon Graveyard Spectral Fog & Bone Ash',
    desc: 'Full-screen drifting catacomb mist, pale bone ash, and faint soul wisps.',
    palette: ['#0f172a', '#1e1b4b', '#312e81', '#475569', '#64748b', '#14b8a6', '#5eead4', '#cbd5e1', '#ffffff'],
    seed: 9106,
  },
  'ENV-P01': {
    name: 'Celestial Spire Sunbeams & Cloud Motes',
    desc: 'Full-screen diagonal golden god-rays, luminous cloud wisps, and halo sparkles.',
    palette: ['#3b2f10', '#713f12', '#a16207', '#ca8a04', '#eab308', '#facc15', '#fde68a', '#fef9c3', '#ffffff'],
    seed: 9107,
  },
  'ENV-P02': {
    name: 'Brimstone Abyss Cinders & Hellfire Haze',
    desc: 'Full-screen rising crimson brimstone cinders, smoky ash streaks, and abyssal glow.',
    palette: ['#2e0518', '#500724', '#881337', '#be123c', '#e11d48', '#f43f5e', '#fb923c', '#fde047', '#ffffff'],
    seed: 9108,
  },
};

export function createCustomBiomeWeatherPixelFxModule(
  envId: EnvironmentId
): PixelFxModule {
  const cfg = BIOME_WEATHER_META[envId];

  return {
    meta: {
      name: cfg.name,
      desc: cfg.desc,
      tags: ['joust-weather', 'biome', envId],
      size: [300, 170],
      origin: [150, 85],
      duration: 6.0,
      loop: true,
      fps: 30,
      bg: 'dark',
      options: {
        palette: cfg.palette,
        seed: cfg.seed,
      },
    },
    create(o: Record<string, any>) {
      const C = fit(o.palette ?? cfg.palette, 9);
      const r = new Rng(o.seed ?? cfg.seed);
      let t = 0;

      const count =
        envId === 'ENV-03'
          ? 76
          : envId === 'ENV-02'
          ? 68
          : envId === 'ENV-01' || envId === 'ENV-P02'
          ? 56
          : 48;

      const motes: WeatherMote[] = [];
      for (let i = 0; i < count; i++) {
        const layer = i % 3;
        const speedScale = layer === 0 ? 0.55 : layer === 1 ? 0.9 : 1.3;
        let vx = 0;
        let vy = 0;

        if (envId === 'ENV-01' || envId === 'ENV-P02') {
          vx = r.range(-10, 14) * speedScale;
          vy = r.range(-26, -11) * speedScale;
        } else if (envId === 'ENV-02') {
          vx = r.range(10, 26) * speedScale;
          vy = r.range(14, 30) * speedScale;
        } else if (envId === 'ENV-03') {
          vx = r.range(48, 76) * speedScale;
          vy = r.range(92, 138) * speedScale;
        } else if (envId === 'ENV-04') {
          vx = r.range(-8, 8) * speedScale;
          vy = r.range(-8, 6) * speedScale;
        } else if (envId === 'ENV-05') {
          vx = r.range(12, 28) * speedScale;
          vy = r.range(-5, 6) * speedScale;
        } else if (envId === 'ENV-06') {
          vx = r.range(-12, 10) * speedScale;
          vy = r.range(-10, -2) * speedScale;
        } else {
          // ENV-P01 Heaven
          vx = r.range(8, 18) * speedScale;
          vy = r.range(-6, 5) * speedScale;
        }

        motes.push({
          x: r.range(-150, 150),
          y: r.range(-84, 74),
          vx,
          vy,
          phase: r.range(0, Math.PI * 2),
          size: layer === 2 ? 1.2 : 0.85,
          layer,
        });
      }

      // Helper to wrap smoothly inside the full 300x170 framebuffer
      const wrapMote = (m: WeatherMote) => {
        if (m.x < -152) m.x += 304;
        if (m.x > 152) m.x -= 304;
        if (m.y < -86) m.y += 162;
        if (m.y > 76) m.y -= 162;
      };

      return {
        update(dt: number) {
          t += dt;
          for (let i = 0; i < motes.length; i++) {
            const m = motes[i];
            const sway =
              envId === 'ENV-02' || envId === 'ENV-05' || envId === 'ENV-04'
                ? Math.sin(t * 1.8 + m.phase) * 9
                : envId === 'ENV-01' || envId === 'ENV-P02'
                ? Math.sin(t * 2.6 + m.phase) * 7
                : 0;
            m.x += (m.vx + sway) * dt;
            m.y += m.vy * dt;
            wrapMote(m);
          }
        },
        draw(p: any) {
          if (envId === 'ENV-01' || envId === 'ENV-P02') {
            // Subtle warm volcanic / abyssal horizon glow along bottom edge
            const glowCol = envId === 'ENV-P02' ? C[5] : C[4];
            for (let gx = -132; gx <= 132; gx += 44) {
              const pulse = 0.24 + 0.08 * Math.sin(t * 2.4 + gx * 0.05);
              p.glow(gx, 72, 26, glowCol, pulse);
            }
            for (let i = 0; i < motes.length; i++) {
              const m = motes[i];
              const flicker = 0.55 + 0.45 * Math.sin(t * 7 + m.phase);
              if (m.layer === 0) {
                // Dim drifting volcanic ash speck
                p.px(m.x, m.y, C[1]);
              } else if (m.layer === 1) {
                p.px(m.x, m.y, C[5]);
                if (flicker > 0.78) {
                  p.glow(m.x, m.y, 2.2, C[5], 0.35);
                }
              } else {
                // Bright rising ember with 1-px vertical streak
                p.px(m.x, m.y, flicker > 0.65 ? C[7] : C[6]);
                p.px(m.x - m.vx * 0.03, m.y + 1, C[4]);
                p.glow(m.x, m.y, 3.0, C[6], 0.45 * flicker);
              }
            }
          } else if (envId === 'ENV-02') {
            // High subtle glacial aurora ribbon near top of sky
            for (let ax = -135; ax <= 135; ax += 18) {
              const ay = -66 + Math.sin(ax * 0.04 + t * 0.9) * 7;
              const aPulse = 0.14 + 0.06 * Math.sin(t * 1.4 + ax * 0.07);
              p.glow(ax, ay, 14, ax % 36 === 0 ? C[5] : C[4], aPulse);
            }
            // Full-screen layered snowflakes
            for (let i = 0; i < motes.length; i++) {
              const m = motes[i];
              if (m.layer === 0) {
                p.px(m.x, m.y, C[5]);
              } else if (m.layer === 1) {
                p.px(m.x, m.y, C[7]);
              } else {
                const twinkle = Math.sin(t * 4.5 + m.phase) > 0.5;
                p.px(m.x, m.y, WHITE);
                if (twinkle) {
                  p.px(m.x + 1, m.y, C[6]);
                  p.glow(m.x, m.y, 2.4, C[6], 0.35);
                }
              }
            }
          } else if (envId === 'ENV-03') {
            // Periodic distant horizon sheet-lightning flash in upper sky
            const cycle = t % 4.5;
            if (cycle > 4.05 && cycle < 4.35) {
              const flash = Math.sin(((cycle - 4.05) / 0.3) * Math.PI);
              const bx = -70 + ((Math.floor(t / 4.5) * 97) % 140);
              p.glow(bx, -64, 42, C[6], 0.38 * flash);
              if (flash > 0.55) {
                const boltPath = bolt(
                  new Rng(Math.floor(t / 4.5) * 97 + 13),
                  bx,
                  -84,
                  bx + 14,
                  -44,
                  { jag: 0.15, depth: 4 }
                );
                p.polyline(boltPath, C[7], 0.9 * flash);
              }
            }
            // Subtle wind streaks & diagonal storm rain across full 300px width
            for (let i = 0; i < motes.length; i++) {
              const m = motes[i];
              const len = m.layer === 2 ? 4.5 : m.layer === 1 ? 3.2 : 2.0;
              const col = m.layer === 2 ? C[7] : m.layer === 1 ? C[6] : C[4];
              p.line(m.x, m.y, m.x - len * 0.48, m.y - len, col);
            }
          } else if (envId === 'ENV-04') {
            // Filtered emerald canopy light shafts & drifting marsh spores
            for (let sx = -105; sx <= 105; sx += 70) {
              const sway = Math.sin(t * 0.7 + sx) * 4;
              p.beam(sx + sway, -84, sx + 22 + sway, 10, 6, C[4], 0.08);
            }
            for (let i = 0; i < motes.length; i++) {
              const m = motes[i];
              const pulse = 0.45 + 0.55 * Math.sin(t * 3.1 + m.phase);
              p.px(m.x, m.y, m.layer === 2 ? C[7] : C[5]);
              if (m.layer === 2 && pulse > 0.6) {
                p.glow(m.x, m.y, 3.0, C[5], 0.38 * pulse);
              }
            }
          } else if (envId === 'ENV-05') {
            // Pastoral sunlit breeze ribbons + gentle drifting golden pollen/fireflies
            for (let b = 0; b < 3; b++) {
              const bx = (((t * (26 + b * 8) + b * 110) % 340) - 170);
              const by = -42 + b * 36 + Math.sin(t * 1.6 + b) * 6;
              p.line(bx - 12, by, bx + 12, by - 1, C[7]);
            }
            for (let i = 0; i < motes.length; i++) {
              const m = motes[i];
              const pulse = 0.4 + 0.6 * Math.sin(t * 4.2 + m.phase);
              if (m.layer === 2) {
                p.px(m.x, m.y, C[7]);
                p.glow(m.x, m.y, 3.2, C[6], 0.45 * pulse);
              } else {
                p.px(m.x, m.y, C[5]);
              }
            }
          } else if (envId === 'ENV-06') {
            // Dragon Graveyard: low spectral mist glow + ascending pale bone ash & soul motes
            for (let gx = -120; gx <= 120; gx += 60) {
              const drift = Math.sin(t * 0.8 + gx * 0.04) * 10;
              p.glow(gx + drift, 62, 24, C[5], 0.16);
            }
            for (let i = 0; i < motes.length; i++) {
              const m = motes[i];
              const pulse = 0.4 + 0.6 * Math.sin(t * 2.5 + m.phase);
              if (m.layer === 2) {
                p.px(m.x, m.y, C[6]);
                p.glow(m.x, m.y, 3.4, C[5], 0.38 * pulse);
              } else {
                p.px(m.x, m.y, C[7]);
              }
            }
          } else {
            // ENV-P01 Heaven: Soft diagonal golden sunbeams + floating celestial dust sparkles
            for (let sx = -120; sx <= 100; sx += 55) {
              const shimmer = 0.08 + 0.03 * Math.sin(t * 1.3 + sx * 0.05);
              p.beam(sx, -85, sx + 52, 55, 8, C[7], shimmer);
            }
            for (let i = 0; i < motes.length; i++) {
              const m = motes[i];
              const twinkle = Math.sin(t * 3.8 + m.phase);
              if (m.layer === 2 && twinkle > 0.55) {
                sparkle(p, m.x, m.y, 2.2, WHITE, C[6]);
              } else {
                p.px(m.x, m.y, m.layer === 0 ? C[5] : C[7]);
              }
            }
          }
        },
      };
    },
  };
}

// ============================================================================
// 7. HITBOX-LOCKED REACTION PIXELFX & SPATIAL COALESCER (SECTION 11)
// ============================================================================

export type { ReactionBurstKind } from '../simulation/WorkbookSandMatrix';
import type { ReactionBurstKind } from '../simulation/WorkbookSandMatrix';

/** 300x170 sand grid -> 1200x680 combat arena */
export const SAND_TO_CANVAS_SCALE = 4;

export interface ReactionPixelFxConfig {
  kind: ReactionBurstKind;
  displayName: string;
  /** Radius in 300x170 sand grid cells */
  sandRadiusCells: number;
  /** Exact combat hitbox radius in 1200x680 canvas pixels (sandRadiusCells * 4) */
  hitboxRadiusPx: number;
  durationMs: number;
  baseDamage: number;
  poiseDamage: number;
  knockbackImpulse: number;
  cameraShakePx: number;
}

export const REACTION_PIXELFX_CONFIGS: Record<ReactionBurstKind, ReactionPixelFxConfig> = {
  NAPALM_POP: {
    kind: 'NAPALM_POP',
    displayName: 'Napalm Flash',
    sandRadiusCells: 6,
    hitboxRadiusPx: 24,
    durationMs: 220,
    baseDamage: 14,
    poiseDamage: 18,
    knockbackImpulse: 140,
    cameraShakePx: 2,
  },
  SPARK_OIL_BLAST: {
    kind: 'SPARK_OIL_BLAST',
    displayName: 'Spark-Oil Detonation',
    sandRadiusCells: 8,
    hitboxRadiusPx: 32,
    durationMs: 260,
    baseDamage: 22,
    poiseDamage: 28,
    knockbackImpulse: 210,
    cameraShakePx: 3,
  },
  FUME_BURST: {
    kind: 'FUME_BURST',
    displayName: 'Volatile Fume Ignition',
    sandRadiusCells: 10,
    hitboxRadiusPx: 40,
    durationMs: 300,
    baseDamage: 26,
    poiseDamage: 32,
    knockbackImpulse: 240,
    cameraShakePx: 4,
  },
  ECLIPSE_FLASH: {
    kind: 'ECLIPSE_FLASH',
    displayName: 'Celestial Eclipse',
    sandRadiusCells: 12,
    hitboxRadiusPx: 48,
    durationMs: 340,
    baseDamage: 34,
    poiseDamage: 45,
    knockbackImpulse: 310,
    cameraShakePx: 5,
  },
  OBSIDIAN_CRUST: {
    kind: 'OBSIDIAN_CRUST',
    displayName: 'Thermal Quench',
    sandRadiusCells: 5,
    hitboxRadiusPx: 20,
    durationMs: 180,
    baseDamage: 8,
    poiseDamage: 15,
    knockbackImpulse: 90,
    cameraShakePx: 1,
  },
};

export const CELESTIAL_ECLIPSE_COLORS = {
  coreFill: '#1B0C2E',
  innerRing: '#7A3EB1',
  outerCorona: '#FFF4B8',
  sparkle: '#FFFFFF',
} as const;

export interface ActiveReactionBurst {
  id: number;
  kind: ReactionBurstKind;
  /** Center X in 300x170 sand grid coordinates */
  sandX: number;
  /** Center Y in 300x170 sand grid coordinates */
  sandY: number;
  /** Spawn timestamp in simulation milliseconds */
  spawnedAtMs: number;
  /** Owner ID (0 = environment/neutral, 1 = player, 2 = enemy) */
  ownerId: number;
  /** Tracks entity IDs already damaged by this burst so each burst hits at most once */
  hitEntityIds: Set<string>;
}

/**
 * Coalesces cell-level reaction events on a 12x12 sand-cell spatial bucket
 * with an 80ms cooldown so a burning oil slick produces 1-3 crisp bursts
 * instead of dozens of overlapping explosions per frame.
 */
export class ReactionBurstCoalescer {
  private lastBurstTimeByBucket = new Map<number, number>();
  private nextBurstId = 1;
  private readonly bucketSizeCells = 12;
  private readonly cooldownMs = 80;
  private readonly maxBurstsPerFrame = 4;

  public trySpawnBursts(
    candidates: ReadonlyArray<{ kind: ReactionBurstKind; x: number; y: number; owner: number }>,
    nowMs: number
  ): ActiveReactionBurst[] {
    const spawned: ActiveReactionBurst[] = [];

    for (const c of candidates) {
      if (spawned.length >= this.maxBurstsPerFrame) break;

      const bx = (c.x / this.bucketSizeCells) | 0;
      const by = (c.y / this.bucketSizeCells) | 0;
      const bucketKey = (by << 8) | bx;

      const lastTime = this.lastBurstTimeByBucket.get(bucketKey) ?? -9999;
      if (nowMs - lastTime < this.cooldownMs) continue;

      this.lastBurstTimeByBucket.set(bucketKey, nowMs);
      spawned.push({
        id: this.nextBurstId++,
        kind: c.kind,
        sandX: c.x,
        sandY: c.y,
        spawnedAtMs: nowMs,
        ownerId: c.owner,
        hitEntityIds: new Set<string>(),
      });
    }

    return spawned;
  }

  public reset(): void {
    this.lastBurstTimeByBucket.clear();
  }
}

/**
 * Pure hitbox evaluation for active reaction bursts against any combatant circle
 * in 1200x680 canvas coordinates, respecting horizontal arena wrap-around (1200px).
 */
export function evaluateReactionBurstHit(
  burst: ActiveReactionBurst,
  entityId: string,
  entityCanvasX: number,
  entityCanvasY: number,
  entityHitboxRadiusPx: number,
  arenaWidthPx = 1200
): {
  hit: boolean;
  damage: number;
  poiseDamage: number;
  impulseX: number;
  impulseY: number;
} {
  if (burst.hitEntityIds.has(entityId)) {
    return { hit: false, damage: 0, poiseDamage: 0, impulseX: 0, impulseY: 0 };
  }

  const cfg = REACTION_PIXELFX_CONFIGS[burst.kind];
  const burstCanvasX = burst.sandX * SAND_TO_CANVAS_SCALE;
  const burstCanvasY = burst.sandY * SAND_TO_CANVAS_SCALE;

  // Shortest wrapped horizontal distance on 1200px wide arena
  let dx = entityCanvasX - burstCanvasX;
  if (dx > arenaWidthPx * 0.5) dx -= arenaWidthPx;
  if (dx < -arenaWidthPx * 0.5) dx += arenaWidthPx;

  const dy = entityCanvasY - burstCanvasY;
  const distSq = dx * dx + dy * dy;
  const combinedRadius = cfg.hitboxRadiusPx + entityHitboxRadiusPx;

  if (distSq > combinedRadius * combinedRadius) {
    return { hit: false, damage: 0, poiseDamage: 0, impulseX: 0, impulseY: 0 };
  }

  burst.hitEntityIds.add(entityId);

  const dist = Math.max(1, Math.sqrt(distSq));
  const falloff = Math.max(0.5, 1 - dist / (combinedRadius * 1.25));
  const nx = dx / dist;
  const ny = dy / dist;

  return {
    hit: true,
    damage: Math.round(cfg.baseDamage * falloff),
    poiseDamage: Math.round(cfg.poiseDamage * falloff),
    impulseX: nx * cfg.knockbackImpulse * falloff,
    impulseY: (ny - 0.25) * cfg.knockbackImpulse * falloff,
  };
}

/**
 * Renders active hitbox-locked reaction bursts onto the 1200x680 arena canvas.
 * The visual outer ring of each burst matches `cfg.hitboxRadiusPx` (`sandRadiusCells * 4`).
 */
export function drawActiveReactionBursts(
  ctx: CanvasRenderingContext2D,
  bursts: readonly ActiveReactionBurst[],
  nowMs: number
): void {
  if (bursts.length === 0) return;
  ctx.save();
  for (const b of bursts) {
    const cfg = REACTION_PIXELFX_CONFIGS[b.kind];
    const elapsed = Math.max(0, nowMs - b.spawnedAtMs);
    const u = Math.min(1, elapsed / cfg.durationMs);
    if (u >= 1) continue;

    const cx = b.sandX * SAND_TO_CANVAS_SCALE;
    const cy = b.sandY * SAND_TO_CANVAS_SCALE;
    const r = cfg.hitboxRadiusPx * (0.4 + 0.6 * Math.pow(u, 0.45));
    const alpha = 1 - u;

    ctx.globalAlpha = alpha;
    if (b.kind === 'ECLIPSE_FLASH') {
      // Celestial Eclipse: dark violet core -> purple inner ring -> gold-white corona at exact hitboxRadiusPx
      ctx.fillStyle = CELESTIAL_ECLIPSE_COLORS.coreFill;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = CELESTIAL_ECLIPSE_COLORS.innerRing;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = CELESTIAL_ECLIPSE_COLORS.outerCorona;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (b.kind === 'SPARK_OIL_BLAST') {
      ctx.fillStyle = 'rgba(255, 232, 56, 0.28)';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.75, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#FFFFB8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (b.kind === 'FUME_BURST') {
      ctx.fillStyle = 'rgba(182, 255, 102, 0.26)';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#8EFF1A';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (b.kind === 'OBSIDIAN_CRUST') {
      ctx.strokeStyle = '#A855F7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // NAPALM_POP
      ctx.fillStyle = 'rgba(255, 107, 26, 0.28)';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#FFE680';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Compact, proportionate impact & shatter PixelFX module that replaces stock
 * `'spawn/shatter-death'`, `'ice/ice-shatter'`, and `'ice/icicle-fall'` so cellular
 * reactions and impacts never spawn giant 172x96 ice crystal blocks across the arena.
 */
export function createCustomCompactShatterPixelFxModule(
  kind: 'CRYO_GLINT' | 'BONE_BURST' | 'ALCHEMICAL_POP'
): PixelFxModule {
  const defaultPalette =
    kind === 'CRYO_GLINT'
      ? [
          '#0c4a6e',
          '#0369a1',
          '#0284c7',
          '#38bdf8',
          '#7dd3fc',
          '#bae6fd',
          '#e0f2fe',
          '#f0f9ff',
          '#ffffff',
        ]
      : kind === 'BONE_BURST'
      ? [
          '#292524',
          '#44403c',
          '#57534e',
          '#78716c',
          '#a8a29e',
          '#d6d3d1',
          '#e7e5e4',
          '#f5f5f4',
          '#2dd4bf',
        ]
      : [
          '#450a0a',
          '#7c2d12',
          '#b45309',
          '#d97706',
          '#f97316',
          '#fb923c',
          '#facc15',
          '#fef08a',
          '#ffffff',
        ];

  return {
    meta: {
      name: `Dragon Joust Compact Impact (${kind})`,
      desc: 'Proportionate pixel-art splinter/spark burst without giant ice crystal blocks.',
      tags: ['joust-impact', kind.toLowerCase()],
      size: [48, 48],
      origin: [24, 24],
      duration: 0.34,
      loop: false,
      fps: 30,
      bg: 'dark',
      options: {
        palette: defaultPalette,
        seed: 41,
      },
    },
    create(o: Record<string, any>) {
      const C = fit(o.palette ?? defaultPalette, 9);
      const r = new Rng(o.seed ?? 41);
      let t = 0;

      const splinters = Array.from({ length: 6 }, (_, i) => {
        const ang = (i / 6) * Math.PI * 2 + r.range(-0.25, 0.25);
        return {
          vx: Math.cos(ang) * r.range(10, 22),
          vy: Math.sin(ang) * r.range(10, 22) - 3,
          len: r.range(1.2, 2.2),
        };
      });

      return {
        update(dt: number) {
          t += dt;
        },
        draw(p: any, _tt?: number, opts: Record<string, any> = o) {
          const u = clamp(t / 0.34);
          if (u >= 1) return;
          const fade = 1 - u;
          const gx = opts?.x ?? o.x ?? 0;
          const gy = opts?.y ?? o.y ?? 0;

          p.place(gx, gy, false, 0);
          p.glow(0, 0, 5.5 * fade, C[5], 0.55 * fade);
          if (u < 0.35) {
            p.ring(0, 0, (2.2 + u * 9) * fade, C[7], 0.75 * fade);
          }

          for (const sp of splinters) {
            const sx = sp.vx * u;
            const sy = sp.vy * u + u * u * 7;
            p.px(sx, sy, C[8]);
            p.px(sx * 0.85, sy * 0.85, C[5]);
          }
        },
      };
    },
  };
}
