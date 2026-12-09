/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon-Joust V2 Engine — Cache-Friendly SoA Falling-Sand Cellular Automata World
 *
 * Implements:
 * - 336×170 Structure of Arrays (SoA) TypedArrays (~680 KB L2-cache resident)
 * - 300×170 visible viewport + 36px off-screen staging buffer for zero-copy side-scrolling
 * - Zero-copy toroidal ring-buffer coordinate mapping (`getIndex`) for `WRAP_ARENA` & `SIDE_SCROLL`
 * - Bitwise 16×16 chunk sleep manager (`21 × 11` chunks, `wakeCell`)
 * - Bottom-to-top rows with alternating horizontal scan parity (`tickClock`)
 * - 4 movement archetype solvers (`STATIC`, `POWDER`, `LIQUID`, `GAS_ENERGY`), density
 *   stratification swaps, ballistic velocity transport, and O(1) 64K `REACTION_LUT` execution
 *   against both Layer 1 (`material`) and Layer 2 (`entityMask`).
 */

import { CellMat, ReactionStatusEvent } from '../../simulation/WorkbookSandMatrix';
import {
  ElementType,
  MATERIAL_REGISTRY,
  MaterialDef,
  MoveArchetype,
  pickMaterialAbgrColor,
  shouldStratifySwap,
} from './MaterialRegistry';
import {
  REACTION_LUT,
  REACTION_RULE_TABLE,
  UNCHANGED_MAT,
} from './ReactionLUT';

export { ElementType, MoveArchetype };
export type { MaterialDef };

export type ScrollMode = 'WRAP_ARENA' | 'SIDE_SCROLL' | 'BOUNDED_DUEL';

export const CELL_FLAG_UPDATED = 1 << 0;
export const CELL_FLAG_INERT = 1 << 1;
export const CELL_FLAG_AURA_LOCKED = 1 << 2;
export const CELL_FLAG_SUSPENDED = 1 << 2;
export const CELL_FLAG_ELECTRIFIED = 1 << 3;
export const CELL_OWNER_SHIFT = 4;
export const CELL_OWNER_MASK = 0x3 << CELL_OWNER_SHIFT;

export interface EntityHitCallback {
  (
    targetEntityId: number,
    damage: number,
    statusEffect: ReactionStatusEvent | null,
    mx: number,
    my: number,
    sourceMat: number
  ): void;
}

export class SandWorld {
  public readonly viewWidth = 300;
  public readonly viewHeight = 170;
  public readonly memWidth = 336;
  public readonly memHeight = 170;
  public readonly totalCells = 336 * 170; // 57,120
  public readonly chunksX = 21; // 336 / 16
  public readonly chunksY = 11; // ceil(170 / 16)

  public scrollMode: ScrollMode = 'WRAP_ARENA';
  public cameraX = 0;
  public tickClock = 0;
  public totalTicks = 0;

  // Layer 1: World Cellular Automata SoA Buffers
  public readonly material: Uint8Array;
  public readonly color: Uint32Array;
  public readonly vx: Float32Array;
  public readonly vy: Float32Array;
  public readonly life: Uint8Array;
  public readonly flags: Uint8Array;

  // Layer 2: Living Entity & Projectile Silhouette Mask Buffers
  // entityMask[i] = (entityId << 8) | (bodyMaterial & 0xFF)
  public readonly entityMask: Uint16Array;
  public readonly entityColor: Uint32Array;

  // 16×16 Chunk Sleep Buffers (21 × 11 = 231 chunks)
  public readonly chunkActive: Uint8Array;
  public readonly chunkActiveNextTick: Uint8Array;

  private rngState: number;
  public onEntityPixelHit?: EntityHitCallback;
  public readonly materials: Array<MaterialDef> = MATERIAL_REGISTRY;

  constructor(seed = 1337, scrollMode: ScrollMode = 'WRAP_ARENA') {
    this.rngState = seed >>> 0 || 1337;
    this.scrollMode = scrollMode;

    this.material = new Uint8Array(this.totalCells);
    this.color = new Uint32Array(this.totalCells);
    this.vx = new Float32Array(this.totalCells);
    this.vy = new Float32Array(this.totalCells);
    this.life = new Uint8Array(this.totalCells);
    this.flags = new Uint8Array(this.totalCells);

    this.entityMask = new Uint16Array(this.totalCells);
    this.entityColor = new Uint32Array(this.totalCells);

    const numChunks = this.chunksX * this.chunksY;
    this.chunkActive = new Uint8Array(numChunks);
    this.chunkActiveNextTick = new Uint8Array(numChunks);
    this.chunkActive.fill(1);
    this.chunkActiveNextTick.fill(1);
  }

  /**
   * Fast deterministic xorshift32 PRNG returning a 32-bit unsigned integer.
   */
  public nextRandU32(): number {
    let x = this.rngState;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x >>> 0 || 1;
    return this.rngState;
  }

  public nextRandFloat(): number {
    return (this.nextRandU32() & 0xffff) / 0x10000;
  }

  /**
   * Converts a logical X coordinate (0..activeWrapWidth-1) and Y (0..169)
   * into a flat memory index inside the 336x170 ring buffer.
   */
  public getIndex(logicalX: number, y: number): number {
    if (y < 0 || y >= this.memHeight) return -1;
    if (this.scrollMode === 'BOUNDED_DUEL') {
      if (logicalX < 0 || logicalX >= this.viewWidth) return -1;
      return Math.floor(y) * this.memWidth + Math.floor(logicalX);
    }
    const wrapSpan = this.scrollMode === 'WRAP_ARENA' ? this.viewWidth : this.memWidth;
    const wrappedX = (((Math.floor(logicalX) + this.cameraX) % wrapSpan) + wrapSpan) % wrapSpan;
    return Math.floor(y) * this.memWidth + wrappedX;
  }

  /**
   * Converts a logical X coordinate into the physical memory column `mx` (`0..335`).
   */
  public getMemoryX(logicalX: number): number {
    if (this.scrollMode === 'BOUNDED_DUEL') {
      return Math.max(0, Math.min(this.viewWidth - 1, Math.floor(logicalX)));
    }
    const wrapSpan = this.scrollMode === 'WRAP_ARENA' ? this.viewWidth : this.memWidth;
    return (((Math.floor(logicalX) + this.cameraX) % wrapSpan) + wrapSpan) % wrapSpan;
  }

  /**
   * Advances the side-scrolling camera by 1 pixel column (`SIDE_SCROLL` mode)
   * by clearing the outgoing column at `(cameraX + 335) % 336` and incrementing `cameraX`.
   */
  public advanceSideScrollCamera(): void {
    const recycledMemCol = (this.cameraX + 335) % this.memWidth;
    for (let y = 0; y < this.memHeight; y++) {
      const idx = y * this.memWidth + recycledMemCol;
      this.material[idx] = 0;
      this.color[idx] = 0;
      this.vx[idx] = 0;
      this.vy[idx] = 0;
      this.life[idx] = 0;
      this.flags[idx] = 0;
    }
    this.cameraX = (this.cameraX + 1) % this.memWidth;
  }

  /**
   * Wakes the 16×16 chunk containing memory coordinate `(mx, my)` and any adjacent
   * neighbor chunk if `(mx, my)` sits on a 16-pixel chunk boundary.
   */
  public wakeCell(mx: number, my: number): void {
    if (my < 0 || my >= this.memHeight || mx < 0 || mx >= this.memWidth) return;
    const cx = mx >> 4;
    const cy = my >> 4;
    this.chunkActiveNextTick[cy * this.chunksX + cx] = 1;
    this.chunkActive[cy * this.chunksX + cx] = 1;
    if ((mx & 15) === 0 && cx > 0) this.chunkActiveNextTick[cy * this.chunksX + (cx - 1)] = 1;
    if ((mx & 15) === 15 && cx < 20) this.chunkActiveNextTick[cy * this.chunksX + (cx + 1)] = 1;
    if ((my & 15) === 0 && cy > 0) this.chunkActiveNextTick[(cy - 1) * this.chunksX + cx] = 1;
    if ((my & 15) === 15 && cy < 10) this.chunkActiveNextTick[(cy + 1) * this.chunksX + cx] = 1;
  }

  public wakeAllChunks(): void {
    this.chunkActive.fill(1);
    this.chunkActiveNextTick.fill(1);
  }

  /**
   * Clears Layer 2 living entity masks at the start of a frame.
   */
  public clearEntityLayer(): void {
    this.entityMask.fill(0);
    this.entityColor.fill(0);
  }

  /**
   * Clears the entire Layer 1 & Layer 2 world.
   */
  public clearAll(): void {
    this.material.fill(0);
    this.color.fill(0);
    this.vx.fill(0);
    this.vy.fill(0);
    this.life.fill(0);
    this.flags.fill(0);
    this.clearEntityLayer();
    this.wakeAllChunks();
  }

  /**
   * Reads the Layer 1 material at logical coordinate `(logicalX, y)`.
   */
  public getCell(logicalX: number, y: number): number {
    const idx = this.getIndex(logicalX, y);
    return idx >= 0 ? this.material[idx] : CellMat.Basalt;
  }

  /**
   * Writes a Layer 1 cell at logical coordinate `(logicalX, y)` and wakes its 16×16 chunk.
   */
  public setCell(
    logicalX: number,
    y: number,
    matId: number,
    owner = 0,
    customLife?: number,
    customAbgrColor?: number,
    initVx = 0,
    initVy = 0
  ): void {
    if (y < 0 || y >= this.memHeight) return;
    const mx = this.getMemoryX(logicalX);
    const idx = Math.floor(y) * this.memWidth + mx;
    const m = matId & 0xff;
    this.material[idx] = m;
    if (m === CellMat.Empty) {
      this.color[idx] = 0;
      this.vx[idx] = 0;
      this.vy[idx] = 0;
      this.life[idx] = 0;
      this.flags[idx] = 0;
    } else {
      const def = MATERIAL_REGISTRY[m];
      this.color[idx] =
        customAbgrColor !== undefined
          ? customAbgrColor >>> 0
          : pickMaterialAbgrColor(m, idx + this.totalTicks);
      this.vx[idx] = initVx;
      this.vy[idx] = initVy;
      this.life[idx] = customLife !== undefined ? customLife & 0xff : def.defaultLife;
      this.flags[idx] = ((owner & 0x3) << CELL_OWNER_SHIFT) | (this.tickClock & 1);
    }
    this.wakeCell(mx, Math.floor(y));
  }

  /**
   * Writes directly by raw memory coordinates `(mx, my)`.
   */
  public setCellByMemory(
    mx: number,
    my: number,
    matId: number,
    abgrColor?: number,
    initVx = 0,
    initVy = 0,
    owner = 0
  ): void {
    if (my < 0 || my >= this.memHeight || mx < 0 || mx >= this.memWidth) return;
    const idx = my * this.memWidth + mx;
    const m = matId & 0xff;
    this.material[idx] = m;
    if (m === CellMat.Empty) {
      this.color[idx] = 0;
      this.vx[idx] = 0;
      this.vy[idx] = 0;
      this.life[idx] = 0;
      this.flags[idx] = 0;
    } else {
      const def = MATERIAL_REGISTRY[m];
      this.color[idx] =
        abgrColor !== undefined ? abgrColor >>> 0 : pickMaterialAbgrColor(m, idx + this.totalTicks);
      this.vx[idx] = initVx;
      this.vy[idx] = initVy;
      this.life[idx] = def.defaultLife;
      this.flags[idx] = ((owner & 0x3) << CELL_OWNER_SHIFT) | (this.tickClock & 1);
    }
    this.wakeCell(mx, my);
  }

  /**
   * Spawns a Layer 1 cell at `(logicalX, y)` with initial velocity `(initVx, initVy)`.
   */
  public spawnCell(
    logicalX: number,
    y: number,
    matId: number,
    initVx = 0,
    initVy = 0,
    customLife?: number
  ): void {
    this.setCell(logicalX, y, matId, 0, customLife, undefined, initVx, initVy);
  }

  /**
   * Swaps two Layer 1 cells at memory indices `idxA` and `idxB` and wakes both coordinates.
   * Supports both 2-argument `(idxA, idxB)` and 6-argument `(idxA, mxA, myA, idxB, mxB, myB)` calls.
   */
  public swapCells(
    idxA: number,
    mxAOrIdxB: number,
    myA?: number,
    idxB?: number,
    mxB?: number,
    myB?: number
  ): void {
    let realIdxB: number;
    let realMxA: number;
    let realMyA: number;
    let realMxB: number;
    let realMyB: number;

    if (idxB === undefined) {
      realIdxB = mxAOrIdxB;
      realMxA = idxA % this.memWidth;
      realMyA = Math.floor(idxA / this.memWidth);
      realMxB = realIdxB % this.memWidth;
      realMyB = Math.floor(realIdxB / this.memWidth);
    } else {
      realIdxB = idxB;
      realMxA = mxAOrIdxB;
      realMyA = myA!;
      realMxB = mxB!;
      realMyB = myB!;
    }

    const tmpMat = this.material[idxA];
    const tmpCol = this.color[idxA];
    const tmpVx = this.vx[idxA];
    const tmpVy = this.vy[idxA];
    const tmpLife = this.life[idxA];
    const tmpFlags = this.flags[idxA];

    this.material[idxA] = this.material[realIdxB];
    this.color[idxA] = this.color[realIdxB];
    this.vx[idxA] = this.vx[realIdxB];
    this.vy[idxA] = this.vy[realIdxB];
    this.life[idxA] = this.life[realIdxB];
    this.flags[idxA] = (this.flags[realIdxB] & ~CELL_FLAG_INERT) | (this.tickClock & 1);

    this.material[realIdxB] = tmpMat;
    this.color[realIdxB] = tmpCol;
    this.vx[realIdxB] = tmpVx;
    this.vy[realIdxB] = tmpVy;
    this.life[realIdxB] = tmpLife;
    this.flags[realIdxB] = (tmpFlags & ~CELL_FLAG_INERT) | (this.tickClock & 1);

    this.wakeCell(realMxA, realMyA);
    this.wakeCell(realMxB, realMyB);
  }

  /**
   * Wraps a memory X coordinate horizontally within the active span (`300` in WRAP_ARENA / BOUNDED_DUEL, `336` in SIDE_SCROLL).
   */
  public wrapMemoryX(mx: number): number {
    if (this.scrollMode === 'BOUNDED_DUEL') {
      return Math.max(0, Math.min(this.viewWidth - 1, mx));
    }
    const span = this.scrollMode === 'WRAP_ARENA' ? this.viewWidth : this.memWidth;
    if (mx < 0) return (mx % span) + span;
    if (mx >= span) return mx % span;
    return mx;
  }

  /**
   * Executes an explosive radial burst at memory coordinate `(centerMx, centerMy)`
   * when an alchemical detonation reaction triggers.
   */
  public applyRadialVelocityBurst(
    centerMx: number,
    centerMy: number,
    radius: number,
    burstSpeed: number,
    fillMat: number
  ): void {
    const r = Math.min(10, Math.max(1, radius));
    const rSq = r * r;
    for (let dy = -r; dy <= r; dy++) {
      const ny = centerMy + dy;
      if (ny < 0 || ny >= this.memHeight) continue;
      for (let dx = -r; dx <= r; dx++) {
        const dSq = dx * dx + dy * dy;
        if (dSq > rSq) continue;
        const nx = this.wrapMemoryX(centerMx + dx);
        const nIdx = ny * this.memWidth + nx;
        const existingMat = this.material[nIdx];
        const def = MATERIAL_REGISTRY[existingMat];
        if (def.archetype === MoveArchetype.STATIC && existingMat !== CellMat.CrackedBasalt) {
          continue;
        }
        const dist = Math.max(0.5, Math.sqrt(dSq));
        const outVx = (dx / dist) * burstSpeed;
        const outVy = (dy / dist) * burstSpeed - 1.2;
        if (existingMat === CellMat.Empty && fillMat !== CellMat.Empty && fillMat !== UNCHANGED_MAT) {
          this.setCellByMemory(nx, ny, fillMat, undefined, outVx, outVy);
        } else if (existingMat !== CellMat.Empty) {
          this.vx[nIdx] += outVx;
          this.vy[nIdx] += outVy;
          this.flags[nIdx] &= ~CELL_FLAG_INERT;
          this.wakeCell(nx, ny);
        }
      }
    }
  }

  /**
   * Inspects the 4 cardinal neighbors of `(mx, my)` and executes O(1) `REACTION_LUT`
   * transmutations against Layer 1 (`material`) AND Layer 2 (`entityMask`).
   * Returns `true` if `self` was consumed or transformed.
   */
  private processCellReactions(idx: number, mx: number, my: number, matA: number): boolean {
    const offsets: [number, number][] = [
      [0, 1],
      [0, -1],
      [-1, 0],
      [1, 0],
    ];

    for (let i = 0; i < 4; i++) {
      const nx = this.wrapMemoryX(mx + offsets[i][0]);
      const ny = my + offsets[i][1];
      if (ny < 0 || ny >= this.memHeight) continue;
      const nIdx = ny * this.memWidth + nx;

      // 1. Check Layer 2 (`entityMask`) first for two-way alchemical coupling!
      const maskVal = this.entityMask[nIdx];
      if (maskVal !== 0) {
        const targetEntityId = maskVal >>> 8;
        const targetBodyMat = maskVal & 0xff;
        const ruleId = REACTION_LUT[(matA << 8) | targetBodyMat];
        if (ruleId > 0) {
          const rule = REACTION_RULE_TABLE[ruleId];
          if (
            rule.probability >= 255 ||
            (this.nextRandU32() & 0xff) < rule.probability
          ) {
            if (rule.selfBecomes !== UNCHANGED_MAT) {
              this.setCellByMemory(mx, my, rule.selfBecomes);
            }
            if (this.onEntityPixelHit && rule.entityDamage > 0) {
              this.onEntityPixelHit(
                targetEntityId,
                rule.entityDamage,
                rule.statusEffect,
                nx,
                ny,
                matA
              );
            }
            this.wakeCell(mx, my);
            this.wakeCell(nx, ny);
            return rule.selfBecomes !== matA;
          }
        }
      }

      // 2. Check Layer 1 (`material`) neighbor via flat 64K `REACTION_LUT`
      const matB = this.material[nIdx];
      if (matB === CellMat.Empty || matB === matA) continue;

      const ruleId = REACTION_LUT[(matA << 8) | matB];
      if (ruleId > 0) {
        const rule = REACTION_RULE_TABLE[ruleId];
        if (
          rule.probability >= 255 ||
          (this.nextRandU32() & 0xff) < rule.probability
        ) {
          if (rule.selfBecomes !== UNCHANGED_MAT) {
            this.setCellByMemory(mx, my, rule.selfBecomes);
          }
          if (rule.neighborBecomes !== UNCHANGED_MAT) {
            this.setCellByMemory(nx, ny, rule.neighborBecomes);
          }
          if (rule.explosionRadius > 0 && rule.spawnVelocityBurst > 0) {
            this.applyRadialVelocityBurst(
              nx,
              ny,
              rule.explosionRadius,
              rule.spawnVelocityBurst,
              rule.selfBecomes !== UNCHANGED_MAT ? rule.selfBecomes : matA
            );
          }
          this.wakeCell(mx, my);
          this.wakeCell(nx, ny);
          return true;
        }
      }

      // 3. Conductive ArcLightning propagation through Water / Metal / Slag
      if (matA === CellMat.Lightning && MATERIAL_REGISTRY[matB].isConductive) {
        this.flags[nIdx] |= CELL_FLAG_ELECTRIFIED;
        this.wakeCell(nx, ny);
      }
    }
    return false;
  }

  /**
   * Advances the cellular automata simulation by one 60Hz tick:
   * - Updates rows bottom-to-top (`y = 169` down to `0`)
   * - Alternates horizontal scan parity (`tickClock`)
   * - Skips sleeping `16×16` chunks
   */
  public step(): void {
    this.totalTicks++;
    this.tickClock = (this.tickClock + 1) & 1;
    const clockBit = this.tickClock;

    // Roll `chunkActiveNextTick` into `chunkActive` and clear `chunkActiveNextTick`
    this.chunkActive.set(this.chunkActiveNextTick);
    this.chunkActiveNextTick.fill(0);

    const activeSpanX = this.scrollMode === 'WRAP_ARENA' ? this.viewWidth : this.memWidth;
    const maxChunkX = Math.ceil(activeSpanX / 16);

    for (let cy = this.chunksY - 1; cy >= 0; cy--) {
      const yStart = Math.min(this.memHeight - 1, (cy << 4) + 15);
      const yEnd = cy << 4;

      for (let cxIdx = 0; cxIdx < maxChunkX; cxIdx++) {
        const cx = clockBit === 0 ? cxIdx : maxChunkX - 1 - cxIdx;
        if (this.chunkActive[cy * this.chunksX + cx] === 0) {
          continue;
        }

        const xMin = cx << 4;
        const xMax = Math.min(activeSpanX - 1, xMin + 15);

        for (let my = yStart; my >= yEnd; my--) {
          const rowOffset = my * this.memWidth;

          for (let stepX = xMin; stepX <= xMax; stepX++) {
            const mx = clockBit === 0 ? stepX : xMax - (stepX - xMin);
            const idx = rowOffset + mx;
            const mat = this.material[idx];
            if (mat === CellMat.Empty) continue;

            const cellFlags = this.flags[idx];
            if ((cellFlags & CELL_FLAG_UPDATED) === clockBit) {
              continue;
            }
            this.flags[idx] = (cellFlags & ~CELL_FLAG_UPDATED) | clockBit;

            const def = MATERIAL_REGISTRY[mat];

            // 1. Lifetime decay for temporary gases/flames/sparks
            if (def.defaultLife > 0 && def.archetype === MoveArchetype.GAS_ENERGY) {
              const rem = this.life[idx];
              if (rem <= 1) {
                this.setCellByMemory(mx, my, CellMat.Empty);
                continue;
              }
              this.life[idx] = rem - 1;
              this.wakeCell(mx, my);
            }

            // 2. O(1) 64K ReactionLUT neighbor & Layer-2 entityMask check
            if (this.processCellReactions(idx, mx, my, mat)) {
              continue;
            }

            if (def.archetype === MoveArchetype.STATIC) {
              continue;
            }

            // 2b. Elf Surface-Tension / Lightfoot Aura Lock (`auraLocked` bit 2 = 4):
            // Holds particle suspended underfoot for 1 tick and clears the lock bit for next frame.
            if ((cellFlags & CELL_FLAG_AURA_LOCKED) !== 0) {
              this.vy[idx] = 0;
              this.flags[idx] &= ~CELL_FLAG_AURA_LOCKED;
              this.wakeCell(mx, my);
              continue;
            }

            // 3. Ballistic velocity transport (when splashed by an entity or explosion)
            const cvx = this.vx[idx];
            const cvy = this.vy[idx];
            if (Math.abs(cvx) >= 0.5 || Math.abs(cvy) >= 0.5) {
              const targetMx = this.wrapMemoryX(mx + Math.round(cvx));
              const targetMy = Math.max(0, Math.min(this.memHeight - 1, my + Math.round(cvy)));
              const targetIdx = targetMy * this.memWidth + targetMx;
              this.vx[idx] *= 0.72;
              this.vy[idx] = cvy * 0.72 + (def.density > 0 ? 0.25 : -0.15);
              if (
                (targetMx !== mx || targetMy !== my) &&
                this.material[targetIdx] === CellMat.Empty &&
                this.entityMask[targetIdx] === 0
              ) {
                this.swapCells(idx, mx, my, targetIdx, targetMx, targetMy);
                continue;
              }
              this.wakeCell(mx, my);
            }

            // 4. Archetype movement solvers
            if (def.archetype === MoveArchetype.POWDER) {
              this.stepPowderCell(idx, mx, my, mat, def.inertialResistance);
            } else if (def.archetype === MoveArchetype.LIQUID) {
              this.stepLiquidCell(idx, mx, my, mat, def.dispersion);
            } else if (def.archetype === MoveArchetype.GAS_ENERGY) {
              this.stepGasCell(idx, mx, my, mat, def.dispersion);
            }
          }
        }
      }
    }
  }

  private stepPowderCell(
    idx: number,
    mx: number,
    my: number,
    mat: number,
    inertialResistance: number
  ): void {
    if (my >= this.memHeight - 1) return;
    const belowY = my + 1;
    const belowIdx = belowY * this.memWidth + mx;
    const belowMat = this.material[belowIdx];

    if (
      (belowMat === CellMat.Empty && this.entityMask[belowIdx] === 0) ||
      shouldStratifySwap(mat, belowMat)
    ) {
      this.swapCells(idx, mx, my, belowIdx, mx, belowY);
      return;
    }

    // Inert resistance check before diagonal slide
    if (
      (this.flags[idx] & CELL_FLAG_INERT) !== 0 &&
      inertialResistance > 0 &&
      this.nextRandFloat() < inertialResistance
    ) {
      return;
    }

    const dir1 = (this.nextRandU32() & 1) === 0 ? -1 : 1;
    const dir2 = -dir1;
    for (const dx of [dir1, dir2]) {
      const nx = this.wrapMemoryX(mx + dx);
      const diagIdx = belowY * this.memWidth + nx;
      const diagMat = this.material[diagIdx];
      if (
        (diagMat === CellMat.Empty && this.entityMask[diagIdx] === 0) ||
        shouldStratifySwap(mat, diagMat)
      ) {
        this.swapCells(idx, mx, my, diagIdx, nx, belowY);
        return;
      }
    }

    // Settled into inert pile
    this.flags[idx] |= CELL_FLAG_INERT;
  }

  private stepLiquidCell(
    idx: number,
    mx: number,
    my: number,
    mat: number,
    dispersion: number
  ): void {
    if (my < this.memHeight - 1) {
      const belowY = my + 1;
      const belowIdx = belowY * this.memWidth + mx;
      const belowMat = this.material[belowIdx];
      if (
        (belowMat === CellMat.Empty && this.entityMask[belowIdx] === 0) ||
        shouldStratifySwap(mat, belowMat)
      ) {
        this.swapCells(idx, mx, my, belowIdx, mx, belowY);
        return;
      }

      const dir1 = (this.nextRandU32() & 1) === 0 ? -1 : 1;
      for (const dx of [dir1, -dir1]) {
        const nx = this.wrapMemoryX(mx + dx);
        const diagIdx = belowY * this.memWidth + nx;
        const diagMat = this.material[diagIdx];
        if (
          (diagMat === CellMat.Empty && this.entityMask[diagIdx] === 0) ||
          shouldStratifySwap(mat, diagMat)
        ) {
          this.swapCells(idx, mx, my, diagIdx, nx, belowY);
          return;
        }
      }
    }

    // Horizontal dispersion step (1..dispersion)
    const dir = (this.nextRandU32() & 1) === 0 ? -1 : 1;
    for (const sign of [dir, -dir]) {
      let bestNx = -1;
      let bestIdx = -1;
      for (let step = 1; step <= dispersion; step++) {
        const nx = this.wrapMemoryX(mx + sign * step);
        const sIdx = my * this.memWidth + nx;
        const sMat = this.material[sIdx];
        if (sMat === CellMat.Empty && this.entityMask[sIdx] === 0) {
          bestNx = nx;
          bestIdx = sIdx;
        } else if (shouldStratifySwap(mat, sMat)) {
          bestNx = nx;
          bestIdx = sIdx;
          break;
        } else {
          break;
        }
      }
      if (bestIdx >= 0) {
        this.swapCells(idx, mx, my, bestIdx, bestNx, my);
        return;
      }
    }
  }

  private stepGasCell(
    idx: number,
    mx: number,
    my: number,
    mat: number,
    dispersion: number
  ): void {
    if (my > 0) {
      const aboveY = my - 1;
      const dx = ((this.nextRandU32() % 3) - 1) * Math.min(1, dispersion);
      const nx = this.wrapMemoryX(mx + dx);
      const aboveIdx = aboveY * this.memWidth + nx;
      const aboveMat = this.material[aboveIdx];
      if (
        (aboveMat === CellMat.Empty && this.entityMask[aboveIdx] === 0) ||
        shouldStratifySwap(aboveMat, mat)
      ) {
        this.swapCells(idx, mx, my, aboveIdx, nx, aboveY);
        return;
      }
    }

    // Lateral drift
    const dir = (this.nextRandU32() & 1) === 0 ? -1 : 1;
    const nx = this.wrapMemoryX(mx + dir);
    const sideIdx = my * this.memWidth + nx;
    if (this.material[sideIdx] === CellMat.Empty && this.entityMask[sideIdx] === 0) {
      this.swapCells(idx, mx, my, sideIdx, nx, my);
    }
  }
}
