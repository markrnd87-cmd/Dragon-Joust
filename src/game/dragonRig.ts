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
  DragonEntity,
  MonsterEntity,
  RiderLoadout,
} from './types';
import {
  CELL_OWNER_NEUTRAL,
  CellMat,
  dragonColorToDragonSandMat,
  materialSlotToGearCellMat,
  WorkbookSandMatrix,
} from '../simulation/WorkbookSandMatrix';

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
const RW = 220;
const RH = 170;
const ROX = 110;
const ROY = 85;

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

function ensureOffscreen(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  imgData: ImageData;
} | null {
  if (typeof document === 'undefined') return null;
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
  } = params;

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
  const inkCol = hex('#090a12') >>> 0;
  const whiteCol = hex('#ffffff') >>> 0;

  // Foot-to-saddle offset: in pixelfx rig, pelvis is around y = -16 from feet (0, 0)
  const footX = saddleX;
  const footY = saddleY + 14;

  // Plot every pixel from posed(riderPose) scaled cleanly to dragon saddle proportions (0.72x)
  const R_SCALE = 0.72;
  for (let i = 0; i < posedRider.n; i++) {
    // Weapon pixels (further out horizontally from torso) keep steel/gold weapon tones
    const isWeaponPixel = Math.abs(posedRider.xs[i]) > 11 || posedRider.ys[i] < -34;
    if (weaponThrownOutOfHand && isWeaponPixel) {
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

    const isHeadPixel = posedRider.ys[i] < -23 && Math.abs(posedRider.xs[i]) <= 8;
    const isGoldPiece =
      (isHeadPixel && loadout.helmetMaterial === 'MAT-03') ||
      (!isHeadPixel && !isWeaponPixel && loadout.armourMaterial === 'MAT-03');
    const isGoldStaticSpark =
      isGoldPiece &&
      toneIdx === 0 &&
      ((Math.round(wx) * 7 + Math.round(wy) * 13 + Math.floor(flapPhase * 5)) & 15) === 0;

    const mappedColor = hitFlash
      ? whiteCol
      : isGoldStaticSpark
      ? (hex('#FFFFB8') >>> 0)
      : isWeaponPixel
      ? rawC
      : isHeadPixel
      ? helmetRamp[toneIdx]
      : armourRamp[toneIdx];

    plotVoxel(wx, wy, saddleZ + 2.8, lum, 91, 2, mappedColor);
  }

  // Render 4-Axis Helmet Crest / Royal Crown at the solved 3D head/crown joint
  const headJoint = riderSkel.joints.head;
  if (headJoint) {
    const hx = footX + headJoint[0] * facing * R_SCALE;
    const hy = footY + headJoint[1] * R_SCALE;
    const isCrown =
      loadout.helmet === 'H-REG-01' ||
      loadout.helmet === 'H-REG-02' ||
      loadout.helmet === 'H-REG-03' ||
      Boolean(loadout.equippedCrownId);

    if (isCrown) {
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

    if (loadout.leftHandForm === 'LH-01') {
      // Elemental Heraldic Shield on arm
      drawSphere3D([lhx, lhy + 1, saddleZ + 4.2], 3.4, 93, 2, helmetRamp[1]);
      drawSphere3D([lhx, lhy + 1, saddleZ + 4.8], 1.6, 93, 2, gemColor);
    } else if (loadout.leftHandForm === 'LH-02') {
      // Floating Elemental Focus Orb
      drawSphere3D(
        [lhx - facing * 3, lhy - 4 + Math.sin(flapPhase * 1.3) * 1.5, saddleZ + 4.5],
        2.2,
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
        armourRamp[1]
      );
      drawSphere3D([lhx + facing * 2, lhy - 10, saddleZ + 1.5], 1.9, 93, 2, gemColor);
    } else {
      // Elemental Javelin
      drawSweep3D(
        [lhx - facing * 5, lhy + 1, saddleZ + 1],
        [lhx + facing * 8, lhy - 2, saddleZ + 1],
        0.7,
        0.5,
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

  const INK = isStarVoid
    ? (hex('#B8B5FF') >>> 0)
    : (hex(COLOR_CATALOG[dragon.color].outlineHex) >>> 0);
  const SEAM = hex(p[1]) >>> 0;
  const WHITE = hex('#ffffff') >>> 0;
  const STAR_LAVENDER = hex('#B8B5FF') >>> 0;
  const BONE_GAP = hex('#121016') >>> 0;
  const ARC_VEIN = hex('#FFFFB8') >>> 0;
  const OIL_GLINT = hex('#9B5DE5') >>> 0;
  const MAGMA_CRACK = hex('#FF5400') >>> 0;

  // 1. Quantize lighting tones per pixel
  for (let k = 0; k < touched.length; k++) {
    const idx = touched[k];
    if (Mat[idx] === 2 && DirectCol[idx] !== 0) {
      OutCol[idx] = hitFlash ? WHITE : DirectCol[idx];
      continue;
    }

    const wx = WX[idx];
    const wy = WY[idx];
    const part = Part[idx];
    const v = Tone[idx];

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
    let toneStep = v > 0.62 ? 0 : v > 0.25 ? 1 : v > -0.15 ? 2 : 3;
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
    if (isTigerStripe && Mat[idx] === 0) {
      const band = Math.floor((wx * 0.85 + wy * 0.65) / 3.2);
      if (Math.abs(band) % 2 === 1) {
        OutCol[idx] = STRIPE_SHELL[toneStep];
        continue;
      }
    }

    const ramp = Mat[idx] === 1 ? CORE : SHELL;
    OutCol[idx] = ramp[toneStep];
  }

  // 2. Internal part seams & depth-jump ink lines (exact pixelfx/rig.js technique)
  for (let k = 0; k < touched.length; k++) {
    const i = touched[k];
    for (const d of [1, RW]) {
      const j = i + d;
      if (Part[j] === 0 || Part[j] === Part[i]) continue;
      const far = Zb[i] < Zb[j] ? i : j;
      const dz = Math.abs(Zb[i] - Zb[j]);
      if (dz > 2.4) {
        OutCol[far] = INK;
      } else if (dz > 1.1 && Mat[far] !== 2) {
        OutCol[far] = SEAM;
      }
    }
  }

  // 3. 1px Outer Silhouette Ink Ring + Bounding Box Tracking
  const ring: number[] = [];
  for (let k = 0; k < touched.length; k++) {
    const i = touched[k];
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
  const { neckEnd, headDirAngle, dragon, jawGlowProgress, isCrouching } = params;
  const colorSpec = COLOR_CATALOG[dragon.color];
  const ca = Math.cos(headDirAngle);
  const sa = Math.sin(headDirAngle);
  // Normal pointing "up" relative to head trajectory; keep dorsal crest upright
  const upSign = ca >= -0.2 ? 1 : -1;
  const ux = sa * upSign;
  const uy = -ca * upSign;

  const cranium: Vec3 = [neckEnd[0] + ca * 3.5, neckEnd[1] + sa * 3.5, neckEnd[2] + 1.2];
  const snout: Vec3 = [
    cranium[0] + ca * 6.5 + ux * 0.6,
    cranium[1] + sa * 6.5 + uy * 0.6,
    cranium[2],
  ];

  // Upper skull & snout
  drawSphere3D(cranium, 4.2, 40, 0);
  drawSweep3D(cranium, snout, 3.6, 2.3, 40, 0);

  // Articulated Lower Jaw (hinges open during breath telegraph or crouch-to-eat!)
  const jawOpenAngle =
    headDirAngle + (0.22 + jawGlowProgress * 0.45 + (isCrouching ? 0.35 : 0)) * upSign;
  const jawLen = dragon.head === 'Z-03' ? 7.2 : 5.8;
  const jawRadius = dragon.head === 'Z-03' ? 2.8 : 1.9;
  const jawTip: Vec3 = [
    cranium[0] + Math.cos(jawOpenAngle) * jawLen,
    cranium[1] + Math.sin(jawOpenAngle) * jawLen,
    cranium[2] - 0.3,
  ];
  drawSweep3D(
    [cranium[0] - ux * 1.2, cranium[1] - uy * 1.2, cranium[2] - 0.2],
    jawTip,
    jawRadius + 0.5,
    jawRadius * 0.75,
    41,
    1
  );

  // Axis Z Head Specializations
  const hornCol = hex(colorSpec.highlightHex) >>> 0;
  const accentCol = hex(colorSpec.accentHex) >>> 0;
  const whiteCol = hex('#ffffff') >>> 0;

  if (dragon.head === 'Z-01') {
    // Swept-back curved horns
    const hornBase: Vec3 = [cranium[0] + ux * 2.6, cranium[1] + uy * 2.6, cranium[2] + 1.5];
    const hornTip: Vec3 = [
      hornBase[0] - ca * 7.5 + ux * 4.5,
      hornBase[1] - sa * 7.5 + uy * 4.5,
      hornBase[2] + 1,
    ];
    drawSweep3D(hornBase, hornTip, 1.7, 0.5, 42, 2, 0, hornCol);
  } else if (dragon.head === 'Z-02') {
    // Frilled sensory fin-ears
    const frillBase: Vec3 = [cranium[0] + ux * 2, cranium[1] + uy * 2, cranium[2] + 1.8];
    const frillTop: Vec3 = [
      frillBase[0] - ca * 5 + ux * 6.5,
      frillBase[1] - sa * 5 + uy * 6.5,
      frillBase[2] + 1.5,
    ];
    const frillMid: Vec3 = [
      frillBase[0] - ca * 6.5 + ux * 2.5,
      frillBase[1] - sa * 6.5 + uy * 2.5,
      frillBase[2] + 1.2,
    ];
    drawTriangleMembrane3D(frillBase, frillTop, frillMid, 42, 1, 0.55);
    drawSweep3D(frillBase, frillTop, 1.1, 0.5, 42, 0);
  } else if (dragon.head === 'Z-03') {
    // Heavy Maw crusher fangs
    plotVoxel(snout[0] - ux * 1.6, snout[1] - uy * 1.6, snout[2] + 2, 1, 42, 2, whiteCol);
    plotVoxel(jawTip[0] + ux * 1.5, jawTip[1] + uy * 1.5, jawTip[2] + 2, 1, 42, 2, whiteCol);
  } else {
    // Z-04 Armored Crest battering-ram brow plate
    const crestTip: Vec3 = [
      snout[0] + ca * 2 + ux * 2.5,
      snout[1] + sa * 2 + uy * 2.5,
      snout[2] + 1.8,
    ];
    drawSweep3D(
      [cranium[0] + ux * 3.2, cranium[1] + uy * 3.2, cranium[2] + 1.8],
      crestTip,
      2.2,
      1.4,
      42,
      2,
      0,
      hex('#e2e8f0') >>> 0
    );
  }

  // East Asian Lung (X-N01) signature stag antlers & long flowing whiskers
  if (dragon.body === 'X-N01') {
    const whiskerStart: Vec3 = [snout[0] - ca * 1, snout[1] - sa * 1, snout[2] + 2.2];
    const whiskerEnd: Vec3 = [
      whiskerStart[0] - ca * 8 - ux * 4,
      whiskerStart[1] - sa * 8 - uy * 4,
      whiskerStart[2] + 2.2,
    ];
    drawSweep3D(whiskerStart, whiskerEnd, 0.8, 0.4, 43, 2, 0, accentCol);
  }

  // Angel Dragon (Y-P01) floating golden Halo above cranium
  if (dragon.color === 'Y-P01') {
    const haloCol = hex('#fef08a') >>> 0;
    const hcx = cranium[0] + ux * 7.5;
    const hcy = cranium[1] + uy * 7.5;
    for (let a = 0; a < Math.PI * 2; a += 0.35) {
      plotVoxel(
        hcx + Math.cos(a) * 4.5,
        hcy + Math.sin(a) * 1.8,
        cranium[2] + 4,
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
      [cranium[0] + ux * 2.5, cranium[1] + uy * 2.5, cranium[2] + 2],
      [cranium[0] + ca * 4 + ux * 6.5, cranium[1] + sa * 4 + uy * 6.5, cranium[2] + 2],
      1.6,
      0.5,
      44,
      2,
      0,
      brimCol
    );
  }

  // Glowing Eye & Jaw Breath Telegraph Core
  const eyePos: Vec3 = [
    cranium[0] + ca * 2.4 + ux * 1.1,
    cranium[1] + sa * 2.4 + uy * 1.1,
    cranium[2] + 4.2,
  ];
  plotVoxel(
    eyePos[0],
    eyePos[1],
    eyePos[2],
    1,
    45,
    2,
    jawGlowProgress > 0.25 ? whiteCol : accentCol
  );
  plotVoxel(
    eyePos[0] + ca,
    eyePos[1] + sa,
    eyePos[2],
    1,
    45,
    2,
    jawGlowProgress > 0.25 ? whiteCol : accentCol
  );

  if (jawGlowProgress > 0.05) {
    const mouthCore: Vec3 = [
      (snout[0] + jawTip[0]) * 0.5,
      (snout[1] + jawTip[1]) * 0.5,
      cranium[2] + 3,
    ];
    drawSphere3D(mouthCore, 1.2 + jawGlowProgress * 2.2, 46, 2, whiteCol);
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
  } = params;

  const crouchY = isCrouching ? 3.5 : 0;
  const isDrake = dragon.body === 'X-C01';
  const isDragon = dragon.body === 'X-C02';
  const isWyvern = dragon.body === 'X-C03';
  const isRampant = dragon.body === 'X-C04';

  const colorSpec = COLOR_CATALOG[dragon.color];
  const hornCol = hex(colorSpec.highlightHex) >>> 0;
  const accentCol = hex(colorSpec.accentHex) >>> 0;

  // Core 3D Spine Joints (pelvis -> waist -> chest -> neck1 -> neck2)
  // NOTE: neck2 coordinates are strictly synchronized with computeDragonMouthPose!
  const pelvis: Vec3 = [
    (isDragon ? -10 : isRampant ? -8 : -9) * f,
    (isRampant ? 4.5 : isDrake ? 2.5 : 2) + crouchY,
    0,
  ];
  const waist: Vec3 = [
    (isDrake ? -1 : -2) * f,
    (isRampant ? -0.5 : isDragon ? 2 : 1) + crouchY,
    0,
  ];
  const chest: Vec3 = [
    (isRampant ? 4 : 6) * f,
    (isRampant ? -5.5 : isDragon ? 1.5 : -1) + crouchY,
    0.5,
  ];
  const neck1: Vec3 = [
    (isRampant ? 8 : 11) * f,
    (isRampant ? -9.5 : isDragon ? -3.5 : -5) + crouchY,
    1.0,
  ];
  const neck2: Vec3 = [
    (isRampant ? 12 : 15) * f,
    (isRampant ? -12 : -7) + crouchY,
    1.5,
  ];

  const wingLift = Math.sin(flapPhase);
  const wingFold = Math.cos(flapPhase);

  // 1. Body-Distinct Wing Rig (Far Wing z < 0 part 52..53, Near Wing z > 0 part 25..26)
  const drawArticulatedWing = (isNear: boolean) => {
    const zSign = isNear ? 1 : -1;
    const basePart = isNear ? 25 : 52;

    if (isDrake) {
      // X-C01 DRAKE: Compact, broad armored battle-pinion wings with reinforced leading-edge horn spar
      const shoulder: Vec3 = [
        chest[0] - 2.5 * f,
        chest[1] - 1.5,
        chest[2] + zSign * 4.4,
      ];
      const elbow: Vec3 = [
        shoulder[0] - 3.0 * f,
        shoulder[1] - 5.5 + wingLift * 5.5,
        shoulder[2] + zSign * 3.2,
      ];
      const wrist: Vec3 = [
        elbow[0] + 3.8 * f,
        elbow[1] - 4.5 + wingLift * 7.0,
        elbow[2] + zSign * (3.5 + wingFold * 1.6),
      ];
      const tipOuter: Vec3 = [
        wrist[0] - 10.0 * f,
        wrist[1] + 1.5 + wingLift * 4.5,
        wrist[2] + zSign * 1.8,
      ];
      const tipMid: Vec3 = [
        wrist[0] - 8.5 * f,
        wrist[1] + 6.5 + wingLift * 3.5,
        wrist[2] + zSign * 1.1,
      ];
      const tipInner: Vec3 = [
        elbow[0] - 6.5 * f,
        elbow[1] + 6.5 + wingLift * 1.8,
        elbow[2] + zSign * 0.5,
      ];

      if (dragon.propulsion !== 'W-W04') {
        drawTriangleMembrane3D(wrist, tipOuter, tipMid, basePart + 1, 1, isNear ? 0.35 : 0.05);
        drawTriangleMembrane3D(wrist, tipMid, tipInner, basePart + 1, 1, isNear ? 0.25 : 0.0);
        drawTriangleMembrane3D(shoulder, wrist, tipInner, basePart + 1, 1, isNear ? 0.2 : -0.1);
      }
      // Heavy armored shoulder pauldron & thick battle spars
      drawSphere3D(shoulder, 2.5, basePart, 0);
      drawSweep3D(shoulder, elbow, 2.2, 1.8, basePart, 0);
      drawSweep3D(elbow, wrist, 1.9, 1.5, basePart, 0);
      drawSweep3D(wrist, tipOuter, 1.5, 0.7, basePart, 0);
      drawSweep3D(wrist, tipMid, 1.1, 0.5, basePart, 0);
      drawSweep3D(elbow, tipInner, 1.1, 0.5, basePart, 0);
      // Armored wrist spike
      drawSweep3D(
        wrist,
        [wrist[0] + 2.2 * f, wrist[1] - 2.0, wrist[2]],
        1.1,
        0.4,
        basePart,
        2,
        0,
        hornCol
      );
    } else if (isWyvern) {
      // X-C03 WYVERN: Extra-long high-aspect swept pterosaur/gull wing-arms with hooked wrist thumb-claws
      const shoulder: Vec3 = [
        chest[0] - 1.0 * f,
        chest[1] - 1.5,
        chest[2] + zSign * 4.0,
      ];
      const elbow: Vec3 = [
        shoulder[0] - 2.5 * f,
        shoulder[1] - 7.5 + wingLift * 8.0,
        shoulder[2] + zSign * 4.2,
      ];
      const wrist: Vec3 = [
        elbow[0] + 7.0 * f,
        elbow[1] - 6.5 + wingLift * 10.0,
        elbow[2] + zSign * (4.8 + wingFold * 2.2),
      ];
      const tipOuter: Vec3 = [
        wrist[0] - 19.0 * f,
        wrist[1] + 0.5 + wingLift * 7.5,
        wrist[2] + zSign * 2.4,
      ];
      const tipMid: Vec3 = [
        wrist[0] - 15.0 * f,
        wrist[1] + 6.5 + wingLift * 5.0,
        wrist[2] + zSign * 1.4,
      ];
      const tipInner: Vec3 = [
        elbow[0] - 10.5 * f,
        elbow[1] + 7.0 + wingLift * 2.5,
        elbow[2] + zSign * 0.6,
      ];

      if (dragon.propulsion !== 'W-W04') {
        drawTriangleMembrane3D(wrist, tipOuter, tipMid, basePart + 1, 1, isNear ? 0.35 : 0.05);
        drawTriangleMembrane3D(wrist, tipMid, tipInner, basePart + 1, 1, isNear ? 0.25 : 0.0);
        drawTriangleMembrane3D(shoulder, wrist, tipInner, basePart + 1, 1, isNear ? 0.2 : -0.1);
      }
      drawSweep3D(shoulder, elbow, 1.9, 1.6, basePart, 0);
      drawSweep3D(elbow, wrist, 1.6, 1.3, basePart, 0);
      drawSweep3D(wrist, tipOuter, 1.3, 0.45, basePart, 0);
      drawSweep3D(wrist, tipMid, 0.95, 0.4, basePart, 0);
      drawSweep3D(elbow, tipInner, 0.9, 0.4, basePart, 0);
      // Wyvern wing-thumb grappling talons at the wrist joint
      drawSweep3D(
        wrist,
        [wrist[0] + 3.6 * f, wrist[1] - 1.6, wrist[2] + zSign * 0.5],
        1.1,
        0.4,
        basePart,
        2,
        0,
        hornCol
      );
      drawSweep3D(
        wrist,
        [wrist[0] + 3.2 * f, wrist[1] + 0.8, wrist[2] + zSign * 0.3],
        0.9,
        0.35,
        basePart,
        2,
        0,
        hornCol
      );
    } else if (isRampant) {
      // X-C04 RAMPANT: High heraldic mantle/crest wings flared steeply upward behind the reared shoulders
      const shoulder: Vec3 = [
        chest[0] - 2.5 * f,
        chest[1] - 2.0,
        chest[2] + zSign * 4.2,
      ];
      const elbow: Vec3 = [
        shoulder[0] - 5.0 * f,
        shoulder[1] - 8.0 + wingLift * 5.5,
        shoulder[2] + zSign * 3.5,
      ];
      const wrist: Vec3 = [
        elbow[0] + 2.5 * f,
        elbow[1] - 7.5 + wingLift * 7.5,
        elbow[2] + zSign * (4.0 + wingFold * 1.8),
      ];
      const tipOuter: Vec3 = [
        wrist[0] - 13.5 * f,
        wrist[1] - 2.5 + wingLift * 5.0,
        wrist[2] + zSign * 2.0,
      ];
      const tipMid: Vec3 = [
        wrist[0] - 12.0 * f,
        wrist[1] + 4.0 + wingLift * 3.5,
        wrist[2] + zSign * 1.2,
      ];
      const tipInner: Vec3 = [
        elbow[0] - 8.5 * f,
        elbow[1] + 6.0 + wingLift * 2.0,
        elbow[2] + zSign * 0.5,
      ];

      if (dragon.propulsion !== 'W-W04') {
        drawTriangleMembrane3D(wrist, tipOuter, tipMid, basePart + 1, 1, isNear ? 0.35 : 0.05);
        drawTriangleMembrane3D(wrist, tipMid, tipInner, basePart + 1, 1, isNear ? 0.25 : 0.0);
        drawTriangleMembrane3D(shoulder, wrist, tipInner, basePart + 1, 1, isNear ? 0.2 : -0.1);
      }
      drawSweep3D(shoulder, elbow, 1.8, 1.5, basePart, 0);
      drawSweep3D(elbow, wrist, 1.5, 1.2, basePart, 0);
      drawSweep3D(wrist, tipOuter, 1.2, 0.5, basePart, 0);
      drawSweep3D(wrist, tipMid, 0.9, 0.4, basePart, 0);
      drawSweep3D(elbow, tipInner, 0.9, 0.4, basePart, 0);
    } else {
      // X-C02 DRAGON: Classic wide royal 3-fingered bat wings rising over the grounded quadruped back
      const shoulder: Vec3 = [
        chest[0] - 2.5 * f,
        chest[1] - 2.5,
        chest[2] + zSign * 4.2,
      ];
      const elbow: Vec3 = [
        shoulder[0] - 4.0 * f,
        shoulder[1] - 7.5 + wingLift * 7.0,
        shoulder[2] + zSign * 3.6,
      ];
      const wrist: Vec3 = [
        elbow[0] + 5.5 * f,
        elbow[1] - 6.5 + wingLift * 9.0,
        elbow[2] + zSign * (4.2 + wingFold * 2.0),
      ];
      const tipOuter: Vec3 = [
        wrist[0] - 14.5 * f,
        wrist[1] + 1.5 + wingLift * 6.0,
        wrist[2] + zSign * 2.0,
      ];
      const tipMid: Vec3 = [
        wrist[0] - 12.0 * f,
        wrist[1] + 7.5 + wingLift * 4.0,
        wrist[2] + zSign * 1.2,
      ];
      const tipInner: Vec3 = [
        elbow[0] - 8.5 * f,
        elbow[1] + 8.0 + wingLift * 2.0,
        elbow[2] + zSign * 0.5,
      ];

      if (dragon.propulsion !== 'W-W04') {
        drawTriangleMembrane3D(wrist, tipOuter, tipMid, basePart + 1, 1, isNear ? 0.35 : 0.05);
        drawTriangleMembrane3D(wrist, tipMid, tipInner, basePart + 1, 1, isNear ? 0.25 : 0.0);
        drawTriangleMembrane3D(shoulder, wrist, tipInner, basePart + 1, 1, isNear ? 0.2 : -0.1);
      }
      drawSweep3D(shoulder, elbow, 1.8, 1.5, basePart, 0);
      drawSweep3D(elbow, wrist, 1.5, 1.2, basePart, 0);
      drawSweep3D(wrist, tipOuter, 1.2, 0.5, basePart, 0);
      drawSweep3D(wrist, tipMid, 0.9, 0.4, basePart, 0);
      drawSweep3D(elbow, tipInner, 0.9, 0.4, basePart, 0);
    }

    // Seraphim 6-Wing Array (W-P01) adds upper golden pinion pair across all common bodies
    if (dragon.propulsion === 'W-P01') {
      const seraphBase: Vec3 = [
        chest[0] - 2 * f,
        chest[1] - 8 + wingLift * 6,
        chest[2] + zSign * 4.5,
      ];
      const seraphTip: Vec3 = [
        seraphBase[0] - 11 * f,
        seraphBase[1] - 7 + wingLift * 5,
        seraphBase[2] + zSign * 2,
      ];
      drawSweep3D(seraphBase, seraphTip, 1.3, 0.5, basePart, 0);
    }
  };

  // Draw Far Wing first
  drawArticulatedWing(false);

  // 2. Body-Distinct IK Legs (Far-Side z < 0 part 56..59, Near-Side z > 0 part 20..23)
  // - Dragon (X-C02): 4 legs on the ground (both hind feet and forefeet planted at shared groundY)
  // - Drake (X-C01): 2 heavy muscular hind legs only (zero forelegs)
  // - Wyvern (X-C03): 2 agile raptorial hind legs only (zero forelegs)
  // - Rampant (X-C04): 4 legs standing on 2 planted hind legs, with 2 raised front legs for frontal claw attack
  const drawDragonLegs = (isNear: boolean) => {
    const zSign = isNear ? 1 : -1;
    const pId = isNear ? 20 : 56;
    const groundY = (isRampant ? 12.5 : 11.5) + crouchY;

    // A. Hind Legs (present on all 4 common bodies)
    const hip: Vec3 = [pelvis[0] + 1 * f, pelvis[1] + 1.5, zSign * 3.6];
    const hindStrideX = isDragon
      ? (isNear ? 1.2 : -1.2) * f
      : isRampant
      ? (isNear ? 1.5 : -1.0) * f
      : 0;
    const hindFootY = isDragon
      ? groundY
      : isRampant
      ? groundY
      : groundY + Math.sin(flapPhase) * 1.1;
    const hindFoot: Vec3 = [
      hip[0] - (isCrouching ? 1.8 : isDragon ? 2.2 : isRampant ? 1.5 : 3.5) * f + hindStrideX,
      hindFootY,
      zSign * 4.0,
    ];
    const hindL1 = isDrake ? 6.6 : 6.2;
    const hindL2 = isDrake ? 6.4 : 6.0;
    const hindIk = solveIk3D(hip, hindFoot, hindL1, hindL2, [f * 1, -0.3, zSign * 0.4]);
    const thighR1 = isDrake ? 3.4 : isRampant ? 3.0 : 2.7;
    const thighR2 = isDrake ? 2.4 : isRampant ? 2.1 : 1.9;
    const shinR1 = isDrake ? 2.3 : 1.9;
    const shinR2 = isDrake ? 1.5 : 1.2;
    drawSweep3D(hip, hindIk.joint, thighR1, thighR2, pId, 0);
    drawSweep3D(hindIk.joint, hindIk.end, shinR1, shinR2, pId + 1, 0);
    // Planted 3-toed hind talons resting flat along ground line
    drawSweep3D(
      hindIk.end,
      [hindIk.end[0] + (isDrake ? 3.8 : 3.2) * f, hindIk.end[1] + 0.4, hindIk.end[2]],
      isDrake ? 1.3 : 1.1,
      0.55,
      pId + 1,
      1
    );

    // B. Forelegs: ONLY Dragon (X-C02, 4 legs on ground) and Rampant (X-C04, 2 raised front claw legs)
    if (isDragon) {
      // X-C02 DRAGON: Front legs planted firmly on the exact same groundY baseline as the hind legs!
      const fShoulder: Vec3 = [chest[0] + 1.0 * f, chest[1] + 2.0, zSign * 3.6];
      const foreStrideX = (isNear ? -1.0 : 1.2) * f;
      const foreFoot: Vec3 = [
        fShoulder[0] + (isCrouching ? 1.5 : 2.2) * f + foreStrideX,
        groundY,
        zSign * 4.0,
      ];
      const foreIk = solveIk3D(fShoulder, foreFoot, 5.4, 5.2, [-f * 1, 0.25, zSign * 0.4]);
      drawSweep3D(fShoulder, foreIk.joint, 2.4, 1.8, pId + 2, 0);
      drawSweep3D(foreIk.joint, foreIk.end, 1.7, 1.2, pId + 3, 0);
      // Planted forefoot claws on groundY
      drawSweep3D(
        foreIk.end,
        [foreIk.end[0] + 3.0 * f, foreIk.end[1] + 0.4, foreIk.end[2]],
        1.05,
        0.5,
        pId + 3,
        1
      );
    } else if (isRampant) {
      // X-C04 RAMPANT: Standing upright on 2 hind legs; 2 muscular front legs raised high in front
      // for a heraldic frontal claw slash attack!
      const slashArc =
        clawSlashPhase > 0
          ? Math.sin(Math.min(1, clawSlashPhase) * Math.PI)
          : Math.max(0, Math.sin(animTime * 4.5 + (isNear ? 0 : 1.2))) * 0.25;
      const fShoulder: Vec3 = [chest[0] + 1.5 * f, chest[1] + 1.0, zSign * 3.8];
      const foreWrist: Vec3 = [
        fShoulder[0] + (8.0 + slashArc * 5.0 + (isNear ? 1.2 : -0.8)) * f,
        fShoulder[1] - 2.0 + slashArc * 5.5 + (isNear ? -1.2 : 0.8),
        zSign * 4.2,
      ];
      const foreIk = solveIk3D(fShoulder, foreWrist, 5.4, 5.2, [-f * 0.6, 0.8, zSign * 0.5]);
      drawSweep3D(fShoulder, foreIk.joint, 2.5, 1.9, pId + 2, 0);
      drawSweep3D(foreIk.joint, foreIk.end, 1.8, 1.3, pId + 3, 0);

      // 3 Long Curved Razor Talons extending forward from each raised front paw
      const clawReach = 4.5 + slashArc * 2.4;
      const upperTalon: Vec3 = [
        foreIk.end[0] + clawReach * f,
        foreIk.end[1] - 1.8 + slashArc * 1.6,
        foreIk.end[2] + zSign * 0.5,
      ];
      const midTalon: Vec3 = [
        foreIk.end[0] + (clawReach + 0.8) * f,
        foreIk.end[1] + 0.2 + slashArc * 2.0,
        foreIk.end[2],
      ];
      const lowerTalon: Vec3 = [
        foreIk.end[0] + (clawReach - 0.3) * f,
        foreIk.end[1] + 2.1 + slashArc * 2.4,
        foreIk.end[2] - zSign * 0.5,
      ];
      drawSweep3D(foreIk.end, upperTalon, 1.0, 0.38, pId + 3, 2, 0, hornCol);
      drawSweep3D(foreIk.end, midTalon, 1.1, 0.42, pId + 3, 2, 0, hornCol);
      drawSweep3D(foreIk.end, lowerTalon, 0.95, 0.38, pId + 3, 2, 0, hornCol);

      // Active Frontal Claw-Slash Crescent Arc when striking an enemy ahead
      if (clawSlashPhase > 0.05 && isNear) {
        const arcTop: Vec3 = [foreIk.end[0] + 6.5 * f, foreIk.end[1] - 6.0, 5.5];
        const arcMid: Vec3 = [foreIk.end[0] + 9.5 * f, foreIk.end[1] + 0.5, 5.5];
        const arcBot: Vec3 = [foreIk.end[0] + 5.5 * f, foreIk.end[1] + 7.0, 5.5];
        drawSweep3D(arcTop, arcMid, 1.2, 1.5, 76, 2, 0, accentCol);
        drawSweep3D(arcMid, arcBot, 1.5, 0.8, 76, 2, 0, accentCol);
      }
    }
  };

  drawDragonLegs(false);

  // 3. Tail Chain:
  // - Wyvern (X-C03): 9-segment long trailing whip tail ending in a swollen venom bulb & rear-striking barbed stinger!
  // - Drake / Dragon / Rampant: 5-to-6 segment balanced tail
  let prevTail = pelvis;
  if (isWyvern) {
    const tailSegs = 9;
    const strikeLash =
      stingerStrikePhase > 0
        ? Math.sin(Math.min(1, stingerStrikePhase) * Math.PI)
        : 0;
    for (let tIdx = 1; tIdx <= tailSegs; tIdx++) {
      const tu = tIdx / tailSegs;
      const segStep = 4.9 + strikeLash * 1.1;
      const waveY =
        Math.sin(animTime * 7.2 - tIdx * 0.65) * (1.2 + tu * 3.2) -
        strikeLash * Math.sin(tu * Math.PI) * 3.5;
      const nextTail: Vec3 = [
        pelvis[0] - tIdx * segStep * f,
        pelvis[1] + waveY,
        -tu * 1.0,
      ];
      const rA = Math.max(1.05, 4.0 * (1 - tu * 0.68));
      const rB = Math.max(0.95, 4.0 * (1 - (tu + 0.1) * 0.68));
      drawSweep3D(prevTail, nextTail, rA, rB, 11, tIdx % 2);
      prevTail = nextTail;
    }

    // Barbed Wyvern Stinger Bulb & Rear-Striking Needle Point (Part 16)
    const stingerBulb: Vec3 = [
      prevTail[0] - 1.8 * f,
      prevTail[1] - 0.5,
      prevTail[2] + 0.4,
    ];
    const stingerNeedleTip: Vec3 = [
      stingerBulb[0] - (6.8 + strikeLash * 4.5) * f,
      stingerBulb[1] - 1.2 - strikeLash * 1.5,
      stingerBulb[2] + 0.5,
    ];
    const stingerUpperBarb: Vec3 = [
      stingerBulb[0] - 3.2 * f,
      stingerBulb[1] - 3.4,
      stingerBulb[2] + 0.4,
    ];
    const stingerLowerBarb: Vec3 = [
      stingerBulb[0] - 3.0 * f,
      stingerBulb[1] + 2.2,
      stingerBulb[2] + 0.4,
    ];
    drawSphere3D(stingerBulb, 2.3, 16, 1);
    drawSweep3D(stingerBulb, stingerNeedleTip, 1.65, 0.38, 16, 2, 0, hornCol);
    drawSweep3D(stingerBulb, stingerUpperBarb, 1.1, 0.38, 16, 2, 0, accentCol);
    drawSweep3D(stingerBulb, stingerLowerBarb, 1.0, 0.35, 16, 2, 0, accentCol);
  } else {
    const tailSegs = isDragon ? 6 : 5;
    for (let tIdx = 1; tIdx <= tailSegs; tIdx++) {
      const tu = tIdx / tailSegs;
      const nextTail: Vec3 = [
        pelvis[0] - tIdx * (isDrake ? 4.2 : 4.8) * f,
        pelvis[1] + Math.sin(animTime * 6.5 - tIdx * 0.75) * (1.5 + tu * 3.5),
        -tu * 1.2,
      ];
      drawSweep3D(
        prevTail,
        nextTail,
        4.2 * (1 - tu * 0.65),
        4.2 * (1 - (tu + 0.2) * 0.65),
        11,
        tIdx % 2
      );
      prevTail = nextTail;
    }
  }

  // 4. Volumetric Torso, Chest & Neck
  const torsoRadius = isDrake ? 6.5 : isWyvern ? 4.5 : isRampant ? 5.2 : 5.5;
  drawSweep3D(pelvis, waist, torsoRadius * 0.85, torsoRadius, 12, 0, 0.6);
  drawSweep3D(waist, chest, torsoRadius, torsoRadius * 1.08, 13, 0, 0.8);
  // Ventral belly plates
  drawSweep3D(
    [waist[0], waist[1] + 2.2, waist[2] + 0.5],
    [chest[0], chest[1] + 2.2, chest[2] + 0.5],
    torsoRadius * 0.7,
    torsoRadius * 0.75,
    14,
    1
  );
  // Heavy dorsal armor scutes on bipedal Drake (X-C01)
  if (isDrake) {
    for (const u of [0.2, 0.55, 0.88]) {
      const sx = pelvis[0] + (chest[0] - pelvis[0]) * u;
      const sy = pelvis[1] + (chest[1] - pelvis[1]) * u - torsoRadius + 0.5;
      drawSweep3D([sx, sy + 1.2, 0.5], [sx - 2.4 * f, sy - 2.6, 0.8], 1.5, 0.5, 38, 1);
    }
  }
  // Neck sweep
  drawSweep3D(chest, neck1, 3.8, 3.3, 15, 0);
  drawSweep3D(neck1, neck2, 3.3, 2.9, 15, 1);

  // 5. Head & Articulated Jaw
  const headBaseAngle = f === 1 ? 0 : Math.PI;
  drawRiggedDragonHead3D({
    neckEnd: neck2,
    headDirAngle: headBaseAngle,
    facingDir: f,
    dragon,
    jawGlowProgress,
    isCrouching,
  });

  // 6. Near-Side IK Legs (in front of torso)
  drawDragonLegs(true);

  // 7. Mounted PixelFX 3D IK Rider in Saddle
  if (loadout) {
    stampPixelFxRiderIntoBuffer({
      saddleX: waist[0] + 1 * f,
      saddleY: waist[1] - torsoRadius + 0.5,
      saddleZ: 4.5,
      facing: f,
      pitchAngle,
      flapPhase,
      isCrouching,
      loadout,
      hitFlash,
      weaponSpinAngle,
      weaponThrownOutOfHand,
    });
  }

  // 8. Near Wing Rig (sweeps in front in Z-buffer)
  drawArticulatedWing(true);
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
  };
}

// ============================================================================
// 6. MAIN ENTRY: DRAW MODULAR DRAGON AND RIDER (COMMON IK & NOBLE SNAKE.IO)
// ============================================================================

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
  } = params;

  const off = ensureOffscreen();
  if (!off) return;

  clearRigBuffers();
  const data32 = new Uint32Array(off.imgData.data.buffer);
  data32.fill(0);

  const scale = calculateDragonScale(dragon.level);
  const bodySpec = BODY_CATALOG[dragon.body];
  const colorSpec = COLOR_CATALOG[dragon.color];
  // Each voxel in our 3D rig is rendered at crisp 2x pixel magnification scaled by dragon level
  const PIXEL_SCALE = 1.85 * scale;

  if (bodySpec.isNoble) {
    // ------------------------------------------------------------------------
    // A. WINGLESS NOBLE LOOP DRAGON (SNAKE.IO PATH-FOLLOWING SPINE)
    // ------------------------------------------------------------------------
    // Sample 14 vertebral joints along the dragon's actual flight history
    const worldSpacing = BASE_NOBLE_SEGMENT_SPACING * PIXEL_SCALE;
    const worldSpine = serpentineHistory
      ? sampleSerpentineSpine(
          serpentineHistory,
          x,
          y,
          pitchAngle,
          worldSpacing,
          NOBLE_SPINE_JOINT_COUNT,
          animTime,
          1.8 * PIXEL_SCALE
        )
      : sampleSerpentineSpine(
          createSerpentineHistory(x, y, pitchAngle, worldSpacing, NOBLE_SPINE_JOINT_COUNT),
          x,
          y,
          pitchAngle,
          worldSpacing,
          NOBLE_SPINE_JOINT_COUNT,
          animTime,
          1.8 * PIXEL_SCALE
        );

    // Convert world spine joints into local rig voxel coordinates around head `(x, y)`
    const localSpine: { pos: Vec3; angle: number }[] = worldSpine.map((j, idx) => ({
      pos: [
        (j.x - x) / PIXEL_SCALE,
        (j.y - y) / PIXEL_SCALE,
        // Head and front coils sit slightly forward in Z so head overlaps trailing loops cleanly
        (NOBLE_SPINE_JOINT_COUNT - idx) * 0.45,
      ],
      angle: j.angle,
    }));

    const baseThickness = dragon.body === 'X-N04' ? 5.6 : dragon.body === 'X-N03' ? 3.9 : 4.5;

    // 1. Sweep the serpentine spine from tail-tip (k = N-1) to neck (k = 0)
    for (let k = localSpine.length - 1; k >= 1; k--) {
      const curr = localSpine[k];
      const prev = localSpine[k - 1];
      const uCurr = k / (localSpine.length - 1);
      const uPrev = (k - 1) / (localSpine.length - 1);

      // Taper smoothly from neck/chest bulge to whip tail
      const rCurr = Math.max(1.1, baseThickness * (1 - Math.pow(uCurr, 1.35) * 0.78));
      const rPrev = Math.max(1.3, baseThickness * (1 - Math.pow(uPrev, 1.35) * 0.78));

      // Alternating part IDs give crisp vertebral scale seams along the curving body
      const partId = 10 + (k >> 1);
      drawSweep3D(curr.pos, prev.pos, rCurr, rPrev, partId, k % 3 === 0 ? 1 : 0);

      // Dorsal ridge fins / spines perpendicular to each segment's local curve tangent
      if (k % 2 === 1 && k < localSpine.length - 2) {
        const ca = Math.cos(curr.angle);
        const sa = Math.sin(curr.angle);
        const upSign = ca >= -0.2 ? 1 : -1;
        const nx = sa * upSign;
        const ny = -ca * upSign;
        const spineTip: Vec3 = [
          curr.pos[0] + nx * (rCurr + 2.8) - ca * 1.5,
          curr.pos[1] + ny * (rCurr + 2.8) - sa * 1.5,
          curr.pos[2] + 0.5,
        ];
        drawSweep3D(curr.pos, spineTip, 1.2, 0.4, 38, 1);
      }
    }

    // 2. Subtype anatomical specializations along the path-following vertebrae
    if (dragon.body === 'X-N01' || dragon.body === 'X-N04') {
      // East Asian Lung (4 legs at joints 3 & 8) or North Lindworm (heavy forelegs at joint 3)
      const legJoints = dragon.body === 'X-N01' ? [3, 8] : [3];
      for (const jIdx of legJoints) {
        const j = localSpine[jIdx];
        if (!j) continue;
        const ca = Math.cos(j.angle);
        const sa = Math.sin(j.angle);
        const downSign = ca >= -0.2 ? 1 : -1;
        const dx = -sa * downSign;
        const dy = ca * downSign;
        const hip: Vec3 = [j.pos[0] + dx * 2, j.pos[1] + dy * 2, j.pos[2] + 2.5];
        const foot: Vec3 = [
          hip[0] + dx * 6.5 + ca * Math.sin(animTime * 7 + jIdx) * 2.5,
          hip[1] + dy * 6.5 + sa * Math.sin(animTime * 7 + jIdx) * 2.5,
          hip[2] + 1,
        ];
        const ikLeg = solveIk3D(hip, foot, 4.5, 4.5, [ca, sa, 0.5]);
        drawSweep3D(hip, ikLeg.joint, 2.2, 1.6, 32, 0);
        drawSweep3D(ikLeg.joint, ikLeg.end, 1.6, 1.1, 33, 0);
      }
    } else if (dragon.body === 'X-N02') {
      // South Sea Dragon webbed paddle-fins at joints 3, 6, 9 + tail fluke
      for (const jIdx of [3, 6, 9]) {
        const j = localSpine[jIdx];
        if (!j) continue;
        const ca = Math.cos(j.angle);
        const sa = Math.sin(j.angle);
        const finTip: Vec3 = [
          j.pos[0] - ca * 5 - sa * (6 + Math.sin(animTime * 8 + jIdx) * 2),
          j.pos[1] - sa * 5 + ca * (6 + Math.sin(animTime * 8 + jIdx) * 2),
          j.pos[2] + 2,
        ];
        const finBack: Vec3 = [j.pos[0] - ca * 6, j.pos[1] - sa * 6, j.pos[2] + 1.5];
        drawTriangleMembrane3D(j.pos, finTip, finBack, 34, 1, 0.45);
      }
    } else if (dragon.body === 'X-N03') {
      // West Limbless Wyrm flared cobra hood at joints 1..2
      const j1 = localSpine[1];
      if (j1) {
        const ca = Math.cos(j1.angle);
        const sa = Math.sin(j1.angle);
        drawSphere3D([j1.pos[0] - sa * 2.5, j1.pos[1] + ca * 2.5, j1.pos[2] + 1.5], 3.8, 35, 1);
        drawSphere3D([j1.pos[0] + sa * 2.5, j1.pos[1] - ca * 2.5, j1.pos[2] + 1.5], 3.8, 35, 1);
      }
    }

    // 3. Axis W Noble Aura Trail Clouds along the curved spine (Invariant P6: always wingless!)
    const auraCol =
      dragon.color === 'Y-P01'
        ? hex('#fef08a') >>> 0
        : dragon.color === 'Y-P02'
        ? hex('#f43f5e') >>> 0
        : hex(colorSpec.accentHex) >>> 0;
    for (const jIdx of [2, 5, 8, 11]) {
      const j = localSpine[jIdx];
      if (!j) continue;
      const ox = Math.cos(animTime * 6 + jIdx * 1.7) * 4.5;
      const oy = Math.sin(animTime * 5 + jIdx * 1.4) * 4.5;
      drawSphere3D(
        [j.pos[0] + ox, j.pos[1] + oy, j.pos[2] - 2],
        2.1 - jIdx * 0.1,
        75,
        2,
        auraCol
      );
    }

    // 4. Head & Articulated Jaw at spine joint 0 aiming along head tangent
    drawRiggedDragonHead3D({
      neckEnd: localSpine[0].pos,
      headDirAngle: localSpine[0].angle,
      facingDir: Math.cos(localSpine[0].angle) >= 0 ? 1 : -1,
      dragon,
      jawGlowProgress,
      isCrouching,
    });

    // 5. Mounted PixelFX 3D IK Rider at Vertebra Joint 2 (behind neck)
    if (loadout && localSpine[2]) {
      const sJoint = localSpine[2];
      const riderFacing: 1 | -1 = Math.cos(sJoint.angle) >= -0.1 ? 1 : -1;
      stampPixelFxRiderIntoBuffer({
        saddleX: sJoint.pos[0],
        saddleY: sJoint.pos[1] - 4,
        saddleZ: sJoint.pos[2] + 5,
        facing: riderFacing,
        pitchAngle: sJoint.angle,
        flapPhase,
        isCrouching,
        loadout,
        hitFlash,
        weaponSpinAngle,
        weaponThrownOutOfHand,
      });
    }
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
    ctx.strokeStyle = '#38bdf8';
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
