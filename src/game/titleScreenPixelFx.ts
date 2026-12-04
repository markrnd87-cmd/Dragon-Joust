/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon Joust — Custom PixelFX Title Screen Artwork Animator (`joust-title/hero-banner`)
 *
 * Maps live procedural PixelFX (`flare`, `sparkle`, `bolt`, `glow`, falling-sand embers,
 * swirling shadow-smoke motes, roaring maw sparks, lance-tip glints, and cosmic star pulses)
 * directly onto the coordinates of the official Dragon Joust pixel-art title illustration:
 * `/assets/aistudio/image_ddd1634b-1994-420e-9550-ee8e3a3931f7_05bde508.jpg`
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

export const TITLE_ARTWORK_PATH =
  '/assets/aistudio/image_ddd1634b-1994-420e-9550-ee8e3a3931f7_05bde508.jpg';

export const TITLE_FX_WIDTH = 384;
export const TITLE_FX_HEIGHT = 216;
export const TITLE_PIXELFX_ID = 'joust-title/hero-banner';

/**
 * Normalized landmark coordinates (0..1) on the 16:9 Dragon Joust title illustration.
 */
export const TITLE_ART_LANDMARKS = {
  /** Central 8-point cyan star between DRAGON and JOUST */
  centerStar: { u: 0.503, v: 0.455 },
  /** Roaring dragon head coiled inside the letter 'O' of DRAGON */
  logoDragonMaw: { u: 0.633, v: 0.252 },
  /** Left hero Crimson/Cobalt dragon roaring jaws */
  leftHeroDragonMaw: { u: 0.276, v: 0.366 },
  /** Left hero knight's sky-lance tip */
  leftKnightLanceTip: { u: 0.347, v: 0.163 },
  /** Right dark dragon glowing crimson eye */
  rightDarkDragonEye: { u: 0.791, v: 0.517 },
  /** Right dark dragon roaring jaws */
  rightDarkDragonMaw: { u: 0.783, v: 0.568 },
  /** Right dark knight's shadow-lance tip */
  rightKnightLanceTip: { u: 0.713, v: 0.487 },
  /** Cosmic 4-point star beacons in the upper sky */
  skyStars: [
    { u: 0.201, v: 0.132 },
    { u: 0.247, v: 0.073 },
    { u: 0.731, v: 0.072 },
    { u: 0.841, v: 0.056 },
    { u: 0.971, v: 0.033 },
  ],
  /** Four white pixel sheep grazing on the left crimson volcanic ledges */
  sheepPositions: [
    { u: 0.321, v: 0.642 },
    { u: 0.201, v: 0.722 },
    { u: 0.095, v: 0.805 },
    { u: 0.275, v: 0.854 },
  ],
} as const;

interface FallingLogoSandMote {
  u: number;
  vStart: number;
  vSpan: number;
  speed: number;
  phase: number;
  drift: number;
  colorIdx: number;
}

interface BorderFlameTongue {
  u: number;
  vBase: number;
  height: number;
  speed: number;
  phase: number;
  side: 'LEFT' | 'RIGHT';
}

interface ShadowSmokeMote {
  uCenter: number;
  vCenter: number;
  radiusU: number;
  radiusV: number;
  speed: number;
  phase: number;
  isEmber: boolean;
}

interface CyanCascadeMote {
  du: number;
  vSpan: number;
  speed: number;
  phase: number;
  isPlus: boolean;
}

/**
 * Builds the custom `joust-title/hero-banner` PixelFX module that animates the title screen
 * artwork at native 384x216 pixel resolution.
 */
export function createTitleScreenPixelFxModule(): PixelFxModule {
  // Exact palette sampled from the title screen illustration
  const C_CYAN_CORE = hex('#e0ffff');
  const C_CYAN_BRIGHT = hex('#38f6ff');
  const C_CYAN_DEEP = hex('#0284c7');
  const C_GOLD_BRIGHT = hex('#fff066');
  const C_GOLD_MID = hex('#f59e0b');
  const C_ORANGE_FIRE = hex('#f97316');
  const C_RED_EMBER = hex('#dc2626');
  const C_PURPLE_SMOKE = hex('#9333ea');
  const C_INDIGO_SMOKE = hex('#4f46e5');
  const C_VIOLET_BRIGHT = hex('#c084fc');
  const CYAN_FLARE_RAMP = [
    C_CYAN_DEEP,
    C_CYAN_BRIGHT,
    C_CYAN_CORE,
    WHITE,
  ];

  return {
    meta: {
      name: 'Dragon Joust Title Screen PixelFX Animator',
      loop: true,
      duration: 4.8,
      size: [TITLE_FX_WIDTH, TITLE_FX_HEIGHT],
      origin: [TITLE_FX_WIDTH / 2, TITLE_FX_HEIGHT / 2],
      options: {
        seed: 777,
      },
    },
    create(opts) {
      const rng = new Rng(opts.seed ?? 777);

      // 1. Falling pixel-sand embers dripping beneath "D-R-A-G-O-N" (u: 0.24..0.77, v: 0.42..0.61)
      const logoSandMotes: FallingLogoSandMote[] = Array.from({ length: 68 }, () => ({
        u: rng.range(0.24, 0.77),
        vStart: rng.range(0.41, 0.48),
        vSpan: rng.range(0.08, 0.16),
        speed: rng.range(0.45, 1.15),
        phase: rng.range(0, 1),
        drift: rng.range(-0.008, 0.008),
        colorIdx: rng.int(0, 3),
      }));

      // 2. Left & Right border flame tongues and rising fire cinders
      const borderFlames: BorderFlameTongue[] = [];
      for (let i = 0; i < 36; i++) {
        const isLeft = i < 18;
        borderFlames.push({
          u: isLeft ? rng.range(0.01, 0.24) : rng.range(0.76, 0.99),
          vBase: rng.range(0.12, 0.98),
          height: rng.range(0.05, 0.14),
          speed: rng.range(0.7, 1.5),
          phase: rng.range(0, Math.PI * 2),
          side: isLeft ? 'LEFT' : 'RIGHT',
        });
      }

      // 3. Right-hand Dark Dragon purple/indigo confetti smoke & ember vortex
      const shadowSmokeMotes: ShadowSmokeMote[] = Array.from({ length: 48 }, (_, idx) => ({
        uCenter: rng.range(0.71, 0.96),
        vCenter: rng.range(0.46, 0.84),
        radiusU: rng.range(0.008, 0.026),
        radiusV: rng.range(0.012, 0.035),
        speed: rng.range(0.6, 1.35),
        phase: rng.range(0, Math.PI * 2),
        isEmber: idx % 3 === 0,
      }));

      // 4. Central Cyan Star cascading plus-sparkles toward "JOUST"
      const cyanCascade: CyanCascadeMote[] = Array.from({ length: 24 }, (_, idx) => ({
        du: rng.range(-0.055, 0.055),
        vSpan: rng.range(0.05, 0.19),
        speed: rng.range(0.35, 0.85),
        phase: rng.range(0, 1),
        isPlus: idx % 2 === 0,
      }));

      const toLocalX = (u: number) => Math.round((u - 0.5) * TITLE_FX_WIDTH);
      const toLocalY = (v: number) => Math.round((v - 0.5) * TITLE_FX_HEIGHT);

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
          const tau = (t / 4.8) * Math.PI * 2;

          // ==================================================================
          // A. COSMIC SKY STARS & GALAXY SHIMMER
          // ==================================================================
          for (let i = 0; i < TITLE_ART_LANDMARKS.skyStars.length; i++) {
            const st = TITLE_ART_LANDMARKS.skyStars[i];
            const sx = toLocalX(st.u);
            const sy = toLocalY(st.v);
            const pulse = 0.5 + 0.5 * Math.sin(tau * 2 + i * 1.3);
            const col = i % 2 === 0 ? C_CYAN_BRIGHT : C_GOLD_BRIGHT;
            sparkle(p as any, sx, sy, pulse > 0.65 ? 3 : 2, WHITE, col);
            if (pulse > 0.5) {
              p.glow(sx, sy, 4, col, 0.3 * pulse);
            }
          }

          // ==================================================================
          // B. CENTRAL CYAN NOVA STAR & PRISM CASCADE (BETWEEN DRAGON & JOUST)
          // ==================================================================
          const starX = toLocalX(TITLE_ART_LANDMARKS.centerStar.u);
          const starY = toLocalY(TITLE_ART_LANDMARKS.centerStar.v);
          const starPulse = 0.5 + 0.5 * Math.sin(tau * 3);
          const rayLen = Math.round(14 + starPulse * 7);

          p.glow(starX, starY, 16, C_CYAN_BRIGHT, 0.42 + starPulse * 0.25);
          p.glow(starX, starY, 7, WHITE, 0.55);
          flare(p as any, starX, starY, rayLen, 0.9, CYAN_FLARE_RAMP);

          // Cascading cyan '+' sparkles and prism motes below the central star
          for (let i = 0; i < cyanCascade.length; i++) {
            const cm = cyanCascade[i];
            const frac = ((t * cm.speed + cm.phase) % 1 + 1) % 1;
            const spread = 0.35 + frac * 0.85;
            const cx = toLocalX(TITLE_ART_LANDMARKS.centerStar.u + cm.du * spread);
            const cy = toLocalY(TITLE_ART_LANDMARKS.centerStar.v + 0.02 + frac * cm.vSpan);
            const col = frac < 0.4 ? WHITE : frac < 0.75 ? C_CYAN_BRIGHT : C_CYAN_DEEP;

            if (cm.isPlus && frac < 0.82) {
              sparkle(p as any, cx, cy, 2, WHITE, col);
            } else {
              p.px(cx, cy, col);
            }
          }

          // ==================================================================
          // C. FALLING PIXEL-SAND EMBERS DRIPPING FROM "D-R-A-G-O-N" & "JOUST"
          // ==================================================================
          for (let i = 0; i < logoSandMotes.length; i++) {
            const m = logoSandMotes[i];
            const frac = ((t * m.speed + m.phase) % 1 + 1) % 1;
            const u = m.u + Math.sin(tau * 2 + m.phase * 6) * m.drift;
            const v = m.vStart + frac * m.vSpan;
            const px = toLocalX(u);
            const py = toLocalY(v);

            const sandColor =
              frac < 0.25
                ? C_GOLD_BRIGHT
                : frac < 0.55
                ? C_GOLD_MID
                : frac < 0.8
                ? C_ORANGE_FIRE
                : C_RED_EMBER;

            p.px(px, py, sandColor);
            if (m.colorIdx === 0 && frac < 0.65) {
              p.px(px, py - 1, C_GOLD_BRIGHT);
            }
          }

          // Roaring dragon head inside the letter 'O' of DRAGON
          const oMawX = toLocalX(TITLE_ART_LANDMARKS.logoDragonMaw.u);
          const oMawY = toLocalY(TITLE_ART_LANDMARKS.logoDragonMaw.v);
          const oBreathPulse = 0.5 + 0.5 * Math.sin(tau * 4 + 0.7);
          p.glow(oMawX, oMawY, 7, C_ORANGE_FIRE, 0.35 + oBreathPulse * 0.25);
          for (let k = 0; k < 5; k++) {
            const f = ((t * 1.4 + k * 0.2) % 1 + 1) % 1;
            const bx = Math.round(oMawX - f * 8 + Math.sin(tau * 3 + k) * 2);
            const by = Math.round(oMawY + f * 6);
            p.px(bx, by, f < 0.45 ? C_GOLD_BRIGHT : C_ORANGE_FIRE);
          }

          // ==================================================================
          // D. LEFT HERO DRAGON MAW, KNIGHT'S LANCE & ROARING LEFT BORDER FLAMES
          // ==================================================================
          const leftMawX = toLocalX(TITLE_ART_LANDMARKS.leftHeroDragonMaw.u);
          const leftMawY = toLocalY(TITLE_ART_LANDMARKS.leftHeroDragonMaw.v);
          const leftMawPulse = 0.5 + 0.5 * Math.sin(tau * 3.5);
          p.glow(leftMawX, leftMawY, 9, C_ORANGE_FIRE, 0.36 + leftMawPulse * 0.25);

          for (let k = 0; k < 7; k++) {
            const f = ((t * 1.6 + k * 0.14) % 1 + 1) % 1;
            const fx = Math.round(leftMawX + f * 12 + Math.sin(tau * 2 + k) * 2);
            const fy = Math.round(leftMawY - f * 5 + Math.cos(tau * 3 + k) * 2);
            p.px(fx, fy, f < 0.35 ? WHITE : f < 0.7 ? C_GOLD_BRIGHT : C_ORANGE_FIRE);
          }

          // Left Knight's Sky-Lance Gleam
          const leftLanceX = toLocalX(TITLE_ART_LANDMARKS.leftKnightLanceTip.u);
          const leftLanceY = toLocalY(TITLE_ART_LANDMARKS.leftKnightLanceTip.v);
          const lanceGlint = 0.5 + 0.5 * Math.sin(tau * 2.5);
          if (lanceGlint > 0.35) {
            flare(
              p as any,
              leftLanceX,
              leftLanceY,
              Math.round(4 + lanceGlint * 5),
              0.85 * lanceGlint,
              CYAN_FLARE_RAMP
            );
            p.glow(leftLanceX, leftLanceY, 6, C_CYAN_BRIGHT, 0.35 * lanceGlint);
          }

          // ==================================================================
          // E. RIGHT SHADOW DRAGON EYE, DARK LANCE ARC & PURPLE SMOKE VORTEX
          // ==================================================================
          const rightEyeX = toLocalX(TITLE_ART_LANDMARKS.rightDarkDragonEye.u);
          const rightEyeY = toLocalY(TITLE_ART_LANDMARKS.rightDarkDragonEye.v);
          const eyePulse = 0.5 + 0.5 * Math.sin(tau * 4);
          p.px(rightEyeX, rightEyeY, C_GOLD_BRIGHT);
          p.glow(rightEyeX, rightEyeY, 5, C_RED_EMBER, 0.45 + eyePulse * 0.3);

          // Crackling dark-lightning / clash arc near right knight's lance tip
          const rightLanceX = toLocalX(TITLE_ART_LANDMARKS.rightKnightLanceTip.u);
          const rightLanceY = toLocalY(TITLE_ART_LANDMARKS.rightKnightLanceTip.v);
          if (Math.sin(tau * 3) > 0.15) {
            const arcPts = bolt(
              new Rng(Math.floor(t * 14) + 91),
              rightLanceX + 10,
              rightLanceY - 7,
              rightLanceX - 6,
              rightLanceY + 5,
              { jag: 0.28, depth: 3 }
            );
            for (const [ax, ay] of arcPts) {
              p.px(Math.round(ax), Math.round(ay), C_VIOLET_BRIGHT);
            }
            p.glow(rightLanceX, rightLanceY, 7, C_PURPLE_SMOKE, 0.38);
          }

          // Swirling purple/indigo confetti smoke & ember pixels on right cliff
          for (let i = 0; i < shadowSmokeMotes.length; i++) {
            const sm = shadowSmokeMotes[i];
            const ang = tau * sm.speed + sm.phase;
            const u = sm.uCenter + Math.cos(ang) * sm.radiusU;
            const v = sm.vCenter + Math.sin(ang) * sm.radiusV - ((t * 0.04 * sm.speed) % 0.05);
            const sx = toLocalX(u);
            const sy = toLocalY(v);

            if (sm.isEmber) {
              const col = Math.sin(ang) > 0 ? C_GOLD_BRIGHT : C_ORANGE_FIRE;
              p.px(sx, sy, col);
              p.px(sx + 1, sy, col);
            } else {
              const col =
                Math.sin(ang * 1.5) > 0.3
                  ? C_VIOLET_BRIGHT
                  : Math.cos(ang) > 0
                  ? C_PURPLE_SMOKE
                  : C_INDIGO_SMOKE;
              p.px(sx, sy, col);
              p.px(sx + 1, sy, col);
              p.px(sx, sy + 1, col);
            }
          }

          // ==================================================================
          // F. LEFT & RIGHT BORDER ROARING PIXEL FLAMES
          // ==================================================================
          for (let i = 0; i < borderFlames.length; i++) {
            const bf = borderFlames[i];
            const frac = ((t * bf.speed * 0.65 + bf.phase) % 1 + 1) % 1;
            const waveU =
              bf.u + Math.sin(tau * 2 + bf.phase + frac * 4) * (bf.side === 'LEFT' ? 0.012 : -0.012);
            const v = bf.vBase - frac * bf.height;
            const fx = toLocalX(waveU);
            const fy = toLocalY(v);

            const col =
              frac < 0.3
                ? C_GOLD_BRIGHT
                : frac < 0.65
                ? C_ORANGE_FIRE
                : C_RED_EMBER;

            p.px(fx, fy, col);
            p.px(fx, fy + 1, mix(col, C_GOLD_BRIGHT, 0.35));
            if (i % 5 === 0 && frac < 0.5) {
              p.glow(fx, fy, 6, C_ORANGE_FIRE, 0.22);
            }
          }
        },
      };
    },
  };
}
