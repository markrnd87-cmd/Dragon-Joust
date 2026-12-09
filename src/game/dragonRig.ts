/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon Joust — PixelFX 3D Volumetric & Skeletal Rigging Engine
 *
 * 1. Snake.io Path-Following Serpentine Kinematics (`SerpentinePathHistory`, `advanceSerpentineHistory`,
 *    `sampleSerpentineSpine`) so Noble Wingless Loop Dragons (East Lung, South Sea Dragon, West Wyrm,
 *    North Lindworm) flow organically along the exact flight trajectory behind their head.
 * 2. PixelFX 3D IK Human Rider Rig (`posed`, `skeleton` from `pixelfx`) mounted on the dragon saddle,
 *    dynamically shaded by the 4-Axis Rider Matrix (Helmet/Crown, Armour Material, Weapon, Left-Hand Relic).
 * 3. 3D Depth-Buffered Volumetric Skeletal Dragon & Monster Rigs (`Zb`, `Tone`, `Part`, `Mat`,
 *    2-bone IK limbs/wings, surface-normal cel shading, part seams, 1px silhouette ink line, and
 *    Axis-Y procedural shaders: Tiger Stripe, Star Void, Skeleton rib-cage, Metal chrome, Angel Halo, Demon).
 */

import { hex, posed, skeleton, PixelFxPose } from 'pixelfx';
import {
  BODY_CATALOG,
  COLOR_CATALOG,
  FACTION_TEMPLATES,
  GEM_CATALOG,
} from './catalogs';
import { DRAGON_COLOR_PIXELFX } from './pixelfxMaps';
import { calculateDragonScale } from './rules';
import {
  FantasyRace,
  resolveRoyalMatrixIdentity,
  UNHELMETED_RACIAL_HEAD_MASKS_6X5,
} from '../engine/entities/RoyalMatrixAndAuras';
import {
  DragonEntity,
  MonsterEntity,
  RiderLoadout,
  RoyalPerson,
} from './types';
import {
  CELL_OWNER_NEUTRAL,
  CellMat,
  dragonColorToDragonSandMat,
  materialSlotToGearCellMat,
  WorkbookSandMatrix,
} from '../simulation/WorkbookSandMatrix';
import {
  classifyCommonDragonBodyPart,
  COMMON_BODY_4GREY_SPRITES,
  computeWingFlapTransform,
  DRAGON_HEAD_4GREY_SPRITES,
  NOBLE_BODY_4GREY_SPRITES,
  NOBLE_HEAD_4GREY_SPRITES,
  parse4GreyChar,
  SEPARATED_WINGED_DRAGON_SPRITES,
  UNWRAPPED_NOBLE_BODY_4GREY_SPRITES,
} from './dragonBaseSprites';

// ============================================================================
// 1. SNAKE.IO PATH-FOLLOWING SERPENTINE KINEMATICS (PURE & UNIT-TESTABLE)
// ============================================================================

export interface SerpentineJoint {
  x: number;
  y: number;
  angle: number; // Tangent angle in radians pointing along flight direction
}

export interface SerpentineBreadcrumb {
  x: number;
  y: number;
}

export interface SerpentinePathHistory {
  breadcrumbs: SerpentineBreadcrumb[];
  lastX: number;
  lastY: number;
  lastAngle: number;
}

export const NOBLE_SPINE_JOINT_COUNT = 14;
export const BASE_NOBLE_SEGMENT_SPACING = 6.5;

/**
 * Initializes a continuous breadcrumb path history behind `(headX, headY)` at angle `headAngle`
 * so a Noble Dragon immediately has a smooth curved spine on spawn.
 */
export function createSerpentineHistory(
  headX: number,
  headY: number,
  headAngle = 0,
  segmentSpacing = BASE_NOBLE_SEGMENT_SPACING,
  jointCount = NOBLE_SPINE_JOINT_COUNT
): SerpentinePathHistory {
  const breadcrumbs: SerpentineBreadcrumb[] = [];
  const totalArc = segmentSpacing * (jointCount + 2);
  const step = 2.0;
  const count = Math.ceil(totalArc / step);

  for (let i = 0; i <= count; i++) {
    const distBehind = i * step;
    // Slight initial S-curve wave so newly spawned dragons already look alive
    const wave = Math.sin(i * 0.25) * 3.5 * Math.min(1, i / 6);
    const nx = -Math.sin(headAngle);
    const ny = Math.cos(headAngle);
    breadcrumbs.push({
      x: headX - Math.cos(headAngle) * distBehind + nx * wave,
      y: headY - Math.sin(headAngle) * distBehind + ny * wave,
    });
  }

  return {
    breadcrumbs,
    lastX: headX,
    lastY: headY,
    lastAngle: headAngle,
  };
}

/**
 * Shifts all stored breadcrumbs when the dragon wraps across the horizontal arena screen edge
 * (`x < 0 -> x + W` or `x > W -> x - W`), preserving wrap-safe path continuity.
 */
export function shiftSerpentineHistory(
  history: SerpentinePathHistory,
  dx: number,
  dy: number
): void {
  for (let i = 0; i < history.breadcrumbs.length; i++) {
    history.breadcrumbs[i].x += dx;
    history.breadcrumbs[i].y += dy;
  }
  history.lastX += dx;
  history.lastY += dy;
}

/**
 * Records new head movement into the breadcrumb history (like snake.io / slither.io).
 * Automatically detects large teleports/screen-wraps (> 300px) and shifts the trail seamlessly.
 */
export function advanceSerpentineHistory(
  history: SerpentinePathHistory,
  headX: number,
  headY: number,
  headAngle: number,
  maxTrailLengthPx = 260
): void {
  const dx = headX - history.lastX;
  const dy = headY - history.lastY;
  const dist = Math.hypot(dx, dy);

  // Automatic screen-wrap shift guard if caller wrapped headX/headY without calling shiftSerpentineHistory
  if (dist > 300) {
    shiftSerpentineHistory(history, dx, dy);
    history.lastAngle = headAngle;
    return;
  }

  history.lastAngle = headAngle;

  if (dist >= 1.25) {
    // Subdivide large frame steps so tight loops keep high-resolution curvature
    const steps = Math.min(12, Math.max(1, Math.floor(dist / 2.2)));
    for (let s = 1; s <= steps; s++) {
      const u = s / steps;
      history.breadcrumbs.unshift({
        x: history.lastX + dx * u,
        y: history.lastY + dy * u,
      });
    }
    history.lastX = headX;
    history.lastY = headY;
  } else if (history.breadcrumbs.length > 0) {
    history.breadcrumbs[0].x = headX;
    history.breadcrumbs[0].y = headY;
  }

  // Trim excess breadcrumbs beyond maxTrailLengthPx
  let acc = 0;
  for (let i = 0; i < history.breadcrumbs.length - 1; i++) {
    const segLen = Math.hypot(
      history.breadcrumbs[i + 1].x - history.breadcrumbs[i].x,
      history.breadcrumbs[i + 1].y - history.breadcrumbs[i].y
    );
    acc += segLen;
    if (acc > maxTrailLengthPx && i > 16) {
      history.breadcrumbs.length = i + 2;
      break;
    }
  }
}

/**
 * Resamples `jointCount` vertebral joints along the recorded breadcrumb curve at fixed
 * arc-length intervals `segmentSpacing` behind the head `(headX, headY)`.
 * Adds a subtle perpendicular slither undulation that tapers to 0 at the head so the
 * head stays locked to the exact loop trajectory while the body flows behind it.
 */
export function sampleSerpentineSpine(
  history: SerpentinePathHistory,
  headX: number,
  headY: number,
  headAngle: number,
  segmentSpacing: number,
  jointCount = NOBLE_SPINE_JOINT_COUNT,
  animTime = 0,
  slitherAmplitude = 1.6
): SerpentineJoint[] {
  const pts = history.breadcrumbs;
  const joints: SerpentineJoint[] = [
    {
      x: headX,
      y: headY,
      angle: headAngle,
    },
  ];

  if (pts.length === 0) {
    for (let k = 1; k < jointCount; k++) {
      joints.push({
        x: headX - Math.cos(headAngle) * k * segmentSpacing,
        y: headY - Math.sin(headAngle) * k * segmentSpacing,
        angle: headAngle,
      });
    }
    return joints;
  }

  let bcIdx = 0;
  let prevX = headX;
  let prevY = headY;
  let accDist = 0;

  for (let k = 1; k < jointCount; k++) {
    const targetArc = k * segmentSpacing;
    let found = false;

    while (bcIdx < pts.length) {
      const nextPt = pts[bcIdx];
      const segLen = Math.hypot(nextPt.x - prevX, nextPt.y - prevY);

      if (accDist + segLen >= targetArc && segLen > 1e-4) {
        const remain = targetArc - accDist;
        const t = remain / segLen;
        const bx = prevX + (nextPt.x - prevX) * t;
        const by = prevY + (nextPt.y - prevY) * t;

        // Tangent points from joint k toward joint k-1 (direction of travel)
        const prevJoint = joints[k - 1];
        const tanAngle = Math.atan2(prevJoint.y - by, prevJoint.x - bx);

        // Subtle perpendicular serpentine undulation along the path normal
        const normalX = -Math.sin(tanAngle);
        const normalY = Math.cos(tanAngle);
        const slitherEnv = Math.min(1, k / 3) * (1 - (k / jointCount) * 0.25);
        const wave =
          Math.sin(animTime * 8.5 - k * 0.65) * slitherAmplitude * slitherEnv;

        joints.push({
          x: bx + normalX * wave,
          y: by + normalY * wave,
          angle: tanAngle,
        });
        found = true;
        break;
      }

      accDist += segLen;
      prevX = nextPt.x;
      prevY = nextPt.y;
      bcIdx++;
    }

    if (!found) {
      const lastJoint = joints[joints.length - 1];
      const fallbackAngle = lastJoint.angle;
      joints.push({
        x: lastJoint.x - Math.cos(fallbackAngle) * segmentSpacing,
        y: lastJoint.y - Math.sin(fallbackAngle) * segmentSpacing,
        angle: fallbackAngle,
      });
    }
  }

  return joints;
}

// ============================================================================
// 2. PIXELFX 3D VOLUMETRIC RASTERIZER & IK SOLVER CORE (MATCHING PIXELFX/RIG.JS)
// ============================================================================

type Vec3 = [number, number, number];

const add3 = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul3 = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const dot3 = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const len3 = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
const unit3 = (a: Vec3): Vec3 => mul3(a, 1 / (len3(a) || 1e-6));

/**
 * 2-Bone 3D Analytic Inverse Kinematics Solver (from pixelfx/src/core/rig.js)
 */
export function solveIk3D(
  origin: Vec3,
  target: Vec3,
  L1: number,
  L2: number,
  pole: Vec3
): { joint: Vec3; end: Vec3 } {
  let to = sub3(target, origin);
  let d = len3(to);
  const reach = L1 + L2 - 0.02;
  if (d > reach) {
    to = mul3(to, reach / d);
    d = reach;
  }
  if (d < 0.05) {
    d = 0.05;
    to = [0.05, 0, 0];
  }
  const u = unit3(to);
  const along = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, L1 * L1 - along * along));
  let v = sub3(pole, mul3(u, dot3(pole, u)));
  v = len3(v) < 1e-4 ? unit3(cross3(u, [0, 0, 1])) : unit3(v);
  return {
    joint: add3(origin, add3(mul3(u, along), mul3(v, h))),
    end: add3(origin, to),
  };
}

// Scratch buffers for 3D volumetric depth-buffered pixel art rendering
// Sized 420x420 so 213x116 Noble serpentine sprites never clip at any 360-degree rotation angle
const RW = 420;
const RH = 420;
const ROX = 210;
const ROY = 210;

const Zb = new Float32Array(RW * RH);
const Tone = new Float32Array(RW * RH);
const Part = new Int16Array(RW * RH);
const Mat = new Int8Array(RW * RH);
const WX = new Int16Array(RW * RH);
const WY = new Int16Array(RW * RH);
const DirectCol = new Uint32Array(RW * RH);
const OutCol = new Uint32Array(RW * RH);
const touched: number[] = [];

const LIGHT: Vec3 = unit3([-0.48, -0.74, 0.47]); // Screen space: y negative is up

function clearRigBuffers() {
  for (let k = 0; k < touched.length; k++) {
    const idx = touched[k];
    Part[idx] = 0;
    DirectCol[idx] = 0;
    OutCol[idx] = 0;
  }
  touched.length = 0;
}

function plotVoxel(
  wx: number,
  wy: number,
  z: number,
  tone: number,
  part: number,
  mat: number,
  directColor = 0
) {
  const ix = Math.round(wx);
  const iy = Math.round(wy);
  const sx = ROX + ix;
  const sy = ROY + iy;
  if (sx < 1 || sx >= RW - 1 || sy < 1 || sy >= RH - 1) return;
  const idx = sy * RW + sx;
  if (Part[idx] === 0) {
    touched.push(idx);
  } else if (z <= Zb[idx]) {
    return;
  }
  Zb[idx] = z;
  Tone[idx] = tone;
  Part[idx] = part;
  Mat[idx] = mat;
  WX[idx] = ix;
  WY[idx] = iy;
  DirectCol[idx] = directColor >>> 0;
}

function drawSphere3D(c: Vec3, r: number, part: number, mat: number, directColor = 0) {
  if (r < 0.45) {
    plotVoxel(c[0], c[1], c[2], 0.7, part, mat, directColor);
    return;
  }
  const x0 = Math.floor(c[0] - r);
  const x1 = Math.ceil(c[0] + r);
  const y0 = Math.floor(c[1] - r);
  const y1 = Math.ceil(c[1] + r);
  const r2 = r * r;
  for (let wy = y0; wy <= y1; wy++) {
    const dy = wy - c[1];
    for (let wx = x0; wx <= x1; wx++) {
      const dx = wx - c[0];
      const d2 = dx * dx + dy * dy;
      if (d2 > r2) continue;
      const dz = Math.sqrt(r2 - d2);
      const n: Vec3 = [dx / r, dy / r, dz / r];
      plotVoxel(wx, wy, c[2] + dz, dot3(n, LIGHT), part, mat, directColor);
    }
  }
}

function drawSweep3D(
  a: Vec3,
  b: Vec3,
  ra: number,
  rb: number,
  part: number,
  mat: number,
  bulge = 0,
  directColor = 0
) {
  const dist = len3(sub3(b, a));
  const steps = Math.max(2, Math.ceil(dist / 0.55));
  for (let k = 0; k <= steps; k++) {
    const u = k / steps;
    const pos = add3(a, mul3(sub3(b, a), u));
    const rad = ra + (rb - ra) * u + bulge * Math.sin(u * Math.PI);
    drawSphere3D(pos, rad, part, mat, directColor);
  }
}

function drawTriangleMembrane3D(
  a: Vec3,
  b: Vec3,
  c: Vec3,
  part: number,
  mat: number,
  toneBias = 0.25
) {
  const minX = Math.floor(Math.min(a[0], b[0], c[0]));
  const maxX = Math.ceil(Math.max(a[0], b[0], c[0]));
  const minY = Math.floor(Math.min(a[1], b[1], c[1]));
  const maxY = Math.ceil(Math.max(a[1], b[1], c[1]));

  const v0x = b[0] - a[0];
  const v0y = b[1] - a[1];
  const v1x = c[0] - a[0];
  const v1y = c[1] - a[1];
  const denom = v0x * v1y - v1x * v0y;
  if (Math.abs(denom) < 0.5) return;
  const invDenom = 1 / denom;

  for (let wy = minY; wy <= maxY; wy++) {
    for (let wx = minX; wx <= maxX; wx++) {
      const v2x = wx - a[0];
      const v2y = wy - a[1];
      const u = (v2x * v1y - v1x * v2y) * invDenom;
      const v = (v0x * v2y - v2x * v0y) * invDenom;
      if (u >= -0.02 && v >= -0.02 && u + v <= 1.02) {
        const z = a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]);
        plotVoxel(wx, wy, z, toneBias + (1 - u - v) * 0.25, part, mat);
      }
    }
  }
}

// Shared reusable offscreen canvas for blitting the crisp pixel buffer onto Canvas2D
let sharedOffscreen: HTMLCanvasElement | null = null;
let sharedOffscreenCtx: CanvasRenderingContext2D | null = null;
let sharedImageData: ImageData | null = null;

let headlessImageData: ImageData | null = null;

function ensureOffscreen(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  imgData: ImageData;
} | null {
  if (typeof document === 'undefined') {
    if (!headlessImageData) {
      headlessImageData = {
        data: new Uint8ClampedArray(RW * RH * 4),
        width: RW,
        height: RH,
        colorSpace: 'srgb',
      } as ImageData;
    }
    return {
      canvas: {
        width: RW,
        height: RH,
        _rgba: headlessImageData.data,
      } as unknown as HTMLCanvasElement,
      ctx: { putImageData() {} } as unknown as CanvasRenderingContext2D,
      imgData: headlessImageData,
    };
  }
  if (!sharedOffscreen) {
    sharedOffscreen = document.createElement('canvas');
    sharedOffscreen.width = RW;
    sharedOffscreen.height = RH;
    sharedOffscreenCtx = sharedOffscreen.getContext('2d');
    if (sharedOffscreenCtx) {
      sharedImageData = sharedOffscreenCtx.createImageData(RW, RH);
    }
  }
  if (!sharedOffscreen || !sharedOffscreenCtx || !sharedImageData) return null;
  return {
    canvas: sharedOffscreen,
    ctx: sharedOffscreenCtx,
    imgData: sharedImageData,
  };
}

// ============================================================================
// 3. PIXELFX RIGGED RIDER COMPOSITOR (4-AXIS RIDER MATRIX)
// ============================================================================

const MATERIAL_ARMOUR_RAMPS: Record<string, [number, number, number, number]> = {
  'MAT-01': [
    hex('#fbbf24') >>> 0,
    hex('#d97706') >>> 0,
    hex('#92400e') >>> 0,
    hex('#451a03') >>> 0,
  ], // Bronze
  'MAT-02': [
    hex('#f8fafc') >>> 0,
    hex('#cbd5e1') >>> 0,
    hex('#64748b') >>> 0,
    hex('#334155') >>> 0,
  ], // Silver / Steel
  'MAT-03': [
    hex('#fef08a') >>> 0,
    hex('#facc15') >>> 0,
    hex('#ca8a04') >>> 0,
    hex('#713f12') >>> 0,
  ], // Royal Gold
  'MAT-04': [
    hex('#ffffff') >>> 0,
    hex('#e7e5e4') >>> 0,
    hex('#a8a29e') >>> 0,
    hex('#57534e') >>> 0,
  ], // Ultra-Light Dragon Bone
};

/**
 * Stamps a real 3D IK-solved PixelFX Rider (`posed` + `skeleton`) into the volumetric
 * depth buffer at saddle coordinates `(saddleX, saddleY, saddleZ)`.
 */
function stampPixelFxRiderIntoBuffer(params: {
  saddleX: number;
  saddleY: number;
  saddleZ: number;
  facing: 1 | -1;
  pitchAngle: number;
  flapPhase: number;
  isCrouching: boolean;
  loadout: RiderLoadout;
  hitFlash: boolean;
  weaponSpinAngle?: number;
  weaponThrownOutOfHand?: boolean;
  riderScale?: number;
  hideHelmet?: boolean;
  riderRoyal?: RoyalPerson | null;
  riderRace?: number;
  riderElement?: string;
}) {
  const {
    saddleX,
    saddleY,
    saddleZ,
    facing,
    pitchAngle,
    flapPhase,
    isCrouching,
    loadout,
    hitFlash,
    weaponSpinAngle,
    weaponThrownOutOfHand = false,
    riderScale = 0.72,
    hideHelmet = false,
    riderRoyal = null,
    riderRace,
    riderElement,
  } = params;

  const royalIdentity = resolveRoyalMatrixIdentity(
    riderRoyal ?? {
      race: riderRace,
      nativeElement: riderElement,
    },
    loadout
  );
  const elementalRamp = [
    hex(royalIdentity.crownHex) >>> 0,
    hex(royalIdentity.midtoneHex) >>> 0,
    hex(royalIdentity.primaryHex) >>> 0,
    hex(royalIdentity.outlineHex) >>> 0,
  ];
  const secondaryCol = royalIdentity.secondaryHex
    ? hex(royalIdentity.secondaryHex) >>> 0
    : elementalRamp[2];

  const weaponMap: Record<string, PixelFxPose['weapon']> = {
    'WP-01': 'spear', // Sky-Lance
    'WP-02': 'bow', // Warbow
    'WP-03': 'hammer', // Warhammer
    'WP-04': 'sword', // Broadsword
  };

  // Jousting saddle pose: y = -2 keeps rig in airborne mode (no ground clipping)
  const bob = Math.round(Math.sin(flapPhase) * 1.2);
  const attackAngle =
    weaponSpinAngle !== undefined
      ? weaponSpinAngle
      : isCrouching
      ? 0.32
      : Math.max(-0.45, Math.min(0.45, pitchAngle * 0.35));

  const riderPose: PixelFxPose = {
    y: -2,
    crouch: isCrouching ? 7 : 4,
    lean: isCrouching ? 6 : 3,
    hy: isCrouching ? 1.5 : 0,
    fx: 10,
    fy: -20 + bob,
    fz: 5,
    bx: 5,
    by: -19 + bob,
    bz: -4,
    ffx: 3,
    ffy: -7,
    fbx: -2,
    fby: -7,
    weapon: weaponMap[loadout.weapon] ?? 'spear',
    sa: attackAngle,
    two: false,
  };

  const posedRider = posed(riderPose);
  const riderSkel = skeleton(riderPose);
  const armourRamp = MATERIAL_ARMOUR_RAMPS[loadout.armourMaterial] ?? MATERIAL_ARMOUR_RAMPS['MAT-02'];
  const helmetRamp = MATERIAL_ARMOUR_RAMPS[loadout.helmetMaterial] ?? MATERIAL_ARMOUR_RAMPS['MAT-02'];
  const inkCol = hex(royalIdentity.outlineHex) >>> 0;
  const whiteCol = hex('#ffffff') >>> 0;

  // Foot-to-saddle offset: in pixelfx rig, pelvis is around y = -16 from feet (0, 0)
  const footX = saddleX;
  const footY = saddleY + Math.round(14 * (riderScale / 0.72));

  // Plot every pixel from posed(riderPose) scaled cleanly to dragon saddle proportions
  const R_SCALE = riderScale;
  for (let i = 0; i < posedRider.n; i++) {
    // Weapon pixels (further out horizontally from torso) keep steel/gold weapon tones
    const isWeaponPixel = Math.abs(posedRider.xs[i]) > 11 || posedRider.ys[i] < -34;
    if (weaponThrownOutOfHand && isWeaponPixel) {
      continue;
    }

    const isHeadPixel = posedRider.ys[i] < -23 && Math.abs(posedRider.xs[i]) <= 8;
    // When hideHelmet is true (or in unhelmeted menu views), skip the closed metal helm pixels so the racial head mask is clear
    if (hideHelmet && isHeadPixel) {
      continue;
    }

    const rx = posedRider.xs[i] * facing * R_SCALE;
    const ry = posedRider.ys[i] * R_SCALE;
    const wx = footX + rx;
    const wy = footY + ry;
    const isInk = posedRider.ink[i] === 1;
    const rawC = posedRider.color[i];

    if (isInk) {
      plotVoxel(wx, wy, saddleZ + 1.5, 0, 90, 2, hitFlash ? whiteCol : inkCol);
      continue;
    }

    // Determine luminance of raw pixel to map onto the 4-Axis Armour Material ramp
    const r8 = rawC & 255;
    const g8 = (rawC >>> 8) & 255;
    const b8 = (rawC >>> 16) & 255;
    const lum = (0.3 * r8 + 0.59 * g8 + 0.11 * b8) / 255;
    const toneIdx = lum > 0.78 ? 0 : lum > 0.55 ? 1 : lum > 0.32 ? 2 : 3;

    const isGoldPiece =
      (isHeadPixel && loadout.helmetMaterial === 'MAT-03') ||
      (!isHeadPixel && !isWeaponPixel && loadout.armourMaterial === 'MAT-03');
    const isGoldStaticSpark =
      isGoldPiece &&
      toneIdx === 0 &&
      ((Math.round(wx) * 7 + Math.round(wy) * 13 + Math.floor(flapPhase * 5)) & 15) === 0;

    // In menu views (hideHelmet) or when a Royal/Race is mounted, tint the torso armor base with their Elemental Bloodline color
    const useElementalArmor =
      !isWeaponPixel &&
      !isHeadPixel &&
      (hideHelmet || Boolean(riderRoyal) || riderRace !== undefined || riderElement !== undefined);

    const mappedColor = hitFlash
      ? whiteCol
      : isGoldStaticSpark
      ? (hex('#FFFFB8') >>> 0)
      : isWeaponPixel
      ? rawC
      : isHeadPixel
      ? helmetRamp[toneIdx]
      : useElementalArmor
      ? toneIdx === 0
        ? elementalRamp[0]
        : toneIdx === 1
        ? elementalRamp[1]
        : toneIdx === 2
        ? royalIdentity.secondaryHex && ((Math.round(wy) & 1) === 1)
          ? secondaryCol
          : elementalRamp[2]
        : armourRamp[3]
      : armourRamp[toneIdx];

    plotVoxel(wx, wy, saddleZ + 2.8, lum, 91, 2, mappedColor);
  }

  // Render Unhelmeted 6×5 Racial Head Mask OR 4-Axis Helmet Crest / Royal Crown at the solved 3D head/crown joint
  const headJoint = riderSkel.joints.head;
  if (headJoint) {
    const hx = footX + headJoint[0] * facing * R_SCALE;
    const hy = footY + headJoint[1] * R_SCALE;
    const isCrown =
      loadout.helmet === 'H-REG-01' ||
      loadout.helmet === 'H-REG-02' ||
      loadout.helmet === 'H-REG-03' ||
      Boolean(loadout.equippedCrownId) ||
      riderRoyal?.rank === 'BIO-04' ||
      riderRoyal?.hasTiara;

    if (hideHelmet || riderRoyal || riderRace !== undefined) {
      // Stamp the crisp Unhelmeted 6×5 Racial Head Mask directly at the head bone in the rider's Elemental Bloodline colors
      const headMask =
        UNHELMETED_RACIAL_HEAD_MASKS_6X5[royalIdentity.race as FantasyRace] ??
        UNHELMETED_RACIAL_HEAD_MASKS_6X5[FantasyRace.HUMAN];
      const hStep = Math.max(0.85, R_SCALE * 1.15);
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 6; c++) {
          const val = headMask[r * 6 + c];
          if (val === 0) continue;
          const colIdx = facing === 1 ? c : 5 - c;
          const px = hx + (colIdx - 2.5) * hStep;
          const py = hy + (r - 3.2) * hStep;
          const vCol = hitFlash
            ? whiteCol
            : val === 1
            ? elementalRamp[3]
            : val === 2
            ? elementalRamp[2]
            : val === 3
            ? elementalRamp[1]
            : elementalRamp[0];
          plotVoxel(px, py, saddleZ + 4.2, val === 4 ? 1 : 0.7, 92, 2, vCol);
        }
      }

      if (isCrown) {
        const goldHi = hex('#fef08a') >>> 0;
        const goldMid = hex('#facc15') >>> 0;
        // Open 3-spire royal crown perched cleanly above the unhelmeted racial brow
        plotVoxel(hx - 2.2 * hStep, hy - 4.4 * hStep, saddleZ + 4.6, 1, 92, 2, goldHi);
        plotVoxel(hx, hy - 5.2 * hStep, saddleZ + 4.6, 1, 92, 2, goldHi);
        plotVoxel(hx + 2.2 * hStep, hy - 4.4 * hStep, saddleZ + 4.6, 1, 92, 2, goldHi);
        plotVoxel(hx - 1.1 * hStep, hy - 4.1 * hStep, saddleZ + 4.5, 1, 92, 2, goldMid);
        plotVoxel(hx + 1.1 * hStep, hy - 4.1 * hStep, saddleZ + 4.5, 1, 92, 2, goldMid);
      }
    } else if (isCrown) {
      const goldHi = hex('#fef08a') >>> 0;
      const goldMid = hex('#facc15') >>> 0;
      const gemRed = hex('#ef4444') >>> 0;
      // 3-spire royal crown directly anchored to the 3D head bone
      drawSweep3D([hx - 3, hy - 3, saddleZ + 4], [hx + 3, hy - 3, saddleZ + 4], 1.2, 1.2, 92, 2, 0, goldMid);
      plotVoxel(hx - 2.5, hy - 5, saddleZ + 4.5, 1, 92, 2, goldHi);
      plotVoxel(hx, hy - 6, saddleZ + 4.5, 1, 92, 2, goldHi);
      plotVoxel(hx + 2.5, hy - 5, saddleZ + 4.5, 1, 92, 2, goldHi);
      plotVoxel(hx, hy - 3.5, saddleZ + 4.6, 1, 92, 2, gemRed);
    } else if (loadout.helmet === 'H-02') {
      // Plumed Sallet streaming plume
      const plumeCol = hex('#38bdf8') >>> 0;
      drawSweep3D(
        [hx - facing * 2, hy - 4, saddleZ + 3.5],
        [hx - facing * 7, hy - 2 + Math.sin(flapPhase) * 1.5, saddleZ + 3.5],
        1.5,
        0.7,
        92,
        2,
        0,
        plumeCol
      );
    } else if (loadout.helmet === 'H-03') {
      // Eagle Hood beak visor
      const visorCol = helmetRamp[0];
      drawSweep3D(
        [hx + facing * 1, hy - 1, saddleZ + 4],
        [hx + facing * 4.5, hy, saddleZ + 4],
        1.3,
        0.5,
        92,
        2,
        0,
        visorCol
      );
    }
  }

  // Render Left-Hand Elemental Relic at the solved 3D handN/handF joint
  const farHand = riderSkel.joints.handF;
  if (farHand) {
    const lhx = footX + farHand[0] * facing * R_SCALE;
    const lhy = footY + farHand[1] * R_SCALE;
    const gemHex =
      Object.values(GEM_CATALOG).find((g) => g.element === loadout.leftHandElement)?.hex ??
      '#38bdf8';
    const gemColor = hex(gemHex) >>> 0;
    const relicFrameRamp =
      MATERIAL_ARMOUR_RAMPS[loadout.leftHandMaterial] ?? MATERIAL_ARMOUR_RAMPS['MAT-02'];

    if (loadout.leftHandForm === 'LH-01') {
      // Elemental Heraldic Shield on arm
      drawSphere3D([lhx, lhy + 1, saddleZ + 4.2], 3.5, 93, 2, relicFrameRamp[1]);
      drawSphere3D([lhx, lhy + 1, saddleZ + 4.9], 2.1, 93, 2, gemColor);
    } else if (loadout.leftHandForm === 'LH-02') {
      // Floating Elemental Focus Orbs (twin orbit hint)
      drawSphere3D(
        [lhx - facing * 3, lhy - 4 + Math.sin(flapPhase * 1.3) * 1.5, saddleZ + 4.6],
        2.4,
        93,
        2,
        gemColor
      );
      drawSphere3D(
        [lhx + facing * 3.5, lhy + 2 - Math.sin(flapPhase * 1.3) * 1.5, saddleZ + 4.2],
        1.6,
        93,
        2,
        gemColor
      );
    } else if (loadout.leftHandForm === 'LH-03') {
      // Elemental Staff
      drawSweep3D(
        [lhx, lhy + 5, saddleZ + 1],
        [lhx + facing * 2, lhy - 9, saddleZ + 1],
        0.8,
        0.8,
        93,
        2,
        0,
        relicFrameRamp[1]
      );
      drawSphere3D([lhx + facing * 2, lhy - 10, saddleZ + 1.8], 2.2, 93, 2, gemColor);
    } else {
      // Elemental Javelin
      drawSweep3D(
        [lhx - facing * 5, lhy + 1, saddleZ + 1],
        [lhx + facing * 4, lhy - 1, saddleZ + 1],
        0.65,
        0.55,
        93,
        2,
        0,
        relicFrameRamp[1]
      );
      drawSweep3D(
        [lhx + facing * 3, lhy - 1, saddleZ + 1.4],
        [lhx + facing * 9, lhy - 2.5, saddleZ + 1.4],
        0.95,
        0.35,
        93,
        2,
        0,
        gemColor
      );
    }
  }
}

// ============================================================================
// 4. CEL-SHADING, AXIS-Y PROCEDURAL SHADERS & SILHOUETTE INK FINISH PASS
// ============================================================================

function finishDragonRigToImageData(params: {
  dragon: DragonEntity;
  hitFlash: boolean;
  animTime: number;
  imgData: ImageData;
}): { minX: number; minY: number; maxX: number; maxY: number; allPixels: number[] } {
  const { dragon, hitFlash, animTime, imgData } = params;
  const pfxProfile = DRAGON_COLOR_PIXELFX[dragon.color];
  const secondarySlot = dragon.secondaryColor ?? dragon.dormantColor ?? 'Y-C02';
  const secondarySpec = DRAGON_COLOR_PIXELFX[secondarySlot] ?? DRAGON_COLOR_PIXELFX['Y-C02'];

  // Build 4-step cel-shading ramps (lit -> mid-lit -> mid-dark -> shadow) from the 9-step PixelFX palette
  const p = pfxProfile.palette;
  const sp = secondarySpec.palette;
  const SHELL = [
    hex(p[7]) >>> 0,
    hex(p[5]) >>> 0,
    hex(p[3]) >>> 0,
    hex(p[1]) >>> 0,
  ];
  const CORE = [
    hex(p[6]) >>> 0,
    hex(p[4]) >>> 0,
    hex(p[2]) >>> 0,
    hex(p[0]) >>> 0,
  ];
  const STRIPE_SHELL = [
    hex(sp[7]) >>> 0,
    hex(sp[5]) >>> 0,
    hex(sp[3]) >>> 0,
    hex(sp[1]) >>> 0,
  ];

  const isLightning = dragon.color === 'Y-C03';
  const isDarkPitch = dragon.color === 'Y-R02';
  const isGhost = dragon.color === 'Y-R04';
  const isSkeleton = dragon.color === 'Y-M01';
  const isStarVoid = dragon.color === 'Y-M02';
  const isMetal = dragon.color === 'Y-M03';
  const isTigerStripe = dragon.color === 'Y-M04';
  const isDemon = dragon.color === 'Y-P02';

  const colorSpec = COLOR_CATALOG[dragon.color];
  const secColorSpec = COLOR_CATALOG[secondarySlot] ?? COLOR_CATALOG['Y-C02'];
  const INK = isStarVoid
    ? (hex('#B8B5FF') >>> 0)
    : (hex(colorSpec.outlineHex) >>> 0);
  const GREY4_RAMP = [
    INK,
    hex(colorSpec.primaryHex) >>> 0,
    hex(colorSpec.highlightHex) >>> 0,
    hex(colorSpec.accentHex) >>> 0,
  ];
  const GREY4_STRIPE_RAMP = [
    INK,
    hex(secColorSpec.primaryHex) >>> 0,
    hex(secColorSpec.highlightHex) >>> 0,
    hex(secColorSpec.accentHex) >>> 0,
  ];
  const SEAM = hex(p[1]) >>> 0;
  const WHITE = hex('#ffffff') >>> 0;
  const STAR_LAVENDER = hex('#B8B5FF') >>> 0;
  const BONE_GAP = hex('#121016') >>> 0;
  const ARC_VEIN = hex('#FFFFB8') >>> 0;
  const OIL_GLINT = hex('#9B5DE5') >>> 0;
  const MAGMA_CRACK = hex('#FF5400') >>> 0;

  // 1. Quantize lighting tones per pixel (or recover 4-Colour Grey template tones for Mat === 3)
  for (let k = 0; k < touched.length; k++) {
    const idx = touched[k];
    if (Mat[idx] === 2 && DirectCol[idx] !== 0) {
      OutCol[idx] = hitFlash ? WHITE : DirectCol[idx];
      continue;
    }

    const wx = WX[idx];
    const wy = WY[idx];
    const part = Part[idx];
    const is4GreyTemplate = Mat[idx] === 3;
    const greyTone = is4GreyTemplate ? Math.max(0, Math.min(3, Math.round(Tone[idx]))) : -1;

    // 4-Colour Grey Tone 0 ('0'): Native 1px dark outline & deep shadow crease -> Matrix INK
    if (is4GreyTemplate && greyTone === 0) {
      OutCol[idx] = hitFlash ? WHITE : INK;
      continue;
    }

    const v = is4GreyTemplate
      ? greyTone === 3
        ? 0.85
        : greyTone === 2
        ? 0.45
        : 0.1
      : Tone[idx];

    // Skeleton (Y-M01) rib-cage & spine gaps inside torso/neck (`ribMask`)
    if (
      isSkeleton &&
      part >= 10 &&
      part <= 35 &&
      Math.abs(wy) < 6 &&
      ((wx + 100) % 3 === 0)
    ) {
      OutCol[idx] = BONE_GAP;
      continue;
    }

    // Star Void (Y-M02) cosmic starfield shader inside silhouette (`starfield`)
    if (isStarVoid) {
      const starHash = ((wx * 73856093) ^ (wy * 19349663)) & 255;
      const twinkle = Math.floor(animTime * 5 + wx * 0.3) & 3;
      if (starHash < 10 && twinkle === 0) {
        OutCol[idx] = WHITE;
        continue;
      } else if (starHash >= 10 && starHash < 22) {
        OutCol[idx] = STAR_LAVENDER;
        continue;
      }
    }

    // Far-side limbs/wings (parts 50..69) get dimmed by 1 tone step for depth readability
    const isFarLimb = part >= 50 && part < 70;
    let toneStep = is4GreyTemplate
      ? greyTone === 3
        ? 0
        : greyTone === 2
        ? 1
        : 2
      : v > 0.62
      ? 0
      : v > 0.25
      ? 1
      : v > -0.15
      ? 2
      : 3;
    if (isFarLimb) toneStep = Math.min(3, toneStep + 1);

    if (hitFlash) {
      OutCol[idx] = WHITE;
      continue;
    }

    // Lightning (Y-C03) 1px yellow static spark jumping along dorsal ridge (`arcVeins`)
    if (
      isLightning &&
      toneStep === 0 &&
      ((wx + Math.floor(animTime * 12) + 100) % 11 === 0)
    ) {
      OutCol[idx] = ARC_VEIN;
      continue;
    }

    // Dark (Y-R02) 1px iridescent violet highlight along top scale contour (`oilGlint`)
    if (isDarkPitch && toneStep === 0 && wy < -1) {
      OutCol[idx] = OIL_GLINT;
      continue;
    }

    // Metal (Y-M03) anisotropic chrome specular reflection bar (`specularSweep`)
    if (isMetal && (v > 0.72 || ((wx + wy * 2 + Math.floor(animTime * 4)) % 9 === 0 && v > 0.2))) {
      OutCol[idx] = WHITE;
      continue;
    }

    // Demon (Y-P02) glowing orange #FF5400 lava fissures across obsidian scales (`magmaCracks`)
    if (isDemon && !isFarLimb && ((wx * 3 + wy * 5 + 200) % 14 === 0)) {
      OutCol[idx] = MAGMA_CRACK;
      continue;
    }

    // Dual-Element (Y-M04) 1-bit diagonal band shader (`tigerStripe`)
    if (isTigerStripe && (Mat[idx] === 0 || is4GreyTemplate)) {
      const band = Math.floor((wx * 0.85 + wy * 0.65) / 3.2);
      if (Math.abs(band) % 2 === 1) {
        OutCol[idx] = is4GreyTemplate ? GREY4_STRIPE_RAMP[greyTone] : STRIPE_SHELL[toneStep];
        continue;
      }
    }

    if (is4GreyTemplate) {
      OutCol[idx] = GREY4_RAMP[greyTone];
      continue;
    }

    const ramp = Mat[idx] === 1 ? CORE : SHELL;
    OutCol[idx] = ramp[toneStep];
  }

  // 2. Internal part seams & depth-jump ink lines (exact pixelfx/rig.js technique; skipped for native 4-grey templates)
  for (let k = 0; k < touched.length; k++) {
    const i = touched[k];
    if (Mat[i] === 3) continue;
    for (const d of [1, RW]) {
      const j = i + d;
      if (Part[j] === 0 || Part[j] === Part[i] || Mat[j] === 3) continue;
      const far = Zb[i] < Zb[j] ? i : j;
      const dz = Math.abs(Zb[i] - Zb[j]);
      if (dz > 2.4) {
        OutCol[far] = INK;
      } else if (dz > 1.1 && Mat[far] !== 2) {
        OutCol[far] = SEAM;
      }
    }
  }

  // 3. 1px Outer Silhouette Ink Ring + Bounding Box Tracking (skipped for Mat === 3 which has its own 1px '0' outline)
  const ring: number[] = [];
  for (let k = 0; k < touched.length; k++) {
    const i = touched[k];
    if (Mat[i] === 3) continue;
    for (const d of [-1, 1, -RW, RW]) {
      const j = i + d;
      if (Part[j] === 0 && OutCol[j] === 0) {
        OutCol[j] = INK;
        ring.push(j);
      }
    }
  }

  // Write touched + ring pixels into ImageData RGBA buffer (and optional WorkbookSandMatrix cellular grid)
  const data32 = new Uint32Array(imgData.data.buffer);
  let minX = RW;
  let minY = RH;
  let maxX = 0;
  let maxY = 0;

  const allPixels = touched.concat(ring);
  for (let k = 0; k < allPixels.length; k++) {
    const idx = allPixels[k];
    const sx = idx % RW;
    const sy = (idx / RW) | 0;
    if (sx < minX) minX = sx;
    if (sx > maxX) maxX = sx;
    if (sy < minY) minY = sy;
    if (sy > maxY) maxY = sy;

    let col = OutCol[idx];
    if (isGhost && col !== INK) {
      // Ghost (Y-R04) 50% checkerboard transparency (`(sx ^ sy) & 1`) with pale ectoplasm rim (`alphaDither`)
      const alpha = ((sx ^ sy) & 1) === 1 ? 140 : 210;
      col = (col & 0x00ffffff) | (alpha << 24);
    }
    data32[idx] = col;
  }

  // Clean up ring pixels in OutCol
  for (let k = 0; k < ring.length; k++) {
    OutCol[ring[k]] = 0;
  }

  return { minX, minY, maxX, maxY, allPixels };
}

// ============================================================================
// 5. DRAGONHEAD & JAW RIG HELPER (AXIS Z: HORNED, FRILLED, HEAVY MAW, CRESTED)
// ============================================================================

function drawRiggedDragonHead3D(params: {
  neckEnd: Vec3;
  headDirAngle: number;
  facingDir: 1 | -1;
  dragon: DragonEntity;
  jawGlowProgress: number;
  isCrouching: boolean;
}) {
  const { neckEnd, headDirAngle, facingDir, dragon, jawGlowProgress, isCrouching } = params;
  const isNoble = BODY_CATALOG[dragon.body].isNoble;
  const ca = Math.cos(headDirAngle);
  const sa = Math.sin(headDirAngle);
  // Normal pointing "up" relative to head trajectory; keep dorsal crest upright
  const upSign = ca >= -0.2 ? 1 : -1;
  const ux = sa * upSign;
  const uy = -ca * upSign;

  const headTemplate = isNoble
    ? NOBLE_HEAD_4GREY_SPRITES[dragon.head]
    : DRAGON_HEAD_4GREY_SPRITES[dragon.head];
  const jawDropPx = Math.round(
    (jawGlowProgress * 2.0 + (isCrouching ? 1.5 : 0)) * (isNoble ? 1.6 : 1.0)
  );
  const headZ = neckEnd[2] + 3.2;

  // Stamp the 4-Colour Grey Axis-Z Head Sprite (`Z-01`..`Z-04`, Common or Noble) recovered by the 4-Axis Dragon Matrix
  if (Math.abs(sa) < 0.08) {
    // 1:1 crisp integer pixel stamp when head trajectory is horizontal
    const baseNx = Math.round(neckEnd[0]);
    const baseNy = Math.round(neckEnd[1]);
    for (let hr = 0; hr < headTemplate.height; hr++) {
      const line = headTemplate.grid[hr];
      for (let hc = 0; hc < headTemplate.width; hc++) {
        const tone = parse4GreyChar(line[hc]);
        if (tone === null) continue;
        const isLowerJaw =
          hr >= headTemplate.jawSplitRow && hc >= headTemplate.jawSplitMinCol;
        const dx = (hc - headTemplate.neckPivotX) * facingDir;
        const dy = hr - headTemplate.neckPivotY + (isLowerJaw ? jawDropPx : 0);
        plotVoxel(
          baseNx + dx,
          baseNy + dy,
          headZ + (tone === 3 ? 0.4 : 0),
          tone,
          isLowerJaw ? 41 : 40,
          3
        );
      }
    }
  } else {
    // Inverse-mapped rotation stamp for 360-degree Noble loop trajectories (zero pixel gaps)
    const maxRadius = Math.max(headTemplate.width, headTemplate.height) + 4;
    const baseNx = neckEnd[0];
    const baseNy = neckEnd[1];
    for (let dy = -maxRadius; dy <= maxRadius; dy++) {
      for (let dx = -maxRadius; dx <= maxRadius; dx++) {
        // Project (dx, dy) onto head forward vector (ca, sa) and upward vector (ux, uy)
        const forward = dx * ca + dy * sa;
        const down = -(dx * ux + dy * uy);
        const hc = Math.round(forward + headTemplate.neckPivotX);
        if (hc < 0 || hc >= headTemplate.width) continue;
        let hr = Math.round(down + headTemplate.neckPivotY);
        if (hr >= headTemplate.jawSplitRow && hc >= headTemplate.jawSplitMinCol) {
          hr -= jawDropPx;
        }
        if (hr < 0 || hr >= headTemplate.height) continue;
        const tone = parse4GreyChar(headTemplate.grid[hr][hc]);
        if (tone === null) continue;
        const isLowerJaw =
          hr >= headTemplate.jawSplitRow && hc >= headTemplate.jawSplitMinCol;
        plotVoxel(
          baseNx + dx,
          baseNy + dy,
          headZ + (tone === 3 ? 0.4 : 0),
          tone,
          isLowerJaw ? 41 : 40,
          3
        );
      }
    }
  }

  const headScale = isNoble ? 1.85 : 1.0;
  const cranium: Vec3 = [
    neckEnd[0] + ca * 3.5 * headScale,
    neckEnd[1] + sa * 3.5 * headScale,
    neckEnd[2] + 1.2,
  ];
  const snout: Vec3 = [
    cranium[0] + ca * 6.5 * headScale + ux * 0.6 * headScale,
    cranium[1] + sa * 6.5 * headScale + uy * 0.6 * headScale,
    cranium[2],
  ];
  const jawOpenAngle =
    headDirAngle + (0.22 + jawGlowProgress * 0.45 + (isCrouching ? 0.35 : 0)) * upSign;
  const jawLen = (dragon.head === 'Z-03' ? 7.2 : 5.8) * headScale;
  const jawTip: Vec3 = [
    cranium[0] + Math.cos(jawOpenAngle) * jawLen,
    cranium[1] + Math.sin(jawOpenAngle) * jawLen,
    cranium[2] - 0.3,
  ];

  const whiteCol = hex('#ffffff') >>> 0;

  // Angel Dragon (Y-P01) floating golden Halo above cranium
  if (dragon.color === 'Y-P01') {
    const haloCol = hex('#fef08a') >>> 0;
    const hcx = cranium[0] + ux * 9.5 * headScale;
    const hcy = cranium[1] + uy * 9.5 * headScale;
    for (let a = 0; a < Math.PI * 2; a += 0.3) {
      plotVoxel(
        hcx + Math.cos(a) * 4.5 * headScale,
        hcy + Math.sin(a) * 1.8 * headScale,
        cranium[2] + 5,
        1,
        44,
        2,
        haloCol
      );
    }
  }

  // Demon Dragon (Y-P02) curved brimstone horns
  if (dragon.color === 'Y-P02') {
    const brimCol = hex('#fb7185') >>> 0;
    drawSweep3D(
      [cranium[0] + ux * 3.5 * headScale, cranium[1] + uy * 3.5 * headScale, cranium[2] + 4],
      [
        cranium[0] + ca * 4 * headScale + ux * 8.5 * headScale,
        cranium[1] + sa * 4 * headScale + uy * 8.5 * headScale,
        cranium[2] + 4,
      ],
      1.5 * headScale,
      0.5 * headScale,
      44,
      2,
      0,
      brimCol
    );
  }

  if (jawGlowProgress > 0.55) {
    const mouthCore: Vec3 = [
      (snout[0] + jawTip[0]) * 0.5,
      (snout[1] + jawTip[1]) * 0.5,
      cranium[2] + 4,
    ];
    drawSphere3D(mouthCore, (0.8 + (jawGlowProgress - 0.55) * 2.0) * headScale, 46, 2, whiteCol);
  }
}

export const DRAGON_RIG_BASE_PIXEL_SCALE = 1.85;

export interface DragonMouthPose {
  mouthX: number;
  mouthY: number;
  headDirAngle: number;
  scale: number;
  pixelScale: number;
  localMouthX: number;
  localMouthY: number;
}

/**
 * Pure, single-source-of-truth calculation of any dragon's exact arena-space mouth/muzzle
 * emission point and head flow angle (`headDirAngle`), matching `drawModularDragonAndRider`
 * and `drawRiggedDragonHead3D` down to the sub-pixel across:
 * - All 4 Wingless Noble Loop bodies (`X-N01..X-N04`): aligned along full 360-degree `pitchAngle`
 * - All 4 Common Winged bodies (`X-C01` Drake, `X-C02` Dragon, `X-C03` Wyvern, `X-C04` Rampant):
 *   matching each body's exact raised/horizontal neck posture, level scale, crouch, and flap squash
 * - All 4 Axis-Z Head types (`Z-01..Z-04`)
 */
export function computeDragonMouthPose(params: {
  x: number;
  y: number;
  facing: 1 | -1;
  pitchAngle: number;
  dragon: Pick<DragonEntity, 'body' | 'head' | 'level'>;
  isCrouching?: boolean;
  jawGlowProgress?: number;
  squashX?: number;
  squashY?: number;
}): DragonMouthPose {
  const {
    x,
    y,
    facing,
    pitchAngle,
    dragon,
    isCrouching = false,
    jawGlowProgress = 0.7,
    squashX = 1,
    squashY = 1,
  } = params;

  const scale = calculateDragonScale(dragon.level);
  const pixelScale = DRAGON_RIG_BASE_PIXEL_SCALE * scale;
  const bodySpec = BODY_CATALOG[dragon.body];

  let neckX = 0;
  let neckY = 0;
  let headDirAngle = pitchAngle;

  if (bodySpec.isNoble) {
    // Noble loop dragon head pivots at localSpine[0] = (0, 0) oriented along `pitchAngle`
    neckX = 0;
    neckY = 0;
    headDirAngle = pitchAngle;
  } else {
    const f = facing;
    const crouchY = isCrouching ? 3.5 : 0;
    const isRampant = dragon.body === 'X-C04';
    // Exact match to `neck2` in drawModularDragonAndRider
    neckX = (isRampant ? 12 : 15) * f;
    neckY = (isRampant ? -12 : -7) + crouchY;
    headDirAngle = f === 1 ? 0 : Math.PI;
  }

  const ca = Math.cos(headDirAngle);
  const sa = Math.sin(headDirAngle);
  const upSign = ca >= -0.2 ? 1 : -1;
  const ux = sa * upSign;
  const uy = -ca * upSign;

  // Exact match to `cranium`, `snout`, and `jawTip` in drawRiggedDragonHead3D
  const craniumX = neckX + ca * 3.5;
  const craniumY = neckY + sa * 3.5;
  const snoutX = craniumX + ca * 6.5 + ux * 0.6;
  const snoutY = craniumY + sa * 6.5 + uy * 0.6;

  const jawOpenAngle =
    headDirAngle + (0.22 + jawGlowProgress * 0.45 + (isCrouching ? 0.35 : 0)) * upSign;
  const jawLen = dragon.head === 'Z-03' ? 7.2 : 5.8;
  const jawTipX = craniumX + Math.cos(jawOpenAngle) * jawLen;
  const jawTipY = craniumY + Math.sin(jawOpenAngle) * jawLen;

  // Center of open jaws nudged slightly past the front teeth so breath emits cleanly from mouth
  const localMouthX = (snoutX + jawTipX) * 0.5 + ca * 1.6;
  const localMouthY = (snoutY + jawTipY) * 0.5 + sa * 1.6;

  return {
    mouthX: x + localMouthX * pixelScale * squashX,
    mouthY: y + localMouthY * pixelScale * squashY,
    headDirAngle,
    scale,
    pixelScale,
    localMouthX,
    localMouthY,
  };
}

// ============================================================================
// 5B. COMMON DRAGON ANATOMY SPECS & RAMPANT CLAW / WYVERN STINGER EVALUATORS
// ============================================================================

export interface CommonDragonAnatomySpec {
  body: DragonEntity['body'];
  hindLegCount: 0 | 2;
  foreLegCount: 0 | 2;
  totalLegs: 0 | 2 | 4;
  groundedFourLegs: boolean;
  rearingUpright: boolean;
  hasFrontClawAttack: boolean;
  hasRearStingerAttack: boolean;
  tailSegmentCount: number;
  wingArchetype:
    | 'ARMORED_PINION'
    | 'ROYAL_BROAD_BAT'
    | 'SWEPT_WING_ARM'
    | 'HERALDIC_MANTLE'
    | 'WINGLESS_NOBLE';
}

/**
 * Pure, deterministic anatomical specification for all dragon bodies,
 * codifying the 4 distinct Common Winged silhouettes:
 * - X-C01 Drake: 2 heavy bipedal hind legs, 0 forelegs, compact armored pinion wings
 * - X-C02 Dragon: 4 grounded quadruped legs (2 hind + 2 fore planted on ground), royal broad bat wings
 * - X-C03 Wyvern: 2 agile hind legs, 0 forelegs, swept wing-arms + 9-segment trailing tail with rear stinger attack
 * - X-C04 Rampant: 4 legs standing upright on 2 hind legs, high heraldic mantle wings + front-leg claw attack
 */
export function getCommonDragonAnatomySpec(
  body: DragonEntity['body']
): CommonDragonAnatomySpec {
  switch (body) {
    case 'X-C01': // Drake: 2 legs
      return {
        body,
        hindLegCount: 2,
        foreLegCount: 0,
        totalLegs: 2,
        groundedFourLegs: false,
        rearingUpright: false,
        hasFrontClawAttack: false,
        hasRearStingerAttack: false,
        tailSegmentCount: 5,
        wingArchetype: 'ARMORED_PINION',
      };
    case 'X-C02': // Dragon: 4 legs on the ground
      return {
        body,
        hindLegCount: 2,
        foreLegCount: 2,
        totalLegs: 4,
        groundedFourLegs: true,
        rearingUpright: false,
        hasFrontClawAttack: false,
        hasRearStingerAttack: false,
        tailSegmentCount: 6,
        wingArchetype: 'ROYAL_BROAD_BAT',
      };
    case 'X-C03': // Wyvern: 2 legs + long trailing stinger tail
      return {
        body,
        hindLegCount: 2,
        foreLegCount: 0,
        totalLegs: 2,
        groundedFourLegs: false,
        rearingUpright: false,
        hasFrontClawAttack: false,
        hasRearStingerAttack: true,
        tailSegmentCount: 9,
        wingArchetype: 'SWEPT_WING_ARM',
      };
    case 'X-C04': // Rampant: 4 legs standing on 2 hind legs + front claw attack
      return {
        body,
        hindLegCount: 2,
        foreLegCount: 2,
        totalLegs: 4,
        groundedFourLegs: false,
        rearingUpright: true,
        hasFrontClawAttack: true,
        hasRearStingerAttack: false,
        tailSegmentCount: 5,
        wingArchetype: 'HERALDIC_MANTLE',
      };
    default:
      return {
        body,
        hindLegCount: body === 'X-N01' ? 2 : 0,
        foreLegCount: body === 'X-N01' || body === 'X-N04' ? 2 : 0,
        totalLegs: body === 'X-N01' ? 4 : body === 'X-N04' ? 2 : 0,
        groundedFourLegs: false,
        rearingUpright: false,
        hasFrontClawAttack: false,
        hasRearStingerAttack: false,
        tailSegmentCount: NOBLE_SPINE_JOINT_COUNT,
        wingArchetype: 'WINGLESS_NOBLE',
      };
  }
}

function wrapArenaDeltaX(
  fromX: number,
  toX: number,
  arenaW: number,
  disableWrap = false
): number {
  let dx = toX - fromX;
  if (!disableWrap && arenaW > 0) {
    if (dx > arenaW * 0.5) dx -= arenaW;
    if (dx < -arenaW * 0.5) dx += arenaW;
  }
  return dx;
}

export interface RampantClawAttackEvaluation {
  canStrike: boolean;
  hit: boolean;
  clawOriginX: number;
  clawOriginY: number;
  signedForwardDx: number;
  dy: number;
  reachPx: number;
  damage: number;
  poiseDamage: number;
  knockbackVx: number;
  knockbackVy: number;
  cooldownSec: number;
}

/**
 * Pure, deterministic evaluator for the Rampant (`X-C04`) front-leg claw attack.
 * Rampant stands upright on its 2 hind legs and slashes opponents IN FRONT of it
 * using its 2 raised front legs.
 */
export function evaluateRampantClawAttack(params: {
  attackerX: number;
  attackerY: number;
  attackerFacing: 1 | -1;
  attackerDragon: Pick<DragonEntity, 'body' | 'level'>;
  targetX: number;
  targetY: number;
  targetRadius?: number;
  arenaW?: number;
  disableHorizontalWrap?: boolean;
}): RampantClawAttackEvaluation {
  const {
    attackerX,
    attackerY,
    attackerFacing,
    attackerDragon,
    targetX,
    targetY,
    targetRadius = 24,
    arenaW = 1200,
    disableHorizontalWrap = false,
  } = params;

  const scale = calculateDragonScale(attackerDragon.level);
  const pixelScale = DRAGON_RIG_BASE_PIXEL_SCALE * scale;
  const clawOriginX = attackerX + attackerFacing * 17 * pixelScale;
  const clawOriginY = attackerY - 5.5 * pixelScale;
  const canStrike = attackerDragon.body === 'X-C04';

  const dx = wrapArenaDeltaX(attackerX, targetX, arenaW, disableHorizontalWrap);
  const signedForwardDx = dx * attackerFacing;
  const dy = targetY - clawOriginY;
  const reachPx = 76 * scale + targetRadius;
  const verticalSpanPx = 54 * scale + targetRadius * 0.65;

  const hit =
    canStrike &&
    signedForwardDx >= -4 * scale &&
    signedForwardDx <= reachPx &&
    Math.abs(dy) <= verticalSpanPx;

  return {
    canStrike,
    hit,
    clawOriginX,
    clawOriginY,
    signedForwardDx,
    dy,
    reachPx,
    damage: Math.round(18 + attackerDragon.level * 2.5),
    poiseDamage: 28,
    knockbackVx: attackerFacing * 245,
    knockbackVy: -115,
    cooldownSec: 0.85,
  };
}

export interface WyvernStingerAttackEvaluation {
  canStrike: boolean;
  hit: boolean;
  stingerOriginX: number;
  stingerOriginY: number;
  signedRearDx: number;
  dy: number;
  reachPx: number;
  damage: number;
  poiseDamage: number;
  status: 'CORRODE';
  knockbackVx: number;
  knockbackVy: number;
  cooldownSec: number;
}

/**
 * Pure, deterministic evaluator for the Wyvern (`X-C03`) rear tail-stinger attack.
 * The Wyvern has 2 legs and a long 9-segment trailing tail tipped with a barbed stinger
 * that lashes out against opponents BEHIND the Wyvern.
 */
export function evaluateWyvernStingerAttack(params: {
  attackerX: number;
  attackerY: number;
  attackerFacing: 1 | -1;
  attackerDragon: Pick<DragonEntity, 'body' | 'level'>;
  targetX: number;
  targetY: number;
  targetRadius?: number;
  arenaW?: number;
  disableHorizontalWrap?: boolean;
}): WyvernStingerAttackEvaluation {
  const {
    attackerX,
    attackerY,
    attackerFacing,
    attackerDragon,
    targetX,
    targetY,
    targetRadius = 24,
    arenaW = 1200,
    disableHorizontalWrap = false,
  } = params;

  const scale = calculateDragonScale(attackerDragon.level);
  const pixelScale = DRAGON_RIG_BASE_PIXEL_SCALE * scale;
  const stingerOriginX = attackerX - attackerFacing * 52 * pixelScale;
  const stingerOriginY = attackerY + 1.5 * pixelScale;
  const canStrike = attackerDragon.body === 'X-C03';

  const dx = wrapArenaDeltaX(attackerX, targetX, arenaW, disableHorizontalWrap);
  // Positive when target is BEHIND the Wyvern
  const signedRearDx = -dx * attackerFacing;
  const dy = targetY - attackerY;
  const reachPx = 122 * scale + targetRadius;
  const verticalSpanPx = 56 * scale + targetRadius * 0.65;

  const hit =
    canStrike &&
    signedRearDx >= 10 * scale &&
    signedRearDx <= reachPx &&
    Math.abs(dy) <= verticalSpanPx;

  return {
    canStrike,
    hit,
    stingerOriginX,
    stingerOriginY,
    signedRearDx,
    dy,
    reachPx,
    damage: Math.round(16 + attackerDragon.level * 2.2),
    poiseDamage: 24,
    status: 'CORRODE',
    knockbackVx: -attackerFacing * 235,
    knockbackVy: -95,
    cooldownSec: 0.9,
  };
}

/**
 * Internal 3D IK Skeletal Rig builder for the 4 Common Winged Dragons
 * (`X-C01` Drake, `X-C02` Dragon, `X-C03` Wyvern, `X-C04` Rampant).
 */
function rasterizeCommonWingedDragonRig3D(params: {
  facing: 1 | -1;
  pitchAngle: number;
  animTime: number;
  flapPhase: number;
  dragon: DragonEntity;
  loadout: RiderLoadout | null;
  isCrouching: boolean;
  jawGlowProgress: number;
  hitFlash: boolean;
  weaponSpinAngle?: number;
  weaponThrownOutOfHand?: boolean;
  clawSlashPhase?: number;
  stingerStrikePhase?: number;
  hideHelmet?: boolean;
  riderRoyal?: RoyalPerson | null;
  riderRace?: number;
  riderElement?: string;
}) {
  const {
    facing: f,
    pitchAngle,
    animTime,
    flapPhase,
    dragon,
    loadout,
    isCrouching,
    jawGlowProgress,
    hitFlash,
    weaponSpinAngle,
    weaponThrownOutOfHand,
    clawSlashPhase = 0,
    stingerStrikePhase = 0,
    hideHelmet = false,
    riderRoyal = null,
    riderRace,
    riderElement,
  } = params;

  void animTime;
  const crouchY = isCrouching ? 3.5 : 0;
  const isWyvern = dragon.body === 'X-C03';
  const isRampant = dragon.body === 'X-C04';

  const colorSpec = COLOR_CATALOG[dragon.color];
  const accentCol = hex(colorSpec.accentHex) >>> 0;
  const wingLift = Math.sin(flapPhase);

  // ALL 4 COMMON WINGED BODIES (`X-C01` Drake, `X-C02` Dragon, `X-C03` Wyvern, `X-C04` Rampant)
  // render from their canonical 4-Colour Grey Base Body + 4-Colour Grey Axis-Z Head (`Z-01`..`Z-04`),
  // dynamically recovered by the 4-Axis Dragon Matrix across all 14 elemental palettes & scale shaders!
  const commonId = (
    dragon.body === 'X-C01' ||
    dragon.body === 'X-C02' ||
    dragon.body === 'X-C03' ||
    dragon.body === 'X-C04'
      ? dragon.body
      : 'X-C02'
  ) as 'X-C01' | 'X-C02' | 'X-C03' | 'X-C04';
  const bodyTemplate = COMMON_BODY_4GREY_SPRITES[commonId];
  const separatedTemplate = SEPARATED_WINGED_DRAGON_SPRITES[commonId];
  const slashPulse =
    isRampant && clawSlashPhase > 0
      ? Math.sin(Math.min(1, clawSlashPhase) * Math.PI)
      : 0;
  const stingerPulse =
    isWyvern && stingerStrikePhase > 0
      ? Math.sin(Math.min(1, stingerStrikePhase) * Math.PI)
      : 0;

  // 1. Stamp the separated wingless body (with inpainted dorsal shoulder back)
  for (let r = 0; r < bodyTemplate.height; r++) {
    const line = separatedTemplate.winglessHeadlessGrid[r];
    for (let c = 0; c < bodyTemplate.width; c++) {
      const tone = parse4GreyChar(line[c]);
      if (tone === null) continue;
      const rawPart = classifyCommonDragonBodyPart(commonId, c, r);
      const part = rawPart === 25 ? 12 : rawPart;

      const clawOffsetX = isRampant && part === 22 ? Math.round(slashPulse * 5.0) : 0;
      const clawOffsetY = isRampant && part === 22 ? Math.round(slashPulse * 2.0) : 0;
      const stingerOffsetX = isWyvern && part === 16 ? -Math.round(stingerPulse * 6.0) : 0;
      const stingerOffsetY = isWyvern && part === 16 ? -Math.round(stingerPulse * 2.0) : 0;

      const wx = (c - bodyTemplate.originX + clawOffsetX + stingerOffsetX) * f;
      const wy = r - bodyTemplate.originY + clawOffsetY + stingerOffsetY + crouchY;
      const wz = part === 20 || part === 22 ? 2.5 : part === 16 ? 2.8 : 1.0;

      plotVoxel(wx, wy, wz, tone, part, 3);
    }
  }

  // 2. Stamp the separated wing around its shoulder hinge (wingPivotX, wingPivotY) with full up-down flap articulation
  const flap = computeWingFlapTransform(flapPhase);
  const px = separatedTemplate.wingPivotX;
  const py = separatedTemplate.wingPivotY;
  const wingZ = flap.scaleY < 0 ? 3.6 : 3.2;

  if (flap.scaleY === 1 && flap.rot === 0 && flap.liftY === 0) {
    for (let r = 0; r < separatedTemplate.height; r++) {
      const line = separatedTemplate.wingGrid[r];
      for (let c = 0; c < separatedTemplate.width; c++) {
        const tone = parse4GreyChar(line[c]);
        if (tone === null) continue;
        if (dragon.propulsion === 'W-W04' && tone === 1 && r > 10) continue;
        const wx = (c - bodyTemplate.originX) * f;
        const wy = r - bodyTemplate.originY + crouchY;
        plotVoxel(wx, wy, wingZ, tone, 25, 3);
      }
    }
  } else {
    const cr = Math.cos(flap.rot);
    const sr = Math.sin(flap.rot);
    const maxR = Math.max(separatedTemplate.width, separatedTemplate.height);
    const tcMin = Math.max(-18, px - maxR);
    const tcMax = Math.min(separatedTemplate.width + 18, px + maxR);
    const trMin = Math.max(-18, py - maxR);
    const trMax = Math.min(separatedTemplate.height + 28, py + maxR);

    for (let tr = trMin; tr <= trMax; tr++) {
      const dy = tr - py - flap.liftY;
      for (let tc = tcMin; tc <= tcMax; tc++) {
        const dx = tc - px;
        const ux = dx * cr + dy * sr;
        const uy = -dx * sr + dy * cr;
        const srcC = Math.round(px + ux);
        const srcR = Math.round(py + uy / flap.scaleY);
        if (
          srcC < 0 ||
          srcC >= separatedTemplate.width ||
          srcR < 0 ||
          srcR >= separatedTemplate.height
        ) {
          continue;
        }
        const tone = parse4GreyChar(separatedTemplate.wingGrid[srcR][srcC]);
        if (tone === null) continue;
        if (dragon.propulsion === 'W-W04' && tone === 1 && srcR > 10) continue;
        const wx = (tc - bodyTemplate.originX) * f;
        const wy = tr - bodyTemplate.originY + crouchY;
        plotVoxel(wx, wy, wingZ, tone, 25, 3);
      }
    }
  }

  // Active Rampant Front-Claw Slash Crescent Arc when striking an enemy ahead
  if (isRampant && clawSlashPhase > 0.05) {
    const arcBaseX = (bodyTemplate.width - bodyTemplate.originX + 2 + slashPulse * 5) * f;
    const arcBaseY = 34 - bodyTemplate.originY + crouchY;
    const arcTop: Vec3 = [arcBaseX + 2 * f, arcBaseY - 9, 5.5];
    const arcMid: Vec3 = [arcBaseX + 6.5 * f, arcBaseY + 1, 5.5];
    const arcBot: Vec3 = [arcBaseX + 1.5 * f, arcBaseY + 11, 5.5];
    drawSweep3D(arcTop, arcMid, 1.1, 1.5, 76, 2, 0, accentCol);
    drawSweep3D(arcMid, arcBot, 1.5, 0.8, 76, 2, 0, accentCol);
  }

  // Active Wyvern Rear Tail-Stinger Venom Strike Flash when lashing an enemy behind
  if (isWyvern && stingerStrikePhase > 0.05) {
    const tipX = (26 - bodyTemplate.originX - stingerPulse * 7) * f;
    const tipY = 12 - bodyTemplate.originY - stingerPulse * 2 + crouchY;
    drawSweep3D(
      [tipX + 4 * f, tipY - 2, 5.5],
      [tipX - 6 * f, tipY + 5, 5.5],
      1.3,
      0.5,
      16,
      2,
      0,
      accentCol
    );
  }

  // Seraphim 6-Wing Array (W-P01) upper golden pinion pair
  if (dragon.propulsion === 'W-P01') {
    const seraphBase: Vec3 = [4 * f, -10 + wingLift * 4 + crouchY, 3.8];
    const seraphTip: Vec3 = [-12 * f, -22 + wingLift * 5 + crouchY, 3.8];
    drawSweep3D(seraphBase, seraphTip, 1.3, 0.5, 25, 0);
  }

  // Stamp the 4-Colour Grey Axis-Z Head (`Z-01`..`Z-04`) onto the exact neck socket
  const neckEnd: Vec3 = [
    (bodyTemplate.neckSocketX - bodyTemplate.originX) * f,
    bodyTemplate.neckSocketY - bodyTemplate.originY + crouchY,
    1.5,
  ];
  const headBaseAngle = f === 1 ? 0 : Math.PI;
  drawRiggedDragonHead3D({
    neckEnd,
    headDirAngle: headBaseAngle,
    facingDir: f,
    dragon,
    jawGlowProgress,
    isCrouching,
  });

  // Mounted PixelFX 3D IK Rider in Saddle
  if (loadout) {
    stampPixelFxRiderIntoBuffer({
      saddleX: bodyTemplate.saddleX * f,
      saddleY: bodyTemplate.saddleY + crouchY,
      saddleZ: 4.5,
      facing: f,
      pitchAngle,
      flapPhase,
      isCrouching,
      loadout,
      hitFlash,
      weaponSpinAngle,
      weaponThrownOutOfHand,
      hideHelmet,
      riderRoyal,
      riderRace,
      riderElement,
    });
  }
}

export interface CommonDragonRigInspection {
  body: DragonEntity['body'];
  hindLegVoxelCount: number;
  foreLegVoxelCount: number;
  stingerVoxelCount: number;
  wingVoxelCount: number;
  hindFootMaxWy: number;
  foreFootMaxWy: number | null;
  foreFootMinWy: number | null;
  foreClawForwardMostWx: number | null;
  tailRearMostWx: number;
  wingOuterSpanWx: number;
  wingMinWy: number;
  wingMaxWy: number;
}

/**
 * Pure, Node-testable 3D voxel buffer inspector that rasterizes a dragon body
 * directly into the rig buffers and measures exact leg counts, ground/rearing
 * foot coordinates, wing spans, Rampant front-claw reach, and Wyvern stinger tail reach.
 */
export function inspectCommonDragonRigParts(params: {
  dragon: DragonEntity;
  facing?: 1 | -1;
  flapPhase?: number;
  animTime?: number;
  isCrouching?: boolean;
  clawSlashPhase?: number;
  stingerStrikePhase?: number;
}): CommonDragonRigInspection {
  const {
    dragon,
    facing = 1,
    flapPhase = 0,
    animTime = 0,
    isCrouching = false,
    clawSlashPhase = 0,
    stingerStrikePhase = 0,
  } = params;

  clearRigBuffers();
  rasterizeCommonWingedDragonRig3D({
    facing,
    pitchAngle: 0,
    animTime,
    flapPhase,
    dragon,
    loadout: null,
    isCrouching,
    jawGlowProgress: 0,
    hitFlash: false,
    clawSlashPhase,
    stingerStrikePhase,
  });

  let hindLegVoxelCount = 0;
  let foreLegVoxelCount = 0;
  let stingerVoxelCount = 0;
  let wingVoxelCount = 0;
  let hindFootMaxWy = -999;
  let foreFootMaxWy = -999;
  let foreFootMinWy = 999;
  let foreClawForwardMostWx = -999;
  let tailRearMostWx = 999;
  let wingMinWx = 999;
  let wingMaxWx = -999;
  let wingMinWy = 999;
  let wingMaxWy = -999;

  for (let k = 0; k < touched.length; k++) {
    const idx = touched[k];
    const p = Part[idx];
    const wx = WX[idx] * facing;
    const wy = WY[idx];

    if (p === 20 || p === 21 || p === 56 || p === 57) {
      hindLegVoxelCount++;
      if (wy > hindFootMaxWy) hindFootMaxWy = wy;
    } else if (p === 22 || p === 23 || p === 58 || p === 59) {
      foreLegVoxelCount++;
      if (wy > foreFootMaxWy) foreFootMaxWy = wy;
      if (wy < foreFootMinWy) foreFootMinWy = wy;
      if (wx > foreClawForwardMostWx) foreClawForwardMostWx = wx;
    } else if (p === 16) {
      stingerVoxelCount++;
      if (wx < tailRearMostWx) tailRearMostWx = wx;
    } else if (p === 11) {
      if (wx < tailRearMostWx) tailRearMostWx = wx;
    } else if (p === 25 || p === 26 || p === 52 || p === 53) {
      wingVoxelCount++;
      if (wx < wingMinWx) wingMinWx = wx;
      if (wx > wingMaxWx) wingMaxWx = wx;
      if (wy < wingMinWy) wingMinWy = wy;
      if (wy > wingMaxWy) wingMaxWy = wy;
    }
  }

  return {
    body: dragon.body,
    hindLegVoxelCount,
    foreLegVoxelCount,
    stingerVoxelCount,
    wingVoxelCount,
    hindFootMaxWy,
    foreFootMaxWy: foreLegVoxelCount > 0 ? foreFootMaxWy : null,
    foreFootMinWy: foreLegVoxelCount > 0 ? foreFootMinWy : null,
    foreClawForwardMostWx: foreLegVoxelCount > 0 ? foreClawForwardMostWx : null,
    tailRearMostWx,
    wingOuterSpanWx: wingVoxelCount > 0 ? wingMaxWx - wingMinWx : 0,
    wingMinWy,
    wingMaxWy,
  };
}

// ============================================================================
// 6. MAIN ENTRY: DRAW MODULAR DRAGON AND RIDER (COMMON IK & NOBLE SNAKE.IO)
// ============================================================================

function evalCatmullRomPoint2D(
  p0: readonly [number, number],
  p1: readonly [number, number],
  p2: readonly [number, number],
  p3: readonly [number, number],
  t: number
): [number, number] {
  const t2 = t * t;
  const t3 = t2 * t;
  const x =
    0.5 *
    (2 * p1[0] +
      (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y =
    0.5 *
    (2 * p1[1] +
      (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return [x, y];
}

interface DenseSerpentineSample {
  x: number;
  y: number;
  s: number;
  tx: number;
  ty: number;
  nx: number;
  ny: number;
}

function rasterizeNobleSerpentineDragonRig3D(params: {
  x: number;
  y: number;
  pitchAngle: number;
  animTime: number;
  flapPhase: number;
  dragon: DragonEntity;
  loadout: RiderLoadout | null;
  isCrouching: boolean;
  jawGlowProgress: number;
  hitFlash: boolean;
  serpentineHistory?: SerpentinePathHistory;
  weaponSpinAngle?: number;
  weaponThrownOutOfHand?: boolean;
  hideHelmet?: boolean;
  riderRoyal?: RoyalPerson | null;
  riderRace?: number;
  riderElement?: string;
}): {
  localSpine: { pos: Vec3; angle: number }[];
  denseSpine: DenseSerpentineSample[];
  neckOffX: number;
  neckOffY: number;
} {
  const {
    x,
    y,
    pitchAngle,
    animTime,
    flapPhase,
    dragon,
    loadout,
    isCrouching,
    jawGlowProgress,
    hitFlash,
    serpentineHistory,
    weaponSpinAngle,
    weaponThrownOutOfHand,
    hideHelmet = false,
    riderRoyal = null,
    riderRace,
    riderElement,
  } = params;

  const scale = calculateDragonScale(dragon.level);
  const colorSpec = COLOR_CATALOG[dragon.color];
  const PIXEL_SCALE = 1.02 * scale;
  const worldSpacing = BASE_NOBLE_SEGMENT_SPACING * 1.85 * scale;

  const worldSpine = serpentineHistory
    ? sampleSerpentineSpine(
        serpentineHistory,
        x,
        y,
        pitchAngle,
        worldSpacing,
        NOBLE_SPINE_JOINT_COUNT,
        animTime,
        1.8 * 1.85 * scale
      )
    : sampleSerpentineSpine(
        createSerpentineHistory(x, y, pitchAngle, worldSpacing, NOBLE_SPINE_JOINT_COUNT),
        x,
        y,
        pitchAngle,
        worldSpacing,
        NOBLE_SPINE_JOINT_COUNT,
        animTime,
        1.8 * 1.85 * scale
      );

  const localSpine: { pos: Vec3; angle: number }[] = worldSpine.map((j, idx) => ({
    pos: [
      (j.x - x) / PIXEL_SCALE,
      (j.y - y) / PIXEL_SCALE,
      (NOBLE_SPINE_JOINT_COUNT - idx) * 0.45,
    ],
    angle: j.angle,
  }));

  const nobleId = (
    dragon.body === 'X-N01' ||
    dragon.body === 'X-N02' ||
    dragon.body === 'X-N03' ||
    dragon.body === 'X-N04'
      ? dragon.body
      : 'X-N01'
  ) as 'X-N01' | 'X-N02' | 'X-N03' | 'X-N04';

  const unwrapped = UNWRAPPED_NOBLE_BODY_4GREY_SPRITES[nobleId];
  const separatedFeatheredSerpent =
    nobleId === 'X-N03' ? SEPARATED_WINGED_DRAGON_SPRITES['X-N03'] : null;

  const headAngle = localSpine[0]?.angle ?? pitchAngle;
  const ca = Math.cos(headAngle);
  const sa = Math.sin(headAngle);
  const facingDir: 1 | -1 = ca >= -0.2 ? 1 : -1;
  const upSign = facingDir;
  const headNx = -sa * upSign;
  const headNy = ca * upSign;

  // Offset the start of the serpentine trunk slightly behind & below neckEnd=(0,0)
  // so the 4-colour grey Noble head seats seamlessly onto the neck socket
  const neckOffX = -3 * ca + 5 * headNx;
  const neckOffY = -3 * sa + 5 * headNy;

  // 1. Subdivide localSpine[0..13] into a smooth 1-voxel-spaced Catmull-Rom curve (denseSpine)
  const ctrlPts: [number, number][] = localSpine.map((j) => [
    j.pos[0] + neckOffX,
    j.pos[1] + neckOffY,
  ]);
  const rawCurve: [number, number][] = [];
  for (let i = 0; i < ctrlPts.length - 1; i++) {
    const p0 = ctrlPts[Math.max(0, i - 1)];
    const p1 = ctrlPts[i];
    const p2 = ctrlPts[i + 1];
    const p3 = ctrlPts[Math.min(ctrlPts.length - 1, i + 2)];
    const subSteps = 16;
    for (let k = 0; k < subSteps; k++) {
      rawCurve.push(evalCatmullRomPoint2D(p0, p1, p2, p3, k / subSteps));
    }
  }
  rawCurve.push(ctrlPts[ctrlPts.length - 1]);

  const resampledPts: [number, number][] = [rawCurve[0]];
  let accArc = 0;
  let nextArc = 1.0;
  for (let i = 1; i < rawCurve.length; i++) {
    const [x0, y0] = rawCurve[i - 1];
    const [x1, y1] = rawCurve[i];
    const ds = Math.hypot(x1 - x0, y1 - y0);
    if (ds < 1e-6) continue;
    while (accArc + ds >= nextArc) {
      const u = (nextArc - accArc) / ds;
      resampledPts.push([x0 + (x1 - x0) * u, y0 + (y1 - y0) * u]);
      nextArc += 1.0;
    }
    accArc += ds;
  }
  if (resampledPts.length < 2) {
    resampledPts.push([
      resampledPts[0][0] - ca * 120,
      resampledPts[0][1] - sa * 120,
    ]);
  }

  const denseN = resampledPts.length;
  const sRatio = (unwrapped.ribbonLength - 1) / Math.max(1, denseN - 1);
  const denseSpine: DenseSerpentineSample[] = new Array(denseN);

  let minBx = 999,
    maxBx = -999,
    minBy = 999,
    maxBy = -999;

  for (let i = 0; i < denseN; i++) {
    const iPrev = Math.max(0, i - 2);
    const iNext = Math.min(denseN - 1, i + 2);
    // Forward tangent (tx, ty) points from tail toward head (direction of flight)
    const dx = resampledPts[iPrev][0] - resampledPts[iNext][0];
    const dy = resampledPts[iPrev][1] - resampledPts[iNext][1];
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;
    // Continuous ventral normal (nx, ny) pointing toward belly (+N)
    const nx = -ty * upSign;
    const ny = tx * upSign;
    const px = resampledPts[i][0];
    const py = resampledPts[i][1];
    denseSpine[i] = {
      x: px,
      y: py,
      s: i * sRatio,
      tx,
      ty,
      nx,
      ny,
    };
    if (px < minBx) minBx = px;
    if (px > maxBx) maxBx = px;
    if (py < minBy) minBy = py;
    if (py > maxBy) maxBy = py;
  }

  // 2. Inverse-map the 4-Colour Grey Unwrapped Serpentine Ribbon along denseSpine
  const pad = 24;
  const x0 = Math.max(-ROX + 2, Math.floor(minBx - pad));
  const x1 = Math.min(RW - ROX - 2, Math.ceil(maxBx + pad));
  const y0 = Math.max(-ROY + 2, Math.floor(minBy - pad));
  const y1 = Math.min(RH - ROY - 2, Math.ceil(maxBy + pad));
  const lastSeg = denseN - 2;

  for (let dy = y0; dy <= y1; dy++) {
    for (let dx = x0; dx <= x1; dx++) {
      let bestDist2 = 23 * 23;
      let bestIdx = -1;
      let bestT = 0;
      let bestRawT = 0;
      let bestCx = 0;
      let bestCy = 0;

      for (let i = 0; i <= lastSeg; i += 2) {
        const p0 = denseSpine[i];
        const p1 = denseSpine[Math.min(denseN - 1, i + 2)];
        const vx = p1.x - p0.x;
        const vy = p1.y - p0.y;
        const segLen2 = vx * vx + vy * vy || 1e-4;
        const rawT = ((dx - p0.x) * vx + (dy - p0.y) * vy) / segLen2;
        const t = Math.max(0, Math.min(1, rawT));
        const cx = p0.x + vx * t;
        const cy = p0.y + vy * t;
        const d2 = (dx - cx) * (dx - cx) + (dy - cy) * (dy - cy);
        if (d2 < bestDist2) {
          bestDist2 = d2;
          bestIdx = i;
          bestT = t;
          bestRawT = rawT;
          bestCx = cx;
          bestCy = cy;
        }
      }

      if (bestIdx < 0) continue;

      const p0 = denseSpine[bestIdx];
      const p1 = denseSpine[Math.min(denseN - 1, bestIdx + 2)];
      const unclampedT =
        (bestIdx === 0 && bestRawT < 0) ||
        (bestIdx >= lastSeg - 1 && bestRawT > 1)
          ? bestRawT
          : bestT;
      const s = p0.s + (p1.s - p0.s) * unclampedT;
      const sIdx = Math.round(s);
      if (sIdx < 0 || sIdx >= unwrapped.ribbonLength) continue;

      const nx = p0.nx + (p1.nx - p0.nx) * bestT;
      const ny = p0.ny + (p1.ny - p0.ny) * bestT;
      const n = (dx - bestCx) * nx + (dy - bestCy) * ny;
      const rIdx = unwrapped.centerRow + Math.round(n);
      if (rIdx < 0 || rIdx >= unwrapped.ribbonHeight) continue;

      const tone = parse4GreyChar(unwrapped.ribbonGrid[rIdx][sIdx]);
      if (tone !== null) {
        plotVoxel(dx, dy, 1.5, tone, 12, 3);
      }
    }
  }

  // Helper to convert ribbon longitudinal coordinate jointS (0..ribbonLength-1) to denseSpine sample
  const sampleAtRibbonS = (jointS: number): DenseSerpentineSample => {
    const idx = Math.min(
      denseN - 1,
      Math.max(
        0,
        Math.round((jointS / Math.max(1, unwrapped.ribbonLength - 1)) * (denseN - 1))
      )
    );
    return denseSpine[idx];
  };

  // 3. Stamp articulated 4-colour grey Front & Hind Legs along their live spine joints (X-N01, X-N02, X-N04)
  const stampNobleLimbAtJoint = (
    limb: NonNullable<typeof unwrapped.frontLeg>,
    jointS: number,
    partId: number
  ) => {
    const sp = sampleAtRibbonS(jointS);
    const socketX = sp.x + sp.nx * 5;
    const socketY = sp.y + sp.ny * 5;
    const maxSpan = Math.max(limb.width, limb.height) + 4;
    const lx0 = Math.max(-ROX + 2, Math.floor(socketX - maxSpan));
    const lx1 = Math.min(RW - ROX - 2, Math.ceil(socketX + maxSpan));
    const ly0 = Math.max(-ROY + 2, Math.floor(socketY - maxSpan));
    const ly1 = Math.min(RH - ROY - 2, Math.ceil(socketY + maxSpan));

    for (let dy = ly0; dy <= ly1; dy++) {
      for (let dx = lx0; dx <= lx1; dx++) {
        const relForward = (dx - socketX) * sp.tx + (dy - socketY) * sp.ty;
        const relVentral = (dx - socketX) * sp.nx + (dy - socketY) * sp.ny;
        const c = Math.round(limb.pivotX + relForward);
        const r = Math.round(limb.pivotY + relVentral);
        if (c < 0 || c >= limb.width || r < 0 || r >= limb.height) continue;
        const tone = parse4GreyChar(limb.grid[r][c]);
        if (tone !== null) {
          plotVoxel(dx, dy, 2.4, tone, partId, 3);
        }
      }
    }
  };

  if (unwrapped.hindLeg) {
    stampNobleLimbAtJoint(unwrapped.hindLeg, unwrapped.hindLegJointS, 20);
  }
  if (unwrapped.frontLeg) {
    stampNobleLimbAtJoint(unwrapped.frontLeg, unwrapped.frontLegJointS, 22);
  }

  // 4. For West Feathered Serpent (`X-N03`), stamp its separated feathered wing at wingJointS with full up-down flap
  if (separatedFeatheredSerpent) {
    const wsp = sampleAtRibbonS(unwrapped.wingJointS);
    const flap = computeWingFlapTransform(flapPhase);
    const cr = Math.cos(flap.rot);
    const sr = Math.sin(flap.rot);
    const px = separatedFeatheredSerpent.wingPivotX;
    const py = separatedFeatheredSerpent.wingPivotY;
    const wingZ = flap.scaleY < 0 ? 3.8 : 3.2;
    const hingeX = wsp.x - wsp.nx * 4;
    const hingeY = wsp.y - wsp.ny * 4;
    const wingSpan = 92;
    const wx0 = Math.max(-ROX + 2, Math.floor(hingeX - wingSpan));
    const wx1 = Math.min(RW - ROX - 2, Math.ceil(hingeX + wingSpan));
    const wy0 = Math.max(-ROY + 2, Math.floor(hingeY - wingSpan));
    const wy1 = Math.min(RH - ROY - 2, Math.ceil(hingeY + wingSpan));

    for (let dy = wy0; dy <= wy1; dy++) {
      for (let dx = wx0; dx <= wx1; dx++) {
        const localForward = (dx - hingeX) * wsp.tx + (dy - hingeY) * wsp.ty;
        const localVentral = (dx - hingeX) * wsp.nx + (dy - hingeY) * wsp.ny;
        const wdx = localForward;
        const wdy = localVentral - flap.liftY;
        const uWingX = wdx * cr + wdy * sr;
        const uWingY = -wdx * sr + wdy * cr;
        const srcC = Math.round(px + uWingX);
        const srcR = Math.round(py + uWingY / flap.scaleY);
        if (
          srcC >= 0 &&
          srcC < separatedFeatheredSerpent.width &&
          srcR >= 0 &&
          srcR < separatedFeatheredSerpent.height
        ) {
          const wingTone = parse4GreyChar(separatedFeatheredSerpent.wingGrid[srcR][srcC]);
          if (wingTone !== null) {
            plotVoxel(dx, dy, wingZ, wingTone, 25, 3);
          }
        }
      }
    }
  }

  // 5. Axis W Noble Aura Trail Clouds along the curved spine
  if (animTime > 0) {
    const auraCol =
      dragon.color === 'Y-P01'
        ? hex('#fef08a') >>> 0
        : dragon.color === 'Y-P02'
        ? hex('#f43f5e') >>> 0
        : hex(colorSpec.accentHex) >>> 0;
    for (const jIdx of [2, 5, 8, 11]) {
      const j = localSpine[jIdx];
      if (!j) continue;
      const ox = Math.cos(animTime * 6 + jIdx * 1.7) * 5.5;
      const oy = Math.sin(animTime * 5 + jIdx * 1.4) * 5.5;
      drawSphere3D(
        [j.pos[0] + ox, j.pos[1] + oy, -2],
        2.8 - jIdx * 0.12,
        75,
        2,
        auraCol
      );
    }
  }

  // 6. Matching 4-Colour Grey Noble Head (`Z-01`..`Z-04`) at neckEnd = (0, 0) aiming along head tangent
  drawRiggedDragonHead3D({
    neckEnd: [0, 0, 2.5],
    headDirAngle: headAngle,
    facingDir,
    dragon,
    jawGlowProgress,
    isCrouching,
  });

  // 7. Mounted PixelFX 3D IK Rider seated on the live spine saddle joint
  if (loadout) {
    const ssp = sampleAtRibbonS(unwrapped.saddleJointS);
    const sx = ssp.x - ssp.nx * 8;
    const sy = ssp.y - ssp.ny * 8;
    const saddleAngle = Math.atan2(ssp.ty, ssp.tx);
    stampPixelFxRiderIntoBuffer({
      saddleX: sx,
      saddleY: sy,
      saddleZ: 6.5,
      facing: facingDir,
      pitchAngle: saddleAngle,
      flapPhase,
      isCrouching,
      loadout,
      hitFlash,
      weaponSpinAngle,
      weaponThrownOutOfHand,
      riderScale: 1.25,
      hideHelmet,
      riderRoyal,
      riderRace,
      riderElement,
    });
  }

  return { localSpine, denseSpine, neckOffX, neckOffY };
}

/**
 * Pure inspection helper for unit-testing Noble Serpentine `snake.io` path deformation,
 * articulated limb sockets (`X-N01`, `X-N02`, `X-N04`), and flapping feathered wings (`X-N03`).
 */
export function inspectNobleDragonSerpentineFlow(params: {
  dragon: DragonEntity;
  x?: number;
  y?: number;
  pitchAngle?: number;
  flapPhase?: number;
  animTime?: number;
  serpentineHistory?: SerpentinePathHistory;
}) {
  const {
    dragon,
    x = 300,
    y = 200,
    pitchAngle = 0,
    flapPhase = 0,
    animTime = 0,
    serpentineHistory,
  } = params;

  clearRigBuffers();
  const { localSpine, denseSpine, neckOffX, neckOffY } =
    rasterizeNobleSerpentineDragonRig3D({
      x,
      y,
      pitchAngle,
      animTime,
      flapPhase,
      dragon,
      loadout: null,
      isCrouching: false,
      jawGlowProgress: 0,
      hitFlash: false,
      serpentineHistory,
    });

  let bodyVoxelCount = 0;
  let frontLegVoxelCount = 0;
  let hindLegVoxelCount = 0;
  let wingVoxelCount = 0;
  let wingMinWy = 999;
  let wingMaxWy = -999;
  let totalMinSpineDist = 0;

  const bodyVoxels: [number, number][] = [];

  for (let k = 0; k < touched.length; k++) {
    const idx = touched[k];
    const p = Part[idx];
    const wx = WX[idx];
    const wy = WY[idx];

    if (p === 12) {
      bodyVoxelCount++;
      bodyVoxels.push([wx, wy]);
      let minD2 = 999999;
      for (let i = 0; i < denseSpine.length; i += 2) {
        const sp = denseSpine[i];
        const d2 = (wx - sp.x) * (wx - sp.x) + (wy - sp.y) * (wy - sp.y);
        if (d2 < minD2) minD2 = d2;
      }
      totalMinSpineDist += Math.sqrt(minD2);
    } else if (p === 22) {
      frontLegVoxelCount++;
    } else if (p === 20) {
      hindLegVoxelCount++;
    } else if (p === 25) {
      wingVoxelCount++;
      if (wy < wingMinWy) wingMinWy = wy;
      if (wy > wingMaxWy) wingMaxWy = wy;
    }
  }

  let jointCoverageCount = 0;
  for (const j of localSpine) {
    const jx = j.pos[0] + neckOffX;
    const jy = j.pos[1] + neckOffY;
    const covered = bodyVoxels.some(
      ([vx, vy]) => (vx - jx) * (vx - jx) + (vy - jy) * (vy - jy) <= 12 * 12
    );
    if (covered) jointCoverageCount++;
  }

  return {
    body: dragon.body,
    bodyVoxelCount,
    frontLegVoxelCount,
    hindLegVoxelCount,
    wingVoxelCount,
    wingMinWy,
    wingMaxWy,
    meanSpineDistance: bodyVoxelCount > 0 ? totalMinSpineDist / bodyVoxelCount : 999,
    jointCoverageCount,
    totalJoints: localSpine.length,
    tailSpinePos: [
      localSpine[localSpine.length - 1].pos[0] + neckOffX,
      localSpine[localSpine.length - 1].pos[1] + neckOffY,
    ] as const,
  };
}

export function drawModularDragonAndRider(params: {
  ctx: CanvasRenderingContext2D;
  x: number;
  y: number;
  facing: 1 | -1;
  pitchAngle: number;
  animTime: number;
  flapPhase: number;
  dragon: DragonEntity;
  loadout: RiderLoadout | null;
  isCrouching: boolean;
  jawGlowProgress: number;
  parryShieldActive: boolean;
  hitFlash: boolean;
  squashX?: number;
  squashY?: number;
  serpentineHistory?: SerpentinePathHistory;
  sandMatrix?: WorkbookSandMatrix;
  sandOwner?: number;
  weaponSpinAngle?: number;
  weaponThrownOutOfHand?: boolean;
  clawSlashPhase?: number;
  stingerStrikePhase?: number;
  hideHelmet?: boolean;
  riderRoyal?: RoyalPerson | null;
  riderRace?: number;
  riderElement?: string;
}) {
  const {
    ctx,
    x,
    y,
    facing,
    pitchAngle,
    animTime,
    flapPhase,
    dragon,
    loadout,
    isCrouching,
    jawGlowProgress,
    parryShieldActive,
    hitFlash,
    squashX = 1,
    squashY = 1,
    serpentineHistory,
    sandMatrix,
    sandOwner = CELL_OWNER_NEUTRAL,
    weaponSpinAngle,
    weaponThrownOutOfHand,
    clawSlashPhase = 0,
    stingerStrikePhase = 0,
    hideHelmet = false,
    riderRoyal = null,
    riderRace,
    riderElement,
  } = params;

  const off = ensureOffscreen();
  if (!off) return;

  clearRigBuffers();
  const data32 = new Uint32Array(off.imgData.data.buffer);
  data32.fill(0);

  const scale = calculateDragonScale(dragon.level);
  const bodySpec = BODY_CATALOG[dragon.body];
  // Each voxel in our 3D rig is rendered at crisp nearest-neighbor scale:
  // Common sprites (~85-96px wide) use 1.85x; Noble sprites (~205px wide, 2x native detail) use 1.02x!
  const PIXEL_SCALE = (bodySpec.isNoble ? 1.02 : 1.85) * scale;

  if (bodySpec.isNoble) {
    // ------------------------------------------------------------------------
    // A. SERPENTINE NOBLE LOOP DRAGON (SNAKE.IO PATH-DEFORMED 4-GREY RIBBON + LIMBS/WINGS + HEAD)
    // ------------------------------------------------------------------------
    rasterizeNobleSerpentineDragonRig3D({
      x,
      y,
      pitchAngle,
      animTime,
      flapPhase,
      dragon,
      loadout,
      isCrouching,
      jawGlowProgress,
      hitFlash,
      serpentineHistory,
      weaponSpinAngle,
      weaponThrownOutOfHand,
      hideHelmet,
      riderRoyal,
      riderRace,
      riderElement,
    });
  } else {
    // ------------------------------------------------------------------------
    // B. COMMON WINGED DRAGON 3D IK SKELETAL RIG (DRAKE, DRAGON, WYVERN, RAMPANT)
    // ------------------------------------------------------------------------
    rasterizeCommonWingedDragonRig3D({
      facing,
      pitchAngle,
      animTime,
      flapPhase,
      dragon,
      loadout,
      isCrouching,
      jawGlowProgress,
      hitFlash,
      weaponSpinAngle,
      weaponThrownOutOfHand,
      clawSlashPhase,
      stingerStrikePhase,
      hideHelmet,
      riderRoyal,
      riderRace,
      riderElement,
    });
  }

  // Finalize 4-tone cel shading, Axis-Y shaders, internal seams, and 1px silhouette ink line
  const bounds = finishDragonRigToImageData({
    dragon,
    hitFlash,
    animTime,
    imgData: off.imgData,
  });

  if (bounds.maxX < bounds.minX) return;

  // If a WorkbookSandMatrix is provided (in 2D Joust Arena), stamp every voxel as a physical falling-sand pixel!
  // Dragon body & wings use color-specific Dragon Sand (resistant/immune to own breath, weak to counters,
  // no chemical transmutation until death!).
  if (sandMatrix) {
    const dragonSandMat = dragonColorToDragonSandMat(dragon.color);
    sandMatrix.registerDragonOwnerProfile(
      sandOwner,
      dragon.color,
      dragon.secondaryColor ?? dragon.dormantColor
    );
    const riderGearMat = loadout
      ? materialSlotToGearCellMat(loadout.armourMaterial)
      : CellMat.GearSilver;
    for (let k = 0; k < bounds.allPixels.length; k++) {
      const idx = bounds.allPixels[k];
      const sx = idx % RW;
      const sy = (idx / RW) | 0;
      const col = data32[idx];
      if (!col) continue;

      const pId = Part[idx];
      const cellMat =
        pId === 93
          ? CellMat.RelicWard
          : pId >= 90 && pId <= 92
          ? riderGearMat
          : dragonSandMat;

      const gx = Math.round((x + (sx - ROX) * PIXEL_SCALE * squashX) / 4);
      const gy = Math.round((y + (sy - ROY) * PIXEL_SCALE * squashY) / 4);
      sandMatrix.stampSpritePixel(gx, gy, cellMat, col, sandOwner);
    }

    // Stamp curved LH-01 RelicWard shield barrier cells into the sand matrix when active
    if (parryShieldActive) {
      sandMatrix.emitLeftHandRelic({
        form: 'LH-01',
        element: loadout?.leftHandElement ?? 'Fire',
        arenaX: x,
        arenaY: y,
        facing,
        dragonScale: scale,
        animTime,
        owner: sandOwner,
      });
    }
    return;
  }

  off.ctx.putImageData(off.imgData, 0, 0);

  // Blit the cropped bounding box onto the target Canvas2D with crisp nearest-neighbor pixels
  const bw = bounds.maxX - bounds.minX + 1;
  const bh = bounds.maxY - bounds.minY + 1;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(squashX, squashY);

  const prevSmooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;

  ctx.drawImage(
    off.canvas,
    bounds.minX,
    bounds.minY,
    bw,
    bh,
    (bounds.minX - ROX) * PIXEL_SCALE,
    (bounds.minY - ROY) * PIXEL_SCALE,
    bw * PIXEL_SCALE,
    bh * PIXEL_SCALE
  );

  // Left-Hand Elemental Relic Active Parry Barrier Ring
  if (parryShieldActive) {
    const parryHex =
      Object.values(GEM_CATALOG).find((g) => g.element === loadout?.leftHandElement)?.hex ??
      '#38bdf8';
    ctx.strokeStyle = parryHex;
    ctx.lineWidth = 2;
    ctx.strokeRect(-32 * scale, -30 * scale, 68 * scale, 54 * scale);
  }

  ctx.imageSmoothingEnabled = prevSmooth;
  ctx.restore();
}

// ============================================================================
// 7. 3-AXIS MONSTER VOLUMETRIC PIXELFX RIG (TYPE x COLOR x FACTION BANNER)
// ============================================================================

export function drawModularMonsterRigged(params: {
  ctx: CanvasRenderingContext2D;
  x: number;
  y: number;
  facing: 1 | -1;
  flapPhase: number;
  monster: MonsterEntity;
  isStunnedEggState: boolean;
  sandMatrix?: WorkbookSandMatrix;
  sandOwner?: number;
}) {
  const {
    ctx,
    x,
    y,
    facing,
    flapPhase,
    monster,
    isStunnedEggState,
    sandMatrix,
    sandOwner = CELL_OWNER_NEUTRAL,
  } = params;
  const off = ensureOffscreen();
  if (!off) return;

  clearRigBuffers();
  const data32 = new Uint32Array(off.imgData.data.buffer);
  data32.fill(0);

  const pfxProfile = DRAGON_COLOR_PIXELFX[monster.primaryColor];
  const p = pfxProfile.palette;
  const bannerHex = FACTION_TEMPLATES[monster.bannerFactionId]?.bannerHex ?? '#facc15';
  const bannerCol = hex(bannerHex) >>> 0;
  const inkCol = hex(COLOR_CATALOG[monster.primaryColor].outlineHex) >>> 0;
  const f = facing;

  if (isStunnedEggState) {
    // Stunned bundle ready for Crouch-to-Eat capture
    drawSphere3D([0, 2, 0], 5.8, 10, 0);
    drawSweep3D([-4, 0, 2], [4, 0, 2], 1.8, 1.8, 12, 2, 0, bannerCol);
  } else {
    const wingY = Math.sin(flapPhase) * 6.5;
    // Far wing
    drawSweep3D([0, -1, -3], [-6 * f, -6 + wingY, -4], 2.2, 0.9, 52, 1);
    // Body & Head
    drawSweep3D([-6 * f, 1, 0], [5 * f, -1, 0.5], 3.8, 4.4, 10, 0);
    drawSphere3D([9 * f, -3, 1.2], 3.1, 11, 0);
    // Beak / Horn
    drawSweep3D(
      [11 * f, -3, 1.5],
      [15 * f, -2, 1.5],
      1.6,
      0.5,
      12,
      2,
      0,
      hex(p[7]) >>> 0
    );
    // Faction Banner Pennant streaming behind
    drawSweep3D(
      [-5 * f, -4, 2],
      [-14 * f, -6 + Math.cos(flapPhase) * 2, 2],
      2.2,
      0.8,
      14,
      2,
      0,
      bannerCol
    );
    // Near wing
    drawSweep3D([0, -1, 3], [-5 * f, -7 + wingY, 4.5], 2.5, 1.0, 25, 1);
  }

  // Shade monster using dummy dragon wrapper for finishDragonRigToImageData
  const dummyDragon: DragonEntity = {
    id: monster.id,
    name: monster.name,
    factionId: monster.bannerFactionId,
    level: monster.isBoss ? 5 : 2,
    xp: 0,
    hp: monster.hp,
    maxHp: monster.maxHp,
    body: 'X-C03',
    color: monster.primaryColor,
    head: 'Z-01',
    propulsion: 'W-W02',
    dormantColor: monster.primaryColor,
    dormantPropulsion: 'W-W02',
    bondedRoyalId: null,
    breedingCooldownDays: 0,
    catalystGemDigested: null,
    catalystIngotDigested: false,
    stomachCargo: [],
    hasFlownThisTurn: false,
  };

  const bounds = finishDragonRigToImageData({
    dragon: dummyDragon,
    hitFlash: false,
    animTime: flapPhase,
    imgData: off.imgData,
  });

  if (bounds.maxX < bounds.minX) return;
  const PIXEL_SCALE = monster.isBoss ? 2.1 : 1.55;

  if (sandMatrix) {
    for (let k = 0; k < bounds.allPixels.length; k++) {
      const idx = bounds.allPixels[k];
      const sx = idx % RW;
      const sy = (idx / RW) | 0;
      const col = data32[idx];
      if (!col) continue;
      const gx = Math.round((x + (sx - ROX) * PIXEL_SCALE) / 4);
      const gy = Math.round((y + (sy - ROY) * PIXEL_SCALE) / 4);
      sandMatrix.stampSpritePixel(gx, gy, CellMat.DragonBody, col, sandOwner);
    }
    return;
  }

  off.ctx.putImageData(off.imgData, 0, 0);

  const bw = bounds.maxX - bounds.minX + 1;
  const bh = bounds.maxY - bounds.minY + 1;
  void inkCol;

  ctx.save();
  ctx.translate(x, y);
  const prevSmooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    off.canvas,
    bounds.minX,
    bounds.minY,
    bw,
    bh,
    (bounds.minX - ROX) * PIXEL_SCALE,
    (bounds.minY - ROY) * PIXEL_SCALE,
    bw * PIXEL_SCALE,
    bh * PIXEL_SCALE
  );
  ctx.imageSmoothingEnabled = prevSmooth;
  ctx.restore();
}
