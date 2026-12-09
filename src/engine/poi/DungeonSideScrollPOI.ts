/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon-Joust V2 Engine — Dismounted POI Mode 2: Side-Scrolling Dungeon Gauntlets & Vault Rewards
 *
 * Implements:
 * - Zero-copy ring-buffer side-scrolling dungeon streamer (`scrollMode = 'SIDE_SCROLL'`)
 *   writing subterranean stalactites, elemental acid/lava moats, and crumbling sand bridges
 *   into the 36px off-screen staging zone (`logicalX = 300..335`).
 * - Mount-restricted dungeon exploration where the rider dismounts at the cavern gate
 *   while their dragon waits in `'AI_STANDBY_CANOPY'`.
 * - Dungeon Vault Reward Track:
 *   1. Primordial Relics (Self-Fueling Aura Engines passively emitting matching sand)
 *   2. Runed Weapons (Ballistic Sand-Casters firing Bresenham projectiles with elemental sand trails)
 *   3. Elder Dragon Eggs & Serpentine Ascension Tomes (`mountEvolutionTier = 3`)
 */

import { CellMat } from '../../simulation/WorkbookSandMatrix';
import { ElementType, SandWorld } from '../core/SandWorld';
import { ProjectileSystem, BallisticProjectile } from '../entities/ProjectileSystem';
import {
  PrimordialRelic,
  RPGProfile,
  RunedWeapon,
} from '../entities/RoyalMatrixAndAuras';
import { RiderEntity } from '../kinematics/KinematicsAndMounting';

export type DungeonVaultRewardKind =
  | 'PRIMORDIAL_RELIC'
  | 'RUNED_WEAPON'
  | 'SERPENTINE_ASCENSION_TOME';

export interface DungeonVaultRewardResult {
  kind: DungeonVaultRewardKind;
  relic?: PrimordialRelic;
  weapon?: RunedWeapon;
  newMountEvolutionTier?: 1 | 2 | 3;
}

export const PRIMORDIAL_RELIC_CATALOG: Record<number, PrimordialRelic> = {
  [ElementType.FIRE]: {
    id: 'RELIC-EMBER-CHALICE',
    name: 'Chalice of Eternal Embers',
    emittedMaterialId: CellMat.Fire,
    spawnRatePerTick: 2,
  },
  [ElementType.ICE]: {
    id: 'RELIC-FROSTHEART',
    name: 'Frostheart Reliquary',
    emittedMaterialId: CellMat.Frost,
    spawnRatePerTick: 2,
  },
  [ElementType.VENOM]: {
    id: 'RELIC-VENOMFANG',
    name: 'Venomfang Thurible',
    emittedMaterialId: CellMat.VenomAcid,
    spawnRatePerTick: 2,
  },
  [ElementType.STORM]: {
    id: 'RELIC-STORMCOIL',
    name: 'Stormcoil Dynamo',
    emittedMaterialId: CellMat.Lightning,
    spawnRatePerTick: 2,
  },
  [ElementType.SHADOW]: {
    id: 'RELIC-VOIDPITCH',
    name: 'Voidpitch Censer',
    emittedMaterialId: CellMat.DarkShadow,
    spawnRatePerTick: 2,
  },
  [ElementType.ARCANE]: {
    id: 'RELIC-ASTRARIUM',
    name: 'Aether Astrarium',
    emittedMaterialId: CellMat.ArcaneAether,
    spawnRatePerTick: 2,
  },
};

export const RUNED_WEAPON_CATALOG: Record<number, RunedWeapon> = {
  [ElementType.FIRE]: {
    id: 'WPN-SUNFORGED-BOW',
    name: 'Sunforged Greatbow',
    projectileMaterialId: CellMat.GearGold,
    trailMaterialId: CellMat.Fire,
    muzzleSpeed: 5.5,
    baseDamage: 24,
  },
  [ElementType.ICE]: {
    id: 'WPN-GLACIER-LANCE',
    name: 'Glacier Javelin',
    projectileMaterialId: CellMat.RimeIce,
    trailMaterialId: CellMat.Frost,
    muzzleSpeed: 5.2,
    baseDamage: 22,
  },
  [ElementType.VENOM]: {
    id: 'WPN-VIPER-THROWER',
    name: 'Viper Fang Thrower',
    projectileMaterialId: CellMat.GearBronze,
    trailMaterialId: CellMat.VenomAcid,
    muzzleSpeed: 5.0,
    baseDamage: 23,
  },
  [ElementType.STORM]: {
    id: 'WPN-TEMPEST-ARBALEST',
    name: 'Tempest Arbalest',
    projectileMaterialId: CellMat.GearSilver,
    trailMaterialId: CellMat.Lightning,
    muzzleSpeed: 6.2,
    baseDamage: 25,
  },
  [ElementType.SHADOW]: {
    id: 'WPN-OBSIDIAN-CASTER',
    name: 'Obsidian Soul-Caster',
    projectileMaterialId: CellMat.Obsidian,
    trailMaterialId: CellMat.DarkShadow,
    muzzleSpeed: 5.4,
    baseDamage: 24,
  },
  [ElementType.ARCANE]: {
    id: 'WPN-STARLIGHT-SCEPTER',
    name: 'Starlight Scepter',
    projectileMaterialId: CellMat.GemCrystal,
    trailMaterialId: CellMat.ArcaneAether,
    muzzleSpeed: 5.8,
    baseDamage: 26,
  },
};

/**
 * Grants a Dungeon Vault reward to `rider.rpg`:
 * 1. `PRIMORDIAL_RELIC`: Equips a self-fueling elemental relic matching `rider.rpg.nativeElement`
 * 2. `RUNED_WEAPON`: Equips a ballistic sand-caster weapon leaving elemental trails
 * 3. `SERPENTINE_ASCENSION_TOME`: Upgrades `rider.rpg.mountEvolutionTier = 3` (Elder Noble Serpent)
 */
export function claimDungeonVaultReward(
  rpg: RPGProfile,
  kind: DungeonVaultRewardKind
): DungeonVaultRewardResult {
  const elem = rpg.nativeElement || ElementType.FIRE;
  if (kind === 'PRIMORDIAL_RELIC') {
    const relic =
      PRIMORDIAL_RELIC_CATALOG[elem] ??
      PRIMORDIAL_RELIC_CATALOG[ElementType.FIRE];
    rpg.equippedRelic = { ...relic };
    return { kind, relic: rpg.equippedRelic };
  }
  if (kind === 'RUNED_WEAPON') {
    const weapon =
      RUNED_WEAPON_CATALOG[elem] ?? RUNED_WEAPON_CATALOG[ElementType.FIRE];
    rpg.equippedWeapon = { ...weapon };
    return { kind, weapon: rpg.equippedWeapon };
  }
  rpg.mountEvolutionTier = 3;
  return {
    kind: 'SERPENTINE_ASCENSION_TOME',
    newMountEvolutionTier: 3,
  };
}

/**
 * Fires the rider's equipped `RunedWeapon` via `ProjectileSystem`, spawning a sub-pixel
 * Bresenham ballistic projectile that leaves an elemental sand trail (`trailMaterialId`).
 */
export function fireEquippedRunedWeapon(
  projectileSystem: ProjectileSystem,
  rider: RiderEntity,
  aimSlopeY = -0.35
): BallisticProjectile | null {
  const weapon = rider.rpg.equippedWeapon;
  if (!weapon) return null;

  return projectileSystem.spawnProjectile({
    ownerEntityId: rider.id,
    x: rider.x + rider.facingDir * 4,
    y: rider.y - 2,
    vx: rider.facingDir * weapon.muzzleSpeed,
    vy: aimSlopeY,
    tipMaterial: weapon.projectileMaterialId,
    shaftMaterial: CellMat.TimberBough,
    trailMaterialId: weapon.trailMaterialId,
    damage: weapon.baseDamage,
    lengthPx: 5,
  });
}

export class DungeonSideScrollPOI {
  public readonly world: SandWorld;
  public scrolledColumns = 0;
  public dungeonBiomeElement: ElementType;

  constructor(
    world: SandWorld,
    dungeonBiomeElement: ElementType = ElementType.FIRE
  ) {
    this.world = world;
    this.world.scrollMode = 'SIDE_SCROLL';
    this.dungeonBiomeElement = dungeonBiomeElement;
  }

  /**
   * Streams subterranean dungeon geometry into the 36px off-screen staging buffer (`logicalX = 300..335`).
   */
  public populateStagingBufferColumn(logicalX: number, worldColNumber: number): number {
    let written = 0;
    const roofDepth = 14 + Math.floor(Math.sin(worldColNumber * 0.14) * 6);
    const floorTop = 146 - Math.floor(Math.cos(worldColNumber * 0.11) * 5);

    // 1. Subterranean Ceiling & Stalactites
    for (let y = 0; y < roofDepth; y++) {
      this.world.setCell(logicalX, y, CellMat.Basalt);
      written++;
    }
    if (worldColNumber % 12 === 0) {
      for (let y = roofDepth; y < roofDepth + 10; y++) {
        this.world.setCell(logicalX, y, CellMat.CrackedBasalt);
        written++;
      }
    }

    // 2. Dungeon Floor & Elemental Moats (every 24..31 columns is an elemental moat)
    const isMoat = worldColNumber % 32 >= 20 && worldColNumber % 32 <= 27;
    const moatMat =
      (this.dungeonBiomeElement & ElementType.ICE) !== 0
        ? CellMat.SeaWater
        : (this.dungeonBiomeElement & ElementType.VENOM) !== 0
        ? CellMat.VenomAcid
        : CellMat.Lava;

    for (let y = floorTop; y < this.world.memHeight; y++) {
      if (isMoat && y < this.world.memHeight - 6) {
        this.world.setCell(logicalX, y, moatMat);
      } else {
        this.world.setCell(logicalX, y, CellMat.Basalt);
      }
      written++;
    }

    // 3. Crumbling Elemental Sand Bridge above the moat (so Elf/Dwarf/Human auras can cross or harden it!)
    if (isMoat) {
      const bridgePowder =
        (this.dungeonBiomeElement & ElementType.ICE) !== 0
          ? CellMat.Frost
          : (this.dungeonBiomeElement & ElementType.VENOM) !== 0
          ? CellMat.VenomAcid
          : CellMat.CinderAsh;
      this.world.setCell(logicalX, floorTop - 10, bridgePowder);
      written++;
    }

    return written;
  }

  /**
   * Advances the side-scrolling dungeon camera by `columns` pixels and populates
   * the newly recycled columns in the 36px staging buffer (`logicalX = 335`).
   */
  public advanceDungeonScroll(columns = 1): number {
    let totalWritten = 0;
    for (let c = 0; c < columns; c++) {
      this.world.advanceSideScrollCamera();
      this.scrolledColumns++;
      totalWritten += this.populateStagingBufferColumn(335, this.scrolledColumns);
    }
    return totalWritten;
  }
}
