/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon-Joust V2 Engine — Data-Driven Material Registry & Archetype Definitions
 *
 * Defines `MoveArchetype` (`AIR`, `STATIC`, `POWDER`, `LIQUID`, `GAS_ENERGY`) and
 * pre-compiled `MaterialDef` metadata for all 256 8-bit material slots (`0..255`),
 * preserving complete 1:1 compatibility with `CellMat` (`WorkbookSandMatrix.ts`).
 */

import { CellMat, hexToAbgr, MAT_PROPS, MATERIAL_DENSITY } from '../../simulation/WorkbookSandMatrix';

export enum MoveArchetype {
  AIR = 0,
  STATIC = 1, // Stone, Obsidian, PipeMetal, RimeIce, TimberBough
  POWDER = 2, // Sand, CinderAsh, DeadScale, BoneShrapnel, Snow, Frost
  LIQUID = 3, // Water, VenomAcid, ShadowPitch (Oil), Magma, Blood
  GAS_ENERGY = 4, // Flame, Steam, ToxicFume, ArcLightning, VoidMiasma
}

export enum ElementType {
  NONE = 0,
  FIRE = 1 << 0, // Matches Fire, Magma, CinderAsh, Ember, Hellfire, MoltenSlag
  ICE = 1 << 1, // Matches RimeIce, Snow, Frost, ChilledWater, IcicleShard
  VENOM = 1 << 2, // Matches VenomAcid, ToxicFume, BlightSludge
  STORM = 1 << 3, // Matches ArcLightning, StormCloud, ChargedWater, WindPlume
  SHADOW = 1 << 4, // Matches ShadowPitch (Oil), VoidMiasma, BoneAsh, DarkShadow
  ARCANE = 1 << 5, // Matches AetherCrystal, ManaVapor, StarlightSand, HolyLight
}

export interface MaterialDef {
  id: number;
  name: string;
  archetype: MoveArchetype;
  /** Elemental affinity bitflag for Royal Matrix Racial Sand Auras */
  element: ElementType;
  /** Controls sinking/floating stratification (e.g. Pitch/Oil < Water < Acid < Sand/Slag) */
  density: number;
  /** Horizontal step distance for liquids/gases (e.g., Water=4, Magma=1) */
  dispersion: number;
  /** 0.0..1.0: probability an inert powder pixel resists waking when neighbors fall */
  inertialResistance: number;
  /** Propagates ArcLightning (Water, Metal, MoltenSlag, GearBronze/Silver/Gold) */
  isConductive: boolean;
  /** Allows GroundedKinematics characters to sink slowly */
  isQuicksand: boolean;
  /** Default lifetime in ticks (0 = permanent) */
  defaultLife: number;
  /** 4..8 ABGR palette variations picked deterministically on spawn */
  baseColors: Uint32Array;
}

export const MATERIAL_REGISTRY: Array<MaterialDef> = new Array(256);

function makeColorArray(hexList: string[], alpha = 0xff): Uint32Array {
  const arr = new Uint32Array(hexList.length);
  for (let i = 0; i < hexList.length; i++) {
    arr[i] = hexToAbgr(hexList[i], alpha);
  }
  return arr;
}

function registerMat(def: MaterialDef): void {
  MATERIAL_REGISTRY[def.id & 0xff] = def;
}

function inferMaterialElement(id: CellMat): ElementType {
  switch (id) {
    case CellMat.Fire:
    case CellMat.CinderAsh:
    case CellMat.Hellfire:
    case CellMat.Lava:
    case CellMat.ThermalUpdraft:
    case CellMat.MoltenSlag:
    case CellMat.Smoke:
    case CellMat.RoastLamb:
    case CellMat.DragonSandCrimson:
    case CellMat.DragonSandTiger:
    case CellMat.DragonSandDemon:
      return ElementType.FIRE;
    case CellMat.Frost:
    case CellMat.RimeIce:
    case CellMat.IcicleShard:
    case CellMat.PackedSnow:
    case CellMat.SeaWater:
    case CellMat.DragonSandCobalt:
      return ElementType.ICE;
    case CellMat.VenomAcid:
    case CellMat.ToxicVapor:
    case CellMat.TimberBough:
    case CellMat.DragonSandEmerald:
      return ElementType.VENOM;
    case CellMat.Lightning:
    case CellMat.CloudMist:
    case CellMat.WindPlume:
    case CellMat.Steam:
    case CellMat.CloudLedge:
    case CellMat.GearBronze:
    case CellMat.GearSilver:
    case CellMat.GearGold:
    case CellMat.InvulnMetal:
    case CellMat.DragonSandGold:
    case CellMat.DragonSandMetal:
      return ElementType.STORM;
    case CellMat.DarkShadow:
    case CellMat.GhostMist:
    case CellMat.Obsidian:
    case CellMat.Oil:
    case CellMat.VoidMotes:
    case CellMat.BoneToken:
    case CellMat.BoneShrapnel:
    case CellMat.GearDragonBone:
    case CellMat.DragonSandDark:
    case CellMat.DragonSandGhost:
    case CellMat.DragonSandSkeleton:
    case CellMat.DragonSandStarVoid:
      return ElementType.SHADOW;
    case CellMat.HolyLight:
    case CellMat.ArcaneAether:
    case CellMat.CelestialLight:
    case CellMat.RelicWard:
    case CellMat.GemCrystal:
    case CellMat.CrownToken:
    case CellMat.DragonSandHoly:
    case CellMat.DragonSandArcane:
    case CellMat.DragonSandAngel:
      return ElementType.ARCANE;
    default:
      return ElementType.NONE;
  }
}

// Initialize all 256 slots with AIR fallback so O(1) array indexing never hits undefined
const AIR_COLORS = new Uint32Array([0x00000000, 0x00000000, 0x00000000, 0x00000000]);
for (let id = 0; id < 256; id++) {
  MATERIAL_REGISTRY[id] = {
    id,
    name: id === 0 ? 'Empty' : `Mat_${id}`,
    archetype: id === 0 ? MoveArchetype.AIR : MoveArchetype.STATIC,
    element: ElementType.NONE,
    density: id === 0 ? 0 : 500,
    dispersion: 0,
    inertialResistance: 1.0,
    isConductive: false,
    isQuicksand: false,
    defaultLife: 0,
    baseColors: AIR_COLORS,
  };
}

// Populate all 57+ Dragon-Joust CellMat entries with exact V2 archetype, element, density, dispersion & palette
const ALL_CELL_MATS: Array<{
  id: CellMat;
  name: string;
  archetype: MoveArchetype;
  element?: ElementType;
  density?: number;
  dispersion?: number;
  inertialResistance?: number;
  isConductive?: boolean;
  isQuicksand?: boolean;
  defaultLife?: number;
  hexColors: string[];
  alpha?: number;
}> = [
  {
    id: CellMat.Empty,
    name: 'Empty',
    archetype: MoveArchetype.AIR,
    element: ElementType.NONE,
    density: 0,
    dispersion: 0,
    inertialResistance: 0,
    hexColors: ['#000000', '#000000', '#000000', '#000000'],
    alpha: 0,
  },
  {
    id: CellMat.Fire,
    name: 'Fire',
    archetype: MoveArchetype.GAS_ENERGY,
    element: ElementType.FIRE,
    density: -48,
    dispersion: 2,
    defaultLife: 38,
    hexColors: ['#E03E24', '#FF6B1A', '#FF9F1C', '#FFD2A6'],
  },
  {
    id: CellMat.CinderAsh,
    name: 'Cinder Ash',
    archetype: MoveArchetype.POWDER,
    density: 34,
    dispersion: 1,
    inertialResistance: 0.25,
    isQuicksand: true,
    defaultLife: 180,
    hexColors: ['#44403C', '#57534E', '#78716C', '#F97316'],
  },
  {
    id: CellMat.Frost,
    name: 'Frost',
    archetype: MoveArchetype.POWDER,
    density: 26,
    dispersion: 1,
    inertialResistance: 0.35,
    defaultLife: 140,
    hexColors: ['#38BDF8', '#5EC8F2', '#A5F3FC', '#FFFFFF'],
  },
  {
    id: CellMat.RimeIce,
    name: 'Rime Ice',
    archetype: MoveArchetype.STATIC,
    density: 500,
    dispersion: 0,
    inertialResistance: 1.0,
    defaultLife: 255,
    hexColors: ['#1E4E6E', '#0284C7', '#38BDF8', '#BAE6FD'],
  },
  {
    id: CellMat.Lightning,
    name: 'Lightning Arc',
    archetype: MoveArchetype.GAS_ENERGY,
    density: -40,
    dispersion: 3,
    isConductive: true,
    defaultLife: 6,
    hexColors: ['#FACC15', '#FFE838', '#FEF08A', '#FFFFFF'],
  },
  {
    id: CellMat.VenomAcid,
    name: 'Venom Acid',
    archetype: MoveArchetype.LIQUID,
    density: 68,
    dispersion: 3,
    isConductive: true,
    defaultLife: 210,
    hexColors: ['#2B7A3D', '#4D7C0F', '#65A30D', '#8EFF1A'],
  },
  {
    id: CellMat.HolyLight,
    name: 'Holy Light',
    archetype: MoveArchetype.GAS_ENERGY,
    density: -55,
    dispersion: 2,
    defaultLife: 50,
    hexColors: ['#F5C542', '#FDE047', '#FFF3A1', '#FFFFFF'],
  },
  {
    id: CellMat.DarkShadow,
    name: 'Shadow Pitch',
    archetype: MoveArchetype.LIQUID,
    density: 18,
    dispersion: 3,
    defaultLife: 220,
    hexColors: ['#180D2B', '#2B1747', '#4C1D95', '#8E54CC'],
  },
  {
    id: CellMat.Hellfire,
    name: 'Hellfire Napalm',
    archetype: MoveArchetype.LIQUID,
    density: 84,
    dispersion: 2,
    defaultLife: 90,
    hexColors: ['#991B1B', '#DC2626', '#F97316', '#FDE047'],
  },
  {
    id: CellMat.ArcaneAether,
    name: 'Arcane Aether',
    archetype: MoveArchetype.GAS_ENERGY,
    density: -12,
    dispersion: 2,
    defaultLife: 75,
    hexColors: ['#9333EA', '#C026D3', '#D946EF', '#80FFEA'],
  },
  {
    id: CellMat.GhostMist,
    name: 'Ghost Mist',
    archetype: MoveArchetype.GAS_ENERGY,
    density: -8,
    dispersion: 2,
    defaultLife: 85,
    hexColors: ['#164E63', '#0D9488', '#47B8A6', '#A7F3D0'],
    alpha: 0xb8,
  },
  {
    id: CellMat.CloudMist,
    name: 'Cloud Mist',
    archetype: MoveArchetype.GAS_ENERGY,
    density: -18,
    dispersion: 2,
    defaultLife: 110,
    hexColors: ['#94A3B8', '#CBD5E1', '#E2E8F0', '#F8FAFC'],
    alpha: 0xd0,
  },
  {
    id: CellMat.SeaWater,
    name: 'Sea Water',
    archetype: MoveArchetype.LIQUID,
    density: 50,
    dispersion: 4,
    isConductive: true,
    defaultLife: 240,
    hexColors: ['#1D4ED8', '#2563EB', '#3B82F6', '#91C8FF'],
  },
  {
    id: CellMat.WindPlume,
    name: 'Wind Plume',
    archetype: MoveArchetype.GAS_ENERGY,
    density: -24,
    dispersion: 4,
    defaultLife: 40,
    hexColors: ['#94A3B8', '#CBD5E1', '#E2E8F0', '#FFFFFF'],
    alpha: 0xa0,
  },
  {
    id: CellMat.Steam,
    name: 'Steam',
    archetype: MoveArchetype.GAS_ENERGY,
    density: -36,
    dispersion: 3,
    defaultLife: 55,
    hexColors: ['#94A3B8', '#CBD5E1', '#E2E8F0', '#F1F5F9'],
    alpha: 0xb8,
  },
  {
    id: CellMat.Basalt,
    name: 'Stone Ledge',
    archetype: MoveArchetype.STATIC,
    density: 500,
    dispersion: 0,
    inertialResistance: 1.0,
    defaultLife: 255,
    hexColors: ['#334155', '#475569', '#64748B', '#94A3B8'],
  },
  {
    id: CellMat.CrackedBasalt,
    name: 'Cracked Basalt',
    archetype: MoveArchetype.STATIC,
    density: 500,
    dispersion: 0,
    inertialResistance: 0.85,
    defaultLife: 255,
    hexColors: ['#292524', '#44403C', '#57534E', '#78716C'],
  },
  {
    id: CellMat.Lava,
    name: 'Brimstone Lava',
    archetype: MoveArchetype.LIQUID,
    density: 110,
    dispersion: 1,
    defaultLife: 240,
    hexColors: ['#9E1438', '#E11D48', '#FF5A1F', '#FF9433'],
  },
  {
    id: CellMat.ThermalUpdraft,
    name: 'Thermal Updraft',
    archetype: MoveArchetype.GAS_ENERGY,
    density: -44,
    dispersion: 2,
    defaultLife: 60,
    hexColors: ['#F97316', '#FB923C', '#FDBA74', '#FEF3C7'],
    alpha: 0x90,
  },
  {
    id: CellMat.TimberBough,
    name: 'Timber Bough',
    archetype: MoveArchetype.STATIC,
    density: 500,
    dispersion: 0,
    inertialResistance: 1.0,
    defaultLife: 255,
    hexColors: ['#451A03', '#78350F', '#92400E', '#B45309'],
  },
  {
    id: CellMat.Obsidian,
    name: 'Obsidian Crust',
    archetype: MoveArchetype.STATIC,
    density: 500,
    dispersion: 0,
    inertialResistance: 1.0,
    defaultLife: 255,
    hexColors: ['#0F0718', '#1E1B2E', '#3B2854', '#581C87'],
  },
  {
    id: CellMat.CloudLedge,
    name: 'Cloud Ledge',
    archetype: MoveArchetype.STATIC,
    density: 500,
    dispersion: 0,
    inertialResistance: 1.0,
    defaultLife: 255,
    hexColors: ['#E2E8F0', '#F1F5F9', '#F8FAFC', '#FFFFFF'],
  },
  {
    id: CellMat.GearBronze,
    name: 'Bronze Gear',
    archetype: MoveArchetype.STATIC,
    density: 900,
    isConductive: true,
    hexColors: ['#92400E', '#B45309', '#D97706', '#F59E0B'],
  },
  {
    id: CellMat.GearSilver,
    name: 'Silver Gear',
    archetype: MoveArchetype.STATIC,
    density: 900,
    isConductive: true,
    hexColors: ['#94A3B8', '#CBD5E1', '#E2E8F0', '#F8FAFC'],
  },
  {
    id: CellMat.GearGold,
    name: 'Gold Gear',
    archetype: MoveArchetype.STATIC,
    density: 900,
    isConductive: true,
    hexColors: ['#CA8A04', '#EAB308', '#FACC15', '#FEF08A'],
  },
  {
    id: CellMat.GearDragonBone,
    name: 'Dragon Bone Gear',
    archetype: MoveArchetype.STATIC,
    density: 900,
    isConductive: false,
    hexColors: ['#A8A29E', '#D6D3D1', '#E7E5E4', '#FAFAF9'],
  },
  {
    id: CellMat.RelicWard,
    name: 'Relic Ward Barrier',
    archetype: MoveArchetype.STATIC,
    density: 900,
    defaultLife: 35,
    hexColors: ['#0284C7', '#38BDF8', '#BAE6FD', '#FFFFFF'],
  },
  {
    id: CellMat.DragonBody,
    name: 'Dragon Body Voxel',
    archetype: MoveArchetype.STATIC,
    density: 900,
    hexColors: ['#991B1B', '#DC2626', '#EF4444', '#FCA5A5'],
  },
  {
    id: CellMat.CrownToken,
    name: 'Sovereign Crown Token',
    archetype: MoveArchetype.STATIC,
    density: 999,
    hexColors: ['#CA8A04', '#EAB308', '#FACC15', '#FEF9C3'],
  },
  {
    id: CellMat.BoneToken,
    name: 'Intact Bone Remains',
    archetype: MoveArchetype.STATIC,
    density: 999,
    hexColors: ['#A8A29E', '#D6D3D1', '#E7E5E4', '#FFFFFF'],
  },
  {
    id: CellMat.IcicleShard,
    name: 'Icicle Shard',
    archetype: MoveArchetype.POWDER,
    density: 95,
    dispersion: 0,
    inertialResistance: 0.4,
    defaultLife: 160,
    hexColors: ['#0284C7', '#38BDF8', '#7DD3FC', '#E0F2FE'],
  },
  // Axis-Y Dragon Sand Body Materials (32..45)
  {
    id: CellMat.DragonSandCrimson,
    name: 'Crimson Dragon Scale',
    archetype: MoveArchetype.POWDER,
    density: 900,
    hexColors: ['#7F1D1D', '#B91C1C', '#EF4444', '#FCA5A5'],
  },
  {
    id: CellMat.DragonSandCobalt,
    name: 'Cobalt Dragon Scale',
    archetype: MoveArchetype.POWDER,
    density: 900,
    hexColors: ['#1E3A8A', '#2563EB', '#60A5FA', '#BFDBFE'],
  },
  {
    id: CellMat.DragonSandGold,
    name: 'Gold Dragon Scale',
    archetype: MoveArchetype.POWDER,
    density: 900,
    isConductive: true,
    hexColors: ['#854D0E', '#CA8A04', '#FACC15', '#FEF08A'],
  },
  {
    id: CellMat.DragonSandEmerald,
    name: 'Emerald Dragon Scale',
    archetype: MoveArchetype.POWDER,
    density: 900,
    hexColors: ['#14532D', '#16A34A', '#4ADE80', '#BBF7D0'],
  },
  {
    id: CellMat.DragonSandHoly,
    name: 'Holy Dragon Scale',
    archetype: MoveArchetype.POWDER,
    density: 900,
    hexColors: ['#A16207', '#EAB308', '#FDE047', '#FFFFFF'],
  },
  {
    id: CellMat.DragonSandDark,
    name: 'Dark Dragon Scale',
    archetype: MoveArchetype.POWDER,
    density: 900,
    hexColors: ['#1E1B4B', '#312E81', '#4F46E5', '#818CF8'],
  },
  {
    id: CellMat.DragonSandArcane,
    name: 'Arcane Dragon Scale',
    archetype: MoveArchetype.POWDER,
    density: 900,
    hexColors: ['#581C87', '#9333EA', '#C084FC', '#F3E8FF'],
  },
  {
    id: CellMat.DragonSandGhost,
    name: 'Ghost Dragon Scale',
    archetype: MoveArchetype.POWDER,
    density: 900,
    hexColors: ['#134E4A', '#0D9488', '#2DD4BF', '#CCFBF1'],
  },
  {
    id: CellMat.DragonSandSkeleton,
    name: 'Skeleton Dragon Bone',
    archetype: MoveArchetype.POWDER,
    density: 900,
    hexColors: ['#78716C', '#A8A29E', '#D6D3D1', '#F5F5F4'],
  },
  {
    id: CellMat.DragonSandStarVoid,
    name: 'Star Void Scale',
    archetype: MoveArchetype.POWDER,
    density: 900,
    hexColors: ['#0F172A', '#312E81', '#6366F1', '#C7D2FE'],
  },
  {
    id: CellMat.DragonSandMetal,
    name: 'Metal Dragon Scale',
    archetype: MoveArchetype.POWDER,
    density: 900,
    isConductive: true,
    hexColors: ['#334155', '#64748B', '#94A3B8', '#E2E8F0'],
  },
  {
    id: CellMat.DragonSandTiger,
    name: 'Tiger Stripe Scale',
    archetype: MoveArchetype.POWDER,
    density: 900,
    hexColors: ['#7C2D12', '#C2410C', '#F97316', '#FDBA74'],
  },
  {
    id: CellMat.DragonSandAngel,
    name: 'Angel Dragon Scale',
    archetype: MoveArchetype.POWDER,
    density: 900,
    hexColors: ['#D97706', '#F59E0B', '#FDE68A', '#FFFFFF'],
  },
  {
    id: CellMat.DragonSandDemon,
    name: 'Demon Dragon Scale',
    archetype: MoveArchetype.POWDER,
    density: 900,
    hexColors: ['#450A0A', '#991B1B', '#DC2626', '#F87171'],
  },
  // Resource & Expanded Cellular Materials (46..57)
  {
    id: CellMat.GemCrystal,
    name: 'Gem Crystal',
    archetype: MoveArchetype.STATIC,
    density: 900,
    hexColors: ['#2563EB', '#38BDF8', '#93C5FD', '#FFFFFF'],
  },
  {
    id: CellMat.SheepWool,
    name: 'Sheep Wool',
    archetype: MoveArchetype.POWDER,
    density: 900,
    hexColors: ['#D6D3D1', '#E7E5E4', '#F5F5F4', '#FFFFFF'],
  },
  {
    id: CellMat.RoastLamb,
    name: 'Roast Lamb Meat',
    archetype: MoveArchetype.POWDER,
    density: 95,
    hexColors: ['#7C2D12', '#9A3412', '#C2410C', '#FDBA74'],
  },
  {
    id: CellMat.InvulnMetal,
    name: 'Invulnerable Metal',
    archetype: MoveArchetype.STATIC,
    density: 999,
    isConductive: true,
    hexColors: ['#CA8A04', '#EAB308', '#FACC15', '#FEF08A'],
  },
  {
    id: CellMat.BoneShrapnel,
    name: 'Bone Shrapnel',
    archetype: MoveArchetype.POWDER,
    density: 115,
    dispersion: 1,
    inertialResistance: 0.45,
    defaultLife: 200,
    hexColors: ['#78716C', '#A8A29E', '#D6D1C4', '#FAF7F0'],
  },
  {
    id: CellMat.ToxicVapor,
    name: 'Toxic Vapor',
    archetype: MoveArchetype.GAS_ENERGY,
    density: -32,
    dispersion: 3,
    defaultLife: 80,
    hexColors: ['#3F6212', '#4D7C0F', '#84CC16', '#BEF264'],
    alpha: 0xc0,
  },
  {
    id: CellMat.VoidMotes,
    name: 'Void Motes',
    archetype: MoveArchetype.GAS_ENERGY,
    density: -10,
    dispersion: 1,
    defaultLife: 48,
    hexColors: ['#0D0B1E', '#312E81', '#6366F1', '#B8B5FF'],
  },
  {
    id: CellMat.CelestialLight,
    name: 'Celestial Light',
    archetype: MoveArchetype.GAS_ENERGY,
    density: -58,
    dispersion: 2,
    defaultLife: 60,
    hexColors: ['#FEF08A', '#FAF8F5', '#FDE047', '#FFFFFF'],
  },
  {
    id: CellMat.Oil,
    name: 'Combustible Oil',
    archetype: MoveArchetype.LIQUID,
    density: 14,
    dispersion: 4,
    defaultLife: 220,
    hexColors: ['#292018', '#3D2F22', '#52402E', '#78634A'],
  },
  {
    id: CellMat.PackedSnow,
    name: 'Packed Snow',
    archetype: MoveArchetype.POWDER,
    density: 40,
    dispersion: 1,
    inertialResistance: 0.55,
    isQuicksand: true,
    defaultLife: 170,
    hexColors: ['#BAE6FD', '#E0F2FE', '#F0F9FF', '#FFFFFF'],
  },
  {
    id: CellMat.MoltenSlag,
    name: 'Molten Slag',
    archetype: MoveArchetype.POWDER,
    density: 125,
    dispersion: 1,
    inertialResistance: 0.5,
    isConductive: true,
    defaultLife: 230,
    hexColors: ['#475569', '#64748B', '#94A3B8', '#F97316'],
  },
  {
    id: CellMat.Smoke,
    name: 'Dark Smoke',
    archetype: MoveArchetype.GAS_ENERGY,
    density: -42,
    dispersion: 2,
    defaultLife: 65,
    hexColors: ['#18181B', '#27272A', '#3F3F46', '#52525B'],
    alpha: 0xb0,
  },
];

for (let i = 0; i < ALL_CELL_MATS.length; i++) {
  const entry = ALL_CELL_MATS[i];
  const fallbackProps = MAT_PROPS[entry.id];
  const density = entry.density ?? MATERIAL_DENSITY[entry.id] ?? fallbackProps?.density ?? 50;
  registerMat({
    id: entry.id,
    name: entry.name,
    archetype: entry.archetype,
    element: entry.element ?? inferMaterialElement(entry.id),
    density,
    dispersion: entry.dispersion ?? (entry.archetype === MoveArchetype.LIQUID ? 3 : 1),
    inertialResistance:
      entry.inertialResistance ??
      (entry.archetype === MoveArchetype.POWDER
        ? 0.35
        : entry.archetype === MoveArchetype.STATIC
        ? 1.0
        : 0.0),
    isConductive: entry.isConductive ?? fallbackProps?.conductive ?? false,
    isQuicksand: entry.isQuicksand ?? false,
    defaultLife: entry.defaultLife ?? fallbackProps?.defaultLife ?? 0,
    baseColors: makeColorArray(entry.hexColors, entry.alpha ?? 0xff),
  });
}

export function getMaterialDef(matId: number): MaterialDef {
  return MATERIAL_REGISTRY[matId & 0xff];
}

export function pickMaterialAbgrColor(matId: number, seedHint = 0): number {
  const def = MATERIAL_REGISTRY[matId & 0xff];
  const len = def.baseColors.length;
  if (len === 0) return 0;
  const idx = ((seedHint % len) + len) % len;
  return def.baseColors[idx];
}

/**
 * Checks whether an upper particle of `upperMat` should sink through `lowerMat`
 * based on fluid/powder density stratification.
 */
export function shouldStratifySwap(upperMat: number, lowerMat: number): boolean {
  if (upperMat === lowerMat || upperMat === CellMat.Empty || lowerMat === CellMat.Empty) {
    return false;
  }
  const upDef = MATERIAL_REGISTRY[upperMat & 0xff];
  const loDef = MATERIAL_REGISTRY[lowerMat & 0xff];
  if (
    upDef.archetype === MoveArchetype.STATIC ||
    loDef.archetype === MoveArchetype.STATIC ||
    upDef.density >= 500 ||
    loDef.density >= 500
  ) {
    return false;
  }
  // Heavier liquid/powder above lighter liquid/powder or gas
  if (upDef.density > 0 && loDef.density > 0) {
    return upDef.density > loDef.density;
  }
  if (upDef.density > 0 && loDef.density < 0) {
    return true;
  }
  if (upDef.density < 0 && loDef.density < 0) {
    return upDef.density > loDef.density;
  }
  return false;
}
