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
  GemSlotId,
  HeadSlotId,
  IngredientSlotId,
  MaterialSlotId,
  MetalResourceId,
  MonsterEntity,
  MonsterTypeId,
  PropulsionSlotId,
  RiderLoadout,
  WeaponSlotId,
} from './types';
import {
  CELL_OWNER_PLAYER,
  WorkbookSandMatrix,
} from '../simulation/WorkbookSandMatrix';

const BG_FILL = '#0b0f1a';
const BORDER_STROKE = '#26334d';

function makeCanvas(w: number, h: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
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

  const rawCanvas = document.createElement('canvas');
  rawCanvas.width = texW;
  rawCanvas.height = texH;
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

  const rawCanvas = document.createElement('canvas');
  rawCanvas.width = gridW;
  rawCanvas.height = gridH;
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

  const scratch = document.createElement('canvas');
  scratch.width = scratchW;
  scratch.height = scratchH;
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
  // 4. MOUNTED RIDER WEAPONS, METALLURGY & RELIC SHIELD
  // --------------------------------------------------------------------------
  for (const wpId of ['WP-01', 'WP-02', 'WP-03', 'WP-04'] as WeaponSlotId[]) {
    out[`rider-weapon-${wpId}.png`] = renderAutoFramedSprite({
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
            weapon: wpId,
            armourMaterial: 'MAT-02',
            helmetMaterial: 'MAT-02',
          }),
          isCrouching: false,
          jawGlowProgress: 0.1,
          parryShieldActive: false,
          hitFlash: false,
        });
      },
    });
  }

  for (const matId of ['MAT-01', 'MAT-02', 'MAT-03', 'MAT-04'] as MaterialSlotId[]) {
    out[`rider-material-${matId}.png`] = renderAutoFramedSprite({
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
            armourMaterial: matId,
            helmetMaterial: matId,
            weaponMaterial: matId,
            equippedCrownId: matId === 'MAT-03' ? 'crown-demo' : null,
          }),
          isCrouching: false,
          jawGlowProgress: 0.1,
          parryShieldActive: matId === 'MAT-02',
          hitFlash: false,
        });
      },
    });
  }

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
  const demoRoyal = {
    id: 'royal-demo',
    name: 'King Aurelius',
    gender: 'M' as const,
    rank: 'BIO-04' as const,
    originFactionId: 'FAC-01' as const,
    currentFactionId: 'FAC-01' as const,
    isForceWed: false,
    isHostage: false,
    maturationDaysRemaining: 0,
    spouseId: null,
    bondedDragonId: null,
    isGovernor: true,
    woundedTurns: 0,
    hasTiara: false,
    loadout: makeSampleLoadout({ equippedCrownId: 'crown-main' }),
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
