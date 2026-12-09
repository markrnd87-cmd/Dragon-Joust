/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon-Joust V2 Engine — Dismounted POI Mode 1: Royal Duel Coliseum (1v1 On-Foot Arena)
 *
 * Implements:
 * - Bounded 300×170 Royal Duel Coliseum (`scrollMode = 'BOUNDED_DUEL'`) with carved basalt
 *   tiers and overhead Elemental Sand Chutes that feed both duelists' native elements into
 *   the arena so their Always-On Racial Sand Auras have live ammunition.
 * - Standby dragon perching outside the coliseum ring (`mountState = 'AI_STANDBY_CANOPY'`).
 * - Royal Duel Victory Reward Track:
 *   1. Feudal Rank Promotion (`KNIGHT -> BARON -> DUKE -> MONARCH`)
 *   2. Dual-Element Bloodline Absorption (`rpg.attunedElementsMask |= rival.rpg.nativeElement`)
 *   3. Wagered Mount Claim (converts defeated rival's waiting dragon to victor's faction)
 */

import { CellMat } from '../../simulation/WorkbookSandMatrix';
import { ElementType, SandWorld } from '../core/SandWorld';
import {
  FeudalRank,
  getAuraRadiusForRank,
  getForceMultForRank,
} from '../entities/RoyalMatrixAndAuras';
import {
  DragonEntity,
  RiderAndMountController,
  RiderEntity,
  RiderInput,
} from '../kinematics/KinematicsAndMounting';

export interface RoyalDuelVictoryReward {
  previousRank: FeudalRank;
  newRank: FeudalRank;
  newAuraRadiusPx: number;
  newForceMult: number;
  absorbedElement: ElementType;
  newAttunedElementsMask: number;
  claimedDragonId: number | null;
}

/**
 * Maps an `ElementType` bitflag to the primary falling-sand material poured by coliseum chutes.
 */
export function getChuteMaterialForElement(element: ElementType): CellMat {
  if ((element & ElementType.FIRE) !== 0) return CellMat.CinderAsh;
  if ((element & ElementType.ICE) !== 0) return CellMat.Frost;
  if ((element & ElementType.VENOM) !== 0) return CellMat.VenomAcid;
  if ((element & ElementType.STORM) !== 0) return CellMat.Lightning;
  if ((element & ElementType.SHADOW) !== 0) return CellMat.DarkShadow;
  if ((element & ElementType.ARCANE) !== 0) return CellMat.ArcaneAether;
  return CellMat.CinderAsh;
}

/**
 * Resolves the 3 RPG rewards granted when `winnerRider` defeats `defeatedRival` in a Royal Duel POI:
 * 1. Feudal Rank Promotion (`KNIGHT -> BARON -> DUKE -> MONARCH`)
 * 2. Dual-Element Bloodline Absorption (`attunedElementsMask |= rival.rpg.nativeElement`)
 * 3. Wagered Mount Claim (converts defeated rival's standby dragon)
 */
export function resolveRoyalDuelVictory(
  winnerRider: RiderEntity,
  defeatedRival: RiderEntity,
  allDragons: DragonEntity[] = []
): RoyalDuelVictoryReward {
  const previousRank = winnerRider.rpg.feudalRank;
  const newRank = Math.min(
    FeudalRank.MONARCH,
    previousRank + 1
  ) as FeudalRank;
  winnerRider.rpg.feudalRank = newRank;

  const absorbedElement = defeatedRival.rpg.nativeElement;
  winnerRider.rpg.attunedElementsMask |= absorbedElement;

  let claimedDragonId: number | null = null;
  if (defeatedRival.bondedDragonId !== null) {
    const rivalDragon = allDragons.find(
      (d) => d.id === defeatedRival.bondedDragonId
    );
    if (rivalDragon) {
      rivalDragon.teamId = winnerRider.teamId;
      rivalDragon.bondedOwnerRiderId = winnerRider.id;
      rivalDragon.currentRiderId = null;
      rivalDragon.mountState = 'AI_STANDBY_CANOPY';
      claimedDragonId = rivalDragon.id;
    }
  }

  return {
    previousRank,
    newRank,
    newAuraRadiusPx: getAuraRadiusForRank(newRank),
    newForceMult: getForceMultForRank(newRank),
    absorbedElement,
    newAttunedElementsMask: winnerRider.rpg.attunedElementsMask,
    claimedDragonId,
  };
}

export class RoyalDuelPOI {
  public readonly world: SandWorld;
  public readonly controller: RiderAndMountController;
  public readonly challenger: RiderEntity;
  public readonly rival: RiderEntity;
  public readonly dragons: DragonEntity[];
  public chuteSpawnIntervalTicks = 2;

  constructor(
    world: SandWorld,
    challenger: RiderEntity,
    rival: RiderEntity,
    dragons: DragonEntity[] = []
  ) {
    this.world = world;
    this.world.scrollMode = 'BOUNDED_DUEL';
    this.controller = new RiderAndMountController();
    this.challenger = challenger;
    this.rival = rival;
    this.dragons = dragons;

    this.setupColiseumArena();
  }

  /**
   * Builds the bounded 300×170 Royal Duel Coliseum floor, walls, elevated jousting dais,
   * and places both riders on foot while stationing their mounts in `'AI_STANDBY_CANOPY'`.
   */
  public setupColiseumArena(): void {
    this.world.clearAll();
    this.world.scrollMode = 'BOUNDED_DUEL';

    // 1. Solid Basalt Arena Floor (y = 148..169) and Left/Right Coliseum Walls (x = 0..5, x = 294..299)
    for (let y = 148; y < this.world.memHeight; y++) {
      for (let x = 0; x < this.world.viewWidth; x++) {
        this.world.setCell(x, y, CellMat.Basalt);
      }
    }
    for (let y = 20; y < 148; y++) {
      for (let x = 0; x < 6; x++) {
        this.world.setCell(x, y, CellMat.Basalt);
        this.world.setCell(this.world.viewWidth - 1 - x, y, CellMat.Basalt);
      }
    }

    // 2. Central Elevated Duelist Dais (x = 110..190, y = 118..122)
    for (let y = 118; y <= 122; y++) {
      for (let x = 110; x <= 190; x++) {
        this.world.setCell(x, y, CellMat.Basalt);
      }
    }

    // 3. Dismount both riders onto opposite sides of the coliseum floor
    this.challenger.mountedDragonId = null;
    this.challenger.x = 70;
    this.challenger.y = 142;
    this.challenger.vx = 0;
    this.challenger.vy = 0;
    this.challenger.facingDir = 1;
    this.challenger.isGrounded = true;
    this.challenger.hp = this.challenger.hp ?? 100;
    this.challenger.maxHp = this.challenger.maxHp ?? 100;

    this.rival.mountedDragonId = null;
    this.rival.x = 230;
    this.rival.y = 142;
    this.rival.vx = 0;
    this.rival.vy = 0;
    this.rival.facingDir = -1;
    this.rival.isGrounded = true;
    this.rival.hp = this.rival.hp ?? 100;
    this.rival.maxHp = this.rival.maxHp ?? 100;

    // 4. Park any bonded dragons in 'AI_STANDBY_CANOPY' above the coliseum
    for (const d of this.dragons) {
      d.currentRiderId = null;
      d.mountState = 'AI_STANDBY_CANOPY';
      d.y = 26;
    }
  }

  /**
   * Spawns elemental sand from the left and right overhead coliseum chutes so both
   * riders' Racial Sand Auras have continuous same-element particles to manipulate.
   */
  public stepElementalChutes(): number {
    if (this.world.totalTicks % this.chuteSpawnIntervalTicks !== 0) {
      return 0;
    }
    const leftMat = getChuteMaterialForElement(this.challenger.rpg.nativeElement);
    const rightMat = getChuteMaterialForElement(this.rival.rpg.nativeElement);
    let spawned = 0;

    for (const offset of [-2, 0, 2]) {
      const lx = 70 + offset;
      const rx = 230 + offset;
      if (this.world.getCell(lx, 36) === CellMat.Empty) {
        this.world.spawnCell(lx, 36, leftMat, 0, 1.2);
        spawned++;
      }
      if (this.world.getCell(rx, 36) === CellMat.Empty) {
        this.world.spawnCell(rx, 36, rightMat, 0, 1.2);
        spawned++;
      }
    }
    return spawned;
  }

  /**
   * Advances the 1v1 dismounted Royal Duel by 1 tick.
   */
  public stepDuel(
    challengerInput: RiderInput,
    rivalInput: RiderInput,
    dtSec = 1 / 60
  ): RoyalDuelVictoryReward | null {
    this.stepElementalChutes();
    const allRiders = [this.challenger, this.rival];

    this.controller.updateRiderAndMounts(
      this.world,
      this.challenger,
      allRiders,
      [],
      challengerInput,
      dtSec
    );
    this.controller.updateRiderAndMounts(
      this.world,
      this.rival,
      allRiders,
      [],
      rivalInput,
      dtSec
    );
    this.controller.updateAutonomousDragons(this.dragons, allRiders);
    this.world.step();

    if ((this.rival.hp ?? 100) <= 0) {
      return resolveRoyalDuelVictory(this.challenger, this.rival, this.dragons);
    }
    return null;
  }
}
