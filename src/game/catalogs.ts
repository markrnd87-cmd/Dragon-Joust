/**
 * Dragon Joust — v3.1 Complete & Locked Catalogs
 * All 4-Axis Dragon Matrix, 3-Axis Monster Matrix, 4-Axis Rider Matrix,
 * Resource Ecosystem, Biomes, Lairs, POIs, and Factions.
 */

import {
  ArmourSlotId,
  BodySlotId,
  ColorSlotId,
  EnvironmentId,
  FactionId,
  GemElement,
  GemSlotId,
  HeadSlotId,
  HelmetSlotId,
  IngredientSlotId,
  LairArchetypeId,
  LeftHandFormId,
  MaterialSlotId,
  MetalResourceId,
  MonsterTypeId,
  PhysicsTuningConfig,
  PropulsionSlotId,
  WeaponSlotId,
} from './types';

export const DEFAULT_PHYSICS_TUNING: PhysicsTuningConfig = {
  gravity: 480,
  flapImpulse: 270,
  glideDrag: 0.985,
  diveStoopMultiplier: 1.45,
  nobleLoopSpeed: 235,
  nobleTurnRate: 3.1,
  heightAdvantageWeight: 25,
};

export interface BodySpec {
  id: BodySlotId;
  name: string;
  isNoble: boolean;
  baseHp: number;
  baseMass: number;
  baseStomach: number;
  baseRange: number;
  baseAgility: number;
  canSmashCrackedLedges: boolean;
  trait: string;
}

export const BODY_CATALOG: Record<BodySlotId, BodySpec> = {
  'X-C01': {
    id: 'X-C01',
    name: 'Drake',
    isNoble: false,
    baseHp: 135,
    baseMass: 48,
    baseStomach: 18,
    baseRange: 4,
    baseAgility: 52,
    canSmashCrackedLedges: true,
    trait: 'Heavy two-legged juggernaut with compact armored pinion wings; high knockback resist and heavy dive smashes cracked ledges.',
  },
  'X-C02': {
    id: 'X-C02',
    name: 'Dragon',
    isNoble: false,
    baseHp: 110,
    baseMass: 35,
    baseStomach: 14,
    baseRange: 6,
    baseAgility: 68,
    canSmashCrackedLedges: false,
    trait: 'Classic four-legged grounded quadruped with broad royal bat wings; balanced all-rounder with clean climb-to-dive recovery.',
  },
  'X-C03': {
    id: 'X-C03',
    name: 'Wyvern',
    isNoble: false,
    baseHp: 80,
    baseMass: 22,
    baseStomach: 8,
    baseRange: 8,
    baseAgility: 88,
    canSmashCrackedLedges: false,
    trait: 'Two-legged predator with wide swept wing-arms and a long trailing stinger tail that lashes opponents behind the Wyvern.',
  },
  'X-C04': {
    id: 'X-C04',
    name: 'Rampant',
    isNoble: false,
    baseHp: 120,
    baseMass: 40,
    baseStomach: 14,
    baseRange: 6,
    baseAgility: 65,
    canSmashCrackedLedges: false,
    trait: 'Four-legged heraldic dragon standing upright on two hind legs with high mantle wings; slashes opponents ahead with a front-leg claw attack.',
  },
  'X-N01': {
    id: 'X-N01',
    name: 'East (Asian Lung)',
    isNoble: true,
    baseHp: 105,
    baseMass: 32,
    baseStomach: 14,
    baseRange: 9,
    baseAgility: 90,
    canSmashCrackedLedges: false,
    trait: 'Tightest loop turning radius; weaves cleanly between narrow cavern ledges.',
  },
  'X-N02': {
    id: 'X-N02',
    name: 'South (Sea Dragon)',
    isNoble: true,
    baseHp: 120,
    baseMass: 38,
    baseStomach: 18,
    baseRange: 8,
    baseAgility: 76,
    canSmashCrackedLedges: false,
    trait: 'Low dive drag; glides smoothly across liquid hazards and gulps cargo quickly.',
  },
  'X-N03': {
    id: 'X-N03',
    name: 'West (Feathered Serpent)',
    isNoble: true,
    baseHp: 90,
    baseMass: 25,
    baseStomach: 10,
    baseRange: 10,
    baseAgility: 95,
    canSmashCrackedLedges: false,
    trait: 'Highest loop top speed; builds Ability Focus faster while curving.',
  },
  'X-N04': {
    id: 'X-N04',
    name: 'North (Thick Linnorm)',
    isNoble: true,
    baseHp: 155,
    baseMass: 60,
    baseStomach: 22,
    baseRange: 6,
    baseAgility: 48,
    canSmashCrackedLedges: true,
    trait: 'Wide turning arc, massive collision momentum; heavy hauler of the Noble tier.',
  },
};

export type ElementId = ColorSlotId;
export type GemId = GemSlotId;
export type ElementTier = 'common' | 'rare' | 'mythic' | 'planar';

export type ScaleShader =
  | 'standard'
  | 'arcVeins'
  | 'haloGlow'
  | 'oilGlint'
  | 'alphaDither'
  | 'ribMask'
  | 'starfield'
  | 'specularSweep'
  | 'tigerStripe'
  | 'magmaCracks';

export interface DragonElementDef {
  id: ElementId;
  name: string;
  tier: ElementTier;
  coatColorName: string;
  swatchHex: string;
  palette: {
    outline: string;
    midtone: string;
    highlight: string;
    accent: string;
  };
  shader: ScaleShader;
  gemId: GemId | null;
  catalystNote: string;
  breathSummary: string;
  monsterPrefix: string;
}

export const DRAGON_ELEMENTS: Record<ElementId, DragonElementDef> = {
  'Y-C01': {
    id: 'Y-C01',
    name: 'Fire',
    tier: 'common',
    coatColorName: 'Crimson',
    swatchHex: '#E03E24',
    palette: {
      outline: '#3B0A0D',
      midtone: '#C92424',
      highlight: '#FF6B1A',
      accent: '#FFD2A6',
    },
    shader: 'standard',
    gemId: 'GEM-01',
    catalystNote: 'Base Mendelian inheritance or Fire Gem (GEM-01) catalyst.',
    breathSummary: 'Emits rising Fire sand; ignites Oil & Dark Pitch; boils Water into Steam.',
    monsterPrefix: 'Fire',
  },
  'Y-C02': {
    id: 'Y-C02',
    name: 'Ice',
    tier: 'common',
    coatColorName: 'Glacier Cyan',
    swatchHex: '#5EC8F2',
    palette: {
      outline: '#1E4E6E',
      midtone: '#5EC8F2',
      highlight: '#C9F4FF',
      accent: '#FFFFFF',
    },
    shader: 'standard',
    gemId: 'GEM-02',
    catalystNote: 'Base Mendelian inheritance or Ice Gem (GEM-02) catalyst.',
    breathSummary: 'Emits Frost & Rime Ice; freezes Water solid; melts into Water in hot biomes.',
    monsterPrefix: 'Ice',
  },
  'Y-C03': {
    id: 'Y-C03',
    name: 'Lightning',
    tier: 'common',
    coatColorName: 'Storm Slate',
    swatchHex: '#FFE838',
    palette: {
      outline: '#1E2438',
      midtone: '#4A5C82',
      highlight: '#FFE838',
      accent: '#FFFFF0',
    },
    shader: 'arcVeins',
    gemId: 'GEM-03',
    catalystNote: 'Base Mendelian inheritance or Lightning Gem (GEM-03) catalyst.',
    breathSummary: 'Emits instant Lightning arcs; electrifies connected Water & Metal Slag pools.',
    monsterPrefix: 'Storm',
  },
  'Y-C04': {
    id: 'Y-C04',
    name: 'Acid',
    tier: 'common',
    coatColorName: 'Blight Lime',
    swatchHex: '#8EFF1A',
    palette: {
      outline: '#162614',
      midtone: '#2B7A3D',
      highlight: '#8EFF1A',
      accent: '#E8FF99',
    },
    shader: 'standard',
    gemId: 'GEM-04',
    catalystNote: 'Base Mendelian inheritance or Acid Gem (GEM-04) catalyst.',
    breathSummary: 'Emits pooling Acid liquid; dissolves Timber Boughs; releases flammable Toxic Vapor.',
    monsterPrefix: 'Acid',
  },
  'Y-R01': {
    id: 'Y-R01',
    name: 'Holy',
    tier: 'rare',
    coatColorName: 'Sun-Gold',
    swatchHex: '#F5C542',
    palette: {
      outline: '#5C3A08',
      midtone: '#F5C542',
      highlight: '#FFF3A1',
      accent: '#FFFFFF',
    },
    shader: 'haloGlow',
    gemId: 'GEM-05',
    catalystNote: '35% mutation when mother digests Holy Gem (GEM-05) before mating.',
    breathSummary: 'Emits buoyant Holy Light motes; purifies Dark Pitch into blinding Eclipse Flashes.',
    monsterPrefix: 'Radiant',
  },
  'Y-R02': {
    id: 'Y-R02',
    name: 'Dark',
    tier: 'rare',
    coatColorName: 'Umbral Pitch',
    swatchHex: '#5B3687',
    palette: {
      outline: '#0A0612',
      midtone: '#2B1747',
      highlight: '#7A3EB8',
      accent: '#C77DFF',
    },
    shader: 'oilGlint',
    gemId: 'GEM-06',
    catalystNote: '35% mutation when mother digests Darkness Gem (GEM-06) before mating.',
    breathSummary: 'Emits buoyant combustible Shadow Pitch; floats on Water; detonates on Fire or Spark.',
    monsterPrefix: 'Shadow',
  },
  'Y-R03': {
    id: 'Y-R03',
    name: 'Arcane',
    tier: 'rare',
    coatColorName: 'Aether Magenta',
    swatchHex: '#D946EF',
    palette: {
      outline: '#2A0F4D',
      midtone: '#9333EA',
      highlight: '#E879F9',
      accent: '#80FFEA',
    },
    shader: 'standard',
    gemId: 'GEM-07',
    catalystNote: '35% mutation when mother digests Arcane Gem (GEM-07) before mating.',
    breathSummary: 'Emits zero-G Arcane Aether; suspends falling sand mid-air & refracts Lightning.',
    monsterPrefix: 'Arcane',
  },
  'Y-R04': {
    id: 'Y-R04',
    name: 'Ghost',
    tier: 'rare',
    coatColorName: 'Spectral Mint',
    swatchHex: '#47B8A6',
    palette: {
      outline: '#164E63',
      midtone: '#47B8A6',
      highlight: '#A7F3D0',
      accent: '#ECFEFF',
    },
    shader: 'alphaDither',
    gemId: 'GEM-08',
    catalystNote: '35% mutation when mother digests Ghost Gem (GEM-08) before mating.',
    breathSummary: 'Emits phasing Ghost Mist through solid terrain; snuffs Fire & condenses Steam.',
    monsterPrefix: 'Spectral',
  },
  'Y-M01': {
    id: 'Y-M01',
    name: 'Skeleton',
    tier: 'mythic',
    coatColorName: 'Ash-Ivory',
    swatchHex: '#D6D1C4',
    palette: {
      outline: '#1C1917',
      midtone: '#D6D1C4',
      highlight: '#FAF7F0',
      accent: '#2DD4BF',
    },
    shader: 'ribMask',
    gemId: null,
    catalystNote: 'Unholy Necromancy ritual: Intact Dragon Bone + Darkness Gem + Bulk Bone.',
    breathSummary: 'Emits Bone Shrapnel & Cinder Ash; smothers Fire & soaks up Oil/Pitch spills.',
    monsterPrefix: 'Skeletal',
  },
  'Y-M02': {
    id: 'Y-M02',
    name: 'Star Void',
    tier: 'mythic',
    coatColorName: 'Cosmic Indigo',
    swatchHex: '#6366F1',
    palette: {
      outline: '#B8B5FF',
      midtone: '#0D0B1E',
      highlight: '#6366F1',
      accent: '#FFFFFF',
    },
    shader: 'starfield',
    gemId: null,
    catalystNote: '20% cosmic mutation when mating Two Noble Dragons (X-N01..X-N04) at Lair.',
    breathSummary: 'Emits zero-G Void Motes; annihilates loose hazard sand on contact.',
    monsterPrefix: 'Astral',
  },
  'Y-M03': {
    id: 'Y-M03',
    name: 'Metal',
    tier: 'mythic',
    coatColorName: 'Chrome-Steel',
    swatchHex: '#94A3B8',
    palette: {
      outline: '#1E293B',
      midtone: '#64748B',
      highlight: '#CBD5E1',
      accent: '#FFFFFF',
    },
    shader: 'specularSweep',
    gemId: null,
    catalystNote: '25% mutation when mother digests Bronze, Silver, or Gold Ingot (MET-04..06).',
    breathSummary: 'Emits heavy Molten Slag grit; crushes flames & conducts Lightning across the floor.',
    monsterPrefix: 'Iron',
  },
  'Y-M04': {
    id: 'Y-M04',
    name: 'Dual-Element',
    tier: 'mythic',
    coatColorName: 'Tiger Stripe',
    swatchHex: '#FF6B1A',
    palette: {
      outline: '#1E1B18',
      midtone: '#C92424',
      highlight: '#FFE838',
      accent: '#FFFFFF',
    },
    shader: 'tigerStripe',
    gemId: null,
    catalystNote: '10% co-dominant mutation when parents have two distinct Elements (A != B).',
    breathSummary: 'Alternates packets of Element A + Element B inside the same breath emitter.',
    monsterPrefix: 'Twin-Crowned',
  },
  'Y-P01': {
    id: 'Y-P01',
    name: 'Angel',
    tier: 'planar',
    coatColorName: 'Alabaster',
    swatchHex: '#FAF8F5',
    palette: {
      outline: '#8C6D1F',
      midtone: '#FAF8F5',
      highlight: '#FFFFFF',
      accent: '#FDE047',
    },
    shader: 'haloGlow',
    gemId: null,
    catalystNote: 'Captured exclusively in Kingdom of Heaven (LAIR-P01); cannot be bred.',
    breathSummary: 'Emits Celestial Light rays; triggers massive Eclipse Purifications against Dark/Lava.',
    monsterPrefix: 'Celestial',
  },
  'Y-P02': {
    id: 'Y-P02',
    name: 'Demon',
    tier: 'planar',
    coatColorName: 'Obsidian Magma',
    swatchHex: '#E11D48',
    palette: {
      outline: '#090508',
      midtone: '#2A0810',
      highlight: '#E11D48',
      accent: '#FF9E00',
    },
    shader: 'magmaCracks',
    gemId: null,
    catalystNote: 'Captured exclusively in Kingdom of Hell (LAIR-P02); cannot be bred.',
    breathSummary: 'Emits heavy Brimstone Lava; crusts Water into solid Obsidian & ignites Pitch.',
    monsterPrefix: 'Infernal',
  },
};

export const METAL_INGOT_TINTS: Record<
  'MET-04' | 'MET-05' | 'MET-06',
  {
    label: string;
    midtone: string;
    highlight: string;
  }
> = {
  'MET-04': { label: 'Bronze-Scale Metal', midtone: '#B45309', highlight: '#FBBF24' },
  'MET-05': { label: 'Silver-Scale Metal', midtone: '#64748B', highlight: '#E2E8F0' },
  'MET-06': { label: 'Gold-Scale Metal', midtone: '#CA8A04', highlight: '#FEF08A' },
};

export function getElementDisplayName(
  primary: ElementId,
  secondary?: ElementId | null,
  metalIngot?: 'MET-04' | 'MET-05' | 'MET-06' | null
): string {
  if (primary === 'Y-M04' && secondary && secondary !== 'Y-M04') {
    const firstStripe: ElementId = secondary === 'Y-C01' ? 'Y-C01' : 'Y-C01';
    const secondStripe: ElementId = secondary === 'Y-C01' ? 'Y-C02' : secondary;
    return `Dual-Element (${DRAGON_ELEMENTS[firstStripe].name}/${DRAGON_ELEMENTS[secondStripe].name})`;
  }
  if (primary === 'Y-M03' && metalIngot && METAL_INGOT_TINTS[metalIngot]) {
    return `Metal (${METAL_INGOT_TINTS[metalIngot].label})`;
  }
  return DRAGON_ELEMENTS[primary].name;
}

export interface DualElementCombo {
  pair: [ElementId, ElementId];
  comboName: string;
  chemistrySummary: string;
}

export const DUAL_ELEMENT_COMBOS: DualElementCombo[] = [
  {
    pair: ['Y-C01', 'Y-R02'],
    comboName: 'Volatile Napalm',
    chemistrySummary: 'Fire ignites Shadow Pitch on contact into rolling fireballs.',
  },
  {
    pair: ['Y-C03', 'Y-R02'],
    comboName: 'Storm-Pitch Detonator',
    chemistrySummary: 'Lightning arcs detonate floating Shadow Pitch in a single blast.',
  },
  {
    pair: ['Y-C01', 'Y-C02'],
    comboName: 'Thermal Geyser',
    chemistrySummary: 'Fire melts Ice into Water & flash-boils blinding Steam clouds.',
  },
  {
    pair: ['Y-C03', 'Y-C02'],
    comboName: 'Glacier Capacitor',
    chemistrySummary: 'Melting Ice puddles become electrified shock traps under Lightning.',
  },
  {
    pair: ['Y-C01', 'Y-C04'],
    comboName: 'Blight Igniter',
    chemistrySummary: 'Acid fumes flash-ignite into a wide Fume Burst shockwave.',
  },
  {
    pair: ['Y-R01', 'Y-R02'],
    comboName: 'Twilight Eclipse',
    chemistrySummary: 'Holy Light and Shadow Pitch annihilate into blinding Eclipse Flashes.',
  },
  {
    pair: ['Y-R03', 'Y-C03'],
    comboName: 'Prism Conduit',
    chemistrySummary: 'Arcane Aether suspends & forks Lightning into 3 refracted bolts.',
  },
];

export function getDualComboTag(a: ElementId, b: ElementId): DualElementCombo | null {
  for (const combo of DUAL_ELEMENT_COMBOS) {
    const [p1, p2] = combo.pair;
    if ((p1 === a && p2 === b) || (p1 === b && p2 === a)) {
      return combo;
    }
  }
  return null;
}

export function formatGemElementLabel(element: GemElement | string): string {
  if (element === 'Frost') return 'Ice';
  if (element === 'Venom') return 'Acid';
  return element;
}

export interface ColorSpec {
  id: ColorSlotId;
  name: string;
  coatColorName: string;
  swatchHex: string;
  shader: ScaleShader;
  monsterPrefix: string;
  breathSummary: string;
  catalystNote: string;
  tier: 'Common' | 'Rare' | 'Mythic' | 'Planar';
  element: GemElement | 'Metal' | 'Void' | 'Bone' | 'Hybrid';
  outlineHex: string;
  primaryHex: string;
  highlightHex: string;
  accentHex: string;
  statusEffect: string;
  isSterile: boolean;
  leavesNoBones: boolean;
  zeroCargoWeightPenalty: boolean;
}

export const COLOR_CATALOG: Record<ColorSlotId, ColorSpec> = {
  'Y-C01': {
    id: 'Y-C01',
    name: DRAGON_ELEMENTS['Y-C01'].name,
    coatColorName: DRAGON_ELEMENTS['Y-C01'].coatColorName,
    swatchHex: DRAGON_ELEMENTS['Y-C01'].swatchHex,
    shader: DRAGON_ELEMENTS['Y-C01'].shader,
    monsterPrefix: DRAGON_ELEMENTS['Y-C01'].monsterPrefix,
    breathSummary: DRAGON_ELEMENTS['Y-C01'].breathSummary,
    catalystNote: DRAGON_ELEMENTS['Y-C01'].catalystNote,
    tier: 'Common',
    element: 'Fire',
    outlineHex: DRAGON_ELEMENTS['Y-C01'].palette.outline,
    primaryHex: DRAGON_ELEMENTS['Y-C01'].palette.midtone,
    highlightHex: DRAGON_ELEMENTS['Y-C01'].palette.highlight,
    accentHex: DRAGON_ELEMENTS['Y-C01'].palette.accent,
    statusEffect: DRAGON_ELEMENTS['Y-C01'].breathSummary,
    isSterile: false,
    leavesNoBones: false,
    zeroCargoWeightPenalty: false,
  },
  'Y-C02': {
    id: 'Y-C02',
    name: DRAGON_ELEMENTS['Y-C02'].name,
    coatColorName: DRAGON_ELEMENTS['Y-C02'].coatColorName,
    swatchHex: DRAGON_ELEMENTS['Y-C02'].swatchHex,
    shader: DRAGON_ELEMENTS['Y-C02'].shader,
    monsterPrefix: DRAGON_ELEMENTS['Y-C02'].monsterPrefix,
    breathSummary: DRAGON_ELEMENTS['Y-C02'].breathSummary,
    catalystNote: DRAGON_ELEMENTS['Y-C02'].catalystNote,
    tier: 'Common',
    element: 'Frost',
    outlineHex: DRAGON_ELEMENTS['Y-C02'].palette.outline,
    primaryHex: DRAGON_ELEMENTS['Y-C02'].palette.midtone,
    highlightHex: DRAGON_ELEMENTS['Y-C02'].palette.highlight,
    accentHex: DRAGON_ELEMENTS['Y-C02'].palette.accent,
    statusEffect: DRAGON_ELEMENTS['Y-C02'].breathSummary,
    isSterile: false,
    leavesNoBones: false,
    zeroCargoWeightPenalty: false,
  },
  'Y-C03': {
    id: 'Y-C03',
    name: DRAGON_ELEMENTS['Y-C03'].name,
    coatColorName: DRAGON_ELEMENTS['Y-C03'].coatColorName,
    swatchHex: DRAGON_ELEMENTS['Y-C03'].swatchHex,
    shader: DRAGON_ELEMENTS['Y-C03'].shader,
    monsterPrefix: DRAGON_ELEMENTS['Y-C03'].monsterPrefix,
    breathSummary: DRAGON_ELEMENTS['Y-C03'].breathSummary,
    catalystNote: DRAGON_ELEMENTS['Y-C03'].catalystNote,
    tier: 'Common',
    element: 'Lightning',
    outlineHex: DRAGON_ELEMENTS['Y-C03'].palette.outline,
    primaryHex: DRAGON_ELEMENTS['Y-C03'].palette.midtone,
    highlightHex: DRAGON_ELEMENTS['Y-C03'].palette.highlight,
    accentHex: DRAGON_ELEMENTS['Y-C03'].palette.accent,
    statusEffect: DRAGON_ELEMENTS['Y-C03'].breathSummary,
    isSterile: false,
    leavesNoBones: false,
    zeroCargoWeightPenalty: false,
  },
  'Y-C04': {
    id: 'Y-C04',
    name: DRAGON_ELEMENTS['Y-C04'].name,
    coatColorName: DRAGON_ELEMENTS['Y-C04'].coatColorName,
    swatchHex: DRAGON_ELEMENTS['Y-C04'].swatchHex,
    shader: DRAGON_ELEMENTS['Y-C04'].shader,
    monsterPrefix: DRAGON_ELEMENTS['Y-C04'].monsterPrefix,
    breathSummary: DRAGON_ELEMENTS['Y-C04'].breathSummary,
    catalystNote: DRAGON_ELEMENTS['Y-C04'].catalystNote,
    tier: 'Common',
    element: 'Venom',
    outlineHex: DRAGON_ELEMENTS['Y-C04'].palette.outline,
    primaryHex: DRAGON_ELEMENTS['Y-C04'].palette.midtone,
    highlightHex: DRAGON_ELEMENTS['Y-C04'].palette.highlight,
    accentHex: DRAGON_ELEMENTS['Y-C04'].palette.accent,
    statusEffect: DRAGON_ELEMENTS['Y-C04'].breathSummary,
    isSterile: false,
    leavesNoBones: false,
    zeroCargoWeightPenalty: false,
  },
  'Y-R01': {
    id: 'Y-R01',
    name: DRAGON_ELEMENTS['Y-R01'].name,
    coatColorName: DRAGON_ELEMENTS['Y-R01'].coatColorName,
    swatchHex: DRAGON_ELEMENTS['Y-R01'].swatchHex,
    shader: DRAGON_ELEMENTS['Y-R01'].shader,
    monsterPrefix: DRAGON_ELEMENTS['Y-R01'].monsterPrefix,
    breathSummary: DRAGON_ELEMENTS['Y-R01'].breathSummary,
    catalystNote: DRAGON_ELEMENTS['Y-R01'].catalystNote,
    tier: 'Rare',
    element: 'Holy',
    outlineHex: DRAGON_ELEMENTS['Y-R01'].palette.outline,
    primaryHex: DRAGON_ELEMENTS['Y-R01'].palette.midtone,
    highlightHex: DRAGON_ELEMENTS['Y-R01'].palette.highlight,
    accentHex: DRAGON_ELEMENTS['Y-R01'].palette.accent,
    statusEffect: DRAGON_ELEMENTS['Y-R01'].breathSummary,
    isSterile: false,
    leavesNoBones: false,
    zeroCargoWeightPenalty: false,
  },
  'Y-R02': {
    id: 'Y-R02',
    name: DRAGON_ELEMENTS['Y-R02'].name,
    coatColorName: DRAGON_ELEMENTS['Y-R02'].coatColorName,
    swatchHex: DRAGON_ELEMENTS['Y-R02'].swatchHex,
    shader: DRAGON_ELEMENTS['Y-R02'].shader,
    monsterPrefix: DRAGON_ELEMENTS['Y-R02'].monsterPrefix,
    breathSummary: DRAGON_ELEMENTS['Y-R02'].breathSummary,
    catalystNote: DRAGON_ELEMENTS['Y-R02'].catalystNote,
    tier: 'Rare',
    element: 'Dark',
    outlineHex: DRAGON_ELEMENTS['Y-R02'].palette.outline,
    primaryHex: DRAGON_ELEMENTS['Y-R02'].palette.midtone,
    highlightHex: DRAGON_ELEMENTS['Y-R02'].palette.highlight,
    accentHex: DRAGON_ELEMENTS['Y-R02'].palette.accent,
    statusEffect: DRAGON_ELEMENTS['Y-R02'].breathSummary,
    isSterile: false,
    leavesNoBones: false,
    zeroCargoWeightPenalty: false,
  },
  'Y-R03': {
    id: 'Y-R03',
    name: DRAGON_ELEMENTS['Y-R03'].name,
    coatColorName: DRAGON_ELEMENTS['Y-R03'].coatColorName,
    swatchHex: DRAGON_ELEMENTS['Y-R03'].swatchHex,
    shader: DRAGON_ELEMENTS['Y-R03'].shader,
    monsterPrefix: DRAGON_ELEMENTS['Y-R03'].monsterPrefix,
    breathSummary: DRAGON_ELEMENTS['Y-R03'].breathSummary,
    catalystNote: DRAGON_ELEMENTS['Y-R03'].catalystNote,
    tier: 'Rare',
    element: 'Arcane',
    outlineHex: DRAGON_ELEMENTS['Y-R03'].palette.outline,
    primaryHex: DRAGON_ELEMENTS['Y-R03'].palette.midtone,
    highlightHex: DRAGON_ELEMENTS['Y-R03'].palette.highlight,
    accentHex: DRAGON_ELEMENTS['Y-R03'].palette.accent,
    statusEffect: DRAGON_ELEMENTS['Y-R03'].breathSummary,
    isSterile: false,
    leavesNoBones: false,
    zeroCargoWeightPenalty: false,
  },
  'Y-R04': {
    id: 'Y-R04',
    name: DRAGON_ELEMENTS['Y-R04'].name,
    coatColorName: DRAGON_ELEMENTS['Y-R04'].coatColorName,
    swatchHex: DRAGON_ELEMENTS['Y-R04'].swatchHex,
    shader: DRAGON_ELEMENTS['Y-R04'].shader,
    monsterPrefix: DRAGON_ELEMENTS['Y-R04'].monsterPrefix,
    breathSummary: DRAGON_ELEMENTS['Y-R04'].breathSummary,
    catalystNote: DRAGON_ELEMENTS['Y-R04'].catalystNote,
    tier: 'Rare',
    element: 'Ghost',
    outlineHex: DRAGON_ELEMENTS['Y-R04'].palette.outline,
    primaryHex: DRAGON_ELEMENTS['Y-R04'].palette.midtone,
    highlightHex: DRAGON_ELEMENTS['Y-R04'].palette.highlight,
    accentHex: DRAGON_ELEMENTS['Y-R04'].palette.accent,
    statusEffect: DRAGON_ELEMENTS['Y-R04'].breathSummary,
    isSterile: false,
    leavesNoBones: false,
    zeroCargoWeightPenalty: false,
  },
  'Y-M01': {
    id: 'Y-M01',
    name: DRAGON_ELEMENTS['Y-M01'].name,
    coatColorName: DRAGON_ELEMENTS['Y-M01'].coatColorName,
    swatchHex: DRAGON_ELEMENTS['Y-M01'].swatchHex,
    shader: DRAGON_ELEMENTS['Y-M01'].shader,
    monsterPrefix: DRAGON_ELEMENTS['Y-M01'].monsterPrefix,
    breathSummary: DRAGON_ELEMENTS['Y-M01'].breathSummary,
    catalystNote: DRAGON_ELEMENTS['Y-M01'].catalystNote,
    tier: 'Mythic',
    element: 'Bone',
    outlineHex: DRAGON_ELEMENTS['Y-M01'].palette.outline,
    primaryHex: DRAGON_ELEMENTS['Y-M01'].palette.midtone,
    highlightHex: DRAGON_ELEMENTS['Y-M01'].palette.highlight,
    accentHex: DRAGON_ELEMENTS['Y-M01'].palette.accent,
    statusEffect: 'Immune to poison/lava; true permadeath; feeds on Bulk Bone.',
    isSterile: true,
    leavesNoBones: true,
    zeroCargoWeightPenalty: false,
  },
  'Y-M02': {
    id: 'Y-M02',
    name: DRAGON_ELEMENTS['Y-M02'].name,
    coatColorName: DRAGON_ELEMENTS['Y-M02'].coatColorName,
    swatchHex: DRAGON_ELEMENTS['Y-M02'].swatchHex,
    shader: DRAGON_ELEMENTS['Y-M02'].shader,
    monsterPrefix: DRAGON_ELEMENTS['Y-M02'].monsterPrefix,
    breathSummary: DRAGON_ELEMENTS['Y-M02'].breathSummary,
    catalystNote: DRAGON_ELEMENTS['Y-M02'].catalystNote,
    tier: 'Mythic',
    element: 'Void',
    outlineHex: DRAGON_ELEMENTS['Y-M02'].palette.outline,
    primaryHex: DRAGON_ELEMENTS['Y-M02'].palette.midtone,
    highlightHex: DRAGON_ELEMENTS['Y-M02'].palette.highlight,
    accentHex: DRAGON_ELEMENTS['Y-M02'].palette.accent,
    statusEffect: 'Pocket-dimension stomach: zero cargo weight penalty on flight or range.',
    isSterile: false,
    leavesNoBones: false,
    zeroCargoWeightPenalty: true,
  },
  'Y-M03': {
    id: 'Y-M03',
    name: DRAGON_ELEMENTS['Y-M03'].name,
    coatColorName: DRAGON_ELEMENTS['Y-M03'].coatColorName,
    swatchHex: DRAGON_ELEMENTS['Y-M03'].swatchHex,
    shader: DRAGON_ELEMENTS['Y-M03'].shader,
    monsterPrefix: DRAGON_ELEMENTS['Y-M03'].monsterPrefix,
    breathSummary: DRAGON_ELEMENTS['Y-M03'].breathSummary,
    catalystNote: DRAGON_ELEMENTS['Y-M03'].catalystNote,
    tier: 'Mythic',
    element: 'Metal',
    outlineHex: DRAGON_ELEMENTS['Y-M03'].palette.outline,
    primaryHex: DRAGON_ELEMENTS['Y-M03'].palette.midtone,
    highlightHex: DRAGON_ELEMENTS['Y-M03'].palette.highlight,
    accentHex: DRAGON_ELEMENTS['Y-M03'].palette.accent,
    statusEffect: 'Highest natural armour & collision mass; eats Metal Ingots directly.',
    isSterile: false,
    leavesNoBones: false,
    zeroCargoWeightPenalty: false,
  },
  'Y-M04': {
    id: 'Y-M04',
    name: DRAGON_ELEMENTS['Y-M04'].name,
    coatColorName: DRAGON_ELEMENTS['Y-M04'].coatColorName,
    swatchHex: DRAGON_ELEMENTS['Y-M04'].swatchHex,
    shader: DRAGON_ELEMENTS['Y-M04'].shader,
    monsterPrefix: DRAGON_ELEMENTS['Y-M04'].monsterPrefix,
    breathSummary: DRAGON_ELEMENTS['Y-M04'].breathSummary,
    catalystNote: DRAGON_ELEMENTS['Y-M04'].catalystNote,
    tier: 'Mythic',
    element: 'Hybrid',
    outlineHex: DRAGON_ELEMENTS['Y-M04'].palette.outline,
    primaryHex: DRAGON_ELEMENTS['Y-M04'].palette.midtone,
    highlightHex: DRAGON_ELEMENTS['Y-M04'].palette.highlight,
    accentHex: DRAGON_ELEMENTS['Y-M04'].palette.accent,
    statusEffect: '1-bit diagonal stripe hybrid combining two elements inside the same emitter.',
    isSterile: false,
    leavesNoBones: false,
    zeroCargoWeightPenalty: false,
  },
  'Y-P01': {
    id: 'Y-P01',
    name: DRAGON_ELEMENTS['Y-P01'].name,
    coatColorName: DRAGON_ELEMENTS['Y-P01'].coatColorName,
    swatchHex: DRAGON_ELEMENTS['Y-P01'].swatchHex,
    shader: DRAGON_ELEMENTS['Y-P01'].shader,
    monsterPrefix: DRAGON_ELEMENTS['Y-P01'].monsterPrefix,
    breathSummary: DRAGON_ELEMENTS['Y-P01'].breathSummary,
    catalystNote: DRAGON_ELEMENTS['Y-P01'].catalystNote,
    tier: 'Planar',
    element: 'Holy',
    outlineHex: DRAGON_ELEMENTS['Y-P01'].palette.outline,
    primaryHex: DRAGON_ELEMENTS['Y-P01'].palette.midtone,
    highlightHex: DRAGON_ELEMENTS['Y-P01'].palette.highlight,
    accentHex: DRAGON_ELEMENTS['Y-P01'].palette.accent,
    statusEffect: 'Celestial-empowered breath & radiant clash aura; sterile; leaves no bones.',
    isSterile: true,
    leavesNoBones: true,
    zeroCargoWeightPenalty: false,
  },
  'Y-P02': {
    id: 'Y-P02',
    name: DRAGON_ELEMENTS['Y-P02'].name,
    coatColorName: DRAGON_ELEMENTS['Y-P02'].coatColorName,
    swatchHex: DRAGON_ELEMENTS['Y-P02'].swatchHex,
    shader: DRAGON_ELEMENTS['Y-P02'].shader,
    monsterPrefix: DRAGON_ELEMENTS['Y-P02'].monsterPrefix,
    breathSummary: DRAGON_ELEMENTS['Y-P02'].breathSummary,
    catalystNote: DRAGON_ELEMENTS['Y-P02'].catalystNote,
    tier: 'Planar',
    element: 'Fire',
    outlineHex: DRAGON_ELEMENTS['Y-P02'].palette.outline,
    primaryHex: DRAGON_ELEMENTS['Y-P02'].palette.midtone,
    highlightHex: DRAGON_ELEMENTS['Y-P02'].palette.highlight,
    accentHex: DRAGON_ELEMENTS['Y-P02'].palette.accent,
    statusEffect: 'Brimstone Lava breath & scorching clash aura; sterile; leaves no bones.',
    isSterile: true,
    leavesNoBones: true,
    zeroCargoWeightPenalty: false,
  },
};

export interface HeadSpec {
  id: HeadSlotId;
  name: string;
  breathShape: 'Cone' | 'Beam' | 'Mortar Orb' | 'Lingering Cloud';
  impactBonus: number;
  stomachBonus: number;
  poiseBonus: number;
  focusRateBonus: number;
  fastGulp: boolean;
  description: string;
}

export const HEAD_CATALOG: Record<HeadSlotId, HeadSpec> = {
  'Z-01': {
    id: 'Z-01',
    name: 'Horned',
    breathShape: 'Cone',
    impactBonus: 18,
    stomachBonus: 0,
    poiseBonus: 0,
    focusRateBonus: 0,
    fastGulp: false,
    description: '+Frontal Impact Force; expanding mid-range Cone breath.',
  },
  'Z-02': {
    id: 'Z-02',
    name: 'Frilled',
    breathShape: 'Beam',
    impactBonus: 4,
    stomachBonus: 0,
    poiseBonus: 0,
    focusRateBonus: 4,
    fastGulp: false,
    description: '+Focus generation & wider weapon sweet-spot; piercing Beam breath.',
  },
  'Z-03': {
    id: 'Z-03',
    name: 'Heavy Maw',
    breathShape: 'Mortar Orb',
    impactBonus: 8,
    stomachBonus: 6,
    poiseBonus: 0,
    focusRateBonus: 0,
    fastGulp: true,
    description: '+6 Stomach Capacity & 0.5s fast Crouch-to-Eat; arcing Mortar Orb breath.',
  },
  'Z-04': {
    id: 'Z-04',
    name: 'Armored Crest',
    breathShape: 'Lingering Cloud',
    impactBonus: 10,
    stomachBonus: 0,
    poiseBonus: 15,
    focusRateBonus: 0,
    fastGulp: false,
    description: '+Rider Poise shielding; drifting Lingering Cloud hazard breath.',
  },
};

export interface PropulsionSpec {
  id: PropulsionSlotId;
  name: string;
  mode: 'Flap' | 'Loop' | 'PlanarOverride';
  flapLiftMod: number;
  rangeBonusHexes: number;
  diveSlashBonus: number;
  description: string;
}

export const PROPULSION_CATALOG: Record<PropulsionSlotId, PropulsionSpec> = {
  'W-W01': {
    id: 'W-W01',
    name: 'Bat Wings',
    mode: 'Flap',
    flapLiftMod: 1.2,
    rangeBonusHexes: 0,
    diveSlashBonus: 0,
    description: 'Strongest upward burst per flap; rapid launch after eating.',
  },
  'W-W02': {
    id: 'W-W02',
    name: 'Feather Wings',
    mode: 'Flap',
    flapLiftMod: 1.05,
    rangeBonusHexes: 2,
    diveSlashBonus: 0,
    description: 'Low-gravity extended glide; +2 Return Flight Sortie Range.',
  },
  'W-W03': {
    id: 'W-W03',
    name: 'Spiked Wings',
    mode: 'Flap',
    flapLiftMod: 1.1,
    rangeBonusHexes: 0,
    diveSlashBonus: 8,
    description: 'High stability; each wing flap chips nearby enemy Poise.',
  },
  'W-W04': {
    id: 'W-W04',
    name: 'Blade Wings',
    mode: 'Flap',
    flapLiftMod: 1.0,
    rangeBonusHexes: 0,
    diveSlashBonus: 18,
    description: 'Steepest dive acceleration & sharp lateral slash hitbox while diving.',
  },
  'W-A01': {
    id: 'W-A01',
    name: 'Cloud Mist (East)',
    mode: 'Loop',
    flapLiftMod: 1.15,
    rangeBonusHexes: 1,
    diveSlashBonus: 0,
    description: 'Tightest loop turning radius; mist softens incoming hits.',
  },
  'W-A02': {
    id: 'W-A02',
    name: 'Sea Water (South)',
    mode: 'Loop',
    flapLiftMod: 1.1,
    rangeBonusHexes: 1,
    diveSlashBonus: 6,
    description: 'Fluid momentum glide; wet wake extinguishes fire hazards.',
  },
  'W-A03': {
    id: 'W-A03',
    name: 'Wind Plume (West)',
    mode: 'Loop',
    flapLiftMod: 1.25,
    rangeBonusHexes: 2,
    diveSlashBonus: 4,
    description: 'Fastest loop top speed; slipstream extends sortie range (+2 hexes).',
  },
  'W-A04': {
    id: 'W-A04',
    name: 'Rime / Ash (North)',
    mode: 'Loop',
    flapLiftMod: 1.0,
    rangeBonusHexes: 0,
    diveSlashBonus: 14,
    description: 'Heavy momentum loop; lingering wake chills or scorches tail-chasers.',
  },
  'W-P01': {
    id: 'W-P01',
    name: 'Angelic Override',
    mode: 'PlanarOverride',
    flapLiftMod: 1.25,
    rangeBonusHexes: 2,
    diveSlashBonus: 15,
    description: 'Feathered Angel Wings (Winged) or Celestial Feather-Light Aura Trail (Noble).',
  },
  'W-P02': {
    id: 'W-P02',
    name: 'Demonic Override',
    mode: 'PlanarOverride',
    flapLiftMod: 1.2,
    rangeBonusHexes: 2,
    diveSlashBonus: 22,
    description: 'Jagged Demon Wings (Winged) or Hellfire Chain / Brimstone Aura Trail (Noble).',
  },
};

export interface MonsterSpec {
  id: MonsterTypeId;
  name: string;
  isBoss: boolean;
  biomeId?: EnvironmentId;
  defaultColor: ColorSlotId;
  weight: number;
  baseHp: number;
  behaviorPolicy: 'Swooper' | 'Brawler' | 'StoopSnatcher' | 'HoverCaster' | 'LedgeAmbusher' | 'DartHarasser' | 'LoopBruiser' | 'PhaseDrifter';
  description: string;
}

export const MONSTER_CATALOG: Record<MonsterTypeId, MonsterSpec> = {
  'M-T01': {
    id: 'M-T01',
    name: 'Pterodactyl',
    isBoss: false,
    defaultColor: 'Y-C04',
    weight: 4,
    baseHp: 55,
    behaviorPolicy: 'Swooper',
    description: 'High-speed horizontal swoop; vulnerable on frontal beak hit.',
  },
  'M-T02': {
    id: 'M-T02',
    name: 'Buzzard Knight',
    isBoss: false,
    defaultColor: 'Y-C01',
    weight: 4,
    baseHp: 70,
    behaviorPolicy: 'Brawler',
    description: 'Classic Joust flap-brawler; patrols ledges and jousts for height.',
  },
  'M-T03': {
    id: 'M-T03',
    name: 'Giant Eagle',
    isBoss: false,
    defaultColor: 'Y-C03',
    weight: 4,
    baseHp: 60,
    behaviorPolicy: 'StoopSnatcher',
    description: 'High-altitude glider that stoops to snatch pickups or floating Crowns.',
  },
  'M-T04': {
    id: 'M-T04',
    name: 'Seraph',
    isBoss: false,
    defaultColor: 'Y-R01',
    weight: 4,
    baseHp: 65,
    behaviorPolicy: 'HoverCaster',
    description: 'Smooth hovering flight with periodic ranged elemental casts.',
  },
  'M-T05': {
    id: 'M-T05',
    name: 'Gargoyle',
    isBoss: false,
    defaultColor: 'Y-M03',
    weight: 5,
    baseHp: 85,
    behaviorPolicy: 'LedgeAmbusher',
    description: 'Perches on ledges in stone-form, lunging when a dragon flies past.',
  },
  'M-T06': {
    id: 'M-T06',
    name: 'Imp / Gremlin',
    isBoss: false,
    defaultColor: 'Y-R02',
    weight: 2,
    baseHp: 35,
    behaviorPolicy: 'DartHarasser',
    description: 'Erratic darting micro-flier; drains small amounts of Focus.',
  },
  'M-T07': {
    id: 'M-T07',
    name: 'Manticore',
    isBoss: false,
    defaultColor: 'Y-C01',
    weight: 5,
    baseHp: 90,
    behaviorPolicy: 'LoopBruiser',
    description: 'Heavy mid-air bruiser with aggressive pursuit loops.',
  },
  'M-T08': {
    id: 'M-T08',
    name: 'Wraith Banshee',
    isBoss: false,
    defaultColor: 'Y-R04',
    weight: 3,
    baseHp: 50,
    behaviorPolicy: 'PhaseDrifter',
    description: 'Drifts slowly through solid ledges, flushing out perched dragons.',
  },
  'M-B01': {
    id: 'M-B01',
    name: 'Magma Phoenix',
    isBoss: true,
    biomeId: 'ENV-01',
    defaultColor: 'Y-C01',
    weight: 8,
    baseHp: 140,
    behaviorPolicy: 'Swooper',
    description: 'Leaves burning dive trails; rebirths once if not swallowed quickly.',
  },
  'M-B02': {
    id: 'M-B02',
    name: 'Frost Roc',
    isBoss: true,
    biomeId: 'ENV-02',
    defaultColor: 'Y-C02',
    weight: 10,
    baseHp: 165,
    behaviorPolicy: 'StoopSnatcher',
    description: 'Colossal winged titan; heavy downstrokes create chilling downdrafts.',
  },
  'M-B03': {
    id: 'M-B03',
    name: 'Thunderbird',
    isBoss: true,
    biomeId: 'ENV-03',
    defaultColor: 'Y-C03',
    weight: 9,
    baseHp: 150,
    behaviorPolicy: 'HoverCaster',
    description: 'Rides crosswinds and calls vertical lightning arcs across flight lanes.',
  },
  'M-B04': {
    id: 'M-B04',
    name: 'Mire Chimera',
    isBoss: true,
    biomeId: 'ENV-04',
    defaultColor: 'Y-C04',
    weight: 9,
    baseHp: 155,
    behaviorPolicy: 'LedgeAmbusher',
    description: 'Spits lingering acid pools onto ledges and shrugs off light Poise hits.',
  },
  'M-B05': {
    id: 'M-B05',
    name: 'Royal Pegasus',
    isBoss: true,
    biomeId: 'ENV-05',
    defaultColor: 'Y-R01',
    weight: 8,
    baseHp: 135,
    behaviorPolicy: 'Brawler',
    description: 'High-Poise radiant charger executing crisp aerial jousts.',
  },
  'M-B06': {
    id: 'M-B06',
    name: 'Dread Bat-Lord',
    isBoss: true,
    biomeId: 'ENV-06',
    defaultColor: 'Y-R02',
    weight: 8,
    baseHp: 145,
    behaviorPolicy: 'DartHarasser',
    description: 'Giant vampiric flyer; drains enemy Focus on close passes.',
  },
  'M-B07': {
    id: 'M-B07',
    name: 'Ophanim (Wheel Seraph)',
    isBoss: true,
    biomeId: 'ENV-P01',
    defaultColor: 'Y-R01',
    weight: 12,
    baseHp: 195,
    behaviorPolicy: 'HoverCaster',
    description: 'Spinning rings of radiant wings orbiting center air firing Holy beams.',
  },
  'M-B08': {
    id: 'M-B08',
    name: 'Pit Fiend',
    isBoss: true,
    biomeId: 'ENV-P02',
    defaultColor: 'Y-P02',
    weight: 12,
    baseHp: 205,
    behaviorPolicy: 'LoopBruiser',
    description: 'Heavy-winged demon lord wielding a flaming whip tether.',
  },
};

export const HELMET_CATALOG: Record<HelmetSlotId, { id: HelmetSlotId; name: string; baseWeight: number; poiseBonus: number; impactBonus: number; rangeVisionBonus: number; isCrown: boolean; description: string }> = {
  'H-01': { id: 'H-01', name: 'Greathelm', baseWeight: 3, poiseBonus: 25, impactBonus: 5, rangeVisionBonus: 0, isCrown: false, description: 'High Poise; immune to stun on neutral clashes.' },
  'H-02': { id: 'H-02', name: 'Plumed Sallet', baseWeight: 2, poiseBonus: 14, impactBonus: 10, rangeVisionBonus: 0, isCrown: false, description: 'Widens weapon sweet-spot; dive-stoop control bonus.' },
  'H-03': { id: 'H-03', name: 'Visored Hood', baseWeight: 1, poiseBonus: 8, impactBonus: 4, rangeVisionBonus: 2, isCrown: false, description: 'Faster Focus generation; +2 world-map scouting vision.' },
  'H-04': { id: 'H-04', name: 'War-Crest Helm', baseWeight: 2.5, poiseBonus: 18, impactBonus: 15, rangeVisionBonus: 0, isCrown: false, description: '+Frontal Impact Force & elemental breath mitigation.' },
  'H-REG-01': { id: 'H-REG-01', name: 'Tiara', baseWeight: 0.5, poiseBonus: 5, impactBonus: 0, rangeVisionBonus: 0, isCrown: false, description: 'Marks Prince/Princess status & marriageability.' },
  'H-REG-02': { id: 'H-REG-02', name: 'Castle Crown', baseWeight: 1.5, poiseBonus: 20, impactBonus: 8, rangeVisionBonus: 1, isCrown: true, description: 'Grants Royal Status, linked Castle command & weekly taxes.' },
  'H-REG-03': { id: 'H-REG-03', name: 'Planar Artifact Crown', baseWeight: 2, poiseBonus: 35, impactBonus: 18, rangeVisionBonus: 2, isCrown: true, description: 'Commands Heaven or Hell Castle; empowers Holy/Hellfire abilities.' },
};

export const ARMOUR_CATALOG: Record<ArmourSlotId, { id: ArmourSlotId; name: string; baseWeight: number; poiseBonus: number; mitigationPct: number; fastGulp: boolean; description: string }> = {
  'A-01': { id: 'A-01', name: 'Full Plate', baseWeight: 5, poiseBonus: 35, mitigationPct: 0.28, fastGulp: false, description: 'Highest Poise & physical damage reduction; heavy weight.' },
  'A-02': { id: 'A-02', name: 'Scale Mail', baseWeight: 3, poiseBonus: 22, mitigationPct: 0.18, fastGulp: false, description: 'Balanced Poise & high elemental breath/hazard resistance.' },
  'A-03': { id: 'A-03', name: 'Flight Harness', baseWeight: 0.5, poiseBonus: 8, mitigationPct: 0.08, fastGulp: true, description: 'Near-zero weight; 0.5s fast Crouch-to-Eat & tighter turns.' },
  'A-04': { id: 'A-04', name: 'Runic Mantle', baseWeight: 1.5, poiseBonus: 12, mitigationPct: 0.15, fastGulp: false, description: 'Converts a portion of elemental/breath hits into Focus.' },
};

export const WEAPON_CATALOG: Record<WeaponSlotId, { id: WeaponSlotId; name: string; baseWeight: number; reachBonus: number; speedScaling: number; baseDamage: number; description: string }> = {
  'WP-01': { id: 'WP-01', name: 'Sky-Lance', baseWeight: 2.5, reachBonus: 24, speedScaling: 1.5, baseDamage: 28, description: 'Long frontal point; massive scaling with closing speed & dive stoop.' },
  'WP-02': { id: 'WP-02', name: 'Warbow', baseWeight: 1.5, reachBonus: 22, speedScaling: 1.0, baseDamage: 9, description: 'Auto-aiming mounted bow; looses light, arcing sand arrows susceptible to wind and gravity.' },
  'WP-03': { id: 'WP-03', name: 'Warhammer / Flail', baseWeight: 4, reachBonus: 12, speedScaling: 0.85, baseDamage: 36, description: 'Knight spins the hammer 360°, then launches it as an auto-targeting returning projectile at short-range enemies.' },
  'WP-04': { id: 'WP-04', name: 'Sword', baseWeight: 2, reachBonus: 16, speedScaling: 1.15, baseDamage: 26, description: 'Fast wide-arc slash above, ahead & below saddle; ideal for loops.' },
};

export const LEFT_HAND_CATALOG: Record<LeftHandFormId, { id: LeftHandFormId; name: string; baseWeight: number; focusCost: number; cooldownSec: number; secondaryIng: IngredientSlotId; description: string }> = {
  'LH-01': { id: 'LH-01', name: 'Shield', baseWeight: 2.5, focusCost: 25, cooldownSec: 3.5, secondaryIng: 'ING-02', description: '0.5s parry / 2s barrier; overrides enemy height/stoop advantage.' },
  'LH-02': { id: 'LH-02', name: 'Orb', baseWeight: 1, focusCost: 35, cooldownSec: 5.0, secondaryIng: 'ING-03', description: 'Summons 3 orbiting elemental satellites guarding during gulps.' },
  'LH-03': { id: 'LH-03', name: 'Staff', baseWeight: 2, focusCost: 45, cooldownSec: 6.0, secondaryIng: 'ING-01', description: 'Calls a vertical elemental column cutting across flight lanes.' },
  'LH-04': { id: 'LH-04', name: 'Javelin', baseWeight: 1.5, focusCost: 30, cooldownSec: 3.0, secondaryIng: 'ING-01', description: 'Fires a fast horizontal elemental bolt wrapping screen edges.' },
};

export const MATERIAL_CATALOG: Record<MaterialSlotId, { id: MaterialSlotId; name: string; weightMultiplier: number; powerMultiplier: number; ingotCost: number; description: string }> = {
  'MAT-01': { id: 'MAT-01', name: 'Bronze', weightMultiplier: 1.15, powerMultiplier: 1.0, ingotCost: 2, description: '1.15x Heavy weight, 1.0x baseline stats.' },
  'MAT-02': { id: 'MAT-02', name: 'Silver', weightMultiplier: 1.0, powerMultiplier: 1.15, ingotCost: 2, description: '1.00x Medium weight, 1.15x stats; bonus vs. Dark/Undead/Demon.' },
  'MAT-03': { id: 'MAT-03', name: 'Gold', weightMultiplier: 1.4, powerMultiplier: 1.3, ingotCost: 2, description: '1.40x Very Heavy weight, 1.30x Poise & Relic potency.' },
  'MAT-04': { id: 'MAT-04', name: 'Dragon Bone', weightMultiplier: 0.6, powerMultiplier: 1.35, ingotCost: 4, description: '0.60x Ultra-Light weight, 1.35x top-tier speed & Impact.' },
};

export const GEM_CATALOG: Record<GemSlotId, { id: GemSlotId; name: string; element: GemElement; colorLink: ColorSlotId; weight: 2; hex: string }> = {
  'GEM-01': { id: 'GEM-01', name: 'Fire Gem', element: 'Fire', colorLink: 'Y-C01', weight: 2, hex: '#E03E24' },
  'GEM-02': { id: 'GEM-02', name: 'Ice Gem', element: 'Frost', colorLink: 'Y-C02', weight: 2, hex: '#5EC8F2' },
  'GEM-03': { id: 'GEM-03', name: 'Lightning Gem', element: 'Lightning', colorLink: 'Y-C03', weight: 2, hex: '#FFE838' },
  'GEM-04': { id: 'GEM-04', name: 'Acid Gem', element: 'Venom', colorLink: 'Y-C04', weight: 2, hex: '#8EFF1A' },
  'GEM-05': { id: 'GEM-05', name: 'Holy Gem', element: 'Holy', colorLink: 'Y-R01', weight: 2, hex: '#F5C542' },
  'GEM-06': { id: 'GEM-06', name: 'Darkness Gem', element: 'Dark', colorLink: 'Y-R02', weight: 2, hex: '#5B3687' },
  'GEM-07': { id: 'GEM-07', name: 'Arcane Gem', element: 'Arcane', colorLink: 'Y-R03', weight: 2, hex: '#D946EF' },
  'GEM-08': { id: 'GEM-08', name: 'Ghost Gem', element: 'Ghost', colorLink: 'Y-R04', weight: 2, hex: '#47B8A6' },
};

export const INGREDIENT_CATALOG: Record<IngredientSlotId, { id: IngredientSlotId; name: string; weight: 2; baseBuy: number; baseSell: number }> = {
  'ING-01': { id: 'ING-01', name: 'Heartwood', weight: 2, baseBuy: 15, baseSell: 35 },
  'ING-02': { id: 'ING-02', name: 'Dragon Scale', weight: 2, baseBuy: 25, baseSell: 55 },
  'ING-03': { id: 'ING-03', name: 'Quicksilver', weight: 2, baseBuy: 30, baseSell: 70 },
  'ING-04': { id: 'ING-04', name: 'Wool / Hide', weight: 2, baseBuy: 12, baseSell: 30 },
};

export const METAL_CATALOG: Record<MetalResourceId, { id: MetalResourceId; name: string; weight: number; baseValue: number; hoardThreat: number }> = {
  'MET-01': { id: 'MET-01', name: 'Bronze Coins (10)', weight: 1, baseValue: 10, hoardThreat: 1 },
  'MET-02': { id: 'MET-02', name: 'Silver Coins (10)', weight: 1, baseValue: 50, hoardThreat: 3 },
  'MET-03': { id: 'MET-03', name: 'Gold Coins (10)', weight: 1, baseValue: 200, hoardThreat: 8 },
  'MET-04': { id: 'MET-04', name: 'Bronze Ingot', weight: 4, baseValue: 40, hoardThreat: 2 },
  'MET-05': { id: 'MET-05', name: 'Silver Ingot', weight: 5, baseValue: 180, hoardThreat: 6 },
  'MET-06': { id: 'MET-06', name: 'Gold Ingot', weight: 7, baseValue: 600, hoardThreat: 18 },
};

export const ENVIRONMENT_CATALOG: Record<EnvironmentId, {
  id: EnvironmentId;
  name: string;
  plane: 'Mortal' | 'Heaven' | 'Hell';
  skyTopHex: string;
  skyBottomHex: string;
  ledgeHex: string;
  hazardHex: string;
  hazardName: string;
  gravityMod: number;
  bossId: MonsterTypeId;
}> = {
  'ENV-01': {
    id: 'ENV-01',
    name: 'Volcanic Caldera',
    plane: 'Mortal',
    skyTopHex: '#1c100b',
    skyBottomHex: '#451a03',
    ledgeHex: '#292524',
    hazardHex: '#ea580c',
    hazardName: 'Rising Lava Pit (Thermal Updrafts)',
    gravityMod: 0.95,
    bossId: 'M-B01',
  },
  'ENV-02': {
    id: 'ENV-02',
    name: 'Alpine Glacier',
    plane: 'Mortal',
    skyTopHex: '#0c192c',
    skyBottomHex: '#1e3a5f',
    ledgeHex: '#bae6fd',
    hazardHex: '#0284c7',
    hazardName: 'Freezing Abyss (Slippery Ice Ledges)',
    gravityMod: 1.05,
    bossId: 'M-B02',
  },
  'ENV-03': {
    id: 'ENV-03',
    name: 'Storm Peaks',
    plane: 'Mortal',
    skyTopHex: '#171026',
    skyBottomHex: '#2e1f47',
    ledgeHex: '#64748b',
    hazardHex: '#eab308',
    hazardName: 'Storm-Cloud Chasm (Crosswind Gusts)',
    gravityMod: 0.92,
    bossId: 'M-B03',
  },
  'ENV-04': {
    id: 'ENV-04',
    name: 'Acid Canopy & Marsh',
    plane: 'Mortal',
    skyTopHex: '#071a12',
    skyBottomHex: '#133223',
    ledgeHex: '#4d3624',
    hazardHex: '#84cc16',
    hazardName: 'Bubbling Acid Bog (Corrodes Poise)',
    gravityMod: 1.0,
    bossId: 'M-B04',
  },
  'ENV-05': {
    id: 'ENV-05',
    name: 'Pastoral Heartland',
    plane: 'Mortal',
    skyTopHex: '#13243b',
    skyBottomHex: '#1e3f5a',
    ledgeHex: '#a8a29e',
    hazardHex: '#15803d',
    hazardName: 'Stone Battlements & Meadow Floor',
    gravityMod: 1.0,
    bossId: 'M-B05',
  },
  'ENV-06': {
    id: 'ENV-06',
    name: 'Dragon Graveyard',
    plane: 'Mortal',
    skyTopHex: '#090d11',
    skyBottomHex: '#112224',
    ledgeHex: '#d6d3d1',
    hazardHex: '#14b8a6',
    hazardName: 'Jagged Bone-Chasm & Spectral Fog',
    gravityMod: 1.0,
    bossId: 'M-B06',
  },
  'ENV-P01': {
    id: 'ENV-P01',
    name: 'Celestial Spire (Heaven)',
    plane: 'Heaven',
    skyTopHex: '#1e293b',
    skyBottomHex: '#422006',
    ledgeHex: '#fef9c3',
    hazardHex: '#facc15',
    hazardName: 'Radiant Cloud Sea (Lifts Flyers / Burns Dark)',
    gravityMod: 0.82,
    bossId: 'M-B07',
  },
  'ENV-P02': {
    id: 'ENV-P02',
    name: 'Brimstone Abyss (Hell)',
    plane: 'Hell',
    skyTopHex: '#180505',
    skyBottomHex: '#450a0a',
    ledgeHex: '#1c1917',
    hazardHex: '#dc2626',
    hazardName: 'Erupting Magma Pit & Heavy Crushing Gravity',
    gravityMod: 1.22,
    bossId: 'M-B08',
  },
};

export interface LairArchetypeSpec {
  id: LairArchetypeId;
  name: string;
  isCastle: boolean;
  allowsBreeding: boolean; // P5 Invariant: true ONLY for LAIR-01..04 and LAIR-06
  maxDragons: number; // P4 Invariant: 4 (2 for LAIR-M01)
  maxMonsters: number; // P13 Invariant: 4 in Lair, 6 in Castle, 2 in Mini-Lair
  maxEggs: number; // 2 (3 upgraded) in Lair, 0 in Castle
  maxSheep: number;
  maxHostages: number;
  maxRoyals: number;
  maxCrypt: number;
  hasForge: boolean;
  incubationBonus: number;
  weeklyTaxSilver: number;
}

export const LAIR_ARCHETYPE_CATALOG: Record<LairArchetypeId, LairArchetypeSpec> = {
  'LAIR-01': {
    id: 'LAIR-01',
    name: 'Highland Roost',
    isCastle: false,
    allowsBreeding: true,
    maxDragons: 4,
    maxMonsters: 4,
    maxEggs: 2,
    maxSheep: 6,
    maxHostages: 2,
    maxRoyals: 4,
    maxCrypt: 4,
    hasForge: true,
    incubationBonus: 1,
    weeklyTaxSilver: 0,
  },
  'LAIR-02': {
    id: 'LAIR-02',
    name: 'Forge Cavern',
    isCastle: false,
    allowsBreeding: true,
    maxDragons: 4,
    maxMonsters: 4,
    maxEggs: 2,
    maxSheep: 6,
    maxHostages: 2,
    maxRoyals: 4,
    maxCrypt: 4,
    hasForge: true,
    incubationBonus: 0,
    weeklyTaxSilver: 0,
  },
  'LAIR-03': {
    id: 'LAIR-03',
    name: 'Crypt Hollow',
    isCastle: false,
    allowsBreeding: true,
    maxDragons: 4,
    maxMonsters: 4,
    maxEggs: 2,
    maxSheep: 6,
    maxHostages: 2,
    maxRoyals: 4,
    maxCrypt: 8,
    hasForge: true,
    incubationBonus: 0,
    weeklyTaxSilver: 0,
  },
  'LAIR-04': {
    id: 'LAIR-04',
    name: 'Coastal Aerie',
    isCastle: false,
    allowsBreeding: true,
    maxDragons: 4,
    maxMonsters: 4,
    maxEggs: 2,
    maxSheep: 6,
    maxHostages: 2,
    maxRoyals: 4,
    maxCrypt: 4,
    hasForge: true,
    incubationBonus: 0,
    weeklyTaxSilver: 0,
  },
  'LAIR-05': {
    id: 'LAIR-05',
    name: 'Mortal Royal Castle',
    isCastle: true,
    allowsBreeding: false,
    maxDragons: 4,
    maxMonsters: 6,
    maxEggs: 0,
    maxSheep: 8,
    maxHostages: 6,
    maxRoyals: 6,
    maxCrypt: 6,
    hasForge: true,
    incubationBonus: 0,
    weeklyTaxSilver: 120,
  },
  'LAIR-06': {
    id: 'LAIR-06',
    name: 'Noble Breeding Lair',
    isCastle: false,
    allowsBreeding: true,
    maxDragons: 4,
    maxMonsters: 4,
    maxEggs: 3,
    maxSheep: 6,
    maxHostages: 2,
    maxRoyals: 4,
    maxCrypt: 4,
    hasForge: true,
    incubationBonus: 1,
    weeklyTaxSilver: 0,
  },
  'LAIR-07': {
    id: 'LAIR-07',
    name: 'Noble Realm Castle',
    isCastle: true,
    allowsBreeding: false,
    maxDragons: 4,
    maxMonsters: 6,
    maxEggs: 0,
    maxSheep: 8,
    maxHostages: 6,
    maxRoyals: 6,
    maxCrypt: 6,
    hasForge: true,
    incubationBonus: 0,
    weeklyTaxSilver: 220,
  },
  'LAIR-M01': {
    id: 'LAIR-M01',
    name: 'Mid-Sea Island Mini-Lair',
    isCastle: false,
    allowsBreeding: false,
    maxDragons: 2,
    maxMonsters: 2,
    maxEggs: 0,
    maxSheep: 0,
    maxHostages: 0,
    maxRoyals: 0,
    maxCrypt: 0,
    hasForge: false,
    incubationBonus: 0,
    weeklyTaxSilver: 0,
  },
  'LAIR-P01': {
    id: 'LAIR-P01',
    name: 'Kingdom of Heaven',
    isCastle: true,
    allowsBreeding: false,
    maxDragons: 4,
    maxMonsters: 6,
    maxEggs: 0,
    maxSheep: 8,
    maxHostages: 6,
    maxRoyals: 6,
    maxCrypt: 6,
    hasForge: true,
    incubationBonus: 0,
    weeklyTaxSilver: 350,
  },
  'LAIR-P02': {
    id: 'LAIR-P02',
    name: 'Kingdom of Hell',
    isCastle: true,
    allowsBreeding: false,
    maxDragons: 4,
    maxMonsters: 6,
    maxEggs: 0,
    maxSheep: 8,
    maxHostages: 6,
    maxRoyals: 6,
    maxCrypt: 6,
    hasForge: true,
    incubationBonus: 0,
    weeklyTaxSilver: 350,
  },
};

export const FACTION_TEMPLATES: Record<FactionId, { id: FactionId; name: string; color: string; bannerHex: string; homeEnv: EnvironmentId; knightName: string }> = {
  PLAYER: { id: 'PLAYER', name: 'Sovereign Vanguard', color: 'amber', bannerHex: '#f59e0b', homeEnv: 'ENV-05', knightName: 'Sir Aldric Storm-Lance' },
  'FAC-01': { id: 'FAC-01', name: 'Sun-Crown Order', color: 'yellow', bannerHex: '#facc15', homeEnv: 'ENV-05', knightName: 'Grand Marshal Aurelius' },
  'FAC-02': { id: 'FAC-02', name: 'Ember-Forge Barony', color: 'red', bannerHex: '#ef4444', homeEnv: 'ENV-01', knightName: 'Baron Vulkan Iron-Maw' },
  'FAC-03': { id: 'FAC-03', name: 'Gale-Talon Freeholders', color: 'sky', bannerHex: '#38bdf8', homeEnv: 'ENV-03', knightName: 'High Zephyr Lyra' },
  'FAC-04': { id: 'FAC-04', name: 'Frost-Fang Jarldom', color: 'blue', bannerHex: '#3b82f6', homeEnv: 'ENV-02', knightName: 'Jarl Skadi Rime-Claw' },
  'FAC-05': { id: 'FAC-05', name: 'Blight-Canopy Syndicate', color: 'emerald', bannerHex: '#10b981', homeEnv: 'ENV-04', knightName: 'Viceroy Malakor' },
  'FAC-06': { id: 'FAC-06', name: 'Bone-Throne Covenant', color: 'purple', bannerHex: '#a855f7', homeEnv: 'ENV-06', knightName: 'Arch-Lich Morvain' },
  'FAC-07': { id: 'FAC-07', name: 'Errant Banner', color: 'slate', bannerHex: '#94a3b8', homeEnv: 'ENV-05', knightName: 'Ser Garrett the Stray' },
  NEUTRAL: { id: 'NEUTRAL', name: 'Independent Realm', color: 'zinc', bannerHex: '#64748b', homeEnv: 'ENV-05', knightName: 'Castellan' },
};
