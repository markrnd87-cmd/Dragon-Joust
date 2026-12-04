/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon Joust — Egg-Stealing Nest POI & Flappy-Style Side-Scroll Escape Engine
 *
 * Implements the two-phase Egg-Stealing encounter (`POI-09`):
 * 1. Phase 1 (Dragon Nest & Mother Dragon): Biome-specific nest architecture with a physical
 *    Dragon Egg resting on a sculpted nest cradle, guarded by a Mother Dragon.
 * 2. Phase 2 (Flappy-Style Side-Scroll Escape): Triggered immediately when the player picks up
 *    the egg. The arena transforms into a right-to-left side-scrolling obstacle gauntlet whose
 *    length scales with the egg's rarity (`Common`, `Rare`, `Mythic`, `Planar`).
 *    - If the player defeats the Mother Dragon before picking up the egg, the escape run is unpursued.
 *    - If the player snatches the egg while the Mother Dragon is still alive, the enraged Mother
 *      chases the player through the scrolling obstacles, breathing elemental sand through the gaps!
 */

import { CellMat } from '../simulation/WorkbookSandMatrix';
import { BODY_CATALOG, COLOR_CATALOG } from './catalogs';
import { ArenaLedgeRect } from './resourceSprites';
import {
  BodySlotId,
  CargoItem,
  ColorSlotId,
  DragonEntity,
  EggItem,
  EggRarityTier,
  EnvironmentId,
  FactionId,
  HeadSlotId,
  PropulsionSlotId,
} from './types';

export interface EggRarityEscapeSpec {
  rarity: EggRarityTier;
  escapeLengthPx: number;
  escapeDistanceMeters: number;
  scrollSpeedPx: number;
  gateSpacingPx: number;
  gapHeightPx: number;
  incubationTurns: number;
  cargoWeight: number;
  motherLevel: number;
  bonusXp: number;
  badgeHex: string;
}

export const EGG_RARITY_ESCAPE_CONFIG: Record<EggRarityTier, EggRarityEscapeSpec> = {
  Common: {
    rarity: 'Common',
    escapeLengthPx: 1800,
    escapeDistanceMeters: 180,
    scrollSpeedPx: 185,
    gateSpacingPx: 430,
    gapHeightPx: 250,
    incubationTurns: 2,
    cargoWeight: 3,
    motherLevel: 3,
    bonusXp: 55,
    badgeHex: '#facc15',
  },
  Rare: {
    rarity: 'Rare',
    escapeLengthPx: 2800,
    escapeDistanceMeters: 280,
    scrollSpeedPx: 200,
    gateSpacingPx: 410,
    gapHeightPx: 236,
    incubationTurns: 3,
    cargoWeight: 3,
    motherLevel: 4,
    bonusXp: 90,
    badgeHex: '#38bdf8',
  },
  Mythic: {
    rarity: 'Mythic',
    escapeLengthPx: 4000,
    escapeDistanceMeters: 400,
    scrollSpeedPx: 215,
    gateSpacingPx: 395,
    gapHeightPx: 222,
    incubationTurns: 4,
    cargoWeight: 4,
    motherLevel: 6,
    bonusXp: 140,
    badgeHex: '#c084fc',
  },
  Planar: {
    rarity: 'Planar',
    escapeLengthPx: 5200,
    escapeDistanceMeters: 520,
    scrollSpeedPx: 228,
    gateSpacingPx: 380,
    gapHeightPx: 210,
    incubationTurns: 4,
    cargoWeight: 4,
    motherLevel: 7,
    bonusXp: 200,
    badgeHex: '#f43f5e',
  },
};

export type EscapeColumnStyle =
  | 'VOLCANIC_PIPES'
  | 'GLACIAL_ICICLES'
  | 'STORM_OBELISKS'
  | 'MANGROVE_TRUNKS'
  | 'KEEP_ARCHWAYS'
  | 'RIBCAGE_SPIRES'
  | 'CLOUD_COLONNADES'
  | 'BRIMSTONE_FANGS';

export interface BiomeEggLairSetup {
  environmentId: EnvironmentId;
  lairTitle: string;
  nestSubtitle: string;
  nestPedestalRect: ArenaLedgeRect;
  eggSpawnX: number;
  eggSpawnY: number;
  motherStartPos: { x: number; y: number };
  protectorLedges: ArenaLedgeRect[];
  nestRimMaterial: CellMat;
  nestBeddingMaterial: CellMat;
  escapeColumnStyle: EscapeColumnStyle;
  topColumnMaterial: CellMat;
  bottomColumnMaterial: CellMat;
  gapHazardMaterial: CellMat;
  columnPrimaryHex: string;
  columnHighlightHex: string;
  columnOutlineHex: string;
  preferredBody: BodySlotId;
  preferredPropulsion: PropulsionSlotId;
  preferredHead: HeadSlotId;
  motherColor: ColorSlotId;
  eggPoolByRarity: Record<EggRarityTier, ColorSlotId[]>;
}

/**
 * Distinct Dragon Nest setup & Flappy Escape obstacle profile for each of the 8 biomes.
 */
export const BIOME_EGG_LAIR_SETUPS: Record<EnvironmentId, BiomeEggLairSetup> = {
  'ENV-01': {
    environmentId: 'ENV-01',
    lairTitle: 'Caldera Magma-Bowl Brood-Nest',
    nestSubtitle: 'Obsidian crater pedestal surrounded by basalt vents & magma pipes',
    nestPedestalRect: { x: 760, y: 310, w: 220, h: 24 },
    eggSpawnX: 870,
    eggSpawnY: 286,
    motherStartPos: { x: 840, y: 210 },
    protectorLedges: [
      { x: 140, y: 420, w: 210, h: 22 },
      { x: 440, y: 230, w: 190, h: 22 },
      { x: 760, y: 310, w: 220, h: 24 },
      { x: 690, y: 470, w: 290, h: 22 },
    ],
    nestRimMaterial: CellMat.Obsidian,
    nestBeddingMaterial: CellMat.CinderAsh,
    escapeColumnStyle: 'VOLCANIC_PIPES',
    topColumnMaterial: CellMat.Basalt,
    bottomColumnMaterial: CellMat.Obsidian,
    gapHazardMaterial: CellMat.CinderAsh,
    columnPrimaryHex: '#44403c',
    columnHighlightHex: '#ea580c',
    columnOutlineHex: '#1c1917',
    preferredBody: 'X-C02',
    preferredPropulsion: 'W-W01',
    preferredHead: 'Z-01',
    motherColor: 'Y-C01',
    eggPoolByRarity: {
      Common: ['Y-C01', 'Y-C03'],
      Rare: ['Y-R02', 'Y-R03'],
      Mythic: ['Y-M03', 'Y-M04'],
      Planar: ['Y-P02'],
    },
  },
  'ENV-02': {
    environmentId: 'ENV-02',
    lairTitle: 'Glacial Rime-Grotto Eyrie',
    nestSubtitle: 'Frozen crystal shelf beneath razor icicle stalactites',
    nestPedestalRect: { x: 780, y: 270, w: 210, h: 24 },
    eggSpawnX: 885,
    eggSpawnY: 246,
    motherStartPos: { x: 830, y: 185 },
    protectorLedges: [
      { x: 130, y: 380, w: 200, h: 22 },
      { x: 430, y: 330, w: 210, h: 22 },
      { x: 780, y: 270, w: 210, h: 24 },
      { x: 520, y: 485, w: 240, h: 22 },
    ],
    nestRimMaterial: CellMat.RimeIce,
    nestBeddingMaterial: CellMat.Frost,
    escapeColumnStyle: 'GLACIAL_ICICLES',
    topColumnMaterial: CellMat.RimeIce,
    bottomColumnMaterial: CellMat.RimeIce,
    gapHazardMaterial: CellMat.Frost,
    columnPrimaryHex: '#0284c7',
    columnHighlightHex: '#bae6fd',
    columnOutlineHex: '#082f49',
    preferredBody: 'X-N04',
    preferredPropulsion: 'W-A04',
    preferredHead: 'Z-01',
    motherColor: 'Y-C02',
    eggPoolByRarity: {
      Common: ['Y-C02'],
      Rare: ['Y-R04', 'Y-R01'],
      Mythic: ['Y-M02', 'Y-M03'],
      Planar: ['Y-P01'],
    },
  },
  'ENV-03': {
    environmentId: 'ENV-03',
    lairTitle: 'Thunder-Spire Fulmination Roost',
    nestSubtitle: 'High magnetic sky-crag ringed by conducting storm obelisks',
    nestPedestalRect: { x: 740, y: 235, w: 230, h: 24 },
    eggSpawnX: 855,
    eggSpawnY: 211,
    motherStartPos: { x: 810, y: 150 },
    protectorLedges: [
      { x: 120, y: 450, w: 200, h: 22 },
      { x: 410, y: 340, w: 190, h: 22 },
      { x: 740, y: 235, w: 230, h: 24 },
      { x: 830, y: 440, w: 210, h: 22 },
    ],
    nestRimMaterial: CellMat.Basalt,
    nestBeddingMaterial: CellMat.Lightning,
    escapeColumnStyle: 'STORM_OBELISKS',
    topColumnMaterial: CellMat.CloudLedge,
    bottomColumnMaterial: CellMat.Basalt,
    gapHazardMaterial: CellMat.Lightning,
    columnPrimaryHex: '#475569',
    columnHighlightHex: '#facc15',
    columnOutlineHex: '#0f172a',
    preferredBody: 'X-C03',
    preferredPropulsion: 'W-W03',
    preferredHead: 'Z-02',
    motherColor: 'Y-C03',
    eggPoolByRarity: {
      Common: ['Y-C03', 'Y-C01'],
      Rare: ['Y-R03', 'Y-R01'],
      Mythic: ['Y-M04', 'Y-M02'],
      Planar: ['Y-P01'],
    },
  },
  'ENV-04': {
    environmentId: 'ENV-04',
    lairTitle: 'Blight-Canopy Hollow Mangrove Nest',
    nestSubtitle: 'Elevated heartwood bough suspended above bubbling acid mire',
    nestPedestalRect: { x: 770, y: 340, w: 230, h: 24 },
    eggSpawnX: 885,
    eggSpawnY: 316,
    motherStartPos: { x: 845, y: 240 },
    protectorLedges: [
      { x: 150, y: 300, w: 215, h: 22 },
      { x: 455, y: 420, w: 205, h: 22 },
      { x: 770, y: 340, w: 230, h: 24 },
      { x: 470, y: 205, w: 185, h: 22 },
    ],
    nestRimMaterial: CellMat.TimberBough,
    nestBeddingMaterial: CellMat.VenomAcid,
    escapeColumnStyle: 'MANGROVE_TRUNKS',
    topColumnMaterial: CellMat.TimberBough,
    bottomColumnMaterial: CellMat.TimberBough,
    gapHazardMaterial: CellMat.VenomAcid,
    columnPrimaryHex: '#3f2e1e',
    columnHighlightHex: '#4ade80',
    columnOutlineHex: '#14532d',
    preferredBody: 'X-N03',
    preferredPropulsion: 'W-A03',
    preferredHead: 'Z-04',
    motherColor: 'Y-C04',
    eggPoolByRarity: {
      Common: ['Y-C04'],
      Rare: ['Y-R02', 'Y-R04'],
      Mythic: ['Y-M04', 'Y-M03'],
      Planar: ['Y-P02'],
    },
  },
  'ENV-05': {
    environmentId: 'ENV-05',
    lairTitle: 'Sun-Keep Ruined Belfry Nest',
    nestSubtitle: 'Woven golden straw & timber crown atop an ancient watchtower',
    nestPedestalRect: { x: 750, y: 295, w: 225, h: 24 },
    eggSpawnX: 862,
    eggSpawnY: 271,
    motherStartPos: { x: 825, y: 195 },
    protectorLedges: [
      { x: 135, y: 430, w: 220, h: 22 },
      { x: 435, y: 350, w: 200, h: 22 },
      { x: 750, y: 295, w: 225, h: 24 },
      { x: 735, y: 475, w: 250, h: 22 },
    ],
    nestRimMaterial: CellMat.TimberBough,
    nestBeddingMaterial: CellMat.HolyLight,
    escapeColumnStyle: 'KEEP_ARCHWAYS',
    topColumnMaterial: CellMat.TimberBough,
    bottomColumnMaterial: CellMat.Basalt,
    gapHazardMaterial: CellMat.CinderAsh,
    columnPrimaryHex: '#78716c',
    columnHighlightHex: '#fbbf24',
    columnOutlineHex: '#292524',
    preferredBody: 'X-C02',
    preferredPropulsion: 'W-W02',
    preferredHead: 'Z-01',
    motherColor: 'Y-C01',
    eggPoolByRarity: {
      Common: ['Y-C01', 'Y-C03', 'Y-C02', 'Y-C04'],
      Rare: ['Y-R01', 'Y-R03'],
      Mythic: ['Y-M04', 'Y-M03'],
      Planar: ['Y-P01'],
    },
  },
  'ENV-06': {
    environmentId: 'ENV-06',
    lairTitle: 'Titan-Skull Ribcage Ossuary Nest',
    nestSubtitle: 'Fossilized elder dragon cranium cradling a spectral clutch',
    nestPedestalRect: { x: 765, y: 325, w: 225, h: 24 },
    eggSpawnX: 877,
    eggSpawnY: 301,
    motherStartPos: { x: 840, y: 220 },
    protectorLedges: [
      { x: 140, y: 355, w: 210, h: 22 },
      { x: 430, y: 255, w: 205, h: 22 },
      { x: 765, y: 325, w: 225, h: 24 },
      { x: 485, y: 465, w: 240, h: 22 },
    ],
    nestRimMaterial: CellMat.Obsidian,
    nestBeddingMaterial: CellMat.GhostMist,
    escapeColumnStyle: 'RIBCAGE_SPIRES',
    topColumnMaterial: CellMat.Basalt,
    bottomColumnMaterial: CellMat.Obsidian,
    gapHazardMaterial: CellMat.GhostMist,
    columnPrimaryHex: '#d6d3d1',
    columnHighlightHex: '#2dd4bf',
    columnOutlineHex: '#1c1917',
    preferredBody: 'X-C04',
    preferredPropulsion: 'W-W04',
    preferredHead: 'Z-04',
    motherColor: 'Y-M01',
    eggPoolByRarity: {
      Common: ['Y-C02', 'Y-C04'],
      Rare: ['Y-R04', 'Y-R02'],
      Mythic: ['Y-M02', 'Y-M01'],
      Planar: ['Y-P02'],
    },
  },
  'ENV-P01': {
    environmentId: 'ENV-P01',
    lairTitle: 'Empyrean Cloud-Chalice Sanctum',
    nestSubtitle: 'Alabaster halo altar suspended between golden sky-pillars',
    nestPedestalRect: { x: 755, y: 265, w: 230, h: 24 },
    eggSpawnX: 870,
    eggSpawnY: 241,
    motherStartPos: { x: 835, y: 175 },
    protectorLedges: [
      { x: 130, y: 400, w: 220, h: 22 },
      { x: 440, y: 330, w: 205, h: 22 },
      { x: 755, y: 265, w: 230, h: 24 },
      { x: 720, y: 455, w: 240, h: 22 },
    ],
    nestRimMaterial: CellMat.CloudLedge,
    nestBeddingMaterial: CellMat.HolyLight,
    escapeColumnStyle: 'CLOUD_COLONNADES',
    topColumnMaterial: CellMat.CloudLedge,
    bottomColumnMaterial: CellMat.CloudLedge,
    gapHazardMaterial: CellMat.HolyLight,
    columnPrimaryHex: '#fef08a',
    columnHighlightHex: '#ffffff',
    columnOutlineHex: '#a16207',
    preferredBody: 'X-N01',
    preferredPropulsion: 'W-P01',
    preferredHead: 'Z-02',
    motherColor: 'Y-P01',
    eggPoolByRarity: {
      Common: ['Y-C03'],
      Rare: ['Y-R01', 'Y-R03'],
      Mythic: ['Y-M02', 'Y-M03'],
      Planar: ['Y-P01'],
    },
  },
  'ENV-P02': {
    environmentId: 'ENV-P02',
    lairTitle: 'Brimstone Hell-Crucible Brood-Pit',
    nestSubtitle: 'Jagged obsidian sacrificial anvil over surging magma cataracts',
    nestPedestalRect: { x: 765, y: 305, w: 225, h: 24 },
    eggSpawnX: 877,
    eggSpawnY: 281,
    motherStartPos: { x: 840, y: 205 },
    protectorLedges: [
      { x: 145, y: 440, w: 215, h: 22 },
      { x: 450, y: 240, w: 195, h: 22 },
      { x: 765, y: 305, w: 225, h: 24 },
      { x: 695, y: 475, w: 275, h: 22 },
    ],
    nestRimMaterial: CellMat.Obsidian,
    nestBeddingMaterial: CellMat.Lava,
    escapeColumnStyle: 'BRIMSTONE_FANGS',
    topColumnMaterial: CellMat.Obsidian,
    bottomColumnMaterial: CellMat.Obsidian,
    gapHazardMaterial: CellMat.Fire,
    columnPrimaryHex: '#27272a',
    columnHighlightHex: '#e11d48',
    columnOutlineHex: '#09090b',
    preferredBody: 'X-C04',
    preferredPropulsion: 'W-P02',
    preferredHead: 'Z-03',
    motherColor: 'Y-P02',
    eggPoolByRarity: {
      Common: ['Y-C01'],
      Rare: ['Y-R02'],
      Mythic: ['Y-M03', 'Y-M04'],
      Planar: ['Y-P02'],
    },
  },
};

export interface BiomeEggPoiBundle {
  environmentId: EnvironmentId;
  rarity: EggRarityTier;
  escapeLengthPx: number;
  biomeSetup: BiomeEggLairSetup;
  motherDragon: DragonEntity;
  eggItem: EggItem;
  eggCargo: Extract<CargoItem, { kind: 'DRAGON_EGG' }>;
}

/**
 * Deterministically creates a complete Egg-Stealing Nest POI bundle for a given biome and seed:
 * - Defending Mother Dragon matched to the biome and rarity tier
 * - High-value 4-Axis Dragon Egg item ready for incubation in the Lair Hatchery
 * - Physical `DRAGON_EGG` pickup cargo item
 */
export function createBiomeEggPoiConfig(
  paramsOrEnvId:
    | {
        environmentId: EnvironmentId;
        seed: number;
        rarityOverride?: EggRarityTier;
        idSuffix?: string;
      }
    | EnvironmentId,
  idSuffixArg = '1',
  seedArg = 1,
  rarityOverrideArg?: EggRarityTier
): BiomeEggPoiBundle {
  const normalized =
    typeof paramsOrEnvId === 'string'
      ? {
          environmentId: paramsOrEnvId,
          idSuffix: idSuffixArg,
          seed: seedArg,
          rarityOverride: rarityOverrideArg,
        }
      : paramsOrEnvId;
  const { environmentId, seed, rarityOverride, idSuffix = '1' } = normalized;
  const setup = BIOME_EGG_LAIR_SETUPS[environmentId];

  // Determine rarity from biome plane or deterministic seed roll
  const defaultRarity: EggRarityTier =
    rarityOverride ??
    (environmentId === 'ENV-P01' || environmentId === 'ENV-P02'
      ? 'Planar'
      : environmentId === 'ENV-06'
      ? 'Mythic'
      : seed % 7 === 0
      ? 'Mythic'
      : seed % 3 === 0
      ? 'Rare'
      : 'Common');

  const raritySpec = EGG_RARITY_ESCAPE_CONFIG[defaultRarity];
  const colorChoices = setup.eggPoolByRarity[defaultRarity];
  const eggColor: ColorSlotId =
    colorChoices[Math.abs(seed) % colorChoices.length] ?? setup.motherColor;
  const colorSpec = COLOR_CATALOG[eggColor];

  const bodies: BodySlotId[] = [
    setup.preferredBody,
    'X-C02',
    'X-C03',
    'X-C04',
    'X-N01',
    'X-N02',
    'X-N03',
    'X-N04',
  ];
  const heads: HeadSlotId[] = [setup.preferredHead, 'Z-01', 'Z-02', 'Z-03', 'Z-04'];
  const propulsions: PropulsionSlotId[] = [
    setup.preferredPropulsion,
    'W-W01',
    'W-W02',
    'W-W03',
    'W-W04',
  ];

  const offspringBody = bodies[Math.abs(seed * 3) % bodies.length];
  const offspringHead = heads[Math.abs(seed * 5) % heads.length];
  const offspringPropulsion = propulsions[Math.abs(seed * 7) % propulsions.length];

  const motherLevel = raritySpec.motherLevel;
  const motherBodySpec = BODY_CATALOG[setup.preferredBody];
  const motherMaxHp = Math.round(
    motherBodySpec.baseHp * (1 + (motherLevel - 1) * 0.16)
  );
  const motherName = `Brood-Matriarch of ${setup.lairTitle.split(' ')[0]}`;

  const motherDragon: DragonEntity = {
    id: `DRG-MOTHER-${environmentId}-${idSuffix}`,
    name: motherName,
    factionId: 'NEUTRAL' as FactionId,
    level: motherLevel,
    xp: 0,
    hp: motherMaxHp,
    maxHp: motherMaxHp,
    body: setup.preferredBody,
    color: setup.motherColor,
    head: setup.preferredHead,
    propulsion: setup.preferredPropulsion,
    dormantColor: eggColor,
    dormantPropulsion: offspringPropulsion,
    stomachCargo: [],
    bondedRoyalId: null,
    breedingCooldownDays: 0,
    catalystGemDigested: null,
    catalystIngotDigested: false,
    hasFlownThisTurn: false,
  };

  const eggItem: EggItem = {
    id: `EGG-WILD-${environmentId}-${idSuffix}`,
    sireName: 'Wild Apex Sire',
    damName: motherName,
    turnsRemaining: raritySpec.incubationTurns,
    offspringTemplate: {
      name: `${colorSpec.name} ${BODY_CATALOG[offspringBody].name} Hatchling`,
      factionId: 'PLAYER',
      body: offspringBody,
      color: eggColor,
      secondaryColor: eggColor === 'Y-M04' ? 'Y-C01' : undefined,
      head: offspringHead,
      propulsion: offspringPropulsion,
      dormantColor: setup.motherColor,
      dormantPropulsion: setup.preferredPropulsion,
    },
  };

  const eggCargo: Extract<CargoItem, { kind: 'DRAGON_EGG' }> = {
    id: `CARGO-${eggItem.id}`,
    kind: 'DRAGON_EGG',
    egg: eggItem,
    rarity: defaultRarity,
    environmentId,
    escapeLengthPx: raritySpec.escapeLengthPx,
    name: `${defaultRarity} ${colorSpec.name} Dragon Egg`,
    weight: raritySpec.cargoWeight,
  };

  return {
    environmentId,
    rarity: defaultRarity,
    escapeLengthPx: raritySpec.escapeLengthPx,
    biomeSetup: setup,
    motherDragon,
    eggItem,
    eggCargo,
  };
}

// ============================================================================
// FLAPPY-STYLE SIDE-SCROLL ESCAPE ENGINE (PURE STATE MACHINE)
// ============================================================================

export interface EggEscapeGate {
  id: string;
  index: number;
  x: number;
  width: number;
  gapCenterY: number;
  gapHeight: number;
  topMat: CellMat;
  bottomMat: CellMat;
  style: EscapeColumnStyle;
  passed: boolean;
}

export interface EggEscapeState {
  phase: 'NEST' | 'ESCAPING' | 'ESCAPED';
  environmentId: EnvironmentId;
  rarity: EggRarityTier;
  distanceScrolledPx: number;
  targetDistancePx: number;
  scrollSpeedPx: number;
  motherChasing: boolean;
  motherPursuitLagPx: number;
  hitCooldown: number;
  gatesCleared: number;
  totalGates: number;
  obstacles: EggEscapeGate[];
}

/**
 * Initializes the Egg-Stealing encounter in Phase 1 (`'NEST'`).
 */
export function createEggEscapeState(params: {
  environmentId: EnvironmentId;
  rarity: EggRarityTier;
  targetDistancePx?: number;
}): EggEscapeState {
  const { environmentId, rarity } = params;
  const spec = EGG_RARITY_ESCAPE_CONFIG[rarity];
  const targetDistancePx = params.targetDistancePx ?? spec.escapeLengthPx;

  return {
    phase: 'NEST',
    environmentId,
    rarity,
    distanceScrolledPx: 0,
    targetDistancePx,
    scrollSpeedPx: spec.scrollSpeedPx,
    motherChasing: false,
    motherPursuitLagPx: 265,
    hitCooldown: 0,
    gatesCleared: 0,
    totalGates: 0,
    obstacles: [],
  };
}

/**
 * Deterministically builds the sequence of Flappy-style vertical obstacle gates
 * for the escape gauntlet when the player snatches the Dragon Egg.
 */
export function generateEscapeObstacleGates(params: {
  environmentId: EnvironmentId;
  rarity: EggRarityTier;
  targetDistancePx: number;
  arenaW: number;
  arenaH: number;
  seed?: number;
}): EggEscapeGate[] {
  const {
    environmentId,
    rarity,
    targetDistancePx,
    arenaW,
    arenaH,
    seed = 1337,
  } = params;
  const spec = EGG_RARITY_ESCAPE_CONFIG[rarity];
  const setup = BIOME_EGG_LAIR_SETUPS[environmentId];
  const gates: EggEscapeGate[] = [];

  // Give a clean runway before the first gate arrives so the player can stabilize altitude
  const firstGateX = Math.round(arenaW * 1.04);
  const usableDistance = Math.max(600, targetDistancePx - 420);
  const gateCount = Math.max(3, Math.floor(usableDistance / spec.gateSpacingPx));

  const minCenterY = Math.min(185, Math.round(arenaH * 0.34));
  const maxCenterY = Math.max(minCenterY + 60, arenaH - 185);
  const centerSpan = maxCenterY - minCenterY;
  let prevCenterY = Math.round((minCenterY + maxCenterY) * 0.5);

  for (let i = 0; i < gateCount; i++) {
    // Deterministic oscillating vertical gap centers with clamped max step delta so every jump is fair
    const waveA = Math.sin((i + 1) * 1.25 + seed * 0.17) * 0.5 + 0.5;
    const waveB = ((i * 7 + Math.abs(seed)) % 5) / 4;
    const blend = waveA * 0.68 + waveB * 0.32;
    const rawTargetY = i === 0
      ? Math.round((minCenterY + maxCenterY) * 0.5)
      : Math.round(minCenterY + blend * centerSpan);
    const maxStepDelta = 128;
    const clampedY = Math.max(
      minCenterY,
      Math.min(
        maxCenterY,
        prevCenterY + Math.max(-maxStepDelta, Math.min(maxStepDelta, rawTargetY - prevCenterY))
      )
    );
    prevCenterY = clampedY;

    gates.push({
      id: `GATE-${environmentId}-${i}`,
      index: i,
      x: firstGateX + i * spec.gateSpacingPx,
      width: 62,
      gapCenterY: clampedY,
      gapHeight: spec.gapHeightPx,
      topMat: setup.topColumnMaterial,
      bottomMat: setup.bottomColumnMaterial,
      style: setup.escapeColumnStyle,
      passed: false,
    });
  }

  return gates;
}

/**
 * Transitions the Egg-Stealing encounter from Phase 1 (`'NEST'`) into Phase 2 (`'ESCAPING'`)
 * as soon as the player picks up the Dragon Egg.
 */
export function triggerEggSnatchEscape(
  state: EggEscapeState,
  params: {
    motherAlive: boolean;
    arenaW: number;
    arenaH: number;
    seed?: number;
  }
): EggEscapeState {
  if (state.phase !== 'NEST') return state;
  const obstacles = generateEscapeObstacleGates({
    environmentId: state.environmentId,
    rarity: state.rarity,
    targetDistancePx: state.targetDistancePx,
    arenaW: params.arenaW,
    arenaH: params.arenaH,
    seed: params.seed,
  });

  return {
    ...state,
    phase: 'ESCAPING',
    distanceScrolledPx: 0,
    motherChasing: params.motherAlive,
    motherPursuitLagPx: 265,
    hitCooldown: 1.0,
    gatesCleared: 0,
    totalGates: obstacles.length,
    obstacles,
  };
}

export interface EggEscapeStepResult {
  deltaScrollPx: number;
  hitObstacle: boolean;
  hitGateIndex: number;
  damage: number;
  bounceVx: number;
  bounceVy: number;
  justClearedGate: boolean;
  justEscaped: boolean;
  progressRatio: number;
  remainingMeters: number;
  motherTargetX: number;
  motherTargetY: number;
  motherShouldFireBreath: boolean;
  motherShouldLunge: boolean;
}

/**
 * Steps the Flappy-style side-scroll escape gauntlet by `dt` seconds:
 * - Scrolls obstacle columns from right to left
 * - Checks collision between the player dragon and top/bottom obstacle pillars
 * - Computes chasing Mother Dragon pursuit coordinates & breath cadence when `motherChasing` is true
 * - Completes the escape (`phase = 'ESCAPED'`) once `distanceScrolledPx >= targetDistancePx`
 */
export function stepEggEscapeScroll(
  state: EggEscapeState,
  params: {
    dt: number;
    playerX: number;
    playerY: number;
    playerRadius?: number;
    arenaH: number;
    motherAlive: boolean;
    scrollSpeedMultiplier?: number;
  }
): EggEscapeStepResult {
  const {
    dt,
    playerX,
    playerY,
    playerRadius = 22,
    arenaH,
    motherAlive,
    scrollSpeedMultiplier = 1.0,
  } = params;

  const floorY = arenaH - 42;
  state.hitCooldown = Math.max(0, state.hitCooldown - dt);
  if (!motherAlive) {
    state.motherChasing = false;
  }

  let hitObstacle = false;
  let hitGateIndex = -1;
  let damage = 0;
  let bounceVx = 0;
  let bounceVy = 0;
  let justClearedGate = false;
  let justEscaped = false;

  if (state.phase !== 'ESCAPING') {
    const ratio =
      state.targetDistancePx > 0
        ? Math.min(1, state.distanceScrolledPx / state.targetDistancePx)
        : 0;
    return {
      deltaScrollPx: 0,
      hitObstacle: false,
      hitGateIndex: -1,
      damage: 0,
      bounceVx: 0,
      bounceVy: 0,
      justClearedGate: false,
      justEscaped: false,
      progressRatio: ratio,
      remainingMeters: Math.max(
        0,
        Math.ceil((state.targetDistancePx - state.distanceScrolledPx) / 10)
      ),
      motherTargetX: 160,
      motherTargetY: playerY,
      motherShouldFireBreath: false,
      motherShouldLunge: false,
    };
  }

  // Advance scroll distance (modulated smoothly by player forward/back airspeed input)
  const clampedMult = Math.max(0.75, Math.min(1.45, scrollSpeedMultiplier));
  const deltaScroll = state.scrollSpeedPx * clampedMult * dt;
  state.distanceScrolledPx = Math.min(
    state.targetDistancePx,
    state.distanceScrolledPx + deltaScroll
  );

  // Recover pursuit lag steadily when player flies cleanly without hitting pillars
  state.motherPursuitLagPx = Math.min(295, state.motherPursuitLagPx + 20 * dt);

  let nextUpcomingGate: EggEscapeGate | null = null;

  for (let i = 0; i < state.obstacles.length; i++) {
    const gate = state.obstacles[i];
    gate.x -= deltaScroll;

    const halfW = gate.width * 0.5;
    if (!gate.passed && gate.x + halfW < playerX - playerRadius) {
      gate.passed = true;
      state.gatesCleared++;
      justClearedGate = true;
    }

    if (!nextUpcomingGate && gate.x + halfW >= playerX - 20) {
      nextUpcomingGate = gate;
    }

    // Check Flappy-style top/bottom column collision (with forgiving inset so wingtip grazes don't punish unfairly)
    const gapTop = gate.gapCenterY - gate.gapHeight * 0.5;
    const gapBottom = gate.gapCenterY + gate.gapHeight * 0.5;

    const overlapsX =
      playerX + playerRadius > gate.x - halfW + 8 &&
      playerX - playerRadius < gate.x + halfW - 8;

    if (overlapsX && state.hitCooldown <= 0) {
      const hitTop = playerY - playerRadius < gapTop - 4;
      const hitBottom =
        playerY + playerRadius > gapBottom + 4 && playerY < floorY + 10;

      if (hitTop || hitBottom) {
        hitObstacle = true;
        hitGateIndex = gate.index;
        damage =
          state.rarity === 'Planar'
            ? 9
            : state.rarity === 'Mythic'
            ? 8
            : state.rarity === 'Rare'
            ? 6
            : 5;
        bounceVx = -55;
        // Gently nudge player back toward the safe center of the gate gap
        bounceVy = hitTop ? 135 : -160;
        state.hitCooldown = 1.25;
        // Hitting an obstacle lets the chasing Mother Dragon surge closer
        state.motherPursuitLagPx = Math.max(145, state.motherPursuitLagPx - 32);
      }
    }
  }

  // Compute chasing Mother Dragon pursuit behavior
  const motherTargetX = Math.max(76, playerX - state.motherPursuitLagPx);
  const desiredGapY = nextUpcomingGate
    ? nextUpcomingGate.gapCenterY * 0.72 + playerY * 0.28
    : playerY;
  const motherTargetY = Math.max(95, Math.min(floorY - 54, desiredGapY));
  const motherShouldLunge =
    state.motherChasing && state.motherPursuitLagPx <= 165;
  const motherShouldFireBreath =
    state.motherChasing && Math.abs(motherTargetY - playerY) < 85;

  if (state.distanceScrolledPx >= state.targetDistancePx) {
    state.phase = 'ESCAPED';
    justEscaped = true;
  }

  const progressRatio =
    state.targetDistancePx > 0
      ? Math.min(1, state.distanceScrolledPx / state.targetDistancePx)
      : 1;
  const remainingMeters = Math.max(
    0,
    Math.ceil((state.targetDistancePx - state.distanceScrolledPx) / 10)
  );

  return {
    deltaScrollPx: deltaScroll,
    hitObstacle,
    hitGateIndex,
    damage,
    bounceVx,
    bounceVy,
    justClearedGate,
    justEscaped,
    progressRatio,
    remainingMeters,
    motherTargetX,
    motherTargetY,
    motherShouldFireBreath,
    motherShouldLunge,
  };
}
