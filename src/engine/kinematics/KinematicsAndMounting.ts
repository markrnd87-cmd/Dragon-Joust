/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon-Joust V2 Engine — Dismounted Kinematics, Hold-UP Dismount/Recall,
 * Wild Dragon Taming & Two-Way Mount Hijacking
 *
 * Implements:
 * - Voluntary Mid-Air / Ground Dismount (Hold UP >= 0.4s -> dragon enters 'AI_STANDBY_CANOPY')
 * - Forced Ejection on Dragon Death (dragon HP <= 0 -> rider ejected alive on foot while dragon dissolves into sand)
 * - Dragon Recall Swoop (Hold UP >= 0.4s while on foot -> bonded dragon enters 'AI_RECALL_SWOOP')
 * - Wild Dragon Taming & Two-Way Mount Hijacking (descending into Saddle Zone |dx| <= 7, -8 <= dy <= 4)
 * - 3px Auto-Step-Up horizontal walker, dual foot sensors, Elf surface-tension walking, and Dogman powder burrowing
 */

import { CellMat } from '../../simulation/WorkbookSandMatrix';
import { MoveArchetype, SandWorld } from '../core/SandWorld';
import { EntityManager } from '../entities/EntityManager';
import {
  FantasyRace,
  RPGProfile,
  updateRacialSandAura,
} from '../entities/RoyalMatrixAndAuras';

export type DragonMountState =
  | 'RIDDEN'
  | 'WILD'
  | 'AI_STANDBY_CANOPY'
  | 'AI_RECALL_SWOOP';

export interface RiderInput {
  left: boolean;
  right: boolean;
  upHeld: boolean; // Used for Flap (mounted) AND Hold-UP Dismount / Recall (0.4s)
  jumpJustPressed: boolean;
  firePressed: boolean;
}

export interface DragonEntity {
  id: number;
  teamId: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingDir: 1 | -1;
  hp: number;
  maxHp: number;
  mountState: DragonMountState;
  currentRiderId: number | null;
  bondedOwnerRiderId: number | null;
  corpseMaterial?: number;
}

export interface RiderEntity {
  id: number;
  teamId: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingDir: 1 | -1;
  isGrounded: boolean;
  mountedDragonId: number | null;
  bondedDragonId: number | null;
  holdUpTimerSec: number;
  hijackCooldownSec: number;
  rpg: RPGProfile;
  hp?: number;
  maxHp?: number;
}

export class RiderAndMountController {
  /**
   * Checks if any dragon's HP reached `<= 0` while carrying a rider.
   * Ejects the seated rider alive onto the battlefield and optionally bakes the dead dragon into Layer-1 sand.
   */
  public checkForcedDragonDeathEjection(
    world: SandWorld,
    dragon: DragonEntity,
    allRiders: RiderEntity[],
    entityManager?: EntityManager
  ): RiderEntity | null {
    if (dragon.hp > 0) return null;

    let ejectedRider: RiderEntity | null = null;
    if (dragon.currentRiderId !== null) {
      const rider = allRiders.find((r) => r.id === dragon.currentRiderId) ?? null;
      if (rider) {
        rider.mountedDragonId = null;
        rider.isGrounded = false;
        rider.vy = -3.8;
        rider.vx = dragon.vx * 0.6 - rider.facingDir * 1.5;
        rider.hijackCooldownSec = 0.35;
        rider.holdUpTimerSec = 0;
        ejectedRider = rider;
      }
      dragon.currentRiderId = null;
    }

    dragon.mountState = 'WILD';
    if (entityManager) {
      entityManager.bakeEntityToWorldSand(world, dragon.id);
    }

    return ejectedRider;
  }

  public updateRiderAndMounts(
    world: SandWorld,
    rider: RiderEntity,
    allRiders: RiderEntity[],
    allDragons: DragonEntity[],
    input: RiderInput,
    dtSec: number
  ): void {
    if (rider.hijackCooldownSec > 0) {
      rider.hijackCooldownSec = Math.max(0, rider.hijackCooldownSec - dtSec);
    }

    // Check if the rider's currently mounted dragon died (`hp <= 0`)
    if (rider.mountedDragonId !== null) {
      const currentMount = allDragons.find((d) => d.id === rider.mountedDragonId);
      if (currentMount && currentMount.hp <= 0) {
        this.checkForcedDragonDeathEjection(world, currentMount, allRiders);
      }
    }

    // =========================================================================
    // STATE A: RIDER IS CURRENTLY MOUNTED ON A DRAGON
    // =========================================================================
    if (rider.mountedDragonId !== null) {
      const dragon = allDragons.find((d) => d.id === rider.mountedDragonId);
      if (!dragon) {
        rider.mountedDragonId = null;
        return;
      }

      // Sync rider position to the dragon's saddle socket
      rider.x = dragon.x;
      rider.y = dragon.y - 6;
      rider.vx = dragon.vx;
      rider.vy = dragon.vy;
      rider.facingDir = dragon.facingDir;

      // Always-on Racial Sand Aura still radiates around the mounted rider!
      updateRacialSandAura(
        world,
        rider.x,
        rider.y,
        rider.vx,
        rider.vy,
        rider.facingDir,
        false,
        rider.rpg
      );

      // Check Hold-UP for 0.4s -> Voluntary Tactical Dismount!
      if (input.upHeld) {
        rider.holdUpTimerSec += dtSec;
        if (rider.holdUpTimerSec >= 0.4) {
          dragon.mountState = 'AI_STANDBY_CANOPY';
          dragon.currentRiderId = null;
          rider.mountedDragonId = null;
          rider.vy = -5.0; // Vault upward out of the saddle
          rider.isGrounded = false;
          rider.holdUpTimerSec = 0;
          rider.hijackCooldownSec = 0.4; // Prevent instant re-mount on the same frame
        }
      } else {
        rider.holdUpTimerSec = 0;
      }
      return;
    }

    // =========================================================================
    // STATE B: RIDER IS DISMOUNTED ON FOOT (MEGA MAN / SONIC / NOITA PLATFORMING)
    // =========================================================================
    // 1. Check Hold-UP for 0.4s -> Summon Bonded Dragon ('AI_RECALL_SWOOP')
    if (input.upHeld) {
      rider.holdUpTimerSec += dtSec;
      if (rider.holdUpTimerSec >= 0.4 && rider.bondedDragonId !== null) {
        const bondedDragon = allDragons.find((d) => d.id === rider.bondedDragonId);
        if (
          bondedDragon &&
          bondedDragon.currentRiderId === null &&
          bondedDragon.hp > 0
        ) {
          bondedDragon.mountState = 'AI_RECALL_SWOOP';
        }
        rider.holdUpTimerSec = 0;
      }
    } else {
      rider.holdUpTimerSec = 0;
    }

    // 2. Horizontal Acceleration & Skid Physics
    const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (moveDir !== 0) {
      rider.facingDir = moveDir as 1 | -1;
      rider.vx += moveDir * (rider.isGrounded ? 0.55 : 0.35);
      const maxSpeed = 2.6;
      if (Math.abs(rider.vx) > maxSpeed) {
        rider.vx = Math.sign(rider.vx) * maxSpeed;
      }
    } else {
      rider.vx *= rider.isGrounded ? 0.78 : 0.94;
      if (Math.abs(rider.vx) < 0.05) rider.vx = 0;
    }

    // 3. Jump & Birdman Low-Gravity Fall
    if (input.jumpJustPressed && rider.isGrounded) {
      rider.vy = -4.6;
      rider.isGrounded = false;
    }
    const fallGravity =
      rider.rpg.race === FantasyRace.BIRDMAN && rider.vy > 0 ? 0.12 : 0.28;
    rider.vy = Math.min(6.0, rider.vy + fallGravity);

    // 4. Horizontal Movement with 3-Pixel Auto-Step-Up over Jagged Sand
    this.moveHorizontalWithAutoStep(world, rider);

    // 5. Vertical Movement & Foot Sensor Grounding (Checks STATIC + Elf 'auraLocked' bit!)
    const prevVy = rider.vy;
    const wasGrounded = rider.isGrounded;
    this.moveVerticalWithFootSensors(world, rider);
    const justLandedHard = !wasGrounded && rider.isGrounded && prevVy >= 3.5;

    // 6. Execute Always-On Racial Sand Aura (Minotaur Eruption triggers if justLandedHard === true!)
    updateRacialSandAura(
      world,
      rider.x,
      rider.y,
      rider.vx,
      rider.vy,
      rider.facingDir,
      justLandedHard,
      rider.rpg
    );

    // 7. Wild Dragon Taming & Two-Way Mount Hijacking (Landing into a Dragon's Saddle Zone)
    if (rider.vy >= 0 && rider.hijackCooldownSec <= 0) {
      for (const dragon of allDragons) {
        if (dragon.hp <= 0) continue;
        const dx = rider.x - dragon.x;
        const dy = rider.y - (dragon.y - 6); // Saddle socket is 6px above dragon center
        if (Math.abs(dx) <= 7 && dy >= -8 && dy <= 4) {
          // If an enemy or rival rider is currently in the saddle, EJECT THEM!
          if (
            dragon.currentRiderId !== null &&
            dragon.currentRiderId !== rider.id
          ) {
            const oldRider = allRiders.find(
              (r) => r.id === dragon.currentRiderId
            );
            if (oldRider) {
              oldRider.mountedDragonId = null;
              oldRider.isGrounded = false;
              oldRider.vx = -rider.facingDir * 3.5;
              oldRider.vy = -3.0; // Knocked out of the saddle!
              oldRider.hijackCooldownSec = 0.35;
            }
          }
          // Seat the descending rider onto the dragon (works on Bonded, Wild, AND Enemy mounts!)
          dragon.currentRiderId = rider.id;
          dragon.bondedOwnerRiderId = rider.id;
          dragon.mountState = 'RIDDEN';
          dragon.teamId = rider.teamId;
          rider.mountedDragonId = dragon.id;
          rider.bondedDragonId = dragon.id;
          rider.x = dragon.x;
          rider.y = dragon.y - 6;
          rider.vy = 0;
          break;
        }
      }
    }
  }

  private isSolidForRider(
    world: SandWorld,
    x: number,
    y: number,
    rpg: RPGProfile,
    isFootSensor: boolean
  ): boolean {
    if (y >= world.memHeight) return true;
    if (y < 0) return false;
    if (
      world.scrollMode === 'BOUNDED_DUEL' &&
      (x < 0 || x >= world.viewWidth)
    ) {
      return true;
    }

    const idx = world.getIndex(x, y);
    if (idx < 0) return true;
    const matId = world.material[idx];
    if (matId === CellMat.Empty) return false;

    const def = world.materials[matId];
    // Dogman Subterranean Burrow Aura: Matching POWDER does not block horizontal/vertical body movement!
    if (
      rpg.race === FantasyRace.DOGMAN &&
      def.archetype === MoveArchetype.POWDER &&
      (def.element & rpg.attunedElementsMask) !== 0
    ) {
      return false;
    }
    // Elf Surface-Tension Aura: Foot sensors treat 'auraLocked' (bit 4) liquids/sand as solid ground!
    if (isFootSensor && (world.flags[idx] & 4) !== 0) {
      return true;
    }
    return (
      def.archetype === MoveArchetype.STATIC ||
      def.archetype === MoveArchetype.POWDER
    );
  }

  public moveHorizontalWithAutoStep(
    world: SandWorld,
    rider: RiderEntity
  ): void {
    const steps = Math.ceil(Math.abs(rider.vx));
    const stepX = steps > 0 ? rider.vx / steps : 0;

    for (let s = 0; s < steps; s++) {
      let nextX = rider.x + stepX;
      if (world.scrollMode === 'WRAP_ARENA') {
        nextX = ((nextX % world.viewWidth) + world.viewWidth) % world.viewWidth;
      } else if (world.scrollMode === 'BOUNDED_DUEL') {
        nextX = Math.max(4, Math.min(world.viewWidth - 5, nextX));
      }

      // Try moving horizontally; if blocked by a 1..3px sand lip, auto-step up!
      let moved = false;
      for (let stepUp = 0; stepUp <= 3; stepUp++) {
        const testY = Math.floor(rider.y - stepUp);
        const edgeX = Math.floor(nextX + (stepX > 0 ? 2 : -2));
        let blocked = false;
        for (let dy = -5; dy <= 5; dy++) {
          if (
            this.isSolidForRider(world, edgeX, testY + dy, rider.rpg, false)
          ) {
            blocked = true;
            break;
          }
        }
        if (!blocked) {
          rider.x = nextX;
          rider.y -= stepUp;
          moved = true;
          break;
        }
      }
      if (!moved) {
        rider.vx = 0;
        break;
      }
    }
  }

  public moveVerticalWithFootSensors(
    world: SandWorld,
    rider: RiderEntity
  ): void {
    const nextY = rider.y + rider.vy;
    const footY = Math.floor(nextY + 6);
    const leftFootSolid = this.isSolidForRider(
      world,
      Math.floor(rider.x - 2),
      footY,
      rider.rpg,
      true
    );
    const rightFootSolid = this.isSolidForRider(
      world,
      Math.floor(rider.x + 1),
      footY,
      rider.rpg,
      true
    );

    if (rider.vy >= 0 && (leftFootSolid || rightFootSolid)) {
      rider.y = footY - 6;
      rider.vy = 0;
      rider.isGrounded = true;
    } else {
      rider.y = Math.max(6, Math.min(world.memHeight - 7, nextY));
      rider.isGrounded = false;
    }
  }

  /**
   * Autonomous AI for Standby, Recall Swoop, and Wild Riderless Dragons
   */
  public updateAutonomousDragons(
    allDragons: DragonEntity[],
    allRiders: RiderEntity[]
  ): void {
    for (const dragon of allDragons) {
      if (dragon.mountState === 'RIDDEN' || dragon.hp <= 0) continue;

      if (dragon.mountState === 'AI_STANDBY_CANOPY') {
        // Patrol near the upper arena canopy (y = 28) out of ground-hazard reach
        const targetY = 28;
        dragon.vy = (targetY - dragon.y) * 0.08;
        dragon.vx = dragon.facingDir * 1.4;
        dragon.x = (dragon.x + dragon.vx + 300) % 300;
        dragon.y += dragon.vy;
      } else if (dragon.mountState === 'AI_RECALL_SWOOP') {
        // Dive directly toward the bonded owner's coordinates so they hop back into the saddle!
        const owner = allRiders.find(
          (r) => r.id === dragon.bondedOwnerRiderId
        );
        if (!owner || owner.mountedDragonId !== null) {
          dragon.mountState = 'AI_STANDBY_CANOPY';
          continue;
        }
        const dx = owner.x - dragon.x;
        const dy = owner.y + 4 - dragon.y;
        dragon.facingDir = dx >= 0 ? 1 : -1;
        dragon.vx = Math.max(-3.8, Math.min(3.8, dx * 0.14));
        dragon.vy = Math.max(-3.5, Math.min(3.5, dy * 0.14));
        dragon.x = Math.max(0, Math.min(299, dragon.x + dragon.vx));
        dragon.y = Math.max(12, Math.min(160, dragon.y + dragon.vy));
      } else if (dragon.mountState === 'WILD') {
        // Untamed wild dragon patrols mid-air waiting to be tamed by any rider who drops onto its saddle!
        dragon.vx = dragon.facingDir * 1.6;
        dragon.vy = Math.sin(dragon.x * 0.08) * 0.6;
        dragon.x = (dragon.x + dragon.vx + 300) % 300;
        dragon.y = Math.max(24, Math.min(130, dragon.y + dragon.vy));
      }
    }
  }
}
