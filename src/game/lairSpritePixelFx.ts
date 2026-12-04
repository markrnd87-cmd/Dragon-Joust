/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon Joust — Evocative PixelFX / Falling-Sand Castle & Lair Sprite Dioramas
 *
 * Renders handcrafted 56x56 animated pixel-art fortresses, natural dragon lairs,
 * mid-sea island roosts, and planar citadels for all 10 LairArchetypeIds
 * (LAIR-01..LAIR-P02) using patch-gg/pixelfx (`PixelFxModule`, `Painter`, `Rng`,
 * `hex`, `mix`, `flare`, `sparkle`, `bolt`).
 *
 * Supports dynamic faction banner coloring (`bannerHex`) and Two-Key Sovereign
 * Crown emblem state (`hasCrown`) so owned castles and lairs immediately show
 * allegiance and tax status directly on the World Map, Inspected Hex preview,
 * and Lair Command header.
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
import { LairArchetypeId } from './types';

export const LAIR_SPRITE_TEX_W = 56;
export const LAIR_SPRITE_TEX_H = 56;

export const ALL_LAIR_ARCHETYPES: LairArchetypeId[] = [
  'LAIR-01',
  'LAIR-02',
  'LAIR-03',
  'LAIR-04',
  'LAIR-05',
  'LAIR-06',
  'LAIR-07',
  'LAIR-M01',
  'LAIR-P01',
  'LAIR-P02',
];

export function getLairSpritePixelFxId(archetypeId: LairArchetypeId): string {
  return `joust-lair/${archetypeId}`;
}

const INK = hex('#09070d');

function px(p: any, x: number, y: number, col: number, alpha = 1) {
  p.dot(Math.round(x), Math.round(y), col, alpha);
}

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
 * Draws an elliptical textured ground mound / stone foundation so each structure feels rooted.
 */
function drawFoundation(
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
      if (n <= 1.06 && n > 0.84) {
        px(p, cx + dx, cy + dy, INK, 0.88);
      } else if (n <= 0.84) {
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

/**
 * Draws a fluttering 16-bit faction pennant streaming to the right from a flagpole base.
 */
function drawPennant(
  p: any,
  poleX: number,
  poleBottomY: number,
  poleH: number,
  bannerCol: number,
  t: number,
  phase = 0,
  wide = true
) {
  const topY = poleBottomY - poleH;
  // Flagpole with gilded finial
  rect(p, poleX - 1, topY - 1, 3, poleH + 1, INK);
  rect(p, poleX, topY, 1, poleH, hex('#cbd5e1'));
  px(p, poleX, topY - 1, hex('#facc15'));

  const hiCol = mix(bannerCol, WHITE, 0.32);
  const shCol = mix(bannerCol, INK, 0.35);
  const len = wide ? 9 : 7;
  for (let i = 1; i <= len; i++) {
    const wave = Math.round(Math.sin(t * 6.5 + phase - i * 0.65) * (i > 4 ? 1.15 : 0.55));
    const h = i <= len - 3 ? 4 : i <= len - 1 ? 3 : 2;
    const fy = topY + wave;
    px(p, poleX + i, fy - 1, INK);
    px(p, poleX + i, fy + h, INK);
    for (let dy = 0; dy < h; dy++) {
      const c = dy === 0 ? hiCol : dy === h - 1 ? shCol : bannerCol;
      px(p, poleX + i, fy + dy, c);
    }
  }
  const tipWave = Math.round(Math.sin(t * 6.5 + phase - len * 0.65) * 1.15);
  px(p, poleX + len + 1, topY + tipWave, INK);
  px(p, poleX + len + 1, topY + tipWave + 1, INK);
}

/**
 * Draws the Two-Key Sovereign Crown emblem mounted on a castle gatehouse.
 */
function drawCrownCrest(p: any, cx: number, cy: number, secured: boolean, t: number) {
  rect(p, cx - 5, cy - 4, 10, 6, INK);
  const baseCol = secured ? hex('#eab308') : hex('#475569');
  const hiCol = secured ? hex('#fef08a') : hex('#64748b');
  const gemCol = secured ? hex('#ef4444') : hex('#1e293b');
  rect(p, cx - 4, cy - 1, 8, 2, baseCol);
  px(p, cx - 4, cy - 3, hiCol);
  px(p, cx - 4, cy - 2, baseCol);
  px(p, cx, cy - 4, hiCol);
  px(p, cx, cy - 3, hiCol);
  px(p, cx, cy - 2, baseCol);
  px(p, cx + 3, cy - 3, hiCol);
  px(p, cx + 3, cy - 2, baseCol);
  px(p, cx, cy - 1, gemCol);
  if (secured && Math.sin(t * 6) > 0.35) {
    sparkle(p, cx, cy - 4, 3, hex('#fef9c3'), WHITE, 0.85);
  }
}

/**
 * Draws a rocky mountain silhouette with crisp 1px ink border and sunlit/shadow dithered facets.
 */
function drawCrag(
  p: any,
  cx: number,
  baseY: number,
  halfW: number,
  height: number,
  litCol: number,
  midCol: number,
  darkCol: number,
  snowCapCol?: number
) {
  for (let row = 0; row <= height; row++) {
    const frac = row / Math.max(1, height);
    const y = baseY - row;
    const span = Math.max(1, Math.round(halfW * (1 - frac * 0.88)));
    const ridgeOffset = Math.round(Math.sin(frac * 4.5) * 1.3);
    px(p, cx - span - 1, y, INK);
    px(p, cx + span + 1, y, INK);
    for (let dx = -span; dx <= span; dx++) {
      const dither = ((dx + row) & 1) === 0;
      let col: number;
      if (snowCapCol !== undefined && frac > 0.72 + (dither ? 0.05 : -0.04)) {
        col = dx < ridgeOffset ? WHITE : snowCapCol;
      } else if (dx < ridgeOffset - 1) {
        col = dither ? litCol : midCol;
      } else if (dx <= ridgeOffset + 1) {
        col = midCol;
      } else {
        col = dither ? darkCol : mix(darkCol, INK, 0.28);
      }
      px(p, cx + dx, y, col);
    }
  }
  px(p, cx, baseY - height - 1, INK);
}

interface SandMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  speed: number;
}

const LAIR_META: Record<LairArchetypeId, { name: string; desc: string }> = {
  'LAIR-01': {
    name: 'Highland Roost Diorama',
    desc: 'Sweeping granite eyrie crag piercing alpine clouds with glowing roost cavern & summit watch-brazier.',
  },
  'LAIR-02': {
    name: 'Forge Cavern Diorama',
    desc: 'Volcanic basalt smithy cavern with molten metal spout, smelter stacks & showering anvil sparks.',
  },
  'LAIR-03': {
    name: 'Crypt Hollow Diorama',
    desc: 'Ancient barrow ossuary framed by horned dragon ribs, pale soul lanterns & drifting tomb wisps.',
  },
  'LAIR-04': {
    name: 'Coastal Aerie Diorama',
    desc: 'Wave-washed sea-cliff cavern crowned with a glowing coastal lighthouse beacon & turquoise surf.',
  },
  'LAIR-05': {
    name: 'Mortal Royal Castle Diorama',
    desc: 'Sunlit limestone medieval keep with twin turrets, iron portcullis, banners & Sovereign Crown crest.',
  },
  'LAIR-06': {
    name: 'Noble Breeding Lair Diorama',
    desc: 'Gilded cliffside hatchery sanctuary with arcane crystal arches, warm egg-glow & orbiting astral motes.',
  },
  'LAIR-07': {
    name: 'Noble Realm Castle Diorama',
    desc: 'Grand imperial marble-and-gold citadel with royal cobalt domes, twin needle spires & ward sparkles.',
  },
  'LAIR-M01': {
    name: 'Mid-Sea Island Mini-Lair Diorama',
    desc: 'Compact sand-and-basalt ocean atoll with animated tide foam, stone sea-grotto fire & faction flag.',
  },
  'LAIR-P01': {
    name: 'Kingdom of Heaven Diorama',
    desc: 'Levitating pearl-and-gold celestial citadel resting on sunlit clouds with spinning halo & divine rays.',
  },
  'LAIR-P02': {
    name: 'Kingdom of Hell Diorama',
    desc: 'Horned obsidian infernal fortress above bubbling magma with lava falls, hellfire & crimson bolts.',
  },
};

export function createLairSpritePixelFxModule(
  archetypeId: LairArchetypeId
): PixelFxModule {
  const meta = LAIR_META[archetypeId];
  return {
    meta: {
      name: meta.name,
      desc: meta.desc,
      size: [LAIR_SPRITE_TEX_W, LAIR_SPRITE_TEX_H],
      origin: [LAIR_SPRITE_TEX_W / 2, LAIR_SPRITE_TEX_H / 2],
      loop: true,
    },
    create(opts: Record<string, any>) {
      const seedBase =
        archetypeId.split('').reduce((acc, ch) => acc * 33 + ch.charCodeAt(0), 17) >>> 0;
      const rng = new Rng(seedBase);
      const bannerHexStr =
        typeof opts.bannerHex === 'string' && opts.bannerHex.startsWith('#')
          ? opts.bannerHex
          : '#f59e0b';
      const bannerCol = hex(bannerHexStr);
      const hasCrown = Boolean(opts.hasCrown);
      let t = 0;

      const motes: SandMote[] = [];
      for (let i = 0; i < 18; i++) {
        motes.push({
          x: rng.range(-18, 18),
          y: rng.range(-16, 12),
          vx: rng.range(-4, 4),
          vy: rng.range(-14, -5),
          phase: rng.range(0, Math.PI * 2),
          speed: rng.range(0.7, 1.5),
        });
      }

      return {
        update(dt: number) {
          t += dt;
        },
        done() {
          return false;
        },
        draw(p: any) {
          // =================================================================
          // LAIR-01: HIGHLAND ROOST — Sweeping granite crag, eyrie cave & clouds
          // =================================================================
          if (archetypeId === 'LAIR-01') {
            drawFoundation(p, 0, 15, 22, 6, hex('#4d7c0f'), hex('#365314'), hex('#65a30d'));

            // Secondary side crags
            drawCrag(p, -11, 14, 9, 17, hex('#94a3b8'), hex('#64748b'), hex('#334155'), hex('#e2e8f0'));
            drawCrag(p, 11, 14, 8, 15, hex('#94a3b8'), hex('#64748b'), hex('#334155'), hex('#cbd5e1'));
            // Central towering dragon eyrie spire
            drawCrag(p, 0, 16, 15, 28, hex('#cbd5e1'), hex('#64748b'), hex('#334155'), hex('#f8fafc'));

            // Recessed dragon roost cave archway
            for (let dy = -6; dy <= 5; dy++) {
              const span = dy < -2 ? Math.max(2, 6 + dy) : 6;
              for (let dx = -span; dx <= span; dx++) {
                px(p, dx, 9 + dy, INK);
              }
            }
            // Warm hearth glow & ember pile inside cave
            const pulse = 0.55 + 0.45 * Math.sin(t * 6.2);
            rect(p, -4, 10, 8, 4, hex('#7c2d12'));
            rect(p, -3, 11, 6, 3, mix(hex('#ea580c'), hex('#facc15'), pulse * 0.7));
            rect(p, -1, 12, 2, 2, hex('#fef9c3'));
            flare(p, 0, 11, 5, 0.28 + pulse * 0.2, [hex('#ea580c'), hex('#f97316'), hex('#fef08a')]);

            // Cliffside lookout timber brazier
            box(p, -12, 1, 4, 4, hex('#78350f'), hex('#b45309'), hex('#451a03'));
            const bf = Math.sin(t * 9) > 0;
            px(p, -11, -1, bf ? hex('#facc15') : hex('#f97316'));
            px(p, -10, -2, bf ? hex('#fef9c3') : hex('#facc15'));
            px(p, -10, -1, hex('#ea580c'));

            // Summit faction pennant
            drawPennant(p, 2, -10, 11, bannerCol, t, 0.2, true);

            // Drifting highland cloud ribbons & rising sparks
            for (let i = 0; i < 4; i++) {
              const cx = (((t * (5 + i) + i * 13) % 44) - 22);
              const cy = -8 - (i % 2) * 5;
              rect(p, cx - 3, cy, 7, 2, hex('#e0f2fe'), 0.55);
              rect(p, cx - 2, cy - 1, 5, 1, WHITE, 0.6);
            }
            for (let i = 0; i < 6; i++) {
              const m = motes[i];
              const age = (t * m.speed + m.phase) % 1.4;
              const sx = -10 + Math.sin(t * 3 + m.phase) * 2.5 + age * 2;
              const sy = -2 - age * 10;
              px(p, sx, sy, age < 0.6 ? hex('#fef08a') : hex('#f97316'), Math.max(0, 1 - age / 1.4));
            }
            return;
          }

          // =================================================================
          // LAIR-02: FORGE CAVERN — Volcanic smithy, magma spout & anvil sparks
          // =================================================================
          if (archetypeId === 'LAIR-02') {
            drawFoundation(p, 0, 15, 22, 6, hex('#44403c'), hex('#1c1917'), hex('#57534e'));
            drawCrag(p, 0, 15, 19, 25, hex('#57534e'), hex('#292524'), hex('#1c1917'));

            // Twin smelter forge chimneys
            box(p, -12, -13, 5, 11, hex('#57534e'), hex('#78716c'), hex('#292524'));
            box(p, 8, -11, 5, 10, hex('#57534e'), hex('#78716c'), hex('#292524'));
            // Glowing furnace crowns on chimneys
            rect(p, -11, -13, 3, 1, hex('#f97316'));
            rect(p, 9, -11, 3, 1, hex('#ea580c'));

            // Iron-banded forge cave portal
            box(p, -8, 1, 16, 13, hex('#292524'), hex('#78716c'), hex('#0c0a09'));
            rect(p, -6, 3, 12, 11, INK);
            // Blazing crucible interior
            const heat = 0.5 + 0.5 * Math.sin(t * 7.4);
            rect(p, -5, 7, 10, 7, hex('#991b1b'));
            rect(p, -4, 9, 8, 5, mix(hex('#ea580c'), hex('#facc15'), heat));
            rect(p, -2, 11, 4, 3, hex('#fef08a'));
            // Anvil silhouette inside entrance
            rect(p, -2, 10, 5, 2, hex('#1e293b'));
            rect(p, -1, 12, 3, 2, hex('#0f172a'));

            // Pouring molten bronze/lava channel spilling from right chute into slag pool
            for (let y = 0; y <= 14; y++) {
              const flow = ((y - Math.floor(t * 14)) & 3) === 0;
              const x = 9 + (y > 9 ? Math.floor((y - 9) * 0.6) : 0);
              px(p, x - 1, y, INK);
              px(p, x, y, flow ? hex('#fef08a') : hex('#f97316'));
              px(p, x + 1, y, flow ? hex('#facc15') : hex('#dc2626'));
              px(p, x + 2, y, INK);
            }
            // Glowing slag basin
            rect(p, 7, 14, 9, 3, hex('#ea580c'));
            rect(p, 8, 14, 6, 2, mix(hex('#facc15'), hex('#fef08a'), heat));

            // Faction banner atop ridge
            drawPennant(p, -2, -9, 10, bannerCol, t, 1.1, true);

            // Rising dark smelter smoke + bright orange smithy sparks
            for (let i = 0; i < 12; i++) {
              const m = motes[i];
              const age = (t * m.speed + m.phase) % 1.5;
              const fromLeft = i % 2 === 0;
              if (i < 6) {
                const sx = (fromLeft ? -10 : 10) + Math.sin(t * 2.5 + m.phase) * 2.2 + age * 2.5;
                const sy = (fromLeft ? -14 : -12) - age * 8;
                px(p, sx, sy, hex('#78716c'), Math.max(0, 0.72 - age * 0.45));
                px(p, sx + 1, sy, hex('#44403c'), Math.max(0, 0.55 - age * 0.35));
              } else {
                const sx = Math.sin(t * 5 + m.phase) * 6;
                const sy = 10 - age * 16;
                px(p, sx, sy, age < 0.5 ? WHITE : hex('#facc15'), Math.max(0, 1 - age / 1.5));
              }
            }
            flare(p, 0, 10, 7, 0.28 + heat * 0.2, [hex('#dc2626'), hex('#f97316'), hex('#fef08a')]);
            return;
          }

          // =================================================================
          // LAIR-03: CRYPT HOLLOW — Barrow tomb, horned ribs & spectral wisps
          // =================================================================
          if (archetypeId === 'LAIR-03') {
            drawFoundation(p, 0, 15, 22, 6, hex('#3b0764'), hex('#1e1b4b'), hex('#4c1d95'));
            drawCrag(p, 0, 15, 18, 22, hex('#4c1d95'), hex('#312e81'), hex('#1e1b4b'));

            // Crooked obsidian monolith headstones
            box(p, -15, 2, 4, 10, hex('#334155'), hex('#64748b'), hex('#0f172a'));
            box(p, 12, 3, 4, 9, hex('#334155'), hex('#64748b'), hex('#0f172a'));

            // Ivory dragon-rib arch ribs curving over crypt mouth
            const boneHi = hex('#f8fafc');
            const boneMid = hex('#cbd5e1');
            const boneSh = hex('#64748b');
            for (const side of [-1, 1]) {
              for (let r = 0; r < 11; r++) {
                const rx = side * (9 - Math.round(Math.pow(r / 10, 1.5) * 6));
                const ry = 13 - r;
                px(p, rx - 1, ry, INK);
                px(p, rx + 1, ry, INK);
                px(p, rx, ry, r > 7 ? boneHi : r > 3 ? boneMid : boneSh);
              }
            }
            // Horned skull keystone above crypt arch
            box(p, -4, -3, 8, 5, boneMid, boneHi, boneSh);
            px(p, -2, -1, hex('#a855f7'));
            px(p, 2, -1, hex('#a855f7'));
            // Curved skull horns
            px(p, -6, -5, boneHi);
            px(p, -5, -4, boneMid);
            px(p, 6, -5, boneHi);
            px(p, 5, -4, boneMid);

            // Recessed tomb entrance with eerie necromantic mist
            rect(p, -5, 3, 10, 11, INK);
            const mist = 0.5 + 0.5 * Math.sin(t * 4.5);
            rect(p, -4, 8, 8, 6, mix(hex('#581c87'), hex('#22c55e'), mist * 0.45));
            rect(p, -2, 10, 4, 4, mix(hex('#c084fc'), hex('#86efac'), mist));

            // Flanking green/violet soul braziers
            for (const bx of [-8, 8]) {
              box(p, bx - 1, 10, 3, 4, hex('#334155'), hex('#64748b'));
              px(p, bx, 8, mist > 0.5 ? hex('#86efac') : hex('#4ade80'));
              px(p, bx, 9, hex('#c084fc'));
            }

            // Faction banner
            drawPennant(p, 0, -7, 11, bannerCol, t, 2.0, true);

            // Drifting spectral soul wisps
            for (let i = 0; i < 10; i++) {
              const m = motes[i];
              const age = (t * m.speed * 0.75 + m.phase) % 2.0;
              const wx = Math.sin(t * 2.8 + m.phase) * 10;
              const wy = 11 - age * 13;
              const col = i % 2 === 0 ? hex('#5eead4') : hex('#d8b4fe');
              px(p, wx, wy, col, Math.max(0, 1 - age / 2.0));
              if (i < 4) px(p, wx, wy + 1, hex('#a855f7'), Math.max(0, 0.5 - age * 0.25));
            }
            flare(p, 0, 10, 6, 0.24 + mist * 0.18, [hex('#6b21a8'), hex('#a855f7'), hex('#5eead4')]);
            return;
          }

          // =================================================================
          // LAIR-04: COASTAL AERIE — Wave-washed sea cliff & rotating lighthouse
          // =================================================================
          if (archetypeId === 'LAIR-04') {
            // Animated turquoise ocean base with animated white foam ring
            drawFoundation(p, 0, 16, 23, 6, hex('#0284c7'), hex('#0c4a6e'), hex('#38bdf8'));
            for (let a = 0; a < 18; a++) {
              const ang = (a / 18) * Math.PI * 2 + t * 0.7;
              const fx = Math.cos(ang) * (20 + Math.sin(t * 4 + a) * 1.4);
              const fy = 16 + Math.sin(ang) * 5;
              px(p, fx, fy, a % 2 === 0 ? hex('#e0f2fe') : hex('#7dd3fc'), 0.85);
            }

            // Layered warm sandstone & coastal limestone cliff stack
            drawCrag(p, -2, 15, 15, 22, hex('#e7e5e4'), hex('#a8a29e'), hex('#57534e'));
            drawCrag(p, 10, 15, 7, 13, hex('#d6d3d1'), hex('#78716c'), hex('#44403c'));

            // Sea-cave dragon perch opening with sunlit water reflection
            rect(p, -8, 5, 11, 9, INK);
            rect(p, -7, 11, 9, 3, hex('#0369a1'));
            rect(p, -5, 12, 5, 1, Math.sin(t * 5) > 0 ? hex('#7dd3fc') : hex('#38bdf8'));
            // Wooden mooring pilings
            rect(p, 5, 11, 2, 5, hex('#78350f'));
            rect(p, 9, 12, 2, 4, hex('#78350f'));
            rect(p, 4, 11, 7, 1, hex('#b45309'));

            // Striped coastal lighthouse tower crowning the cliff
            box(p, -5, -16, 7, 14, hex('#f8fafc'), WHITE, hex('#cbd5e1'));
            rect(p, -5, -12, 7, 3, hex('#dc2626'));
            rect(p, -5, -6, 7, 3, hex('#dc2626'));
            // Lantern gallery & crimson dome
            box(p, -6, -19, 9, 3, hex('#fef08a'), WHITE, hex('#facc15'));
            box(p, -4, -22, 5, 3, hex('#b91c1c'), hex('#ef4444'), hex('#7f1d1d'));

            // Sweeping golden lighthouse beam
            const sweepDir = Math.sin(t * 2.2);
            const beamLen = Math.round(Math.abs(sweepDir) * 14) + 4;
            const sgn = sweepDir >= 0 ? 1 : -1;
            for (let d = 2; d <= beamLen; d++) {
              const bx = -2 + sgn * d;
              const spread = Math.floor(d / 5);
              for (let dy = -spread; dy <= spread; dy++) {
                px(p, bx, -18 + dy, hex('#fef08a'), Math.max(0.15, 0.72 - d * 0.04));
              }
            }
            flare(p, -2, -18, 5, 0.45, [hex('#f59e0b'), hex('#fde047'), WHITE]);

            // Faction pennant on secondary cliff
            drawPennant(p, 10, 2, 11, bannerCol, t, 0.7, false);

            // Sea-spray mist sparkles
            for (let i = 0; i < 8; i++) {
              const m = motes[i];
              const age = (t * m.speed + m.phase) % 1.3;
              const sx = (i - 3.5) * 5 + Math.sin(t * 3 + i) * 2;
              const sy = 14 - age * 8;
              px(p, sx, sy, hex('#e0f2fe'), Math.max(0, 0.85 - age / 1.3));
            }
            return;
          }

          // =================================================================
          // LAIR-05: MORTAL ROYAL CASTLE — Twin-turret stone keep & Crown crest
          // =================================================================
          if (archetypeId === 'LAIR-05') {
            drawFoundation(p, 0, 16, 23, 6, hex('#3f6212'), hex('#1a2e05'), hex('#65a30d'));

            const stoneLit = hex('#cbd5e1');
            const stoneMid = hex('#94a3b8');
            const stoneSh = hex('#475569');
            const roofMid = mix(bannerCol, hex('#1e293b'), 0.38);
            const roofHi = mix(bannerCol, WHITE, 0.22);

            // Main limestone curtain wall with masonry brick dithering
            box(p, -14, -3, 28, 17, stoneMid, stoneLit, stoneSh);
            for (let by = -1; by <= 12; by += 3) {
              for (let bx = -12 + ((by % 2) * 2); bx <= 11; bx += 5) {
                px(p, bx, by, stoneSh, 0.55);
                px(p, bx + 1, by, stoneLit, 0.45);
              }
            }
            // Curtain wall battlements
            for (let mx = -13; mx <= 11; mx += 4) {
              box(p, mx, -5, 3, 2, stoneLit, WHITE, stoneSh);
            }

            // Left & right cylindrical flanking bastion towers
            for (const tx of [-17, 10]) {
              box(p, tx, -12, 7, 26, stoneMid, stoneLit, stoneSh);
              // Battlement corbel ring
              box(p, tx - 1, -14, 9, 3, stoneLit, WHITE, stoneSh);
              // Pointed pitched turret roof
              for (let r = 0; r < 6; r++) {
                const w = 7 - r;
                const rx = tx + Math.floor((7 - w) / 2);
                px(p, rx - 1, -15 - r, INK);
                px(p, rx + w, -15 - r, INK);
                rect(p, rx, -15 - r, w, 1, r < 3 ? roofMid : roofHi);
              }
              px(p, tx + 3, -21, INK);
              // Arrow slit window
              rect(p, tx + 3, -7, 1, 4, INK);
              px(p, tx + 3, -6, hex('#fef08a'), 0.75);
            }

            // Central grand royal keep rising behind curtain wall
            box(p, -7, -15, 14, 15, stoneMid, stoneLit, stoneSh);
            for (let mx = -7; mx <= 5; mx += 4) {
              box(p, mx, -17, 3, 2, stoneLit, WHITE, stoneSh);
            }
            // Central steep spire roof
            for (let r = 0; r < 6; r++) {
              const w = 10 - r * 2 + 2;
              const rx = -Math.floor(w / 2);
              px(p, rx - 1, -18 - r, INK);
              px(p, rx + w, -18 - r, INK);
              rect(p, rx, -18 - r, w, 1, r % 2 === 0 ? roofMid : roofHi);
            }

            // Arched iron-bound portcullis gatehouse
            rect(p, -5, 4, 10, 10, INK);
            rect(p, -4, 5, 8, 9, hex('#78350f'));
            rect(p, -3, 5, 6, 8, hex('#92400e'));
            // Portcullis iron lattice bars
            for (let gx = -3; gx <= 3; gx += 2) {
              rect(p, gx, 5, 1, 8, hex('#1e293b'));
            }
            rect(p, -4, 8, 8, 1, hex('#1e293b'));

            // Twin flickering castle gate torches
            const flick = Math.sin(t * 10) > 0;
            for (const fx of [-7, 7]) {
              px(p, fx, 7, hex('#78350f'));
              px(p, fx, 6, flick ? hex('#facc15') : hex('#f97316'));
              px(p, fx, 5, flick ? hex('#fef9c3') : hex('#facc15'));
            }

            // Two-Key Sovereign Crown Crest above gatehouse
            drawCrownCrest(p, 0, -2, hasCrown, t);

            // Fluttering faction pennants on central spire & left tower
            drawPennant(p, 0, -21, 7, bannerCol, t, 0, true);
            drawPennant(p, -14, -19, 5, bannerCol, t, 1.4, false);

            // Warm hearth chimney smoke wisps
            for (let i = 0; i < 5; i++) {
              const age = (t * 0.9 + i * 0.35) % 1.4;
              px(p, 13 + age * 2, -20 - age * 6, hex('#e2e8f0'), Math.max(0, 0.55 - age * 0.38));
            }
            return;
          }

          // =================================================================
          // LAIR-06: NOBLE BREEDING LAIR — Gilded sanctuary cliff & crystal nest
          // =================================================================
          if (archetypeId === 'LAIR-06') {
            drawFoundation(p, 0, 15, 22, 6, hex('#065f46'), hex('#064e3b'), hex('#10b981'));
            drawCrag(p, 0, 15, 18, 25, hex('#d6d3d1'), hex('#78716c'), hex('#44403c'), hex('#fef3c7'));

            // Ornate gilded marble columns flanking the hatchery sanctuary
            for (const cx of [-9, 7]) {
              box(p, cx, -4, 3, 17, hex('#fef3c7'), WHITE, hex('#d97706'));
              rect(p, cx - 1, -5, 5, 2, hex('#f59e0b'));
            }
            // Gilded arch lintel
            box(p, -10, -7, 20, 3, hex('#f59e0b'), hex('#fef08a'), hex('#b45309'));

            // Glowing crystalline breeding grotto interior
            rect(p, -6, -3, 12, 16, INK);
            const aura = 0.5 + 0.5 * Math.sin(t * 4.2);
            rect(p, -5, -1, 10, 14, hex('#1e1b4b'));
            // Warm glowing royal incubation nest & twin speckled eggs inside
            rect(p, -5, 9, 10, 4, hex('#92400e'));
            rect(p, -4, 10, 8, 2, hex('#d97706'));
            // Left golden-amber egg
            rect(p, -4, 5, 3, 5, hex('#f59e0b'));
            px(p, -3, 6, hex('#fef9c3'));
            // Right astral-cyan egg
            rect(p, 1, 5, 3, 5, hex('#38bdf8'));
            px(p, 2, 6, hex('#e0f2fe'));
            flare(p, 0, 6, 7, 0.26 + aura * 0.22, [
              hex('#f59e0b'),
              mix(hex('#f59e0b'), hex('#38bdf8'), aura),
              hex('#e0f2fe'),
            ]);

            // Floating glowing rune crystal hovering above sanctuary arch
            const bob = Math.round(Math.sin(t * 3.5) * 1.4);
            px(p, 0, -14 + bob, WHITE);
            rect(p, -1, -13 + bob, 3, 3, hex('#38bdf8'));
            px(p, 0, -10 + bob, hex('#0284c7'));
            sparkle(p, 0, -12 + bob, 5, hex('#fef08a'), WHITE, 0.5 + aura * 0.4);

            // Faction pennant
            drawPennant(p, 10, -4, 11, bannerCol, t, 0.6, false);

            // Orbiting golden & cyan astral pollen motes
            for (let i = 0; i < 8; i++) {
              const ang = t * 1.8 + (i / 8) * Math.PI * 2;
              const ox = Math.cos(ang) * 15;
              const oy = -2 + Math.sin(ang) * 6;
              px(p, ox, oy, i % 2 === 0 ? hex('#fef08a') : hex('#7dd3fc'), 0.85);
            }
            return;
          }

          // =================================================================
          // LAIR-07: NOBLE REALM CASTLE — Imperial ivory-and-gold grand citadel
          // =================================================================
          if (archetypeId === 'LAIR-07') {
            drawFoundation(p, 0, 16, 24, 6, hex('#1d4ed8'), hex('#1e3a8a'), hex('#60a5fa'));

            const marbleHi = WHITE;
            const marbleMid = hex('#f1f5f9');
            const marbleSh = hex('#94a3b8');
            const goldHi = hex('#fef08a');
            const goldMid = hex('#eab308');
            const domeCol = mix(bannerCol, hex('#2563eb'), 0.45);
            const domeHi = mix(domeCol, WHITE, 0.35);

            // Wide imperial white-marble fortress base with gold trim
            box(p, -16, -2, 32, 16, marbleMid, marbleHi, marbleSh);
            rect(p, -16, -2, 32, 2, goldMid);
            rect(p, -16, -2, 32, 1, goldHi);

            // Outer twin gilded needle-turrets with royal domes
            for (const tx of [-19, 13]) {
              box(p, tx, -13, 6, 27, marbleMid, marbleHi, marbleSh);
              rect(p, tx, -11, 6, 1, goldMid);
              // Royal dome
              box(p, tx, -17, 6, 4, domeCol, domeHi, INK);
              rect(p, tx + 2, -21, 2, 4, goldMid);
              px(p, tx + 2, -22, goldHi);
            }

            // Tiered central grand keep & royal cathedral nave
            box(p, -9, -14, 18, 14, marbleMid, marbleHi, marbleSh);
            rect(p, -9, -14, 18, 2, goldMid);
            // Glowing rose window
            rect(p, -2, -10, 5, 5, INK);
            rect(p, -1, -9, 3, 3, hex('#38bdf8'));
            px(p, 0, -8, hex('#fef08a'));

            // Soaring central imperial spire & golden cupola
            box(p, -4, -22, 8, 8, marbleMid, marbleHi, marbleSh);
            box(p, -3, -25, 6, 3, domeCol, domeHi, INK);
            rect(p, -1, -28, 2, 3, goldHi);

            // Grand golden gatehouse archway
            rect(p, -5, 4, 10, 10, INK);
            rect(p, -4, 5, 8, 9, hex('#1e293b'));
            rect(p, -3, 6, 6, 8, hex('#b45309'));
            rect(p, -1, 6, 2, 8, goldMid);

            // Two-Key Sovereign Crown Crest
            drawCrownCrest(p, 0, 0, hasCrown, t);

            // Royal fluttering banners
            drawPennant(p, 0, -25, 6, bannerCol, t, 0, true);
            drawPennant(p, -16, -19, 6, bannerCol, t, 1.3, false);

            // Shimmering arcane ward sparkles along ramparts
            for (let i = 0; i < 8; i++) {
              const m = motes[i];
              const age = (t * m.speed + m.phase) % 1.4;
              const sx = Math.sin(m.phase * 3 + i) * 18;
              const sy = 10 - age * 18;
              if (age < 0.7) {
                px(p, sx, sy, i % 2 === 0 ? goldHi : hex('#93c5fd'), 0.9 - age);
              }
            }
            if (Math.sin(t * 4) > 0.4) {
              sparkle(p, 0, -27, 4, goldHi, WHITE, 0.85);
            }
            return;
          }

          // =================================================================
          // LAIR-M01: MID-SEA ISLAND MINI-LAIR — Compact ocean atoll roost
          // =================================================================
          if (archetypeId === 'LAIR-M01') {
            // Animated sapphire sea ring & white surf ripples
            drawFoundation(p, 0, 14, 21, 7, hex('#0369a1'), hex('#0c4a6e'), hex('#0ea5e9'));
            for (let a = 0; a < 16; a++) {
              const ang = (a / 16) * Math.PI * 2 - t * 0.9;
              const rScale = 1 + Math.sin(t * 3.8 + a * 1.4) * 0.08;
              px(p, Math.cos(ang) * 19 * rScale, 14 + Math.sin(ang) * 6 * rScale, hex('#bae6fd'), 0.8);
            }

            // Warm sandy coral islet beach
            drawFoundation(p, 0, 12, 15, 5, hex('#fde68a'), hex('#d97706'), hex('#fef3c7'));

            // Compact volcanic basalt roost crag
            drawCrag(p, -1, 11, 11, 15, hex('#94a3b8'), hex('#64748b'), hex('#334155'));

            // Glowing sea-grotto shelter mouth
            rect(p, -5, 4, 8, 7, INK);
            const ember = 0.5 + 0.5 * Math.sin(t * 6.5);
            rect(p, -4, 7, 6, 4, mix(hex('#ea580c'), hex('#facc15'), ember));
            rect(p, -2, 8, 2, 2, hex('#fef9c3'));

            // Tiny swaying tropical palm frond on right beach
            rect(p, 9, 4, 2, 7, hex('#78350f'));
            const sway = Math.round(Math.sin(t * 3.2) * 1);
            rect(p, 6 + sway, 3, 7, 2, hex('#16a34a'));
            rect(p, 8 + sway, 2, 4, 1, hex('#4ade80'));

            // Faction pennant planted on summit
            drawPennant(p, -1, -4, 11, bannerCol, t, 0.5, false);

            // Rising campfire sparks & ocean mist
            for (let i = 0; i < 6; i++) {
              const m = motes[i];
              const age = (t * m.speed + m.phase) % 1.3;
              px(p, -1 + Math.sin(t * 4 + i) * 3, 6 - age * 11, hex('#fef08a'), Math.max(0, 0.9 - age / 1.3));
            }
            return;
          }

          // =================================================================
          // LAIR-P01: KINGDOM OF HEAVEN — Floating celestial pearl citadel
          // =================================================================
          if (archetypeId === 'LAIR-P01') {
            const floatY = Math.round(Math.sin(t * 2.2) * 1.3);

            // Billowing sunlit celestial cloud bed underneath
            drawFoundation(p, 0, 15, 22, 6, hex('#fef9c3'), hex('#cbd5e1'), WHITE);
            for (const cx of [-13, -5, 5, 13]) {
              drawFoundation(p, cx, 13, 7, 4, WHITE, hex('#e0f2fe'), hex('#fef9c3'));
            }

            // Descending golden celestial sun-rays behind the citadel
            for (let r = -12; r <= 12; r += 6) {
              const rayAlpha = 0.16 + 0.1 * Math.sin(t * 3 + r);
              rect(p, r, -24, 2, 34, hex('#fef08a'), rayAlpha);
            }

            const pearlHi = WHITE;
            const pearlMid = hex('#f8fafc');
            const pearlSh = hex('#cbd5e1');
            const goldHi = hex('#fef9c3');
            const goldMid = hex('#f59e0b');
            const skyGlass = hex('#38bdf8');

            // Winged celestial sanctuary base
            box(p, -14, -1 + floatY, 28, 13, pearlMid, pearlHi, pearlSh);
            rect(p, -14, -1 + floatY, 28, 2, goldMid);
            // Sweeping marble angel-wing buttresses on left & right
            for (const side of [-1, 1]) {
              for (let w = 0; w < 6; w++) {
                const wx = side * (15 + w);
                const wy = 4 - Math.floor(w * 1.1) + floatY;
                px(p, wx, wy - 1, INK);
                rect(p, wx, wy, 1, 5 - Math.floor(w / 2), w % 2 === 0 ? pearlHi : goldHi);
              }
            }

            // Twin pearlescent belfry spires
            for (const tx of [-13, 8]) {
              box(p, tx, -13 + floatY, 5, 14, pearlMid, pearlHi, pearlSh);
              rect(p, tx + 2, -10 + floatY, 1, 5, skyGlass);
              rect(p, tx + 1, -17 + floatY, 3, 4, goldMid);
              px(p, tx + 2, -19 + floatY, goldHi);
            }

            // Central radiant cathedral spire
            box(p, -6, -16 + floatY, 12, 16, pearlMid, pearlHi, pearlSh);
            rect(p, -2, -12 + floatY, 4, 6, skyGlass);
            rect(p, -1, -11 + floatY, 2, 4, hex('#e0f2fe'));
            // Tall golden crown spire
            for (let r = 0; r < 6; r++) {
              const w = 6 - r;
              rect(p, -Math.floor(w / 2), -17 - r + floatY, w, 1, r % 2 === 0 ? goldMid : goldHi);
            }

            // Golden heavenly gate
            rect(p, -4, 4 + floatY, 8, 8, INK);
            rect(p, -3, 5 + floatY, 6, 7, hex('#fef08a'));
            rect(p, -2, 6 + floatY, 4, 6, WHITE);

            // Animated spinning golden halo hovering above central spire
            const haloY = -23 + floatY;
            for (let a = 0; a < 14; a++) {
              const ang = (a / 14) * Math.PI * 2 + t * 2.6;
              const hx = Math.cos(ang) * 8;
              const hy = haloY + Math.sin(ang) * 2.2;
              px(p, hx, hy, a % 2 === 0 ? WHITE : hex('#facc15'), 0.95);
            }
            flare(p, 0, haloY, 8, 0.34 + 0.14 * Math.sin(t * 5), [hex('#f59e0b'), hex('#fde047'), WHITE]);

            // Two-Key Crown Crest & faction pennant
            drawCrownCrest(p, 0, 1 + floatY, hasCrown, t);
            drawPennant(p, 10, -15 + floatY, 6, bannerCol, t, 0.3, false);

            // Ascending radiant seraphic light motes
            for (let i = 0; i < 10; i++) {
              const m = motes[i];
              const age = (t * m.speed * 0.8 + m.phase) % 1.6;
              px(
                p,
                Math.sin(m.phase * 4 + i) * 18,
                12 - age * 20,
                i % 2 === 0 ? WHITE : hex('#fef08a'),
                Math.max(0, 1 - age / 1.6)
              );
            }
            return;
          }

          // =================================================================
          // LAIR-P02: KINGDOM OF HELL — Horned obsidian citadel & lava falls
          // =================================================================
          drawFoundation(p, 0, 16, 23, 6, hex('#dc2626'), hex('#7f1d1d'), hex('#f97316'));
          // Bubbling magma moat highlights
          for (let mx = -18; mx <= 18; mx += 5) {
            const bub = Math.sin(t * 5 + mx) > 0.2;
            rect(p, mx, 15, 3, 2, bub ? hex('#fef08a') : hex('#f97316'));
          }

          const obsHi = hex('#52525b');
          const obsMid = hex('#27272a');
          const obsDark = hex('#18181b');
          const brim = hex('#ef4444');
          const lavaHot = hex('#facc15');

          // Main obsidian fortress bastion
          box(p, -15, -2, 30, 16, obsMid, obsHi, obsDark);
          // Cascading lava falls pouring down left & right channels
          for (const lx of [-10, 9]) {
            for (let ly = 0; ly <= 14; ly++) {
              const hot = ((ly - Math.floor(t * 14)) & 3) === 0;
              px(p, lx, ly, hot ? lavaHot : hex('#f97316'));
              px(p, lx + 1, ly, hot ? hex('#fef08a') : brim);
            }
          }

          // Horned jagged flanking infernal towers
          for (const side of [-1, 1]) {
            const tx = side < 0 ? -19 : 13;
            box(p, tx, -13, 6, 27, obsMid, obsHi, obsDark);
            // Curved devil-horn tips curving inward
            for (let h = 0; h < 7; h++) {
              const hx = (side < 0 ? tx + 2 : tx + 3) - side * Math.floor(h * 0.45);
              const hy = -14 - h;
              px(p, hx - 1, hy, INK);
              px(p, hx + 1, hy, INK);
              px(p, hx, hy, h > 4 ? brim : obsHi);
            }
            // Glowing hellfire slit
            rect(p, tx + 2, -8, 2, 5, brim);
            px(p, tx + 2, -6, lavaHot);
          }

          // Central jagged obsidian citadel spire
          box(p, -7, -16, 14, 16, obsMid, obsHi, obsDark);
          for (let r = 0; r < 8; r++) {
            const w = Math.max(2, 10 - r);
            rect(p, -Math.floor(w / 2), -17 - r, w, 1, r > 5 ? brim : obsHi);
          }
          // Burning crimson eye / rift furnace at keep center
          const inferno = 0.5 + 0.5 * Math.sin(t * 7);
          rect(p, -3, -11, 6, 4, hex('#7f1d1d'));
          rect(p, -2, -10, 4, 2, mix(brim, lavaHot, inferno));
          px(p, 0, -9, WHITE);

          // Molten iron portcullis maw
          rect(p, -5, 4, 10, 10, INK);
          rect(p, -4, 6, 8, 8, hex('#991b1b'));
          rect(p, -3, 8, 6, 6, mix(hex('#ea580c'), lavaHot, inferno));
          // Jagged obsidian fangs at gate arch top
          for (let fx = -4; fx <= 3; fx += 2) {
            px(p, fx, 5, obsHi);
            px(p, fx, 6, obsDark);
          }

          // Two-Key Crown Crest & faction war banner
          drawCrownCrest(p, 0, 0, hasCrown, t);
          drawPennant(p, 0, -22, 6, bannerCol, t, 0.8, true);

          // Crackling abyssal lightning between horned towers
          const boltPhase = Math.floor(t * 10);
          if (Math.sin(t * 8.5) > 0.52) {
            const bRng = new Rng(seedBase + boltPhase * 7919);
            const path = bolt(bRng, -14, -18, 0, -23, { jag: 3.5, depth: 3 });
            for (let k = 0; k < path.length - 1; k++) {
              p.line(path[k][0], path[k][1], path[k + 1][0], path[k + 1][1], hex('#f43f5e'), 0.85);
            }
          } else if (Math.cos(t * 7.2) > 0.56) {
            const bRng = new Rng(seedBase + boltPhase * 5381);
            const path = bolt(bRng, 14, -18, 0, -23, { jag: 3.5, depth: 3 });
            for (let k = 0; k < path.length - 1; k++) {
              p.line(path[k][0], path[k][1], path[k + 1][0], path[k + 1][1], hex('#fb7185'), 0.85);
            }
          }

          // Rising hellfire embers & volcanic ash
          for (let i = 0; i < 12; i++) {
            const m = motes[i];
            const age = (t * m.speed * 1.15 + m.phase) % 1.3;
            const ex = Math.sin(t * 4 + m.phase) * 16;
            const ey = 12 - age * 22;
            const col = i % 3 === 0 ? lavaHot : i % 3 === 1 ? hex('#f97316') : hex('#f43f5e');
            px(p, ex, ey, col, Math.max(0, 1 - age / 1.3));
          }
          flare(p, 0, -9, 7, 0.28 + inferno * 0.2, [hex('#b91c1c'), hex('#ef4444'), hex('#fef08a')]);
        },
      };
    },
  };
}
