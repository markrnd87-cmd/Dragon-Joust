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
  formatGemElementLabel,
  GEM_CATALOG,
  getElementDisplayName,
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
import { calculateRoyalFeastXp } from '../game/resourceSprites';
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
  onFeedHostageToDragon: (hostageId: string, dragonId: string) => void;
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
  onFeedHostageToDragon,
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

  // Tab 3 State: Dynasty Bonding, Hostage Feast & Weapon Forge
  const [bondRoyalId, setBondRoyalId] = useState<string>(settlement.royalCourt[0]?.id ?? '');
  const [bondDragonId, setBondDragonId] = useState<string>(settlement.garrisonDragons[0]?.id ?? '');
  const [hostageFeedDragonId, setHostageFeedDragonId] = useState<string>(
    settlement.garrisonDragons[0]?.id ?? ''
  );
  const resolvedHostageFeedDragonId = settlement.garrisonDragons.some(
    (d) => d.id === hostageFeedDragonId
  )
    ? hostageFeedDragonId
    : settlement.garrisonDragons[0]?.id ?? '';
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
    <div className="fixed inset-0 z-30 flex flex-col w-screen h-screen bg-[#0a0814] text-[#f8f1dc] overflow-hidden select-none">
      {/* Top 16-Bit Arcade Airbase Command Marquee */}
      <header className="relative flex items-center justify-between px-6 py-3 arcade-bar border-b-2">
        <div className="flex items-center gap-4 min-w-0">
          {/* Live Lair / Castle Archetype + Biome Weather Diorama Bezel */}
          <div className="relative w-26 h-16 arcade-screen-bezel overflow-hidden shrink-0">
            <PixelFxStage
              effectId={LAIR_PIXELFX[settlement.archetypeId]}
              secondaryEffectId={ENVIRONMENT_PIXELFX[settlement.environmentId].weatherFxId}
              pixelWidth={88}
              pixelHeight={58}
              effectOptions={{
                bannerHex: FACTION_TEMPLATES[settlement.ownerFactionId].bannerHex,
                hasCrown: spec.isCastle && calculateCastleWeeklyTax(settlement, crowns) > 0,
              }}
            />
          </div>

          <div className="min-w-0">
            <span className="font-arcade text-[9px] text-amber-300 uppercase block truncate">
              {spec.name} · HEX ({settlement.hexQ}, {settlement.hexR}) · {settlement.cardinalRealm}
            </span>
            <h1 className="font-arcade text-sm text-[#f8f1dc] mt-1 truncate">
              {settlement.name} — LAIR COMMAND
            </h1>
            <div className="flex items-center gap-2 mt-1.5 flex-wrap">
              <span className="text-[11px] font-mono text-[#afa48f] uppercase">
                AIRBASE:
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {allSettlements
                  .filter((s) => s.ownerFactionId === 'PLAYER')
                  .map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onSelectSettlement(s.id)}
                      className={`px-2 py-0.5 text-xs font-mono font-bold border transition-colors cursor-pointer ${
                        s.id === settlement.id
                          ? 'bg-amber-400 text-[#140d04] border-amber-100'
                          : 'bg-[#1c1633] text-[#d4c8ae] border-[#4f4370] hover:border-amber-400'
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

        <div className="flex items-center gap-5 shrink-0">
          <div className="text-right space-y-0.5">
            <span className="text-xs text-[#d4c8ae] block">
              Hoard Threat:{' '}
              <strong className="text-amber-300 font-mono">
                {hoard.score} ({hoard.tier})
              </strong>
            </span>
            {spec.isCastle ? (
              <span className="text-xs text-emerald-400 block">
                Castle Tax: <strong className="font-mono">+{weeklyTax} Silver/wk</strong>
              </span>
            ) : (
              <span className="text-xs text-sky-300 block">
                Incubation Bonus: <strong className="font-mono">-{spec.incubationBonus} Turn(s)</strong>
              </span>
            )}
            <span className="text-[11px] font-mono text-[#afa48f] block">
              Silver <strong className="text-[#f8f1dc]">{settlement.treasury.silverCoins}</strong> ·
              Gold <strong className="text-amber-300">{settlement.treasury.goldCoins}</strong> ·
              Sheep <strong className="text-emerald-300">{settlement.sheepCount}/{spec.maxSheep}</strong>
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="arcade-btn arcade-btn-gold px-4 py-2.5 text-[10px]"
          >
            World Map
          </button>
        </div>
      </header>

      {/* 3-Tab Arcade Navigation Bar */}
      <nav
        aria-label="Lair Manager Tabs"
        className="grid grid-cols-3 gap-3 px-6 py-2.5 bg-[#120d22] border-b-2 border-[#453a63]"
      >
        <button
          type="button"
          data-testid="lair-tab-1"
          onClick={() => setActiveTab('TAB_GARRISON_MONSTERS_FERRY')}
          className={`flex items-center justify-between p-2.5 border-2 text-left transition-colors cursor-pointer ${
            activeTab === 'TAB_GARRISON_MONSTERS_FERRY'
              ? 'bg-[#251d42] border-amber-400 shadow-[inset_0_0_0_2px_#090612]'
              : 'bg-[#0d0a1a] border-[#3d3359] hover:border-[#7868a3]'
          }`}
        >
          <div className="min-w-0 pr-2">
            <span className="font-arcade text-[8px] text-amber-300 uppercase block">
              TAB 1 · GARRISON &amp; AIRLIFT
            </span>
            <span className="text-sm font-bold text-[#f8f1dc] block truncate mt-0.5">
              1. Lair Slots, Monsters &amp; Ferrying
            </span>
            <span className="text-[11px] font-mono text-[#afa48f] block">
              {settlement.garrisonDragons.length}/{spec.maxDragons} Dragons ·{' '}
              {settlement.monsterDefenders.length}/{spec.maxMonsters} Wingmen
            </span>
          </div>
          <div className="w-16 h-11 arcade-screen-bezel overflow-hidden shrink-0">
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
          className={`flex items-center justify-between p-2.5 border-2 text-left transition-colors cursor-pointer ${
            activeTab === 'TAB_BREEDING_GENETICS'
              ? 'bg-[#251d42] border-amber-400 shadow-[inset_0_0_0_2px_#090612]'
              : 'bg-[#0d0a1a] border-[#3d3359] hover:border-[#7868a3]'
          }`}
        >
          <div className="min-w-0 pr-2">
            <span className="font-arcade text-[8px] text-emerald-300 uppercase block">
              TAB 2 · HATCHERY &amp; OSSUARY
            </span>
            <span className="text-sm font-bold text-[#f8f1dc] block truncate mt-0.5">
              2. Dragon Breeding &amp; Genetics
            </span>
            <span className="text-[11px] font-mono text-[#afa48f] block">
              {settlement.hatcheryEggs.length}/{spec.maxEggs} Eggs ·{' '}
              {settlement.cryptRemains.length} Crypt Remains
            </span>
          </div>
          <div className="w-16 h-11 arcade-screen-bezel overflow-hidden shrink-0">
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
          className={`flex items-center justify-between p-2.5 border-2 text-left transition-colors cursor-pointer ${
            activeTab === 'TAB_DYNASTY_FORGE_INVENTORY'
              ? 'bg-[#251d42] border-amber-400 shadow-[inset_0_0_0_2px_#090612]'
              : 'bg-[#0d0a1a] border-[#3d3359] hover:border-[#7868a3]'
          }`}
        >
          <div className="min-w-0 pr-2">
            <span className="font-arcade text-[8px] text-sky-300 uppercase block">
              TAB 3 · COURT, ARMORY &amp; HOARD
            </span>
            <span className="text-sm font-bold text-[#f8f1dc] block truncate mt-0.5">
              3. Captives, Dynasty &amp; Forge
            </span>
            <span className="text-[11px] font-mono text-[#afa48f] block">
              {settlement.hostages.length} Captives · {settlement.royalCourt.length} Royals
            </span>
          </div>
          <div className="w-16 h-11 arcade-screen-bezel overflow-hidden shrink-0">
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
        <div className="grid flex-1 grid-cols-12 gap-5 p-5 overflow-y-auto">
          {/* Left 7 Columns: 4-Slot Ordered Garrison Wave Slots + Dragon Sprites + Ferry Controls */}
          <div className="col-span-7 space-y-4">
            <div className="p-4 arcade-panel space-y-3">
              <div className="flex items-center justify-between border-b border-[#3a2f59] pb-2">
                <div>
                  <h2 className="font-arcade text-[10px] text-amber-300 uppercase">
                    GARRISON WAVE SLOTS (1–{spec.maxDragons})
                  </h2>
                  <p className="text-xs text-[#afa48f] mt-1">
                    Reorder defense waves, feed or regurgitate stomach spoils, or airlift dragons via 2x Ferry Rebase.
                  </p>
                </div>
                <span className="px-2.5 py-1 text-xs font-mono font-bold text-amber-300 arcade-subpanel">
                  {settlement.garrisonDragons.length}/{spec.maxDragons} OCCUPIED
                </span>
              </div>

              <div className="space-y-3">
                {Array.from({ length: spec.maxDragons }).map((_, slotIdx) => {
                  const dragon = settlement.garrisonDragons[slotIdx];
                  if (!dragon) {
                    return (
                      <div
                        key={`empty-slot-${slotIdx}`}
                        className="p-4 arcade-subpanel border-dashed flex items-center justify-between"
                      >
                        <div>
                          <span className="font-arcade text-[9px] text-[#7a6f96] uppercase block">
                            WAVE SLOT {slotIdx + 1} — OPEN BERTH
                          </span>
                          <span className="text-xs text-[#afa48f] mt-1 block">
                            Ready for hatched offspring, reanimated skeletons, or 2x Ferry rebased mounts.
                          </span>
                        </div>
                        <div className="w-24 h-12 arcade-screen-bezel overflow-hidden shrink-0">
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
                      className="p-3.5 arcade-subpanel space-y-3"
                    >
                      <div className="flex items-start gap-4">
                        {/* Live Sand + PixelFX Dragon & Rider Stage */}
                        <div className="relative w-44 h-26 arcade-screen-bezel overflow-hidden shrink-0">
                          <SandDragonSpriteStage
                            dragon={dragon}
                            loadout={riderLoadout}
                            width={176}
                            height={104}
                            showBreathFx={true}
                          />
                          <span className="absolute top-1 left-1 px-1.5 py-0.5 font-arcade text-[8px] text-[#140d04] bg-amber-400">
                            W{slotIdx + 1}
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
                                {getElementDisplayName(dragon.color, dragon.secondaryColor)}{' '}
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

                      {/* Integrated 2x One-Way Dragon Ferrying Control Bar */}
                      <div className="p-2.5 bg-[#131026] border-2 border-[#3a4a82] flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-arcade text-[8px] text-sky-300 uppercase">
                            2X FERRY ({ferryRange}H):
                          </span>
                          {ownedDestinationSettlements.length === 0 ? (
                            <span className="text-[#afa48f]">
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
                              className="p-1.5 bg-[#0d0a1a] border-2 border-[#453a63] text-xs text-[#f8f1dc]"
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
                              className={`text-[11px] font-mono font-bold ${
                                targetDist <= ferryRange
                                  ? 'text-emerald-400'
                                  : 'text-red-400'
                              }`}
                            >
                              {targetDist}h / {ferryRange}h
                            </span>
                            <button
                              type="button"
                              disabled={!canFerry}
                              onClick={() => onFerryRebaseDragon(targetSet, dragon.id)}
                              className="arcade-btn arcade-btn-cobalt px-2.5 py-1 text-[8px]"
                            >
                              Ferry to {targetSet.name}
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
                                      {item.kind === 'ROAST_LAMB'
                                        ? 'Eat Meal'
                                        : item.kind === 'ROYAL'
                                        ? `Feed (+${calculateRoyalFeastXp(item.royal)} XP)`
                                        : 'Digest'}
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

          {/* Right 5 Columns: Captured Monster Wingmen + Quick Ferry Network Matrix */}
          <div className="col-span-5 space-y-4">
            <div className="p-4 arcade-panel space-y-3">
              <div className="flex items-center justify-between border-b border-[#3a2f59] pb-2">
                <div>
                  <h2 className="font-arcade text-[10px] text-amber-300 uppercase">
                    MONSTER WINGMEN SLOTS
                  </h2>
                  <p className="text-xs text-[#afa48f] mt-1">
                    Assign captured defenders to Gauntlet Waves W1–W4.
                  </p>
                </div>
                <span className="px-2.5 py-1 text-xs font-mono font-bold text-amber-300 arcade-subpanel">
                  {settlement.monsterDefenders.length}/{spec.maxMonsters}
                </span>
              </div>

              {settlement.monsterDefenders.length === 0 ? (
                <div className="p-4 arcade-subpanel flex items-center justify-between gap-4">
                  <p className="text-xs text-[#afa48f]">
                    Knock wild Monsters to 0 HP in the Joust Arena and press [S] or [E] while stunned to capture them, then Regurgitate them into your Lair.
                  </p>
                  <div className="w-24 h-14 arcade-screen-bezel overflow-hidden shrink-0">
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
                    return (
                      <div
                        key={mon.id}
                        className="p-3 arcade-subpanel flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative w-28 h-18 arcade-screen-bezel overflow-hidden shrink-0">
                            <SandMonsterSpriteStage
                              monster={mon}
                              width={112}
                              height={72}
                            />
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-bold text-[#f8f1dc] truncate">
                                {mon.name}
                              </span>
                              {mon.isBoss && (
                                <span className="px-1.5 py-0.5 font-arcade text-[8px] text-[#140d04] bg-amber-400">
                                  BOSS
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-[#afa48f] block">
                              {COLOR_CATALOG[mon.primaryColor].name} ·{' '}
                              <strong className="text-[#f8f1dc]">
                                {monSpec?.behaviorPolicy ?? 'Brawler'}
                              </strong>
                            </span>
                            <span className="text-[11px] font-mono text-emerald-400 block">
                              HP {mon.hp}/{mon.maxHp} · {mon.weight}wt
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span className="font-arcade text-[8px] text-[#afa48f] uppercase">
                            WAVE
                          </span>
                          <div className="flex items-center gap-1">
                            {([1, 2, 3, 4] as const).map((slot) => (
                              <button
                                key={slot}
                                type="button"
                                onClick={() => onAssignMonsterWaveSlot(mon.id, slot)}
                                className={`px-2 py-1 text-xs font-mono font-bold border cursor-pointer ${
                                  mon.assignedWaveSlot === slot
                                    ? 'bg-amber-400 text-[#140d04] border-amber-100'
                                    : 'bg-[#1c1633] text-[#d4c8ae] border-[#4f4370] hover:border-amber-400'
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
            <div className="p-4 arcade-panel space-y-3">
              <div className="flex items-center justify-between gap-3 border-b border-[#3a2f59] pb-2">
                <div>
                  <h2 className="font-arcade text-[10px] text-sky-300 uppercase">
                    2X FERRY AIRLIFT NETWORK
                  </h2>
                  <p className="text-xs text-[#afa48f] mt-1">
                    One-way rebasing between owned Lairs, Mid-Sea Island Mini-Lairs, and Castles doubles flight range.
                  </p>
                </div>
                <div className="w-20 h-12 arcade-screen-bezel overflow-hidden shrink-0">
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
        <div className="grid flex-1 grid-cols-12 gap-5 p-5 overflow-y-auto">
          {/* Left 8 Columns: Sire vs Dam Live Sprite Pair, 4-Axis Genetic Comparison Table & Odds */}
          <div className="col-span-8 space-y-4">
            <div className="p-4 arcade-panel space-y-4">
              <div className="flex items-center justify-between border-b border-[#3a2f59] pb-2">
                <div>
                  <h2 className="font-arcade text-[10px] text-amber-300 uppercase">
                    4-AXIS BREEDING DEN &amp; GENETICS
                  </h2>
                  <p className="text-xs text-[#afa48f] mt-1">
                    Compare Sire and Dam alleles, feed Gem/Ingot catalysts, and splice offspring genetics.
                  </p>
                </div>
                <span className="px-2.5 py-1 text-xs font-mono font-bold text-emerald-300 arcade-subpanel">
                  EGGS {settlement.hatcheryEggs.length}/{spec.maxEggs}
                </span>
              </div>

              {!spec.allowsBreeding && (
                <div className="p-3 text-xs text-amber-200 arcade-subpanel border-amber-500">
                  Castles and Mid-Sea Mini-Lairs have no Breeding Den or Hatchery. Use Tab 1 to 2x Ferry your Sire &amp; Dam to a Natural Mainland Lair or Cardinal Breeding Lair.
                </div>
              )}

              {/* Sire x Predicted Offspring x Dam Live Showcase */}
              <div className="grid grid-cols-3 gap-3">
                {/* Sire Card */}
                <div className="p-3 arcade-subpanel space-y-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="sire-select"
                      className="font-arcade text-[9px] text-amber-300 uppercase"
                    >
                      SIRE (A)
                    </label>
                    {sire && (
                      <span className="text-[10px] font-mono text-[#afa48f]">
                        Lv.{sire.level} · {calculateDragonScale(sire.level)}x
                      </span>
                    )}
                  </div>
                  <select
                    id="sire-select"
                    value={sire?.id ?? ''}
                    onChange={(e) => setSireId(e.target.value)}
                    className="w-full p-1.5 text-xs bg-[#161128] border-2 border-[#453a63] text-[#f8f1dc]"
                  >
                    {settlement.garrisonDragons.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({getElementDisplayName(d.color, d.secondaryColor)}{' '}
                        {BODY_CATALOG[d.body].name})
                      </option>
                    ))}
                  </select>

                  {sire ? (
                    <>
                      <div className="w-full h-28 arcade-screen-bezel overflow-hidden">
                        <SandDragonSpriteStage
                          dragon={sire}
                          width={200}
                          height={112}
                          facing={1}
                        />
                      </div>
                      <div className="space-y-1 text-[11px]">
                        <div className="flex justify-between">
                          <span className="text-[#afa48f]">Fertility:</span>
                          <span
                            className={
                              COLOR_CATALOG[sire.color].isSterile
                                ? 'text-red-400 font-bold'
                                : sire.breedingCooldownDays > 0
                                ? 'text-amber-300'
                                : 'text-emerald-400 font-bold'
                            }
                          >
                            {COLOR_CATALOG[sire.color].isSterile
                              ? 'Sterile'
                              : sire.breedingCooldownDays > 0
                              ? `Cooldown (${sire.breedingCooldownDays}d)`
                              : 'Ready'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#afa48f]">Catalysts:</span>
                          <span className="font-mono text-sky-300">
                            {sire.catalystGemDigested
                              ? GEM_CATALOG[sire.catalystGemDigested].name
                              : 'None'}{' '}
                            · {sire.catalystIngotDigested ? 'Ingot ✓' : 'No Ingot'}
                          </span>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="h-28 flex items-center justify-center text-xs text-[#7a6f96]">
                      No Sire Stationed
                    </div>
                  )}
                </div>

                {/* Center: Predicted Offspring Splice Preview */}
                <div className="p-3 arcade-subpanel border-amber-400/70 space-y-2 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-arcade text-[9px] text-emerald-300 uppercase">
                        OFFSPRING
                      </span>
                      <span className="text-[10px] font-mono text-amber-300">
                        {geneticsReport ? `${geneticsReport.incubationTurns}d Hatch` : ''}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#f8f1dc] truncate mt-1">
                      {predictedOffspringPreview?.name ?? 'Select Sire & Dam'}
                    </p>
                  </div>

                  {predictedOffspringPreview ? (
                    <div className="relative w-full h-28 arcade-screen-bezel overflow-hidden">
                      <SandDragonSpriteStage
                        dragon={predictedOffspringPreview}
                        width={200}
                        height={112}
                        facing={1}
                      />
                    </div>
                  ) : (
                    <div className="h-28 flex items-center justify-center text-xs text-[#7a6f96]">
                      Awaiting Parent Pair
                    </div>
                  )}

                  <div className="space-y-1.5">
                    {!breedValidation.valid && (
                      <div className="text-[11px] text-red-400 leading-tight">
                        {breedValidation.reason}
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={!breedValidation.valid}
                      onClick={() => onBreedDragons(sire?.id ?? '', dam?.id ?? '')}
                      className="w-full arcade-btn arcade-btn-gold py-2 text-[9px]"
                    >
                      Splice &amp; Lay Egg (30S)
                    </button>
                  </div>
                </div>

                {/* Dam Card */}
                <div className="p-3 arcade-subpanel space-y-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="dam-select"
                      className="font-arcade text-[8px] text-sky-300 uppercase"
                    >
                      Dam (Parent B)
                    </label>
                    {dam && (
                      <span className="text-[10px] font-mono text-[#afa48f]">
                        Lv.{dam.level} · Scale {calculateDragonScale(dam.level)}x
                      </span>
                    )}
                  </div>
                  <select
                    id="dam-select"
                    value={dam?.id ?? ''}
                    onChange={(e) => setDamId(e.target.value)}
                    className="w-full p-1.5 text-xs bg-[#0d0a1a] border-2 border-[#453a63] text-[#f8f1dc]"
                  >
                    {settlement.garrisonDragons.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({getElementDisplayName(d.color, d.secondaryColor)}{' '}
                        {BODY_CATALOG[d.body].name})
                      </option>
                    ))}
                  </select>

                  {dam ? (
                    <>
                      <div className="w-full h-28 arcade-screen-bezel overflow-hidden">
                        <SandDragonSpriteStage
                          dragon={dam}
                          width={200}
                          height={112}
                          facing={-1}
                        />
                      </div>
                      <div className="space-y-1 text-[11px]">
                        <div className="flex justify-between">
                          <span className="text-[#afa48f]">Fertility Status:</span>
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
                              ? 'Sterile'
                              : dam.breedingCooldownDays > 0
                              ? `Cooldown (${dam.breedingCooldownDays}d)`
                              : 'Fertile & Ready'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#afa48f]">Catalysts Digested:</span>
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
                    <div className="h-28 flex items-center justify-center text-xs text-[#afa48f]">
                      No Dam Stationed
                    </div>
                  )}
                </div>
              </div>

              {/* Pre-Breeding Catalyst Feeder Bar */}
              {sire && dam && (
                <div className="p-3 arcade-subpanel flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="font-arcade text-[8px] text-amber-300 uppercase block">
                      MUTATION CATALYST FEEDER
                    </span>
                    <span className="text-[#afa48f] block mt-0.5">
                      Digesting a Magic Gem biases offspring color by 40%. Both parents digesting Bronze Ingots unlocks Metal Dragon (30–50%).
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Select Catalyst Gem to Feed"
                      value={catalystGemFeed}
                      onChange={(e) => setCatalystGemFeed(e.target.value as GemSlotId)}
                      className="p-1.5 bg-[#0d0a1a] border-2 border-[#453a63] text-xs text-[#f8f1dc]"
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
                      className="arcade-btn arcade-btn-gold px-2.5 py-1.5 text-[8px]"
                    >
                      Feed Gem Sire
                    </button>
                    <button
                      type="button"
                      disabled={settlement.treasury.bronzeIngots < 1}
                      onClick={() => onFeedFromStores(sire.id, 'INGOT')}
                      className="arcade-btn arcade-btn-stone px-2.5 py-1.5 text-[8px]"
                    >
                      Ingot Sire ({settlement.treasury.bronzeIngots})
                    </button>
                    <button
                      type="button"
                      disabled={settlement.treasury.bronzeIngots < 1}
                      onClick={() => onFeedFromStores(dam.id, 'INGOT')}
                      className="arcade-btn arcade-btn-stone px-2.5 py-1.5 text-[8px]"
                    >
                      Ingot Dam ({settlement.treasury.bronzeIngots})
                    </button>
                  </div>
                </div>
              )}

              {/* Full 4-Axis Genetic Comparison & Mendelian Probability Matrix */}
              {sire && dam && geneticsReport && (
                <div className="p-3.5 arcade-subpanel space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3a2f59] pb-2">
                    <h3 className="font-arcade text-[9px] text-emerald-300 uppercase">
                      4-AXIS GENETIC LOCUS MATRIX
                    </h3>
                    <span className="text-[11px] font-mono text-[#afa48f]">
                      Dormant: {geneticsReport.mutationCatalysts.dormantAwakenPct}% ·
                      Tiger: {geneticsReport.mutationCatalysts.tigerStripePct}% ·
                      Star Void: {geneticsReport.mutationCatalysts.starVoidPct}% ·
                      Metal: {geneticsReport.mutationCatalysts.metalDragonPct}%
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-3 text-xs">
                    {/* Axis X: Body Chassis */}
                    <div className="p-2.5 bg-[#0d0a1a] border-2 border-[#3a2f59] space-y-1.5">
                      <span className="font-arcade text-[7px] text-amber-300 uppercase block">
                        Axis X · Body
                      </span>
                      <div className="text-[11px] text-[#d4c8ae]">
                        <div>
                          Sire: <strong className="text-[#f8f1dc]">{BODY_CATALOG[sire.body].name}</strong>
                        </div>
                        <div>
                          Dam: <strong className="text-[#f8f1dc]">{BODY_CATALOG[dam.body].name}</strong>
                        </div>
                      </div>
                      <div className="pt-1 border-t border-[#2b2345] space-y-1">
                        {geneticsReport.bodyOdds.map((o) => (
                          <div key={o.id} className="flex items-center justify-between font-mono text-[11px]">
                            <span className="text-[#f8f1dc] truncate">{o.label}</span>
                            <span className="text-emerald-400 font-bold">{o.pct}%</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Axis Y: Element / Mutation */}
                    <div className="p-2.5 bg-[#0d0a1a] border-2 border-[#3a2f59] space-y-1.5">
                      <span className="font-arcade text-[7px] text-amber-300 uppercase block">
                        Axis Y · Element
                      </span>
                      <div className="text-[11px] text-[#d4c8ae]">
                        <div>
                          Sire:{' '}
                          <strong className="text-[#f8f1dc]">
                            {getElementDisplayName(sire.color, sire.secondaryColor)}
                          </strong>{' '}
                          (Dormant Element: {COLOR_CATALOG[sire.dormantColor].name})
                        </div>
                        <div>
                          Dam:{' '}
                          <strong className="text-[#f8f1dc]">
                            {getElementDisplayName(dam.color, dam.secondaryColor)}
                          </strong>{' '}
                          (Dormant Element: {COLOR_CATALOG[dam.dormantColor].name})
                        </div>
                        {geneticsReport.dualComboTag && (
                          <div className="text-amber-300 font-semibold mt-0.5">
                            Dual Combo: {geneticsReport.dualComboTag}
                          </div>
                        )}
                      </div>
                      <div className="pt-1 border-t border-[#2b2345] space-y-1">
                        {geneticsReport.colorOdds.map((o) => (
                          <div key={o.id} className="flex items-center justify-between font-mono text-[11px]">
                            <span className="text-[#f8f1dc] truncate">{o.label}</span>
                            <span className="text-emerald-400 font-bold">{o.pct}%</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Axis Z: Head & Breath Weapon Shape */}
                    <div className="p-2.5 bg-[#0d0a1a] border-2 border-[#3a2f59] space-y-1.5">
                      <span className="font-arcade text-[7px] text-amber-300 uppercase block">
                        Axis Z · Head
                      </span>
                      <div className="text-[11px] text-[#d4c8ae]">
                        <div>
                          Sire: <strong className="text-[#f8f1dc]">{HEAD_CATALOG[sire.head].name}</strong> (
                          {HEAD_CATALOG[sire.head].breathShape})
                        </div>
                        <div>
                          Dam: <strong className="text-[#f8f1dc]">{HEAD_CATALOG[dam.head].name}</strong> (
                          {HEAD_CATALOG[dam.head].breathShape})
                        </div>
                      </div>
                      <div className="pt-1 border-t border-[#2b2345] space-y-1">
                        {geneticsReport.headOdds.map((o) => (
                          <div key={o.id} className="flex items-center justify-between font-mono text-[11px]">
                            <span className="text-[#f8f1dc]">
                              {o.id} ({HEAD_CATALOG[o.id as DragonEntity['head']].breathShape})
                            </span>
                            <span className="text-emerald-400 font-bold">{o.pct}%</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Axis W: Propulsion & Dormant Wake */}
                    <div className="p-2.5 bg-[#0d0a1a] border-2 border-[#3a2f59] space-y-1.5">
                      <span className="font-arcade text-[7px] text-amber-300 uppercase block">
                        Axis W · Wings
                      </span>
                      <div className="text-[11px] text-[#d4c8ae]">
                        <div>
                          Sire: <strong className="text-[#f8f1dc]">{PROPULSION_CATALOG[sire.propulsion].name}</strong> (Dormant:{' '}
                          {PROPULSION_CATALOG[sire.dormantPropulsion].name})
                        </div>
                        <div>
                          Dam: <strong className="text-[#f8f1dc]">{PROPULSION_CATALOG[dam.propulsion].name}</strong> (Dormant:{' '}
                          {PROPULSION_CATALOG[dam.dormantPropulsion].name})
                        </div>
                      </div>
                      <div className="pt-1 border-t border-[#2b2345] space-y-1">
                        {geneticsReport.propulsionOdds.map((o) => (
                          <div key={o.id} className="flex items-center justify-between font-mono text-[11px]">
                            <span className="text-[#f8f1dc] truncate">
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
            <div className="p-4 arcade-panel space-y-3">
              <div className="flex items-center justify-between border-b border-[#3a2f59] pb-2">
                <div>
                  <h2 className="font-arcade text-[10px] text-amber-300 uppercase">
                    HATCHERY NESTS
                  </h2>
                  <span className="text-xs text-[#afa48f] block mt-0.5">
                    Incubating dragon eggs ready to join your roster.
                  </span>
                </div>
                <span className="text-xs font-mono font-bold text-amber-300">
                  {settlement.hatcheryEggs.length}/{spec.maxEggs}
                </span>
              </div>

              {settlement.hatcheryEggs.length === 0 ? (
                <div className="p-3 arcade-subpanel text-xs text-[#afa48f]">
                  No eggs currently incubating. Splice a fertile Sire &amp; Dam pair to lay an egg.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {settlement.hatcheryEggs.map((egg) => (
                    <div
                      key={egg.id}
                      className="p-3 arcade-subpanel border-amber-500/50 flex items-center gap-3"
                    >
                      <div className="w-24 h-18 arcade-screen-bezel overflow-hidden shrink-0">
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
                          <span className="px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-300 bg-[#0b2416] border border-emerald-500/50">
                            {egg.turnsRemaining}d
                          </span>
                        </div>
                        <span className="text-[#afa48f] block">
                          Parents: {egg.sireName} × {egg.damName}
                        </span>
                        <span className="text-[11px] font-mono text-[#d4c8ae] block">
                          {egg.offspringTemplate.body} · {egg.offspringTemplate.color} ·{' '}
                          {egg.offspringTemplate.head} · {egg.offspringTemplate.propulsion}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Lair Crypt & Four-Way Bone Fate Necromancy */}
            <div className="p-4 arcade-panel space-y-3">
              <div className="flex items-center justify-between gap-3 border-b border-[#3a2f59] pb-2">
                <div>
                  <h2 className="font-arcade text-[10px] text-purple-300 uppercase">
                    CRYPT OSSUARY
                  </h2>
                  <span className="text-xs font-mono text-[#afa48f] block mt-0.5">
                    Bulk Bone: {settlement.treasury.bulkDragonBone} · Dark Gems:{' '}
                    {settlement.treasury.gems['GEM-06']}
                  </span>
                </div>
                <div className="w-20 h-13 arcade-screen-bezel overflow-hidden shrink-0">
                  <PixelFxStage
                    effectId="shadow/necro-skulls"
                    pixelWidth={96}
                    pixelHeight={60}
                  />
                </div>
              </div>

              <div className="space-y-2">
                {settlement.cryptRemains.length === 0 ? (
                  <p className="text-xs text-[#afa48f]">
                    No Intact Remains stored. Slay living rival dragons and swallow their bones to reanimate, break down for Bulk Bone, or consecrate/desecrate at Planar POIs.
                  </p>
                ) : (
                  settlement.cryptRemains.map((rem: IntactRemains) => (
                    <div
                      key={rem.id}
                      className="p-2.5 arcade-subpanel space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-12 h-10 arcade-screen-bezel overflow-hidden shrink-0">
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
                            <span className="font-bold text-[#f8f1dc] block truncate">
                              {rem.dragonName} (Lv.{rem.level} {BODY_CATALOG[rem.body].name})
                            </span>
                            <span className="text-[11px] font-mono text-[#afa48f]">
                              {rem.body} · {rem.head} · {rem.propulsion} · {rem.weight}wt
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
                          className="arcade-btn arcade-btn-violet px-2.5 py-1 text-[8px]"
                        >
                          Reanimate (1 Gem)
                        </button>
                        <button
                          type="button"
                          onClick={() => onBreakDownIntactRemains(rem.id)}
                          className="arcade-btn arcade-btn-stone px-2.5 py-1 text-[8px] text-amber-200"
                        >
                          +{rem.level * 2} Bone
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Scratch-Built Skeleton Assembly */}
              <div className="pt-2 border-t border-[#3a2f59] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-mono">
                  <span>Scratch Lv:</span>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={scratchLevel}
                    onChange={(e) =>
                      setScratchLevel(Math.max(1, Math.min(10, Number(e.target.value))))
                    }
                    className="w-14 p-1 bg-[#0d0a1a] border-2 border-[#453a63] text-center font-mono text-[#f8f1dc]"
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
                  className="arcade-btn arcade-btn-violet px-2.5 py-1.5 text-[8px]"
                >
                  Assemble ({scratchLevel * 4}B + 1G)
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
        <div className="grid flex-1 grid-cols-12 gap-5 p-5 overflow-y-auto">
          {/* Column 1 (4 Cols): Faction Dynasty Leader, Royal Court & 1:1 Bonding + Hostage Dungeon Captives */}
          <div className="col-span-4 space-y-4">
            {/* Faction Dynasty & Royal Court */}
            <div className="p-4 arcade-panel space-y-3">
              <div className="flex items-center justify-between border-b border-[#3a2f59] pb-2">
                <div>
                  <h2 className="font-arcade text-[10px] text-amber-300 uppercase">
                    ROYAL COURT &amp; BONDING
                  </h2>
                  <span className="text-xs text-[#afa48f] block mt-0.5">
                    Court {settlement.royalCourt.length}/{spec.maxRoyals} · 1:1 Dragon-Bonding
                  </span>
                </div>
              </div>

              {/* Faction Leader Dragon Knight Card with Live Sand+PixelFX Portrait */}
              <div className="p-3 arcade-subpanel border-amber-500/60 flex items-center gap-3">
                <div className="w-20 h-16 arcade-screen-bezel overflow-hidden shrink-0">
                  <SandRoyalPortraitStage
                    loadout={playerFaction.knight.loadout}
                    bannerHex={playerFaction.bannerHex}
                    width={88}
                    height={70}
                  />
                </div>
                <div className="min-w-0 flex-1 text-xs space-y-0.5">
                  <span className="font-arcade text-[7px] text-amber-300 uppercase block">
                    Sovereign Dragon Knight
                  </span>
                  <span className="text-sm font-bold text-[#f8f1dc] block truncate">
                    {playerFaction.knight.name}
                  </span>
                  <span className="text-[11px] text-[#afa48f] block">
                    Right: {MATERIAL_CATALOG[playerFaction.knight.loadout.weaponMaterial].name}{' '}
                    {WEAPON_CATALOG[playerFaction.knight.loadout.weapon].name} · Left:{' '}
                    {playerFaction.knight.loadout.leftHandElement}{' '}
                    {LEFT_HAND_CATALOG[playerFaction.knight.loadout.leftHandForm].name}
                  </span>
                  <span className="text-[11px] text-[#afa48f] block">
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
                      className="p-2.5 arcade-subpanel flex items-center gap-3 text-xs"
                    >
                      <div className="w-18 h-14 arcade-screen-bezel overflow-hidden shrink-0">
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
                          <span className="font-bold text-[#f8f1dc] truncate">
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
                            ? `Bonded Mount: ${bondedMount.name} (Lv.${bondedMount.level})`
                            : 'Unbonded — Eligible for Arcane Gem Bonding'}
                        </div>
                        <div className="text-[10px] text-[#afa48f]">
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
              <div className="pt-2 border-t border-[#3a2f59] space-y-2">
                <div className="text-xs font-semibold text-[#f8f1dc]">
                  Dragon-Bonding Ritual (1 Arcane Gem — Stock:{' '}
                  {settlement.treasury.gems['GEM-07']})
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label="Select Royal to Bond"
                    value={bondRoyalId}
                    onChange={(e) => setBondRoyalId(e.target.value)}
                    className="p-1.5 text-xs bg-[#0d0a1a] border-2 border-[#453a63] text-[#f8f1dc]"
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
                    className="p-1.5 text-xs bg-[#0d0a1a] border-2 border-[#453a63] text-[#f8f1dc]"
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
                  className="w-full arcade-btn arcade-btn-cobalt py-2 text-[9px]"
                >
                  Bond Royal &amp; Mount (1 Gem)
                </button>
              </div>
            </div>

            {/* Hostage Dungeon & Royal Captives */}
            <div className="p-4 arcade-panel-crimson space-y-3">
              <div className="flex items-center justify-between border-b border-rose-500/30 pb-2">
                <div>
                  <h2 className="font-arcade text-[10px] text-rose-300 uppercase">
                    HOSTAGE DUNGEON
                  </h2>
                  <span className="text-xs text-[#afa48f] block mt-0.5">
                    Feed to Dragons for massive XP, Strip Regalia, Ransom for Silver, or Force-Wed.
                  </span>
                </div>
                <span className="text-xs font-mono font-bold text-rose-300">
                  {settlement.hostages.length}/{spec.maxHostages}
                </span>
              </div>

              {settlement.hostages.length === 0 ? (
                <div className="p-3 arcade-subpanel text-xs text-[#afa48f]">
                  No captive Royals in Dungeon. Capture Castle Royal defenders in sorties and Regurgitate them into your Lair to feed to Dragons (+450–650 XP), ransom, strip regalia, or force-wed.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {settlement.garrisonDragons.length > 0 && (
                    <div className="flex items-center gap-2 p-2 arcade-subpanel border-amber-500/40 text-xs">
                      <span className="font-arcade text-[7px] text-amber-300 uppercase whitespace-nowrap">
                        FEED TO:
                      </span>
                      <select
                        aria-label="Select Dragon to Feed Captive Royal"
                        value={resolvedHostageFeedDragonId}
                        onChange={(e) => setHostageFeedDragonId(e.target.value)}
                        className="flex-1 p-1 bg-[#0d0a1a] border-2 border-[#453a63] text-xs text-[#f8f1dc]"
                      >
                        {settlement.garrisonDragons.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name} (Lv {d.level} · {d.hp}/{d.maxHp} HP)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {settlement.hostages.map((hostage) => {
                    const feastXp = calculateRoyalFeastXp(hostage);
                    return (
                      <div
                        key={hostage.id}
                        className="p-2.5 arcade-subpanel border-rose-500/50 space-y-2 text-xs"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-18 h-14 arcade-screen-bezel overflow-hidden shrink-0">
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
                              <span className="font-bold text-[#f8f1dc] truncate">
                                {hostage.name}
                              </span>
                              <span className="text-amber-300 font-mono text-[11px]">
                                {hostage.hasTiara ? 'Wearing Tiara' : 'Stripped'}
                              </span>
                            </div>
                            <span className="text-[11px] text-[#afa48f] block">
                              Origin:{' '}
                              {FACTION_TEMPLATES[hostage.originFactionId]?.name ??
                                hostage.originFactionId}
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {resolvedHostageFeedDragonId && (
                            <button
                              type="button"
                              onClick={() =>
                                onFeedHostageToDragon(hostage.id, resolvedHostageFeedDragonId)
                              }
                              className="arcade-btn arcade-btn-crimson px-2.5 py-1 text-[8px]"
                            >
                              Feed Dragon (+{feastXp} XP)
                            </button>
                          )}
                          {hostage.hasTiara && (
                            <button
                              type="button"
                              onClick={() => onStripHostageRegalia(hostage.id)}
                              className="arcade-btn arcade-btn-gold px-2.5 py-1 text-[8px]"
                            >
                              Strip (+5G)
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onRansomHostage(hostage.id)}
                            className="arcade-btn arcade-btn-emerald px-2.5 py-1 text-[8px]"
                          >
                            Ransom (+120S)
                          </button>
                          {settlement.royalCourt.length > 0 && (
                            <button
                              type="button"
                              disabled={settlement.treasury.silverCoins < 50}
                              onClick={() =>
                                onWedRoyals(settlement.royalCourt[0].id, hostage.id, true)
                              }
                              className="arcade-btn arcade-btn-sky px-2.5 py-1 text-[8px]"
                            >
                              Force-Wed (50S)
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Column 2 (4 Cols): Right-Hand Weapon & Armour Forge + Left-Hand Elemental Relic Forge */}
          <div className="col-span-4 space-y-4">
            {/* Forge Recipient Selector */}
            <div className="p-3 arcade-panel flex items-center justify-between gap-3 text-xs">
              <span className="font-arcade text-[8px] text-amber-300 uppercase whitespace-nowrap">
                RECIPIENT:
              </span>
              <select
                aria-label="Select Armory Recipient"
                value={forgeRecipientId}
                onChange={(e) => setForgeRecipientId(e.target.value)}
                className="flex-1 p-1.5 bg-[#0d0a1a] border-2 border-[#453a63] text-xs text-[#f8f1dc]"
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
            <div className="p-4 arcade-panel space-y-3">
              <div className="flex items-center justify-between gap-3 border-b border-[#3a2f59] pb-2">
                <div>
                  <h2 className="font-arcade text-[10px] text-amber-300 uppercase">
                    WEAPON &amp; ARMOUR FORGE
                  </h2>
                  <span className="text-xs text-[#afa48f] block mt-0.5">
                    {WEAPON_CATALOG[forgeRightWeapon].name} · {MATERIAL_CATALOG[forgeRightMaterial].name}
                  </span>
                </div>
                <div className="w-26 h-16 arcade-screen-bezel overflow-hidden shrink-0">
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
                  <label className="text-[#afa48f] block mb-1" htmlFor="forge-rh-weapon">
                    Right-Hand Weapon
                  </label>
                  <select
                    id="forge-rh-weapon"
                    value={forgeRightWeapon}
                    onChange={(e) => {
                      setForgeRightWeapon(e.target.value as WeaponSlotId);
                      setForgeReplayKey((k) => k + 1);
                    }}
                    className="w-full p-1.5 bg-[#0d0a1a] border-2 border-[#453a63] text-[#f8f1dc]"
                  >
                    {Object.values(WEAPON_CATALOG).map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} (Dmg {w.baseDamage} · Reach +{w.reachBonus})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[#afa48f] block mb-1" htmlFor="forge-rh-mat">
                    Metallurgy / Bone Tier
                  </label>
                  <select
                    id="forge-rh-mat"
                    value={forgeRightMaterial}
                    onChange={(e) => {
                      setForgeRightMaterial(e.target.value as MaterialSlotId);
                      setForgeReplayKey((k) => k + 1);
                    }}
                    className="w-full p-1.5 bg-[#0d0a1a] border-2 border-[#453a63] text-[#f8f1dc]"
                  >
                    {Object.values(MATERIAL_CATALOG).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.powerMultiplier}x Power · {m.weightMultiplier}x Wt)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[#afa48f] block mb-1" htmlFor="forge-armour">
                    Rider Armour
                  </label>
                  <select
                    id="forge-armour"
                    value={forgeArmour}
                    onChange={(e) => setForgeArmour(e.target.value as ArmourSlotId)}
                    className="w-full p-1.5 bg-[#0d0a1a] border-2 border-[#453a63] text-[#f8f1dc]"
                  >
                    {Object.values(ARMOUR_CATALOG).map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} (+{a.poiseBonus} Poise · {a.baseWeight}wt)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[#afa48f] block mb-1" htmlFor="forge-helmet">
                    Helmet / Regalia
                  </label>
                  <select
                    id="forge-helmet"
                    value={forgeHelmet}
                    onChange={(e) => setForgeHelmet(e.target.value as HelmetSlotId)}
                    className="w-full p-1.5 bg-[#0d0a1a] border-2 border-[#453a63] text-[#f8f1dc]"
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

              <div className="p-2 arcade-subpanel text-[11px] text-[#d4c8ae] flex items-center justify-between">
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
                className="w-full arcade-btn arcade-btn-gold py-2 text-[9px]"
              >
                Forge &amp; Equip Right-Hand Gear
              </button>
            </div>

            {/* Left-Hand Elemental Relic Forge */}
            <div className="p-4 arcade-panel space-y-3">
              <div className="flex items-center justify-between gap-3 border-b border-[#3a2f59] pb-2">
                <div>
                  <h2 className="font-arcade text-[10px] text-sky-300 uppercase">
                    LEFT-HAND RELIC FORGE
                  </h2>
                  <span className="text-xs text-[#afa48f] block mt-0.5">
                    {forgeLeftElement} {LEFT_HAND_CATALOG[forgeLeftForm].name}
                  </span>
                </div>
                <div className="w-26 h-16 arcade-screen-bezel overflow-hidden shrink-0">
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
                  <label className="text-[#afa48f] block mb-1" htmlFor="forge-lh-form">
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
                    className="w-full p-1.5 bg-[#0d0a1a] border-2 border-[#453a63] text-[#f8f1dc]"
                  >
                    {Object.values(LEFT_HAND_CATALOG).map((lh) => (
                      <option key={lh.id} value={lh.id}>
                        {lh.name} ({lh.focusCost} FO)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[#afa48f] block mb-1" htmlFor="forge-lh-elem">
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
                    className="w-full p-1.5 bg-[#0d0a1a] border-2 border-[#453a63] text-[#f8f1dc]"
                  >
                    {Object.values(GEM_CATALOG).map((g) => (
                      <option key={g.id} value={g.element}>
                        {formatGemElementLabel(g.element)} ({settlement.treasury.gems[g.id]})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[#afa48f] block mb-1" htmlFor="forge-lh-mat">
                    Frame Tier
                  </label>
                  <select
                    id="forge-lh-mat"
                    aria-label="Frame Material"
                    value={forgeLeftMaterial}
                    onChange={(e) => {
                      setForgeLeftMaterial(e.target.value as MaterialSlotId);
                      setForgeReplayKey((k) => k + 1);
                    }}
                    className="w-full p-1.5 bg-[#0d0a1a] border-2 border-[#453a63] text-[#f8f1dc]"
                  >
                    {Object.values(MATERIAL_CATALOG).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.weightMultiplier}x wt)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="p-2 arcade-subpanel text-[11px] text-[#d4c8ae]">
                Requires 1 {formatGemElementLabel(forgeLeftElement)} Gem + {MATERIAL_CATALOG[forgeLeftMaterial].name}{' '}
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
                className="w-full arcade-btn arcade-btn-cobalt py-2 text-[9px]"
              >
                Forge &amp; Equip Left-Hand Relic
              </button>
            </div>
          </div>

          {/* Column 3 (4 Cols): Lair Treasury Inventory */}
          <div className="col-span-4 space-y-4">
            <div className="p-4 arcade-panel space-y-3">
              <div className="flex items-center justify-between border-b border-[#3a2f59] pb-2">
                <div>
                  <h2 className="font-arcade text-[10px] text-amber-300 uppercase">
                    TREASURY &amp; HOARD VAULT
                  </h2>
                  <p className="text-xs text-[#afa48f] mt-0.5">
                    Metals, Elemental Gems, Pastured Sheep, Bulk Bone &amp; Sovereign Crowns.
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
                    className="p-2 arcade-subpanel flex items-center gap-2.5 text-xs"
                  >
                    <div className="w-14 h-11 arcade-screen-bezel overflow-hidden shrink-0">
                      <SandResourceSpriteStage
                        item={entry.item}
                        width={64}
                        height={48}
                      />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[11px] text-[#afa48f] block truncate">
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
                <span className="font-arcade text-[8px] text-amber-200 uppercase block">
                  8 ELEMENTAL MAGIC GEMS
                </span>
                <div className="grid grid-cols-4 gap-1.5">
                  {Object.values(GEM_CATALOG).map((gem) => {
                    const count = settlement.treasury.gems[gem.id];
                    return (
                      <div
                        key={gem.id}
                        className="p-1.5 arcade-subpanel text-center space-y-1"
                      >
                        <div className="w-full h-10 arcade-screen-bezel overflow-hidden">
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
                        <span className="text-[10px] font-semibold text-[#f8f1dc] block truncate">
                          {formatGemElementLabel(gem.element)}
                        </span>
                        <span className="text-xs font-mono font-bold text-amber-300 block">
                          ×{count}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 3. Secondary Crafting Ingredients & Sovereign Crowns Registry */}
              <div className="space-y-1.5 pt-2 border-t border-[#3a2f59]">
                <span className="font-arcade text-[8px] text-amber-200 uppercase block">
                  INGREDIENTS &amp; CROWN VAULT
                </span>
                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  {(Object.keys(INGREDIENT_CATALOG) as IngredientSlotId[]).map((ingId) => {
                    const ing = INGREDIENT_CATALOG[ingId];
                    return (
                      <div
                        key={ingId}
                        className="p-2 arcade-subpanel flex items-center justify-between"
                      >
                        <span className="text-[#f8f1dc]">{ing.name}</span>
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
                        className="p-2 arcade-subpanel border-amber-500/60 flex items-center gap-2.5 text-xs"
                      >
                        <div className="w-12 h-10 arcade-screen-bezel overflow-hidden shrink-0">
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
                          <span className="text-[10px] font-mono text-[#afa48f] block">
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
