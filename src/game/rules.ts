/**
 * Dragon Joust — v3.1 Complete & Locked Specification
 * Stage 2: Formalize & Constrain (LexLean / uor-framework Pure Domain Rules & P1-P13 Invariant Enforcers)
 */

import {
  ARMOUR_CATALOG,
  BODY_CATALOG,
  COLOR_CATALOG,
  GEM_CATALOG,
  HEAD_CATALOG,
  HELMET_CATALOG,
  LAIR_ARCHETYPE_CATALOG,
  LEFT_HAND_CATALOG,
  MATERIAL_CATALOG,
  METAL_CATALOG,
  MONSTER_CATALOG,
  PROPULSION_CATALOG,
  WEAPON_CATALOG,
} from './catalogs';
import {
  FantasyRace,
  gemElementToElementType,
  resolveRoyalMatrixIdentity,
} from '../engine/entities/RoyalMatrixAndAuras';
import {
  BodySlotId,
  CargoItem,
  ColorSlotId,
  CrownArtifact,
  DragonEntity,
  EggItem,
  FactionId,
  GemElement,
  GemSlotId,
  HeadSlotId,
  IntactRemains,
  LairOrCastle,
  MonsterEntity,
  PropulsionSlotId,
  RiderLoadout,
  RoyalPerson,
  WorldState,
} from './types';

/**
 * Deterministic Mulberry32 PRNG for P12 Auto-Battle and Gene Splicing Replay
 */
export function createDeterministicRng(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Axial Hex Distance formula (Section 6.2 & P8)
 */
export function calculateHexDistance(q1: number, r1: number, q2: number, r2: number): number {
  return (Math.abs(q1 - q2) + Math.abs(q1 + r1 - q2 - r2) + Math.abs(r1 - r2)) / 2;
}

/**
 * Section 1.2: Level-to-Size Growth Rules
 */
export function calculateDragonScale(level: number): number {
  const clamped = Math.max(1, Math.min(10, level));
  return Number((0.65 + 0.11 * (clamped - 1)).toFixed(2));
}

export function calculateDragonMaxHp(body: BodySlotId, level: number, isApexBoss = false): number {
  const baseHp = BODY_CATALOG[body].baseHp;
  const clamped = Math.max(1, Math.min(10, level));
  // +20% Base HP per level above Level 1
  const scaled = Math.round(baseHp * (1 + 0.2 * (clamped - 1)));
  return isApexBoss ? Math.round(scaled * 1.25) : scaled;
}

export function calculateDragonMass(body: BodySlotId, color: ColorSlotId, level: number): number {
  const baseMass = BODY_CATALOG[body].baseMass;
  const clamped = Math.max(1, Math.min(10, level));
  let mass = baseMass * (1 + 0.15 * (clamped - 1));
  if (color === 'Y-M03') mass *= 1.3; // Metal highest natural mass
  if (color === 'Y-R04') mass *= 0.7; // Ghost reduced physical mass
  return Math.round(mass);
}

/**
 * Section 1.2 & P7: Stomach(L) = BaseBodyStomach + 4 * (L - 1) + HeadBonus
 */
export function calculateStomachCapacity(dragon: Pick<DragonEntity, 'body' | 'head' | 'level'>): number {
  const base = BODY_CATALOG[dragon.body].baseStomach;
  const headBonus = HEAD_CATALOG[dragon.head].stomachBonus;
  const clamped = Math.max(1, Math.min(10, dragon.level));
  return base + 4 * (clamped - 1) + headBonus;
}

export function calculateStomachCargoWeight(cargo: CargoItem[]): number {
  return cargo.reduce((acc, item) => {
    if (item.kind === 'METAL' || item.kind === 'BULK_BONE') {
      return acc + item.weight * item.quantity;
    }
    return acc + item.weight;
  }, 0);
}

export function calculateRiderGearWeight(loadout: RiderLoadout | null): number {
  if (!loadout) return 0;
  const hWeight = HELMET_CATALOG[loadout.helmet].baseWeight * MATERIAL_CATALOG[loadout.helmetMaterial].weightMultiplier;
  const aWeight = ARMOUR_CATALOG[loadout.armour].baseWeight * MATERIAL_CATALOG[loadout.armourMaterial].weightMultiplier;
  const wWeight = WEAPON_CATALOG[loadout.weapon].baseWeight * MATERIAL_CATALOG[loadout.weaponMaterial].weightMultiplier;
  const lhWeight = LEFT_HAND_CATALOG[loadout.leftHandForm].baseWeight * MATERIAL_CATALOG[loadout.leftHandMaterial].weightMultiplier;
  return Number((hWeight + aWeight + wWeight + lhWeight).toFixed(2));
}

/**
 * Section 1.3 & P7: LoadRatio = (RiderGearWeight + StomachCargoWeight) / StomachCapacity
 * Zero cargo weight penalty for Star Void (Y-M02) dragons.
 */
export function calculateLoadRatio(dragon: DragonEntity, loadout: RiderLoadout | null, hasCrownOfSouth = false): number {
  const capacity = calculateStomachCapacity(dragon);
  if (capacity <= 0) return 0;
  const gearWeight = calculateRiderGearWeight(loadout);
  const cargoWeight = COLOR_CATALOG[dragon.color].zeroCargoWeightPenalty
    ? 0
    : calculateStomachCargoWeight(dragon.stomachCargo);
  const rawRatio = (gearWeight + cargoWeight) / capacity;
  return hasCrownOfSouth ? rawRatio * 0.5 : rawRatio;
}

/**
 * Section 1.2, 6.2 & P7, P8: Return Flight Sortie Range Formula (in Hexes)
 * Range(L) = BaseBodyRange + floor((L - 1) / 2) + Wing/Aura/CrownHexBonus - floor(2 * LoadRatio)
 */
export function calculateReturnHexRange(
  dragon: DragonEntity,
  loadout: RiderLoadout | null = null,
  hasCrownOfWest = false,
  hasCrownOfSouth = false
): number {
  const baseRange = BODY_CATALOG[dragon.body].baseRange;
  const levelBonus = Math.floor((Math.max(1, dragon.level) - 1) / 2);
  const propBonus = PROPULSION_CATALOG[dragon.propulsion].rangeBonusHexes;
  const crownBonus = (hasCrownOfWest ? 2 : 0) + (loadout?.helmet === 'H-REG-03' ? 2 : 0);
  const loadRatio = calculateLoadRatio(dragon, loadout, hasCrownOfSouth);
  const weightPenalty = COLOR_CATALOG[dragon.color].zeroCargoWeightPenalty ? 0 : Math.floor(2 * loadRatio);
  return Math.max(2, baseRange + levelBonus + propBonus + crownBonus - weightPenalty);
}

/**
 * Section 1.2: XP Threshold Curve XP_next(L) = 50 * (L^2)
 */
export function calculateXpThreshold(level: number): number {
  return 50 * level * level;
}

/**
 * Applies XP to a dragon and scales its HP and Level up to Max Level 10
 */
export function grantDragonXp(dragon: DragonEntity, xpGain: number): DragonEntity {
  let level = dragon.level;
  let xp = dragon.xp + xpGain;
  let maxHp = dragon.maxHp;
  let hp = dragon.hp;

  while (level < 10 && xp >= calculateXpThreshold(level)) {
    xp -= calculateXpThreshold(level);
    level += 1;
    const isApex = dragon.specialTitle === 'Dragon God' || dragon.specialTitle === 'Draco Diablo';
    const nextMaxHp = calculateDragonMaxHp(dragon.body, level, isApex);
    const hpDelta = Math.max(0, nextMaxHp - maxHp);
    maxHp = nextMaxHp;
    hp = Math.min(maxHp, hp + hpDelta);
  }

  return {
    ...dragon,
    level,
    xp,
    maxHp,
    hp,
  };
}

/**
 * Section 1.3: Impact / Collision Formula
 * ClashScore = (25 * HeightAdvantage) + (ClosingSpeed * MassFactor) + WeaponReachMod + HeadImpactBonus
 */
export function calculateClashScore(params: {
  heightAdvantageNormalized: number; // -1 to +1 (positive means higher on screen)
  closingSpeed: number; // 0 to 400
  dragon: DragonEntity;
  loadout: RiderLoadout | null;
  parryActive: boolean;
  heightWeight?: number;
}): number {
  if (params.parryActive) {
    // Parry / Left-Hand Shield Rule overrides enemy height, mass, and stoop advantage
    return 9999;
  }
  const hWeight = params.heightWeight ?? 25;
  const mass = calculateDragonMass(params.dragon.body, params.dragon.color, params.dragon.level);
  const massFactor = mass / 35;
  const weaponMod = params.loadout
    ? WEAPON_CATALOG[params.loadout.weapon].reachBonus *
      MATERIAL_CATALOG[params.loadout.weaponMaterial].powerMultiplier
    : 0;
  const headBonus = HEAD_CATALOG[params.dragon.head].impactBonus;
  const helmBonus = params.loadout ? HELMET_CATALOG[params.loadout.helmet].impactBonus : 0;
  const propDiveBonus = PROPULSION_CATALOG[params.dragon.propulsion].diveSlashBonus;

  return (
    hWeight * params.heightAdvantageNormalized +
    (params.closingSpeed * 0.12) * massFactor +
    weaponMod +
    headBonus +
    helmBonus +
    propDiveBonus
  );
}

/**
 * Invariant P1: Bone & Afterlife Conservation
 * Living dragon drops Intact Remains at most once on permadeath;
 * Skeleton (Y-M01), Angel (Y-P01), and Demon (Y-P02) strictly drop 0 bones on defeat.
 */
export function resolveDragonPermadeathBoneDrop(dragon: DragonEntity): {
  deadDragon: DragonEntity;
  droppedRemains: IntactRemains | null;
} {
  if (dragon.intactBoneDropped || COLOR_CATALOG[dragon.color].leavesNoBones) {
    return {
      deadDragon: { ...dragon, hp: 0, intactBoneDropped: true },
      droppedRemains: null,
    };
  }
  const remains: IntactRemains = {
    id: `bone-${dragon.id}`,
    originalDragonId: dragon.id,
    dragonName: dragon.name,
    level: dragon.level,
    weight: 4 + dragon.level * 2,
    body: dragon.body,
    color: dragon.color,
    head: dragon.head,
    propulsion: dragon.propulsion,
  };
  return {
    deadDragon: { ...dragon, hp: 0, intactBoneDropped: true },
    droppedRemains: remains,
  };
}

/**
 * Invariant P2: Crown Uniqueness Audit & Atomic Move
 * Ensures every Crown exists in exactly 1 location at all times.
 */
export function verifyCrownUniqueness(crowns: CrownArtifact[]): boolean {
  const ids = new Set<string>();
  for (const c of crowns) {
    if (ids.has(c.id)) return false;
    ids.add(c.id);
    if (!c.location || !c.location.type) return false;
  }
  return ids.size === crowns.length;
}

export function relocateCrownAtomically(
  crowns: CrownArtifact[],
  crownId: string,
  newLocation: CrownArtifact['location']
): CrownArtifact[] {
  return crowns.map((c) => (c.id === crownId ? { ...c, location: newLocation } : c));
}

/**
 * Invariant P3: Two-Key Castle Taxation
 * Weekly Castle tax income is paid (> 0) if and only if the same faction owns BOTH
 * the Castle and its linked Crown (100% when worn inside the Castle; 50% when vaulted elsewhere; 0% if either key is missing).
 */
export function calculateCastleWeeklyTax(
  castle: LairOrCastle,
  crowns: CrownArtifact[]
): number {
  const spec = LAIR_ARCHETYPE_CATALOG[castle.archetypeId];
  if (!spec.isCastle || !castle.linkedCrownId || castle.ownerFactionId === 'NEUTRAL') {
    return 0;
  }
  const crown = crowns.find((c) => c.id === castle.linkedCrownId);
  if (!crown) return 0;

  if (crown.location.type === 'WORN') {
    if (crown.location.factionId === castle.ownerFactionId) {
      if (crown.location.settlementId === castle.id) {
        return spec.weeklyTaxSilver; // 100% when worn inside the linked Castle
      }
      return Math.floor(spec.weeklyTaxSilver * 0.5); // 50% when worn outside the Castle
    }
    return 0;
  }

  if (crown.location.type === 'VAULT') {
    if (crown.location.factionId === castle.ownerFactionId) {
      return Math.floor(spec.weeklyTaxSilver * 0.5); // 50% when vaulted
    }
    return 0;
  }

  return 0;
}

/**
 * Invariant P4: Garrison Cap & Slot Order
 * Full Lairs/Castles never exceed 4 stationed dragons (2 for Mid-Sea Island Mini-Lairs);
 * defensive gauntlets strictly execute in exact Slot 1 -> N order, with a stationed
 * Dragon Knight automatically riding the strongest stationed dragon in the final wave.
 */
export function canAddDragonToGarrison(settlement: LairOrCastle): boolean {
  const cap = LAIR_ARCHETYPE_CATALOG[settlement.archetypeId].maxDragons;
  return settlement.garrisonDragons.length < cap;
}

export interface GauntletWaveDescriptor {
  waveIndex: number; // 1 to N
  dragon: DragonEntity;
  riderType: 'FERAL' | 'BONDED_ROYAL' | 'DRAGON_KNIGHT';
  riderName: string | null;
  loadout: RiderLoadout | null;
  wingmanMonsters: MonsterEntity[];
}

export function buildOrderedGauntletWaves(
  settlement: LairOrCastle,
  stationedKnight: { name: string; loadout: RiderLoadout; woundedTurns: number } | null
): GauntletWaveDescriptor[] {
  const cap = LAIR_ARCHETYPE_CATALOG[settlement.archetypeId].maxDragons;
  const dragons = settlement.garrisonDragons.slice(0, cap);
  if (dragons.length === 0) return [];

  // Identify strongest dragon index if stationed Knight is healthy
  let knightDragonId: string | null = null;
  if (stationedKnight && stationedKnight.woundedTurns === 0) {
    let bestScore = -1;
    for (const d of dragons) {
      const score = d.level * 1000 + d.maxHp;
      if (score > bestScore) {
        bestScore = score;
        knightDragonId = d.id;
      }
    }
  }

  // If a stationed Knight rides the strongest dragon, ensure it deploys in the final wave while keeping Slot 1..N relative order
  const orderedDragons = [...dragons];
  if (knightDragonId) {
    const idx = orderedDragons.findIndex((d) => d.id === knightDragonId);
    if (idx !== -1 && idx !== orderedDragons.length - 1) {
      const [kDragon] = orderedDragons.splice(idx, 1);
      orderedDragons.push(kDragon);
    }
  }

  return orderedDragons.map((dragon, index) => {
    const waveSlot = (index + 1) as 1 | 2 | 3 | 4;
    const wingmanMonsters = settlement.monsterDefenders.filter(
      (m) => m.assignedWaveSlot === waveSlot
    );

    if (knightDragonId === dragon.id && stationedKnight) {
      return {
        waveIndex: waveSlot,
        dragon,
        riderType: 'DRAGON_KNIGHT',
        riderName: stationedKnight.name,
        loadout: stationedKnight.loadout,
        wingmanMonsters,
      };
    }

    if (dragon.bondedRoyalId) {
      const royal = settlement.royalCourt.find(
        (r) => r.id === dragon.bondedRoyalId && r.woundedTurns === 0 && !r.isHostage
      );
      if (royal) {
        return {
          waveIndex: waveSlot,
          dragon,
          riderType: 'BONDED_ROYAL',
          riderName: royal.name,
          loadout: royal.loadout,
          wingmanMonsters,
        };
      }
    }

    return {
      waveIndex: waveSlot,
      dragon,
      riderType: 'FERAL',
      riderName: null,
      loadout: null,
      wingmanMonsters,
    };
  });
}

/**
 * Invariant P5 & P6: Castle No-Breeding Boundary & Afterlife Sterility
 * Hatchery capacity and Breeding Den actions are strictly 0 / rejected inside Castles and Mini-Lairs.
 * Skeleton, Angel, and Demon dragons are strictly rejected from breeding.
 */
export function validateBreedingAttempt(
  settlement: LairOrCastle,
  sire: DragonEntity,
  dam: DragonEntity
): { valid: boolean; reason?: string } {
  const spec = LAIR_ARCHETYPE_CATALOG[settlement.archetypeId];
  if (!spec.allowsBreeding || spec.isCastle) {
    return { valid: false, reason: 'P5 Violation: Castles and Mini-Lairs have no Breeding Den or Hatchery.' };
  }
  const maxEggs = settlement.hatcheryUpgraded ? 3 : spec.maxEggs;
  if (settlement.hatcheryEggs.length >= maxEggs) {
    return { valid: false, reason: 'Hatchery nest slots are full.' };
  }
  if (sire.id === dam.id) {
    return { valid: false, reason: 'Sire and Dam must be two distinct dragons.' };
  }
  if (COLOR_CATALOG[sire.color].isSterile || COLOR_CATALOG[dam.color].isSterile) {
    return { valid: false, reason: 'P6 Violation: Skeleton, Angel, and Demon dragons are sterile.' };
  }
  if (sire.breedingCooldownDays > 0 || dam.breedingCooldownDays > 0) {
    return { valid: false, reason: 'One or both parents are on a 3-Day breeding cooldown.' };
  }
  if (settlement.treasury.silverCoins < 30) {
    return { valid: false, reason: 'Requires 30 Silver Coins breeding fee.' };
  }
  return { valid: true };
}

export function gemElementToDragonColor(el?: GemElement | string): ColorSlotId {
  switch (el) {
    case 'Fire':
      return 'Y-C01';
    case 'Frost':
      return 'Y-C02';
    case 'Lightning':
      return 'Y-C03';
    case 'Venom':
    case 'Venom-Acid':
      return 'Y-C04';
    case 'Holy':
      return 'Y-R01';
    case 'Dark':
    case 'Darkness':
      return 'Y-R02';
    case 'Arcane':
      return 'Y-R03';
    case 'Ghost':
      return 'Y-R04';
    default:
      return 'Y-C01';
  }
}

/**
 * Section 9.2: Dragon Gene Splicing & Dormant Inheritance Rules
 * Includes Bonded Royal Elemental Bloodline Resonance when Sire or Dam is 1:1 bonded to a Court Royal.
 */
export function spliceDragonGenetics(
  settlement: LairOrCastle,
  sire: DragonEntity,
  dam: DragonEntity,
  rng: () => number
): EggItem {
  const isNobleLair = settlement.archetypeId === 'LAIR-06';

  // 1. Body (X) Inheritance: 50/50, or 70% toward local Noble Body in a Noble Breeding Lair
  let body: BodySlotId = rng() < 0.5 ? sire.body : dam.body;
  if (isNobleLair) {
    const realmBodyMap: Partial<Record<LairOrCastle['cardinalRealm'], BodySlotId>> = {
      East: 'X-N01',
      South: 'X-N02',
      West: 'X-N03',
      North: 'X-N04',
    };
    const favoredBody = realmBodyMap[settlement.cardinalRealm];
    if (favoredBody && (sire.body === favoredBody || dam.body === favoredBody)) {
      body = rng() < 0.7 ? favoredBody : rng() < 0.5 ? sire.body : dam.body;
    }
  }

  // 2. Propulsion (W) Active vs. Dormant Inheritance
  const sireMode = PROPULSION_CATALOG[sire.propulsion].mode;
  const damMode = PROPULSION_CATALOG[dam.propulsion].mode;
  let propulsion: PropulsionSlotId;
  let dormantPropulsion: PropulsionSlotId;

  if (sireMode === damMode) {
    const sireDormMode = PROPULSION_CATALOG[sire.dormantPropulsion].mode;
    const damDormMode = PROPULSION_CATALOG[dam.dormantPropulsion].mode;
    const awakenChance = isNobleLair ? 0.5 : 0.35;
    if (sireDormMode === damDormMode && sireDormMode !== sireMode && rng() < awakenChance) {
      propulsion = rng() < 0.5 ? sire.dormantPropulsion : dam.dormantPropulsion;
      dormantPropulsion = rng() < 0.5 ? sire.propulsion : dam.propulsion;
    } else {
      propulsion = rng() < 0.5 ? sire.propulsion : dam.propulsion;
      dormantPropulsion = rng() < 0.5 ? sire.dormantPropulsion : dam.dormantPropulsion;
    }
  } else {
    // Cross-Mode (Winged Common x Wingless Noble): 50% Active Wing / 50% Active Noble Aura
    if (rng() < 0.5) {
      propulsion = sire.propulsion;
      dormantPropulsion = dam.propulsion;
    } else {
      propulsion = dam.propulsion;
      dormantPropulsion = sire.propulsion;
    }
  }

  // 3. Color (Y) Inheritance, Catalysts & Bonded Royal Elemental Bloodline Resonance
  let color: ColorSlotId;
  let secondaryColor: ColorSlotId | undefined;
  let dormantColor: ColorSlotId = rng() < 0.5 ? dam.color : sire.color;

  const sireTier = COLOR_CATALOG[sire.color].tier;
  const damTier = COLOR_CATALOG[dam.color].tier;
  const bothIngots = sire.catalystIngotDigested && dam.catalystIngotDigested;
  const metalChance = bothIngots ? (settlement.archetypeId === 'LAIR-02' ? 0.5 : 0.3) : 0;
  const starVoidChance =
    sireTier === 'Rare' &&
    damTier === 'Rare' &&
    sire.color !== dam.color &&
    (settlement.archetypeId === 'LAIR-01' || isNobleLair)
      ? 0.25
      : 0;
  const tigerChance =
    sire.color !== dam.color
      ? (settlement.cardinalRealm === 'West' && isNobleLair) ||
        sire.color === 'Y-M04' ||
        dam.color === 'Y-M04'
        ? 0.3
        : 0.15
      : 0;

  const catalystGem = sire.catalystGemDigested || dam.catalystGemDigested;

  // Check if Sire or Dam is 1:1 bonded to a Royal in the court for Elemental Bloodline Resonance
  const sireRoyal = sire.bondedRoyalId
    ? settlement.royalCourt.find((r) => r.id === sire.bondedRoyalId)
    : undefined;
  const damRoyal = dam.bondedRoyalId
    ? settlement.royalCourt.find((r) => r.id === dam.bondedRoyalId)
    : undefined;
  const bondedRoyalElements: GemElement[] = [];
  if (sireRoyal) {
    const idA = resolveRoyalMatrixIdentity(sireRoyal);
    bondedRoyalElements.push(idA.nativeGemElement);
    if (idA.secondaryGemElement) bondedRoyalElements.push(idA.secondaryGemElement);
  }
  if (damRoyal) {
    const idB = resolveRoyalMatrixIdentity(damRoyal);
    bondedRoyalElements.push(idB.nativeGemElement);
    if (idB.secondaryGemElement) bondedRoyalElements.push(idB.secondaryGemElement);
  }

  const roll = rng();
  if (metalChance > 0 && roll < metalChance) {
    color = 'Y-M03';
  } else if (starVoidChance > 0 && roll < metalChance + starVoidChance) {
    color = 'Y-M02';
  } else if (tigerChance > 0 && roll < metalChance + starVoidChance + tigerChance) {
    color = 'Y-M04';
    secondaryColor = dam.color;
  } else if (catalystGem && rng() < 0.4) {
    color = GEM_CATALOG[catalystGem].colorLink;
  } else if (bondedRoyalElements.length > 0 && rng() < 0.25) {
    const chosenEl = bondedRoyalElements[Math.floor(rng() * bondedRoyalElements.length)];
    color = gemElementToDragonColor(chosenEl);
    dormantColor = sire.color;
  } else {
    const cRoll = rng();
    if (cRoll < 0.45) {
      color = sire.color;
      dormantColor = dam.color;
    } else if (cRoll < 0.9) {
      color = dam.color;
      dormantColor = sire.color;
    } else {
      color = rng() < 0.5 ? sire.dormantColor : dam.dormantColor;
    }
  }

  // 4. Head (Z): 50% Sire / 50% Dam
  const head: HeadSlotId = rng() < 0.5 ? sire.head : dam.head;

  // Base 4 turns incubation, modified by Lair bonus (min 1 turn)
  const spec = LAIR_ARCHETYPE_CATALOG[settlement.archetypeId];
  const turnsRemaining = Math.max(1, 4 - spec.incubationBonus);

  return {
    id: `egg-${Date.now()}-${Math.floor(rng() * 10000)}`,
    sireName: sire.name,
    damName: dam.name,
    turnsRemaining,
    offspringTemplate: {
      name: `${COLOR_CATALOG[color].name} ${BODY_CATALOG[body].name}`,
      factionId: settlement.ownerFactionId,
      body,
      color,
      secondaryColor,
      head,
      propulsion,
      dormantColor,
      dormantPropulsion,
    },
  };
}

/**
 * Invariant P6 & Section 4.5: Consecration (Angel) and Desecration (Demon)
 * Wingless Noble dragons consecrated or desecrated strictly retain wingless loop propulsion.
 */
export function transformRemainsToPlanarDragon(
  remains: IntactRemains,
  targetState: 'Y-P01' | 'Y-P02',
  factionId: FactionId
): { planarDragon: DragonEntity; gemRewardCount: number; gemId: GemSlotId } {
  const isAngel = targetState === 'Y-P01';
  const propulsion: PropulsionSlotId = isAngel ? 'W-P01' : 'W-P02';
  // P6 Note: BODY_CATALOG[remains.body].isNoble determines whether W-P01/W-P02 renders/flies as Wingless Loop or Winged Flap!
  const maxHp = calculateDragonMaxHp(remains.body, remains.level, false);
  const gemRewardCount = remains.level >= 8 ? 3 : remains.level >= 5 ? 2 : 1;

  const planarDragon: DragonEntity = {
    id: `${isAngel ? 'angel' : 'demon'}-${remains.originalDragonId}`,
    name: `${isAngel ? 'Seraph' : 'Hellfiend'} ${remains.dragonName}`,
    factionId,
    level: remains.level,
    xp: 0,
    hp: maxHp,
    maxHp,
    body: remains.body,
    color: targetState,
    head: remains.head,
    propulsion,
    dormantColor: remains.color,
    dormantPropulsion: remains.propulsion,
    stomachCargo: [],
    bondedRoyalId: null,
    breedingCooldownDays: 0,
    catalystGemDigested: null,
    catalystIngotDigested: false,
    hasFlownThisTurn: false,
    intactBoneDropped: true, // P1: Planar afterlife dragons leave no bones on death
  };

  return {
    planarDragon,
    gemRewardCount,
    gemId: isAngel ? 'GEM-05' : 'GEM-06',
  };
}

/**
 * Invariant P10: Dynamic Planar Top-4 Roster
 * Kingdom of Heaven and Kingdom of Hell always rank their 4 gauntlet waves from the match's
 * Top 4 highest-level consecrated/desecrated dragons (ordered weakest to strongest, Waves 1-4),
 * backfilled by Level 4 Guardians/Fiends if fewer than 4 exist, assigning Dragon God / Draco Diablo
 * strictly to Wave 4's strongest mount (+25% HP).
 */
export function buildDynamicPlanarGarrison(
  plane: 'Heaven' | 'Hell',
  consecratedOrDesecratedPool: DragonEntity[]
): DragonEntity[] {
  const isHeaven = plane === 'Heaven';
  const color: ColorSlotId = isHeaven ? 'Y-P01' : 'Y-P02';
  const prop: PropulsionSlotId = isHeaven ? 'W-P01' : 'W-P02';

  // Sort pool strongest to weakest first to pick Top 4
  const sortedDesc = [...consecratedOrDesecratedPool].sort(
    (a, b) => b.level * 1000 + b.maxHp - (a.level * 1000 + a.maxHp)
  );
  const top4 = sortedDesc.slice(0, 4);

  // Backfill with Level 4 Celestial Guardians / Hellfire Fiends if fewer than 4 exist
  while (top4.length < 4) {
    const idx = top4.length + 1;
    const body: BodySlotId = idx % 2 === 0 ? 'X-C04' : 'X-N01';
    const maxHp = calculateDragonMaxHp(body, 4, false);
    top4.push({
      id: `planar-guard-${plane.toLowerCase()}-${idx}`,
      name: isHeaven ? `Celestial Guardian ${idx}` : `Hellfire Fiend ${idx}`,
      factionId: 'NEUTRAL',
      level: 4,
      xp: 0,
      hp: maxHp,
      maxHp,
      body,
      color,
      head: isHeaven ? 'Z-02' : 'Z-01',
      propulsion: prop,
      dormantColor: color,
      dormantPropulsion: prop,
      stomachCargo: [],
      bondedRoyalId: null,
      breedingCooldownDays: 0,
      catalystGemDigested: null,
      catalystIngotDigested: false,
      hasFlownThisTurn: false,
      intactBoneDropped: true,
    });
  }

  // Order weakest to strongest for Waves 1 -> 4
  const orderedAsc = top4.sort(
    (a, b) => a.level * 1000 + a.maxHp - (b.level * 1000 + b.maxHp)
  );

  return orderedAsc.map((d, idx) => {
    const isWave4Apex = idx === 3;
    const title = isWave4Apex ? (isHeaven ? 'Dragon God' : 'Draco Diablo') : undefined;
    const maxHp = calculateDragonMaxHp(d.body, d.level, isWave4Apex);
    return {
      ...d,
      maxHp,
      hp: maxHp,
      specialTitle: title,
    };
  });
}

/**
 * Invariant P9: 1:1 Dynasty Bond & Atomic Severance + Recapture Reversion
 */
export function bondRoyalToDragon(
  royal: RoyalPerson,
  dragon: DragonEntity
): { updatedRoyal: RoyalPerson; updatedDragon: DragonEntity } {
  if (royal.rank === 'BIO-02') {
    throw new Error('Royal Children cannot bond dragons until maturing into Prince/Princess.');
  }
  if (royal.bondedDragonId || dragon.bondedRoyalId) {
    throw new Error('P9 Violation: 1:1 bond requires both Royal and Dragon to be unbonded.');
  }
  return {
    updatedRoyal: { ...royal, bondedDragonId: dragon.id },
    updatedDragon: { ...dragon, bondedRoyalId: royal.id },
  };
}

export function severBondOnDragonDeath(
  royals: RoyalPerson[],
  deadDragonId: string
): RoyalPerson[] {
  return royals.map((r) =>
    r.bondedDragonId === deadDragonId ? { ...r, bondedDragonId: null } : r
  );
}

export function revertRecapturedRoyal(
  royal: RoyalPerson,
  capturingFactionId: FactionId
): RoyalPerson {
  if (royal.isForceWed && royal.originFactionId === capturingFactionId) {
    return {
      ...royal,
      currentFactionId: capturingFactionId,
      isForceWed: false,
      isHostage: false,
    };
  }
  return {
    ...royal,
    currentFactionId: capturingFactionId,
    isHostage: royal.originFactionId !== capturingFactionId,
  };
}

/**
 * Royal Matrix Marriage & Dual-Element Bloodline Union
 * Weds two unwed adult royals (`royalA` from Court, `royalB` from Court or Hostages),
 * promotes both to Monarch (`BIO-04`, expanding their Always-On Racial Sand Aura to 20px / 2.0x force),
 * and merges their elemental bloodlines so inter-elemental marriages grant Dual-Element manipulation!
 */
export function wedRoyals(
  royalA: RoyalPerson,
  royalB: RoyalPerson,
  isForcedHostageWedding = false
): { updatedRoyalA: RoyalPerson; updatedRoyalB: RoyalPerson } {
  if (royalA.id === royalB.id) {
    throw new Error('A Royal cannot wed themselves.');
  }
  if (royalA.rank === 'BIO-02' || royalB.rank === 'BIO-02') {
    throw new Error('Royal Children cannot wed until maturing into Prince/Princess.');
  }
  if (royalA.spouseId || royalB.spouseId) {
    throw new Error('Both Royals must be unwed to enter a Dynasty Marriage.');
  }

  const idA = resolveRoyalMatrixIdentity(royalA);
  const idB = resolveRoyalMatrixIdentity(royalB);
  const mergedMask = idA.attunedElementsMask | idB.attunedElementsMask;

  const secondaryForA =
    idB.nativeGemElement !== idA.nativeGemElement
      ? idB.nativeGemElement
      : royalA.secondaryElement ?? idB.secondaryGemElement;
  const secondaryForB =
    idA.nativeGemElement !== idB.nativeGemElement
      ? idA.nativeGemElement
      : royalB.secondaryElement ?? idA.secondaryGemElement;

  const updatedRoyalA: RoyalPerson = {
    ...royalA,
    rank: 'BIO-04',
    spouseId: royalB.id,
    race: idA.race,
    nativeElement: idA.nativeGemElement,
    secondaryElement: secondaryForA,
    attunedElementsMask: mergedMask,
  };

  const updatedRoyalB: RoyalPerson = {
    ...royalB,
    rank: 'BIO-04',
    spouseId: royalA.id,
    currentFactionId: royalA.currentFactionId,
    isHostage: false,
    isForceWed: isForcedHostageWedding ? true : royalB.isForceWed,
    race: idB.race,
    nativeElement: idB.nativeGemElement,
    secondaryElement: secondaryForB,
    attunedElementsMask: mergedMask,
  };

  return { updatedRoyalA, updatedRoyalB };
}

const RACIAL_HEIR_NAMES: Record<FantasyRace, { M: string[]; F: string[] }> = {
  [FantasyRace.HUMAN]: {
    M: ['Edmund', 'Aldric', 'Gareth', 'Julian'],
    F: ['Helena', 'Rosalind', 'Evelyn', 'Beatrice'],
  },
  [FantasyRace.ELF]: {
    M: ['Aelar', 'Caelum', 'Thalion', 'Sylvar'],
    F: ['Aeris', 'Liora', 'Syllana', 'Elenya'],
  },
  [FantasyRace.DWARF]: {
    M: ['Thorin', 'Baelin', 'Durin', 'Thrain'],
    F: ['Brunhilde', 'Dagna', 'Helga', 'Astrid'],
  },
  [FantasyRace.ORC]: {
    M: ['Gorak', 'Kaelok', 'Drogash', 'Throm'],
    F: ['Grisha', 'Varka', 'Mogra', 'Draka'],
  },
  [FantasyRace.DOGMAN]: {
    M: ['Fenris', 'Wulfgar', 'Rollo', 'Bryn'],
    F: ['Lyra', 'Freya', 'Skadi', 'Ylva'],
  },
  [FantasyRace.MINOTAUR]: {
    M: ['Asterion', 'Tauron', 'Minos', 'Karnos'],
    F: ['Pasiphae', 'Ariadne', 'Kallisto', 'Thera'],
  },
  [FantasyRace.BIRDMAN]: {
    M: ['Zephyrus', 'Aquilo', 'Talon', 'Corvus'],
    F: ['Zephyra', 'Aurelia', 'Sora', 'Valeria'],
  },
  [FantasyRace.PTERODACTYL_MAN]: {
    M: ['Soran', 'Quetzal', 'Pteran', 'Tlaloc'],
    F: ['Itzel', 'Xochitl', 'Azura', 'Kalani'],
  },
};

/**
 * Mendelian Royal Offspring Gene Splicing (`spliceRoyalOffspring`)
 * Splices two wedded Royals (`parentA` and `parentB`) to produce a `BIO-02` Royal Child
 * who inherits Race (50% Sire / 50% Dam), Primary Elemental Bloodline (50% Sire / 50% Dam),
 * and Dual-Element Bloodline (`secondaryElement` + combined `attunedElementsMask`) when parents differ!
 */
export function spliceRoyalOffspring(
  parentA: RoyalPerson,
  parentB: RoyalPerson,
  settlementOwnerFactionId: FactionId,
  day: number,
  rng: () => number
): RoyalPerson {
  const idA = resolveRoyalMatrixIdentity(parentA);
  const idB = resolveRoyalMatrixIdentity(parentB);

  const gender: 'M' | 'F' = rng() < 0.5 ? 'M' : 'F';
  const inheritRaceFromA = rng() < 0.5;
  const race: FantasyRace = inheritRaceFromA ? idA.race : idB.race;

  const inheritElemFromA = rng() < 0.5;
  const nativeElement: GemElement = inheritElemFromA
    ? idA.nativeGemElement
    : idB.nativeGemElement;
  const otherParentElement: GemElement = inheritElemFromA
    ? idB.nativeGemElement
    : idA.nativeGemElement;

  const secondaryElement: GemElement | undefined =
    otherParentElement !== nativeElement
      ? otherParentElement
      : idA.secondaryGemElement && idA.secondaryGemElement !== nativeElement
      ? idA.secondaryGemElement
      : idB.secondaryGemElement && idB.secondaryGemElement !== nativeElement
      ? idB.secondaryGemElement
      : undefined;

  const attunedElementsMask =
    gemElementToElementType(nativeElement) |
    (secondaryElement ? gemElementToElementType(secondaryElement) : 0);

  const namePool = RACIAL_HEIR_NAMES[race]?.[gender] ?? ['Edmund', 'Helena'];
  const givenName = namePool[Math.floor(rng() * namePool.length)];
  const material = rng() < 0.5 ? parentA.loadout.armourMaterial : parentB.loadout.armourMaterial;

  return {
    id: `royal-child-${day}-${Math.floor(rng() * 10000)}`,
    name: `Royal Heir ${givenName}`,
    gender,
    rank: 'BIO-02',
    originFactionId: settlementOwnerFactionId,
    currentFactionId: settlementOwnerFactionId,
    isForceWed: false,
    isHostage: false,
    maturationDaysRemaining: 14,
    spouseId: null,
    bondedDragonId: null,
    isGovernor: false,
    woundedTurns: 0,
    hasTiara: true,
    race,
    nativeElement,
    secondaryElement,
    attunedElementsMask,
    loadout: {
      helmet: 'H-REG-01',
      helmetMaterial: material,
      equippedCrownId: null,
      armour: rng() < 0.5 ? parentA.loadout.armour : parentB.loadout.armour,
      armourMaterial: material,
      weapon: rng() < 0.5 ? parentA.loadout.weapon : parentB.loadout.weapon,
      weaponMaterial: material,
      leftHandForm: rng() < 0.5 ? parentA.loadout.leftHandForm : parentB.loadout.leftHandForm,
      leftHandElement: nativeElement,
      leftHandMaterial: material,
    },
  };
}

/**
 * Invariant P13: Monster Cap, Banner Flip & Wave Spread
 * Stored Monsters never exceed 4 in Natural Lairs, 6 in Castles, or 2 in Mid-Sea Mini-Lairs;
 * regurgitating a swallowed Monster atomically flips its secondary Faction Banner to the new owner;
 * newly stored Monsters default to an even spread across occupied Dragon Garrison Slots 1-4.
 */
export function regurgitateMonsterIntoSettlement(
  settlement: LairOrCastle,
  monster: MonsterEntity
): { updatedSettlement: LairOrCastle; accepted: boolean } {
  const cap = LAIR_ARCHETYPE_CATALOG[settlement.archetypeId].maxMonsters;
  if (settlement.monsterDefenders.length >= cap) {
    return { updatedSettlement: settlement, accepted: false };
  }

  const occupiedSlots = Math.max(1, Math.min(4, settlement.garrisonDragons.length));
  // Find slot among 1..occupiedSlots with the fewest monsters assigned (even spread)
  const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const m of settlement.monsterDefenders) {
    counts[m.assignedWaveSlot] = (counts[m.assignedWaveSlot] || 0) + 1;
  }

  let targetSlot: 1 | 2 | 3 | 4 = 1;
  let minCount = Infinity;
  for (let s = 1; s <= occupiedSlots; s++) {
    if (counts[s] < minCount) {
      minCount = counts[s];
      targetSlot = s as 1 | 2 | 3 | 4;
    }
  }

  const flippedMonster: MonsterEntity = {
    ...monster,
    bannerFactionId: settlement.ownerFactionId, // Atomic banner flip (P13)
    assignedWaveSlot: targetSlot,
  };

  return {
    updatedSettlement: {
      ...settlement,
      monsterDefenders: [...settlement.monsterDefenders, flippedMonster],
    },
    accepted: true,
  };
}

/**
 * Section 7.3 & P7: Hoard Threat Formula & Stomach-Limited Raid Loot Cap
 */
export function calculateSettlementHoardThreat(
  settlement: LairOrCastle,
  crowns: CrownArtifact[]
): { score: number; tier: 'Quiet' | 'Noticed' | 'Infamous' | 'Crusade Target' } {
  const t = settlement.treasury;
  let score =
    t.bronzeCoins * METAL_CATALOG['MET-01'].hoardThreat +
    t.silverCoins * METAL_CATALOG['MET-02'].hoardThreat +
    t.goldCoins * METAL_CATALOG['MET-03'].hoardThreat +
    t.bronzeIngots * METAL_CATALOG['MET-04'].hoardThreat +
    t.silverIngots * METAL_CATALOG['MET-05'].hoardThreat +
    t.goldIngots * METAL_CATALOG['MET-06'].hoardThreat;

  const totalGems = Object.values(t.gems).reduce((a, b) => a + b, 0);
  score += totalGems * 6;
  score += settlement.sheepCount * 3;
  score += settlement.hostages.length * 40;

  const vaultedCrowns = crowns.filter(
    (c) =>
      (c.location.type === 'VAULT' || c.location.type === 'WORN') &&
      c.location.settlementId === settlement.id
  ).length;
  score += vaultedCrowns * 65;

  const tier =
    score >= 300
      ? 'Crusade Target'
      : score >= 150
      ? 'Infamous'
      : score >= 50
      ? 'Noticed'
      : 'Quiet';

  return { score, tier };
}

/**
 * Invariant P11 & P12: Deterministic Auto-Battle Resolution Formula
 * Given identical RNG seed, world-state snapshot, and sortie command, produces bit-identical
 * HP, XP, casualty, and swallowed-cargo outcomes.
 */
export function resolveDeterministicAutoBattle(params: {
  seed: number;
  attackerDragon: DragonEntity;
  attackerLoadout: RiderLoadout | null;
  defenderDragons: DragonEntity[];
  defenderMonsters: MonsterEntity[];
  availableLoot: CargoItem[];
}): {
  victory: boolean;
  survivingHp: number;
  xpGained: number;
  swallowedCargo: CargoItem[];
  droppedAttackerRemains: IntactRemains | null;
} {
  const rng = createDeterministicRng(params.seed);

  const calcCombatPower = (dragon: DragonEntity, loadout: RiderLoadout | null) => {
    const mass = calculateDragonMass(dragon.body, dragon.color, dragon.level);
    const bodyAgility = BODY_CATALOG[dragon.body].baseAgility;
    const headBonus = HEAD_CATALOG[dragon.head].impactBonus * 2;
    const gearPower = loadout
      ? (WEAPON_CATALOG[loadout.weapon].baseDamage *
          MATERIAL_CATALOG[loadout.weaponMaterial].powerMultiplier +
          ARMOUR_CATALOG[loadout.armour].poiseBonus *
            MATERIAL_CATALOG[loadout.armourMaterial].powerMultiplier +
          HELMET_CATALOG[loadout.helmet].poiseBonus)
      : 0;
    return dragon.hp * 1.2 + dragon.level * 35 + mass * 1.4 + bodyAgility * 0.6 + headBonus + gearPower;
  };

  const attackerPower = calcCombatPower(params.attackerDragon, params.attackerLoadout);
  const defenderDragonPower = params.defenderDragons.reduce(
    (sum, d) => sum + calcCombatPower(d, null),
    0
  );
  const defenderMonsterPower = params.defenderMonsters.reduce(
    (sum, m) => sum + m.hp * 0.9 + (m.isBoss ? 85 : 25),
    0
  );
  const totalDefPower = Math.max(40, defenderDragonPower + defenderMonsterPower);

  // Small deterministic variance (+-6%) from seed
  const rollMod = 0.94 + rng() * 0.12;
  const effectiveAttacker = attackerPower * rollMod;

  if (effectiveAttacker >= totalDefPower) {
    const damageRatio = Math.min(0.85, (totalDefPower / effectiveAttacker) * 0.65);
    const survivingHp = Math.max(
      5,
      Math.round(params.attackerDragon.hp * (1 - damageRatio))
    );
    const xpGained =
      params.defenderDragons.reduce((s, d) => s + d.level * 60, 0) +
      params.defenderMonsters.reduce((s, m) => s + (m.isBoss ? 180 : 40), 0) +
      50;

    // Swallow cargo up to Stomach Capacity (P7)
    const maxStomach = calculateStomachCapacity(params.attackerDragon);
    let currentWeight = calculateStomachCargoWeight(params.attackerDragon.stomachCargo);
    const swallowedCargo: CargoItem[] = [...params.attackerDragon.stomachCargo];

    for (const item of params.availableLoot) {
      const itemW =
        item.kind === 'METAL' || item.kind === 'BULK_BONE'
          ? item.weight * item.quantity
          : item.weight;
      if (currentWeight + itemW <= maxStomach) {
        swallowedCargo.push(item);
        currentWeight += itemW;
      }
    }

    return {
      victory: true,
      survivingHp,
      xpGained,
      swallowedCargo,
      droppedAttackerRemains: null,
    };
  } else {
    // Attacker defeated -> P1 permadeath
    const { droppedRemains } = resolveDragonPermadeathBoneDrop(params.attackerDragon);
    return {
      victory: false,
      survivingHp: 0,
      xpGained: 0,
      swallowedCargo: [],
      droppedAttackerRemains: droppedRemains,
    };
  }
}
