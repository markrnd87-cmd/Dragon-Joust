/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon Joust — PixelFX Biome Hex Tile Sprites & Terrain Variation Engine
 *
 * Generates convincing, animated 16-bit pixel-art terrain sprites for every hex tile
 * on the strategic World Map using patch-gg/pixelfx (`PixelFxModule`, `Painter`, `Rng`,
 * `hex`, `mix`, `flare`, `sparkle`, `bolt`).
 *
 * Covers all 8 workbook environments (ENV-01..ENV-P02) + Open Sea Channel (SEA),
 * with 4 deterministic spatial variants per biome so neighboring hexes organically vary
 * in elevation, flora, lava veins, ice ridges, boughs, ruins, and animated ambient FX.
 */

import {
  bolt,
  clamp,
  hex,
  mix,
  PixelFxModule,
  Rng,
  WHITE,
} from 'pixelfx';
import { EnvironmentId } from './types';

export type HexTerrainKey = EnvironmentId | 'SEA';

export const HEX_TILE_TEX_W = 46;
export const HEX_TILE_TEX_H = 52;
export const HEX_TILE_VARIANTS = 4;

export const ALL_HEX_TERRAIN_KEYS: HexTerrainKey[] = [
  'ENV-01',
  'ENV-02',
  'ENV-03',
  'ENV-04',
  'ENV-05',
  'ENV-06',
  'ENV-P01',
  'ENV-P02',
  'SEA',
];

/**
 * Deterministic spatial hash returning variant 0..3 for any axial hex coordinate (q, r).
 */
export function getHexTerrainVariant(q: number, r: number): number {
  let h = (q * 374761393 + r * 668265263) ^ 0x5bf03635;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) % HEX_TILE_VARIANTS;
}

/**
 * Exact pointy-top hex interior membership test in local centered coordinates
 * (lx in [-W/2, W/2], ly in [-H/2, H/2]) matching radius R = 25px.
 */
export function isInsidePointyHex(lx: number, ly: number, radius = 24.5): boolean {
  const ax = Math.abs(lx);
  const ay = Math.abs(ly);
  const halfW = (Math.sqrt(3) / 2) * radius;
  if (ax > halfW || ay > radius) return false;
  // Upper/lower sloped edges: ay <= radius - ax / sqrt(3)
  return ay <= radius - ax / Math.sqrt(3) + 0.35;
}

/**
 * Checks if a pixel lies on the outer bevel/rim of the pointy-top hex mask.
 */
export function isHexBevelEdge(lx: number, ly: number, radius = 24.5): boolean {
  return isInsidePointyHex(lx, ly, radius) && !isInsidePointyHex(lx, ly, radius - 1.5);
}

/**
 * Deterministic 2D value noise (0..1) for layered pixel terrain elevation & dithering.
 */
function hash2D(x: number, y: number, seed: number): number {
  let n = Math.imul(x + seed * 31, 374761393) + Math.imul(y - seed * 17, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2D(xi, yi, seed);
  const b = hash2D(xi + 1, yi, seed);
  const c = hash2D(xi, yi + 1, seed);
  const d = hash2D(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// Precomputed 4x4 Bayer ordered dithering threshold matrix (0..1)
const BAYER4 = [
  0 / 16, 8 / 16, 2 / 16, 10 / 16,
  12 / 16, 4 / 16, 14 / 16, 6 / 16,
  3 / 16, 11 / 16, 1 / 16, 9 / 16,
  15 / 16, 7 / 16, 13 / 16, 5 / 16,
];

function bayerAt(x: number, y: number): number {
  return BAYER4[((y & 3) << 2) | (x & 3)];
}

/**
 * Maps a HexTerrainKey to its registered custom PixelFX effect ID (`joust-hex/*`).
 */
export function getHexTerrainPixelFxId(key: HexTerrainKey): string {
  return `joust-hex/${key}`;
}

interface TerrainPalette {
  deep: number;
  base: number;
  mid: number;
  high: number;
  accent: number;
  accentBright: number;
  rimLight: number;
  rimShadow: number;
}

const TERRAIN_PALETTES: Record<HexTerrainKey, TerrainPalette> = {
  'ENV-01': {
    // Volcanic Caldera: Basalt & glowing magma veins
    deep: hex('#1c0d0c'),
    base: hex('#2e1714'),
    mid: hex('#47241e'),
    high: hex('#69392e'),
    accent: hex('#ea580c'),
    accentBright: hex('#fde047'),
    rimLight: hex('#7c2d12'),
    rimShadow: hex('#140706'),
  },
  'ENV-02': {
    // Alpine Glacier: Glacial sapphire, frost crags & snow drifts
    deep: hex('#112c46'),
    base: hex('#1c486e'),
    mid: hex('#3b82b6'),
    high: hex('#bae6fd'),
    accent: hex('#e0f2fe'),
    accentBright: hex('#ffffff'),
    rimLight: hex('#7dd3fc'),
    rimShadow: hex('#0b1f33'),
  },
  'ENV-03': {
    // Storm Peaks: Slate mountain ridges, indigo cloud shadow & lightning
    deep: hex('#19142b'),
    base: hex('#2b2345'),
    mid: hex('#473b6b'),
    high: hex('#746896'),
    accent: hex('#eab308'),
    accentBright: hex('#fef08a'),
    rimLight: hex('#6d5a9e'),
    rimShadow: hex('#100c1c'),
  },
  'ENV-04': {
    // Acid Canopy & Marsh: Bog moss, gnarled cypress & bubbling acid pools
    deep: hex('#0c2115'),
    base: hex('#143622'),
    mid: hex('#1f5732'),
    high: hex('#3f8236'),
    accent: hex('#84cc16'),
    accentBright: hex('#d9f99d'),
    rimLight: hex('#367a34'),
    rimShadow: hex('#08170e'),
  },
  'ENV-05': {
    // Pastoral Heartland: Lush dappled meadows, timber copses & stone trails
    deep: hex('#19381f'),
    base: hex('#24542a'),
    mid: hex('#387a34'),
    high: hex('#5ca341'),
    accent: hex('#a3e635'),
    accentBright: hex('#fef08a'),
    rimLight: hex('#4d943c'),
    rimShadow: hex('#112615'),
  },
  'ENV-06': {
    // Dragon Graveyard: Ashen earth, bleached rib bones & soul-chill mist
    deep: hex('#151d21'),
    base: hex('#212e33'),
    mid: hex('#36494f'),
    high: hex('#a8a29e'),
    accent: hex('#2dd4bf'),
    accentBright: hex('#ccfbf1'),
    rimLight: hex('#4e666e'),
    rimShadow: hex('#0d1316'),
  },
  'ENV-P01': {
    // Celestial Spire (Heaven): Sunlit alabaster clouds & golden marble terraces
    deep: hex('#3a311c'),
    base: hex('#63542d'),
    mid: hex('#a88d4c'),
    high: hex('#ebd89f'),
    accent: hex('#facc15'),
    accentBright: hex('#fffbeb'),
    rimLight: hex('#fde68a'),
    rimShadow: hex('#2b2312'),
  },
  'ENV-P02': {
    // Brimstone Abyss (Hell): Scorched obsidian crust & seething crimson fissures
    deep: hex('#1a060a'),
    base: hex('#300a12'),
    mid: hex('#54111c'),
    high: hex('#7f1d1d'),
    accent: hex('#f43f5e'),
    accentBright: hex('#fdba74'),
    rimLight: hex('#991b1b'),
    rimShadow: hex('#120306'),
  },
  SEA: {
    // Open Sea Channel: Deep cerulean tides, shoal turquoise & whitecap foam
    deep: hex('#071d36'),
    base: hex('#0b2d52'),
    mid: hex('#124a7d'),
    high: hex('#1e6fa8'),
    accent: hex('#38bdf8'),
    accentBright: hex('#e0f2fe'),
    rimLight: hex('#2563eb'),
    rimShadow: hex('#051426'),
  },
};

interface CachedBasePixel {
  lx: number;
  ly: number;
  color: number;
  elev: number;
  isFeature: boolean;
}

/**
 * Draws a crisp isometric pixel-art tree/conifer/cypress cluster clipped inside the hex.
 */
function stampPixelTree(
  plot: (x: number, y: number, col: number, elev?: number) => void,
  tx: number,
  ty: number,
  trunkCol: number,
  darkLeaf: number,
  midLeaf: number,
  litLeaf: number,
  isPine: boolean
) {
  plot(tx, ty + 1, trunkCol, 0.7);
  plot(tx, ty, trunkCol, 0.7);
  if (isPine) {
    // Layered triangular evergreen conifer
    for (let dx = -2; dx <= 2; dx++) plot(tx + dx, ty - 1, dx < 0 ? litLeaf : darkLeaf, 0.85);
    for (let dx = -2; dx <= 2; dx++) plot(tx + dx, ty - 2, dx <= 0 ? midLeaf : darkLeaf, 0.88);
    for (let dx = -1; dx <= 1; dx++) plot(tx + dx, ty - 3, dx < 0 ? litLeaf : midLeaf, 0.92);
    plot(tx, ty - 4, litLeaf, 0.95);
    plot(tx, ty - 5, litLeaf, 0.96);
  } else {
    // Broad oak / marsh canopy crown
    for (let dy = -4; dy <= -1; dy++) {
      const w = dy === -4 || dy === -1 ? 1 : 2;
      for (let dx = -w; dx <= w; dx++) {
        const c = dy <= -3 && dx <= 0 ? litLeaf : dx > 0 || dy === -1 ? darkLeaf : midLeaf;
        plot(tx + dx, ty + dy, c, 0.9);
      }
    }
  }
}

/**
 * Draws a crisp stepped pixel-art mountain peak with sunlit left ridge & shadowed right slope.
 */
function stampPixelPeak(
  plot: (x: number, y: number, col: number, elev?: number) => void,
  px: number,
  py: number,
  height: number,
  leftCol: number,
  rightCol: number,
  capCol: number
) {
  for (let row = 0; row < height; row++) {
    const y = py - height + 1 + row;
    const halfW = Math.floor(row * 0.85) + 1;
    for (let dx = -halfW; dx <= halfW; dx++) {
      const isCap = row <= Math.max(1, Math.floor(height * 0.32));
      const c = isCap
        ? dx <= 0
          ? capCol
          : mix(capCol, rightCol, 0.35)
        : dx <= 0
        ? leftCol
        : rightCol;
      plot(px + dx, y, c, 0.85 + (1 - row / height) * 0.15);
    }
  }
}

/**
 * Precomputes the static handcrafted pixel-art terrain relief inside a hex for `(key, variant)`
 * so the 60fps `draw()` loop stays ultra-fast while animating water waves, lava glow,
 * lightning flashes, drifting spores/pollen, snow shimmer, and graveyard wisps on top!
 */
function buildStaticTerrainPixels(key: HexTerrainKey, variant: number): CachedBasePixel[] {
  const pal = TERRAIN_PALETTES[key];
  const seed = variant * 193 + ALL_HEX_TERRAIN_KEYS.indexOf(key) * 53 + 17;
  const rng = new Rng(seed);
  const grid = new Map<string, CachedBasePixel>();

  const plot = (lx: number, ly: number, color: number, elev = 0.5, isFeature = false) => {
    const ix = Math.round(lx);
    const iy = Math.round(ly);
    if (!isInsidePointyHex(ix, iy, 24.2)) return;
    grid.set(`${ix},${iy}`, { lx: ix, ly: iy, color, elev, isFeature });
  };

  // Pass 1: Base dithered elevation topography + 3D beveled hex rim
  for (let ly = -25; ly <= 25; ly++) {
    for (let lx = -22; lx <= 22; lx++) {
      if (!isInsidePointyHex(lx, ly, 24.4)) continue;

      if (isHexBevelEdge(lx, ly, 24.4)) {
        // Directional top-left sunlit rim vs bottom-right recessed cliff shadow
        const rimCol = lx + ly < 0 ? pal.rimLight : pal.rimShadow;
        plot(lx, ly, rimCol, 0.2, false);
        continue;
      }

      const n1 = smoothNoise((lx + 30) * 0.14, (ly + 30) * 0.14, seed);
      const n2 = smoothNoise((lx + 60) * 0.32, (ly + 60) * 0.32, seed + 7);
      const elev = clamp(n1 * 0.72 + n2 * 0.28 - ly * 0.008, 0, 1);
      const d = bayerAt(lx + 32, ly + 32);

      let col = pal.base;
      if (elev > 0.66 + (d - 0.5) * 0.16) col = pal.high;
      else if (elev > 0.45 + (d - 0.5) * 0.16) col = pal.mid;
      else if (elev < 0.28 + (d - 0.5) * 0.14) col = pal.deep;

      plot(lx, ly, col, elev, false);
    }
  }

  // Pass 2: Biome-specific convincing pixel landmarks & geographic variation (4 variants per biome)
  if (key === 'ENV-01') {
    // Volcanic Caldera: Obsidian cones, glowing lava rivulets & charred vents
    const coneX = variant % 2 === 0 ? -4 : 5;
    const coneY = variant < 2 ? 4 : 6;
    stampPixelPeak(plot, coneX, coneY, 10 + (variant % 2) * 2, pal.high, pal.deep, hex('#451a03'));
    // Glowing crater mouth at summit
    plot(coneX, coneY - 9 - (variant % 2) * 2, pal.accentBright, 1, true);
    plot(coneX - 1, coneY - 8 - (variant % 2) * 2, pal.accent, 1, true);
    plot(coneX + 1, coneY - 8 - (variant % 2) * 2, pal.accent, 1, true);
    // Secondary cinder ridge
    stampPixelPeak(plot, -coneX * 1.1, coneY + 5, 7, pal.mid, pal.deep, pal.high);
    // Winding molten magma fissure across basalt floor
    const dir = variant % 2 === 0 ? 1 : -1;
    for (let t = -13; t <= 13; t++) {
      const fx = Math.round(t);
      const fy = Math.round(Math.sin(t * 0.28 + variant) * 5 + 9 * (variant < 2 ? 1 : -0.6) * dir);
      if (isInsidePointyHex(fx, fy, 21)) {
        plot(fx, fy, pal.accent, 0.3, true);
        if (Math.abs(t) % 4 === 0) plot(fx, fy - 1, pal.accentBright, 0.3, true);
      }
    }
  } else if (key === 'ENV-02') {
    // Alpine Glacier: Twin glacier peaks, snowdrifts & frosted spruce clusters
    const leftPeak = variant % 2 === 0 ? -6 : -3;
    const rightPeak = variant % 2 === 0 ? 7 : 5;
    stampPixelPeak(plot, leftPeak, 3, 11, hex('#7dd3fc'), hex('#1e3a5f'), WHITE);
    stampPixelPeak(plot, rightPeak, 7, 9, hex('#bae6fd'), hex('#0c4a6e'), WHITE);
    // Frozen sapphire crevasse / glacial pond
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -5; dx <= 5; dx++) {
        if (dx * dx / 25 + dy * dy / 5 <= 1) {
          plot(dx - 2, dy + 12, dy < 0 ? hex('#38bdf8') : hex('#0284c7'), 0.3, true);
        }
      }
    }
    // Snow-dusted pine trees
    const pineCount = 2 + (variant % 3);
    for (let i = 0; i < pineCount; i++) {
      const px = Math.round(rng.range(-12, 12));
      const py = Math.round(rng.range(4, 15));
      stampPixelTree(plot, px, py, hex('#3f2e21'), hex('#1e3a5f'), hex('#38bdf8'), hex('#e0f2fe'), true);
    }
  } else if (key === 'ENV-03') {
    // Storm Peaks: Towering jagged obsidian/slate spires & storm cloud ledges
    stampPixelPeak(plot, 0, 5, 13, hex('#746896'), hex('#1b142e'), hex('#cbd5e1'));
    stampPixelPeak(plot, variant % 2 === 0 ? -9 : 9, 9, 8, hex('#584b82'), hex('#151026'), hex('#94a3b8'));
    stampPixelPeak(plot, variant % 2 === 0 ? 10 : -10, 12, 7, hex('#473b6b'), hex('#120e21'), hex('#94a3b8'));
    // Jagged crag rocks
    for (let i = 0; i < 6; i++) {
      const rx = Math.round(rng.range(-14, 14));
      const ry = Math.round(rng.range(-4, 16));
      plot(rx, ry, hex('#94a3b8'), 0.7, true);
      plot(rx + 1, ry + 1, hex('#19142b'), 0.6, true);
    }
  } else if (key === 'ENV-04') {
    // Acid Canopy & Marsh: Glowing acid bog pools & dark twisted swamp trees
    const poolX = variant % 2 === 0 ? 3 : -4;
    const poolY = variant < 2 ? 5 : 2;
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -8; dx <= 8; dx++) {
        const d2 = (dx * dx) / 56 + (dy * dy) / 14;
        if (d2 <= 1) {
          const c = d2 < 0.35 ? pal.accentBright : d2 < 0.75 ? pal.accent : hex('#3f6212');
          plot(poolX + dx, poolY + dy, c, 0.25, true);
        }
      }
    }
    // Marsh cypress / canopy trees around bog rim
    const treeSpots = [
      [-10, -2], [-4, -9], [8, -6], [-9, 11], [10, 10],
    ];
    for (let i = 0; i < 4; i++) {
      const [tx, ty] = treeSpots[(i + variant) % treeSpots.length];
      stampPixelTree(plot, tx, ty, hex('#291d12'), hex('#0a2915'), hex('#166534'), hex('#4d7c0f'), false);
    }
  } else if (key === 'ENV-05') {
    // Pastoral Heartland: Rolling green hills, oak copses, winding stone/dirt trail & tiny sheep!
    // Gentle sunlit brook or cobblestone trail on variants 0 & 2
    if (variant % 2 === 0) {
      for (let t = -14; t <= 14; t++) {
        const bx = Math.round(t);
        const by = Math.round(Math.sin(t * 0.22 + variant) * 4 + 3);
        const isRiver = variant === 0;
        plot(bx, by, isRiver ? hex('#38bdf8') : hex('#a88b63'), 0.35, true);
        plot(bx, by + 1, isRiver ? hex('#0284c7') : hex('#785e3d'), 0.35, true);
      }
    }
    // Lush oak copses
    const trees = 3 + (variant % 3);
    for (let i = 0; i < trees; i++) {
      const tx = Math.round(rng.range(-12, 12));
      const ty = Math.round(rng.range(-8, 12));
      stampPixelTree(plot, tx, ty, hex('#5c3d22'), hex('#14532d'), hex('#22c55e'), hex('#86efac'), false);
    }
    // Sunlit wildflower speckles & 1-2 tiny pastoral sheep dots
    for (let i = 0; i < 7; i++) {
      const fx = Math.round(rng.range(-14, 14));
      const fy = Math.round(rng.range(-12, 14));
      plot(fx, fy, i % 2 === 0 ? hex('#fef08a') : hex('#f9a8d4'), 0.6, true);
    }
    if (variant === 1 || variant === 3) {
      plot(-2, 7, WHITE, 0.7, true);
      plot(-1, 7, hex('#e2e8f0'), 0.7, true);
      plot(4, 9, WHITE, 0.7, true);
    }
  } else if (key === 'ENV-06') {
    // Dragon Graveyard: Colossal curved ribcage arches, ancient skulls & cracked stone slabs
    const archX = variant % 2 === 0 ? -2 : 3;
    const archY = 4;
    for (let rib = -1; rib <= 1; rib++) {
      const ox = archX + rib * 5;
      const oy = archY + rib * 2;
      for (let a = -6; a <= 6; a++) {
        const rx = ox + a;
        const ry = oy - Math.round((1 - (a * a) / 36) * 7);
        plot(rx, ry, a < 0 ? hex('#f5f5f4') : hex('#a8a29e'), 0.85, true);
        plot(rx, ry + 1, hex('#57534e'), 0.75, true);
      }
    }
    // Dragon skull relic on alternate variants
    const sx = -archX * 2;
    const sy = -6 + (variant % 2) * 3;
    for (let dx = -2; dx <= 2; dx++) {
      plot(sx + dx, sy, hex('#e7e5e4'), 0.8, true);
      plot(sx + dx, sy + 1, hex('#d6d3d1'), 0.8, true);
    }
    plot(sx - 1, sy + 1, hex('#134e4a'), 0.8, true);
    plot(sx + 1, sy + 1, hex('#134e4a'), 0.8, true);
  } else if (key === 'ENV-P01') {
    // Celestial Spire (Heaven): Sculpted cumulus cloud terraces & marble-gold colonnade
    const puffs = [
      [-8, 6, 6], [0, 8, 7], [8, 5, 6], [-4, -4, 5], [6, -5, 5],
    ];
    for (const [cx, cy, r] of puffs) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const d2 = (dx * dx + dy * dy * 1.6) / (r * r);
          if (d2 <= 1) {
            const c = dy < -1 ? hex('#fffbeb') : dy < 2 ? hex('#fef08a') : hex('#d4b46a');
            plot(cx + dx + (variant - 1), cy + dy, c, 0.8, true);
          }
        }
      }
    }
    // Golden celestial temple pillar
    const px = variant % 2 === 0 ? -2 : 2;
    for (let py = -10; py <= 2; py++) {
      plot(px, py, hex('#fef3c7'), 0.95, true);
      plot(px + 1, py, hex('#eab308'), 0.95, true);
    }
    plot(px - 1, -10, hex('#fde047'), 0.96, true);
    plot(px + 2, -10, hex('#fde047'), 0.96, true);
  } else if (key === 'ENV-P02') {
    // Brimstone Abyss (Hell): Shattered obsidian spires & seething crimson magma cracks
    stampPixelPeak(plot, variant % 2 === 0 ? -5 : 5, 4, 11, hex('#7f1d1d'), hex('#1c050a'), hex('#f43f5e'));
    stampPixelPeak(plot, variant % 2 === 0 ? 7 : -7, 9, 8, hex('#58101c'), hex('#140307'), hex('#fb7185'));
    // Jagged hellfire cracks
    for (let i = -12; i <= 12; i++) {
      const fy = Math.round(Math.cos(i * 0.35 + variant) * 4 + 7);
      plot(i, fy, hex('#e11d48'), 0.35, true);
      if (i % 3 === 0) plot(i, fy - 1, hex('#fb923c'), 0.35, true);
    }
  } else if (key === 'SEA') {
    // Open Sea Channel: Layered ocean depth contours & submerged turquoise shoals / rocks
    if (variant === 2) {
      // Tiny rocky sea-stack / shoal reef
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          if (dx * dx + dy * dy <= 12) {
            plot(dx + 2, dy + 2, hex('#0e7490'), 0.4, true);
          }
        }
      }
      plot(2, 0, hex('#475569'), 0.7, true);
      plot(3, 0, hex('#334155'), 0.7, true);
      plot(2, -1, hex('#94a3b8'), 0.75, true);
    }
  }

  return Array.from(grid.values());
}

const STATIC_TERRAIN_CACHE = new Map<string, CachedBasePixel[]>();

function getStaticTerrain(key: HexTerrainKey, variant: number): CachedBasePixel[] {
  const cacheKey = `${key}:${variant}`;
  let cached = STATIC_TERRAIN_CACHE.get(cacheKey);
  if (!cached) {
    cached = buildStaticTerrainPixels(key, variant);
    STATIC_TERRAIN_CACHE.set(cacheKey, cached);
  }
  return cached;
}

/**
 * Creates a custom animated PixelFX module for any World Map hex biome (`joust-hex/*`).
 * Renders the static pixel-art topography PLUS live animated PixelFX details
 * (lava glow/sparks, snow shimmer, mountain lightning, acid bubbles, meadow pollen,
 * graveyard soul wisps, celestial rays, hellfire licks, and rolling ocean whitecaps).
 */
export function createHexTerrainPixelFxModule(key: HexTerrainKey): PixelFxModule {
  const pal = TERRAIN_PALETTES[key];

  return {
    meta: {
      name: `Hex Terrain ${key}`,
      loop: true,
      duration: 2.4,
      size: [HEX_TILE_TEX_W, HEX_TILE_TEX_H],
      origin: [HEX_TILE_TEX_W / 2, HEX_TILE_TEX_H / 2],
      options: {
        variant: 0,
      },
    },
    create(opts) {
      const variant = Math.abs(Math.floor(opts.variant ?? 0)) % HEX_TILE_VARIANTS;
      const basePixels = getStaticTerrain(key, variant);
      const rng = new Rng(variant * 97 + ALL_HEX_TERRAIN_KEYS.indexOf(key) * 41 + 11);

      // Deterministic animated particle seeds per tile variant
      const motes = Array.from({ length: 6 }, () => ({
        x: rng.range(-13, 13),
        y: rng.range(-12, 13),
        phase: rng.range(0, Math.PI * 2),
        speed: rng.range(0.8, 1.8),
      }));

      return {
        draw(
          p: {
            px: (x: number, y: number, color: number) => void;
            glow: (
              x: number,
              y: number,
              radius: number,
              color: number,
              intensity?: number
            ) => void;
          },
          t: number
        ) {
          const tau = (t / 2.4) * Math.PI * 2;

          // 1. Stamp the handcrafted pixel-art terrain topography inside the hex mask
          for (let i = 0; i < basePixels.length; i++) {
            const px = basePixels[i];
            p.px(px.lx, px.ly, px.color);
          }

          // 2. Live biome-specific PixelFX animated surface effects (strictly clipped inside hex)
          if (key === 'ENV-01') {
            // Pulsing lava vents & rising golden embers
            const coneX = variant % 2 === 0 ? -4 : 5;
            const coneY = variant < 2 ? -5 : -3;
            const pulse = 0.5 + 0.5 * Math.sin(tau * 2 + variant);
            p.glow(coneX, coneY, 6, pal.accent, 0.35 + pulse * 0.25);
            for (const m of motes) {
              const frac = ((t * 0.65 * m.speed + m.phase) % 1 + 1) % 1;
              const ex = Math.round(coneX + Math.sin(tau + m.phase) * 4 + m.x * 0.35);
              const ey = Math.round(coneY - frac * 11);
              if (isInsidePointyHex(ex, ey, 22)) {
                p.px(ex, ey, frac < 0.45 ? pal.accentBright : pal.accent);
              }
            }
          } else if (key === 'ENV-02') {
            // Drifting snow flurries & specular glacier glint
            for (const m of motes) {
              const frac = ((t * 0.45 * m.speed + m.phase) % 1 + 1) % 1;
              const sx = Math.round(((m.x + frac * 12 + 16) % 30) - 15);
              const sy = Math.round(((m.y + frac * 14 + 16) % 30) - 15);
              if (isInsidePointyHex(sx, sy, 22)) {
                p.px(sx, sy, WHITE);
              }
            }
            const glint = Math.sin(tau * 2 + variant * 1.4);
            if (glint > 0.65) {
              p.px(-3, -6, WHITE);
              p.glow(-3, -6, 4, pal.accent, 0.35);
            }
          } else if (key === 'ENV-03') {
            // Periodic crackling lightning arcs across the storm summit
            const cycle = (t + variant * 0.55) % 2.4;
            if (cycle < 0.32) {
              const flash = 1 - cycle / 0.32;
              const arc = bolt(
                new Rng(variant * 31 + Math.floor(t * 10)),
                -2,
                -15,
                variant % 2 === 0 ? 5 : -6,
                2,
                { jag: 0.25, depth: 3 }
              );
              for (const [bx, by] of arc) {
                if (isInsidePointyHex(bx, by, 22)) {
                  p.px(Math.round(bx), Math.round(by), pal.accentBright);
                }
              }
              p.glow(0, -6, 9, pal.accent, 0.45 * flash);
            }
          } else if (key === 'ENV-04') {
            // Bubbling emerald acid pools & drifting marsh spores
            const poolX = variant % 2 === 0 ? 3 : -4;
            const poolY = variant < 2 ? 5 : 2;
            p.glow(poolX, poolY, 7, pal.accent, 0.28 + 0.14 * Math.sin(tau * 2));
            for (const m of motes) {
              const frac = ((t * 0.55 * m.speed + m.phase) % 1 + 1) % 1;
              const bx = Math.round(poolX + Math.sin(m.phase) * 5);
              const by = Math.round(poolY + Math.cos(m.phase) * 2 - frac * 6);
              if (isInsidePointyHex(bx, by, 22)) {
                p.px(bx, by, frac < 0.5 ? pal.accentBright : pal.accent);
              }
            }
          } else if (key === 'ENV-05') {
            // Sunlit drifting pollen motes & gentle sunlit breeze shimmer
            for (let i = 0; i < 4; i++) {
              const m = motes[i];
              const px = Math.round(m.x + Math.sin(tau + m.phase) * 3.5);
              const py = Math.round(m.y + Math.cos(tau * 0.5 + m.phase) * 2.5);
              if (isInsidePointyHex(px, py, 21)) {
                p.px(px, py, i % 2 === 0 ? pal.accentBright : pal.accent);
              }
            }
          } else if (key === 'ENV-06') {
            // Rising teal necrotic wisps hovering around dragon ribcages
            for (let i = 0; i < 4; i++) {
              const m = motes[i];
              const frac = ((t * 0.42 * m.speed + m.phase) % 1 + 1) % 1;
              const wx = Math.round(m.x * 0.75 + Math.sin(tau + m.phase) * 3);
              const wy = Math.round(8 - frac * 19);
              if (isInsidePointyHex(wx, wy, 22)) {
                p.px(wx, wy, frac < 0.5 ? pal.accentBright : pal.accent);
                p.glow(wx, wy, 3, pal.accent, 0.28);
              }
            }
          } else if (key === 'ENV-P01') {
            // Shimmering celestial golden dust & radiant aura
            const pulse = 0.5 + 0.5 * Math.sin(tau + variant);
            p.glow(0, -4, 10, pal.accent, 0.24 + pulse * 0.2);
            for (const m of motes) {
              const frac = ((t * 0.4 * m.speed + m.phase) % 1 + 1) % 1;
              const rx = Math.round(m.x * 0.8);
              const ry = Math.round(10 - frac * 22);
              if (isInsidePointyHex(rx, ry, 21)) {
                p.px(rx, ry, WHITE);
              }
            }
          } else if (key === 'ENV-P02') {
            // Seething crimson hellfire embers & pulsing abyssal glow
            const pulse = 0.5 + 0.5 * Math.sin(tau * 2 + variant);
            p.glow(0, 6, 9, pal.accent, 0.34 + pulse * 0.22);
            for (const m of motes) {
              const frac = ((t * 0.72 * m.speed + m.phase) % 1 + 1) % 1;
              const fx = Math.round(m.x * 0.85 + Math.sin(tau * 2 + m.phase) * 2.5);
              const fy = Math.round(12 - frac * 22);
              if (isInsidePointyHex(fx, fy, 22)) {
                p.px(fx, fy, frac < 0.45 ? pal.accentBright : pal.accent);
              }
            }
          } else if (key === 'SEA') {
            // Animated rolling ocean waves & whitecap foam ripples
            for (let row = -15; row <= 15; row += 6) {
              const waveShift = Math.sin(tau + row * 0.35 + variant) * 4.5;
              const wx = Math.round(waveShift + ((row * 3 + variant * 5) % 9) - 4);
              const wy = row;
              for (let dx = -3; dx <= 3; dx++) {
                const px = wx + dx;
                const py = wy + (Math.abs(dx) === 3 ? 1 : 0);
                if (isInsidePointyHex(px, py, 21.5)) {
                  p.px(px, py, Math.abs(dx) <= 1 ? pal.accentBright : pal.accent);
                }
              }
            }
          }
        },
      };
    },
  };
}
