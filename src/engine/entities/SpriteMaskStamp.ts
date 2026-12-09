/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon-Joust V2 Engine — Layer-2 Sprite Mask Stamper & Fluid/Powder Velocity Displacer
 *
 * Stamps rotated or rectangular entity pixel masks into Layer 2 (`entityMask` & `entityColor`)
 * without overwriting Layer 1 terrain, while physically splashing/displacing Layer 1 liquids
 * and powders out to the nearest empty perimeter pixel and imparting entity velocity (`vx`, `vy`).
 */

import { CellMat } from '../../simulation/WorkbookSandMatrix';
import { MATERIAL_REGISTRY, MoveArchetype, pickMaterialAbgrColor } from '../core/MaterialRegistry';
import { SandWorld } from '../core/SandWorld';

export interface SpritePixel {
  dx: number;
  dy: number;
  abgrColor?: number;
  bodyMaterial?: number;
}

export interface StampMaskParams {
  entityId: number;
  logicalX: number;
  y: number;
  vx: number;
  vy: number;
  bodyMaterial: number;
  abgrColor?: number;
  width?: number;
  height?: number;
  rotationRad?: number;
  pixels?: SpritePixel[];
}

export interface StampedCellRecord {
  logicalX: number;
  y: number;
  mx: number;
  my: number;
  abgrColor: number;
  bodyMaterial: number;
}

export interface StampResult {
  stampedCount: number;
  splashCount: number;
  contactedMaterials: number[];
  stampedCells: StampedCellRecord[];
}

/**
 * Searches outward in a compact Manhattan ring (radius 1..4) around memory coordinate `(mx, my)`
 * for the nearest `CellMat.Empty` cell that is not occupied by an entity mask, biasing toward
 * the direction of the moving entity (`vx`, `vy`) or upward (`dy < 0`).
 */
function findNearestEmptyPerimeterCell(
  world: SandWorld,
  mx: number,
  my: number,
  biasVx: number,
  biasVy: number
): { targetMx: number; targetMy: number; targetIdx: number } | null {
  const prefDx = biasVx >= 0 ? 1 : -1;
  const prefDy = biasVy > 0.5 ? 1 : -1; // Default splash bias is upward (-1)

  for (let radius = 1; radius <= 4; radius++) {
    // Check preferred displacement vector first
    const candSteps: [number, number][] = [
      [prefDx * radius, -radius],
      [0, -radius],
      [prefDx * radius, 0],
      [-prefDx * radius, -radius],
      [prefDx * radius, prefDy * radius],
      [-prefDx * radius, 0],
      [0, radius],
    ];
    for (let i = 0; i < candSteps.length; i++) {
      const tx = world.wrapMemoryX(mx + candSteps[i][0]);
      const ty = my + candSteps[i][1];
      if (ty < 0 || ty >= world.memHeight) continue;
      const tIdx = ty * world.memWidth + tx;
      if (world.material[tIdx] === CellMat.Empty && world.entityMask[tIdx] === 0) {
        return { targetMx: tx, targetMy: ty, targetIdx: tIdx };
      }
    }
  }
  return null;
}

/**
 * Stamps an entity's pixel silhouette into Layer 2 (`world.entityMask` and `world.entityColor`),
 * waking touched `16×16` chunks and splashing any overlapped Layer-1 `LIQUID` or `POWDER` cells.
 */
export function stampEntityPixelMask(world: SandWorld, params: StampMaskParams): StampResult {
  const entityId = Math.max(1, Math.min(255, params.entityId | 0));
  const baseMat = params.bodyMaterial & 0xff;
  const baseColor =
    params.abgrColor !== undefined
      ? params.abgrColor >>> 0
      : pickMaterialAbgrColor(baseMat, entityId);

  const cosR = params.rotationRad ? Math.cos(params.rotationRad) : 1;
  const sinR = params.rotationRad ? Math.sin(params.rotationRad) : 0;

  // Build local pixel offsets if `pixels` was not explicitly provided
  const localPixels: SpritePixel[] = [];
  if (params.pixels && params.pixels.length > 0) {
    for (let i = 0; i < params.pixels.length; i++) {
      localPixels.push(params.pixels[i]);
    }
  } else {
    const w = Math.max(1, Math.round(params.width ?? 6));
    const h = Math.max(1, Math.round(params.height ?? 6));
    const halfW = Math.floor(w / 2);
    const halfH = Math.floor(h / 2);
    for (let dy = -halfH; dy < h - halfH; dy++) {
      for (let dx = -halfW; dx < w - halfW; dx++) {
        localPixels.push({ dx, dy });
      }
    }
  }

  let stampedCount = 0;
  let splashCount = 0;
  const contactedMaterials: number[] = [];
  const stampedCells: StampedCellRecord[] = [];

  for (let i = 0; i < localPixels.length; i++) {
    const px = localPixels[i];
    const rdx = params.rotationRad
      ? Math.round(px.dx * cosR - px.dy * sinR)
      : Math.round(px.dx);
    const rdy = params.rotationRad
      ? Math.round(px.dx * sinR + px.dy * cosR)
      : Math.round(px.dy);

    const lx = Math.floor(params.logicalX) + rdx;
    const ly = Math.floor(params.y) + rdy;
    if (ly < 0 || ly >= world.memHeight) continue;

    const mx = world.getMemoryX(lx);
    const idx = ly * world.memWidth + mx;
    const pMat = (px.bodyMaterial ?? baseMat) & 0xff;
    const pColor = (px.abgrColor ?? baseColor) >>> 0;

    // Record Layer-2 entity mask & color
    world.entityMask[idx] = (entityId << 8) | pMat;
    world.entityColor[idx] = pColor;
    world.wakeCell(mx, ly);

    stampedCount++;
    stampedCells.push({
      logicalX: lx,
      y: ly,
      mx,
      my: ly,
      abgrColor: pColor,
      bodyMaterial: pMat,
    });

    // Check Layer-1 material for contact & fluid/powder splashing
    const worldMat = world.material[idx];
    if (worldMat !== CellMat.Empty) {
      if (!contactedMaterials.includes(worldMat)) {
        contactedMaterials.push(worldMat);
      }
      const def = MATERIAL_REGISTRY[worldMat];
      if (def.archetype === MoveArchetype.LIQUID || def.archetype === MoveArchetype.POWDER) {
        // Impart entity velocity to the overlapped particle
        const splashVx =
          params.vx * 1.15 + (world.nextRandFloat() - 0.5) * 2.2;
        const splashVy =
          Math.min(-1.0, params.vy * 0.85 - 1.4) - world.nextRandFloat() * 1.5;

        world.vx[idx] = splashVx;
        world.vy[idx] = splashVy;

        // Displace the liquid/powder particle out to the nearest empty perimeter pixel
        const emptyTarget = findNearestEmptyPerimeterCell(
          world,
          mx,
          ly,
          params.vx,
          params.vy
        );
        if (emptyTarget) {
          world.swapCells(
            idx,
            mx,
            ly,
            emptyTarget.targetIdx,
            emptyTarget.targetMx,
            emptyTarget.targetMy
          );
          splashCount++;
        }
      }
    }
  }

  return {
    stampedCount,
    splashCount,
    contactedMaterials,
    stampedCells,
  };
}

/**
 * Helper to generate a filled circular disc pixel list of radius `r` for serpentine segments.
 */
export function buildDiscSpritePixels(
  radius: number,
  abgrColor?: number,
  bodyMaterial?: number
): SpritePixel[] {
  const r = Math.max(1, Math.round(radius));
  const rSq = r * r;
  const pixels: SpritePixel[] = [];
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy <= rSq) {
        pixels.push({ dx, dy, abgrColor, bodyMaterial });
      }
    }
  }
  return pixels;
}
