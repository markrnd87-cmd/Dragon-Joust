/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon-Joust V2 Engine — Hot-Swappable Multi-Genre Kinematics Controller
 *
 * Unifies three distinct arcade/action movement paradigms on the same cellular automata grid:
 * 1. `FLAP_GLIDE`: Classic Dragon Joust aerial flap-and-glide + height-superiority lancing + ledge landing
 * 2. `SERPENTINE`: 360° fixed-arc-length articulated Noble Dragon spine (Snake.io eating & tail bisection)
 * 3. `GROUNDED`: 5-sensor raycast platforming (Mega Man 3px auto-step-up + Sonic slope momentum & skidding)
 */

import { CellMat } from '../../simulation/WorkbookSandMatrix';
import { SandWorld } from '../core/SandWorld';
import { EntityManager } from '../entities/EntityManager';
import { stepFlapGlideActor } from './FlapGlideKinematics';
import { stepGroundedActor } from './GroundedKinematics';
import {
  SerpentineHistory,
  createSerpentineHistory,
  stepSerpentineActor,
} from './SerpentineKinematics';

export type KinematicsMode = 'FLAP_GLIDE' | 'SERPENTINE' | 'GROUNDED';

export interface KinematicsInput {
  moveX: number; // -1 (left), 0 (neutral), +1 (right)
  moveY: number; // -1 (up), 0 (neutral), +1 (down)
  flapPressed: boolean; // Discrete wing-flap or jump impulse
  glideHeld: boolean; // Sustain wing glide
  targetAngleRad?: number; // Optional direct steering heading for SERPENTINE mode
}

export interface KinematicActor {
  id: number;
  mode: KinematicsMode;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  facing: 1 | -1;
  canLandOnLedges: boolean;
  isGliding: boolean;
  isSkidding: boolean;
  slopeAngle: number;
  airborneTicks: number;
  growthPoints: number;
  bodyMaterial: number;
  corpseMaterial: number;
  abgrColor?: number;
  serpentine?: SerpentineHistory;
}

export function createKinematicActor(
  partial: Partial<KinematicActor> & {
    id: number;
    x: number;
    y: number;
    mode?: KinematicsMode;
  }
): KinematicActor {
  const mode = partial.mode ?? 'FLAP_GLIDE';
  return {
    id: partial.id,
    mode,
    x: partial.x,
    y: partial.y,
    vx: partial.vx ?? 0,
    vy: partial.vy ?? 0,
    width: partial.width ?? 8,
    height: partial.height ?? 8,
    facing: partial.facing ?? 1,
    canLandOnLedges: partial.canLandOnLedges ?? true,
    isGliding: partial.isGliding ?? false,
    isSkidding: partial.isSkidding ?? false,
    slopeAngle: partial.slopeAngle ?? 0,
    airborneTicks: partial.airborneTicks ?? 0,
    growthPoints: partial.growthPoints ?? 0,
    bodyMaterial: partial.bodyMaterial ?? CellMat.DragonBody,
    corpseMaterial: partial.corpseMaterial ?? CellMat.CinderAsh,
    abgrColor: partial.abgrColor,
    serpentine:
      partial.serpentine ??
      (mode === 'SERPENTINE'
        ? createSerpentineHistory(partial.x, partial.y, 10, 5.0, 3)
        : undefined),
  };
}

export class KinematicsController {
  public readonly actors = new Map<number, KinematicActor>();

  public registerActor(actor: KinematicActor): KinematicActor {
    this.actors.set(actor.id, actor);
    return actor;
  }

  public getActor(id: number): KinematicActor | undefined {
    return this.actors.get(id);
  }

  /**
   * Hot-swaps an actor's active kinematics state machine (`FLAP_GLIDE`, `SERPENTINE`, `GROUNDED`).
   */
  public setActorMode(actorId: number, nextMode: KinematicsMode): void {
    const actor = this.actors.get(actorId);
    if (!actor || actor.mode === nextMode) return;
    actor.mode = nextMode;
    if (nextMode === 'SERPENTINE' && !actor.serpentine) {
      actor.serpentine = createSerpentineHistory(actor.x, actor.y, 10, 5.0, 3);
    }
    if (nextMode === 'GROUNDED') {
      actor.vy = 0;
      actor.airborneTicks = 0;
      actor.isGliding = false;
    }
  }

  /**
   * Advances a single actor by 1 tick using its active kinematics mode and syncs its coordinates
   * with `EntityManager` if registered.
   */
  public stepActor(
    world: SandWorld,
    actor: KinematicActor,
    input: KinematicsInput,
    entityManager?: EntityManager
  ): void {
    if (actor.mode === 'FLAP_GLIDE') {
      stepFlapGlideActor(world, actor, input);
    } else if (actor.mode === 'SERPENTINE') {
      stepSerpentineActor(world, actor, input);
    } else if (actor.mode === 'GROUNDED') {
      stepGroundedActor(world, actor, input);
    }

    if (entityManager) {
      const ent = entityManager.getEntity(actor.id);
      if (ent) {
        ent.x = actor.x;
        ent.y = actor.y;
        ent.vx = actor.vx;
        ent.vy = actor.vy;
      }
    }
  }
}
