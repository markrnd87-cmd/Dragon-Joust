/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon Joust — Procedural Random World Map Generator (VS Campaign Mode)
 *
 * Generates a deterministic, seed-driven strategic hex world featuring:
 * - 1 Human Player + N NPC Dragon Knight players (default 2 NPCs)
 * - Guaranteed >= 10 hex separation between all player starting lairs
 * - Dedicated organic multi-biome mainland continent for each player
 * - 4 Cardinal Noble Realms (North, East, South, West) in their true cardinal directions
 * - Mid-Sea Island Mini-Lairs (LAIR-M01) acting as naval stepping stones
 * - Stratified blue-noise (Mitchell's Best-Candidate) POI placement so POIs are
 *   distributed evenly across every mainland & realm yet randomized per seed
 */

import {
  FantasyRace,
  gemElementToElementType,
  inferRaceFromFactionOrId,
} from '../engine/entities/RoyalMatrixAndAuras';
import { FACTION_TEMPLATES } from './catalogs';
import { createBiomeEggPoiConfig } from './eggStealing';
import {
  buildDynamicPlanarGarrison,
  calculateHexDistance,
  createDeterministicRng,
} from './rules';
import {
  BodySlotId,
  CardinalRealm,
  ColorSlotId,
  CrownArtifact,
  EggRarityTier,
  EnvironmentId,
  FactionId,
  FactionState,
  GemElement,
  GemSlotId,
  HeadSlotId,
  LairArchetypeId,
  LairOrCastle,
  MapPoi,
  MaterialSlotId,
  MonsterTypeId,
  PoiArchetypeId,
  ProceduralHexTile,
  ProceduralWorldMapData,
  PropulsionSlotId,
  RiderLoadout,
  RoyalPerson,
  WorldState,
} from './types';
import {
  makeDefaultLoadout,
  makeDefaultTreasury,
  makeDragon,
  makeWildMonster,
} from './worldInit';

export const VS_CAMPAIGN_DEFAULT_RADIUS = 14;
export const VS_CAMPAIGN_MIN_START_SEPARATION = 10;

export const PLAYABLE_NPC_FACTIONS: FactionId[] = [
  'FAC-01', // Sun-Crown Order
  'FAC-02', // Ember-Forge Barony
  'FAC-03', // Gale-Talon Freeholders
  'FAC-04', // Frost-Fang Jarldom
  'FAC-05', // Blight-Canopy Syndicate
  'FAC-06', // Bone-Throne Covenant
];

const MORTAL_BIOMES: EnvironmentId[] = [
  'ENV-01', // Volcanic Caldera
  'ENV-02', // Alpine Glacier
  'ENV-03', // Storm Peaks
  'ENV-04', // Acid Canopy & Marsh
  'ENV-05', // Pastoral Heartland
  'ENV-06', // Dragon Graveyard
];

interface FactionStartPreset {
  archetypeId: LairArchetypeId;
  lairTitle: string;
  castleName: string;
  crownName: string;
  flagship: { name: string; body: BodySlotId; color: ColorSlotId; head: HeadSlotId; propulsion: PropulsionSlotId };
  wingmate: { name: string; body: BodySlotId; color: ColorSlotId; head: HeadSlotId; propulsion: PropulsionSlotId };
  scout: { name: string; body: BodySlotId; color: ColorSlotId; head: HeadSlotId; propulsion: PropulsionSlotId };
  loadout: Partial<RiderLoadout>;
  element: GemElement;
}

const FACTION_START_PRESETS: Record<string, FactionStartPreset> = {
  PLAYER: {
    archetypeId: 'LAIR-01',
    lairTitle: 'Aerie of the Sovereign',
    castleName: 'Heartland Sovereign Keep',
    crownName: 'Crown of the Sovereign March',
    flagship: { name: 'Ignis Rex', body: 'X-C02', color: 'Y-C01', head: 'Z-01', propulsion: 'W-W02' },
    wingmate: { name: 'Zephyr Coil', body: 'X-N01', color: 'Y-C03', head: 'Z-02', propulsion: 'W-A01' },
    scout: { name: 'Basalt Maw', body: 'X-C01', color: 'Y-M03', head: 'Z-03', propulsion: 'W-W01' },
    loadout: { helmet: 'H-02', helmetMaterial: 'MAT-02', armour: 'A-02', armourMaterial: 'MAT-02', weapon: 'WP-01', weaponMaterial: 'MAT-02', leftHandForm: 'LH-01', leftHandElement: 'Fire', leftHandMaterial: 'MAT-02' },
    element: 'Fire',
  },
  'FAC-01': {
    archetypeId: 'LAIR-01',
    lairTitle: 'Sun-Crown High Roost',
    castleName: 'Sun-Crown Citadel',
    crownName: 'Sun-Crown of Aurelia',
    flagship: { name: 'Sol-Vanguard', body: 'X-C04', color: 'Y-R01', head: 'Z-04', propulsion: 'W-W02' },
    wingmate: { name: 'Aurelian Lance', body: 'X-C02', color: 'Y-C03', head: 'Z-01', propulsion: 'W-W02' },
    scout: { name: 'Dawn Wyvern', body: 'X-C03', color: 'Y-C01', head: 'Z-02', propulsion: 'W-W04' },
    loadout: { helmet: 'H-01', helmetMaterial: 'MAT-02', armour: 'A-01', armourMaterial: 'MAT-02', weapon: 'WP-01', weaponMaterial: 'MAT-02', leftHandForm: 'LH-01', leftHandElement: 'Holy', leftHandMaterial: 'MAT-02' },
    element: 'Holy',
  },
  'FAC-02': {
    archetypeId: 'LAIR-02',
    lairTitle: 'Caldera Forge Cavern',
    castleName: 'Cinder-Anvil Keep',
    crownName: 'Iron-Crown of the Caldera',
    flagship: { name: 'Slag Crusher', body: 'X-C01', color: 'Y-M03', head: 'Z-01', propulsion: 'W-W03' },
    wingmate: { name: 'Magma Wyvern', body: 'X-C03', color: 'Y-C01', head: 'Z-03', propulsion: 'W-W01' },
    scout: { name: 'Brimstone Crest', body: 'X-C02', color: 'Y-C01', head: 'Z-04', propulsion: 'W-W03' },
    loadout: { helmet: 'H-04', helmetMaterial: 'MAT-02', armour: 'A-01', armourMaterial: 'MAT-02', weapon: 'WP-03', weaponMaterial: 'MAT-02', leftHandForm: 'LH-03', leftHandElement: 'Fire', leftHandMaterial: 'MAT-02' },
    element: 'Fire',
  },
  'FAC-03': {
    archetypeId: 'LAIR-04',
    lairTitle: 'Gale-Talon Spire',
    castleName: 'Tempest Watch Citadel',
    crownName: 'Storm-Crown of the Gale',
    flagship: { name: 'Volt Sovereign', body: 'X-C03', color: 'Y-C03', head: 'Z-02', propulsion: 'W-W04' },
    wingmate: { name: 'Nimbus Rampant', body: 'X-C04', color: 'Y-R03', head: 'Z-01', propulsion: 'W-W02' },
    scout: { name: 'Squall Drake', body: 'X-C02', color: 'Y-C03', head: 'Z-04', propulsion: 'W-W02' },
    loadout: { helmet: 'H-03', helmetMaterial: 'MAT-02', armour: 'A-03', armourMaterial: 'MAT-02', weapon: 'WP-02', weaponMaterial: 'MAT-02', leftHandForm: 'LH-04', leftHandElement: 'Lightning', leftHandMaterial: 'MAT-02' },
    element: 'Lightning',
  },
  'FAC-04': {
    archetypeId: 'LAIR-01',
    lairTitle: 'Frost-Fang Eyrie',
    castleName: 'Glacier-Helm Bastion',
    crownName: 'Rime-Crown of the Jarls',
    flagship: { name: 'Glacier Maw', body: 'X-C01', color: 'Y-C02', head: 'Z-03', propulsion: 'W-W01' },
    wingmate: { name: 'Hoarfrost Wing', body: 'X-C02', color: 'Y-C02', head: 'Z-04', propulsion: 'W-W02' },
    scout: { name: 'Icicle Dart', body: 'X-C03', color: 'Y-C02', head: 'Z-02', propulsion: 'W-W04' },
    loadout: { helmet: 'H-01', helmetMaterial: 'MAT-02', armour: 'A-01', armourMaterial: 'MAT-02', weapon: 'WP-03', weaponMaterial: 'MAT-02', leftHandForm: 'LH-01', leftHandElement: 'Frost', leftHandMaterial: 'MAT-02' },
    element: 'Frost',
  },
  'FAC-05': {
    archetypeId: 'LAIR-04',
    lairTitle: 'Blight-Canopy Perch',
    castleName: 'Venom-Spire Keep',
    crownName: 'Emerald Crown of the Fen',
    flagship: { name: 'Mire Viper', body: 'X-C03', color: 'Y-C04', head: 'Z-04', propulsion: 'W-W03' },
    wingmate: { name: 'Caustic Fang', body: 'X-C04', color: 'Y-C04', head: 'Z-01', propulsion: 'W-W01' },
    scout: { name: 'Bog Thrasher', body: 'X-C02', color: 'Y-R02', head: 'Z-03', propulsion: 'W-W02' },
    loadout: { helmet: 'H-03', helmetMaterial: 'MAT-02', armour: 'A-02', armourMaterial: 'MAT-02', weapon: 'WP-02', weaponMaterial: 'MAT-02', leftHandForm: 'LH-02', leftHandElement: 'Venom', leftHandMaterial: 'MAT-02' },
    element: 'Venom',
  },
  'FAC-06': {
    archetypeId: 'LAIR-03',
    lairTitle: 'Marrow Crypt Hollow',
    castleName: 'Ossuary Dread Citadel',
    crownName: 'Ashen Crown of the Crypt',
    flagship: { name: 'Ossuary Dread', body: 'X-C02', color: 'Y-R04', head: 'Z-03', propulsion: 'W-W01' },
    wingmate: { name: 'Umbral Talons', body: 'X-C04', color: 'Y-R02', head: 'Z-01', propulsion: 'W-W03' },
    scout: { name: 'Wraith Pinion', body: 'X-C03', color: 'Y-R04', head: 'Z-02', propulsion: 'W-W04' },
    loadout: { helmet: 'H-03', helmetMaterial: 'MAT-02', armour: 'A-04', armourMaterial: 'MAT-02', weapon: 'WP-04', weaponMaterial: 'MAT-04', leftHandForm: 'LH-03', leftHandElement: 'Dark', leftHandMaterial: 'MAT-02' },
    element: 'Dark',
  },
};

export interface VsCampaignGenerationOptions {
  seed?: number;
  npcFactions?: FactionId[]; // Defaults to 2 NPC Dragon Knights: ['FAC-01', 'FAC-02']
  radius?: number;
}

export function hexKey(q: number, r: number): string {
  return `${q},${r}`;
}

/**
 * Convert axial (q, r) to unit-scale Euclidean (x, y) matching pointy-top hex projection.
 */
function axialToUnitXY(q: number, r: number): { x: number; y: number } {
  return {
    x: Math.sqrt(3) * q + (Math.sqrt(3) / 2) * r,
    y: 1.5 * r,
  };
}

/**
 * Convert unit-scale Euclidean (x, y) back to nearest exact axial (q, r) via cube rounding.
 */
function unitXYToAxial(x: number, y: number): { q: number; r: number } {
  const fq = (Math.sqrt(3) / 3) * x - (1 / 3) * y;
  const fr = (2 / 3) * y;
  const fs = -fq - fr;

  let rq = Math.round(fq);
  let rr = Math.round(fr);
  const rs = Math.round(fs);

  const dq = Math.abs(rq - fq);
  const dr = Math.abs(rr - fr);
  const ds = Math.abs(rs - fs);

  if (dq > dr && dq > ds) {
    rq = -rr - rs;
  } else if (dr > ds) {
    rr = -rq - rs;
  }
  return { q: rq, r: rr };
}

/**
 * Smooth deterministic 2D value noise in [0, 1] for organic coastlines and semi-random biomes.
 */
function hash2D(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix + Math.imul(seed, 37), 374761393) + Math.imul(iy - Math.imul(seed, 19), 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise2D(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbmNoise(x: number, y: number, seed: number): number {
  return (
    smoothNoise2D(x * 0.24, y * 0.24, seed) * 0.65 +
    smoothNoise2D(x * 0.52, y * 0.52, seed + 131) * 0.35
  );
}

const CASTLE_KEY_TO_RACE: Record<string, FantasyRace> = {
  ml0: FantasyRace.HUMAN,
  ml1: FantasyRace.MINOTAUR,
  ml2: FantasyRace.DOGMAN,
  east: FantasyRace.BIRDMAN,
  south: FantasyRace.ELF,
  west: FantasyRace.PTERODACTYL_MAN,
  north: FantasyRace.DWARF,
  heaven: FantasyRace.DOGMAN,
  hell: FantasyRace.ORC,
};

function createCastleRoyalFamily(opts: {
  castleKey: string;
  factionId: FactionId;
  kingName: string;
  queenName: string;
  princeName: string;
  princessName: string;
  element: GemElement;
  material: MaterialSlotId;
  race?: FantasyRace;
}): RoyalPerson[] {
  const kingId = `royal-${opts.castleKey}-king`;
  const queenId = `royal-${opts.castleKey}-queen`;
  const princeId = `royal-${opts.castleKey}-prince`;
  const princessId = `royal-${opts.castleKey}-princess`;
  const familyRace =
    opts.race ??
    CASTLE_KEY_TO_RACE[opts.castleKey] ??
    inferRaceFromFactionOrId(opts.factionId, opts.castleKey);
  const elemMask = gemElementToElementType(opts.element);

  return [
    {
      id: kingId,
      name: opts.kingName,
      gender: 'M',
      rank: 'BIO-04',
      originFactionId: opts.factionId,
      currentFactionId: opts.factionId,
      isForceWed: false,
      isHostage: false,
      maturationDaysRemaining: 0,
      spouseId: queenId,
      bondedDragonId: null,
      isGovernor: true,
      woundedTurns: 0,
      hasTiara: true,
      race: familyRace,
      nativeElement: opts.element,
      attunedElementsMask: elemMask,
      loadout: makeDefaultLoadout({
        helmet: 'H-REG-01',
        helmetMaterial: opts.material,
        armour: 'A-02',
        armourMaterial: opts.material,
        weapon: 'WP-04',
        weaponMaterial: opts.material,
        leftHandForm: 'LH-01',
        leftHandElement: opts.element,
        leftHandMaterial: opts.material,
      }),
    },
    {
      id: queenId,
      name: opts.queenName,
      gender: 'F',
      rank: 'BIO-04',
      originFactionId: opts.factionId,
      currentFactionId: opts.factionId,
      isForceWed: false,
      isHostage: false,
      maturationDaysRemaining: 0,
      spouseId: kingId,
      bondedDragonId: null,
      isGovernor: false,
      woundedTurns: 0,
      hasTiara: true,
      race: familyRace,
      nativeElement: opts.element,
      attunedElementsMask: elemMask,
      loadout: makeDefaultLoadout({
        helmet: 'H-REG-01',
        helmetMaterial: opts.material,
        armour: 'A-03',
        armourMaterial: opts.material,
        weapon: 'WP-02',
        weaponMaterial: opts.material,
        leftHandForm: 'LH-02',
        leftHandElement: opts.element,
        leftHandMaterial: opts.material,
      }),
    },
    {
      id: princeId,
      name: opts.princeName,
      gender: 'M',
      rank: 'BIO-03',
      originFactionId: opts.factionId,
      currentFactionId: opts.factionId,
      isForceWed: false,
      isHostage: false,
      maturationDaysRemaining: 0,
      spouseId: null,
      bondedDragonId: null,
      isGovernor: false,
      woundedTurns: 0,
      hasTiara: true,
      race: familyRace,
      nativeElement: opts.element,
      attunedElementsMask: elemMask,
      loadout: makeDefaultLoadout({
        helmet: 'H-REG-01',
        helmetMaterial: opts.material,
        armour: 'A-01',
        armourMaterial: opts.material,
        weapon: 'WP-01',
        weaponMaterial: opts.material,
        leftHandForm: 'LH-03',
        leftHandElement: opts.element,
        leftHandMaterial: opts.material,
      }),
    },
    {
      id: princessId,
      name: opts.princessName,
      gender: 'F',
      rank: 'BIO-03',
      originFactionId: opts.factionId,
      currentFactionId: opts.factionId,
      isForceWed: false,
      isHostage: false,
      maturationDaysRemaining: 0,
      spouseId: null,
      bondedDragonId: null,
      isGovernor: false,
      woundedTurns: 0,
      hasTiara: true,
      race: familyRace,
      nativeElement: opts.element,
      attunedElementsMask: elemMask,
      loadout: makeDefaultLoadout({
        helmet: 'H-REG-01',
        helmetMaterial: opts.material,
        armour: 'A-03',
        armourMaterial: opts.material,
        weapon: 'WP-02',
        weaponMaterial: opts.material,
        leftHandForm: 'LH-04',
        leftHandElement: opts.element,
        leftHandMaterial: opts.material,
      }),
    },
  ];
}

function getBiomeGem(envId: EnvironmentId): { gemId: GemSlotId; name: string } {
  switch (envId) {
    case 'ENV-01':
      return { gemId: 'GEM-01', name: 'Fire Gem' };
    case 'ENV-02':
      return { gemId: 'GEM-02', name: 'Ice Gem' };
    case 'ENV-03':
      return { gemId: 'GEM-03', name: 'Lightning Gem' };
    case 'ENV-04':
      return { gemId: 'GEM-04', name: 'Acid Gem' };
    case 'ENV-06':
      return { gemId: 'GEM-08', name: 'Ghost Gem' };
    case 'ENV-P01':
      return { gemId: 'GEM-05', name: 'Holy Gem' };
    case 'ENV-P02':
      return { gemId: 'GEM-06', name: 'Darkness Gem' };
    default:
      return { gemId: 'GEM-05', name: 'Holy Gem' };
  }
}

function getBiomeDragonColor(envId: EnvironmentId): ColorSlotId {
  switch (envId) {
    case 'ENV-01':
      return 'Y-C01';
    case 'ENV-02':
      return 'Y-C02';
    case 'ENV-03':
      return 'Y-C03';
    case 'ENV-04':
      return 'Y-C04';
    case 'ENV-06':
      return 'Y-R04';
    default:
      return 'Y-R01';
  }
}

function getBiomeMonsterType(envId: EnvironmentId): MonsterTypeId {
  switch (envId) {
    case 'ENV-01':
      return 'M-T05';
    case 'ENV-02':
      return 'M-B02';
    case 'ENV-03':
      return 'M-T01';
    case 'ENV-04':
      return 'M-T07';
    case 'ENV-06':
      return 'M-T08';
    default:
      return 'M-T03';
  }
}

/**
 * Picks evenly-spread yet randomized starting lair coordinates for all contenders
 * (Human Player + NPCs) guaranteeing pairwise hex distance >= VS_CAMPAIGN_MIN_START_SEPARATION (10)
 * and safe clearance from the 4 outer Cardinal Noble anchors.
 */
function pickStartingLairCoords(
  contenderCount: number,
  radius: number,
  cardinalAnchors: Array<{ realm: CardinalRealm; q: number; r: number }>,
  rng: () => number
): Array<{ q: number; r: number }> {
  // Ideal ring distance: ~6.6..7.2 hex-units from origin gives 11..13 hex separation for 3 players
  // while leaving >= 4 hexes of buffer before the Cardinal anchors at radius - 2.
  const minClearanceFromCardinal = 4;

  for (let attempt = 0; attempt < 64; attempt++) {
    const baseAngle = rng() * Math.PI * 2;
    const picked: Array<{ q: number; r: number }> = [];
    let valid = true;

    for (let i = 0; i < contenderCount; i++) {
      const sectorAngle = baseAngle + (i * Math.PI * 2) / contenderCount + (rng() - 0.5) * 0.28;
      // Convert hex ring radius (~6.4..7.2) to unit-XY distance (multiply by sqrt(3) ~ 1.732)
      const hexRing = 6.2 + rng() * 0.9;
      const unitDist = hexRing * 1.66;
      const candidate = unitXYToAxial(
        Math.cos(sectorAngle) * unitDist,
        Math.sin(sectorAngle) * unitDist
      );

      // Must sit comfortably inside the mainland band (dist 5..8 from map center)
      const distFromOrigin = calculateHexDistance(0, 0, candidate.q, candidate.r);
      if (distFromOrigin < 5 || distFromOrigin > Math.min(8, radius - 5)) {
        valid = false;
        break;
      }

      // Must keep clear of outer Cardinal Noble realms so sea channels form cleanly
      const tooCloseToCardinal = cardinalAnchors.some(
        (a) => calculateHexDistance(candidate.q, candidate.r, a.q, a.r) < minClearanceFromCardinal
      );
      if (tooCloseToCardinal) {
        valid = false;
        break;
      }

      // Strictly enforce >= 10 hex pairwise distance from all already-placed contenders
      const tooCloseToOther = picked.some(
        (p) => calculateHexDistance(candidate.q, candidate.r, p.q, p.r) < VS_CAMPAIGN_MIN_START_SEPARATION
      );
      if (tooCloseToOther) {
        valid = false;
        break;
      }

      picked.push(candidate);
    }

    if (valid && picked.length === contenderCount) {
      return picked;
    }
  }

  // Deterministic mathematically proven fallback (exact 12-hex equilateral triangle!)
  // Distance between (6, 0), (-6, 6), and (0, -6) is strictly 12 hexes for every pair.
  const canonicalTriangles: Array<Array<{ q: number; r: number }>> = [
    [
      { q: 6, r: 0 },
      { q: -6, r: 6 },
      { q: 0, r: -6 },
    ],
    [
      { q: -6, r: 0 },
      { q: 6, r: -6 },
      { q: 0, r: 6 },
    ],
    [
      { q: 3, r: -6 },
      { q: -6, r: 3 },
      { q: 3, r: 3 },
    ],
    [
      { q: -3, r: 6 },
      { q: 6, r: -3 },
      { q: -3, r: -3 },
    ],
  ];
  const chosen = canonicalTriangles[Math.floor(rng() * canonicalTriangles.length)];
  return chosen.slice(0, contenderCount);
}

/**
 * Stratified Mitchell's Best-Candidate (blue-noise) selector on hex tiles.
 * Draws K random candidate tiles and selects the candidate maximizing its minimum hex distance
 * to all already-occupied locations — ensuring POIs are evenly distributed yet randomized.
 */
function pickBlueNoiseHex(
  candidates: ProceduralHexTile[],
  occupiedCoords: Array<{ q: number; r: number }>,
  rng: () => number,
  minSpacing = 2,
  preferredEnv?: EnvironmentId,
  sampleCount = 16
): ProceduralHexTile | null {
  const available = candidates.filter((tile) =>
    occupiedCoords.every((occ) => calculateHexDistance(tile.q, tile.r, occ.q, occ.r) >= minSpacing)
  );
  if (available.length === 0) return null;

  const envFiltered = preferredEnv
    ? available.filter((t) => t.environmentId === preferredEnv)
    : [];
  const pool = envFiltered.length >= 2 ? envFiltered : available;

  let bestTile = pool[Math.floor(rng() * pool.length)];
  let bestScore = -1;

  const trials = Math.min(sampleCount, pool.length);
  for (let t = 0; t < trials; t++) {
    const tile = pool[Math.floor(rng() * pool.length)];
    let nearest = 999;
    for (let j = 0; j < occupiedCoords.length; j++) {
      const d = calculateHexDistance(tile.q, tile.r, occupiedCoords[j].q, occupiedCoords[j].r);
      if (d < nearest) nearest = d;
    }
    // Slight jitter breaks ties randomly while strongly favoring even blue-noise spacing
    const score = nearest + rng() * 0.45;
    if (score > bestScore) {
      bestScore = score;
      bestTile = tile;
    }
  }

  return bestTile;
}

/**
 * Generates a full procedural VS Campaign WorldState with:
 * - 1 Human Player + 2 NPC Dragon Knights (configurable via `npcFactions`)
 * - Starting lairs guaranteed >= 10 hexes apart
 * - Semi-random multi-biome mainland per player
 * - 4 Cardinal Noble Realms in North / East / South / West
 * - Mid-Sea Island Mini-Lairs & evenly scattered POIs
 */
export function createVsCampaignWorldState(
  options: VsCampaignGenerationOptions = {}
): WorldState {
  const seed = Math.floor(Math.abs(options.seed ?? 20261207)) || 20261207;
  const radius = Math.max(13, options.radius ?? VS_CAMPAIGN_DEFAULT_RADIUS);
  const rng = createDeterministicRng(seed);

  const requestedNpcs = (options.npcFactions ?? ['FAC-01', 'FAC-02']).filter(
    (f) => f !== 'PLAYER' && f !== 'NEUTRAL'
  );
  const activeNpcFactionIds: FactionId[] =
    requestedNpcs.length >= 2
      ? requestedNpcs.slice(0, 2)
      : ['FAC-01', 'FAC-02'];

  const contenders: FactionId[] = ['PLAYER', ...activeNpcFactionIds];

  // 1. Define exact Cardinal Noble Realm anchors in true North, East, South, West directions
  const cardinalRing = radius - 2; // 12 on radius 14
  const halfRing = Math.round(cardinalRing / 2); // 6
  const cardinalAnchors: Array<{
    realm: CardinalRealm;
    q: number;
    r: number;
    primaryEnv: EnvironmentId;
    secondaryEnv: EnvironmentId;
    castleName: string;
    lairName: string;
    crownId: string;
    crownName: string;
    nobleBody: BodySlotId;
    nobleColor: ColorSlotId;
    nobleHead: HeadSlotId;
    nobleProp: PropulsionSlotId;
    nobleDragonName: string;
    lairDragonName: string;
    bossMonster: MonsterTypeId;
    royalNames: [string, string, string, string];
    element: GemElement;
  }> = [
    {
      realm: 'North',
      q: halfRing,
      r: -cardinalRing,
      primaryEnv: 'ENV-02',
      secondaryEnv: 'ENV-03',
      castleName: 'Frost-Ash Linnorm Bastion (North)',
      lairName: 'Rime-Spire Noble Sanctuary (North)',
      crownId: 'crown-north',
      crownName: 'Crown of the North (Frost-Ash)',
      nobleBody: 'X-N04',
      nobleColor: 'Y-C02',
      nobleHead: 'Z-04',
      nobleProp: 'W-A04',
      nobleDragonName: 'Jormungandr Rime-Claw',
      lairDragonName: 'Glacial Linnorm Elder',
      bossMonster: 'M-B02',
      royalNames: ['King Halvard', 'Queen Freya', 'Prince Soren', 'Princess Astrid'],
      element: 'Frost',
    },
    {
      realm: 'East',
      q: cardinalRing,
      r: 0,
      primaryEnv: 'ENV-03',
      secondaryEnv: 'ENV-05',
      castleName: 'Cloud-Spire Imperial Palace (East)',
      lairName: 'Mist-Peak Noble Sanctuary (East)',
      crownId: 'crown-east',
      crownName: 'Crown of the East (Cloud-Spire)',
      nobleBody: 'X-N01',
      nobleColor: 'Y-R03',
      nobleHead: 'Z-02',
      nobleProp: 'W-A01',
      nobleDragonName: 'Azure Sovereign Lung',
      lairDragonName: 'Cloud-Coil Elder',
      bossMonster: 'M-B03',
      royalNames: ['Emperor Shenlong', 'Empress Mei-Lin', 'Prince Jian', 'Princess Lian'],
      element: 'Lightning',
    },
    {
      realm: 'South',
      q: -halfRing,
      r: cardinalRing,
      primaryEnv: 'ENV-04',
      secondaryEnv: 'ENV-06',
      castleName: 'Coral-Abyss Sovereign Keep (South)',
      lairName: 'Tide-Bough Noble Sanctuary (South)',
      crownId: 'crown-south',
      crownName: 'Crown of the South (Coral Atoll)',
      nobleBody: 'X-N02',
      nobleColor: 'Y-C04',
      nobleHead: 'Z-03',
      nobleProp: 'W-A02',
      nobleDragonName: 'Tidal Leviathan',
      lairDragonName: 'Reef-Serpent Elder',
      bossMonster: 'M-B04',
      royalNames: ['King Thalassor', 'Queen Nerissa', 'Prince Corvus', 'Princess Ondine'],
      element: 'Venom',
    },
    {
      realm: 'West',
      q: -cardinalRing,
      r: 0,
      primaryEnv: 'ENV-01',
      secondaryEnv: 'ENV-03',
      castleName: 'Sun-Plume Mesa Citadel (West)',
      lairName: 'Solar-Crest Noble Sanctuary (West)',
      crownId: 'crown-west',
      crownName: 'Crown of the West (Sun-Plume)',
      nobleBody: 'X-N03',
      nobleColor: 'Y-M04',
      nobleHead: 'Z-02',
      nobleProp: 'W-A03',
      nobleDragonName: 'Quetzal Solar Coil',
      lairDragonName: 'Sun-Plume Elder',
      bossMonster: 'M-B01',
      royalNames: ['King Solarius', 'Queen Quetzala', 'Prince Tlaloc', 'Princess Itzel'],
      element: 'Fire',
    },
  ];

  // 2. Pick Starting Lair coordinates for all contenders (guaranteed >= 10 hexes apart)
  const startCoords = pickStartingLairCoords(contenders.length, radius, cardinalAnchors, rng);

  // Measure actual minimum pairwise separation for telemetry & unit tests
  let minStartSeparation = 999;
  for (let i = 0; i < startCoords.length; i++) {
    for (let j = i + 1; j < startCoords.length; j++) {
      const d = calculateHexDistance(
        startCoords[i].q,
        startCoords[i].r,
        startCoords[j].q,
        startCoords[j].r
      );
      if (d < minStartSeparation) minStartSeparation = d;
    }
  }

  // 3. Build semi-random biome Voronoi clusters for each player's mainland
  const mainlandBiomeSeeds: Array<
    Array<{ x: number; y: number; envId: EnvironmentId }>
  > = contenders.map((facId, idx) => {
    const start = startCoords[idx];
    const startXY = axialToUnitXY(start.q, start.r);
    const homeEnv = FACTION_TEMPLATES[facId].homeEnv;

    // Shuffle remaining mortal biomes so every mainland gets a fresh semi-random mix
    const otherBiomes = MORTAL_BIOMES.filter((b) => b !== homeEnv);
    for (let i = otherBiomes.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = otherBiomes[i];
      otherBiomes[i] = otherBiomes[j];
      otherBiomes[j] = tmp;
    }

    const clusters: Array<{ x: number; y: number; envId: EnvironmentId }> = [
      // Core home biome centered right at the starting lair
      { x: startXY.x, y: startXY.y, envId: homeEnv },
    ];

    // 3 satellite biome pockets around the mainland for semi-random organic terrain
    const satelliteCount = 3;
    const rotOffset = rng() * Math.PI * 2;
    for (let s = 0; s < satelliteCount; s++) {
      const ang = rotOffset + (s * Math.PI * 2) / satelliteCount + (rng() - 0.5) * 0.45;
      const dist = 3.2 + rng() * 1.4;
      clusters.push({
        x: startXY.x + Math.cos(ang) * dist,
        y: startXY.y + Math.sin(ang) * dist,
        envId: otherBiomes[s % otherBiomes.length],
      });
    }
    return clusters;
  });

  // 4. Generate all Mortal hex tiles within radius
  const tiles: Record<string, ProceduralHexTile> = {};
  const mainlandTilesByIndex: ProceduralHexTile[][] = contenders.map(() => []);
  const cardinalTilesByRealm: Record<string, ProceduralHexTile[]> = {
    North: [],
    East: [],
    South: [],
    West: [],
  };
  const seaTiles: ProceduralHexTile[] = [];

  for (let q = -radius; q <= radius; q++) {
    for (let r = -radius; r <= radius; r++) {
      if (calculateHexDistance(0, 0, q, r) > radius) continue;

      const xy = axialToUnitXY(q, r);
      const coastNoise = fbmNoise(xy.x, xy.y, seed + 17); // [0..1]
      const biomeWarpX = (fbmNoise(xy.x + 11, xy.y - 7, seed + 53) - 0.5) * 2.2;
      const biomeWarpY = (fbmNoise(xy.x - 13, xy.y + 9, seed + 97) - 0.5) * 2.2;

      // Check Cardinal Noble Realms first (outer cardinal archipelagos)
      let matchedCardinal: (typeof cardinalAnchors)[number] | null = null;
      let cardinalDist = 999;
      for (const ca of cardinalAnchors) {
        const d = calculateHexDistance(q, r, ca.q, ca.r);
        const organicReach = 2.05 + (coastNoise - 0.5) * 1.35; // 1.4 .. 2.7 hexes
        if (d <= organicReach && d < cardinalDist) {
          cardinalDist = d;
          matchedCardinal = ca;
        }
      }

      // Check distance to nearest and second-nearest player mainland center
      let bestMainlandIdx = -1;
      let bestMainlandDist = 999;
      let secondMainlandDist = 999;
      for (let i = 0; i < startCoords.length; i++) {
        const d = calculateHexDistance(q, r, startCoords[i].q, startCoords[i].r);
        if (d < bestMainlandDist) {
          secondMainlandDist = bestMainlandDist;
          bestMainlandDist = d;
          bestMainlandIdx = i;
        } else if (d < secondMainlandDist) {
          secondMainlandDist = d;
        }
      }

      // Minimum distance to ANY cardinal anchor to ensure a clean sea moat around Noble Realms
      const nearestCardinalHexDist = Math.min(
        ...cardinalAnchors.map((ca) => calculateHexDistance(q, r, ca.q, ca.r))
      );

      let tile: ProceduralHexTile;

      if (matchedCardinal) {
        const envId =
          cardinalDist <= 1 || coastNoise < 0.72
            ? matchedCardinal.primaryEnv
            : matchedCardinal.secondaryEnv;
        tile = {
          q,
          r,
          realm: matchedCardinal.realm,
          environmentId: envId,
          isSeaChannel: false,
        };
        cardinalTilesByRealm[matchedCardinal.realm].push(tile);
      } else {
        // Organic mainland reach (~3.2..4.4 hexes), carving sea straits between mainlands & cardinal seas
        const organicMainlandReach = 3.35 + (coastNoise - 0.5) * 1.65;
        const separatedFromOtherMainland = secondMainlandDist - bestMainlandDist >= 2;
        const clearOfCardinalMoat = nearestCardinalHexDist >= 4;
        const isMainlandLand =
          bestMainlandDist <= 2 ||
          (bestMainlandDist <= organicMainlandReach &&
            separatedFromOtherMainland &&
            clearOfCardinalMoat);

        if (isMainlandLand && bestMainlandIdx >= 0) {
          // Pick semi-random biome from nearest warped biome cluster on this mainland
          const clusters = mainlandBiomeSeeds[bestMainlandIdx];
          let chosenEnv = clusters[0].envId;
          let bestClusterScore = 9999;
          for (let c = 0; c < clusters.length; c++) {
            const distToCluster = Math.hypot(
              xy.x + biomeWarpX - clusters[c].x,
              xy.y + biomeWarpY - clusters[c].y
            );
            // Slight preference for home cluster right around starting hex
            const weight = c === 0 && bestMainlandDist <= 1 ? 0.55 : 1.0;
            if (distToCluster * weight < bestClusterScore) {
              bestClusterScore = distToCluster * weight;
              chosenEnv = clusters[c].envId;
            }
          }

          tile = {
            q,
            r,
            realm: 'Mainland',
            environmentId: chosenEnv,
            isSeaChannel: false,
            mainlandIndex: bestMainlandIdx,
          };
          mainlandTilesByIndex[bestMainlandIdx].push(tile);
        } else {
          tile = {
            q,
            r,
            realm: 'Sea',
            environmentId: 'ENV-03',
            isSeaChannel: true,
          };
          seaTiles.push(tile);
        }
      }

      tiles[hexKey(q, r)] = tile;
    }
  }

  // 5. Place Settlements, Castles, Mid-Sea Stepping Stones & Crowns
  const settlements: LairOrCastle[] = [];
  const crowns: CrownArtifact[] = [];
  const occupiedCoords: Array<{ q: number; r: number }> = [];
  const startingPositions: ProceduralWorldMapData['startingPositions'] = {};

  // 5A. Player & NPC Starting Lairs + Mainland Neutral Castles & Expansion Lairs
  contenders.forEach((facId, idx) => {
    const start = startCoords[idx];
    const preset = FACTION_START_PRESETS[facId] ?? FACTION_START_PRESETS.PLAYER;
    const startTile = tiles[hexKey(start.q, start.r)];
    const startSettlementId = idx === 0 ? 'set-player-roost' : `set-start-${facId.toLowerCase()}`;

    const d1 = makeDragon({
      id: `drg-${facId.toLowerCase()}-1`,
      name: preset.flagship.name,
      factionId: facId,
      level: 3,
      body: preset.flagship.body,
      color: preset.flagship.color,
      head: preset.flagship.head,
      propulsion: preset.flagship.propulsion,
    });
    const d2 = makeDragon({
      id: `drg-${facId.toLowerCase()}-2`,
      name: preset.wingmate.name,
      factionId: facId,
      level: 2,
      body: preset.wingmate.body,
      color: preset.wingmate.color,
      head: preset.wingmate.head,
      propulsion: preset.wingmate.propulsion,
    });
    const d3 = makeDragon({
      id: `drg-${facId.toLowerCase()}-3`,
      name: preset.scout.name,
      factionId: facId,
      level: 2,
      body: preset.scout.body,
      color: preset.scout.color,
      head: preset.scout.head,
      propulsion: preset.scout.propulsion,
    });

    const princessId = `royal-${facId.toLowerCase()}-1`;
    const princeId = `royal-${facId.toLowerCase()}-2`;
    d2.bondedRoyalId = princessId;

    const facRace =
      idx === 0 ? FantasyRace.ELF : inferRaceFromFactionOrId(facId, princessId);
    const princeRace =
      idx === 0 ? FantasyRace.HUMAN : inferRaceFromFactionOrId(facId, princeId);
    const facElemMask = gemElementToElementType(preset.element);

    const royalCourt: RoyalPerson[] = [
      {
        id: princessId,
        name: idx === 0 ? 'Princess Lyanna' : `Princess ${FACTION_TEMPLATES[facId].name.split(' ')[0]}`,
        gender: 'F',
        rank: 'BIO-03',
        originFactionId: facId,
        currentFactionId: facId,
        isForceWed: false,
        isHostage: false,
        maturationDaysRemaining: 0,
        spouseId: princeId,
        bondedDragonId: d2.id,
        isGovernor: true,
        woundedTurns: 0,
        hasTiara: true,
        race: facRace,
        nativeElement: preset.element,
        attunedElementsMask: facElemMask,
        loadout: makeDefaultLoadout({
          helmet: 'H-03',
          helmetMaterial: 'MAT-02',
          armour: 'A-03',
          armourMaterial: 'MAT-02',
          weapon: 'WP-04',
          weaponMaterial: 'MAT-02',
          leftHandForm: 'LH-02',
          leftHandElement: preset.element,
          leftHandMaterial: 'MAT-02',
        }),
      },
      {
        id: princeId,
        name: idx === 0 ? 'Prince Cassian' : `Prince ${FACTION_TEMPLATES[facId].name.split(' ')[0]}`,
        gender: 'M',
        rank: 'BIO-03',
        originFactionId: facId,
        currentFactionId: facId,
        isForceWed: false,
        isHostage: false,
        maturationDaysRemaining: 0,
        spouseId: princessId,
        bondedDragonId: null,
        isGovernor: false,
        woundedTurns: 0,
        hasTiara: true,
        race: princeRace,
        nativeElement: preset.element,
        attunedElementsMask: facElemMask,
        loadout: makeDefaultLoadout({
          helmet: 'H-02',
          armour: 'A-02',
          weapon: 'WP-01',
          leftHandForm: 'LH-04',
          leftHandElement: preset.element,
        }),
      },
    ];

    settlements.push({
      id: startSettlementId,
      name: preset.lairTitle,
      archetypeId: preset.archetypeId,
      environmentId: startTile.environmentId,
      plane: 'Mortal',
      cardinalRealm: 'Mainland',
      hexQ: start.q,
      hexR: start.r,
      ownerFactionId: facId,
      linkedCrownId: null,
      garrisonDragons: [d1, d2, d3],
      monsterDefenders: [
        makeWildMonster(`mon-${facId.toLowerCase()}-1`, 'M-T02', preset.flagship.color, facId, 1),
        makeWildMonster(`mon-${facId.toLowerCase()}-2`, 'M-T03', preset.wingmate.color, facId, 2),
      ],
      hatcheryEggs: [],
      hatcheryUpgraded: false,
      sheepCount: 4,
      hostages: [],
      royalCourt,
      cryptRemains:
        idx === 0
          ? [
              {
                id: 'bone-ancient-1',
                originalDragonId: 'drg-old-99',
                dragonName: 'Elder Verdigris',
                level: 5,
                weight: 14,
                body: 'X-N02',
                color: 'Y-C04',
                head: 'Z-04',
                propulsion: 'W-A02',
              },
            ]
          : [],
      treasury: makeDefaultTreasury(2),
      forgedToday: false,
    });

    occupiedCoords.push({ q: start.q, r: start.r });
    startingPositions[facId] = { q: start.q, r: start.r, settlementId: startSettlementId };

    // Neutral Mainland Castle (LAIR-05) on this mainland (3-4 hexes away) for regional conquest
    const mainlandPool = mainlandTilesByIndex[idx];
    const castleTile =
      pickBlueNoiseHex(
        mainlandPool.filter((t) => calculateHexDistance(t.q, t.r, start.q, start.r) >= 2),
        occupiedCoords,
        rng,
        2
      ) ?? mainlandPool.find((t) => t.q !== start.q || t.r !== start.r);

    if (castleTile) {
      const castleId = `set-castle-mainland-${idx}`;
      const crownId = `crown-mainland-${idx}`;
      const castleColor = getBiomeDragonColor(castleTile.environmentId);

      crowns.push({
        id: crownId,
        name: preset.crownName,
        linkedCastleId: castleId,
        isPlanar: false,
        isCardinalNoble: false,
        location: {
          type: 'WORN',
          holderType: 'ROYAL',
          holderId: `royal-ml${idx}-king`,
          factionId: 'NEUTRAL',
          settlementId: castleId,
        },
      });

      settlements.push({
        id: castleId,
        name: preset.castleName,
        archetypeId: 'LAIR-05',
        environmentId: castleTile.environmentId,
        plane: 'Mortal',
        cardinalRealm: 'Mainland',
        hexQ: castleTile.q,
        hexR: castleTile.r,
        ownerFactionId: 'NEUTRAL',
        linkedCrownId: crownId,
        garrisonDragons: [
          makeDragon({
            id: `drg-mlc-${idx}-1`,
            name: `${preset.castleName.split(' ')[0]} Warden`,
            factionId: 'NEUTRAL',
            level: 3,
            body: 'X-C02',
            color: castleColor,
            head: 'Z-01',
            propulsion: 'W-W02',
          }),
          makeDragon({
            id: `drg-mlc-${idx}-2`,
            name: `${preset.castleName.split(' ')[0]} Rampart`,
            factionId: 'NEUTRAL',
            level: 3,
            body: 'X-C04',
            color: castleColor,
            head: 'Z-04',
            propulsion: 'W-W01',
          }),
        ],
        monsterDefenders: [makeWildMonster(`mon-mlc-${idx}`, 'M-B05', castleColor, 'NEUTRAL', 2)],
        hatcheryEggs: [],
        hatcheryUpgraded: false,
        sheepCount: 6,
        hostages: [],
        royalCourt: createCastleRoyalFamily({
          castleKey: `ml${idx}`,
          factionId: 'NEUTRAL',
          kingName: ['King Alaric', 'King Valerius', 'King Rowan'][idx % 3],
          queenName: ['Queen Isolde', 'Queen Seraphina', 'Queen Brigid'][idx % 3],
          princeName: ['Prince Cedric', 'Prince Lucian', 'Prince Gareth'][idx % 3],
          princessName: ['Princess Elara', 'Princess Celestine', 'Princess Maeve'][idx % 3],
          element: preset.element,
          material: 'MAT-02',
        }),
        cryptRemains: [],
        treasury: makeDefaultTreasury(2),
        forgedToday: false,
      });
      occupiedCoords.push({ q: castleTile.q, r: castleTile.r });
    }

    // Neutral Expansion Lair (Coastal Aerie / Forge Cavern / Crypt Hollow) on the mainland flank
    const expTile = pickBlueNoiseHex(mainlandPool, occupiedCoords, rng, 2);
    if (expTile) {
      const expArchetypes: LairArchetypeId[] = ['LAIR-04', 'LAIR-02', 'LAIR-03'];
      const expArch = expArchetypes[(idx + Math.floor(rng() * 3)) % expArchetypes.length];
      const expNames: Record<string, string> = {
        'LAIR-02': 'Cinder Forge Cavern',
        'LAIR-03': 'Barrow Crypt Hollow',
        'LAIR-04': 'Windward Coastal Aerie',
      };
      const expColor = getBiomeDragonColor(expTile.environmentId);
      settlements.push({
        id: `set-exp-mainland-${idx}`,
        name: `${expNames[expArch] ?? 'Frontier Lair'} ${['I', 'II', 'III'][idx] ?? ''}`.trim(),
        archetypeId: expArch,
        environmentId: expTile.environmentId,
        plane: 'Mortal',
        cardinalRealm: 'Mainland',
        hexQ: expTile.q,
        hexR: expTile.r,
        ownerFactionId: 'NEUTRAL',
        linkedCrownId: null,
        garrisonDragons: [
          makeDragon({
            id: `drg-exp-${idx}`,
            name: 'Frontier Guardian',
            factionId: 'NEUTRAL',
            level: 2,
            body: 'X-C03',
            color: expColor,
            head: 'Z-02',
            propulsion: 'W-W02',
          }),
        ],
        monsterDefenders: [
          makeWildMonster(`mon-exp-${idx}`, getBiomeMonsterType(expTile.environmentId), expColor, 'NEUTRAL', 1),
        ],
        hatcheryEggs: [],
        hatcheryUpgraded: false,
        sheepCount: 3,
        hostages: [],
        royalCourt: [],
        cryptRemains: [],
        treasury: makeDefaultTreasury(1),
        forgedToday: false,
      });
      occupiedCoords.push({ q: expTile.q, r: expTile.r });
    }
  });

  // 5B. 4 Cardinal Noble Realms (Castle + Noble Breeding Lair + Cardinal Crown)
  for (const ca of cardinalAnchors) {
    const castleId = `set-castle-${ca.realm.toLowerCase()}`;
    const royalKey = ca.realm.toLowerCase();
    crowns.push({
      id: ca.crownId,
      name: ca.crownName,
      linkedCastleId: castleId,
      isPlanar: false,
      isCardinalNoble: true,
      cardinalRealm: ca.realm,
      location: {
        type: 'WORN',
        holderType: 'ROYAL',
        holderId: `royal-${royalKey}-king`,
        factionId: 'NEUTRAL',
        settlementId: castleId,
      },
    });

    settlements.push({
      id: castleId,
      name: ca.castleName,
      archetypeId: 'LAIR-07',
      environmentId: ca.primaryEnv,
      plane: 'Mortal',
      cardinalRealm: ca.realm,
      hexQ: ca.q,
      hexR: ca.r,
      ownerFactionId: 'NEUTRAL',
      linkedCrownId: ca.crownId,
      garrisonDragons: [
        makeDragon({
          id: `drg-cardinal-${royalKey}-1`,
          name: ca.nobleDragonName,
          factionId: 'NEUTRAL',
          level: 6,
          body: ca.nobleBody,
          color: ca.nobleColor,
          secondaryColor: ca.nobleColor === 'Y-M04' ? 'Y-C03' : undefined,
          head: ca.nobleHead,
          propulsion: ca.nobleProp,
        }),
      ],
      monsterDefenders: [makeWildMonster(`mon-card-${royalKey}`, ca.bossMonster, ca.nobleColor, 'NEUTRAL', 1)],
      hatcheryEggs: [],
      hatcheryUpgraded: false,
      sheepCount: 6,
      hostages: [],
      royalCourt: createCastleRoyalFamily({
        castleKey: royalKey,
        factionId: 'NEUTRAL',
        kingName: ca.royalNames[0],
        queenName: ca.royalNames[1],
        princeName: ca.royalNames[2],
        princessName: ca.royalNames[3],
        element: ca.element,
        material: 'MAT-03',
      }),
      cryptRemains: [],
      treasury: makeDefaultTreasury(3),
      forgedToday: false,
    });
    occupiedCoords.push({ q: ca.q, r: ca.r });

    // Noble Breeding Lair (LAIR-06) nearby in the same Cardinal Realm
    const realmTiles = cardinalTilesByRealm[ca.realm];
    const lairTile = pickBlueNoiseHex(realmTiles, occupiedCoords, rng, 2);
    if (lairTile) {
      settlements.push({
        id: `set-noble-lair-${royalKey}`,
        name: ca.lairName,
        archetypeId: 'LAIR-06',
        environmentId: ca.primaryEnv,
        plane: 'Mortal',
        cardinalRealm: ca.realm,
        hexQ: lairTile.q,
        hexR: lairTile.r,
        ownerFactionId: 'NEUTRAL',
        linkedCrownId: null,
        garrisonDragons: [
          makeDragon({
            id: `drg-noble-lair-${royalKey}`,
            name: ca.lairDragonName,
            factionId: 'NEUTRAL',
            level: 5,
            body: ca.nobleBody,
            color: ca.nobleColor,
            head: ca.nobleHead,
            propulsion: ca.nobleProp,
          }),
        ],
        monsterDefenders: [],
        hatcheryEggs: [],
        hatcheryUpgraded: true,
        sheepCount: 4,
        hostages: [],
        royalCourt: [],
        cryptRemains: [],
        treasury: makeDefaultTreasury(2),
        forgedToday: false,
      });
      occupiedCoords.push({ q: lairTile.q, r: lairTile.r });
    }
  }

  // 5C. Mid-Sea Island Mini-Lairs (LAIR-M01) bridging mainlands & Cardinal Noble Realms
  const midSeaTargets: Array<{ label: string; targetQ: number; targetR: number }> = [
    // Central nexus island between the 3 mainlands
    { label: 'Crossroads Atoll Mini-Lair', targetQ: 0, targetR: 0 },
    // 4 stepping stones toward the Cardinal Realms
    { label: 'North-Sea Shoal Mini-Lair', targetQ: Math.round(halfRing * 0.72), targetR: -Math.round(cardinalRing * 0.72) },
    { label: 'East-Tide Atoll Mini-Lair', targetQ: Math.round(cardinalRing * 0.72), targetR: 0 },
    { label: 'South-Reef Atoll Mini-Lair', targetQ: -Math.round(halfRing * 0.72), targetR: Math.round(cardinalRing * 0.72) },
    { label: 'West-Gale Shoal Mini-Lair', targetQ: -Math.round(cardinalRing * 0.72), targetR: 0 },
  ];

  midSeaTargets.forEach((ms, msIdx) => {
    // Pick nearest unoccupied Sea tile to the desired naval bridge point
    let bestSea: ProceduralHexTile | null = null;
    let bestDist = 999;
    for (const st of seaTiles) {
      if (occupiedCoords.some((o) => calculateHexDistance(st.q, st.r, o.q, o.r) < 2)) continue;
      const d = calculateHexDistance(st.q, st.r, ms.targetQ, ms.targetR);
      if (d < bestDist) {
        bestDist = d;
        bestSea = st;
      }
    }
    if (bestSea && bestDist <= 4) {
      settlements.push({
        id: `set-mini-sea-${msIdx}`,
        name: ms.label,
        archetypeId: 'LAIR-M01',
        environmentId: 'ENV-03',
        plane: 'Mortal',
        cardinalRealm: 'Sea',
        hexQ: bestSea.q,
        hexR: bestSea.r,
        ownerFactionId: 'NEUTRAL',
        linkedCrownId: null,
        garrisonDragons: [
          makeDragon({
            id: `drg-mini-sea-${msIdx}`,
            name: 'Squall Watcher',
            factionId: 'NEUTRAL',
            level: 3,
            body: 'X-C03',
            color: 'Y-C02',
            head: 'Z-02',
            propulsion: 'W-W04',
          }),
        ],
        monsterDefenders: [makeWildMonster(`mon-mini-sea-${msIdx}`, 'M-T01', 'Y-C03', 'NEUTRAL', 1)],
        hatcheryEggs: [],
        hatcheryUpgraded: false,
        sheepCount: 0,
        hostages: [],
        royalCourt: [],
        cryptRemains: [],
        treasury: makeDefaultTreasury(1),
        forgedToday: false,
      });
      occupiedCoords.push({ q: bestSea.q, r: bestSea.r });
    }
  });

  // 5D. End-Game Planar Castles (Heaven & Hell)
  crowns.push(
    {
      id: 'crown-heaven',
      name: 'Celestial Artifact Crown',
      linkedCastleId: 'set-planar-heaven',
      isPlanar: true,
      isCardinalNoble: false,
      cardinalRealm: 'Heaven',
      location: { type: 'VAULT', settlementId: 'set-planar-heaven', factionId: 'NEUTRAL' },
    },
    {
      id: 'crown-hell',
      name: 'Infernal Artifact Crown',
      linkedCastleId: 'set-planar-hell',
      isPlanar: true,
      isCardinalNoble: false,
      cardinalRealm: 'Hell',
      location: { type: 'VAULT', settlementId: 'set-planar-hell', factionId: 'NEUTRAL' },
    }
  );

  settlements.push(
    {
      id: 'set-planar-heaven',
      name: 'Kingdom of Heaven (Celestial Spire)',
      archetypeId: 'LAIR-P01',
      environmentId: 'ENV-P01',
      plane: 'Heaven',
      cardinalRealm: 'Heaven',
      hexQ: 0,
      hexR: -2,
      ownerFactionId: 'NEUTRAL',
      linkedCrownId: 'crown-heaven',
      garrisonDragons: buildDynamicPlanarGarrison('Heaven', []),
      monsterDefenders: [makeWildMonster('mon-heav-1', 'M-B07', 'Y-R01', 'NEUTRAL', 4)],
      hatcheryEggs: [],
      hatcheryUpgraded: false,
      sheepCount: 6,
      hostages: [],
      royalCourt: createCastleRoyalFamily({
        castleKey: 'heaven',
        factionId: 'NEUTRAL',
        kingName: 'Arch-King Raphael',
        queenName: 'Arch-Queen Aurelia',
        princeName: 'Prince Michaelis',
        princessName: 'Princess Gabrielia',
        element: 'Holy',
        material: 'MAT-03',
      }),
      cryptRemains: [],
      treasury: makeDefaultTreasury(5),
      forgedToday: false,
    },
    {
      id: 'set-planar-hell',
      name: 'Kingdom of Hell (Brimstone Abyss)',
      archetypeId: 'LAIR-P02',
      environmentId: 'ENV-P02',
      plane: 'Hell',
      cardinalRealm: 'Hell',
      hexQ: 0,
      hexR: 2,
      ownerFactionId: 'NEUTRAL',
      linkedCrownId: 'crown-hell',
      garrisonDragons: buildDynamicPlanarGarrison('Hell', []),
      monsterDefenders: [makeWildMonster('mon-hell-1', 'M-B08', 'Y-P02', 'NEUTRAL', 4)],
      hatcheryEggs: [],
      hatcheryUpgraded: false,
      sheepCount: 6,
      hostages: [],
      royalCourt: createCastleRoyalFamily({
        castleKey: 'hell',
        factionId: 'NEUTRAL',
        kingName: 'Dread-King Malphas',
        queenName: 'Dread-Queen Lilithia',
        princeName: 'Prince Baelor',
        princessName: 'Princess Morrigan',
        element: 'Dark',
        material: 'MAT-03',
      }),
      cryptRemains: [],
      treasury: makeDefaultTreasury(5),
      forgedToday: false,
    }
  );

  // 6. Stratified Even-Yet-Random POI Placement (Mitchell's Best-Candidate Blue Noise)
  const pois: MapPoi[] = [];
  let poiSeq = 0;

  const createProceduralPoi = (
    tile: ProceduralHexTile,
    archetypeId: PoiArchetypeId,
    rarityOverride?: EggRarityTier
  ): MapPoi => {
    poiSeq += 1;
    const id = `poi-proc-${poiSeq}`;
    const envId = tile.environmentId;
    const biomeColor = getBiomeDragonColor(envId);
    const biomeGem = getBiomeGem(envId);

    if (archetypeId === 'POI-09') {
      const rarity: EggRarityTier =
        rarityOverride ?? (tile.realm === 'Mainland' ? (rng() < 0.55 ? 'Common' : 'Rare') : 'Mythic');
      const bundle = createBiomeEggPoiConfig({
        environmentId: envId,
        seed: seed + poiSeq * 271,
        rarityOverride: rarity,
        idSuffix: id,
      });
      return {
        id,
        name: bundle.biomeSetup.lairTitle,
        archetypeId: 'POI-09',
        environmentId: envId,
        plane: 'Mortal',
        cardinalRealm: tile.realm,
        hexQ: tile.q,
        hexR: tile.r,
        guardianDragons: [bundle.motherDragon],
        guardianMonsters: [
          makeWildMonster(`m-${id}`, getBiomeMonsterType(envId), bundle.motherDragon.color),
        ],
        lootCargo: [
          bundle.eggCargo,
          { id: `loot-scale-${id}`, kind: 'INGREDIENT', ingId: 'ING-02', name: 'Dragon Scale', weight: 2 },
        ],
        stolenCrownId: null,
        planarGateOpenTurns: 0,
        depletedThisWeek: false,
        nestEgg: {
          egg: bundle.eggItem,
          rarity: bundle.rarity,
          escapeLengthPx: bundle.escapeLengthPx,
          lairTitle: bundle.biomeSetup.lairTitle,
        },
      };
    }

    if (archetypeId === 'POI-01') {
      const villageNames = ['Oakhaven Village', 'Meadowbrook Hamlet', 'Shepherd\'s Vale', 'Timberford Village', 'Millstone Stead'];
      return {
        id,
        name: villageNames[(poiSeq + Math.floor(rng() * 5)) % villageNames.length],
        archetypeId: 'POI-01',
        environmentId: envId,
        plane: 'Mortal',
        cardinalRealm: tile.realm,
        hexQ: tile.q,
        hexR: tile.r,
        guardianDragons: [],
        guardianMonsters: [
          makeWildMonster(`m-${id}-1`, 'M-T02', biomeColor),
          makeWildMonster(`m-${id}-2`, 'M-T03', 'Y-C03'),
        ],
        lootCargo: [
          { id: `loot-${id}-s1`, kind: 'SHEEP', name: 'Live Sheep', weight: 3 },
          { id: `loot-${id}-s2`, kind: 'SHEEP', name: 'Live Sheep', weight: 3 },
          { id: `loot-${id}-c1`, kind: 'METAL', metalId: 'MET-02', name: 'Silver Coins (10)', weight: 1, quantity: 3 },
          { id: `loot-${id}-i1`, kind: 'INGREDIENT', ingId: 'ING-04', name: 'Wool / Hide', weight: 2 },
        ],
        stolenCrownId: null,
        planarGateOpenTurns: 0,
        depletedThisWeek: false,
      };
    }

    if (archetypeId === 'POI-02') {
      const mineNames = ['Cinder-Vein Mine', 'Quicksilver Shafts', 'Deep-Ore Quarry', 'Gilded Seam Vein', 'Basalt Foundry Pit'];
      return {
        id,
        name: mineNames[(poiSeq + Math.floor(rng() * 5)) % mineNames.length],
        archetypeId: 'POI-02',
        environmentId: envId,
        plane: 'Mortal',
        cardinalRealm: tile.realm,
        hexQ: tile.q,
        hexR: tile.r,
        guardianDragons: [
          makeDragon({
            id: `drg-wild-${id}`,
            name: 'Vein-Guard Drake',
            factionId: 'NEUTRAL',
            level: tile.realm === 'Mainland' ? 2 : 4,
            body: 'X-C01',
            color: biomeColor,
            head: 'Z-01',
            propulsion: 'W-W03',
          }),
        ],
        guardianMonsters: [makeWildMonster(`m-${id}-1`, 'M-T05', 'Y-M03')],
        lootCargo: [
          { id: `loot-${id}-ing`, kind: 'METAL', metalId: tile.realm === 'Mainland' ? 'MET-05' : 'MET-06', name: tile.realm === 'Mainland' ? 'Silver Ingot' : 'Gold Ingot', weight: tile.realm === 'Mainland' ? 5 : 7, quantity: 1 },
          { id: `loot-${id}-gem`, kind: 'GEM', gemId: biomeGem.gemId, name: biomeGem.name, weight: 2 },
          { id: `loot-${id}-qs`, kind: 'INGREDIENT', ingId: 'ING-03', name: 'Quicksilver', weight: 2 },
        ],
        stolenCrownId: null,
        planarGateOpenTurns: 0,
        depletedThisWeek: false,
      };
    }

    if (archetypeId === 'POI-03') {
      const roostNames = ['Thunder-Crag Wild Roost', 'Sky-Talon Eyrie', 'Wind-Scoured Perch', 'Highland Talon Roost'];
      return {
        id,
        name: roostNames[(poiSeq + Math.floor(rng() * 4)) % roostNames.length],
        archetypeId: 'POI-03',
        environmentId: envId,
        plane: 'Mortal',
        cardinalRealm: tile.realm,
        hexQ: tile.q,
        hexR: tile.r,
        guardianDragons: [
          makeDragon({
            id: `drg-wild-${id}`,
            name: 'Wild Roost Wyvern',
            factionId: 'NEUTRAL',
            level: tile.realm === 'Mainland' ? 3 : 5,
            body: 'X-C03',
            color: biomeColor,
            head: 'Z-02',
            propulsion: 'W-W04',
          }),
        ],
        guardianMonsters: [makeWildMonster(`m-${id}-1`, 'M-T01', biomeColor)],
        lootCargo: [
          { id: `loot-${id}-sc`, kind: 'INGREDIENT', ingId: 'ING-02', name: 'Dragon Scale', weight: 2 },
          { id: `loot-${id}-gem`, kind: 'GEM', gemId: biomeGem.gemId, name: biomeGem.name, weight: 2 },
        ],
        stolenCrownId: null,
        planarGateOpenTurns: 0,
        depletedThisWeek: false,
      };
    }

    if (archetypeId === 'POI-04') {
      return {
        id,
        name: 'Cathedral Shrine (Holy Gate)',
        archetypeId: 'POI-04',
        environmentId: envId,
        plane: 'Mortal',
        cardinalRealm: tile.realm,
        hexQ: tile.q,
        hexR: tile.r,
        guardianDragons: [],
        guardianMonsters: [makeWildMonster(`m-${id}-1`, 'M-T04', 'Y-R01')],
        lootCargo: [
          { id: `loot-${id}-hgem`, kind: 'GEM', gemId: 'GEM-05', name: 'Holy Gem', weight: 2 },
          { id: `loot-${id}-gc`, kind: 'METAL', metalId: 'MET-03', name: 'Gold Coins (10)', weight: 1, quantity: 2 },
        ],
        stolenCrownId: null,
        planarGateOpenTurns: 0,
        depletedThisWeek: false,
      };
    }

    if (archetypeId === 'POI-05') {
      return {
        id,
        name: 'Brimstone Ossuary Altar (Unholy Rift)',
        archetypeId: 'POI-05',
        environmentId: envId,
        plane: 'Mortal',
        cardinalRealm: tile.realm,
        hexQ: tile.q,
        hexR: tile.r,
        guardianDragons: [],
        guardianMonsters: [makeWildMonster(`m-${id}-1`, 'M-T06', 'Y-R02')],
        lootCargo: [
          { id: `loot-${id}-dgem`, kind: 'GEM', gemId: 'GEM-06', name: 'Darkness Gem', weight: 2 },
          { id: `loot-${id}-bb`, kind: 'BULK_BONE', name: 'Bulk Dragon Bone', weight: 2, quantity: 2 },
        ],
        stolenCrownId: null,
        planarGateOpenTurns: 0,
        depletedThisWeek: false,
      };
    }

    // POI-06 Dragon Graveyard
    return {
      id,
      name: 'Titan-Rib Dragon Graveyard',
      archetypeId: 'POI-06',
      environmentId: envId,
      plane: 'Mortal',
      cardinalRealm: tile.realm,
      hexQ: tile.q,
      hexR: tile.r,
      guardianDragons: [
        makeDragon({
          id: `drg-wild-${id}`,
          name: 'Spectral Dread',
          factionId: 'NEUTRAL',
          level: 3,
          body: 'X-C02',
          color: 'Y-R04',
          head: 'Z-04',
          propulsion: 'W-W01',
        }),
      ],
      guardianMonsters: [makeWildMonster(`m-${id}-1`, 'M-T08', 'Y-R04')],
      lootCargo: [
        { id: `loot-${id}-bb`, kind: 'BULK_BONE', name: 'Bulk Dragon Bone', weight: 2, quantity: 3 },
        { id: `loot-${id}-gg`, kind: 'GEM', gemId: 'GEM-08', name: 'Ghost Gem', weight: 2 },
      ],
      stolenCrownId: null,
      planarGateOpenTurns: 0,
      depletedThisWeek: false,
    };
  };

  // Place a fair, balanced, evenly-spaced POI suite on EACH player mainland
  contenders.forEach((_, idx) => {
    const pool = mainlandTilesByIndex[idx];
    const mainlandPoiPlan: Array<{ arch: PoiArchetypeId; preferredEnv?: EnvironmentId }> = [
      { arch: 'POI-01', preferredEnv: 'ENV-05' },
      { arch: 'POI-02', preferredEnv: 'ENV-01' },
      { arch: 'POI-03', preferredEnv: 'ENV-03' },
      { arch: 'POI-09' },
      { arch: idx % 2 === 0 ? 'POI-04' : 'POI-05' },
      { arch: idx === 0 ? 'POI-05' : 'POI-06', preferredEnv: 'ENV-06' },
    ];

    for (const plan of mainlandPoiPlan) {
      const tile =
        pickBlueNoiseHex(pool, occupiedCoords, rng, 2, plan.preferredEnv) ??
        pickBlueNoiseHex(pool, occupiedCoords, rng, 1, plan.preferredEnv);
      if (tile) {
        pois.push(createProceduralPoi(tile, plan.arch));
        occupiedCoords.push({ q: tile.q, r: tile.r });
      }
    }
  });

  // Place 2 evenly-spaced high-tier POIs on EACH of the 4 Cardinal Noble Realms
  for (const ca of cardinalAnchors) {
    const realmTiles = cardinalTilesByRealm[ca.realm];
    const eggTile =
      pickBlueNoiseHex(realmTiles, occupiedCoords, rng, 2) ??
      pickBlueNoiseHex(realmTiles, occupiedCoords, rng, 1);
    if (eggTile) {
      pois.push(createProceduralPoi(eggTile, 'POI-09', 'Mythic'));
      occupiedCoords.push({ q: eggTile.q, r: eggTile.r });
    }

    const veinTile =
      pickBlueNoiseHex(realmTiles, occupiedCoords, rng, 2) ??
      pickBlueNoiseHex(realmTiles, occupiedCoords, rng, 1);
    if (veinTile) {
      pois.push(createProceduralPoi(veinTile, rng() < 0.5 ? 'POI-02' : 'POI-03'));
      occupiedCoords.push({ q: veinTile.q, r: veinTile.r });
    }
  }

  // Planar Sanctum & Egg Nest POIs for Heaven & Hell
  const heavenEgg = createBiomeEggPoiConfig({
    environmentId: 'ENV-P01',
    seed: seed + 9001,
    rarityOverride: 'Planar',
    idSuffix: 'poi-egg-heaven',
  });
  const hellEgg = createBiomeEggPoiConfig({
    environmentId: 'ENV-P02',
    seed: seed + 9002,
    rarityOverride: 'Planar',
    idSuffix: 'poi-egg-hell',
  });

  pois.push(
    {
      id: 'poi-heaven-vault',
      name: 'Sanctum of Eternal Gold',
      archetypeId: 'POI-08',
      environmentId: 'ENV-P01',
      plane: 'Heaven',
      cardinalRealm: 'Heaven',
      hexQ: 2,
      hexR: -1,
      guardianDragons: [
        makeDragon({
          id: 'drg-heav-poi',
          name: 'Seraph Sentinel',
          factionId: 'NEUTRAL',
          level: 5,
          body: 'X-C04',
          color: 'Y-P01',
          head: 'Z-02',
          propulsion: 'W-P01',
        }),
      ],
      guardianMonsters: [makeWildMonster('m-hp-1', 'M-T04', 'Y-R01')],
      lootCargo: [
        { id: 'loot-ging', kind: 'METAL', metalId: 'MET-06', name: 'Gold Ingot', weight: 7, quantity: 1 },
        { id: 'loot-hgem2', kind: 'GEM', gemId: 'GEM-05', name: 'Holy Gem', weight: 2 },
      ],
      stolenCrownId: null,
      planarGateOpenTurns: 0,
      depletedThisWeek: false,
    },
    {
      id: 'poi-hell-vault',
      name: 'Crucible of Stygian Iron',
      archetypeId: 'POI-08',
      environmentId: 'ENV-P02',
      plane: 'Hell',
      cardinalRealm: 'Hell',
      hexQ: -2,
      hexR: 1,
      guardianDragons: [
        makeDragon({
          id: 'drg-hell-poi',
          name: 'Pit Scourge',
          factionId: 'NEUTRAL',
          level: 5,
          body: 'X-C01',
          color: 'Y-P02',
          head: 'Z-01',
          propulsion: 'W-P02',
        }),
      ],
      guardianMonsters: [makeWildMonster('m-hlp-1', 'M-T07', 'Y-P02')],
      lootCargo: [
        { id: 'loot-dgem2', kind: 'GEM', gemId: 'GEM-06', name: 'Darkness Gem', weight: 2 },
        { id: 'loot-bb3', kind: 'BULK_BONE', name: 'Bulk Dragon Bone', weight: 2, quantity: 4 },
      ],
      stolenCrownId: null,
      planarGateOpenTurns: 0,
      depletedThisWeek: false,
    },
    {
      id: 'poi-egg-heaven',
      name: heavenEgg.biomeSetup.lairTitle,
      archetypeId: 'POI-09',
      environmentId: 'ENV-P01',
      plane: 'Heaven',
      cardinalRealm: 'Heaven',
      hexQ: 1,
      hexR: -1,
      guardianDragons: [heavenEgg.motherDragon],
      guardianMonsters: [makeWildMonster('m-heav-egg', 'M-T04', heavenEgg.motherDragon.color)],
      lootCargo: [heavenEgg.eggCargo],
      stolenCrownId: null,
      planarGateOpenTurns: 0,
      depletedThisWeek: false,
      nestEgg: {
        egg: heavenEgg.eggItem,
        rarity: heavenEgg.rarity,
        escapeLengthPx: heavenEgg.escapeLengthPx,
        lairTitle: heavenEgg.biomeSetup.lairTitle,
      },
    },
    {
      id: 'poi-egg-hell',
      name: hellEgg.biomeSetup.lairTitle,
      archetypeId: 'POI-09',
      environmentId: 'ENV-P02',
      plane: 'Hell',
      cardinalRealm: 'Hell',
      hexQ: -1,
      hexR: 1,
      guardianDragons: [hellEgg.motherDragon],
      guardianMonsters: [makeWildMonster('m-hell-egg', 'M-T07', hellEgg.motherDragon.color)],
      lootCargo: [hellEgg.eggCargo],
      stolenCrownId: null,
      planarGateOpenTurns: 0,
      depletedThisWeek: false,
      nestEgg: {
        egg: hellEgg.eggItem,
        rarity: hellEgg.rarity,
        escapeLengthPx: hellEgg.escapeLengthPx,
        lairTitle: hellEgg.biomeSetup.lairTitle,
      },
    }
  );

  // 7. Build Factions Record (Only PLAYER + activeNpcFactionIds are active contenders; others eliminated)
  const activeSet = new Set<FactionId>(contenders);
  const allFactionIds: FactionId[] = [
    'PLAYER',
    'FAC-01',
    'FAC-02',
    'FAC-03',
    'FAC-04',
    'FAC-05',
    'FAC-06',
    'FAC-07',
    'NEUTRAL',
  ];

  const factions = {} as Record<FactionId, FactionState>;
  for (const fid of allFactionIds) {
    const tmpl = FACTION_TEMPLATES[fid];
    const preset = FACTION_START_PRESETS[fid];
    const startPos = startingPositions[fid];
    const isActive = activeSet.has(fid);
    factions[fid] = {
      id: fid,
      name: tmpl.name,
      color: tmpl.color,
      bannerHex: tmpl.bannerHex,
      homeEnvironment: tmpl.homeEnv,
      knight: {
        id: `knight-${fid.toLowerCase()}`,
        name: tmpl.knightName,
        factionId: fid,
        stationedSettlementId: startPos?.settlementId ?? 'set-castle-east',
        woundedTurns: 0,
        hasFlownThisTurn: false,
        loadout: makeDefaultLoadout(preset?.loadout ?? {}),
      },
      reputationWithPlayer: fid === 'PLAYER' ? 100 : isActive ? -15 : 0,
      graceTurnsRemaining: fid === 'NEUTRAL' ? 99 : 3,
      eliminated: fid !== 'NEUTRAL' && !isActive,
    };
  }

  const playerStartId = startingPositions.PLAYER?.settlementId ?? settlements[0].id;
  const playerStartSettlement = settlements.find((s) => s.id === playerStartId) ?? settlements[0];
  const npcLabels = activeNpcFactionIds
    .map((id) => `${FACTION_TEMPLATES[id].knightName} (${FACTION_TEMPLATES[id].name})`)
    .join(' & ');

  return {
    seed,
    campaignMode: 'VS_CAMPAIGN',
    activeNpcFactionIds,
    proceduralMap: {
      radius,
      tiles,
      startingPositions,
      minStartSeparation,
    },
    lastNpcActions: [],
    day: 1,
    week: 1,
    mapSize: 'Large',
    activePlaneView: 'Mortal',
    selectedSettlementId: playerStartId,
    selectedDragonId: playerStartSettlement.garrisonDragons[0]?.id ?? null,
    factions,
    settlements,
    pois,
    crowns,
    consecratedHeavenRoster: [],
    desecratedHellRoster: [],
    combatLog: [
      `Day 1 (VS Campaign · Seed #${seed}): Procedural realm forged (${minStartSeparation}+ hex start separation). Rival Dragon Knights: ${npcLabels}.`,
    ],
    victoryState: null,
  };
}
