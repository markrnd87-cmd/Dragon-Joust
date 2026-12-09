/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon-Joust V2 Engine — Two-Stage Offscreen 300×170 ImageData -> 1200×680 Canvas Compositor
 *
 * Never calls `ctx.fillRect()` per sand pixel. Composites Layer 1 (`world.color`)
 * and Layer 2 (`world.entityColor`) into a single `300×170` `Uint32Array` view over
 * an offscreen `ImageData` buffer, then blits with nearest-neighbor `4×` integer
 * scaling onto the `1200×680` display canvas (or writes directly into a `PixelFxFrame`).
 */

import { PixelFxFrame } from 'pixelfx';
import { CellMat } from '../../simulation/WorkbookSandMatrix';
import { SandWorld } from './SandWorld';

export class OffscreenRenderer {
  public readonly viewWidth: number;
  public readonly viewHeight: number;
  public readonly displayWidth = 1200;
  public readonly displayHeight = 680;

  /** Raw 300×170 ABGR pixel buffer (1200×680 / 4× integer scale) */
  public readonly pixelBuffer32: Uint32Array;
  public readonly pixelBuffer8: Uint8ClampedArray;

  private offscreenCanvas: HTMLCanvasElement | null = null;
  private offscreenCtx: CanvasRenderingContext2D | null = null;
  private imageData: ImageData | null = null;

  constructor(viewWidth = 300, viewHeight = 170) {
    this.viewWidth = viewWidth;
    this.viewHeight = viewHeight;
    const byteLength = this.viewWidth * this.viewHeight * 4;
    const rawBuffer = new ArrayBuffer(byteLength);
    this.pixelBuffer8 = new Uint8ClampedArray(rawBuffer);
    this.pixelBuffer32 = new Uint32Array(rawBuffer);

    if (typeof document !== 'undefined') {
      this.offscreenCanvas = document.createElement('canvas');
      this.offscreenCanvas.width = this.viewWidth;
      this.offscreenCanvas.height = this.viewHeight;
      this.offscreenCtx = this.offscreenCanvas.getContext('2d');
      if (this.offscreenCtx) {
        this.imageData = new ImageData(
          this.pixelBuffer8 as unknown as ImageDataArray,
          this.viewWidth,
          this.viewHeight
        );
      }
    }
  }

  /**
   * Composites visible viewport columns (`logicalX = 0..299`, `y = 0..169`) from
   * `world` (merging Layer 1 `color` and Layer 2 `entityColor`) into `pixelBuffer32`.
   */
  public compositeWorldToBuffer(world: SandWorld, bgAbgrColor = 0x00000000): Uint32Array {
    const w = this.viewWidth;
    const h = this.viewHeight;
    const out32 = this.pixelBuffer32;

    for (let y = 0; y < h; y++) {
      const outRow = y * w;
      for (let lx = 0; lx < w; lx++) {
        const memIdx = world.getIndex(lx, y);
        const outIdx = outRow + lx;
        if (memIdx < 0) {
          out32[outIdx] = bgAbgrColor;
          continue;
        }
        // Layer 2 (`entityMask`) takes visual precedence over Layer 1 (`material`)
        if (world.entityMask[memIdx] !== 0 && world.entityColor[memIdx] !== 0) {
          out32[outIdx] = world.entityColor[memIdx];
        } else if (world.material[memIdx] !== CellMat.Empty) {
          out32[outIdx] = world.color[memIdx];
        } else {
          out32[outIdx] = bgAbgrColor;
        }
      }
    }
    return out32;
  }

  public composeWorldBuffer(world: SandWorld, bgAbgrColor = 0x00000000): Uint32Array {
    return this.compositeWorldToBuffer(world, bgAbgrColor);
  }

  /**
   * Uploads the `300×170` `ImageData` to the offscreen canvas and scales it `4×`
   * onto the `1200×680` target display context with crisp nearest-neighbor pixel art.
   */
  public renderToDisplayCanvas(
    world: SandWorld,
    displayCtx: CanvasRenderingContext2D,
    bgAbgrColor = 0x00000000
  ): void {
    this.compositeWorldToBuffer(world, bgAbgrColor);
    if (!this.offscreenCanvas || !this.offscreenCtx || !this.imageData) {
      return;
    }
    this.offscreenCtx.putImageData(this.imageData, 0, 0);
    const prevSmoothing = displayCtx.imageSmoothingEnabled;
    displayCtx.imageSmoothingEnabled = false;
    displayCtx.drawImage(
      this.offscreenCanvas,
      0,
      0,
      this.viewWidth,
      this.viewHeight,
      0,
      0,
      this.displayWidth,
      this.displayHeight
    );
    displayCtx.imageSmoothingEnabled = prevSmoothing;
  }

  /**
   * Composites `SandWorld` Layer 1 + Layer 2 directly into a `300×170` `PixelFxFrame`
   * for seamless zero-copy integration with the existing `PixelFx` weather & breath pipeline.
   */
  public drawToPixelFxFrame(world: SandWorld, frame: PixelFxFrame): void {
    const w = Math.min(this.viewWidth, frame.w);
    const h = Math.min(this.viewHeight, frame.h);
    const dst = frame.color;

    for (let y = 0; y < h; y++) {
      const dstRow = y * frame.w;
      for (let lx = 0; lx < w; lx++) {
        const memIdx = world.getIndex(lx, y);
        if (memIdx < 0) continue;
        if (world.entityMask[memIdx] !== 0 && world.entityColor[memIdx] !== 0) {
          dst[dstRow + lx] = world.entityColor[memIdx];
        } else if (world.material[memIdx] !== CellMat.Empty && world.color[memIdx] !== 0) {
          dst[dstRow + lx] = world.color[memIdx];
        }
      }
    }
  }
}
