/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon-Joust V2 Engine — Grounded Action-Platformer Kinematics (Mega Man / Sonic / Joust Mount)
 *
 * Implements:
 * - 5-Sensor Raycast Rig (`LeftFoot`, `RightFoot`, `LeftWall`, `RightWall`, `HeadCeiling`)
 * - 3-Pixel Auto-Step-Up (`step = 1..3`) over jagged 1–3px sand pixels without losing horizontal speed
 * - Slope Angle calculation (`Math.atan2(hitYR - hitYL, footSpacing)`) & Sonic slope gravity momentum
 * - Classic Joust mount skidding when reversing direction at speed
 * - Automatic hot-swap back to `'FLAP_GLIDE'` when both foot sensors lose solid support for > 2 ticks
 *   or when the player presses flap/jump
 */

import { CellMat } from '../../simulation/WorkbookSandMatrix';
import { MATERIAL_REGISTRY, MoveArchetype } from '../core/MaterialRegistry';
import { SandWorld } from '../core/SandWorld';
import { KinematicActor, KinematicsInput } from './KinematicsController';

export interface GroundedSensorReport {
  leftFootGrounded: boolean;
  rightFootGrounded: boolean;
  leftFootY: number | null;
  rightFootY: number | null;
  leftWallBlocked: boolean;
  rightWallBlocked: boolean;
  headCeilingBlocked: boolean;
  slopeAngle: number;
}

export interface GroundedTuning {
  runAccel: number;
  maxRunSpeed: number;
  groundFriction: number;
  skidDecel: number;
  slopeGravityFactor: number;
  maxAutoStepPx: number;
  flapTakeoffImpulse: number;
}

export const DEFAULT_GROUNDED_TUNING: GroundedTuning = {
  runAccel: 0.34,
  maxRunSpeed: 2.9,
  groundFriction: 0.84,
  skidDecel: 0.45,
  slopeGravityFactor: 0.32,
  maxAutoStepPx: 3,
  flapTakeoffImpulse: 2.45,
};

/**
 * Returns `true` if Layer 1 cell `(logicalX, y)` is solid support (`STATIC` or dense `POWDER`).
 */
export function isGroundedSolidCell(
  world: SandWorld,
  logicalX: number,
  y: number
): boolean {
  if (y >= world.memHeight) return true;
  if (y < 0) return false;
  const mat = world.getCell(logicalX, y);
  if (mat === CellMat.Empty) return false;
  const def = MATERIAL_REGISTRY[mat];
  return (
    def.archetype === MoveArchetype.STATIC ||
    (def.archetype === MoveArchetype.POWDER && def.density >= 40)
  );
}

/**
 * Probes the 5-sensor raycast rig around `actor`:
 * - `LeftFoot` & `RightFoot` raycast downward (`dy = -2..4` relative to foot baseline)
 * - `LeftWall` & `RightWall` check horizontal clearance
 * - `HeadCeiling` checks overhead clearance
 */
export function probeGroundedSensors(
  world: SandWorld,
  actor: KinematicActor
): GroundedSensorReport {
  const halfW = Math.max(2, Math.floor(actor.width / 2));
  const halfH = Math.max(2, Math.floor(actor.height / 2));
  const footOffset = Math.max(1, halfW - 1);
  const footSpacing = footOffset * 2;

  const leftFootX = Math.floor(actor.x) - footOffset;
  const rightFootX = Math.floor(actor.x) + footOffset;
  const baseFootY = Math.floor(actor.y) + halfH;

  let leftFootY: number | null = null;
  let rightFootY: number | null = null;

  for (let dy = -2; dy <= 4; dy++) {
    const probeY = baseFootY + dy;
    if (leftFootY === null && isGroundedSolidCell(world, leftFootX, probeY)) {
      leftFootY = probeY;
    }
    if (rightFootY === null && isGroundedSolidCell(world, rightFootX, probeY)) {
      rightFootY = probeY;
    }
  }

  const leftWallBlocked = isGroundedSolidCell(
    world,
    Math.floor(actor.x) - halfW - 1,
    Math.floor(actor.y)
  );
  const rightWallBlocked = isGroundedSolidCell(
    world,
    Math.floor(actor.x) + halfW + 1,
    Math.floor(actor.y)
  );
  const headCeilingBlocked = isGroundedSolidCell(
    world,
    Math.floor(actor.x),
    Math.floor(actor.y) - halfH - 1
  );

  let slopeAngle = 0;
  if (leftFootY !== null && rightFootY !== null) {
    slopeAngle = Math.atan2(rightFootY - leftFootY, footSpacing);
  }

  return {
    leftFootGrounded: leftFootY !== null,
    rightFootGrounded: rightFootY !== null,
    leftFootY,
    rightFootY,
    leftWallBlocked,
    rightWallBlocked,
    headCeilingBlocked,
    slopeAngle,
  };
}

/**
 * Tests whether the actor's body box at `(candidateX, candidateY)` is free of solid wall collision.
 */
function isActorBoxClearAt(
  world: SandWorld,
  actor: KinematicActor,
  candidateX: number,
  candidateY: number
): boolean {
  const halfW = Math.max(1, Math.floor(actor.width / 2));
  const halfH = Math.max(1, Math.floor(actor.height / 2));
  const cx = Math.floor(candidateX);
  const cy = Math.floor(candidateY);

  // Check left/right waist & head points (excluding foot contact row)
  const checkPoints: [number, number][] = [
    [cx - halfW, cy],
    [cx + halfW, cy],
    [cx - halfW, cy - halfH + 1],
    [cx + halfW, cy - halfH + 1],
  ];

  for (let i = 0; i < checkPoints.length; i++) {
    if (isGroundedSolidCell(world, checkPoints[i][0], checkPoints[i][1])) {
      return false;
    }
  }
  return true;
}

/**
 * Advances a `'GROUNDED'` actor by 1 tick:
 * - Hot-swaps back to `'FLAP_GLIDE'` immediately if `input.flapPressed` or if both feet lose
 *   ground support for `> 2` ticks
 * - Computes slope angle from `LeftFoot` and `RightFoot` sensors and applies Sonic slope momentum
 * - Resolves horizontal walking/running, skidding, and 3-pixel auto-step-up over jagged sand terrain
 */
export function stepGroundedActor(
  world: SandWorld,
  actor: KinematicActor,
  input: KinematicsInput,
  tuning: GroundedTuning = DEFAULT_GROUNDED_TUNING
): GroundedSensorReport {
  const sensors = probeGroundedSensors(world, actor);
  actor.slopeAngle = sensors.slopeAngle;

  // 1. Immediate takeoff into FLAP_GLIDE if wing-flap / jump is pressed
  if (input.flapPressed && !sensors.headCeilingBlocked) {
    actor.mode = 'FLAP_GLIDE';
    actor.vy = -tuning.flapTakeoffImpulse;
    actor.y -= 1;
    actor.isSkidding = false;
    actor.airborneTicks = 1;
    return sensors;
  }

  // 2. Check ground contact & airborne grace window (> 2 ticks -> hot-swap to FLAP_GLIDE)
  const hasGroundContact = sensors.leftFootGrounded || sensors.rightFootGrounded;
  if (!hasGroundContact) {
    actor.airborneTicks++;
    actor.y += 1.0;
    if (actor.airborneTicks > 2) {
      actor.mode = 'FLAP_GLIDE';
      actor.isSkidding = false;
    }
    return sensors;
  }

  actor.airborneTicks = 0;
  actor.vy = 0;

  // Snap vertical position cleanly onto the highest supporting foot sensor
  const halfH = Math.max(2, Math.floor(actor.height / 2));
  const supportY =
    sensors.leftFootY !== null && sensors.rightFootY !== null
      ? Math.min(sensors.leftFootY, sensors.rightFootY)
      : (sensors.leftFootY ?? sensors.rightFootY)!;
  actor.y = supportY - halfH - 1;

  // 3. Apply Sonic slope momentum: accelerate downhill, decelerate uphill
  actor.vx += Math.sin(sensors.slopeAngle) * tuning.slopeGravityFactor;

  // 4. Horizontal input, running & classic Joust mount skidding
  if (input.moveX !== 0) {
    const reversingAtSpeed =
      Math.abs(actor.vx) > 0.8 && Math.sign(input.moveX) !== Math.sign(actor.vx);
    actor.isSkidding = reversingAtSpeed;
    actor.facing = input.moveX > 0 ? 1 : -1;

    if (reversingAtSpeed) {
      actor.vx += input.moveX * tuning.skidDecel;
    } else {
      actor.vx += input.moveX * tuning.runAccel;
    }
  } else {
    actor.isSkidding = false;
    actor.vx *= tuning.groundFriction;
    if (Math.abs(actor.vx) < 0.05) actor.vx = 0;
  }

  if (Math.abs(actor.vx) > tuning.maxRunSpeed) {
    actor.vx = Math.sign(actor.vx) * tuning.maxRunSpeed;
  }

  // 5. Horizontal movement with 3-pixel Auto-Step-Up over jagged sand pixels
  if (Math.abs(actor.vx) > 0.01) {
    const spanX =
      world.scrollMode === 'WRAP_ARENA' ? world.viewWidth : world.memWidth;
    const candidateX = (((actor.x + actor.vx) % spanX) + spanX) % spanX;

    if (isActorBoxClearAt(world, actor, candidateX, actor.y)) {
      actor.x = candidateX;
    } else {
      // Attempt 1..3px auto-step-up (Mega Man / Noita jagged sand walker)
      let steppedUp = false;
      for (let step = 1; step <= tuning.maxAutoStepPx; step++) {
        if (isActorBoxClearAt(world, actor, candidateX, actor.y - step)) {
          actor.x = candidateX;
          actor.y -= step;
          steppedUp = true;
          break;
        }
      }
      if (!steppedUp) {
        actor.vx = 0;
      }
    }
  }

  return sensors;
}
