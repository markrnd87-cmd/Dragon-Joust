/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon Joust — Workbook-Locked Cellular Falling-Sand & PixelFX Simulation Engine (v3.1)
 *
 * Pack each cell in `cells: Uint32Array` as:
 *   [8-bit MaterialID (bits 0..7) | 8-bit Temp/Charge/Owner (bits 8..15) | 8-bit Lifetime/Variant (bits 16..23) | 1-bit UpdatedClock (bit 24)]
 *
 * Every material maps directly to the Dragon Joust v3.1 Workbook:
 * - Axis Y Dragon Elements (12 Mortal + 2 Planar, including Y-M04 Tiger Stripe dual-color alternation)
 * - Axis Z Breath Geometries (Z-01 Cone, Z-02 Screen-Wrapping DDA Beam, Z-03 Mortar Orb, Z-04 Lingering Cloud)
 * - Axis W Noble Aura Wakes (W-A01 Cloud Mist, W-A02 Sea Water, W-A03 Wind Plume, W-A04 Rime Ash)
 * - Axis LH Left-Hand Relics (LH-01 Relic Ward Shield, LH-02 Orbiting Satellites, LH-03 Vertical Staff, LH-04 DDA Javelin)
 * - Section 3.5 Rider Gear Metallurgy (MAT-01 Bronze, MAT-02 Silver, MAT-03 Super-Conductive Gold, MAT-04 Insulated Dragon Bone)
 * - Section 5.1 8 Biome Environments (ENV-01..ENV-P02)
 * - Prism Invariants P1 (Bone Conservation), P2 (Floating Crown Buoyancy), P12 (Seeded Determinism)
 */

import { hex, PixelFxFrame } from 'pixelfx';
import {
  ColorSlotId,
  EnvironmentId,
  GemElement,
  HeadSlotId,
  LeftHandFormId,
  MaterialSlotId,
  PropulsionSlotId,
} from '../game/types';

// ============================================================================
// 32-BIT CELL BIT LAYOUT & SPARE UPPER BITS (SECTION 7.1)
// ============================================================================
export const MAT_MASK = 0xff;
export const OWNER_SHIFT = 8;
export const LIFE_SHIFT = 16;
export const CLOCK_BIT = 1 << 24;
export const FLAG_SUSPENDED = 1 << 25; // Zero-G suspension via ArcaneAether (Y-R03)
export const FLAG_ELECTRIFIED = 1 << 26; // Conductive charge via Lightning (Y-C03)
export const SHADE_SHIFT = 27;
export const SHADE_MASK = 0x3 << SHADE_SHIFT;

export enum CellMat {
  Empty = 0,
  // Dragon Axis Y Elements (12 Mortal + 2 Planar)
  Fire = 1, // Y-C01 Fire / GEM-01
  CinderAsh = 2, // Y-C01 byproduct / W-A04 / Y-M01
  Frost = 3, // Y-C02 Ice / GEM-02
  RimeIce = 4, // Y-C02 frozen water / ENV-02
  Lightning = 5, // Y-C03 Lightning / GEM-03
  VenomAcid = 6, // Y-C04 Acid / GEM-04
  Acid = 6, // Spec alias for VenomAcid
  HolyLight = 7, // Y-R01 Holy / GEM-05
  DarkShadow = 8, // Y-R02 Dark (Buoyant Combustible Shadow Pitch) / GEM-06
  ShadowPitch = 8, // Spec alias for DarkShadow
  Hellfire = 9, // Y-P02 Demon secondary / W-P02
  ArcaneAether = 10, // Y-R03 Arcane / GEM-07
  GhostMist = 11, // Y-R04 Ghost / GEM-08

  // Axis W Noble Aura Wakes
  CloudMist = 12, // W-A01 East Lung
  SeaWater = 13, // W-A02 South Sea Dragon / Water Hub
  Water = 13, // Spec alias for SeaWater
  WindPlume = 14, // W-A03 West Feathered Serpent
  Steam = 15, // Fire + Water/Ice phase change

  // Section 5.1 Biome Terrain & Hazards (ENV-01..ENV-P02)
  Basalt = 16, // ENV-01 / ENV-05 solid stone
  Stone = 16, // Spec alias for Basalt
  CrackedBasalt = 17, // ENV-01 smashable by Drake (X-C01) / Linnorm (X-N04)
  Lava = 18, // Y-P02 Demon Brimstone Lava / ENV-01 & ENV-P02 floor hazard
  ThermalUpdraft = 19, // ENV-01 / ENV-03 / ENV-P01 lift column
  TimberBough = 20, // ENV-04 blocks vertical LH-03 Staff strikes
  Obsidian = 21, // Lava + Water crust / ENV-P02 crumbling platform
  CloudLedge = 22, // ENV-P01 cycling solid/translucent platform

  // Section 3.5 Rider Gear Material Masks & Physical Sprite Pixels (Transient per-frame stamps)
  GearBronze = 23, // MAT-01 (1.15x weight, conductive)
  GearSilver = 24, // MAT-02 (1.00x weight, conductive, bane vs Dark/Undead/Demon)
  GearGold = 25, // MAT-03 (1.40x weight, SUPER-CONDUCTIVE vs Lightning)
  GearDragonBone = 26, // MAT-04 (0.60x weight, insulated, acid-immune)
  RelicWard = 27, // LH-01 Shield parry/ward barrier

  // Physical Dragon / Monster Body Pixels & Protected Invariant Tokens (P1, P2)
  DragonBody = 28, // Generic Monster / fallback physical voxel stamped per-frame
  CrownToken = 29, // P2 Invulnerable Floating Crown anchor pixel
  BoneToken = 30, // P1 Invulnerable Intact Remains / Sheep pickup pixel
  IcicleShard = 31, // ENV-02 Falling high-damage icicle crystal

  // Axis-Y Color-Specific "Dragon Sand" Body & Wing Materials (Transient living voxels)
  DragonSandCrimson = 32, // Y-C01 Fire
  DragonSandCobalt = 33, // Y-C02 Ice
  DragonSandGold = 34, // Y-C03 Lightning
  DragonSandEmerald = 35, // Y-C04 Acid
  DragonSandHoly = 36, // Y-R01 Holy
  DragonSandDark = 37, // Y-R02 Dark
  DragonSandArcane = 38, // Y-R03 Arcane
  DragonSandGhost = 39, // Y-R04 Ghost
  DragonSandSkeleton = 40, // Y-M01 Skeleton
  DragonSandStarVoid = 41, // Y-M02 Star Void
  DragonSandMetal = 42, // Y-M03 Metal
  DragonSandTiger = 43, // Y-M04 Dual-Element
  DragonSandAngel = 44, // Y-P01 Angel
  DragonSandDemon = 45, // Y-P02 Demon

  // Physical Arena Resource & Gem Sand Sprite Materials
  GemCrystal = 46, // GEM-01..GEM-08 crystalline sand sprite
  SheepWool = 47, // Live wandering/skipping Sheep wool sand
  RoastLamb = 48, // Roasted sheep meal sand sprite
  InvulnMetal = 49, // MET-01..MET-06 invulnerable coins & ingots

  // Elemental Overhaul Expanded Cellular Materials (Section 7.2)
  BoneShrapnel = 50, // Y-M01 Skeleton heavy calcified bone grit
  ToxicVapor = 51, // Y-C04 Acid + Water/Timber flammable rising fumes
  VoidMotes = 52, // Y-M02 Star Void zero-G hazard-erasing motes
  CelestialLight = 53, // Y-P01 Angel planar purifying light
  Oil = 54, // Buoyant combustible oil slick
  PackedSnow = 55, // Frost + Steam condensed snow powder
  MoltenSlag = 56, // Y-M03 Metal heavy conductive metallic grit
  Smoke = 57, // Rising dark smoke from smothered fire / burning oil
}

export { CellMat as Mat };

export function hexToAbgr(hexStr: string, alpha = 0xff): number {
  const clean = hexStr.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) & 0xff;
  const g = parseInt(clean.slice(2, 4), 16) & 0xff;
  const b = parseInt(clean.slice(4, 6), 16) & 0xff;
  return ((alpha & 0xff) << 24) | (b << 16) | (g << 8) | r;
}

export type MatState = 'empty' | 'gas' | 'hover' | 'liquid' | 'powder' | 'solid' | 'instant';

export interface MatProps {
  id: CellMat;
  name: string;
  density: number;
  state: MatState;
  defaultLife: number;
  colors: [number, number, number];
  surfaceGlint?: number;
  conductive: boolean;
  combustible: boolean;
  voidErasable: boolean;
  suspendable: boolean;
}

export const MAT_PROPS: Record<number, MatProps> = {
  [CellMat.Empty]: {
    id: CellMat.Empty,
    name: 'Empty',
    density: 20,
    state: 'empty',
    defaultLife: 0,
    colors: [0x00000000, 0x00000000, 0x00000000],
    conductive: false,
    combustible: false,
    voidErasable: false,
    suspendable: false,
  },
  [CellMat.Fire]: {
    id: CellMat.Fire,
    name: 'Fire',
    density: 12,
    state: 'gas',
    defaultLife: 38,
    colors: [hexToAbgr('#E03E24'), hexToAbgr('#FF6B1A'), hexToAbgr('#FFD2A6')],
    conductive: false,
    combustible: false,
    voidErasable: true,
    suspendable: true,
  },
  [CellMat.CinderAsh]: {
    id: CellMat.CinderAsh,
    name: 'Cinder Ash',
    density: 34,
    state: 'powder',
    defaultLife: 180,
    colors: [hexToAbgr('#44403C'), hexToAbgr('#78716C'), hexToAbgr('#F97316')],
    conductive: false,
    combustible: false,
    voidErasable: true,
    suspendable: true,
  },
  [CellMat.Smoke]: {
    id: CellMat.Smoke,
    name: 'Smoke',
    density: 5,
    state: 'gas',
    defaultLife: 65,
    colors: [hexToAbgr('#27272A', 0xb0), hexToAbgr('#3F3F46', 0xb0), hexToAbgr('#52525B', 0xb0)],
    conductive: false,
    combustible: false,
    voidErasable: true,
    suspendable: false,
  },
  [CellMat.Frost]: {
    id: CellMat.Frost,
    name: 'Frost',
    density: 75,
    state: 'powder',
    defaultLife: 140,
    colors: [hexToAbgr('#5EC8F2'), hexToAbgr('#A5F3FC'), hexToAbgr('#FFFFFF')],
    conductive: false,
    combustible: false,
    voidErasable: true,
    suspendable: true,
  },
  [CellMat.PackedSnow]: {
    id: CellMat.PackedSnow,
    name: 'Packed Snow',
    density: 70,
    state: 'powder',
    defaultLife: 170,
    colors: [hexToAbgr('#E0F2FE'), hexToAbgr('#F0F9FF'), hexToAbgr('#FFFFFF')],
    conductive: false,
    combustible: false,
    voidErasable: true,
    suspendable: true,
  },
  [CellMat.RimeIce]: {
    id: CellMat.RimeIce,
    name: 'Rime Ice',
    density: 255,
    state: 'solid',
    defaultLife: 255,
    colors: [hexToAbgr('#1E4E6E'), hexToAbgr('#38BDF8'), hexToAbgr('#BAE6FD')],
    conductive: false,
    combustible: false,
    voidErasable: false,
    suspendable: false,
  },
  [CellMat.Lightning]: {
    id: CellMat.Lightning,
    name: 'Lightning Arc',
    density: 20,
    state: 'instant',
    defaultLife: 6,
    colors: [hexToAbgr('#FFE838'), hexToAbgr('#FEF08A'), hexToAbgr('#FFFFFF')],
    conductive: true,
    combustible: false,
    voidErasable: true,
    suspendable: false,
  },
  [CellMat.VenomAcid]: {
    id: CellMat.VenomAcid,
    name: 'Acid',
    density: 60,
    state: 'liquid',
    defaultLife: 210,
    colors: [hexToAbgr('#2B7A3D'), hexToAbgr('#65A30D'), hexToAbgr('#8EFF1A')],
    surfaceGlint: hexToAbgr('#C8FF66'),
    conductive: true,
    combustible: false,
    voidErasable: true,
    suspendable: true,
  },
  [CellMat.ToxicVapor]: {
    id: CellMat.ToxicVapor,
    name: 'Toxic Vapor',
    density: 10,
    state: 'gas',
    defaultLife: 80,
    colors: [hexToAbgr('#4D7C0F', 0xc0), hexToAbgr('#84CC16', 0xc0), hexToAbgr('#bef264', 0xc0)],
    conductive: false,
    combustible: true,
    voidErasable: true,
    suspendable: false,
  },
  [CellMat.HolyLight]: {
    id: CellMat.HolyLight,
    name: 'Holy Light',
    density: 8,
    state: 'gas',
    defaultLife: 50,
    colors: [hexToAbgr('#F5C542'), hexToAbgr('#FFF3A1'), hexToAbgr('#FFFFFF')],
    conductive: false,
    combustible: false,
    voidErasable: true,
    suspendable: false,
  },
  [CellMat.DarkShadow]: {
    id: CellMat.DarkShadow,
    name: 'Shadow Pitch',
    density: 32,
    state: 'liquid',
    defaultLife: 220,
    colors: [hexToAbgr('#180D2B'), hexToAbgr('#2B1747'), hexToAbgr('#4C1D95')],
    surfaceGlint: hexToAbgr('#8E54CC'),
    conductive: false,
    combustible: true,
    voidErasable: true,
    suspendable: true,
  },
  [CellMat.Oil]: {
    id: CellMat.Oil,
    name: 'Oil',
    density: 28,
    state: 'liquid',
    defaultLife: 220,
    colors: [hexToAbgr('#292018'), hexToAbgr('#3D2F22'), hexToAbgr('#52402E')],
    surfaceGlint: hexToAbgr('#78634A'),
    conductive: false,
    combustible: true,
    voidErasable: true,
    suspendable: true,
  },
  [CellMat.ArcaneAether]: {
    id: CellMat.ArcaneAether,
    name: 'Arcane Aether',
    density: 20,
    state: 'hover',
    defaultLife: 75,
    colors: [hexToAbgr('#9333EA'), hexToAbgr('#D946EF'), hexToAbgr('#80FFEA')],
    conductive: false,
    combustible: false,
    voidErasable: true,
    suspendable: false,
  },
  [CellMat.GhostMist]: {
    id: CellMat.GhostMist,
    name: 'Ghost Mist',
    density: 16,
    state: 'gas',
    defaultLife: 85,
    colors: [hexToAbgr('#164E63', 0xb8), hexToAbgr('#47B8A6', 0xb8), hexToAbgr('#A7F3D0', 0xb8)],
    conductive: false,
    combustible: false,
    voidErasable: true,
    suspendable: false,
  },
  [CellMat.CloudMist]: {
    id: CellMat.CloudMist,
    name: 'Cloud Mist',
    density: 14,
    state: 'gas',
    defaultLife: 110,
    colors: [hexToAbgr('#CBD5E1', 0xd0), hexToAbgr('#E2E8F0', 0xd0), hexToAbgr('#F8FAFC', 0xd0)],
    conductive: false,
    combustible: false,
    voidErasable: true,
    suspendable: false,
  },
  [CellMat.SeaWater]: {
    id: CellMat.SeaWater,
    name: 'Water',
    density: 50,
    state: 'liquid',
    defaultLife: 240,
    colors: [hexToAbgr('#1D4ED8'), hexToAbgr('#2563EB'), hexToAbgr('#3B82F6')],
    surfaceGlint: hexToAbgr('#91C8FF'),
    conductive: true,
    combustible: false,
    voidErasable: true,
    suspendable: true,
  },
  [CellMat.WindPlume]: {
    id: CellMat.WindPlume,
    name: 'Wind Plume',
    density: 15,
    state: 'gas',
    defaultLife: 40,
    colors: [hexToAbgr('#94A3B8', 0xa0), hexToAbgr('#E2E8F0', 0xa0), hexToAbgr('#FFFFFF', 0xa0)],
    conductive: false,
    combustible: false,
    voidErasable: true,
    suspendable: false,
  },
  [CellMat.Steam]: {
    id: CellMat.Steam,
    name: 'Steam',
    density: 3,
    state: 'gas',
    defaultLife: 55,
    colors: [hexToAbgr('#94A3B8', 0xb8), hexToAbgr('#CBD5E1', 0xb8), hexToAbgr('#F1F5F9', 0xb8)],
    conductive: false,
    combustible: false,
    voidErasable: true,
    suspendable: false,
  },
  [CellMat.Lava]: {
    id: CellMat.Lava,
    name: 'Brimstone Lava',
    density: 90,
    state: 'liquid',
    defaultLife: 240,
    colors: [hexToAbgr('#9E1438'), hexToAbgr('#E11D48'), hexToAbgr('#FF5A1F')],
    surfaceGlint: hexToAbgr('#FF9433'),
    conductive: false,
    combustible: false,
    voidErasable: true,
    suspendable: true,
  },
  [CellMat.BoneShrapnel]: {
    id: CellMat.BoneShrapnel,
    name: 'Bone Shrapnel',
    density: 115,
    state: 'powder',
    defaultLife: 200,
    colors: [hexToAbgr('#A8A29E'), hexToAbgr('#D6D1C4'), hexToAbgr('#FAF7F0')],
    conductive: false,
    combustible: false,
    voidErasable: true,
    suspendable: true,
  },
  [CellMat.VoidMotes]: {
    id: CellMat.VoidMotes,
    name: 'Void Motes',
    density: 20,
    state: 'hover',
    defaultLife: 48,
    colors: [hexToAbgr('#0D0B1E'), hexToAbgr('#6366F1'), hexToAbgr('#B8B5FF')],
    conductive: false,
    combustible: false,
    voidErasable: false,
    suspendable: false,
  },
  [CellMat.MoltenSlag]: {
    id: CellMat.MoltenSlag,
    name: 'Molten Slag',
    density: 125,
    state: 'powder',
    defaultLife: 230,
    colors: [hexToAbgr('#475569'), hexToAbgr('#94A3B8'), hexToAbgr('#F97316')],
    conductive: true,
    combustible: false,
    voidErasable: true,
    suspendable: true,
  },
  [CellMat.CelestialLight]: {
    id: CellMat.CelestialLight,
    name: 'Celestial Light',
    density: 8,
    state: 'gas',
    defaultLife: 60,
    colors: [hexToAbgr('#FAF8F5'), hexToAbgr('#FDE047'), hexToAbgr('#FFFFFF')],
    conductive: false,
    combustible: false,
    voidErasable: true,
    suspendable: false,
  },
  [CellMat.Basalt]: {
    id: CellMat.Basalt,
    name: 'Stone Ledge',
    density: 255,
    state: 'solid',
    defaultLife: 255,
    colors: [hexToAbgr('#334155'), hexToAbgr('#475569'), hexToAbgr('#64748B')],
    conductive: false,
    combustible: false,
    voidErasable: false,
    suspendable: false,
  },
  [CellMat.Obsidian]: {
    id: CellMat.Obsidian,
    name: 'Obsidian Crust',
    density: 255,
    state: 'solid',
    defaultLife: 255,
    colors: [hexToAbgr('#0F0718'), hexToAbgr('#1E1B2E'), hexToAbgr('#3B2854')],
    conductive: false,
    combustible: false,
    voidErasable: false,
    suspendable: false,
  },
  [CellMat.TimberBough]: {
    id: CellMat.TimberBough,
    name: 'Timber Bough',
    density: 255,
    state: 'solid',
    defaultLife: 255,
    colors: [hexToAbgr('#451A03'), hexToAbgr('#78350F'), hexToAbgr('#92400E')],
    conductive: false,
    combustible: true,
    voidErasable: false,
    suspendable: false,
  },
  [CellMat.RelicWard]: {
    id: CellMat.RelicWard,
    name: 'Relic Ward Barrier',
    density: 255,
    state: 'solid',
    defaultLife: 35,
    colors: [hexToAbgr('#38BDF8'), hexToAbgr('#BAE6FD'), hexToAbgr('#FFFFFF')],
    conductive: false,
    combustible: false,
    voidErasable: false,
    suspendable: false,
  },
};

export type FxEventKind =
  | 'NONE'
  | 'STEAM_PUFF'
  | 'NAPALM_POP'
  | 'SPARK_OIL_BLAST'
  | 'FUME_BURST'
  | 'ECLIPSE_FLASH'
  | 'OBSIDIAN_CRUST'
  | 'ELECTRIFY_POOL'
  | 'REFRACT_ARC'
  | 'SUSPEND_CELL';

export type ReactionBurstKind =
  | 'NAPALM_POP'
  | 'SPARK_OIL_BLAST'
  | 'FUME_BURST'
  | 'ECLIPSE_FLASH'
  | 'OBSIDIAN_CRUST';

export type ReactionFxEvent =
  | 'SPARK_BURST'
  | 'STEAM_CLOUD'
  | 'SHATTER_SHARDS'
  | 'HOLY_PURGE'
  | 'ALCHEMICAL_DETONATION';

export type ReactionStatusEvent =
  | 'BURN'
  | 'CHILL'
  | 'STUN'
  | 'SUPER_STUN'
  | 'CORRODE'
  | 'DRAIN_FOCUS'
  | 'GAIN_FOCUS'
  | 'SILVER_BANE';

export interface ReactionRule {
  a: CellMat;
  b: CellMat;
  outA: CellMat;
  outB: CellMat;
  lifeA?: number;
  lifeB?: number;
  chance: number;
  fx: FxEventKind;
  burstRadius: number;
}

export interface WorkbookReaction {
  nextSource: CellMat;
  nextTarget: CellMat;
  fxSpawn?: ReactionFxEvent;
  burstFx?: ReactionBurstKind;
  specialFx?: FxEventKind;
  statusTarget?: ReactionStatusEvent;
  explosionRadius?: number;
  explosionMat?: CellMat;
  explosionSecondaryMat?: CellMat;
  explosionForce?: number;
  reactionLabel?: string;
}

// O(1) lookup key: (sourceMat << 8) | targetMat (supports full 8-bit 0..255 material ID space)
export const WORKBOOK_REACTIONS = new Map<number, WorkbookReaction>();
export const REACTION_RULES: ReactionRule[] = [];
export const REACTION_LUT = new Int16Array(256 * 256).fill(-1);

export function reactionKey(src: CellMat, dst: CellMat): number {
  return ((src & 0xff) << 8) | (dst & 0xff);
}

export function bindReaction(
  src: CellMat,
  dst: CellMat,
  rule: WorkbookReaction
): void {
  const key = reactionKey(src, dst);
  WORKBOOK_REACTIONS.set(key, rule);
  const fx: FxEventKind =
    rule.specialFx ??
    rule.burstFx ??
    (rule.fxSpawn === 'STEAM_CLOUD' ? 'STEAM_PUFF' : 'NONE');
  const ruleIdx = REACTION_RULES.length;
  REACTION_RULES.push({
    a: src,
    b: dst,
    outA: rule.nextSource,
    outB: rule.nextTarget,
    chance: 1.0,
    fx,
    burstRadius: rule.explosionRadius ?? 0,
  });
  REACTION_LUT[key] = ruleIdx;
}

/**
 * Helper to bind a symmetric reaction between two materials (`A + B` and `B + A`),
 * swapping `nextSource` and `nextTarget` automatically for the reverse pair.
 */
export function bindSymmetricReaction(
  matA: CellMat,
  matB: CellMat,
  rule: WorkbookReaction
): void {
  bindReaction(matA, matB, rule);
  bindReaction(matB, matA, {
    ...rule,
    nextSource: rule.nextTarget,
    nextTarget: rule.nextSource,
  });
}

export function lookupReactionRule(matA: CellMat, matB: CellMat): ReactionRule | null {
  const idx = REACTION_LUT[reactionKey(matA, matB)];
  return idx >= 0 ? REACTION_RULES[idx] ?? null : null;
}

// ============================================================================
// MATERIAL DENSITY & PHASE STRATIFICATION TABLE (WATER vs OIL vs SLUDGE)
// ============================================================================
export type SandFluidPhase = 'GAS' | 'LIQUID' | 'POWDER' | 'SOLID' | 'SPRITE';

export const MATERIAL_DENSITY: Record<CellMat, number> = {
  [CellMat.Empty]: 0,
  // Buoyant Gases & Upper-Air Vapors (Negative density: more negative floats to the very top)
  [CellMat.CelestialLight]: -58,
  [CellMat.HolyLight]: -55,
  [CellMat.Fire]: -48,
  [CellMat.ThermalUpdraft]: -44,
  [CellMat.Smoke]: -42,
  [CellMat.Lightning]: -40,
  [CellMat.Steam]: -36,
  [CellMat.ToxicVapor]: -32,
  [CellMat.WindPlume]: -24,
  [CellMat.CloudMist]: -18,
  [CellMat.ArcaneAether]: -12,
  [CellMat.VoidMotes]: -10,
  [CellMat.GhostMist]: -8,

  // Stratifying Liquids & Powders (Positive density: heavier sinks below lighter like water & oil!)
  [CellMat.Oil]: 14, // Buoyant Oil: floats on Shadow Pitch, SeaWater, Acid, and Lava
  [CellMat.DarkShadow]: 18, // Shadow Pitch (Y-R02): floats on SeaWater, VenomAcid, and Lava
  [CellMat.Frost]: 26, // Cryo-Powder / Slush: floats on SeaWater before freezing
  [CellMat.CinderAsh]: 34, // Light Soot/Ash: floats on SeaWater & VenomAcid, sinks through Shadow Pitch & Oil
  [CellMat.PackedSnow]: 40, // Condensed Snow powder
  [CellMat.SeaWater]: 50, // Baseline Water: sinks below Shadow Pitch & Oil, floats above Acid & Lava
  [CellMat.VenomAcid]: 68, // Dense Vitriol Acid: sinks below SeaWater, Shadow Pitch & Oil
  [CellMat.Hellfire]: 84, // Heavy Brimstone Napalm
  [CellMat.IcicleShard]: 95, // Heavy falling ice crystal
  [CellMat.Lava]: 110, // Brimstone Lava (Y-P02): heavy sinking magma
  [CellMat.BoneShrapnel]: 115, // Heavy Calcified Bone Shrapnel (Y-M01)
  [CellMat.MoltenSlag]: 125, // Heavy Conductive Molten Slag (Y-M03): densest particulate grit

  // Static / Phase-Solid Biome Terrain (Immovable by density swap)
  [CellMat.Basalt]: 500,
  [CellMat.CrackedBasalt]: 500,
  [CellMat.RimeIce]: 500,
  [CellMat.TimberBough]: 500,
  [CellMat.Obsidian]: 500,
  [CellMat.CloudLedge]: 500,

  // Transient Sprites & Protected Invariant Tokens
  [CellMat.GearBronze]: 900,
  [CellMat.GearSilver]: 900,
  [CellMat.GearGold]: 900,
  [CellMat.GearDragonBone]: 900,
  [CellMat.RelicWard]: 900,
  [CellMat.DragonBody]: 900,
  [CellMat.CrownToken]: 999,
  [CellMat.BoneToken]: 999,
  [CellMat.DragonSandCrimson]: 900,
  [CellMat.DragonSandCobalt]: 900,
  [CellMat.DragonSandGold]: 900,
  [CellMat.DragonSandEmerald]: 900,
  [CellMat.DragonSandHoly]: 900,
  [CellMat.DragonSandDark]: 900,
  [CellMat.DragonSandArcane]: 900,
  [CellMat.DragonSandGhost]: 900,
  [CellMat.DragonSandSkeleton]: 900,
  [CellMat.DragonSandStarVoid]: 900,
  [CellMat.DragonSandMetal]: 900,
  [CellMat.DragonSandTiger]: 900,
  [CellMat.DragonSandAngel]: 900,
  [CellMat.DragonSandDemon]: 900,
  [CellMat.GemCrystal]: 900,
  [CellMat.SheepWool]: 900,
  [CellMat.RoastLamb]: 900,
  [CellMat.InvulnMetal]: 999,
};

export function getMaterialDensity(mat: CellMat): number {
  return MATERIAL_DENSITY[mat] ?? 0;
}

export function isLiquidMat(mat: CellMat): boolean {
  return (
    mat === CellMat.Oil ||
    mat === CellMat.DarkShadow ||
    mat === CellMat.SeaWater ||
    mat === CellMat.VenomAcid ||
    mat === CellMat.Hellfire ||
    mat === CellMat.Lava
  );
}

export function isSinkingPowderOrLiquidMat(mat: CellMat): boolean {
  return (
    mat === CellMat.Oil ||
    mat === CellMat.DarkShadow ||
    mat === CellMat.Frost ||
    mat === CellMat.PackedSnow ||
    mat === CellMat.CinderAsh ||
    mat === CellMat.SeaWater ||
    mat === CellMat.VenomAcid ||
    mat === CellMat.Hellfire ||
    mat === CellMat.IcicleShard ||
    mat === CellMat.Lava ||
    mat === CellMat.BoneShrapnel ||
    mat === CellMat.MoltenSlag
  );
}

export function isBuoyantGasMat(mat: CellMat): boolean {
  return (
    mat === CellMat.CelestialLight ||
    mat === CellMat.HolyLight ||
    mat === CellMat.Fire ||
    mat === CellMat.ThermalUpdraft ||
    mat === CellMat.Smoke ||
    mat === CellMat.Steam ||
    mat === CellMat.ToxicVapor ||
    mat === CellMat.WindPlume ||
    mat === CellMat.CloudMist ||
    mat === CellMat.ArcaneAether ||
    mat === CellMat.VoidMotes ||
    mat === CellMat.GhostMist
  );
}

export function canDensitySwap(upperMat: CellMat, lowerMat: CellMat): boolean {
  if (upperMat === lowerMat || upperMat === CellMat.Empty || lowerMat === CellMat.Empty) {
    return false;
  }
  if (WORKBOOK_REACTIONS.has(reactionKey(upperMat, lowerMat))) {
    return false;
  }
  const dUpper = getMaterialDensity(upperMat);
  const dLower = getMaterialDensity(lowerMat);
  if (dUpper > 0 && dUpper < 500 && dLower > 0 && dLower < 500) {
    return dUpper > dLower;
  }
  if (dUpper > 0 && dUpper < 500 && dLower < 0) {
    return true;
  }
  if (dUpper < 0 && dLower < 0) {
    return dUpper > dLower;
  }
  return false;
}

// ============================================================================
// 1. FALLING-SAND CHEMISTRY: TRANSFORMATION & EXPLOSION REACTIONS
// ============================================================================

// A. Thermal & Water Hub Phase Changes (Ice / Frost / Water / Steam / Lava / Obsidian)
bindSymmetricReaction(CellMat.Fire, CellMat.RimeIce, {
  nextSource: CellMat.Steam,
  nextTarget: CellMat.SeaWater,
  fxSpawn: 'STEAM_CLOUD',
  specialFx: 'STEAM_PUFF',
  reactionLabel: 'ICE MELTED!',
});
bindSymmetricReaction(CellMat.Fire, CellMat.Frost, {
  nextSource: CellMat.Steam,
  nextTarget: CellMat.SeaWater,
  fxSpawn: 'STEAM_CLOUD',
  specialFx: 'STEAM_PUFF',
});
bindSymmetricReaction(CellMat.Fire, CellMat.PackedSnow, {
  nextSource: CellMat.Steam,
  nextTarget: CellMat.SeaWater,
  fxSpawn: 'STEAM_CLOUD',
  specialFx: 'STEAM_PUFF',
});
bindSymmetricReaction(CellMat.Fire, CellMat.SeaWater, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.Steam,
  fxSpawn: 'STEAM_CLOUD',
  specialFx: 'STEAM_PUFF',
});
bindSymmetricReaction(CellMat.SeaWater, CellMat.Lava, {
  nextSource: CellMat.Steam,
  nextTarget: CellMat.Obsidian,
  fxSpawn: 'STEAM_CLOUD',
  specialFx: 'OBSIDIAN_CRUST',
  burstFx: 'OBSIDIAN_CRUST',
  reactionLabel: 'LAVA QUENCHED TO OBSIDIAN!',
});
bindSymmetricReaction(CellMat.Frost, CellMat.SeaWater, {
  nextSource: CellMat.RimeIce,
  nextTarget: CellMat.RimeIce,
  reactionLabel: 'FLASH FROZEN!',
});
bindSymmetricReaction(CellMat.Frost, CellMat.Lava, {
  nextSource: CellMat.Steam,
  nextTarget: CellMat.Obsidian,
  fxSpawn: 'STEAM_CLOUD',
  specialFx: 'OBSIDIAN_CRUST',
  burstFx: 'OBSIDIAN_CRUST',
  reactionLabel: 'MAGMA CRUSTED!',
});
bindSymmetricReaction(CellMat.PackedSnow, CellMat.Lava, {
  nextSource: CellMat.Steam,
  nextTarget: CellMat.Obsidian,
  fxSpawn: 'STEAM_CLOUD',
  specialFx: 'OBSIDIAN_CRUST',
  burstFx: 'OBSIDIAN_CRUST',
});
bindSymmetricReaction(CellMat.IcicleShard, CellMat.Lava, {
  nextSource: CellMat.Steam,
  nextTarget: CellMat.Obsidian,
  fxSpawn: 'STEAM_CLOUD',
  specialFx: 'OBSIDIAN_CRUST',
  burstFx: 'OBSIDIAN_CRUST',
});
bindSymmetricReaction(CellMat.Steam, CellMat.Frost, {
  nextSource: CellMat.SeaWater,
  nextTarget: CellMat.PackedSnow,
});
bindSymmetricReaction(CellMat.CloudMist, CellMat.Frost, {
  nextSource: CellMat.SeaWater,
  nextTarget: CellMat.Frost,
});

// B. Volatile Combustible & Explosive Alchemy (Oil, Shadow Pitch, Acid, Aether, Brimstone)
// 1. VenomAcid / ToxicVapor + Fire / Hellfire / Lava / Lightning -> Violent Fume Detonation!
bindSymmetricReaction(CellMat.VenomAcid, CellMat.Fire, {
  nextSource: CellMat.Fire,
  nextTarget: CellMat.Steam,
  fxSpawn: 'ALCHEMICAL_DETONATION',
  specialFx: 'FUME_BURST',
  burstFx: 'FUME_BURST',
  statusTarget: 'BURN',
  explosionRadius: 5,
  explosionMat: CellMat.Steam,
  explosionSecondaryMat: CellMat.Fire,
  explosionForce: 290,
  reactionLabel: 'VOLATILE ACID IGNITION!',
});
bindSymmetricReaction(CellMat.ToxicVapor, CellMat.Fire, {
  nextSource: CellMat.Fire,
  nextTarget: CellMat.Smoke,
  fxSpawn: 'ALCHEMICAL_DETONATION',
  specialFx: 'FUME_BURST',
  burstFx: 'FUME_BURST',
  statusTarget: 'BURN',
  explosionRadius: 5,
  explosionMat: CellMat.Fire,
  explosionSecondaryMat: CellMat.Smoke,
  explosionForce: 290,
  reactionLabel: 'TOXIC FUME DETONATION!',
});
bindSymmetricReaction(CellMat.ToxicVapor, CellMat.Lightning, {
  nextSource: CellMat.Fire,
  nextTarget: CellMat.Smoke,
  fxSpawn: 'ALCHEMICAL_DETONATION',
  specialFx: 'FUME_BURST',
  burstFx: 'FUME_BURST',
  statusTarget: 'STUN',
  explosionRadius: 5,
  explosionMat: CellMat.Fire,
  explosionSecondaryMat: CellMat.Smoke,
  explosionForce: 295,
  reactionLabel: 'IGNITED TOXIC CLOUD!',
});
bindSymmetricReaction(CellMat.VenomAcid, CellMat.Hellfire, {
  nextSource: CellMat.Hellfire,
  nextTarget: CellMat.Fire,
  fxSpawn: 'ALCHEMICAL_DETONATION',
  specialFx: 'FUME_BURST',
  burstFx: 'FUME_BURST',
  statusTarget: 'BURN',
  explosionRadius: 5,
  explosionMat: CellMat.CinderAsh,
  explosionSecondaryMat: CellMat.Hellfire,
  explosionForce: 340,
  reactionLabel: 'HELL-ACID DETONATION!',
});
bindSymmetricReaction(CellMat.VenomAcid, CellMat.Lava, {
  nextSource: CellMat.Fire,
  nextTarget: CellMat.CrackedBasalt,
  fxSpawn: 'ALCHEMICAL_DETONATION',
  specialFx: 'FUME_BURST',
  burstFx: 'FUME_BURST',
  statusTarget: 'BURN',
  explosionRadius: 5,
  explosionMat: CellMat.Steam,
  explosionSecondaryMat: CellMat.CinderAsh,
  explosionForce: 320,
  reactionLabel: 'ACID-MAGMA ERUPTION!',
});

// 2. DarkShadow (Shadow Pitch) & Oil float on Water, then detonate into Napalm or Spark-Oil Blasts!
bindSymmetricReaction(CellMat.DarkShadow, CellMat.Fire, {
  nextSource: CellMat.Hellfire,
  nextTarget: CellMat.CinderAsh,
  fxSpawn: 'ALCHEMICAL_DETONATION',
  specialFx: 'NAPALM_POP',
  burstFx: 'NAPALM_POP',
  statusTarget: 'BURN',
  explosionRadius: 6,
  explosionMat: CellMat.Hellfire,
  explosionSecondaryMat: CellMat.Fire,
  explosionForce: 260,
  reactionLabel: 'SHADOW-OIL IGNITION!',
});
bindSymmetricReaction(CellMat.DarkShadow, CellMat.Lava, {
  nextSource: CellMat.Fire,
  nextTarget: CellMat.Smoke,
  fxSpawn: 'ALCHEMICAL_DETONATION',
  specialFx: 'NAPALM_POP',
  burstFx: 'NAPALM_POP',
  statusTarget: 'BURN',
  explosionRadius: 6,
  explosionMat: CellMat.Fire,
  explosionSecondaryMat: CellMat.Smoke,
  explosionForce: 270,
  reactionLabel: 'PITCH-MAGMA DETONATION!',
});
bindSymmetricReaction(CellMat.Oil, CellMat.Fire, {
  nextSource: CellMat.Fire,
  nextTarget: CellMat.Smoke,
  fxSpawn: 'ALCHEMICAL_DETONATION',
  specialFx: 'NAPALM_POP',
  burstFx: 'NAPALM_POP',
  statusTarget: 'BURN',
  explosionRadius: 6,
  explosionMat: CellMat.Fire,
  explosionSecondaryMat: CellMat.Smoke,
  explosionForce: 260,
  reactionLabel: 'OIL SLICK IGNITION!',
});
bindSymmetricReaction(CellMat.Oil, CellMat.Lava, {
  nextSource: CellMat.Fire,
  nextTarget: CellMat.Smoke,
  fxSpawn: 'ALCHEMICAL_DETONATION',
  specialFx: 'NAPALM_POP',
  burstFx: 'NAPALM_POP',
  statusTarget: 'BURN',
  explosionRadius: 6,
  explosionMat: CellMat.Fire,
  explosionSecondaryMat: CellMat.Smoke,
  explosionForce: 270,
  reactionLabel: 'OIL-MAGMA FLARE!',
});
bindSymmetricReaction(CellMat.DarkShadow, CellMat.Lightning, {
  nextSource: CellMat.ArcaneAether,
  nextTarget: CellMat.Fire,
  fxSpawn: 'ALCHEMICAL_DETONATION',
  specialFx: 'SPARK_OIL_BLAST',
  burstFx: 'SPARK_OIL_BLAST',
  statusTarget: 'STUN',
  explosionRadius: 7,
  explosionMat: CellMat.ArcaneAether,
  explosionSecondaryMat: CellMat.Lightning,
  explosionForce: 300,
  reactionLabel: 'VOID-ARC DETONATION!',
});
bindSymmetricReaction(CellMat.Oil, CellMat.Lightning, {
  nextSource: CellMat.Fire,
  nextTarget: CellMat.Smoke,
  fxSpawn: 'ALCHEMICAL_DETONATION',
  specialFx: 'SPARK_OIL_BLAST',
  burstFx: 'SPARK_OIL_BLAST',
  statusTarget: 'STUN',
  explosionRadius: 7,
  explosionMat: CellMat.Fire,
  explosionSecondaryMat: CellMat.Lightning,
  explosionForce: 295,
  reactionLabel: 'SPARK-OIL BLAST!',
});

// CinderAsh smothers Fire into Smoke and absorbs ShadowPitch / Oil slicks
bindSymmetricReaction(CellMat.CinderAsh, CellMat.Fire, {
  nextSource: CellMat.CinderAsh,
  nextTarget: CellMat.Smoke,
});
bindSymmetricReaction(CellMat.CinderAsh, CellMat.DarkShadow, {
  nextSource: CellMat.CinderAsh,
  nextTarget: CellMat.Empty,
});
bindSymmetricReaction(CellMat.CinderAsh, CellMat.Oil, {
  nextSource: CellMat.CinderAsh,
  nextTarget: CellMat.Empty,
});

// 3. ArcaneAether + Hellfire / Lava / VenomAcid -> Volatile Aether Chain-Blast!
bindSymmetricReaction(CellMat.ArcaneAether, CellMat.Hellfire, {
  nextSource: CellMat.Lightning,
  nextTarget: CellMat.ArcaneAether,
  fxSpawn: 'ALCHEMICAL_DETONATION',
  statusTarget: 'SUPER_STUN',
  explosionRadius: 6,
  explosionMat: CellMat.ArcaneAether,
  explosionSecondaryMat: CellMat.Lightning,
  explosionForce: 350,
  reactionLabel: 'AETHER-BRIMSTONE SUPERNOVA!',
});
bindSymmetricReaction(CellMat.ArcaneAether, CellMat.Lava, {
  nextSource: CellMat.Lightning,
  nextTarget: CellMat.Obsidian,
  fxSpawn: 'ALCHEMICAL_DETONATION',
  statusTarget: 'STUN',
  explosionRadius: 5,
  explosionMat: CellMat.Fire,
  explosionSecondaryMat: CellMat.CinderAsh,
  explosionForce: 310,
  reactionLabel: 'ARCANE MAGMA RUPTURE!',
});
bindSymmetricReaction(CellMat.ArcaneAether, CellMat.VenomAcid, {
  nextSource: CellMat.GhostMist,
  nextTarget: CellMat.GhostMist,
  fxSpawn: 'SPARK_BURST',
  reactionLabel: 'TRANSMUTED TO ECTOPLASM!',
});

// 4. Hellfire (Dense Napalm) + SeaWater / RimeIce -> Explosive Brimstone Steam Blast + Obsidian Slag!
bindSymmetricReaction(CellMat.Hellfire, CellMat.SeaWater, {
  nextSource: CellMat.Obsidian,
  nextTarget: CellMat.Steam,
  fxSpawn: 'ALCHEMICAL_DETONATION',
  specialFx: 'OBSIDIAN_CRUST',
  burstFx: 'OBSIDIAN_CRUST',
  explosionRadius: 6,
  explosionMat: CellMat.Steam,
  explosionSecondaryMat: CellMat.CinderAsh,
  explosionForce: 250,
  reactionLabel: 'BRIMSTONE STEAM BLAST!',
});
bindSymmetricReaction(CellMat.Hellfire, CellMat.RimeIce, {
  nextSource: CellMat.Fire,
  nextTarget: CellMat.Steam,
  fxSpawn: 'STEAM_CLOUD',
  reactionLabel: 'MELTED GLACIER!',
});

// 5. Electro-Chemical Reactions (Lightning + Water / MoltenSlag / Ice / GhostMist)
bindSymmetricReaction(CellMat.Lightning, CellMat.SeaWater, {
  nextSource: CellMat.Steam,
  nextTarget: CellMat.SeaWater,
  fxSpawn: 'SPARK_BURST',
  specialFx: 'ELECTRIFY_POOL',
  statusTarget: 'STUN',
  reactionLabel: 'ELECTRIFIED WATER!',
});
bindSymmetricReaction(CellMat.Lightning, CellMat.MoltenSlag, {
  nextSource: CellMat.Lightning,
  nextTarget: CellMat.MoltenSlag,
  fxSpawn: 'SPARK_BURST',
  specialFx: 'ELECTRIFY_POOL',
  statusTarget: 'STUN',
  reactionLabel: 'ELECTRIFIED SLAG!',
});
bindSymmetricReaction(CellMat.Lightning, CellMat.RimeIce, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.IcicleShard,
  fxSpawn: 'SHATTER_SHARDS',
  reactionLabel: 'SHATTERED INTO ICICLES!',
});
bindSymmetricReaction(CellMat.Lightning, CellMat.GhostMist, {
  nextSource: CellMat.ArcaneAether,
  nextTarget: CellMat.ArcaneAether,
  fxSpawn: 'SPARK_BURST',
  reactionLabel: 'IONIZED ECTOPLASM!',
});
bindSymmetricReaction(CellMat.Lightning, CellMat.ArcaneAether, {
  nextSource: CellMat.Lightning,
  nextTarget: CellMat.Lightning,
  fxSpawn: 'SPARK_BURST',
  specialFx: 'REFRACT_ARC',
  reactionLabel: 'PRISMATIC ARC!',
});

// 6. Holy, Celestial & Spiritual Purifications / Transmutations / Eclipse Annihilations
bindSymmetricReaction(CellMat.HolyLight, CellMat.DarkShadow, {
  nextSource: CellMat.HolyLight,
  nextTarget: CellMat.Empty,
  fxSpawn: 'HOLY_PURGE',
  specialFx: 'ECLIPSE_FLASH',
  burstFx: 'ECLIPSE_FLASH',
  explosionRadius: 6,
  explosionMat: CellMat.HolyLight,
  explosionSecondaryMat: CellMat.CloudMist,
  explosionForce: 240,
  reactionLabel: 'SHADOW PURGED!',
});
bindSymmetricReaction(CellMat.CelestialLight, CellMat.DarkShadow, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.Empty,
  fxSpawn: 'HOLY_PURGE',
  specialFx: 'ECLIPSE_FLASH',
  burstFx: 'ECLIPSE_FLASH',
  explosionRadius: 6,
  explosionMat: CellMat.CelestialLight,
  explosionSecondaryMat: CellMat.HolyLight,
  explosionForce: 255,
  reactionLabel: 'CELESTIAL ECLIPSE!',
});
bindSymmetricReaction(CellMat.HolyLight, CellMat.Hellfire, {
  nextSource: CellMat.CloudMist,
  nextTarget: CellMat.CinderAsh,
  fxSpawn: 'HOLY_PURGE',
  specialFx: 'ECLIPSE_FLASH',
  burstFx: 'ECLIPSE_FLASH',
  explosionRadius: 7,
  explosionMat: CellMat.HolyLight,
  explosionSecondaryMat: CellMat.CinderAsh,
  explosionForce: 280,
  reactionLabel: 'HELLFIRE EXORCISED!',
});
bindSymmetricReaction(CellMat.CelestialLight, CellMat.Lava, {
  nextSource: CellMat.CelestialLight,
  nextTarget: CellMat.Obsidian,
  fxSpawn: 'HOLY_PURGE',
  specialFx: 'OBSIDIAN_CRUST',
  burstFx: 'OBSIDIAN_CRUST',
  reactionLabel: 'HELLFIRE PETRIFIED TO OBSIDIAN!',
});
bindSymmetricReaction(CellMat.HolyLight, CellMat.VenomAcid, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.SeaWater,
  fxSpawn: 'HOLY_PURGE',
  reactionLabel: 'ACID PURIFIED TO WATER!',
});
bindSymmetricReaction(CellMat.CelestialLight, CellMat.VenomAcid, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.SeaWater,
  fxSpawn: 'HOLY_PURGE',
  reactionLabel: 'ACID PURIFIED TO WATER!',
});
bindSymmetricReaction(CellMat.HolyLight, CellMat.ToxicVapor, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.Steam,
  fxSpawn: 'HOLY_PURGE',
});
bindSymmetricReaction(CellMat.CelestialLight, CellMat.ToxicVapor, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.Steam,
  fxSpawn: 'HOLY_PURGE',
});
bindSymmetricReaction(CellMat.HolyLight, CellMat.GhostMist, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.CloudMist,
  fxSpawn: 'HOLY_PURGE',
});
bindSymmetricReaction(CellMat.CelestialLight, CellMat.GhostMist, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.CloudMist,
  fxSpawn: 'HOLY_PURGE',
});

// 7. Acid Corrosion, Bone Dissolution & Biome Terrain Chemistry
bindSymmetricReaction(CellMat.VenomAcid, CellMat.BoneShrapnel, {
  nextSource: CellMat.ToxicVapor,
  nextTarget: CellMat.Empty,
  fxSpawn: 'STEAM_CLOUD',
  reactionLabel: 'BONE SHRAPNEL DISSOLVED!',
});
bindReaction(CellMat.Fire, CellMat.TimberBough, {
  nextSource: CellMat.Fire,
  nextTarget: CellMat.CinderAsh, // Opens vertical lane for LH-03 Staffs in ENV-04
});
bindReaction(CellMat.Hellfire, CellMat.TimberBough, {
  nextSource: CellMat.Hellfire,
  nextTarget: CellMat.Fire,
});
bindReaction(CellMat.VenomAcid, CellMat.TimberBough, {
  nextSource: CellMat.ToxicVapor,
  nextTarget: CellMat.Empty,
  fxSpawn: 'STEAM_CLOUD',
});
bindReaction(CellMat.VenomAcid, CellMat.CrackedBasalt, {
  nextSource: CellMat.Steam,
  nextTarget: CellMat.CinderAsh,
  fxSpawn: 'STEAM_CLOUD',
  reactionLabel: 'ACID DISSOLVED BRIDGE!',
});
bindReaction(CellMat.VenomAcid, CellMat.RimeIce, {
  nextSource: CellMat.VenomAcid,
  nextTarget: CellMat.SeaWater,
  fxSpawn: 'STEAM_CLOUD',
});
bindSymmetricReaction(CellMat.VenomAcid, CellMat.CinderAsh, {
  nextSource: CellMat.Steam,
  nextTarget: CellMat.Empty,
  fxSpawn: 'STEAM_CLOUD',
});

// 8. Ghost Mist, Arcane Zero-G Suspension & Star Void Erasure
bindSymmetricReaction(CellMat.GhostMist, CellMat.Fire, {
  nextSource: CellMat.GhostMist,
  nextTarget: CellMat.CinderAsh,
});
bindSymmetricReaction(CellMat.GhostMist, CellMat.Steam, {
  nextSource: CellMat.CloudMist,
  nextTarget: CellMat.SeaWater,
});
for (const suspendableMat of [
  CellMat.CinderAsh,
  CellMat.BoneShrapnel,
  CellMat.MoltenSlag,
  CellMat.Frost,
  CellMat.PackedSnow,
  CellMat.SeaWater,
  CellMat.Oil,
] as const) {
  bindSymmetricReaction(CellMat.ArcaneAether, suspendableMat, {
    nextSource: CellMat.Empty,
    nextTarget: suspendableMat,
    specialFx: 'SUSPEND_CELL',
  });
}
for (const erasableMat of [
  CellMat.Fire,
  CellMat.CinderAsh,
  CellMat.Frost,
  CellMat.PackedSnow,
  CellMat.SeaWater,
  CellMat.Steam,
  CellMat.Smoke,
  CellMat.ToxicVapor,
  CellMat.Oil,
  CellMat.DarkShadow,
  CellMat.VenomAcid,
  CellMat.BoneShrapnel,
  CellMat.MoltenSlag,
] as const) {
  bindReaction(CellMat.VoidMotes, erasableMat, {
    nextSource: CellMat.VoidMotes,
    nextTarget: CellMat.Empty,
  });
  bindReaction(erasableMat, CellMat.VoidMotes, {
    nextSource: CellMat.Empty,
    nextTarget: CellMat.VoidMotes,
  });
}

// 9. Rider Gear Metallurgy Reactions (MAT-01..MAT-04)
bindReaction(CellMat.Lightning, CellMat.GearBronze, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.GearBronze,
  fxSpawn: 'SPARK_BURST',
  statusTarget: 'STUN',
});
bindReaction(CellMat.Lightning, CellMat.GearSilver, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.GearSilver,
  fxSpawn: 'SPARK_BURST',
  statusTarget: 'STUN',
});
bindReaction(CellMat.Lightning, CellMat.GearGold, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.GearGold,
  fxSpawn: 'SPARK_BURST',
  statusTarget: 'SUPER_STUN', // Gold's locked Lightning weakness (Section 3.5)
});
bindReaction(CellMat.Lightning, CellMat.GearDragonBone, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.GearDragonBone, // Non-conductive: zero stun
});
bindReaction(CellMat.VenomAcid, CellMat.GearDragonBone, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.GearDragonBone, // Acid-immune bone gear
});
bindReaction(CellMat.VenomAcid, CellMat.GearBronze, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.GearBronze,
  statusTarget: 'CORRODE',
});
bindReaction(CellMat.VenomAcid, CellMat.GearSilver, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.GearSilver,
  statusTarget: 'CORRODE',
});
bindReaction(CellMat.VenomAcid, CellMat.GearGold, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.GearGold,
  statusTarget: 'CORRODE',
});
bindReaction(CellMat.DarkShadow, CellMat.GearSilver, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.GearSilver,
  fxSpawn: 'HOLY_PURGE',
  statusTarget: 'SILVER_BANE',
});
bindReaction(CellMat.Hellfire, CellMat.GearSilver, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.GearSilver,
  fxSpawn: 'HOLY_PURGE',
  statusTarget: 'SILVER_BANE',
});
bindReaction(CellMat.Fire, CellMat.GearBronze, {
  nextSource: CellMat.CinderAsh,
  nextTarget: CellMat.GearBronze,
  statusTarget: 'BURN',
});
bindReaction(CellMat.Frost, CellMat.GearBronze, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.GearBronze,
  statusTarget: 'CHILL',
});
bindReaction(CellMat.DarkShadow, CellMat.GearBronze, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.GearBronze,
  statusTarget: 'DRAIN_FOCUS',
});

// 10. Physical Dragon & Monster Body Voxel Reactions (CellMat.DragonBody)
bindReaction(CellMat.Fire, CellMat.DragonBody, {
  nextSource: CellMat.CinderAsh,
  nextTarget: CellMat.DragonBody,
  fxSpawn: 'SPARK_BURST',
  statusTarget: 'BURN',
});
bindReaction(CellMat.Lava, CellMat.DragonBody, {
  nextSource: CellMat.Fire,
  nextTarget: CellMat.DragonBody,
  fxSpawn: 'SPARK_BURST',
  statusTarget: 'BURN',
});
bindReaction(CellMat.MoltenSlag, CellMat.DragonBody, {
  nextSource: CellMat.CinderAsh,
  nextTarget: CellMat.DragonBody,
  fxSpawn: 'SPARK_BURST',
  statusTarget: 'BURN',
});
bindReaction(CellMat.Hellfire, CellMat.DragonBody, {
  nextSource: CellMat.CinderAsh,
  nextTarget: CellMat.DragonBody,
  fxSpawn: 'SPARK_BURST',
  statusTarget: 'BURN',
});
bindReaction(CellMat.Frost, CellMat.DragonBody, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.DragonBody,
  statusTarget: 'CHILL',
});
bindReaction(CellMat.PackedSnow, CellMat.DragonBody, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.DragonBody,
  statusTarget: 'CHILL',
});
bindReaction(CellMat.Lightning, CellMat.DragonBody, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.DragonBody,
  fxSpawn: 'SPARK_BURST',
  statusTarget: 'STUN',
});
bindReaction(CellMat.VenomAcid, CellMat.DragonBody, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.DragonBody,
  statusTarget: 'CORRODE',
});
bindReaction(CellMat.ToxicVapor, CellMat.DragonBody, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.DragonBody,
  statusTarget: 'CORRODE',
});
bindReaction(CellMat.BoneShrapnel, CellMat.DragonBody, {
  nextSource: CellMat.CinderAsh,
  nextTarget: CellMat.DragonBody,
  fxSpawn: 'SHATTER_SHARDS',
  statusTarget: 'CORRODE',
});
bindReaction(CellMat.HolyLight, CellMat.DragonBody, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.DragonBody,
  fxSpawn: 'HOLY_PURGE',
  statusTarget: 'SILVER_BANE',
});
bindReaction(CellMat.CelestialLight, CellMat.DragonBody, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.DragonBody,
  fxSpawn: 'HOLY_PURGE',
  statusTarget: 'SILVER_BANE',
});
bindReaction(CellMat.DarkShadow, CellMat.DragonBody, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.DragonBody,
  statusTarget: 'DRAIN_FOCUS',
});
bindReaction(CellMat.VoidMotes, CellMat.DragonBody, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.DragonBody,
  statusTarget: 'DRAIN_FOCUS',
});
bindReaction(CellMat.ArcaneAether, CellMat.DragonBody, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.DragonBody,
  fxSpawn: 'SPARK_BURST',
  statusTarget: 'STUN',
});
bindReaction(CellMat.GhostMist, CellMat.DragonBody, {
  nextSource: CellMat.Empty,
  nextTarget: CellMat.DragonBody,
  statusTarget: 'CHILL',
});
bindReaction(CellMat.IcicleShard, CellMat.DragonBody, {
  nextSource: CellMat.Frost,
  nextTarget: CellMat.DragonBody,
  fxSpawn: 'SHATTER_SHARDS',
  statusTarget: 'CHILL',
});

// ============================================================================
// CELL PACKING & UNPACKING HELPERS
// ============================================================================

export function packCell(
  mat: CellMat,
  ownerOrCharge = 0,
  lifeOrVariant = 120,
  clockBit = 0,
  flags = 0
): number {
  return (
    (mat & 0xff) |
    ((ownerOrCharge & 0xff) << 8) |
    ((lifeOrVariant & 0xff) << 16) |
    ((clockBit & 1) << 24) |
    (flags & (FLAG_SUSPENDED | FLAG_ELECTRIFIED))
  ) >>> 0;
}

export function unpackMat(cell: number): CellMat {
  return (cell & 0xff) as CellMat;
}

export function unpackOwner(cell: number): number {
  return (cell >>> 8) & 0xff;
}

export function unpackLife(cell: number): number {
  return (cell >>> 16) & 0xff;
}

export function unpackClock(cell: number): number {
  return (cell >>> 24) & 1;
}

export function unpackFlags(cell: number): number {
  return cell & (FLAG_SUSPENDED | FLAG_ELECTRIFIED);
}

export function isCellSuspended(cell: number): boolean {
  return (cell & FLAG_SUSPENDED) !== 0;
}

export function isCellElectrified(cell: number): boolean {
  return (cell & FLAG_ELECTRIFIED) !== 0;
}

/**
 * Owner bitmask flags stored in bits 8..15:
 * 1 = Player-owned cell/sprite, 2 = Enemy-owned cell/sprite, 0 = Neutral/Biome
 */
export const CELL_OWNER_NEUTRAL = 0;
export const CELL_OWNER_PLAYER = 1;
export const CELL_OWNER_ENEMY = 2;

/**
 * Returns true if the material is one of the 14 Axis-Y color-specific Dragon Sand
 * body/wing materials. Living Dragon Sand never chemically transmutes into water/steam/ash
 * until the dragon dies (post-mortem death reaction).
 */
export function isDragonSandMat(mat: CellMat): boolean {
  return mat >= CellMat.DragonSandCrimson && mat <= CellMat.DragonSandDemon;
}

/**
 * Returns true if the material is a transient per-frame sprite stamp that gets
 * cleared and re-stamped from the moving 3D rigs each tick.
 */
export function isTransientSpriteMat(mat: CellMat): boolean {
  return (
    isDragonSandMat(mat) ||
    mat === CellMat.GearBronze ||
    mat === CellMat.GearSilver ||
    mat === CellMat.GearGold ||
    mat === CellMat.GearDragonBone ||
    mat === CellMat.RelicWard ||
    mat === CellMat.DragonBody ||
    mat === CellMat.CrownToken ||
    mat === CellMat.BoneToken ||
    mat === CellMat.GemCrystal ||
    mat === CellMat.SheepWool ||
    mat === CellMat.RoastLamb ||
    mat === CellMat.InvulnMetal
  );
}

/**
 * Returns 'FIRE' or 'LIGHTNING' if a falling-sand material can roast a live Wool Sheep
 * into a Roast Lamb resource on contact, or null otherwise.
 */
export function isRoastingMaterial(mat: CellMat): 'FIRE' | 'LIGHTNING' | null {
  if (
    mat === CellMat.Fire ||
    mat === CellMat.Lava ||
    mat === CellMat.Hellfire ||
    mat === CellMat.CinderAsh
  ) {
    return 'FIRE';
  }
  if (mat === CellMat.Lightning) {
    return 'LIGHTNING';
  }
  return null;
}

/**
 * Returns true if the material is a static or phase-solid terrain platform cell.
 */
export function isSolidTerrainMat(mat: CellMat, cloudPhaseSolid = true): boolean {
  if (
    mat === CellMat.Basalt ||
    mat === CellMat.CrackedBasalt ||
    mat === CellMat.RimeIce ||
    mat === CellMat.TimberBough ||
    mat === CellMat.Obsidian
  ) {
    return true;
  }
  if (mat === CellMat.CloudLedge) {
    return cloudPhaseSolid;
  }
  return false;
}

// ============================================================================
// MATERIAL COLOR PALETTES (ABGR UINT32 FOR PIXELFX FRAMEBUFFER)
// ============================================================================

const MAT_PALETTES: Record<CellMat, [number, number, number]> = {
  [CellMat.Empty]: [0, 0, 0],
  [CellMat.Fire]: [
    hex('#fef08a') >>> 0,
    hex('#f97316') >>> 0,
    hex('#dc2626') >>> 0,
  ],
  [CellMat.CinderAsh]: [
    hex('#fb923c') >>> 0,
    hex('#57534e') >>> 0,
    hex('#292524') >>> 0,
  ],
  [CellMat.Frost]: [
    hex('#ffffff') >>> 0,
    hex('#7dd3fc') >>> 0,
    hex('#0284c7') >>> 0,
  ],
  [CellMat.RimeIce]: [
    hex('#e0f2fe') >>> 0,
    hex('#38bdf8') >>> 0,
    hex('#0369a1') >>> 0,
  ],
  [CellMat.Lightning]: [
    hex('#ffffff') >>> 0,
    hex('#fef08a') >>> 0,
    hex('#eab308') >>> 0,
  ],
  [CellMat.VenomAcid]: [
    hex('#dcfce7') >>> 0,
    hex('#4ade80') >>> 0,
    hex('#16a34a') >>> 0,
  ],
  [CellMat.HolyLight]: [
    hex('#ffffff') >>> 0,
    hex('#fef08a') >>> 0,
    hex('#f59e0b') >>> 0,
  ],
  [CellMat.DarkShadow]: [
    hex('#c4b5fd') >>> 0,
    hex('#7c3aed') >>> 0,
    hex('#2e1065') >>> 0,
  ],
  [CellMat.Hellfire]: [
    hex('#fda4af') >>> 0,
    hex('#e11d48') >>> 0,
    hex('#881337') >>> 0,
  ],
  [CellMat.ArcaneAether]: [
    hex('#e0e7ff') >>> 0,
    hex('#818cf8') >>> 0,
    hex('#4338ca') >>> 0,
  ],
  [CellMat.GhostMist]: [
    hex('#ccfbf1') >>> 0,
    hex('#2dd4bf') >>> 0,
    hex('#0f766e') >>> 0,
  ],
  [CellMat.CloudMist]: [
    hex('#f8fafc') >>> 0,
    hex('#e2e8f0') >>> 0,
    hex('#94a3b8') >>> 0,
  ],
  [CellMat.SeaWater]: [
    hex('#bae6fd') >>> 0,
    hex('#0ea5e9') >>> 0,
    hex('#0369a1') >>> 0,
  ],
  [CellMat.WindPlume]: [
    hex('#f1f5f9') >>> 0,
    hex('#cbd5e1') >>> 0,
    hex('#64748b') >>> 0,
  ],
  [CellMat.Steam]: [
    hex('#ffffff') >>> 0,
    hex('#cbd5e1') >>> 0,
    hex('#94a3b8') >>> 0,
  ],
  [CellMat.Basalt]: [
    hex('#64748b') >>> 0,
    hex('#475569') >>> 0,
    hex('#1e293b') >>> 0,
  ],
  [CellMat.CrackedBasalt]: [
    hex('#fb923c') >>> 0,
    hex('#64748b') >>> 0,
    hex('#334155') >>> 0,
  ],
  [CellMat.Lava]: [
    hex('#fef08a') >>> 0,
    hex('#f97316') >>> 0,
    hex('#b91c1c') >>> 0,
  ],
  [CellMat.ThermalUpdraft]: [
    hex('#fed7aa') >>> 0,
    hex('#fb923c') >>> 0,
    hex('#7c2d12') >>> 0,
  ],
  [CellMat.TimberBough]: [
    hex('#a16207') >>> 0,
    hex('#713f12') >>> 0,
    hex('#422006') >>> 0,
  ],
  [CellMat.Obsidian]: [
    hex('#a855f7') >>> 0,
    hex('#3b0764') >>> 0,
    hex('#1e1b4b') >>> 0,
  ],
  [CellMat.CloudLedge]: [
    hex('#fef9c3') >>> 0,
    hex('#fde047') >>> 0,
    hex('#ca8a04') >>> 0,
  ],
  [CellMat.GearBronze]: [
    hex('#fbbf24') >>> 0,
    hex('#d97706') >>> 0,
    hex('#78350f') >>> 0,
  ],
  [CellMat.GearSilver]: [
    hex('#f8fafc') >>> 0,
    hex('#cbd5e1') >>> 0,
    hex('#475569') >>> 0,
  ],
  [CellMat.GearGold]: [
    hex('#fef08a') >>> 0,
    hex('#facc15') >>> 0,
    hex('#a16207') >>> 0,
  ],
  [CellMat.GearDragonBone]: [
    hex('#ffffff') >>> 0,
    hex('#e7e5e4') >>> 0,
    hex('#78716c') >>> 0,
  ],
  [CellMat.RelicWard]: [
    hex('#ffffff') >>> 0,
    hex('#38bdf8') >>> 0,
    hex('#0284c7') >>> 0,
  ],
  [CellMat.DragonBody]: [
    hex('#f8fafc') >>> 0,
    hex('#94a3b8') >>> 0,
    hex('#334155') >>> 0,
  ],
  [CellMat.CrownToken]: [
    hex('#ffffff') >>> 0,
    hex('#facc15') >>> 0,
    hex('#ca8a04') >>> 0,
  ],
  [CellMat.BoneToken]: [
    hex('#ffffff') >>> 0,
    hex('#e4e4e7') >>> 0,
    hex('#71717a') >>> 0,
  ],
  [CellMat.IcicleShard]: [
    hex('#ffffff') >>> 0,
    hex('#bae6fd') >>> 0,
    hex('#0284c7') >>> 0,
  ],
  [CellMat.DragonSandCrimson]: [
    hex('#fca5a5') >>> 0,
    hex('#dc2626') >>> 0,
    hex('#7f1d1d') >>> 0,
  ],
  [CellMat.DragonSandCobalt]: [
    hex('#bae6fd') >>> 0,
    hex('#0284c7') >>> 0,
    hex('#0c4a6e') >>> 0,
  ],
  [CellMat.DragonSandGold]: [
    hex('#fef08a') >>> 0,
    hex('#eab308') >>> 0,
    hex('#854d0e') >>> 0,
  ],
  [CellMat.DragonSandEmerald]: [
    hex('#86efac') >>> 0,
    hex('#16a34a') >>> 0,
    hex('#14532d') >>> 0,
  ],
  [CellMat.DragonSandHoly]: [
    hex('#ffffff') >>> 0,
    hex('#fef08a') >>> 0,
    hex('#ca8a04') >>> 0,
  ],
  [CellMat.DragonSandDark]: [
    hex('#c4b5fd') >>> 0,
    hex('#6d28d9') >>> 0,
    hex('#2e1065') >>> 0,
  ],
  [CellMat.DragonSandArcane]: [
    hex('#c7d2fe') >>> 0,
    hex('#6366f1') >>> 0,
    hex('#312e81') >>> 0,
  ],
  [CellMat.DragonSandGhost]: [
    hex('#99f6e4') >>> 0,
    hex('#14b8a6') >>> 0,
    hex('#134e4a') >>> 0,
  ],
  [CellMat.DragonSandSkeleton]: [
    hex('#f5f5f4') >>> 0,
    hex('#d6d3d1') >>> 0,
    hex('#57534e') >>> 0,
  ],
  [CellMat.DragonSandStarVoid]: [
    hex('#e0e7ff') >>> 0,
    hex('#4338ca') >>> 0,
    hex('#0f172a') >>> 0,
  ],
  [CellMat.DragonSandMetal]: [
    hex('#f8fafc') >>> 0,
    hex('#94a3b8') >>> 0,
    hex('#334155') >>> 0,
  ],
  [CellMat.DragonSandTiger]: [
    hex('#fdba74') >>> 0,
    hex('#ea580c') >>> 0,
    hex('#1e293b') >>> 0,
  ],
  [CellMat.DragonSandAngel]: [
    hex('#ffffff') >>> 0,
    hex('#fde047') >>> 0,
    hex('#d97706') >>> 0,
  ],
  [CellMat.DragonSandDemon]: [
    hex('#fda4af') >>> 0,
    hex('#e11d48') >>> 0,
    hex('#4c0519') >>> 0,
  ],
  [CellMat.GemCrystal]: [
    hex('#ffffff') >>> 0,
    hex('#38bdf8') >>> 0,
    hex('#0284c7') >>> 0,
  ],
  [CellMat.SheepWool]: [
    hex('#ffffff') >>> 0,
    hex('#f5f5f4') >>> 0,
    hex('#d6d3d1') >>> 0,
  ],
  [CellMat.RoastLamb]: [
    hex('#fde68a') >>> 0,
    hex('#b45309') >>> 0,
    hex('#78350f') >>> 0,
  ],
  [CellMat.InvulnMetal]: [
    hex('#fef9c3') >>> 0,
    hex('#eab308') >>> 0,
    hex('#92400e') >>> 0,
  ],
  [CellMat.BoneShrapnel]: [
    hex('#F2EAD3') >>> 0,
    hex('#D6C7A9') >>> 0,
    hex('#8A795D') >>> 0,
  ],
  [CellMat.ToxicVapor]: [
    hex('#B6FF66') >>> 0,
    hex('#73D936') >>> 0,
    hex('#3A7A14') >>> 0,
  ],
  [CellMat.VoidMotes]: [
    hex('#B8B5FF') >>> 0,
    hex('#5A3EC8') >>> 0,
    hex('#17153B') >>> 0,
  ],
  [CellMat.CelestialLight]: [
    hex('#FFFFFF') >>> 0,
    hex('#FFF4B8') >>> 0,
    hex('#E6C35C') >>> 0,
  ],
  [CellMat.Oil]: [
    hex('#78634A') >>> 0,
    hex('#4A3B2C') >>> 0,
    hex('#241B12') >>> 0,
  ],
  [CellMat.PackedSnow]: [
    hex('#F0FAFF') >>> 0,
    hex('#B9E8FF') >>> 0,
    hex('#75C2F6') >>> 0,
  ],
  [CellMat.MoltenSlag]: [
    hex('#FFD166') >>> 0,
    hex('#F77F00') >>> 0,
    hex('#9E2A2B') >>> 0,
  ],
  [CellMat.Smoke]: [
    hex('#7A746E') >>> 0,
    hex('#524D49') >>> 0,
    hex('#2E2A27') >>> 0,
  ],
};

// ============================================================================
// COLOR-SPECIFIC DRAGON SAND PROFILES (IMMUNITIES, WEAKNESSES & DEATH MELTS)
// ============================================================================

export type DragonSandAffinity = 'IMMUNE' | 'RESIST' | 'NEUTRAL' | 'WEAK';

export interface DragonDeathTransform {
  burstMat: CellMat;
  secondaryMat?: CellMat;
  fxEvent?: ReactionFxEvent;
  popupLabel: string;
}

export interface DragonSandProfile {
  colorId: ColorSlotId;
  sandMat: CellMat;
  label: string;
  immuneMats: readonly CellMat[];
  resistantMats: readonly CellMat[];
  weakMats: readonly CellMat[];
  defaultDeathMat: CellMat;
  defaultDeathLabel: string;
  deathTransformByKiller: Partial<Record<CellMat, DragonDeathTransform>>;
}

export const DRAGON_SAND_PROFILES: Record<ColorSlotId, DragonSandProfile> = {
  'Y-C01': {
    colorId: 'Y-C01',
    sandMat: CellMat.DragonSandCrimson,
    label: 'Fire Crimson-Scale Sand',
    immuneMats: [CellMat.Fire, CellMat.CinderAsh, CellMat.Lava],
    resistantMats: [CellMat.Hellfire, CellMat.Steam, CellMat.MoltenSlag],
    weakMats: [CellMat.Frost, CellMat.PackedSnow, CellMat.RimeIce, CellMat.SeaWater, CellMat.IcicleShard],
    defaultDeathMat: CellMat.CinderAsh,
    defaultDeathLabel: 'REDUCED TO CINDERS!',
    deathTransformByKiller: {
      [CellMat.Frost]: {
        burstMat: CellMat.Obsidian,
        secondaryMat: CellMat.Steam,
        fxEvent: 'STEAM_CLOUD',
        popupLabel: 'QUENCHED TO OBSIDIAN!',
      },
      [CellMat.RimeIce]: {
        burstMat: CellMat.Obsidian,
        secondaryMat: CellMat.Steam,
        fxEvent: 'STEAM_CLOUD',
        popupLabel: 'QUENCHED TO OBSIDIAN!',
      },
      [CellMat.SeaWater]: {
        burstMat: CellMat.Obsidian,
        secondaryMat: CellMat.Steam,
        fxEvent: 'STEAM_CLOUD',
        popupLabel: 'QUENCHED TO OBSIDIAN!',
      },
      [CellMat.IcicleShard]: {
        burstMat: CellMat.Obsidian,
        secondaryMat: CellMat.Steam,
        fxEvent: 'STEAM_CLOUD',
        popupLabel: 'QUENCHED TO OBSIDIAN!',
      },
    },
  },
  'Y-C02': {
    colorId: 'Y-C02',
    sandMat: CellMat.DragonSandCobalt,
    label: 'Ice Cobalt-Scale Sand',
    immuneMats: [CellMat.Frost, CellMat.PackedSnow, CellMat.RimeIce, CellMat.IcicleShard],
    resistantMats: [CellMat.SeaWater],
    weakMats: [CellMat.Fire, CellMat.Lava, CellMat.Hellfire, CellMat.MoltenSlag],
    defaultDeathMat: CellMat.SeaWater,
    defaultDeathLabel: 'MELTED INTO WATER!',
    deathTransformByKiller: {
      [CellMat.Fire]: {
        burstMat: CellMat.SeaWater,
        secondaryMat: CellMat.Steam,
        fxEvent: 'STEAM_CLOUD',
        popupLabel: 'MELTED INTO WATER!',
      },
      [CellMat.Lava]: {
        burstMat: CellMat.SeaWater,
        secondaryMat: CellMat.Steam,
        fxEvent: 'STEAM_CLOUD',
        popupLabel: 'MELTED INTO WATER!',
      },
      [CellMat.Hellfire]: {
        burstMat: CellMat.SeaWater,
        secondaryMat: CellMat.Steam,
        fxEvent: 'STEAM_CLOUD',
        popupLabel: 'MELTED INTO WATER!',
      },
      [CellMat.Lightning]: {
        burstMat: CellMat.IcicleShard,
        fxEvent: 'SHATTER_SHARDS',
        popupLabel: 'SHATTERED ICE!',
      },
    },
  },
  'Y-C03': {
    colorId: 'Y-C03',
    sandMat: CellMat.DragonSandGold,
    label: 'Lightning Gold-Scale Sand',
    immuneMats: [CellMat.Lightning],
    resistantMats: [CellMat.WindPlume, CellMat.CloudMist],
    weakMats: [CellMat.VenomAcid, CellMat.DarkShadow],
    defaultDeathMat: CellMat.Lightning,
    defaultDeathLabel: 'DISCHARGED SPARKS!',
    deathTransformByKiller: {
      [CellMat.VenomAcid]: {
        burstMat: CellMat.VenomAcid,
        secondaryMat: CellMat.CinderAsh,
        fxEvent: 'SPARK_BURST',
        popupLabel: 'CORRODED TO SLAG!',
      },
      [CellMat.Frost]: {
        burstMat: CellMat.Lightning,
        secondaryMat: CellMat.Steam,
        fxEvent: 'SPARK_BURST',
        popupLabel: 'SHORT-CIRCUITED!',
      },
      [CellMat.SeaWater]: {
        burstMat: CellMat.Lightning,
        secondaryMat: CellMat.Steam,
        fxEvent: 'SPARK_BURST',
        popupLabel: 'SHORT-CIRCUITED!',
      },
    },
  },
  'Y-C04': {
    colorId: 'Y-C04',
    sandMat: CellMat.DragonSandEmerald,
    label: 'Acid Emerald-Scale Sand',
    immuneMats: [CellMat.VenomAcid, CellMat.ToxicVapor],
    resistantMats: [CellMat.SeaWater],
    weakMats: [CellMat.Fire, CellMat.Lava, CellMat.Hellfire, CellMat.HolyLight, CellMat.CelestialLight],
    defaultDeathMat: CellMat.VenomAcid,
    defaultDeathLabel: 'DISSOLVED INTO ACID!',
    deathTransformByKiller: {
      [CellMat.Fire]: {
        burstMat: CellMat.CinderAsh,
        secondaryMat: CellMat.ToxicVapor,
        fxEvent: 'STEAM_CLOUD',
        popupLabel: 'VAPORIZED TOXIN!',
      },
      [CellMat.Lava]: {
        burstMat: CellMat.CinderAsh,
        secondaryMat: CellMat.ToxicVapor,
        fxEvent: 'STEAM_CLOUD',
        popupLabel: 'VAPORIZED TOXIN!',
      },
      [CellMat.Hellfire]: {
        burstMat: CellMat.CinderAsh,
        secondaryMat: CellMat.ToxicVapor,
        fxEvent: 'STEAM_CLOUD',
        popupLabel: 'VAPORIZED TOXIN!',
      },
      [CellMat.HolyLight]: {
        burstMat: CellMat.SeaWater,
        fxEvent: 'HOLY_PURGE',
        popupLabel: 'PURIFIED TO WATER!',
      },
    },
  },
  'Y-R01': {
    colorId: 'Y-R01',
    sandMat: CellMat.DragonSandHoly,
    label: 'Holy Radiant-Scale Sand',
    immuneMats: [CellMat.HolyLight, CellMat.CelestialLight],
    resistantMats: [CellMat.CloudMist, CellMat.Fire],
    weakMats: [CellMat.DarkShadow, CellMat.Hellfire],
    defaultDeathMat: CellMat.HolyLight,
    defaultDeathLabel: 'DISPERSED RADIANCE!',
    deathTransformByKiller: {
      [CellMat.DarkShadow]: {
        burstMat: CellMat.CinderAsh,
        secondaryMat: CellMat.DarkShadow,
        fxEvent: 'HOLY_PURGE',
        popupLabel: 'ECLIPSED TO ASH!',
      },
      [CellMat.Hellfire]: {
        burstMat: CellMat.CinderAsh,
        secondaryMat: CellMat.DarkShadow,
        fxEvent: 'HOLY_PURGE',
        popupLabel: 'ECLIPSED TO ASH!',
      },
    },
  },
  'Y-R02': {
    colorId: 'Y-R02',
    sandMat: CellMat.DragonSandDark,
    label: 'Dark Umbral-Pitch Sand',
    immuneMats: [CellMat.DarkShadow, CellMat.Oil],
    resistantMats: [CellMat.GhostMist, CellMat.Hellfire],
    weakMats: [CellMat.HolyLight, CellMat.CelestialLight],
    defaultDeathMat: CellMat.DarkShadow,
    defaultDeathLabel: 'SPILLED SHADOW PITCH!',
    deathTransformByKiller: {
      [CellMat.HolyLight]: {
        burstMat: CellMat.CinderAsh,
        secondaryMat: CellMat.HolyLight,
        fxEvent: 'HOLY_PURGE',
        popupLabel: 'PURGED INTO LIGHT!',
      },
    },
  },
  'Y-R03': {
    colorId: 'Y-R03',
    sandMat: CellMat.DragonSandArcane,
    label: 'Arcane Aether-Scale Sand',
    immuneMats: [CellMat.ArcaneAether],
    resistantMats: [CellMat.Lightning],
    weakMats: [CellMat.DarkShadow, CellMat.GhostMist],
    defaultDeathMat: CellMat.ArcaneAether,
    defaultDeathLabel: 'UNRAVELED AETHER!',
    deathTransformByKiller: {
      [CellMat.DarkShadow]: {
        burstMat: CellMat.ArcaneAether,
        secondaryMat: CellMat.Steam,
        fxEvent: 'SPARK_BURST',
        popupLabel: 'AETHER RUPTURE!',
      },
      [CellMat.GhostMist]: {
        burstMat: CellMat.ArcaneAether,
        secondaryMat: CellMat.Steam,
        fxEvent: 'SPARK_BURST',
        popupLabel: 'AETHER RUPTURE!',
      },
    },
  },
  'Y-R04': {
    colorId: 'Y-R04',
    sandMat: CellMat.DragonSandGhost,
    label: 'Ghost Ectoplasm Sand',
    immuneMats: [CellMat.GhostMist, CellMat.VenomAcid],
    resistantMats: [CellMat.Frost, CellMat.PackedSnow],
    weakMats: [CellMat.HolyLight, CellMat.CelestialLight, CellMat.ArcaneAether],
    defaultDeathMat: CellMat.GhostMist,
    defaultDeathLabel: 'DISSIPATED MIST!',
    deathTransformByKiller: {
      [CellMat.HolyLight]: {
        burstMat: CellMat.CloudMist,
        secondaryMat: CellMat.HolyLight,
        fxEvent: 'HOLY_PURGE',
        popupLabel: 'BANISHED TO MIST!',
      },
    },
  },
  'Y-M01': {
    colorId: 'Y-M01',
    sandMat: CellMat.DragonSandSkeleton,
    label: 'Skeleton Bone-Shrapnel Sand',
    immuneMats: [CellMat.BoneShrapnel, CellMat.CinderAsh, CellMat.VenomAcid, CellMat.DarkShadow],
    resistantMats: [CellMat.Frost, CellMat.Lightning],
    weakMats: [CellMat.HolyLight, CellMat.CelestialLight, CellMat.Fire, CellMat.Hellfire],
    defaultDeathMat: CellMat.BoneShrapnel,
    defaultDeathLabel: 'SHATTERED BONE SHRAPNEL!',
    deathTransformByKiller: {
      [CellMat.HolyLight]: {
        burstMat: CellMat.CinderAsh,
        secondaryMat: CellMat.HolyLight,
        fxEvent: 'HOLY_PURGE',
        popupLabel: 'TURNED TO DUST!',
      },
    },
  },
  'Y-M02': {
    colorId: 'Y-M02',
    sandMat: CellMat.DragonSandStarVoid,
    label: 'Star-Void Cosmic Sand',
    immuneMats: [CellMat.VoidMotes, CellMat.ArcaneAether, CellMat.DarkShadow],
    resistantMats: [CellMat.Frost, CellMat.GhostMist],
    weakMats: [CellMat.HolyLight, CellMat.CelestialLight, CellMat.Lightning],
    defaultDeathMat: CellMat.VoidMotes,
    defaultDeathLabel: 'STARFALL COLLAPSE!',
    deathTransformByKiller: {
      [CellMat.HolyLight]: {
        burstMat: CellMat.Obsidian,
        secondaryMat: CellMat.VoidMotes,
        fxEvent: 'SHATTER_SHARDS',
        popupLabel: 'COLLAPSED STAR!',
      },
    },
  },
  'Y-M03': {
    colorId: 'Y-M03',
    sandMat: CellMat.DragonSandMetal,
    label: 'Metal Forged-Alloy Sand',
    immuneMats: [CellMat.MoltenSlag, CellMat.Fire, CellMat.CinderAsh, CellMat.Lava],
    resistantMats: [CellMat.Frost, CellMat.IcicleShard],
    weakMats: [CellMat.Lightning, CellMat.VenomAcid],
    defaultDeathMat: CellMat.MoltenSlag,
    defaultDeathLabel: 'SHATTERED MOLTEN SLAG!',
    deathTransformByKiller: {
      [CellMat.VenomAcid]: {
        burstMat: CellMat.VenomAcid,
        secondaryMat: CellMat.MoltenSlag,
        fxEvent: 'STEAM_CLOUD',
        popupLabel: 'DISSOLVED METAL!',
      },
      [CellMat.Lightning]: {
        burstMat: CellMat.MoltenSlag,
        secondaryMat: CellMat.CinderAsh,
        fxEvent: 'SPARK_BURST',
        popupLabel: 'ARC-MELTED SLAG!',
      },
      [CellMat.Hellfire]: {
        burstMat: CellMat.MoltenSlag,
        secondaryMat: CellMat.CinderAsh,
        fxEvent: 'SPARK_BURST',
        popupLabel: 'SMELTED TO SLAG!',
      },
    },
  },
  'Y-M04': {
    colorId: 'Y-M04',
    sandMat: CellMat.DragonSandTiger,
    label: 'Dual-Element Tiger-Stripe Sand',
    immuneMats: [CellMat.Fire, CellMat.CinderAsh],
    resistantMats: [],
    weakMats: [CellMat.DarkShadow, CellMat.ArcaneAether],
    defaultDeathMat: CellMat.CinderAsh,
    defaultDeathLabel: 'SHATTERED HYBRID!',
    deathTransformByKiller: {
      [CellMat.Frost]: {
        burstMat: CellMat.Steam,
        secondaryMat: CellMat.CinderAsh,
        fxEvent: 'STEAM_CLOUD',
        popupLabel: 'QUENCHED HYBRID!',
      },
      [CellMat.SeaWater]: {
        burstMat: CellMat.Steam,
        secondaryMat: CellMat.CinderAsh,
        fxEvent: 'STEAM_CLOUD',
        popupLabel: 'QUENCHED HYBRID!',
      },
    },
  },
  'Y-P01': {
    colorId: 'Y-P01',
    sandMat: CellMat.DragonSandAngel,
    label: 'Angel Seraphic-Light Sand',
    immuneMats: [CellMat.CelestialLight, CellMat.HolyLight, CellMat.CloudMist],
    resistantMats: [CellMat.Fire, CellMat.Lightning],
    weakMats: [CellMat.DarkShadow, CellMat.Hellfire],
    defaultDeathMat: CellMat.CelestialLight,
    defaultDeathLabel: 'ASCENDED CELESTIAL LIGHT!',
    deathTransformByKiller: {
      [CellMat.DarkShadow]: {
        burstMat: CellMat.CinderAsh,
        secondaryMat: CellMat.CelestialLight,
        fxEvent: 'HOLY_PURGE',
        popupLabel: 'FALLEN FEATHERS!',
      },
      [CellMat.Hellfire]: {
        burstMat: CellMat.CinderAsh,
        secondaryMat: CellMat.CelestialLight,
        fxEvent: 'HOLY_PURGE',
        popupLabel: 'FALLEN FEATHERS!',
      },
    },
  },
  'Y-P02': {
    colorId: 'Y-P02',
    sandMat: CellMat.DragonSandDemon,
    label: 'Demon Abyssal-Hellfire Sand',
    immuneMats: [CellMat.Hellfire, CellMat.Fire, CellMat.Lava, CellMat.CinderAsh, CellMat.MoltenSlag],
    resistantMats: [CellMat.DarkShadow, CellMat.VenomAcid],
    weakMats: [CellMat.HolyLight, CellMat.CelestialLight, CellMat.Frost, CellMat.SeaWater],
    defaultDeathMat: CellMat.Lava,
    defaultDeathLabel: 'RETURNED TO BRIMSTONE!',
    deathTransformByKiller: {
      [CellMat.HolyLight]: {
        burstMat: CellMat.CinderAsh,
        secondaryMat: CellMat.HolyLight,
        fxEvent: 'HOLY_PURGE',
        popupLabel: 'EXORCISED TO ASH!',
      },
      [CellMat.Frost]: {
        burstMat: CellMat.Obsidian,
        secondaryMat: CellMat.Steam,
        fxEvent: 'STEAM_CLOUD',
        popupLabel: 'QUENCHED BRIMSTONE!',
      },
      [CellMat.SeaWater]: {
        burstMat: CellMat.Obsidian,
        secondaryMat: CellMat.Steam,
        fxEvent: 'STEAM_CLOUD',
        popupLabel: 'QUENCHED BRIMSTONE!',
      },
    },
  },
};

export function dragonColorToDragonSandMat(colorId: ColorSlotId): CellMat {
  return DRAGON_SAND_PROFILES[colorId]?.sandMat ?? CellMat.DragonSandCrimson;
}

const DRAGON_SAND_MAT_TO_COLOR: Partial<Record<CellMat, ColorSlotId>> = {
  [CellMat.DragonSandCrimson]: 'Y-C01',
  [CellMat.DragonSandCobalt]: 'Y-C02',
  [CellMat.DragonSandGold]: 'Y-C03',
  [CellMat.DragonSandEmerald]: 'Y-C04',
  [CellMat.DragonSandHoly]: 'Y-R01',
  [CellMat.DragonSandDark]: 'Y-R02',
  [CellMat.DragonSandArcane]: 'Y-R03',
  [CellMat.DragonSandGhost]: 'Y-R04',
  [CellMat.DragonSandSkeleton]: 'Y-M01',
  [CellMat.DragonSandStarVoid]: 'Y-M02',
  [CellMat.DragonSandMetal]: 'Y-M03',
  [CellMat.DragonSandTiger]: 'Y-M04',
  [CellMat.DragonSandAngel]: 'Y-P01',
  [CellMat.DragonSandDemon]: 'Y-P02',
};

export function dragonSandMatToColorSlot(mat: CellMat): ColorSlotId | null {
  return DRAGON_SAND_MAT_TO_COLOR[mat] ?? null;
}

export function cellMatToStatusEvent(mat: CellMat): ReactionStatusEvent | undefined {
  switch (mat) {
    case CellMat.Fire:
    case CellMat.Lava:
    case CellMat.Hellfire:
    case CellMat.CinderAsh:
    case CellMat.MoltenSlag:
      return 'BURN';
    case CellMat.Frost:
    case CellMat.PackedSnow:
    case CellMat.RimeIce:
    case CellMat.IcicleShard:
    case CellMat.GhostMist:
    case CellMat.SeaWater:
      return 'CHILL';
    case CellMat.Lightning:
    case CellMat.ArcaneAether:
      return 'STUN';
    case CellMat.VenomAcid:
    case CellMat.ToxicVapor:
    case CellMat.BoneShrapnel:
      return 'CORRODE';
    case CellMat.HolyLight:
    case CellMat.CelestialLight:
      return 'SILVER_BANE';
    case CellMat.DarkShadow:
    case CellMat.VoidMotes:
      return 'DRAIN_FOCUS';
    default:
      return undefined;
  }
}

/**
 * Evaluates living Dragon Sand contact against an incoming elemental CellMat.
 * Enforces:
 * 1. Immunity to the dragon's own breath/elemental color (e.g., Crimson & Metal immune to Fire;
 *    Cobalt immune to Frost/Ice; Tiger Stripe immune to both primary and secondary colors).
 * 2. Amplified damage (1.55x) from counter-elements (e.g., Cobalt weak to Fire; Metal weak to Lightning/Acid).
 * 3. NO cellular transmutation reaction while alive — living Dragon Sand stays intact until 0 HP!
 */
export function evaluateDragonSandContact(
  incomingMat: CellMat,
  defenderColor: ColorSlotId,
  defenderSecondaryColor?: ColorSlotId
): {
  affinity: DragonSandAffinity;
  damageMult: number;
  isImmune: boolean;
  isResisted: boolean;
  isSuperEffective: boolean;
  status: ReactionStatusEvent | undefined;
} {
  const profile = DRAGON_SAND_PROFILES[defenderColor];
  if (!profile) {
    return {
      affinity: 'NEUTRAL',
      damageMult: 1.0,
      isImmune: false,
      isResisted: false,
      isSuperEffective: false,
      status: cellMatToStatusEvent(incomingMat),
    };
  }

  // Own breath material is ALWAYS immune
  const ownBreathMat = dragonColorToCellMat(defenderColor);
  if (
    incomingMat === ownBreathMat ||
    profile.immuneMats.includes(incomingMat)
  ) {
    return {
      affinity: 'IMMUNE',
      damageMult: 0,
      isImmune: true,
      isResisted: false,
      isSuperEffective: false,
      status: undefined,
    };
  }

  // Y-M04 Tiger Stripe inherits immunity to its secondary striped color's breath weapon too
  if (defenderColor === 'Y-M04' && defenderSecondaryColor) {
    const secProfile = DRAGON_SAND_PROFILES[defenderSecondaryColor];
    if (
      incomingMat === dragonColorToCellMat(defenderSecondaryColor) ||
      secProfile?.immuneMats.includes(incomingMat)
    ) {
      return {
        affinity: 'IMMUNE',
        damageMult: 0,
        isImmune: true,
        isResisted: false,
        isSuperEffective: false,
        status: undefined,
      };
    }
  }

  if (profile.weakMats.includes(incomingMat)) {
    return {
      affinity: 'WEAK',
      damageMult: 1.55,
      isImmune: false,
      isResisted: false,
      isSuperEffective: true,
      status: cellMatToStatusEvent(incomingMat),
    };
  }

  if (profile.resistantMats.includes(incomingMat)) {
    return {
      affinity: 'RESIST',
      damageMult: 0.35,
      isImmune: false,
      isResisted: true,
      isSuperEffective: false,
      status: undefined,
    };
  }

  return {
    affinity: 'NEUTRAL',
    damageMult: 1.0,
    isImmune: false,
    isResisted: false,
    isSuperEffective: false,
    status: cellMatToStatusEvent(incomingMat),
  };
}

/**
 * Maps a Dragon Axis-Y ColorSlotId to its corresponding cellular falling-sand material.
 */
export function dragonColorToCellMat(colorId: ColorSlotId): CellMat {
  switch (colorId) {
    case 'Y-C01':
      return CellMat.Fire;
    case 'Y-C02':
      return CellMat.Frost;
    case 'Y-C03':
      return CellMat.Lightning;
    case 'Y-C04':
      return CellMat.VenomAcid;
    case 'Y-R01':
      return CellMat.HolyLight;
    case 'Y-R02':
      return CellMat.DarkShadow;
    case 'Y-R03':
      return CellMat.ArcaneAether;
    case 'Y-R04':
      return CellMat.GhostMist;
    case 'Y-M01':
      return CellMat.BoneShrapnel;
    case 'Y-M02':
      return CellMat.VoidMotes;
    case 'Y-M03':
      return CellMat.MoltenSlag;
    case 'Y-M04':
      return CellMat.Fire;
    case 'Y-P01':
      return CellMat.CelestialLight;
    case 'Y-P02':
      return CellMat.Lava;
    default:
      return CellMat.Fire;
  }
}

export function gemElementToCellMat(elem: GemElement | string): CellMat {
  switch (elem) {
    case 'Fire':
      return CellMat.Fire;
    case 'Frost':
    case 'Ice':
      return CellMat.Frost;
    case 'Lightning':
      return CellMat.Lightning;
    case 'Venom':
    case 'Acid':
      return CellMat.VenomAcid;
    case 'Holy':
      return CellMat.HolyLight;
    case 'Dark':
      return CellMat.DarkShadow;
    case 'Bone':
      return CellMat.BoneShrapnel;
    case 'Arcane':
      return CellMat.ArcaneAether;
    case 'Void':
      return CellMat.VoidMotes;
    case 'Ghost':
      return CellMat.GhostMist;
    default:
      return CellMat.Fire;
  }
}

export const elementToCellMat = gemElementToCellMat;

export function materialSlotToGearCellMat(matSlot: MaterialSlotId): CellMat {
  switch (matSlot) {
    case 'MAT-01':
      return CellMat.GearBronze;
    case 'MAT-02':
      return CellMat.GearSilver;
    case 'MAT-03':
      return CellMat.GearGold;
    case 'MAT-04':
      return CellMat.GearDragonBone;
    default:
      return CellMat.GearSilver;
  }
}

export function noblePropulsionToAuraMat(propId: PropulsionSlotId): CellMat {
  switch (propId) {
    case 'W-A01':
      return CellMat.CloudMist;
    case 'W-A02':
      return CellMat.SeaWater;
    case 'W-A03':
      return CellMat.WindPlume;
    case 'W-A04':
      return CellMat.Frost; // Alternating Frost + CinderAsh handled in emitter
    default:
      return CellMat.CloudMist;
  }
}

// ============================================================================
// DETERMINISTIC SEEDED PRNG (INVARIANT P12)
// ============================================================================

export class DeterministicPrng {
  private state: number;

  constructor(seed = 0x517cc1b7) {
    this.state = seed >>> 0 || 1;
  }

  public nextUint32(): number {
    let x = this.state;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.state = x >>> 0;
    return this.state;
  }

  public nextFloat(): number {
    return (this.nextUint32() & 0xffffff) / 0x1000000;
  }

  public nextBool(): boolean {
    return (this.nextUint32() & 1) === 1;
  }

  public range(min: number, max: number): number {
    return min + this.nextFloat() * (max - min);
  }
}

// ============================================================================
// KINETIC SAND / PIXELFX PARTICLE POOL (CONES, MORTARS, SHARDS, DEBRIS)
// ============================================================================

export interface SandBallisticParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  mat: CellMat;
  owner: number;
  life: number;
  maxLife: number;
  isMortarCluster: boolean;
  mortarRadius: number;
  ignoreTerrain: boolean;
  customColor: number; // Optional override color from disassembled sprite pixels
}

export interface CellularStatusTrigger {
  targetOwner: number; // CELL_OWNER_PLAYER or CELL_OWNER_ENEMY
  status: ReactionStatusEvent;
  x: number;
  y: number;
  sourceMat?: CellMat;
  dragonSandMat?: CellMat;
  damageMult?: number;
  isSuperEffective?: boolean;
}

export interface CellularFxTrigger {
  fx: ReactionFxEvent;
  x: number;
  y: number;
}

export interface CellularRoastTrigger {
  x: number;
  y: number;
  cause: 'FIRE' | 'LIGHTNING';
}

export interface CellularExplosionTrigger {
  x: number;
  y: number;
  radiusGrid: number;
  force: number;
  mat: CellMat;
  secondaryMat?: CellMat;
  owner: number;
  label?: string;
}

export interface CellularReactionBurstTrigger {
  kind: ReactionBurstKind;
  x: number;
  y: number;
  owner: number;
}

// ============================================================================
// MAIN WORKBOOK SAND MATRIX SIMULATION CLASS (300 x 170 CELLULAR GRID)
// ============================================================================

export interface BiomeArenaLedgeSpec {
  x: number;
  y: number;
  w: number;
  h: number;
  cracked: boolean;
  hasBasin?: boolean;
}

/**
 * Returns the tailored 5-ledge jousting arena layout for each of the 8 environments (`ENV-01..ENV-P02`)
 * in 1200x680 arena pixel coordinates (4x integer scale of the 300x170 cellular grid).
 */
export function getBiomeArenaLedges(envId: EnvironmentId): BiomeArenaLedgeSpec[] {
  switch (envId) {
    case 'ENV-01': // Volcanic Caldera: Forged Basalt Bastions & Central Cracked Magma-Bridge
      return [
        { x: 124, y: 452, w: 252, h: 24, cracked: false },
        { x: 468, y: 340, w: 264, h: 22, cracked: true },
        { x: 824, y: 452, w: 252, h: 24, cracked: false },
        { x: 244, y: 208, w: 212, h: 20, cracked: false },
        { x: 744, y: 208, w: 212, h: 20, cracked: false },
      ];
    case 'ENV-02': // Alpine Glacier: Stepped Glacial Shelves & Crystalline Rime Spires
      return [
        { x: 116, y: 456, w: 256, h: 24, cracked: false },
        { x: 472, y: 332, w: 256, h: 22, cracked: false },
        { x: 828, y: 456, w: 256, h: 24, cracked: false },
        { x: 248, y: 196, w: 212, h: 20, cracked: false },
        { x: 740, y: 196, w: 212, h: 20, cracked: false },
      ];
    case 'ENV-03': // Storm Peaks: Bronze-Riveted Aqueduct Viaducts with Recessed Rainwater Basins
      return [
        { x: 128, y: 448, w: 248, h: 24, cracked: false, hasBasin: true },
        { x: 476, y: 336, w: 248, h: 22, cracked: false, hasBasin: true },
        { x: 824, y: 448, w: 248, h: 24, cracked: false, hasBasin: true },
        { x: 244, y: 204, w: 208, h: 20, cracked: false, hasBasin: true },
        { x: 748, y: 204, w: 208, h: 20, cracked: false, hasBasin: true },
      ];
    case 'ENV-04': // Coastal Sea / Acid Canopy: Gnarled Ancient Ironwood Boughs & Mossy Canopies
      return [
        { x: 120, y: 444, w: 260, h: 24, cracked: false },
        { x: 464, y: 336, w: 272, h: 22, cracked: false },
        { x: 820, y: 444, w: 260, h: 24, cracked: false },
        { x: 236, y: 204, w: 216, h: 20, cracked: false },
        { x: 748, y: 204, w: 216, h: 20, cracked: false },
      ];
    case 'ENV-05': // Pastoral Heartland: Dressed Limestone Terraces & Central Fountain Archway
      return [
        { x: 120, y: 452, w: 252, h: 24, cracked: false },
        { x: 472, y: 340, w: 256, h: 22, cracked: false, hasBasin: true },
        { x: 828, y: 452, w: 252, h: 24, cracked: false },
        { x: 248, y: 208, w: 208, h: 20, cracked: false },
        { x: 744, y: 208, w: 208, h: 20, cracked: false },
      ];
    case 'ENV-06': // Dragon Graveyard: Carved Ossuary Bone-Stone Vaults & Necropolis Altar
      return [
        { x: 132, y: 452, w: 248, h: 24, cracked: false },
        { x: 476, y: 332, w: 248, h: 22, cracked: false },
        { x: 820, y: 452, w: 248, h: 24, cracked: false },
        { x: 244, y: 200, w: 212, h: 20, cracked: false },
        { x: 744, y: 200, w: 212, h: 20, cracked: false },
      ];
    case 'ENV-P01': // Celestial Spire (Heaven): Gilded Cloud-Marble Colonnades & Sanctum Dais
      return [
        { x: 128, y: 448, w: 252, h: 24, cracked: false },
        { x: 472, y: 332, w: 256, h: 22, cracked: false },
        { x: 820, y: 448, w: 252, h: 24, cracked: false },
        { x: 248, y: 198, w: 208, h: 20, cracked: false },
        { x: 744, y: 198, w: 208, h: 20, cracked: false },
      ];
    case 'ENV-P02': // Brimstone Abyss (Hell): Obsidian Crucible Slabs & Blood-Vein Altar Bridge
      return [
        { x: 124, y: 452, w: 252, h: 24, cracked: false, hasBasin: true },
        { x: 468, y: 336, w: 264, h: 22, cracked: true },
        { x: 824, y: 452, w: 252, h: 24, cracked: false, hasBasin: true },
        { x: 240, y: 204, w: 212, h: 20, cracked: false },
        { x: 748, y: 204, w: 212, h: 20, cracked: false },
      ];
  }
}

export class WorkbookSandMatrix {
  public readonly width: number;
  public readonly height: number;
  public readonly cells: Uint32Array;
  public readonly spriteColors: Uint32Array;
  public readonly prng: DeterministicPrng;
  public clockBit = 0;
  public tickCount = 0;
  public environmentId: EnvironmentId = 'ENV-01';
  public windVx = 0; // ENV-03 Storm Peaks periodic crosswind
  public cloudPhaseSolid = true; // ENV-P01 Heaven cycling CloudLedge bit
  public activeCellCount = 0;

  public readonly ballisticPool: SandBallisticParticle[];
  public readonly statusTriggers: CellularStatusTrigger[] = [];
  public readonly fxTriggers: CellularFxTrigger[] = [];
  public readonly roastTriggers: CellularRoastTrigger[] = [];
  public readonly explosionTriggers: CellularExplosionTrigger[] = [];
  public readonly reactionBurstTriggers: CellularReactionBurstTrigger[] = [];
  private readonly ownerDragonProfiles = new Map<
    number,
    { primary: ColorSlotId; secondary?: ColorSlotId }
  >();

  constructor(width = 300, height = 170, seed = 1337) {
    this.width = width;
    this.height = height;
    this.cells = new Uint32Array(width * height);
    this.spriteColors = new Uint32Array(width * height);
    this.prng = new DeterministicPrng(seed);
    this.ballisticPool = Array.from({ length: 450 }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      mat: CellMat.Fire,
      owner: CELL_OWNER_NEUTRAL,
      life: 0,
      maxLife: 1,
      isMortarCluster: false,
      mortarRadius: 7,
      ignoreTerrain: false,
      customColor: 0,
    }));
  }

  public index(x: number, y: number): number {
    const wx = ((Math.floor(x) % this.width) + this.width) % this.width;
    const wy = Math.max(0, Math.min(this.height - 1, Math.floor(y)));
    return wy * this.width + wx;
  }

  public getMat(x: number, y: number): CellMat {
    if (y < 0 || y >= this.height) return CellMat.Empty;
    const wx = ((Math.floor(x) % this.width) + this.width) % this.width;
    return unpackMat(this.cells[Math.floor(y) * this.width + wx]);
  }

  public getRaw(x: number, y: number): number {
    if (y < 0 || y >= this.height) return 0;
    const wx = ((Math.floor(x) % this.width) + this.width) % this.width;
    return this.cells[Math.floor(y) * this.width + wx];
  }

  public isSolidTerrain(x: number, y: number): boolean {
    return isSolidTerrainMat(this.getMat(x, y), this.cloudPhaseSolid);
  }

  /**
   * Returns true if the cell at `(x, y)` is an anchored permanent biome floor sea, mist bed,
   * or recessed ledge liquid basin seeded by `initBiomeArena` (`life === 255` and `owner === CELL_OWNER_NEUTRAL`).
   * Permanent biome pool cells stay anchored at their level and react at their surface
   * without draining or chain-vaporizing the level.
   */
  public isPermanentBiomePoolCell(x: number, y: number, cell = this.getRaw(x, y)): boolean {
    if (cell === 0 || unpackLife(cell) !== 255 || unpackOwner(cell) !== CELL_OWNER_NEUTRAL) {
      return false;
    }
    const mat = unpackMat(cell);
    if (isSolidTerrainMat(mat, true) || isTransientSpriteMat(mat)) {
      return false;
    }
    return (
      y >= this.height - 12 ||
      mat === CellMat.SeaWater ||
      mat === CellMat.Lava ||
      mat === CellMat.VenomAcid
    );
  }

  /**
   * Returns true if the cell at `(x, y)` is either an anchored permanent biome pool cell OR
   * permanent structural biome masonry/ice/timber (`life === 255` and `owner === CELL_OWNER_NEUTRAL`,
   * excluding destructible `CrackedBasalt`).
   */
  public isPermanentBiomeTerrainOrPoolCell(
    x: number,
    y: number,
    cell = this.getRaw(x, y)
  ): boolean {
    if (cell === 0 || unpackLife(cell) !== 255 || unpackOwner(cell) !== CELL_OWNER_NEUTRAL) {
      return false;
    }
    const mat = unpackMat(cell);
    if (mat === CellMat.CrackedBasalt || isTransientSpriteMat(mat)) {
      return false;
    }
    return (
      isSolidTerrainMat(mat, true) ||
      y >= this.height - 12 ||
      mat === CellMat.SeaWater ||
      mat === CellMat.Lava ||
      mat === CellMat.VenomAcid
    );
  }

  public setCell(
    x: number,
    y: number,
    mat: CellMat,
    owner = CELL_OWNER_NEUTRAL,
    life = 140,
    customColor = 0,
    flags = 0
  ): void {
    if (y < 0 || y >= this.height) return;
    const wx = ((Math.floor(x) % this.width) + this.width) % this.width;
    const gy = Math.floor(y);
    const idx = gy * this.width + wx;
    const existingCell = this.cells[idx];
    const existing = unpackMat(existingCell);
    // Invariant P1, P2 & Invulnerable Metals: Never overwrite protected CrownToken, BoneToken, or InvulnMetal cells
    if (
      (existing === CellMat.CrownToken ||
        existing === CellMat.BoneToken ||
        existing === CellMat.InvulnMetal) &&
      mat !== CellMat.Empty &&
      mat !== CellMat.CrownToken &&
      mat !== CellMat.BoneToken &&
      mat !== CellMat.InvulnMetal
    ) {
      return;
    }
    // Never overwrite solid terrain or anchored biome pools with transient sprite materials (e.g. LH-01 RelicWard)
    if (
      isTransientSpriteMat(mat) &&
      (isSolidTerrainMat(existing, true) || this.isPermanentBiomePoolCell(wx, gy, existingCell))
    ) {
      return;
    }
    this.cells[idx] = packCell(mat, owner, life, this.clockBit, flags);
    this.spriteColors[idx] = customColor >>> 0;
  }

  /**
   * Clears all transient per-frame sprite mask cells (GearBronze..GearDragonBone,
   * RelicWard, DragonBody, DragonSand*, CrownToken, BoneToken, GemCrystal, SheepWool,
   * RoastLamb, InvulnMetal) prior to stamping the new frame's physical sprites.
   */
  public clearTransientSpriteMasks(): void {
    this.statusTriggers.length = 0;
    this.fxTriggers.length = 0;
    this.roastTriggers.length = 0;
    this.explosionTriggers.length = 0;
    this.reactionBurstTriggers.length = 0;
    const len = this.cells.length;
    for (let i = 0; i < len; i++) {
      const mat = unpackMat(this.cells[i]);
      if (isTransientSpriteMat(mat)) {
        this.cells[i] = 0;
        this.spriteColors[i] = 0;
      }
    }
  }

  /**
   * Registers the active Dragon color (and optional Y-M04 Tiger Stripe secondary color)
   * for a given sprite owner (CELL_OWNER_PLAYER or CELL_OWNER_ENEMY).
   */
  public registerDragonOwnerProfile(
    owner: number,
    primaryColor: ColorSlotId,
    secondaryColor?: ColorSlotId
  ): void {
    this.ownerDragonProfiles.set(owner, {
      primary: primaryColor,
      secondary: secondaryColor,
    });
  }

  /**
   * Evaluates contact between an elemental falling-sand cell (`sourceMat`, `sourceOwner`)
   * and a living Dragon Sand voxel (`dragonSandMat`, `targetOwner`).
   *
   * Invariants enforced:
   * 1. Friendly-fire / own-breath guard: `sourceOwner === targetOwner` never harms the dragon.
   * 2. Dragon-color immunity: e.g., Crimson & Metal immune to Fire; Cobalt immune to Frost/Ice.
   * 3. Counter-element weakness: e.g., Cobalt takes 1.55x damage from Fire; Metal takes 1.55x from Lightning/Venom.
   * 4. NO cellular transmutation reaction while alive — living Dragon Sand stays solid until 0 HP!
   *
   * Returns `true` if the contact was handled (meaning the incoming hostile cell may dissipate
   * without transmuting the living dragon sand cell).
   */
  private handleDragonSandContact(
    sourceMat: CellMat,
    sourceOwner: number,
    dragonSandMat: CellMat,
    targetOwner: number,
    gx: number,
    gy: number
  ): { consumedSource: boolean; triggeredDamage: boolean } {
    // 1. Same owner never self-damages (fixes Red & Metal dragons dying from their own breath!)
    if (sourceOwner !== CELL_OWNER_NEUTRAL && sourceOwner === targetOwner) {
      return { consumedSource: false, triggeredDamage: false };
    }

    const dragonColor = dragonSandMatToColorSlot(dragonSandMat);
    if (!dragonColor) {
      return { consumedSource: false, triggeredDamage: false };
    }

    const ownerProfile = this.ownerDragonProfiles.get(targetOwner);
    const secondaryColor =
      ownerProfile?.primary === dragonColor ? ownerProfile.secondary : undefined;

    const evalRes = evaluateDragonSandContact(sourceMat, dragonColor, secondaryColor);

    // 2. Immune dragon sand completely shrugs off its own element (0 damage, 0 status, 0 reaction!)
    if (evalRes.isImmune) {
      return { consumedSource: true, triggeredDamage: false };
    }

    // 3. Only actual elemental hazard/breath materials deal sand contact damage
    const status = evalRes.status ?? cellMatToStatusEvent(sourceMat);
    if (!status && !evalRes.isSuperEffective) {
      return { consumedSource: false, triggeredDamage: false };
    }

    // 4. Emit damage trigger WITHOUT chemically transmuting the living Dragon Sand cell!
    if (this.statusTriggers.length < 16) {
      this.statusTriggers.push({
        targetOwner,
        status: status ?? 'BURN',
        x: gx,
        y: gy,
        sourceMat,
        dragonSandMat,
        damageMult: evalRes.damageMult,
        isSuperEffective: evalRes.isSuperEffective,
      });
    }
    return { consumedSource: true, triggeredDamage: true };
  }

  /**
   * Triggers the post-mortem cellular alchemy reaction when a dragon reaches 0 HP!
   * Converts all currently stamped living Dragon Sand voxels of that dragon's body & wings
   * directly into the appropriate falling-sand transformation material (e.g., Cobalt Dragon
   * killed by Fire melts into falling SeaWater + Steam plume, leaving its Intact Bone pickup!).
   */
  public triggerDragonDeathReaction(params: {
    arenaX: number;
    arenaY: number;
    dragonColor: ColorSlotId;
    killerMat?: CellMat;
    owner: number;
  }): {
    convertedVoxels: number;
    resultMat: CellMat;
    secondaryMat?: CellMat;
    popupLabel: string;
    fxEvent?: ReactionFxEvent;
  } {
    const { arenaX, arenaY, dragonColor, killerMat, owner } = params;
    const profile = DRAGON_SAND_PROFILES[dragonColor];
    const dragonSandMat = profile.sandMat;
    const killerTransform =
      killerMat !== undefined ? profile.deathTransformByKiller[killerMat] : undefined;

    const resultMat = killerTransform?.burstMat ?? profile.defaultDeathMat;
    const secondaryMat = killerTransform?.secondaryMat;
    const popupLabel = killerTransform?.popupLabel ?? profile.defaultDeathLabel;
    const fxEvent = killerTransform?.fxEvent;

    let convertedVoxels = 0;
    const len = this.cells.length;
    for (let i = 0; i < len; i++) {
      const cell = this.cells[i];
      if (cell === 0) continue;
      const mat = unpackMat(cell);
      const cellOwner = unpackOwner(cell);
      if (
        cellOwner === owner &&
        (mat === dragonSandMat || isDragonSandMat(mat))
      ) {
        // Convert living Dragon Sand body & wing pixel in-place into falling transformed sand
        // with a moderate lifetime so it settles locally without flooding the arena!
        const useSecondary =
          secondaryMat !== undefined && this.prng.nextFloat() < 0.2;
        const nextMat = useSecondary ? secondaryMat : resultMat;
        this.cells[i] = packCell(nextMat, CELL_OWNER_NEUTRAL, 115, this.clockBit);
        this.spriteColors[i] = 0;
        convertedVoxels++;
      }
    }

    // Emit a compact, localized splash of transformed falling sand (toned down from 36@140 to 10@24)
    const pal = MAT_PALETTES[resultMat];
    this.spawnPhysicalSpriteDebris(
      arenaX,
      arenaY,
      resultMat,
      pal ? pal[1] : 0xffffffff,
      10,
      24,
      CELL_OWNER_NEUTRAL
    );
    if (secondaryMat !== undefined) {
      const secPal = MAT_PALETTES[secondaryMat];
      this.spawnPhysicalSpriteDebris(
        arenaX,
        arenaY - 6,
        secondaryMat,
        secPal ? secPal[0] : 0xffffffff,
        5,
        18,
        CELL_OWNER_NEUTRAL
      );
    }

    // Guarantee a rich pool of transformed falling-sand cells even if dragon died off-frame
    if (convertedVoxels < 12) {
      const gx = Math.floor(arenaX / 4);
      const gy = Math.floor(arenaY / 4);
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          if (dx * dx + dy * dy <= 16) {
            const tx = gx + dx;
            const ty = gy + dy;
            if (!isSolidTerrainMat(this.getMat(tx, ty), this.cloudPhaseSolid)) {
              this.setCell(tx, ty, resultMat, CELL_OWNER_NEUTRAL, 220);
              convertedVoxels++;
            }
          }
        }
      }
    }

    if (fxEvent && this.fxTriggers.length < 12) {
      this.fxTriggers.push({
        fx: fxEvent,
        x: Math.floor(arenaX / 4),
        y: Math.floor(arenaY / 4),
      });
    }

    return {
      convertedVoxels,
      resultMat,
      secondaryMat,
      popupLabel,
      fxEvent,
    };
  }

  /**
   * Stamps a single physical sprite pixel into the cellular grid AND checks for immediate
   * cellular reactions (e.g., Rider Gear Gold touching Lightning, Dragon Sand touching opposing
   * elements without transmuting while alive, or Silver Gear touching DarkShadow/Hellfire).
   */
  public stampSpritePixel(
    gx: number,
    gy: number,
    spriteMat: CellMat,
    abgrColor: number,
    owner: number
  ): void {
    if (gy < 0 || gy >= this.height) return;
    const wx = ((Math.floor(gx) % this.width) + this.width) % this.width;
    const idx = Math.floor(gy) * this.width + wx;
    const existingCell = this.cells[idx];
    const existingMat = unpackMat(existingCell);
    const existingOwner = unpackOwner(existingCell);

    if (existingMat !== CellMat.Empty && !isTransientSpriteMat(existingMat)) {
      if (spriteMat === CellMat.SheepWool) {
        // Live Sheep Wool roasts into Roast Lamb on Fire/Lava/Hellfire/CinderAsh or Lightning contact (any owner!)
        const roastCause = isRoastingMaterial(existingMat);
        if (roastCause) {
          if (this.roastTriggers.length < 12) {
            this.roastTriggers.push({ x: wx, y: Math.floor(gy), cause: roastCause });
          }
          if (this.fxTriggers.length < 12) {
            this.fxTriggers.push({
              fx: roastCause === 'LIGHTNING' ? 'SPARK_BURST' : 'STEAM_CLOUD',
              x: wx,
              y: Math.floor(gy),
            });
          }
        }
      } else if (spriteMat === CellMat.InvulnMetal) {
        // Invulnerable Metal coins & ingots never take damage or dissolve — only spark on Fire/Lightning!
        if (
          (existingMat === CellMat.Lightning || existingMat === CellMat.Fire) &&
          this.fxTriggers.length < 12 &&
          this.prng.nextFloat() < 0.22
        ) {
          this.fxTriggers.push({ fx: 'SPARK_BURST', x: wx, y: Math.floor(gy) });
        }
      } else if (existingOwner !== owner) {
        if (isDragonSandMat(spriteMat)) {
          // Color-specific living Dragon Sand: evaluate immunity/weakness with NO chemical transmutation
          this.handleDragonSandContact(
            existingMat,
            existingOwner,
            spriteMat,
            owner,
            wx,
            Math.floor(gy)
          );
        } else {
          // Rider Gear & Generic Monster Body: O(1) WORKBOOK_REACTIONS lookup
          const rule = WORKBOOK_REACTIONS.get(reactionKey(existingMat, spriteMat));
          if (rule) {
            if (rule.fxSpawn && this.fxTriggers.length < 12) {
              this.fxTriggers.push({ fx: rule.fxSpawn, x: wx, y: Math.floor(gy) });
            }
            if (rule.statusTarget && this.statusTriggers.length < 16) {
              this.statusTriggers.push({
                targetOwner: owner,
                status: rule.statusTarget,
                x: wx,
                y: Math.floor(gy),
                sourceMat: existingMat,
                damageMult: 1.0,
                isSuperEffective:
                  rule.statusTarget === 'SUPER_STUN' || rule.statusTarget === 'SILVER_BANE',
              });
            }
          }
        }
      }
    }

    // Never overwrite solid biome terrain or anchored permanent biome pool cells with transient sprite masks
    // (otherwise clearTransientSpriteMasks() on the next frame erases holes out of ledges and floor pools!)
    if (
      isSolidTerrainMat(existingMat, true) ||
      this.isPermanentBiomePoolCell(wx, Math.floor(gy), existingCell)
    ) {
      return;
    }

    this.cells[idx] = packCell(spriteMat, owner, 255, this.clockBit);
    this.spriteColors[idx] = abgrColor >>> 0;
  }

  /**
   * Disassembles or sheds physical pixels from a sprite into ballistic falling-sand particles
   * (used on joust clashes, crits, wing-flaps, and dragon/monster death explosions!).
   */
  public spawnPhysicalSpriteDebris(
    arenaX: number,
    arenaY: number,
    mat: CellMat,
    abgrColor: number,
    count: number,
    speed = 38,
    owner = CELL_OWNER_NEUTRAL
  ): void {
    const gx = arenaX / 4;
    const gy = arenaY / 4;
    let spawned = 0;
    for (let i = 0; i < this.ballisticPool.length && spawned < count; i++) {
      const p = this.ballisticPool[i];
      if (!p.active) {
        const ang = this.prng.range(0, Math.PI * 2);
        const spd = this.prng.range(speed * 0.35, speed);
        p.active = true;
        p.x = gx + this.prng.range(-4, 4);
        p.y = gy + this.prng.range(-4, 4);
        p.vx = Math.cos(ang) * spd;
        p.vy = Math.sin(ang) * spd - 10;
        p.mat = mat;
        p.owner = owner;
        p.life = 0;
        p.maxLife = this.prng.range(0.35, 0.85);
        p.isMortarCluster = false;
        p.mortarRadius = 0;
        p.ignoreTerrain = mat === CellMat.GhostMist;
        p.customColor = abgrColor >>> 0;
        spawned++;
      }
    }
  }

  // ==========================================================================
  // SECTION 3: BIOME-SPECIFIC CELLULAR INITIALIZATION (ENV-01 .. ENV-P02)
  // ==========================================================================

  public initBiomeArena(
    envId: EnvironmentId,
    ledges?: BiomeArenaLedgeSpec[]
  ): void {
    this.environmentId = envId;
    this.cells.fill(0);
    this.spriteColors.fill(0);
    for (const p of this.ballisticPool) p.active = false;

    const activeLedges = ledges ?? getBiomeArenaLedges(envId);

    // 1. Seed Sculpted, Multi-Tier Pixel-Art Ledge Platforms (300x170 cellular grid)
    let ledgeMat = CellMat.Basalt;
    if (envId === 'ENV-02') ledgeMat = CellMat.RimeIce;
    else if (envId === 'ENV-04') ledgeMat = CellMat.TimberBough;
    else if (envId === 'ENV-P01') ledgeMat = CellMat.CloudLedge;
    else if (envId === 'ENV-P02') ledgeMat = CellMat.Obsidian;

    // Pre-computed 6-tone ABGR palettes per biome for crisp hand-crafted stone/ice/timber/cloud masonry
    const C = {
      // ENV-01 Volcanic Basalt & Cracked Magma Stone
      vSpec: hex('#a8a29e') >>> 0,
      vRim: hex('#78716c') >>> 0,
      vLight: hex('#57534e') >>> 0,
      vMid: hex('#3f3a36') >>> 0,
      vDark: hex('#262220') >>> 0,
      vShadow: hex('#141110') >>> 0,
      vCrackHot: hex('#fb923c') >>> 0,
      vCrackCore: hex('#fef08a') >>> 0,
      // ENV-02 Alpine Glacier Ice & Snowdrift
      iSnow: hex('#f8fafc') >>> 0,
      iFrost: hex('#e0f2fe') >>> 0,
      iRim: hex('#7dd3fc') >>> 0,
      iMid: hex('#0284c7') >>> 0,
      iDeep: hex('#0369a1') >>> 0,
      iShadow: hex('#082f49') >>> 0,
      // ENV-03 Storm Peaks Slate & Burnished Bronze Viaduct
      sSpec: hex('#cbd5e1') >>> 0,
      sRim: hex('#94a3b8') >>> 0,
      sLight: hex('#64748b') >>> 0,
      sMid: hex('#475569') >>> 0,
      sDark: hex('#1e293b') >>> 0,
      sRivetHi: hex('#fbbf24') >>> 0,
      sRivet: hex('#d97706') >>> 0,
      // ENV-04 Acid Canopy Ironwood Timber & Bioluminescent Moss
      tSpore: hex('#d9f99d') >>> 0,
      tMossBright: hex('#4ade80') >>> 0,
      tMossDark: hex('#15803d') >>> 0,
      tBarkLight: hex('#854d0e') >>> 0,
      tBarkMid: hex('#5c280b') >>> 0,
      tBarkDark: hex('#3b1806') >>> 0,
      // ENV-05 Pastoral Dressed Limestone & Wildflower Turf
      pGrassBright: hex('#84cc16') >>> 0,
      pGrassMid: hex('#4d7c0f') >>> 0,
      pFlowerGold: hex('#fef08a') >>> 0,
      pFlowerWhite: hex('#f8fafc') >>> 0,
      pStoneLight: hex('#d6d3d1') >>> 0,
      pStoneMid: hex('#78716c') >>> 0,
      pStoneDark: hex('#44403c') >>> 0,
      pDirt: hex('#713f12') >>> 0,
      // ENV-06 Dragon Graveyard Ossuary Bone-Stone & Soul-Teal Runes
      gBoneHi: hex('#e2e8f0') >>> 0,
      gRim: hex('#cbd5e1') >>> 0,
      gLight: hex('#94a3b8') >>> 0,
      gMid: hex('#475569') >>> 0,
      gDark: hex('#1e293b') >>> 0,
      gTealHi: hex('#99f6e4') >>> 0,
      gTeal: hex('#14b8a6') >>> 0,
      // ENV-P01 Heaven Cloud-Marble Colonnade & Forged Gold Filigree
      hGoldHi: hex('#fef08a') >>> 0,
      hGold: hex('#eab308') >>> 0,
      hWhite: hex('#ffffff') >>> 0,
      hCloud: hex('#e2e8f0') >>> 0,
      hShade: hex('#94a3b8') >>> 0,
      // ENV-P02 Hell Obsidian Altar & Brimstone Veins
      dSpec: hex('#6d28d9') >>> 0,
      dRim: hex('#4c1d95') >>> 0,
      dMid: hex('#271738') >>> 0,
      dDark: hex('#140b20') >>> 0,
      dVein: hex('#f43f5e') >>> 0,
      dHot: hex('#fb923c') >>> 0,
    };

    const pickLedgeColor = (
      lx: number,
      ly: number,
      gw: number,
      gh: number,
      cracked: boolean
    ): number => {
      const isTop = ly === 0;
      const isSecondRow = ly === 1;
      const isBottom = ly === gh - 1;
      const isEdge = lx === 0 || lx === gw - 1;
      const isPilaster = lx >= 3 && lx <= gw - 4 && (lx % 12 === 4 || lx % 12 === 5);
      const brickRow = Math.floor(ly / 2);
      const brickShift = (brickRow % 2) * 4;
      const isMortar = (lx + brickShift) % 8 === 0 || (ly > 1 && ly % 2 === 0 && (lx + brickShift) % 4 === 0);

      if (envId === 'ENV-02') {
        const snowDrape = (lx * 5) % 3 === 0 ? 1 : 0;
        if (isTop) return (lx * 7) % 6 === 0 ? C.iFrost : C.iSnow;
        if (isSecondRow && snowDrape === 1 && !isEdge) return C.iFrost;
        if (isBottom) return C.iShadow;
        if (isEdge) return C.iDeep;
        if (isPilaster) return C.iRim;
        return (lx + ly * 3) % 6 === 0 ? C.iRim : (lx + ly) % 3 === 0 ? C.iMid : C.iDeep;
      }
      if (envId === 'ENV-04') {
        const mossDrape = (lx * 3) % 4 === 0 ? 1 : 0;
        if (isTop) {
          if ((lx * 11) % 17 === 0) return C.tSpore;
          return lx % 3 === 0 ? C.tMossBright : C.tMossDark;
        }
        if (isSecondRow && mossDrape === 1 && !isEdge) {
          return lx % 2 === 0 ? C.tMossBright : C.tMossDark;
        }
        if (isBottom || isEdge) return C.tBarkDark;
        const grain = (lx + ly * 4) % 9;
        return grain === 0 || grain === 1 ? C.tBarkLight : grain < 5 ? C.tBarkMid : C.tBarkDark;
      }
      if (envId === 'ENV-05') {
        if (isTop) {
          if ((lx * 13) % 17 === 0) return C.pFlowerGold;
          if ((lx * 11) % 23 === 0) return C.pFlowerWhite;
          return lx % 2 === 0 ? C.pGrassBright : C.pGrassMid;
        }
        if (isSecondRow && !isEdge) {
          return lx % 3 === 0 ? C.pGrassMid : C.pStoneLight;
        }
        if (isBottom || isEdge) return C.pStoneDark;
        if (isPilaster) return C.pStoneLight;
        return isMortar ? C.pStoneDark : (lx + ly) % 4 === 0 ? C.pStoneLight : C.pStoneMid;
      }
      if (envId === 'ENV-03') {
        if (isTop) {
          if (lx % 6 === 2) return C.sRivetHi;
          if (lx % 6 === 3) return C.sRivet;
          return lx % 2 === 0 ? C.sSpec : C.sRim;
        }
        if (isSecondRow && !isEdge) {
          return lx % 6 === 2 || lx % 6 === 3 ? C.sRivet : C.sLight;
        }
        if (isBottom || isEdge) return C.sDark;
        if (isPilaster) return C.sLight;
        return isMortar ? C.sDark : (lx + ly) % 5 === 0 ? C.sLight : C.sMid;
      }
      if (envId === 'ENV-06') {
        if (isTop) {
          if (lx % 8 === 4) return C.gTealHi;
          return lx % 3 === 0 ? C.gBoneHi : C.gRim;
        }
        if (isSecondRow && !isEdge) {
          return lx % 8 === 4 ? C.gTeal : C.gLight;
        }
        if (isBottom || isEdge) return C.gDark;
        if (isPilaster) return C.gBoneHi;
        return isMortar ? C.gDark : (lx + ly) % 4 === 0 ? C.gLight : C.gMid;
      }
      if (envId === 'ENV-P01') {
        if (isTop) return lx % 4 === 0 ? C.hGoldHi : lx % 4 === 1 ? C.hGold : C.hWhite;
        if (isSecondRow && !isEdge) return lx % 4 === 0 ? C.hGold : C.hWhite;
        if (isBottom) return C.hShade;
        if (isPilaster) return C.hGold;
        return isMortar ? C.hShade : C.hCloud;
      }
      if (envId === 'ENV-P02') {
        if (cracked && (lx + ly * 3) % 8 === 0) {
          return ly <= 1 ? C.vCrackCore : C.dVein;
        }
        if (isTop) return (lx + 2) % 6 === 0 ? C.dHot : lx % 2 === 0 ? C.dSpec : C.dRim;
        if (isSecondRow && !isEdge) return (lx + 2) % 6 === 0 ? C.dVein : C.dRim;
        if (isBottom || isEdge) return C.dDark;
        if ((lx * 5 + ly * 7) % 11 === 0) return C.dVein;
        return isMortar ? C.dDark : C.dMid;
      }
      // ENV-01 Volcanic Basalt (with glowing lava cracks on cracked central bridge!)
      if (cracked && (lx + ly * 3) % 8 === 0) {
        return ly <= 1 ? C.vCrackCore : C.vCrackHot;
      }
      if (isTop) return isEdge ? C.vDark : lx % 4 === 0 ? C.vSpec : lx % 2 === 0 ? C.vRim : C.vLight;
      if (isSecondRow && !isEdge) return lx % 5 === 0 ? C.vRim : C.vLight;
      if (isBottom || isEdge) return C.vShadow;
      if (isPilaster) return C.vLight;
      return isMortar ? C.vDark : (lx + ly) % 5 === 0 ? C.vLight : C.vMid;
    };

    for (const l of activeLedges) {
      const x0 = Math.floor(l.x / 4);
      const y0 = Math.floor(l.y / 4);
      const gw = Math.floor(l.w / 4);
      const gh = Math.max(4, Math.floor(l.h / 4));
      const mat = l.cracked && envId === 'ENV-01' ? CellMat.CrackedBasalt : ledgeMat;

      // Tier 1 & 2: Main Sculpted Ashlar / Timber / Glacier Core (x0..x0+gw-1, y0..y0+gh-1)
      for (let py = y0; py < y0 + gh; py++) {
        for (let px = x0; px < x0 + gw; px++) {
          const col = pickLedgeColor(px - x0, py - y0, gw, gh, l.cracked);
          this.setCell(px, py, mat, CELL_OWNER_NEUTRAL, 255, col);
        }
      }

      // Raised Corner Battlement Plinths / End-Caps on y0 - 1 so ledges have a true architectural silhouette
      if (gw >= 16 && y0 >= 3) {
        const capCol = pickLedgeColor(1, 0, gw, gh, false);
        const capTrim = pickLedgeColor(2, 1, gw, gh, false);
        for (let cx = 0; cx < 3; cx++) {
          this.setCell(x0 + cx, y0 - 1, mat, CELL_OWNER_NEUTRAL, 255, cx === 1 ? capCol : capTrim);
          this.setCell(
            x0 + gw - 1 - cx,
            y0 - 1,
            mat,
            CELL_OWNER_NEUTRAL,
            255,
            cx === 1 ? capCol : capTrim
          );
        }
      }

      // Contained Ledge Liquid Basins (framed by 2px stone retaining curbs & anchored at life = 255 so they never spill or evaporate!)
      const wantsWaterBasin =
        (envId === 'ENV-03' && gw >= 14 && y0 >= 3) ||
        (envId === 'ENV-05' && Boolean(l.hasBasin) && gw >= 18 && y0 >= 3);
      const wantsLavaBasin =
        (envId === 'ENV-P02' || envId === 'ENV-01') &&
        Boolean(l.hasBasin) &&
        gw >= 18 &&
        y0 >= 3;

      if (wantsWaterBasin || wantsLavaBasin) {
        const puddleLeft = x0 + Math.floor(gw * 0.28);
        const puddleRight = x0 + Math.floor(gw * 0.72);
        const curbCol = pickLedgeColor(2, 0, gw, gh, false);
        // Left & right retaining stone curbs at y0 - 1 keep the basin visually and physically enclosed
        this.setCell(puddleLeft - 2, y0 - 1, mat, CELL_OWNER_NEUTRAL, 255, curbCol);
        this.setCell(puddleLeft - 1, y0 - 1, mat, CELL_OWNER_NEUTRAL, 255, curbCol);
        this.setCell(puddleRight, y0 - 1, mat, CELL_OWNER_NEUTRAL, 255, curbCol);
        this.setCell(puddleRight + 1, y0 - 1, mat, CELL_OWNER_NEUTRAL, 255, curbCol);
        const basinMat = wantsLavaBasin ? CellMat.Lava : CellMat.SeaWater;
        for (let px = puddleLeft; px < puddleRight; px++) {
          this.setCell(px, y0 - 1, basinMat, CELL_OWNER_NEUTRAL, 255, 0);
        }
      }

      // Tier 3: Contiguous Stepped Corbel Arch & Tapered Floating-Island Under-Keel
      for (let px = x0 + 2; px < x0 + gw - 2; px++) {
        const lx = px - x0;
        const edgeDist = Math.min(lx, gw - 1 - lx);
        const normX = (lx - gw * 0.5) / Math.max(1, gw * 0.5);
        // Smooth stepped corbel base (1-2 rows deep across the span) plus central/pillar stalactites
        let keelDepth = edgeDist >= 5 ? 2 : edgeDist >= 2 ? 1 : 0;
        if (edgeDist >= 8 && Math.abs(normX) < 0.55) {
          keelDepth = 3;
        }
        if (envId === 'ENV-02' && lx % 6 === 3 && edgeDist >= 4) {
          keelDepth = 4 + (px % 2);
        } else if (envId === 'ENV-04' && lx % 7 === 3 && edgeDist >= 4) {
          keelDepth = 4 + (px % 2);
        } else if ((envId === 'ENV-01' || envId === 'ENV-P02' || envId === 'ENV-06') && lx % 8 === 4 && edgeDist >= 5) {
          keelDepth = 4;
        }

        for (let iy = 0; iy < keelDepth; iy++) {
          const underCol =
            envId === 'ENV-02'
              ? iy === keelDepth - 1 && keelDepth >= 4
                ? C.iSnow
                : iy === 0
                ? C.iDeep
                : C.iMid
              : envId === 'ENV-04'
              ? iy >= 2
                ? iy === keelDepth - 1
                  ? C.tMossBright
                  : C.tMossDark
                : C.tBarkDark
              : envId === 'ENV-P01'
              ? iy === 0
                ? C.hGold
                : C.hShade
              : envId === 'ENV-P02'
              ? iy === 0 && lx % 5 === 0
                ? C.dVein
                : C.dDark
              : envId === 'ENV-05'
              ? iy === 0
                ? C.pStoneMid
                : C.pStoneDark
              : envId === 'ENV-03'
              ? iy === 0 && lx % 6 === 2
                ? C.sRivet
                : C.sDark
              : envId === 'ENV-06'
              ? iy === keelDepth - 1 && keelDepth >= 3
                ? C.gRim
                : C.gDark
              : iy === 0
              ? C.vDark
              : C.vShadow;
          // Structural corbel rows (iy <= 1) are permanent (life = 255); hanging icicle tips in ENV-02 (iy >= 2) use life = 220 so heavy impacts can dislodge them
          const underLife = envId === 'ENV-02' && iy >= 2 ? 220 : 255;
          this.setCell(px, y0 + gh + iy, mat, CELL_OWNER_NEUTRAL, underLife, underCol);
        }
      }
    }

    // 2. Seed Bottom 12-Cell Floor / Hazard Sea / Anchored Mist Bed (y = H - 12 .. H - 1)
    // All 8 biomes use life = 255 and owner = CELL_OWNER_NEUTRAL so the floor level never floats away or turns to vapor at match start!
    const floorTop = this.height - 12;
    for (let py = floorTop; py < this.height; py++) {
      const depth = py - floorTop; // 0 (surface) .. 11 (deep floor)
      for (let px = 0; px < this.width; px++) {
        if (envId === 'ENV-01' || envId === 'ENV-P02') {
          // Lava animated dynamically in drawToPixelFxFrame (customColor = 0)
          this.setCell(px, py, CellMat.Lava, CELL_OWNER_NEUTRAL, 255, 0);
        } else if (envId === 'ENV-02') {
          const iceCol =
            depth === 0
              ? C.iSnow
              : depth === 1
              ? (px + depth) % 3 === 0
                ? C.iFrost
                : C.iRim
              : depth <= 3
              ? (px + depth) % 3 === 0
                ? C.iRim
                : C.iMid
              : (px * 5 + depth * 3) % 11 === 0
              ? C.iMid
              : depth < 7
              ? C.iDeep
              : C.iShadow;
          this.setCell(px, py, CellMat.RimeIce, CELL_OWNER_NEUTRAL, 255, iceCol);
        } else if (envId === 'ENV-03') {
          this.setCell(
            px,
            py,
            px % 4 === 0 && depth < 3 ? CellMat.ThermalUpdraft : CellMat.CloudMist,
            CELL_OWNER_NEUTRAL,
            255,
            0
          );
        } else if (envId === 'ENV-04') {
          // Animated bubbling emerald acid mire in drawToPixelFxFrame
          this.setCell(px, py, CellMat.VenomAcid, CELL_OWNER_NEUTRAL, 255, 0);
        } else if (envId === 'ENV-05') {
          // Lush layered Pastoral meadow floor: wildflowers & grass -> rich loam -> bedrock
          const pastoralCol =
            depth === 0
              ? (px * 17) % 23 === 0
                ? C.pFlowerGold
                : (px * 13) % 29 === 0
                ? C.pFlowerWhite
                : px % 2 === 0
                ? C.pGrassBright
                : C.pGrassMid
              : depth === 1
              ? (px + depth) % 3 === 0
                ? C.pGrassMid
                : C.pDirt
              : depth < 5
              ? (px * 7 + depth) % 5 === 0
                ? C.pStoneMid
                : C.pDirt
              : (px + depth * 4) % 9 === 0
              ? C.pStoneLight
              : C.pStoneDark;
          this.setCell(px, py, CellMat.Basalt, CELL_OWNER_NEUTRAL, 255, pastoralCol);
        } else if (envId === 'ENV-06') {
          if (depth > 5) {
            const flagCol =
              (px + depth * 4) % 10 === 0 || depth === 6 ? C.gDark : C.gMid;
            this.setCell(px, py, CellMat.Basalt, CELL_OWNER_NEUTRAL, 255, flagCol);
          } else {
            this.setCell(px, py, CellMat.GhostMist, CELL_OWNER_NEUTRAL, 255, 0);
          }
        } else if (envId === 'ENV-P01') {
          const heavenCol =
            depth === 0
              ? px % 5 === 0
                ? C.hGoldHi
                : C.hWhite
              : depth < 5
              ? C.hCloud
              : C.hShade;
          this.setCell(
            px,
            py,
            (px + py) % 6 === 0 && depth < 3 ? CellMat.HolyLight : CellMat.CloudMist,
            CELL_OWNER_NEUTRAL,
            255,
            heavenCol
          );
        }
      }
    }

    // Water Hub Micro-Source: ENV-05 Pastoral Heartland central stone water trough / fountain basin
    if (envId === 'ENV-05') {
      const cx = Math.floor(this.width / 2);
      const troughHalfW = 16;
      for (let py = floorTop - 1; py < floorTop + 4; py++) {
        for (let px = cx - troughHalfW; px <= cx + troughHalfW; px++) {
          const isCurbWall =
            px === cx - troughHalfW ||
            px === cx - troughHalfW + 1 ||
            px === cx + troughHalfW - 1 ||
            px === cx + troughHalfW;
          if (py === floorTop - 1) {
            if (isCurbWall) {
              this.setCell(px, py, CellMat.Basalt, CELL_OWNER_NEUTRAL, 255, C.pStoneLight);
            }
          } else if (isCurbWall || py === floorTop + 3) {
            this.setCell(
              px,
              py,
              CellMat.Basalt,
              CELL_OWNER_NEUTRAL,
              255,
              py === floorTop ? C.pStoneLight : C.pStoneMid
            );
          } else {
            this.setCell(px, py, CellMat.SeaWater, CELL_OWNER_NEUTRAL, 255, 0);
          }
        }
      }
    }
  }

  /**
   * Side-scrolls the cellular falling-sand matrix leftward by `shiftCols` grid columns
   * during the Flappy-style Egg-Stealing Escape phase:
   * - Airborne / falling sand & elemental breath trails shift left and exit off-screen.
   * - The bottom biome hazard floor band (`height - 14 .. height - 1`) wrap-scrolls seamlessly.
   * - Active ballistic sand debris shifts left in sync.
   */
  public scrollArenaSandLeft(shiftCols: number): void {
    const s = Math.floor(shiftCols);
    if (s <= 0 || s >= this.width) return;

    const w = this.width;
    const h = this.height;
    const floorStartY = Math.max(0, h - 14);

    // 1. Shift airborne & upper-arena non-transient cells leftward
    for (let y = 0; y < floorStartY; y++) {
      const rowOffset = y * w;
      for (let x = 0; x < w - s; x++) {
        const srcIdx = rowOffset + x + s;
        const dstIdx = rowOffset + x;
        const srcMat = unpackMat(this.cells[srcIdx]);
        if (isTransientSpriteMat(srcMat)) {
          this.cells[dstIdx] = 0;
          this.spriteColors[dstIdx] = 0;
        } else {
          this.cells[dstIdx] = this.cells[srcIdx];
          this.spriteColors[dstIdx] = this.spriteColors[srcIdx];
        }
      }
      for (let x = w - s; x < w; x++) {
        const dstIdx = rowOffset + x;
        this.cells[dstIdx] = 0;
        this.spriteColors[dstIdx] = 0;
      }
    }

    // 2. Seamlessly wrap-scroll the sculpted biome floor / lava / acid / meadow band
    const tmpCells = new Uint32Array(s);
    const tmpColors = new Uint32Array(s);
    for (let y = floorStartY; y < h; y++) {
      const rowOffset = y * w;
      for (let x = 0; x < s; x++) {
        tmpCells[x] = this.cells[rowOffset + x];
        tmpColors[x] = this.spriteColors[rowOffset + x];
      }
      for (let x = 0; x < w - s; x++) {
        this.cells[rowOffset + x] = this.cells[rowOffset + x + s];
        this.spriteColors[rowOffset + x] = this.spriteColors[rowOffset + x + s];
      }
      for (let x = 0; x < s; x++) {
        const dstIdx = rowOffset + (w - s + x);
        this.cells[dstIdx] = tmpCells[x];
        this.spriteColors[dstIdx] = tmpColors[x];
      }
    }

    // 3. Shift active ballistic sand particles leftward
    for (const pt of this.ballisticPool) {
      if (!pt.active) continue;
      pt.x -= s;
      if (pt.x < 0) {
        pt.active = false;
      }
    }
  }

  /**
   * Shatters CrackedBasalt (ENV-01), crumbles Obsidian (ENV-P02), or dislodges hanging
   * IcicleShards (ENV-02) when struck by a heavy dragon dive (X-C01 Drake / X-N04 Linnorm)
   * or high-momentum clash shockwave.
   */
  public triggerTerrainImpactShockwave(
    arenaX: number,
    arenaY: number,
    radiusPx = 12,
    isHeavyChopper = false
  ): void {
    const cx = Math.floor(arenaX / 4);
    const cy = Math.floor(arenaY / 4);
    for (let dy = -radiusPx; dy <= radiusPx; dy++) {
      for (let dx = -radiusPx; dx <= radiusPx; dx++) {
        if (dx * dx + dy * dy > radiusPx * radiusPx) continue;
        const gx = cx + dx;
        const gy = cy + dy;
        const mat = this.getMat(gx, gy);

        if (mat === CellMat.CrackedBasalt && isHeavyChopper) {
          this.setCell(gx, gy, CellMat.CinderAsh, CELL_OWNER_NEUTRAL, 160);
          if (this.prng.nextBool()) {
            this.spawnPhysicalSpriteDebris(
              gx * 4,
              gy * 4,
              CellMat.CinderAsh,
              hex('#fb923c') >>> 0,
              1,
              45
            );
          }
        } else if (mat === CellMat.Obsidian && unpackLife(this.getRaw(gx, gy)) < 255) {
          this.setCell(gx, gy, CellMat.CinderAsh, CELL_OWNER_NEUTRAL, 140);
        } else if (
          mat === CellMat.RimeIce &&
          this.environmentId === 'ENV-02' &&
          dy > 0 &&
          unpackLife(this.getRaw(gx, gy)) < 255
        ) {
          // Dislodge hanging icicle tip into falling IcicleShard while keeping structural glacier core intact
          if (this.getMat(gx, gy + 1) === CellMat.Empty) {
            this.setCell(gx, gy, CellMat.IcicleShard, CELL_OWNER_NEUTRAL, 180);
          }
        }
      }
    }
  }

  // ==========================================================================
  // SECTION 2: BREATH GEOMETRY (AXIS Z) & LEFT-HAND RELICS (AXIS LH)
  // ==========================================================================

  /**
   * Emits Dragon Breath into the cellular grid + ballistic particle pool according to
   * the dragon's Axis-Z Head geometry (Z-01 Cone, Z-02 DDA Wrapping Beam, Z-03 Mortar Orb,
   * Z-04 Lingering Cloud) and Axis-Y Color (including Y-M04 Tiger Stripe dual-color alternation).
   */
  public emitDragonBreath(params: {
    arenaX: number;
    arenaY: number;
    aimAngle: number;
    headSlot: HeadSlotId;
    primaryColor: ColorSlotId;
    secondaryColor?: ColorSlotId;
    owner: number;
  }): void {
    const {
      arenaX,
      arenaY,
      aimAngle,
      headSlot,
      primaryColor,
      secondaryColor,
      owner,
    } = params;

    const gx = arenaX / 4;
    const gy = arenaY / 4;
    const matA = dragonColorToCellMat(primaryColor);
    const matB =
      primaryColor === 'Y-M04'
        ? dragonColorToCellMat(secondaryColor ?? 'Y-C02')
        : matA;
    const isGhostOrArcane =
      matA === CellMat.GhostMist || matA === CellMat.ArcaneAether;

    if (headSlot === 'Z-01') {
      // Z-01 Horned Head: Tapered wide-angle CONE that settles cleanly onto ledges
      const count = 16;
      for (let k = 0; k < count; k++) {
        const chosenMat = k % 2 === 0 ? matA : matB;
        const spread = this.prng.range(-0.3, 0.3);
        const speed = this.prng.range(36, 78);
        this.spawnBallisticParticle({
          x: gx,
          y: gy,
          vx: Math.cos(aimAngle + spread) * speed,
          vy: Math.sin(aimAngle + spread) * speed,
          mat: chosenMat,
          owner,
          maxLife: this.prng.range(0.32, 0.64),
          isMortarCluster: false,
          mortarRadius: 0,
          ignoreTerrain: isGhostOrArcane,
        });
      }
    } else if (headSlot === 'Z-02') {
      // Z-02 Frilled Head: Screen-Wrapping DDA Raycast BEAM across the cellular grid
      this.castScreenWrappingDdaBeam({
        startX: gx,
        startY: gy,
        angle: aimAngle,
        lengthPx: 135,
        matA,
        matB,
        owner,
        pierceSolidTerrain: isGhostOrArcane,
      });
    } else if (headSlot === 'Z-03') {
      // Z-03 Heavy Maw Head: Gravity-affected MORTAR ORB that detonates radially into a 6px stamp
      const horizontalBias = Math.abs(Math.cos(aimAngle));
      this.spawnBallisticParticle({
        x: gx,
        y: gy,
        vx: Math.cos(aimAngle) * 85,
        vy: Math.sin(aimAngle) * 85 - 24 * horizontalBias,
        mat: matA,
        owner,
        maxLife: 1.35,
        isMortarCluster: true,
        mortarRadius: 6,
        ignoreTerrain: false,
      });
    } else {
      // Z-04 Armored Crest Head: Lingering low-gravity cellular gas CLOUD along full 360° aimAngle
      const cloudCenterX = gx + Math.cos(aimAngle) * 20;
      const cloudCenterY = gy + Math.sin(aimAngle) * 20;
      for (let dy = -6; dy <= 6; dy++) {
        for (let dx = -10; dx <= 10; dx++) {
          if ((dx * dx) / 100 + (dy * dy) / 36 <= 1 && this.prng.nextFloat() < 0.32) {
            const tx = cloudCenterX + dx;
            const ty = cloudCenterY + dy;
            if (this.getMat(tx, ty) === CellMat.Empty) {
              const chosenMat = (dx + dy) % 2 === 0 ? matA : matB;
              this.setCell(tx, ty, chosenMat, owner, 135);
            }
          }
        }
      }
    }
  }

  /**
   * Executes a stepped DDA Raycast across the 300x170 grid with horizontal modulo wrapping
   * (`gx = (gx + width) % width`), converting traversed cells and depositing active material.
   * Arcane (`GEM-07` / `Y-R03`) & Ghost (`GEM-08` / `Y-R04`) skip solid terrain checks!
   */
  public castScreenWrappingDdaBeam(params: {
    startX: number;
    startY: number;
    angle: number;
    lengthPx: number;
    matA: CellMat;
    matB?: CellMat;
    owner: number;
    pierceSolidTerrain: boolean;
  }): { hitX: number; hitY: number; stoppedByTerrain: boolean; stepsTaken: number } {
    const {
      startX,
      startY,
      angle,
      lengthPx,
      matA,
      matB = matA,
      owner,
      pierceSolidTerrain,
    } = params;

    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let currX = startX;
    let currY = startY;

    for (let step = 0; step < lengthPx; step++) {
      currX = ((currX + dx) % this.width + this.width) % this.width;
      currY += dy;
      if (currY < 2 || currY >= this.height - 2) {
        return { hitX: currX, hitY: currY, stoppedByTerrain: true, stepsTaken: step };
      }

      const gx = Math.floor(currX);
      const gy = Math.floor(currY);
      const existing = this.getMat(gx, gy);

      // Check if blocked by RelicWard (LH-01 Shield reflects beams!)
      if (existing === CellMat.RelicWard && unpackOwner(this.cells[this.index(gx, gy)]) !== owner) {
        return { hitX: gx, hitY: gy, stoppedByTerrain: true, stepsTaken: step };
      }

      // Trigger cellular reactions along beam path (e.g., boiling SeaWater to Steam or burning TimberBough)
      if (existing !== CellMat.Empty) {
        const existingOwner = unpackOwner(this.cells[this.index(gx, gy)]);
        if (isDragonSandMat(existing)) {
          // Living Dragon Sand: evaluate immunity/weakness without transmuting the dragon sand!
          this.handleDragonSandContact(matA, owner, existing, existingOwner, gx, gy);
        } else if (!isTransientSpriteMat(existing) || existingOwner !== owner) {
          const rule = WORKBOOK_REACTIONS.get(reactionKey(matA, existing));
          if (rule) {
            if (!isTransientSpriteMat(existing)) {
              if (!this.isPermanentBiomeTerrainOrPoolCell(gx, gy)) {
                this.setCell(gx, gy, rule.nextTarget, owner, 140);
              } else if (
                rule.nextTarget !== CellMat.Empty &&
                gy > 2 &&
                this.getMat(gx, gy - 1) === CellMat.Empty
              ) {
                this.setCell(gx, gy - 1, rule.nextTarget, owner, 85);
              }
            }
            if (rule.explosionRadius && rule.explosionRadius > 0) {
              this.executeAlchemicalDetonation({
                gx,
                gy,
                radius: rule.explosionRadius,
                primaryMat: rule.explosionMat ?? rule.nextSource ?? matA,
                secondaryMat: rule.explosionSecondaryMat ?? rule.nextTarget,
                force: rule.explosionForce ?? 260,
                owner,
                label: rule.reactionLabel,
              });
            }
            if (rule.statusTarget && isTransientSpriteMat(existing)) {
              this.statusTriggers.push({
                targetOwner: existingOwner,
                status: rule.statusTarget,
                x: gx,
                y: gy,
                sourceMat: matA,
                damageMult: 1.0,
              });
            }
          }
        }
      }

      // Check solid terrain stoppage unless Arcane / Ghost phase-bolt
      if (!pierceSolidTerrain && isSolidTerrainMat(existing, this.cloudPhaseSolid)) {
        return { hitX: gx, hitY: gy, stoppedByTerrain: true, stepsTaken: step };
      }

      // Stamp 3px thick energy beam wake into cellular grid
      const chosenMat = step % 2 === 0 ? matA : matB;
      for (let offset = -1; offset <= 1; offset++) {
        const bx = gx + Math.round(-dy * offset);
        const by = gy + Math.round(dx * offset);
        if (this.getMat(bx, by) === CellMat.Empty) {
          this.setCell(bx, by, chosenMat, owner, 45);
        }
      }
    }

    return { hitX: currX, hitY: currY, stoppedByTerrain: false, stepsTaken: lengthPx };
  }

  /**
   * Emits Left-Hand Elemental Relic (LH-01 Shield Ward, LH-02 Orbiting Satellites,
   * LH-03 Vertical Staff Column, LH-04 Wrapping DDA Javelin) into the cellular grid.
   */
  public emitLeftHandRelic(params: {
    form: LeftHandFormId;
    element: GemElement;
    arenaX: number;
    arenaY: number;
    facing: 1 | -1;
    dragonScale: number;
    animTime: number;
    owner: number;
  }): void {
    const {
      form,
      element,
      arenaX,
      arenaY,
      facing,
      dragonScale,
      animTime,
      owner,
    } = params;

    const gx = Math.floor(arenaX / 4);
    const gy = Math.floor(arenaY / 4);
    const elemMat = gemElementToCellMat(element);
    const isArcaneOrGhost =
      element === 'Arcane' || element === 'Ghost';

    if (form === 'LH-01') {
      // LH-01 Shield: Stamps a curved arc of RELIC_WARD cells ahead of the mount
      const radius = Math.round(11 * dragonScale);
      for (let a = -1.05; a <= 1.05; a += 0.12) {
        const wx = gx + Math.round(Math.cos(a) * radius * facing);
        const wy = gy + Math.round(Math.sin(a) * radius);
        this.setCell(wx, wy, CellMat.RelicWard, owner, 120);
        this.setCell(wx + facing, wy, CellMat.RelicWard, owner, 120);
      }
    } else if (form === 'LH-02') {
      // LH-02 Orb: 3 orbiting satellite emitters around the dragon's scaled capsule
      const orbitR = 11 * dragonScale;
      for (let s = 0; s < 3; s++) {
        const ang = animTime * 5 + (s * Math.PI * 2) / 3;
        const sx = gx + Math.round(Math.cos(ang) * orbitR);
        const sy = gy + Math.round(Math.sin(ang) * orbitR * 0.78);
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (this.getMat(sx + dx, sy + dy) === CellMat.Empty) {
              this.setCell(sx + dx, sy + dy, elemMat, owner, 50);
            }
          }
        }
      }
    } else if (form === 'LH-03') {
      // LH-03 Staff: Scans vertically from ceiling or floor until hitting a blocking cell
      // (TIMBER_BOUGH stops standard vertical Staffs in ENV-04, while GEM-08 Ghost passes through all ledges!)
      const colX = ((gx + facing * 36) % this.width + this.width) % this.width;
      const fromFloor =
        element === 'Fire' || element === 'Venom' || element === 'Dark';
      const startY = fromFloor ? this.height - 12 : 4;
      const endY = fromFloor ? 4 : this.height - 12;
      const stepY = fromFloor ? -1 : 1;

      for (let y = startY; y !== endY; y += stepY) {
        const existing = this.getMat(colX, y);
        if (existing !== CellMat.Empty) {
          const existingOwner = unpackOwner(this.cells[this.index(colX, y)]);
          if (isDragonSandMat(existing)) {
            this.handleDragonSandContact(elemMat, owner, existing, existingOwner, colX, y);
          } else if (!isTransientSpriteMat(existing)) {
            const rule = WORKBOOK_REACTIONS.get(reactionKey(elemMat, existing));
            if (rule) {
              if (!this.isPermanentBiomeTerrainOrPoolCell(colX, y)) {
                this.setCell(colX, y, rule.nextTarget, owner, 140);
              }
              if (rule.explosionRadius && rule.explosionRadius > 0) {
                this.executeAlchemicalDetonation({
                  gx: colX,
                  gy: y,
                  radius: rule.explosionRadius,
                  primaryMat: rule.explosionMat ?? rule.nextSource ?? elemMat,
                  secondaryMat: rule.explosionSecondaryMat ?? rule.nextTarget,
                  force: rule.explosionForce ?? 260,
                  owner,
                  label: rule.reactionLabel,
                });
              }
            }
          }
          // Blocked by solid terrain (especially TIMBER_BOUGH in ENV-04) unless Ghost Gem (GEM-08)
          if (element !== 'Ghost' && isSolidTerrainMat(existing, this.cloudPhaseSolid)) {
            break;
          }
        }
        for (let dx = -3; dx <= 3; dx++) {
          if (this.getMat(colX + dx, y) === CellMat.Empty) {
            this.setCell(colX + dx, y, elemMat, owner, 75);
          }
        }
      }
    } else if (form === 'LH-04') {
      // LH-04 Javelin: Screen-Wrapping DDA Raycast Beam (Arcane & Ghost pierce solid terrain!)
      this.castScreenWrappingDdaBeam({
        startX: gx + facing * 7,
        startY: gy - 2,
        angle: facing === 1 ? 0 : Math.PI,
        lengthPx: 185,
        matA: elemMat,
        owner,
        pierceSolidTerrain: isArcaneOrGhost,
      });
    }
  }

  /**
   * Emits Axis-W Noble Wingless Dragon Aura Wakes along their Snake.io path-following spine
   * (W-A01 CloudMist, W-A02 SeaWater, W-A03 WindPlume, W-A04 RimeAsh dual Frost+CinderAsh),
   * including Y-M04 Tiger Stripe dual-color blending!
   */
  public emitNobleAuraWake(params: {
    arenaX: number;
    arenaY: number;
    propulsion: PropulsionSlotId;
    primaryColor: ColorSlotId;
    secondaryColor?: ColorSlotId;
    owner: number;
  }): void {
    const {
      arenaX,
      arenaY,
      propulsion,
      primaryColor,
      secondaryColor,
      owner,
    } = params;

    const gx = Math.floor(arenaX / 4);
    const gy = Math.floor(arenaY / 4);

    let wakeMat = noblePropulsionToAuraMat(propulsion);
    if (propulsion === 'W-A04') {
      // W-A04 North Linnorm Aura: Dual frost-crystal and hot-cinder wake
      wakeMat = this.prng.nextBool() ? CellMat.Frost : CellMat.CinderAsh;
    } else if (primaryColor === 'Y-M04') {
      // Tiger Stripe Dual-Color Blending
      wakeMat = this.prng.nextBool()
        ? dragonColorToCellMat(primaryColor)
        : dragonColorToCellMat(secondaryColor ?? 'Y-C02');
    }

    for (let k = 0; k < 2; k++) {
      const ox = Math.round(this.prng.range(-3, 3));
      const oy = Math.round(this.prng.range(-2, 2));
      if (this.getMat(gx + ox, gy + oy) === CellMat.Empty) {
        this.setCell(gx + ox, gy + oy, wakeMat, owner, 95);
      }
    }
  }

  /**
   * Stamps a circular explosion of `mat` into the cellular grid (used by Z-03 Mortar Orb detonation).
   */
  public stampRadialExplosion(
    gx: number,
    gy: number,
    radius: number,
    mat: CellMat,
    owner: number
  ): void {
    const r2 = radius * radius;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy > r2) continue;
        const tx = gx + dx;
        const ty = gy + dy;
        const existing = this.getMat(tx, ty);
        if (existing !== CellMat.Empty) {
          const existingOwner = unpackOwner(this.cells[this.index(tx, ty)]);
          if (existing === CellMat.InvulnMetal || existing === CellMat.CrownToken || existing === CellMat.BoneToken) {
            // Invulnerable tokens & metals are never overwritten by explosions!
            continue;
          }
          if (existing === CellMat.SheepWool) {
            const roastCause = isRoastingMaterial(mat);
            if (roastCause && this.roastTriggers.length < 12) {
              this.roastTriggers.push({ x: tx, y: ty, cause: roastCause });
            }
            continue;
          }
          if (isDragonSandMat(existing)) {
            this.handleDragonSandContact(mat, owner, existing, existingOwner, tx, ty);
            continue;
          }
          if (!isTransientSpriteMat(existing)) {
            const rule = WORKBOOK_REACTIONS.get(reactionKey(mat, existing));
            if (rule) {
              if (!this.isPermanentBiomeTerrainOrPoolCell(tx, ty)) {
                this.setCell(tx, ty, rule.nextTarget, owner, 160);
              }
              continue;
            }
          }
        }
        if (
          !isSolidTerrainMat(existing, this.cloudPhaseSolid) &&
          !isTransientSpriteMat(existing) &&
          !this.isPermanentBiomePoolCell(tx, ty)
        ) {
          this.setCell(tx, ty, mat, owner, 150);
        }
      }
    }
  }

  /**
   * Detonates a swallowed-and-jettisoned Gem (GEM-01..GEM-08) into a violent elemental
   * Energy Nova inside the cellular falling-sand grid + ballistic sand spray!
   */
  public triggerGemEnergyNova(params: {
    arenaX: number;
    arenaY: number;
    gemElement: GemElement;
    owner: number;
  }): { mat: CellMat; radiusArena: number; particleCount: number } {
    const { arenaX, arenaY, gemElement, owner } = params;
    const mat = gemElementToCellMat(gemElement);
    const gx = Math.floor(arenaX / 4);
    const gy = Math.floor(arenaY / 4);
    const coreRadius = 11; // 44px dense cellular core + ballistic nova ring out to ~152px

    this.stampRadialExplosion(gx, gy, coreRadius, mat, owner);

    const pal = MAT_PALETTES[mat];
    const primaryCol = pal ? pal[0] : 0xffffffff;
    const midCol = pal ? pal[1] : 0xffffffff;

    // 48 outward elemental falling-sand projectiles forming the expanding Energy Nova ring
    let spawned = 0;
    const ringCount = 48;
    for (let k = 0; k < ringCount; k++) {
      const ang = (k / ringCount) * Math.PI * 2 + this.prng.range(-0.08, 0.08);
      const spd = this.prng.range(52, 136);
      this.spawnBallisticParticle({
        x: gx + Math.cos(ang) * 2.5,
        y: gy + Math.sin(ang) * 2.5,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 14,
        mat,
        owner,
        maxLife: this.prng.range(0.55, 1.15),
        isMortarCluster: false,
        mortarRadius: 5,
        ignoreTerrain: gemElement === 'Ghost' || gemElement === 'Arcane',
        customColor: k % 2 === 0 ? primaryCol : midCol,
      });
      spawned++;
    }

    // 18 shimmering crystalline gem shards
    this.spawnPhysicalSpriteDebris(
      arenaX,
      arenaY,
      mat,
      0xffffffff,
      18,
      115,
      owner
    );
    spawned += 18;

    if (this.fxTriggers.length < 12) {
      this.fxTriggers.push({
        fx: gemElement === 'Holy' ? 'HOLY_PURGE' : 'SPARK_BURST',
        x: gx,
        y: gy,
      });
    }

    return {
      mat,
      radiusArena: 152,
      particleCount: spawned,
    };
  }

  private spawnBallisticParticle(opts: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    mat: CellMat;
    owner: number;
    maxLife: number;
    isMortarCluster: boolean;
    mortarRadius: number;
    ignoreTerrain: boolean;
    customColor?: number;
  }): void {
    for (let i = 0; i < this.ballisticPool.length; i++) {
      const p = this.ballisticPool[i];
      if (!p.active) {
        p.active = true;
        p.x = opts.x;
        p.y = opts.y;
        p.vx = opts.vx;
        p.vy = opts.vy;
        p.mat = opts.mat;
        p.owner = opts.owner;
        p.life = 0;
        p.maxLife = opts.maxLife;
        p.isMortarCluster = opts.isMortarCluster;
        p.mortarRadius = opts.mortarRadius;
        p.ignoreTerrain = opts.ignoreTerrain;
        p.customColor = opts.customColor ?? 0;
        return;
      }
    }
  }

  // ==========================================================================
  // CELLULAR AUTOMATA & BALLISTIC PARTICLE STEP (60HZ DETERMINISTIC)
  // ==========================================================================

  public step(dt: number): void {
    this.tickCount++;
    this.clockBit ^= 1;

    // ENV-P01 Heaven: Toggle CloudLedge solid/translucent phase every 180 ticks (3 seconds)
    if (this.environmentId === 'ENV-P01') {
      this.cloudPhaseSolid = Math.floor(this.tickCount / 150) % 2 === 0;
    } else {
      this.cloudPhaseSolid = true;
    }

    // Biome-specific atmospheric crosswind currents (strongest in Storm Peaks, gentle breezes elsewhere)
    if (this.environmentId === 'ENV-03') {
      // ENV-03 Storm Peaks: Fierce shifting crosswind gusts & atmospheric rain/lightning spires
      this.windVx =
        Math.sin(this.tickCount * 0.024) * 14 + Math.sin(this.tickCount * 0.061) * 4;
      if (this.tickCount % 190 === 0) {
        const spireX = Math.floor(this.prng.range(45, this.width - 45));
        for (let y = 8; y < this.height - 13; y++) {
          this.setCell(spireX + (y % 3) - 1, y, CellMat.Lightning, CELL_OWNER_NEUTRAL, 28);
        }
      }
      if (this.tickCount % 12 === 0) {
        const rainX = Math.floor(this.prng.range(6, this.width - 6));
        this.setCell(rainX, 3, CellMat.SeaWater, CELL_OWNER_NEUTRAL, 50);
      }
    } else if (this.environmentId === 'ENV-02') {
      // ENV-02 Alpine Glacier: Brisk mountain crosswind & drifting snow flecks
      this.windVx = Math.sin(this.tickCount * 0.015) * 8;
      if (this.tickCount % 14 === 0) {
        const snowX = Math.floor(this.prng.range(6, this.width - 6));
        this.setCell(snowX, 3, CellMat.Frost, CELL_OWNER_NEUTRAL, 65);
      }
    } else if (this.environmentId === 'ENV-04' || this.environmentId === 'ENV-P01') {
      // Coastal Sea & Celestial Spire: High-altitude / oceanic gales
      this.windVx = Math.sin(this.tickCount * 0.018) * 7.5;
    } else if (this.environmentId === 'ENV-01' || this.environmentId === 'ENV-P02') {
      // Volcanic Caldera & Brimstone Abyss: Turbulent ash drafts
      this.windVx = Math.sin(this.tickCount * 0.021) * 5.5;
    } else {
      // Pastoral Heartland & Dragon Graveyard: Rolling shifting breeze
      this.windVx = Math.sin(this.tickCount * 0.014) * 4.5;
    }

    // ENV-01 Volcanic Caldera & ENV-P02 Brimstone Abyss: Tuned molten lava pops & rising ember vents
    if (
      (this.environmentId === 'ENV-01' || this.environmentId === 'ENV-P02') &&
      this.tickCount % 8 === 0
    ) {
      const ventX = Math.floor(this.prng.range(10, this.width - 10));
      if (this.getMat(ventX, this.height - 13) === CellMat.Empty) {
        this.setCell(
          ventX,
          this.height - 13,
          this.environmentId === 'ENV-P02' && this.prng.nextBool()
            ? CellMat.Hellfire
            : CellMat.ThermalUpdraft,
          CELL_OWNER_NEUTRAL,
          58
        );
      }
      if (this.tickCount % 24 === 0) {
        // Periodic bubbling molten lava pop jumping 2-3 cells above the surface
        this.spawnBallisticParticle({
          x: ventX,
          y: this.height - 13,
          vx: this.prng.range(-10, 10),
          vy: this.prng.range(-36, -20),
          mat: this.environmentId === 'ENV-P02' ? CellMat.Hellfire : CellMat.Fire,
          owner: CELL_OWNER_NEUTRAL,
          maxLife: 0.45,
          isMortarCluster: false,
          mortarRadius: 2,
          ignoreTerrain: false,
          customColor: hex('#fef08a') >>> 0,
        });
      }
    } else if (this.environmentId === 'ENV-04' && this.tickCount % 18 === 0) {
      // ENV-04 Acid Marsh: Subtle fizzing venomous mist pops from floor
      const bubbleX = Math.floor(this.prng.range(12, this.width - 12));
      if (this.getMat(bubbleX, this.height - 13) === CellMat.Empty) {
        this.setCell(bubbleX, this.height - 13, CellMat.Steam, CELL_OWNER_NEUTRAL, 42, hex('#86efac') >>> 0);
      }
    } else if (this.environmentId === 'ENV-06' && this.tickCount % 16 === 0) {
      // ENV-06 Dragon Graveyard: Low creeping spectral wisp
      const wispX = Math.floor(this.prng.range(12, this.width - 12));
      if (this.getMat(wispX, this.height - 13) === CellMat.Empty) {
        this.setCell(wispX, this.height - 13, CellMat.GhostMist, CELL_OWNER_NEUTRAL, 54);
      }
    } else if (this.environmentId === 'ENV-P01' && this.tickCount % 16 === 0) {
      // ENV-P01 Heaven: Drifting luminous cloud mote
      const rayX = Math.floor(this.prng.range(12, this.width - 12));
      if (this.getMat(rayX, this.height - 13) === CellMat.Empty) {
        this.setCell(rayX, this.height - 13, CellMat.HolyLight, CELL_OWNER_NEUTRAL, 48);
      }
    }

    // 1. Update Ballistic Particles & Settle into Cellular Grid
    for (let i = 0; i < this.ballisticPool.length; i++) {
      const p = this.ballisticPool[i];
      if (!p.active) continue;

      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        if (p.isMortarCluster) {
          this.stampRadialExplosion(
            Math.floor(p.x),
            Math.floor(p.y),
            p.mortarRadius,
            p.mat,
            p.owner
          );
        } else if (this.getMat(p.x, p.y) === CellMat.Empty) {
          this.setCell(p.x, p.y, p.mat, p.owner, 120, p.customColor);
        }
        continue;
      }

      // Gravity vs Buoyancy
      if (p.isMortarCluster) {
        p.vy += 95 * dt;
      } else if (
        p.mat === CellMat.Fire ||
        p.mat === CellMat.Steam ||
        p.mat === CellMat.CloudMist ||
        p.mat === CellMat.HolyLight
      ) {
        p.vy -= 18 * dt;
        p.vx *= 0.96;
      } else if (p.mat === CellMat.ArcaneAether || p.mat === CellMat.GhostMist) {
        p.vx *= 0.98;
        p.vy *= 0.98;
      } else {
        p.vy += 48 * dt;
        p.vx *= 0.97;
      }

      p.x = ((p.x + (p.vx + this.windVx) * dt) % this.width + this.width) % this.width;
      p.y += p.vy * dt;

      if (p.y < 2 || p.y >= this.height - 2) {
        p.active = false;
        continue;
      }

      const gx = Math.floor(p.x);
      const gy = Math.floor(p.y);
      const hitMat = this.getMat(gx, gy);
      const hitOwner = unpackOwner(this.cells[this.index(gx, gy)]);

      // LH-01 Shield RelicWard reflects hostile ballistic particles!
      if (hitMat === CellMat.RelicWard && hitOwner !== p.owner) {
        p.vx = -p.vx * 1.15;
        p.vy = -p.vy;
        p.owner = hitOwner;
        continue;
      }

        if (
          !p.ignoreTerrain &&
          hitMat !== CellMat.Empty &&
          (isSolidTerrainMat(hitMat, this.cloudPhaseSolid) ||
            (isTransientSpriteMat(hitMat) && hitOwner !== p.owner))
        ) {
          p.active = false;
          if (p.isMortarCluster) {
            this.stampRadialExplosion(gx, gy, p.mortarRadius, p.mat, p.owner);
          } else if (this.getMat(gx, gy - 1) === CellMat.Empty) {
            this.setCell(gx, gy - 1, p.mat, p.owner, 130, p.customColor);
          }
        }
      }

      // 2. Step Cellular Falling-Sand, Density Stratification (Water & Oil), & Alchemy Grid
      const W = this.width;
      const H = this.height;
      const clock = this.clockBit;
      const windShift =
        this.windVx > 5 ? 1 : this.windVx < -5 ? -1 : 0;

      // Scan down to H - 2 so pooled liquids and powders can interact with the floor hazard sea (Lava / Acid / RimeIce at H - 12)
      for (let y = H - 2; y >= 1; y--) {
        const leftToRight = (y + this.tickCount) % 2 === 0;
        for (let stepX = 0; stepX < W; stepX++) {
          const x = leftToRight ? stepX : W - 1 - stepX;
          const idx = y * W + x;
          const cell = this.cells[idx];
          if (cell === 0) continue;

          const mat = unpackMat(cell);
          if (unpackClock(cell) === clock || isTransientSpriteMat(mat)) {
            continue;
          }

          // Transient reaction-spawned RimeIce (life < 240, unlike permanent ENV-02 biome RimeIce with life === 255)
          // gradually sublimates so temporary flash-frozen cells never hang permanently in mid-air
          if (mat === CellMat.RimeIce) {
            const rimeLife = unpackLife(cell);
            if (rimeLife < 240) {
              const nextRimeLife = rimeLife - 2;
              if (nextRimeLife <= 0) {
                this.cells[idx] = 0;
                this.spriteColors[idx] = 0;
              } else {
                this.cells[idx] = packCell(
                  CellMat.RimeIce,
                  unpackOwner(cell),
                  nextRimeLife,
                  clock,
                  unpackFlags(cell)
                );
              }
            }
            continue;
          }

          if (isSolidTerrainMat(mat, true)) {
            continue;
          }

          // Anchored permanent biome floor sea / mist bed / ledge basin cells (life === 255) never float away or decay
          if (this.isPermanentBiomePoolCell(x, y, cell)) {
            continue;
          }

          const owner = unpackOwner(cell);
          let life = unpackLife(cell);
          const flags = unpackFlags(cell);

          // Arcane Zero-G Suspension (FLAG_SUSPENDED): hold particle in place until life expires
          if ((flags & FLAG_SUSPENDED) !== 0) {
            life -= 3;
            if (life <= 0) {
              this.cells[idx] = packCell(mat, owner, 95, clock, flags & ~FLAG_SUSPENDED);
            } else {
              this.cells[idx] = packCell(mat, owner, life, clock, flags);
            }
            continue;
          }

          // Water Hub Micro-Source: Frost & PackedSnow slowly decay; in hot biomes (ENV-01/ENV-P02) or when grounded they thaw into SeaWater,
          // whereas mid-air Frost in normal/cold biomes sublimates cleanly without self-freezing into floating RimeIce blocks
          if (mat === CellMat.Frost || mat === CellMat.PackedSnow) {
            const isHotBiome =
              this.environmentId === 'ENV-01' || this.environmentId === 'ENV-P02';
            const thawRate = isHotBiome
              ? 2
              : this.environmentId === 'ENV-02' && mat === CellMat.PackedSnow
              ? 0
              : 1;
            if (thawRate > 0) {
              life -= thawRate;
              if (life <= 0) {
                const belowMat = y + 1 < H ? unpackMat(this.cells[(y + 1) * W + x]) : CellMat.Empty;
                const isGrounded = isSolidTerrainMat(belowMat, true);
                const meltProb = isHotBiome
                  ? 0.55
                  : isGrounded && this.environmentId !== 'ENV-02'
                  ? 0.15
                  : 0;
                if (meltProb > 0 && this.prng.nextFloat() < meltProb) {
                  this.cells[idx] = packCell(CellMat.SeaWater, owner, 120, clock);
                } else {
                  this.cells[idx] = 0;
                  this.spriteColors[idx] = 0;
                }
                continue;
              }
            }
          }

          // Decay finite-lifetime gases/sparks
          if (
            mat === CellMat.Fire ||
            mat === CellMat.Lightning ||
            mat === CellMat.Steam ||
            mat === CellMat.Smoke ||
            mat === CellMat.ToxicVapor ||
            mat === CellMat.ThermalUpdraft ||
            mat === CellMat.WindPlume ||
            mat === CellMat.HolyLight ||
            mat === CellMat.CelestialLight ||
            mat === CellMat.ArcaneAether ||
            mat === CellMat.VoidMotes ||
            mat === CellMat.GhostMist ||
            mat === CellMat.CloudMist ||
            mat === CellMat.Hellfire
          ) {
            const decay =
              mat === CellMat.Lightning
                ? 18
                : mat === CellMat.Fire
                ? 4
                : mat === CellMat.Hellfire
                ? 1
                : 2;
            life -= decay;
            if (life <= 0) {
              // Fire & Hellfire occasionally leave falling CinderAsh
              if (
                (mat === CellMat.Fire || mat === CellMat.Hellfire) &&
                this.prng.nextFloat() < 0.1
              ) {
                this.cells[idx] = packCell(CellMat.CinderAsh, owner, 110, clock);
              } else {
                this.cells[idx] = 0;
                this.spriteColors[idx] = 0;
              }
              continue;
            }
          }

          // Determine movement delta (dy, dx) by material density, phase, & buoyancy
          let targetY = y;
          let targetX = x;
          const dir = this.prng.nextBool() ? 1 : -1;

          if (
            mat === CellMat.Fire ||
            mat === CellMat.Steam ||
            mat === CellMat.Smoke ||
            mat === CellMat.ToxicVapor ||
            mat === CellMat.ThermalUpdraft ||
            mat === CellMat.CloudMist ||
            mat === CellMat.HolyLight ||
            mat === CellMat.CelestialLight
          ) {
            // Buoyant rising gas/flame
            targetY = y - 1;
            targetX = ((x + (this.prng.nextBool() ? dir : 0) + windShift) % W + W) % W;
          } else if (isSinkingPowderOrLiquidMat(mat)) {
            // Sinking powder / stratified liquid (Oil, DarkShadow Shadow-Oil, Frost, PackedSnow, CinderAsh, SeaWater, VenomAcid, Hellfire, IcicleShard, BoneShrapnel, MoltenSlag)
            const downY = y + 1;
            const belowMat = this.getMat(x, downY);
            const diagX1 = ((x + dir) % W + W) % W;
            const diagX2 = ((x - dir) % W + W) % W;
            const diagMat1 = this.getMat(diagX1, downY);
            const diagMat2 = this.getMat(diagX2, downY);

            // 1. Direct downward fall, chemical reaction with cell below, OR density swap (heavier sinks through lighter like water & oil!)
            if (
              belowMat === CellMat.Empty ||
              WORKBOOK_REACTIONS.has(reactionKey(mat, belowMat)) ||
              canDensitySwap(mat, belowMat)
            ) {
              targetY = downY;
              targetX = x;
            } else if (
              diagMat1 === CellMat.Empty ||
              WORKBOOK_REACTIONS.has(reactionKey(mat, diagMat1)) ||
              canDensitySwap(mat, diagMat1)
            ) {
              // 2. Diagonal slide / diagonal density stratification
              targetY = downY;
              targetX = diagX1;
            } else if (
              diagMat2 === CellMat.Empty ||
              WORKBOOK_REACTIONS.has(reactionKey(mat, diagMat2)) ||
              canDensitySwap(mat, diagMat2)
            ) {
              targetY = downY;
              targetX = diagX2;
            } else if (isLiquidMat(mat)) {
              // 3. Liquid lateral dispersion & horizontal oil/water stratification across pooled layers
              const sideMat1 = this.getMat(diagX1, y);
              const sideMat2 = this.getMat(diagX2, y);
              if (
                sideMat1 === CellMat.Empty ||
                WORKBOOK_REACTIONS.has(reactionKey(mat, sideMat1))
              ) {
                targetY = y;
                targetX = diagX1;
              } else if (
                sideMat2 === CellMat.Empty ||
                WORKBOOK_REACTIONS.has(reactionKey(mat, sideMat2))
              ) {
                targetY = y;
                targetX = diagX2;
              } else if (canDensitySwap(mat, sideMat1) && this.prng.nextBool()) {
                targetY = y;
                targetX = diagX1;
              }
            }
          } else if (
            mat === CellMat.WindPlume ||
            mat === CellMat.GhostMist ||
            mat === CellMat.ArcaneAether ||
            mat === CellMat.VoidMotes
          ) {
            // Lateral drifting slipstream / aether cloud / zero-G void motes
            targetX = ((x + dir + windShift) % W + W) % W;
            if (
              (mat === CellMat.ArcaneAether || mat === CellMat.VoidMotes) &&
              this.prng.nextFloat() < 0.35
            ) {
              targetY = y + (this.prng.nextBool() ? -1 : 1);
            }
          }

          if (targetY < 1 || targetY >= H - 1) {
            this.cells[idx] = packCell(mat, owner, life, clock, flags);
            continue;
          }

          const tIdx = targetY * W + targetX;
          const targetCell = this.cells[tIdx];
          const targetMat = unpackMat(targetCell);
          const targetOwner = unpackOwner(targetCell);

          // Check living Dragon Sand, Sheep Wool, Invulnerable Metal OR O(1) WORKBOOK_REACTIONS at target cell
          if (targetMat !== CellMat.Empty && targetMat !== mat) {
            if (targetMat === CellMat.SheepWool) {
              const roastCause = isRoastingMaterial(mat);
              if (roastCause) {
                if (this.roastTriggers.length < 12) {
                  this.roastTriggers.push({ x: targetX, y: targetY, cause: roastCause });
                }
                if (this.fxTriggers.length < 12) {
                  this.fxTriggers.push({
                    fx: roastCause === 'LIGHTNING' ? 'SPARK_BURST' : 'STEAM_CLOUD',
                    x: targetX,
                    y: targetY,
                  });
                }
                this.cells[idx] = 0;
                this.spriteColors[idx] = 0;
                continue;
              }
            } else if (targetMat === CellMat.InvulnMetal) {
              if (
                (mat === CellMat.Lightning || mat === CellMat.Fire) &&
                this.fxTriggers.length < 12 &&
                this.prng.nextFloat() < 0.18
              ) {
                this.fxTriggers.push({ fx: 'SPARK_BURST', x: targetX, y: targetY });
              }
              this.cells[idx] = packCell(mat, owner, life, clock, flags);
              continue;
            } else if (isDragonSandMat(targetMat)) {
              // Never self-damage or chemically transmute living Dragon Sand!
              if (owner === CELL_OWNER_NEUTRAL || targetOwner !== owner) {
                const dsRes = this.handleDragonSandContact(
                  mat,
                  owner,
                  targetMat,
                  targetOwner,
                  targetX,
                  targetY
                );
                if (dsRes.consumedSource) {
                  this.cells[idx] = 0;
                  this.spriteColors[idx] = 0;
                  continue;
                }
              }
            } else if (
              !isTransientSpriteMat(targetMat) ||
              owner === CELL_OWNER_NEUTRAL ||
              targetOwner !== owner
            ) {
              const rule = WORKBOOK_REACTIONS.get(reactionKey(mat, targetMat));
              if (rule) {
                this.applyCellularReactionRule(
                  rule,
                  idx,
                  tIdx,
                  targetX,
                  targetY,
                  mat,
                  targetMat,
                  owner,
                  targetOwner,
                  life,
                  clock
                );
                continue;
              }
            }
          }

          // Check 4-cardinal adjacency for both physical sprites AND pooled sand-to-sand chemical reactions!
          const roastMatCause = isRoastingMaterial(mat);
          const neighbors = [
            { nIdx: (y + 1) * W + x, nx: x, ny: y + 1 },
            { nIdx: (y - 1) * W + x, nx: x, ny: y - 1 },
            { nIdx: y * W + ((x + 1) % W), nx: (x + 1) % W, ny: y },
            { nIdx: y * W + ((x - 1 + W) % W), nx: (x - 1 + W) % W, ny: y },
          ];
          let reactedWithNeighbor = false;
          for (let n = 0; n < 4; n++) {
            const { nIdx, nx, ny } = neighbors[n];
            const nCell = this.cells[nIdx];
            if (nCell === 0) continue;
            const nMat = unpackMat(nCell);
            if (nMat === mat) continue;
            const nOwner = unpackOwner(nCell);

            if (nMat === CellMat.SheepWool && roastMatCause !== null) {
              if (this.roastTriggers.length < 12) {
                this.roastTriggers.push({ x: nx, y: ny, cause: roastMatCause });
              }
              if (this.fxTriggers.length < 12) {
                this.fxTriggers.push({
                  fx: roastMatCause === 'LIGHTNING' ? 'SPARK_BURST' : 'STEAM_CLOUD',
                  x: nx,
                  y: ny,
                });
              }
              this.cells[idx] = 0;
              this.spriteColors[idx] = 0;
              reactedWithNeighbor = true;
              break;
            }

            if (isTransientSpriteMat(nMat)) {
              if (
                nOwner !== owner &&
                (owner !== CELL_OWNER_NEUTRAL ||
                  mat === CellMat.Lava ||
                  mat === CellMat.IcicleShard ||
                  roastMatCause !== null ||
                  (flags & FLAG_ELECTRIFIED) !== 0)
              ) {
                if (nMat === CellMat.InvulnMetal) continue;
                if (isDragonSandMat(nMat)) {
                  const effectiveMat =
                    (flags & FLAG_ELECTRIFIED) !== 0 ? CellMat.Lightning : mat;
                  const dsRes = this.handleDragonSandContact(
                    effectiveMat,
                    owner,
                    nMat,
                    nOwner,
                    nx,
                    ny
                  );
                  if (dsRes.consumedSource) {
                    this.cells[idx] = 0;
                    this.spriteColors[idx] = 0;
                    reactedWithNeighbor = true;
                    break;
                  }
                } else {
                  const effectiveMat =
                    (flags & FLAG_ELECTRIFIED) !== 0 ? CellMat.Lightning : mat;
                  const rule = WORKBOOK_REACTIONS.get(reactionKey(effectiveMat, nMat));
                  if (rule) {
                    this.applyCellularReactionRule(
                      rule,
                      idx,
                      nIdx,
                      nx,
                      ny,
                      effectiveMat,
                      nMat,
                      owner,
                      nOwner,
                      life,
                      clock
                    );
                    reactedWithNeighbor = true;
                    break;
                  }
                }
              }
            } else {
              // Pooled sand-to-sand chemical reaction across any cardinal boundary (e.g. Fire igniting floating Shadow-Oil or Acid pool!)
              const sandRule = WORKBOOK_REACTIONS.get(reactionKey(mat, nMat));
              if (sandRule) {
                this.applyCellularReactionRule(
                  sandRule,
                  idx,
                  nIdx,
                  nx,
                  ny,
                  mat,
                  nMat,
                  owner,
                  nOwner,
                  life,
                  clock
                );
                reactedWithNeighbor = true;
                break;
              }
            }
          }
          if (reactedWithNeighbor) continue;

          // Execute movement into empty cell OR density stratification swap (water sinking through oil!)
          if (targetMat === CellMat.Empty && tIdx !== idx) {
            this.cells[tIdx] = packCell(mat, owner, life, clock, flags);
            this.spriteColors[tIdx] = this.spriteColors[idx];
            this.cells[idx] = 0;
            this.spriteColors[idx] = 0;
          } else if (tIdx !== idx && canDensitySwap(mat, targetMat)) {
            const targetLife = unpackLife(targetCell);
            const targetFlags = unpackFlags(targetCell);
            const targetCol = this.spriteColors[tIdx];
            const srcCol = this.spriteColors[idx];
            this.cells[tIdx] = packCell(mat, owner, life, clock, flags);
            this.spriteColors[tIdx] = srcCol;
            this.cells[idx] = packCell(targetMat, targetOwner, targetLife, clock, targetFlags);
            this.spriteColors[idx] = targetCol;
          } else {
            this.cells[idx] = packCell(mat, owner, life, clock, flags);
          }
        }
      }

      let liveCount = 0;
      for (let i = 0; i < this.cells.length; i++) {
        if (this.cells[i] !== 0) liveCount++;
      }
      for (let i = 0; i < this.ballisticPool.length; i++) {
        if (this.ballisticPool[i].active) liveCount++;
      }
      this.activeCellCount = liveCount;
    }

    /**
     * Conductive BFS flood-fill: electrifies up to `maxCells` contiguous conductive cells
     * (SeaWater or MoltenSlag) with `FLAG_ELECTRIFIED` when struck by Lightning.
     */
    public electrifyConductivePool(startX: number, startY: number, maxCells = 64): number {
      const W = this.width;
      const H = this.height;
      const sx = ((Math.floor(startX) % W) + W) % W;
      const sy = Math.max(0, Math.min(H - 1, Math.floor(startY)));
      const queueX = new Int16Array(maxCells + 4);
      const queueY = new Int16Array(maxCells + 4);
      const visited = new Set<number>();
      let head = 0;
      let tail = 0;
      let electrifiedCount = 0;

      queueX[tail] = sx;
      queueY[tail] = sy;
      tail++;
      visited.add(sy * W + sx);

      while (head < tail && electrifiedCount < maxCells) {
        const cx = queueX[head];
        const cy = queueY[head];
        head++;
        const idx = cy * W + cx;
        const cell = this.cells[idx];
        const mat = unpackMat(cell);
        const props = MAT_PROPS[mat];
        if (props?.conductive || mat === CellMat.SeaWater || mat === CellMat.MoltenSlag) {
          this.cells[idx] = (cell | FLAG_ELECTRIFIED) >>> 0;
          electrifiedCount++;
        }

        const dirs = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ];
        for (let d = 0; d < 4; d++) {
          if (tail >= maxCells) break;
          const nx = ((cx + dirs[d][0]) % W + W) % W;
          const ny = cy + dirs[d][1];
          if (ny < 1 || ny >= H - 1) continue;
          const nIdx = ny * W + nx;
          if (visited.has(nIdx)) continue;
          const nMat = unpackMat(this.cells[nIdx]);
          if (MAT_PROPS[nMat]?.conductive) {
            visited.add(nIdx);
            queueX[tail] = nx;
            queueY[tail] = ny;
            tail++;
          }
        }
      }
      return electrifiedCount;
    }

    /**
     * Applies a matched `WorkbookReaction` rule between a source cell (`srcIdx`) and target cell (`dstIdx`),
     * including volatile alchemical explosions when `rule.explosionRadius` is specified.
     */
    private applyCellularReactionRule(
      rule: WorkbookReaction,
      srcIdx: number,
      dstIdx: number,
      gx: number,
      gy: number,
      srcMat: CellMat,
      dstMat: CellMat,
      srcOwner: number,
      dstOwner: number,
      srcLife: number,
      clock: number
    ): void {
      if (rule.fxSpawn && this.fxTriggers.length < 14) {
        this.fxTriggers.push({ fx: rule.fxSpawn, x: gx, y: gy });
      }
      if (rule.statusTarget && this.statusTriggers.length < 16) {
        this.statusTriggers.push({
          targetOwner: dstOwner,
          status: rule.statusTarget,
          x: gx,
          y: gy,
          sourceMat: srcMat,
          damageMult: 1.0,
          isSuperEffective:
            rule.statusTarget === 'SUPER_STUN' || rule.statusTarget === 'SILVER_BANE',
        });
      }

      const activeOwner =
        srcOwner !== CELL_OWNER_NEUTRAL ? srcOwner : dstOwner;

      if (rule.burstFx && this.reactionBurstTriggers.length < 16) {
        this.reactionBurstTriggers.push({
          kind: rule.burstFx,
          x: gx,
          y: gy,
          owner: activeOwner,
        });
      }

      const nextTargetFlags =
        rule.specialFx === 'SUSPEND_CELL'
          ? FLAG_SUSPENDED
          : rule.specialFx === 'ELECTRIFY_POOL'
          ? FLAG_ELECTRIFIED
          : 0;
      const nextTargetLife =
        rule.specialFx === 'SUSPEND_CELL' ? 90 : 155;

      this.cells[srcIdx] =
        rule.nextSource === CellMat.Empty
          ? 0
          : packCell(rule.nextSource, activeOwner, Math.max(90, srcLife), clock);
      if (rule.nextSource === CellMat.Empty) {
        this.spriteColors[srcIdx] = 0;
      }

      if (
        !isTransientSpriteMat(dstMat) &&
        !this.isPermanentBiomeTerrainOrPoolCell(gx, gy, this.cells[dstIdx])
      ) {
        this.cells[dstIdx] =
          rule.nextTarget === CellMat.Empty
            ? 0
            : packCell(rule.nextTarget, activeOwner, nextTargetLife, clock, nextTargetFlags);
        this.spriteColors[dstIdx] = 0;
      }

      if (rule.specialFx === 'ELECTRIFY_POOL') {
        this.electrifyConductivePool(gx, gy, 64);
      } else if (rule.specialFx === 'REFRACT_ARC') {
        const leftX = (gx - 1 + this.width) % this.width;
        const rightX = (gx + 1) % this.width;
        if (gy > 2 && this.getMat(leftX, gy - 1) === CellMat.Empty) {
          this.setCell(leftX, gy - 1, CellMat.Lightning, activeOwner, 32);
        }
        if (gy < this.height - 3 && this.getMat(rightX, gy + 1) === CellMat.Empty) {
          this.setCell(rightX, gy + 1, CellMat.Lightning, activeOwner, 32);
        }
      }

      // Volatile Falling-Sand Chemistry Detonation!
      if (rule.explosionRadius && rule.explosionRadius > 0) {
        this.executeAlchemicalDetonation({
          gx,
          gy,
          radius: rule.explosionRadius,
          primaryMat: rule.explosionMat ?? rule.nextSource ?? CellMat.Fire,
          secondaryMat: rule.explosionSecondaryMat ?? rule.nextTarget,
          force: rule.explosionForce ?? 260,
          owner: activeOwner,
          label: rule.reactionLabel,
        });
      }
    }

    /**
     * Executes an in-grid alchemical detonation when two volatile falling-sand materials react
     * (e.g., VenomAcid + Fire, DarkShadow Oil + Fire/Lightning, ArcaneAether + Hellfire/Lava,
     * or Hellfire + SeaWater). Converts surrounding volatile sand, spawns ballistic sparks,
     * and queues a `CellularExplosionTrigger` for arena physics & HUD feedback.
     */
    public executeAlchemicalDetonation(params: {
      gx: number;
      gy: number;
      radius: number;
      primaryMat: CellMat;
      secondaryMat?: CellMat;
      force: number;
      owner: number;
      label?: string;
    }): void {
      const {
        gx,
        gy,
        radius,
        primaryMat,
        secondaryMat,
        force,
        owner,
        label,
      } = params;

      // Deduplicate nearby explosion triggers in the same frame so a big pool ignites smoothly without runaway vapor fill
      const alreadyQueuedNearby = this.explosionTriggers.some(
        (e) => Math.hypot(e.x - gx, e.y - gy) < radius * 1.4
      );
      if (alreadyQueuedNearby) return;

      const r2 = radius * radius;
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const d2 = dx * dx + dy * dy;
          if (d2 > r2) continue;
          const tx = ((gx + dx) % this.width + this.width) % this.width;
          const ty = gy + dy;
          if (ty < 2 || ty >= this.height - 2) continue;

          const existingCell = this.cells[this.index(tx, ty)];
          const existing = unpackMat(existingCell);
          if (
            existing === CellMat.CrownToken ||
            existing === CellMat.BoneToken ||
            existing === CellMat.InvulnMetal
          ) {
            continue;
          }
          if (existing === CellMat.SheepWool) {
            const roastCause = isRoastingMaterial(primaryMat);
            if (roastCause && this.roastTriggers.length < 12) {
              this.roastTriggers.push({ x: tx, y: ty, cause: roastCause });
            }
            continue;
          }
          if (isDragonSandMat(existing)) {
            const exOwner = unpackOwner(existingCell);
            this.handleDragonSandContact(primaryMat, owner, existing, exOwner, tx, ty);
            continue;
          }
          if (isTransientSpriteMat(existing)) {
            continue;
          }
          // Crumble CrackedBasalt or transient reaction-formed Obsidian crust (< 255 life) caught inside an alchemical blast
          if (
            existing === CellMat.CrackedBasalt ||
            (existing === CellMat.Obsidian && unpackLife(existingCell) < 255)
          ) {
            if (d2 <= r2 * 0.65) {
              this.setCell(tx, ty, CellMat.CinderAsh, owner, 140);
            }
            continue;
          }
          if (
            isSolidTerrainMat(existing, this.cloudPhaseSolid) ||
            this.isPermanentBiomePoolCell(tx, ty, existingCell)
          ) {
            continue;
          }

          // Fill open-air blast cavity with reacting primary & secondary alchemy products
          if (d2 <= r2 * 0.45 && this.prng.nextFloat() < 0.55) {
            const chosenMat =
              secondaryMat !== undefined &&
              secondaryMat !== CellMat.Empty &&
              (dx + dy) % 2 !== 0
                ? secondaryMat
                : primaryMat;
            if (chosenMat !== CellMat.Empty) {
              this.setCell(tx, ty, chosenMat, owner, 78);
            }
          }
        }
      }

      if (this.explosionTriggers.length < 8) {
        this.explosionTriggers.push({
          x: gx,
          y: gy,
          radiusGrid: radius,
          force,
          mat: primaryMat,
          secondaryMat,
          owner,
          label,
        });

        const pal = MAT_PALETTES[primaryMat];
        this.spawnPhysicalSpriteDebris(
          gx * 4,
          gy * 4,
          primaryMat,
          pal ? pal[0] : 0xffffffff,
          8,
          38,
          owner
        );
      }
    }

  // ==========================================================================
  // RENDER CELLULAR GRID & BALLISTIC PIXELS INTO PIXELFX FRAMEBUFFER
  // ==========================================================================

  public drawToPixelFxFrame(frame: PixelFxFrame): void {
    const W = Math.min(this.width, frame.w);
    const H = Math.min(this.height, frame.h);
    const colorBuf = frame.color;
    const lightBuf = frame.light;
    let count = 0;

    const floorTop = H - 12;
    const t = this.tickCount;
    const lavaWhite = hex('#fef9c3') >>> 0;
    const lavaYellow = hex('#facc15') >>> 0;
    const lavaOrange = hex('#f97316') >>> 0;
    const lavaRed = hex('#dc2626') >>> 0;
    const lavaDeep = hex('#7f1d1d') >>> 0;
    const lavaCrust = hex('#291614') >>> 0;
    const hellCore = hex('#fde047') >>> 0;
    const hellMid = hex('#e11d48') >>> 0;
    const hellDeep = hex('#500724') >>> 0;
    const acidFoam = hex('#d9f99d') >>> 0;
    const acidBright = hex('#4ade80') >>> 0;
    const acidMid = hex('#16a34a') >>> 0;
    const acidDeep = hex('#14532d') >>> 0;
    const stormCrest = hex('#7dd3fc') >>> 0;
    const stormMid = hex('#334155') >>> 0;
    const stormDeep = hex('#0f172a') >>> 0;

    for (let y = 0; y < H; y++) {
      const rowOffset = y * this.width;
      const frameOffset = y * frame.w;
      for (let x = 0; x < W; x++) {
        const idx = rowOffset + x;
        const cell = this.cells[idx];
        if (cell === 0) continue;
        count++;

        const mat = unpackMat(cell);
        if (
          mat === CellMat.CloudLedge &&
          !this.cloudPhaseSolid &&
          (x + y) % 2 === 1
        ) {
          // Translucent phased-out CloudLedge in Heaven (ENV-P01)
          continue;
        }

        const customCol = this.spriteColors[idx];
        let col = customCol;
        let emitLight = false;

        let isVisualSurfaceRow = false;

        if (mat === CellMat.Lava && !col) {
          // Presentable animated molten lava sea with undulating wave crest, drifting basalt crust & glowing convection currents!
          const depth = Math.max(0, y - floorTop);
          const wave =
            Math.sin(x * 0.08 + t * 0.055) * 1.15 +
            Math.sin(x * 0.19 - t * 0.075) * 0.65;
          const surfRow = Math.round(wave);
          if (depth === 0 && surfRow > 0) {
            // Undulating wave trough carves an organic rippling lava silhouette!
            continue;
          }
          isVisualSurfaceRow = depth === 0 || (depth === 1 && surfRow > 0);
          const relD = depth - Math.min(0, surfRow);
          const conv =
            Math.sin(x * 0.11 + t * 0.035 + depth * 0.55) +
            Math.cos(x * 0.06 - t * 0.025 - depth * 0.35);
          const isCrust =
            relD <= 1 && Math.sin(x * 0.14 - t * 0.02) > 0.72;

          if (isCrust) {
            col = lavaCrust;
          } else if (this.environmentId === 'ENV-P02') {
            if (relD <= 1) {
              col = conv > 0.6 ? hellCore : lavaOrange;
              emitLight = true;
            } else if (relD <= 4) {
              col = conv > 0.35 ? lavaOrange : hellMid;
              emitLight = conv > 0.55;
            } else {
              col = conv > 0.4 ? hellMid : hellDeep;
            }
          } else {
            if (relD <= 1) {
              col = conv > 0.7 ? lavaWhite : lavaYellow;
              emitLight = true;
            } else if (relD <= 3) {
              col = conv > 0.3 ? lavaYellow : lavaOrange;
              emitLight = conv > 0.45;
            } else if (relD <= 7) {
              col = conv > 0.4 ? lavaOrange : lavaRed;
              emitLight = conv > 0.9;
            } else {
              col = conv > 0.5 ? lavaRed : lavaDeep;
            }
          }
        } else if (mat === CellMat.VenomAcid && y >= floorTop && !col) {
          const depth = y - floorTop;
          const wave = Math.sin(x * 0.09 + t * 0.05) + Math.cos(x * 0.21 - t * 0.06) * 0.5;
          if (depth === 0 && wave > 0.55) continue;
          isVisualSurfaceRow = depth === 0 || (depth === 1 && wave > 0.55);
          const swirl = Math.sin(x * 0.13 + t * 0.04 + depth * 0.5);
          if (depth <= 1) {
            col = swirl > 0.35 ? acidFoam : acidBright;
            emitLight = swirl > 0.35;
          } else if (depth <= 5) {
            col = swirl > 0.25 ? acidBright : acidMid;
          } else {
            col = swirl > 0.4 ? acidMid : acidDeep;
          }
        } else if (this.environmentId === 'ENV-03' && y >= floorTop && !col) {
          const depth = y - floorTop;
          const billow = Math.sin(x * 0.07 + t * 0.045) + Math.cos(x * 0.15 - t * 0.03);
          if (depth === 0 && billow > 0.4) continue;
          col = depth <= 2 && billow > 0.5 ? stormCrest : depth < 6 ? stormMid : stormDeep;
          emitLight = depth <= 1 && billow > 0.85;
        } else if (this.environmentId === 'ENV-06' && mat === CellMat.GhostMist && y >= floorTop && !col) {
          const depth = y - floorTop;
          const wisp = Math.sin(x * 0.08 + t * 0.038) + Math.cos(x * 0.17 - t * 0.028);
          if (depth === 0 && wisp > 0.45) continue;
          col =
            depth <= 1 && wisp > 0.4
              ? (hex('#99f6e4') >>> 0)
              : depth <= 3
              ? (hex('#2dd4bf') >>> 0)
              : (hex('#115e59') >>> 0);
          emitLight = depth <= 1 && wisp > 0.55;
        } else if (!col) {
          const pal = MAT_PALETTES[mat];
          const hash = ((x * 37 + y * 17 + (t >> 1)) & 3) % 3;
          col = pal ? pal[hash] : 0xffffffff;
        }

        // 1px Top-Boundary Liquid Surface Glint (Zero Extra Memory: Section 8)
        const props = MAT_PROPS[mat];
        if (
          props?.surfaceGlint &&
          y > 0 &&
          (isVisualSurfaceRow ||
            unpackMat(this.cells[(y - 1) * this.width + x]) === CellMat.Empty)
        ) {
          col = props.surfaceGlint;
        }

        // Electrified conductive liquid/slag spark highlight (FLAG_ELECTRIFIED)
        if ((cell & FLAG_ELECTRIFIED) !== 0) {
          col = ((x + y + t) & 1) === 0 ? (hex('#D4F7FF') >>> 0) : (hex('#FFFFB8') >>> 0);
          emitLight = true;
        }

        colorBuf[frameOffset + x] = col;

        // Emissive cells write selective additive glow into the PixelFX light buffer!
        if (
          emitLight ||
          mat === CellMat.Fire ||
          mat === CellMat.Lightning ||
          mat === CellMat.HolyLight ||
          mat === CellMat.CelestialLight ||
          mat === CellMat.MoltenSlag ||
          mat === CellMat.Hellfire ||
          mat === CellMat.ArcaneAether ||
          mat === CellMat.RelicWard ||
          mat === CellMat.CrownToken ||
          mat === CellMat.GemCrystal
        ) {
          lightBuf[frameOffset + x] = col;
        }
      }
    }

    // Draw in-flight ballistic falling-sand particles into the PixelFX framebuffer
    for (let i = 0; i < this.ballisticPool.length; i++) {
      const p = this.ballisticPool[i];
      if (!p.active) continue;
      const px = Math.floor(p.x);
      const py = Math.floor(p.y);
      if (px < 0 || px >= W || py < 0 || py >= H) continue;

      const pal = MAT_PALETTES[p.mat];
      const col = p.customColor || (pal ? pal[0] : 0xffffffff);
      if (p.isMortarCluster) {
        // Draw 2x2 glowing mortar cluster core
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const tx = px + dx;
            const ty = py + dy;
            if (tx >= 0 && tx < W && ty >= 0 && ty < H) {
              const fIdx = ty * frame.w + tx;
              colorBuf[fIdx] = col;
              lightBuf[fIdx] = col;
            }
          }
        }
      } else {
        const fIdx = py * frame.w + px;
        colorBuf[fIdx] = col;
        lightBuf[fIdx] = col;
      }
      count++;
    }
    this.activeCellCount = count;
  }
}
