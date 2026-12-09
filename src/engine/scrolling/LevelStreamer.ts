/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon-Joust V2 Engine — Zero-Copy Ring-Buffer Side-Scrolling Level Streamer
 *
 * Implements the 36-pixel off-screen staging buffer (`logicalX = 300..335`) for
 * one-way side-scrolling gauntlets (Flappy Bird Egg-Escape / cavern runs).
 * - Advancing `world.cameraX = (world.cameraX + 1) % 336` scrolls the entire 57,120-cell
 *   world in O(1) with zero TypedArray copies.
 * - As columns recycle off the left edge (`logicalX = 0`) into the right staging zone
 *   (`logicalX = 300..335`), `LevelStreamer` clears the recycled column and proceduralizes
 *   cavern ceilings, basalt floors, Flappy pipe obstacles, lava troughs, and collectible caches.
 */

import { CellMat } from '../../simulation/WorkbookSandMatrix';
import { SandWorld } from '../core/SandWorld';

export interface StreamerConfig {
  pipeIntervalCols: number;
  pipeWidthCols: number;
  pipeGapHeightPx: number;
  ceilingBaseThickness: number;
  floorBaseThickness: number;
  biomeWallMaterial: number;
  pipeMaterial: number;
  hazardFloorMaterial: number;
}

export const DEFAULT_STREAMER_CONFIG: StreamerConfig = {
  pipeIntervalCols: 28,
  pipeWidthCols: 6,
  pipeGapHeightPx: 54,
  ceilingBaseThickness: 10,
  floorBaseThickness: 14,
  biomeWallMaterial: CellMat.Basalt,
  pipeMaterial: CellMat.Obsidian,
  hazardFloorMaterial: CellMat.Lava,
};

export interface StreamedColumnReport {
  worldColumnIndex: number;
  logicalX: number;
  memoryX: number;
  isPipeColumn: boolean;
  gapCenterY: number;
  cellsWritten: number;
}

export class LevelStreamer {
  public totalScrolledColumns = 0;
  public config: StreamerConfig;
  private activePipeGapY = 82;

  constructor(config: Partial<StreamerConfig> = {}) {
    this.config = { ...DEFAULT_STREAMER_CONFIG, ...config };
  }

  /**
   * Switches `world.scrollMode` to `'SIDE_SCROLL'` and prefills the entire 36-pixel
   * off-screen staging buffer (`logicalX = 300..335`) with cavern and pipe geometry.
   */
  public prefillStagingBuffer(world: SandWorld): StreamedColumnReport[] {
    world.scrollMode = 'SIDE_SCROLL';
    const reports: StreamedColumnReport[] = [];
    for (let lx = world.viewWidth; lx < world.memWidth; lx++) {
      reports.push(
        this.generateColumnAtLogicalX(world, lx, this.totalScrolledColumns + (lx - world.viewWidth))
      );
    }
    return reports;
  }

  /**
   * Advances `world.cameraX` by `deltaColumns` in O(1) without array copying and streams
   * new procedural terrain into the recycled column(s) at the far right of the 36px staging zone
   * (`logicalX = 335`).
   */
  public advanceCameraAndStream(
    world: SandWorld,
    deltaColumns = 1
  ): StreamedColumnReport[] {
    world.scrollMode = 'SIDE_SCROLL';
    const reports: StreamedColumnReport[] = [];
    const steps = Math.max(1, Math.floor(deltaColumns));

    for (let s = 0; s < steps; s++) {
      world.cameraX = (world.cameraX + 1) % world.memWidth;
      this.totalScrolledColumns++;
      const stagingLogicalX = world.memWidth - 1; // 335
      const report = this.generateColumnAtLogicalX(
        world,
        stagingLogicalX,
        this.totalScrolledColumns + (world.memWidth - world.viewWidth)
      );
      reports.push(report);
    }

    return reports;
  }

  /**
   * Clears and populates a single logical column `logicalX` (typically inside `300..335`)
   * using deterministic sine/LCG variation keyed by `worldColumnIndex`.
   */
  public generateColumnAtLogicalX(
    world: SandWorld,
    logicalX: number,
    worldColumnIndex: number
  ): StreamedColumnReport {
    const mx = world.getMemoryX(logicalX);

    // 1. Clear recycled column completely in Layer 1 and Layer 2
    for (let y = 0; y < world.memHeight; y++) {
      const idx = y * world.memWidth + mx;
      world.material[idx] = CellMat.Empty;
      world.color[idx] = 0;
      world.vx[idx] = 0;
      world.vy[idx] = 0;
      world.life[idx] = 0;
      world.flags[idx] = 0;
      world.entityMask[idx] = 0;
      world.entityColor[idx] = 0;
    }

    let cellsWritten = 0;

    // 2. Procedural cavern ceiling and floor wave
    const waveA = Math.sin(worldColumnIndex * 0.09) * 4;
    const waveB = Math.cos(worldColumnIndex * 0.04) * 3;
    const ceilH = Math.max(
      4,
      Math.round(this.config.ceilingBaseThickness + waveA)
    );
    const floorH = Math.max(
      6,
      Math.round(this.config.floorBaseThickness + waveB)
    );

    for (let y = 0; y < ceilH; y++) {
      world.setCellByMemory(mx, y, this.config.biomeWallMaterial);
      cellsWritten++;
    }

    const floorStartY = world.memHeight - floorH;
    for (let y = floorStartY; y < world.memHeight; y++) {
      const mat =
        y === floorStartY && worldColumnIndex % 9 < 3
          ? this.config.hazardFloorMaterial
          : this.config.biomeWallMaterial;
      world.setCellByMemory(mx, y, mat);
      cellsWritten++;
    }

    // 3. Flappy Bird / Gauntlet Pipe Pillar Obstacles
    const phaseInInterval =
      ((worldColumnIndex % this.config.pipeIntervalCols) +
        this.config.pipeIntervalCols) %
      this.config.pipeIntervalCols;

    if (phaseInInterval === 0) {
      // Pick a deterministic gap center Y between 48 and 118
      const hash = ((worldColumnIndex * 1103515245 + 12345) >>> 16) & 0x7fff;
      this.activePipeGapY = 50 + (hash % 64);
    }

    const isPipeColumn = phaseInInterval < this.config.pipeWidthCols;
    const gapHalf = Math.floor(this.config.pipeGapHeightPx / 2);
    const gapTop = Math.max(ceilH + 6, this.activePipeGapY - gapHalf);
    const gapBottom = Math.min(floorStartY - 6, this.activePipeGapY + gapHalf);

    if (isPipeColumn) {
      for (let y = ceilH; y < gapTop; y++) {
        world.setCellByMemory(mx, y, this.config.pipeMaterial);
        cellsWritten++;
      }
      for (let y = gapBottom; y < floorStartY; y++) {
        world.setCellByMemory(mx, y, this.config.pipeMaterial);
        cellsWritten++;
      }
      // Collectible RoastLamb / InvulnMetal cache inside the pipe gap midpoint
      if (phaseInInterval === Math.floor(this.config.pipeWidthCols / 2)) {
        world.setCellByMemory(mx, this.activePipeGapY, CellMat.RoastLamb);
        cellsWritten++;
      }
    } else if (phaseInInterval === Math.floor(this.config.pipeIntervalCols / 2)) {
      // Mid-span floating basalt ledge for Grounded landing hot-swap
      const ledgeY = Math.min(floorStartY - 18, Math.max(ceilH + 24, 96));
      world.setCellByMemory(mx, ledgeY, CellMat.Basalt);
      world.setCellByMemory(mx, ledgeY + 1, CellMat.Basalt);
      cellsWritten += 2;
    }

    return {
      worldColumnIndex,
      logicalX,
      memoryX: mx,
      isPipeColumn,
      gapCenterY: this.activePipeGapY,
      cellsWritten,
    };
  }
}
