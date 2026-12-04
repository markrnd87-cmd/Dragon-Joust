/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon Joust — 3-Tab Sand + PixelFX Lair & Royal Court Command Dashboard
 *
 * Separated into 3 distinct tabs with live Falling-Sand & PixelFX visual stages:
 *   TAB 1: Lair Slots, Captured Monsters (with Live Sand+PixelFX Sprites), Stomach Tray & 2x Dragon Ferrying
 *   TAB 2: Dragon Breeding Den, Genetic Data & Mendelian/Catalyst Probabilities, Live Sprites & Crypt Necromancy
 *   TAB 3: Royal Captives, Faction Dynasty & 1:1 Bonding, Left & Right-Hand Weapon Crafting & Lair Inventory
 */

import React, { useMemo, useState } from 'react';
import {
  ARMOUR_CATALOG,
  BODY_CATALOG,
  COLOR_CATALOG,
  FACTION_TEMPLATES,
  GEM_CATALOG,
  HEAD_CATALOG,
  HELMET_CATALOG,
  INGREDIENT_CATALOG,
  LAIR_ARCHETYPE_CATALOG,
  LEFT_HAND_CATALOG,
  MATERIAL_CATALOG,
  MONSTER_CATALOG,
  PROPULSION_CATALOG,
  WEAPON_CATALOG,
} from '../game/catalogs';
import {
  DRAGON_COLOR_PIXELFX,
  ENVIRONMENT_PIXELFX,
  getDragonBreathPixelFxId,
  LAIR_PIXELFX,
  LEFT_HAND_PIXELFX,
  WEAPON_PIXELFX,
} from '../game/pixelfxMaps';
import {
  calculateCastleWeeklyTax,
  calculateDragonMass,
  calculateDragonMaxHp,
  calculateDragonScale,
  calculateHexDistance,
  calculateReturnHexRange,
  calculateSettlementHoardThreat,
  calculateStomachCapacity,
  calculateStomachCargoWeight,
  validateBreedingAttempt,
} from '../game/rules';
import {
  ArmourSlotId,
  CargoItem,
  CrownArtifact,
  DragonEntity,
  FactionState,
  GemElement,
  GemSlotId,
  HelmetSlotId,
  IngredientSlotId,
  IntactRemains,
  LairOrCastle,
  LeftHandFormId,
  MaterialSlotId,
  RoyalPerson,
  WeaponSlotId,
} from '../game/types';
import { PixelFxStage } from './PixelFxStage';
import {
  computeBreedingGeneticsOdds,
  SandDragonSpriteStage,
  SandEggSpriteStage,
  SandMonsterSpriteStage,
  SandResourceSpriteStage,
  SandRoyalPortraitStage,
} from './SandSpriteStage';

export type LairDashboardTabId =
  | 'TAB_GARRISON_MONSTERS_FERRY'
  | 'TAB_BREEDING_GENETICS'
  | 'TAB_DYNASTY_FORGE_INVENTORY';

interface LairDashboardProps {
  settlement: LairOrCastle;
  allSettlements: LairOrCastle[];
  factions: Record<string, FactionState>;
  crowns: CrownArtifact[];
  initialTab?: LairDashboardTabId;
  onClose: () => void;
  onSelectSettlement: (settlementId: string) => void;
  onReorderGarrisonSlot: (dragonId: string, direction: 'UP' | 'DOWN') => void;
  onAssignMonsterWaveSlot: (monsterId: string, waveSlot: 1 | 2 | 3 | 4) => void;
  onFerryRebaseDragon: (targetSettlement: LairOrCastle, dragonId: string) => void;
  onRegurgitateItem: (dragonId: string, cargoItem: CargoItem) => void;
  onDigestItem: (dragonId: string, cargoItem: CargoItem) => void;
  onFeedFromStores: (dragonId: string, foodType: 'SHEEP' | 'INGOT' | 'BONE' | GemSlotId) => void;
  onBreedDragons: (sireId: string, damId: string) => void;
  onReanimateIntactRemains: (remainsId: string) => void;
  onBreakDownIntactRemains: (remainsId: string) => void;
  onAssembleScratchSkeleton: (desiredLevel: number) => void;
  onBondRoyalToDragon: (royalId: string, dragonId: string, gemId: GemSlotId) => void;
  onWedRoyals: (royalAId: string, royalBId: string, isForcedHostageWedding: boolean) => void;
  onStripHostageRegalia: (hostageId: string) => void;
  onRansomHostage: (hostageId: string) => void;
  onForgeLeftHandRelic: (
    form: LeftHandFormId,
    element: GemElement,
    material: MaterialSlotId,
    recipientId?: string
  ) => void;
  onForgeRightHandWeapon: (
    weapon: WeaponSlotId,
    material: MaterialSlotId,
    armour?: ArmourSlotId,
    helmet?: HelmetSlotId,
    recipientId?: string
  ) => void;
}

export const LairDashboard: React.FC<LairDashboardProps> = ({
  settlement,
  allSettlements,
  factions,
  crowns,
  initialTab = 'TAB_GARRISON_MONSTERS_FERRY',
  onClose,
  onSelectSettlement,
  onReorderGarrisonSlot,
  onAssignMonsterWaveSlot,
  onFerryRebaseDragon,
  onRegurgitateItem,
  onDigestItem,
  onFeedFromStores,
  onBreedDragons,
  onReanimateIntactRemains,
  onBreakDownIntactRemains,
  onAssembleScratchSkeleton,
  onBondRoyalToDragon,
  onWedRoyals,
  onStripHostageRegalia,
  onRansomHostage,
  onForgeLeftHandRelic,
  onForgeRightHandWeapon,
}) => {
  const [activeTab, setActiveTab] = useState<LairDashboardTabId>(initialTab);

  const spec = LAIR_ARCHETYPE_CATALOG[settlement.archetypeId];
  const hoard = calculateSettlementHoardThreat(settlement, crowns);
  const weeklyTax = calculateCastleWeeklyTax(settlement, crowns);
  const playerFaction = factions.PLAYER;

  // Crown range bonuses
  const hasCrownOfWest = crowns.some(
    (c) =>
      c.id === 'crown-west' &&
      (c.location.type === 'WORN' || c.location.type === 'VAULT') &&
      c.location.factionId === 'PLAYER'
  );
  const hasCrownOfSouth = crowns.some(
    (c) =>
      c.id === 'crown-south' &&
      (c.location.type === 'WORN' || c.location.type === 'VAULT') &&
      c.location.factionId === 'PLAYER'
  );

  // Tab 1 State: Ferrying destination selection per dragon
  const ownedDestinationSettlements = useMemo(
    () =>
      allSettlements.filter(
        (s) => s.ownerFactionId === 'PLAYER' && s.id !== settlement.id
      ),
    [allSettlements, settlement.id]
  );
  const [ferryTargetByDragon, setFerryTargetByDragon] = useState<Record<string, string>>({});

  // Tab 2 State: Breeding & Necromancy
  const [sireId, setSireId] = useState<string>(settlement.garrisonDragons[0]?.id ?? '');
  const [damId, setDamId] = useState<string>(
    settlement.garrisonDragons[1]?.id ?? settlement.garrisonDragons[0]?.id ?? ''
  );
  const [scratchLevel, setScratchLevel] = useState<number>(3);
  const [catalystGemFeed, setCatalystGemFeed] = useState<GemSlotId>('GEM-01');

  // Tab 3 State: Dynasty Bonding, Right-Hand & Left-Hand Weapon Forge
  const [bondRoyalId, setBondRoyalId] = useState<string>(settlement.royalCourt[0]?.id ?? '');
  const [bondDragonId, setBondDragonId] = useState<string>(settlement.garrisonDragons[0]?.id ?? '');
  const [forgeRecipientId, setForgeRecipientId] = useState<string>('KNIGHT');
  const [forgeLeftForm, setForgeLeftForm] = useState<LeftHandFormId>(
    playerFaction?.knight.loadout.leftHandForm ?? 'LH-01'
  );
  const [forgeLeftElement, setForgeLeftElement] = useState<GemElement>(
    playerFaction?.knight.loadout.leftHandElement ?? 'Fire'
  );
  const [forgeLeftMaterial, setForgeLeftMaterial] = useState<MaterialSlotId>(
    playerFaction?.knight.loadout.leftHandMaterial ?? 'MAT-02'
  );
  const [forgeRightWeapon, setForgeRightWeapon] = useState<WeaponSlotId>(
    playerFaction?.knight.loadout.weapon ?? 'WP-01'
  );
  const [forgeRightMaterial, setForgeRightMaterial] = useState<MaterialSlotId>(
    playerFaction?.knight.loadout.weaponMaterial ?? 'MAT-02'
  );
  const [forgeArmour, setForgeArmour] = useState<ArmourSlotId>(
    playerFaction?.knight.loadout.armour ?? 'A-01'
  );
  const [forgeHelmet, setForgeHelmet] = useState<HelmetSlotId>(
    playerFaction?.knight.loadout.helmet ?? 'H-01'
  );
  const [forgeReplayKey, setForgeReplayKey] = useState<number>(0);

  const sire =
    settlement.garrisonDragons.find((d) => d.id === sireId) ??
    settlement.garrisonDragons[0];
  const dam =
    settlement.garrisonDragons.find((d) => d.id === damId) ??
    settlement.garrisonDragons[1] ??
    settlement.garrisonDragons[0];

  const breedValidation =
    sire && dam
      ? validateBreedingAttempt(settlement, sire, dam)
      : { valid: false, reason: 'Select two stationed dragons.' };

  const geneticsReport = useMemo(() => {
    if (!sire || !dam) return null;
    return computeBreedingGeneticsOdds(
      sire,
      dam,
      settlement.archetypeId,
      settlement.cardinalRealm,
      spec.incubationBonus
    );
  }, [dam, settlement.archetypeId, settlement.cardinalRealm, sire, spec.incubationBonus]);

  // Predicted synthetic offspring dragon entity for live Sand + PixelFX preview
  const predictedOffspringPreview: DragonEntity | null = useMemo(() => {
    if (!sire || !dam || !geneticsReport) return null;
    const topBody = (geneticsReport.bodyOdds[0]?.id ?? sire.body) as DragonEntity['body'];
    const topColor = (geneticsReport.colorOdds[0]?.id ?? sire.color) as DragonEntity['color'];
    const topHead = (geneticsReport.headOdds[0]?.id ?? sire.head) as DragonEntity['head'];
    const topProp = (geneticsReport.propulsionOdds[0]?.id ??
      sire.propulsion) as DragonEntity['propulsion'];
    const maxHp = calculateDragonMaxHp(topBody, 1);

    return {
      id: 'preview-offspring',
      name: `Predicted ${COLOR_CATALOG[topColor].name} ${BODY_CATALOG[topBody].name}`,
      factionId: 'PLAYER',
      level: 1,
      xp: 0,
      hp: maxHp,
      maxHp,
      body: topBody,
      color: topColor,
      secondaryColor: topColor === 'Y-M04' ? dam.color : undefined,
      head: topHead,
      propulsion: topProp,
      dormantColor: dam.color,
      dormantPropulsion: dam.propulsion,
      stomachCargo: [],
      bondedRoyalId: null,
      breedingCooldownDays: 0,
      catalystGemDigested: null,
      catalystIngotDigested: false,
      hasFlownThisTurn: false,
    };
  }, [dam, geneticsReport, sire]);

  // Active Rider Loadout for the selected Forge Recipient
  const activeRecipientLoadout = useMemo(() => {
    if (forgeRecipientId !== 'KNIGHT') {
      const royal = settlement.royalCourt.find((r) => r.id === forgeRecipientId);
      if (royal) return royal.loadout;
    }
    return playerFaction.knight.loadout;
  }, [forgeRecipientId, playerFaction.knight.loadout, settlement.royalCourt]);

  const getMaterialStock = (mat: MaterialSlotId): { count: number; label: string; needed: number } => {
    const needed = MATERIAL_CATALOG[mat].ingotCost;
    if (mat === 'MAT-01') {
      return { count: settlement.treasury.bronzeIngots, label: 'Bronze Ingots', needed };
    }
    if (mat === 'MAT-02') {
      return { count: settlement.treasury.silverIngots, label: 'Silver Ingots', needed };
    }
    if (mat === 'MAT-03') {
      return { count: settlement.treasury.goldIngots, label: 'Gold Ingots', needed };
    }
    return { count: settlement.treasury.bulkDragonBone, label: 'Bulk Dragon Bone', needed };
  };

  return (
    <div className="fixed inset-0 z-30 flex flex-col w-screen h-screen bg-slate-950 text-slate-100 overflow-hidden select-none">
      {/* Top Sand + PixelFX Airbase Command Header */}
      <header className="relative flex items-center justify-between px-6 py-3.5 bg-slate-900 border-b border-amber-500/30">
        <div className="flex items-center gap-4">
          {/* Live Lair Archetype + Biome Weather PixelFX Emblem Stage */}
          <div className="relative w-28 h-16 rounded-md border border-amber-500/50 bg-slate-950 overflow-hidden shrink-0 shadow-inner">
            <PixelFxStage
              effectId={LAIR_PIXELFX[settlement.archetypeId]}
              secondaryEffectId={ENVIRONMENT_PIXELFX[settlement.environmentId].weatherFxId}
              pixelWidth={140}
              pixelHeight={80}
            />
            <span className="absolute bottom-0.5 right-1 px-1 py-0.2 text-[9px] font-mono text-amber-300 bg-slate-950/85 rounded">
              {LAIR_PIXELFX[settlement.archetypeId]}
            </span>
          </div>

          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold tracking-widest text-amber-400 uppercase">
                {spec.name} · Hex ({settlement.hexQ}, {settlement.hexR}) · {settlement.cardinalRealm} Realm
              </span>
              <span className="px-2 py-0.5 text-[10px] font-mono text-emerald-300 bg-emerald-950/70 border border-emerald-500/40 rounded">
                SAND+PIXELFX ENGINE
              </span>
            </div>
            <h1 className="text-2xl font-bold text-slate-100 font-display">
              {settlement.name} — Lair &amp; Dynasty Command
            </h1>
            <div className="flex items-center gap-3 mt-1">
              <span className="text-xs text-slate-400">
                Switch Owned Airbase:
              </span>
              <div className="flex items-center gap-1.5">
                {allSettlements
                  .filter((s) => s.ownerFactionId === 'PLAYER')
                  .map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onSelectSettlement(s.id)}
                      className={`px-2.5 py-0.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
                        s.id === settlement.id
                          ? 'bg-amber-400 text-slate-950 font-bold'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {s.name} ({s.garrisonDragons.length}/
                      {LAIR_ARCHETYPE_CATALOG[s.archetypeId].maxDragons})
                    </button>
                  ))}
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-5">
          <div className="text-right space-y-0.5">
            <span className="text-xs text-slate-300 block">
              Hoard Threat:{' '}
              <strong className="text-amber-300 font-mono">
                {hoard.score} ({hoard.tier})
              </strong>
            </span>
            {spec.isCastle ? (
              <span className="text-xs text-emerald-400 block">
                Two-Key Castle Tax: <strong className="font-mono">+{weeklyTax} Silver/wk</strong>
              </span>
            ) : (
              <span className="text-xs text-sky-300 block">
                Incubation Bonus: <strong className="font-mono">-{spec.incubationBonus} Turn(s)</strong>
              </span>
            )}
            <span className="text-[11px] font-mono text-slate-400 block">
              Silver: <strong className="text-slate-200">{settlement.treasury.silverCoins}</strong> ·
              Gold: <strong className="text-amber-300">{settlement.treasury.goldCoins}</strong> ·
              Sheep: <strong className="text-emerald-300">{settlement.sheepCount}/{spec.maxSheep}</strong>
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 text-xs font-bold text-slate-950 uppercase bg-amber-400 rounded hover:bg-amber-300 cursor-pointer whitespace-nowrap shadow"
          >
            Return to World Map
          </button>
        </div>
      </header>

      {/* 3-Tab Sand + PixelFX Navigation Bar */}
      <nav
        aria-label="Lair Manager Tabs"
        className="grid grid-cols-3 gap-3 px-6 py-3 bg-slate-900/80 border-b border-slate-800"
      >
        <button
          type="button"
          data-testid="lair-tab-1"
          onClick={() => setActiveTab('TAB_GARRISON_MONSTERS_FERRY')}
          className={`flex items-center justify-between p-2.5 rounded-md border text-left transition-all cursor-pointer ${
            activeTab === 'TAB_GARRISON_MONSTERS_FERRY'
              ? 'bg-slate-800/95 border-amber-400 shadow-lg'
              : 'bg-slate-950/90 border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="min-w-0 pr-2">
            <span className="text-[10px] font-mono tracking-wider text-amber-400 uppercase block">
              TAB 1 · GARRISON, WINGMEN &amp; AIRLIFT
            </span>
            <span className="text-sm font-bold text-slate-100 block truncate">
              1. Lair Slots, Captured Monsters &amp; Dragon Ferrying
            </span>
            <span className="text-[11px] text-slate-400 block">
              {settlement.garrisonDragons.length}/{spec.maxDragons} Dragons ·{' '}
              {settlement.monsterDefenders.length}/{spec.maxMonsters} Wingmen · 2x Ferry Rebase
            </span>
          </div>
          <div className="w-16 h-11 rounded border border-slate-700 bg-slate-950 overflow-hidden shrink-0">
            <PixelFxStage
              effectId="spawn/portal-open"
              pixelWidth={80}
              pixelHeight={54}
            />
          </div>
        </button>

        <button
          type="button"
          data-testid="lair-tab-2"
          onClick={() => setActiveTab('TAB_BREEDING_GENETICS')}
          className={`flex items-center justify-between p-2.5 rounded-md border text-left transition-all cursor-pointer ${
            activeTab === 'TAB_BREEDING_GENETICS'
              ? 'bg-slate-800/95 border-amber-400 shadow-lg'
              : 'bg-slate-950/90 border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="min-w-0 pr-2">
            <span className="text-[10px] font-mono tracking-wider text-emerald-400 uppercase block">
              TAB 2 · GENETICS, HATCHERY &amp; OSSUARY
            </span>
            <span className="text-sm font-bold text-slate-100 block truncate">
              2. Dragon Breeding, Genetic Data &amp; Sprites
            </span>
            <span className="text-[11px] text-slate-400 block">
              {settlement.hatcheryEggs.length}/{spec.maxEggs} Eggs · 4-Axis Gene Matrix ·{' '}
              {settlement.cryptRemains.length} Crypt Remains
            </span>
          </div>
          <div className="w-16 h-11 rounded border border-slate-700 bg-slate-950 overflow-hidden shrink-0">
            <PixelFxStage
              effectId="spawn/egg-hatch"
              palette={sire ? DRAGON_COLOR_PIXELFX[sire.color].palette : undefined}
              pixelWidth={80}
              pixelHeight={54}
            />
          </div>
        </button>

        <button
          type="button"
          data-testid="lair-tab-3"
          onClick={() => setActiveTab('TAB_DYNASTY_FORGE_INVENTORY')}
          className={`flex items-center justify-between p-2.5 rounded-md border text-left transition-all cursor-pointer ${
            activeTab === 'TAB_DYNASTY_FORGE_INVENTORY'
              ? 'bg-slate-800/95 border-amber-400 shadow-lg'
              : 'bg-slate-950/90 border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="min-w-0 pr-2">
            <span className="text-[10px] font-mono tracking-wider text-sky-400 uppercase block">
              TAB 3 · COURT, ARMORY &amp; HOARD
            </span>
            <span className="text-sm font-bold text-slate-100 block truncate">
              3. Captives, Dynasty, Weapon Crafting &amp; Inventory
            </span>
            <span className="text-[11px] text-slate-400 block">
              {settlement.hostages.length} Captives · {settlement.royalCourt.length} Royals · L/R Forge &amp; Vault
            </span>
          </div>
          <div className="w-16 h-11 rounded border border-slate-700 bg-slate-950 overflow-hidden shrink-0">
            <PixelFxStage
              effectId={WEAPON_PIXELFX[forgeRightWeapon]}
              pixelWidth={80}
              pixelHeight={54}
            />
          </div>
        </button>
      </nav>

      {/* =====================================================================
          TAB 1: LAIR SLOTS, CAPTURED MONSTERS WITH SPRITES & DRAGON FERRYING
         ===================================================================== */}
      {activeTab === 'TAB_GARRISON_MONSTERS_FERRY' && (
        <div className="grid flex-1 grid-cols-12 gap-5 p-6 overflow-y-auto">
          {/* Left 7 Columns: 4-Slot Ordered Garrison Wave Slots + Live Sand+PixelFX Dragon Sprites + Ferry Controls */}
          <div className="col-span-7 space-y-4">
            <div className="p-4 bg-slate-900 border border-slate-800 rounded-md space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold tracking-wider text-amber-400 uppercase">
                    Ordered Lair Garrison Slots (Waves 1–{spec.maxDragons} · Invariant P4)
                  </h2>
                  <p className="text-xs text-slate-400">
                    Each mount renders its live Falling-Sand &amp; PixelFX breath sprite. Reorder defense waves, digest/regurgitate stomach spoils, or execute a 2x One-Way Ferry Rebase.
                  </p>
                </div>
                <span className="px-2.5 py-1 text-xs font-mono font-bold text-amber-300 bg-slate-950 border border-amber-500/30 rounded">
                  {settlement.garrisonDragons.length}/{spec.maxDragons} Occupied
                </span>
              </div>

              <div className="space-y-3">
                {Array.from({ length: spec.maxDragons }).map((_, slotIdx) => {
                  const dragon = settlement.garrisonDragons[slotIdx];
                  if (!dragon) {
                    return (
                      <div
                        key={`empty-slot-${slotIdx}`}
                        className="p-4 bg-slate-950/60 border border-dashed border-slate-800 rounded-md flex items-center justify-between"
                      >
                        <div>
                          <span className="text-xs font-bold text-slate-500 uppercase block">
                            Wave Slot {slotIdx + 1} — Open Berth
                          </span>
                          <span className="text-xs text-slate-400">
                            Ready to receive hatched offspring, reanimated skeletons, or 2x Ferry rebased dragons from other owned Lairs.
                          </span>
                        </div>
                        <div className="w-24 h-12 rounded border border-slate-800/80 bg-slate-950 overflow-hidden shrink-0">
                          <PixelFxStage
                            effectId="spawn/summon-circle"
                            pixelWidth={110}
                            pixelHeight={56}
                          />
                        </div>
                      </div>
                    );
                  }

                  const cap = calculateStomachCapacity(dragon);
                  const wt = calculateStomachCargoWeight(dragon.stomachCargo);
                  const bondedRoyal = settlement.royalCourt.find(
                    (r) => r.id === dragon.bondedRoyalId
                  );
                  const riderLoadout = bondedRoyal
                    ? bondedRoyal.loadout
                    : slotIdx === settlement.garrisonDragons.length - 1
                    ? playerFaction.knight.loadout
                    : null;
                  const returnRange = calculateReturnHexRange(
                    dragon,
                    riderLoadout,
                    hasCrownOfWest,
                    hasCrownOfSouth
                  );
                  const ferryRange = returnRange * 2;
                  const breathFxId = getDragonBreathPixelFxId(dragon.head, dragon.color);

                  const selectedTargetId =
                    ferryTargetByDragon[dragon.id] ??
                    ownedDestinationSettlements[0]?.id ??
                    '';
                  const targetSet = ownedDestinationSettlements.find(
                    (s) => s.id === selectedTargetId
                  );
                  const targetDist = targetSet
                    ? calculateHexDistance(
                        settlement.hexQ,
                        settlement.hexR,
                        targetSet.hexQ,
                        targetSet.hexR
                      )
                    : 0;
                  const targetMaxCap = targetSet
                    ? LAIR_ARCHETYPE_CATALOG[targetSet.archetypeId].maxDragons
                    : 0;
                  const targetHasRoom = targetSet
                    ? targetSet.garrisonDragons.length < targetMaxCap
                    : false;
                  const canFerry =
                    Boolean(targetSet) &&
                    targetDist <= ferryRange &&
                    targetHasRoom &&
                    !dragon.hasFlownThisTurn;

                  return (
                    <div
                      key={dragon.id}
                      className="p-3.5 bg-slate-950 border border-slate-800 rounded-md space-y-3"
                    >
                      <div className="flex items-start gap-4">
                        {/* Live Sand + PixelFX Dragon & Rider Stage */}
                        <div className="relative w-44 h-26 rounded border border-amber-500/40 bg-slate-900 overflow-hidden shrink-0">
                          <SandDragonSpriteStage
                            dragon={dragon}
                            loadout={riderLoadout}
                            width={176}
                            height={104}
                            showBreathFx={true}
                          />
                          <span className="absolute top-1 left-1 px-1.5 py-0.5 text-[10px] font-bold text-slate-950 bg-amber-400 rounded">
                            WAVE {slotIdx + 1}
                          </span>
                          <span className="absolute bottom-1 left-1 px-1.5 py-0.5 text-[9px] font-mono text-orange-300 bg-slate-950/85 rounded">
                            {breathFxId}
                          </span>
                        </div>

                        {/* Dragon Genetics, Stats & Wave Reorder Controls */}
                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <h3 className="text-base font-bold text-slate-100">
                                  {dragon.name} (Lv.{dragon.level})
                                </h3>
                                {dragon.hasFlownThisTurn && (
                                  <span className="px-2 py-0.5 text-[10px] font-mono text-amber-300 bg-amber-950/70 border border-amber-500/40 rounded">
                                    Flew Today
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-400">
                                {COLOR_CATALOG[dragon.color].name}{' '}
                                {BODY_CATALOG[dragon.body].name} ·{' '}
                                {HEAD_CATALOG[dragon.head].name} (
                                {HEAD_CATALOG[dragon.head].breathShape}) ·{' '}
                                {PROPULSION_CATALOG[dragon.propulsion].name}
                              </p>
                              <p className="text-[11px] text-sky-300 font-mono mt-0.5">
                                Rider:{' '}
                                {bondedRoyal
                                  ? `${bondedRoyal.name} (1:1 Bonded Royal)`
                                  : slotIdx === settlement.garrisonDragons.length - 1
                                  ? `${playerFaction.knight.name} (Dragon Knight — Final Wave P4)`
                                  : 'Feral Wingman Mount'}
                              </p>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={slotIdx === 0}
                                onClick={() => onReorderGarrisonSlot(dragon.id, 'UP')}
                                className="px-2.5 py-1 text-xs font-semibold bg-slate-800 border border-slate-700 rounded hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                              >
                                ↑ Wave Up
                              </button>
                              <button
                                type="button"
                                disabled={slotIdx === settlement.garrisonDragons.length - 1}
                                onClick={() => onReorderGarrisonSlot(dragon.id, 'DOWN')}
                                className="px-2.5 py-1 text-xs font-semibold bg-slate-800 border border-slate-700 rounded hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                              >
                                ↓ Wave Down
                              </button>
                            </div>
                          </div>

                          {/* Vitals & Active Lair Feeding */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-800/80 text-xs">
                            <div className="flex items-center gap-3 font-mono">
                              <span className="text-emerald-400">
                                HP {dragon.hp}/{dragon.maxHp}
                              </span>
                              <span className="text-amber-300">XP {dragon.xp}</span>
                              <span className="text-sky-300">
                                Sortie {returnRange}h / Ferry {ferryRange}h
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              {dragon.color === 'Y-M01' ? (
                                <button
                                  type="button"
                                  disabled={settlement.treasury.bulkDragonBone < 1}
                                  onClick={() => onFeedFromStores(dragon.id, 'BONE')}
                                  className="px-2.5 py-1 text-[11px] font-semibold text-purple-200 bg-slate-800 border border-purple-500/40 rounded hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                                >
                                  Feed Bulk Bone (+25 XP)
                                </button>
                              ) : dragon.color === 'Y-M03' ? (
                                <button
                                  type="button"
                                  disabled={settlement.treasury.bronzeIngots < 1}
                                  onClick={() => onFeedFromStores(dragon.id, 'INGOT')}
                                  className="px-2.5 py-1 text-[11px] font-semibold text-amber-200 bg-slate-800 border border-amber-500/40 rounded hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                                >
                                  Feed Ingot (+25 XP)
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={settlement.sheepCount < 1}
                                  onClick={() => onFeedFromStores(dragon.id, 'SHEEP')}
                                  className="px-2.5 py-1 text-[11px] font-semibold text-emerald-200 bg-slate-800 border border-emerald-500/40 rounded hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                                >
                                  Feed Live Sheep (+25 XP &amp; Heal)
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Integrated 2x One-Way Dragon Ferrying Control Bar (Section 6.2 & Invariant P8) */}
                      <div className="p-2.5 bg-slate-900/90 border border-sky-500/30 rounded flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sky-300 uppercase tracking-wider text-[11px]">
                            2x Ferry Airlift ({ferryRange} Hex Max):
                          </span>
                          {ownedDestinationSettlements.length === 0 ? (
                            <span className="text-slate-400">
                              Capture a second Lair or Mid-Sea Mini-Lair to ferry dragons across realms.
                            </span>
                          ) : (
                            <select
                              aria-label={`Ferry destination for ${dragon.name}`}
                              value={selectedTargetId}
                              onChange={(e) =>
                                setFerryTargetByDragon((prev) => ({
                                  ...prev,
                                  [dragon.id]: e.target.value,
                                }))
                              }
                              className="p-1.5 bg-slate-950 border border-slate-700 rounded text-xs text-slate-200"
                            >
                              {ownedDestinationSettlements.map((dest) => {
                                const d = calculateHexDistance(
                                  settlement.hexQ,
                                  settlement.hexR,
                                  dest.hexQ,
                                  dest.hexR
                                );
                                const destCap =
                                  LAIR_ARCHETYPE_CATALOG[dest.archetypeId].maxDragons;
                                return (
                                  <option key={dest.id} value={dest.id}>
                                    {dest.name} ({d} Hexes · {dest.garrisonDragons.length}/
                                    {destCap} Slots)
                                  </option>
                                );
                              })}
                            </select>
                          )}
                        </div>

                        {ownedDestinationSettlements.length > 0 && targetSet && (
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-[11px] font-mono ${
                                targetDist <= ferryRange
                                  ? 'text-emerald-400'
                                  : 'text-rose-400'
                              }`}
                            >
                              Dist {targetDist}h / {ferryRange}h
                            </span>
                            <button
                              type="button"
                              disabled={!canFerry}
                              onClick={() => onFerryRebaseDragon(targetSet, dragon.id)}
                              className="px-3 py-1 text-xs font-bold text-slate-950 bg-sky-400 rounded hover:bg-sky-300 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                            >
                              Ferry Dragon to {targetSet.name}
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Stomach Cargo Regurgitate vs. Digest Tray with Sand Sprite Previews */}
                      <div className="pt-1 space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-slate-400">
                          <span>Stomach Cargo Tray (Regurgitate to Lair or Digest for XP)</span>
                          <span className="font-mono text-amber-300">
                            {wt}/{cap} wt
                          </span>
                        </div>
                        {dragon.stomachCargo.length === 0 ? (
                          <div className="text-xs text-slate-500">
                            Stomach empty — 0wt load penalty for maximum Return Flight Sortie Range.
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-2">
                            {dragon.stomachCargo.map((item) => (
                              <div
                                key={item.id}
                                className="flex items-center justify-between gap-2 p-2 bg-slate-900 border border-slate-800 rounded text-xs"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <div className="w-11 h-9 rounded border border-slate-700 bg-slate-950 overflow-hidden shrink-0">
                                    <SandResourceSpriteStage
                                      item={item}
                                      width={52}
                                      height={42}
                                    />
                                  </div>
                                  <div className="min-w-0">
                                    <span className="font-semibold text-slate-100 block truncate">
                                      {item.name}
                                    </span>
                                    <span className="text-[10px] font-mono text-amber-300">
                                      {item.kind === 'DRAGON_EGG'
                                        ? `${item.weight} wt · ${item.rarity.toUpperCase()} EGG (${item.egg.turnsRemaining}d Hatch)`
                                        : `${item.weight} wt · ${item.kind}`}
                                    </span>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  {item.kind !== 'ROAST_LAMB' && (
                                    <button
                                      type="button"
                                      onClick={() => onRegurgitateItem(dragon.id, item)}
                                      className={`px-2 py-1 text-[11px] font-semibold rounded cursor-pointer ${
                                        item.kind === 'DRAGON_EGG'
                                          ? 'text-slate-950 bg-amber-400 hover:bg-amber-300 font-bold'
                                          : 'text-sky-300 bg-slate-800 hover:bg-slate-700'
                                      }`}
                                    >
                                      {item.kind === 'DRAGON_EGG' ? 'Incubate Egg' : 'Regurgitate'}
                                    </button>
                                  )}
                                  {(item.kind === 'SHEEP' ||
                                    item.kind === 'ROAST_LAMB' ||
                                    item.kind === 'ROYAL' ||
                                    item.kind === 'GEM' ||
                                    (item.kind === 'METAL' && dragon.color === 'Y-M03')) && (
                                    <button
                                      type="button"
                                      onClick={() => onDigestItem(dragon.id, item)}
                                      className="px-2 py-1 text-[11px] font-semibold text-amber-300 bg-slate-800 rounded hover:bg-slate-700 cursor-pointer"
                                    >
                                      {item.kind === 'ROAST_LAMB' ? 'Eat Meal' : 'Digest'}
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right 5 Columns: Captured Monster Wingmen with Live Sand+PixelFX Sprites + Quick Ferry Network Matrix */}
          <div className="col-span-5 space-y-4">
            <div className="p-4 bg-slate-900 border border-slate-800 rounded-md space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold tracking-wider text-amber-400 uppercase">
                    Captured Monster Wingmen Defense Slots (P13)
                  </h2>
                  <p className="text-xs text-slate-400">
                    Volumetric 3D PixelFX Monster Rigs with faction banner pennants &amp; elemental sand auras. Assign each defender to Gauntlet Waves W1–W4.
                  </p>
                </div>
                <span className="px-2.5 py-1 text-xs font-mono font-bold text-amber-300 bg-slate-950 border border-amber-500/30 rounded">
                  {settlement.monsterDefenders.length}/{spec.maxMonsters} Wingmen
                </span>
              </div>

              {settlement.monsterDefenders.length === 0 ? (
                <div className="p-4 bg-slate-950 border border-slate-800 rounded-md flex items-center justify-between gap-4">
                  <p className="text-xs text-slate-400">
                    Knock wild Monsters to 0 HP in the Joust Arena and press [S] or [E] (or hook them with WP-02 Chain Hook) while stunned to capture them, then Regurgitate them into your Lair.
                  </p>
                  <div className="w-24 h-14 rounded border border-slate-800 bg-slate-900 overflow-hidden shrink-0">
                    <PixelFxStage
                      effectId="status/stunned"
                      pixelWidth={110}
                      pixelHeight={64}
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {settlement.monsterDefenders.map((mon) => {
                    const monSpec = MONSTER_CATALOG[mon.typeId];
                    const pfx = DRAGON_COLOR_PIXELFX[mon.primaryColor];
                    return (
                      <div
                        key={mon.id}
                        className="p-3 bg-slate-950 border border-slate-800 rounded-md flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {/* Live Sand + PixelFX 3D Monster Sprite Stage */}
                          <div className="relative w-28 h-18 rounded border border-amber-500/30 bg-slate-900 overflow-hidden shrink-0">
                            <SandMonsterSpriteStage
                              monster={mon}
                              width={112}
                              height={72}
                            />
                            <span className="absolute bottom-0.5 right-1 px-1 text-[8px] font-mono text-sky-300 bg-slate-950/85 rounded">
                              {pfx.auraFxId}
                            </span>
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-bold text-slate-100 truncate">
                                {mon.name}
                              </span>
                              {mon.isBoss && (
                                <span className="px-1.5 py-0.5 text-[9px] font-bold text-slate-950 bg-amber-400 rounded">
                                  BOSS
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-slate-400 block">
                              {COLOR_CATALOG[mon.primaryColor].name} · Policy:{' '}
                              <strong className="text-slate-200">
                                {monSpec?.behaviorPolicy ?? 'Brawler'}
                              </strong>
                            </span>
                            <span className="text-[11px] font-mono text-emerald-400 block">
                              HP {mon.hp}/{mon.maxHp} · Weight {mon.weight}wt · Banner:{' '}
                              {FACTION_TEMPLATES[mon.bannerFactionId]?.name ?? mon.bannerFactionId}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span className="text-[10px] font-mono text-slate-400 uppercase">
                            Wave Slot
                          </span>
                          <div className="flex items-center gap-1">
                            {([1, 2, 3, 4] as const).map((slot) => (
                              <button
                                key={slot}
                                type="button"
                                onClick={() => onAssignMonsterWaveSlot(mon.id, slot)}
                                className={`px-2 py-1 text-xs font-mono rounded cursor-pointer ${
                                  mon.assignedWaveSlot === slot
                                    ? 'bg-amber-400 text-slate-950 font-bold'
                                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                                }`}
                              >
                                W{slot}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Realm Airbase Ferry Network Overview Card */}
            <div className="p-4 bg-slate-900 border border-sky-500/30 rounded-md space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold tracking-wider text-sky-400 uppercase">
                    Realm Airlift &amp; 2x Ferry Network (P8)
                  </h2>
                  <p className="text-xs text-slate-400">
                    One-way rebasing between owned Lairs, Mid-Sea Island Mini-Lairs, and Castles doubles flight range (`2x Return Range`).
                  </p>
                </div>
                <div className="w-20 h-12 rounded border border-slate-800 bg-slate-950 overflow-hidden shrink-0">
                  <PixelFxStage
                    effectId="water/whirlpool"
                    pixelWidth={100}
                    pixelHeight={58}
                  />
                </div>
              </div>

              <div className="space-y-1.5 text-xs">
                {allSettlements.map((s) => {
                  const dist = calculateHexDistance(
                    settlement.hexQ,
                    settlement.hexR,
                    s.hexQ,
                    s.hexR
                  );
                  const sSpec = LAIR_ARCHETYPE_CATALOG[s.archetypeId];
                  const isOwned = s.ownerFactionId === 'PLAYER';
                  return (
                    <div
                      key={s.id}
                      className={`p-2 rounded border flex items-center justify-between ${
                        s.id === settlement.id
                          ? 'bg-amber-400/10 border-amber-400/50'
                          : isOwned
                          ? 'bg-slate-950 border-sky-500/30'
                          : 'bg-slate-950/50 border-slate-800/80 opacity-75'
                      }`}
                    >
                      <div>
                        <span className="font-bold text-slate-100">{s.name}</span>{' '}
                        <span className="text-[11px] text-slate-400">
                          ({s.cardinalRealm} · Hex {s.hexQ},{s.hexR})
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-mono text-[11px]">
                        <span className="text-slate-300">
                          {s.garrisonDragons.length}/{sSpec.maxDragons} Dragons
                        </span>
                        <span
                          className={
                            s.id === settlement.id
                              ? 'text-amber-300'
                              : isOwned
                              ? 'text-sky-300'
                              : 'text-rose-400'
                          }
                        >
                          {s.id === settlement.id
                            ? 'ACTIVE'
                            : `${dist}h (${isOwned ? 'OWNED' : 'RIVAL'})`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2: DRAGON BREEDING WITH GENETIC DATA, LIVE SPRITES & OSSUARY
         ===================================================================== */}
      {activeTab === 'TAB_BREEDING_GENETICS' && (
        <div className="grid flex-1 grid-cols-12 gap-5 p-6 overflow-y-auto">
          {/* Left 8 Columns: Sire vs Dam Live Sprite Pair, 4-Axis Genetic Comparison Table & Mendelian/Mutation Odds */}
          <div className="col-span-8 space-y-4">
            <div className="p-4 bg-slate-900 border border-slate-800 rounded-md space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold tracking-wider text-amber-400 uppercase">
                    4-Axis Dragon Breeding Den &amp; Genetic Inheritance Analyzer (P5 / P6)
                  </h2>
                  <p className="text-xs text-slate-400">
                    Compare Sire and Dam active &amp; dormant alleles, feed pre-breeding Gem/Ingot catalysts, and inspect live Sand+PixelFX parent &amp; predicted offspring sprites.
                  </p>
                </div>
                <span className="px-2.5 py-1 text-xs font-mono text-emerald-300 bg-slate-950 border border-emerald-500/30 rounded">
                  Hatchery Eggs: {settlement.hatcheryEggs.length}/{spec.maxEggs}
                </span>
              </div>

              {!spec.allowsBreeding && (
                <div className="p-3 text-xs text-amber-200 bg-slate-950 border border-amber-500/40 rounded">
                  Strict Facility Split (Invariant P5): Royal, Noble, and Planar Castles (and Mid-Sea Mini-Lairs) contain NO Dragon Breeding Den or Hatchery. Use Tab 1 to 2x Ferry your Sire &amp; Dam to a Natural Mainland Lair or Cardinal Noble Breeding Lair to splice genetics!
                </div>
              )}

              {/* Sire x Predicted Offspring x Dam Live Sand+PixelFX Showcase */}
              <div className="grid grid-cols-3 gap-3">
                {/* Sire Card */}
                <div className="p-3 bg-slate-950 border border-slate-800 rounded-md space-y-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="sire-select"
                      className="text-xs font-bold text-amber-300 uppercase"
                    >
                      Sire (Parent A)
                    </label>
                    {sire && (
                      <span className="text-[10px] font-mono text-slate-400">
                        Lv.{sire.level} · Scale {calculateDragonScale(sire.level)}x
                      </span>
                    )}
                  </div>
                  <select
                    id="sire-select"
                    value={sire?.id ?? ''}
                    onChange={(e) => setSireId(e.target.value)}
                    className="w-full p-1.5 text-xs bg-slate-900 border border-slate-700 rounded"
                  >
                    {settlement.garrisonDragons.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({COLOR_CATALOG[d.color].name} {BODY_CATALOG[d.body].name})
                      </option>
                    ))}
                  </select>

                  {sire ? (
                    <>
                      <div className="w-full h-28 rounded border border-amber-500/30 bg-slate-900 overflow-hidden">
                        <SandDragonSpriteStage
                          dragon={sire}
                          width={200}
                          height={112}
                          facing={1}
                        />
                      </div>
                      <div className="space-y-1 text-[11px]">
                        <div className="flex justify-between">
                          <span className="text-slate-400">Fertility Status:</span>
                          <span
                            className={
                              COLOR_CATALOG[sire.color].isSterile
                                ? 'text-rose-400 font-bold'
                                : sire.breedingCooldownDays > 0
                                ? 'text-amber-300'
                                : 'text-emerald-400 font-bold'
                            }
                          >
                            {COLOR_CATALOG[sire.color].isSterile
                              ? 'Sterile (P6)'
                              : sire.breedingCooldownDays > 0
                              ? `Cooldown (${sire.breedingCooldownDays}d)`
                              : 'Fertile & Ready'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Catalysts Digested:</span>
                          <span className="font-mono text-sky-300">
                            {sire.catalystGemDigested
                              ? GEM_CATALOG[sire.catalystGemDigested].name
                              : 'No Gem'}{' '}
                            · {sire.catalystIngotDigested ? 'Ingot ✓' : 'No Ingot'}
                          </span>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="h-28 flex items-center justify-center text-xs text-slate-500">
                      No Sire Stationed
                    </div>
                  )}
                </div>

                {/* Center: Predicted Offspring Live Sand+PixelFX Splice Preview */}
                <div className="p-3 bg-slate-950 border border-amber-500/40 rounded-md space-y-2 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-emerald-400 uppercase">
                        Predicted Offspring Phenotype
                      </span>
                      <span className="text-[10px] font-mono text-amber-300">
                        {geneticsReport ? `${geneticsReport.incubationTurns}d Incubation` : ''}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 truncate mt-0.5">
                      {predictedOffspringPreview?.name ?? 'Select Sire & Dam'}
                    </p>
                  </div>

                  {predictedOffspringPreview ? (
                    <div className="relative w-full h-28 rounded border border-emerald-500/40 bg-slate-900 overflow-hidden">
                      <SandDragonSpriteStage
                        dragon={predictedOffspringPreview}
                        width={200}
                        height={112}
                        facing={1}
                      />
                      <span className="absolute bottom-1 right-1 px-1.5 py-0.5 text-[9px] font-mono text-emerald-300 bg-slate-950/85 rounded">
                        Lv.1 Hatchling (0.65x)
                      </span>
                    </div>
                  ) : (
                    <div className="h-28 flex items-center justify-center text-xs text-slate-500">
                      Awaiting Parent Pair
                    </div>
                  )}

                  <div className="space-y-1.5">
                    {!breedValidation.valid && (
                      <div className="text-[11px] text-rose-400 leading-tight">
                        {breedValidation.reason}
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={!breedValidation.valid}
                      onClick={() => onBreedDragons(sire?.id ?? '', dam?.id ?? '')}
                      className="w-full py-2 text-xs font-bold text-slate-950 uppercase bg-amber-400 rounded hover:bg-amber-300 disabled:opacity-40 cursor-pointer"
                    >
                      Splice Genetics &amp; Lay Egg (30 Silver)
                    </button>
                  </div>
                </div>

                {/* Dam Card */}
                <div className="p-3 bg-slate-950 border border-slate-800 rounded-md space-y-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="dam-select"
                      className="text-xs font-bold text-sky-300 uppercase"
                    >
                      Dam (Parent B)
                    </label>
                    {dam && (
                      <span className="text-[10px] font-mono text-slate-400">
                        Lv.{dam.level} · Scale {calculateDragonScale(dam.level)}x
                      </span>
                    )}
                  </div>
                  <select
                    id="dam-select"
                    value={dam?.id ?? ''}
                    onChange={(e) => setDamId(e.target.value)}
                    className="w-full p-1.5 text-xs bg-slate-900 border border-slate-700 rounded"
                  >
                    {settlement.garrisonDragons.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({COLOR_CATALOG[d.color].name} {BODY_CATALOG[d.body].name})
                      </option>
                    ))}
                  </select>

                  {dam ? (
                    <>
                      <div className="w-full h-28 rounded border border-sky-500/30 bg-slate-900 overflow-hidden">
                        <SandDragonSpriteStage
                          dragon={dam}
                          width={200}
                          height={112}
                          facing={-1}
                        />
                      </div>
                      <div className="space-y-1 text-[11px]">
                        <div className="flex justify-between">
                          <span className="text-slate-400">Fertility Status:</span>
                          <span
                            className={
                              COLOR_CATALOG[dam.color].isSterile
                                ? 'text-rose-400 font-bold'
                                : dam.breedingCooldownDays > 0
                                ? 'text-amber-300'
                                : 'text-emerald-400 font-bold'
                            }
                          >
                            {COLOR_CATALOG[dam.color].isSterile
                              ? 'Sterile (P6)'
                              : dam.breedingCooldownDays > 0
                              ? `Cooldown (${dam.breedingCooldownDays}d)`
                              : 'Fertile & Ready'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Catalysts Digested:</span>
                          <span className="font-mono text-sky-300">
                            {dam.catalystGemDigested
                              ? GEM_CATALOG[dam.catalystGemDigested].name
                              : 'No Gem'}{' '}
                            · {dam.catalystIngotDigested ? 'Ingot ✓' : 'No Ingot'}
                          </span>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="h-28 flex items-center justify-center text-xs text-slate-500">
                      No Dam Stationed
                    </div>
                  )}
                </div>
              </div>

              {/* Pre-Breeding Catalyst Feeder Bar (Feed Magic Gem or Bronze Ingot from Lair Stores to bias Offspring Color!) */}
              {sire && dam && (
                <div className="p-3 bg-slate-950 border border-slate-800 rounded-md flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="font-bold text-amber-300 uppercase block">
                      Pre-Breeding Mutation Catalyst Feeder (Section 9.2)
                    </span>
                    <span className="text-slate-400">
                      Digesting a Magic Gem biases offspring color by 40%. Both parents digesting Bronze Ingots unlocks Metal Dragon (Y-M03, 30–50%).
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Select Catalyst Gem to Feed"
                      value={catalystGemFeed}
                      onChange={(e) => setCatalystGemFeed(e.target.value as GemSlotId)}
                      className="p-1.5 bg-slate-900 border border-slate-700 rounded text-xs"
                    >
                      {Object.values(GEM_CATALOG).map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name} (Stock: {settlement.treasury.gems[g.id]}) →{' '}
                          {COLOR_CATALOG[g.colorLink].name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={settlement.treasury.gems[catalystGemFeed] < 1}
                      onClick={() => onFeedFromStores(sire.id, catalystGemFeed)}
                      className="px-2.5 py-1.5 font-semibold text-amber-200 bg-slate-800 border border-amber-500/40 rounded hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      Feed Gem to Sire
                    </button>
                    <button
                      type="button"
                      disabled={settlement.treasury.bronzeIngots < 1}
                      onClick={() => onFeedFromStores(sire.id, 'INGOT')}
                      className="px-2.5 py-1.5 font-semibold text-slate-200 bg-slate-800 border border-slate-700 rounded hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      Feed Ingot to Sire ({settlement.treasury.bronzeIngots})
                    </button>
                    <button
                      type="button"
                      disabled={settlement.treasury.bronzeIngots < 1}
                      onClick={() => onFeedFromStores(dam.id, 'INGOT')}
                      className="px-2.5 py-1.5 font-semibold text-slate-200 bg-slate-800 border border-slate-700 rounded hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      Feed Ingot to Dam ({settlement.treasury.bronzeIngots})
                    </button>
                  </div>
                </div>
              )}

              {/* Full 4-Axis Genetic Comparison & Mendelian Probability Matrix */}
              {sire && dam && geneticsReport && (
                <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-md space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold tracking-wider text-emerald-400 uppercase">
                      4-Axis Genetic Locus Breakdown (Active &amp; Dormant Alleles + Splice Probabilities)
                    </h3>
                    <span className="text-[11px] font-mono text-slate-400">
                      Dormant Awakening Chance: {geneticsReport.mutationCatalysts.dormantAwakenPct}% ·
                      Tiger Hybrid: {geneticsReport.mutationCatalysts.tigerStripePct}% ·
                      Star Void: {geneticsReport.mutationCatalysts.starVoidPct}% ·
                      Metal: {geneticsReport.mutationCatalysts.metalDragonPct}%
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-3 text-xs">
                    {/* Axis X: Body Chassis */}
                    <div className="p-2.5 bg-slate-900 border border-slate-800 rounded space-y-1.5">
                      <span className="text-[11px] font-bold text-amber-300 uppercase block">
                        Axis X · Body Chassis
                      </span>
                      <div className="text-[11px] text-slate-300">
                        <div>
                          Sire: <strong>{BODY_CATALOG[sire.body].name}</strong> ({sire.body})
                        </div>
                        <div>
                          Dam: <strong>{BODY_CATALOG[dam.body].name}</strong> ({dam.body})
                        </div>
                      </div>
                      <div className="pt-1 border-t border-slate-800 space-y-1">
                        {geneticsReport.bodyOdds.map((o) => (
                          <div key={o.id} className="flex items-center justify-between font-mono text-[11px]">
                            <span className="text-slate-200 truncate">{o.label}</span>
                            <span className="text-emerald-400 font-bold">{o.pct}%</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Axis Y: Color / Element / Mutation */}
                    <div className="p-2.5 bg-slate-900 border border-slate-800 rounded space-y-1.5">
                      <span className="text-[11px] font-bold text-amber-300 uppercase block">
                        Axis Y · Color &amp; Dormant Gene
                      </span>
                      <div className="text-[11px] text-slate-300">
                        <div>
                          Sire: <strong>{COLOR_CATALOG[sire.color].name}</strong> (Dormant:{' '}
                          {COLOR_CATALOG[sire.dormantColor].name})
                        </div>
                        <div>
                          Dam: <strong>{COLOR_CATALOG[dam.color].name}</strong> (Dormant:{' '}
                          {COLOR_CATALOG[dam.dormantColor].name})
                        </div>
                      </div>
                      <div className="pt-1 border-t border-slate-800 space-y-1">
                        {geneticsReport.colorOdds.map((o) => (
                          <div key={o.id} className="flex items-center justify-between font-mono text-[11px]">
                            <span className="text-slate-200 truncate">{o.label}</span>
                            <span className="text-emerald-400 font-bold">{o.pct}%</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Axis Z: Head & Breath Weapon Shape */}
                    <div className="p-2.5 bg-slate-900 border border-slate-800 rounded space-y-1.5">
                      <span className="text-[11px] font-bold text-amber-300 uppercase block">
                        Axis Z · Head &amp; Breath Shape
                      </span>
                      <div className="text-[11px] text-slate-300">
                        <div>
                          Sire: <strong>{HEAD_CATALOG[sire.head].name}</strong> (
                          {HEAD_CATALOG[sire.head].breathShape})
                        </div>
                        <div>
                          Dam: <strong>{HEAD_CATALOG[dam.head].name}</strong> (
                          {HEAD_CATALOG[dam.head].breathShape})
                        </div>
                      </div>
                      <div className="pt-1 border-t border-slate-800 space-y-1">
                        {geneticsReport.headOdds.map((o) => (
                          <div key={o.id} className="flex items-center justify-between font-mono text-[11px]">
                            <span className="text-slate-200">
                              {o.id} ({HEAD_CATALOG[o.id as DragonEntity['head']].breathShape})
                            </span>
                            <span className="text-emerald-400 font-bold">{o.pct}%</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Axis W: Propulsion & Dormant Wake */}
                    <div className="p-2.5 bg-slate-900 border border-slate-800 rounded space-y-1.5">
                      <span className="text-[11px] font-bold text-amber-300 uppercase block">
                        Axis W · Propulsion &amp; Dormant
                      </span>
                      <div className="text-[11px] text-slate-300">
                        <div>
                          Sire: <strong>{PROPULSION_CATALOG[sire.propulsion].name}</strong> (Dormant:{' '}
                          {PROPULSION_CATALOG[sire.dormantPropulsion].name})
                        </div>
                        <div>
                          Dam: <strong>{PROPULSION_CATALOG[dam.propulsion].name}</strong> (Dormant:{' '}
                          {PROPULSION_CATALOG[dam.dormantPropulsion].name})
                        </div>
                      </div>
                      <div className="pt-1 border-t border-slate-800 space-y-1">
                        {geneticsReport.propulsionOdds.map((o) => (
                          <div key={o.id} className="flex items-center justify-between font-mono text-[11px]">
                            <span className="text-slate-200 truncate">
                              {o.id} ({PROPULSION_CATALOG[o.id as DragonEntity['propulsion']].name})
                            </span>
                            <span className="text-emerald-400 font-bold">{o.pct}%</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right 4 Columns: Incubating Eggs with Live Sand+PixelFX Egg Sprites + Crypt Remains & Necromancy */}
          <div className="col-span-4 space-y-4">
            {/* Hatchery Incubating Eggs */}
            <div className="p-4 bg-slate-900 border border-slate-800 rounded-md space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold tracking-wider text-amber-400 uppercase">
                    Hatchery Nest &amp; Egg Sprites
                  </h2>
                  <span className="text-xs text-slate-400">
                    Each egg renders its elemental shell &amp; PixelFX `spawn/egg-hatch` aura.
                  </span>
                </div>
                <span className="text-xs font-mono text-amber-300">
                  {settlement.hatcheryEggs.length}/{spec.maxEggs} Nests
                </span>
              </div>

              {settlement.hatcheryEggs.length === 0 ? (
                <div className="p-3 bg-slate-950 border border-slate-800 rounded text-xs text-slate-400">
                  No eggs currently incubating. Splice a fertile Sire &amp; Dam pair to lay an egg.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {settlement.hatcheryEggs.map((egg) => (
                    <div
                      key={egg.id}
                      className="p-3 bg-slate-950 border border-amber-500/30 rounded-md flex items-center gap-3"
                    >
                      <div className="w-24 h-18 rounded border border-slate-800 bg-slate-900 overflow-hidden shrink-0">
                        <SandEggSpriteStage
                          color={egg.offspringTemplate.color}
                          secondaryColor={egg.offspringTemplate.secondaryColor}
                          turnsRemaining={egg.turnsRemaining}
                          width={96}
                          height={72}
                        />
                      </div>
                      <div className="flex-1 min-w-0 text-xs space-y-0.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-amber-200 truncate">
                            {egg.offspringTemplate.name} Egg
                          </span>
                          <span className="px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-300 bg-emerald-950/80 border border-emerald-500/30 rounded">
                            {egg.turnsRemaining}d left
                          </span>
                        </div>
                        <span className="text-slate-400 block">
                          Parents: {egg.sireName} × {egg.damName}
                        </span>
                        <span className="text-[11px] font-mono text-slate-300 block">
                          Genes: {egg.offspringTemplate.body} · {egg.offspringTemplate.color} ·{' '}
                          {egg.offspringTemplate.head} · {egg.offspringTemplate.propulsion}
                        </span>
                        <span className="text-[10px] font-mono text-sky-300 block">
                          Dormant: {COLOR_CATALOG[egg.offspringTemplate.dormantColor].name} /{' '}
                          {PROPULSION_CATALOG[egg.offspringTemplate.dormantPropulsion].name}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Lair Crypt & Four-Way Bone Fate Necromancy (Section 4.5 & Invariant P1) */}
            <div className="p-4 bg-slate-900 border border-slate-800 rounded-md space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold tracking-wider text-purple-300 uppercase">
                    Crypt Ossuary &amp; Skeleton Reanimation (P1)
                  </h2>
                  <span className="text-xs font-mono text-slate-400">
                    Bulk Bone: {settlement.treasury.bulkDragonBone} · Darkness Gems:{' '}
                    {settlement.treasury.gems['GEM-06']}
                  </span>
                </div>
                <div className="w-20 h-13 rounded border border-slate-800 bg-slate-950 overflow-hidden shrink-0">
                  <PixelFxStage
                    effectId="shadow/necro-skulls"
                    pixelWidth={96}
                    pixelHeight={60}
                  />
                </div>
              </div>

              <div className="space-y-2">
                {settlement.cryptRemains.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    No Intact Remains stored. Slay living rival dragons and swallow their bones to reanimate preserving exact genetics, break down for Bulk Bone, or consecrate/desecrate at Planar POIs.
                  </p>
                ) : (
                  settlement.cryptRemains.map((rem: IntactRemains) => (
                    <div
                      key={rem.id}
                      className="p-2.5 bg-slate-950 border border-slate-800 rounded space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-12 h-10 rounded border border-slate-800 bg-slate-900 overflow-hidden shrink-0">
                            <SandResourceSpriteStage
                              item={{
                                id: rem.id,
                                kind: 'INTACT_BONE',
                                remains: rem,
                                name: rem.dragonName,
                                weight: rem.weight,
                              }}
                              width={56}
                              height={44}
                            />
                          </div>
                          <div className="min-w-0">
                            <span className="font-bold text-slate-100 block truncate">
                              {rem.dragonName} (Lv.{rem.level} {BODY_CATALOG[rem.body].name})
                            </span>
                            <span className="text-[11px] font-mono text-slate-400">
                              Genes: {rem.body} · {rem.head} · {rem.propulsion} · {rem.weight}wt
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={
                            settlement.treasury.gems['GEM-06'] < 1 ||
                            settlement.garrisonDragons.length >= spec.maxDragons
                          }
                          onClick={() => onReanimateIntactRemains(rem.id)}
                          className="px-2.5 py-1 font-semibold text-purple-200 bg-slate-800 border border-purple-500/40 rounded hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                        >
                          Reanimate Skeleton (1 Dark Gem)
                        </button>
                        <button
                          type="button"
                          onClick={() => onBreakDownIntactRemains(rem.id)}
                          className="px-2.5 py-1 font-semibold text-amber-200 bg-slate-800 border border-amber-500/30 rounded hover:bg-slate-700 cursor-pointer"
                        >
                          Break Down (+{rem.level * 2} Bone)
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Scratch-Built Skeleton Assembly */}
              <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <span>Scratch Skeleton Lv:</span>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={scratchLevel}
                    onChange={(e) =>
                      setScratchLevel(Math.max(1, Math.min(10, Number(e.target.value))))
                    }
                    className="w-14 p-1 bg-slate-950 border border-slate-700 rounded text-center font-mono"
                  />
                </div>
                <button
                  type="button"
                  disabled={
                    settlement.treasury.bulkDragonBone < scratchLevel * 4 ||
                    settlement.treasury.gems['GEM-06'] < 1 ||
                    settlement.garrisonDragons.length >= spec.maxDragons
                  }
                  onClick={() => onAssembleScratchSkeleton(scratchLevel)}
                  className="px-3 py-1.5 text-xs font-semibold text-purple-200 bg-slate-800 border border-purple-500/40 rounded hover:bg-slate-700 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  Assemble ({scratchLevel * 4} Bone + 1 Dark Gem)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 3: ROYAL CAPTIVES, FACTION DYNASTY, LEFT & RIGHT WEAPON CRAFTING & INVENTORY
         ===================================================================== */}
      {activeTab === 'TAB_DYNASTY_FORGE_INVENTORY' && (
        <div className="grid flex-1 grid-cols-12 gap-5 p-6 overflow-y-auto">
          {/* Column 1 (4 Cols): Faction Dynasty Leader, Royal Court & 1:1 Bonding + Hostage Dungeon Captives */}
          <div className="col-span-4 space-y-4">
            {/* Faction Dynasty & Royal Court */}
            <div className="p-4 bg-slate-900 border border-slate-800 rounded-md space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold tracking-wider text-amber-400 uppercase">
                    Faction Dynasty &amp; 1:1 Dragon-Bonding (P9)
                  </h2>
                  <span className="text-xs text-slate-400">
                    Royal Court {settlement.royalCourt.length}/{spec.maxRoyals} · Atomic Bond &amp; Recapture Rules
                  </span>
                </div>
              </div>

              {/* Faction Leader Dragon Knight Card with Live Sand+PixelFX Portrait */}
              <div className="p-3 bg-slate-950 border border-amber-500/40 rounded-md flex items-center gap-3">
                <div className="w-20 h-16 rounded border border-amber-500/40 bg-slate-900 overflow-hidden shrink-0">
                  <SandRoyalPortraitStage
                    loadout={playerFaction.knight.loadout}
                    bannerHex={playerFaction.bannerHex}
                    width={88}
                    height={70}
                  />
                </div>
                <div className="min-w-0 flex-1 text-xs space-y-0.5">
                  <span className="text-[10px] font-mono text-amber-400 uppercase block">
                    Sovereign Dragon Knight Leader
                  </span>
                  <span className="text-sm font-bold text-slate-100 block truncate">
                    {playerFaction.knight.name}
                  </span>
                  <span className="text-[11px] text-slate-400 block">
                    Right: {MATERIAL_CATALOG[playerFaction.knight.loadout.weaponMaterial].name}{' '}
                    {WEAPON_CATALOG[playerFaction.knight.loadout.weapon].name} · Left:{' '}
                    {playerFaction.knight.loadout.leftHandElement}{' '}
                    {LEFT_HAND_CATALOG[playerFaction.knight.loadout.leftHandForm].name}
                  </span>
                  <span className="text-[11px] text-slate-400 block">
                    Armour: {MATERIAL_CATALOG[playerFaction.knight.loadout.armourMaterial].name}{' '}
                    {ARMOUR_CATALOG[playerFaction.knight.loadout.armour].name} ·{' '}
                    {HELMET_CATALOG[playerFaction.knight.loadout.helmet].name}
                  </span>
                </div>
              </div>

              {/* Royal Court Members with Live Sand+PixelFX Portraits */}
              <div className="space-y-2">
                {settlement.royalCourt.map((royal: RoyalPerson) => {
                  const bondedMount = settlement.garrisonDragons.find(
                    (d) => d.id === royal.bondedDragonId
                  );
                  return (
                    <div
                      key={royal.id}
                      className="p-2.5 bg-slate-950 border border-slate-800 rounded-md flex items-center gap-3 text-xs"
                    >
                      <div className="w-18 h-14 rounded border border-slate-800 bg-slate-900 overflow-hidden shrink-0">
                        <SandRoyalPortraitStage
                          royal={royal}
                          loadout={royal.loadout}
                          bannerHex={playerFaction.bannerHex}
                          width={80}
                          height={64}
                        />
                      </div>
                      <div className="flex-1 min-w-0 space-y-0.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-100 truncate">
                            {royal.name}
                          </span>
                          <span className="text-[10px] font-mono text-amber-300">
                            {royal.rank === 'BIO-04'
                              ? 'King/Queen'
                              : royal.rank === 'BIO-03'
                              ? 'Prince/Princess'
                              : `Child (${royal.maturationDaysRemaining}d)`}
                          </span>
                        </div>
                        <div className="text-[11px] text-sky-300">
                          {bondedMount
                            ? `1:1 Bonded Mount: ${bondedMount.name} (Lv.${bondedMount.level})`
                            : 'Unbonded — Eligible for Arcane Gem Bonding'}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Gear: {MATERIAL_CATALOG[royal.loadout.weaponMaterial].name}{' '}
                          {WEAPON_CATALOG[royal.loadout.weapon].name} &amp;{' '}
                          {royal.loadout.leftHandElement}{' '}
                          {LEFT_HAND_CATALOG[royal.loadout.leftHandForm].name}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 1:1 Dragon-Bonding Ritual Controls */}
              <div className="pt-2 border-t border-slate-800 space-y-2">
                <div className="text-xs font-semibold text-slate-300">
                  1:1 Magic Gem Dragon-Bonding Ritual (1 Arcane Gem — Stock:{' '}
                  {settlement.treasury.gems['GEM-07']})
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label="Select Royal to Bond"
                    value={bondRoyalId}
                    onChange={(e) => setBondRoyalId(e.target.value)}
                    className="p-1.5 text-xs bg-slate-950 border border-slate-700 rounded"
                  >
                    {settlement.royalCourt
                      .filter((r) => r.rank !== 'BIO-02' && !r.bondedDragonId)
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                  </select>
                  <select
                    aria-label="Select Dragon to Bond"
                    value={bondDragonId}
                    onChange={(e) => setBondDragonId(e.target.value)}
                    className="p-1.5 text-xs bg-slate-950 border border-slate-700 rounded"
                  >
                    {settlement.garrisonDragons
                      .filter((d) => !d.bondedRoyalId)
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                  </select>
                </div>
                <button
                  type="button"
                  disabled={
                    !bondRoyalId ||
                    !bondDragonId ||
                    settlement.treasury.gems['GEM-07'] < 1
                  }
                  onClick={() => onBondRoyalToDragon(bondRoyalId, bondDragonId, 'GEM-07')}
                  className="w-full py-1.5 text-xs font-bold text-sky-950 bg-sky-400 rounded hover:bg-sky-300 disabled:opacity-40 cursor-pointer"
                >
                  Bond Royal &amp; Mount (1 Arcane Gem)
                </button>
              </div>
            </div>

            {/* Hostage Dungeon & Royal Captives */}
            <div className="p-4 bg-slate-900 border border-slate-800 rounded-md space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold tracking-wider text-rose-400 uppercase">
                    Royal Captives &amp; Hostage Dungeon
                  </h2>
                  <span className="text-xs text-slate-400">
                    Strip Tiaras/Crowns, Ransom for Silver, or Force-Wed into your Dynasty (P9).
                  </span>
                </div>
                <span className="text-xs font-mono text-rose-300">
                  {settlement.hostages.length}/{spec.maxHostages} Cells
                </span>
              </div>

              {settlement.hostages.length === 0 ? (
                <div className="p-3 bg-slate-950 border border-slate-800 rounded text-xs text-slate-400">
                  No captive Royals in Dungeon. Capture rival Dynasty Riders in sorties and Regurgitate them into your Lair to ransom, strip regalia, or force-wed.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {settlement.hostages.map((hostage) => (
                    <div
                      key={hostage.id}
                      className="p-2.5 bg-slate-950 border border-rose-500/30 rounded-md space-y-2 text-xs"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-18 h-14 rounded border border-slate-800 bg-slate-900 overflow-hidden shrink-0">
                          <SandRoyalPortraitStage
                            royal={hostage}
                            loadout={hostage.loadout}
                            isHostage={true}
                            bannerHex={
                              FACTION_TEMPLATES[hostage.originFactionId]?.bannerHex ?? '#ef4444'
                            }
                            width={80}
                            height={64}
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-100 truncate">
                              {hostage.name}
                            </span>
                            <span className="text-amber-300 font-mono text-[11px]">
                              {hostage.hasTiara ? 'Wearing Tiara' : 'Stripped'}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-400 block">
                            Origin:{' '}
                            {FACTION_TEMPLATES[hostage.originFactionId]?.name ??
                              hostage.originFactionId}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {hostage.hasTiara && (
                          <button
                            type="button"
                            onClick={() => onStripHostageRegalia(hostage.id)}
                            className="px-2.5 py-1 font-semibold text-amber-200 bg-slate-800 rounded hover:bg-slate-700 cursor-pointer"
                          >
                            Strip Regalia (+5 Gold)
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onRansomHostage(hostage.id)}
                          className="px-2.5 py-1 font-semibold text-emerald-300 bg-slate-800 rounded hover:bg-slate-700 cursor-pointer"
                        >
                          Ransom (+120 Silver)
                        </button>
                        {settlement.royalCourt.length > 0 && (
                          <button
                            type="button"
                            disabled={settlement.treasury.silverCoins < 50}
                            onClick={() =>
                              onWedRoyals(settlement.royalCourt[0].id, hostage.id, true)
                            }
                            className="px-2.5 py-1 font-semibold text-rose-300 bg-slate-800 rounded hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                          >
                            Forced Wedding (50 Silver)
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Column 2 (4 Cols): Right-Hand Weapon & Armour Forge + Left-Hand Elemental Relic Forge */}
          <div className="col-span-4 space-y-4">
            {/* Forge Recipient Selector */}
            <div className="p-3 bg-slate-900 border border-amber-500/30 rounded-md flex items-center justify-between gap-3 text-xs">
              <span className="font-bold text-amber-300 uppercase whitespace-nowrap">
                Armory Recipient:
              </span>
              <select
                aria-label="Select Armory Recipient"
                value={forgeRecipientId}
                onChange={(e) => setForgeRecipientId(e.target.value)}
                className="flex-1 p-1.5 bg-slate-950 border border-slate-700 rounded text-xs"
              >
                <option value="KNIGHT">
                  {playerFaction.knight.name} (Dragon Knight Leader)
                </option>
                {settlement.royalCourt
                  .filter((r) => r.rank !== 'BIO-02')
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} (Dynasty Rider)
                    </option>
                  ))}
              </select>
            </div>

            {/* Right-Hand Weapon & Armour Metallurgy Forge */}
            <div className="p-4 bg-slate-900 border border-slate-800 rounded-md space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold tracking-wider text-amber-400 uppercase">
                    Right-Hand Weapon &amp; Armour Forge
                  </h2>
                  <span className="text-[11px] font-mono text-orange-300">
                    PixelFX: {WEAPON_PIXELFX[forgeRightWeapon]}
                  </span>
                </div>
                <div className="w-28 h-16 rounded border border-amber-500/40 bg-slate-950 overflow-hidden shrink-0">
                  <PixelFxStage
                    effectId={WEAPON_PIXELFX[forgeRightWeapon]}
                    pixelWidth={128}
                    pixelHeight={76}
                    triggerKey={forgeReplayKey}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="text-slate-400 block mb-1" htmlFor="forge-rh-weapon">
                    Right-Hand Weapon (WP-01..04)
                  </label>
                  <select
                    id="forge-rh-weapon"
                    value={forgeRightWeapon}
                    onChange={(e) => {
                      setForgeRightWeapon(e.target.value as WeaponSlotId);
                      setForgeReplayKey((k) => k + 1);
                    }}
                    className="w-full p-1.5 bg-slate-950 border border-slate-700 rounded"
                  >
                    {Object.values(WEAPON_CATALOG).map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} (Dmg {w.baseDamage} · Reach +{w.reachBonus})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-slate-400 block mb-1" htmlFor="forge-rh-mat">
                    Metallurgy / Bone Tier (MAT-01..04)
                  </label>
                  <select
                    id="forge-rh-mat"
                    value={forgeRightMaterial}
                    onChange={(e) => {
                      setForgeRightMaterial(e.target.value as MaterialSlotId);
                      setForgeReplayKey((k) => k + 1);
                    }}
                    className="w-full p-1.5 bg-slate-950 border border-slate-700 rounded"
                  >
                    {Object.values(MATERIAL_CATALOG).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.powerMultiplier}x Power · {m.weightMultiplier}x Wt)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-slate-400 block mb-1" htmlFor="forge-armour">
                    Rider Armour Chassis (A-01..04)
                  </label>
                  <select
                    id="forge-armour"
                    value={forgeArmour}
                    onChange={(e) => setForgeArmour(e.target.value as ArmourSlotId)}
                    className="w-full p-1.5 bg-slate-950 border border-slate-700 rounded"
                  >
                    {Object.values(ARMOUR_CATALOG).map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} (+{a.poiseBonus} Poise · {a.baseWeight}wt)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-slate-400 block mb-1" htmlFor="forge-helmet">
                    Helmet / Regalia (H-01..04)
                  </label>
                  <select
                    id="forge-helmet"
                    value={forgeHelmet}
                    onChange={(e) => setForgeHelmet(e.target.value as HelmetSlotId)}
                    className="w-full p-1.5 bg-slate-950 border border-slate-700 rounded"
                  >
                    {Object.values(HELMET_CATALOG)
                      .filter((h) => !h.isCrown)
                      .map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.name} (+{h.poiseBonus} Poise)
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="p-2 bg-slate-950 border border-slate-800 rounded text-[11px] text-slate-300 flex items-center justify-between">
                <span>
                  {WEAPON_CATALOG[forgeRightWeapon].description}
                </span>
                <span className="font-mono text-amber-300 shrink-0 ml-2">
                  Stock: {getMaterialStock(forgeRightMaterial).count}{' '}
                  {getMaterialStock(forgeRightMaterial).label}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  onForgeRightHandWeapon(
                    forgeRightWeapon,
                    forgeRightMaterial,
                    forgeArmour,
                    forgeHelmet,
                    forgeRecipientId
                  );
                  setForgeReplayKey((k) => k + 1);
                }}
                className="w-full py-2 text-xs font-bold text-slate-950 uppercase bg-amber-400 rounded hover:bg-amber-300 cursor-pointer"
              >
                Forge &amp; Equip Right-Hand Weapon &amp; Armour
              </button>
            </div>

            {/* Left-Hand Elemental Relic Forge */}
            <div className="p-4 bg-slate-900 border border-slate-800 rounded-md space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold tracking-wider text-sky-400 uppercase">
                    Left-Hand Elemental Relic Forge
                  </h2>
                  <span className="text-[11px] font-mono text-sky-300">
                    PixelFX: {LEFT_HAND_PIXELFX[forgeLeftForm]}
                  </span>
                </div>
                <div className="w-28 h-16 rounded border border-sky-500/40 bg-slate-950 overflow-hidden shrink-0">
                  <PixelFxStage
                    effectId={LEFT_HAND_PIXELFX[forgeLeftForm]}
                    pixelWidth={128}
                    pixelHeight={76}
                    triggerKey={forgeReplayKey}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div>
                  <label className="text-slate-400 block mb-1" htmlFor="forge-lh-form">
                    Relic Form
                  </label>
                  <select
                    id="forge-lh-form"
                    aria-label="Relic Form"
                    value={forgeLeftForm}
                    onChange={(e) => {
                      setForgeLeftForm(e.target.value as LeftHandFormId);
                      setForgeReplayKey((k) => k + 1);
                    }}
                    className="w-full p-1.5 bg-slate-950 border border-slate-700 rounded"
                  >
                    {Object.values(LEFT_HAND_CATALOG).map((lh) => (
                      <option key={lh.id} value={lh.id}>
                        {lh.name} ({lh.focusCost} FO)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-slate-400 block mb-1" htmlFor="forge-lh-elem">
                    Gem Element
                  </label>
                  <select
                    id="forge-lh-elem"
                    aria-label="Gem Element"
                    value={forgeLeftElement}
                    onChange={(e) => {
                      setForgeLeftElement(e.target.value as GemElement);
                      setForgeReplayKey((k) => k + 1);
                    }}
                    className="w-full p-1.5 bg-slate-950 border border-slate-700 rounded"
                  >
                    {Object.values(GEM_CATALOG).map((g) => (
                      <option key={g.id} value={g.element}>
                        {g.element} ({settlement.treasury.gems[g.id]})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-slate-400 block mb-1" htmlFor="forge-lh-mat">
                    Frame Material
                  </label>
                  <select
                    id="forge-lh-mat"
                    aria-label="Frame Material"
                    value={forgeLeftMaterial}
                    onChange={(e) => {
                      setForgeLeftMaterial(e.target.value as MaterialSlotId);
                      setForgeReplayKey((k) => k + 1);
                    }}
                    className="w-full p-1.5 bg-slate-950 border border-slate-700 rounded"
                  >
                    {Object.values(MATERIAL_CATALOG).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.weightMultiplier}x wt)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="p-2 bg-slate-950 border border-slate-800 rounded text-[11px] text-slate-300">
                Requires 1 {forgeLeftElement} Magic Gem + {MATERIAL_CATALOG[forgeLeftMaterial].name}{' '}
                Frame + 1{' '}
                <strong>
                  {INGREDIENT_CATALOG[LEFT_HAND_CATALOG[forgeLeftForm].secondaryIng].name}
                </strong>{' '}
                (Stock:{' '}
                {
                  settlement.treasury.ingredients[
                    LEFT_HAND_CATALOG[forgeLeftForm].secondaryIng
                  ]
                }
                )
              </div>

              <button
                type="button"
                onClick={() => {
                  onForgeLeftHandRelic(
                    forgeLeftForm,
                    forgeLeftElement,
                    forgeLeftMaterial,
                    forgeRecipientId
                  );
                  setForgeReplayKey((k) => k + 1);
                }}
                className="w-full py-2 text-xs font-bold text-slate-950 uppercase bg-sky-400 rounded hover:bg-sky-300 cursor-pointer"
              >
                Forge &amp; Equip Left-Hand Relic
              </button>
            </div>
          </div>

          {/* Column 3 (4 Cols): Lair Treasury Inventory with Live Sand+PixelFX Resource Sprites */}
          <div className="col-span-4 space-y-4">
            <div className="p-4 bg-slate-900 border border-slate-800 rounded-md space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold tracking-wider text-amber-400 uppercase">
                    Lair Treasury &amp; Sand Sprite Inventory
                  </h2>
                  <p className="text-xs text-slate-400">
                    Invulnerable Metals, Elemental Nova Gems, Live Wool Sheep, Bulk Bone, Crafting Ingredients &amp; Sovereign Crowns.
                  </p>
                </div>
              </div>

              {/* 1. Invulnerable Metals (Coins & Ingots) + Pastured Sheep + Bulk Bone */}
              <div className="grid grid-cols-2 gap-2">
                {[
                  {
                    label: 'Bronze / Silver / Gold Coins',
                    val: `${settlement.treasury.bronzeCoins}B / ${settlement.treasury.silverCoins}S / ${settlement.treasury.goldCoins}G`,
                    item: {
                      id: 'inv-coins',
                      kind: 'METAL' as const,
                      metalId: 'MET-03' as const,
                      name: 'Treasury Coins',
                      weight: 1,
                      quantity: 1,
                    },
                  },
                  {
                    label: 'Bronze / Silver / Gold Ingots',
                    val: `${settlement.treasury.bronzeIngots}B / ${settlement.treasury.silverIngots}S / ${settlement.treasury.goldIngots}G`,
                    item: {
                      id: 'inv-ingots',
                      kind: 'METAL' as const,
                      metalId: 'MET-05' as const,
                      name: 'Forge Ingots',
                      weight: 4,
                      quantity: 1,
                    },
                  },
                  {
                    label: 'Pastured Live Wool Sheep',
                    val: `${settlement.sheepCount} / ${spec.maxSheep} Pens`,
                    item: {
                      id: 'inv-sheep',
                      kind: 'SHEEP' as const,
                      name: 'Live Sheep',
                      weight: 3 as const,
                    },
                  },
                  {
                    label: 'Ossuary Bulk Dragon Bone',
                    val: `${settlement.treasury.bulkDragonBone} Units`,
                    item: {
                      id: 'inv-bone',
                      kind: 'BULK_BONE' as const,
                      name: 'Bulk Bone',
                      weight: 2 as const,
                      quantity: 1,
                    },
                  },
                ].map((entry) => (
                  <div
                    key={entry.label}
                    className="p-2 bg-slate-950 border border-slate-800 rounded flex items-center gap-2.5 text-xs"
                  >
                    <div className="w-14 h-11 rounded border border-slate-800 bg-slate-900 overflow-hidden shrink-0">
                      <SandResourceSpriteStage
                        item={entry.item}
                        width={64}
                        height={48}
                      />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[11px] text-slate-400 block truncate">
                        {entry.label}
                      </span>
                      <strong className="text-xs font-mono text-amber-300 block">
                        {entry.val}
                      </strong>
                    </div>
                  </div>
                ))}
              </div>

              {/* 2. 8 Elemental Magic Gems Grid with Live Sand Crystal Sprites */}
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-slate-300 uppercase block">
                  8 Elemental Magic Gems (Relic Forge, Bonding &amp; Joust Energy Novas)
                </span>
                <div className="grid grid-cols-4 gap-1.5">
                  {Object.values(GEM_CATALOG).map((gem) => {
                    const count = settlement.treasury.gems[gem.id];
                    return (
                      <div
                        key={gem.id}
                        className="p-1.5 bg-slate-950 border border-slate-800 rounded text-center space-y-1"
                      >
                        <div className="w-full h-10 rounded bg-slate-900 overflow-hidden">
                          <SandResourceSpriteStage
                            item={{
                              id: `inv-${gem.id}`,
                              kind: 'GEM',
                              gemId: gem.id,
                              name: gem.name,
                              weight: 2,
                            }}
                            palette={DRAGON_COLOR_PIXELFX[gem.colorLink].palette}
                            width={56}
                            height={42}
                          />
                        </div>
                        <span className="text-[10px] font-semibold text-slate-200 block truncate">
                          {gem.element}
                        </span>
                        <span className="text-xs font-mono font-bold text-amber-300 block">
                          ×{count}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 3. Secondary Crafting Ingredients & Sovereign Crowns Registry (Invariant P2) */}
              <div className="space-y-1.5 pt-1 border-t border-slate-800">
                <span className="text-xs font-bold text-slate-300 uppercase block">
                  Crafting Ingredients &amp; Sovereign Crown Vault (P2)
                </span>
                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  {(Object.keys(INGREDIENT_CATALOG) as IngredientSlotId[]).map((ingId) => {
                    const ing = INGREDIENT_CATALOG[ingId];
                    return (
                      <div
                        key={ingId}
                        className="p-2 bg-slate-950 border border-slate-800 rounded flex items-center justify-between"
                      >
                        <span className="text-slate-300">{ing.name}</span>
                        <strong className="font-mono text-emerald-400">
                          ×{settlement.treasury.ingredients[ingId]}
                        </strong>
                      </div>
                    );
                  })}
                </div>

                {/* Sovereign Crowns Held by Player Faction */}
                <div className="space-y-1.5 pt-1">
                  {crowns
                    .filter(
                      (c) =>
                        (c.location.type === 'WORN' || c.location.type === 'VAULT') &&
                        c.location.factionId === 'PLAYER'
                    )
                    .map((crown) => (
                      <div
                        key={crown.id}
                        className="p-2 bg-slate-950 border border-amber-500/40 rounded flex items-center gap-2.5 text-xs"
                      >
                        <div className="w-12 h-10 rounded border border-amber-500/30 bg-slate-900 overflow-hidden shrink-0">
                          <SandResourceSpriteStage
                            item={{
                              id: crown.id,
                              kind: 'CROWN',
                              crownId: crown.id,
                              name: crown.name,
                              weight: 1,
                            }}
                            width={52}
                            height={42}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="font-bold text-amber-300 block truncate">
                            {crown.name}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400 block">
                            Status: {crown.location.type} · Linked Castle: {crown.linkedCastleId}
                          </span>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
