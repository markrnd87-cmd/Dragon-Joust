/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon-Joust V2 Engine — Two-Layer Entity Manager & Corpse-to-Sand Baker
 *
 * Manages living dragons, mounts, wingmen, and serpentine bosses in Layer 2 (`entityMask`),
 * routes alchemical and ballistic pixel hits to `applyPixelHit`, and dissolves dead entities
 * or severed serpent segments into physical falling sand in Layer 1 via `bakeEntityToWorldSand`.
 */

import { CellMat, ReactionStatusEvent } from '../../simulation/WorkbookSandMatrix';
import { pickMaterialAbgrColor } from '../core/MaterialRegistry';
import { SandWorld } from '../core/SandWorld';
import {
  SpritePixel,
  StampedCellRecord,
  stampEntityPixelMask,
} from './SpriteMaskStamp';

export interface SandEntity {
  id: number; // 1..255 (8-bit entityId in entityMask upper byte)
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  rotationRad: number;
  bodyMaterial: number;
  corpseMaterial: number;
  abgrColor?: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  ownerFaction: number;
  statusEffects: ReactionStatusEvent[];
  customPixels?: SpritePixel[];
  lastStampedCells: StampedCellRecord[];
  bakedToSand: boolean;
}

export interface EntityHitRecord {
  entityId: number;
  damage: number;
  statusEffect: ReactionStatusEvent | null;
  mx: number;
  my: number;
  sourceMat: number;
  tick: number;
}

export class EntityManager {
  private readonly entities = new Map<number, SandEntity>();
  private nextId = 1;
  public readonly recentHits: EntityHitRecord[] = [];
  private worldRef: SandWorld | null = null;

  constructor(world?: SandWorld) {
    if (world) {
      this.attachWorld(world);
    }
  }

  /**
   * Binds `world.onEntityPixelHit` so Layer-1 alchemical reactions against Layer-2 `entityMask`
   * automatically invoke `this.applyPixelHit(...)`.
   */
  public attachWorld(world: SandWorld): void {
    this.worldRef = world;
    world.onEntityPixelHit = (
      targetEntityId,
      damage,
      statusEffect,
      mx,
      my,
      sourceMat
    ) => {
      this.applyPixelHit(
        targetEntityId,
        damage,
        statusEffect,
        mx,
        my,
        sourceMat
      );
    };
  }

  public registerEntity(
    partial: Partial<SandEntity> & {
      x: number;
      y: number;
      bodyMaterial?: number;
      corpseMaterial?: number;
    }
  ): SandEntity {
    const id =
      partial.id !== undefined
        ? Math.max(1, Math.min(255, partial.id | 0))
        : this.allocateId();
    const bodyMat = partial.bodyMaterial ?? CellMat.DragonBody;
    const corpseMat = partial.corpseMaterial ?? CellMat.CinderAsh;
    const maxHp = partial.maxHp ?? partial.hp ?? 100;
    const entity: SandEntity = {
      id,
      name: partial.name ?? `Entity-${id}`,
      x: partial.x,
      y: partial.y,
      vx: partial.vx ?? 0,
      vy: partial.vy ?? 0,
      width: partial.width ?? 6,
      height: partial.height ?? 6,
      rotationRad: partial.rotationRad ?? 0,
      bodyMaterial: bodyMat,
      corpseMaterial: corpseMat,
      abgrColor: partial.abgrColor,
      hp: partial.hp ?? maxHp,
      maxHp,
      alive: partial.alive ?? true,
      ownerFaction: partial.ownerFaction ?? 0,
      statusEffects: partial.statusEffects ? [...partial.statusEffects] : [],
      customPixels: partial.customPixels,
      lastStampedCells: [],
      bakedToSand: false,
    };
    this.entities.set(id, entity);
    return entity;
  }

  private allocateId(): number {
    for (let attempt = 0; attempt < 255; attempt++) {
      const candidate = ((this.nextId - 1 + attempt) % 255) + 1;
      if (!this.entities.has(candidate)) {
        this.nextId = (candidate % 255) + 1;
        return candidate;
      }
    }
    return 1;
  }

  public getEntity(id: number): SandEntity | undefined {
    return this.entities.get(id);
  }

  public getAllEntities(): SandEntity[] {
    return Array.from(this.entities.values());
  }

  public removeEntity(id: number): void {
    this.entities.delete(id);
  }

  /**
   * Clears Layer 2 and stamps all living registered entities into `world.entityMask` & `world.entityColor`.
   * Returns the total count of splashed Layer-1 fluid/powder cells.
   */
  public stampAllEntities(world: SandWorld): number {
    this.worldRef = world;
    world.clearEntityLayer();
    let totalSplashes = 0;

    for (const entity of this.entities.values()) {
      if (!entity.alive) continue;
      const res = stampEntityPixelMask(world, {
        entityId: entity.id,
        logicalX: entity.x,
        y: entity.y,
        vx: entity.vx,
        vy: entity.vy,
        bodyMaterial: entity.bodyMaterial,
        abgrColor: entity.abgrColor,
        width: entity.width,
        height: entity.height,
        rotationRad: entity.rotationRad,
        pixels: entity.customPixels,
      });
      entity.lastStampedCells = res.stampedCells;
      totalSplashes += res.splashCount;
    }

    return totalSplashes;
  }

  /**
   * Applies damage and status effects when a Layer-1 hazard or ballistic projectile reacts with
   * a pixel belonging to `targetEntityId` in Layer 2 (`entityMask`).
   * If the entity's HP reaches 0, automatically bakes its silhouette into Layer-1 falling sand.
   */
  public applyPixelHit(
    targetEntityId: number,
    damage: number,
    statusEffect: ReactionStatusEvent | null = null,
    mx = 0,
    my = 0,
    sourceMat: number = CellMat.Fire
  ): boolean {
    const entity = this.entities.get(targetEntityId);
    if (!entity || !entity.alive) return false;

    entity.hp = Math.max(0, entity.hp - Math.max(0, damage));
    if (statusEffect && !entity.statusEffects.includes(statusEffect)) {
      entity.statusEffects.push(statusEffect);
    }

    this.recentHits.push({
      entityId: targetEntityId,
      damage,
      statusEffect,
      mx,
      my,
      sourceMat,
      tick: this.worldRef?.totalTicks ?? 0,
    });
    if (this.recentHits.length > 64) {
      this.recentHits.shift();
    }

    if (entity.hp <= 0) {
      entity.alive = false;
      if (this.worldRef && !entity.bakedToSand) {
        this.bakeEntityToWorldSand(this.worldRef, entity.id);
      }
    }
    return true;
  }

  /**
   * Corpse Dissolution (`bakeEntityToWorldSand`):
   * When an entity dies (or when a Noble Dragon's tail is severed), its sprite pixels are written
   * directly into Layer 1 (`world.material`, `world.color`, `world.vx`, `world.vy`) as physical
   * falling sand (`CinderAsh`, `Bone`, `MoltenSlag`, `RoastLamb`, etc.) so the corpse crumbles,
   * splashes into lava, or burns on the arena floor.
   */
  public bakeEntityToWorldSand(
    world: SandWorld,
    entityId: number,
    customCells?: Array<{
      logicalX: number;
      y: number;
      mat?: number;
      abgrColor?: number;
      vx?: number;
      vy?: number;
    }>
  ): number {
    const entity = this.entities.get(entityId);
    const defaultCorpseMat = entity?.corpseMaterial ?? CellMat.CinderAsh;
    const baseVx = entity?.vx ?? 0;
    const baseVy = entity?.vy ?? 0;

    // Determine the pixel coordinates to bake into Layer 1
    const cellsToBake: Array<{
      logicalX: number;
      y: number;
      mat: number;
      abgrColor?: number;
      vx: number;
      vy: number;
    }> = [];

    if (customCells && customCells.length > 0) {
      for (let i = 0; i < customCells.length; i++) {
        const c = customCells[i];
        cellsToBake.push({
          logicalX: c.logicalX,
          y: c.y,
          mat: c.mat ?? defaultCorpseMat,
          abgrColor: c.abgrColor,
          vx: c.vx ?? baseVx + (world.nextRandFloat() - 0.5) * 2.0,
          vy: c.vy ?? baseVy - world.nextRandFloat() * 1.5,
        });
      }
    } else if (entity) {
      if (entity.lastStampedCells.length > 0) {
        for (let i = 0; i < entity.lastStampedCells.length; i++) {
          const c = entity.lastStampedCells[i];
          cellsToBake.push({
            logicalX: c.logicalX,
            y: c.y,
            mat: defaultCorpseMat,
            abgrColor: pickMaterialAbgrColor(defaultCorpseMat, i),
            vx: baseVx + (world.nextRandFloat() - 0.5) * 2.0,
            vy: baseVy - world.nextRandFloat() * 1.5,
          });
        }
      } else {
        const halfW = Math.floor(entity.width / 2);
        const halfH = Math.floor(entity.height / 2);
        for (let dy = -halfH; dy < entity.height - halfH; dy++) {
          for (let dx = -halfW; dx < entity.width - halfW; dx++) {
            cellsToBake.push({
              logicalX: Math.floor(entity.x) + dx,
              y: Math.floor(entity.y) + dy,
              mat: defaultCorpseMat,
              vx: baseVx + (world.nextRandFloat() - 0.5) * 2.0,
              vy: baseVy - world.nextRandFloat() * 1.5,
            });
          }
        }
      }
      entity.bakedToSand = true;
    }

    let bakedCount = 0;
    for (let i = 0; i < cellsToBake.length; i++) {
      const cell = cellsToBake[i];
      if (cell.y < 0 || cell.y >= world.memHeight) continue;
      const mx = world.getMemoryX(cell.logicalX);
      const idx = Math.floor(cell.y) * world.memWidth + mx;

      // Clear any Layer-2 mask belonging to this dead entity
      if ((world.entityMask[idx] >>> 8) === entityId) {
        world.entityMask[idx] = 0;
        world.entityColor[idx] = 0;
      }

      world.setCell(
        cell.logicalX,
        cell.y,
        cell.mat,
        entity?.ownerFaction ?? 0,
        undefined,
        cell.abgrColor,
        cell.vx,
        cell.vy
      );
      bakedCount++;
    }

    return bakedCount;
  }
}
