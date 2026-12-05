import React, { useEffect, useMemo, useRef, useState } from 'react';
import { clearFrame, composite, createFrame, createFx } from 'pixelfx';
import {
  ARMOUR_CATALOG,
  BODY_CATALOG,
  COLOR_CATALOG,
  formatGemElementLabel,
  getElementDisplayName,
  HEAD_CATALOG,
  HELMET_CATALOG,
  LEFT_HAND_CATALOG,
  MATERIAL_CATALOG,
  PROPULSION_CATALOG,
  WEAPON_CATALOG,
} from '../game/catalogs';
import {
  DRAGON_COLOR_PIXELFX,
  getDragonBreathPixelFxId,
  getPixelFxModule,
  PIXELFX_CATEGORIES,
  PIXELFX_EFFECTS,
} from '../game/pixelfxMaps';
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

  const categoryEffects = useMemo(() => {
    const prefix = `${selectedCategory}/`;
    return Object.keys(PIXELFX_EFFECTS).filter((k) => k.startsWith(prefix));
  }, [selectedCategory]);

  const activeSandboxFxId = syncWithDragonElement ? exactBreathFxId : customFxId;

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Live PixelFX + Falling-Sand framebuffer on the 4-Axis Dragon & Rider preview stage (210x110 -> 420x220)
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

    // Pre-warm Snake.io path-following history along the figure-8 loop curve for Noble Dragons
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
      ctx.fillStyle = '#090b10';
      ctx.fillRect(0, 0, 420, 220);

      let drawX = 145;
      let drawY = 122;
      let drawPitch = Math.sin(t * 1.5) * 0.14;
      let drawFacing: 1 | -1 = 1;

      if (isNoble) {
        // Draw subtle dashed figure-8 loop flight path guide
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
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
  }, [dragon, loadout]);

  const scale = calculateDragonScale(dragon.level);
  const stomachCap = calculateStomachCapacity(dragon);
  const mass = calculateDragonMass(dragon.body, dragon.color, dragon.level);
  const gearWt = calculateRiderGearWeight(loadout);
  const hexRange = calculateReturnHexRange(dragon, loadout);

  return (
    <div className="fixed inset-0 z-30 flex flex-col w-screen h-screen bg-[#0a0814] text-[#f8f1dc] overflow-hidden select-none">
      {/* Arcade Marquee Header */}
      <div className="flex items-center justify-between px-6 py-3.5 arcade-bar border-b-2">
        <div>
          <span className="font-arcade text-[9px] text-amber-300 uppercase block">
            4-AXIS DRAGON GENETICS · RIDER ARMORY · VFX GALLERY
          </span>
          <h1 className="font-arcade text-base text-[#f8f1dc] mt-1">
            MATRIX INSPECTOR &amp; SANDBOX
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onLaunchSandboxSkirmish}
            className="arcade-btn arcade-btn-emerald px-4 py-2.5 text-[10px]"
          >
            Test in Arena
          </button>
          <button
            type="button"
            onClick={onClose}
            className="arcade-btn arcade-btn-gold px-4 py-2.5 text-[10px]"
          >
            World Map
          </button>
        </div>
      </div>

      {/* 3-Column Arcade Cabinet Inspector */}
      <div className="grid flex-1 grid-cols-12 gap-5 p-5 overflow-y-auto">
        {/* Column 1: Live Animated Sprite + Breath Preview & VFX Gallery */}
        <div className="col-span-4 space-y-4">
          <div className="p-4 arcade-panel space-y-3">
            <div className="flex items-center justify-between border-b border-[#3a2f59] pb-1.5">
              <span className="font-arcade text-[9px] text-amber-300 uppercase">
                MOUNT &amp; BREATH PREVIEW
              </span>
              <span className="text-[11px] font-mono text-amber-200">
                LV.{dragon.level}
              </span>
            </div>
            <div className="arcade-screen-bezel overflow-hidden">
              <canvas
                ref={previewCanvasRef}
                className="w-full h-44 pixelated block"
              />
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2 arcade-subpanel">
                <span className="text-[#afa48f] text-[10px] uppercase block">Level / Scale</span>
                <strong className="text-sm font-mono text-amber-300">
                  Lv.{dragon.level} ({scale}x)
                </strong>
              </div>
              <div className="p-2 arcade-subpanel">
                <span className="text-[#afa48f] text-[10px] uppercase block">Max HP / Mass</span>
                <strong className="text-sm font-mono text-emerald-400">
                  {dragon.maxHp} HP · {mass} Mass
                </strong>
              </div>
              <div className="p-2 arcade-subpanel">
                <span className="text-[#afa48f] text-[10px] uppercase block">Stomach Cap</span>
                <strong className="text-sm font-mono text-amber-200">
                  {stomachCap} wt (Gear {gearWt}wt)
                </strong>
              </div>
              <div className="p-2 arcade-subpanel">
                <span className="text-[#afa48f] text-[10px] uppercase block">Flight Range</span>
                <strong className="text-sm font-mono text-sky-300">
                  {hexRange}h (Ferry {hexRange * 2}h)
                </strong>
              </div>
            </div>
          </div>

          {/* Interactive PixelFX Effect Gallery Sandbox */}
          <div className="p-4 arcade-panel space-y-3">
            <div className="flex items-center justify-between border-b border-[#3a2f59] pb-1.5">
              <h2 className="font-arcade text-[9px] text-amber-300 uppercase">
                VFX GALLERY SANDBOX
              </h2>
              <button
                type="button"
                onClick={() => setReplayTrigger((n) => n + 1)}
                className="arcade-btn arcade-btn-gold px-2.5 py-1 text-[8px]"
              >
                Replay
              </button>
            </div>

            <div className="h-32 w-full arcade-screen-bezel overflow-hidden">
              <PixelFxStage
                effectId={activeSandboxFxId}
                palette={useDragonPalette ? dragonPfx.palette : undefined}
                flip={flipPreview}
                pixelWidth={activeSandboxFxId.startsWith('joust-poi/') ? 76 : 220}
                pixelHeight={activeSandboxFxId.startsWith('joust-poi/') ? 48 : 116}
                triggerKey={replayTrigger}
              />
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="text-[#afa48f] block mb-1" htmlFor="pfx-cat">
                  Category ({PIXELFX_CATEGORIES.length})
                </label>
                <select
                  id="pfx-cat"
                  value={selectedCategory}
                  onChange={(e) => {
                    const cat = e.target.value;
                    setSelectedCategory(cat);
                    setSyncWithDragonElement(false);
                    const first = Object.keys(PIXELFX_EFFECTS).find((k) =>
                      k.startsWith(`${cat}/`)
                    );
                    if (first) setCustomFxId(first);
                  }}
                  className="w-full p-1.5 bg-[#0d0a1a] border-2 border-[#453a63] text-[#f8f1dc]"
                >
                  {PIXELFX_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[#afa48f] block mb-1" htmlFor="pfx-effect">
                  Effect ({categoryEffects.length})
                </label>
                <select
                  id="pfx-effect"
                  value={activeSandboxFxId}
                  onChange={(e) => {
                    setSyncWithDragonElement(false);
                    setCustomFxId(e.target.value);
                  }}
                  className="w-full p-1.5 bg-[#0d0a1a] border-2 border-[#453a63] text-[#f8f1dc]"
                >
                  {categoryEffects.map((fxId) => (
                    <option key={fxId} value={fxId}>
                      {fxId}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
              <button
                type="button"
                onClick={() => setSyncWithDragonElement((v) => !v)}
                className={`px-2 py-1 border-2 cursor-pointer font-bold ${
                  syncWithDragonElement
                    ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                    : 'bg-[#0d0a1a] border-[#453a63] text-[#afa48f]'
                }`}
              >
                Sync Breath
              </button>
              <button
                type="button"
                onClick={() => setUseDragonPalette((v) => !v)}
                className={`px-2 py-1 border-2 cursor-pointer font-bold ${
                  useDragonPalette
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                    : 'bg-[#0d0a1a] border-[#453a63] text-[#afa48f]'
                }`}
              >
                {useDragonPalette ? 'Dragon Palette: ON' : 'Native Palette'}
              </button>
              <button
                type="button"
                onClick={() => setFlipPreview((v) => !v)}
                className="px-2 py-1 border-2 border-[#453a63] bg-[#0d0a1a] text-[#d4c8ae] cursor-pointer font-bold"
              >
                Flip: {flipPreview ? 'Left' : 'Right'}
              </button>
            </div>
          </div>
        </div>

        {/* Column 2: 4-Axis Dragon Matrix */}
        <div className="col-span-4 p-4 arcade-panel space-y-3">
          <h2 className="font-arcade text-[10px] text-amber-300 uppercase border-b border-[#3a2f59] pb-1.5">
            4-AXIS DRAGON GENETICS
          </h2>

          <div className="space-y-3 text-xs">
            <div>
              <label className="text-[#afa48f] block mb-1" htmlFor="drg-level">
                Growth Level (1 Hatchling 0.65x → 10 Elder 1.65x)
              </label>
              <input
                id="drg-level"
                type="range"
                min={1}
                max={10}
                value={dragon.level}
                onChange={(e) => {
                  const lv = Number(e.target.value);
                  const mHp = calculateDragonMaxHp(dragon.body, lv);
                  onUpdateDragonGenes({ level: lv, maxHp: mHp, hp: mHp });
                }}
                className="w-full accent-amber-400"
              />
            </div>

            <div>
              <label className="text-[#afa48f] block mb-1" htmlFor="axis-x-body">
                Axis X — Body Chassis (Common Flap vs. Noble Loop)
              </label>
              <select
                id="axis-x-body"
                value={dragon.body}
                onChange={(e) => {
                  const b = e.target.value as BodySlotId;
                  const mHp = calculateDragonMaxHp(b, dragon.level);
                  onUpdateDragonGenes({ body: b, maxHp: mHp, hp: mHp });
                }}
                className="w-full p-2 bg-[#0d0a1a] border-2 border-[#453a63] text-[#f8f1dc]"
              >
                {Object.values(BODY_CATALOG).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.id}: {b.name} ({b.isNoble ? 'Noble Loop' : 'Common Flap'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[#afa48f] block mb-1" htmlFor="axis-y-color">
                Axis Y — Element, Material &amp; Planar Lineage
              </label>
              <select
                id="axis-y-color"
                value={dragon.color}
                onChange={(e) => onUpdateDragonGenes({ color: e.target.value as ColorSlotId })}
                className="w-full p-2 bg-[#0d0a1a] border-2 border-[#453a63] text-[#f8f1dc]"
              >
                {Object.values(COLOR_CATALOG).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.id}: {c.name} ({c.tier})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[#afa48f] block mb-1" htmlFor="axis-z-head">
                Axis Z — Head Module &amp; Breath Shape
              </label>
              <select
                id="axis-z-head"
                value={dragon.head}
                onChange={(e) => onUpdateDragonGenes({ head: e.target.value as HeadSlotId })}
                className="w-full p-2 bg-[#0d0a1a] border-2 border-[#453a63] text-[#f8f1dc]"
              >
                {Object.values(HEAD_CATALOG).map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.id}: {h.name} ({h.breathShape})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[#afa48f] block mb-1" htmlFor="axis-w-prop">
                Axis W — Propulsion (Wings vs. Noble Aura)
              </label>
              <select
                id="axis-w-prop"
                value={dragon.propulsion}
                onChange={(e) => onUpdateDragonGenes({ propulsion: e.target.value as PropulsionSlotId })}
                className="w-full p-2 bg-[#0d0a1a] border-2 border-[#453a63] text-[#f8f1dc]"
              >
                {Object.values(PROPULSION_CATALOG).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id}: {p.name} ({p.mode})
                  </option>
                ))}
              </select>
            </div>

            <div className="p-2.5 arcade-subpanel space-y-1.5">
              <div className="font-arcade text-[8px] text-amber-300 uppercase">
                DORMANT ALLELES &amp; BREATH PROFILE
              </div>
              <div className="text-[#d4c8ae]">
                Element:{' '}
                <strong className="text-amber-300">
                  {getElementDisplayName(dragon.color, dragon.secondaryColor)}
                </strong>{' '}
                · Breath:{' '}
                <strong className="text-emerald-300">{HEAD_CATALOG[dragon.head].breathShape}</strong>
              </div>
              <div className="text-[#afa48f]">
                Dormant Element: <strong className="text-[#f8f1dc]">{COLOR_CATALOG[dragon.dormantColor].name}</strong> · Dormant Prop:{' '}
                <strong className="text-[#f8f1dc]">{PROPULSION_CATALOG[dragon.dormantPropulsion].name}</strong>
              </div>
            </div>
          </div>
        </div>

        {/* Column 3: 4-Axis Rider Matrix + Flight Physics Tuning */}
        <div className="col-span-4 space-y-4">
          <div className="p-4 arcade-panel space-y-3">
            <h2 className="font-arcade text-[10px] text-amber-300 uppercase border-b border-[#3a2f59] pb-1.5">
              4-AXIS RIDER ARMORY
            </h2>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-[#afa48f] block mb-1" htmlFor="rider-helm">
                  Axis H — Helmet &amp; Royal Regalia
                </label>
                <select
                  id="rider-helm"
                  value={loadout.helmet}
                  onChange={(e) => onUpdateRiderLoadout({ helmet: e.target.value as HelmetSlotId })}
                  className="w-full p-2 bg-[#0d0a1a] border-2 border-[#453a63] text-[#f8f1dc]"
                >
                  {Object.values(HELMET_CATALOG).map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.id}: {h.name} (+{h.poiseBonus} Poise)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[#afa48f] block mb-1" htmlFor="rider-armour">
                  Axis A — Armour
                </label>
                <select
                  id="rider-armour"
                  value={loadout.armour}
                  onChange={(e) => onUpdateRiderLoadout({ armour: e.target.value as ArmourSlotId })}
                  className="w-full p-2 bg-[#0d0a1a] border-2 border-[#453a63] text-[#f8f1dc]"
                >
                  {Object.values(ARMOUR_CATALOG).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.id}: {a.name} ({a.baseWeight}wt)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[#afa48f] block mb-1" htmlFor="rider-weapon">
                  Axis WP — Right-Hand Weapon
                </label>
                <select
                  id="rider-weapon"
                  value={loadout.weapon}
                  onChange={(e) => onUpdateRiderLoadout({ weapon: e.target.value as WeaponSlotId })}
                  className="w-full p-2 bg-[#0d0a1a] border-2 border-[#453a63] text-[#f8f1dc]"
                >
                  {Object.values(WEAPON_CATALOG).map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.id}: {w.name} (Reach +{w.reachBonus} · Dmg {w.baseDamage})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[#afa48f] block mb-1" htmlFor="rider-lh-form">
                    Axis LH — Left-Hand Relic
                  </label>
                  <select
                    id="rider-lh-form"
                    value={loadout.leftHandForm}
                    onChange={(e) => onUpdateRiderLoadout({ leftHandForm: e.target.value as LeftHandFormId })}
                    className="w-full p-2 bg-[#0d0a1a] border-2 border-[#453a63] text-[#f8f1dc]"
                  >
                    {Object.values(LEFT_HAND_CATALOG).map((lh) => (
                      <option key={lh.id} value={lh.id}>
                        {lh.name} ({lh.focusCost} FO)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[#afa48f] block mb-1" htmlFor="rider-lh-elem">
                    Magic Gem Element
                  </label>
                  <select
                    id="rider-lh-elem"
                    value={loadout.leftHandElement}
                    onChange={(e) => onUpdateRiderLoadout({ leftHandElement: e.target.value as GemElement })}
                    className="w-full p-2 bg-[#0d0a1a] border-2 border-[#453a63] text-[#f8f1dc]"
                  >
                    {(['Fire', 'Frost', 'Lightning', 'Venom', 'Holy', 'Dark', 'Arcane', 'Ghost'] as const).map(
                      (el) => (
                        <option key={el} value={el}>
                          {formatGemElementLabel(el)}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[#afa48f] block mb-1" htmlFor="rider-mat">
                  Crafting Material Tier
                </label>
                <select
                  id="rider-mat"
                  value={loadout.weaponMaterial}
                  onChange={(e) => {
                    const mat = e.target.value as MaterialSlotId;
                    onUpdateRiderLoadout({
                      helmetMaterial: mat,
                      armourMaterial: mat,
                      weaponMaterial: mat,
                      leftHandMaterial: mat,
                    });
                  }}
                  className="w-full p-2 bg-[#0d0a1a] border-2 border-[#453a63] text-[#f8f1dc]"
                >
                  {Object.values(MATERIAL_CATALOG).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.id}: {m.name} ({m.weightMultiplier}x Weight · {m.powerMultiplier}x Power)
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Flight Physics Tuning Drawer */}
          <div className="p-4 arcade-panel space-y-3">
            <h2 className="font-arcade text-[9px] text-amber-300 uppercase border-b border-[#3a2f59] pb-1.5">
              ARCADE FLIGHT TUNING
            </h2>
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <label className="font-mono text-[#d4c8ae]" htmlFor="tune-grav">
                  Gravity ({physicsTuning.gravity})
                </label>
                <input
                  id="tune-grav"
                  type="range"
                  min={250}
                  max={750}
                  value={physicsTuning.gravity}
                  onChange={(e) => onUpdatePhysicsTuning({ gravity: Number(e.target.value) })}
                  className="accent-amber-400"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="font-mono text-[#d4c8ae]" htmlFor="tune-flap">
                  Flap Impulse ({physicsTuning.flapImpulse})
                </label>
                <input
                  id="tune-flap"
                  type="range"
                  min={180}
                  max={420}
                  value={physicsTuning.flapImpulse}
                  onChange={(e) => onUpdatePhysicsTuning({ flapImpulse: Number(e.target.value) })}
                  className="accent-amber-400"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="font-mono text-[#d4c8ae]" htmlFor="tune-loop">
                  Noble Loop ({physicsTuning.nobleLoopSpeed})
                </label>
                <input
                  id="tune-loop"
                  type="range"
                  min={150}
                  max={360}
                  value={physicsTuning.nobleLoopSpeed}
                  onChange={(e) => onUpdatePhysicsTuning({ nobleLoopSpeed: Number(e.target.value) })}
                  className="accent-amber-400"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
