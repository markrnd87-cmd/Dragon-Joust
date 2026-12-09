/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon-Joust V2 Engine — Sub-Pixel Bresenham Raycasting Ballistic Projectile System
 *
 * Prevents fast arrows, bolts, and shrapnel from tunneling through 1px sand walls.
 * - While airborne: stamps a rotated pixel line into Layer 2 (`entityMask` & `entityColor`).
 * - On hitting a non-owner entity in Layer 2: applies damage via `EntityManager.applyPixelHit`
 *   and spawns impact sparks.
 * - On hitting a `STATIC` wall or dense `POWDER` in Layer 1: halts at the exact Bresenham
 *   impact pixel and bakes the arrow's multi-pixel silhouette (`tipMaterial` + `shaftMaterial`
 *   such as `CellMat.Wood` / `CellMat.Timber`) directly into Layer 1 (`world.material`) so arrows
 *   physically stick out of walls and can be burned away by dragon fire!
 */

import { CellMat } from '../../simulation/WorkbookSandMatrix';
import {
  MATERIAL_REGISTRY,
  MoveArchetype,
  pickMaterialAbgrColor,
} from '../core/MaterialRegistry';
import { SandWorld } from '../core/SandWorld';
import { EntityManager } from './EntityManager';

export interface BallisticProjectile {
  id: number;
  ownerEntityId: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  tipMaterial: number;
  shaftMaterial: number;
  /** Optional elemental sand trail spawned behind Runed Weapons */
  trailMaterialId?: number;
  lengthPx: number;
  damage: number;
  active: boolean;
  embeddedInWall: boolean;
  embeddedCells: Array<{ logicalX: number; y: number; mat: number }>;
}

/**
 * Generates integer pixel coordinates along a 2D Bresenham line from `(x0, y0)` to `(x1, y1)`.
 */
export function traceBresenhamLine(
  x0: number,
  y0: number,
  x1: number,
  y1: number
): Array<{ x: number; y: number }> {
  const points: Array<{ x: number; y: number }> = [];
  let cx = Math.floor(x0);
  let cy = Math.floor(y0);
  const tx = Math.floor(x1);
  const ty = Math.floor(y1);

  const dx = Math.abs(tx - cx);
  const dy = Math.abs(ty - cy);
  const sx = cx < tx ? 1 : -1;
  const sy = cy < ty ? 1 : -1;
  let err = dx - dy;

  const maxSteps = Math.max(dx, dy) + 2;
  for (let step = 0; step < maxSteps; step++) {
    points.push({ x: cx, y: cy });
    if (cx === tx && cy === ty) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      cx += sx;
    }
    if (e2 < dx) {
      err += dx;
      cy += sy;
    }
  }
  return points;
}

export class ProjectileSystem {
  public readonly projectiles: BallisticProjectile[] = [];
  private nextProjectileId = 1;

  public spawnProjectile(
    partial: Partial<BallisticProjectile> & {
      x: number;
      y: number;
      vx: number;
      vy: number;
    }
  ): BallisticProjectile {
    const proj: BallisticProjectile = {
      id: partial.id ?? this.nextProjectileId++,
      ownerEntityId: partial.ownerEntityId ?? 0,
      x: partial.x,
      y: partial.y,
      vx: partial.vx,
      vy: partial.vy,
      gravity: partial.gravity ?? 0.08,
      tipMaterial: partial.tipMaterial ?? CellMat.GearSilver,
      shaftMaterial: partial.shaftMaterial ?? CellMat.TimberBough,
      trailMaterialId: partial.trailMaterialId,
      lengthPx: Math.max(2, partial.lengthPx ?? 5),
      damage: partial.damage ?? 18,
      active: true,
      embeddedInWall: false,
      embeddedCells: [],
    };
    this.projectiles.push(proj);
    return proj;
  }

  /**
   * Advances all active ballistic projectiles by 1 tick using sub-pixel Bresenham raycasting,
   * checking Layer-2 `entityMask` and Layer-1 `material` at every intermediate pixel.
   */
  public stepProjectiles(world: SandWorld, entityManager?: EntityManager): void {
    const activeWrapWidth =
      world.scrollMode === 'WRAP_ARENA' ? world.viewWidth : world.memWidth;

    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (!p.active) continue;

      const startX = p.x;
      const startY = p.y;
      const nextX = p.x + p.vx;
      const nextY = p.y + p.vy;
      p.vy += p.gravity;

      const rayPoints = traceBresenhamLine(startX, startY, nextX, nextY);
      let collided = false;

      // Start at index 0 or 1 so we don't skip immediate contact
      for (let r = 0; r < rayPoints.length; r++) {
        const pt = rayPoints[r];
        if (pt.y < 0 || pt.y >= world.memHeight) {
          p.active = false;
          collided = true;
          break;
        }

        const idx = world.getIndex(pt.x, pt.y);
        if (idx < 0) continue;

        // 1. Check Layer 2 (`entityMask`) for living entity hit
        const maskVal = world.entityMask[idx];
        const hitEntityId = maskVal >>> 8;
        if (
          hitEntityId !== 0 &&
          hitEntityId !== p.ownerEntityId &&
          hitEntityId !== 255
        ) {
          if (entityManager) {
            entityManager.applyPixelHit(
              hitEntityId,
              p.damage,
              'SILVER_BANE',
              world.getMemoryX(pt.x),
              pt.y,
              p.tipMaterial
            );
          }
          // Spawn a brief impact spark in Layer 1
          world.setCell(
            pt.x,
            pt.y,
            CellMat.Fire,
            0,
            6,
            undefined,
            -p.vx * 0.25,
            -1.2
          );
          p.active = false;
          collided = true;
          break;
        }

        // 2. Check Layer 1 (`material`) for STATIC wall or dense POWDER impact
        const mat = world.material[idx];
        if (mat !== CellMat.Empty) {
          const def = MATERIAL_REGISTRY[mat];
          const isSolidTarget =
            def.archetype === MoveArchetype.STATIC ||
            (def.archetype === MoveArchetype.POWDER && def.density >= 45);
          if (isSolidTarget) {
            // Stop at impact pixel and bake the multi-pixel arrow silhouette into Layer 1!
            this.embedProjectileIntoWorldSand(world, p, pt.x, pt.y);
            p.active = false;
            p.embeddedInWall = true;
            collided = true;
            break;
          }
        }
      }

      if (!collided) {
        if (
          p.trailMaterialId !== undefined &&
          p.trailMaterialId !== CellMat.Empty
        ) {
          for (let r = 0; r < rayPoints.length - 1; r++) {
            const pt = rayPoints[r];
            if (world.getCell(pt.x, pt.y) === CellMat.Empty) {
              world.spawnCell(
                pt.x,
                pt.y,
                p.trailMaterialId,
                -p.vx * 0.15,
                -p.vy * 0.15
              );
            }
          }
        }
        p.x =
          world.scrollMode === 'BOUNDED_DUEL'
            ? Math.max(0, Math.min(world.viewWidth - 1, nextX))
            : ((nextX % activeWrapWidth) + activeWrapWidth) % activeWrapWidth;
        p.y = nextY;
        this.stampProjectileInFlight(world, p);
      }
    }
  }

  /**
   * Stamps an airborne projectile's oriented pixel line into Layer 2 (`entityMask` & `entityColor`).
   */
  public stampProjectileInFlight(world: SandWorld, p: BallisticProjectile): void {
    if (!p.active) return;
    const speed = Math.max(0.001, Math.hypot(p.vx, p.vy));
    const dirX = p.vx / speed;
    const dirY = p.vy / speed;

    for (let k = 0; k < p.lengthPx; k++) {
      const lx = Math.round(p.x - dirX * k);
      const ly = Math.round(p.y - dirY * k);
      if (ly < 0 || ly >= world.memHeight) continue;
      const mx = world.getMemoryX(lx);
      const idx = ly * world.memWidth + mx;
      const mat = k === 0 ? p.tipMaterial : p.shaftMaterial;
      world.entityMask[idx] = (255 << 8) | (mat & 0xff);
      world.entityColor[idx] = pickMaterialAbgrColor(mat, p.id + k);
      world.wakeCell(mx, ly);
    }
  }

  /**
   * Bakes an arrow's multi-pixel silhouette (`tipMaterial` at impact point, `shaftMaterial`
   * extending backward along the flight vector) directly into Layer 1 (`world.material`) so
   * arrows stick out of walls and can be burned away by dragon fire.
   */
  public embedProjectileIntoWorldSand(
    world: SandWorld,
    p: BallisticProjectile,
    impactX: number,
    impactY: number
  ): void {
    const speed = Math.max(0.001, Math.hypot(p.vx, p.vy));
    const dirX = p.vx / speed;
    const dirY = p.vy / speed;

    p.embeddedCells = [];
    for (let k = 0; k < p.lengthPx; k++) {
      const lx = Math.round(impactX - dirX * k);
      const ly = Math.round(impactY - dirY * k);
      if (ly < 0 || ly >= world.memHeight) continue;

      const mat = k === 0 ? p.tipMaterial : p.shaftMaterial;
      const existing = world.getCell(lx, ly);
      // Write into empty air or replace the outermost surface pixel at k === 0 if empty behind
      if (existing === CellMat.Empty || k === 0) {
        world.setCell(lx, ly, mat, 0);
        p.embeddedCells.push({ logicalX: lx, y: ly, mat });
      }
    }
  }
}
