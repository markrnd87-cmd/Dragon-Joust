import React, { useEffect, useRef } from 'react';
import { clearFrame, composite, createFrame, createFx } from 'pixelfx';
import { getPixelFxModule } from '../game/pixelfxMaps';
import {
  advanceSerpentineHistory,
  createSerpentineHistory,
  drawModularDragonAndRider,
} from '../game/renderSprites';
import { makeDefaultLoadout, makeDragon } from '../game/worldInit';

interface TitleScreenProps {
  onStartGame: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({ onStartGame }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onStartGame();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onStartGame]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const heroDragon = makeDragon({
      id: 'title-hero',
      name: 'Sovereign Ignis',
      factionId: 'PLAYER',
      level: 7,
      body: 'X-C02',
      color: 'Y-C01',
      head: 'Z-01',
      propulsion: 'W-W02',
    });

    const rivalNoble = makeDragon({
      id: 'title-noble',
      name: 'Azure Lung',
      factionId: 'FAC-01',
      level: 7,
      body: 'X-N01',
      color: 'Y-C02',
      head: 'Z-02',
      propulsion: 'W-A01',
    });

    const heroLoadout = makeDefaultLoadout({
      helmet: 'H-REG-02',
      helmetMaterial: 'MAT-03',
      armour: 'A-01',
      armourMaterial: 'MAT-03',
      weapon: 'WP-01',
      weaponMaterial: 'MAT-03',
    });

    const rivalLoadout = makeDefaultLoadout({
      helmet: 'H-REG-03',
      helmetMaterial: 'MAT-04',
      armour: 'A-03',
      armourMaterial: 'MAT-04',
      weapon: 'WP-04',
      weaponMaterial: 'MAT-04',
    });

    // Live PixelFX offscreen framebuffer (320x180 scaled to viewport)
    const FX_W = 320;
    const FX_H = 180;
    const fxFrame = createFrame(FX_W, FX_H);
    const fxOffscreen = document.createElement('canvas');
    fxOffscreen.width = FX_W;
    fxOffscreen.height = FX_H;
    const fxCtx = fxOffscreen.getContext('2d');
    const fxImgData = fxCtx ? fxCtx.createImageData(FX_W, FX_H) : null;

    const auroraFx = createFx(getPixelFxModule('weather/aurora'), {
      x: 160,
      y: 48,
    });
    const heroFireBreathFx = createFx(getPixelFxModule('fire/fire-breath'), {
      x: 190,
      y: 84,
      flip: false,
    });
    const rivalFrostBreathFx = createFx(getPixelFxModule('ice/frost-breath'), {
      x: 245,
      y: 68,
      flip: true,
    });
    const brazierLeftFx = createFx(getPixelFxModule('fire/brazier'), {
      x: 132,
      y: 162,
    });

    const rivalPosAt = (time: number, w: number, h: number) => {
      const rx = w * 0.79 - Math.sin(time * 1.45) * 115;
      const ry = h * 0.36 + Math.sin(time * 2.9) * 58;
      const rvx = -Math.cos(time * 1.45) * 115 * 1.45;
      const rvy = Math.cos(time * 2.9) * 58 * 2.9;
      return { x: rx, y: ry, angle: Math.atan2(rvy, rvx) };
    };

    const initW = window.innerWidth;
    const initH = window.innerHeight;
    const p0 = rivalPosAt(0, initW, initH);
    const rivalSerpHistory = createSerpentineHistory(p0.x, p0.y, p0.angle);
    for (let warmT = -1.6; warmT <= 0; warmT += 0.02) {
      const wp = rivalPosAt(warmT, initW, initH);
      advanceSerpentineHistory(rivalSerpHistory, wp.x, wp.y, wp.angle, 320);
    }

    let animId = 0;
    let t = 0;

    const render = () => {
      const dt = 0.016;
      t += dt;
      const w = (canvas.width = window.innerWidth);
      const h = (canvas.height = window.innerHeight);

      // Multi-plane parallax sky backdrop
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#070913');
      grad.addColorStop(0.55, '#171329');
      grad.addColorStop(1, '#361912');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Stars
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      for (let i = 0; i < 60; i++) {
        const sx = (i * 197 + t * 8) % w;
        const sy = (i * 89) % (h * 0.65);
        ctx.fillRect(sx, sy, i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1);
      }

      // Distant volcanic/storm silhouettes
      ctx.fillStyle = '#110f1d';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h * 0.72);
      ctx.lineTo(w * 0.22, h * 0.56);
      ctx.lineTo(w * 0.44, h * 0.74);
      ctx.lineTo(w * 0.71, h * 0.52);
      ctx.lineTo(w, h * 0.68);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Animated jousting showcase on the right 55% of viewport
      const heroX = w * 0.54 + Math.sin(t * 1.4) * 45;
      const heroY = h * 0.47 + Math.cos(t * 2.1) * 24;
      const rivalPose = rivalPosAt(t, w, h);
      const rivalX = rivalPose.x;
      const rivalY = rivalPose.y;
      advanceSerpentineHistory(rivalSerpHistory, rivalX, rivalY, rivalPose.angle, 320);

      // Sync PixelFX mouth coordinates to the dueling dragons
      heroFireBreathFx.options.x = Math.round(((heroX + 34) / w) * FX_W);
      heroFireBreathFx.options.y = Math.round(((heroY + 10) / h) * FX_H);
      rivalFrostBreathFx.options.x = Math.round(
        ((rivalX + Math.cos(rivalPose.angle) * 28) / w) * FX_W
      );
      rivalFrostBreathFx.options.y = Math.round(
        ((rivalY + Math.sin(rivalPose.angle) * 28) / h) * FX_H
      );

      auroraFx.update(dt);
      heroFireBreathFx.update(dt);
      rivalFrostBreathFx.update(dt);
      brazierLeftFx.update(dt);

      if (fxCtx && fxImgData) {
        clearFrame(fxFrame);
        auroraFx.draw(fxFrame);
        brazierLeftFx.draw(fxFrame);
        heroFireBreathFx.draw(fxFrame);
        rivalFrostBreathFx.draw(fxFrame);
        composite(fxFrame, fxImgData.data, null, 1.15);
        fxCtx.putImageData(fxImgData, 0, 0);
        const prevSmooth = ctx.imageSmoothingEnabled;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(fxOffscreen, 0, 0, w, h);
        ctx.imageSmoothingEnabled = prevSmooth;
      }

      drawModularDragonAndRider({
        ctx,
        x: heroX,
        y: heroY,
        facing: 1,
        pitchAngle: 0,
        animTime: t,
        flapPhase: t * 9,
        dragon: heroDragon,
        loadout: heroLoadout,
        isCrouching: false,
        jawGlowProgress: 0.85,
        parryShieldActive: false,
        hitFlash: false,
      });

      drawModularDragonAndRider({
        ctx,
        x: rivalX,
        y: rivalY,
        facing: Math.cos(rivalPose.angle) >= 0 ? 1 : -1,
        pitchAngle: rivalPose.angle,
        animTime: t,
        flapPhase: t * 8,
        dragon: rivalNoble,
        loadout: rivalLoadout,
        isCrouching: false,
        jawGlowProgress: 0.75,
        parryShieldActive: false,
        hitFlash: false,
        serpentineHistory: rivalSerpHistory,
      });

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, []);

  return (
    <div className="relative w-screen h-screen overflow-hidden select-none">
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pixelated" />

      {/* Left-third negative-space composition */}
      <div className="relative z-10 flex flex-col justify-between h-full max-w-xl px-12 py-14 pointer-events-none">
        <div />

        <div className="space-y-6 pointer-events-auto">
          {/* Custom Inline SVG Heraldic Title Emblem */}
          <div className="flex items-center gap-4">
            <svg viewBox="0 0 64 64" className="w-16 h-16 shrink-0" aria-hidden="true">
              <path
                d="M32 4 L56 14 L52 44 L32 60 L12 44 L8 14 Z"
                fill="#1e1b2e"
                stroke="#f59e0b"
                strokeWidth="3"
              />
              <path
                d="M18 24 L26 16 L32 24 L38 16 L46 24 L42 36 L22 36 Z"
                fill="#facc15"
              />
              <path
                d="M24 42 L40 42 L32 52 Z"
                fill="#dc2626"
              />
            </svg>
            <div>
              <h1
                className="text-5xl font-extrabold tracking-wider text-amber-100 uppercase font-display"
                style={{ textShadow: '0 4px 16px rgba(0,0,0,0.85)' }}
              >
                Dragon Joust
              </h1>
              <p className="mt-1 text-sm font-medium tracking-widest text-amber-400/90 uppercase">
                Sovereign Airbase · 4-Axis Genetics · Two-Key Crowns · PixelFX
              </p>
            </div>
          </div>

          <p className="text-base leading-relaxed text-slate-300 max-w-md">
            Command aerial dragon-jousting sorties across the Mainland, the four Cardinal Noble Realms, and the planar gates of Heaven and Hell. Swallow battlefield spoils into your mount’s stomach, splice recessive bloodlines, and claim both Crown and Castle.
          </p>

          <div className="pt-2">
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onStartGame();
              }}
              className="px-8 py-4 text-base font-bold tracking-wider text-slate-950 uppercase transition-transform bg-amber-400 rounded-md shadow-lg hover:bg-amber-300 active:scale-95 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Launch Campaign
            </button>
          </div>
        </div>

        {/* Clean single-line control hint in bottom safe margin */}
        <div className="text-xs font-mono tracking-wide text-slate-400 whitespace-nowrap">
          WASD / Arrows Steer &amp; Flap · F Breath · S / E Instant Grab · C Chain Hook · Shift / J Relic · Q Jettison · Esc Pause
        </div>
      </div>
    </div>
  );
};
