/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon Joust — Forged Draconic Metallurgy & Jousting Heraldry Lair Command Dashboard
 *
 * Implements the locked 100vh 16:9 Stage-and-Ledger architecture:
 *   - Top-Left Lair Crest (riveted blackened-iron & forged-gold placard with talon brackets)
 *   - Top-Right Lance Tab Rail (shield-crest tabs hung on a forged lance rail with LB/RB diamond tags)
 *   - Left ~48% Open Backdrop Stage (carved isometric 2×4 stepped basalt cliff formation dais with
 *     inlaid brass flight-rings, element-reactive spotlight cone, and upright pixel-art sprites)
 *   - Right ~52% Chamfered Iron & Forged-Gold Ledgers (Unit Inspector & Belly Hoard with brass ribcage
 *     gauge, Sky Routes with asymmetric spear-tipped lance pennants, Hatchery/Ossuary, Court/Armory)
 *   - Bottom Full-Width Riveted Iron-and-Gold Treasury Footer Bar
 */

import React, { useEffect, useMemo, useState } from 'react';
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
  LEFT_HAND_PIXELFX,
  WEAPON_PIXELFX,
} from '../game/pixelfxMaps';
import {
  FeudalRank,
  resolveRoyalMatrixIdentity,
} from '../engine/entities/RoyalMatrixAndAuras';
import { getGemElementPalette } from '../game/customJoustPixelFx';
import {
  calculateCastleWeeklyTax,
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
  ColorSlotId,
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
  RiderLoadout,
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
  onOpenMatrixInspector?: () => void;
  onLaunchManualSortieToSettlement?: (target: LairOrCastle) => void;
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
  onSireRoyalHeir?: (parentAId: string, parentBId: string) => void;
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

/**
 * Returns element-reactive spotlight beam and brass flight-ring floor colors
 * for the active dragon perch on the open basalt cliff dais.
 */
function getElementSpotlightTheme(colorSlot?: ColorSlotId): {
  coneGradient: string;
  ringFill: string;
  ringBorder: string;
  badgeText: string;
} {
  switch (colorSlot) {
    case 'Y-C01': // Red / Fire
    case 'Y-P02': // Hellfire
      return {
        coneGradient:
          'linear-gradient(180deg, rgba(217, 68, 38, 0.28) 0%, rgba(212, 155, 42, 0.12) 65%, rgba(0, 0, 0, 0) 100%)',
        ringFill: 'radial-gradient(ellipse at center, rgba(217, 68, 38, 0.42) 0%, rgba(122, 35, 29, 0.16) 62%, transparent 100%)',
        ringBorder: '#E06B3C',
        badgeText: 'EMBER-CRIMSON FORGE LIGHT',
      };
    case 'Y-C02': // Blue / Frost
      return {
        coneGradient:
          'linear-gradient(180deg, rgba(104, 181, 214, 0.26) 0%, rgba(30, 78, 92, 0.12) 65%, rgba(0, 0, 0, 0) 100%)',
        ringFill: 'radial-gradient(ellipse at center, rgba(104, 181, 214, 0.38) 0%, rgba(30, 78, 92, 0.16) 62%, transparent 100%)',
        ringBorder: '#7AC0DC',
        badgeText: 'ALPINE FROST-SLATE LIGHT',
      };
    case 'Y-C03': // Yellow / Lightning
      return {
        coneGradient:
          'linear-gradient(180deg, rgba(252, 228, 156, 0.28) 0%, rgba(74, 134, 160, 0.14) 65%, rgba(0, 0, 0, 0) 100%)',
        ringFill: 'radial-gradient(ellipse at center, rgba(252, 228, 156, 0.42) 0%, rgba(45, 111, 130, 0.2) 62%, transparent 100%)',
        ringBorder: '#FCE49C',
        badgeText: 'STORM-GOLD & SLATE CRACKLE',
      };
    case 'Y-C04': // Green / Venom-Acid
      return {
        coneGradient:
          'linear-gradient(180deg, rgba(114, 176, 74, 0.25) 0%, rgba(45, 92, 52, 0.12) 65%, rgba(0, 0, 0, 0) 100%)',
        ringFill: 'radial-gradient(ellipse at center, rgba(114, 176, 74, 0.36) 0%, rgba(39, 84, 53, 0.16) 62%, transparent 100%)',
        ringBorder: '#84B858',
        badgeText: 'ALCHEMICAL VERDIGRIS LIGHT',
      };
    case 'Y-M03': // Metal Dragon
      return {
        coneGradient:
          'linear-gradient(180deg, rgba(255, 242, 194, 0.3) 0%, rgba(212, 155, 42, 0.15) 65%, rgba(0, 0, 0, 0) 100%)',
        ringFill: 'radial-gradient(ellipse at center, rgba(252, 228, 156, 0.44) 0%, rgba(140, 98, 22, 0.2) 62%, transparent 100%)',
        ringBorder: '#FCE49C',
        badgeText: 'FORGE-AMBER & WHITE-GOLD RIM',
      };
    default:
      return {
        coneGradient:
          'linear-gradient(180deg, rgba(212, 155, 42, 0.26) 0%, rgba(140, 98, 22, 0.11) 65%, rgba(0, 0, 0, 0) 100%)',
        ringFill: 'radial-gradient(ellipse at center, rgba(212, 155, 42, 0.38) 0%, rgba(69, 46, 10, 0.18) 62%, transparent 100%)',
        ringBorder: '#D49B2A',
        badgeText: 'SOVEREIGN BRASS HEARTH LIGHT',
      };
  }
}

export const LairDashboard: React.FC<LairDashboardProps> = ({
  settlement,
  allSettlements,
  factions,
  crowns,
  initialTab = 'TAB_GARRISON_MONSTERS_FERRY',
  onClose,
  onOpenMatrixInspector,
  onLaunchManualSortieToSettlement,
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
  onSireRoyalHeir,
  onStripHostageRegalia,
  onRansomHostage,
  onFeedHostageToDragon,
  onForgeLeftHandRelic,
  onForgeRightHandWeapon,
}) => {
  const [activeTab, setActiveTab] = useState<LairDashboardTabId>(initialTab);
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number>(0);
  const [selectedWingmanId, setSelectedWingmanId] = useState<string | null>(null);
  const [ferryFeedback, setFerryFeedback] = useState<{
    dragonName: string;
    targetId: string;
    targetName: string;
  } | null>(null);

  const spec = LAIR_ARCHETYPE_CATALOG[settlement.archetypeId];
  const maxActiveWave = Math.max(2, Math.min(4, spec.maxDragons)) as 2 | 3 | 4;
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

  // Active dragon & selected wingman on the Basalt Formation Dais
  const effectiveSlotIdx =
    selectedSlotIdx < settlement.garrisonDragons.length ? selectedSlotIdx : 0;
  const activeDragon: DragonEntity | null =
    settlement.garrisonDragons[effectiveSlotIdx] ?? settlement.garrisonDragons[0] ?? null;
  const selectedWingman =
    (selectedWingmanId
      ? settlement.monsterDefenders.find((m) => m.id === selectedWingmanId)
      : null) ?? null;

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
  const [forgePreviewFocus, setForgePreviewFocus] = useState<'RELIC' | 'WEAPON'>('RELIC');
  const [forgeReplayKey, setForgeReplayKey] = useState<number>(0);

  // Sync local selection when switching settlements
  useEffect(() => {
    setSelectedSlotIdx(0);
    setSelectedWingmanId(null);
    setFerryFeedback(null);
  }, [settlement.id]);

  // Sync forge controls when switching recipient between Sovereign Knight & Royal Court
  useEffect(() => {
    const targetLoadout =
      forgeRecipientId !== 'KNIGHT'
        ? settlement.royalCourt.find((r) => r.id === forgeRecipientId)?.loadout ??
          playerFaction.knight.loadout
        : playerFaction.knight.loadout;
    setForgeLeftForm(targetLoadout.leftHandForm);
    setForgeLeftElement(targetLoadout.leftHandElement);
    setForgeLeftMaterial(targetLoadout.leftHandMaterial);
    setForgeRightWeapon(targetLoadout.weapon);
    setForgeRightMaterial(targetLoadout.weaponMaterial);
    setForgeArmour(targetLoadout.armour);
    setForgeHelmet(targetLoadout.helmet);
    setForgeReplayKey((k) => k + 1);
  }, [forgeRecipientId, settlement.id]);

  // Keyboard shoulder bumper cycling (LB / RB via '[' and ']')
  const tabOrder: LairDashboardTabId[] = [
    'TAB_GARRISON_MONSTERS_FERRY',
    'TAB_BREEDING_GENETICS',
    'TAB_DYNASTY_FORGE_INVENTORY',
  ];

  const cycleLanceTab = (dir: -1 | 1) => {
    const idx = tabOrder.indexOf(activeTab);
    const nextIdx = (idx + dir + tabOrder.length) % tabOrder.length;
    setActiveTab(tabOrder[nextIdx]);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '[') {
        cycleLanceTab(-1);
      } else if (e.key === ']') {
        cycleLanceTab(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const sire =
    settlement.garrisonDragons.find((d) => d.id === sireId) ??
    settlement.garrisonDragons[0];
  const dam =
    settlement.garrisonDragons.find((d) => d.id === damId) ??
    settlement.garrisonDragons[1] ??
    settlement.garrisonDragons[0];

  const sireRoyal = useMemo(
    () =>
      sire && sire.bondedRoyalId
        ? settlement.royalCourt.find((r) => r.id === sire.bondedRoyalId) ?? null
        : null,
    [settlement.royalCourt, sire]
  );
  const damRoyal = useMemo(
    () =>
      dam && dam.bondedRoyalId
        ? settlement.royalCourt.find((r) => r.id === dam.bondedRoyalId) ?? null
        : null,
    [dam, settlement.royalCourt]
  );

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
      spec.incubationBonus,
      sireRoyal,
      damRoyal
    );
  }, [
    dam,
    damRoyal,
    settlement.archetypeId,
    settlement.cardinalRealm,
    sire,
    sireRoyal,
    spec.incubationBonus,
  ]);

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
      name: `${COLOR_CATALOG[topColor].name} ${BODY_CATALOG[topBody].name}`,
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

  const activeRecipientLoadout = useMemo(() => {
    if (forgeRecipientId !== 'KNIGHT') {
      const royal = settlement.royalCourt.find((r) => r.id === forgeRecipientId);
      if (royal) return royal.loadout;
    }
    return playerFaction.knight.loadout;
  }, [forgeRecipientId, playerFaction.knight.loadout, settlement.royalCourt]);

  const previewRecipientLoadout: RiderLoadout = useMemo(
    () => ({
      ...activeRecipientLoadout,
      helmet: forgeHelmet,
      helmetMaterial: forgeRightMaterial,
      armour: forgeArmour,
      armourMaterial: forgeRightMaterial,
      weapon: forgeRightWeapon,
      weaponMaterial: forgeRightMaterial,
      leftHandForm: forgeLeftForm,
      leftHandElement: forgeLeftElement,
      leftHandMaterial: forgeLeftMaterial,
    }),
    [
      activeRecipientLoadout,
      forgeArmour,
      forgeHelmet,
      forgeLeftElement,
      forgeLeftForm,
      forgeLeftMaterial,
      forgeRightMaterial,
      forgeRightWeapon,
    ]
  );

  const forgeElementHex =
    Object.values(GEM_CATALOG).find((g) => g.element === forgeLeftElement)?.hex ?? '#38bdf8';
  const forgeElementPalette = useMemo(
    () => getGemElementPalette(forgeLeftElement),
    [forgeLeftElement]
  );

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
    return { count: settlement.treasury.bulkDragonBone, label: 'Bulk Bone', needed };
  };

  // Spotlight theme derived from the currently highlighted dragon on the basalt cliff dais
  const spotlightDragonColor: ColorSlotId | undefined =
    activeTab === 'TAB_BREEDING_GENETICS'
      ? predictedOffspringPreview?.color ?? sire?.color
      : activeDragon?.color;
  const spotlightTheme = getElementSpotlightTheme(spotlightDragonColor);

  // Active dragon rider & range calculations for Tab 1 Inspector & Sky Routes
  const activeBondedRoyal = activeDragon
    ? settlement.royalCourt.find((r) => r.id === activeDragon.bondedRoyalId) ?? null
    : null;
  const activeRiderLoadout = activeDragon
    ? activeBondedRoyal
      ? activeBondedRoyal.loadout
      : effectiveSlotIdx === settlement.garrisonDragons.length - 1
      ? playerFaction.knight.loadout
      : null
    : null;
  const activeReturnRange = activeDragon
    ? calculateReturnHexRange(
        activeDragon,
        activeRiderLoadout,
        hasCrownOfWest,
        hasCrownOfSouth
      )
    : 0;
  const activeFerryRange = activeReturnRange * 2;
  const activeStomachCap = activeDragon ? calculateStomachCapacity(activeDragon) : 12;
  const activeStomachWt = activeDragon
    ? calculateStomachCargoWeight(activeDragon.stomachCargo)
    : 0;

  // Cycle Helpers (replacing native <select> dropdowns)
  const unbondedRoyals = settlement.royalCourt.filter(
    (r) => r.rank !== 'BIO-02' && !r.bondedDragonId
  );
  const unbondedDragons = settlement.garrisonDragons.filter((d) => !d.bondedRoyalId);
  const resolvedBondRoyal =
    unbondedRoyals.find((r) => r.id === bondRoyalId) ?? unbondedRoyals[0] ?? null;
  const resolvedBondDragon =
    unbondedDragons.find((d) => d.id === bondDragonId) ?? unbondedDragons[0] ?? null;

  const activeForgeRecipientRoyal =
    forgeRecipientId !== 'KNIGHT'
      ? settlement.royalCourt.find((r) => r.id === forgeRecipientId) ?? null
      : null;
  const activeForgeRecipientIdentity = useMemo(
    () =>
      resolveRoyalMatrixIdentity(
        activeForgeRecipientRoyal ?? playerFaction.knight,
        previewRecipientLoadout,
        playerFaction.id
      ),
    [activeForgeRecipientRoyal, playerFaction.id, playerFaction.knight, previewRecipientLoadout]
  );

  // Adult court royals for marriage & royal heir breeding
  const adultCourtRoyals = settlement.royalCourt.filter((r) => r.rank !== 'BIO-02');
  const unwedCourtRoyals = adultCourtRoyals.filter((r) => !r.spouseId);
  const weddedPair = useMemo(() => {
    for (const r of adultCourtRoyals) {
      if (r.spouseId) {
        const spouse = adultCourtRoyals.find((s) => s.id === r.spouseId);
        if (spouse) return [r, spouse] as const;
      }
    }
    if (adultCourtRoyals.length >= 2) {
      return [adultCourtRoyals[0], adultCourtRoyals[1]] as const;
    }
    return null;
  }, [adultCourtRoyals]);

  return (
    <div className="fixed inset-0 z-30 flex flex-col w-screen h-screen dj-backdrop overflow-hidden select-none">
      {/* =====================================================================
          TOP BAR: Top-Left Lair Crest Placard + Top-Right Lance Tab Rail
         ===================================================================== */}
      <header className="relative z-20 flex items-center justify-between px-5 pt-2.5 pb-1.5 shrink-0">
        {/* Top-Left Lair Crest: Riveted blackened-iron and forged-gold placard flanked by dragon-talon brackets */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative flex items-center gap-3 px-4 py-2 dj-panel">
            {/* Left Dragon-Talon SVG Bracket */}
            <svg
              width="14"
              height="38"
              viewBox="0 0 14 38"
              className="shrink-0"
              aria-hidden="true"
            >
              <path
                d="M13 1 L3 8 L1 19 L3 30 L13 37 L7 28 L5 19 L7 10 Z"
                fill="#D49B2A"
                stroke="#070605"
                strokeWidth="1.5"
              />
            </svg>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="dj-title-crest text-lg md:text-xl leading-none truncate">
                  {settlement.name.toUpperCase()}
                </h1>
                <span className="px-2 py-0.5 text-[11px] dj-plate-notched text-[#FCE49C] font-bold tracking-wider">
                  {spec.name.toUpperCase()}
                </span>
              </div>
              <div className="flex items-center gap-2 mt-1">
                <span className="dj-header-label text-xs text-[#E6C985]">
                  {settlement.cardinalRealm.toUpperCase()} · HEX ({settlement.hexQ}, {settlement.hexR})
                </span>
                <span className="text-[#8C6216]">•</span>
                <div className="flex items-center gap-1">
                  {allSettlements
                    .filter((s) => s.ownerFactionId === 'PLAYER')
                    .map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          onSelectSettlement(s.id);
                          setSelectedSlotIdx(0);
                        }}
                        className={`px-2 py-0.5 text-xs dj-plate-notched cursor-pointer transition-all ${
                          s.id === settlement.id
                            ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                            : 'text-[#9E927E] hover:text-[#F4EDE0]'
                        }`}
                      >
                        {s.name} ({s.garrisonDragons.length}/
                        {LAIR_ARCHETYPE_CATALOG[s.archetypeId].maxDragons})
                      </button>
                    ))}
                </div>
              </div>
            </div>

            {/* Right Dragon-Talon SVG Bracket */}
            <svg
              width="14"
              height="38"
              viewBox="0 0 14 38"
              className="shrink-0"
              aria-hidden="true"
            >
              <path
                d="M1 1 L11 8 L13 19 L11 30 L1 37 L7 28 L9 19 L7 10 Z"
                fill="#D49B2A"
                stroke="#070605"
                strokeWidth="1.5"
              />
            </svg>
          </div>
        </div>

        {/* Top-Right Lance Tab Rail: Crest-shield tabs hung along a horizontal forged lance rail */}
        <nav
          aria-label="Lair Manager Lance Rail"
          className="relative flex items-center gap-1.5 px-3 py-1.5"
        >
          {/* Horizontal Forged Lance Spear Shaft behind tabs */}
          <div
            className="absolute left-2 right-2 top-2.5 h-1.5 pointer-events-none"
            style={{
              background:
                'linear-gradient(180deg, #FCE49C 0%, #D49B2A 45%, #452E0A 100%)',
              borderTop: '1px solid #070605',
              borderBottom: '1px solid #070605',
            }}
          />

          <button
            type="button"
            onClick={() => cycleLanceTab(-1)}
            className="relative z-10 dj-diamond-tag"
            title="Previous Tab ([)"
          >
            LB
          </button>

          <button
            type="button"
            data-testid="lair-tab-1"
            onClick={() => setActiveTab('TAB_GARRISON_MONSTERS_FERRY')}
            className={`relative z-10 dj-lance-tab ${
              activeTab === 'TAB_GARRISON_MONSTERS_FERRY' ? 'dj-lance-tab-active' : ''
            }`}
          >
            <span>⚔</span>
            <span>
              GARRISON ({settlement.garrisonDragons.length}/{spec.maxDragons})
            </span>
          </button>

          <button
            type="button"
            data-testid="lair-tab-2"
            onClick={() => setActiveTab('TAB_BREEDING_GENETICS')}
            className={`relative z-10 dj-lance-tab ${
              activeTab === 'TAB_BREEDING_GENETICS' ? 'dj-lance-tab-active' : ''
            }`}
          >
            <span>🥚</span>
            <span>HATCHERY</span>
          </button>

          <button
            type="button"
            data-testid="lair-tab-3"
            onClick={() => setActiveTab('TAB_DYNASTY_FORGE_INVENTORY')}
            className={`relative z-10 dj-lance-tab ${
              activeTab === 'TAB_DYNASTY_FORGE_INVENTORY' ? 'dj-lance-tab-active' : ''
            }`}
          >
            <span>♛</span>
            <span>COURT &amp; ARMORY</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="relative z-10 dj-lance-tab text-[#E6C985] hover:text-[#FCE49C]"
          >
            <span>❖</span>
            <span>WORLD MAP</span>
          </button>

          <button
            type="button"
            onClick={() => cycleLanceTab(1)}
            className="relative z-10 dj-diamond-tag"
            title="Next Tab (])"
          >
            RB
          </button>
        </nav>
      </header>

      {/* =====================================================================
          MAIN ASYMMETRIC STAGE-AND-LEDGER WORKSPACE (Locked 100vh, No Scroll)
         ===================================================================== */}
      <div className="relative z-10 flex-1 grid grid-cols-12 gap-4 px-5 py-2 min-h-0 overflow-hidden">
        {/* =================================================================
            LEFT ~48% OPEN BACKDROP STAGE: Carved 2×4 Basalt Cliff Formation Dais
           ================================================================= */}
        <section
          aria-label="Basalt Cliff Formation Stage"
          className="col-span-6 relative flex flex-col justify-between min-h-0 px-2 py-1"
        >
          {/* Element-Reactive Spotlight Cone Projected from Above */}
          <div
            className="pointer-events-none absolute inset-x-10 top-0 bottom-10 transition-all duration-300"
            style={{
              background: spotlightTheme.coneGradient,
              clipPath: 'polygon(35% 0%, 65% 0%, 96% 100%, 4% 100%)',
            }}
          />

          {/* Stage Header Banner (Floating Directly Over the Open Backdrop) */}
          <div className="relative z-10 flex items-center justify-between px-2">
            <div>
              <span className="dj-header-label text-xs tracking-widest block">
                {activeTab === 'TAB_GARRISON_MONSTERS_FERRY'
                  ? 'BASALT CLIFF FORMATION DAIS · 2×4 AERIAL GAUNTLET'
                  : activeTab === 'TAB_BREEDING_GENETICS'
                  ? 'BASALT SPLICE ALTAR · SIRE × OFFSPRING × DAM'
                  : 'ROYAL PAVILION & ANVIL DAIS · COURT & CAPTIVES'}
              </span>
              <span className="text-xs text-[#9E927E]">
                {spotlightTheme.badgeText}
              </span>
            </div>

            <span className="px-2.5 py-0.5 text-xs dj-plate-notched text-[#E6C985] tabular-nums">
              {activeTab === 'TAB_GARRISON_MONSTERS_FERRY'
                ? `${settlement.garrisonDragons.length}/${spec.maxDragons} DRAGONS · ${settlement.monsterDefenders.length}/${spec.maxMonsters} WINGMEN`
                : activeTab === 'TAB_BREEDING_GENETICS'
                ? `${settlement.hatcheryEggs.length}/${spec.maxEggs} EGGS · ${settlement.cryptRemains.length} REMAINS`
                : `${settlement.royalCourt.length}/${spec.maxRoyals} ROYALS · ${settlement.hostages.length}/${spec.maxHostages} CAPTIVES`}
            </span>
          </div>

          {/* ---------------------------------------------------------------
              TAB 1 STAGE: 2×4 Stepped Basalt Cliff Formation Dais
             --------------------------------------------------------------- */}
          {activeTab === 'TAB_GARRISON_MONSTERS_FERRY' && (
            <div className="relative z-10 flex-1 flex flex-col justify-center gap-3 my-1 min-h-0">
              {/* UPPER BASALT TIER: 4 Garrison Dragon Perches (Waves W1-W4) */}
              <div className="relative pt-2 pb-4 px-3">
                {/* Carved Stepped Basalt Ledge SVG Underlay */}
                <div
                  className="pointer-events-none absolute inset-x-1 bottom-0 h-16"
                  style={{
                    clipPath:
                      'polygon(4% 0%, 96% 0%, 100% 38%, 95% 100%, 5% 100%, 0% 38%)',
                    background:
                      'linear-gradient(180deg, #27221E 0%, #181512 52%, #0D0B09 100%)',
                    borderTop: '2px solid #8C6216',
                    boxShadow: '0 8px 18px rgba(7, 6, 5, 0.92)',
                  }}
                />

                <div className="relative z-10 grid grid-cols-4 gap-2.5">
                  {Array.from({ length: 4 }).map((_, slotIdx) => {
                    const dragon = settlement.garrisonDragons[slotIdx];
                    const isAllowedSlot = slotIdx < spec.maxDragons;
                    const isSelected =
                      selectedWingmanId === null && effectiveSlotIdx === slotIdx && Boolean(dragon);
                    const bondedRoyal = dragon
                      ? settlement.royalCourt.find((r) => r.id === dragon.bondedRoyalId)
                      : null;
                    const riderLoadout = dragon
                      ? bondedRoyal
                        ? bondedRoyal.loadout
                        : slotIdx === settlement.garrisonDragons.length - 1
                        ? playerFaction.knight.loadout
                        : null
                      : null;

                    return (
                      <div
                        key={`dais-dragon-slot-${slotIdx}`}
                        onClick={() => {
                          if (dragon) {
                            setSelectedWingmanId(null);
                            setSelectedSlotIdx(slotIdx);
                          }
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if ((e.key === 'Enter' || e.key === ' ') && dragon) {
                            setSelectedWingmanId(null);
                            setSelectedSlotIdx(slotIdx);
                          }
                        }}
                        className={`relative flex flex-col items-center justify-end h-40 pt-1 pb-2 cursor-pointer transition-transform ${
                          isSelected ? '-translate-y-1' : 'hover:-translate-y-0.5'
                        }`}
                      >
                        {/* Element-Reactive Spotlight Beam on Active Perch */}
                        {isSelected && (
                          <div
                            className="pointer-events-none absolute -top-6 inset-x-1 bottom-2"
                            style={{
                              background: spotlightTheme.coneGradient,
                              clipPath: 'polygon(22% 0%, 78% 0%, 100% 100%, 0% 100%)',
                            }}
                          />
                        )}

                        {/* Wave Number & Status Crest */}
                        <div className="relative z-20 flex items-center justify-between w-full px-1.5 mb-auto">
                          <span
                            className={`px-1.5 py-0.5 text-[10px] dj-plate-notched font-bold ${
                              isSelected
                                ? 'border-[#FCE49C] text-[#FCE49C]'
                                : 'text-[#E6C985]'
                            }`}
                          >
                            W{slotIdx + 1}
                          </span>
                          {dragon && (
                            <span className="px-1.5 py-0.5 text-[10px] dj-plate-notched text-[#F4EDE0] tabular-nums">
                              Lv.{dragon.level}
                            </span>
                          )}
                        </div>

                        {/* Upright Pixel-Art Dragon & Rider Sprite */}
                        <div className="relative z-20 w-full h-24 flex items-center justify-center">
                          {dragon ? (
                            <SandDragonSpriteStage
                              dragon={dragon}
                              loadout={riderLoadout}
                              royal={bondedRoyal}
                              width={148}
                              height={92}
                              showBreathFx={isSelected}
                              className="w-full h-full pixelated"
                            />
                          ) : (
                            <span className="dj-header-label text-[10px] text-[#9E927E]/65">
                              {isAllowedSlot ? 'OPEN ROOST' : 'LOCKED TIER'}
                            </span>
                          )}
                        </div>

                        {/* Grounded Contact Shadow + Inlaid Brass Flight-Ring on Basalt Floor */}
                        <div
                          className="relative z-10 w-11/12 h-6 -mt-2 flex items-center justify-center"
                          style={{
                            borderRadius: '50%',
                            background: isSelected
                              ? spotlightTheme.ringFill
                              : 'radial-gradient(ellipse at center, rgba(11, 9, 8, 0.85) 0%, rgba(25, 22, 19, 0.45) 70%, transparent 100%)',
                            border: isSelected
                              ? `2px solid ${spotlightTheme.ringBorder}`
                              : isAllowedSlot
                              ? '1.5px solid #8C6216'
                              : '1px dashed #3A3530',
                            boxShadow: 'inset 0 0 0 2px #070605, 0 2px 4px #070605',
                          }}
                        >
                          <span className="text-[11px] font-bold text-[#F4EDE0] truncate px-2">
                            {dragon ? dragon.name : isAllowedSlot ? 'Empty Ring' : '—'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* LOWER BASALT TIER: 4 Wave-Paired Wingman Garrison Rings (W1–W4) */}
              <div className="relative pt-1 pb-3 px-5">
                <div
                  className="pointer-events-none absolute inset-x-3 bottom-0 h-13"
                  style={{
                    clipPath:
                      'polygon(3% 0%, 97% 0%, 100% 42%, 96% 100%, 4% 100%, 0% 42%)',
                    background:
                      'linear-gradient(180deg, #211C18 0%, #14110F 55%, #090807 100%)',
                    borderTop: '1.5px solid #8C6216',
                    boxShadow: '0 8px 16px rgba(7, 6, 5, 0.95)',
                  }}
                />

                <div className="relative z-10 grid grid-cols-4 gap-2.5">
                  {([1, 2, 3, 4] as const).map((waveSlot) => {
                    const isAllowedWave = waveSlot <= maxActiveWave && spec.maxMonsters > 0;
                    const waveWingmen = settlement.monsterDefenders.filter(
                      (m) => m.assignedWaveSlot === waveSlot
                    );
                    const ringHasSelected = waveWingmen.some((m) => m.id === selectedWingmanId);
                    const isMoveTarget =
                      Boolean(selectedWingman) &&
                      isAllowedWave &&
                      selectedWingman!.assignedWaveSlot !== waveSlot;
                    const primaryMon =
                      waveWingmen.find((m) => m.id === selectedWingmanId) ?? waveWingmen[0] ?? null;

                    const handleRingClick = () => {
                      if (!isAllowedWave) return;
                      if (selectedWingman && selectedWingman.assignedWaveSlot !== waveSlot) {
                        // Move selected wingman directly into this garrison wave ring
                        onAssignMonsterWaveSlot(selectedWingman.id, waveSlot);
                        return;
                      }
                      if (waveWingmen.length > 0) {
                        if (ringHasSelected && waveWingmen.length > 1) {
                          const curIdx = waveWingmen.findIndex((m) => m.id === selectedWingmanId);
                          const nextMon = waveWingmen[(curIdx + 1) % waveWingmen.length];
                          setSelectedWingmanId(nextMon.id);
                        } else {
                          setSelectedWingmanId(waveWingmen[0].id);
                        }
                      }
                    };

                    return (
                      <div
                        key={`dais-wingman-wave-${waveSlot}`}
                        onClick={handleRingClick}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            handleRingClick();
                          }
                        }}
                        title={
                          isMoveTarget
                            ? `Move ${selectedWingman?.name} to Wave ${waveSlot} ring`
                            : primaryMon
                            ? `${primaryMon.name} (Wave ${waveSlot}) — click to select, then click any W1–W${maxActiveWave} ring to move`
                            : isAllowedWave
                            ? `Wave ${waveSlot} Wingman Ring`
                            : 'Locked Tier'
                        }
                        className={`relative flex flex-col items-center justify-end h-28 pt-1 pb-1.5 cursor-pointer transition-transform ${
                          ringHasSelected ? '-translate-y-1' : 'hover:-translate-y-0.5'
                        }`}
                      >
                        <div className="relative z-20 flex items-center justify-between w-full px-1.5 mb-auto">
                          <span
                            className={`px-1.5 py-0.5 text-[9px] dj-plate-notched font-bold ${
                              ringHasSelected
                                ? 'border-[#FCE49C] text-[#FCE49C]'
                                : isMoveTarget
                                ? 'border-[#87C4D8] text-[#87C4D8]'
                                : 'text-[#9E927E]'
                            }`}
                          >
                            W{waveSlot} RING
                          </span>
                          {waveWingmen.length > 0 && (
                            <span className="px-1.5 py-0.5 text-[9px] dj-plate-notched text-[#FCE49C] tabular-nums">
                              {waveWingmen.length > 1 ? `×${waveWingmen.length}` : 'READY'}
                            </span>
                          )}
                        </div>

                        <div className="relative z-20 w-full h-16 flex items-center justify-center gap-0.5">
                          {waveWingmen.length > 0 ? (
                            waveWingmen.slice(0, 2).map((mon) => (
                              <div
                                key={mon.id}
                                onClick={(e) => {
                                  if (
                                    !selectedWingman ||
                                    selectedWingman.assignedWaveSlot === waveSlot
                                  ) {
                                    e.stopPropagation();
                                    setSelectedWingmanId(mon.id);
                                  }
                                }}
                                className={`h-16 flex items-center justify-center ${
                                  waveWingmen.length > 1 ? 'w-1/2' : 'w-full'
                                } ${
                                  mon.id === selectedWingmanId
                                    ? 'drop-shadow-[0_0_4px_rgba(252,228,156,0.7)]'
                                    : ''
                                }`}
                              >
                                <SandMonsterSpriteStage
                                  monster={mon}
                                  width={waveWingmen.length > 1 ? 64 : 104}
                                  height={64}
                                  className="w-full h-full pixelated"
                                />
                              </div>
                            ))
                          ) : (
                            <span
                              className={`dj-header-label text-[9px] text-center px-1 ${
                                isMoveTarget ? 'text-[#87C4D8]' : 'text-[#9E927E]/55'
                              }`}
                            >
                              {isMoveTarget
                                ? `MOVE → W${waveSlot}`
                                : isAllowedWave
                                ? 'WINGMAN RING'
                                : 'LOCKED'}
                            </span>
                          )}
                        </div>

                        <div
                          className="relative z-10 w-11/12 h-5 -mt-1 flex items-center justify-center"
                          style={{
                            borderRadius: '50%',
                            background: ringHasSelected
                              ? 'radial-gradient(ellipse at center, rgba(212, 155, 42, 0.42) 0%, rgba(11, 9, 8, 0.8) 72%, transparent 100%)'
                              : isMoveTarget
                              ? 'radial-gradient(ellipse at center, rgba(45, 111, 130, 0.42) 0%, rgba(11, 9, 8, 0.8) 72%, transparent 100%)'
                              : 'radial-gradient(ellipse at center, rgba(11, 9, 8, 0.85) 0%, rgba(25, 22, 19, 0.45) 70%, transparent 100%)',
                            border: ringHasSelected
                              ? '2px solid #FCE49C'
                              : isMoveTarget
                              ? '1.5px dashed #87C4D8'
                              : isAllowedWave
                              ? '1.5px solid #6E4D14'
                              : '1px dashed #3A3530',
                          }}
                        >
                          <span className="text-[10px] text-[#E6C985] truncate px-1.5">
                            {primaryMon
                              ? waveWingmen.length > 1
                                ? `${primaryMon.name} +${waveWingmen.length - 1}`
                                : primaryMon.name
                              : isMoveTarget
                              ? `Drop in W${waveSlot}`
                              : isAllowedWave
                              ? 'Unassigned'
                              : '—'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ---------------------------------------------------------------
              TAB 2 STAGE: Stepped Basalt Breeding Altar & Egg/Ossuary Pedestals
             --------------------------------------------------------------- */}
          {activeTab === 'TAB_BREEDING_GENETICS' && (
            <div className="relative z-10 flex-1 flex flex-col justify-center gap-3 my-1 min-h-0">
              {/* UPPER BASALT TIER: Sire Perch (Left) × Predicted Offspring Altar (Center) × Dam Perch (Right) */}
              <div className="relative pt-2 pb-4 px-3">
                <div
                  className="pointer-events-none absolute inset-x-1 bottom-0 h-16"
                  style={{
                    clipPath:
                      'polygon(4% 0%, 96% 0%, 100% 38%, 95% 100%, 5% 100%, 0% 38%)',
                    background:
                      'linear-gradient(180deg, #27221E 0%, #181512 52%, #0D0B09 100%)',
                    borderTop: '2px solid #8C6216',
                    boxShadow: '0 8px 18px rgba(7, 6, 5, 0.92)',
                  }}
                />

                <div className="relative z-10 grid grid-cols-3 gap-3">
                  {/* Sire Perch */}
                  <div className="relative flex flex-col items-center justify-end h-42 pb-2">
                    <div className="flex items-center justify-between w-full px-2 mb-auto">
                      <span className="px-2 py-0.5 text-[10px] dj-plate-notched text-[#E6C985] font-bold">
                        SIRE (A)
                      </span>
                      {sireRoyal ? (
                        (() => {
                          const sId = resolveRoyalMatrixIdentity(
                            sireRoyal,
                            sireRoyal.loadout,
                            sireRoyal.originFactionId
                          );
                          return (
                            <span
                              className="px-1.5 py-0.5 text-[9px] dj-plate-notched font-bold inline-flex items-center gap-1"
                              style={{ borderColor: sId.primaryHex, color: sId.primaryHex }}
                            >
                              <span
                                className="inline-block w-2 h-2"
                                style={{ backgroundColor: sId.primaryHex }}
                              />
                              {sId.raceName} · {formatGemElementLabel(sId.nativeGemElement)}
                            </span>
                          );
                        })()
                      ) : sire ? (
                        <span className="text-[11px] text-[#FCE49C] tabular-nums">
                          Lv.{sire.level} ({calculateDragonScale(sire.level)}x)
                        </span>
                      ) : null}
                    </div>
                    <div className="w-full h-26 flex items-center justify-center">
                      {sire ? (
                        <SandDragonSpriteStage
                          dragon={sire}
                          loadout={sireRoyal?.loadout ?? null}
                          royal={sireRoyal}
                          width={168}
                          height={98}
                          facing={1}
                        />
                      ) : (
                        <span className="text-xs text-[#9E927E]">No Sire</span>
                      )}
                    </div>
                    <div
                      className="w-11/12 h-6 -mt-1 flex items-center justify-center"
                      style={{
                        borderRadius: '50%',
                        background:
                          'radial-gradient(ellipse at center, rgba(212, 155, 42, 0.25) 0%, rgba(11, 9, 8, 0.85) 75%)',
                        border: '1.5px solid #D49B2A',
                      }}
                    >
                      <span className="text-xs font-bold text-[#F4EDE0] truncate px-2">
                        {sire ? sire.name : 'Unselected'}
                      </span>
                    </div>
                  </div>

                  {/* Central Offspring Splice Altar */}
                  <div className="relative flex flex-col items-center justify-end h-42 pb-2 -translate-y-1">
                    <div
                      className="pointer-events-none absolute -top-6 inset-x-0 bottom-2"
                      style={{
                        background: spotlightTheme.coneGradient,
                        clipPath: 'polygon(20% 0%, 80% 0%, 100% 100%, 0% 100%)',
                      }}
                    />
                    <div className="relative z-20 flex items-center justify-between w-full px-2 mb-auto">
                      <span className="px-2 py-0.5 text-[10px] dj-plate-notched border-[#FCE49C] text-[#FCE49C] font-bold">
                        SPLICE ALTAR
                      </span>
                      {geneticsReport && (
                        <span className="px-1.5 py-0.5 text-[10px] dj-plate-notched text-[#E6C985] tabular-nums">
                          {geneticsReport.incubationTurns}d Hatch
                        </span>
                      )}
                    </div>
                    <div className="relative z-20 w-full h-26 flex items-center justify-center">
                      {predictedOffspringPreview ? (
                        <SandDragonSpriteStage
                          dragon={predictedOffspringPreview}
                          width={168}
                          height={98}
                          facing={1}
                          showBreathFx={true}
                        />
                      ) : (
                        <span className="text-xs text-[#9E927E]">Awaiting Pair</span>
                      )}
                    </div>
                    <div
                      className="relative z-10 w-11/12 h-6 -mt-1 flex items-center justify-center"
                      style={{
                        borderRadius: '50%',
                        background: spotlightTheme.ringFill,
                        border: `2px solid ${spotlightTheme.ringBorder}`,
                      }}
                    >
                      <span className="text-xs font-bold text-[#FCE49C] truncate px-2">
                        {predictedOffspringPreview?.name ?? 'Predicted Offspring'}
                      </span>
                    </div>
                  </div>

                  {/* Dam Perch */}
                  <div className="relative flex flex-col items-center justify-end h-42 pb-2">
                    <div className="flex items-center justify-between w-full px-2 mb-auto">
                      <span className="px-2 py-0.5 text-[10px] dj-plate-notched text-[#E6C985] font-bold">
                        DAM (B)
                      </span>
                      {damRoyal ? (
                        (() => {
                          const dId = resolveRoyalMatrixIdentity(
                            damRoyal,
                            damRoyal.loadout,
                            damRoyal.originFactionId
                          );
                          return (
                            <span
                              className="px-1.5 py-0.5 text-[9px] dj-plate-notched font-bold inline-flex items-center gap-1"
                              style={{ borderColor: dId.primaryHex, color: dId.primaryHex }}
                            >
                              <span
                                className="inline-block w-2 h-2"
                                style={{ backgroundColor: dId.primaryHex }}
                              />
                              {dId.raceName} · {formatGemElementLabel(dId.nativeGemElement)}
                            </span>
                          );
                        })()
                      ) : dam ? (
                        <span className="text-[11px] text-[#FCE49C] tabular-nums">
                          Lv.{dam.level} ({calculateDragonScale(dam.level)}x)
                        </span>
                      ) : null}
                    </div>
                    <div className="w-full h-26 flex items-center justify-center">
                      {dam ? (
                        <SandDragonSpriteStage
                          dragon={dam}
                          loadout={damRoyal?.loadout ?? null}
                          royal={damRoyal}
                          width={168}
                          height={98}
                          facing={-1}
                        />
                      ) : (
                        <span className="text-xs text-[#9E927E]">No Dam</span>
                      )}
                    </div>
                    <div
                      className="w-11/12 h-6 -mt-1 flex items-center justify-center"
                      style={{
                        borderRadius: '50%',
                        background:
                          'radial-gradient(ellipse at center, rgba(30, 78, 92, 0.35) 0%, rgba(11, 9, 8, 0.85) 75%)',
                        border: '1.5px solid #5298AD',
                      }}
                    >
                      <span className="text-xs font-bold text-[#F4EDE0] truncate px-2">
                        {dam ? dam.name : 'Unselected'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* LOWER BASALT TIER: 4 Incubating Egg & Ossuary Pedestals */}
              <div className="relative pt-1 pb-3 px-5">
                <div
                  className="pointer-events-none absolute inset-x-3 bottom-0 h-13"
                  style={{
                    clipPath:
                      'polygon(3% 0%, 97% 0%, 100% 42%, 96% 100%, 4% 100%, 0% 42%)',
                    background:
                      'linear-gradient(180deg, #211C18 0%, #14110F 55%, #090807 100%)',
                    borderTop: '1.5px solid #8C6216',
                    boxShadow: '0 8px 16px rgba(7, 6, 5, 0.95)',
                  }}
                />
                <div className="relative z-10 grid grid-cols-4 gap-2.5">
                  {Array.from({ length: 4 }).map((_, pedIdx) => {
                    const egg = settlement.hatcheryEggs[pedIdx];
                    const rem = !egg
                      ? settlement.cryptRemains[pedIdx - settlement.hatcheryEggs.length]
                      : undefined;
                    return (
                      <div
                        key={`hatchery-pedestal-${pedIdx}`}
                        className="relative flex flex-col items-center justify-end h-28 pt-1 pb-1.5"
                      >
                        <div className="flex items-center justify-between w-full px-1.5 mb-auto">
                          <span className="px-1.5 py-0.5 text-[9px] dj-plate-notched text-[#E6C985]">
                            {egg ? 'EGG NEST' : rem ? 'RELIQUARY' : `NEST ${pedIdx + 1}`}
                          </span>
                          {egg && (
                            <span className="px-1.5 py-0.5 text-[9px] dj-plate-notched text-[#FCE49C] tabular-nums">
                              {egg.turnsRemaining}d
                            </span>
                          )}
                        </div>
                        <div className="w-full h-16 flex items-center justify-center">
                          {egg ? (
                            <SandEggSpriteStage
                              color={egg.offspringTemplate.color}
                              secondaryColor={egg.offspringTemplate.secondaryColor}
                              turnsRemaining={egg.turnsRemaining}
                              width={88}
                              height={62}
                            />
                          ) : rem ? (
                            <SandResourceSpriteStage
                              item={{
                                id: rem.id,
                                kind: 'INTACT_BONE',
                                remains: rem,
                                name: rem.dragonName,
                                weight: rem.weight,
                              }}
                              width={72}
                              height={54}
                            />
                          ) : (
                            <span className="dj-header-label text-[9px] text-[#9E927E]/55">
                              OPEN PEDESTAL
                            </span>
                          )}
                        </div>
                        <div
                          className="w-11/12 h-5 -mt-1 flex items-center justify-center"
                          style={{
                            borderRadius: '50%',
                            background:
                              'radial-gradient(ellipse at center, rgba(11, 9, 8, 0.85) 0%, rgba(25, 22, 19, 0.45) 70%, transparent 100%)',
                            border: egg || rem ? '1.5px solid #D49B2A' : '1px dashed #3A3530',
                          }}
                        >
                          <span className="text-[10px] text-[#F4EDE0] truncate px-1.5">
                            {egg
                              ? egg.offspringTemplate.name
                              : rem
                              ? `${rem.dragonName} Bones`
                              : 'Empty'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ---------------------------------------------------------------
              TAB 3 STAGE: Stepped Basalt Royal Pavilion & Armory Dais
             --------------------------------------------------------------- */}
          {activeTab === 'TAB_DYNASTY_FORGE_INVENTORY' && (
            <div className="relative z-10 flex-1 flex flex-col justify-center gap-3 my-1 min-h-0">
              {/* UPPER BASALT TIER: Selected Rider Perch × Bonded Dragon Mount × Anvil VFX */}
              <div className="relative pt-2 pb-4 px-3">
                <div
                  className="pointer-events-none absolute inset-x-1 bottom-0 h-16"
                  style={{
                    clipPath:
                      'polygon(4% 0%, 96% 0%, 100% 38%, 95% 100%, 5% 100%, 0% 38%)',
                    background:
                      'linear-gradient(180deg, #27221E 0%, #181512 52%, #0D0B09 100%)',
                    borderTop: '2px solid #8C6216',
                    boxShadow: '0 8px 18px rgba(7, 6, 5, 0.92)',
                  }}
                />
                <div className="relative z-10 grid grid-cols-3 gap-3">
                  {/* Sovereign Knight / Recipient Portrait Perch */}
                  <div className="relative flex flex-col items-center justify-end h-42 pb-2">
                    <div className="flex items-center justify-between w-full px-2 mb-auto gap-1">
                      <span className="px-2 py-0.5 text-[10px] dj-plate-notched text-[#FCE49C] font-bold">
                        {activeForgeRecipientIdentity.raceName.toUpperCase()}
                      </span>
                      <span
                        className="px-1.5 py-0.5 text-[9px] dj-plate-notched font-bold inline-flex items-center gap-1"
                        style={{
                          borderColor: activeForgeRecipientIdentity.primaryHex,
                          color: activeForgeRecipientIdentity.primaryHex,
                        }}
                      >
                        <span
                          className="inline-block w-2 h-2"
                          style={{ backgroundColor: activeForgeRecipientIdentity.primaryHex }}
                        />
                        {formatGemElementLabel(activeForgeRecipientIdentity.nativeGemElement)}
                        {activeForgeRecipientIdentity.isDualElement &&
                        activeForgeRecipientIdentity.secondaryGemElement
                          ? `/${formatGemElementLabel(
                              activeForgeRecipientIdentity.secondaryGemElement
                            )}`
                          : ''}
                      </span>
                    </div>
                    <div
                      className="w-28 h-24 dj-inset overflow-hidden flex items-center justify-center"
                      style={{ borderColor: activeForgeRecipientIdentity.primaryHex }}
                    >
                      <SandRoyalPortraitStage
                        royal={activeForgeRecipientRoyal ?? undefined}
                        loadout={previewRecipientLoadout}
                        bannerHex={playerFaction.bannerHex}
                        width={112}
                        height={92}
                      />
                    </div>
                    <div
                      className="w-11/12 h-6 mt-1 flex items-center justify-center"
                      style={{
                        borderRadius: '50%',
                        background: `radial-gradient(ellipse at center, ${activeForgeRecipientIdentity.primaryHex}44 0%, rgba(11, 9, 8, 0.88) 75%)`,
                        border: `1.5px solid ${activeForgeRecipientIdentity.primaryHex}`,
                      }}
                    >
                      <span className="text-xs font-bold text-[#F4EDE0] truncate px-2">
                        {forgeRecipientId === 'KNIGHT'
                          ? playerFaction.knight.name
                          : activeForgeRecipientRoyal?.name ?? playerFaction.knight.name}
                      </span>
                    </div>
                  </div>

                  {/* Active Dragon Mount Perch */}
                  <div className="relative flex flex-col items-center justify-end h-42 pb-2 -translate-y-1">
                    <div className="flex items-center justify-between w-full px-2 mb-auto">
                      <span className="px-2 py-0.5 text-[10px] dj-plate-notched text-[#E6C985] font-bold">
                        STATIONED MOUNT
                      </span>
                    </div>
                    <div className="w-full h-26 flex items-center justify-center">
                      {activeDragon ? (
                        <SandDragonSpriteStage
                          dragon={activeDragon}
                          loadout={previewRecipientLoadout}
                          royal={activeForgeRecipientRoyal ?? activeBondedRoyal}
                          width={168}
                          height={98}
                          showBreathFx={true}
                        />
                      ) : (
                        <span className="text-xs text-[#9E927E]">No Mount</span>
                      )}
                    </div>
                    <div
                      className="w-11/12 h-6 -mt-1 flex items-center justify-center"
                      style={{
                        borderRadius: '50%',
                        background: spotlightTheme.ringFill,
                        border: `2px solid ${spotlightTheme.ringBorder}`,
                      }}
                    >
                      <span className="text-xs font-bold text-[#FCE49C] truncate px-2">
                        {activeDragon ? activeDragon.name : 'No Garrison Dragon'}
                      </span>
                    </div>
                  </div>

                  {/* Forge Weapon & Relic Anvil Stage */}
                  <div className="relative flex flex-col items-center justify-end h-42 pb-2">
                    <div className="flex items-center justify-between w-full px-2 mb-auto gap-1">
                      <span className="px-2 py-0.5 text-[10px] dj-plate-notched text-[#E6C985] font-bold">
                        {forgePreviewFocus === 'RELIC' ? 'RELIC ANVIL' : 'FORGE ANVIL'}
                      </span>
                      <span
                        className="px-1.5 py-0.5 text-[9px] dj-plate-notched font-bold flex items-center gap-1"
                        style={{ borderColor: forgeElementHex, color: forgeElementHex }}
                      >
                        <span
                          className="inline-block w-2 h-2"
                          style={{ backgroundColor: forgeElementHex }}
                        />
                        {formatGemElementLabel(forgeLeftElement)}
                      </span>
                    </div>
                    <div
                      className="w-32 h-24 dj-inset overflow-hidden"
                      style={{
                        borderColor: forgePreviewFocus === 'RELIC' ? forgeElementHex : undefined,
                      }}
                    >
                      {forgePreviewFocus === 'RELIC' ? (
                        <PixelFxStage
                          effectId={LEFT_HAND_PIXELFX[forgeLeftForm]}
                          palette={forgeElementPalette}
                          effectOptions={{ element: forgeLeftElement }}
                          secondaryEffectId={WEAPON_PIXELFX[forgeRightWeapon]}
                          pixelWidth={128}
                          pixelHeight={92}
                          triggerKey={forgeReplayKey}
                        />
                      ) : (
                        <PixelFxStage
                          effectId={WEAPON_PIXELFX[forgeRightWeapon]}
                          secondaryEffectId={LEFT_HAND_PIXELFX[forgeLeftForm]}
                          secondaryPalette={forgeElementPalette}
                          secondaryEffectOptions={{ element: forgeLeftElement }}
                          pixelWidth={128}
                          pixelHeight={92}
                          triggerKey={forgeReplayKey}
                        />
                      )}
                    </div>
                    <div
                      className="w-11/12 h-6 mt-1 flex items-center justify-center"
                      style={{
                        borderRadius: '50%',
                        background:
                          forgePreviewFocus === 'RELIC'
                            ? `radial-gradient(ellipse at center, ${forgeElementHex}55 0%, rgba(11, 9, 8, 0.88) 75%)`
                            : 'radial-gradient(ellipse at center, rgba(217, 68, 38, 0.35) 0%, rgba(11, 9, 8, 0.85) 75%)',
                        border: `1.5px solid ${
                          forgePreviewFocus === 'RELIC' ? forgeElementHex : '#C85A49'
                        }`,
                      }}
                    >
                      <span className="text-[11px] font-bold text-[#F4EDE0] truncate px-2">
                        {forgePreviewFocus === 'RELIC'
                          ? `${formatGemElementLabel(forgeLeftElement)} ${
                              LEFT_HAND_CATALOG[forgeLeftForm].name
                            }`
                          : `${MATERIAL_CATALOG[forgeRightMaterial].name} ${
                              WEAPON_CATALOG[forgeRightWeapon].name
                            }`}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* LOWER BASALT TIER: 4 Royal Court & Hostage Dungeon Perches */}
              <div className="relative pt-1 pb-3 px-5">
                <div
                  className="pointer-events-none absolute inset-x-3 bottom-0 h-13"
                  style={{
                    clipPath:
                      'polygon(3% 0%, 97% 0%, 100% 42%, 96% 100%, 4% 100%, 0% 42%)',
                    background:
                      'linear-gradient(180deg, #211C18 0%, #14110F 55%, #090807 100%)',
                    borderTop: '1.5px solid #8C6216',
                    boxShadow: '0 8px 16px rgba(7, 6, 5, 0.95)',
                  }}
                />
                <div className="relative z-10 grid grid-cols-4 gap-2.5">
                  {Array.from({ length: 4 }).map((_, pIdx) => {
                    const royal = settlement.royalCourt[pIdx];
                    const hostage = !royal
                      ? settlement.hostages[pIdx - settlement.royalCourt.length]
                      : undefined;
                    const person = royal ?? hostage;
                    const isCaptive = Boolean(hostage);
                    const personIdentity = person
                      ? resolveRoyalMatrixIdentity(
                          person,
                          person.loadout,
                          person.originFactionId
                        )
                      : null;

                    return (
                      <div
                        key={`court-perch-${pIdx}`}
                        onClick={() => {
                          if (royal && royal.rank !== 'BIO-02') {
                            setForgeRecipientId(royal.id);
                            if (!royal.bondedDragonId) setBondRoyalId(royal.id);
                          }
                        }}
                        className="relative flex flex-col items-center justify-end h-28 pt-1 pb-1.5 cursor-pointer"
                      >
                        <div className="flex items-center justify-between w-full px-1 mb-auto gap-1">
                          <span
                            className={`px-1 py-0.5 text-[9px] dj-plate-notched font-bold truncate ${
                              isCaptive ? 'text-[#E07A6A]' : 'text-[#FCE49C]'
                            }`}
                          >
                            {personIdentity
                              ? personIdentity.raceName.toUpperCase()
                              : `COURT ${pIdx + 1}`}
                          </span>
                          {personIdentity && (
                            <span
                              className="px-1 py-0.5 text-[8px] dj-plate-notched font-bold inline-flex items-center gap-0.5 shrink-0"
                              style={{
                                borderColor: personIdentity.primaryHex,
                                color: personIdentity.primaryHex,
                              }}
                              title={`${personIdentity.raceName} (${personIdentity.nativeGemElement}${
                                personIdentity.secondaryGemElement
                                  ? ` / ${personIdentity.secondaryGemElement}`
                                  : ''
                              }) · ${personIdentity.auraName}`}
                            >
                              <span
                                className="inline-block w-1.5 h-1.5"
                                style={{ backgroundColor: personIdentity.primaryHex }}
                              />
                              {personIdentity.isDualElement && personIdentity.secondaryHex && (
                                <span
                                  className="inline-block w-1.5 h-1.5"
                                  style={{ backgroundColor: personIdentity.secondaryHex }}
                                />
                              )}
                              {formatGemElementLabel(personIdentity.nativeGemElement)}
                            </span>
                          )}
                        </div>
                        <div
                          className="w-18 h-14 dj-inset overflow-hidden flex items-center justify-center"
                          style={
                            personIdentity
                              ? { borderColor: personIdentity.primaryHex }
                              : undefined
                          }
                        >
                          {person ? (
                            <SandRoyalPortraitStage
                              royal={person}
                              loadout={person.loadout}
                              isHostage={isCaptive}
                              bannerHex={
                                isCaptive
                                  ? FACTION_TEMPLATES[person.originFactionId]?.bannerHex ?? '#9E3328'
                                  : playerFaction.bannerHex
                              }
                              width={76}
                              height={58}
                            />
                          ) : (
                            <span className="dj-header-label text-[9px] text-[#9E927E]/55">
                              VACANT
                            </span>
                          )}
                        </div>
                        <div
                          className="w-11/12 h-5 mt-0.5 flex items-center justify-center"
                          style={{
                            borderRadius: '50%',
                            background: personIdentity
                              ? `radial-gradient(ellipse at center, ${personIdentity.primaryHex}40 0%, rgba(11, 9, 8, 0.88) 72%)`
                              : 'radial-gradient(ellipse at center, rgba(11, 9, 8, 0.85) 0%, rgba(25, 22, 19, 0.45) 70%, transparent 100%)',
                            border: personIdentity
                              ? `1.5px solid ${personIdentity.primaryHex}`
                              : '1px dashed #3A3530',
                          }}
                        >
                          <span className="text-[10px] text-[#F4EDE0] truncate px-1.5">
                            {person ? person.name : 'Unoccupied'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Bottom-Left Stage Action Bar (Unicorn Overlord Tactile Prompt Strip) */}
          <div className="relative z-10 flex items-center justify-between gap-2 px-3 py-2 dj-panel-iron">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (onOpenMatrixInspector) {
                    onOpenMatrixInspector();
                  } else {
                    setActiveTab('TAB_BREEDING_GENETICS');
                  }
                }}
                className="dj-pennant-spear dj-pennant-brass text-xs"
              >
                <span className="dj-diamond-tag !w-4 !h-4 !text-[9px]">X</span>
                <span>Edit</span>
              </button>

              {activeTab === 'TAB_GARRISON_MONSTERS_FERRY' && selectedWingman ? (
                <>
                  <button
                    type="button"
                    disabled={selectedWingman.assignedWaveSlot <= 1}
                    onClick={() => {
                      const prevSlot = Math.max(
                        1,
                        selectedWingman.assignedWaveSlot - 1
                      ) as 1 | 2 | 3 | 4;
                      onAssignMonsterWaveSlot(selectedWingman.id, prevSlot);
                    }}
                    className="dj-pennant-spear dj-pennant-sky text-xs"
                  >
                    <span>← Wing W{Math.max(1, selectedWingman.assignedWaveSlot - 1)}</span>
                  </button>
                  <button
                    type="button"
                    disabled={selectedWingman.assignedWaveSlot >= maxActiveWave}
                    onClick={() => {
                      const nextSlot = Math.min(
                        maxActiveWave,
                        selectedWingman.assignedWaveSlot + 1
                      ) as 1 | 2 | 3 | 4;
                      onAssignMonsterWaveSlot(selectedWingman.id, nextSlot);
                    }}
                    className="dj-pennant-spear dj-pennant-sky text-xs"
                  >
                    <span>Wing W{Math.min(maxActiveWave, selectedWingman.assignedWaveSlot + 1)} →</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedWingmanId(null)}
                    className="dj-pennant-spear dj-pennant-slate text-xs"
                  >
                    <span>Back to Dragons</span>
                  </button>
                </>
              ) : activeDragon ? (
                <>
                  <button
                    type="button"
                    disabled={effectiveSlotIdx === 0}
                    onClick={() => {
                      onReorderGarrisonSlot(activeDragon.id, 'UP');
                      setSelectedSlotIdx(Math.max(0, effectiveSlotIdx - 1));
                    }}
                    className="dj-pennant-spear dj-pennant-slate text-xs"
                  >
                    <span>↑ Wave Up</span>
                  </button>
                  <button
                    type="button"
                    disabled={effectiveSlotIdx >= settlement.garrisonDragons.length - 1}
                    onClick={() => {
                      onReorderGarrisonSlot(activeDragon.id, 'DOWN');
                      setSelectedSlotIdx(
                        Math.min(settlement.garrisonDragons.length - 1, effectiveSlotIdx + 1)
                      );
                    }}
                    className="dj-pennant-spear dj-pennant-slate text-xs"
                  >
                    <span>↓ Reposition</span>
                  </button>
                </>
              ) : null}
            </div>

            <button
              type="button"
              disabled={settlement.garrisonDragons.length <= 1 && settlement.monsterDefenders.length <= 1}
              onClick={() => {
                if (selectedWingman && settlement.monsterDefenders.length > 1) {
                  const idx = settlement.monsterDefenders.findIndex((m) => m.id === selectedWingman.id);
                  const next = settlement.monsterDefenders[(idx + 1) % settlement.monsterDefenders.length];
                  setSelectedWingmanId(next.id);
                } else {
                  setSelectedWingmanId(null);
                  setSelectedSlotIdx(
                    (effectiveSlotIdx + 1) % Math.max(1, settlement.garrisonDragons.length)
                  );
                }
              }}
              className="dj-pennant-spear dj-pennant-sky text-xs"
            >
              <span className="dj-diamond-tag !w-4 !h-4 !text-[9px]">Y</span>
              <span>Inspect Next</span>
            </button>
          </div>
        </section>

        {/* =================================================================
            RIGHT ~52% CHAMFERED IRON & FORGED-GOLD LEDGERS
           ================================================================= */}
        <section
          aria-label="Lair Command Ledgers"
          className="col-span-6 flex flex-col gap-3 min-h-0 overflow-hidden"
        >
          {/* ===============================================================
              TAB 1 LEDGERS: Upper-Right Unit Inspector & Belly Hoard + Lower-Right Sky Routes
             =============================================================== */}
          {activeTab === 'TAB_GARRISON_MONSTERS_FERRY' && (
            <>
              {/* UPPER-RIGHT: Unit Inspector & Belly Hoard */}
              <div className="dj-panel p-3.5 flex flex-col gap-2.5 shrink-0">
                {activeDragon ? (
                  <>
                    {/* Header: Recessed Pixel Portrait Alcove + Cinzel Title + Rider & Shard Pips */}
                    <div className="flex items-start gap-3.5">
                      <div className="relative w-28 h-20 dj-inset overflow-hidden shrink-0">
                        <SandDragonSpriteStage
                          dragon={activeDragon}
                          loadout={activeRiderLoadout}
                          royal={activeBondedRoyal}
                          width={120}
                          height={82}
                          showBreathFx={true}
                          className="w-full h-full pixelated"
                        />
                        <span className="absolute top-1 left-1 px-1.5 py-0.5 text-[9px] dj-plate-notched text-[#FCE49C] font-bold">
                          W{effectiveSlotIdx + 1}
                        </span>
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h2 className="dj-title-crest text-base md:text-lg leading-tight truncate">
                              {activeDragon.name.toUpperCase()} (Lv. {activeDragon.level})
                            </h2>
                            <p className="text-xs text-[#E6C985] truncate">
                              {getElementDisplayName(
                                activeDragon.color,
                                activeDragon.secondaryColor
                              )}{' '}
                              ({BODY_CATALOG[activeDragon.body].name}) ·{' '}
                              {HEAD_CATALOG[activeDragon.head].name} (
                              {HEAD_CATALOG[activeDragon.head].breathShape})
                            </p>
                            <p className="text-xs text-[#F4EDE0] mt-0.5 truncate flex items-center gap-1.5">
                              <span>Rider:</span>
                              <strong className="text-[#FCE49C] truncate">
                                {activeBondedRoyal
                                  ? activeBondedRoyal.name
                                  : effectiveSlotIdx === settlement.garrisonDragons.length - 1
                                  ? `${playerFaction.knight.name} (Sovereign Knight)`
                                  : 'Feral Wingman Mount'}
                              </strong>
                              {activeBondedRoyal &&
                                (() => {
                                  const rId = resolveRoyalMatrixIdentity(
                                    activeBondedRoyal,
                                    activeBondedRoyal.loadout,
                                    activeBondedRoyal.originFactionId
                                  );
                                  return (
                                    <span
                                      className="px-1.5 py-0.5 text-[10px] dj-plate-notched font-bold inline-flex items-center gap-1 shrink-0"
                                      style={{ borderColor: rId.primaryHex, color: rId.primaryHex }}
                                    >
                                      <span
                                        className="inline-block w-2 h-2"
                                        style={{ backgroundColor: rId.primaryHex }}
                                      />
                                      {rId.raceName} · {formatGemElementLabel(rId.nativeGemElement)}
                                      {rId.isDualElement && rId.secondaryGemElement
                                        ? `/${formatGemElementLabel(rId.secondaryGemElement)}`
                                        : ''}{' '}
                                      ({rId.auraName})
                                    </span>
                                  );
                                })()}
                            </p>
                          </div>

                          {/* Faceted Shard Gem Pips & Store Feeding Action */}
                          <div className="flex flex-col items-end gap-1.5 shrink-0">
                            <div className="flex items-center gap-1" title="Growth & Catalyst Shards">
                              {Array.from({ length: 5 }).map((_, pipIdx) => {
                                const filled = pipIdx < Math.ceil(activeDragon.level / 2);
                                return (
                                  <span
                                    key={`pip-${pipIdx}`}
                                    className="w-2.5 h-2.5 inline-block"
                                    style={{
                                      clipPath: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)',
                                      backgroundColor: filled ? '#FCE49C' : '#23201E',
                                      border: '1px solid #D49B2A',
                                    }}
                                  />
                                );
                              })}
                            </div>

                            {activeDragon.color === 'Y-M01' ? (
                              <button
                                type="button"
                                disabled={settlement.treasury.bulkDragonBone < 1}
                                onClick={() => onFeedFromStores(activeDragon.id, 'BONE')}
                                className="dj-pennant-spear dj-pennant-brass text-[10px] !py-1"
                              >
                                Feed Bulk Bone (+25 XP)
                              </button>
                            ) : activeDragon.color === 'Y-M03' ? (
                              <button
                                type="button"
                                disabled={settlement.treasury.bronzeIngots < 1}
                                onClick={() => onFeedFromStores(activeDragon.id, 'INGOT')}
                                className="dj-pennant-spear dj-pennant-brass text-[10px] !py-1"
                              >
                                Feed Ingot (+25 XP)
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={settlement.sheepCount < 1}
                                onClick={() => onFeedFromStores(activeDragon.id, 'SHEEP')}
                                className="dj-pennant-spear dj-pennant-brass text-[10px] !py-1"
                              >
                                Feed Live Sheep (+25 XP)
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Tabular Vitals Strip */}
                        <div className="flex items-center gap-4 mt-1.5 pt-1.5 border-t border-[#3A3530] text-xs tabular-nums">
                          <span>
                            HP:{' '}
                            <strong className="text-[#FCE49C]">
                              {activeDragon.hp}/{activeDragon.maxHp}
                            </strong>
                          </span>
                          <span>
                            XP: <strong className="text-[#E6C985]">{activeDragon.xp}</strong>
                          </span>
                          <span>
                            Sortie: <strong className="text-[#FCE49C]">{activeReturnRange}h</strong>
                          </span>
                          <span>
                            2x Ferry: <strong className="text-[#87C4D8]">{activeFerryRange}h</strong>
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* BELLY HOARD (wt/cap wt) with Segmented Brass Ribcage/Chevron Weight Gauge */}
                    <div className="pt-2 border-t border-[#3A3530] space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <span className="dj-header-label text-xs">
                          BELLY HOARD ({activeStomachWt}/{activeStomachCap} wt)
                        </span>

                        {/* 12-Segment Brass Ribcage / Chevron Weight Gauge */}
                        <div
                          className="flex items-center gap-1 flex-1 max-w-xs"
                          aria-label={`Belly Hoard Weight Gauge ${activeStomachWt} of ${activeStomachCap}`}
                        >
                          {Array.from({ length: 12 }).map((_, segIdx) => {
                            const segThreshold = ((segIdx + 1) / 12) * activeStomachCap;
                            const isFilled =
                              activeStomachWt > 0 &&
                              activeStomachWt >= segThreshold - activeStomachCap / 24;
                            const isHeavy = segIdx >= 9 && isFilled;
                            return (
                              <div
                                key={`rib-seg-${segIdx}`}
                                className="h-3 flex-1"
                                style={{
                                  clipPath:
                                    'polygon(0 0, calc(100% - 3px) 0, 100% 50%, calc(100% - 3px) 100%, 0 100%, 3px 50%)',
                                  background: isHeavy
                                    ? 'linear-gradient(180deg, #E06B3C 0%, #7A231D 100%)'
                                    : isFilled
                                    ? 'linear-gradient(180deg, #FCE49C 0%, #D49B2A 55%, #8C6216 100%)'
                                    : '#171513',
                                  border: '1px solid #452E0A',
                                }}
                              />
                            );
                          })}
                        </div>
                      </div>

                      {/* Stored Belly Hoard Cargo Items as Chamfered Dark-Slate Plates + DIGEST / REGURGITATE Spear Pennants */}
                      {activeDragon.stomachCargo.length === 0 ? (
                        <div className="px-3 py-2 dj-plate-notched text-xs text-[#9E927E] flex items-center justify-between">
                          <span>
                            Belly Hoard empty — 0wt load penalty for maximum Return Sortie range.
                          </span>
                          <span className="text-[#E6C985] tabular-nums">0/{activeStomachCap} wt</span>
                        </div>
                      ) : (
                        <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                          {activeDragon.stomachCargo.map((item) => {
                            const canDigest =
                              item.kind === 'SHEEP' ||
                              item.kind === 'ROAST_LAMB' ||
                              item.kind === 'ROYAL' ||
                              item.kind === 'GEM' ||
                              (item.kind === 'METAL' && activeDragon.color === 'Y-M03');
                            return (
                              <div
                                key={item.id}
                                className="flex items-center justify-between gap-2 px-2.5 py-1.5 dj-plate-notched text-xs"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-9 h-7 dj-inset overflow-hidden shrink-0">
                                    <SandResourceSpriteStage
                                      item={item}
                                      width={44}
                                      height={34}
                                    />
                                  </div>
                                  <div className="min-w-0">
                                    <span className="font-bold text-[#F4EDE0] truncate block">
                                      {item.name} ({item.weight}wt)
                                    </span>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {canDigest && (
                                    <button
                                      type="button"
                                      onClick={() => onDigestItem(activeDragon.id, item)}
                                      className="dj-pennant-spear dj-pennant-ember text-[11px] !py-1"
                                    >
                                      {item.kind === 'ROYAL'
                                        ? `DIGEST (+${calculateRoyalFeastXp(item.royal)} XP)`
                                        : 'DIGEST'}
                                    </button>
                                  )}
                                  {item.kind !== 'ROAST_LAMB' && (
                                    <button
                                      type="button"
                                      onClick={() => onRegurgitateItem(activeDragon.id, item)}
                                      className="dj-pennant-spear dj-pennant-sky text-[11px] !py-1"
                                    >
                                      {item.kind === 'DRAGON_EGG' ? 'INCUBATE' : 'REGURGITATE'}
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="py-6 text-center text-sm text-[#9E927E]">
                    No garrison dragons stationed at {settlement.name}. Hatch an egg, reanimate remains, or 2x Ferry a mount here.
                  </div>
                )}
              </div>

              {/* LOWER-RIGHT: SKY ROUTES LEDGER (Asymmetric Spear-Tipped Lance Pennants, Zero <select>) */}
              <div className="dj-panel p-3.5 flex-1 flex flex-col justify-between min-h-0 overflow-hidden">
                <div className="space-y-2 min-h-0 flex flex-col flex-1">
                  <div className="flex items-center justify-between border-b border-[#3A3530] pb-1.5 shrink-0">
                    <div>
                      <h2 className="dj-header-label text-sm">SKY ROUTES</h2>
                      <p className="text-xs text-[#9E927E]">
                        Click a storm-teal lance pennant to 2x Ferry rebase or an ember-crimson pennant to launch a siege sortie.
                      </p>
                    </div>
                    {activeDragon && (
                      <span className="px-2.5 py-0.5 text-xs dj-plate-notched text-[#FCE49C] tabular-nums">
                        FERRY {activeFerryRange}H · SORTIE {activeReturnRange}H
                      </span>
                    )}
                  </div>

                  {/* Same-Plane Ferry (Owned First) & Siege Lance Pennant Destination List */}
                  {(() => {
                    const samePlaneDests = allSettlements
                      .filter((dest) => dest.id !== settlement.id && dest.plane === settlement.plane)
                      .map((dest) => ({
                        dest,
                        dist: calculateHexDistance(
                          settlement.hexQ,
                          settlement.hexR,
                          dest.hexQ,
                          dest.hexR
                        ),
                      }))
                      .sort((a, b) => a.dist - b.dist);

                    const ownedFerryDests = samePlaneDests.filter(
                      (entry) => entry.dest.ownerFactionId === 'PLAYER'
                    );
                    const hostileSiegeDests = samePlaneDests.filter(
                      (entry) => entry.dest.ownerFactionId !== 'PLAYER'
                    );

                    return (
                      <div className="space-y-2 overflow-y-auto pr-1 pt-0.5 flex-1 min-h-0">
                        {ferryFeedback && (
                          <div className="flex items-center justify-between gap-2 px-2.5 py-1 dj-plate-notched border-[#5298AD] text-xs">
                            <span className="text-[#87C4D8] truncate">
                              Ferried <strong className="text-[#FCE49C]">{ferryFeedback.dragonName}</strong> →{' '}
                              {ferryFeedback.targetName}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                onSelectSettlement(ferryFeedback.targetId);
                                setFerryFeedback(null);
                              }}
                              className="px-2 py-0.5 text-[10px] dj-plate-notched border-[#FCE49C] text-[#FCE49C] cursor-pointer shrink-0"
                            >
                              Open {ferryFeedback.targetName}
                            </button>
                          </div>
                        )}

                        {/* Owned 2x Ferry Destinations */}
                        <div className="space-y-1">
                          <span className="dj-header-label text-[10px] text-[#87C4D8] block">
                            2X FERRY REBASING (YOUR LAIRS &amp; CASTLES)
                          </span>
                          {ownedFerryDests.length === 0 ? (
                            <div className="px-2.5 py-1.5 dj-plate-notched text-[11px] text-[#9E927E]">
                              Capture a second lair, mini-lair, or castle on the World Map to unlock 2x Ferry routes.
                            </div>
                          ) : (
                            <div className="grid grid-cols-2 gap-1.5">
                              {ownedFerryDests.map(({ dest, dist }) => {
                                const destCap = LAIR_ARCHETYPE_CATALOG[dest.archetypeId].maxDragons;
                                const hasRoom = dest.garrisonDragons.length < destCap;
                                const inRange = Boolean(activeDragon) && dist <= activeFerryRange;
                                const canFerry =
                                  Boolean(activeDragon) &&
                                  !activeDragon?.hasFlownThisTurn &&
                                  inRange &&
                                  hasRoom;
                                const statusTag = !activeDragon
                                  ? '[NO MOUNT]'
                                  : activeDragon.hasFlownThisTurn
                                  ? '[FLOWN]'
                                  : !hasRoom
                                  ? `[FULL ${dest.garrisonDragons.length}/${destCap}]`
                                  : !inRange
                                  ? `[>${activeFerryRange}H]`
                                  : `[FERRY ${dest.garrisonDragons.length}/${destCap}]`;

                                return (
                                  <button
                                    key={dest.id}
                                    type="button"
                                    disabled={!canFerry}
                                    onClick={() => {
                                      if (!activeDragon) return;
                                      const ferriedName = activeDragon.name;
                                      onFerryRebaseDragon(dest, activeDragon.id);
                                      setFerryFeedback({
                                        dragonName: ferriedName,
                                        targetId: dest.id,
                                        targetName: dest.name,
                                      });
                                    }}
                                    className="w-full dj-pennant-spear dj-pennant-sky text-xs"
                                  >
                                    <span className="truncate">
                                      {dest.name} ({dist}h)
                                    </span>
                                    <span className="text-[10px] text-[#FCE49C] tabular-nums shrink-0 pr-1">
                                      {statusTag}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Hostile / Neutral Siege Targets */}
                        {hostileSiegeDests.length > 0 && (
                          <div className="space-y-1">
                            <span className="dj-header-label text-[10px] text-[#E07A6A] block">
                              SIEGE SORTIE TARGETS
                            </span>
                            <div className="grid grid-cols-2 gap-1.5">
                              {hostileSiegeDests.map(({ dest, dist }) => {
                                const inRange = Boolean(activeDragon) && dist <= activeReturnRange;
                                const canSiege =
                                  Boolean(activeDragon) &&
                                  !activeDragon?.hasFlownThisTurn &&
                                  inRange;
                                const statusTag = !activeDragon
                                  ? '[NO MOUNT]'
                                  : activeDragon.hasFlownThisTurn
                                  ? '[FLOWN]'
                                  : !inRange
                                  ? `[>${activeReturnRange}H]`
                                  : `[SIEGE ${dest.garrisonDragons.length}W]`;

                                return (
                                  <button
                                    key={dest.id}
                                    type="button"
                                    disabled={!canSiege}
                                    onClick={() => {
                                      if (!activeDragon) return;
                                      if (onLaunchManualSortieToSettlement) {
                                        onLaunchManualSortieToSettlement(dest);
                                      } else {
                                        onClose();
                                      }
                                    }}
                                    className="w-full dj-pennant-spear dj-pennant-ember text-xs"
                                  >
                                    <span className="truncate">
                                      {dest.name} ({dist}h)
                                    </span>
                                    <span className="text-[10px] text-[#FCE49C] tabular-nums shrink-0 pr-1">
                                      {statusTag}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>

                {/* Captured Wingman Wave Assignment Bar (if any wingmen are stationed) */}
                {settlement.monsterDefenders.length > 0 && (() => {
                  const targetMon = selectedWingman ?? settlement.monsterDefenders[0];
                  return (
                    <div className="pt-2 mt-2 border-t border-[#3A3530] flex items-center justify-between gap-2 shrink-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="dj-header-label text-xs truncate">
                          WINGMAN RING: {targetMon.name}
                        </span>
                        <span className="text-[10px] text-[#9E927E] hidden xl:inline">
                          (Click any W1–W{maxActiveWave} ring)
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={targetMon.assignedWaveSlot <= 1}
                          onClick={() => {
                            setSelectedWingmanId(targetMon.id);
                            onAssignMonsterWaveSlot(
                              targetMon.id,
                              Math.max(1, targetMon.assignedWaveSlot - 1) as 1 | 2 | 3 | 4
                            );
                          }}
                          className="px-1.5 py-0.5 text-xs dj-plate-notched text-[#E6C985] cursor-pointer disabled:opacity-40"
                          title="Move wingman one ring left"
                        >
                          ◀
                        </button>
                        {([1, 2, 3, 4] as const)
                          .filter((slot) => slot <= maxActiveWave)
                          .map((slot) => (
                            <button
                              key={`wing-wave-${slot}`}
                              type="button"
                              onClick={() => {
                                setSelectedWingmanId(targetMon.id);
                                onAssignMonsterWaveSlot(targetMon.id, slot);
                              }}
                              className={`px-2 py-0.5 text-xs dj-plate-notched cursor-pointer ${
                                targetMon.assignedWaveSlot === slot
                                  ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                                  : 'text-[#9E927E] hover:text-[#F4EDE0]'
                              }`}
                            >
                              W{slot}
                            </button>
                          ))}
                        <button
                          type="button"
                          disabled={targetMon.assignedWaveSlot >= maxActiveWave}
                          onClick={() => {
                            setSelectedWingmanId(targetMon.id);
                            onAssignMonsterWaveSlot(
                              targetMon.id,
                              Math.min(maxActiveWave, targetMon.assignedWaveSlot + 1) as 1 | 2 | 3 | 4
                            );
                          }}
                          className="px-1.5 py-0.5 text-xs dj-plate-notched text-[#E6C985] cursor-pointer disabled:opacity-40"
                          title="Move wingman one ring right"
                        >
                          ▶
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </>
          )}

          {/* ===============================================================
              TAB 2 LEDGERS: Hatchery 4-Axis Genetic Locus Matrix & Crypt Ossuary
             =============================================================== */}
          {activeTab === 'TAB_BREEDING_GENETICS' && (
            <>
              {/* UPPER-RIGHT: Parent Pair Chamfered Selector Plates, Catalyst Feeder & 4-Axis Locus Matrix */}
              <div className="dj-panel p-3.5 flex flex-col gap-2.5 shrink-0">
                <div className="flex items-center justify-between border-b border-[#3A3530] pb-1.5">
                  <div>
                    <h2 className="dj-header-label text-sm">
                      4-AXIS GENETIC LOCUS MATRIX &amp; CATALYSTS
                    </h2>
                    <p className="text-xs text-[#9E927E]">
                      Select Sire and Dam via chamfered iron plates, feed Gem/Ingot catalysts, and splice offspring alleles.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!breedValidation.valid}
                    onClick={() => onBreedDragons(sire?.id ?? '', dam?.id ?? '')}
                    className="dj-pennant-spear dj-pennant-brass text-xs"
                  >
                    <span>SPLICE &amp; LAY EGG (30S)</span>
                  </button>
                </div>

                {/* Sire & Dam Chamfered Iron Selector Strips (Zero <select>) */}
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="p-2 dj-panel-iron space-y-1">
                    <span className="dj-header-label text-[11px] block">SIRE (PARENT A)</span>
                    <div className="flex flex-wrap gap-1">
                      {settlement.garrisonDragons.map((d) => (
                        <button
                          key={`sire-btn-${d.id}`}
                          type="button"
                          onClick={() => setSireId(d.id)}
                          className={`px-2 py-0.5 text-xs dj-plate-notched cursor-pointer ${
                            sire?.id === d.id
                              ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                              : 'text-[#9E927E]'
                          }`}
                        >
                          {d.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="p-2 dj-panel-iron space-y-1">
                    <span className="dj-header-label text-[11px] block">DAM (PARENT B)</span>
                    <div className="flex flex-wrap gap-1">
                      {settlement.garrisonDragons.map((d) => (
                        <button
                          key={`dam-btn-${d.id}`}
                          type="button"
                          onClick={() => setDamId(d.id)}
                          className={`px-2 py-0.5 text-xs dj-plate-notched cursor-pointer ${
                            dam?.id === d.id
                              ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                              : 'text-[#9E927E]'
                          }`}
                        >
                          {d.name}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Catalyst Gem & Bronze Ingot Feeder Strip */}
                {sire && dam && (
                  <div className="p-2 dj-panel-iron flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="dj-header-label text-[10px] mr-1">CATALYST GEM:</span>
                      {Object.values(GEM_CATALOG).map((g) => (
                        <button
                          key={`cat-gem-${g.id}`}
                          type="button"
                          onClick={() => setCatalystGemFeed(g.id)}
                          className={`px-1.5 py-0.5 text-[11px] dj-plate-notched cursor-pointer tabular-nums ${
                            catalystGemFeed === g.id
                              ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                              : 'text-[#9E927E]'
                          }`}
                        >
                          {formatGemElementLabel(g.element)} ({settlement.treasury.gems[g.id]})
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={settlement.treasury.gems[catalystGemFeed] < 1}
                        onClick={() => onFeedFromStores(sire.id, catalystGemFeed)}
                        className="dj-pennant-spear dj-pennant-brass text-[10px] !py-1"
                      >
                        Feed Gem Sire
                      </button>
                      <button
                        type="button"
                        disabled={settlement.treasury.bronzeIngots < 1}
                        onClick={() => onFeedFromStores(sire.id, 'INGOT')}
                        className="dj-pennant-spear dj-pennant-slate text-[10px] !py-1"
                      >
                        Ingot Sire ({settlement.treasury.bronzeIngots})
                      </button>
                      <button
                        type="button"
                        disabled={settlement.treasury.bronzeIngots < 1}
                        onClick={() => onFeedFromStores(dam.id, 'INGOT')}
                        className="dj-pennant-spear dj-pennant-slate text-[10px] !py-1"
                      >
                        Ingot Dam
                      </button>
                    </div>
                  </div>
                )}

                {/* 4-Axis Mendelian Probability Cards + Bonded Royal Resonance */}
                {sire && dam && geneticsReport && (
                  <div className="space-y-1.5">
                    {geneticsReport.bondedRoyalResonance && (
                      <div className="px-2.5 py-1 dj-plate-notched border-[#FCE49C] text-[11px] text-[#FCE49C] flex items-center justify-between">
                        <span>
                          ♛ BONDED ROYAL BLOODLINE RESONANCE:{' '}
                          <strong>
                            {[
                              geneticsReport.bondedRoyalResonance.sireRoyalName
                                ? `${geneticsReport.bondedRoyalResonance.sireRoyalName} (${geneticsReport.bondedRoyalResonance.sireRaceName} · ${geneticsReport.bondedRoyalResonance.sireElement})`
                                : null,
                              geneticsReport.bondedRoyalResonance.damRoyalName
                                ? `${geneticsReport.bondedRoyalResonance.damRoyalName} (${geneticsReport.bondedRoyalResonance.damRaceName} · ${geneticsReport.bondedRoyalResonance.damElement})`
                                : null,
                            ]
                              .filter(Boolean)
                              .join(' × ')}
                          </strong>
                        </span>
                        <span className="text-[#E6C985]">+25% Elemental Locus Pull</span>
                      </div>
                    )}
                    <div className="grid grid-cols-4 gap-2 text-xs">
                      <div className="p-2 dj-inset space-y-1">
                        <span className="dj-header-label text-[10px] block">AXIS X · BODY</span>
                        {geneticsReport.bodyOdds.slice(0, 3).map((o) => (
                          <div key={o.id} className="flex justify-between tabular-nums">
                            <span className="truncate">{o.label}</span>
                            <strong className="text-[#FCE49C]">{o.pct}%</strong>
                          </div>
                        ))}
                      </div>
                      <div className="p-2 dj-inset space-y-1">
                        <span className="dj-header-label text-[10px] block">AXIS Y · ELEMENT</span>
                        {geneticsReport.colorOdds.slice(0, 3).map((o) => (
                          <div key={o.id} className="flex justify-between tabular-nums">
                            <span className="truncate">{o.label}</span>
                            <strong className="text-[#FCE49C]">{o.pct}%</strong>
                          </div>
                        ))}
                      </div>
                      <div className="p-2 dj-inset space-y-1">
                        <span className="dj-header-label text-[10px] block">AXIS Z · HEAD</span>
                        {geneticsReport.headOdds.slice(0, 3).map((o) => (
                          <div key={o.id} className="flex justify-between tabular-nums">
                            <span className="truncate">
                              {HEAD_CATALOG[o.id as DragonEntity['head']].breathShape}
                            </span>
                            <strong className="text-[#FCE49C]">{o.pct}%</strong>
                          </div>
                        ))}
                      </div>
                      <div className="p-2 dj-inset space-y-1">
                        <span className="dj-header-label text-[10px] block">AXIS W · WINGS</span>
                        {geneticsReport.propulsionOdds.slice(0, 3).map((o) => (
                          <div key={o.id} className="flex justify-between tabular-nums">
                            <span className="truncate">
                              {PROPULSION_CATALOG[o.id as DragonEntity['propulsion']].name}
                            </span>
                            <strong className="text-[#FCE49C]">{o.pct}%</strong>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* LOWER-RIGHT: Hatchery Nests & Crypt Ossuary Ledger */}
              <div className="dj-panel p-3.5 flex-1 flex flex-col justify-between min-h-0 overflow-hidden">
                <div className="grid grid-cols-2 gap-3 min-h-0 flex-1 overflow-hidden">
                  {/* Hatchery Incubating Eggs */}
                  <div className="flex flex-col space-y-2 min-h-0">
                    <div className="flex items-center justify-between border-b border-[#3A3530] pb-1">
                      <span className="dj-header-label text-xs">
                        HATCHERY NESTS ({settlement.hatcheryEggs.length}/{spec.maxEggs})
                      </span>
                    </div>
                    <div className="space-y-1.5 overflow-y-auto pr-1">
                      {settlement.hatcheryEggs.length === 0 ? (
                        <div className="p-2.5 dj-plate-notched text-xs text-[#9E927E]">
                          No eggs incubating. Splice a fertile Sire &amp; Dam pair or steal a wild clutch.
                        </div>
                      ) : (
                        settlement.hatcheryEggs.map((egg) => (
                          <div
                            key={egg.id}
                            className="p-2 dj-plate-notched flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-bold text-[#FCE49C] block truncate">
                                {egg.offspringTemplate.name} Egg
                              </span>
                              <span className="text-[11px] text-[#9E927E] block truncate">
                                {egg.sireName} × {egg.damName}
                              </span>
                            </div>
                            <span className="px-2 py-0.5 dj-inset text-[#FCE49C] font-bold tabular-nums shrink-0">
                              {egg.turnsRemaining}d
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Crypt Ossuary & Necromancy */}
                  <div className="flex flex-col justify-between space-y-2 min-h-0">
                    <div className="space-y-1.5 min-h-0 flex flex-col">
                      <div className="flex items-center justify-between border-b border-[#3A3530] pb-1">
                        <span className="dj-header-label text-xs">CRYPT OSSUARY</span>
                        <span className="text-xs text-[#E6C985] tabular-nums">
                          Bone: {settlement.treasury.bulkDragonBone} · Dark Gem:{' '}
                          {settlement.treasury.gems['GEM-06']}
                        </span>
                      </div>

                      <div className="space-y-1.5 overflow-y-auto pr-1">
                        {settlement.cryptRemains.length === 0 ? (
                          <div className="p-2.5 dj-plate-notched text-xs text-[#9E927E]">
                            No Intact Remains stored. Swallow fallen dragon bones in the arena to reanimate or break down.
                          </div>
                        ) : (
                          settlement.cryptRemains.map((rem: IntactRemains) => (
                            <div
                              key={rem.id}
                              className="p-2 dj-plate-notched flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <span className="font-bold text-[#F4EDE0] block truncate">
                                  {rem.dragonName} (Lv.{rem.level})
                                </span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  disabled={
                                    settlement.treasury.gems['GEM-06'] < 1 ||
                                    settlement.garrisonDragons.length >= spec.maxDragons
                                  }
                                  onClick={() => onReanimateIntactRemains(rem.id)}
                                  className="dj-pennant-spear dj-pennant-brass text-[10px] !py-0.5"
                                >
                                  Reanimate
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onBreakDownIntactRemains(rem.id)}
                                  className="dj-pennant-spear dj-pennant-slate text-[10px] !py-0.5"
                                >
                                  +{rem.level * 2} Bone
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    {/* Scratch Skeleton Stepper */}
                    <div className="pt-1.5 border-t border-[#3A3530] flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[#9E927E]">Scratch Lv:</span>
                        <button
                          type="button"
                          onClick={() => setScratchLevel((lv) => Math.max(1, lv - 1))}
                          className="px-2 py-0.5 dj-plate-notched text-[#FCE49C] cursor-pointer"
                        >
                          -
                        </button>
                        <strong className="text-[#FCE49C] tabular-nums px-1">
                          {scratchLevel}
                        </strong>
                        <button
                          type="button"
                          onClick={() => setScratchLevel((lv) => Math.min(10, lv + 1))}
                          className="px-2 py-0.5 dj-plate-notched text-[#FCE49C] cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={
                          settlement.treasury.bulkDragonBone < scratchLevel * 4 ||
                          settlement.treasury.gems['GEM-06'] < 1 ||
                          settlement.garrisonDragons.length >= spec.maxDragons
                        }
                        onClick={() => onAssembleScratchSkeleton(scratchLevel)}
                        className="dj-pennant-spear dj-pennant-brass text-[10px] !py-1"
                      >
                        Assemble ({scratchLevel * 4}B + 1G)
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* ===============================================================
              TAB 3 LEDGERS: Royal Court / Hostage Dungeon + Draconic Armory & Hoard Vault
             =============================================================== */}
          {activeTab === 'TAB_DYNASTY_FORGE_INVENTORY' && (
            <>
              {/* UPPER-RIGHT: Royal Court 1:1 Bonding, Marriage/Breeding & Hostage Dungeon */}
              <div className="dj-panel p-3.5 flex flex-col gap-2.5 shrink-0">
                <div className="grid grid-cols-2 gap-3">
                  {/* 1:1 Arcane Gem Bonding + Royal Marriage & Breeding */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between border-b border-[#3A3530] pb-1">
                      <span className="dj-header-label text-xs">
                        ROYAL COURT · BONDING &amp; DYNASTY (GEM: {settlement.treasury.gems['GEM-07']})
                      </span>
                    </div>

                    <div className="space-y-1.5 text-xs">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-[#9E927E] mr-1">Royal:</span>
                        {unbondedRoyals.length === 0 ? (
                          <span className="text-[#9E927E]">No unbonded adult royals</span>
                        ) : (
                          unbondedRoyals.map((r) => {
                            const rId = resolveRoyalMatrixIdentity(
                              r,
                              r.loadout,
                              r.originFactionId
                            );
                            const isSelected = resolvedBondRoyal?.id === r.id;
                            return (
                              <button
                                key={`bond-royal-${r.id}`}
                                type="button"
                                onClick={() => setBondRoyalId(r.id)}
                                style={
                                  isSelected
                                    ? { borderColor: rId.primaryHex, color: rId.primaryHex }
                                    : undefined
                                }
                                className={`px-2 py-0.5 dj-plate-notched cursor-pointer inline-flex items-center gap-1 ${
                                  isSelected ? 'font-bold' : 'text-[#9E927E]'
                                }`}
                              >
                                <span
                                  className="inline-block w-2 h-2 shrink-0"
                                  style={{ backgroundColor: rId.primaryHex }}
                                />
                                <span>
                                  {r.name} ({rId.raceName})
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-[#9E927E] mr-1">Mount:</span>
                        {unbondedDragons.length === 0 ? (
                          <span className="text-[#9E927E]">No unbonded mounts</span>
                        ) : (
                          unbondedDragons.map((d) => (
                            <button
                              key={`bond-drg-${d.id}`}
                              type="button"
                              onClick={() => setBondDragonId(d.id)}
                              className={`px-2 py-0.5 dj-plate-notched cursor-pointer ${
                                resolvedBondDragon?.id === d.id
                                  ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                                  : 'text-[#9E927E]'
                              }`}
                            >
                              {d.name}
                            </button>
                          ))
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <button
                          type="button"
                          disabled={
                            !resolvedBondRoyal ||
                            !resolvedBondDragon ||
                            settlement.treasury.gems['GEM-07'] < 1
                          }
                          onClick={() =>
                            resolvedBondRoyal &&
                            resolvedBondDragon &&
                            onBondRoyalToDragon(
                              resolvedBondRoyal.id,
                              resolvedBondDragon.id,
                              'GEM-07'
                            )
                          }
                          className="flex-1 dj-pennant-spear dj-pennant-sky text-[11px] !py-1"
                        >
                          <span>BOND 1:1 (1 ARCANE GEM)</span>
                        </button>

                        {unwedCourtRoyals.length >= 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              onWedRoyals(
                                unwedCourtRoyals[0].id,
                                unwedCourtRoyals[1].id,
                                false
                              )
                            }
                            className="dj-pennant-spear dj-pennant-brass text-[11px] !py-1"
                            title="Unite two unwed court royals into Monarchs (20px Aura) & Dual-Element Bloodline"
                          >
                            <span>WED COURT PAIR</span>
                          </button>
                        )}

                        {weddedPair && onSireRoyalHeir && (
                          <button
                            type="button"
                            disabled={
                              settlement.royalCourt.length >= spec.maxRoyals ||
                              settlement.treasury.silverCoins < 40
                            }
                            onClick={() =>
                              onSireRoyalHeir(weddedPair[0].id, weddedPair[1].id)
                            }
                            className="dj-pennant-spear dj-pennant-brass text-[11px] !py-1"
                            title="Splice Royal Heir inheriting parent Race & Dual-Element Bloodline"
                          >
                            <span>SIRE HEIR (40S)</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Hostage Dungeon */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between border-b border-[#3A3530] pb-1">
                      <span className="dj-header-label text-xs">
                        HOSTAGE DUNGEON ({settlement.hostages.length}/{spec.maxHostages})
                      </span>
                      {settlement.garrisonDragons.length > 0 && (
                        <div className="flex items-center gap-1">
                          {settlement.garrisonDragons.map((d) => (
                            <button
                              key={`feed-hostage-drg-${d.id}`}
                              type="button"
                              onClick={() => setHostageFeedDragonId(d.id)}
                              className={`px-1.5 py-0.5 text-[10px] dj-plate-notched cursor-pointer ${
                                resolvedHostageFeedDragonId === d.id
                                  ? 'border-[#FCE49C] text-[#FCE49C]'
                                  : 'text-[#9E927E]'
                              }`}
                            >
                              {d.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {settlement.hostages.length === 0 ? (
                      <div className="p-2 dj-plate-notched text-xs text-[#9E927E]">
                        No captive royals in dungeon. Swallow defending castle royals and regurgitate them here.
                      </div>
                    ) : (
                      <div className="space-y-1.5 max-h-24 overflow-y-auto pr-1">
                        {settlement.hostages.map((hostage) => {
                          const hId = resolveRoyalMatrixIdentity(
                            hostage,
                            hostage.loadout,
                            hostage.originFactionId
                          );
                          const targetCourtSpouse =
                            unwedCourtRoyals[0] ??
                            resolvedBondRoyal ??
                            settlement.royalCourt[0];
                          return (
                            <div
                              key={hostage.id}
                              className="p-1.5 dj-plate-notched flex items-center justify-between gap-2 text-xs"
                              style={{ borderColor: hId.primaryHex }}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className="inline-block w-2.5 h-2.5 shrink-0"
                                  style={{ backgroundColor: hId.primaryHex }}
                                  title={`${hId.raceName} · ${hId.nativeGemElement} · ${hId.auraName}`}
                                />
                                <div className="min-w-0">
                                  <span className="font-bold text-[#F4EDE0] truncate block">
                                    {hostage.name}
                                  </span>
                                  <span
                                    className="text-[10px] font-bold block truncate"
                                    style={{ color: hId.primaryHex }}
                                  >
                                    {hId.raceName} · {formatGemElementLabel(hId.nativeGemElement)} ·{' '}
                                    {hId.auraName}
                                  </span>
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                {resolvedHostageFeedDragonId && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onFeedHostageToDragon(
                                        hostage.id,
                                        resolvedHostageFeedDragonId
                                      )
                                    }
                                    className="dj-pennant-spear dj-pennant-ember text-[10px] !py-0.5"
                                  >
                                    Feed (+{calculateRoyalFeastXp(hostage)} XP)
                                  </button>
                                )}
                                {hostage.hasTiara && (
                                  <button
                                    type="button"
                                    onClick={() => onStripHostageRegalia(hostage.id)}
                                    className="dj-pennant-spear dj-pennant-brass text-[10px] !py-0.5"
                                  >
                                    Strip (+5G)
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onRansomHostage(hostage.id)}
                                  className="dj-pennant-spear dj-pennant-sky text-[10px] !py-0.5"
                                >
                                  Ransom (+120S)
                                </button>
                                {targetCourtSpouse && (
                                  <button
                                    type="button"
                                    disabled={settlement.treasury.silverCoins < 50}
                                    onClick={() =>
                                      onWedRoyals(targetCourtSpouse.id, hostage.id, true)
                                    }
                                    className="dj-pennant-spear dj-pennant-slate text-[10px] !py-0.5"
                                    title={`Force-wed captive ${hostage.name} (${hId.raceName}, ${hId.nativeGemElement}) to ${targetCourtSpouse.name}`}
                                  >
                                    Wed (50S)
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
              </div>

              {/* LOWER-RIGHT: Draconic Metallurgy Armory & Hoard Vault (Zero <select>, Unhelmeted View) */}
              <div className="dj-panel p-3.5 flex-1 flex flex-col justify-between min-h-0 overflow-hidden">
                <div className="space-y-2 overflow-y-auto pr-1">
                  {/* Recipient Selector Plates with True Elemental Bloodline Colors */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3A3530] pb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="dj-header-label text-xs">
                        DRACONIC ARMORY &amp; RELIC FORGE
                      </span>
                      <span
                        className="px-2 py-0.5 text-[10px] dj-plate-notched font-bold inline-flex items-center gap-1"
                        style={{
                          borderColor: activeForgeRecipientIdentity.primaryHex,
                          color: activeForgeRecipientIdentity.primaryHex,
                        }}
                      >
                        <span
                          className="inline-block w-2 h-2"
                          style={{ backgroundColor: activeForgeRecipientIdentity.primaryHex }}
                        />
                        {activeForgeRecipientIdentity.raceName} ·{' '}
                        {activeForgeRecipientIdentity.auraName} (
                        {activeForgeRecipientIdentity.feudalRank === FeudalRank.MONARCH
                          ? 'Monarch 20px'
                          : 'Royal 14px'}
                        )
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      {(() => {
                        const kId = resolveRoyalMatrixIdentity(
                          playerFaction.knight,
                          playerFaction.knight.loadout,
                          playerFaction.id
                        );
                        const isKnightSel = forgeRecipientId === 'KNIGHT';
                        return (
                          <button
                            type="button"
                            onClick={() => setForgeRecipientId('KNIGHT')}
                            style={
                              isKnightSel
                                ? { borderColor: kId.primaryHex, color: kId.primaryHex }
                                : undefined
                            }
                            className={`px-2 py-0.5 text-xs dj-plate-notched cursor-pointer inline-flex items-center gap-1 ${
                              isKnightSel ? 'font-bold' : 'text-[#9E927E]'
                            }`}
                          >
                            <span
                              className="inline-block w-2 h-2 shrink-0"
                              style={{ backgroundColor: kId.primaryHex }}
                            />
                            {playerFaction.knight.name} ({kId.raceName})
                          </button>
                        );
                      })()}
                      {settlement.royalCourt
                        .filter((r) => r.rank !== 'BIO-02')
                        .map((r) => {
                          const rId = resolveRoyalMatrixIdentity(
                            r,
                            r.loadout,
                            r.originFactionId
                          );
                          const isSel = forgeRecipientId === r.id;
                          return (
                            <button
                              key={`rec-${r.id}`}
                              type="button"
                              onClick={() => setForgeRecipientId(r.id)}
                              style={
                                isSel
                                  ? { borderColor: rId.primaryHex, color: rId.primaryHex }
                                  : undefined
                              }
                              className={`px-2 py-0.5 text-xs dj-plate-notched cursor-pointer inline-flex items-center gap-1 ${
                                isSel ? 'font-bold' : 'text-[#9E927E]'
                              }`}
                            >
                              <span
                                className="inline-block w-2 h-2 shrink-0"
                                style={{ backgroundColor: rId.primaryHex }}
                              />
                              {rId.isDualElement && rId.secondaryHex && (
                                <span
                                  className="inline-block w-2 h-2 shrink-0"
                                  style={{ backgroundColor: rId.secondaryHex }}
                                />
                              )}
                              {r.name} ({rId.raceName})
                            </button>
                          );
                        })}
                    </div>
                  </div>

                  {/* Right-Hand Weapon & Armour Forge Row (Helmets removed in menu view for clear Race & Colour visibility) */}
                  <div className="p-2 dj-panel-iron space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-[#9E927E] mr-1">Weapon:</span>
                        {Object.values(WEAPON_CATALOG).map((w) => (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => {
                              setForgeRightWeapon(w.id);
                              setForgePreviewFocus('WEAPON');
                              setForgeReplayKey((k) => k + 1);
                            }}
                            className={`px-2 py-0.5 dj-plate-notched cursor-pointer ${
                              forgeRightWeapon === w.id
                                ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                                : 'text-[#9E927E]'
                            }`}
                          >
                            {w.name}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-1">
                        <span className="text-[#9E927E] mr-1">Tier:</span>
                        {Object.values(MATERIAL_CATALOG).map((m) => (
                          <button
                            key={`rh-mat-${m.id}`}
                            type="button"
                            onClick={() => {
                              setForgeRightMaterial(m.id);
                              setForgePreviewFocus('WEAPON');
                              setForgeReplayKey((k) => k + 1);
                            }}
                            className={`px-1.5 py-0.5 dj-plate-notched cursor-pointer ${
                              forgeRightMaterial === m.id
                                ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                                : 'text-[#9E927E]'
                            }`}
                          >
                            {m.name}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <div className="flex items-center gap-1">
                        <span className="text-[#9E927E] mr-1">Armour:</span>
                        {Object.values(ARMOUR_CATALOG).map((a) => (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => setForgeArmour(a.id)}
                            className={`px-1.5 py-0.5 dj-plate-notched cursor-pointer ${
                              forgeArmour === a.id
                                ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                                : 'text-[#9E927E]'
                            }`}
                          >
                            {a.name}
                          </button>
                        ))}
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
                          setForgePreviewFocus('WEAPON');
                          setForgeReplayKey((k) => k + 1);
                        }}
                        className="dj-pennant-spear dj-pennant-brass text-[11px] !py-1"
                      >
                        Forge Weapon &amp; Armour ({getMaterialStock(forgeRightMaterial).count}{' '}
                        {getMaterialStock(forgeRightMaterial).label})
                      </button>
                    </div>
                  </div>

                  {/* Left-Hand Relic Forge Row */}
                  <div className="p-2 dj-panel-iron space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <div className="flex items-center gap-1">
                        <span className="text-[#9E927E] mr-1">Relic:</span>
                        {Object.values(LEFT_HAND_CATALOG).map((lh) => (
                          <button
                            key={lh.id}
                            type="button"
                            onClick={() => {
                              setForgeLeftForm(lh.id);
                              setForgePreviewFocus('RELIC');
                              setForgeReplayKey((k) => k + 1);
                            }}
                            className={`px-2 py-0.5 dj-plate-notched cursor-pointer ${
                              forgeLeftForm === lh.id
                                ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                                : 'text-[#9E927E]'
                            }`}
                          >
                            {lh.name}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-1">
                        <span className="text-[#9E927E] mr-1">Frame:</span>
                        {Object.values(MATERIAL_CATALOG).map((m) => (
                          <button
                            key={`lh-mat-${m.id}`}
                            type="button"
                            onClick={() => {
                              setForgeLeftMaterial(m.id);
                              setForgePreviewFocus('RELIC');
                              setForgeReplayKey((k) => k + 1);
                            }}
                            className={`px-1.5 py-0.5 dj-plate-notched cursor-pointer ${
                              forgeLeftMaterial === m.id
                                ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                                : 'text-[#9E927E]'
                            }`}
                          >
                            {m.name}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-[#9E927E] mr-1">Element:</span>
                        {Object.values(GEM_CATALOG).map((g) => {
                          const isElemSelected = forgeLeftElement === g.element;
                          return (
                            <button
                              key={`lh-gem-${g.id}`}
                              type="button"
                              onClick={() => {
                                setForgeLeftElement(g.element);
                                setForgePreviewFocus('RELIC');
                                setForgeReplayKey((k) => k + 1);
                              }}
                              style={
                                isElemSelected
                                  ? { borderColor: g.hex, color: g.hex }
                                  : undefined
                              }
                              className={`px-1.5 py-0.5 dj-plate-notched cursor-pointer tabular-nums inline-flex items-center gap-1 ${
                                isElemSelected ? 'font-bold' : 'text-[#9E927E]'
                              }`}
                            >
                              <span
                                className="inline-block w-2 h-2 shrink-0"
                                style={{ backgroundColor: g.hex }}
                              />
                              {formatGemElementLabel(g.element)} ({settlement.treasury.gems[g.id]})
                            </button>
                          );
                        })}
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
                          setForgePreviewFocus('RELIC');
                          setForgeReplayKey((k) => k + 1);
                        }}
                        className="dj-pennant-spear dj-pennant-sky text-[11px] !py-1"
                      >
                        Forge Left Relic
                      </button>
                    </div>
                  </div>
                </div>

                {/* Hoard Vault Compact Summary Strip */}
                <div className="pt-2 border-t border-[#3A3530] flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums shrink-0">
                  <span>
                    Ingots:{' '}
                    <strong className="text-[#FCE49C]">
                      {settlement.treasury.bronzeIngots}B / {settlement.treasury.silverIngots}S /{' '}
                      {settlement.treasury.goldIngots}G
                    </strong>
                  </span>
                  <span>
                    Ingredients:{' '}
                    <strong className="text-[#E6C985]">
                      {(Object.keys(INGREDIENT_CATALOG) as IngredientSlotId[])
                        .map((id) => `${INGREDIENT_CATALOG[id].name} ×${settlement.treasury.ingredients[id]}`)
                        .join(' · ')}
                    </strong>
                  </span>
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      {/* =====================================================================
          BOTTOM FULL-WIDTH TREASURY FOOTER BAR (Riveted Blackened-Iron & Gold)
         ===================================================================== */}
      <footer className="relative z-20 flex items-center justify-between px-6 py-2 dj-panel border-x-0 border-b-0 shrink-0 text-xs tabular-nums">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <div className="w-6 h-5 dj-inset overflow-hidden shrink-0">
              <SandResourceSpriteStage
                item={{
                  id: 'ftr-silv',
                  kind: 'METAL',
                  metalId: 'MET-02',
                  name: 'Silver',
                  weight: 1,
                  quantity: 1,
                }}
                width={28}
                height={22}
              />
            </div>
            <span className="text-[#9E927E]">Silver:</span>
            <strong className="text-sm text-[#F4EDE0]">{settlement.treasury.silverCoins}</strong>
          </div>

          <div className="flex items-center gap-2">
            <div className="w-6 h-5 dj-inset overflow-hidden shrink-0">
              <SandResourceSpriteStage
                item={{
                  id: 'ftr-gold',
                  kind: 'METAL',
                  metalId: 'MET-03',
                  name: 'Gold',
                  weight: 1,
                  quantity: 1,
                }}
                width={28}
                height={22}
              />
            </div>
            <span className="text-[#9E927E]">Gold:</span>
            <strong className="text-sm text-[#FCE49C]">{settlement.treasury.goldCoins}</strong>
          </div>

          <div className="flex items-center gap-2">
            <div className="w-6 h-5 dj-inset overflow-hidden shrink-0">
              <SandResourceSpriteStage
                item={{ id: 'ftr-sheep', kind: 'SHEEP', name: 'Sheep', weight: 3 }}
                width={28}
                height={22}
              />
            </div>
            <span className="text-[#9E927E]">Sheep:</span>
            <strong className="text-sm text-[#F4EDE0]">
              {settlement.sheepCount}/{spec.maxSheep}
            </strong>
          </div>
        </div>

        <div className="flex items-center gap-6">
          <div>
            <span className="text-[#9E927E]">Hoard Threat: </span>
            <strong className="text-sm text-[#FCE49C]">
              {hoard.score} ({hoard.tier})
            </strong>
          </div>

          <span className="text-[#8C6216]">|</span>

          {spec.isCastle ? (
            <div>
              <span className="text-[#9E927E]">Castle Tax: </span>
              <strong className="text-sm text-[#E6C985]">+{weeklyTax} Silver/wk</strong>
            </div>
          ) : (
            <div>
              <span className="text-[#9E927E]">Incubation Bonus: </span>
              <strong className="text-sm text-[#E6C985]">
                -{spec.incubationBonus} Turn(s)
              </strong>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
};
