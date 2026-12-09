/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon Joust — Physical Falling-Sand Resource & Gem Sprites + Physics Helpers
 *
 * Replaces generic placeholder rectangles with crisp pixel-art sand sprites stamped
 * directly into WorkbookSandMatrix:
 * - GEM-01..GEM-08: Faceted crystalline GemCrystal sprites (explode in Energy Nova when swallowed & jettisoned)
 * - SHEEP: Animated wool SheepWool sprites that wander and skip on ledges & floor
 * - ROAST_LAMB: Sizzling seared RoastLamb meal sprites (created when Fire or Lightning hits a live Sheep; eat-only!)
 * - MET-01..MET-06: Invulnerable Coins & Ingots (InvulnMetal) that can be physically kicked and blasted around the arena
 * - CROWN, BONES, INGREDIENTS, ROYALS: Distinct pixel-art icons
 */

import { hex } from 'pixelfx';
import {
  COLOR_CATALOG,
  FACTION_TEMPLATES,
  GEM_CATALOG,
  METAL_CATALOG,
} from './catalogs';
import { CargoItem, MetalResourceId, RoyalPerson } from './types';
import {
  CELL_OWNER_NEUTRAL,
  CellMat,
  WorkbookSandMatrix,
} from '../simulation/WorkbookSandMatrix';
import {
  applyRacialSandAuraToWorkbookMatrix,
  bioRankToFeudalRank,
  createDefaultRPGProfile,
  inferElementFromFactionOrEnv,
  inferRaceFromFactionOrId,
  stampRoyalMatrixToWorkbookMatrix,
} from '../engine/entities/RoyalMatrixAndAuras';

export interface ArenaLedgeRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PhysicalPickupBody {
  id: string;
  item: CargoItem;
  x: number;
  y: number;
  vx: number;
  vy: number;
  floatingCrown: boolean;
  facing: 1 | -1;
  wanderTimer: number;
  hopTimer: number;
  hopPhase: number;
  kickCooldown: number;
  spinPhase: number;
  armedNova?: boolean;
  novaOwnerPlayer?: boolean;
  novaFuse?: number;
  royalShielded?: boolean;
  royalShieldPulse?: number;
}

// ============================================================================
// COLOR RAMP HELPERS (ABGR UINT32 FOR PIXELFX)
// ============================================================================

function parseRgbHex(hexStr: string): [number, number, number] {
  const clean = hexStr.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    ((1 << 24) | (clamp(r) << 16) | (clamp(g) << 8) | clamp(b))
      .toString(16)
      .slice(1)
  );
}

function scaleHexColor(hexStr: string, factor: number, lift = 0): number {
  const [r, g, b] = parseRgbHex(hexStr);
  return (
    hex(
      rgbToHex(r * factor + lift, g * factor + lift, b * factor + lift)
    ) >>> 0
  );
}

function getMetalRamp(metalId: MetalResourceId): {
  outline: number;
  dark: number;
  mid: number;
  light: number;
  shine: number;
} {
  if (metalId === 'MET-01' || metalId === 'MET-04') {
    // Bronze
    return {
      outline: hex('#2e1608') >>> 0,
      dark: hex('#7c3a14') >>> 0,
      mid: hex('#cd7f32') >>> 0,
      light: hex('#f0b06e') >>> 0,
      shine: hex('#fef3c7') >>> 0,
    };
  }
  if (metalId === 'MET-02' || metalId === 'MET-05') {
    // Silver
    return {
      outline: hex('#1e293b') >>> 0,
      dark: hex('#64748b') >>> 0,
      mid: hex('#cbd5e1') >>> 0,
      light: hex('#f1f5f9') >>> 0,
      shine: hex('#ffffff') >>> 0,
    };
  }
  // Gold (MET-03 / MET-06)
  return {
    outline: hex('#3b2104') >>> 0,
    dark: hex('#a16207') >>> 0,
    mid: hex('#facc15') >>> 0,
    light: hex('#fef08a') >>> 0,
    shine: hex('#ffffff') >>> 0,
  };
}

// ============================================================================
// BITMAP PIXEL-ART TEMPLATES (1 CHAR = 1 SAND CELL = 4x4 ARENA PX)
// ============================================================================

// 9x11 Faceted Octahedral Elemental Gem
const GEM_BITMAP: readonly string[] = [
  '....O....',
  '...OHO...',
  '..OHSHO..',
  '.OHSMMMO.',
  'OHSMMMMDO',
  'OHMMMMDDO',
  'OMMMMMDDO',
  '.OMMMDDO.',
  '..OMDDO..',
  '...ODO...',
  '....O....',
];

// 13x10 Fluffy Wool Sheep (facing RIGHT; mirrored horizontally when facing === -1)
const SHEEP_BITMAP_WALK_A: readonly string[] = [
  '...OOOOO.....',
  '..OWWWWWO....',
  '.OWWWWWWWOO..',
  'OWWWWWWWOEEO.',
  'OWWWWWWWOFFEO',
  'OWWWWWWSOFFFO',
  '.OSSSSSSOOFO.',
  '..OOOOOOO....',
  '..OL...OL....',
  '..OL....OL...',
];

const SHEEP_BITMAP_WALK_B: readonly string[] = [
  '...OOOOO.....',
  '..OWWWWWO....',
  '.OWWWWWWWOO..',
  'OWWWWWWWOEEO.',
  'OWWWWWWWOFFEO',
  'OWWWWWWSOFFFO',
  '.OSSSSSSOOFO.',
  '..OOOOOOO....',
  '...OL.OL.....',
  '..OL...OL....',
];

const SHEEP_BITMAP_SKIP: readonly string[] = [
  '...OOOOO.....',
  '..OWWWWWO....',
  '.OWWWWWWWOO..',
  'OWWWWWWWOEEO.',
  'OWWWWWWWOFFEO',
  'OWWWWWWSOFFFO',
  '.OSSSSSSOOFO.',
  '.OLOOOOOOL...',
  'OL.......OL..',
  '.............',
];

// 12x8 Sizzling Seared Roast Lamb Haunch (eat-only meal)
const ROAST_LAMB_BITMAP: readonly string[] = [
  '..OOOOOO....',
  '.OGGMMMOO...',
  'OGMMCRMMOO..',
  'OMMRMMMRMBBO',
  'OMMMCRMMOBBO',
  '.ODDRDDDOOO.',
  '..OOOOOO....',
  '............',
];

// 9x8 Stacked Metallic Coins (MET-01..MET-03)
const COINS_BITMAP: readonly string[] = [
  '..OOOO...',
  '.OLSSLO..',
  'OOMMMMO..',
  'OLSSLOOO.',
  'OMMMMLSLO',
  'ODDDOMMMO',
  '.OOOOODDO',
  '....OOOO.',
];

// 12x7 Beveled Forged Bullion Ingot (MET-04..MET-06)
const INGOT_BITMAP: readonly string[] = [
  '..OOOOOOOO..',
  '.OLSSSSSSLO.',
  'OLMMMMMMMMDO',
  'OMMMMMMMMMDO',
  'OMDDDDDDDDDO',
  'OOOOOOOOOOOO',
  '............',
];

// 11x8 Floating Jeweled Royal Crown (P2)
const CROWN_BITMAP: readonly string[] = [
  'O...OOO...O',
  'OL..OSO..LO',
  'OLO.OMO.OLO',
  'OLMOMRMOMLO',
  'OMGMOMOMBMO',
  'OMMMMMMMMMO',
  'ODDDDDDDDDO',
  'OOOOOOOOOOO',
];

// 11x7 Intact Remains Bone (P1)
const BONE_BITMAP: readonly string[] = [
  '.OO.....OO.',
  'OLLO...OLLO',
  'OLMOOOOOMLO',
  '.OMMMMMMMO.',
  'OLMOOOOOMLO',
  'ODDO...ODDO',
  '.OO.....OO.',
];

// 9x9 Ingredient / Relic Satchel / Scale / Flask
const HEARTWOOD_BITMAP: readonly string[] = [
  '...OOO...',
  '..OGGGO..',
  '.OGMGGMO.',
  '..OOBOO..',
  '...OBO...',
  '..OOBOO..',
  '.OBBDBBO.',
  '..OOOOO..',
  '.........',
];

const SCALE_BITMAP: readonly string[] = [
  '...OOO...',
  '..OLSLO..',
  '.OLMMMLO.',
  'OLMMMMMDO',
  'OMMMMMDDO',
  '.OMMMDDO.',
  '..OMDDO..',
  '...OOO...',
  '.........',
];

const QUICKSILVER_BITMAP: readonly string[] = [
  '...OOO...',
  '...OLO...',
  '..OOSOO..',
  '.OLSSSLO.',
  'OLMMMMMLO',
  'OMSMMMMD0',
  '.ODDDDDO.',
  '..OOOOO..',
  '.........',
];

// 11x13 Walking & Shielded Royal Family Member (facing RIGHT; mirrored when facing === -1)
const ROYAL_BITMAP_WALK_A: readonly string[] = [
  '..O.O.O....',
  '..OYSYO....',
  '..OYYYO....',
  '..OKKKO....',
  '..OFFEO....',
  '.OOGGGOO...',
  'ODRRRRRRO..',
  'ODRRGRRRO..',
  '.ODRRRRRO..',
  '.OODDDDOO..',
  '..OL..OL...',
  '.OL....OL..',
  '...........',
];

const ROYAL_BITMAP_WALK_B: readonly string[] = [
  '..O.O.O....',
  '..OYSYO....',
  '..OYYYO....',
  '..OKKKO....',
  '..OFFEO....',
  '.OOGGGOO...',
  'ODRRRRRRO..',
  'ODRRGRRRO..',
  '.ODRRRRRO..',
  '.OODDDDOO..',
  '...OLOL....',
  '..OL..OL...',
  '...........',
];

const ROYAL_BITMAP_SKIP: readonly string[] = [
  '..O.O.O....',
  '..OYSYO....',
  '..OYYYO....',
  '..OKKKO....',
  '..OFFEO....',
  'O.OGGGO.O..',
  'ODRRRRRRO..',
  '.ODRRGRRO..',
  '.OODDDDOO..',
  '.OL....OL..',
  'OL......OL.',
  '...........',
  '...........',
];

const ROYAL_BITMAP_SHIELDED: readonly string[] = [
  '...O.O.O...',
  '...OYSYO...',
  '...OYYYO...',
  '...OKKKO...',
  '...OFFFO...',
  '..OOGGGOO..',
  '.ODRRRRRDO.',
  '.ODRRGRRDO.',
  '..ODRRRDO..',
  '..OODDDDO..',
  '...OL.OL...',
  '...OL.OL...',
  '...........',
];

// 7x4 Floating Golden Crest Crown perched atop the Magic Royal Shield Bubble
const SHIELD_CREST_CROWN_BITMAP: readonly string[] = [
  'O..O..O',
  'OY.S.YO',
  'OYMYMYO',
  'OOOOOOO',
];

const MONSTER_FALLBACK_BITMAP: readonly string[] = [
  '...OOO...',
  '..OYYYO..',
  '..OFRFO..',
  '.OORBROO.',
  'OORRRRROO',
  '.OORRRRO.',
  '..OOBOO..',
  '..OO.OO..',
  '.........',
];

// 13x13 Spotted Dragon Egg resting in a warm elemental nest cradle
const DRAGON_EGG_BITMAP: readonly string[] = [
  '.....OOO.....',
  '....OHSHO....',
  '...OHMMMPO...',
  '..OHMMPMMDO..',
  '..OMMMMPMDO..',
  '.OHPMMMMMMDO.',
  '.OMMMMMMPMDO.',
  '.OMMPMMMMDDO.',
  '..OMMMMMDDO..',
  '.NNOOMMDOONN.',
  'NWWNNNNNNNWWn',
  '.NWWWWWWWWWn.',
  '..NNNNNNNNN..',
];

function stampBitmap(
  sandMatrix: WorkbookSandMatrix,
  centerGx: number,
  centerGy: number,
  bitmap: readonly string[],
  palette: Record<string, number>,
  mat: CellMat,
  flipX = false,
  owner = CELL_OWNER_NEUTRAL
): number {
  const rows = bitmap.length;
  const cols = bitmap[0]?.length ?? 0;
  const halfX = Math.floor(cols / 2);
  const halfY = Math.floor(rows / 2);
  let stamped = 0;

  for (let r = 0; r < rows; r++) {
    const row = bitmap[r];
    for (let c = 0; c < cols; c++) {
      const ch = row[c];
      if (ch === '.' || ch === ' ') continue;
      const color = palette[ch];
      if (color === undefined) continue;
      const lx = flipX ? cols - 1 - c : c;
      const gx = centerGx + lx - halfX;
      const gy = centerGy + r - halfY;
      sandMatrix.stampSpritePixel(gx, gy, mat, color, owner);
      stamped++;
    }
  }
  return stamped;
}

// ============================================================================
// PUBLIC PIXEL-ART SAND SPRITE STAMPER
// ============================================================================

export function stampResourcePickupSprite(params: {
  sandMatrix: WorkbookSandMatrix;
  arenaX: number;
  arenaY: number;
  item: CargoItem;
  animTime: number;
  facing?: 1 | -1;
  hopPhase?: number;
  isAirborne?: boolean;
  armedNova?: boolean;
  spinPhase?: number;
  royalShielded?: boolean;
}): number {
  const {
    sandMatrix,
    arenaX,
    arenaY,
    item,
    animTime,
    facing = 1,
    hopPhase = 0,
    isAirborne = false,
    armedNova = false,
    spinPhase = 0,
    royalShielded = false,
  } = params;

  const gx = Math.floor(arenaX / 4);
  const gy = Math.floor(arenaY / 4);

  switch (item.kind) {
    case 'GEM': {
      const spec = GEM_CATALOG[item.gemId];
      const baseHex = spec?.hex ?? '#38bdf8';
      const pulse = armedNova
        ? Math.sin(animTime * 28) > 0
        : Math.sin(animTime * 5 + arenaX * 0.05) > 0.65;
      const palette: Record<string, number> = {
        O: armedNova
          ? pulse
            ? hex('#ffffff') >>> 0
            : scaleHexColor(baseHex, 1.3, 40)
          : scaleHexColor(baseHex, 0.28),
        H: pulse ? hex('#ffffff') >>> 0 : scaleHexColor(baseHex, 1.25, 55),
        S: hex('#ffffff') >>> 0,
        M: hex(baseHex) >>> 0,
        D: scaleHexColor(baseHex, 0.58),
      };
      return stampBitmap(sandMatrix, gx, gy, GEM_BITMAP, palette, CellMat.GemCrystal);
    }

    case 'SHEEP': {
      const bmp = isAirborne
        ? SHEEP_BITMAP_SKIP
        : Math.sin(hopPhase * 9) >= 0
          ? SHEEP_BITMAP_WALK_A
          : SHEEP_BITMAP_WALK_B;
      const palette: Record<string, number> = {
        O: hex('#1c1917') >>> 0,
        W: hex('#fafaf9') >>> 0,
        S: hex('#d6d3d1') >>> 0,
        F: hex('#44403c') >>> 0,
        E: hex('#fef08a') >>> 0,
        L: hex('#292524') >>> 0,
      };
      return stampBitmap(
        sandMatrix,
        gx,
        gy,
        bmp,
        palette,
        CellMat.SheepWool,
        facing === -1
      );
    }

    case 'ROAST_LAMB': {
      const palette: Record<string, number> = {
        O: hex('#2e1305') >>> 0,
        G: hex('#fbbf24') >>> 0, // Golden honey glaze
        M: hex('#b45309') >>> 0, // Roasted amber meat
        R: hex('#92400e') >>> 0, // Deep seared roast
        C: hex('#451a03') >>> 0, // Char grill lines
        D: hex('#78350f') >>> 0, // Underside shadow
        B: hex('#f5f5f4') >>> 0, // White protruding bone handle
      };
      const count = stampBitmap(
        sandMatrix,
        gx,
        gy,
        ROAST_LAMB_BITMAP,
        palette,
        CellMat.RoastLamb
      );
      // Savory rising steam whiff off the freshly roasted lamb!
      if (Math.floor(animTime * 8 + arenaX) % 7 === 0) {
        sandMatrix.setCell(gx - 1, gy - 5, CellMat.Steam, CELL_OWNER_NEUTRAL, 32);
      }
      return count;
    }

    case 'METAL': {
      const isCoin =
        item.metalId === 'MET-01' ||
        item.metalId === 'MET-02' ||
        item.metalId === 'MET-03';
      const ramp = getMetalRamp(item.metalId);
      const glint = Math.sin(animTime * 7 + spinPhase * 2) > 0.45;
      const palette: Record<string, number> = {
        O: ramp.outline,
        D: ramp.dark,
        M: ramp.mid,
        L: glint ? ramp.shine : ramp.light,
        S: ramp.shine,
      };
      return stampBitmap(
        sandMatrix,
        gx,
        gy,
        isCoin ? COINS_BITMAP : INGOT_BITMAP,
        palette,
        CellMat.InvulnMetal,
        Math.cos(spinPhase) < 0
      );
    }

    case 'CROWN': {
      const glint = Math.sin(animTime * 8) > 0.35;
      const palette: Record<string, number> = {
        O: hex('#451a03') >>> 0,
        S: hex('#ffffff') >>> 0,
        L: glint ? hex('#ffffff') >>> 0 : hex('#fef08a') >>> 0,
        M: hex('#facc15') >>> 0,
        D: hex('#b45309') >>> 0,
        R: hex('#ef4444') >>> 0,
        G: hex('#22c55e') >>> 0,
        B: hex('#38bdf8') >>> 0,
      };
      return stampBitmap(sandMatrix, gx, gy, CROWN_BITMAP, palette, CellMat.CrownToken);
    }

    case 'INTACT_BONE':
    case 'BULK_BONE': {
      const palette: Record<string, number> = {
        O: hex('#1c1917') >>> 0,
        L: hex('#ffffff') >>> 0,
        M: hex('#e7e5e4') >>> 0,
        D: hex('#a8a29e') >>> 0,
      };
      return stampBitmap(sandMatrix, gx, gy, BONE_BITMAP, palette, CellMat.BoneToken);
    }

    case 'INGREDIENT': {
      if (item.ingId === 'ING-01') {
        const palette: Record<string, number> = {
          O: hex('#14532d') >>> 0,
          G: hex('#22c55e') >>> 0,
          M: hex('#86efac') >>> 0,
          B: hex('#92400e') >>> 0,
          D: hex('#451a03') >>> 0,
        };
        return stampBitmap(sandMatrix, gx, gy, HEARTWOOD_BITMAP, palette, CellMat.BoneToken);
      }
      if (item.ingId === 'ING-02') {
        const palette: Record<string, number> = {
          O: hex('#1e1b4b') >>> 0,
          S: hex('#f5d0fe') >>> 0,
          L: hex('#c084fc') >>> 0,
          M: hex('#7e22ce') >>> 0,
          D: hex('#3b0764') >>> 0,
        };
        return stampBitmap(sandMatrix, gx, gy, SCALE_BITMAP, palette, CellMat.BoneToken);
      }
      if (item.ingId === 'ING-03') {
        const palette: Record<string, number> = {
          O: hex('#0f172a') >>> 0,
          S: hex('#ffffff') >>> 0,
          L: hex('#e2e8f0') >>> 0,
          M: hex('#94a3b8') >>> 0,
          D: hex('#475569') >>> 0,
          '0': hex('#0f172a') >>> 0,
        };
        return stampBitmap(sandMatrix, gx, gy, QUICKSILVER_BITMAP, palette, CellMat.BoneToken);
      }
      // ING-04 Wool / Hide bundle
      const palette: Record<string, number> = {
        O: hex('#292524') >>> 0,
        S: hex('#ffffff') >>> 0,
        L: hex('#f5f5f4') >>> 0,
        M: hex('#d6d3d1') >>> 0,
        D: hex('#78716c') >>> 0,
      };
      return stampBitmap(sandMatrix, gx, gy, SCALE_BITMAP, palette, CellMat.BoneToken);
    }

    case 'DRAGON_EGG': {
      const colorSpec = COLOR_CATALOG[item.egg.offspringTemplate.color] ?? COLOR_CATALOG['Y-C01'];
      const pulse = Math.sin(animTime * 6) > 0.3;
      const rarityTrimHex =
        item.rarity === 'Planar'
          ? '#f43f5e'
          : item.rarity === 'Mythic'
          ? '#c084fc'
          : item.rarity === 'Rare'
          ? '#38bdf8'
          : '#facc15';
      const palette: Record<string, number> = {
        O: hex(colorSpec.outlineHex) >>> 0,
        H: pulse ? hex('#ffffff') >>> 0 : hex(colorSpec.highlightHex) >>> 0,
        S: hex('#ffffff') >>> 0,
        M: hex(colorSpec.primaryHex) >>> 0,
        P: pulse ? hex(rarityTrimHex) >>> 0 : hex(colorSpec.accentHex) >>> 0,
        D: scaleHexColor(colorSpec.primaryHex, 0.55),
        N: hex('#451a03') >>> 0,
        W: hex('#d97706') >>> 0,
        n: hex('#78350f') >>> 0,
      };
      return stampBitmap(sandMatrix, gx, gy, DRAGON_EGG_BITMAP, palette, CellMat.CrownToken);
    }

    case 'ROYAL': {
      const crownGlint = Math.sin(animTime * 8 + arenaX * 0.04) > 0.25;
      const royalRace = inferRaceFromFactionOrId(
        item.royal.originFactionId,
        item.royal.id
      );
      const royalElement = inferElementFromFactionOrEnv(
        item.royal.originFactionId
      );
      const feudalRank = bioRankToFeudalRank(item.royal.rank);

      // Stamp the 8xElement Royal Matrix sprite (6x5 Racial Head + 6x8 Universal Humanoid Body)
      let count = stampRoyalMatrixToWorkbookMatrix(
        sandMatrix,
        gx,
        gy,
        royalRace,
        royalElement,
        feudalRank,
        !royalShielded && facing === -1,
        royalShielded ? CellMat.CrownToken : CellMat.SheepWool,
        CELL_OWNER_NEUTRAL
      );

      // Execute the Royal's Always-On Same-Element Racial Sand Aura on surrounding matching particles
      const royalRpg = createDefaultRPGProfile(
        royalRace,
        royalElement,
        feudalRank
      );
      applyRacialSandAuraToWorkbookMatrix(
        sandMatrix,
        gx,
        gy,
        facing,
        false,
        royalRpg,
        Math.floor(animTime * 60)
      );

      // Magic Royal Shield: Shimmering Golden Protective Bubble + Crown Crest!
      if (royalShielded) {
        const bubbleRadius = 9;
        const goldBright = hex('#fef08a') >>> 0;
        const goldCore = hex('#facc15') >>> 0;
        const goldDeep = hex('#d97706') >>> 0;
        const whiteGlint = hex('#ffffff') >>> 0;
        const shimmerPhase = animTime * 6.5;

        for (let dy = -bubbleRadius; dy <= bubbleRadius; dy++) {
          for (let dx = -bubbleRadius; dx <= bubbleRadius; dx++) {
            const dist = Math.hypot(dx, dy);
            if (dist >= bubbleRadius - 1.05 && dist <= bubbleRadius + 0.35) {
              const angle = Math.atan2(dy, dx);
              const wave = Math.sin(angle * 3 + shimmerPhase);
              const col =
                wave > 0.72
                  ? whiteGlint
                  : wave > 0.1
                  ? goldBright
                  : wave > -0.45
                  ? goldCore
                  : goldDeep;
              sandMatrix.stampSpritePixel(
                gx + dx,
                gy + dy,
                CellMat.CrownToken,
                col,
                CELL_OWNER_NEUTRAL
              );
              count++;
            } else if (
              dist >= bubbleRadius - 2.2 &&
              dist < bubbleRadius - 1.05 &&
              ((dx + dy + Math.floor(animTime * 8)) & 3) === 0
            ) {
              // Subtle inner specular arcs inside the golden bubble
              sandMatrix.stampSpritePixel(
                gx + dx,
                gy + dy,
                CellMat.CrownToken,
                goldBright,
                CELL_OWNER_NEUTRAL
              );
              count++;
            }
          }
        }

        // Floating Golden Royal Crown crest perched right above the Magic Shield bubble
        const crownBobY = Math.round(Math.sin(animTime * 4.5) * 0.6);
        const crestPalette: Record<string, number> = {
          O: hex('#451a03') >>> 0,
          Y: hex('#facc15') >>> 0,
          S: crownGlint ? whiteGlint : goldBright,
          M: hex('#ef4444') >>> 0,
        };
        count += stampBitmap(
          sandMatrix,
          gx,
          gy - bubbleRadius - 2 + crownBobY,
          SHIELD_CREST_CROWN_BITMAP,
          crestPalette,
          CellMat.CrownToken
        );
      }

      return count;
    }

    default: {
      // MONSTER fallback
      const palette: Record<string, number> = {
        O: hex('#1e1b4b') >>> 0,
        Y: hex('#facc15') >>> 0,
        F: hex('#fde68a') >>> 0,
        R: hex('#be123c') >>> 0,
        B: hex('#38bdf8') >>> 0,
      };
      return stampBitmap(
        sandMatrix,
        gx,
        gy,
        MONSTER_FALLBACK_BITMAP,
        palette,
        CellMat.BoneToken
      );
    }
  }
}

// ============================================================================
// PURE RESOURCE STATE & PHYSICS HELPERS
// ============================================================================

export function isMetalCargo(item: CargoItem): boolean {
  return item.kind === 'METAL';
}

export function roastSheepItem(item: CargoItem): CargoItem {
  if (item.kind !== 'SHEEP') return item;
  return {
    id: item.id,
    kind: 'ROAST_LAMB',
    name: 'Roast Lamb',
    weight: 2,
  };
}

/**
 * Calculates the significant Dragon XP reward for feeding/digesting a captured Royal.
 * Sovereigns (Kings/Queens) grant 650 XP; Heirs (Princes/Princesses) grant 450 XP;
 * young Royals grant 300 XP.
 */
export function calculateRoyalFeastXp(royal: RoyalPerson): number {
  if (royal.rank === 'BIO-04') return 650;
  if (royal.rank === 'BIO-03') return 450;
  return 300;
}

/**
 * Activates the Golden Magic Royal Shield on an unshielded Royal arena pickup when damaged.
 * Protects the Royal inside a floating golden bubble with a crown until picked up/swallowed.
 * Returns true on the first activation, false if already shielded or not a Royal.
 */
export function triggerRoyalMagicShield(pk: PhysicalPickupBody): boolean {
  if (pk.item.kind !== 'ROYAL' || pk.royalShielded) return false;
  pk.royalShielded = true;
  pk.royalShieldPulse = 0;
  pk.vx *= 0.2;
  pk.vy = Math.min(pk.vy, -65);
  pk.kickCooldown = 0.5;
  return true;
}

function wrapDeltaX(dx: number, arenaW: number): number {
  let d = dx;
  if (d > arenaW / 2) d -= arenaW;
  if (d < -arenaW / 2) d += arenaW;
  return d;
}

/**
 * Checks whether a pickup body is currently resting on a ledge or the arena floor.
 * Returns the supporting ledge (or null if on floor / airborne) and grounded status.
 */
function findSupportLedge(
  x: number,
  y: number,
  ledges: readonly ArenaLedgeRect[],
  halfHeight: number
): ArenaLedgeRect | null {
  for (let i = 0; i < ledges.length; i++) {
    const l = ledges[i];
    if (
      x >= l.x + 6 &&
      x <= l.x + l.w - 6 &&
      Math.abs(y + halfHeight - l.y) <= 4
    ) {
      return l;
    }
  }
  return null;
}

/**
 * Steps live Wool Sheep AI & physics:
 * - Wanders gently back and forth across ledges & the arena floor
 * - Reverses at ledge edges so sheep graze naturally without walking off cliffs
 * - Periodically skips/hops playfully into the air with bouncy wool legs!
 */
export function stepSheepBehavior(
  pk: PhysicalPickupBody,
  dt: number,
  ledges: readonly ArenaLedgeRect[],
  arenaW: number,
  arenaH: number,
  randFn: () => number = Math.random
): void {
  const halfH = 16;
  const floorY = arenaH - 42;

  pk.kickCooldown = Math.max(0, pk.kickCooldown - dt);
  pk.wanderTimer -= dt;
  pk.hopTimer -= dt;

  const support = findSupportLedge(pk.x, pk.y, ledges, halfH);
  const onFloor = pk.y >= floorY - 2;
  const grounded = (support !== null || onFloor) && Math.abs(pk.vy) < 28;

  // Periodic direction changes while wandering
  if (pk.wanderTimer <= 0) {
    pk.wanderTimer = 1.6 + randFn() * 2.4;
    if (randFn() < 0.55) {
      pk.facing = pk.facing === 1 ? -1 : 1;
    }
  }

  // Keep grazing sheep from blindly stepping off ledge edges unless blasted/kicked fast
  if (support && Math.abs(pk.vx) < 95) {
    if (pk.x <= support.x + 18 && pk.facing === -1) {
      pk.facing = 1;
    } else if (pk.x >= support.x + support.w - 18 && pk.facing === 1) {
      pk.facing = -1;
    }
  }

  // Gentle trot velocity toward facing direction (blended so explosions/kicks still knock sheep around!)
  const trotSpeed = 42;
  if (grounded) {
    const targetVx = pk.facing * trotSpeed;
    pk.vx += (targetVx - pk.vx) * Math.min(1, dt * 6);
    pk.hopPhase += dt * (Math.abs(pk.vx) * 0.04 + 0.5);

    // Playful skipping hop!
    if (pk.hopTimer <= 0) {
      pk.vy = -(135 + randFn() * 45);
      pk.vx = pk.facing * (54 + randFn() * 28);
      pk.hopTimer = 1.15 + randFn() * 1.9;
    }
  } else {
    pk.hopPhase += dt * 3.5;
  }

  // Gravity & vertical integration
  const prevY = pk.y;
  pk.vy = Math.min(460, pk.vy + 430 * dt);
  pk.x = ((pk.x + pk.vx * dt) % arenaW + arenaW) % arenaW;
  pk.y += pk.vy * dt;

  // Ledge landing
  if (pk.vy > 0) {
    for (let i = 0; i < ledges.length; i++) {
      const l = ledges[i];
      if (
        pk.x >= l.x + 6 &&
        pk.x <= l.x + l.w - 6 &&
        prevY + halfH <= l.y + 8 &&
        pk.y + halfH >= l.y
      ) {
        pk.y = l.y - halfH;
        pk.vy = pk.vy > 180 ? -pk.vy * 0.25 : 0;
        break;
      }
    }
  }

  // Arena ceiling & floor bounds
  if (pk.y < 36) {
    pk.y = 36;
    pk.vy = Math.abs(pk.vy) * 0.35;
  }
  if (pk.y > floorY) {
    pk.y = floorY;
    pk.vy = pk.vy > 180 ? -pk.vy * 0.25 : 0;
  }
}

/**
 * Steps Royal Family Defender behavior in the Joust Arena:
 * - While unshielded: walks and hops across ledges & the floor just like sheep.
 * - Once damaged & protected by the Magic Royal Shield: hovers gently inside a glowing
 *   golden bubble with a crown, immune to further harm/kicks/explosions until picked up!
 */
export function stepRoyalBehavior(
  pk: PhysicalPickupBody,
  dt: number,
  ledges: readonly ArenaLedgeRect[],
  arenaW: number,
  arenaH: number,
  randFn: () => number = Math.random
): void {
  if (!pk.royalShielded) {
    stepSheepBehavior(pk, dt, ledges, arenaW, arenaH, randFn);
    return;
  }

  // Protected inside the Magic Royal Shield golden bubble — float safely in place!
  pk.kickCooldown = Math.max(0, pk.kickCooldown - dt);
  pk.royalShieldPulse = (pk.royalShieldPulse ?? 0) + dt;
  const drag = Math.pow(0.05, dt);
  pk.vx *= drag;
  pk.vy *= drag;
  if (Math.abs(pk.vx) < 2) pk.vx = 0;
  if (Math.abs(pk.vy) < 2) pk.vy = 0;

  const hoverVy = Math.sin(pk.royalShieldPulse * 3.2) * 14;
  pk.x = ((pk.x + pk.vx * dt) % arenaW + arenaW) % arenaW;
  pk.y += (pk.vy + hoverVy) * dt;

  // Keep the golden bubble cleanly floating within easy reach above the floor & below the ceiling
  const minY = 66;
  const maxY = arenaH - 64;
  if (pk.y < minY) {
    pk.y = minY;
    pk.vy = Math.max(0, pk.vy);
  } else if (pk.y > maxY) {
    pk.y = maxY;
    pk.vy = Math.min(0, pk.vy);
  }
}

/**
 * Steps rigid-body physics for Gems, Roast Lamb, Invulnerable Metals, Bones, and Ingredients.
 * Invulnerable Metals have higher restitution (0.54) so they bounce, clatter, and ricochet
 * dramatically when kicked or exploded around the Joust arena!
 */
export function stepPhysicalPickupBody(
  pk: PhysicalPickupBody,
  dt: number,
  ledges: readonly ArenaLedgeRect[],
  arenaW: number,
  arenaH: number
): { hitTerrain: boolean } {
  const halfH = 14;
  const floorY = arenaH - 42;
  const isMetal = isMetalCargo(pk.item);
  const restitution = isMetal ? 0.54 : 0.32;
  let hitTerrain = false;

  pk.kickCooldown = Math.max(0, pk.kickCooldown - dt);

  const prevY = pk.y;
  pk.vy = Math.min(560, pk.vy + 440 * dt);
  pk.x = ((pk.x + pk.vx * dt) % arenaW + arenaW) % arenaW;
  pk.y += pk.vy * dt;

  // Spin coins/ingots/gems while moving fast
  if (Math.abs(pk.vx) > 22 || Math.abs(pk.vy) > 40) {
    pk.spinPhase += dt * (Math.abs(pk.vx) * 0.032 + 2.2);
  }

  let grounded = false;

  // Ledge collision (top landing & underside bounce for fast-kicked/exploded items)
  for (let i = 0; i < ledges.length; i++) {
    const l = ledges[i];
    if (pk.x >= l.x + 4 && pk.x <= l.x + l.w - 4) {
      if (pk.vy > 0 && prevY + halfH <= l.y + 10 && pk.y + halfH >= l.y) {
        pk.y = l.y - halfH;
        hitTerrain = true;
        if (Math.abs(pk.vy) > 75) {
          pk.vy = -pk.vy * restitution;
          pk.vx *= isMetal ? 0.88 : 0.78;
        } else {
          pk.vy = 0;
          grounded = true;
        }
        break;
      } else if (
        pk.vy < 0 &&
        prevY - halfH >= l.y + l.h - 10 &&
        pk.y - halfH <= l.y + l.h
      ) {
        pk.y = l.y + l.h + halfH;
        pk.vy = Math.abs(pk.vy) * restitution;
        hitTerrain = true;
        break;
      }
    }
  }

  // Ceiling bounce
  if (pk.y < 32) {
    pk.y = 32;
    pk.vy = Math.abs(pk.vy) * restitution;
    hitTerrain = true;
  }

  // Floor bounce
  if (pk.y >= floorY) {
    pk.y = floorY;
    hitTerrain = true;
    if (Math.abs(pk.vy) > 75) {
      pk.vy = -pk.vy * restitution;
      pk.vx *= isMetal ? 0.88 : 0.78;
    } else {
      pk.vy = 0;
      grounded = true;
    }
  }

  // Ground drag vs light air drag
  if (grounded) {
    const drag = Math.pow(isMetal ? 0.14 : 0.06, dt);
    pk.vx *= drag;
    if (Math.abs(pk.vx) < 4) pk.vx = 0;
  } else {
    pk.vx *= Math.pow(0.84, dt);
  }

  return { hitTerrain };
}

/**
 * Physically kicks an arena pickup (especially invulnerable Coins & Ingots!) when a
 * dragon flies past it without crouching to eat it.
 * Returns true if a physical kick impulse was applied.
 */
export function applyDragonKickToPickup(
  pk: PhysicalPickupBody,
  dragonX: number,
  dragonY: number,
  dragonVx: number,
  dragonVy: number,
  dragonScale: number,
  arenaW: number
): boolean {
  if (pk.floatingCrown || pk.royalShielded || pk.kickCooldown > 0) return false;
  const speedSq = dragonVx * dragonVx + dragonVy * dragonVy;
  if (speedSq < 900) return false; // Dragon must be moving (>30 px/s) to kick

  const dx = wrapDeltaX(pk.x - dragonX, arenaW);
  const dy = pk.y - dragonY;
  const kickRadius = 38 * dragonScale;
  const distSq = dx * dx + dy * dy;
  if (distSq > kickRadius * kickRadius) return false;

  const isMetal = isMetalCargo(pk.item);
  const dist = Math.max(8, Math.sqrt(distSq));
  const dirX = Math.abs(dragonVx) > 25 ? Math.sign(dragonVx) : dx / dist;
  const speed = Math.sqrt(speedSq);
  const boost = isMetal ? 1.45 : 1.05;

  pk.vx = dirX * Math.max(150, speed * boost) + (dx / dist) * 65;
  pk.vy = Math.min(-130, dragonVy * 0.55 - (isMetal ? 175 : 135));
  pk.kickCooldown = 0.28;
  pk.facing = dirX >= 0 ? 1 : -1;
  return true;
}

/**
 * Blasts physical pickups (especially invulnerable Metals, Gems, Sheep, Roast Lamb)
 * outward and upward when a Mortar, Gem Energy Nova, Warhammer slam, or Dragon Death explodes!
 * Returns true if the pickup was within the blast radius and launched.
 */
export function applyExplosionImpulseToPickup(
  pk: PhysicalPickupBody,
  blastX: number,
  blastY: number,
  blastRadius: number,
  blastStrength: number,
  arenaW: number
): boolean {
  if (pk.floatingCrown || pk.royalShielded) return false;
  const dx = wrapDeltaX(pk.x - blastX, arenaW);
  const dy = pk.y - blastY;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist > blastRadius) return false;

  const falloff = 1 - dist / blastRadius;
  const safeDist = Math.max(10, dist);
  const nx = dx / safeDist;
  const ny = dy / safeDist;
  const metalBonus = isMetalCargo(pk.item) ? 1.32 : 1.0;
  const impulse = blastStrength * (0.45 + 0.55 * falloff) * metalBonus;

  pk.vx += nx * impulse;
  pk.vy += ny * impulse * 0.72 - impulse * 0.62;
  // Clamp extreme speeds so coins/ingots stay readable and fun to watch ricochet
  pk.vx = Math.max(-580, Math.min(580, pk.vx));
  pk.vy = Math.max(-520, Math.min(460, pk.vy));
  pk.kickCooldown = 0.16;
  return true;
}

export type InstantPickupTarget =
  | { kind: 'PICKUP'; index: number; dist: number }
  | { kind: 'STUNNED_MONSTER'; index: number; dist: number };

/**
 * Selects the best instant single-button pickup target within `reachPx` (screen-wrap-aware):
 * 1. Prioritizes any unclaimed Floating Crown within reach.
 * 2. Otherwise selects the closest non-armed arena pickup or stunned monster egg within reach.
 */
export function findBestInstantPickupTarget(params: {
  playerX: number;
  playerY: number;
  arenaW: number;
  reachPx?: number;
  pickups: readonly {
    x: number;
    y: number;
    armedNova?: boolean;
    isFloatingCrown?: boolean;
  }[];
  monsters: readonly {
    x: number;
    y: number;
    isStunnedEgg: boolean;
  }[];
}): InstantPickupTarget | null {
  const { playerX, playerY, arenaW, pickups, monsters } = params;
  const reachPx = params.reachPx ?? 96;

  // 1. Prioritize Floating Crowns within reach
  let bestCrownIdx = -1;
  let bestCrownDist = Infinity;
  for (let i = 0; i < pickups.length; i++) {
    const pk = pickups[i];
    if (pk.armedNova || !pk.isFloatingCrown) continue;
    const dx = wrapDeltaX(pk.x - playerX, arenaW);
    const dy = pk.y - playerY;
    const dist = Math.hypot(dx, dy);
    if (dist <= reachPx && dist < bestCrownDist) {
      bestCrownDist = dist;
      bestCrownIdx = i;
    }
  }
  if (bestCrownIdx !== -1) {
    return { kind: 'PICKUP', index: bestCrownIdx, dist: bestCrownDist };
  }

  // 2. Otherwise find closest non-armed pickup or stunned monster egg within reach
  let best: InstantPickupTarget | null = null;

  for (let i = 0; i < pickups.length; i++) {
    const pk = pickups[i];
    if (pk.armedNova) continue;
    const dx = wrapDeltaX(pk.x - playerX, arenaW);
    const dy = pk.y - playerY;
    const dist = Math.hypot(dx, dy);
    if (dist <= reachPx && (!best || dist < best.dist)) {
      best = { kind: 'PICKUP', index: i, dist };
    }
  }

  for (let i = 0; i < monsters.length; i++) {
    const mon = monsters[i];
    if (!mon.isStunnedEgg) continue;
    const dx = wrapDeltaX(mon.x - playerX, arenaW);
    const dy = mon.y - playerY;
    const dist = Math.hypot(dx, dy);
    if (dist <= reachPx && (!best || dist < best.dist)) {
      best = { kind: 'STUNNED_MONSTER', index: i, dist };
    }
  }

  return best;
}

