/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon Joust — Sand + PixelFX Live Sprite & Voxel Preview Stages for World & Lair Menus
 *
 * Provides live 60fps cellular falling-sand + PixelFX canvases so every menu card
 * (Garrison Dragon Slots, Captured Monsters, Breeding Parents & Eggs, Royal Dynasty Riders,
 * Hostage Captives, Left/Right-Hand Weapon Forge, and Lair Treasury Inventory) renders
 * authentic physical sand sprites and procedural PixelFX animations.
 */

import React, { useEffect, useRef } from 'react';
import {
  clearFrame,
  composite,
  createFrame,
  createFx,
  hex,
  PixelFxInstance,
  posed,
  skeleton,
} from 'pixelfx';
import {
  BODY_CATALOG,
  COLOR_CATALOG,
  GEM_CATALOG,
  getDualComboTag,
  getElementDisplayName,
  MATERIAL_CATALOG,
} from '../game/catalogs';
import {
  DRAGON_COLOR_PIXELFX,
  getDragonBreathPixelFxId,
  getPixelFxModule,
  LEFT_HAND_PIXELFX,
  NOBLE_AURA_PIXELFX,
  WEAPON_PIXELFX,
} from '../game/pixelfxMaps';
import { getGemElementPalette } from '../game/customJoustPixelFx';
import {
  advanceSerpentineHistory,
  createSerpentineHistory,
  drawModularDragonAndRider,
  drawModularMonster,
} from '../game/renderSprites';
import {
  FantasyRace,
  resolveRoyalMatrixIdentity,
  UNHELMETED_RACIAL_HEAD_MASKS_6X5,
  UNIVERSAL_HUMANOID_BODY_6X8,
} from '../engine/entities/RoyalMatrixAndAuras';
import { gemElementToDragonColor } from '../game/rules';
import { stampResourcePickupSprite } from '../game/resourceSprites';
import {
  CargoItem,
  ColorSlotId,
  DragonEntity,
  MonsterEntity,
  RiderLoadout,
  RoyalPerson,
} from '../game/types';
import {
  CELL_OWNER_NEUTRAL,
  CELL_OWNER_PLAYER,
  CellMat,
  dragonColorToCellMat,
  WorkbookSandMatrix,
} from '../simulation/WorkbookSandMatrix';

// ============================================================================
// 1. PURE BREEDING GENETIC INHERITANCE ODDS CALCULATOR (TESTABLE & DETERMINISTIC)
// ============================================================================

export interface GeneticTraitProbability {
  id: string;
  label: string;
  pct: number;
  note?: string;
}

export interface BreedingGeneticsReport {
  bodyOdds: GeneticTraitProbability[];
  colorOdds: GeneticTraitProbability[];
  headOdds: GeneticTraitProbability[];
  propulsionOdds: GeneticTraitProbability[];
  dualComboTag: string | null;
  mutationCatalysts: {
    metalDragonPct: number;
    starVoidPct: number;
    tigerStripePct: number;
    gemCatalystColor: ColorSlotId | null;
    gemCatalystPct: number;
    dormantAwakenPct: number;
  };
  bondedRoyalResonance?: {
    sireRoyalName?: string;
    sireRaceName?: string;
    sireElement?: string;
    damRoyalName?: string;
    damRaceName?: string;
    damElement?: string;
  };
  incubationTurns: number;
}

/**
 * Computes exact deterministic inheritance & mutation probabilities for a Sire x Dam pair
 * in a given settlement according to Section 9.2 of the Dragon Joust v3.1 specification.
 */
export function computeBreedingGeneticsOdds(
  sire: DragonEntity,
  dam: DragonEntity,
  archetypeId: string,
  cardinalRealm: string,
  incubationBonus: number,
  sireRoyal?: RoyalPerson | null,
  damRoyal?: RoyalPerson | null
): BreedingGeneticsReport {
  const isNobleLair = archetypeId === 'LAIR-06';

  // 1. Body (X) Odds
  const realmBodyMap: Record<string, string> = {
    East: 'X-N01',
    South: 'X-N02',
    West: 'X-N03',
    North: 'X-N04',
  };
  const favoredBody = isNobleLair ? realmBodyMap[cardinalRealm] : undefined;
  const bodyMap = new Map<string, { pct: number; note?: string }>();
  const addPct = (map: Map<string, { pct: number; note?: string }>, key: string, delta: number, note?: string) => {
    const prev = map.get(key) ?? { pct: 0 };
    map.set(key, { pct: prev.pct + delta, note: note ?? prev.note });
  };

  if (favoredBody && (sire.body === favoredBody || dam.body === favoredBody)) {
    addPct(bodyMap, favoredBody, 70, 'Noble Lair Realm Resonance');
    addPct(bodyMap, sire.body, 15);
    addPct(bodyMap, dam.body, 15);
  } else {
    addPct(bodyMap, sire.body, 50, 'Sire Chassis');
    addPct(bodyMap, dam.body, 50, 'Dam Chassis');
  }

  const bodyOdds: GeneticTraitProbability[] = Array.from(bodyMap.entries()).map(([id, v]) => ({
    id,
    label: `${id} (${BODY_CATALOG[id as keyof typeof BODY_CATALOG]?.name ?? id})`,
    pct: Math.round(v.pct),
    note: v.note,
  }));

  // 2. Color (Y) & Catalyst Mutation Odds
  const sireTier = COLOR_CATALOG[sire.color].tier;
  const damTier = COLOR_CATALOG[dam.color].tier;
  const bothIngots = sire.catalystIngotDigested && dam.catalystIngotDigested;
  const metalDragonPct = bothIngots ? (archetypeId === 'LAIR-02' ? 50 : 30) : 0;
  const starVoidPct =
    sireTier === 'Rare' &&
    damTier === 'Rare' &&
    sire.color !== dam.color &&
    (archetypeId === 'LAIR-01' || isNobleLair)
      ? 25
      : 0;
  const tigerStripePct =
    sire.color !== dam.color
      ? (cardinalRealm === 'West' && isNobleLair) ||
        sire.color === 'Y-M04' ||
        dam.color === 'Y-M04'
        ? 30
        : 15
      : 0;

  const dualCombo = getDualComboTag(sire.color, dam.color);
  const dualComboTag = dualCombo ? `${dualCombo.comboName} (${dualCombo.chemistrySummary})` : null;
  const catalystGem = sire.catalystGemDigested || dam.catalystGemDigested;
  const gemCatalystColor = catalystGem ? GEM_CATALOG[catalystGem].colorLink : null;
  const remainAfterSpecial = Math.max(0, 100 - metalDragonPct - starVoidPct - tigerStripePct);
  const gemCatalystPct = gemCatalystColor ? Math.round(remainAfterSpecial * 0.4) : 0;

  const sireRoyalId = sireRoyal ? resolveRoyalMatrixIdentity(sireRoyal) : null;
  const damRoyalId = damRoyal ? resolveRoyalMatrixIdentity(damRoyal) : null;
  const hasRoyalResonance = Boolean(sireRoyalId || damRoyalId);
  const remainAfterGem = Math.max(0, remainAfterSpecial - gemCatalystPct);
  const royalResonancePct = hasRoyalResonance ? Math.round(remainAfterGem * 0.25) : 0;
  const mendelianPool = Math.max(0, remainAfterGem - royalResonancePct);

  const colorMap = new Map<string, { pct: number; note?: string }>();
  if (metalDragonPct > 0) addPct(colorMap, 'Y-M03', metalDragonPct, 'Dual Ingot Catalyst');
  if (starVoidPct > 0) addPct(colorMap, 'Y-M02', starVoidPct, 'Rare x Rare Cosmic Mutation');
  if (tigerStripePct > 0) {
    addPct(
      colorMap,
      'Y-M04',
      tigerStripePct,
      dualCombo ? `Dual-Element (${dualCombo.comboName})` : 'Dual-Element Tiger Hybrid'
    );
  }
  if (gemCatalystColor && gemCatalystPct > 0) {
    addPct(colorMap, gemCatalystColor, gemCatalystPct, 'Digested Gem Catalyst');
  }
  if (hasRoyalResonance && royalResonancePct > 0) {
    if (sireRoyalId && damRoyalId) {
      addPct(
        colorMap,
        gemElementToDragonColor(sireRoyalId.nativeGemElement),
        royalResonancePct * 0.5,
        `${sireRoyal?.name} (${sireRoyalId.raceName} ${sireRoyalId.nativeGemElement})`
      );
      addPct(
        colorMap,
        gemElementToDragonColor(damRoyalId.nativeGemElement),
        royalResonancePct * 0.5,
        `${damRoyal?.name} (${damRoyalId.raceName} ${damRoyalId.nativeGemElement})`
      );
    } else if (sireRoyalId) {
      addPct(
        colorMap,
        gemElementToDragonColor(sireRoyalId.nativeGemElement),
        royalResonancePct,
        `${sireRoyal?.name} (${sireRoyalId.raceName} ${sireRoyalId.nativeGemElement})`
      );
    } else if (damRoyalId) {
      addPct(
        colorMap,
        gemElementToDragonColor(damRoyalId.nativeGemElement),
        royalResonancePct,
        `${damRoyal?.name} (${damRoyalId.raceName} ${damRoyalId.nativeGemElement})`
      );
    }
  }
  addPct(colorMap, sire.color, mendelianPool * 0.45, 'Sire Active');
  addPct(colorMap, dam.color, mendelianPool * 0.45, 'Dam Active');
  addPct(colorMap, sire.dormantColor, mendelianPool * 0.05, 'Sire Dormant');
  addPct(colorMap, dam.dormantColor, mendelianPool * 0.05, 'Dam Dormant');

  const colorOdds: GeneticTraitProbability[] = Array.from(colorMap.entries())
    .map(([id, v]) => ({
      id,
      label:
        id === 'Y-M04'
          ? `${id} (${getElementDisplayName('Y-M04', sire.color !== dam.color ? dam.color : sire.secondaryColor)})`
          : `${id} (${COLOR_CATALOG[id as ColorSlotId]?.name ?? id})`,
      pct: Math.max(1, Math.round(v.pct)),
      note: v.note,
    }))
    .sort((a, b) => b.pct - a.pct);

  // 3. Head (Z) Odds
  const headMap = new Map<string, { pct: number; note?: string }>();
  addPct(headMap, sire.head, 50, 'Sire Head');
  addPct(headMap, dam.head, 50, 'Dam Head');
  const headOdds: GeneticTraitProbability[] = Array.from(headMap.entries()).map(([id, v]) => ({
    id,
    label: id,
    pct: Math.round(v.pct),
    note: v.note,
  }));

  // 4. Propulsion (W) & Dormant Awakening Odds
  const dormantAwakenPct = isNobleLair ? 50 : 35;
  const propMap = new Map<string, { pct: number; note?: string }>();
  addPct(propMap, sire.propulsion, 42, 'Sire Active');
  addPct(propMap, dam.propulsion, 42, 'Dam Active');
  addPct(propMap, sire.dormantPropulsion, 8, 'Sire Dormant');
  addPct(propMap, dam.dormantPropulsion, 8, 'Dam Dormant');

  const propulsionOdds: GeneticTraitProbability[] = Array.from(propMap.entries()).map(
    ([id, v]) => ({
      id,
      label: id,
      pct: Math.round(v.pct),
      note: v.note,
    })
  );

  return {
    bodyOdds,
    colorOdds,
    headOdds,
    propulsionOdds,
    dualComboTag,
    mutationCatalysts: {
      metalDragonPct,
      starVoidPct,
      tigerStripePct,
      gemCatalystColor,
      gemCatalystPct,
      dormantAwakenPct,
    },
    bondedRoyalResonance: hasRoyalResonance
      ? {
          sireRoyalName: sireRoyal?.name,
          sireRaceName: sireRoyalId?.raceName,
          sireElement: sireRoyalId?.nativeGemElement,
          damRoyalName: damRoyal?.name,
          damRaceName: damRoyalId?.raceName,
          damElement: damRoyalId?.nativeGemElement,
        }
      : undefined,
    incubationTurns: Math.max(1, 4 - incubationBonus),
  };
}

// ============================================================================
// 2. LIVE SAND + PIXELFX DRAGON & RIDER SPRITE STAGE
// ============================================================================

export interface SandDragonSpriteStageProps {
  dragon: DragonEntity;
  loadout?: RiderLoadout | null;
  royal?: RoyalPerson | null;
  hideHelmet?: boolean;
  width?: number;
  height?: number;
  showBreathFx?: boolean;
  facing?: 1 | -1;
  className?: string;
}

export const SandDragonSpriteStage: React.FC<SandDragonSpriteStageProps> = ({
  dragon,
  loadout = null,
  royal = null,
  hideHelmet = true,
  width = 160,
  height = 96,
  showBreathFx = true,
  facing = 1,
  className = 'w-full h-full pixelated',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const fxW = Math.max(60, Math.round(width / 2));
    const fxH = Math.max(36, Math.round(height / 2));
    const fxFrame = createFrame(fxW, fxH);
    const fxOff = document.createElement('canvas');
    fxOff.width = fxW;
    fxOff.height = fxH;
    const fxCtx = fxOff.getContext('2d');
    const fxImg = fxCtx ? fxCtx.createImageData(fxW, fxH) : null;
    const sand = new WorkbookSandMatrix(fxW, fxH, 901);

    const isNoble = BODY_CATALOG[dragon.body].isNoble;
    const pfxProfile = DRAGON_COLOR_PIXELFX[dragon.color];
    const secondaryPal = dragon.secondaryColor
      ? DRAGON_COLOR_PIXELFX[dragon.secondaryColor].palette
      : DRAGON_COLOR_PIXELFX[dragon.dormantColor].palette;
    const breathFxId = getDragonBreathPixelFxId(dragon.head, dragon.color);
    const auraFxId = isNoble
      ? (NOBLE_AURA_PIXELFX as Record<string, string>)[dragon.propulsion] ?? pfxProfile.auraFxId
      : pfxProfile.auraFxId;

    const spawnBreath = (mx: number, my: number, aimAngle: number, flip: boolean) =>
      createFx(getPixelFxModule(breathFxId), {
        x: mx,
        y: my,
        flip,
        aimAngle,
        palette: pfxProfile.palette,
        secondaryPalette: secondaryPal,
        headSlot: dragon.head,
        colorSlot: dragon.color,
        secondaryColorSlot: dragon.secondaryColor ?? dragon.dormantColor,
        sandMatrix: sand,
        owner: CELL_OWNER_PLAYER,
      });

    let breathFx: PixelFxInstance | null = showBreathFx
      ? spawnBreath(Math.round(fxW * 0.55), Math.round(fxH * 0.52), facing === 1 ? 0 : Math.PI, facing < 0)
      : null;
    let auraFx: PixelFxInstance | null = createFx(getPixelFxModule(auraFxId), {
      x: Math.round(fxW * 0.42),
      y: Math.round(fxH * 0.55),
      palette: pfxProfile.palette,
    });

    const cx = width * (showBreathFx ? (facing === 1 ? 0.38 : 0.62) : 0.5);
    const cy = height * 0.56;
    const serp = createSerpentineHistory(cx, cy, facing === 1 ? 0 : Math.PI);

    let animId = 0;
    let t = 0;
    let lastNow = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.04, Math.max(0.005, (now - lastNow) / 1000));
      lastNow = now;
      t += dt;

      ctx.fillStyle = '#07090e';
      ctx.fillRect(0, 0, width, height);

      let drawX = cx;
      let drawY = cy + Math.sin(t * 3.2) * 3.5;
      let drawPitch = Math.sin(t * 2.1) * 0.12 * facing;
      let drawFacing: 1 | -1 = facing;

      if (isNoble) {
        drawX = width * 0.5 + Math.sin(t * 1.7) * (width * 0.23) * facing;
        drawY = height * 0.54 + Math.sin(t * 3.4) * (height * 0.2);
        const vx = Math.cos(t * 1.7) * (width * 0.23) * 1.7 * facing;
        const vy = Math.cos(t * 3.4) * (height * 0.2) * 3.4;
        drawPitch = Math.atan2(vy, vx);
        drawFacing = Math.cos(drawPitch) >= 0 ? 1 : -1;
        advanceSerpentineHistory(serp, drawX, drawY, drawPitch);
      }

      // Deposit subtle elemental dragon sand sparks into the cellular matrix
      const mat = dragonColorToCellMat(dragon.color);
      if (Math.random() < 0.42) {
        const sx = Math.max(2, Math.min(fxW - 3, Math.round(drawX / 2 + (Math.random() - 0.5) * 18)));
        const sy = Math.max(2, Math.min(fxH - 3, Math.round(drawY / 2 + (Math.random() - 0.5) * 12)));
        sand.setCell(sx, sy, mat, CELL_OWNER_NEUTRAL, 32);
      }

      sand.step(dt);

      if (auraFx) {
        auraFx.options.x = Math.round(drawX / 2);
        auraFx.options.y = Math.round(drawY / 2);
        auraFx.update(dt);
        if (auraFx.done()) {
          auraFx = createFx(getPixelFxModule(auraFxId), {
            x: Math.round(drawX / 2),
            y: Math.round(drawY / 2),
            palette: pfxProfile.palette,
          });
        }
      }

      if (breathFx) {
        const mx = Math.round((drawX + Math.cos(drawPitch) * 22 * drawFacing) / 2);
        const my = Math.round((drawY + Math.sin(drawPitch) * 22) / 2);
        const aim = isNoble ? drawPitch : drawFacing === 1 ? 0 : Math.PI;
        breathFx.options.x = mx;
        breathFx.options.y = my;
        breathFx.options.flip = drawFacing < 0;
        breathFx.options.aimAngle = aim;
        breathFx.update(dt);
        if (breathFx.done()) {
          breathFx = spawnBreath(mx, my, aim, drawFacing < 0);
        }
      }

      if (fxCtx && fxImg) {
        clearFrame(fxFrame);
        sand.drawToPixelFxFrame(fxFrame);
        if (auraFx) auraFx.draw(fxFrame);
        if (breathFx) breathFx.draw(fxFrame);
        composite(fxFrame, fxImg.data, null, 1.15);
        fxCtx.putImageData(fxImg, 0, 0);
        const prev = ctx.imageSmoothingEnabled;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(fxOff, 0, 0, width, height);
        ctx.imageSmoothingEnabled = prev;
      }

      const previewClawSlash =
        dragon.body === 'X-C04' ? Math.max(0, Math.sin(t * 2.6) - 0.35) / 0.65 : 0;
      const previewStingerStrike =
        dragon.body === 'X-C03' ? Math.max(0, Math.sin(t * 2.8) - 0.35) / 0.65 : 0;

      drawModularDragonAndRider({
        ctx,
        x: drawX,
        y: drawY,
        facing: drawFacing,
        pitchAngle: drawPitch,
        animTime: t,
        flapPhase: t * 8.5,
        dragon,
        loadout,
        isCrouching: false,
        jawGlowProgress: showBreathFx ? 0.8 : 0.25,
        parryShieldActive: false,
        hitFlash: false,
        serpentineHistory: isNoble ? serp : undefined,
        clawSlashPhase: previewClawSlash,
        stingerStrikePhase: previewStingerStrike,
        hideHelmet,
        riderRoyal: royal,
      });

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [dragon, facing, height, hideHelmet, loadout, royal, showBreathFx, width]);

  return <canvas ref={canvasRef} width={width} height={height} className={className} />;
};

// ============================================================================
// 3. LIVE SAND + PIXELFX MONSTER WINGMAN SPRITE STAGE
// ============================================================================

export interface SandMonsterSpriteStageProps {
  monster: MonsterEntity;
  width?: number;
  height?: number;
  className?: string;
}

export const SandMonsterSpriteStage: React.FC<SandMonsterSpriteStageProps> = ({
  monster,
  width = 112,
  height = 72,
  className = 'w-full h-full pixelated',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const fxW = Math.max(48, Math.round(width / 2));
    const fxH = Math.max(32, Math.round(height / 2));
    const fxFrame = createFrame(fxW, fxH);
    const fxOff = document.createElement('canvas');
    fxOff.width = fxW;
    fxOff.height = fxH;
    const fxCtx = fxOff.getContext('2d');
    const fxImg = fxCtx ? fxCtx.createImageData(fxW, fxH) : null;
    const sand = new WorkbookSandMatrix(fxW, fxH, 902);

    const pfxProfile = DRAGON_COLOR_PIXELFX[monster.primaryColor];
    let auraFx = createFx(getPixelFxModule(pfxProfile.auraFxId), {
      x: Math.round(fxW * 0.5),
      y: Math.round(fxH * 0.56),
      palette: pfxProfile.palette,
    });

    let animId = 0;
    let t = 0;
    let lastNow = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.04, Math.max(0.005, (now - lastNow) / 1000));
      lastNow = now;
      t += dt;

      ctx.fillStyle = '#07090e';
      ctx.fillRect(0, 0, width, height);

      const mat = dragonColorToCellMat(monster.primaryColor);
      if (Math.random() < 0.35) {
        sand.setCell(
          Math.round(fxW * 0.5 + (Math.random() - 0.5) * 14),
          Math.round(fxH * 0.5 + (Math.random() - 0.5) * 10),
          mat,
          CELL_OWNER_NEUTRAL,
          28
        );
      }
      sand.step(dt);

      auraFx.update(dt);
      if (auraFx.done()) {
        auraFx = createFx(getPixelFxModule(pfxProfile.auraFxId), {
          x: Math.round(fxW * 0.5),
          y: Math.round(fxH * 0.56),
          palette: pfxProfile.palette,
        });
      }

      if (fxCtx && fxImg) {
        clearFrame(fxFrame);
        sand.drawToPixelFxFrame(fxFrame);
        auraFx.draw(fxFrame);
        composite(fxFrame, fxImg.data, null, 1.15);
        fxCtx.putImageData(fxImg, 0, 0);
        const prev = ctx.imageSmoothingEnabled;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(fxOff, 0, 0, width, height);
        ctx.imageSmoothingEnabled = prev;
      }

      drawModularMonster({
        ctx,
        x: width * 0.5,
        y: height * 0.56 + Math.sin(t * 4) * 3,
        facing: 1,
        flapPhase: t * 10,
        monster,
        isStunnedEggState: false,
      });

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [height, monster, width]);

  return <canvas ref={canvasRef} width={width} height={height} className={className} />;
};

// ============================================================================
// 4. LIVE SAND + PIXELFX INCUBATING EGG STAGE
// ============================================================================

export interface SandEggSpriteStageProps {
  color: ColorSlotId;
  secondaryColor?: ColorSlotId;
  turnsRemaining: number;
  width?: number;
  height?: number;
  className?: string;
}

export const SandEggSpriteStage: React.FC<SandEggSpriteStageProps> = ({
  color,
  secondaryColor,
  turnsRemaining,
  width = 104,
  height = 76,
  className = 'w-full h-full pixelated',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const fxW = Math.max(48, Math.round(width / 2));
    const fxH = Math.max(36, Math.round(height / 2));
    const fxFrame = createFrame(fxW, fxH);
    const fxOff = document.createElement('canvas');
    fxOff.width = fxW;
    fxOff.height = fxH;
    const fxCtx = fxOff.getContext('2d');
    const fxImg = fxCtx ? fxCtx.createImageData(fxW, fxH) : null;
    const sand = new WorkbookSandMatrix(fxW, fxH, 903);

    const pfxProfile = DRAGON_COLOR_PIXELFX[color];
    const pal = pfxProfile.palette;
    const secPal = secondaryColor ? DRAGON_COLOR_PIXELFX[secondaryColor].palette : pal;

    let hatchFx = createFx(getPixelFxModule('spawn/egg-hatch'), {
      x: Math.round(fxW * 0.5),
      y: Math.round(fxH * 0.64),
      palette: pal,
    });

    let animId = 0;
    let t = 0;
    let lastNow = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.04, Math.max(0.005, (now - lastNow) / 1000));
      lastNow = now;
      t += dt;

      sand.clearTransientSpriteMasks();
      const mat = dragonColorToCellMat(color);
      const cx = Math.round(fxW * 0.5);
      const cy = Math.round(fxH * 0.56);
      const wobble = Math.round(Math.sin(t * (6 - turnsRemaining)) * 1.2);

      // Stamp warm stone nest bed & glowing ember sand beneath the egg
      for (let nx = -9; nx <= 9; nx++) {
        sand.stampSpritePixel(
          cx + nx,
          cy + 9,
          CellMat.TimberBough,
          hex('#78350f') >>> 0,
          CELL_OWNER_NEUTRAL
        );
        if (Math.abs(nx) <= 7) {
          sand.stampSpritePixel(
            cx + nx,
            cy + 8,
            CellMat.CinderAsh,
            hex(pal[5]) >>> 0,
            CELL_OWNER_NEUTRAL
          );
        }
      }

      // Stamp sculpted Dragon Egg voxel silhouette with shell veins / tiger stripes
      for (let dy = -9; dy <= 8; dy++) {
        const yNorm = dy / 9;
        const halfW = Math.round((1 - yNorm * yNorm * 0.78) * 6.8 * (dy < 0 ? 0.85 : 1.05));
        for (let dx = -halfW; dx <= halfW; dx++) {
          const isEdge = Math.abs(dx) === halfW || dy === -9 || dy === 8;
          const isStripe = ((dx + dy + wobble) & 3) === 0;
          const isHighlight = dx <= -1 && dy <= -2;
          const cHex = isEdge
            ? pal[2]
            : isHighlight
            ? pal[7]
            : isStripe
            ? secPal[6]
            : pal[5];
          sand.stampSpritePixel(
            cx + dx + wobble,
            cy + dy,
            CellMat.CrownToken,
            hex(cHex) >>> 0,
            CELL_OWNER_NEUTRAL
          );
        }
      }

      if (Math.random() < 0.45) {
        sand.setCell(
          cx + Math.round((Math.random() - 0.5) * 12),
          cy + 7,
          mat,
          CELL_OWNER_NEUTRAL,
          24
        );
      }

      sand.step(dt);
      hatchFx.update(dt);
      if (hatchFx.done()) {
        hatchFx = createFx(getPixelFxModule('spawn/egg-hatch'), {
          x: cx,
          y: cy + 4,
          palette: pal,
        });
      }

      if (fxCtx && fxImg) {
        clearFrame(fxFrame);
        sand.drawToPixelFxFrame(fxFrame);
        hatchFx.draw(fxFrame);
        composite(fxFrame, fxImg.data, null, 1.15);
        fxCtx.putImageData(fxImg, 0, 0);
        ctx.fillStyle = '#07090e';
        ctx.fillRect(0, 0, width, height);
        const prev = ctx.imageSmoothingEnabled;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(fxOff, 0, 0, width, height);
        ctx.imageSmoothingEnabled = prev;
      }

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [color, height, secondaryColor, turnsRemaining, width]);

  return <canvas ref={canvasRef} width={width} height={height} className={className} />;
};

// ============================================================================
// 5. LIVE SAND + PIXELFX RESOURCE / TREASURY / WEAPON FORGE SPRITE STAGE
// ============================================================================

export interface SandResourceSpriteStageProps {
  item: CargoItem;
  effectId?: string;
  palette?: string[];
  width?: number;
  height?: number;
  className?: string;
}

export const SandResourceSpriteStage: React.FC<SandResourceSpriteStageProps> = ({
  item,
  effectId,
  palette,
  width = 92,
  height = 68,
  className = 'w-full h-full pixelated',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const fxW = Math.max(44, Math.round(width / 2));
    const fxH = Math.max(34, Math.round(height / 2));
    const fxFrame = createFrame(fxW, fxH);
    const fxOff = document.createElement('canvas');
    fxOff.width = fxW;
    fxOff.height = fxH;
    const fxCtx = fxOff.getContext('2d');
    const fxImg = fxCtx ? fxCtx.createImageData(fxW, fxH) : null;
    const sand = new WorkbookSandMatrix(fxW, fxH, 904);

    const resolvedFxId =
      effectId ??
      (item.kind === 'CROWN' || item.kind === 'ROYAL'
        ? 'pickups/power-star'
        : item.kind === 'DRAGON_EGG'
        ? DRAGON_COLOR_PIXELFX[item.egg.offspringTemplate.color]?.auraFxId ?? 'arcane/rune-circle'
        : item.kind === 'GEM'
        ? DRAGON_COLOR_PIXELFX[GEM_CATALOG[item.gemId].colorLink].auraFxId
        : item.kind === 'METAL'
        ? 'spawn/coin-drop'
        : item.kind === 'INTACT_BONE' || item.kind === 'BULK_BONE'
        ? 'shadow/necro-skulls'
        : 'pickups/collect-burst');

    const spawnResourceFx = () => {
      const opts: Record<string, any> = {
        x: Math.round(fxW * 0.5),
        y: Math.round(fxH * 0.55),
      };
      if (palette && palette.length > 0) {
        opts.palette = palette;
      }
      return createFx(getPixelFxModule(resolvedFxId), opts);
    };

    let fx: PixelFxInstance | null = spawnResourceFx();

    let animId = 0;
    let t = 0;
    let lastNow = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.04, Math.max(0.005, (now - lastNow) / 1000));
      lastNow = now;
      t += dt;

      sand.clearTransientSpriteMasks();
      stampResourcePickupSprite({
        sandMatrix: sand,
        arenaX: fxW * 2,
        arenaY: fxH * 2 + 4,
        item,
        animTime: t,
        facing: 1,
        hopPhase: Math.max(0, Math.sin(t * 4)),
        spinPhase: t * 2.4,
      });

      sand.step(dt);
      if (fx) {
        fx.update(dt);
        if (fx.done()) {
          fx = spawnResourceFx();
        }
      }

      if (fxCtx && fxImg) {
        clearFrame(fxFrame);
        if (fx) fx.draw(fxFrame);
        sand.drawToPixelFxFrame(fxFrame);
        composite(fxFrame, fxImg.data, null, 1.15);
        fxCtx.putImageData(fxImg, 0, 0);
        ctx.fillStyle = '#07090e';
        ctx.fillRect(0, 0, width, height);
        const prev = ctx.imageSmoothingEnabled;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(fxOff, 0, 0, width, height);
        ctx.imageSmoothingEnabled = prev;
      }

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [effectId, height, item, palette, width]);

  return <canvas ref={canvasRef} width={width} height={height} className={className} />;
};

// ============================================================================
// 6. LIVE SAND + PIXELFX ROYAL / KNIGHT / HOSTAGE PORTRAIT STAGE
// ============================================================================

export interface SandRoyalPortraitStageProps {
  royal?: RoyalPerson;
  loadout: RiderLoadout;
  isHostage?: boolean;
  bannerHex?: string;
  width?: number;
  height?: number;
  className?: string;
}

export const SandRoyalPortraitStage: React.FC<SandRoyalPortraitStageProps> = ({
  royal,
  loadout,
  isHostage = false,
  bannerHex = '#facc15',
  width = 96,
  height = 76,
  className = 'w-full h-full pixelated',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const fxW = Math.max(48, Math.round(width / 2));
    const fxH = Math.max(38, Math.round(height / 2));
    const fxFrame = createFrame(fxW, fxH);
    const fxOff = document.createElement('canvas');
    fxOff.width = fxW;
    fxOff.height = fxH;
    const fxCtx = fxOff.getContext('2d');
    const fxImg = fxCtx ? fxCtx.createImageData(fxW, fxH) : null;
    const sand = new WorkbookSandMatrix(fxW, fxH, 905);

    const identity = resolveRoyalMatrixIdentity(royal, loadout);
    const relicElement = identity.nativeGemElement;
    const relicPalette = getGemElementPalette(relicElement);
    const relicHex =
      Object.values(GEM_CATALOG).find((g) => g.element === relicElement)?.hex ??
      identity.primaryHex;
    const fxId = isHostage
      ? 'shadow/hex-sigil'
      : LEFT_HAND_PIXELFX[loadout.leftHandForm];

    const spawnBgFx = () =>
      createFx(getPixelFxModule(fxId), {
        x: Math.round(fxW * 0.5),
        y: Math.round(fxH * 0.52),
        ...(isHostage
          ? {}
          : {
              element: relicElement,
              palette: relicPalette,
            }),
      });

    let bgFx = spawnBgFx();

    let animId = 0;
    let t = 0;
    let lastNow = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.04, Math.max(0.005, (now - lastNow) / 1000));
      lastNow = now;
      t += dt;

      sand.clearTransientSpriteMasks();
      const cx = Math.round(fxW * 0.5);
      const cy = Math.round(fxH * 0.64);

      const wepHex =
        loadout.weaponMaterial === 'MAT-01'
          ? '#f59e0b'
          : loadout.weaponMaterial === 'MAT-03'
          ? '#fef08a'
          : loadout.weaponMaterial === 'MAT-04'
          ? '#fafaf9'
          : '#f1f5f9';

      const headOffset = [0, -10 + Math.sin(t * 3) * 0.6];
      const handROffset = [10, -5 + Math.cos(t * 3.5) * 1.4];

      // 8×Element Royal Matrix 4-Tone Elemental Ramp (NO HELMETS in menu view so race & elemental color are 100% clear)
      const outlineCol = hex(identity.outlineHex) >>> 0;
      const primaryCol = hex(identity.primaryHex) >>> 0;
      const midtoneCol = hex(identity.midtoneHex) >>> 0;
      const crownHighlightCol = hex(identity.crownHex) >>> 0;
      const secondaryCol = hex(identity.secondaryHex ?? bannerHex) >>> 0;
      const goldCol = hex('#facc15') >>> 0;
      const wepCol = hex(wepHex) >>> 0;

      // 1. Flowing elemental heraldic cape behind rider (primary elemental color with secondary bloodline/banner trim)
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

      // 2. Universal 6×8 Humanoid Body (upscaled 2× horizontal, 1.5× vertical for crisp portrait proportions)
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

      // 3. Unhelmeted 6×5 Racial Head Mask (upscaled 2× so race silhouette & elemental colors are crystal clear!)
      const hx = cx + Math.round(headOffset[0]);
      const hy = cy + Math.round(headOffset[1]);
      const headMask =
        UNHELMETED_RACIAL_HEAD_MASKS_6X5[identity.race as FantasyRace] ??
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
        loadout.equippedCrownId ||
        loadout.helmet === 'H-REG-02' ||
        loadout.helmet === 'H-REG-03' ||
        royal?.rank === 'BIO-04' ||
        royal?.hasTiara
      ) {
        sand.stampSpritePixel(hx - 3, hy - 6, CellMat.CrownToken, goldCol, CELL_OWNER_PLAYER);
        sand.stampSpritePixel(hx - 2, hy - 6, CellMat.CrownToken, goldCol, CELL_OWNER_PLAYER);
        sand.stampSpritePixel(hx, hy - 7, CellMat.CrownToken, goldCol, CELL_OWNER_PLAYER);
        sand.stampSpritePixel(hx, hy - 6, CellMat.CrownToken, crownHighlightCol, CELL_OWNER_PLAYER);
        sand.stampSpritePixel(hx + 2, hy - 6, CellMat.CrownToken, goldCol, CELL_OWNER_PLAYER);
        sand.stampSpritePixel(hx + 3, hy - 6, CellMat.CrownToken, goldCol, CELL_OWNER_PLAYER);
      }

      // Right-Hand Weapon silhouette
      const wx = cx + Math.round(handROffset[0]);
      const wy = cy + Math.round(handROffset[1]);
      for (let i = -3; i <= 7; i++) {
        sand.stampSpritePixel(
          wx + Math.round(i * 0.5),
          wy - i,
          CellMat.GearGold,
          wepCol,
          CELL_OWNER_PLAYER
        );
      }
      if (loadout.weapon === 'WP-03') {
        // Warhammer head
        for (let hx2 = -2; hx2 <= 2; hx2++) {
          sand.stampSpritePixel(wx + 3 + hx2, wy - 7, CellMat.GearGold, wepCol, CELL_OWNER_PLAYER);
          sand.stampSpritePixel(wx + 3 + hx2, wy - 6, CellMat.GearGold, outlineCol, CELL_OWNER_PLAYER);
        }
      }

      // Left-Hand Elemental Relic sprite in selected element color
      if (!isHostage) {
        const lx = cx - 9;
        const ly = cy - 2 + Math.round(Math.sin(t * 3.2) * 1.2);
        const relicCol = hex(relicHex) >>> 0;
        const relicRimHex =
          loadout.leftHandMaterial === 'MAT-01'
            ? '#d97706'
            : loadout.leftHandMaterial === 'MAT-03'
            ? '#facc15'
            : loadout.leftHandMaterial === 'MAT-04'
            ? '#e7e5e4'
            : '#cbd5e1';
        const relicRimCol = hex(relicRimHex) >>> 0;
        const relicCoreCol = hex('#ffffff') >>> 0;

        if (loadout.leftHandForm === 'LH-01') {
          // Elemental Ward Shield
          for (let sy = -3; sy <= 3; sy++) {
            for (let sx = -2; sx <= 2; sx++) {
              const isEdge = Math.abs(sx) === 2 || Math.abs(sy) === 3;
              sand.stampSpritePixel(
                lx + sx,
                ly + sy,
                CellMat.RelicWard,
                isEdge ? relicRimCol : relicCol,
                CELL_OWNER_PLAYER
              );
            }
          }
          sand.stampSpritePixel(lx, ly, CellMat.RelicWard, relicCoreCol, CELL_OWNER_PLAYER);
        } else if (loadout.leftHandForm === 'LH-02') {
          // Orbiting Elemental Focus Orbs
          for (let k = 0; k < 3; k++) {
            const ang = t * 3.4 + (k * Math.PI * 2) / 3;
            const ox = lx + Math.round(Math.cos(ang) * 4);
            const oy = ly - 2 + Math.round(Math.sin(ang) * 3);
            sand.stampSpritePixel(ox, oy, CellMat.RelicWard, relicCol, CELL_OWNER_PLAYER);
            sand.stampSpritePixel(ox + 1, oy, CellMat.RelicWard, relicCol, CELL_OWNER_PLAYER);
            sand.stampSpritePixel(ox, oy - 1, CellMat.RelicWard, relicCoreCol, CELL_OWNER_PLAYER);
          }
        } else if (loadout.leftHandForm === 'LH-03') {
          // Elemental Staff
          for (let sy = -6; sy <= 5; sy++) {
            sand.stampSpritePixel(lx, ly + sy, CellMat.GearGold, relicRimCol, CELL_OWNER_PLAYER);
          }
          for (let sy = -8; sy <= -6; sy++) {
            for (let sx = -1; sx <= 1; sx++) {
              sand.stampSpritePixel(lx + sx, ly + sy, CellMat.RelicWard, relicCol, CELL_OWNER_PLAYER);
            }
          }
          sand.stampSpritePixel(lx, ly - 7, CellMat.RelicWard, relicCoreCol, CELL_OWNER_PLAYER);
        } else {
          // Elemental Javelin Bolt
          for (let i = -4; i <= 5; i++) {
            sand.stampSpritePixel(
              lx + Math.round(i * 0.4),
              ly - i,
              CellMat.RelicWard,
              i >= 1 ? relicCol : relicRimCol,
              CELL_OWNER_PLAYER
            );
          }
          sand.stampSpritePixel(lx + 2, ly - 5, CellMat.RelicWard, relicCoreCol, CELL_OWNER_PLAYER);
        }
      }

      // Hostage iron dungeon bars overlay if captive
      if (isHostage) {
        const barCol = hex('#475569') >>> 0;
        const linkCol = hex('#94a3b8') >>> 0;
        for (const bx of [-16, -12, 12, 16]) {
          for (let by = -14; by <= 10; by++) {
            sand.stampSpritePixel(
              cx + bx,
              cy + by,
              CellMat.GearSilver,
              by % 4 === 0 ? linkCol : barCol,
              CELL_OWNER_NEUTRAL
            );
          }
        }
      }

      sand.step(dt);
      bgFx.update(dt);
      if (bgFx.done()) {
        bgFx = spawnBgFx();
      }

      if (fxCtx && fxImg) {
        clearFrame(fxFrame);
        bgFx.draw(fxFrame);
        sand.drawToPixelFxFrame(fxFrame);
        composite(fxFrame, fxImg.data, null, 1.15);
        fxCtx.putImageData(fxImg, 0, 0);
        ctx.fillStyle = '#07090e';
        ctx.fillRect(0, 0, width, height);
        const prev = ctx.imageSmoothingEnabled;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(fxOff, 0, 0, width, height);
        ctx.imageSmoothingEnabled = prev;
      }

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [bannerHex, height, isHostage, loadout, royal, width]);

  return <canvas ref={canvasRef} width={width} height={height} className={className} />;
};
