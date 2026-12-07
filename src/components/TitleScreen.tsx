/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon Joust — PixelFX Animated Arcade Title Screen
 *
 * Combines the official Dragon Joust pixel-art key illustration
 * (`/assets/aistudio/image_ddd1634b-1994-420e-9550-ee8e3a3931f7_05bde508.jpg`)
 * with real-time pixel heat-shimmer slice animation and multi-layered `pixelfx`
 * procedural particle effects (`joust-title/hero-banner`, `joust-breath/Y-C01`,
 * `joust-breath/Y-R02`, `fire/brazier`, and interactive click/hover PixelFX bursts).
 */

import React, { useEffect, useRef } from 'react';
import {
  clearFrame,
  composite,
  createFrame,
  createFx,
  PixelFxInstance,
} from 'pixelfx';
import { getPixelFxModule } from '../game/pixelfxMaps';
import {
  TITLE_ART_LANDMARKS,
  TITLE_ARTWORK_PATH,
  TITLE_FX_HEIGHT,
  TITLE_FX_WIDTH,
  TITLE_PIXELFX_ID,
} from '../game/titleScreenPixelFx';

interface TitleScreenProps {
  onStartGame: () => void;
  onStartVsCampaign: () => void;
  onStartInfiniteMode: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onStartGame,
  onStartVsCampaign,
  onStartInfiniteMode,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onStartGame();
      } else if (e.key === 'v' || e.key === 'V') {
        e.preventDefault();
        onStartVsCampaign();
      } else if (e.key === 'i' || e.key === 'I') {
        e.preventDefault();
        onStartInfiniteMode();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onStartGame, onStartVsCampaign, onStartInfiniteMode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const stageEl = stageRef.current;
    if (!canvas || !stageEl) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Load the pixel-art title screen illustration
    const artImage = new Image();
    artImage.src = TITLE_ARTWORK_PATH;
    let imageLoaded = false;
    artImage.onload = () => {
      imageLoaded = true;
    };

    // Offscreen PixelFX framebuffer (384x216 -> crisp 16:9 pixel-art overlay)
    const fxFrame = createFrame(TITLE_FX_WIDTH, TITLE_FX_HEIGHT);
    const fxOffscreen = document.createElement('canvas');
    fxOffscreen.width = TITLE_FX_WIDTH;
    fxOffscreen.height = TITLE_FX_HEIGHT;
    const fxCtx = fxOffscreen.getContext('2d');
    const fxImgData = fxCtx
      ? fxCtx.createImageData(TITLE_FX_WIDTH, TITLE_FX_HEIGHT)
      : null;

    // 1. Primary landmark-locked Title Screen PixelFX module
    const titleBannerFx = createFx(getPixelFxModule(TITLE_PIXELFX_ID), {
      x: Math.floor(TITLE_FX_WIDTH / 2),
      y: Math.floor(TITLE_FX_HEIGHT / 2),
      seed: 777,
    });

    // 2. Left & Right border flame braziers
    const leftFlameFx = createFx(getPixelFxModule('fire/brazier'), {
      x: Math.round(TITLE_FX_WIDTH * 0.08),
      y: Math.round(TITLE_FX_HEIGHT * 0.92),
    });
    const rightFlameFx = createFx(getPixelFxModule('fire/brazier'), {
      x: Math.round(TITLE_FX_WIDTH * 0.92),
      y: Math.round(TITLE_FX_HEIGHT * 0.92),
    });

    // 3. Periodic elemental breath bursts from the left Crimson dragon & right Dark dragon
    const transientBursts: PixelFxInstance[] = [];
    const spawnHeroBreathBurst = () => {
      const mx = Math.round(TITLE_ART_LANDMARKS.leftHeroDragonMaw.u * TITLE_FX_WIDTH);
      const my = Math.round(TITLE_ART_LANDMARKS.leftHeroDragonMaw.v * TITLE_FX_HEIGHT);
      transientBursts.push(
        createFx(getPixelFxModule('joust-breath/Y-C01'), {
          x: mx,
          y: my,
          headSlot: 'Z-01',
          colorSlot: 'Y-C01',
          aimAngle: -0.35,
          facing: 1,
          scale: 0.48,
        })
      );
    };

    const spawnRivalShadowBurst = () => {
      const mx = Math.round(TITLE_ART_LANDMARKS.rightDarkDragonMaw.u * TITLE_FX_WIDTH);
      const my = Math.round(TITLE_ART_LANDMARKS.rightDarkDragonMaw.v * TITLE_FX_HEIGHT);
      transientBursts.push(
        createFx(getPixelFxModule('joust-breath/Y-R02'), {
          x: mx,
          y: my,
          headSlot: 'Z-01',
          colorSlot: 'Y-R02',
          aimAngle: Math.PI - 0.28,
          facing: -1,
          scale: 0.45,
        })
      );
    };

    const spawnCenterStarPulse = () => {
      const sx = Math.round(TITLE_ART_LANDMARKS.centerStar.u * TITLE_FX_WIDTH);
      const sy = Math.round(TITLE_ART_LANDMARKS.centerStar.v * TITLE_FX_HEIGHT);
      transientBursts.push(
        createFx(getPixelFxModule('pickups/power-star'), {
          x: sx,
          y: sy,
        })
      );
    };

    // Initial dramatic bursts on mount
    spawnHeroBreathBurst();
    spawnCenterStarPulse();

    let animId = 0;
    let t = 0;
    let lastNow = performance.now();
    let breathTimer = 0;
    let breathToggle = false;

    const render = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.005, (now - lastNow) / 1000));
      lastNow = now;
      t += dt;
      breathTimer += dt;

      // Trigger alternating dragon roar PixelFX bursts every 1.45 seconds
      if (breathTimer >= 1.45) {
        breathTimer = 0;
        breathToggle = !breathToggle;
        if (breathToggle) {
          spawnHeroBreathBurst();
        } else {
          spawnRivalShadowBurst();
          spawnCenterStarPulse();
        }
      }

      const rect = stageEl.getBoundingClientRect();
      const w = Math.max(320, Math.floor(rect.width));
      const h = Math.max(200, Math.floor(rect.height));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      // Pure obsidian cosmic backdrop
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);

      // Compute 16:9 artwork frame so 100% of the illustration is visible without cropping
      const targetAspect = 16 / 9;
      const viewAspect = w / h;
      let artW = w;
      let artH = h;
      if (viewAspect > targetAspect) {
        artH = h;
        artW = Math.round(h * targetAspect);
      } else {
        artW = w;
        artH = Math.round(w / targetAspect);
      }
      const artX = Math.round((w - artW) / 2);
      const artY = Math.round((h - artH) / 2);

      // Draw the base pixel-art illustration + animated pixel heat-shimmer on outer flame strips
      if (imageLoaded && artImage.naturalWidth > 0) {
        const prevSmooth = ctx.imageSmoothingEnabled;
        ctx.imageSmoothingEnabled = false;

        // 1. Base illustration
        ctx.drawImage(artImage, artX, artY, artW, artH);

        // 2. Subtle quantized pixel flame-flicker shimmer along left & right outer flame borders
        const srcW = artImage.naturalWidth;
        const srcH = artImage.naturalHeight;
        const bandCount = 14;
        const leftFrac = 0.14;
        const rightStartFrac = 0.86;

        for (let b = 0; b < bandCount; b++) {
          const v0 = b / bandCount;
          const v1 = (b + 1) / bandCount;
          const sy = Math.floor(v0 * srcH);
          const sh = Math.max(1, Math.floor((v1 - v0) * srcH));
          const dy = artY + Math.floor(v0 * artH);
          const dh = Math.max(1, Math.ceil((v1 - v0) * artH));

          // Quantized pixel shift (-2, 0, or +2 screen pixels) for authentic 16-bit flame wave
          const waveL = Math.round(Math.sin(t * 7.5 + b * 0.9) * 1.4) * 2;
          const waveR = Math.round(Math.cos(t * 7.2 + b * 1.1) * 1.4) * 2;

          // Left flame column slice
          ctx.drawImage(
            artImage,
            0,
            sy,
            Math.floor(srcW * leftFrac),
            sh,
            artX + waveL,
            dy,
            Math.floor(artW * leftFrac),
            dh
          );

          // Right flame & purple smoke column slice
          ctx.drawImage(
            artImage,
            Math.floor(srcW * rightStartFrac),
            sy,
            Math.floor(srcW * (1 - rightStartFrac)),
            sh,
            artX + Math.floor(artW * rightStartFrac) + waveR,
            dy,
            Math.floor(artW * (1 - rightStartFrac)),
            dh
          );
        }

        // 3. Subtle 1-pixel idle hop on the 4 grazing white sheep on the left crimson cliff
        for (let s = 0; s < TITLE_ART_LANDMARKS.sheepPositions.length; s++) {
          const sheep = TITLE_ART_LANDMARKS.sheepPositions[s];
          const hopActive = Math.sin(t * 4.2 + s * 1.9) > 0.55;
          if (hopActive) {
            const su0 = sheep.u - 0.025;
            const sv0 = sheep.v - 0.032;
            const suW = 0.05;
            const svH = 0.064;
            const hopPx = Math.max(2, Math.round(artH * 0.004));
            ctx.drawImage(
              artImage,
              Math.floor(su0 * srcW),
              Math.floor(sv0 * srcH),
              Math.floor(suW * srcW),
              Math.floor(svH * srcH),
              artX + Math.floor(su0 * artW),
              artY + Math.floor(sv0 * artH) - hopPx,
              Math.floor(suW * artW),
              Math.floor(svH * artH)
            );
          }
        }

        ctx.imageSmoothingEnabled = prevSmooth;
      }

      // Step & composite the live PixelFX framebuffer directly over the artwork
      titleBannerFx.update(dt);
      leftFlameFx.update(dt);
      rightFlameFx.update(dt);

      for (let i = transientBursts.length - 1; i >= 0; i--) {
        transientBursts[i].update(dt);
        if (transientBursts[i].done()) {
          transientBursts.splice(i, 1);
        }
      }

      if (fxCtx && fxImgData) {
        clearFrame(fxFrame);
        titleBannerFx.draw(fxFrame);
        leftFlameFx.draw(fxFrame);
        rightFlameFx.draw(fxFrame);
        for (let i = 0; i < transientBursts.length; i++) {
          transientBursts[i].draw(fxFrame);
        }

        composite(fxFrame, fxImgData.data, null, 1.2);
        fxCtx.putImageData(fxImgData, 0, 0);

        const prevSmooth = ctx.imageSmoothingEnabled;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(fxOffscreen, artX, artY, artW, artH);
        ctx.imageSmoothingEnabled = prevSmooth;
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, []);

  return (
    <div className="flex flex-col w-screen h-screen bg-black overflow-hidden select-none">
      {/* Main 16:9 Artwork + Live PixelFX Stage */}
      <div
        ref={stageRef}
        onClick={onStartGame}
        className="relative flex-1 w-full overflow-hidden bg-black flex items-center justify-center cursor-pointer group"
        title="Click or press Enter to launch Dragon Joust"
      >
        {/* Immediate crisp fallback image so artwork is visible on frame 0 before canvas ticks */}
        <img
          src={TITLE_ARTWORK_PATH}
          alt="Dragon Joust — Sovereign Airbase · 4-Axis Genetics · Two-Key Crowns · PixelFX"
          className="absolute inset-0 w-full h-full object-contain pixelated pointer-events-none opacity-40"
        />

        {/* Live 60fps PixelFX Animated Artwork Canvas */}
        <canvas
          ref={canvasRef}
          className="relative z-10 w-full h-full pixelated"
          aria-label="Animated Dragon Joust Title Screen"
        />
      </div>

      {/* Forged Draconic Metallurgy Heraldry Control Deck Footer */}
      <footer className="relative z-20 flex items-center justify-between gap-4 px-6 py-3 dj-panel border-x-0 border-b-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="dj-title-crest text-xs text-[#FCE49C] arcade-blink whitespace-nowrap shrink-0">
            SOVEREIGN JOUST
          </span>
          <span className="hidden md:inline text-[#8C6216] text-xs">|</span>
          <span className="hidden md:inline dj-header-label text-xs truncate">
            Dragon Joust · Forged Draconic Metallurgy &amp; Heraldry
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.stopPropagation();
              e.currentTarget.blur();
              onStartGame();
            }}
            className="dj-pennant-spear dj-pennant-brass px-5 py-2 text-xs"
          >
            <span>1P Campaign [Enter]</span>
          </button>

          <button
            type="button"
            data-testid="start-vs-campaign-btn"
            onClick={(e) => {
              e.stopPropagation();
              e.currentTarget.blur();
              onStartVsCampaign();
            }}
            className="dj-pennant-spear dj-pennant-sky px-5 py-2 text-xs"
            title="Procedural random hex world against 2 rival NPC Dragon Knights with dedicated mainlands, 4 cardinal Noble realms, and evenly scattered POIs"
          >
            <span>VS Campaign [V]</span>
          </button>

          <button
            type="button"
            data-testid="start-infinite-dragons-btn"
            onClick={(e) => {
              e.stopPropagation();
              e.currentTarget.blur();
              onStartInfiniteMode();
            }}
            className="dj-pennant-spear dj-pennant-ember px-5 py-2 text-xs"
            title="Endless 4-wave random dragon gauntlets across rotating biomes; respawn on a new random dragon whenever you fall"
          >
            <span>Infinite Dragons [I]</span>
          </button>
        </div>

        <div className="hidden xl:block text-xs text-[#E6C985] whitespace-nowrap truncate">
          WASD Flap · F Breath · S/E Grab · C Bow/Hammer · Shift Relic · Q Drop
        </div>
      </footer>
    </div>
  );
};
