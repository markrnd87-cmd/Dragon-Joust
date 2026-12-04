/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Deterministic mapping between Dragon Joust v3.1 domain axes (14 Y-Axis Dragon ColorSlotIds,
 * 4 Z-Axis Head Breath Geometries, 4 LH-Axis Left-Hand Relics, 4 W-Axis Noble Aura Wakes,
 * 4 WP-Axis Rider Weapons, 8 EnvironmentIds, 8 PoiArchetypeIds, and 10 LairArchetypeIds)
 * and both the 244 stock procedural effects from patch-gg/pixelfx PLUS Dragon Joust's
 * hitbox-locked Falling-Sand Custom PixelFX Modules (`joust-breath/*` and `joust-ability/*`).
 */

import {
  categories as stockCategories,
  effects as stockEffects,
  PixelFxCategory,
} from 'pixelfx/fx/index';
import { PixelFxModule } from 'pixelfx';
import {
  createCustomBiomeWeatherPixelFxModule,
  createCustomBreathPixelFxModule,
  createCustomNobleAuraPixelFxModule,
  createCustomRelicPixelFxModule,
  createCustomWeaponClashPixelFxModule,
} from './customJoustPixelFx';
import {
  ALL_HEX_TERRAIN_KEYS,
  createHexTerrainPixelFxModule,
  getHexTerrainPixelFxId,
} from './hexTilePixelFx';
import {
  ALL_POI_ARCHETYPES,
  createPoiSpritePixelFxModule,
  getPoiSpritePixelFxId,
} from './poiSpritePixelFx';
import {
  ALL_LAIR_ARCHETYPES,
  createLairSpritePixelFxModule,
  getLairSpritePixelFxId,
} from './lairSpritePixelFx';
import {
  createTitleScreenPixelFxModule,
  TITLE_PIXELFX_ID,
} from './titleScreenPixelFx';
import {
  ColorSlotId,
  EnvironmentId,
  HeadSlotId,
  LairArchetypeId,
  LeftHandFormId,
  PoiArchetypeId,
  PropulsionSlotId,
  WeaponSlotId,
} from './types';

export type { PixelFxCategory };

export interface DragonColorPixelFxProfile {
  breathFxId: string;
  impactFxId: string;
  auraFxId: string;
  palette: string[];
}

/**
 * Maps each of the 14 Y-Axis Dragon ColorSlotIds (Y-C01..Y-P02) to its hitbox-locked
 * falling-sand custom breath module (`joust-breath/Y-*`), impact module, status aura module,
 * and 9-step color ramp.
 */
export const DRAGON_COLOR_PIXELFX: Record<ColorSlotId, DragonColorPixelFxProfile> = {
  'Y-C01': {
    // Crimson (Fire)
    breathFxId: 'joust-breath/Y-C01',
    impactFxId: 'explosions/small-explosion',
    auraFxId: 'status/burning',
    palette: [
      '#3b0a0a',
      '#6e1414',
      '#a81c1c',
      '#dc2626',
      '#f97316',
      '#fb923c',
      '#facc15',
      '#fef08a',
      '#ffffff',
    ],
  },
  'Y-C02': {
    // Cobalt (Frost)
    breathFxId: 'joust-breath/Y-C02',
    impactFxId: 'ice/ice-shatter',
    auraFxId: 'status/frozen',
    palette: [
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
  },
  'Y-C03': {
    // Gold (Lightning)
    breathFxId: 'joust-breath/Y-C03',
    impactFxId: 'lightning/zap-hit',
    auraFxId: 'lightning/electrified',
    palette: [
      '#3b2306',
      '#713f12',
      '#a16207',
      '#ca8a04',
      '#eab308',
      '#facc15',
      '#fde047',
      '#fef9c3',
      '#ffffff',
    ],
  },
  'Y-C04': {
    // Emerald (Venom / Acid)
    breathFxId: 'joust-breath/Y-C04',
    impactFxId: 'nature/acid-splash',
    auraFxId: 'status/poisoned',
    palette: [
      '#052e16',
      '#14532d',
      '#166534',
      '#16a34a',
      '#22c55e',
      '#4ade80',
      '#86efac',
      '#dcfce7',
      '#ffffff',
    ],
  },
  'Y-R01': {
    // Holy (Radiant Light)
    breathFxId: 'joust-breath/Y-R01',
    impactFxId: 'holy/smite',
    auraFxId: 'holy/blessing',
    palette: [
      '#451a03',
      '#78350f',
      '#b45309',
      '#d97706',
      '#f59e0b',
      '#fbbf24',
      '#fde68a',
      '#fef3c7',
      '#ffffff',
    ],
  },
  'Y-R02': {
    // Dark (Shadow Abyss)
    breathFxId: 'joust-breath/Y-R02',
    impactFxId: 'shadow/dark-explosion',
    auraFxId: 'shadow/curse',
    palette: [
      '#18042c',
      '#2e1065',
      '#4c1d95',
      '#6d28d9',
      '#8b5cf6',
      '#a78bfa',
      '#c4b5fd',
      '#ede9fe',
      '#ffffff',
    ],
  },
  'Y-R03': {
    // Arcane (Mystic Beam)
    breathFxId: 'joust-breath/Y-R03',
    impactFxId: 'arcane/mana-burst',
    auraFxId: 'arcane/rune-circle',
    palette: [
      '#1e1b4b',
      '#312e81',
      '#3730a3',
      '#4f46e5',
      '#6366f1',
      '#818cf8',
      '#a5b4fc',
      '#e0e7ff',
      '#ffffff',
    ],
  },
  'Y-R04': {
    // Ghost (Spectral Soul-Chill)
    breathFxId: 'joust-breath/Y-R04',
    impactFxId: 'shadow/soul-drain',
    auraFxId: 'critters/wisp',
    palette: [
      '#042f2e',
      '#134e4a',
      '#115e59',
      '#0f766e',
      '#14b8a6',
      '#2dd4bf',
      '#5eead4',
      '#99f6e4',
      '#ffffff',
    ],
  },
  'Y-M01': {
    // Skeleton (Necrotic Bone)
    breathFxId: 'joust-breath/Y-M01',
    impactFxId: 'spawn/shatter-death',
    auraFxId: 'shadow/necro-skulls',
    palette: [
      '#1c1917',
      '#292524',
      '#44403c',
      '#57534e',
      '#78716c',
      '#a8a29e',
      '#d6d3d1',
      '#e7e5e4',
      '#ffffff',
    ],
  },
  'Y-M02': {
    // Star Void (Cosmic Gravity)
    breathFxId: 'joust-breath/Y-M02',
    impactFxId: 'explosions/implosion',
    auraFxId: 'shadow/black-hole',
    palette: [
      '#0f0728',
      '#1e1b4b',
      '#312e81',
      '#4338ca',
      '#6366f1',
      '#818cf8',
      '#a5b4fc',
      '#e0e7ff',
      '#ffffff',
    ],
  },
  'Y-M03': {
    // Metal (Molten Iron / Slag)
    breathFxId: 'joust-breath/Y-M03',
    impactFxId: 'impacts/heavy-landing',
    auraFxId: 'scifi/force-field',
    palette: [
      '#18181b',
      '#27272a',
      '#3f3f46',
      '#52525b',
      '#71717a',
      '#a1a1aa',
      '#d4d4d8',
      '#f4f4f5',
      '#ffffff',
    ],
  },
  'Y-M04': {
    // Tiger Stripe (Dual-Color Hybrid)
    breathFxId: 'joust-breath/Y-M04',
    impactFxId: 'explosions/firework-burst',
    auraFxId: 'status/rage',
    palette: [
      '#431407',
      '#7c2d12',
      '#9a3412',
      '#c2410c',
      '#ea580c',
      '#f97316',
      '#fb923c',
      '#fdba74',
      '#ffffff',
    ],
  },
  'Y-P01': {
    // Angel (Sacred Celestial Light)
    breathFxId: 'joust-breath/Y-P01',
    impactFxId: 'holy/smite',
    auraFxId: 'holy/halo',
    palette: [
      '#422006',
      '#713f12',
      '#a16207',
      '#eab308',
      '#facc15',
      '#fde047',
      '#fef08a',
      '#fef9c3',
      '#ffffff',
    ],
  },
  'Y-P02': {
    // Demon (Hellfire)
    breathFxId: 'joust-breath/Y-P02',
    impactFxId: 'shadow/dark-explosion',
    auraFxId: 'shadow/necro-skulls',
    palette: [
      '#2e0518',
      '#500724',
      '#881337',
      '#be123c',
      '#e11d48',
      '#f43f5e',
      '#fb7185',
      '#fda4af',
      '#ffffff',
    ],
  },
};

/**
 * Maps Rider Weapons to their hitbox-locked falling-sand custom melee PixelFX module.
 */
export const WEAPON_PIXELFX: Record<WeaponSlotId, string> = {
  'WP-01': 'joust-ability/wp01-lance', // Sky-Lance
  'WP-02': 'joust-ability/wp02-bow', // Warbow
  'WP-03': 'joust-ability/wp03-flail', // Warhammer / Flail
  'WP-04': 'joust-ability/wp04-sword', // Broadsword
};

/**
 * Maps Rider Left-Hand Relics (LH-01..LH-04) to their hitbox-locked falling-sand custom PixelFX module.
 */
export const LEFT_HAND_PIXELFX: Record<LeftHandFormId, string> = {
  'LH-01': 'joust-ability/lh01-ward-shield',
  'LH-02': 'joust-ability/lh02-orbit-orbs',
  'LH-03': 'joust-ability/lh03-pillar-staff',
  'LH-04': 'joust-ability/lh04-javelin-bolt',
};

/**
 * Maps Noble Wingless Dragon Aura Wakes (W-A01..W-A04) to their custom serpentine wake PixelFX module.
 */
export const NOBLE_AURA_PIXELFX: Record<
  Extract<PropulsionSlotId, 'W-A01' | 'W-A02' | 'W-A03' | 'W-A04'>,
  string
> = {
  'W-A01': 'joust-ability/wa01-cloud-wake',
  'W-A02': 'joust-ability/wa02-sea-wake',
  'W-A03': 'joust-ability/wa03-wind-wake',
  'W-A04': 'joust-ability/wa04-rime-ash-wake',
};

/**
 * Returns the exact HeadSlotId (Z-01..Z-04) + ColorSlotId (Y-C01..Y-P02) custom breath effect ID.
 */
export function getDragonBreathPixelFxId(
  headSlot: HeadSlotId,
  colorSlot: ColorSlotId
): string {
  return `joust-breath/${headSlot}-${colorSlot}`;
}

// Register all custom Dragon Joust Breath & Ability PixelFX modules into PIXELFX_EFFECTS
const HEAD_SLOTS: HeadSlotId[] = ['Z-01', 'Z-02', 'Z-03', 'Z-04'];
const COLOR_SLOTS = Object.keys(DRAGON_COLOR_PIXELFX) as ColorSlotId[];

for (const colorSlot of COLOR_SLOTS) {
  const pal = DRAGON_COLOR_PIXELFX[colorSlot].palette;
  // Default head geometry per element for preview badges, plus all 4 explicit Z-01..Z-04 x Color combinations
  const defaultHead: HeadSlotId =
    colorSlot === 'Y-C03' || colorSlot === 'Y-R03'
      ? 'Z-02'
      : colorSlot === 'Y-M03'
      ? 'Z-03'
      : colorSlot === 'Y-C04' || colorSlot === 'Y-R04'
      ? 'Z-04'
      : 'Z-01';

  stockEffects[`joust-breath/${colorSlot}`] = createCustomBreathPixelFxModule(
    defaultHead,
    colorSlot,
    pal
  );

  for (const headSlot of HEAD_SLOTS) {
    stockEffects[`joust-breath/${headSlot}-${colorSlot}`] =
      createCustomBreathPixelFxModule(headSlot, colorSlot, pal);
  }
}

stockEffects['joust-breath/z01-cone'] = createCustomBreathPixelFxModule(
  'Z-01',
  'Y-C01',
  DRAGON_COLOR_PIXELFX['Y-C01'].palette
);
stockEffects['joust-breath/z02-beam'] = createCustomBreathPixelFxModule(
  'Z-02',
  'Y-C03',
  DRAGON_COLOR_PIXELFX['Y-C03'].palette
);
stockEffects['joust-breath/z03-mortar'] = createCustomBreathPixelFxModule(
  'Z-03',
  'Y-M03',
  DRAGON_COLOR_PIXELFX['Y-M03'].palette
);
stockEffects['joust-breath/z04-cloud'] = createCustomBreathPixelFxModule(
  'Z-04',
  'Y-C04',
  DRAGON_COLOR_PIXELFX['Y-C04'].palette
);

stockEffects['joust-ability/lh01-ward-shield'] = createCustomRelicPixelFxModule('LH-01');
stockEffects['joust-ability/lh02-orbit-orbs'] = createCustomRelicPixelFxModule('LH-02');
stockEffects['joust-ability/lh03-pillar-staff'] = createCustomRelicPixelFxModule('LH-03');
stockEffects['joust-ability/lh04-javelin-bolt'] = createCustomRelicPixelFxModule('LH-04');

stockEffects['joust-ability/wa01-cloud-wake'] = createCustomNobleAuraPixelFxModule('W-A01');
stockEffects['joust-ability/wa02-sea-wake'] = createCustomNobleAuraPixelFxModule('W-A02');
stockEffects['joust-ability/wa03-wind-wake'] = createCustomNobleAuraPixelFxModule('W-A03');
stockEffects['joust-ability/wa04-rime-ash-wake'] = createCustomNobleAuraPixelFxModule('W-A04');

stockEffects['joust-ability/wp01-lance'] = createCustomWeaponClashPixelFxModule('WP-01');
stockEffects['joust-ability/wp02-bow'] = createCustomWeaponClashPixelFxModule('WP-02');
stockEffects['joust-ability/wp03-flail'] = createCustomWeaponClashPixelFxModule('WP-03');
stockEffects['joust-ability/wp04-sword'] = createCustomWeaponClashPixelFxModule('WP-04');

const ALL_ENVIRONMENTS: EnvironmentId[] = [
  'ENV-01',
  'ENV-02',
  'ENV-03',
  'ENV-04',
  'ENV-05',
  'ENV-06',
  'ENV-P01',
  'ENV-P02',
];
for (const envId of ALL_ENVIRONMENTS) {
  stockEffects[`joust-weather/${envId}`] = createCustomBiomeWeatherPixelFxModule(envId);
}
for (const hexKey of ALL_HEX_TERRAIN_KEYS) {
  stockEffects[getHexTerrainPixelFxId(hexKey)] = createHexTerrainPixelFxModule(hexKey);
}
for (const poiId of ALL_POI_ARCHETYPES) {
  stockEffects[getPoiSpritePixelFxId(poiId)] = createPoiSpritePixelFxModule(poiId);
}
for (const lairId of ALL_LAIR_ARCHETYPES) {
  stockEffects[getLairSpritePixelFxId(lairId)] = createLairSpritePixelFxModule(lairId);
}
stockEffects[TITLE_PIXELFX_ID] = createTitleScreenPixelFxModule();

export const PIXELFX_EFFECTS = stockEffects;
export const PIXELFX_CATEGORIES: PixelFxCategory[] = [
  {
    id: 'joust-title',
    name: 'Title Screen Artwork FX',
    blurb: 'Landmark-mapped PixelFX animations for the Dragon Joust pixel-art title screen.',
  },
  {
    id: 'joust-breath',
    name: 'Joust Breath (Sand+Hitbox)',
    blurb: 'Hitbox-locked Z-01 Cone, Z-02 Beam, Z-03 Mortar & Z-04 Cloud dragon breaths with falling sand.',
  },
  {
    id: 'joust-ability',
    name: 'Joust Relics & Weapons',
    blurb: 'Hitbox-locked LH-01..LH-04 Relics, W-A01..W-A04 Noble Wakes & WP-01..WP-04 Weapons.',
  },
  {
    id: 'joust-weather',
    name: 'Joust Biome Weather',
    blurb: 'Original full-screen 300x170 biome weather effects for all 8 environments.',
  },
  {
    id: 'joust-hex',
    name: 'World Map Hex Terrain',
    blurb: 'Handcrafted animated pixel-art terrain hexes with 4 spatial variants per biome + Sea.',
  },
  {
    id: 'joust-poi',
    name: 'World Map POI Dioramas',
    blurb: 'Evocative 48x48 animated PixelFX & sand landmark sprites for every POI on the World Map.',
  },
  {
    id: 'joust-lair',
    name: 'Castles & Lair Dioramas',
    blurb: 'Handcrafted 56x56 animated PixelFX & sand sprites for all 10 Castles, Natural Lairs & Planar Citadels.',
  },
  ...stockCategories,
];

/**
 * Maps each of the 8 Environments to an original full-screen biome weather loop and hazard effect.
 */
export const ENVIRONMENT_PIXELFX: Record<
  EnvironmentId,
  { weatherFxId: string; hazardFxId: string }
> = {
  'ENV-01': {
    // Volcanic Caldera
    weatherFxId: 'joust-weather/ENV-01',
    hazardFxId: 'fire/meteor',
  },
  'ENV-02': {
    // Alpine Glacier
    weatherFxId: 'joust-weather/ENV-02',
    hazardFxId: 'ice/icicle-fall',
  },
  'ENV-03': {
    // Storm Peaks
    weatherFxId: 'joust-weather/ENV-03',
    hazardFxId: 'lightning/lightning-strike',
  },
  'ENV-04': {
    // Acid Canopy & Marsh
    weatherFxId: 'joust-weather/ENV-04',
    hazardFxId: 'nature/spore-burst',
  },
  'ENV-05': {
    // Pastoral Heartland
    weatherFxId: 'joust-weather/ENV-05',
    hazardFxId: 'weather/falling-leaves',
  },
  'ENV-06': {
    // Dragon Graveyard
    weatherFxId: 'joust-weather/ENV-06',
    hazardFxId: 'spawn/soul-rise',
  },
  'ENV-P01': {
    // Celestial Spire (Heaven)
    weatherFxId: 'joust-weather/ENV-P01',
    hazardFxId: 'holy/holy-pillar',
  },
  'ENV-P02': {
    // Brimstone Abyss (Hell)
    weatherFxId: 'joust-weather/ENV-P02',
    hazardFxId: 'shadow/shadow-flames',
  },
};

/**
 * Maps POI Archetypes to their signature pixelfx preview animation.
 */
export const POI_PIXELFX: Record<PoiArchetypeId, string> = {
  'POI-01': getPoiSpritePixelFxId('POI-01'), // Pastoral Village
  'POI-02': getPoiSpritePixelFxId('POI-02'), // Elemental Vein / Mine
  'POI-03': getPoiSpritePixelFxId('POI-03'), // Wild Dragon Roost
  'POI-04': getPoiSpritePixelFxId('POI-04'), // Holy Shrine / Cathedral
  'POI-05': getPoiSpritePixelFxId('POI-05'), // Unholy Altar / Rift
  'POI-06': getPoiSpritePixelFxId('POI-06'), // Dragon Graveyard
  'POI-07': getPoiSpritePixelFxId('POI-07'), // Mid-Sea Island Mini-Lair
  'POI-08': getPoiSpritePixelFxId('POI-08'), // Planar Vault / Sanctum
  'POI-09': getPoiSpritePixelFxId('POI-09'), // Egg-Stealing Dragon Nest / Brood-Lair
};

/**
 * Maps Lair & Castle Archetypes to their signature pixelfx preview animation.
 */
export const LAIR_PIXELFX: Record<LairArchetypeId, string> = {
  'LAIR-01': getLairSpritePixelFxId('LAIR-01'), // Highland Roost
  'LAIR-02': getLairSpritePixelFxId('LAIR-02'), // Forge Cavern
  'LAIR-03': getLairSpritePixelFxId('LAIR-03'), // Crypt Hollow
  'LAIR-04': getLairSpritePixelFxId('LAIR-04'), // Coastal Aerie
  'LAIR-05': getLairSpritePixelFxId('LAIR-05'), // Mortal Royal Castle
  'LAIR-06': getLairSpritePixelFxId('LAIR-06'), // Noble Breeding Lair
  'LAIR-07': getLairSpritePixelFxId('LAIR-07'), // Noble Realm Castle
  'LAIR-M01': getLairSpritePixelFxId('LAIR-M01'), // Mid-Sea Island Mini-Lair
  'LAIR-P01': getLairSpritePixelFxId('LAIR-P01'), // Kingdom of Heaven
  'LAIR-P02': getLairSpritePixelFxId('LAIR-P02'), // Kingdom of Hell
};

/**
 * Safely retrieves a pixelfx module by ID, falling back to 'joust-breath/Y-C01'.
 */
export function getPixelFxModule(fxId: string): PixelFxModule {
  return stockEffects[fxId] ?? stockEffects['joust-breath/Y-C01'];
}
