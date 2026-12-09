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
  createCustomCompactShatterPixelFxModule,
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
    // Fire (Crimson)
    breathFxId: 'joust-breath/Y-C01',
    impactFxId: 'explosions/small-explosion',
    auraFxId: 'status/burning',
    palette: [
      '#3B0A0D',
      '#6E1414',
      '#991B1B',
      '#C92424',
      '#E03E24',
      '#FF6B1A',
      '#FF9E44',
      '#FFD2A6',
      '#FFFFFF',
    ],
  },
  'Y-C02': {
    // Ice (Glacier Cyan)
    breathFxId: 'joust-breath/Y-C02',
    impactFxId: 'joust-impact/cryo-glint',
    auraFxId: 'status/frozen',
    palette: [
      '#1E4E6E',
      '#1D628B',
      '#2B7AA8',
      '#3B9CD1',
      '#5EC8F2',
      '#84D9FA',
      '#A8E8FF',
      '#C9F4FF',
      '#FFFFFF',
    ],
  },
  'Y-C03': {
    // Lightning (Storm Slate + Electric Yellow Arcs)
    breathFxId: 'joust-breath/Y-C03',
    impactFxId: 'lightning/zap-hit',
    auraFxId: 'lightning/electrified',
    palette: [
      '#1E2438',
      '#2B354F',
      '#394768',
      '#4A5C82',
      '#6478A3',
      '#94A8CC',
      '#FFE838',
      '#FFF380',
      '#FFFFF0',
    ],
  },
  'Y-C04': {
    // Acid (Blight Lime)
    breathFxId: 'joust-breath/Y-C04',
    impactFxId: 'nature/acid-splash',
    auraFxId: 'status/poisoned',
    palette: [
      '#162614',
      '#1D3B1E',
      '#24592B',
      '#2B7A3D',
      '#4DA635',
      '#70D624',
      '#8EFF1A',
      '#E8FF99',
      '#FFFFFF',
    ],
  },
  'Y-R01': {
    // Holy (Sun-Gold)
    breathFxId: 'joust-breath/Y-R01',
    impactFxId: 'holy/smite',
    auraFxId: 'holy/blessing',
    palette: [
      '#5C3A08',
      '#7D510D',
      '#A66E14',
      '#CF9622',
      '#F5C542',
      '#FAD66B',
      '#FFF3A1',
      '#FFF9CC',
      '#FFFFFF',
    ],
  },
  'Y-R02': {
    // Dark (Umbral Pitch)
    breathFxId: 'joust-breath/Y-R02',
    impactFxId: 'shadow/dark-explosion',
    auraFxId: 'shadow/curse',
    palette: [
      '#0A0612',
      '#150C26',
      '#201136',
      '#2B1747',
      '#472673',
      '#5B3687',
      '#7A3EB8',
      '#C77DFF',
      '#F3E8FF',
    ],
  },
  'Y-R03': {
    // Arcane (Aether Magenta)
    breathFxId: 'joust-breath/Y-R03',
    impactFxId: 'arcane/mana-burst',
    auraFxId: 'arcane/rune-circle',
    palette: [
      '#2A0F4D',
      '#461775',
      '#6B21A8',
      '#9333EA',
      '#B84BF2',
      '#D946EF',
      '#E879F9',
      '#80FFEA',
      '#FFFFFF',
    ],
  },
  'Y-R04': {
    // Ghost (Spectral Mint)
    breathFxId: 'joust-breath/Y-R04',
    impactFxId: 'shadow/soul-drain',
    auraFxId: 'critters/wisp',
    palette: [
      '#164E63',
      '#1B6477',
      '#247B8B',
      '#349999',
      '#47B8A6',
      '#6EE7B7',
      '#A7F3D0',
      '#ECFEFF',
      '#FFFFFF',
    ],
  },
  'Y-M01': {
    // Skeleton (Ash-Ivory)
    breathFxId: 'joust-breath/Y-M01',
    impactFxId: 'joust-impact/bone-burst',
    auraFxId: 'shadow/necro-skulls',
    palette: [
      '#1C1917',
      '#38332E',
      '#5C554D',
      '#8C8479',
      '#B5AEA1',
      '#D6D1C4',
      '#EAE6DC',
      '#FAF7F0',
      '#2DD4BF',
    ],
  },
  'Y-M02': {
    // Star Void (Cosmic Indigo with #B8B5FF outline)
    breathFxId: 'joust-breath/Y-M02',
    impactFxId: 'explosions/implosion',
    auraFxId: 'shadow/black-hole',
    palette: [
      '#0D0B1E',
      '#14112E',
      '#1E1A45',
      '#2D2766',
      '#4338CA',
      '#6366F1',
      '#818CF8',
      '#B8B5FF',
      '#FFFFFF',
    ],
  },
  'Y-M03': {
    // Metal (Chrome-Steel)
    breathFxId: 'joust-breath/Y-M03',
    impactFxId: 'impacts/heavy-landing',
    auraFxId: 'scifi/force-field',
    palette: [
      '#1E293B',
      '#334155',
      '#475569',
      '#64748B',
      '#94A3B8',
      '#CBD5E1',
      '#E2E8F0',
      '#F8FAFC',
      '#FFFFFF',
    ],
  },
  'Y-M04': {
    // Dual-Element (Tiger Stripe)
    breathFxId: 'joust-breath/Y-M04',
    impactFxId: 'explosions/firework-burst',
    auraFxId: 'status/rage',
    palette: [
      '#1E1B18',
      '#5C1313',
      '#8F1D1D',
      '#C92424',
      '#E03E24',
      '#FF6B1A',
      '#FFB72B',
      '#FFE838',
      '#FFFFFF',
    ],
  },
  'Y-P01': {
    // Angel (Alabaster & Radiant Gold)
    breathFxId: 'joust-breath/Y-P01',
    impactFxId: 'holy/smite',
    auraFxId: 'holy/halo',
    palette: [
      '#8C6D1F',
      '#B38F2D',
      '#D6B247',
      '#E8D382',
      '#F5E8B8',
      '#FAF8F5',
      '#FDE047',
      '#FEF9C3',
      '#FFFFFF',
    ],
  },
  'Y-P02': {
    // Demon (Obsidian Magma)
    breathFxId: 'joust-breath/Y-P02',
    impactFxId: 'shadow/dark-explosion',
    auraFxId: 'shadow/necro-skulls',
    palette: [
      '#090508',
      '#1A060B',
      '#2A0810',
      '#590D22',
      '#9E1438',
      '#E11D48',
      '#FF5A1F',
      '#FF9E00',
      '#FFFFFF',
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

stockEffects['joust-impact/cryo-glint'] =
  createCustomCompactShatterPixelFxModule('CRYO_GLINT');
stockEffects['joust-impact/bone-burst'] =
  createCustomCompactShatterPixelFxModule('BONE_BURST');
stockEffects['joust-impact/alchemical-pop'] =
  createCustomCompactShatterPixelFxModule('ALCHEMICAL_POP');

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
    hazardFxId: 'joust-impact/cryo-glint',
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
