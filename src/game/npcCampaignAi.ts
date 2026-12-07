/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon Joust — Symmetrical Rival NPC Dragon Knight AI Engine (Invariant P11)
 *
 * Drives active NPC Dragon Knights in VS Campaign (and Classic Campaign) using the exact
 * same domain rules as the Human Player:
 * - Return Flight Sortie Range & 2x Ferry Rebase Range
 * - Deterministic Auto-Battle (P12) with permadeath & bone drops (P1)
 * - Belly Hoard regurgitation, P13 Monster banner flipping, Egg hatchery deposits
 * - Mendelian Dragon Breeding (P5/P6), 1:1 Royal Bonding (P9), and Armory Upgrades
 * - Two-Key Crown Relocations (P2) and Elimination / Victory Evaluation
 */

import { BODY_CATALOG, FACTION_TEMPLATES, LAIR_ARCHETYPE_CATALOG } from './catalogs';
import {
  bondRoyalToDragon,
  calculateHexDistance,
  calculateReturnHexRange,
  grantDragonXp,
  regurgitateMonsterIntoSettlement,
  relocateCrownAtomically,
  resolveDeterministicAutoBattle,
  severBondOnDragonDeath,
  spliceDragonGenetics,
  validateBreedingAttempt,
} from './rules';
import {
  CargoItem,
  CrownArtifact,
  DragonEntity,
  FactionId,
  FactionState,
  GemSlotId,
  LairOrCastle,
  MapPoi,
  NpcTurnAction,
  RiderLoadout,
  WorldState,
} from './types';

function estimateDragonStrength(dragon: DragonEntity, loadout: RiderLoadout | null): number {
  const body = BODY_CATALOG[dragon.body];
  const hpScore = dragon.hp * 0.9 + dragon.level * 28 + (body.isNoble ? 45 : 0);
  const gearScore = loadout
    ? (loadout.weaponMaterial === 'MAT-04'
        ? 45
        : loadout.weaponMaterial === 'MAT-03'
        ? 38
        : loadout.weaponMaterial === 'MAT-02'
        ? 25
        : 15) + (loadout.equippedCrownId ? 20 : 0)
    : 0;
  return hpScore + gearScore;
}

function estimateDefenseStrength(
  dragons: DragonEntity[],
  monstersCount: number,
  stationedKnight: boolean
): number {
  const drgPower = dragons.reduce((sum, d) => sum + estimateDragonStrength(d, null), 0);
  return drgPower + monstersCount * 22 + (stationedKnight ? 35 : 0);
}

function depositNpcCargoIntoSettlement(
  settlement: LairOrCastle,
  dragonIndex: number
): LairOrCastle {
  const dragon = settlement.garrisonDragons[dragonIndex];
  if (!dragon || dragon.stomachCargo.length === 0) return settlement;

  let nextSet: LairOrCastle = {
    ...settlement,
    garrisonDragons: settlement.garrisonDragons.map((d, idx) =>
      idx === dragonIndex ? { ...d, stomachCargo: [] } : d
    ),
    treasury: {
      ...settlement.treasury,
      gems: { ...settlement.treasury.gems },
      ingredients: { ...settlement.treasury.ingredients },
    },
    hatcheryEggs: [...settlement.hatcheryEggs],
    hostages: [...settlement.hostages],
    cryptRemains: [...settlement.cryptRemains],
  };

  const spec = LAIR_ARCHETYPE_CATALOG[settlement.archetypeId];
  let currentDragon = nextSet.garrisonDragons[dragonIndex];

  for (const item of dragon.stomachCargo) {
    if (item.kind === 'SHEEP') {
      if (currentDragon.hp < currentDragon.maxHp * 0.8) {
        currentDragon = grantDragonXp(
          {
            ...currentDragon,
            hp: Math.min(currentDragon.maxHp, currentDragon.hp + Math.round(currentDragon.maxHp * 0.25)),
          },
          25
        );
      } else {
        nextSet.sheepCount = Math.min(spec.maxSheep, nextSet.sheepCount + 1);
      }
    } else if (item.kind === 'ROAST_LAMB') {
      currentDragon = grantDragonXp(
        {
          ...currentDragon,
          hp: Math.min(currentDragon.maxHp, currentDragon.hp + Math.round(currentDragon.maxHp * 0.35)),
        },
        35
      );
    } else if (item.kind === 'GEM') {
      nextSet.treasury.gems[item.gemId] += 1;
    } else if (item.kind === 'INGREDIENT') {
      nextSet.treasury.ingredients[item.ingId] += 1;
    } else if (item.kind === 'BULK_BONE') {
      nextSet.treasury.bulkDragonBone += item.quantity;
    } else if (item.kind === 'INTACT_BONE') {
      if (nextSet.cryptRemains.length < spec.maxCrypt) {
        nextSet.cryptRemains.push(item.remains);
      } else {
        nextSet.treasury.bulkDragonBone += item.remains.level * 2;
      }
    } else if (item.kind === 'METAL') {
      if (item.metalId === 'MET-01') nextSet.treasury.bronzeCoins += 10 * item.quantity;
      if (item.metalId === 'MET-02') nextSet.treasury.silverCoins += 10 * item.quantity;
      if (item.metalId === 'MET-03') nextSet.treasury.goldCoins += 10 * item.quantity;
      if (item.metalId === 'MET-04') nextSet.treasury.bronzeIngots += item.quantity;
      if (item.metalId === 'MET-05') nextSet.treasury.silverIngots += item.quantity;
      if (item.metalId === 'MET-06') nextSet.treasury.goldIngots += item.quantity;
    } else if (item.kind === 'MONSTER') {
      const res = regurgitateMonsterIntoSettlement(nextSet, item.monster);
      nextSet = res.updatedSettlement;
    } else if (item.kind === 'DRAGON_EGG') {
      if (spec.allowsBreeding && nextSet.hatcheryEggs.length < spec.maxEggs) {
        nextSet.hatcheryEggs.push(item.egg);
      }
    } else if (item.kind === 'ROYAL') {
      if (nextSet.hostages.length < spec.maxHostages) {
        nextSet.hostages.push({ ...item.royal, isHostage: true });
      }
    }
  }

  nextSet.garrisonDragons = nextSet.garrisonDragons.map((d, idx) =>
    idx === dragonIndex ? currentDragon : d
  );
  return nextSet;
}

export interface NpcTurnExecutionResult {
  settlements: LairOrCastle[];
  pois: MapPoi[];
  crowns: CrownArtifact[];
  factions: Record<FactionId, FactionState>;
  actions: NpcTurnAction[];
  logs: string[];
  victoryState: WorldState['victoryState'];
}

/**
 * Executes symmetrical AI turns for all active NPC Dragon Knights for `day`,
 * enforcing strict hex range, auto-battle determinism, Crown atomicity,
 * and VS Campaign elimination/victory checks.
 */
export function runSymmetricalNpcTurns(params: {
  day: number;
  seed: number;
  campaignMode: WorldState['campaignMode'];
  activeNpcFactionIds?: FactionId[];
  settlements: LairOrCastle[];
  pois: MapPoi[];
  crowns: CrownArtifact[];
  factions: Record<FactionId, FactionState>;
  rng: () => number;
}): NpcTurnExecutionResult {
  let settlements = params.settlements.map((s) => ({
    ...s,
    garrisonDragons: [...s.garrisonDragons],
    monsterDefenders: [...s.monsterDefenders],
    hatcheryEggs: [...s.hatcheryEggs],
    royalCourt: [...s.royalCourt],
    hostages: [...s.hostages],
    cryptRemains: [...s.cryptRemains],
    treasury: {
      ...s.treasury,
      gems: { ...s.treasury.gems },
      ingredients: { ...s.treasury.ingredients },
    },
  }));
  let pois = params.pois.map((p) => ({ ...p }));
  let crowns = [...params.crowns];
  const factions: Record<FactionId, FactionState> = { ...params.factions };
  const actions: NpcTurnAction[] = [];
  const logs: string[] = [];
  let actionSeq = 0;

  const isVsCampaign = params.campaignMode === 'VS_CAMPAIGN';
  const npcIds = (Object.keys(factions) as FactionId[]).filter(
    (fid) => fid !== 'PLAYER' && fid !== 'NEUTRAL' && !factions[fid].eliminated
  );

  for (const facId of npcIds) {
    const fac = factions[facId];
    const knightName = fac.knight.name;
    const facName = fac.name;

    const hasCrownOfWest = crowns.some(
      (c) =>
        c.id === 'crown-west' &&
        (c.location.type === 'WORN' || c.location.type === 'VAULT') &&
        c.location.factionId === facId
    );
    const hasCrownOfSouth = crowns.some(
      (c) =>
        c.id === 'crown-south' &&
        (c.location.type === 'WORN' || c.location.type === 'VAULT') &&
        c.location.factionId === facId
    );

    // 1. Lair Upkeep Phase across all owned settlements
    for (let sIdx = 0; sIdx < settlements.length; sIdx++) {
      if (settlements[sIdx].ownerFactionId !== facId) continue;

      // 1A. Regurgitate/Digest any carried Belly Hoard items
      for (let dIdx = 0; dIdx < settlements[sIdx].garrisonDragons.length; dIdx++) {
        if (settlements[sIdx].garrisonDragons[dIdx].stomachCargo.length > 0) {
          settlements[sIdx] = depositNpcCargoIntoSettlement(settlements[sIdx], dIdx);
        }
      }

      const cur = settlements[sIdx];
      const spec = LAIR_ARCHETYPE_CATALOG[cur.archetypeId];

      // 1B. Heal injured mounts with sheep
      for (let dIdx = 0; dIdx < cur.garrisonDragons.length; dIdx++) {
        const drg = cur.garrisonDragons[dIdx];
        if (drg.hp < drg.maxHp * 0.8 && cur.sheepCount > 0) {
          cur.sheepCount -= 1;
          cur.garrisonDragons[dIdx] = grantDragonXp(
            {
              ...drg,
              hp: Math.min(drg.maxHp, drg.hp + Math.round(drg.maxHp * 0.28)),
            },
            25
          );
          if (isVsCampaign) {
            actionSeq += 1;
            actions.push({
              id: `npc-act-${params.day}-${actionSeq}`,
              day: params.day,
              factionId: facId,
              knightName,
              kind: 'FEED_HEAL',
              fromQ: cur.hexQ,
              fromR: cur.hexR,
              toQ: cur.hexQ,
              toR: cur.hexR,
              dragonName: drg.name,
              summary: `${knightName} fed ${drg.name} at ${cur.name}.`,
            });
          }
          break;
        }
      }

      // 1C. Bond an unbonded adult Royal to an unbonded Dragon if a Gem is in treasury
      const freeRoyal = cur.royalCourt.find(
        (r) => !r.bondedDragonId && r.rank !== 'BIO-02' && r.woundedTurns === 0
      );
      const freeDragon = cur.garrisonDragons.find((d) => !d.bondedRoyalId);
      const gemKey = (Object.keys(cur.treasury.gems) as GemSlotId[]).find(
        (g) => cur.treasury.gems[g] > 0
      );
      if (freeRoyal && freeDragon && gemKey) {
        const { updatedRoyal, updatedDragon } = bondRoyalToDragon(freeRoyal, freeDragon);
        cur.royalCourt = cur.royalCourt.map((r) => (r.id === freeRoyal.id ? updatedRoyal : r));
        cur.garrisonDragons = cur.garrisonDragons.map((d) =>
          d.id === freeDragon.id ? updatedDragon : d
        );
        cur.treasury.gems[gemKey] -= 1;
        if (isVsCampaign) {
          actionSeq += 1;
          actions.push({
            id: `npc-act-${params.day}-${actionSeq}`,
            day: params.day,
            factionId: facId,
            knightName,
            kind: 'BOND_ROYAL',
            fromQ: cur.hexQ,
            fromR: cur.hexR,
            toQ: cur.hexQ,
            toR: cur.hexR,
            dragonName: freeDragon.name,
            summary: `${freeRoyal.name} bonded 1:1 with ${freeDragon.name} (${facName}).`,
          });
        }
      }

      // 1D. Symmetrical Mendelian Breeding at breeding-capable Lairs (P5)
      if (
        spec.allowsBreeding &&
        cur.garrisonDragons.length < spec.maxDragons &&
        cur.hatcheryEggs.length < spec.maxEggs &&
        cur.treasury.silverCoins >= 30 &&
        cur.garrisonDragons.length >= 2
      ) {
        outerBreed: for (let i = 0; i < cur.garrisonDragons.length; i++) {
          for (let j = i + 1; j < cur.garrisonDragons.length; j++) {
            const sire = cur.garrisonDragons[i];
            const dam = cur.garrisonDragons[j];
            const validCheck = validateBreedingAttempt(cur, sire, dam);
            if (validCheck.valid) {
              const egg = spliceDragonGenetics(cur, sire, dam, params.rng);
              cur.hatcheryEggs.push(egg);
              cur.treasury.silverCoins -= 30;
              cur.garrisonDragons[i] = { ...sire, breedingCooldownDays: 3 };
              cur.garrisonDragons[j] = { ...dam, breedingCooldownDays: 3 };
              if (isVsCampaign) {
                actionSeq += 1;
                actions.push({
                  id: `npc-act-${params.day}-${actionSeq}`,
                  day: params.day,
                  factionId: facId,
                  knightName,
                  kind: 'BREED_EGG',
                  fromQ: cur.hexQ,
                  fromR: cur.hexR,
                  toQ: cur.hexQ,
                  toR: cur.hexR,
                  dragonName: sire.name,
                  summary: `${facName} bred a ${egg.offspringTemplate.name} egg at ${cur.name}.`,
                });
                logs.push(
                  `Day ${params.day} [${facName}]: Bred a new ${egg.offspringTemplate.name} egg at ${cur.name}.`
                );
              }
              break outerBreed;
            }
          }
        }
      }

      // 1E. Armory Upgrade when ingots are plentiful
      if (isVsCampaign && !cur.forgedToday && spec.hasForge) {
        const curLoadout = factions[facId].knight.loadout;
        if (cur.treasury.goldIngots >= 2 && curLoadout.weaponMaterial !== 'MAT-03' && curLoadout.weaponMaterial !== 'MAT-04') {
          cur.treasury.goldIngots -= 2;
          cur.forgedToday = true;
          factions[facId] = {
            ...factions[facId],
            knight: {
              ...factions[facId].knight,
              loadout: { ...curLoadout, weaponMaterial: 'MAT-03' },
            },
          };
          actionSeq += 1;
          actions.push({
            id: `npc-act-${params.day}-${actionSeq}`,
            day: params.day,
            factionId: facId,
            knightName,
            kind: 'FORGE_GEAR',
            fromQ: cur.hexQ,
            fromR: cur.hexR,
            toQ: cur.hexQ,
            toR: cur.hexR,
            dragonName: cur.garrisonDragons[0]?.name ?? 'Mount',
            summary: `${knightName} forged a Gold-tier weapon at ${cur.name}.`,
          });
        }
      }
    }

    // 2. Strategic Air Sortie & Expansion Phase (Full AI in VS Campaign; light upkeep in Classic)
    if (!isVsCampaign || factions[facId].knight.woundedTurns > 0) {
      continue;
    }

    // Find the best staging settlement owned by this NPC with at least 1 healthy ready dragon
    const ownedSettlements = settlements.filter(
      (s) => s.ownerFactionId === facId && s.plane === 'Mortal' && s.garrisonDragons.length > 0
    );
    if (ownedSettlements.length === 0) continue;

    // Pick strongest ready dragon across owned settlements (leave 1 defender if sieging far unless only 1 dragon)
    let bestStaging: LairOrCastle | null = null;
    let bestMount: DragonEntity | null = null;
    let bestPower = -1;

    for (const s of ownedSettlements) {
      for (const d of s.garrisonDragons) {
        if (d.hasFlownThisTurn || d.hp < d.maxHp * 0.45) continue;
        const pwr = estimateDragonStrength(d, factions[facId].knight.loadout);
        if (pwr > bestPower) {
          bestPower = pwr;
          bestStaging = s;
          bestMount = d;
        }
      }
    }

    if (!bestStaging || !bestMount) continue;

    // Relocate NPC Knight to staging settlement
    factions[facId] = {
      ...factions[facId],
      knight: {
        ...factions[facId].knight,
        stationedSettlementId: bestStaging.id,
      },
    };

    const knightLoadout = factions[facId].knight.loadout;
    const returnRange = calculateReturnHexRange(
      bestMount,
      knightLoadout,
      hasCrownOfWest,
      hasCrownOfSouth
    );
    const ferryRange = returnRange * 2;
    const attackerPower = estimateDragonStrength(bestMount, knightLoadout);

    // Evaluate all candidate targets in Return Range
    type CandidateAction =
      | { kind: 'SETTLEMENT'; target: LairOrCastle; score: number }
      | { kind: 'POI'; target: MapPoi; score: number }
      | { kind: 'FERRY'; target: LairOrCastle; score: number };

    const candidates: CandidateAction[] = [];

    // 2A. Evaluate hostile/neutral settlements in Return Range
    for (const target of settlements) {
      if (target.plane !== 'Mortal' || target.ownerFactionId === facId) continue;
      const dist = calculateHexDistance(bestStaging.hexQ, bestStaging.hexR, target.hexQ, target.hexR);
      if (dist > returnRange) continue;

      const targetOwnerFac = factions[target.ownerFactionId];
      const hasStationedKnight =
        target.ownerFactionId !== 'NEUTRAL' &&
        targetOwnerFac?.knight.stationedSettlementId === target.id &&
        targetOwnerFac.knight.woundedTurns === 0;
      const defPower = estimateDefenseStrength(
        target.garrisonDragons,
        target.monsterDefenders.length,
        hasStationedKnight
      );

      // Only siege if the NPC has realistic odds (or target is completely undefended!)
      if (target.garrisonDragons.length === 0 || attackerPower >= defPower * 0.78) {
        const spec = LAIR_ARCHETYPE_CATALOG[target.archetypeId];
        let score = 45 - dist * 2;
        if (spec.isCastle) score += 55;
        if (target.linkedCrownId) score += 40;
        if (target.archetypeId === 'LAIR-M01') score += 32; // Stepping stone!
        if (target.ownerFactionId === 'NEUTRAL') score += 18;
        if (target.garrisonDragons.length === 0) score += 35;
        // Slight caution against attacking Human Player on days 1-3 so early game feels fair
        if (target.ownerFactionId === 'PLAYER' && params.day <= 3) score -= 50;
        candidates.push({ kind: 'SETTLEMENT', target, score: score + params.rng() * 12 });
      }
    }

    // 2B. Evaluate un-depleted POIs in Return Range
    for (const poi of pois) {
      if (poi.plane !== 'Mortal' || poi.depletedThisWeek) continue;
      const dist = calculateHexDistance(bestStaging.hexQ, bestStaging.hexR, poi.hexQ, poi.hexR);
      if (dist > returnRange) continue;

      const defPower = estimateDefenseStrength(
        poi.guardianDragons,
        poi.guardianMonsters.length,
        false
      );
      if (attackerPower >= defPower * 0.72) {
        let score = 38 - dist * 2.5 + poi.lootCargo.length * 6;
        if (poi.stolenCrownId) score += 95;
        if (poi.archetypeId === 'POI-09') score += 28; // Egg nest!
        if (poi.archetypeId === 'POI-02') score += 16; // Mine ingots & gems
        if (poi.archetypeId === 'POI-01') score += 14; // Village sheep & silver
        candidates.push({ kind: 'POI', target: poi, score: score + params.rng() * 14 });
      }
    }

    // 2C. Evaluate 2x Ferry Rebase to a forward owned settlement (stepping stone toward map center/enemies)
    if (bestStaging.garrisonDragons.length >= 2) {
      for (const ally of settlements) {
        if (ally.plane !== 'Mortal' || ally.ownerFactionId !== facId || ally.id === bestStaging.id) {
          continue;
        }
        const allySpec = LAIR_ARCHETYPE_CATALOG[ally.archetypeId];
        if (ally.garrisonDragons.length >= allySpec.maxDragons) continue;
        const dist = calculateHexDistance(bestStaging.hexQ, bestStaging.hexR, ally.hexQ, ally.hexR);
        if (dist <= ferryRange && ally.garrisonDragons.length < bestStaging.garrisonDragons.length) {
          const score = 34 + (ally.archetypeId === 'LAIR-M01' ? 22 : 10) + params.rng() * 8;
          candidates.push({ kind: 'FERRY', target: ally, score });
        }
      }
    }

    if (candidates.length === 0) continue;
    candidates.sort((a, b) => b.score - a.score);
    const chosen = candidates[0];

    const stagingIdx = settlements.findIndex((s) => s.id === bestStaging!.id);
    if (stagingIdx === -1) continue;

    if (chosen.kind === 'FERRY') {
      const targetIdx = settlements.findIndex((s) => s.id === chosen.target.id);
      if (targetIdx !== -1) {
        const mountSnapshot: DragonEntity = { ...bestMount, stomachCargo: [...bestMount.stomachCargo] };
        settlements[stagingIdx] = {
          ...settlements[stagingIdx],
          garrisonDragons: settlements[stagingIdx].garrisonDragons.filter(
            (d) => d.id !== bestMount!.id
          ),
        };
        settlements[targetIdx] = {
          ...settlements[targetIdx],
          garrisonDragons: [
            ...settlements[targetIdx].garrisonDragons,
            { ...bestMount, hasFlownThisTurn: true },
          ],
        };
        actionSeq += 1;
        const summary = `${knightName} ferried ${bestMount.name} to ${chosen.target.name}.`;
        actions.push({
          id: `npc-act-${params.day}-${actionSeq}`,
          day: params.day,
          factionId: facId,
          knightName,
          kind: 'FERRY_REBASE',
          fromQ: bestStaging.hexQ,
          fromR: bestStaging.hexR,
          toQ: chosen.target.hexQ,
          toR: chosen.target.hexR,
          dragonName: bestMount.name,
          dragon: mountSnapshot,
          loadout: knightLoadout,
          targetName: chosen.target.name,
          summary,
          victory: true,
        });
        logs.push(`Day ${params.day} [${facName}]: ${summary}`);
      }
    } else if (chosen.kind === 'POI') {
      const poi = chosen.target;
      const mountSnapshot: DragonEntity = { ...bestMount, stomachCargo: [...bestMount.stomachCargo] };
      const res = resolveDeterministicAutoBattle({
        seed: params.seed + params.day * 431 + poi.hexQ * 29 + poi.hexR * 17 + actionSeq,
        attackerDragon: bestMount,
        attackerLoadout: knightLoadout,
        defenderDragons: poi.guardianDragons,
        defenderMonsters: poi.guardianMonsters,
        availableLoot: poi.lootCargo,
      });

      if (res.victory) {
        settlements[stagingIdx] = {
          ...settlements[stagingIdx],
          garrisonDragons: settlements[stagingIdx].garrisonDragons.map((d) =>
            d.id === bestMount!.id
              ? grantDragonXp(
                  {
                    ...d,
                    hp: res.survivingHp,
                    stomachCargo: res.swallowedCargo,
                    hasFlownThisTurn: true,
                  },
                  res.xpGained
                )
              : d
          ),
        };

        // Mark Egg-Stealing Nest (POI-09) depleted for the week & relocate any stolen crown
        pois = pois.map((p) =>
          p.id === poi.id
            ? {
                ...p,
                depletedThisWeek: p.archetypeId === 'POI-09' ? true : p.depletedThisWeek,
                stolenCrownId: null,
                lootCargo:
                  p.archetypeId === 'POI-09'
                    ? p.lootCargo.filter((c) => c.kind !== 'DRAGON_EGG')
                    : p.lootCargo,
              }
            : p
        );
        if (poi.stolenCrownId) {
          crowns = relocateCrownAtomically(crowns, poi.stolenCrownId, {
            type: 'WORN',
            holderType: 'KNIGHT',
            holderId: factions[facId].knight.id,
            factionId: facId,
            settlementId: bestStaging.id,
          });
        }

        actionSeq += 1;
        const summary = `${knightName} & ${bestMount.name} raided ${poi.name} (+${res.xpGained} XP, ${res.swallowedCargo.length} loot).`;
        actions.push({
          id: `npc-act-${params.day}-${actionSeq}`,
          day: params.day,
          factionId: facId,
          knightName,
          kind: 'RAID_POI',
          fromQ: bestStaging.hexQ,
          fromR: bestStaging.hexR,
          toQ: poi.hexQ,
          toR: poi.hexR,
          dragonName: bestMount.name,
          dragon: mountSnapshot,
          loadout: knightLoadout,
          targetName: poi.name,
          summary,
          victory: true,
        });
        logs.push(`Day ${params.day} [${facName}]: ${summary}`);
      } else {
        // NPC dragon permadeath & knight wounded (exact same rule as Player!)
        settlements[stagingIdx] = {
          ...settlements[stagingIdx],
          garrisonDragons: settlements[stagingIdx].garrisonDragons.filter(
            (d) => d.id !== bestMount!.id
          ),
          royalCourt: severBondOnDragonDeath(settlements[stagingIdx].royalCourt, bestMount.id),
          cryptRemains: res.droppedAttackerRemains
            ? [...settlements[stagingIdx].cryptRemains, res.droppedAttackerRemains]
            : settlements[stagingIdx].cryptRemains,
        };
        factions[facId] = {
          ...factions[facId],
          knight: { ...factions[facId].knight, woundedTurns: 2 },
        };
        actionSeq += 1;
        const summary = `${knightName}'s raid on ${poi.name} failed — ${bestMount.name} fell in combat!`;
        actions.push({
          id: `npc-act-${params.day}-${actionSeq}`,
          day: params.day,
          factionId: facId,
          knightName,
          kind: 'RAID_POI',
          fromQ: bestStaging.hexQ,
          fromR: bestStaging.hexR,
          toQ: poi.hexQ,
          toR: poi.hexR,
          dragonName: bestMount.name,
          dragon: mountSnapshot,
          loadout: knightLoadout,
          targetName: poi.name,
          summary,
          victory: false,
        });
        logs.push(`Day ${params.day} [${facName}]: ${summary}`);
      }
    } else if (chosen.kind === 'SETTLEMENT') {
      const target = chosen.target;
      const targetIdx = settlements.findIndex((s) => s.id === target.id);
      if (targetIdx === -1) continue;

      const mountSnapshot: DragonEntity = { ...bestMount, stomachCargo: [...bestMount.stomachCargo] };
      const prevOwner = target.ownerFactionId;
      const isEmptyCapture = target.garrisonDragons.length === 0;
      const res = isEmptyCapture
        ? {
            victory: true,
            survivingHp: bestMount.hp,
            xpGained: 20,
            swallowedCargo: [] as CargoItem[],
            droppedAttackerRemains: null,
          }
        : resolveDeterministicAutoBattle({
            seed: params.seed + params.day * 577 + target.hexQ * 37 + target.hexR * 19 + actionSeq,
            attackerDragon: bestMount,
            attackerLoadout: knightLoadout,
            defenderDragons: target.garrisonDragons,
            defenderMonsters: target.monsterDefenders,
            availableLoot: [],
          });

      if (res.victory) {
        const survivingDragon = grantDragonXp(
          {
            ...bestMount,
            hp: res.survivingHp,
            hasFlownThisTurn: true,
          },
          res.xpGained + 40
        );

        // Station a garrison dragon in the newly conquered settlement if staging has >= 2 dragons,
        // while keeping the flagship in Slot 1 at the home lair when possible so both lairs have a Slot 1 dragon!
        const stagingGarrison = settlements[stagingIdx].garrisonDragons.map((d) =>
          d.id === bestMount!.id ? survivingDragon : d
        );
        const canRebaseIntoCapture = stagingGarrison.length >= 2;
        if (canRebaseIntoCapture) {
          const garrisonTransfer =
            stagingGarrison[stagingGarrison.length - 1].id !== survivingDragon.id
              ? stagingGarrison[stagingGarrison.length - 1]
              : survivingDragon;
          settlements[stagingIdx] = {
            ...settlements[stagingIdx],
            garrisonDragons: stagingGarrison.filter((d) => d.id !== garrisonTransfer.id),
          };
          settlements[targetIdx] = {
            ...settlements[targetIdx],
            ownerFactionId: facId,
            garrisonDragons: [{ ...garrisonTransfer, hasFlownThisTurn: true }],
            monsterDefenders: [],
          };
        } else {
          settlements[stagingIdx] = {
            ...settlements[stagingIdx],
            garrisonDragons: stagingGarrison,
          };
          settlements[targetIdx] = {
            ...settlements[targetIdx],
            ownerFactionId: facId,
            garrisonDragons: [],
            monsterDefenders: [],
          };
        }

        // Claim linked Crown atomically (P2)
        if (target.linkedCrownId) {
          crowns = relocateCrownAtomically(crowns, target.linkedCrownId, {
            type: 'VAULT',
            settlementId: target.id,
            factionId: facId,
          });
        }

        actionSeq += 1;
        const wasHostilePlayer = prevOwner === 'PLAYER';
        const kind =
          prevOwner === 'NEUTRAL' && !LAIR_ARCHETYPE_CATALOG[target.archetypeId].isCastle
            ? 'CAPTURE_LAIR'
            : 'SIEGE_SETTLEMENT';
        const summary = wasHostilePlayer
          ? `ALERT: ${knightName} (${facName}) conquered YOUR ${target.name}!`
          : `${knightName} conquered ${target.name}${target.linkedCrownId ? ' and claimed its Sovereign Crown' : ''}!`;

        actions.push({
          id: `npc-act-${params.day}-${actionSeq}`,
          day: params.day,
          factionId: facId,
          knightName,
          kind,
          fromQ: bestStaging.hexQ,
          fromR: bestStaging.hexR,
          toQ: target.hexQ,
          toR: target.hexR,
          dragonName: bestMount.name,
          dragon: mountSnapshot,
          loadout: knightLoadout,
          targetName: target.name,
          summary,
          victory: true,
        });
        logs.push(`Day ${params.day} [${facName}]: ${summary}`);
      } else {
        settlements[stagingIdx] = {
          ...settlements[stagingIdx],
          garrisonDragons: settlements[stagingIdx].garrisonDragons.filter(
            (d) => d.id !== bestMount!.id
          ),
          royalCourt: severBondOnDragonDeath(settlements[stagingIdx].royalCourt, bestMount.id),
          cryptRemains: res.droppedAttackerRemains
            ? [...settlements[stagingIdx].cryptRemains, res.droppedAttackerRemains]
            : settlements[stagingIdx].cryptRemains,
        };
        factions[facId] = {
          ...factions[facId],
          knight: { ...factions[facId].knight, woundedTurns: 2 },
        };
        actionSeq += 1;
        const summary = `${knightName}'s siege of ${target.name} was repelled (${bestMount.name} slain).`;
        actions.push({
          id: `npc-act-${params.day}-${actionSeq}`,
          day: params.day,
          factionId: facId,
          knightName,
          kind: 'SIEGE_SETTLEMENT',
          fromQ: bestStaging.hexQ,
          fromR: bestStaging.hexR,
          toQ: target.hexQ,
          toR: target.hexR,
          dragonName: bestMount.name,
          dragon: mountSnapshot,
          loadout: knightLoadout,
          targetName: target.name,
          summary,
          victory: false,
        });
        logs.push(`Day ${params.day} [${facName}]: ${summary}`);
      }
    }
  }

  // 3. Elimination & VS Campaign Victory / Defeat Evaluation
  let victoryState: WorldState['victoryState'] = null;
  if (isVsCampaign) {
    const contenders: FactionId[] = ['PLAYER', ...(params.activeNpcFactionIds ?? npcIds)];
    for (const cid of contenders) {
      const fac = factions[cid];
      if (!fac || fac.eliminated) continue;
      const ownedCount = settlements.filter((s) => s.ownerFactionId === cid).length;
      if (ownedCount === 0) {
        const nextGrace = fac.graceTurnsRemaining - 1;
        if (nextGrace <= 0) {
          factions[cid] = { ...fac, graceTurnsRemaining: 0, eliminated: true };
          logs.push(
            `Day ${params.day}: ${fac.knight.name} (${fac.name}) has lost all Lairs and been ELIMINATED!`
          );
        } else {
          factions[cid] = { ...fac, graceTurnsRemaining: nextGrace };
        }
      } else {
        factions[cid] = { ...fac, graceTurnsRemaining: 3 };
      }
    }

    const playerCrowns = crowns.filter(
      (c) => (c.location.type === 'WORN' || c.location.type === 'VAULT') && c.location.factionId === 'PLAYER'
    ).length;
    const remainingNpcs = (params.activeNpcFactionIds ?? npcIds).filter(
      (id) => !factions[id]?.eliminated
    );

    if (factions.PLAYER.eliminated) {
      victoryState = {
        won: false,
        lost: true,
        reason: 'Your last Lair fell and your Sovereign Banner was extinguished.',
      };
    } else if (remainingNpcs.length === 0) {
      victoryState = {
        won: true,
        lost: false,
        reason: 'All rival Dragon Knights have been vanquished across the procedural realms!',
      };
    } else if (playerCrowns >= 3) {
      victoryState = {
        won: true,
        lost: false,
        reason: `Sovereign Crown Hegemony achieved — you command ${playerCrowns} Royal Crowns!`,
      };
    } else {
      for (const npcId of remainingNpcs) {
        const npcCrowns = crowns.filter(
          (c) =>
            (c.location.type === 'WORN' || c.location.type === 'VAULT') &&
            c.location.factionId === npcId
        ).length;
        if (npcCrowns >= 3) {
          victoryState = {
            won: false,
            lost: true,
            reason: `${FACTION_TEMPLATES[npcId].knightName} (${FACTION_TEMPLATES[npcId].name}) claimed ${npcCrowns} Sovereign Crowns and seized Imperial Hegemony.`,
          };
          break;
        }
      }
    }
  }

  return {
    settlements,
    pois,
    crowns,
    factions,
    actions,
    logs,
    victoryState,
  };
}
