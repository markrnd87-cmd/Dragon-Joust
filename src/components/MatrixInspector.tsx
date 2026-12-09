import React, { useEffect, useMemo, useRef, useState } from 'react';
import { clearFrame, composite, createFrame, createFx } from 'pixelfx';
import {
  ARMOUR_CATALOG,
  BODY_CATALOG,
  COLOR_CATALOG,
  formatGemElementLabel,
  getElementDisplayName,
  HEAD_CATALOG,
  LEFT_HAND_CATALOG,
  MATERIAL_CATALOG,
  PROPULSION_CATALOG,
  WEAPON_CATALOG,
} from '../game/catalogs';
import {
  FANTASY_RACE_SPECS,
  FantasyRace,
  resolveRoyalMatrixIdentity,
} from '../engine/entities/RoyalMatrixAndAuras';
import {
  DRAGON_COLOR_PIXELFX,
  getDragonBreathPixelFxId,
  getPixelFxModule,
  LEFT_HAND_PIXELFX,
  PIXELFX_CATEGORIES,
  PIXELFX_EFFECTS,
} from '../game/pixelfxMaps';
import { getGemElementPalette } from '../game/customJoustPixelFx';
import {
  advanceSerpentineHistory,
  createSerpentineHistory,
  drawModularDragonAndRider,
} from '../game/renderSprites';
import {
  calculateDragonMass,
  calculateDragonMaxHp,
  calculateDragonScale,
  calculateReturnHexRange,
  calculateRiderGearWeight,
  calculateStomachCapacity,
} from '../game/rules';
import {
  ArmourSlotId,
  BodySlotId,
  ColorSlotId,
  DragonEntity,
  GemElement,
  HeadSlotId,
  HelmetSlotId,
  LeftHandFormId,
  MaterialSlotId,
  PhysicsTuningConfig,
  PropulsionSlotId,
  RiderLoadout,
  WeaponSlotId,
} from '../game/types';
import { CELL_OWNER_PLAYER, WorkbookSandMatrix } from '../simulation/WorkbookSandMatrix';
import { PixelFxStage } from './PixelFxStage';

interface MatrixInspectorProps {
  dragon: DragonEntity;
  loadout: RiderLoadout;
  physicsTuning: PhysicsTuningConfig;
  onUpdateDragonGenes: (updates: Partial<DragonEntity>) => void;
  onUpdateRiderLoadout: (updates: Partial<RiderLoadout>) => void;
  onUpdatePhysicsTuning: (updates: Partial<PhysicsTuningConfig>) => void;
  onLaunchSandboxSkirmish: () => void;
  onClose: () => void;
}

export const MatrixInspector: React.FC<MatrixInspectorProps> = ({
  dragon,
  loadout,
  physicsTuning,
  onUpdateDragonGenes,
  onUpdateRiderLoadout,
  onUpdatePhysicsTuning,
  onLaunchSandboxSkirmish,
  onClose,
}) => {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragonPfx = DRAGON_COLOR_PIXELFX[dragon.color];
  const exactBreathFxId = getDragonBreathPixelFxId(dragon.head, dragon.color);

  // Interactive PixelFX Effect Sandbox State
  const [selectedCategory, setSelectedCategory] = useState<string>('joust-breath');
  const [customFxId, setCustomFxId] = useState<string>(exactBreathFxId);
  const [syncWithDragonElement, setSyncWithDragonElement] = useState<boolean>(true);
  const [useDragonPalette, setUseDragonPalette] = useState<boolean>(true);
  const [flipPreview, setFlipPreview] = useState<boolean>(false);
  const [replayTrigger, setReplayTrigger] = useState<number>(0);
  const [selectedRace, setSelectedRace] = useState<FantasyRace>(FantasyRace.ELF);
  const resolvedRiderIdentity = useMemo(
    () =>
      resolveRoyalMatrixIdentity(
        {
          race: selectedRace,
          nativeElement: loadout.leftHandElement,
          loadout,
        },
        loadout,
        dragon.factionId
      ),
    [dragon.factionId, loadout, selectedRace]
  );

  const categoryEffects = useMemo(() => {
    const prefix = `${selectedCategory}/`;
    return Object.keys(PIXELFX_EFFECTS).filter((k) => k.startsWith(prefix));
  }, [selectedCategory]);

  const activeSandboxFxId = syncWithDragonElement ? exactBreathFxId : customFxId;

  const cycleCategory = (dir: -1 | 1) => {
    const idx = PIXELFX_CATEGORIES.findIndex((c) => c.id === selectedCategory);
    const nextIdx = (idx + dir + PIXELFX_CATEGORIES.length) % PIXELFX_CATEGORIES.length;
    const cat = PIXELFX_CATEGORIES[nextIdx].id;
    setSelectedCategory(cat);
    setSyncWithDragonElement(false);
    const first = Object.keys(PIXELFX_EFFECTS).find((k) => k.startsWith(`${cat}/`));
    if (first) setCustomFxId(first);
  };

  const cycleEffect = (dir: -1 | 1) => {
    if (categoryEffects.length === 0) return;
    const idx = Math.max(0, categoryEffects.indexOf(activeSandboxFxId));
    const nextIdx = (idx + dir + categoryEffects.length) % categoryEffects.length;
    setSyncWithDragonElement(false);
    setCustomFxId(categoryEffects[nextIdx]);
  };

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const FX_W = 210;
    const FX_H = 110;
    const fxFrame = createFrame(FX_W, FX_H);
    const fxOffscreen = document.createElement('canvas');
    fxOffscreen.width = FX_W;
    fxOffscreen.height = FX_H;
    const fxCtx = fxOffscreen.getContext('2d');
    const fxImgData = fxCtx ? fxCtx.createImageData(FX_W, FX_H) : null;
    const previewSand = new WorkbookSandMatrix(FX_W, FX_H, 777);

    const isNoble = BODY_CATALOG[dragon.body].isNoble;
    const pfxProfile = DRAGON_COLOR_PIXELFX[dragon.color];
    const secondaryPal = dragon.secondaryColor
      ? DRAGON_COLOR_PIXELFX[dragon.secondaryColor].palette
      : DRAGON_COLOR_PIXELFX[dragon.dormantColor].palette;
    const breathFxId = getDragonBreathPixelFxId(dragon.head, dragon.color);

    let breathFx = createFx(getPixelFxModule(breathFxId), {
      x: 98,
      y: 60,
      flip: false,
      palette: pfxProfile.palette,
      secondaryPalette: secondaryPal,
      headSlot: dragon.head,
      colorSlot: dragon.color,
      secondaryColorSlot: dragon.secondaryColor ?? dragon.dormantColor,
      sandMatrix: previewSand,
      owner: CELL_OWNER_PLAYER,
    });

    const loopPosAt = (time: number) => {
      const lx = 210 + Math.sin(time * 1.45) * 96;
      const ly = 114 + Math.sin(time * 2.9) * 38;
      const vx = Math.cos(time * 1.45) * 96 * 1.45;
      const vy = Math.cos(time * 2.9) * 38 * 2.9;
      return { x: lx, y: ly, angle: Math.atan2(vy, vx) };
    };

    const startPose = loopPosAt(0);
    const serpHistory = createSerpentineHistory(startPose.x, startPose.y, startPose.angle);
    if (isNoble) {
      for (let warmT = -1.6; warmT <= 0; warmT += 0.02) {
        const wp = loopPosAt(warmT);
        advanceSerpentineHistory(serpHistory, wp.x, wp.y, wp.angle);
      }
    }

    let animId = 0;
    let t = 0;
    const render = () => {
      const dt = 0.02;
      t += dt;
      canvas.width = 420;
      canvas.height = 220;
      ctx.fillStyle = '#0B0908';
      ctx.fillRect(0, 0, 420, 220);

      let drawX = 145;
      let drawY = 122;
      let drawPitch = Math.sin(t * 1.5) * 0.14;
      let drawFacing: 1 | -1 = 1;

      if (isNoble) {
        // Forged brass dashed figure-8 loop flight path guide
        ctx.save();
        ctx.strokeStyle = 'rgba(212, 155, 42, 0.32)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        for (let a = 0; a <= Math.PI * 2 + 0.1; a += 0.12) {
          const gx = 210 + Math.sin(a) * 96;
          const gy = 114 + Math.sin(a * 2) * 38;
          if (a === 0) ctx.moveTo(gx, gy);
          else ctx.lineTo(gx, gy);
        }
        ctx.stroke();
        ctx.restore();

        const lp = loopPosAt(t);
        drawX = lp.x;
        drawY = lp.y;
        drawPitch = lp.angle;
        drawFacing = Math.cos(lp.angle) >= 0 ? 1 : -1;
        advanceSerpentineHistory(serpHistory, drawX, drawY, drawPitch);
      }

      const mouthX = Math.round((drawX + Math.cos(drawPitch) * 26) / 2);
      const mouthY = Math.round((drawY + Math.sin(drawPitch) * 26) / 2);
      breathFx.options.x = mouthX;
      breathFx.options.y = mouthY;
      breathFx.options.flip = drawFacing < 0;
      breathFx.options.aimAngle = isNoble ? drawPitch : drawFacing === 1 ? 0 : Math.PI;

      breathFx.update(dt);
      previewSand.step(dt);

      if (breathFx.done()) {
        breathFx = createFx(getPixelFxModule(breathFxId), {
          x: mouthX,
          y: mouthY,
          flip: drawFacing < 0,
          aimAngle: isNoble ? drawPitch : drawFacing === 1 ? 0 : Math.PI,
          palette: pfxProfile.palette,
          secondaryPalette: secondaryPal,
          headSlot: dragon.head,
          colorSlot: dragon.color,
          secondaryColorSlot: dragon.secondaryColor ?? dragon.dormantColor,
          sandMatrix: previewSand,
          owner: CELL_OWNER_PLAYER,
        });
      }

      if (fxCtx && fxImgData) {
        clearFrame(fxFrame);
        previewSand.drawToPixelFxFrame(fxFrame);
        breathFx.draw(fxFrame);
        composite(fxFrame, fxImgData.data, null, 1.15);
        fxCtx.putImageData(fxImgData, 0, 0);
        const prevSmooth = ctx.imageSmoothingEnabled;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(fxOffscreen, 0, 0, 420, 220);
        ctx.imageSmoothingEnabled = prevSmooth;
      }

      drawModularDragonAndRider({
        ctx,
        x: drawX,
        y: drawY,
        facing: drawFacing,
        pitchAngle: drawPitch,
        animTime: t,
        flapPhase: t * 8,
        dragon,
        loadout,
        hideHelmet: true,
        riderRace: selectedRace,
        riderElement: loadout.leftHandElement,
        isCrouching: false,
        jawGlowProgress: 0.85,
        parryShieldActive: false,
        hitFlash: false,
        serpentineHistory: isNoble ? serpHistory : undefined,
      });

      animId = requestAnimationFrame(render);
    };
    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [dragon, loadout, selectedRace]);

  const scale = calculateDragonScale(dragon.level);
  const stomachCap = calculateStomachCapacity(dragon);
  const mass = calculateDragonMass(dragon.body, dragon.color, dragon.level);
  const gearWt = calculateRiderGearWeight(loadout);
  const hexRange = calculateReturnHexRange(dragon, loadout);

  return (
    <div className="fixed inset-0 z-30 flex flex-col w-screen h-screen dj-backdrop overflow-hidden select-none">
      {/* Top Forged Draconic Header */}
      <header className="relative z-20 flex items-center justify-between px-6 py-2.5 dj-panel border-x-0 border-t-0 shrink-0">
        <div>
          <span className="dj-header-label text-xs block">
            4-AXIS DRAGON GENETICS · RIDER ARMORY · FALLING-SAND VFX GALLERY
          </span>
          <h1 className="dj-title-crest text-lg mt-0.5">
            MATRIX INSPECTOR &amp; SANDBOX
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onLaunchSandboxSkirmish}
            className="dj-pennant-spear dj-pennant-ember text-xs"
          >
            <span>Test in Arena</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="dj-pennant-spear dj-pennant-brass text-xs"
          >
            <span>World Map</span>
          </button>
        </div>
      </header>

      {/* 3-Column Forged Iron & Brass Inspector (Zero Native <select> Dropdowns) */}
      <div className="relative z-10 grid flex-1 grid-cols-12 gap-4 px-5 py-3 min-h-0 overflow-hidden">
        {/* Column 1: Live Animated Sprite + Breath Preview & VFX Gallery */}
        <div className="col-span-4 flex flex-col gap-3 min-h-0 overflow-y-auto pr-1">
          <div className="p-3.5 dj-panel space-y-2.5">
            <div className="flex items-center justify-between border-b border-[#3A3530] pb-1.5">
              <span className="dj-header-label text-xs">
                MOUNT &amp; BREATH PREVIEW
              </span>
              <span className="text-xs text-[#FCE49C] tabular-nums font-bold">
                LV.{dragon.level} ({scale}x)
              </span>
            </div>
            <div className="dj-inset overflow-hidden">
              <canvas
                ref={previewCanvasRef}
                className="w-full h-40 pixelated block"
              />
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
              <div className="p-2 dj-plate-notched">
                <span className="text-[#9E927E] text-[10px] uppercase block">Level / Scale</span>
                <strong className="text-sm text-[#FCE49C]">
                  Lv.{dragon.level} ({scale}x)
                </strong>
              </div>
              <div className="p-2 dj-plate-notched">
                <span className="text-[#9E927E] text-[10px] uppercase block">Max HP / Mass</span>
                <strong className="text-sm text-[#E6C985]">
                  {dragon.maxHp} HP · {mass} Mass
                </strong>
              </div>
              <div className="p-2 dj-plate-notched">
                <span className="text-[#9E927E] text-[10px] uppercase block">Belly Hoard Cap</span>
                <strong className="text-sm text-[#FCE49C]">
                  {stomachCap} wt (Gear {gearWt}wt)
                </strong>
              </div>
              <div className="p-2 dj-plate-notched">
                <span className="text-[#9E927E] text-[10px] uppercase block">Flight Range</span>
                <strong className="text-sm text-[#87C4D8]">
                  {hexRange}h (Ferry {hexRange * 2}h)
                </strong>
              </div>
            </div>
          </div>

          {/* Interactive PixelFX Effect Gallery Sandbox (Chamfered Iron Steppers) */}
          <div className="p-3.5 dj-panel space-y-2.5 flex-1 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center justify-between border-b border-[#3A3530] pb-1.5">
                <h2 className="dj-header-label text-xs">VFX GALLERY SANDBOX</h2>
                <button
                  type="button"
                  onClick={() => setReplayTrigger((n) => n + 1)}
                  className="dj-pennant-spear dj-pennant-brass text-[10px] !py-0.5"
                >
                  Replay
                </button>
              </div>

              <div className="h-28 w-full dj-inset overflow-hidden">
                <PixelFxStage
                  effectId={activeSandboxFxId}
                  palette={
                    activeSandboxFxId.startsWith('joust-ability/lh0')
                      ? getGemElementPalette(loadout.leftHandElement)
                      : useDragonPalette
                      ? dragonPfx.palette
                      : undefined
                  }
                  effectOptions={
                    activeSandboxFxId.startsWith('joust-ability/lh0')
                      ? { element: loadout.leftHandElement }
                      : undefined
                  }
                  flip={flipPreview}
                  pixelWidth={activeSandboxFxId.startsWith('joust-poi/') ? 76 : 220}
                  pixelHeight={activeSandboxFxId.startsWith('joust-poi/') ? 48 : 116}
                  triggerKey={replayTrigger}
                />
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2 p-1.5 dj-plate-notched">
                  <span className="text-[#9E927E]">Category:</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => cycleCategory(-1)}
                      className="px-2 py-0.5 dj-inset text-[#FCE49C] cursor-pointer"
                    >
                      ◀
                    </button>
                    <strong className="text-[#FCE49C] min-w-28 text-center truncate">
                      {PIXELFX_CATEGORIES.find((c) => c.id === selectedCategory)?.name ??
                        selectedCategory}
                    </strong>
                    <button
                      type="button"
                      onClick={() => cycleCategory(1)}
                      className="px-2 py-0.5 dj-inset text-[#FCE49C] cursor-pointer"
                    >
                      ▶
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 p-1.5 dj-plate-notched">
                  <span className="text-[#9E927E]">Effect:</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => cycleEffect(-1)}
                      className="px-2 py-0.5 dj-inset text-[#FCE49C] cursor-pointer"
                    >
                      ◀
                    </button>
                    <strong className="text-[#F4EDE0] min-w-28 text-center truncate">
                      {activeSandboxFxId}
                    </strong>
                    <button
                      type="button"
                      onClick={() => cycleEffect(1)}
                      className="px-2 py-0.5 dj-inset text-[#FCE49C] cursor-pointer"
                    >
                      ▶
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs pt-1">
              <button
                type="button"
                onClick={() => setSyncWithDragonElement((v) => !v)}
                className={`px-2 py-1 dj-plate-notched cursor-pointer ${
                  syncWithDragonElement
                    ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                    : 'text-[#9E927E]'
                }`}
              >
                Sync Breath
              </button>
              <button
                type="button"
                onClick={() => setUseDragonPalette((v) => !v)}
                className={`px-2 py-1 dj-plate-notched cursor-pointer ${
                  useDragonPalette
                    ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                    : 'text-[#9E927E]'
                }`}
              >
                {useDragonPalette ? 'Dragon Palette: ON' : 'Native Palette'}
              </button>
              <button
                type="button"
                onClick={() => setFlipPreview((v) => !v)}
                className="px-2 py-1 dj-plate-notched text-[#E6C985] cursor-pointer"
              >
                Flip: {flipPreview ? 'Left' : 'Right'}
              </button>
            </div>
          </div>
        </div>

        {/* Column 2: 4-Axis Dragon Matrix (Chamfered Iron Plates) */}
        <div className="col-span-4 p-3.5 dj-panel space-y-2.5 overflow-y-auto">
          <h2 className="dj-header-label text-xs border-b border-[#3A3530] pb-1.5">
            4-AXIS DRAGON GENETICS
          </h2>

          <div className="space-y-2.5 text-xs">
            {/* Growth Level Stepper */}
            <div className="p-2 dj-panel-iron flex items-center justify-between">
              <span className="text-[#E6C985]">Growth Level (1–10):</span>
              <div className="flex items-center gap-1">
                {Array.from({ length: 10 }).map((_, idx) => {
                  const lv = idx + 1;
                  return (
                    <button
                      key={`lv-btn-${lv}`}
                      type="button"
                      onClick={() => {
                        const mHp = calculateDragonMaxHp(dragon.body, lv);
                        onUpdateDragonGenes({ level: lv, maxHp: mHp, hp: mHp });
                      }}
                      className={`px-1.5 py-0.5 dj-plate-notched cursor-pointer tabular-nums ${
                        dragon.level === lv
                          ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                          : 'text-[#9E927E]'
                      }`}
                    >
                      {lv}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Axis X — Body Chassis */}
            <div className="p-2 dj-panel-iron space-y-1.5">
              <span className="dj-header-label text-[11px] block">
                AXIS X — BODY CHASSIS (COMMON FLAP VS. NOBLE SERPENTINE LOOP)
              </span>
              <div className="grid grid-cols-2 gap-1">
                {Object.values(BODY_CATALOG).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      const bId = b.id as BodySlotId;
                      const mHp = calculateDragonMaxHp(bId, dragon.level);
                      onUpdateDragonGenes({ body: bId, maxHp: mHp, hp: mHp });
                    }}
                    className={`px-2 py-1 text-left dj-plate-notched cursor-pointer truncate ${
                      dragon.body === b.id
                        ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                        : 'text-[#9E927E]'
                    }`}
                  >
                    {b.id}: {b.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Axis Y — Element, Material & Planar Lineage */}
            <div className="p-2 dj-panel-iron space-y-1.5">
              <span className="dj-header-label text-[11px] block">
                AXIS Y — ELEMENT, MATERIAL &amp; PLANAR LINEAGE
              </span>
              <div className="grid grid-cols-2 gap-1 max-h-36 overflow-y-auto pr-1">
                {Object.values(COLOR_CATALOG).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onUpdateDragonGenes({ color: c.id as ColorSlotId })}
                    className={`px-2 py-1 text-left dj-plate-notched cursor-pointer truncate ${
                      dragon.color === c.id
                        ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                        : 'text-[#9E927E]'
                    }`}
                  >
                    {c.id}: {c.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Axis Z — Head Module & Breath Shape */}
            <div className="p-2 dj-panel-iron space-y-1.5">
              <span className="dj-header-label text-[11px] block">
                AXIS Z — HEAD MODULE &amp; BREATH SHAPE
              </span>
              <div className="grid grid-cols-2 gap-1">
                {Object.values(HEAD_CATALOG).map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => onUpdateDragonGenes({ head: h.id as HeadSlotId })}
                    className={`px-2 py-1 text-left dj-plate-notched cursor-pointer truncate ${
                      dragon.head === h.id
                        ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                        : 'text-[#9E927E]'
                    }`}
                  >
                    {h.name} ({h.breathShape})
                  </button>
                ))}
              </div>
            </div>

            {/* Axis W — Propulsion */}
            <div className="p-2 dj-panel-iron space-y-1.5">
              <span className="dj-header-label text-[11px] block">
                AXIS W — PROPULSION (WINGS VS. NOBLE AURA)
              </span>
              <div className="grid grid-cols-2 gap-1">
                {Object.values(PROPULSION_CATALOG).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onUpdateDragonGenes({ propulsion: p.id as PropulsionSlotId })}
                    className={`px-2 py-1 text-left dj-plate-notched cursor-pointer truncate ${
                      dragon.propulsion === p.id
                        ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                        : 'text-[#9E927E]'
                    }`}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Column 3: 4-Axis Rider Armory + Flight Physics Tuning */}
        <div className="col-span-4 flex flex-col gap-3 min-h-0 overflow-y-auto pr-1">
          <div className="p-3.5 dj-panel space-y-2.5">
            <h2 className="dj-header-label text-xs border-b border-[#3A3530] pb-1.5">
              4-AXIS RIDER ARMORY
            </h2>

            <div className="space-y-2 text-xs">
              {/* Axis R — Unhelmeted Royal Race & Always-On Sand Aura */}
              <div className="p-2 dj-panel-iron space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="dj-header-label text-[11px]">
                    AXIS R — ROYAL RACE &amp; SAND AURA (UNHELMETED VIEW)
                  </span>
                  <span
                    className="px-1.5 py-0.5 text-[10px] dj-plate-notched font-bold inline-flex items-center gap-1"
                    style={{
                      borderColor: resolvedRiderIdentity.primaryHex,
                      color: resolvedRiderIdentity.primaryHex,
                    }}
                  >
                    <span
                      className="inline-block w-2 h-2"
                      style={{ backgroundColor: resolvedRiderIdentity.primaryHex }}
                    />
                    {resolvedRiderIdentity.raceName} · {resolvedRiderIdentity.auraName}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {Object.values(FANTASY_RACE_SPECS).map((spec) => (
                    <button
                      key={`race-${spec.race}`}
                      type="button"
                      onClick={() => setSelectedRace(spec.race)}
                      className={`px-2 py-0.5 dj-plate-notched cursor-pointer truncate ${
                        selectedRace === spec.race
                          ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                          : 'text-[#9E927E]'
                      }`}
                      title={`${spec.name}: ${spec.auraName}`}
                    >
                      {spec.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Axis A — Armour */}
              <div className="p-2 dj-panel-iron space-y-1">
                <span className="dj-header-label text-[11px] block">AXIS A — ARMOUR</span>
                <div className="flex flex-wrap gap-1">
                  {Object.values(ARMOUR_CATALOG).map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => onUpdateRiderLoadout({ armour: a.id as ArmourSlotId })}
                      className={`px-2 py-0.5 dj-plate-notched cursor-pointer ${
                        loadout.armour === a.id
                          ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                          : 'text-[#9E927E]'
                      }`}
                    >
                      {a.name} ({a.baseWeight}wt)
                    </button>
                  ))}
                </div>
              </div>

              {/* Axis WP — Right-Hand Weapon */}
              <div className="p-2 dj-panel-iron space-y-1">
                <span className="dj-header-label text-[11px] block">AXIS WP — RIGHT-HAND WEAPON</span>
                <div className="grid grid-cols-2 gap-1">
                  {Object.values(WEAPON_CATALOG).map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => onUpdateRiderLoadout({ weapon: w.id as WeaponSlotId })}
                      className={`px-2 py-0.5 text-left dj-plate-notched cursor-pointer truncate ${
                        loadout.weapon === w.id
                          ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                          : 'text-[#9E927E]'
                      }`}
                    >
                      {w.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Axis LH — Left-Hand Relic & Element */}
              <div className="p-2 dj-panel-iron space-y-1.5">
                <span className="dj-header-label text-[11px] block">
                  AXIS LH — LEFT-HAND RELIC &amp; GEM ELEMENT
                </span>
                <div className="flex flex-wrap gap-1">
                  {Object.values(LEFT_HAND_CATALOG).map((lh) => (
                    <button
                      key={lh.id}
                      type="button"
                      onClick={() => {
                        const form = lh.id as LeftHandFormId;
                        onUpdateRiderLoadout({ leftHandForm: form });
                        setSelectedCategory('joust-ability');
                        setSyncWithDragonElement(false);
                        setCustomFxId(LEFT_HAND_PIXELFX[form]);
                        setReplayTrigger((n) => n + 1);
                      }}
                      className={`px-2 py-0.5 dj-plate-notched cursor-pointer ${
                        loadout.leftHandForm === lh.id
                          ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                          : 'text-[#9E927E]'
                      }`}
                    >
                      {lh.name}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {(['Fire', 'Frost', 'Lightning', 'Venom', 'Holy', 'Dark', 'Arcane', 'Ghost'] as const).map(
                    (el) => (
                      <button
                        key={el}
                        type="button"
                        onClick={() => {
                          onUpdateRiderLoadout({ leftHandElement: el as GemElement });
                          setSelectedCategory('joust-ability');
                          setSyncWithDragonElement(false);
                          setCustomFxId(LEFT_HAND_PIXELFX[loadout.leftHandForm]);
                          setReplayTrigger((n) => n + 1);
                        }}
                        className={`px-1.5 py-0.5 dj-plate-notched cursor-pointer ${
                          loadout.leftHandElement === el
                            ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                            : 'text-[#9E927E]'
                        }`}
                      >
                        {formatGemElementLabel(el)}
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Crafting Material Tier */}
              <div className="p-2 dj-panel-iron space-y-1">
                <span className="dj-header-label text-[11px] block">METALLURGY &amp; BONE TIER</span>
                <div className="grid grid-cols-4 gap-1">
                  {Object.values(MATERIAL_CATALOG).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        const mat = m.id as MaterialSlotId;
                        onUpdateRiderLoadout({
                          helmetMaterial: mat,
                          armourMaterial: mat,
                          weaponMaterial: mat,
                          leftHandMaterial: mat,
                        });
                      }}
                      className={`px-2 py-0.5 dj-plate-notched cursor-pointer text-center ${
                        loadout.weaponMaterial === m.id
                          ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                          : 'text-[#9E927E]'
                      }`}
                    >
                      {m.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Flight Physics Tuning Drawer */}
          <div className="p-3.5 dj-panel space-y-2">
            <h2 className="dj-header-label text-xs border-b border-[#3A3530] pb-1">
              DRACONIC FLIGHT TUNING
            </h2>
            <div className="space-y-2 text-xs tabular-nums">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[#E6C985]" htmlFor="tune-grav">
                  Gravity ({physicsTuning.gravity})
                </label>
                <input
                  id="tune-grav"
                  type="range"
                  min={250}
                  max={750}
                  value={physicsTuning.gravity}
                  onChange={(e) => onUpdatePhysicsTuning({ gravity: Number(e.target.value) })}
                  className="accent-[#D49B2A]"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="text-[#E6C985]" htmlFor="tune-flap">
                  Flap Impulse ({physicsTuning.flapImpulse})
                </label>
                <input
                  id="tune-flap"
                  type="range"
                  min={180}
                  max={420}
                  value={physicsTuning.flapImpulse}
                  onChange={(e) => onUpdatePhysicsTuning({ flapImpulse: Number(e.target.value) })}
                  className="accent-[#D49B2A]"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="text-[#E6C985]" htmlFor="tune-loop">
                  Noble Loop ({physicsTuning.nobleLoopSpeed})
                </label>
                <input
                  id="tune-loop"
                  type="range"
                  min={150}
                  max={360}
                  value={physicsTuning.nobleLoopSpeed}
                  onChange={(e) => onUpdatePhysicsTuning({ nobleLoopSpeed: Number(e.target.value) })}
                  className="accent-[#D49B2A]"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
