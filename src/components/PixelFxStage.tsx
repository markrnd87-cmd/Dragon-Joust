/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Reusable 60fps PixelFX canvas renderer that wraps patch-gg/pixelfx
 * (createFrame, clearFrame, createFx, composite) with crisp nearest-neighbor
 * pixel scaling, dynamic palette recoloring, directional flipping, and auto-looping.
 */

import React, { useEffect, useRef } from 'react';
import { createFrame, clearFrame, createFx, composite, PixelFxInstance } from 'pixelfx';
import { getPixelFxModule } from '../game/pixelfxMaps';

export interface PixelFxStageProps {
  /** Primary pixelfx effect ID (e.g., 'fire/fire-breath', 'holy/holy-pillar', 'impacts/crit-hit') */
  effectId: string;
  /** Optional secondary ambient background effect ID */
  secondaryEffectId?: string;
  /** Custom dark-to-bright hex palette ramp override */
  palette?: string[];
  /** Optional palette override for secondaryEffectId */
  secondaryPalette?: string[];
  /** Mirror horizontally */
  flip?: boolean;
  /** Low-res internal pixel framebuffer width (default: 180) */
  pixelWidth?: number;
  /** Low-res internal pixel framebuffer height (default: 116) */
  pixelHeight?: number;
  /** Automatically restart one-shot effects after completion (default: true) */
  autoReplayOneShot?: boolean;
  /** Optional replay counter trigger for one-shot effects */
  triggerKey?: number;
  /** CSS class names for the canvas element */
  className?: string;
  /** Optional background color integer (0xAABBGGRR) or null for transparent */
  bgHexNumber?: number | null;
  /** Optional extra parameters forwarded into createFx (e.g. rarity for POI-09) */
  effectOptions?: Record<string, unknown>;
  /** Optional extra parameters forwarded into secondary createFx (e.g. relic element) */
  secondaryEffectOptions?: Record<string, unknown>;
}

export const PixelFxStage: React.FC<PixelFxStageProps> = ({
  effectId,
  secondaryEffectId,
  palette,
  secondaryPalette,
  flip = false,
  pixelWidth = 180,
  pixelHeight = 116,
  autoReplayOneShot = true,
  triggerKey = 0,
  className = 'w-full h-full pixelated',
  bgHexNumber = null,
  effectOptions,
  secondaryEffectOptions,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const optionsKey = effectOptions ? JSON.stringify(effectOptions) : '';
  const secondaryOptionsKey = secondaryEffectOptions ? JSON.stringify(secondaryEffectOptions) : '';
  const paletteKey = palette ? palette.join(',') : '';
  const secondaryPaletteKey = secondaryPalette ? secondaryPalette.join(',') : '';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const frame = createFrame(pixelWidth, pixelHeight);
    const imgData = ctx.createImageData(pixelWidth, pixelHeight);

    const spawnPrimary = (): PixelFxInstance => {
      const mod = getPixelFxModule(effectId);
      const origin = mod.meta?.origin;
      const size = mod.meta?.size;
      // Place effect nicely centered using its native origin/size ratio
      let x = Math.round(pixelWidth * 0.5);
      let y = Math.round(pixelHeight * 0.62);
      if (effectId.startsWith('joust-poi/') || effectId.startsWith('joust-lair/')) {
        x = Math.round(pixelWidth * 0.5);
        y = Math.round(pixelHeight * 0.5);
      } else if (origin && size && size[0] > 0 && size[1] > 0) {
        const oxRatio = origin[0] / size[0];
        const oyRatio = origin[1] / size[1];
        x = Math.round(
          pixelWidth * (flip ? 1 - oxRatio : oxRatio) * 0.75 + pixelWidth * 0.125
        );
        y = Math.round(pixelHeight * oyRatio * 0.8 + pixelHeight * 0.12);
      }

      const opts: Record<string, any> = {
        ...(effectOptions || {}),
        x,
        y,
        flip,
      };
      if (palette && palette.length > 0) {
        opts.palette = palette;
      }
      return createFx(mod, opts);
    };

    const spawnSecondary = (): PixelFxInstance | null => {
      if (!secondaryEffectId) return null;
      const mod = getPixelFxModule(secondaryEffectId);
      const opts: Record<string, any> = {
        ...(secondaryEffectOptions || {}),
        x: Math.round(pixelWidth * 0.5),
        y: Math.round(pixelHeight * 0.55),
        flip,
      };
      if (secondaryPalette && secondaryPalette.length > 0) {
        opts.palette = secondaryPalette;
      }
      return createFx(mod, opts);
    };

    let primaryFx = spawnPrimary();
    let secondaryFx = spawnSecondary();
    let animId = 0;
    let lastTime = performance.now();
    let replayCooldown = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (secondaryFx) {
        secondaryFx.update(dt);
        if (secondaryFx.done()) {
          secondaryFx = spawnSecondary();
        }
      }

      primaryFx.update(dt);
      if (primaryFx.done() && autoReplayOneShot) {
        replayCooldown += dt;
        if (replayCooldown >= 0.35) {
          replayCooldown = 0;
          primaryFx = spawnPrimary();
        }
      }

      clearFrame(frame);
      if (secondaryFx) {
        secondaryFx.draw(frame);
      }
      primaryFx.draw(frame);
      composite(frame, imgData.data, bgHexNumber, 1.15);
      ctx.putImageData(imgData, 0, 0);

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [
    autoReplayOneShot,
    bgHexNumber,
    effectId,
    flip,
    optionsKey,
    paletteKey,
    pixelHeight,
    pixelWidth,
    secondaryEffectId,
    secondaryOptionsKey,
    secondaryPaletteKey,
    triggerKey,
  ]);

  return (
    <canvas
      ref={canvasRef}
      width={pixelWidth}
      height={pixelHeight}
      className={className}
    />
  );
};
