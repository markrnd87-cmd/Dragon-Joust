/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon Joust — Evocative PixelFX / Falling-Sand World Map POI Sprite Dioramas
 *
 * Renders handcrafted 48x48 animated pixel-art landmarks for every World Map POI
 * (POI-01..POI-09) using patch-gg/pixelfx (`PixelFxModule`, `Painter`, `Rng`,
 * `hex`, `mix`, `flare`, `sparkle`, `bolt`).
 *
 * Designed with crisp 1px obsidian ink outlines, warm sunlit/shadow dithering,
 * and living sand/ember/smoke/crystal/wisp particle animations so every map
 * landmark feels tangible and immediately legible on top of the PixelFX hex tiles.
 */

import {
  bolt,
  flare,
  hex,
  mix,
  PixelFxModule,
  Rng,
  sparkle,
  WHITE,
} from 'pixelfx';
import { EggRarityTier, PoiArchetypeId } from './types';

export const POI_SPRITE_TEX_W = 48;
export const POI_SPRITE_TEX_H = 48;

export const ALL_POI_ARCHETYPES: PoiArchetypeId[] = [
  'POI-01',
  'POI-02',
  'POI-03',
  'POI-04',
  'POI-05',
  'POI-06',
  'POI-07',
  'POI-08',
  'POI-09',
];

export function getPoiSpritePixelFxId(archetypeId: PoiArchetypeId): string {
  return `joust-poi/${archetypeId}`;
}

const INK = hex('#09070d');

/**
 * Helper: plots a single pixel in centered local coords (ox=24, oy=24) with optional glow.
 */
function px(p: any, x: number, y: number, col: number, alpha = 1) {
  p.dot(Math.round(x), Math.round(y), col, alpha);
}

/**
 * Helper: fills a crisp pixel rectangle in centered local coords.
 */
function rect(
  p: any,
  x: number,
  y: number,
  w: number,
  h: number,
  col: number,
  alpha = 1
) {
  const x0 = Math.round(x);
  const y0 = Math.round(y);
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      p.dot(x0 + dx, y0 + dy, col, alpha);
    }
  }
}

/**
 * Helper: draws a crisp 1px outlined pixel rectangle with sunlit top/left bevel.
 */
function box(
  p: any,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: number,
  hi?: number,
  sh?: number
) {
  rect(p, x - 1, y - 1, w + 2, h + 2, INK);
  rect(p, x, y, w, h, fill);
  if (hi !== undefined && w >= 2) {
    rect(p, x, y, w, 1, hi);
    rect(p, x, y, 1, h, hi);
  }
  if (sh !== undefined && w >= 2) {
    rect(p, x + w - 1, y + 1, 1, h - 1, sh);
    rect(p, x + 1, y + h - 1, w - 1, 1, sh);
  }
}

/**
 * Helper: draws an elliptical grounded sand-mound shadow base so the POI sits naturally on the hex.
 */
function drawBaseMound(
  p: any,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  topCol: number,
  botCol: number,
  grainCol?: number
) {
  for (let dy = -ry; dy <= ry; dy++) {
    for (let dx = -rx; dx <= rx; dx++) {
      const n = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
      if (n <= 1.05 && n > 0.82) {
        px(p, cx + dx, cy + dy, INK, 0.85);
      } else if (n <= 0.82) {
        const checker = ((dx + dy) & 1) === 0;
        const c =
          dy < 0
            ? checker && grainCol !== undefined
              ? grainCol
              : topCol
            : botCol;
        px(p, cx + dx, cy + dy, c);
      }
    }
  }
}

interface SandMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  speed: number;
}

const POI_META: Record<PoiArchetypeId, { name: string; desc: string }> = {
  'POI-01': {
    name: 'Pastoral Village Diorama',
    desc: 'Animated timber cottages, spinning windmill sails, grazing wool sheep & rising hearth smoke.',
  },
  'POI-02': {
    name: 'Elemental Gem Vein Diorama',
    desc: 'Timber mine portal cut into cliffside with glittering faceted ruby, sapphire & topaz crystals.',
  },
  'POI-03': {
    name: 'Wild Dragon Roost Diorama',
    desc: 'Jagged basalt dragon crag with smoldering ember fissures, bone trophies & glowing eyes.',
  },
  'POI-04': {
    name: 'Holy Shrine Cathedral Diorama',
    desc: 'Sunlit marble chapel spire with golden sun-cross, stained glass & descending celestial rays.',
  },
  'POI-05': {
    name: 'Unholy Abyssal Rift Diorama',
    desc: 'Obsidian monolith circle crackling with magenta-crimson portal lightning & rising brimstone.',
  },
  'POI-06': {
    name: 'Dragon Graveyard Ossuary Diorama',
    desc: 'Colossal horned dragon skull & curved ivory ribcage arches with drifting teal soul-wisps.',
  },
  'POI-07': {
    name: 'Mid-Sea Coral Atoll Mini-Lair',
    desc: 'Turquoise sand atoll ringed with animated sea foam, stone sea-cave brazier & lookout pennant.',
  },
  'POI-08': {
    name: 'Planar Vault Sanctum Diorama',
    desc: 'Levitating crystal sanctum obelisk orbiting above a gilded rune pedestal with astral beams.',
  },
  'POI-09': {
    name: 'Dragon Brood-Nest Egg Diorama',
    desc: 'Woven ember-lit dragon nest cradling a rarity-glowing spotted Dragon Egg with warm motes.',
  },
};

const RARITY_EGG_PALETTES: Record<
  EggRarityTier,
  { shell: number; hi: number; spot: number; glow: number; rim: number }
> = {
  Common: {
    shell: hex('#eab308'),
    hi: hex('#fef08a'),
    spot: hex('#b45309'),
    glow: hex('#facc15'),
    rim: hex('#d97706'),
  },
  Rare: {
    shell: hex('#0284c7'),
    hi: hex('#bae6fd'),
    spot: hex('#1e3a8a'),
    glow: hex('#38bdf8'),
    rim: hex('#0ea5e9'),
  },
  Mythic: {
    shell: hex('#9333ea'),
    hi: hex('#f3e8ff'),
    spot: hex('#4c1d95'),
    glow: hex('#c084fc'),
    rim: hex('#a855f7'),
  },
  Planar: {
    shell: hex('#e11d48'),
    hi: hex('#ffe4e6'),
    spot: hex('#881337'),
    glow: hex('#fb7185'),
    rim: hex('#f43f5e'),
  },
};

export function createPoiSpritePixelFxModule(
  archetypeId: PoiArchetypeId
): PixelFxModule {
  const meta = POI_META[archetypeId];
  return {
    meta: {
      name: meta.name,
      desc: meta.desc,
      tags: ['world-map', 'poi', 'sand', archetypeId.toLowerCase()],
      size: [POI_SPRITE_TEX_W, POI_SPRITE_TEX_H],
      origin: [POI_SPRITE_TEX_W / 2, POI_SPRITE_TEX_H / 2],
      duration: 4.0,
      loop: true,
      fps: 24,
      bg: '#000000',
    },
    create(opts: Record<string, any> = {}) {
      const seed =
        archetypeId.charCodeAt(4) * 911 +
        archetypeId.charCodeAt(5) * 353 +
        (opts.seed ?? 0);
      const rng = new Rng(seed);
      const rarity: EggRarityTier = opts.rarity ?? 'Common';
      let t = rng.range(0, 2.5);

      const motes: SandMote[] = [];
      for (let i = 0; i < 14; i++) {
        motes.push({
          x: rng.range(-13, 13),
          y: rng.range(-12, 10),
          vx: rng.range(-3.2, 3.2),
          vy: rng.range(-9, -3),
          phase: rng.range(0, Math.PI * 2),
          speed: rng.range(0.7, 1.5),
        });
      }

      return {
        update(dt: number) {
          t += dt;
        },
        draw(p: any) {
          // 1. POI-01: Pastoral Village (Cottages + Spinning Windmill + Grazing Wool Sheep + Chimney Smoke)
          if (archetypeId === 'POI-01') {
            drawBaseMound(p, 0, 12, 18, 6, hex('#4d7c0f'), hex('#365314'), hex('#65a30d'));

            // Windmill tower (right-back)
            box(p, 5, -6, 7, 16, hex('#d6d3d1'), hex('#f5f5f4'), hex('#78716c'));
            box(p, 4, -9, 9, 3, hex('#b45309'), hex('#f59e0b'), hex('#78350f'));
            // Spinning wooden windmill blades
            const bladeAng = t * 1.65;
            const hubX = 8.5;
            const hubY = -5;
            for (let b = 0; b < 4; b++) {
              const a = bladeAng + (b * Math.PI) / 2;
              for (let r = 1; r <= 7; r++) {
                const bx = hubX + Math.cos(a) * r;
                const by = hubY + Math.sin(a) * r;
                px(p, bx, by, r > 2 ? hex('#fef3c7') : hex('#78350f'));
                if (r >= 3 && r <= 6) {
                  px(p, bx - Math.sin(a), by + Math.cos(a), hex('#d97706'));
                }
              }
            }
            px(p, hubX, hubY, hex('#451a03'));

            // Left thatched cottage
            box(p, -13, 0, 11, 10, hex('#e7e5e4'), hex('#fafaf9'), hex('#a8a29e'));
            // Timber framing
            rect(p, -13, 4, 11, 1, hex('#78350f'));
            rect(p, -8, 0, 1, 10, hex('#78350f'));
            // Stepped golden thatch roof
            box(p, -14, -3, 13, 3, hex('#d97706'), hex('#fbbf24'), hex('#92400e'));
            box(p, -12, -6, 9, 3, hex('#f59e0b'), hex('#fde68a'), hex('#b45309'));
            // Stone chimney
            box(p, -5, -10, 3, 5, hex('#78716c'), hex('#a8a29e'), hex('#44403c'));
            // Warm glowing hearth window & arched oak door
            const flicker = Math.sin(t * 9) > -0.2 ? hex('#fef08a') : hex('#f59e0b');
            rect(p, -11, 5, 2, 3, flicker);
            p.glow(-10, 6, 5, hex('#f59e0b'), 0.4);
            rect(p, -6, 5, 3, 5, hex('#78350f'));

            // Two grazing wool sheep hopping in the meadow foreground
            const hop1 = Math.sin(t * 4.2) > 0.65 ? -1 : 0;
            const hop2 = Math.sin(t * 4.2 + 2.4) > 0.65 ? -1 : 0;
            // Sheep 1
            rect(p, -4, 11 + hop1, 4, 3, WHITE);
            px(p, -5, 12 + hop1, hex('#1c1917'));
            px(p, -4, 14 + hop1, hex('#44403c'));
            px(p, -1, 14 + hop1, hex('#44403c'));
            // Sheep 2
            rect(p, 4, 12 + hop2, 4, 3, WHITE);
            px(p, 8, 13 + hop2, hex('#1c1917'));
            px(p, 5, 15 + hop2, hex('#44403c'));
            px(p, 7, 15 + hop2, hex('#44403c'));

            // Rising granular chimney smoke grains
            for (let s = 0; s < 5; s++) {
              const u = ((t * 0.55 + s * 0.2) % 1);
              const sx = -4 + Math.sin(u * 6 + s) * 2.5 + u * 3;
              const sy = -11 - u * 11;
              px(p, sx, sy, hex('#e2e8f0'), (1 - u) * 0.8);
              if (u > 0.35) px(p, sx + 1, sy, hex('#cbd5e1'), (1 - u) * 0.5);
            }
            return;
          }

          // 2. POI-02: Elemental Gem Vein / Mine (Cliffside Tunnel + Faceted Crystal Spires)
          if (archetypeId === 'POI-02') {
            drawBaseMound(p, 0, 12, 18, 6, hex('#57534e'), hex('#292524'), hex('#78716c'));

            // Layered rock crag mass
            for (let y = -11; y <= 10; y++) {
              const halfW = Math.round(14 - Math.max(0, -y) * 0.65 + Math.sin(y * 0.7) * 1.4);
              for (let x = -halfW; x <= halfW; x++) {
                if (x === -halfW || x === halfW || y === -11) {
                  px(p, x, y, INK);
                } else {
                  const col =
                    x < -3
                      ? hex('#78716c')
                      : x < 4
                      ? hex('#57534e')
                      : hex('#44403c');
                  px(p, x, y, ((x + y) & 3) === 0 ? hex('#a8a29e') : col);
                }
              }
            }

            // Timber-shored mine entrance arch
            box(p, -7, 0, 14, 11, hex('#0c0a16'));
            // Heavy oak support beams
            rect(p, -8, -1, 2, 12, hex('#92400e'));
            rect(p, 6, -1, 2, 12, hex('#92400e'));
            rect(p, -9, -2, 18, 2, hex('#b45309'));
            rect(p, -9, -2, 18, 1, hex('#f59e0b'));
            // Iron rail tracks exiting tunnel
            rect(p, -3, 10, 1, 5, hex('#94a3b8'));
            rect(p, 2, 10, 1, 5, hex('#94a3b8'));
            rect(p, -4, 12, 8, 1, hex('#78350f'));
            rect(p, -4, 14, 8, 1, hex('#78350f'));

            // Glowing Elemental Crystal Spires (Sapphire, Ruby & Gold Topaz)
            // Center-right tall sapphire crystal
            box(p, 5, -13, 4, 11, hex('#0284c7'), hex('#7dd3fc'), hex('#0369a1'));
            px(p, 6, -14, WHITE);
            px(p, 7, -14, hex('#7dd3fc'));
            // Left crimson ruby cluster
            box(p, -11, -9, 4, 8, hex('#dc2626'), hex('#fca5a5'), hex('#991b1b'));
            px(p, -10, -10, WHITE);
            // Tunnel interior amber topaz vein
            box(p, -2, 3, 4, 6, hex('#f59e0b'), hex('#fef08a'), hex('#b45309'));

            // Animated PixelFX crystal glints & falling gold dust
            p.glow(7, -8, 10, hex('#38bdf8'), 0.55);
            p.glow(-9, -6, 8, hex('#ef4444'), 0.5);
            p.glow(0, 6, 8, hex('#facc15'), 0.6);
            const sp1 = Math.sin(t * 5.2) * 0.5 + 0.5;
            const sp2 = Math.sin(t * 5.2 + 2.1) * 0.5 + 0.5;
            if (sp1 > 0.35) sparkle(p, 7, -13, 2 + sp1 * 2.5, hex('#7dd3fc'), WHITE, 0.95);
            if (sp2 > 0.35) sparkle(p, -9, -9, 2 + sp2 * 2, hex('#fca5a5'), WHITE, 0.9);
            return;
          }

          // 3. POI-03: Wild Dragon Roost (Volcanic Fang Peak + Clawed Perch + Embers + Glowing Eyes)
          if (archetypeId === 'POI-03') {
            drawBaseMound(p, 0, 13, 18, 6, hex('#451a03'), hex('#1c1917'), hex('#7c2d12'));

            // Twin jagged basalt dragon-fang cliffs
            for (let y = -15; y <= 12; y++) {
              const prog = (y + 15) / 27;
              const halfW = Math.round(2 + prog * 13);
              const shift = y < -4 ? Math.round((-4 - y) * 0.35) : 0;
              for (let x = -halfW; x <= halfW; x++) {
                const gx = x + shift;
                if (x === -halfW || x === halfW || y === -15) {
                  px(p, gx, y, INK);
                } else {
                  const vein = Math.abs(x + Math.sin(y * 0.6) * 2) < 1.2 && y > -4;
                  const c = vein
                    ? mix(hex('#ea580c'), hex('#facc15'), Math.sin(t * 6 + y) * 0.5 + 0.5)
                    : x < -2
                    ? hex('#57534e')
                    : x < 4
                    ? hex('#3f3f46')
                    : hex('#27272a');
                  px(p, gx, y, c);
                }
              }
            }
            // Secondary left fang spire
            for (let y = -8; y <= 10; y++) {
              const halfW = Math.round(1 + ((y + 8) / 18) * 6);
              for (let x = -halfW; x <= halfW; x++) {
                px(p, x - 9, y, x === -halfW || x === halfW ? INK : x < 0 ? hex('#52525b') : hex('#27272a'));
              }
            }

            // Dark roaring dragon cave mouth with pulsing golden eyes
            box(p, -5, 1, 10, 9, hex('#0c070b'));
            const eyeGlow = Math.sin(t * 4.5) > -0.4 ? hex('#facc15') : hex('#f97316');
            px(p, -2, 5, eyeGlow);
            px(p, 2, 5, eyeGlow);
            p.glow(0, 5, 9, hex('#f97316'), 0.65);

            // Bone trophies flanking roost base
            rect(p, -12, 11, 4, 1, hex('#f5f5f4'));
            rect(p, 8, 12, 5, 1, hex('#e7e5e4'));

            // Rising volcanic sand embers
            for (let i = 0; i < 8; i++) {
              const m = motes[i];
              const u = ((t * 0.7 * m.speed + m.phase) % 1);
              const ex = m.x * 0.7 + Math.sin(t * 4 + i) * 2;
              const ey = 6 - u * 22;
              px(p, ex, ey, u < 0.4 ? hex('#fef08a') : hex('#f97316'), (1 - u) * 0.95);
            }
            return;
          }

          // 4. POI-04: Holy Shrine / Cathedral (Marble Steps + Rose Window + Gilded Cross + Celestial Rays)
          if (archetypeId === 'POI-04') {
            drawBaseMound(p, 0, 13, 17, 5, hex('#d6d3d1'), hex('#78716c'), hex('#f5f5f4'));

            // Radiant golden sky aura behind spire
            const pulse = 0.55 + Math.sin(t * 3.2) * 0.2;
            p.glow(0, -10, 18, hex('#facc15'), pulse * 0.75);
            p.beam(0, -22, 0, 8, 4.2, hex('#fef08a'), 0.22 * pulse);

            // Stepped marble altar podium
            box(p, -12, 9, 24, 4, hex('#e7e5e4'), WHITE, hex('#a8a29e'));
            box(p, -9, -3, 18, 12, hex('#f5f5f4'), WHITE, hex('#cbd5e1'));
            // Twin fluted temple columns
            rect(p, -8, -2, 2, 11, hex('#cbd5e1'));
            rect(p, 6, -2, 2, 11, hex('#cbd5e1'));
            // Gilded triangular pediment roof
            for (let row = 0; row < 5; row++) {
              const hw = 10 - row * 2;
              rect(p, -hw - 1, -4 - row, hw * 2 + 2, 1, INK);
              rect(p, -hw, -4 - row, hw * 2, 1, row === 0 ? hex('#d97706') : hex('#facc15'));
            }
            // Stained-glass azure rose window + golden doorway
            box(p, -2, 1, 4, 4, hex('#38bdf8'), hex('#e0f2fe'), hex('#0284c7'));
            rect(p, -2, 6, 4, 5, hex('#d97706'));
            rect(p, -1, 7, 2, 4, hex('#fef08a'));

            // Tall gilded sun-cross spire
            box(p, -1, -18, 2, 10, hex('#facc15'), WHITE, hex('#b45309'));
            box(p, -5, -15, 10, 2, hex('#facc15'), WHITE, hex('#b45309'));
            flare(p, 0, -14, 7 + Math.sin(t * 4) * 2, 0.8, [hex('#f59e0b'), hex('#fef08a'), WHITE]);

            // Rising sacred golden dust motes
            for (let i = 0; i < 6; i++) {
              const m = motes[i];
              const u = ((t * 0.45 + m.phase) % 1);
              px(p, m.x * 0.85, 8 - u * 24, WHITE, (1 - u) * 0.85);
            }
            return;
          }

          // 5. POI-05: Unholy Altar / Abyssal Rift (Obsidian Monoliths + Crackling Portal Lightning)
          if (archetypeId === 'POI-05') {
            drawBaseMound(p, 0, 12, 18, 6, hex('#2e1065'), hex('#0f0720'), hex('#581c87'));

            // Swirling crimson-violet dimensional vortex
            const swirl = t * 4.2;
            p.glow(0, -1, 16, hex('#a855f7'), 0.75);
            p.glow(0, -1, 9, hex('#e11d48'), 0.65);
            p.ring(0, -1, 10 + Math.sin(t * 5) * 1.2, hex('#c084fc'), 0.8);
            p.ring(0, -1, 6, hex('#f43f5e'), 0.85);

            // Obsidian jagged monolith ring (left & right pillars)
            box(p, -14, -9, 5, 19, hex('#1e1b4b'), hex('#4c1d95'), hex('#09070d'));
            box(p, 9, -11, 5, 21, hex('#1e1b4b'), hex('#4c1d95'), hex('#09070d'));
            // Glowing crimson rune glyphs carved into monoliths
            const rGlow = Math.sin(t * 7) > 0 ? hex('#fb7185') : hex('#c084fc');
            px(p, -12, -4, rGlow);
            px(p, -12, 0, rGlow);
            px(p, -12, 4, rGlow);
            px(p, 11, -6, rGlow);
            px(p, 11, -2, rGlow);
            px(p, 11, 2, rGlow);

            // Swirling void core
            for (let a = 0; a < 8; a++) {
              const ang = swirl + (a * Math.PI) / 4;
              const rad = 2.5 + (a % 3) * 2.2;
              px(p, Math.cos(ang) * rad, -1 + Math.sin(ang) * rad * 1.25, a % 2 === 0 ? hex('#f0abfc') : hex('#fb7185'));
            }
            px(p, 0, -1, WHITE);

            // Crackling PixelFX lightning bolt arcing between monolith spires
            const frameSeed = Math.floor(t * 10);
            const boltRng = new Rng(seed + frameSeed * 73);
            const path = bolt(boltRng, -11, -7, 11, -9, { jag: 4.5, depth: 3 });
            for (let i = 0; i < path.length - 1; i++) {
              p.beam(
                path[i][0],
                path[i][1],
                path[i + 1][0],
                path[i + 1][1],
                1.2,
                i % 2 === 0 ? hex('#f0abfc') : WHITE,
                0.85
              );
            }
            return;
          }

          // 6. POI-06: Dragon Graveyard (Colossal Horned Dragon Skull + Ribcage Arches + Soul-Wisps)
          if (archetypeId === 'POI-06') {
            drawBaseMound(p, 0, 12, 18, 6, hex('#44403c'), hex('#1c1917'), hex('#57534e'));

            const boneHi = hex('#fafaf9');
            const boneMid = hex('#d6d3d1');
            const boneSh = hex('#78716c');

            // Curved colossal ribcage arches behind skull
            for (let r = 0; r < 3; r++) {
              const rx = -13 + r * 5;
              for (let k = 0; k <= 10; k++) {
                const ang = Math.PI * (0.2 + (k / 10) * 0.7);
                const bx = rx + Math.cos(ang) * 7;
                const by = 10 - Math.sin(ang) * 14;
                px(p, bx - 1, by, INK);
                px(p, bx, by, k < 5 ? boneHi : boneMid);
              }
            }
            for (let r = 0; r < 2; r++) {
              const rx = 8 + r * 5;
              for (let k = 0; k <= 9; k++) {
                const ang = Math.PI * (0.1 + (k / 9) * 0.65);
                const bx = rx - Math.cos(ang) * 6;
                const by = 11 - Math.sin(ang) * 12;
                px(p, bx + 1, by, INK);
                px(p, bx, by, boneMid);
              }
            }

            // Centerpiece Dragon Skull (cranium + snout + swept horns)
            box(p, -6, -4, 12, 10, boneMid, boneHi, boneSh);
            box(p, -4, 4, 8, 6, boneMid, boneHi, boneSh);
            // Swept twin bone horns
            for (let h = 0; h < 6; h++) {
              px(p, -6 - h, -4 - h, boneHi);
              px(p, -6 - h, -3 - h, boneSh);
              px(p, 6 + h, -4 - h, boneHi);
              px(p, 6 + h, -3 - h, boneSh);
            }
            // Hollow glowing spectral eye sockets & jagged teeth
            const wispCol = Math.sin(t * 4.5) > 0 ? hex('#5eead4') : hex('#2dd4bf');
            rect(p, -4, -1, 3, 3, INK);
            rect(p, 1, -1, 3, 3, INK);
            px(p, -3, 0, wispCol);
            px(p, 2, 0, wispCol);
            p.glow(0, 0, 12, hex('#2dd4bf'), 0.5);
            // Teeth
            px(p, -3, 10, WHITE);
            px(p, -1, 10, WHITE);
            px(p, 1, 10, WHITE);
            px(p, 3, 10, WHITE);

            // Drifting spectral teal soul-wisps
            for (let i = 0; i < 5; i++) {
              const m = motes[i];
              const u = ((t * 0.4 + m.phase) % 1);
              const wx = m.x * 0.9 + Math.sin(t * 3 + i) * 3;
              const wy = 9 - u * 23;
              px(p, wx, wy, hex('#5eead4'), (1 - u) * 0.9);
              px(p, wx, wy - 1, WHITE, (1 - u) * 0.6);
            }
            return;
          }

          // 7. POI-07: Mid-Sea Island Mini-Lair (Turquoise Sand Atoll + Animated Foam + Brazier Sea-Cave)
          if (archetypeId === 'POI-07') {
            // Animated turquoise water ripple ring
            const foamR = 17 + Math.sin(t * 3.5) * 1.3;
            p.ring(0, 9, foamR, hex('#38bdf8'), 0.45);
            p.ring(0, 9, foamR - 2, hex('#bae6fd'), 0.55);

            // Warm golden coral-sand island mound
            drawBaseMound(p, 0, 10, 15, 6, hex('#f59e0b'), hex('#b45309'), hex('#fde68a'));

            // Rocky sea-stack cavern arch
            box(p, -9, -5, 18, 13, hex('#64748b'), hex('#cbd5e1'), hex('#334155'));
            box(p, -6, -9, 12, 4, hex('#94a3b8'), hex('#e2e8f0'), hex('#475569'));
            // Sea-cave opening with warm signal brazier
            box(p, -4, 0, 8, 8, hex('#0f172a'));
            const flameY = Math.round(Math.sin(t * 10));
            rect(p, -2, 3, 4, 4, hex('#f97316'));
            rect(p, -1, 2 + flameY, 2, 3, hex('#fef08a'));
            p.glow(0, 4, 10, hex('#fb923c'), 0.6);

            // Fluttering crimson signal flag on sea-stack peak
            const wave = Math.round(Math.sin(t * 6));
            rect(p, 4, -17, 1, 9, hex('#e2e8f0'));
            rect(p, 5, -17, 6, 4, hex('#ef4444'));
            rect(p, 10, -17 + wave, 3, 3, hex('#facc15'));
            return;
          }

          // 8. POI-08: Planar Vault / Sanctum (Levitating Astral Obelisk + Orbiting Runes)
          if (archetypeId === 'POI-08') {
            drawBaseMound(p, 0, 13, 16, 5, hex('#4c1d95'), hex('#1e1b4b'), hex('#7c3aed'));

            // Gilded runic ground pedestal
            box(p, -10, 8, 20, 4, hex('#b45309'), hex('#fef08a'), hex('#78350f'));
            const bob = Math.sin(t * 3.0) * 2.4;

            // Vertical astral sanctuary light column
            p.glow(0, -3 + bob, 16, hex('#38bdf8'), 0.65);
            p.beam(0, 8, 0, -18, 3.2, hex('#7dd3fc'), 0.35);

            // Levitating diamond crystalline obelisk
            const cy = -4 + bob;
            for (let dy = -10; dy <= 10; dy++) {
              const hw = Math.max(0, Math.round(6 - Math.abs(dy) * 0.58));
              for (let dx = -hw; dx <= hw; dx++) {
                if (dx === -hw || dx === hw) {
                  px(p, dx, cy + dy, INK);
                } else {
                  const col =
                    dx < 0
                      ? dy < 0
                        ? hex('#e0f2fe')
                        : hex('#38bdf8')
                      : dy < 0
                      ? hex('#818cf8')
                      : hex('#4f46e5');
                  px(p, dx, cy + dy, col);
                }
              }
            }
            sparkle(p, 0, cy, 4 + Math.sin(t * 5) * 1.5, hex('#bae6fd'), WHITE, 0.9);

            // Two orbiting golden star motes
            for (let k = 0; k < 2; k++) {
              const a = t * 2.8 + k * Math.PI;
              const ox = Math.cos(a) * 13;
              const oy = cy + Math.sin(a) * 5;
              px(p, ox, oy, hex('#fef08a'));
              px(p, ox + 1, oy, WHITE, 0.8);
            }
            return;
          }

          // 9. POI-09: Egg-Stealing Dragon Nest / Brood-Lair (Woven Cradle + Rarity Glowing Dragon Egg!)
          const ep = RARITY_EGG_PALETTES[rarity] ?? RARITY_EGG_PALETTES.Common;
          drawBaseMound(p, 0, 12, 18, 6, hex('#57534e'), hex('#1c1917'), hex('#78716c'));

          // Warm aura behind the prized Dragon Egg
          const eggPulse = 0.6 + Math.sin(t * 4.5) * 0.25;
          p.glow(0, -2, 16, ep.glow, eggPulse * 0.8);
          p.ring(0, 0, 13 + Math.sin(t * 3.8) * 1.5, ep.rim, 0.48);

          // Woven timber/obsidian nest bowl rim (back half)
          box(p, -13, 2, 26, 6, hex('#78350f'), hex('#d97706'), hex('#451a03'));
          // Woven twig cross-hatch texture
          for (let wx = -11; wx <= 11; wx += 4) {
            rect(p, wx, 3, 2, 3, hex('#b45309'));
            px(p, wx + 1, 2, hex('#f59e0b'));
          }

          // Large gleaming spotted Dragon Egg nestled in the center (subtle rhythmic heartbeat wobble!)
          const wobble = Math.sin(t * 5.2) > 0.88 ? 1 : 0;
          const eggCy = -3;
          for (let dy = -9; dy <= 7; dy++) {
            const normY = (dy + 1) / 8;
            const taper = dy < 0 ? 1 - Math.abs(dy) * 0.048 : 1 - Math.max(0, dy - 3) * 0.1;
            const hw = Math.max(0, Math.round(7.5 * Math.sqrt(Math.max(0, 1 - normY * normY * 0.72)) * taper));
            for (let dx = -hw; dx <= hw; dx++) {
              const ex = dx + wobble;
              const ey = eggCy + dy;
              if (dx === -hw || dx === hw || dy === -9) {
                px(p, ex, ey, INK);
              } else {
                const isSpot =
                  (dx >= -3 && dx <= -1 && dy >= -4 && dy <= -2) ||
                  (dx >= 1 && dx <= 3 && dy >= -1 && dy <= 1) ||
                  (dx >= -2 && dx <= 0 && dy >= 2 && dy <= 4);
                const isSpec = dx <= -2 && dy <= -4;
                const col = isSpec ? WHITE : isSpot ? ep.spot : dx < 0 ? ep.hi : ep.shell;
                px(p, ex, ey, col);
              }
            }
          }

          // Front overlapping nest rim sticks so egg clearly sits INSIDE the brood cradle
          box(p, -12, 5, 24, 5, hex('#92400e'), hex('#f59e0b'), hex('#451a03'));
          for (let wx = -10; wx <= 10; wx += 3) {
            px(p, wx, 6, hex('#fde68a'));
            px(p, wx + 1, 8, hex('#78350f'));
          }

          // Rising incubation sand-spark motes
          for (let i = 0; i < 6; i++) {
            const m = motes[i];
            const u = ((t * 0.65 + m.phase) % 1);
            const mx = m.x * 0.75 + Math.sin(t * 4 + i) * 2;
            const my = 4 - u * 20;
            px(p, mx, my, i % 2 === 0 ? WHITE : ep.glow, (1 - u) * 0.95);
          }
          if (Math.sin(t * 4.5) > 0.35) {
            sparkle(p, -3 + wobble, -8, 3.2, ep.hi, WHITE, 0.9);
          }
        },
      };
    },
  };
}
