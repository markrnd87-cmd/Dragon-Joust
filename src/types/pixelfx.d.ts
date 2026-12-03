declare module 'pixelfx' {
  export interface PixelFxFrame {
    w: number;
    h: number;
    ox: number;
    oy: number;
    color: Uint32Array;
    light: Uint32Array;
  }

  export interface PixelFxMeta {
    name?: string;
    desc?: string;
    tags?: string[];
    size?: [number, number];
    origin?: [number, number];
    duration?: number;
    loop?: boolean;
    fps?: number;
    bg?: string;
    actor?: number | boolean;
    options?: Record<string, any>;
  }

  export interface PixelFxModule {
    meta?: PixelFxMeta;
    create?: (opts: Record<string, any>) => any;
    draw?: (p: any, t: number, opts: Record<string, any>) => void;
    drawBack?: (p: any, t: number, opts: Record<string, any>) => void;
  }

  export interface PixelFxInstance {
    meta: PixelFxMeta;
    options: Record<string, any>;
    readonly t: number;
    update: (dt: number) => void;
    draw: (frame: PixelFxFrame, layer?: 'back' | 'front') => void;
    stop: () => void;
    done: () => boolean;
  }

  export interface PixelFxPose {
    x?: number;
    y?: number;
    lean?: number;
    crouch?: number;
    yaw?: number;
    turn?: number;
    twist?: number;
    face?: 1 | -1;
    hx?: number;
    hy?: number;
    fx?: number;
    fy?: number;
    fz?: number;
    bx?: number;
    by?: number;
    bz?: number;
    ffx?: number;
    ffy?: number;
    fbx?: number;
    fby?: number;
    armsFront?: boolean;
    weapon?: 'sword' | 'greatsword' | 'dagger' | 'spear' | 'hammer' | 'scythe' | 'claw' | 'bow' | 'pistol' | 'launcher' | 'handle';
    sa?: number;
    two?: boolean;
    wl?: number;
    wz?: number;
    offWeapon?: 'sword' | 'greatsword' | 'dagger' | 'spear' | 'hammer' | 'scythe' | 'claw' | 'bow' | 'pistol' | 'launcher' | 'handle';
    sb?: number;
    toeF?: boolean;
    toeB?: boolean;
    ghost?: boolean;
  }

  export interface PixelFxPosedResult {
    n: number;
    xs: Int16Array;
    ys: Int16Array;
    color: Uint32Array;
    src: Int16Array;
    ink: Uint8Array;
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    z: number;
  }

  export interface PixelFxSkeleton {
    joints: Record<string, [number, number, number]>;
    bones: [string, string][];
    handles: string[];
  }

  export interface PixelFxPosedPart {
    name: string;
    part: number;
    n: number;
    xs: Int16Array;
    ys: Int16Array;
    color: Uint32Array;
    cx: number;
    cy: number;
    z: number;
  }

  export const STAND: PixelFxPose;
  export function posed(pose: PixelFxPose): PixelFxPosedResult;
  export function skeleton(pose: PixelFxPose): PixelFxSkeleton;
  export function posedParts(pose: PixelFxPose): PixelFxPosedPart[];
  export function lerpPose(a: PixelFxPose, b: PixelFxPose, u: number): PixelFxPose;
  export function poseAt(track: [number, PixelFxPose, string?][], t: number): PixelFxPose;
  export function hex(color: string | number): number;
  export function fit(ramp: (string | number)[], n: number): number[];
  export function mix(a: number, b: number, t: number): number;
  export function clamp(x: number, a?: number, b?: number): number;
  export const WHITE: number;
  export class Rng {
    constructor(seed?: number);
    next(): number;
    range(a: number, b: number): number;
    int(a: number, b: number): number;
    chance(p?: number): boolean;
    pick<T>(list: T[]): T;
  }
  export function bolt(
    r: Rng,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    opts?: { jag?: number; depth?: number }
  ): [number, number][];
  export function forks(
    r: Rng,
    path: [number, number][],
    opts?: { count?: number; len?: number; jag?: number; spread?: number }
  ): [number, number][][];
  export function sparkle(
    p: any,
    x: number,
    y: number,
    arm: number,
    c: number,
    tip?: number,
    k?: number
  ): void;
  export function flare(
    p: any,
    x: number,
    y: number,
    L: number,
    k: number,
    ramp: number[]
  ): void;

  export function createFrame(
    w: number,
    h: number,
    ox?: number,
    oy?: number
  ): PixelFxFrame;
  export function clearFrame(frame: PixelFxFrame): PixelFxFrame;
  export function createFx(
    mod: PixelFxModule,
    options?: Record<string, any>
  ): PixelFxInstance;
  export function composite(
    frame: PixelFxFrame,
    out: Uint8ClampedArray,
    bg?: number | Uint32Array | null,
    lightK?: number
  ): Uint8ClampedArray;
}

declare module 'pixelfx/fx/index' {
  import { PixelFxModule } from 'pixelfx';

  export interface PixelFxCategory {
    id: string;
    name: string;
    blurb: string;
  }

  export const categories: PixelFxCategory[];
  export const effects: Record<string, PixelFxModule>;
}
