/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon-Joust V2 Engine — The 8×Element Royal Matrix & Always-On Sand-Physics Auras
 *
 * Implements:
 * - 8 Fantasy Races (`FantasyRace` 0..7): Human, Elf, Dwarf, Orc, Dogman, Minotaur, Birdman, Pterodactyl Man
 * - 4 Feudal Ranks (`FeudalRank` 1..4): Knight (10px), Baron (13px), Duke (16px), Monarch (20px)
 * - Universal 6×8 Humanoid Body Rig (`UNIVERSAL_HUMANOID_BODY_6X8`) + 8 Swappable 6×5 Racial Head Masks (`RACIAL_HEAD_MASKS_6X5`)
 * - Dynamic Elemental Palette Tinting (`0=Transparent, 1=Dark Outline, 2=Elemental Armor/Scale Base, 3=Skin/Fur/Feather Midtone, 4=Elemental Glow/Crown Highlight`)
 * - 8 Distinct Always-On Same-Element Sand-Physics Auras (`updateRacialSandAura` & `applyRacialSandAuraToWorkbookMatrix`)
 */

import {
  CELL_OWNER_NEUTRAL,
  CellMat,
  hexToAbgr,
  MAT_PROPS,
  WorkbookSandMatrix,
} from '../../simulation/WorkbookSandMatrix';
import { ElementType, MoveArchetype, SandWorld } from '../core/SandWorld';
import { SpritePixel } from './SpriteMaskStamp';

export { ElementType };

export enum FantasyRace {
  HUMAN = 0, // Orbiting Shield Aura (Centripetal ring)
  ELF = 1, // Surface Tension / Lightfoot Aura (Walks on matching sand/liquids)
  DWARF = 2, // Crystallize / Forge Aura (Hardens matching sand underfoot into solid stone/ice)
  ORC = 3, // Combustion / Repulsor Aura (Violent outward blast + extends particle lifespan)
  DOGMAN = 4, // Subterranean Burrow Aura (Fluidizes matching sand to swim/tunnel through dunes)
  MINOTAUR = 5, // Seismic Eruption Aura (Heavy landings launch twin vertical geysers of matching sand)
  BIRDMAN = 6, // Vortex Updraft Aura (Rising thermal tornado of matching sand + low-gravity glide)
  PTERODACTYL_MAN = 7, // Slipstream Jet Aura (Accelerates matching sand into a horizontal railgun stream)
}

export const FANTASY_RACE_NAMES: Record<FantasyRace, string> = {
  [FantasyRace.HUMAN]: 'Human',
  [FantasyRace.ELF]: 'Elf',
  [FantasyRace.DWARF]: 'Dwarf',
  [FantasyRace.ORC]: 'Orc',
  [FantasyRace.DOGMAN]: 'Dogman',
  [FantasyRace.MINOTAUR]: 'Minotaur',
  [FantasyRace.BIRDMAN]: 'Birdman',
  [FantasyRace.PTERODACTYL_MAN]: 'Pterodactyl Man',
};

export const FANTASY_RACE_AURA_NAMES: Record<FantasyRace, string> = {
  [FantasyRace.HUMAN]: 'Orbiting Shield Aura',
  [FantasyRace.ELF]: 'Surface-Tension Lightfoot Aura',
  [FantasyRace.DWARF]: 'Crystallize Forge Aura',
  [FantasyRace.ORC]: 'Combustion Repulsor Aura',
  [FantasyRace.DOGMAN]: 'Subterranean Burrow Aura',
  [FantasyRace.MINOTAUR]: 'Seismic Eruption Aura',
  [FantasyRace.BIRDMAN]: 'Vortex Updraft Aura',
  [FantasyRace.PTERODACTYL_MAN]: 'Slipstream Jet Aura',
};

export interface FantasyRaceSpec {
  race: FantasyRace;
  name: string;
  auraName: string;
}

export const FANTASY_RACE_SPECS: Record<FantasyRace, FantasyRaceSpec> = {
  [FantasyRace.HUMAN]: {
    race: FantasyRace.HUMAN,
    name: FANTASY_RACE_NAMES[FantasyRace.HUMAN],
    auraName: FANTASY_RACE_AURA_NAMES[FantasyRace.HUMAN],
  },
  [FantasyRace.ELF]: {
    race: FantasyRace.ELF,
    name: FANTASY_RACE_NAMES[FantasyRace.ELF],
    auraName: FANTASY_RACE_AURA_NAMES[FantasyRace.ELF],
  },
  [FantasyRace.DWARF]: {
    race: FantasyRace.DWARF,
    name: FANTASY_RACE_NAMES[FantasyRace.DWARF],
    auraName: FANTASY_RACE_AURA_NAMES[FantasyRace.DWARF],
  },
  [FantasyRace.ORC]: {
    race: FantasyRace.ORC,
    name: FANTASY_RACE_NAMES[FantasyRace.ORC],
    auraName: FANTASY_RACE_AURA_NAMES[FantasyRace.ORC],
  },
  [FantasyRace.DOGMAN]: {
    race: FantasyRace.DOGMAN,
    name: FANTASY_RACE_NAMES[FantasyRace.DOGMAN],
    auraName: FANTASY_RACE_AURA_NAMES[FantasyRace.DOGMAN],
  },
  [FantasyRace.MINOTAUR]: {
    race: FantasyRace.MINOTAUR,
    name: FANTASY_RACE_NAMES[FantasyRace.MINOTAUR],
    auraName: FANTASY_RACE_AURA_NAMES[FantasyRace.MINOTAUR],
  },
  [FantasyRace.BIRDMAN]: {
    race: FantasyRace.BIRDMAN,
    name: FANTASY_RACE_NAMES[FantasyRace.BIRDMAN],
    auraName: FANTASY_RACE_AURA_NAMES[FantasyRace.BIRDMAN],
  },
  [FantasyRace.PTERODACTYL_MAN]: {
    race: FantasyRace.PTERODACTYL_MAN,
    name: FANTASY_RACE_NAMES[FantasyRace.PTERODACTYL_MAN],
    auraName: FANTASY_RACE_AURA_NAMES[FantasyRace.PTERODACTYL_MAN],
  },
};

export enum FeudalRank {
  KNIGHT = 1, // Aura Radius: 10px | Force Mult: 1.0x | No Crown
  BARON = 2, // Aura Radius: 13px | Force Mult: 1.25x | Bronze Circlet
  DUKE = 3, // Aura Radius: 16px | Force Mult: 1.5x | Silver Crest
  MONARCH = 4, // Aura Radius: 20px | Force Mult: 2.0x | Golden Sovereign Crown
}

export const FEUDAL_RANK_NAMES: Record<FeudalRank, string> = {
  [FeudalRank.KNIGHT]: 'Knight',
  [FeudalRank.BARON]: 'Baron',
  [FeudalRank.DUKE]: 'Duke',
  [FeudalRank.MONARCH]: 'Monarch',
};

export interface PrimordialRelic {
  id: string;
  name: string;
  emittedMaterialId: number; // e.g., MatId.FIRE, MatId.RIME_ICE, MatId.VENOM_ACID
  spawnRatePerTick: number; // Passively trickles matching sand into the rider's aura!
}

export interface RunedWeapon {
  id: string;
  name: string;
  projectileMaterialId: number;
  trailMaterialId: number;
  muzzleSpeed: number;
  baseDamage: number;
}

export interface RPGProfile {
  race: FantasyRace;
  nativeElement: ElementType;
  /** Bitmask of elements the rider's aura can manipulate (starts as nativeElement; absorbs rival elements in Royal Duels) */
  attunedElementsMask: number;
  feudalRank: FeudalRank;
  equippedRelic: PrimordialRelic | null;
  equippedWeapon: RunedWeapon | null;
  /** 1 = Fledgling, 2 = War-Mount, 3 = Elder Noble Serpent (360° Snake.io flight) */
  mountEvolutionTier: 1 | 2 | 3;
}

export function getAuraRadiusForRank(rank: FeudalRank): number {
  switch (rank) {
    case FeudalRank.KNIGHT:
      return 10;
    case FeudalRank.BARON:
      return 13;
    case FeudalRank.DUKE:
      return 16;
    case FeudalRank.MONARCH:
    default:
      return 20;
  }
}

export function getForceMultForRank(rank: FeudalRank): number {
  switch (rank) {
    case FeudalRank.KNIGHT:
      return 1.0;
    case FeudalRank.BARON:
      return 1.25;
    case FeudalRank.DUKE:
      return 1.5;
    case FeudalRank.MONARCH:
    default:
      return 2.0;
  }
}

export function createDefaultRPGProfile(
  race: FantasyRace = FantasyRace.HUMAN,
  nativeElement: ElementType = ElementType.FIRE,
  feudalRank: FeudalRank = FeudalRank.KNIGHT
): RPGProfile {
  return {
    race,
    nativeElement,
    attunedElementsMask: nativeElement,
    feudalRank,
    equippedRelic: null,
    equippedWeapon: null,
    mountEvolutionTier: 1,
  };
}

// ============================================================================
// UNIVERSAL 6x8 HUMANOID BODY + 8 SWAPPABLE 6x5 RACIAL HEAD MASKS
// Greyscale Palette Indices:
// 0 = Transparent
// 1 = Dark Outline
// 2 = Elemental Armor / Scale Base
// 3 = Skin / Fur / Feather Midtone
// 4 = Elemental Glow / Crown Highlight
// ============================================================================

export const UNIVERSAL_HUMANOID_BODY_6X8 = new Uint8Array([
  0, 1, 2, 2, 1, 0, // Neck / Collar
  1, 4, 2, 2, 4, 1, // Pauldrons + Cuirass
  1, 3, 2, 2, 3, 1, // Arms + Chestplate
  0, 1, 4, 4, 1, 0, // Elemental Belt / Sash
  0, 1, 2, 2, 1, 0, // Tassets / Hips
  0, 1, 3, 3, 1, 0, // Knees
  0, 1, 2, 2, 1, 0, // Greaves
  0, 1, 0, 0, 1, 0, // Boots (LeftFoot at x=1, RightFoot at x=4)
]);

export const RACIAL_HEAD_MASKS_6X5: Record<FantasyRace, Uint8Array> = {
  // 0: HUMAN — Crowned Jousting Great-Helm with Visor Slit
  [FantasyRace.HUMAN]: new Uint8Array([
    0, 4, 0, 4, 0, 0,
    0, 1, 2, 2, 1, 0,
    0, 1, 4, 4, 1, 0,
    0, 1, 2, 2, 1, 0,
    0, 0, 1, 1, 0, 0,
  ]),
  // 1: ELF — Swept Lateral Pointed Ears & High Tiara
  [FantasyRace.ELF]: new Uint8Array([
    0, 0, 4, 4, 0, 0,
    1, 0, 2, 2, 0, 1,
    3, 1, 3, 3, 1, 3,
    0, 1, 3, 4, 1, 0,
    0, 0, 3, 3, 0, 0,
  ]),
  // 2: DWARF — Horned Iron Brow & Wide Braided Beard Overhang
  [FantasyRace.DWARF]: new Uint8Array([
    1, 0, 2, 2, 0, 1,
    0, 1, 2, 2, 1, 0,
    0, 1, 3, 4, 1, 0,
    1, 4, 4, 4, 4, 1,
    0, 4, 1, 1, 4, 0,
  ]),
  // 3: ORC — Brutal Jaw & Upward Boar Tusks
  [FantasyRace.ORC]: new Uint8Array([
    0, 0, 1, 1, 0, 0,
    0, 1, 3, 3, 1, 0,
    0, 1, 3, 4, 1, 0,
    1, 4, 3, 3, 4, 1,
    0, 1, 1, 1, 1, 0,
  ]),
  // 4: DOGMAN — Upright Lupine Ears & Forward Canid Muzzle
  [FantasyRace.DOGMAN]: new Uint8Array([
    0, 1, 0, 1, 0, 0,
    0, 3, 1, 3, 0, 0,
    0, 1, 3, 4, 1, 0,
    0, 1, 3, 3, 3, 1,
    0, 0, 1, 1, 1, 0,
  ]),
  // 5: MINOTAUR — Wide Curved Bull Horns & Heavy Snout
  [FantasyRace.MINOTAUR]: new Uint8Array([
    4, 0, 0, 0, 0, 4,
    4, 1, 3, 3, 1, 4,
    0, 1, 3, 4, 1, 0,
    0, 1, 3, 3, 2, 1,
    0, 0, 1, 4, 1, 0,
  ]),
  // 6: BIRDMAN — Plumed Crest & Sharp Hooked Raptor Beak
  [FantasyRace.BIRDMAN]: new Uint8Array([
    4, 4, 0, 0, 0, 0,
    0, 1, 2, 2, 0, 0,
    0, 1, 2, 4, 4, 4,
    0, 1, 2, 2, 4, 0,
    0, 0, 1, 1, 0, 0,
  ]),
  // 7: PTERODACTYL_MAN — Swept Backward Cranial Crest & Long Piercing Beak
  [FantasyRace.PTERODACTYL_MAN]: new Uint8Array([
    4, 4, 4, 0, 0, 0,
    0, 4, 2, 2, 0, 0,
    0, 1, 2, 4, 2, 2,
    0, 0, 1, 2, 4, 4,
    0, 0, 0, 1, 1, 0,
  ]),
};

/**
 * Unhelmeted 6×5 Racial Head Masks for Menu Views (Court, Hatchery, Armory, Dragon Perches).
 * Every race is rendered with an uncovered face/head silhouette and elemental circlet/crest
 * so the player can clearly see both the character's Race and their Elemental Bloodline colour.
 */
export const UNHELMETED_RACIAL_HEAD_MASKS_6X5: Record<FantasyRace, Uint8Array> = {
  // 0: HUMAN — Unhelmeted Royal Hair, Open Circlet Brow & Noble Face
  [FantasyRace.HUMAN]: new Uint8Array([
    0, 4, 2, 4, 2, 0,
    0, 2, 2, 2, 2, 0,
    0, 2, 3, 4, 3, 0,
    0, 1, 3, 3, 3, 0,
    0, 0, 1, 3, 0, 0,
  ]),
  // 1: ELF — Swept Lateral Pointed Ears & High Elemental Tiara
  [FantasyRace.ELF]: RACIAL_HEAD_MASKS_6X5[FantasyRace.ELF],
  // 2: DWARF — Unhelmeted Braided Hair, Elemental Circlet & Wide Braided Beard Overhang
  [FantasyRace.DWARF]: new Uint8Array([
    0, 2, 4, 4, 2, 0,
    0, 1, 3, 3, 1, 0,
    0, 1, 3, 4, 1, 0,
    1, 2, 4, 4, 2, 1,
    0, 2, 1, 1, 2, 0,
  ]),
  // 3: ORC — Uncovered Brutal Brow, Elemental War-Crest & Upward Boar Tusks
  [FantasyRace.ORC]: RACIAL_HEAD_MASKS_6X5[FantasyRace.ORC],
  // 4: DOGMAN — Upright Lupine Ears & Forward Canid Muzzle
  [FantasyRace.DOGMAN]: RACIAL_HEAD_MASKS_6X5[FantasyRace.DOGMAN],
  // 5: MINOTAUR — Wide Curved Bull Horns & Heavy Snout
  [FantasyRace.MINOTAUR]: RACIAL_HEAD_MASKS_6X5[FantasyRace.MINOTAUR],
  // 6: BIRDMAN — Plumed Crest & Sharp Hooked Raptor Beak
  [FantasyRace.BIRDMAN]: RACIAL_HEAD_MASKS_6X5[FantasyRace.BIRDMAN],
  // 7: PTERODACTYL_MAN — Swept Backward Cranial Crest & Long Piercing Beak
  [FantasyRace.PTERODACTYL_MAN]: RACIAL_HEAD_MASKS_6X5[FantasyRace.PTERODACTYL_MAN],
};

export interface ElementalRampPalette {
  outlineAbgr: number; // Index 1
  armorAbgr: number; // Index 2
  midtoneAbgr: number; // Index 3
  glowCrownAbgr: number; // Index 4
  outlineHex: string;
  armorHex: string;
  midtoneHex: string;
  glowCrownHex: string;
}

export interface GemElementColorSpec {
  outlineHex: string;
  armorHex: string;
  midtoneHex: string;
  glowHex: string;
  elementType: ElementType;
}

export const GEM_ELEMENT_PALETTE_SPECS: Record<string, GemElementColorSpec> = {
  Fire: {
    outlineHex: '#2e1008',
    armorHex: '#dc2626',
    midtoneHex: '#fb923c',
    glowHex: '#fef08a',
    elementType: ElementType.FIRE,
  },
  Frost: {
    outlineHex: '#0c2740',
    armorHex: '#0284c7',
    midtoneHex: '#7dd3fc',
    glowHex: '#e0f2fe',
    elementType: ElementType.ICE,
  },
  Lightning: {
    outlineHex: '#1e293b',
    armorHex: '#ca8a04',
    midtoneHex: '#fde047',
    glowHex: '#fef9c3',
    elementType: ElementType.STORM,
  },
  Venom: {
    outlineHex: '#0f2918',
    armorHex: '#16a34a',
    midtoneHex: '#86efac',
    glowHex: '#bef264',
    elementType: ElementType.VENOM,
  },
  'Venom-Acid': {
    outlineHex: '#0f2918',
    armorHex: '#16a34a',
    midtoneHex: '#86efac',
    glowHex: '#bef264',
    elementType: ElementType.VENOM,
  },
  Holy: {
    outlineHex: '#3b2506',
    armorHex: '#d97706',
    midtoneHex: '#fde68a',
    glowHex: '#fffbeb',
    elementType: ElementType.ARCANE,
  },
  Dark: {
    outlineHex: '#0f0718',
    armorHex: '#4c1d95',
    midtoneHex: '#a78bfa',
    glowHex: '#e9d5ff',
    elementType: ElementType.SHADOW,
  },
  Darkness: {
    outlineHex: '#0f0718',
    armorHex: '#4c1d95',
    midtoneHex: '#a78bfa',
    glowHex: '#e9d5ff',
    elementType: ElementType.SHADOW,
  },
  Arcane: {
    outlineHex: '#2b0938',
    armorHex: '#9333ea',
    midtoneHex: '#f0abfc',
    glowHex: '#fdf4ff',
    elementType: ElementType.ARCANE,
  },
  Ghost: {
    outlineHex: '#0b2528',
    armorHex: '#0d9488',
    midtoneHex: '#5eead4',
    glowHex: '#ccfbf1',
    elementType: ElementType.SHADOW,
  },
};

export function gemElementToElementType(gemElement?: string): ElementType {
  if (!gemElement) return ElementType.FIRE;
  return GEM_ELEMENT_PALETTE_SPECS[gemElement]?.elementType ?? ElementType.FIRE;
}

export function getGemElementRoyalPalette(
  gemElement: string = 'Fire',
  feudalRank: FeudalRank = FeudalRank.KNIGHT
): ElementalRampPalette {
  const spec = GEM_ELEMENT_PALETTE_SPECS[gemElement] ?? GEM_ELEMENT_PALETTE_SPECS.Fire;
  let glowHex = spec.glowHex;
  if (feudalRank === FeudalRank.BARON) {
    glowHex = '#f0b06e';
  } else if (feudalRank === FeudalRank.DUKE) {
    glowHex = '#f8fafc';
  } else if (feudalRank === FeudalRank.MONARCH) {
    glowHex = '#facc15';
  }
  return {
    outlineAbgr: hexToAbgr(spec.outlineHex),
    armorAbgr: hexToAbgr(spec.armorHex),
    midtoneAbgr: hexToAbgr(spec.midtoneHex),
    glowCrownAbgr: hexToAbgr(glowHex),
    outlineHex: spec.outlineHex,
    armorHex: spec.armorHex,
    midtoneHex: spec.midtoneHex,
    glowCrownHex: glowHex,
  };
}

/**
 * Returns the 4-entry elemental ABGR palette for `nativeElement` and `feudalRank`.
 * Higher feudal ranks enrich index 4 with Bronze/Silver/Sovereign Gold crown speculars.
 */
export function getElementalRoyalPalette(
  nativeElement: ElementType,
  feudalRank: FeudalRank = FeudalRank.KNIGHT
): ElementalRampPalette {
  let outlineHex = '#1c1917';
  let armorHex = '#dc2626';
  let midtoneHex = '#fdba74';
  let glowHex = '#fef08a';

  if ((nativeElement & ElementType.FIRE) !== 0) {
    outlineHex = '#2e1008';
    armorHex = '#dc2626';
    midtoneHex = '#fb923c';
    glowHex = '#fef08a';
  } else if ((nativeElement & ElementType.ICE) !== 0) {
    outlineHex = '#0c2740';
    armorHex = '#0284c7';
    midtoneHex = '#7dd3fc';
    glowHex = '#e0f2fe';
  } else if ((nativeElement & ElementType.VENOM) !== 0) {
    outlineHex = '#0f2918';
    armorHex = '#16a34a';
    midtoneHex = '#86efac';
    glowHex = '#bef264';
  } else if ((nativeElement & ElementType.STORM) !== 0) {
    outlineHex = '#1e293b';
    armorHex = '#ca8a04';
    midtoneHex = '#fde047';
    glowHex = '#ffffff';
  } else if ((nativeElement & ElementType.SHADOW) !== 0) {
    outlineHex = '#0f0718';
    armorHex = '#4c1d95';
    midtoneHex = '#a78bfa';
    glowHex = '#e9d5ff';
  } else if ((nativeElement & ElementType.ARCANE) !== 0) {
    outlineHex = '#2b0938';
    armorHex = '#9333ea';
    midtoneHex = '#f0abfc';
    glowHex = '#fef08a';
  }

  // Feudal Rank crown override on index 4 when Baron/Duke/Monarch
  if (feudalRank === FeudalRank.BARON) {
    glowHex = '#f0b06e'; // Bronze Circlet
  } else if (feudalRank === FeudalRank.DUKE) {
    glowHex = '#f8fafc'; // Silver Crest
  } else if (feudalRank === FeudalRank.MONARCH) {
    glowHex = '#facc15'; // Golden Sovereign Crown
  }

  return {
    outlineAbgr: hexToAbgr(outlineHex),
    armorAbgr: hexToAbgr(armorHex),
    midtoneAbgr: hexToAbgr(midtoneHex),
    glowCrownAbgr: hexToAbgr(glowHex),
    outlineHex,
    armorHex,
    midtoneHex,
    glowCrownHex: glowHex,
  };
}

/**
 * Composes a `SpritePixel[]` array by stacking the 6×5 racial head mask (rows 0..4)
 * directly atop the 6×8 universal humanoid body (rows 5..12) with an elemental heraldic
 * cape trim so every race renders all head and body rows cleanly (>= 50 crisp pixels).
 */
export function composeRoyalMatrixSprite12x12(
  race: FantasyRace,
  nativeElement: ElementType,
  feudalRank: FeudalRank = FeudalRank.KNIGHT,
  flipX = false,
  unhelmeted = false,
  gemElementOverride?: string
): SpritePixel[] {
  const maskTable = unhelmeted ? UNHELMETED_RACIAL_HEAD_MASKS_6X5 : RACIAL_HEAD_MASKS_6X5;
  const headMask = maskTable[race] ?? maskTable[FantasyRace.HUMAN];
  const bodyMask = UNIVERSAL_HUMANOID_BODY_6X8;
  const palette = gemElementOverride
    ? getGemElementRoyalPalette(gemElementOverride, feudalRank)
    : getElementalRoyalPalette(nativeElement, feudalRank);

  const totalRows = 13; // 5 head rows (0..4) + 8 body rows (5..12)
  const combined = new Uint8Array(6 * totalRows);

  // Copy 6×5 racial head into rows 0..4
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 6; c++) {
      combined[r * 6 + c] = headMask[r * 6 + c];
    }
  }
  // Copy 6×8 universal body into rows 5..12
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 6; c++) {
      combined[(r + 5) * 6 + c] = bodyMask[r * 6 + c];
    }
  }

  const pixels: SpritePixel[] = [];
  for (let r = 0; r < totalRows; r++) {
    for (let c = 0; c < 6; c++) {
      const idxVal = combined[r * 6 + c];
      if (idxVal === 0) continue;
      const col = flipX ? 5 - c : c;
      const dx = col - 3;
      const dy = r - 6;
      const abgrColor =
        idxVal === 1
          ? palette.outlineAbgr
          : idxVal === 2
          ? palette.armorAbgr
          : idxVal === 3
          ? palette.midtoneAbgr
          : palette.glowCrownAbgr;
      pixels.push({
        dx,
        dy,
        bodyMaterial: idxVal === 4 ? CellMat.CrownToken : CellMat.SheepWool,
        abgrColor,
      });
    }
  }

  // Add trailing elemental cape edge pixels behind shoulders/tassets (rows 6..9)
  const capeDx = flipX ? 3 : -4;
  for (let r = 6; r <= 9; r++) {
    pixels.push({
      dx: capeDx,
      dy: r - 6,
      bodyMaterial: CellMat.SheepWool,
      abgrColor: r === 6 ? palette.glowCrownAbgr : palette.armorAbgr,
    });
  }

  return pixels;
}

/**
 * Stamps a Royal Matrix character directly into a `WorkbookSandMatrix` (used by `resourceSprites.ts`
 * and `JoustArena.tsx`).
 */
export function stampRoyalMatrixToWorkbookMatrix(
  sandMatrix: WorkbookSandMatrix,
  centerGx: number,
  centerGy: number,
  race: FantasyRace,
  nativeElement: ElementType,
  feudalRank: FeudalRank = FeudalRank.KNIGHT,
  flipX = false,
  matOverride?: CellMat,
  owner = CELL_OWNER_NEUTRAL
): number {
  const pixels = composeRoyalMatrixSprite12x12(race, nativeElement, feudalRank, flipX);
  let count = 0;
  for (let i = 0; i < pixels.length; i++) {
    const p = pixels[i];
    sandMatrix.stampSpritePixel(
      centerGx + p.dx,
      centerGy + p.dy,
      matOverride ?? ((p.bodyMaterial as CellMat) || CellMat.SheepWool),
      p.abgrColor ?? 0xffffffff,
      owner
    );
    count++;
  }
  return count;
}

// ============================================================================
// THE 8 ALWAYS-ON SAME-ELEMENT SAND-PHYSICS AURAS (SandWorld Engine)
// ============================================================================

/**
 * Resolves the hardened `STATIC` material ID for the Dwarf Crystallize/Forge Aura
 * based on the rider's attuned elemental bitmask.
 */
export function getHardenedStaticMatForElement(attunedElementsMask: number): CellMat {
  if ((attunedElementsMask & ElementType.ICE) !== 0) {
    return CellMat.RimeIce;
  }
  if ((attunedElementsMask & ElementType.SHADOW) !== 0) {
    return CellMat.Obsidian;
  }
  if ((attunedElementsMask & ElementType.VENOM) !== 0) {
    return CellMat.TimberBough;
  }
  return CellMat.Basalt;
}

/**
 * Scans a circular radius `R` around `(riderX, riderY)` in `SandWorld` and applies
 * the rider's race-specific kinetic/phase transformation to all Layer-1 particles
 * whose `ElementType` matches `rpg.attunedElementsMask`.
 */
export function updateRacialSandAura(
  world: SandWorld,
  riderX: number,
  riderY: number,
  riderVx: number,
  riderVy: number,
  facingDir: 1 | -1,
  justLandedHard: boolean,
  rpg: RPGProfile
): { affectedCells: number; adjustedRiderVy: number } {
  const R = getAuraRadiusForRank(rpg.feudalRank);
  const forceMult = getForceMultForRank(rpg.feudalRank);
  let adjustedRiderVy = riderVy;
  let affectedCells = 0;

  // 1. Passive Primordial Relic Emission (Self-Fueling Aura Engine)
  if (rpg.equippedRelic && rpg.equippedRelic.spawnRatePerTick > 0) {
    const count = Math.max(1, Math.floor(rpg.equippedRelic.spawnRatePerTick));
    for (let i = 0; i < count; i++) {
      const angle = (world.totalTicks * 0.25 + i * 2.1) % (Math.PI * 2);
      const sx = Math.round(riderX + Math.cos(angle) * 4);
      const sy = Math.round(riderY + Math.sin(angle) * 4);
      if (world.getCell(sx, sy) === CellMat.Empty) {
        world.spawnCell(sx, sy, rpg.equippedRelic.emittedMaterialId, 0, 0);
      }
    }
  }

  // Birdman aerial low-gravity glide inside rising thermal updraft
  if (rpg.race === FantasyRace.BIRDMAN && adjustedRiderVy > 0) {
    adjustedRiderVy = Math.min(adjustedRiderVy, 1.8);
  }

  // 2. Scan Aura Radius for Same-Element Particles (bottom-to-top so downward swaps never cascade)
  for (let dy = R; dy >= -R; dy--) {
    const py = Math.floor(riderY + dy);
    if (py < 0 || py >= world.memHeight) continue;

    for (let dx = -R; dx <= R; dx++) {
      const distSq = dx * dx + dy * dy;
      if (distSq > R * R || distSq === 0) continue;

      const px = Math.floor(riderX + dx);
      const idx = world.getIndex(px, py);
      if (idx < 0) continue;

      const matId = world.material[idx];
      if (matId === 0) continue;

      const matDef = world.materials[matId];
      // STRICT SAME-ELEMENT FILTER: Only manipulate particles matching the rider's element(s)
      if (!matDef || (matDef.element & rpg.attunedElementsMask) === 0) continue;

      const dist = Math.sqrt(distSq);
      const nx = dx / dist; // Unit normal pointing outward from rider
      const ny = dy / dist;

      switch (rpg.race) {
        case FantasyRace.HUMAN: {
          // 0. HUMAN: Orbiting Shield Aura — pulls matching particles into a spinning ring at radius (0.65 * R)
          const targetR = R * 0.65;
          const radialPull = (targetR - dist) * 0.35;
          const tangentX = -ny * 3.2 * forceMult;
          const tangentY = nx * 3.2 * forceMult;
          world.vx[idx] = nx * radialPull + tangentX;
          world.vy[idx] = ny * radialPull + tangentY;
          affectedCells++;
          break;
        }

        case FantasyRace.ELF: {
          // 1. ELF: Surface Tension / Lightfoot Aura — locks matching sand/liquid underfoot into a walkable bridge
          if (dy >= 4 && dy <= 9 && Math.abs(dx) <= 6) {
            world.vy[idx] = 0;
            world.vx[idx] *= 0.2;
            world.flags[idx] |= 4; // Custom 'auraLocked' bit so GroundedKinematics treats it as solid ground!
            affectedCells++;
          }
          break;
        }

        case FantasyRace.DWARF: {
          // 2. DWARF: Crystallize / Forge Aura — compresses loose matching powder/liquid underfoot into permanent STATIC stone/ice
          if (dy >= 5 && dy <= 10 && Math.abs(dx) <= 5 && matDef.archetype !== MoveArchetype.STATIC) {
            const hardenedMat = getHardenedStaticMatForElement(rpg.attunedElementsMask);
            world.setCell(px, py, hardenedMat, 0);
            affectedCells++;
          }
          break;
        }

        case FantasyRace.ORC: {
          // 3. ORC: Combustion / Repulsor Aura — violent outward shockwave + extends gas/flame lifespan
          const blast = ((R - dist) / R) * 5.5 * forceMult;
          world.vx[idx] += nx * blast;
          world.vy[idx] += ny * blast - 0.8;
          if (world.life[idx] > 0 && world.life[idx] < 240) {
            world.life[idx] = Math.min(255, world.life[idx] + 4);
          }
          affectedCells++;
          break;
        }

        case FantasyRace.DOGMAN: {
          // 4. DOGMAN: Subterranean Burrow Aura — fluidizes dense matching powder around body so rider swims through sand dunes
          if (dist <= 9 && matDef.archetype === MoveArchetype.POWDER) {
            world.vx[idx] = -riderVx * 1.2 + (dx > 0 ? 1.5 : -1.5);
            world.vy[idx] = -1.5;
            if (py < world.memHeight - 1) {
              const belowIdx = world.getIndex(px, py + 1);
              if (belowIdx >= 0 && world.material[belowIdx] === CellMat.Empty) {
                world.swapCells(idx, belowIdx);
              }
            }
            affectedCells++;
          }
          break;
        }

        case FantasyRace.MINOTAUR: {
          // 5. MINOTAUR: Seismic Eruption Aura — heavy landings launch all matching sand on the floor straight up in twin geysers
          if (justLandedHard && Math.abs(dx) >= 4 && dy >= -2) {
            world.vy[idx] = -8.5 * forceMult;
            world.vx[idx] = dx > 0 ? 1.5 : -1.5;
            affectedCells++;
          }
          break;
        }

        case FantasyRace.BIRDMAN: {
          // 6. BIRDMAN: Vortex Updraft Aura — funnels matching particles into a rising thermal column beneath the rider
          if (Math.abs(dx) <= 8) {
            world.vy[idx] = -4.0 * forceMult;
            world.vx[idx] = -dx * 0.4;
            affectedCells++;
          }
          break;
        }

        case FantasyRace.PTERODACTYL_MAN: {
          // 7. PTERODACTYL_MAN: Slipstream Jet Aura — accelerates matching particles into a horizontal railgun stream in facingDir
          if (Math.abs(dy) <= 6) {
            world.vx[idx] = facingDir * 9.0 * forceMult;
            world.vy[idx] = -dy * 0.25;
            affectedCells++;
          }
          break;
        }
      }

      world.wakeCell(world.getMemoryX(px), py);
    }
  }

  return { affectedCells, adjustedRiderVy };
}

// ============================================================================
// ADAPTER FOR WORKBOOKSANDMATRIX (LIVE JOUSTARENA INTEGRATION)
// ============================================================================

/**
 * Maps a `WorkbookSandMatrix` `CellMat` to its `ElementType` bitflag.
 */
export function getWorkbookCellElement(mat: CellMat): ElementType {
  switch (mat) {
    case CellMat.Fire:
    case CellMat.CinderAsh:
    case CellMat.Hellfire:
    case CellMat.Lava:
    case CellMat.ThermalUpdraft:
    case CellMat.MoltenSlag:
    case CellMat.Smoke:
      return ElementType.FIRE;
    case CellMat.Frost:
    case CellMat.RimeIce:
    case CellMat.IcicleShard:
    case CellMat.PackedSnow:
    case CellMat.SeaWater:
      return ElementType.ICE;
    case CellMat.VenomAcid:
    case CellMat.ToxicVapor:
      return ElementType.VENOM;
    case CellMat.Lightning:
    case CellMat.CloudMist:
    case CellMat.WindPlume:
    case CellMat.Steam:
      return ElementType.STORM;
    case CellMat.DarkShadow:
    case CellMat.GhostMist:
    case CellMat.Oil:
    case CellMat.VoidMotes:
    case CellMat.BoneShrapnel:
      return ElementType.SHADOW;
    case CellMat.HolyLight:
    case CellMat.ArcaneAether:
    case CellMat.CelestialLight:
      return ElementType.ARCANE;
    default:
      return ElementType.NONE;
  }
}

/**
 * Applies the 8 Always-On Same-Element Sand-Physics Auras inside the live `WorkbookSandMatrix`
 * during `JoustArena` matches.
 */
export function applyRacialSandAuraToWorkbookMatrix(
  sandMatrix: WorkbookSandMatrix,
  centerGx: number,
  centerGy: number,
  facingDir: 1 | -1,
  justLandedHard: boolean,
  rpg: RPGProfile,
  tickCount: number
): number {
  const R = getAuraRadiusForRank(rpg.feudalRank);
  const wrapX = (x: number) =>
    ((Math.floor(x) % sandMatrix.width) + sandMatrix.width) % sandMatrix.width;
  let affected = 0;

  // 1. Passive Primordial Relic Emission
  if (rpg.equippedRelic && rpg.equippedRelic.spawnRatePerTick > 0) {
    const angle = (tickCount * 0.25) % (Math.PI * 2);
    const sx = wrapX(Math.round(centerGx + Math.cos(angle) * 4));
    const sy = Math.round(centerGy + Math.sin(angle) * 4);
    if (
      sy >= 1 &&
      sy < sandMatrix.height - 1 &&
      sandMatrix.getMat(sx, sy) === CellMat.Empty
    ) {
      sandMatrix.setCell(
        sx,
        sy,
        rpg.equippedRelic.emittedMaterialId as CellMat,
        CELL_OWNER_NEUTRAL
      );
    }
  }

  for (let dy = -R; dy <= R; dy++) {
    const py = centerGy + dy;
    if (py < 1 || py >= sandMatrix.height - 2) continue;
    for (let dx = -R; dx <= R; dx++) {
      const distSq = dx * dx + dy * dy;
      if (distSq > R * R || distSq === 0) continue;
      const px = wrapX(centerGx + dx);
      const mat = sandMatrix.getMat(px, py);
      if (mat === CellMat.Empty) continue;
      const elem = getWorkbookCellElement(mat);
      if ((elem & rpg.attunedElementsMask) === 0) continue;

      const props = MAT_PROPS[mat];
      if (!props || props.state === 'solid') continue;

      switch (rpg.race) {
        case FantasyRace.HUMAN: {
          // Orbiting ring displacement along tangent
          const dist = Math.sqrt(distSq);
          const tx = wrapX(px + Math.round(-dy / dist));
          const ty = Math.max(
            1,
            Math.min(sandMatrix.height - 3, py + Math.round(dx / dist))
          );
          if (sandMatrix.getMat(tx, ty) === CellMat.Empty) {
            sandMatrix.setCell(tx, ty, mat, CELL_OWNER_NEUTRAL);
            sandMatrix.setCell(px, py, CellMat.Empty, CELL_OWNER_NEUTRAL);
            affected++;
          }
          break;
        }
        case FantasyRace.ELF: {
          // Surface tension bridge underfoot
          if (dy >= 3 && dy <= 7 && Math.abs(dx) <= 5 && py > 1) {
            if (sandMatrix.getMat(px, py - 1) === CellMat.Empty) {
              sandMatrix.setCell(px, py, mat, CELL_OWNER_NEUTRAL, 180);
              affected++;
            }
          }
          break;
        }
        case FantasyRace.DWARF: {
          // Crystallize loose elemental particles underfoot into solid RimeIce/Basalt bridge
          if (
            dy >= 4 &&
            dy <= 8 &&
            Math.abs(dx) <= 4 &&
            !sandMatrix.isPermanentBiomeTerrainOrPoolCell(px, py)
          ) {
            const hardened = getHardenedStaticMatForElement(
              rpg.attunedElementsMask
            );
            sandMatrix.setCell(px, py, hardened, CELL_OWNER_NEUTRAL, 90);
            affected++;
          }
          break;
        }
        case FantasyRace.ORC: {
          // Repulsor outward push
          const stepX = wrapX(px + (dx > 0 ? 1 : -1));
          const stepY = Math.max(1, py - 1);
          if (sandMatrix.getMat(stepX, stepY) === CellMat.Empty) {
            sandMatrix.setCell(stepX, stepY, mat, CELL_OWNER_NEUTRAL, 120);
            sandMatrix.setCell(px, py, CellMat.Empty, CELL_OWNER_NEUTRAL);
            affected++;
          }
          break;
        }
        case FantasyRace.DOGMAN: {
          // Fluidize powder upward around body
          if (
            distSq <= 64 &&
            py > 2 &&
            sandMatrix.getMat(px, py - 1) === CellMat.Empty
          ) {
            sandMatrix.setCell(px, py - 1, mat, CELL_OWNER_NEUTRAL);
            sandMatrix.setCell(px, py, CellMat.Empty, CELL_OWNER_NEUTRAL);
            affected++;
          }
          break;
        }
        case FantasyRace.MINOTAUR: {
          // Seismic vertical geyser on hard landing
          if (justLandedHard && Math.abs(dx) >= 3 && py > 4) {
            const targetY = Math.max(1, py - 3);
            if (sandMatrix.getMat(px, targetY) === CellMat.Empty) {
              sandMatrix.setCell(px, targetY, mat, CELL_OWNER_NEUTRAL);
              sandMatrix.setCell(px, py, CellMat.Empty, CELL_OWNER_NEUTRAL);
              affected++;
            }
          }
          break;
        }
        case FantasyRace.BIRDMAN: {
          // Rising thermal vortex column
          if (
            Math.abs(dx) <= 6 &&
            py > 2 &&
            sandMatrix.getMat(px, py - 2) === CellMat.Empty
          ) {
            sandMatrix.setCell(px, py - 2, mat, CELL_OWNER_NEUTRAL);
            sandMatrix.setCell(px, py, CellMat.Empty, CELL_OWNER_NEUTRAL);
            affected++;
          }
          break;
        }
        case FantasyRace.PTERODACTYL_MAN: {
          // Horizontal railgun slipstream jet
          if (Math.abs(dy) <= 5) {
            const jetX = wrapX(px + facingDir * 2);
            if (sandMatrix.getMat(jetX, py) === CellMat.Empty) {
              sandMatrix.setCell(jetX, py, mat, CELL_OWNER_NEUTRAL);
              sandMatrix.setCell(px, py, CellMat.Empty, CELL_OWNER_NEUTRAL);
              affected++;
            }
          }
          break;
        }
      }
    }
  }

  return affected;
}

/**
 * Deterministic helper mapping a faction ID or royal ID to one of the 8 `FantasyRace` entries.
 */
export function inferRaceFromFactionOrId(factionId?: string, royalId?: string): FantasyRace {
  const key = `${factionId ?? ''}:${royalId ?? ''}`;
  if (factionId === 'FAC-01') return FantasyRace.HUMAN;
  if (factionId === 'FAC-02') return FantasyRace.ELF;
  if (factionId === 'FAC-03') return FantasyRace.DWARF;
  if (factionId === 'FAC-04') return FantasyRace.ORC;
  if (factionId === 'FAC-05') return FantasyRace.DOGMAN;
  if (factionId === 'FAC-06') return FantasyRace.MINOTAUR;
  if (factionId === 'FAC-07') return FantasyRace.BIRDMAN;
  if (factionId === 'FAC-08') return FantasyRace.PTERODACTYL_MAN;

  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return (hash % 8) as FantasyRace;
}

/**
 * Maps a Dragon-Joust BIO rank (`BIO-01..BIO-04`) to its `FeudalRank` (`KNIGHT..MONARCH`).
 */
export function bioRankToFeudalRank(bioRank?: string): FeudalRank {
  switch (bioRank) {
    case 'BIO-04':
      return FeudalRank.MONARCH;
    case 'BIO-03':
      return FeudalRank.DUKE;
    case 'BIO-02':
      return FeudalRank.BARON;
    case 'BIO-01':
    default:
      return FeudalRank.KNIGHT;
  }
}

/**
 * Maps a faction ID or environment ID to its primary `ElementType`.
 */
export function inferElementFromFactionOrEnv(factionOrEnvId?: string): ElementType {
  switch (factionOrEnvId) {
    case 'FAC-01':
    case 'ENV-01':
      return ElementType.FIRE;
    case 'FAC-02':
    case 'ENV-02':
      return ElementType.ICE;
    case 'FAC-03':
    case 'ENV-03':
    case 'ENV-07':
      return ElementType.STORM;
    case 'FAC-04':
    case 'ENV-04':
      return ElementType.VENOM;
    case 'FAC-05':
    case 'ENV-05':
    case 'FAC-08':
    case 'ENV-08':
      return ElementType.ARCANE;
    case 'FAC-06':
    case 'ENV-06':
    case 'FAC-07':
      return ElementType.SHADOW;
    default:
      return ElementType.FIRE;
  }
}

export type RoyalGemElement =
  | 'Fire'
  | 'Frost'
  | 'Lightning'
  | 'Venom'
  | 'Holy'
  | 'Dark'
  | 'Arcane'
  | 'Ghost';

export function normalizeRoyalGemElement(el?: string): RoyalGemElement {
  if (el === 'Venom-Acid' || el === 'Venom') return 'Venom';
  if (el === 'Darkness' || el === 'Dark') return 'Dark';
  if (
    el === 'Fire' ||
    el === 'Frost' ||
    el === 'Lightning' ||
    el === 'Holy' ||
    el === 'Arcane' ||
    el === 'Ghost'
  ) {
    return el;
  }
  return 'Fire';
}

export function factionToDefaultGemElement(factionId?: string): RoyalGemElement {
  switch (factionId) {
    case 'PLAYER':
      return 'Fire';
    case 'FAC-01':
      return 'Holy';
    case 'FAC-02':
      return 'Fire';
    case 'FAC-03':
      return 'Lightning';
    case 'FAC-04':
      return 'Frost';
    case 'FAC-05':
      return 'Venom';
    case 'FAC-06':
      return 'Dark';
    case 'FAC-07':
      return 'Arcane';
    default:
      return 'Fire';
  }
}

export interface ResolvedRoyalMatrixIdentity {
  race: FantasyRace;
  raceName: string;
  auraName: string;
  auraRadiusPx: number;
  auraForceMult: number;
  feudalRank: FeudalRank;
  feudalRankName: string;
  nativeGemElement: RoyalGemElement;
  secondaryGemElement?: RoyalGemElement;
  isDualElement: boolean;
  elementType: ElementType;
  attunedElementsMask: number;
  outlineHex: string;
  primaryHex: string;
  midtoneHex: string;
  crownHex: string;
  secondaryHex?: string;
}

/**
 * Resolves the complete 8×Element Royal Matrix identity (Race, Aura, Feudal Rank, Elemental Color Ramp,
 * and Dual-Element Bloodline status) for any `RoyalPerson`, `DragonKnightLeader`, or `RiderLoadout`.
 */
export function resolveRoyalMatrixIdentity(
  royalOrKnight?: {
    id?: string;
    rank?: string;
    originFactionId?: string;
    factionId?: string;
    race?: number;
    nativeElement?: string;
    secondaryElement?: string;
    attunedElementsMask?: number;
    loadout?: { leftHandElement?: string } | null;
  } | null,
  loadoutOverride?: { leftHandElement?: string } | null,
  fallbackFactionId?: string
): ResolvedRoyalMatrixIdentity {
  const facId =
    royalOrKnight?.originFactionId ??
    royalOrKnight?.factionId ??
    fallbackFactionId ??
    'PLAYER';
  const race: FantasyRace =
    typeof royalOrKnight?.race === 'number' && royalOrKnight.race >= 0 && royalOrKnight.race <= 7
      ? (royalOrKnight.race as FantasyRace)
      : inferRaceFromFactionOrId(facId, royalOrKnight?.id);

  const rawNative =
    royalOrKnight?.nativeElement ??
    loadoutOverride?.leftHandElement ??
    royalOrKnight?.loadout?.leftHandElement ??
    factionToDefaultGemElement(facId);
  const nativeGemElement = normalizeRoyalGemElement(rawNative);

  const rawSecondary = royalOrKnight?.secondaryElement
    ? normalizeRoyalGemElement(royalOrKnight.secondaryElement)
    : undefined;
  const secondaryGemElement =
    rawSecondary && rawSecondary !== nativeGemElement ? rawSecondary : undefined;

  const feudalRank = bioRankToFeudalRank(royalOrKnight?.rank ?? 'BIO-04');
  const elementType = gemElementToElementType(nativeGemElement);
  const secondaryElementType = secondaryGemElement
    ? gemElementToElementType(secondaryGemElement)
    : ElementType.NONE;
  const attunedElementsMask =
    (royalOrKnight?.attunedElementsMask ?? 0) | elementType | secondaryElementType;

  const palette = getGemElementRoyalPalette(nativeGemElement, feudalRank);
  const secondaryPalette = secondaryGemElement
    ? getGemElementRoyalPalette(secondaryGemElement, feudalRank)
    : undefined;

  return {
    race,
    raceName: FANTASY_RACE_NAMES[race] ?? 'Human',
    auraName: FANTASY_RACE_AURA_NAMES[race] ?? 'Orbiting Shield Aura',
    auraRadiusPx: getAuraRadiusForRank(feudalRank),
    auraForceMult: getForceMultForRank(feudalRank),
    feudalRank,
    feudalRankName: FEUDAL_RANK_NAMES[feudalRank] ?? 'Knight',
    nativeGemElement,
    secondaryGemElement,
    isDualElement: Boolean(secondaryGemElement),
    elementType,
    attunedElementsMask,
    outlineHex: palette.outlineHex,
    primaryHex: palette.armorHex,
    midtoneHex: palette.midtoneHex,
    crownHex: palette.glowCrownHex,
    secondaryHex: secondaryPalette?.armorHex,
  };
}

