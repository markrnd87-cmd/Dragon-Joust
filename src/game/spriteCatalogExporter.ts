/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon Joust — Automated Sprite Catalog PNG Exporter
 *
 * Renders crisp, nearest-neighbor PNG snapshots directly from the live procedural
 * PixelFX 3D IK Dragon/Rider/Monster rigs, Falling-Sand Resource sprites, Biome Hex
 * Tiles, World Map POI Dioramas, and Castle/Lair Fortresses so `README.md` stays
 * visually synchronized with the real game renderers.
 */

import { clearFrame, composite, createFrame, createFx } from 'pixelfx';
import {
  BODY_CATALOG,
  COLOR_CATALOG,
  GEM_CATALOG,
  HEAD_CATALOG,
  INGREDIENT_CATALOG,
  LAIR_ARCHETYPE_CATALOG,
  METAL_CATALOG,
  MONSTER_CATALOG,
  PROPULSION_CATALOG,
} from './catalogs';
import {
  COMMON_BODY_4GREY_SPRITES,
  DRAGON_4GREY_PALETTE,
  DRAGON_HEAD_4GREY_SPRITES,
  NOBLE_BODY_4GREY_SPRITES,
  NOBLE_HEAD_4GREY_SPRITES,
  parse4GreyChar,
} from './dragonBaseSprites';
import {
  advanceSerpentineHistory,
  createSerpentineHistory,
  drawModularDragonAndRider,
  drawModularMonsterRigged,
} from './dragonRig';
import {
  ALL_HEX_TERRAIN_KEYS,
  createHexTerrainPixelFxModule,
  HEX_TILE_TEX_H,
  HEX_TILE_TEX_W,
} from './hexTilePixelFx';
import {
  ALL_LAIR_ARCHETYPES,
  createLairSpritePixelFxModule,
  LAIR_SPRITE_TEX_H,
  LAIR_SPRITE_TEX_W,
} from './lairSpritePixelFx';
import {
  ALL_POI_ARCHETYPES,
  createPoiSpritePixelFxModule,
  POI_SPRITE_TEX_H,
  POI_SPRITE_TEX_W,
} from './poiSpritePixelFx';
import { stampResourcePickupSprite } from './resourceSprites';
import {
  BodySlotId,
  CargoItem,
  ColorSlotId,
  DragonEntity,
  EggRarityTier,
  GemElement,
  GemSlotId,
  HeadSlotId,
  IngredientSlotId,
  MaterialSlotId,
  MetalResourceId,
  MonsterEntity,
  MonsterTypeId,
  PropulsionSlotId,
  RiderLoadout,
  RoyalPerson,
  WeaponSlotId,
} from './types';
import {
  CELL_OWNER_NEUTRAL,
  CELL_OWNER_PLAYER,
  CellMat,
  hexToAbgr,
  WorkbookSandMatrix,
} from '../simulation/WorkbookSandMatrix';
import {
  FantasyRace,
  FeudalRank,
  resolveRoyalMatrixIdentity,
  UNHELMETED_RACIAL_HEAD_MASKS_6X5,
  UNIVERSAL_HUMANOID_BODY_6X8,
} from '../engine/entities/RoyalMatrixAndAuras';
import { getPixelFxModule, LEFT_HAND_PIXELFX } from './pixelfxMaps';
import { getGemElementPalette } from './customJoustPixelFx';

const BG_FILL = '#0b0f1a';
const BORDER_STROKE = '#26334d';

// ============================================================================
// HEADLESS 2D CANVAS + PURE-TS PNG ENCODER (FOR NODE.JS & BROWSER PARITY)
// ============================================================================

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(buf: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < buf.length; i++) {
    a = (a + buf[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const trip = (b0 << 16) | (b1 << 8) | b2;
    out += chars[(trip >> 18) & 0x3f];
    out += chars[(trip >> 12) & 0x3f];
    out += i + 1 < bytes.length ? chars[(trip >> 6) & 0x3f] : '=';
    out += i + 2 < bytes.length ? chars[trip & 0x3f] : '=';
  }
  return out;
}

function encodeRgbaToPngDataUrl(width: number, height: number, rgba: Uint8ClampedArray): string {
  const rowStride = width * 4 + 1;
  const raw = new Uint8Array(height * rowStride);
  for (let y = 0; y < height; y++) {
    const dstOff = y * rowStride;
    raw[dstOff] = 0; // Filter type 0 (None)
    const srcOff = y * width * 4;
    raw.set(rgba.subarray(srcOff, srcOff + width * 4), dstOff + 1);
  }

  // Uncompressed Zlib stream wrapping 65,535-byte stored DEFLATE blocks
  const maxBlock = 65535;
  const numBlocks = Math.max(1, Math.ceil(raw.length / maxBlock));
  const zlibData = new Uint8Array(2 + numBlocks * 5 + raw.length + 4);
  zlibData[0] = 0x78;
  zlibData[1] = 0x01;
  let zPos = 2;
  for (let b = 0; b < numBlocks; b++) {
    const start = b * maxBlock;
    const end = Math.min(raw.length, start + maxBlock);
    const len = end - start;
    const isLast = b === numBlocks - 1 ? 1 : 0;
    const nlen = ~len & 0xffff;
    zlibData[zPos++] = isLast;
    zlibData[zPos++] = len & 0xff;
    zlibData[zPos++] = (len >> 8) & 0xff;
    zlibData[zPos++] = nlen & 0xff;
    zlibData[zPos++] = (nlen >> 8) & 0xff;
    zlibData.set(raw.subarray(start, end), zPos);
    zPos += len;
  }
  const adler = adler32(raw);
  zlibData[zPos++] = (adler >>> 24) & 0xff;
  zlibData[zPos++] = (adler >>> 16) & 0xff;
  zlibData[zPos++] = (adler >>> 8) & 0xff;
  zlibData[zPos++] = adler & 0xff;

  const makeChunk = (typeStr: string, payload: Uint8Array): Uint8Array => {
    const chunk = new Uint8Array(12 + payload.length);
    const len = payload.length;
    chunk[0] = (len >>> 24) & 0xff;
    chunk[1] = (len >>> 16) & 0xff;
    chunk[2] = (len >>> 8) & 0xff;
    chunk[3] = len & 0xff;
    for (let i = 0; i < 4; i++) chunk[4 + i] = typeStr.charCodeAt(i);
    chunk.set(payload, 8);
    const crc = crc32(chunk.subarray(4, 8 + payload.length));
    const cOff = 8 + payload.length;
    chunk[cOff] = (crc >>> 24) & 0xff;
    chunk[cOff + 1] = (crc >>> 16) & 0xff;
    chunk[cOff + 2] = (crc >>> 8) & 0xff;
    chunk[cOff + 3] = crc & 0xff;
    return chunk;
  };

  const ihdr = new Uint8Array(13);
  ihdr[0] = (width >>> 24) & 0xff;
  ihdr[1] = (width >>> 16) & 0xff;
  ihdr[2] = (width >>> 8) & 0xff;
  ihdr[3] = width & 0xff;
  ihdr[4] = (height >>> 24) & 0xff;
  ihdr[5] = (height >>> 16) & 0xff;
  ihdr[6] = (height >>> 8) & 0xff;
  ihdr[7] = height & 0xff;
  ihdr[8] = 8; // Bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdrChunk = makeChunk('IHDR', ihdr);
  const idatChunk = makeChunk('IDAT', zlibData);
  const iendChunk = makeChunk('IEND', new Uint8Array(0));

  const png = new Uint8Array(
    sig.length + ihdrChunk.length + idatChunk.length + iendChunk.length
  );
  let p = 0;
  png.set(sig, p);
  p += sig.length;
  png.set(ihdrChunk, p);
  p += ihdrChunk.length;
  png.set(idatChunk, p);
  p += idatChunk.length;
  png.set(iendChunk, p);

  return `data:image/png;base64,${uint8ToBase64(png)}`;
}

function parseHexToRgba(hexStr: string): [number, number, number, number] {
  const clean = hexStr.replace('#', '').trim();
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16) || 0,
      parseInt(clean.slice(2, 4), 16) || 0,
      parseInt(clean.slice(4, 6), 16) || 0,
      255,
    ];
  }
  return [11, 15, 26, 255];
}

function createCrossEnvCanvas(w: number, h: number): HTMLCanvasElement {
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  const rgba = new Uint8ClampedArray(w * h * 4);
  let tx = 0;
  let ty = 0;
  let sxScale = 1;
  let syScale = 1;
  const stack: { tx: number; ty: number; sx: number; sy: number }[] = [];

  const ctx = {
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    imageSmoothingEnabled: false,
    save() {
      stack.push({ tx, ty, sx: sxScale, sy: syScale });
    },
    restore() {
      const top = stack.pop();
      if (top) {
        tx = top.tx;
        ty = top.ty;
        sxScale = top.sx;
        syScale = top.sy;
      }
    },
    translate(dx: number, dy: number) {
      tx += dx * sxScale;
      ty += dy * syScale;
    },
    scale(sx: number, sy: number) {
      sxScale *= sx;
      syScale *= sy;
    },
    clearRect(x: number, y: number, rw: number, rh: number) {
      const x0 = Math.max(0, Math.floor(tx + x * sxScale));
      const y0 = Math.max(0, Math.floor(ty + y * syScale));
      const x1 = Math.min(w, Math.ceil(tx + (x + rw) * sxScale));
      const y1 = Math.min(h, Math.ceil(ty + (y + rh) * syScale));
      for (let py = y0; py < y1; py++) {
        for (let px = x0; px < x1; px++) {
          const idx = (py * w + px) * 4;
          rgba[idx] = 0;
          rgba[idx + 1] = 0;
          rgba[idx + 2] = 0;
          rgba[idx + 3] = 0;
        }
      }
    },
    fillRect(x: number, y: number, rw: number, rh: number) {
      const [r, g, b, a] = parseHexToRgba(String(this.fillStyle));
      const x0 = Math.max(0, Math.floor(tx + x * sxScale));
      const y0 = Math.max(0, Math.floor(ty + y * syScale));
      const x1 = Math.min(w, Math.ceil(tx + (x + rw) * sxScale));
      const y1 = Math.min(h, Math.ceil(ty + (y + rh) * syScale));
      for (let py = y0; py < y1; py++) {
        for (let px = x0; px < x1; px++) {
          const idx = (py * w + px) * 4;
          rgba[idx] = r;
          rgba[idx + 1] = g;
          rgba[idx + 2] = b;
          rgba[idx + 3] = a;
        }
      }
    },
    strokeRect(x: number, y: number, rw: number, rh: number) {
      const [r, g, b, a] = parseHexToRgba(String(this.strokeStyle));
      const lw = Math.max(1, Math.round(this.lineWidth));
      const x0 = Math.round(tx + x * sxScale);
      const y0 = Math.round(ty + y * syScale);
      const x1 = Math.round(tx + (x + rw) * sxScale);
      const y1 = Math.round(ty + (y + rh) * syScale);
      for (let py = Math.max(0, y0); py < Math.min(h, y1); py++) {
        for (let px = Math.max(0, x0); px < Math.min(w, x1); px++) {
          if (
            px - x0 < lw ||
            x1 - 1 - px < lw ||
            py - y0 < lw ||
            y1 - 1 - py < lw
          ) {
            const idx = (py * w + px) * 4;
            rgba[idx] = r;
            rgba[idx + 1] = g;
            rgba[idx + 2] = b;
            rgba[idx + 3] = a;
          }
        }
      }
    },
    createImageData(iw: number, ih: number): ImageData {
      return {
        data: new Uint8ClampedArray(iw * ih * 4),
        width: iw,
        height: ih,
        colorSpace: 'srgb',
      } as ImageData;
    },
    getImageData(ix: number, iy: number, iw: number, ih: number): ImageData {
      const out = new Uint8ClampedArray(iw * ih * 4);
      for (let ry = 0; ry < ih; ry++) {
        const sy = iy + ry;
        if (sy < 0 || sy >= h) continue;
        for (let rx = 0; rx < iw; rx++) {
          const sx = ix + rx;
          if (sx < 0 || sx >= w) continue;
          const sIdx = (sy * w + sx) * 4;
          const dIdx = (ry * iw + rx) * 4;
          out[dIdx] = rgba[sIdx];
          out[dIdx + 1] = rgba[sIdx + 1];
          out[dIdx + 2] = rgba[sIdx + 2];
          out[dIdx + 3] = rgba[sIdx + 3];
        }
      }
      return { data: out, width: iw, height: ih, colorSpace: 'srgb' } as ImageData;
    },
    putImageData(img: ImageData, dx: number, dy: number) {
      for (let ry = 0; ry < img.height; ry++) {
        const py = dy + ry;
        if (py < 0 || py >= h) continue;
        for (let rx = 0; rx < img.width; rx++) {
          const px = dx + rx;
          if (px < 0 || px >= w) continue;
          const sIdx = (ry * img.width + rx) * 4;
          const dIdx = (py * w + px) * 4;
          rgba[dIdx] = img.data[sIdx];
          rgba[dIdx + 1] = img.data[sIdx + 1];
          rgba[dIdx + 2] = img.data[sIdx + 2];
          rgba[dIdx + 3] = img.data[sIdx + 3];
        }
      }
    },
    drawImage(
      src: any,
      a1: number,
      a2: number,
      a3?: number,
      a4?: number,
      a5?: number,
      a6?: number,
      a7?: number,
      a8?: number
    ) {
      const srcRgba: Uint8ClampedArray | undefined = src?._rgba;
      if (!srcRgba) return;
      const srcW: number = src.width;
      const srcH: number = src.height;
      let sx = 0;
      let sy = 0;
      let sw = srcW;
      let sh = srcH;
      let dx = a1;
      let dy = a2;
      let dw = a3 ?? srcW;
      let dh = a4 ?? srcH;
      if (a5 !== undefined && a6 !== undefined && a7 !== undefined && a8 !== undefined) {
        sx = a1;
        sy = a2;
        sw = a3!;
        sh = a4!;
        dx = a5;
        dy = a6;
        dw = a7;
        dh = a8;
      }
      const dstX0 = Math.round(tx + dx * sxScale);
      const dstY0 = Math.round(ty + dy * syScale);
      const dstW = Math.max(1, Math.round(dw * Math.abs(sxScale)));
      const dstH = Math.max(1, Math.round(dh * Math.abs(syScale)));

      for (let ry = 0; ry < dstH; ry++) {
        const py = dstY0 + ry;
        if (py < 0 || py >= h) continue;
        const sampleY = Math.min(srcH - 1, Math.max(0, Math.floor(sy + (ry / dstH) * sh)));
        for (let rx = 0; rx < dstW; rx++) {
          const px = dstX0 + rx;
          if (px < 0 || px >= w) continue;
          const sampleX = Math.min(srcW - 1, Math.max(0, Math.floor(sx + (rx / dstW) * sw)));
          const sIdx = (sampleY * srcW + sampleX) * 4;
          const sa = srcRgba[sIdx + 3];
          if (sa === 0) continue;
          const dIdx = (py * w + px) * 4;
          if (sa === 255 || rgba[dIdx + 3] === 0) {
            rgba[dIdx] = srcRgba[sIdx];
            rgba[dIdx + 1] = srcRgba[sIdx + 1];
            rgba[dIdx + 2] = srcRgba[sIdx + 2];
            rgba[dIdx + 3] = sa;
          } else {
            const alpha = sa / 255;
            const inv = 1 - alpha;
            rgba[dIdx] = Math.round(srcRgba[sIdx] * alpha + rgba[dIdx] * inv);
            rgba[dIdx + 1] = Math.round(srcRgba[sIdx + 1] * alpha + rgba[dIdx + 1] * inv);
            rgba[dIdx + 2] = Math.round(srcRgba[sIdx + 2] * alpha + rgba[dIdx + 2] * inv);
            rgba[dIdx + 3] = Math.min(255, sa + Math.round(rgba[dIdx + 3] * inv));
          }
        }
      }
    },
  };

  return {
    width: w,
    height: h,
    _rgba: rgba,
    getContext: () => ctx,
    toDataURL: () => encodeRgbaToPngDataUrl(w, h, rgba),
  } as unknown as HTMLCanvasElement;
}

function makeCanvas(w: number, h: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = createCrossEnvCanvas(w, h);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = BG_FILL;
  ctx.fillRect(0, 0, w, h);
  return { canvas, ctx };
}

function finalizeCanvas(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): string {
  ctx.strokeStyle = BORDER_STROKE;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);
  return canvas.toDataURL('image/png');
}

function makeSampleDragon(overrides: Partial<DragonEntity> = {}): DragonEntity {
  const body: BodySlotId = overrides.body ?? 'X-C02';
  const isNoble = BODY_CATALOG[body].isNoble;
  return {
    id: 'preview-dragon',
    name: 'Preview Dragon',
    factionId: 'PLAYER',
    level: 2,
    xp: 0,
    hp: 120,
    maxHp: 120,
    body,
    color: 'Y-C01',
    secondaryColor: 'Y-C02',
    head: 'Z-01',
    propulsion: isNoble ? 'W-A01' : 'W-W01',
    dormantColor: 'Y-C02',
    dormantPropulsion: isNoble ? 'W-A02' : 'W-W02',
    bondedRoyalId: null,
    breedingCooldownDays: 0,
    catalystGemDigested: null,
    catalystIngotDigested: false,
    stomachCargo: [],
    hasFlownThisTurn: false,
    ...overrides,
  };
}

function makeSampleLoadout(overrides: Partial<RiderLoadout> = {}): RiderLoadout {
  return {
    helmet: 'H-01',
    helmetMaterial: 'MAT-02',
    armour: 'A-01',
    armourMaterial: 'MAT-02',
    weapon: 'WP-01',
    weaponMaterial: 'MAT-02',
    leftHandForm: 'LH-01',
    leftHandElement: 'Fire',
    leftHandMaterial: 'MAT-02',
    equippedCrownId: null,
    ...overrides,
  };
}

function makeCurvedSerpentineHistory(headX: number, headY: number) {
  const hist = createSerpentineHistory(headX - 100, headY, 0, 10, 16);
  for (let i = 1; i <= 50; i++) {
    const u = i / 50;
    const x = headX - 100 + u * 100;
    const y = headY + Math.sin(u * Math.PI * 2.1) * 19;
    const dy = Math.cos(u * Math.PI * 2.1) * 19 * (Math.PI * 2.1) / 100;
    advanceSerpentineHistory(hist, x, y, Math.atan2(dy, 1), 320);
  }
  return hist;
}

function renderPixelFxModuleToDataUrl(params: {
  mod: any;
  texW: number;
  texH: number;
  scale: number;
  opts: Record<string, any>;
  simSteps?: number;
}): string {
  const { mod, texW, texH, scale, opts, simSteps = 12 } = params;
  const frame = createFrame(texW, texH);
  const fx = createFx(mod, opts);
  for (let i = 0; i < simSteps; i++) {
    fx.update(1 / 24);
  }
  clearFrame(frame);
  fx.draw(frame);

  const rawCanvas = createCrossEnvCanvas(texW, texH);
  const rawCtx = rawCanvas.getContext('2d')!;
  const imgData = rawCtx.createImageData(texW, texH);
  composite(frame, imgData.data, null, 1.15);
  rawCtx.putImageData(imgData, 0, 0);

  const outW = texW * scale + 16;
  const outH = texH * scale + 16;
  const { canvas, ctx } = makeCanvas(outW, outH);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(rawCanvas, 0, 0, texW, texH, 8, 8, texW * scale, texH * scale);
  return finalizeCanvas(canvas, ctx);
}

function renderResourcePickupToDataUrl(params: {
  item: CargoItem;
  royalShielded?: boolean;
  animTime?: number;
}): string {
  const { item, royalShielded = false, animTime = 0.6 } = params;
  const gridW = 28;
  const gridH = 28;
  const sand = new WorkbookSandMatrix(gridW, gridH, 777);
  stampResourcePickupSprite({
    sandMatrix: sand,
    arenaX: (gridW / 2) * 4,
    arenaY: (gridH / 2) * 4,
    item,
    animTime,
    facing: 1,
    hopPhase: 0.25,
    isAirborne: false,
    armedNova: false,
    spinPhase: 0.2,
    royalShielded,
  });

  const frame = createFrame(gridW, gridH);
  clearFrame(frame);
  sand.drawToPixelFxFrame(frame);

  const rawCanvas = createCrossEnvCanvas(gridW, gridH);
  const rawCtx = rawCanvas.getContext('2d')!;
  const imgData = rawCtx.createImageData(gridW, gridH);
  composite(frame, imgData.data, null, 1.15);
  rawCtx.putImageData(imgData, 0, 0);

  const scale = 4;
  const { canvas, ctx } = makeCanvas(gridW * scale, gridH * scale);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(rawCanvas, 0, 0, gridW, gridH, 0, 0, gridW * scale, gridH * scale);
  return finalizeCanvas(canvas, ctx);
}

/**
 * Renders an unhelmeted 8×Element Royal Matrix portrait (matching `SandRoyalPortraitStage`)
 * with its 6×5 racial head silhouette, 6×8 feudal armor, open royal crown/tiara, right-hand
 * weapon, left-hand elemental relic aura, and optional prison cell side bars.
 */
function renderRoyalMatrixPortraitToDataUrl(params: {
  race: FantasyRace;
  nativeElement: GemElement;
  secondaryElement?: GemElement;
  rank?: RoyalPerson['rank'];
  weapon?: WeaponSlotId;
  leftHandForm?: RiderLoadout['leftHandForm'];
  isHostage?: boolean;
  hasCrown?: boolean;
}): string {
  const {
    race,
    nativeElement,
    secondaryElement,
    rank = 'BIO-04',
    weapon = 'WP-01',
    leftHandForm = 'LH-01',
    isHostage = false,
    hasCrown = rank === 'BIO-04',
  } = params;

  const fxW = 48;
  const fxH = 38;
  const sand = new WorkbookSandMatrix(fxW, fxH, 905);
  const loadout = makeSampleLoadout({
    weapon,
    leftHandForm,
    leftHandElement: nativeElement,
    equippedCrownId: hasCrown ? 'crown-royal' : null,
  });

  const royal: RoyalPerson = {
    id: `preview-royal-${race}-${nativeElement}`,
    name: 'Royal Preview',
    gender: 'F',
    rank,
    originFactionId: 'PLAYER',
    currentFactionId: 'PLAYER',
    isForceWed: false,
    isHostage,
    maturationDaysRemaining: 0,
    spouseId: secondaryElement ? 'spouse-preview' : null,
    bondedDragonId: null,
    isGovernor: rank === 'BIO-04',
    woundedTurns: 0,
    hasTiara: true,
    race,
    nativeElement,
    secondaryElement,
    loadout,
  };

  const identity = resolveRoyalMatrixIdentity(royal, loadout);
  const relicElement = identity.nativeGemElement;
  const relicPalette = getGemElementPalette(relicElement);
  const fxId = isHostage ? 'shadow/hex-sigil' : LEFT_HAND_PIXELFX[loadout.leftHandForm];
  const bgFx = createFx(getPixelFxModule(fxId), {
    x: Math.round(fxW * 0.5),
    y: Math.round(fxH * 0.52),
    ...(isHostage ? {} : { element: relicElement, palette: relicPalette }),
  });
  for (let i = 0; i < 10; i++) {
    bgFx.update(1 / 24);
  }

  const cx = Math.round(fxW * 0.5);
  const cy = Math.round(fxH * 0.64);
  const t = 0.6;

  const outlineCol = hexToAbgr(identity.outlineHex) >>> 0;
  const primaryCol = hexToAbgr(identity.primaryHex) >>> 0;
  const midtoneCol = hexToAbgr(identity.midtoneHex) >>> 0;
  const crownHighlightCol = hexToAbgr(identity.crownHex) >>> 0;
  const secondaryCol = hexToAbgr(identity.secondaryHex ?? identity.crownHex) >>> 0;
  const goldCol = hexToAbgr('#facc15') >>> 0;
  const wepCol = hexToAbgr('#f8fafc') >>> 0;
  const relicCol = hexToAbgr(identity.primaryHex) >>> 0;

  // 1. Flowing elemental heraldic cape behind character
  for (let dy = -5; dy <= 7; dy++) {
    const wave = Math.round(Math.sin(t * 4 + dy * 0.5) * 1.5);
    for (let dx = -7; dx <= -2; dx++) {
      const isTrim = dx === -7 || dy === 7;
      sand.stampSpritePixel(
        cx + dx + wave,
        cy + dy,
        CellMat.GearSilver,
        isTrim ? secondaryCol : primaryCol,
        CELL_OWNER_PLAYER
      );
    }
  }

  // 2. Universal 6×8 Humanoid Body (upscaled 2× horizontal, 1.5× vertical)
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 6; c++) {
      const val = UNIVERSAL_HUMANOID_BODY_6X8[r * 6 + c];
      if (val === 0) continue;
      const bCol =
        val === 1
          ? outlineCol
          : val === 2
          ? identity.secondaryHex && (r === 1 || r === 4)
            ? secondaryCol
            : primaryCol
          : val === 3
          ? midtoneCol
          : crownHighlightCol;
      const px0 = cx + (c - 3) * 2;
      const py0 = cy - 6 + Math.round(r * 1.5);
      sand.stampSpritePixel(px0, py0, CellMat.GearSilver, bCol, CELL_OWNER_PLAYER);
      sand.stampSpritePixel(px0 + 1, py0, CellMat.GearSilver, bCol, CELL_OWNER_PLAYER);
    }
  }

  // 3. Unhelmeted 6×5 Racial Head Mask (upscaled 2×)
  const hx = cx;
  const hy = cy - 10;
  const headMask =
    UNHELMETED_RACIAL_HEAD_MASKS_6X5[identity.race] ??
    UNHELMETED_RACIAL_HEAD_MASKS_6X5[FantasyRace.HUMAN];
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 6; c++) {
      const val = headMask[r * 6 + c];
      if (val === 0) continue;
      const hCol =
        val === 1
          ? outlineCol
          : val === 2
          ? primaryCol
          : val === 3
          ? midtoneCol
          : crownHighlightCol;
      const px0 = hx + (c - 3) * 2;
      const py0 = hy - 5 + r * 2;
      for (let oy = 0; oy < 2; oy++) {
        for (let ox = 0; ox < 2; ox++) {
          sand.stampSpritePixel(
            px0 + ox,
            py0 + oy,
            val === 4 ? CellMat.CrownToken : CellMat.GearGold,
            hCol,
            CELL_OWNER_PLAYER
          );
        }
      }
    }
  }

  // 4. Open Royal Crown or Tiara spikes perched ABOVE the unhelmeted racial head
  if (
    identity.feudalRank >= FeudalRank.DUKE ||
    loadout.equippedCrownId ||
    royal.hasTiara
  ) {
    const crownCol =
      identity.feudalRank === FeudalRank.MONARCH || loadout.equippedCrownId
        ? goldCol
        : crownHighlightCol;
    for (let dx = -4; dx <= 4; dx += 2) {
      sand.stampSpritePixel(hx + dx, hy - 6, CellMat.CrownToken, crownCol, CELL_OWNER_PLAYER);
      if (dx === -4 || dx === 0 || dx === 4) {
        sand.stampSpritePixel(hx + dx, hy - 7, CellMat.CrownToken, crownCol, CELL_OWNER_PLAYER);
      }
    }
  }

  // 5. Right-hand Weapon Silhouette
  const wx = cx + 8;
  const wy = cy - 4;
  if (weapon === 'WP-01') {
    for (let s = -4; s <= 12; s++) {
      sand.stampSpritePixel(
        wx + Math.round(s * 0.7),
        wy - Math.round(s * 0.5),
        CellMat.GearGold,
        wepCol,
        CELL_OWNER_PLAYER
      );
    }
  } else if (weapon === 'WP-02') {
    for (let a = -5; a <= 5; a++) {
      const bx = wx + 3 - Math.round((a * a) / 8);
      sand.stampSpritePixel(bx, wy + a, CellMat.GearGold, wepCol, CELL_OWNER_PLAYER);
    }
  } else {
    for (let s = 0; s <= 8; s++) {
      sand.stampSpritePixel(wx + s, wy - s, CellMat.GearGold, wepCol, CELL_OWNER_PLAYER);
    }
  }

  // 6. Left-hand Elemental Relic Gem Glow
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (dx * dx + dy * dy <= 4) {
        sand.stampSpritePixel(
          cx - 7 + dx,
          cy - 2 + dy,
          CellMat.GemCrystal,
          relicCol,
          CELL_OWNER_PLAYER
        );
      }
    }
  }

  // 7. Side-only prison bars when hostage (keeping center racial head clear)
  if (isHostage) {
    const barCol = hexToAbgr('#475569') >>> 0;
    for (const bx of [cx - 17, cx - 13, cx + 13, cx + 17]) {
      for (let by = 2; by < fxH - 2; by++) {
        sand.stampSpritePixel(bx, by, CellMat.InvulnMetal, barCol, CELL_OWNER_NEUTRAL);
      }
    }
  }

  const frame = createFrame(fxW, fxH);
  clearFrame(frame);
  bgFx.draw(frame);
  sand.drawToPixelFxFrame(frame);

  const rawCanvas = createCrossEnvCanvas(fxW, fxH);
  const rawCtx = rawCanvas.getContext('2d')!;
  const imgData = rawCtx.createImageData(fxW, fxH);
  composite(frame, imgData.data, null, 1.15);
  rawCtx.putImageData(imgData, 0, 0);

  const scale = 3;
  const { canvas, ctx } = makeCanvas(fxW * scale, fxH * scale);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(rawCanvas, 0, 0, fxW, fxH, 0, 0, fxW * scale, fxH * scale);
  return finalizeCanvas(canvas, ctx);
}

function renderAutoFramedSprite(params: {
  outW: number;
  outH: number;
  pad?: number;
  maxScale?: number;
  scratchW?: number;
  scratchH?: number;
  draw: (ctx: CanvasRenderingContext2D, cx: number, cy: number) => void;
}): string {
  const {
    outW,
    outH,
    pad = 12,
    maxScale = 2.0,
    scratchW = 580,
    scratchH = 380,
    draw,
  } = params;

  const scratch = createCrossEnvCanvas(scratchW, scratchH);
  const sCtx = scratch.getContext('2d')!;
  sCtx.imageSmoothingEnabled = false;
  sCtx.clearRect(0, 0, scratchW, scratchH);

  draw(sCtx, Math.floor(scratchW * 0.55), Math.floor(scratchH * 0.56));

  const img = sCtx.getImageData(0, 0, scratchW, scratchH).data;
  let minX = scratchW;
  let minY = scratchH;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < scratchH; y++) {
    const rowOff = y * scratchW * 4;
    for (let x = 0; x < scratchW; x++) {
      if (img[rowOff + x * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const { canvas, ctx } = makeCanvas(outW, outH);
  if (maxX >= minX && maxY >= minY) {
    const srcW = maxX - minX + 1;
    const srcH = maxY - minY + 1;
    const availW = outW - pad * 2;
    const availH = outH - pad * 2;
    const scale = Math.min(maxScale, availW / srcW, availH / srcH);
    const dstW = Math.round(srcW * scale);
    const dstH = Math.round(srcH * scale);
    const dstX = Math.round((outW - dstW) / 2);
    const dstY = Math.round((outH - dstH) / 2);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(scratch, minX, minY, srcW, srcH, dstX, dstY, dstW, dstH);
  }
  return finalizeCanvas(canvas, ctx);
}

/**
 * Generates PNG data URLs for EVERY visual sprite category in Dragon Joust.
 */
export function exportAllSpriteCatalogPngs(): Record<string, string> {
  const out: Record<string, string> = {};

  // --------------------------------------------------------------------------
  // 1. DRAGON BODIES & WINGS (AXIS X: 4 COMMON + 2 ATTACK POSES + 4 NOBLE)
  // --------------------------------------------------------------------------
  const bodyColors: Record<BodySlotId, ColorSlotId> = {
    'X-C01': 'Y-M03', // Metal Drake
    'X-C02': 'Y-C01', // Fire Dragon
    'X-C03': 'Y-C04', // Acid Wyvern
    'X-C04': 'Y-R01', // Holy Rampant
    'X-N01': 'Y-C03', // Lightning East Lung
    'X-N02': 'Y-C02', // Ice South Sea Dragon
    'X-N03': 'Y-R03', // Arcane West Wyrm
    'X-N04': 'Y-C01', // Fire North Lindworm
  };

  const bodyHeads: Record<BodySlotId, HeadSlotId> = {
    'X-C01': 'Z-01',
    'X-C02': 'Z-01',
    'X-C03': 'Z-01',
    'X-C04': 'Z-01',
    'X-N01': 'Z-01', // East Lung — Horned Lung Head
    'X-N02': 'Z-02', // South Sea Dragon — Frilled Sea Head
    'X-N03': 'Z-04', // West Feathered Serpent — Plumed Crest Head
    'X-N04': 'Z-03', // North Linnorm — Heavy Maw Head
  };

  for (const bodyId of Object.keys(BODY_CATALOG) as BodySlotId[]) {
    const isNoble = BODY_CATALOG[bodyId].isNoble;
    const dragon = makeSampleDragon({
      body: bodyId,
      color: bodyColors[bodyId],
      head: bodyHeads[bodyId],
      level: 3,
    });
    out[`body-${bodyId}.png`] = renderAutoFramedSprite({
      outW: 240,
      outH: 144,
      pad: 10,
      maxScale: 1.75,
      scratchW: 640,
      scratchH: 400,
      draw: (ctx, cx, cy) => {
        const x = isNoble ? cx + 80 : cx + 10;
        const y = cy;
        drawModularDragonAndRider({
          ctx,
          x,
          y,
          facing: 1,
          pitchAngle: 0,
          animTime: 0,
          flapPhase: 0,
          dragon,
          loadout: null,
          isCrouching: false,
          jawGlowProgress: 0,
          parryShieldActive: false,
          hitFlash: false,
          serpentineHistory: isNoble ? makeCurvedSerpentineHistory(x, y) : undefined,
        });
      },
    });
  }

  // Rampant Front-Claw Attack Pose
  out['body-X-C04-claw-attack.png'] = renderAutoFramedSprite({
    outW: 240,
    outH: 144,
    pad: 12,
    maxScale: 1.75,
    draw: (ctx, cx, cy) => {
      drawModularDragonAndRider({
        ctx,
        x: cx,
        y: cy,
        facing: 1,
        pitchAngle: 0,
        animTime: 0.8,
        flapPhase: -1.18,
        dragon: makeSampleDragon({ body: 'X-C04', color: 'Y-R01', level: 3 }),
        loadout: null,
        isCrouching: false,
        jawGlowProgress: 0.65,
        parryShieldActive: false,
        hitFlash: false,
        clawSlashPhase: 0.52,
      });
    },
  });

  // Wyvern Rear Tail-Stinger Strike Pose
  out['body-X-C03-stinger-attack.png'] = renderAutoFramedSprite({
    outW: 240,
    outH: 144,
    pad: 12,
    maxScale: 1.75,
    draw: (ctx, cx, cy) => {
      drawModularDragonAndRider({
        ctx,
        x: cx + 32,
        y: cy,
        facing: 1,
        pitchAngle: 0,
        animTime: 0.8,
        flapPhase: -1.12,
        dragon: makeSampleDragon({ body: 'X-C03', color: 'Y-C04', level: 3 }),
        loadout: null,
        isCrouching: false,
        jawGlowProgress: 0.3,
        parryShieldActive: false,
        hitFlash: false,
        stingerStrikePhase: 0.52,
      });
    },
  });

  // --------------------------------------------------------------------------
  // 2. DRAGON ELEMENTS / COLORS & SHADERS (AXIS Y: 14 VARIANTS)
  // --------------------------------------------------------------------------
  for (const colorId of Object.keys(COLOR_CATALOG) as ColorSlotId[]) {
    const dragon = makeSampleDragon({
      body: 'X-C02',
      color: colorId,
      secondaryColor: colorId === 'Y-M04' ? 'Y-C02' : 'Y-C01',
      propulsion:
        colorId === 'Y-P01'
          ? 'W-P01'
          : colorId === 'Y-P02'
          ? 'W-P02'
          : colorId === 'Y-M01'
          ? 'W-W04'
          : 'W-W01',
      level: 3,
    });
    out[`color-${colorId}.png`] = renderAutoFramedSprite({
      outW: 200,
      outH: 132,
      pad: 10,
      maxScale: 1.65,
      draw: (ctx, cx, cy) => {
        drawModularDragonAndRider({
          ctx,
          x: cx,
          y: cy,
          facing: 1,
          pitchAngle: 0,
          animTime: 1.15,
          flapPhase: 0,
          dragon,
          loadout: null,
          isCrouching: false,
          jawGlowProgress: 0,
          parryShieldActive: false,
          hitFlash: false,
        });
      },
    });
  }

  // --------------------------------------------------------------------------
  // 3. DRAGON HEADS (AXIS Z: Z-01..Z-04 ZOOMED), 4-COLOUR GREY TEMPLATES & WING OVERRIDES
  // --------------------------------------------------------------------------
  const render4GreyGridToDataUrl = (
    grid: readonly string[],
    outW: number,
    outH: number,
    maxScale: number
  ): string => {
    const h = grid.length;
    const w = grid[0]?.length ?? 1;
    const { canvas, ctx } = makeCanvas(outW, outH);
    const pad = 10;
    const scale = Math.max(1, Math.min(maxScale, Math.floor((outW - pad * 2) / w), Math.floor((outH - pad * 2) / h)));
    const dstW = w * scale;
    const dstH = h * scale;
    const ox = Math.floor((outW - dstW) / 2);
    const oy = Math.floor((outH - dstH) / 2);
    for (let r = 0; r < h; r++) {
      const line = grid[r];
      for (let c = 0; c < w; c++) {
        const tone = parse4GreyChar(line[c]);
        if (tone === null) continue;
        ctx.fillStyle = DRAGON_4GREY_PALETTE[tone];
        ctx.fillRect(ox + c * scale, oy + r * scale, scale, scale);
      }
    }
    return finalizeCanvas(canvas, ctx);
  };

  // Raw 4-Colour Grey Base Body Templates (All 4 Common + All 4 Noble)
  for (const bodyId of ['X-C01', 'X-C02', 'X-C03', 'X-C04'] as const) {
    out[`base-grey-body-${bodyId}.png`] = render4GreyGridToDataUrl(
      COMMON_BODY_4GREY_SPRITES[bodyId].fullGrid,
      240,
      144,
      2
    );
  }
  for (const nobleId of ['X-N01', 'X-N02', 'X-N03', 'X-N04'] as const) {
    out[`base-grey-body-${nobleId}.png`] = render4GreyGridToDataUrl(
      NOBLE_BODY_4GREY_SPRITES[nobleId].fullGrid,
      240,
      144,
      1
    );
  }

  const renderMatrixHeadToDataUrl = (
    grid: readonly string[],
    w: number,
    h: number,
    outW: number,
    outH: number,
    colorId: ColorSlotId,
    maxScale: number
  ): string => {
    const { canvas, ctx } = makeCanvas(outW, outH);
    const spec = COLOR_CATALOG[colorId];
    const palette4 = [
      spec.outlineHex,
      spec.primaryHex,
      spec.highlightHex,
      spec.accentHex,
    ];
    const pad = 10;
    const scale = Math.max(
      1,
      Math.min(maxScale, Math.floor((outW - pad * 2) / w), Math.floor((outH - pad * 2) / h))
    );
    const dstW = w * scale;
    const dstH = h * scale;
    const ox = Math.floor((outW - dstW) / 2);
    const oy = Math.floor((outH - dstH) / 2);
    for (let r = 0; r < h; r++) {
      const line = grid[r];
      for (let c = 0; c < w; c++) {
        const tone = parse4GreyChar(line[c]);
        if (tone === null) continue;
        ctx.fillStyle = palette4[tone];
        ctx.fillRect(ox + c * scale, oy + r * scale, scale, scale);
      }
    }
    return finalizeCanvas(canvas, ctx);
  };

  for (const headId of Object.keys(HEAD_CATALOG) as HeadSlotId[]) {
    const headTemplate = DRAGON_HEAD_4GREY_SPRITES[headId];
    // Raw 4-Colour Grey Common Head Template (`Z-01`..`Z-04`)
    out[`base-grey-head-${headId}.png`] = render4GreyGridToDataUrl(
      headTemplate.grid,
      168,
      120,
      4
    );
    // Matrix-Recovered Common Head (`Y-C01` Fire Red)
    out[`head-${headId}.png`] = renderMatrixHeadToDataUrl(
      headTemplate.grid,
      headTemplate.width,
      headTemplate.height,
      168,
      120,
      'Y-C01',
      3
    );

    const nobleHeadTemplate = NOBLE_HEAD_4GREY_SPRITES[headId];
    // Raw 4-Colour Grey Noble Head Template (`Z-01`..`Z-04`)
    out[`base-grey-noble-head-${headId}.png`] = render4GreyGridToDataUrl(
      nobleHeadTemplate.grid,
      168,
      120,
      2
    );
    // Matrix-Recovered Noble Head (`Y-C01` Fire Red)
    out[`noble-head-${headId}.png`] = renderMatrixHeadToDataUrl(
      nobleHeadTemplate.grid,
      nobleHeadTemplate.width,
      nobleHeadTemplate.height,
      168,
      120,
      'Y-C01',
      2
    );
  }

  const wingShowcaseProps: { id: PropulsionSlotId; color: ColorSlotId }[] = [
    { id: 'W-W01', color: 'Y-C01' },
    { id: 'W-W04', color: 'Y-M01' },
    { id: 'W-P01', color: 'Y-P01' },
    { id: 'W-P02', color: 'Y-P02' },
  ];
  for (const wp of wingShowcaseProps) {
    out[`propulsion-${wp.id}.png`] = renderAutoFramedSprite({
      outW: 200,
      outH: 132,
      pad: 10,
      maxScale: 1.65,
      draw: (ctx, cx, cy) => {
        drawModularDragonAndRider({
          ctx,
          x: cx,
          y: cy,
          facing: 1,
          pitchAngle: 0,
          animTime: 0.9,
          flapPhase: -1.18,
          dragon: makeSampleDragon({
            body: 'X-C02',
            color: wp.color,
            propulsion: wp.id,
            level: 3,
          }),
          loadout: null,
          isCrouching: false,
          jawGlowProgress: 0.25,
          parryShieldActive: false,
          hitFlash: false,
        });
      },
    });
  }

  // --------------------------------------------------------------------------
  // 4. MOUNTED RIDER WEAPONS, METALLURGY & UNHELMETED 8×ELEMENT ROYAL MATRIX
  // --------------------------------------------------------------------------
  const weaponShowcases: {
    wpId: WeaponSlotId;
    race: FantasyRace;
    element: GemElement;
  }[] = [
    { wpId: 'WP-01', race: FantasyRace.ELF, element: 'Lightning' },
    { wpId: 'WP-02', race: FantasyRace.BIRDMAN, element: 'Arcane' },
    { wpId: 'WP-03', race: FantasyRace.DWARF, element: 'Fire' },
    { wpId: 'WP-04', race: FantasyRace.MINOTAUR, element: 'Holy' },
  ];
  for (const ws of weaponShowcases) {
    out[`rider-weapon-${ws.wpId}.png`] = renderAutoFramedSprite({
      outW: 200,
      outH: 136,
      pad: 10,
      maxScale: 1.65,
      draw: (ctx, cx, cy) => {
        drawModularDragonAndRider({
          ctx,
          x: cx,
          y: cy,
          facing: 1,
          pitchAngle: 0,
          animTime: 0.5,
          flapPhase: -1.05,
          dragon: makeSampleDragon({ body: 'X-C02', color: 'Y-C02', level: 3 }),
          loadout: makeSampleLoadout({
            weapon: ws.wpId,
            armourMaterial: 'MAT-02',
            helmetMaterial: 'MAT-02',
            leftHandElement: ws.element,
          }),
          isCrouching: false,
          jawGlowProgress: 0.1,
          parryShieldActive: false,
          hitFlash: false,
          hideHelmet: true,
          riderRace: ws.race,
          riderElement: ws.element,
        });
      },
    });
  }

  const materialShowcases: {
    matId: MaterialSlotId;
    race: FantasyRace;
    element: GemElement;
  }[] = [
    { matId: 'MAT-01', race: FantasyRace.ORC, element: 'Venom' },
    { matId: 'MAT-02', race: FantasyRace.HUMAN, element: 'Frost' },
    { matId: 'MAT-03', race: FantasyRace.DOGMAN, element: 'Holy' },
    { matId: 'MAT-04', race: FantasyRace.PTERODACTYL_MAN, element: 'Ghost' },
  ];
  for (const ms of materialShowcases) {
    out[`rider-material-${ms.matId}.png`] = renderAutoFramedSprite({
      outW: 200,
      outH: 136,
      pad: 10,
      maxScale: 1.65,
      draw: (ctx, cx, cy) => {
        drawModularDragonAndRider({
          ctx,
          x: cx,
          y: cy,
          facing: 1,
          pitchAngle: 0,
          animTime: 0.5,
          flapPhase: -1.05,
          dragon: makeSampleDragon({ body: 'X-C02', color: 'Y-C01', level: 3 }),
          loadout: makeSampleLoadout({
            weapon: 'WP-01',
            armourMaterial: ms.matId,
            helmetMaterial: ms.matId,
            weaponMaterial: ms.matId,
            leftHandElement: ms.element,
            equippedCrownId: ms.matId === 'MAT-03' ? 'crown-demo' : null,
          }),
          isCrouching: false,
          jawGlowProgress: 0.1,
          parryShieldActive: ms.matId === 'MAT-02',
          hitFlash: false,
          hideHelmet: true,
          riderRace: ms.race,
          riderElement: ms.element,
        });
      },
    });
  }

  // 4B. 8×Element Royal Matrix — Unhelmeted Fantasy Races (`royal-race-0..7.png`)
  const royalRaceShowcases: {
    file: string;
    race: FantasyRace;
    element: GemElement;
    rank: RoyalPerson['rank'];
    weapon: WeaponSlotId;
    leftHandForm: RiderLoadout['leftHandForm'];
  }[] = [
    {
      file: 'royal-race-0-human.png',
      race: FantasyRace.HUMAN,
      element: 'Frost',
      rank: 'BIO-04',
      weapon: 'WP-01',
      leftHandForm: 'LH-01',
    },
    {
      file: 'royal-race-1-elf.png',
      race: FantasyRace.ELF,
      element: 'Lightning',
      rank: 'BIO-03',
      weapon: 'WP-02',
      leftHandForm: 'LH-02',
    },
    {
      file: 'royal-race-2-dwarf.png',
      race: FantasyRace.DWARF,
      element: 'Fire',
      rank: 'BIO-04',
      weapon: 'WP-03',
      leftHandForm: 'LH-01',
    },
    {
      file: 'royal-race-3-orc.png',
      race: FantasyRace.ORC,
      element: 'Venom',
      rank: 'BIO-03',
      weapon: 'WP-04',
      leftHandForm: 'LH-04',
    },
    {
      file: 'royal-race-4-dogman.png',
      race: FantasyRace.DOGMAN,
      element: 'Holy',
      rank: 'BIO-04',
      weapon: 'WP-01',
      leftHandForm: 'LH-03',
    },
    {
      file: 'royal-race-5-minotaur.png',
      race: FantasyRace.MINOTAUR,
      element: 'Dark',
      rank: 'BIO-03',
      weapon: 'WP-03',
      leftHandForm: 'LH-01',
    },
    {
      file: 'royal-race-6-birdman.png',
      race: FantasyRace.BIRDMAN,
      element: 'Arcane',
      rank: 'BIO-04',
      weapon: 'WP-02',
      leftHandForm: 'LH-02',
    },
    {
      file: 'royal-race-7-pterodactyl-man.png',
      race: FantasyRace.PTERODACTYL_MAN,
      element: 'Ghost',
      rank: 'BIO-03',
      weapon: 'WP-04',
      leftHandForm: 'LH-04',
    },
  ];

  for (const rrs of royalRaceShowcases) {
    out[rrs.file] = renderRoyalMatrixPortraitToDataUrl({
      race: rrs.race,
      nativeElement: rrs.element,
      rank: rrs.rank,
      weapon: rrs.weapon,
      leftHandForm: rrs.leftHandForm,
    });
  }

  // 4C. 8×Element Royal Matrix — 8 Elemental Bloodline Palettes & Dual-Element Monarch
  const elementalBloodlineShowcases: {
    file: string;
    element: GemElement;
    race: FantasyRace;
  }[] = [
    { file: 'royal-element-Fire.png', element: 'Fire', race: FantasyRace.DWARF },
    { file: 'royal-element-Frost.png', element: 'Frost', race: FantasyRace.HUMAN },
    { file: 'royal-element-Lightning.png', element: 'Lightning', race: FantasyRace.ELF },
    { file: 'royal-element-Venom.png', element: 'Venom', race: FantasyRace.ORC },
    { file: 'royal-element-Holy.png', element: 'Holy', race: FantasyRace.DOGMAN },
    { file: 'royal-element-Dark.png', element: 'Dark', race: FantasyRace.MINOTAUR },
    { file: 'royal-element-Arcane.png', element: 'Arcane', race: FantasyRace.BIRDMAN },
    { file: 'royal-element-Ghost.png', element: 'Ghost', race: FantasyRace.PTERODACTYL_MAN },
  ];

  for (const ebs of elementalBloodlineShowcases) {
    out[ebs.file] = renderRoyalMatrixPortraitToDataUrl({
      race: ebs.race,
      nativeElement: ebs.element,
      rank: 'BIO-04',
    });
  }

  // Dual-Element Bloodline Monarch (Wedded Union: Lightning + Frost)
  out['royal-dual-monarch.png'] = renderRoyalMatrixPortraitToDataUrl({
    race: FantasyRace.ELF,
    nativeElement: 'Lightning',
    secondaryElement: 'Frost',
    rank: 'BIO-04',
    weapon: 'WP-01',
    leftHandForm: 'LH-02',
    hasCrown: true,
  });

  // Captured Hostage Dungeon Portrait (Side-only prison bars)
  out['royal-hostage-dungeon.png'] = renderRoyalMatrixPortraitToDataUrl({
    race: FantasyRace.MINOTAUR,
    nativeElement: 'Holy',
    rank: 'BIO-03',
    weapon: 'WP-03',
    leftHandForm: 'LH-01',
    isHostage: true,
    hasCrown: false,
  });

  // --------------------------------------------------------------------------
  // 5. WINGMAN MONSTERS & BIOME BOSSES + STUNNED EGG
  // --------------------------------------------------------------------------
  const monsterSamples: {
    file: string;
    typeId: MonsterTypeId;
    bannerFactionId: MonsterEntity['bannerFactionId'];
    isStunnedEggState?: boolean;
  }[] = [
    { file: 'monster-regular-M-T01.png', typeId: 'M-T01', bannerFactionId: 'FAC-05' },
    { file: 'monster-regular-M-T02.png', typeId: 'M-T02', bannerFactionId: 'FAC-02' },
    { file: 'monster-regular-M-T03.png', typeId: 'M-T03', bannerFactionId: 'FAC-03' },
    { file: 'monster-regular-M-T04.png', typeId: 'M-T04', bannerFactionId: 'FAC-01' },
    { file: 'monster-boss-M-B01.png', typeId: 'M-B01', bannerFactionId: 'FAC-02' },
    { file: 'monster-boss-M-B02.png', typeId: 'M-B02', bannerFactionId: 'FAC-04' },
    { file: 'monster-boss-M-B07.png', typeId: 'M-B07', bannerFactionId: 'FAC-01' },
    { file: 'monster-boss-M-B08.png', typeId: 'M-B08', bannerFactionId: 'FAC-06' },
    { file: 'monster-stunned-egg.png', typeId: 'M-T02', bannerFactionId: 'FAC-01', isStunnedEggState: true },
  ];

  for (const ms of monsterSamples) {
    const spec = MONSTER_CATALOG[ms.typeId];
    const monster: MonsterEntity = {
      id: `mon-${ms.typeId}`,
      typeId: ms.typeId,
      name: spec.name,
      primaryColor: spec.defaultColor,
      bannerFactionId: ms.bannerFactionId,
      isBoss: spec.isBoss,
      hp: spec.baseHp,
      maxHp: spec.baseHp,
      weight: spec.weight,
      assignedWaveSlot: 1,
    };
    out[ms.file] = renderAutoFramedSprite({
      outW: 144,
      outH: 108,
      pad: 12,
      maxScale: 1.9,
      scratchW: 260,
      scratchH: 200,
      draw: (ctx, cx, cy) => {
        drawModularMonsterRigged({
          ctx,
          x: cx,
          y: cy,
          facing: 1,
          flapPhase: -1.05,
          monster,
          isStunnedEggState: Boolean(ms.isStunnedEggState),
        });
      },
    });
  }

  // --------------------------------------------------------------------------
  // 6. ARENA RESOURCE, ROYAL & PICKUP SAND SPRITES (`resourceSprites.ts`)
  // --------------------------------------------------------------------------
  const demoRoyal: RoyalPerson = {
    id: 'royal-demo',
    name: 'King Aurelius',
    gender: 'M',
    rank: 'BIO-04',
    originFactionId: 'FAC-01',
    currentFactionId: 'FAC-01',
    isForceWed: false,
    isHostage: false,
    maturationDaysRemaining: 0,
    spouseId: null,
    bondedDragonId: null,
    isGovernor: true,
    woundedTurns: 0,
    hasTiara: true,
    race: FantasyRace.MINOTAUR,
    nativeElement: 'Holy',
    loadout: makeSampleLoadout({
      leftHandElement: 'Holy',
      equippedCrownId: 'crown-main',
    }),
  };

  out['resource-royal-walking.png'] = renderResourcePickupToDataUrl({
    item: {
      id: 'pk-royal-walk',
      kind: 'ROYAL',
      royal: demoRoyal,
      name: 'King Aurelius',
      weight: 4,
    },
    royalShielded: false,
  });

  out['resource-royal-shielded.png'] = renderResourcePickupToDataUrl({
    item: {
      id: 'pk-royal-shield',
      kind: 'ROYAL',
      royal: demoRoyal,
      name: 'King Aurelius',
      weight: 4,
    },
    royalShielded: true,
  });

  out['resource-sheep.png'] = renderResourcePickupToDataUrl({
    item: { id: 'pk-sheep', kind: 'SHEEP', name: 'Live Wool Sheep', weight: 3 },
  });

  out['resource-roast-lamb.png'] = renderResourcePickupToDataUrl({
    item: { id: 'pk-lamb', kind: 'ROAST_LAMB', name: 'Roast Lamb', weight: 2 },
  });

  out['resource-crown.png'] = renderResourcePickupToDataUrl({
    item: {
      id: 'pk-crown',
      kind: 'CROWN',
      crownId: 'crown-demo',
      name: 'Sovereign Crown',
      weight: 1,
    },
  });

  out['resource-bone.png'] = renderResourcePickupToDataUrl({
    item: {
      id: 'pk-bone',
      kind: 'BULK_BONE',
      name: 'Dragon Bones',
      weight: 2,
      quantity: 3,
    },
  });

  const eggRarities: { rarity: EggRarityTier; color: ColorSlotId }[] = [
    { rarity: 'Common', color: 'Y-C01' },
    { rarity: 'Rare', color: 'Y-R03' },
    { rarity: 'Mythic', color: 'Y-M02' },
    { rarity: 'Planar', color: 'Y-P02' },
  ];
  for (const er of eggRarities) {
    out[`resource-egg-${er.rarity.toLowerCase()}.png`] = renderResourcePickupToDataUrl({
      item: {
        id: `pk-egg-${er.rarity}`,
        kind: 'DRAGON_EGG',
        name: `${er.rarity} Dragon Egg`,
        rarity: er.rarity,
        environmentId: 'ENV-01',
        escapeLengthPx: 1800,
        weight: 5,
        egg: {
          id: `egg-${er.rarity}`,
          sireName: 'Demo Sire',
          damName: 'Demo Dam',
          turnsRemaining: 3,
          offspringTemplate: {
            name: `${er.rarity} Hatchling`,
            factionId: 'PLAYER',
            body: 'X-C02',
            color: er.color,
            head: 'Z-01',
            propulsion: 'W-W01',
            dormantColor: 'Y-C02',
            dormantPropulsion: 'W-W02',
          },
        },
      },
    });
  }

  for (const gemId of Object.keys(GEM_CATALOG) as GemSlotId[]) {
    out[`resource-${gemId}.png`] = renderResourcePickupToDataUrl({
      item: {
        id: `pk-${gemId}`,
        kind: 'GEM',
        gemId,
        name: GEM_CATALOG[gemId].name,
        weight: 2,
      },
    });
  }

  for (const metId of Object.keys(METAL_CATALOG) as MetalResourceId[]) {
    out[`resource-${metId}.png`] = renderResourcePickupToDataUrl({
      item: {
        id: `pk-${metId}`,
        kind: 'METAL',
        metalId: metId,
        name: METAL_CATALOG[metId].name,
        weight: METAL_CATALOG[metId].weight,
        quantity: 1,
      },
    });
  }

  for (const ingId of Object.keys(INGREDIENT_CATALOG) as IngredientSlotId[]) {
    out[`resource-${ingId}.png`] = renderResourcePickupToDataUrl({
      item: {
        id: `pk-${ingId}`,
        kind: 'INGREDIENT',
        ingId,
        name: INGREDIENT_CATALOG[ingId].name,
        weight: 2,
      },
    });
  }

  // --------------------------------------------------------------------------
  // 7. WORLD MAP BIOME HEX TILES (`hexTilePixelFx.ts`: ENV-01..ENV-P02 + SEA)
  // --------------------------------------------------------------------------
  for (const key of ALL_HEX_TERRAIN_KEYS) {
    out[`hex-${key}.png`] = renderPixelFxModuleToDataUrl({
      mod: createHexTerrainPixelFxModule(key),
      texW: HEX_TILE_TEX_W,
      texH: HEX_TILE_TEX_H,
      scale: 3,
      opts: { x: HEX_TILE_TEX_W / 2, y: HEX_TILE_TEX_H / 2, variant: 0 },
      simSteps: 14,
    });
  }

  // --------------------------------------------------------------------------
  // 8. WORLD MAP POI DIORAMAS (`poiSpritePixelFx.ts`: POI-01..POI-09)
  // --------------------------------------------------------------------------
  for (const poiId of ALL_POI_ARCHETYPES) {
    if (poiId === 'POI-09') {
      for (const rarity of ['Common', 'Rare', 'Mythic', 'Planar'] as EggRarityTier[]) {
        out[`poi-POI-09-${rarity.toLowerCase()}.png`] = renderPixelFxModuleToDataUrl({
          mod: createPoiSpritePixelFxModule('POI-09'),
          texW: POI_SPRITE_TEX_W,
          texH: POI_SPRITE_TEX_H,
          scale: 3,
          opts: { x: POI_SPRITE_TEX_W / 2, y: POI_SPRITE_TEX_H / 2, rarity },
          simSteps: 18,
        });
      }
    } else {
      out[`poi-${poiId}.png`] = renderPixelFxModuleToDataUrl({
        mod: createPoiSpritePixelFxModule(poiId),
        texW: POI_SPRITE_TEX_W,
        texH: POI_SPRITE_TEX_H,
        scale: 3,
        opts: { x: POI_SPRITE_TEX_W / 2, y: POI_SPRITE_TEX_H / 2 },
        simSteps: 18,
      });
    }
  }

  // --------------------------------------------------------------------------
  // 9. WORLD MAP CASTLE & LAIR DIORAMAS (`lairSpritePixelFx.ts`: LAIR-01..LAIR-P02)
  // --------------------------------------------------------------------------
  const lairBannerMap: Record<string, string> = {
    'LAIR-01': '#f59e0b',
    'LAIR-02': '#ef4444',
    'LAIR-03': '#a855f7',
    'LAIR-04': '#38bdf8',
    'LAIR-05': '#facc15',
    'LAIR-06': '#10b981',
    'LAIR-07': '#3b82f6',
    'LAIR-M01': '#38bdf8',
    'LAIR-P01': '#fef08a',
    'LAIR-P02': '#dc2626',
  };

  for (const lairId of ALL_LAIR_ARCHETYPES) {
    const spec = LAIR_ARCHETYPE_CATALOG[lairId];
    out[`lair-${lairId}.png`] = renderPixelFxModuleToDataUrl({
      mod: createLairSpritePixelFxModule(lairId),
      texW: LAIR_SPRITE_TEX_W,
      texH: LAIR_SPRITE_TEX_H,
      scale: 3,
      opts: {
        x: LAIR_SPRITE_TEX_W / 2,
        y: LAIR_SPRITE_TEX_H / 2,
        bannerHex: lairBannerMap[lairId] ?? '#f59e0b',
        hasCrown: spec.isCastle,
      },
      simSteps: 18,
    });
  }

  void PROPULSION_CATALOG;
  void CELL_OWNER_PLAYER;

  return out;
}
