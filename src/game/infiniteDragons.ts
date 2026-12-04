/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon Joust — "Infinite Dragons" Endless Arcade Mode Generator
 *
 * Provides deterministic / seeded random generation for the parallel "Infinite Dragons" mode:
 * - Random 4-Axis Dragon (Body X, Color Y, Head Z, Propulsion W obeying Invariant P6)
 * - Random 4-Axis Rider Loadout (Weapon WP, Armour A, Helmet H, Left-Hand Relic LH, Material MAT)
 * - 4-Wave Random Dragon Arena Stages that automatically rotate to a new Biome Environment
 *   every 4 waves and respawn the player on a new random dragon upon death.
 */

import {
  ARMOUR_CATALOG,
  BODY_CATALOG,
  COLOR_CATALOG,
  ENVIRONMENT_CATALOG,
  GEM_CATALOG,
  HEAD_CATALOG,
  LEFT_HAND_CATALOG,
  MATERIAL_CATALOG,
  MONSTER_CATALOG,
  WEAPON_CATALOG,
} from './catalogs';
import { createDeterministicRng, GauntletWaveDescriptor } from './rules';
import {
  ArmourSlotId,
  BodySlotId,
  CargoItem,
  ColorSlotId,
  DragonEntity,
  EnvironmentId,
  GemElement,
  GemSlotId,
  HeadSlotId,
  HelmetSlotId,
  LeftHandFormId,
  MaterialSlotId,
  MonsterEntity,
  MonsterTypeId,
  PropulsionSlotId,
  RiderLoadout,
  WeaponSlotId,
} from './types';
import { makeDefaultLoadout, makeDragon } from './worldInit';

export const ALL_BODY_IDS: BodySlotId[] = [
  'X-C01',
  'X-C02',
  'X-C03',
  'X-C04',
  'X-N01',
  'X-N02',
  'X-N03',
  'X-N04',
];

export const ALL_COLOR_IDS: ColorSlotId[] = [
  'Y-C01',
  'Y-C02',
  'Y-C03',
  'Y-C04',
  'Y-R01',
  'Y-R02',
  'Y-R03',
  'Y-R04',
  'Y-M01',
  'Y-M02',
  'Y-M03',
  'Y-M04',
  'Y-P01',
  'Y-P02',
];

export const ALL_HEAD_IDS: HeadSlotId[] = ['Z-01', 'Z-02', 'Z-03', 'Z-04'];

export const COMMON_WING_IDS: PropulsionSlotId[] = [
  'W-W01',
  'W-W02',
  'W-W03',
  'W-W04',
];

export const NOBLE_BODY_TO_AURA: Record<
  'X-N01' | 'X-N02' | 'X-N03' | 'X-N04',
  PropulsionSlotId
> = {
  'X-N01': 'W-A01',
  'X-N02': 'W-A02',
  'X-N03': 'W-A03',
  'X-N04': 'W-A04',
};

export const ALL_ENVIRONMENT_IDS: EnvironmentId[] = [
  'ENV-01',
  'ENV-02',
  'ENV-03',
  'ENV-04',
  'ENV-05',
  'ENV-06',
  'ENV-P01',
  'ENV-P02',
];

export const ALL_WEAPON_IDS: WeaponSlotId[] = [
  'WP-01',
  'WP-02',
  'WP-03',
  'WP-04',
];

export const ALL_ARMOUR_IDS: ArmourSlotId[] = ['A-01', 'A-02', 'A-03', 'A-04'];

export const ALL_HELMET_IDS: HelmetSlotId[] = [
  'H-01',
  'H-02',
  'H-03',
  'H-04',
  'H-REG-01',
  'H-REG-02',
  'H-REG-03',
];

export const ALL_LEFT_HAND_IDS: LeftHandFormId[] = [
  'LH-01',
  'LH-02',
  'LH-03',
  'LH-04',
];

export const ALL_LEFT_ELEMENTS: GemElement[] = [
  'Fire',
  'Frost',
  'Lightning',
  'Venom',
  'Holy',
  'Dark',
  'Arcane',
  'Ghost',
];

export const ALL_MATERIAL_IDS: MaterialSlotId[] = [
  'MAT-01',
  'MAT-02',
  'MAT-03',
  'MAT-04',
];

export const ALL_GEM_IDS: GemSlotId[] = [
  'GEM-01',
  'GEM-02',
  'GEM-03',
  'GEM-04',
  'GEM-05',
  'GEM-06',
  'GEM-07',
  'GEM-08',
];

export const ALL_MONSTER_TYPE_IDS: MonsterTypeId[] = [
  'M-T01',
  'M-T02',
  'M-T03',
  'M-T04',
  'M-T05',
  'M-T06',
  'M-T07',
  'M-T08',
  'M-B01',
  'M-B02',
  'M-B03',
  'M-B04',
];

const RIDER_TITLES = [
  'Sir Ignis',
  'Valkyrie Astra',
  'Lord Vane',
  'Dame Seraphina',
  'Marshal Kaelen',
  'Duchess Nyx',
  'Warden Thorne',
  'Baroness Zephyr',
  'High Lancer Sol',
  'Dread Knight Malakor',
  'Tempest Rider Orin',
  'Star-Lancer Lyra',
];

const DRAGON_EPITHETS = [
  'Fang',
  'Cinder',
  'Vortex',
  'Scourge',
  'Apex',
  'Talon',
  'Eclipse',
  'Tempest',
  'Glaive',
  'Sovereign',
  'Bane',
  'Nova',
];

function pick<T>(rng: () => number, arr: readonly T[]): T {
  const idx = Math.min(arr.length - 1, Math.floor(rng() * arr.length));
  return arr[idx];
}

export interface RandomDragonRiderPair {
  dragon: DragonEntity;
  riderName: string;
  loadout: RiderLoadout;
}

/**
 * Generates a random 4-axis Dragon and random 4-axis Rider Loadout for Infinite Dragons mode.
 * Obeys Invariant P6 (Common bodies use Wing propulsion; Noble bodies use their Cardinal Aura).
 */
export function generateRandomDragonAndRider(
  rng: () => number,
  opts: {
    idPrefix?: string;
    level?: number;
    factionId?: 'PLAYER' | 'FAC-01' | 'FAC-02' | 'FAC-03' | 'FAC-04' | 'NEUTRAL';
  } = {}
): RandomDragonRiderPair {
  const body = pick(rng, ALL_BODY_IDS);
  const color = pick(rng, ALL_COLOR_IDS);
  const head = pick(rng, ALL_HEAD_IDS);

  const propulsion: PropulsionSlotId = BODY_CATALOG[body].isNoble
    ? NOBLE_BODY_TO_AURA[body as 'X-N01' | 'X-N02' | 'X-N03' | 'X-N04']
    : pick(rng, COMMON_WING_IDS);

  const nonHybridColors = ALL_COLOR_IDS.filter((c) => c !== color && c !== 'Y-M04');
  const dormantColor = pick(rng, nonHybridColors);
  const secondaryColor: ColorSlotId | undefined =
    color === 'Y-M04' ? dormantColor : undefined;

  const level = Math.max(1, Math.min(10, opts.level ?? (2 + Math.floor(rng() * 5))));
  const colorName = COLOR_CATALOG[color].name;
  const bodyName = BODY_CATALOG[body].name.split(' (')[0];
  const epithet = pick(rng, DRAGON_EPITHETS);

  const dragon = makeDragon({
    id: `${opts.idPrefix ?? 'inf-drg'}-${Math.floor(rng() * 1e9)}`,
    name: `${colorName} ${bodyName} ${epithet}`,
    factionId: opts.factionId ?? 'PLAYER',
    level,
    body,
    color,
    head,
    propulsion,
    dormantColor,
    secondaryColor,
  });

  const weapon = pick(rng, ALL_WEAPON_IDS);
  const weaponMaterial = pick(rng, ALL_MATERIAL_IDS);
  const armour = pick(rng, ALL_ARMOUR_IDS);
  const armourMaterial = pick(rng, ALL_MATERIAL_IDS);
  const helmet = pick(rng, ALL_HELMET_IDS);
  const helmetMaterial = pick(rng, ALL_MATERIAL_IDS);
  const leftHandForm = pick(rng, ALL_LEFT_HAND_IDS);
  const leftHandElement = pick(rng, ALL_LEFT_ELEMENTS);
  const leftHandMaterial = pick(rng, ALL_MATERIAL_IDS);

  const loadout = makeDefaultLoadout({
    weapon,
    weaponMaterial,
    armour,
    armourMaterial,
    helmet,
    helmetMaterial,
    leftHandForm,
    leftHandElement,
    leftHandMaterial,
    equippedCrownId: null,
  });

  const riderBase = pick(rng, RIDER_TITLES);
  const riderName = `${riderBase} (${MATERIAL_CATALOG[weaponMaterial].name} ${WEAPON_CATALOG[weapon].name.split(' ')[0]} · ${LEFT_HAND_CATALOG[leftHandForm].name.split(' ')[0]})`;

  return {
    dragon,
    riderName,
    loadout,
  };
}

/**
 * Generates a random Wingman Monster for an Infinite Dragons wave.
 */
export function generateRandomWingmanMonster(
  rng: () => number,
  stageNumber: number,
  waveIndex: number
): MonsterEntity {
  const typeId = pick(rng, ALL_MONSTER_TYPE_IDS);
  const spec = MONSTER_CATALOG[typeId];
  const primaryColor = pick(rng, ALL_COLOR_IDS);
  const isBoss = spec.isBoss || (waveIndex === 4 && stageNumber >= 2 && rng() < 0.45);
  const hp = Math.round(spec.baseHp * (isBoss && !spec.isBoss ? 1.5 : 1) * (1 + (stageNumber - 1) * 0.1));

  return {
    id: `inf-mon-${stageNumber}-${waveIndex}-${Math.floor(rng() * 1e6)}`,
    typeId,
    name: isBoss && !spec.isBoss ? `Apex ${spec.name}` : spec.name,
    primaryColor,
    bannerFactionId: 'NEUTRAL',
    assignedWaveSlot: Math.min(4, Math.max(1, waveIndex)) as 1 | 2 | 3 | 4,
    weight: spec.weight,
    hp,
    maxHp: hp,
    isBoss,
  };
}

export interface InfiniteArenaStageBundle {
  stageNumber: number;
  environmentId: EnvironmentId;
  title: string;
  waves: GauntletWaveDescriptor[];
  pickups: CargoItem[];
}

/**
 * Generates a 4-Wave Infinite Dragons Arena Stage in a new biome environment
 * (guaranteed different from `previousEnvironmentId` when transitioning between stages).
 */
export function generateInfiniteArenaStage(
  rng: () => number,
  stageNumber: number,
  previousEnvironmentId?: EnvironmentId
): InfiniteArenaStageBundle {
  const candidateEnvs = previousEnvironmentId
    ? ALL_ENVIRONMENT_IDS.filter((e) => e !== previousEnvironmentId)
    : ALL_ENVIRONMENT_IDS;
  const environmentId = pick(rng, candidateEnvs);
  const envName = ENVIRONMENT_CATALOG[environmentId].name;

  const baseEnemyLevel = Math.min(9, 2 + Math.floor((stageNumber - 1) * 0.8));

  const waves: GauntletWaveDescriptor[] = [1, 2, 3, 4].map((waveNum) => {
    const waveLv = Math.min(10, baseEnemyLevel + (waveNum === 4 ? 2 : Math.floor((waveNum - 1) * 0.5)));
    const pair = generateRandomDragonAndRider(rng, {
      idPrefix: `inf-enemy-s${stageNumber}-w${waveNum}`,
      level: waveLv,
      factionId: 'FAC-01',
    });

    const monsterCount = waveNum === 4 ? 2 : rng() < 0.65 ? 1 : 0;
    const wingmanMonsters: MonsterEntity[] = Array.from({ length: monsterCount }, () =>
      generateRandomWingmanMonster(rng, stageNumber, waveNum)
    );

    const riderType: GauntletWaveDescriptor['riderType'] =
      waveNum === 4 ? 'DRAGON_KNIGHT' : 'BONDED_ROYAL';

    return {
      waveIndex: waveNum,
      dragon: pair.dragon,
      riderType,
      riderName: pair.riderName,
      loadout: pair.loadout,
      wingmanMonsters,
    };
  });

  const gem1 = pick(rng, ALL_GEM_IDS);
  const gem2 = pick(rng, ALL_GEM_IDS);
  const pickups: CargoItem[] = [
    {
      id: `inf-sheep-1-s${stageNumber}`,
      kind: 'SHEEP',
      name: 'Arena Grazing Sheep',
      weight: 3,
    },
    {
      id: `inf-sheep-2-s${stageNumber}`,
      kind: 'SHEEP',
      name: 'Highland Wool Sheep',
      weight: 3,
    },
    {
      id: `inf-gem-1-s${stageNumber}`,
      kind: 'GEM',
      gemId: gem1,
      name: GEM_CATALOG[gem1].name,
      weight: 2,
    },
    {
      id: `inf-gem-2-s${stageNumber}`,
      kind: 'GEM',
      gemId: gem2,
      name: GEM_CATALOG[gem2].name,
      weight: 2,
    },
    {
      id: `inf-metal-s${stageNumber}`,
      kind: 'METAL',
      metalId: stageNumber % 2 === 0 ? 'MET-06' : 'MET-05',
      name: stageNumber % 2 === 0 ? 'Gold Ingot' : 'Silver Ingot',
      weight: 4,
      quantity: 1,
    },
  ];

  return {
    stageNumber,
    environmentId,
    title: `Infinite Dragons · Stage ${stageNumber}: ${envName}`,
    waves,
    pickups,
  };
}

export { createDeterministicRng };
