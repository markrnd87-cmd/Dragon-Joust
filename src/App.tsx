/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  ArenaOutcome,
  ArenaSessionConfig,
  JoustArena,
} from './components/JoustArena';
import { LairDashboard, LairDashboardTabId } from './components/LairDashboard';
import { MatrixInspector } from './components/MatrixInspector';
import { TitleScreen } from './components/TitleScreen';
import { VsCampaignSetupModal } from './components/VsCampaignSetupModal';
import { WorldHexMap } from './components/WorldHexMap';
import {
  ARMOUR_CATALOG,
  DEFAULT_PHYSICS_TUNING,
  GEM_CATALOG,
  HELMET_CATALOG,
  LAIR_ARCHETYPE_CATALOG,
  LEFT_HAND_CATALOG,
  MATERIAL_CATALOG,
  WEAPON_CATALOG,
} from './game/catalogs';
import {
  bondRoyalToDragon,
  buildDynamicPlanarGarrison,
  buildOrderedGauntletWaves,
  calculateDragonMaxHp,
  calculateHexDistance,
  calculateReturnHexRange,
  createDeterministicRng,
  grantDragonXp,
  regurgitateMonsterIntoSettlement,
  relocateCrownAtomically,
  resolveDeterministicAutoBattle,
  severBondOnDragonDeath,
  spliceDragonGenetics,
  spliceRoyalOffspring,
  transformRemainsToPlanarDragon,
  validateBreedingAttempt,
  wedRoyals,
} from './game/rules';
import { FANTASY_RACE_SPECS, FantasyRace } from './engine/entities/RoyalMatrixAndAuras';
import { calculateRoyalFeastXp } from './game/resourceSprites';
import {
  ArmourSlotId,
  CargoItem,
  DragonEntity,
  GemElement,
  GemSlotId,
  HelmetSlotId,
  LairOrCastle,
  LeftHandFormId,
  MapPoi,
  MaterialSlotId,
  PhysicsTuningConfig,
  PlaneId,
  RiderLoadout,
  WeaponSlotId,
  WorldState,
} from './game/types';
import {
  advanceWorldTurn,
  createInitialWorldState,
  makeDefaultLoadout,
  makeDragon,
} from './game/worldInit';
import {
  generateInfiniteArenaStage,
  generateRandomDragonAndRider,
} from './game/infiniteDragons';
import {
  buildNpcTurnFlightDescriptors,
  WorldMapFlightDescriptor,
} from './game/worldMapFlight';
import {
  BIOME_EGG_LAIR_SETUPS,
  createBiomeEggPoiConfig,
} from './game/eggStealing';

type AppLayer = 'TITLE' | 'WORLD_MAP' | 'LAIR_DASHBOARD' | 'MATRIX_INSPECTOR' | 'ARENA';

export default function App() {
  const [world, setWorld] = useState<WorldState>(() => createInitialWorldState());
  const [activeLayer, setActiveLayer] = useState<AppLayer>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        return 'WORLD_MAP';
      }
    }
    return 'TITLE';
  });
  const [isPaused, setIsPaused] = useState(false);
  const [showVsSetup, setShowVsSetup] = useState(false);
  const [arenaSession, setArenaSession] = useState<ArenaSessionConfig | null>(null);
  const [arenaTargetRef, setArenaTargetRef] = useState<
    | { kind: 'POI'; poiId: string }
    | { kind: 'SETTLEMENT'; settlementId: string }
    | { kind: 'SANDBOX' }
    | { kind: 'INFINITE' }
    | null
  >(null);
  const [lastOutcomeSummary, setLastOutcomeSummary] = useState<{
    title: string;
    status: 'VICTORY' | 'RETREATED' | 'DEFEATED';
    xpEarned: number;
    cargoCount: number;
    details: string;
  } | null>(null);
  const [physicsTuning, setPhysicsTuning] = useState<PhysicsTuningConfig>(DEFAULT_PHYSICS_TUNING);
  const [lairDashboardTab, setLairDashboardTab] = useState<LairDashboardTabId>(
    'TAB_GARRISON_MONSTERS_FERRY'
  );
  const [activeMapFlight, setActiveMapFlight] = useState<{
    descriptor: WorldMapFlightDescriptor;
    onMidpoint?: () => void;
    onComplete: () => void;
  } | null>(null);
  const [activeNpcFlights, setActiveNpcFlights] = useState<WorldMapFlightDescriptor[]>([]);
  const flightIdSeqRef = useRef(0);

  const launchMapFlight = (
    descriptor: Omit<WorldMapFlightDescriptor, 'id'>,
    onComplete: () => void,
    onMidpoint?: () => void
  ) => {
    flightIdSeqRef.current += 1;
    setActiveMapFlight({
      descriptor: {
        ...descriptor,
        id: `map-flight-${flightIdSeqRef.current}`,
      },
      onMidpoint,
      onComplete,
    });
  };

  const handleFlightMidpoint = (flightId: string) => {
    if (activeMapFlight && activeMapFlight.descriptor.id === flightId) {
      activeMapFlight.onMidpoint?.();
    }
  };

  const handleFlightComplete = (flightId: string) => {
    if (activeMapFlight && activeMapFlight.descriptor.id === flightId) {
      const finish = activeMapFlight.onComplete;
      setActiveMapFlight(null);
      finish();
      return;
    }
    setActiveNpcFlights((prev) =>
      prev.some((f) => f.id === flightId) ? prev.filter((f) => f.id !== flightId) : prev
    );
  };

  const handleSkipMapFlight = () => {
    if (activeMapFlight) {
      const finish = activeMapFlight.onComplete;
      setActiveMapFlight(null);
      finish();
    }
    if (activeNpcFlights.length > 0) {
      setActiveNpcFlights([]);
    }
  };

  const handleEndTurnDay = () => {
    const nextWorld = advanceWorldTurn(world);
    setWorld(nextWorld);
    const npcFlights = buildNpcTurnFlightDescriptors(
      nextWorld.lastNpcActions ?? [],
      nextWorld.activePlaneView
    );
    setActiveNpcFlights(npcFlights);
  };

  // Sync document.body.dataset.state with Game Shell state machine
  useEffect(() => {
    if (activeLayer === 'TITLE') {
      document.body.dataset.state = 'title';
    } else if (isPaused) {
      document.body.dataset.state = 'paused';
    } else if (lastOutcomeSummary) {
      document.body.dataset.state = 'gameover';
    } else {
      document.body.dataset.state = 'playing';
    }
  }, [activeLayer, isPaused, lastOutcomeSummary]);

  const activeSettlement =
    world.settlements.find((s) => s.id === world.selectedSettlementId) ??
    world.settlements[0];

  const selectedDragon =
    activeSettlement.garrisonDragons.find((d) => d.id === world.selectedDragonId) ??
    activeSettlement.garrisonDragons[0] ??
    null;

  const selectedDragonLoadout: RiderLoadout = (() => {
    if (selectedDragon?.bondedRoyalId) {
      const royal = activeSettlement.royalCourt.find((r) => r.id === selectedDragon.bondedRoyalId);
      if (royal) return royal.loadout;
    }
    return world.factions.PLAYER.knight.loadout;
  })();

  const handleStartCampaign = () => {
    setIsPaused(false);
    setLastOutcomeSummary(null);
    setShowVsSetup(false);
    if (world.campaignMode === 'VS_CAMPAIGN') {
      setWorld(createInitialWorldState());
    }
    setActiveLayer('WORLD_MAP');
  };

  const handleOpenVsCampaignSetup = () => {
    setIsPaused(false);
    setShowVsSetup(true);
  };

  const handleLaunchVsCampaign = (generatedWorld: WorldState) => {
    setWorld(generatedWorld);
    setShowVsSetup(false);
    setIsPaused(false);
    setLastOutcomeSummary(null);
    setActiveMapFlight(null);
    setActiveNpcFlights([]);
    setActiveLayer('WORLD_MAP');
  };

  const handleStartInfiniteMode = () => {
    setIsPaused(false);
    setLastOutcomeSummary(null);
    const initialMount = generateRandomDragonAndRider(Math.random, {
      level: 2,
      factionId: 'PLAYER',
      idPrefix: 'inf-init',
    });
    const stage1 = generateInfiniteArenaStage(Math.random, 1);

    setArenaTargetRef({ kind: 'INFINITE' });
    setArenaSession({
      title: stage1.title,
      environmentId: stage1.environmentId,
      hexQ: 0,
      hexR: 0,
      playerDragon: initialMount.dragon,
      playerRiderName: initialMount.riderName,
      playerLoadout: initialMount.loadout,
      waves: stage1.waves,
      initialPickups: stage1.pickups,
      floatingCrownId: null,
      floatingCrownName: null,
      infiniteMode: true,
      initialStageNumber: 1,
    });
    setActiveLayer('ARENA');
  };

  const executeManualSortieToPoiNow = (poi: MapPoi, dragon: DragonEntity, loadout: RiderLoadout) => {
    const waves =
      poi.guardianDragons.length > 0
        ? poi.guardianDragons.map((d, idx) => ({
            waveIndex: idx + 1,
            dragon: d,
            riderType: 'FERAL' as const,
            riderName: null,
            loadout: null,
            wingmanMonsters: idx === 0 ? poi.guardianMonsters : [],
          }))
        : [
            {
              waveIndex: 1,
              dragon: makeDragon({
                id: `guard-${poi.id}`,
                name: `${poi.name} Patrol`,
                factionId: 'NEUTRAL',
                level: 2,
                body: 'X-C02',
                color: 'Y-C01',
                head: 'Z-01',
                propulsion: 'W-W01',
              }),
              riderType: 'FERAL' as const,
              riderName: null,
              loadout: null,
              wingmanMonsters: poi.guardianMonsters,
            },
          ];

    const stolenCrown = poi.stolenCrownId
      ? world.crowns.find((c) => c.id === poi.stolenCrownId) ?? null
      : null;

    let eggStealConfig: ArenaSessionConfig['eggStealConfig'] = undefined;
    let initialPickups = poi.lootCargo;
    if (poi.archetypeId === 'POI-09') {
      const lairSetup = BIOME_EGG_LAIR_SETUPS[poi.environmentId];
      const existingEggCargo = poi.lootCargo.find(
        (c): c is Extract<CargoItem, { kind: 'DRAGON_EGG' }> => c.kind === 'DRAGON_EGG'
      );
      const fallbackEggConfig = createBiomeEggPoiConfig(
        poi.environmentId,
        poi.id,
        world.day
      );
      const eggCargo = existingEggCargo ?? fallbackEggConfig.eggCargo;
      if (!existingEggCargo) {
        initialPickups = [eggCargo, ...poi.lootCargo];
      }
      eggStealConfig = {
        biomeSetup: lairSetup,
        eggCargo,
        rarity: eggCargo.rarity,
        escapeLengthPx: eggCargo.escapeLengthPx,
      };
    }

    setArenaTargetRef({ kind: 'POI', poiId: poi.id });
    setArenaSession({
      title: poi.name,
      environmentId: poi.environmentId,
      hexQ: poi.hexQ,
      hexR: poi.hexR,
      playerDragon: dragon,
      playerRiderName: world.factions.PLAYER.knight.name,
      playerLoadout: loadout,
      waves,
      initialPickups,
      floatingCrownId: stolenCrown?.id ?? null,
      floatingCrownName: stolenCrown?.name ?? null,
      eggStealConfig,
    });
    setActiveLayer('ARENA');
  };

  const handleLaunchManualSortieToPoi = (poi: MapPoi) => {
    if (!selectedDragon || activeMapFlight) return;
    const dragonSnapshot = selectedDragon;
    const loadoutSnapshot = selectedDragonLoadout;

    if (
      poi.plane === activeSettlement.plane &&
      (poi.hexQ !== activeSettlement.hexQ || poi.hexR !== activeSettlement.hexR)
    ) {
      launchMapFlight(
        {
          kind: 'OUTBOUND_SORTIE',
          plane: poi.plane,
          fromQ: activeSettlement.hexQ,
          fromR: activeSettlement.hexR,
          toQ: poi.hexQ,
          toR: poi.hexR,
          dragon: dragonSnapshot,
          loadout: loadoutSnapshot,
          durationSec: 1.05,
          label: `${dragonSnapshot.name} flying to ${poi.name}`,
        },
        () => executeManualSortieToPoiNow(poi, dragonSnapshot, loadoutSnapshot)
      );
      return;
    }

    executeManualSortieToPoiNow(poi, dragonSnapshot, loadoutSnapshot);
  };

  const executeManualSortieToSettlementNow = (
    target: LairOrCastle,
    dragon: DragonEntity,
    loadout: RiderLoadout
  ) => {
    // Empty Lair Capture Rule (Section 7.1)
    if (target.garrisonDragons.length === 0) {
      setWorld((prev) => ({
        ...prev,
        settlements: prev.settlements.map((s) =>
          s.id === target.id ? { ...s, ownerFactionId: 'PLAYER' } : s
        ),
        combatLog: [
          `Day ${prev.day}: ${target.name} had 0 garrison dragons and was seized uncontested!`,
          ...prev.combatLog,
        ],
      }));
      return;
    }

    const ownerFac = world.factions[target.ownerFactionId];
    const stationedKnight =
      ownerFac && ownerFac.knight.stationedSettlementId === target.id
        ? {
            name: ownerFac.knight.name,
            loadout: ownerFac.knight.loadout,
            woundedTurns: ownerFac.knight.woundedTurns,
          }
        : null;

    const waves = buildOrderedGauntletWaves(target, stationedKnight);
    const linkedCrown = target.linkedCrownId
      ? world.crowns.find((c) => c.id === target.linkedCrownId) ?? null
      : null;

    const targetSpec = LAIR_ARCHETYPE_CATALOG[target.archetypeId];
    const siegeInitialPickups: CargoItem[] = [];
    if (targetSpec.isCastle && target.royalCourt.length > 0) {
      const defendingRoyal =
        target.royalCourt.find((r) => !r.bondedDragonId) ?? target.royalCourt[0];
      siegeInitialPickups.push({
        id: `siege-royal-${defendingRoyal.id}`,
        kind: 'ROYAL',
        royal: defendingRoyal,
        name: defendingRoyal.name,
        weight: 4,
      });
    }
    siegeInitialPickups.push({
      id: `siege-sheep-${target.id}`,
      kind: 'SHEEP',
      name: 'Live Garrison Sheep',
      weight: 3,
    });

    setArenaTargetRef({ kind: 'SETTLEMENT', settlementId: target.id });
    setArenaSession({
      title: `Siege of ${target.name}`,
      environmentId: target.environmentId,
      hexQ: target.hexQ,
      hexR: target.hexR,
      playerDragon: dragon,
      playerRiderName: world.factions.PLAYER.knight.name,
      playerLoadout: loadout,
      waves,
      initialPickups: siegeInitialPickups,
      floatingCrownId: linkedCrown?.id ?? null,
      floatingCrownName: linkedCrown?.name ?? null,
    });
    setActiveLayer('ARENA');
  };

  const handleLaunchManualSortieToSettlement = (target: LairOrCastle) => {
    if (!selectedDragon || activeMapFlight) return;
    const dragonSnapshot = selectedDragon;
    const loadoutSnapshot = selectedDragonLoadout;

    if (
      target.plane === activeSettlement.plane &&
      (target.hexQ !== activeSettlement.hexQ || target.hexR !== activeSettlement.hexR)
    ) {
      launchMapFlight(
        {
          kind: 'OUTBOUND_SORTIE',
          plane: target.plane,
          fromQ: activeSettlement.hexQ,
          fromR: activeSettlement.hexR,
          toQ: target.hexQ,
          toR: target.hexR,
          dragon: dragonSnapshot,
          loadout: loadoutSnapshot,
          durationSec: 1.05,
          label: `${dragonSnapshot.name} flying to Siege ${target.name}`,
        },
        () => executeManualSortieToSettlementNow(target, dragonSnapshot, loadoutSnapshot)
      );
      return;
    }

    executeManualSortieToSettlementNow(target, dragonSnapshot, loadoutSnapshot);
  };

  const handleArenaComplete = (outcome: ArenaOutcome) => {
    if (arenaSession?.infiniteMode || arenaTargetRef?.kind === 'INFINITE') {
      setArenaSession(null);
      setArenaTargetRef(null);
      setActiveLayer('TITLE');
      return;
    }

    if (!arenaSession || !selectedDragon) {
      setActiveLayer('WORLD_MAP');
      return;
    }

    const dragonSnapshot = selectedDragon;
    const loadoutSnapshot = selectedDragonLoadout;
    const sessionSnapshot = arenaSession;
    const targetRefSnapshot = arenaTargetRef;
    const homeSettlement = activeSettlement;

    setWorld((prev) => {
      let nextCrowns = [...prev.crowns];
      let nextPois = [...prev.pois];
      const logs: string[] = [];

      // P2 & Section 5.3: If a Crown was left unclaimed on the arena floor, nearest Wild Dragon POI steals it
      if (outcome.unclaimedCrownOnFloorId && !outcome.claimedCrownId) {
        const nearestRoost =
          nextPois.find((p) => p.archetypeId === 'POI-03') ?? nextPois[0];
        if (nearestRoost) {
          nextCrowns = relocateCrownAtomically(
            nextCrowns,
            outcome.unclaimedCrownOnFloorId,
            {
              type: 'WILD_POI',
              poiId: nearestRoost.id,
              hexQ: nearestRoost.hexQ,
              hexR: nearestRoost.hexR,
            }
          );
          nextPois = nextPois.map((p) =>
            p.id === nearestRoost.id
              ? { ...p, stolenCrownId: outcome.unclaimedCrownOnFloorId }
              : p
          );
          logs.push(
            `Day ${prev.day}: Unclaimed Crown on arena floor was stolen by ${nearestRoost.name} (Flagged for Crown-Recovery Sortie)!`
          );
        }
      }

      // If Player claimed a Crown in the arena, equip/vault it to Player (P2)
      if (outcome.claimedCrownId) {
        nextCrowns = relocateCrownAtomically(nextCrowns, outcome.claimedCrownId, {
          type: 'WORN',
          holderType: 'KNIGHT',
          holderId: prev.factions.PLAYER.knight.id,
          factionId: 'PLAYER',
          settlementId: homeSettlement.id,
        });
        nextPois = nextPois.map((p) =>
          p.stolenCrownId === outcome.claimedCrownId ? { ...p, stolenCrownId: null } : p
        );
        logs.push(
          `Day ${prev.day}: ${prev.factions.PLAYER.knight.name} claimed sovereign Crown (${outcome.claimedCrownId}) in the arena!`
        );
      }

      // If Player stole a Dragon Egg from an Egg-Stealing POI (POI-09), mark clutch depleted for the week
      const stolenEggCargo = outcome.swallowedCargo.find(
        (c): c is Extract<CargoItem, { kind: 'DRAGON_EGG' }> => c.kind === 'DRAGON_EGG'
      );
      if (stolenEggCargo && outcome.status !== 'DEFEATED') {
        if (targetRefSnapshot?.kind === 'POI') {
          nextPois = nextPois.map((p) =>
            p.id === targetRefSnapshot.poiId
              ? {
                  ...p,
                  depletedThisWeek: true,
                  lootCargo: p.lootCargo.filter((c) => c.kind !== 'DRAGON_EGG'),
                }
              : p
          );
        }
        logs.push(
          `Day ${prev.day}: Stolen ${stolenEggCargo.name} (${stolenEggCargo.rarity} · ${Math.ceil(
            stolenEggCargo.escapeLengthPx / 10
          )}m escape gauntlet) carried safely in ${dragonSnapshot.name}'s stomach! Regurgitate at your Lair to incubate.`
        );
      }

      const capturedRoyals =
        outcome.status !== 'DEFEATED'
          ? outcome.swallowedCargo.filter(
              (c): c is Extract<CargoItem, { kind: 'ROYAL' }> => c.kind === 'ROYAL'
            )
          : [];
      const capturedRoyalIds = new Set(capturedRoyals.map((c) => c.royal.id));

      const nextSettlements = prev.settlements.map((s) => {
        if (s.id === homeSettlement.id) {
          if (outcome.status === 'DEFEATED') {
            // Dragon permadeath & atomic bond severance (P1 & P9)
            const remainingDragons = s.garrisonDragons.filter(
              (d) => d.id !== dragonSnapshot.id
            );
            const updatedCourt = severBondOnDragonDeath(s.royalCourt, dragonSnapshot.id);
            const updatedCrypt = outcome.playerDragonRemains
              ? [...s.cryptRemains, outcome.playerDragonRemains]
              : s.cryptRemains;
            logs.push(
              `Day ${prev.day}: ${dragonSnapshot.name} suffered permadeath in ${sessionSnapshot.title}. ${prev.factions.PLAYER.knight.name} bailed out wounded.`
            );
            return {
              ...s,
              garrisonDragons: remainingDragons,
              royalCourt: updatedCourt,
              cryptRemains: updatedCrypt,
            };
          } else {
            // Survived sortie: update HP, XP, swallowed cargo
            const updatedDragons = s.garrisonDragons.map((d) => {
              if (d.id !== dragonSnapshot.id) return d;
              const leveled = grantDragonXp(
                {
                  ...d,
                  hp: outcome.survivingHp,
                  stomachCargo: outcome.swallowedCargo,
                  hasFlownThisTurn: true,
                },
                outcome.xpEarned
              );
              return leveled;
            });
            logs.push(
              `Day ${prev.day}: ${dragonSnapshot.name} returned from ${sessionSnapshot.title} (${outcome.status}) with +${outcome.xpEarned} XP and ${outcome.swallowedCargo.length} stomach items.`
            );
            if (capturedRoyals.length > 0) {
              logs.push(
                `Day ${prev.day}: Captured ${capturedRoyals
                  .map((r) => r.royal.name)
                  .join(', ')}! Visit the Lair to Regurgitate into the Dungeon or Feed to a Dragon for major XP.`
              );
            }
            return {
              ...s,
              garrisonDragons: updatedDragons,
            };
          }
        }

        // Remove any swallowed defending Castle Royals from the raided Castle's royalCourt
        if (
          targetRefSnapshot?.kind === 'SETTLEMENT' &&
          s.id === targetRefSnapshot.settlementId
        ) {
          const remainingCourt =
            capturedRoyalIds.size > 0
              ? s.royalCourt.filter((r) => !capturedRoyalIds.has(r.id))
              : s.royalCourt;
          const updatedGarrison =
            capturedRoyalIds.size > 0
              ? s.garrisonDragons.map((d) =>
                  d.bondedRoyalId && capturedRoyalIds.has(d.bondedRoyalId)
                    ? { ...d, bondedRoyalId: null }
                    : d
                )
              : s.garrisonDragons;

          if (outcome.status === 'VICTORY') {
            logs.push(
              `Day ${prev.day}: Conquered ${s.name}! All stored treasury, pens, and facilities transferred.`
            );
            return {
              ...s,
              ownerFactionId: 'PLAYER' as const,
              garrisonDragons: [],
              royalCourt: remainingCourt,
            };
          }

          if (capturedRoyalIds.size > 0) {
            return {
              ...s,
              garrisonDragons: updatedGarrison,
              royalCourt: remainingCourt,
            };
          }
        }

        return s;
      });

      return {
        ...prev,
        settlements: nextSettlements,
        pois: nextPois,
        crowns: nextCrowns,
        combatLog: [...logs, ...prev.combatLog],
      };
    });

    const summary = {
      title: sessionSnapshot.title,
      status: outcome.status,
      xpEarned: outcome.xpEarned,
      cargoCount: outcome.swallowedCargo.length,
      details:
        outcome.status === 'VICTORY'
          ? 'All defending waves cleared. Swallowed cargo stored in mount stomach—visit the Lair Manager to Regurgitate or Digest.'
          : outcome.status === 'RETREATED'
          ? 'Tactical break-off executed. Mount escaped alive with all currently swallowed stomach cargo.'
          : 'Mount fell at 0 HP (Permadeath). Knight bailed out alive to the nearest owned Lair.',
    };

    const canAnimateReturn =
      outcome.status !== 'DEFEATED' &&
      targetRefSnapshot?.kind !== 'SANDBOX' &&
      world.activePlaneView === homeSettlement.plane &&
      (sessionSnapshot.hexQ !== homeSettlement.hexQ ||
        sessionSnapshot.hexR !== homeSettlement.hexR);

    setActiveLayer('WORLD_MAP');

    if (canAnimateReturn) {
      const returningDragon: DragonEntity = {
        ...dragonSnapshot,
        hp: outcome.survivingHp,
        stomachCargo: outcome.swallowedCargo,
      };
      launchMapFlight(
        {
          kind: 'RETURN_SORTIE',
          plane: homeSettlement.plane,
          fromQ: sessionSnapshot.hexQ,
          fromR: sessionSnapshot.hexR,
          toQ: homeSettlement.hexQ,
          toR: homeSettlement.hexR,
          dragon: returningDragon,
          loadout: loadoutSnapshot,
          durationSec: 1.05,
          label: `${returningDragon.name} returning to ${homeSettlement.name}`,
          hasCargoGlint:
            outcome.swallowedCargo.length > 0 || Boolean(outcome.claimedCrownId),
        },
        () => setLastOutcomeSummary(summary)
      );
    } else {
      setLastOutcomeSummary(summary);
    }
  };

  // Parallel Dynasty Auto-Battle Sortie (P12)
  const handleLaunchAutoSortieToPoi = (poi: MapPoi, dragonId: string) => {
    if (activeMapFlight) return;
    const dragon = activeSettlement.garrisonDragons.find((d) => d.id === dragonId);
    if (!dragon) return;
    const royal = activeSettlement.royalCourt.find((r) => r.id === dragon.bondedRoyalId);
    const homeSettlementId = activeSettlement.id;

    const commitAutoBattle = () => {
      const res = resolveDeterministicAutoBattle({
        seed: world.seed + world.day * 313 + poi.hexQ * 17,
        attackerDragon: dragon,
        attackerLoadout: royal ? royal.loadout : null,
        defenderDragons: poi.guardianDragons,
        defenderMonsters: poi.guardianMonsters,
        availableLoot: poi.lootCargo,
      });

      setWorld((prev) => {
        const nextSettlements = prev.settlements.map((s) => {
          if (s.id !== homeSettlementId) return s;
          if (!res.victory) {
            return {
              ...s,
              garrisonDragons: s.garrisonDragons.filter((d) => d.id !== dragonId),
              royalCourt: severBondOnDragonDeath(s.royalCourt, dragonId).map((r) =>
                r.id === royal?.id ? { ...r, woundedTurns: 2 } : r
              ),
              cryptRemains: res.droppedAttackerRemains
                ? [...s.cryptRemains, res.droppedAttackerRemains]
                : s.cryptRemains,
            };
          }
          return {
            ...s,
            garrisonDragons: s.garrisonDragons.map((d) =>
              d.id === dragonId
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
        });

        const msg = res.victory
          ? `Day ${prev.day} Auto-Sortie: ${royal?.name ?? 'Rider'} & ${dragon.name} cleared ${poi.name} (+${res.xpGained} XP, ${res.swallowedCargo.length} cargo items swallowed).`
          : `Day ${prev.day} Auto-Sortie Defeat: ${dragon.name} fell at ${poi.name}; ${royal?.name ?? 'Rider'} returned wounded.`;

        return {
          ...prev,
          settlements: nextSettlements,
          combatLog: [msg, ...prev.combatLog],
        };
      });
    };

    if (
      poi.plane === activeSettlement.plane &&
      (poi.hexQ !== activeSettlement.hexQ || poi.hexR !== activeSettlement.hexR)
    ) {
      launchMapFlight(
        {
          kind: 'AUTO_ROUNDTRIP',
          plane: poi.plane,
          fromQ: activeSettlement.hexQ,
          fromR: activeSettlement.hexR,
          toQ: poi.hexQ,
          toR: poi.hexR,
          dragon,
          loadout: royal ? royal.loadout : null,
          durationSec: 0.85,
          label: `${royal?.name ?? 'Rider'} & ${dragon.name} raiding ${poi.name}`,
          hasCargoGlint: true,
        },
        commitAutoBattle
      );
      return;
    }

    commitAutoBattle();
  };

  // 2x Ferry One-Way Rebasing between owned Lairs/Castles (Section 6.2 & P8)
  const handleFerryRebaseDragon = (targetSettlement: LairOrCastle, dragonId: string) => {
    if (activeMapFlight) return;
    if (targetSettlement.ownerFactionId !== 'PLAYER') return;
    const originSettlement = activeSettlement;
    if (targetSettlement.id === originSettlement.id) return;
    if (targetSettlement.plane !== originSettlement.plane) return;

    const cap = LAIR_ARCHETYPE_CATALOG[targetSettlement.archetypeId].maxDragons;
    if (targetSettlement.garrisonDragons.length >= cap) return;
    const dragon = originSettlement.garrisonDragons.find((d) => d.id === dragonId);
    if (!dragon || dragon.hasFlownThisTurn) return;

    const bondedRoyal = originSettlement.royalCourt.find((r) => r.id === dragon.bondedRoyalId) ?? null;
    const isKnightSlot =
      !bondedRoyal &&
      originSettlement.garrisonDragons[originSettlement.garrisonDragons.length - 1]?.id === dragon.id &&
      world.factions.PLAYER.knight.stationedSettlementId === originSettlement.id;
    const ferryLoadout = bondedRoyal
      ? bondedRoyal.loadout
      : isKnightSlot
      ? world.factions.PLAYER.knight.loadout
      : null;

    const hasCrownOfWest = world.crowns.some(
      (c) =>
        c.id === 'crown-west' &&
        (c.location.type === 'WORN' || c.location.type === 'VAULT') &&
        c.location.factionId === 'PLAYER'
    );
    const hasCrownOfSouth = world.crowns.some(
      (c) =>
        c.id === 'crown-south' &&
        (c.location.type === 'WORN' || c.location.type === 'VAULT') &&
        c.location.factionId === 'PLAYER'
    );
    const ferryRange =
      calculateReturnHexRange(dragon, ferryLoadout, hasCrownOfWest, hasCrownOfSouth) * 2;
    const dist = calculateHexDistance(
      originSettlement.hexQ,
      originSettlement.hexR,
      targetSettlement.hexQ,
      targetSettlement.hexR
    );
    if (dist > ferryRange) return;

    const stayAtOriginInDashboard =
      activeLayer === 'LAIR_DASHBOARD' && originSettlement.garrisonDragons.length > 1;

    const commitFerryRebase = () => {
      setWorld((prev) => {
        const originNow = prev.settlements.find((s) => s.id === originSettlement.id);
        const remainingOriginDragons = originNow
          ? originNow.garrisonDragons.filter((d) => d.id !== dragonId)
          : [];
        const moveKnightToTarget =
          prev.factions.PLAYER.knight.stationedSettlementId === originSettlement.id &&
          (isKnightSlot || remainingOriginDragons.length === 0);

        const nextSelectedSettlementId =
          stayAtOriginInDashboard && remainingOriginDragons.length > 0
            ? originSettlement.id
            : targetSettlement.id;
        const nextSelectedDragonId =
          nextSelectedSettlementId === originSettlement.id
            ? remainingOriginDragons[0]?.id ?? dragon.id
            : dragon.id;

        return {
          ...prev,
          selectedSettlementId: nextSelectedSettlementId,
          selectedDragonId: nextSelectedDragonId,
          factions: moveKnightToTarget
            ? {
                ...prev.factions,
                PLAYER: {
                  ...prev.factions.PLAYER,
                  knight: {
                    ...prev.factions.PLAYER.knight,
                    stationedSettlementId: targetSettlement.id,
                  },
                },
              }
            : prev.factions,
          settlements: prev.settlements.map((s) => {
            if (s.id === originSettlement.id) {
              return {
                ...s,
                garrisonDragons: s.garrisonDragons.filter((d) => d.id !== dragonId),
                royalCourt: bondedRoyal
                  ? s.royalCourt.filter((r) => r.id !== bondedRoyal.id)
                  : s.royalCourt,
              };
            }
            if (s.id === targetSettlement.id) {
              return {
                ...s,
                garrisonDragons: [
                  ...s.garrisonDragons,
                  { ...dragon, hasFlownThisTurn: true },
                ],
                royalCourt: bondedRoyal
                  ? [...s.royalCourt, bondedRoyal]
                  : s.royalCourt,
              };
            }
            return s;
          }),
          combatLog: [
            `Day ${prev.day} 2x Ferry Rebase: ${dragon.name}${
              bondedRoyal ? ` & ${bondedRoyal.name}` : ''
            } rebased from ${originSettlement.name} to ${targetSettlement.name} (${dist}h).`,
            ...prev.combatLog,
          ],
        };
      });
    };

    if (
      activeLayer === 'WORLD_MAP' &&
      targetSettlement.plane === originSettlement.plane &&
      (targetSettlement.hexQ !== originSettlement.hexQ ||
        targetSettlement.hexR !== originSettlement.hexR)
    ) {
      launchMapFlight(
        {
          kind: 'FERRY_REBASE',
          plane: targetSettlement.plane,
          fromQ: originSettlement.hexQ,
          fromR: originSettlement.hexR,
          toQ: targetSettlement.hexQ,
          toR: targetSettlement.hexR,
          dragon,
          loadout: ferryLoadout ?? world.factions.PLAYER.knight.loadout,
          durationSec: 1.15,
          label: `${dragon.name} ferrying to ${targetSettlement.name}`,
        },
        commitFerryRebase
      );
      return;
    }

    commitFerryRebase();
  };

  // Planar Rituals at Holy/Unholy POIs (Paths 3 & 4, Heaven/Hell Gates & P10 Dynamic Top-4 Roster)
  const handlePerformPlanarRitualAtPoi = (
    poi: MapPoi,
    action: 'CONSECRATE' | 'DESECRATE' | 'OPEN_GATE'
  ) => {
    setWorld((prev) => {
      if (action === 'OPEN_GATE') {
        const isHoly = poi.archetypeId === 'POI-04';
        const nextPois = prev.pois.map((p) =>
          p.id === poi.id ? { ...p, planarGateOpenTurns: 4 } : p
        );
        return {
          ...prev,
          activePlaneView: isHoly ? 'Heaven' : 'Hell',
          pois: nextPois,
          combatLog: [
            `Day ${prev.day} Planar Gate: Opened ${isHoly ? 'Sky Gate to Heaven' : 'Hellgate to Brimstone Abyss'} at ${poi.name} for 4 Turns!`,
            ...prev.combatLog,
          ],
        };
      }

      const remains = activeSettlement.cryptRemains[0];
      if (!remains) return prev;

      const isConsecrate = action === 'CONSECRATE';
      const { planarDragon, gemRewardCount, gemId } = transformRemainsToPlanarDragon(
        remains,
        isConsecrate ? 'Y-P01' : 'Y-P02',
        'NEUTRAL'
      );

      const nextHeavenPool = isConsecrate
        ? [...prev.consecratedHeavenRoster, planarDragon]
        : prev.consecratedHeavenRoster;
      const nextHellPool = !isConsecrate
        ? [...prev.desecratedHellRoster, planarDragon]
        : prev.desecratedHellRoster;

      const nextSettlements = prev.settlements.map((s) => {
        if (s.id === activeSettlement.id) {
          return {
            ...s,
            cryptRemains: s.cryptRemains.slice(1),
            treasury: {
              ...s.treasury,
              gems: {
                ...s.treasury.gems,
                [gemId]: s.treasury.gems[gemId] + gemRewardCount,
              },
            },
          };
        }
        if (isConsecrate && s.archetypeId === 'LAIR-P01') {
          return {
            ...s,
            garrisonDragons: buildDynamicPlanarGarrison('Heaven', nextHeavenPool),
          };
        }
        if (!isConsecrate && s.archetypeId === 'LAIR-P02') {
          return {
            ...s,
            garrisonDragons: buildDynamicPlanarGarrison('Hell', nextHellPool),
          };
        }
        return s;
      });

      return {
        ...prev,
        consecratedHeavenRoster: nextHeavenPool,
        desecratedHellRoster: nextHellPool,
        settlements: nextSettlements,
        combatLog: [
          `Day ${prev.day} ${isConsecrate ? 'Consecration' : 'Desecration'}: ${remains.dragonName} ascended to ${
            isConsecrate ? 'Kingdom of Heaven' : 'Kingdom of Hell'
          } (Free +${gemRewardCount} ${GEM_CATALOG[gemId].name} reward)!`,
          ...prev.combatLog,
        ],
      };
    });
  };

  // Lair Dashboard Handlers
  const handleReorderGarrisonSlot = (dragonId: string, direction: 'UP' | 'DOWN') => {
    setWorld((prev) => ({
      ...prev,
      settlements: prev.settlements.map((s) => {
        if (s.id !== activeSettlement.id) return s;
        const list = [...s.garrisonDragons];
        const idx = list.findIndex((d) => d.id === dragonId);
        if (idx === -1) return s;
        const swapIdx = direction === 'UP' ? idx - 1 : idx + 1;
        if (swapIdx < 0 || swapIdx >= list.length) return s;
        const temp = list[idx];
        list[idx] = list[swapIdx];
        list[swapIdx] = temp;
        return { ...s, garrisonDragons: list };
      }),
    }));
  };

  const handleAssignMonsterWaveSlot = (monsterId: string, waveSlot: 1 | 2 | 3 | 4) => {
    setWorld((prev) => ({
      ...prev,
      settlements: prev.settlements.map((s) =>
        s.id === activeSettlement.id
          ? {
              ...s,
              monsterDefenders: s.monsterDefenders.map((m) =>
                m.id === monsterId ? { ...m, assignedWaveSlot: waveSlot } : m
              ),
            }
          : s
      ),
    }));
  };

  const handleRegurgitateItem = (dragonId: string, cargoItem: CargoItem) => {
    setWorld((prev) => ({
      ...prev,
      settlements: prev.settlements.map((s) => {
        if (s.id !== activeSettlement.id) return s;
        let updatedSet: LairOrCastle = {
          ...s,
          garrisonDragons: s.garrisonDragons.map((d) =>
            d.id === dragonId
              ? {
                  ...d,
                  stomachCargo: d.stomachCargo.filter((c) => c.id !== cargoItem.id),
                }
              : d
          ),
          treasury: {
            ...s.treasury,
            gems: { ...s.treasury.gems },
            ingredients: { ...s.treasury.ingredients },
          },
        };

        if (cargoItem.kind === 'SHEEP') {
          updatedSet.sheepCount = Math.min(
            LAIR_ARCHETYPE_CATALOG[s.archetypeId].maxSheep,
            updatedSet.sheepCount + 1
          );
        } else if (cargoItem.kind === 'ROAST_LAMB') {
          // Roast Lamb is an eat-only sheep resource and cannot be pastured as live livestock
          return s;
        } else if (cargoItem.kind === 'GEM') {
          updatedSet.treasury.gems[cargoItem.gemId] += 1;
        } else if (cargoItem.kind === 'INGREDIENT') {
          updatedSet.treasury.ingredients[cargoItem.ingId] += 1;
        } else if (cargoItem.kind === 'BULK_BONE') {
          updatedSet.treasury.bulkDragonBone += cargoItem.quantity;
        } else if (cargoItem.kind === 'INTACT_BONE') {
          updatedSet.cryptRemains = [...updatedSet.cryptRemains, cargoItem.remains];
        } else if (cargoItem.kind === 'ROYAL') {
          updatedSet.hostages = [...updatedSet.hostages, { ...cargoItem.royal, isHostage: true }];
        } else if (cargoItem.kind === 'MONSTER') {
          // P13 Invariant: Atomic Banner Flip & Even Wave Spread on Regurgitation
          const res = regurgitateMonsterIntoSettlement(updatedSet, cargoItem.monster);
          updatedSet = res.updatedSettlement;
        } else if (cargoItem.kind === 'METAL') {
          if (cargoItem.metalId === 'MET-01') updatedSet.treasury.bronzeCoins += 10 * cargoItem.quantity;
          if (cargoItem.metalId === 'MET-02') updatedSet.treasury.silverCoins += 10 * cargoItem.quantity;
          if (cargoItem.metalId === 'MET-03') updatedSet.treasury.goldCoins += 10 * cargoItem.quantity;
          if (cargoItem.metalId === 'MET-04') updatedSet.treasury.bronzeIngots += cargoItem.quantity;
          if (cargoItem.metalId === 'MET-05') updatedSet.treasury.silverIngots += cargoItem.quantity;
          if (cargoItem.metalId === 'MET-06') updatedSet.treasury.goldIngots += cargoItem.quantity;
        } else if (cargoItem.kind === 'DRAGON_EGG') {
          updatedSet.hatcheryEggs = [...updatedSet.hatcheryEggs, cargoItem.egg];
        }

        return updatedSet;
      }),
      combatLog:
        cargoItem.kind === 'DRAGON_EGG'
          ? [
              `Day ${prev.day} Hatchery Deposit: Regurgitated stolen ${cargoItem.name} (${cargoItem.rarity}) into ${activeSettlement.name} Hatchery (${cargoItem.egg.turnsRemaining} days to hatch into ${cargoItem.egg.offspringTemplate.name})!`,
              ...prev.combatLog,
            ]
          : prev.combatLog,
    }));
  };

  const handleDigestItem = (dragonId: string, cargoItem: CargoItem) => {
    setWorld((prev) => {
      const digestLogs: string[] = [];
      const nextSettlements = prev.settlements.map((s) => {
        if (s.id !== activeSettlement.id) return s;
        return {
          ...s,
          garrisonDragons: s.garrisonDragons.map((d) => {
            if (d.id !== dragonId) return d;
            const remainingCargo = d.stomachCargo.filter((c) => c.id !== cargoItem.id);
            let xpGain = 25;
            let heal = Math.round(d.maxHp * 0.25);
            let catGem = d.catalystGemDigested;
            let catIngot = d.catalystIngotDigested;

            if (cargoItem.kind === 'ROYAL') {
              xpGain = calculateRoyalFeastXp(cargoItem.royal);
              heal = Math.round(d.maxHp * 0.5);
            } else if (cargoItem.kind === 'ROAST_LAMB') {
              xpGain = 35;
              heal = Math.round(d.maxHp * 0.38);
            } else if (cargoItem.kind === 'GEM') {
              catGem = cargoItem.gemId;
              xpGain = 40;
            } else if (cargoItem.kind === 'METAL') {
              catIngot = true;
              xpGain = 60;
            }

            const leveled = grantDragonXp(
              {
                ...d,
                hp: Math.min(d.maxHp, d.hp + heal),
                stomachCargo: remainingCargo,
                catalystGemDigested: catGem,
                catalystIngotDigested: catIngot,
              },
              xpGain
            );
            if (cargoItem.kind === 'ROYAL') {
              digestLogs.push(
                `Day ${prev.day}: ${d.name} digested captive royal ${cargoItem.royal.name} for +${xpGain} XP (Lv ${d.level} → Lv ${leveled.level})!`
              );
            }
            return leveled;
          }),
        };
      });
      return {
        ...prev,
        settlements: nextSettlements,
        combatLog:
          digestLogs.length > 0 ? [...digestLogs, ...prev.combatLog] : prev.combatLog,
      };
    });
  };

  const handleFeedFromStores = (
    dragonId: string,
    foodType: 'SHEEP' | 'INGOT' | 'BONE' | GemSlotId
  ) => {
    setWorld((prev) => ({
      ...prev,
      settlements: prev.settlements.map((s) => {
        if (s.id !== activeSettlement.id) return s;
        const treasury = {
          ...s.treasury,
          gems: { ...s.treasury.gems },
        };
        let sheepCount = s.sheepCount;
        let xpGain = 25;
        let digestedGem: GemSlotId | null = null;

        if (foodType === 'SHEEP' && sheepCount > 0) {
          sheepCount -= 1;
        } else if (foodType === 'INGOT' && treasury.bronzeIngots > 0) {
          treasury.bronzeIngots -= 1;
          xpGain = 60;
        } else if (foodType === 'BONE' && treasury.bulkDragonBone > 0) {
          treasury.bulkDragonBone -= 1;
        } else if (
          foodType !== 'SHEEP' &&
          foodType !== 'INGOT' &&
          foodType !== 'BONE' &&
          treasury.gems[foodType] > 0
        ) {
          treasury.gems[foodType] -= 1;
          digestedGem = foodType;
          xpGain = 40;
        } else {
          return s;
        }

        return {
          ...s,
          sheepCount,
          treasury,
          garrisonDragons: s.garrisonDragons.map((d) =>
            d.id === dragonId
              ? grantDragonXp(
                  {
                    ...d,
                    hp: Math.min(d.maxHp, d.hp + Math.round(d.maxHp * 0.25)),
                    catalystIngotDigested: foodType === 'INGOT' ? true : d.catalystIngotDigested,
                    catalystGemDigested: digestedGem ?? d.catalystGemDigested,
                  },
                  xpGain
                )
              : d
          ),
        };
      }),
    }));
  };

  const handleBreedDragons = (sireId: string, damId: string) => {
    const sire = activeSettlement.garrisonDragons.find((d) => d.id === sireId);
    const dam = activeSettlement.garrisonDragons.find((d) => d.id === damId);
    if (!sire || !dam) return;
    const check = validateBreedingAttempt(activeSettlement, sire, dam);
    if (!check.valid) return;

    const rng = createDeterministicRng(world.seed + world.day * 997 + activeSettlement.hatcheryEggs.length);
    const egg = spliceDragonGenetics(activeSettlement, sire, dam, rng);

    setWorld((prev) => ({
      ...prev,
      settlements: prev.settlements.map((s) => {
        if (s.id !== activeSettlement.id) return s;
        return {
          ...s,
          hatcheryEggs: [...s.hatcheryEggs, egg],
          treasury: {
            ...s.treasury,
            silverCoins: s.treasury.silverCoins - 30,
          },
          garrisonDragons: s.garrisonDragons.map((d) =>
            d.id === sireId || d.id === damId
              ? {
                  ...d,
                  breedingCooldownDays: 3,
                  catalystGemDigested: null,
                  catalystIngotDigested: false,
                }
              : d
          ),
        };
      }),
      combatLog: [
        `Day ${prev.day} Breeding Den: ${sire.name} & ${dam.name} laid a ${egg.offspringTemplate.name} Egg (${egg.turnsRemaining} Days incubation)!`,
        ...prev.combatLog,
      ],
    }));
  };

  const handleReanimateIntactRemains = (remainsId: string) => {
    const rem = activeSettlement.cryptRemains.find((r) => r.id === remainsId);
    if (!rem) return;

    const skel = makeDragon({
      id: `skel-${rem.originalDragonId}`,
      name: `Reanimated ${rem.dragonName}`,
      factionId: 'PLAYER',
      level: rem.level,
      body: rem.body,
      color: 'Y-M01',
      head: rem.head,
      propulsion: rem.propulsion,
    });
    skel.intactBoneDropped = true; // P1: Skeleton leaves no bones on death

    setWorld((prev) => ({
      ...prev,
      settlements: prev.settlements.map((s) =>
        s.id === activeSettlement.id
          ? {
              ...s,
              garrisonDragons: [...s.garrisonDragons, skel],
              cryptRemains: s.cryptRemains.filter((r) => r.id !== remainsId),
              treasury: {
                ...s.treasury,
                gems: {
                  ...s.treasury.gems,
                  'GEM-06': s.treasury.gems['GEM-06'] - 1,
                },
              },
            }
          : s
      ),
      combatLog: [
        `Day ${prev.day} Necromancy: Reanimated Level ${skel.level} ${skel.name} preserving exact genetics!`,
        ...prev.combatLog,
      ],
    }));
  };

  const handleBreakDownIntactRemains = (remainsId: string) => {
    const rem = activeSettlement.cryptRemains.find((r) => r.id === remainsId);
    if (!rem) return;
    const bulkYield = rem.level * 2;

    setWorld((prev) => ({
      ...prev,
      settlements: prev.settlements.map((s) =>
        s.id === activeSettlement.id
          ? {
              ...s,
              cryptRemains: s.cryptRemains.filter((r) => r.id !== remainsId),
              treasury: {
                ...s.treasury,
                bulkDragonBone: s.treasury.bulkDragonBone + bulkYield,
              },
            }
          : s
      ),
    }));
  };

  const handleAssembleScratchSkeleton = (desiredLevel: number) => {
    const boneCost = desiredLevel * 4;
    const skel = makeDragon({
      id: `scratch-skel-${Date.now()}`,
      name: `Ossuary Construct Lv.${desiredLevel}`,
      factionId: 'PLAYER',
      level: desiredLevel,
      body: 'X-C02',
      color: 'Y-M01',
      head: 'Z-01',
      propulsion: 'W-W01',
    });
    skel.intactBoneDropped = true;

    setWorld((prev) => ({
      ...prev,
      settlements: prev.settlements.map((s) =>
        s.id === activeSettlement.id
          ? {
              ...s,
              garrisonDragons: [...s.garrisonDragons, skel],
              treasury: {
                ...s.treasury,
                bulkDragonBone: s.treasury.bulkDragonBone - boneCost,
                gems: {
                  ...s.treasury.gems,
                  'GEM-06': s.treasury.gems['GEM-06'] - 1,
                },
              },
            }
          : s
      ),
    }));
  };

  const handleBondRoyalToDragon = (royalId: string, dragonId: string, gemId: GemSlotId) => {
    const royal = activeSettlement.royalCourt.find((r) => r.id === royalId);
    const dragon = activeSettlement.garrisonDragons.find((d) => d.id === dragonId);
    if (!royal || !dragon) return;

    const { updatedRoyal, updatedDragon } = bondRoyalToDragon(royal, dragon);

    setWorld((prev) => ({
      ...prev,
      settlements: prev.settlements.map((s) =>
        s.id === activeSettlement.id
          ? {
              ...s,
              royalCourt: s.royalCourt.map((r) => (r.id === royalId ? updatedRoyal : r)),
              garrisonDragons: s.garrisonDragons.map((d) =>
                d.id === dragonId ? updatedDragon : d
              ),
              treasury: {
                ...s.treasury,
                gems: {
                  ...s.treasury.gems,
                  [gemId]: Math.max(0, s.treasury.gems[gemId] - 1),
                },
              },
            }
          : s
      ),
      combatLog: [
        `Day ${prev.day} Dragon-Bonding Ritual: ${royal.name} bonded 1:1 with ${dragon.name}!`,
        ...prev.combatLog,
      ],
    }));
  };

  const handleWedRoyals = (
    royalAId: string,
    royalBId: string,
    isForcedHostageWedding: boolean
  ) => {
    setWorld((prev) => {
      const wedLogs: string[] = [];
      const nextSettlements = prev.settlements.map((s) => {
        if (s.id !== activeSettlement.id) return s;
        const courtRoyalA = s.royalCourt.find((r) => r.id === royalAId) ?? s.royalCourt[0];
        if (!courtRoyalA) return s;

        if (isForcedHostageWedding) {
          const hostage = s.hostages.find((h) => h.id === royalBId);
          if (!hostage || s.treasury.silverCoins < 50) return s;
          const { updatedRoyalA: updatedA, updatedRoyalB: updatedB } = wedRoyals(
            courtRoyalA,
            hostage,
            true
          );
          const raceA = FANTASY_RACE_SPECS[(updatedA.race ?? 0) as FantasyRace]?.name ?? 'Human';
          const raceB = FANTASY_RACE_SPECS[(updatedB.race ?? 0) as FantasyRace]?.name ?? 'Human';
          wedLogs.push(
            `Day ${prev.day} Royal Dynasty: Forced Hostage Union — ${updatedA.name} (${raceA}, ${updatedA.nativeElement ?? 'Fire'}${updatedA.secondaryElement ? `/${updatedA.secondaryElement}` : ''}) wed captive ${updatedB.name} (${raceB}, ${updatedB.nativeElement ?? 'Fire'}${updatedB.secondaryElement ? `/${updatedB.secondaryElement}` : ''})! Both ascended to Monarchs (20px Aura).`
          );
          return {
            ...s,
            hostages: s.hostages.filter((h) => h.id !== royalBId),
            royalCourt: [
              ...s.royalCourt.map((r) => (r.id === courtRoyalA.id ? updatedA : r)),
              updatedB,
            ],
            treasury: {
              ...s.treasury,
              silverCoins: s.treasury.silverCoins - 50,
            },
          };
        }

        // Court Marriage between two unwed court royals
        const courtRoyalB = s.royalCourt.find((r) => r.id === royalBId);
        if (!courtRoyalB || courtRoyalA.id === courtRoyalB.id) return s;
        const { updatedRoyalA: updatedA, updatedRoyalB: updatedB } = wedRoyals(
          courtRoyalA,
          courtRoyalB,
          false
        );
        const raceA = FANTASY_RACE_SPECS[(updatedA.race ?? 0) as FantasyRace]?.name ?? 'Human';
        const raceB = FANTASY_RACE_SPECS[(updatedB.race ?? 0) as FantasyRace]?.name ?? 'Human';
        wedLogs.push(
          `Day ${prev.day} Royal Dynasty: Court Union — ${updatedA.name} (${raceA}) & ${updatedB.name} (${raceB}) united their bloodlines (${updatedA.nativeElement ?? 'Fire'}${updatedA.secondaryElement ? ` + ${updatedA.secondaryElement}` : ''}) and ascended to Monarchs!`
        );
        return {
          ...s,
          royalCourt: s.royalCourt.map((r) =>
            r.id === updatedA.id ? updatedA : r.id === updatedB.id ? updatedB : r
          ),
        };
      });

      return {
        ...prev,
        settlements: nextSettlements,
        combatLog: wedLogs.length > 0 ? [...wedLogs, ...prev.combatLog] : prev.combatLog,
      };
    });
  };

  const handleSireRoyalHeir = (parentAId: string, parentBId: string) => {
    setWorld((prev) => {
      const heirLogs: string[] = [];
      const nextSettlements = prev.settlements.map((s) => {
        if (s.id !== activeSettlement.id) return s;
        const spec = LAIR_ARCHETYPE_CATALOG[s.archetypeId];
        if (s.royalCourt.length >= spec.maxRoyals || s.treasury.silverCoins < 40) return s;
        const parentA = s.royalCourt.find((r) => r.id === parentAId);
        const parentB = s.royalCourt.find((r) => r.id === parentBId);
        if (!parentA || !parentB || parentA.id === parentB.id) return s;

        const rng = createDeterministicRng(
          prev.seed + prev.day * 613 + s.royalCourt.length * 101 + s.id.length * 29
        );
        const child = spliceRoyalOffspring(
          parentA,
          parentB,
          s.ownerFactionId === 'NEUTRAL' ? 'PLAYER' : s.ownerFactionId,
          prev.day,
          rng
        );
        const childRace =
          FANTASY_RACE_SPECS[(child.race ?? 0) as FantasyRace]?.name ?? 'Human';
        const childAura =
          FANTASY_RACE_SPECS[(child.race ?? 0) as FantasyRace]?.auraName ?? 'Sovereign Ward';
        heirLogs.push(
          `Day ${prev.day} Royal Nursery: ${parentA.name} & ${parentB.name} sired ${child.name} (${childRace} · ${child.nativeElement}${child.secondaryElement ? `/${child.secondaryElement} Dual-Bloodline` : ''} · ${childAura})!`
        );
        return {
          ...s,
          royalCourt: [...s.royalCourt, child],
          treasury: {
            ...s.treasury,
            silverCoins: s.treasury.silverCoins - 40,
          },
        };
      });

      return {
        ...prev,
        settlements: nextSettlements,
        combatLog: heirLogs.length > 0 ? [...heirLogs, ...prev.combatLog] : prev.combatLog,
      };
    });
  };

  const handleStripHostageRegalia = (hostageId: string) => {
    setWorld((prev) => ({
      ...prev,
      settlements: prev.settlements.map((s) =>
        s.id === activeSettlement.id
          ? {
              ...s,
              hostages: s.hostages.map((h) =>
                h.id === hostageId ? { ...h, hasTiara: false } : h
              ),
              treasury: {
                ...s.treasury,
                goldCoins: s.treasury.goldCoins + 5,
              },
            }
          : s
      ),
    }));
  };

  const handleRansomHostage = (hostageId: string) => {
    setWorld((prev) => ({
      ...prev,
      settlements: prev.settlements.map((s) =>
        s.id === activeSettlement.id
          ? {
              ...s,
              hostages: s.hostages.filter((h) => h.id !== hostageId),
              treasury: {
                ...s.treasury,
                silverCoins: s.treasury.silverCoins + 120,
              },
            }
          : s
      ),
    }));
  };

  const handleFeedHostageToDragon = (hostageId: string, dragonId: string) => {
    setWorld((prev) => {
      const feedLogs: string[] = [];
      const nextSettlements = prev.settlements.map((s) => {
        if (s.id !== activeSettlement.id) return s;
        const hostage = s.hostages.find((h) => h.id === hostageId);
        const targetDragon = s.garrisonDragons.find((d) => d.id === dragonId);
        if (!hostage || !targetDragon) return s;

        const xpGain = calculateRoyalFeastXp(hostage);
        const heal = Math.round(targetDragon.maxHp * 0.5);

        return {
          ...s,
          hostages: s.hostages.filter((h) => h.id !== hostageId),
          garrisonDragons: s.garrisonDragons.map((d) => {
            if (d.id !== dragonId) return d;
            const leveled = grantDragonXp(
              {
                ...d,
                hp: Math.min(d.maxHp, d.hp + heal),
              },
              xpGain
            );
            feedLogs.push(
              `Day ${prev.day}: ${d.name} devoured captive royal ${hostage.name} for +${xpGain} XP (Lv ${d.level} → Lv ${leveled.level})!`
            );
            return leveled;
          }),
        };
      });
      return {
        ...prev,
        settlements: nextSettlements,
        combatLog:
          feedLogs.length > 0 ? [...feedLogs, ...prev.combatLog] : prev.combatLog,
      };
    });
  };

  const handleForgeLeftHandRelic = (
    form: LeftHandFormId,
    element: GemElement,
    material: MaterialSlotId,
    recipientId = 'KNIGHT'
  ) => {
    setWorld((prev) => {
      const targetRoyal = activeSettlement.royalCourt.find((r) => r.id === recipientId);
      const recipientName = targetRoyal ? targetRoyal.name : prev.factions.PLAYER.knight.name;

      return {
        ...prev,
        factions:
          recipientId === 'KNIGHT'
            ? {
                ...prev.factions,
                PLAYER: {
                  ...prev.factions.PLAYER,
                  knight: {
                    ...prev.factions.PLAYER.knight,
                    loadout: {
                      ...prev.factions.PLAYER.knight.loadout,
                      leftHandForm: form,
                      leftHandElement: element,
                      leftHandMaterial: material,
                    },
                  },
                },
              }
            : prev.factions,
        settlements:
          recipientId !== 'KNIGHT'
            ? prev.settlements.map((s) =>
                s.id === activeSettlement.id
                  ? {
                      ...s,
                      royalCourt: s.royalCourt.map((r) =>
                        r.id === recipientId
                          ? {
                              ...r,
                              loadout: {
                                ...r.loadout,
                                leftHandForm: form,
                                leftHandElement: element,
                                leftHandMaterial: material,
                              },
                            }
                          : r
                      ),
                    }
                  : s
              )
            : prev.settlements,
        combatLog: [
          `Day ${prev.day} Forge: Crafted ${MATERIAL_CATALOG[material].name} ${element} ${LEFT_HAND_CATALOG[form].name} for ${recipientName}!`,
          ...prev.combatLog,
        ],
      };
    });
  };

  const handleForgeRightHandWeapon = (
    weapon: WeaponSlotId,
    material: MaterialSlotId,
    armour?: ArmourSlotId,
    helmet?: HelmetSlotId,
    recipientId = 'KNIGHT'
  ) => {
    setWorld((prev) => {
      const targetRoyal = activeSettlement.royalCourt.find((r) => r.id === recipientId);
      const recipientName = targetRoyal ? targetRoyal.name : prev.factions.PLAYER.knight.name;
      const armourLabel = armour ? ` & ${ARMOUR_CATALOG[armour].name}` : '';
      const helmetLabel = helmet ? ` (${HELMET_CATALOG[helmet].name})` : '';

      return {
        ...prev,
        factions:
          recipientId === 'KNIGHT'
            ? {
                ...prev.factions,
                PLAYER: {
                  ...prev.factions.PLAYER,
                  knight: {
                    ...prev.factions.PLAYER.knight,
                    loadout: {
                      ...prev.factions.PLAYER.knight.loadout,
                      weapon,
                      weaponMaterial: material,
                      ...(armour ? { armour, armourMaterial: material } : {}),
                      ...(helmet ? { helmet, helmetMaterial: material } : {}),
                    },
                  },
                },
              }
            : prev.factions,
        settlements: prev.settlements.map((s) => {
          if (s.id !== activeSettlement.id) return s;
          return {
            ...s,
            royalCourt:
              recipientId !== 'KNIGHT'
                ? s.royalCourt.map((r) =>
                    r.id === recipientId
                      ? {
                          ...r,
                          loadout: {
                            ...r.loadout,
                            weapon,
                            weaponMaterial: material,
                            ...(armour ? { armour, armourMaterial: material } : {}),
                            ...(helmet ? { helmet, helmetMaterial: material } : {}),
                          },
                        }
                      : r
                  )
                : s.royalCourt,
          };
        }),
        combatLog: [
          `Day ${prev.day} Forge: Forged ${MATERIAL_CATALOG[material].name} ${WEAPON_CATALOG[weapon].name}${armourLabel}${helmetLabel} for ${recipientName}!`,
          ...prev.combatLog,
        ],
      };
    });
  };

  const handleUpdateDragonGenes = (updates: Partial<DragonEntity>) => {
    if (!selectedDragon) return;
    setWorld((prev) => ({
      ...prev,
      settlements: prev.settlements.map((s) =>
        s.id === activeSettlement.id
          ? {
              ...s,
              garrisonDragons: s.garrisonDragons.map((d) =>
                d.id === selectedDragon.id ? { ...d, ...updates } : d
              ),
            }
          : s
      ),
    }));
  };

  const handleUpdateRiderLoadout = (updates: Partial<RiderLoadout>) => {
    setWorld((prev) => ({
      ...prev,
      factions: {
        ...prev.factions,
        PLAYER: {
          ...prev.factions.PLAYER,
          knight: {
            ...prev.factions.PLAYER.knight,
            loadout: {
              ...prev.factions.PLAYER.knight.loadout,
              ...updates,
            },
          },
        },
      },
    }));
  };

  const handleLaunchSandboxSkirmish = () => {
    if (!selectedDragon) return;
    setArenaTargetRef({ kind: 'SANDBOX' });
    setArenaSession({
      title: 'Matrix Sandbox Skirmish',
      environmentId: activeSettlement.environmentId,
      hexQ: 0,
      hexR: 0,
      playerDragon: selectedDragon,
      playerRiderName: world.factions.PLAYER.knight.name,
      playerLoadout: selectedDragonLoadout,
      waves: [
        {
          waveIndex: 1,
          dragon: makeDragon({
            id: 'sandbox-rival',
            name: 'Rival Joust Champion',
            factionId: 'FAC-01',
            level: selectedDragon.level,
            body: 'X-C04',
            color: 'Y-R01',
            head: 'Z-01',
            propulsion: 'W-W02',
          }),
          riderType: 'DRAGON_KNIGHT',
          riderName: 'Grand Marshal Aurelius',
          loadout: makeDefaultLoadout({
            helmet: 'H-REG-02',
            equippedCrownId: 'crown-heartland',
            armour: 'A-01',
            weapon: 'WP-01',
          }),
          wingmanMonsters: [],
        },
      ],
      initialPickups: [
        { id: 'sb-s1', kind: 'SHEEP', name: 'Grazing Sheep', weight: 3 },
        { id: 'sb-g1', kind: 'GEM', gemId: 'GEM-05', name: 'Holy Gem', weight: 2 },
      ],
      floatingCrownId: null,
      floatingCrownName: null,
    });
    setActiveLayer('ARENA');
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden dj-backdrop">
      {activeLayer === 'TITLE' && (
        <TitleScreen
          onStartGame={handleStartCampaign}
          onStartVsCampaign={handleOpenVsCampaignSetup}
          onStartInfiniteMode={handleStartInfiniteMode}
        />
      )}

      {activeLayer === 'WORLD_MAP' && (
        <WorldHexMap
          world={world}
          activeSettlement={activeSettlement}
          selectedDragon={selectedDragon}
          selectedDragonLoadout={selectedDragonLoadout}
          activeFlight={activeMapFlight?.descriptor ?? null}
          activeFlights={activeNpcFlights}
          onSelectPlane={(plane: PlaneId) => {
            setActiveNpcFlights([]);
            setWorld((prev) => ({ ...prev, activePlaneView: plane }));
          }}
          onSelectSettlement={(settlementId: string) =>
            setWorld((prev) => {
              const target = prev.settlements.find((s) => s.id === settlementId);
              return {
                ...prev,
                selectedSettlementId: settlementId,
                selectedDragonId: target?.garrisonDragons[0]?.id ?? null,
              };
            })
          }
          onSelectDragon={(dragonId: string) =>
            setWorld((prev) => ({ ...prev, selectedDragonId: dragonId }))
          }
          onLaunchManualSortieToPoi={handleLaunchManualSortieToPoi}
          onLaunchManualSortieToSettlement={handleLaunchManualSortieToSettlement}
          onLaunchAutoSortieToPoi={handleLaunchAutoSortieToPoi}
          onFerryRebaseDragon={handleFerryRebaseDragon}
          onPerformPlanarRitualAtPoi={handlePerformPlanarRitualAtPoi}
          onOpenLairDashboard={(tab?: LairDashboardTabId) => {
            if (tab) setLairDashboardTab(tab);
            setActiveLayer('LAIR_DASHBOARD');
          }}
          onOpenMatrixInspector={() => setActiveLayer('MATRIX_INSPECTOR')}
          onOpenVsSetup={handleOpenVsCampaignSetup}
          onEndTurnDay={handleEndTurnDay}
          onFlightMidpoint={handleFlightMidpoint}
          onFlightComplete={handleFlightComplete}
          onSkipFlight={handleSkipMapFlight}
        />
      )}

      {activeLayer === 'LAIR_DASHBOARD' && (
        <LairDashboard
          settlement={activeSettlement}
          allSettlements={world.settlements}
          factions={world.factions}
          crowns={world.crowns}
          initialTab={lairDashboardTab}
          onClose={() => setActiveLayer('WORLD_MAP')}
          onOpenMatrixInspector={() => setActiveLayer('MATRIX_INSPECTOR')}
          onLaunchManualSortieToSettlement={handleLaunchManualSortieToSettlement}
          onSelectSettlement={(settlementId: string) =>
            setWorld((prev) => {
              const target = prev.settlements.find((s) => s.id === settlementId);
              return {
                ...prev,
                selectedSettlementId: settlementId,
                selectedDragonId: target?.garrisonDragons[0]?.id ?? null,
              };
            })
          }
          onReorderGarrisonSlot={handleReorderGarrisonSlot}
          onAssignMonsterWaveSlot={handleAssignMonsterWaveSlot}
          onFerryRebaseDragon={handleFerryRebaseDragon}
          onRegurgitateItem={handleRegurgitateItem}
          onDigestItem={handleDigestItem}
          onFeedFromStores={handleFeedFromStores}
          onBreedDragons={handleBreedDragons}
          onReanimateIntactRemains={handleReanimateIntactRemains}
          onBreakDownIntactRemains={handleBreakDownIntactRemains}
          onAssembleScratchSkeleton={handleAssembleScratchSkeleton}
          onBondRoyalToDragon={handleBondRoyalToDragon}
          onWedRoyals={handleWedRoyals}
          onSireRoyalHeir={handleSireRoyalHeir}
          onStripHostageRegalia={handleStripHostageRegalia}
          onRansomHostage={handleRansomHostage}
          onFeedHostageToDragon={handleFeedHostageToDragon}
          onForgeLeftHandRelic={handleForgeLeftHandRelic}
          onForgeRightHandWeapon={handleForgeRightHandWeapon}
        />
      )}

      {activeLayer === 'MATRIX_INSPECTOR' && selectedDragon && (
        <MatrixInspector
          dragon={selectedDragon}
          loadout={selectedDragonLoadout}
          physicsTuning={physicsTuning}
          onUpdateDragonGenes={handleUpdateDragonGenes}
          onUpdateRiderLoadout={handleUpdateRiderLoadout}
          onUpdatePhysicsTuning={(updates) =>
            setPhysicsTuning((prev) => ({ ...prev, ...updates }))
          }
          onLaunchSandboxSkirmish={handleLaunchSandboxSkirmish}
          onClose={() => setActiveLayer('WORLD_MAP')}
        />
      )}

      {activeLayer === 'ARENA' && arenaSession && (
        <JoustArena
          session={arenaSession}
          physicsTuning={physicsTuning}
          isPaused={isPaused}
          onTogglePause={() => setIsPaused((prev) => !prev)}
          onComplete={handleArenaComplete}
        />
      )}

      {/* Single Focused Forged Draconic Pause Modal */}
      {isPaused && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          style={{ backgroundColor: 'rgba(11, 9, 8, 0.88)' }}
        >
          <div className="w-full max-w-md p-6 dj-panel space-y-5 text-center">
            <h2 className="dj-title-crest text-xl text-[#FCE49C]">
              PAUSED
            </h2>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 dj-plate-notched">
                <span className="dj-header-label text-[10px] block">CAMPAIGN DAY</span>
                <strong className="text-base text-[#FCE49C] tabular-nums mt-1 block">
                  Day {world.day} (Wk {world.week})
                </strong>
              </div>
              <div className="p-3 dj-plate-notched">
                <span className="dj-header-label text-[10px] block">ACTIVE MOUNT</span>
                <strong className="text-base text-[#E6C985] tabular-nums mt-1 block truncate">
                  {selectedDragon?.name ?? 'None'}
                </strong>
              </div>
            </div>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setIsPaused(false)}
                className="dj-pennant-spear dj-pennant-brass text-xs"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPaused(false);
                  setActiveLayer('WORLD_MAP');
                }}
                className="dj-pennant-spear dj-pennant-sky text-xs"
              >
                World Map
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPaused(false);
                  setActiveLayer('TITLE');
                }}
                className="dj-pennant-spear dj-pennant-slate text-xs"
              >
                Title
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Single Focused Sortie Outcome / Victory / Defeat Status Modal */}
      {lastOutcomeSummary && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          style={{ backgroundColor: 'rgba(11, 9, 8, 0.88)' }}
        >
          <div className="w-full max-w-md p-6 dj-panel space-y-5">
            <div>
              <span className="dj-header-label text-xs block">
                STAGE RESULT · {lastOutcomeSummary.title}
              </span>
              <h2 className="dj-title-crest text-xl text-[#FCE49C] mt-1">
                {lastOutcomeSummary.status === 'VICTORY'
                  ? 'VICTORY!'
                  : lastOutcomeSummary.status === 'RETREATED'
                  ? 'BREAK-OFF'
                  : 'MOUNT FALLEN'}
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 dj-plate-notched">
                <span className="dj-header-label text-[10px] block">XP EARNED</span>
                <strong className="text-xl text-[#FCE49C] tabular-nums mt-1 block">
                  +{lastOutcomeSummary.xpEarned} XP
                </strong>
              </div>
              <div className="p-3 dj-plate-notched">
                <span className="dj-header-label text-[10px] block">BELLY HOARD SPOILS</span>
                <strong className="text-xl text-[#E6C985] tabular-nums mt-1 block">
                  {lastOutcomeSummary.cargoCount} Items
                </strong>
              </div>
            </div>

            <p className="text-sm text-[#F4EDE0] leading-relaxed">
              {lastOutcomeSummary.details}
            </p>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setLastOutcomeSummary(null);
                  setActiveLayer('LAIR_DASHBOARD');
                }}
                className="dj-pennant-spear dj-pennant-sky text-xs"
              >
                Belly Hoard
              </button>
              <button
                type="button"
                data-start="true"
                onClick={() => setLastOutcomeSummary(null)}
                className="dj-pennant-spear dj-pennant-brass text-xs"
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      )}
      {/* VS Campaign Procedural Map & Rival NPC Setup Chamber */}
      {showVsSetup && (
        <VsCampaignSetupModal
          initialSeed={world.campaignMode === 'VS_CAMPAIGN' ? world.seed : undefined}
          initialNpcFactions={world.activeNpcFactionIds}
          onLaunch={handleLaunchVsCampaign}
          onCancel={() => setShowVsSetup(false)}
        />
      )}

      {/* VS Campaign Grand Victory / Defeat Modal */}
      {world.victoryState && activeLayer === 'WORLD_MAP' && !showVsSetup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(11, 9, 8, 0.9)' }}
        >
          <div className="w-full max-w-md p-6 dj-panel space-y-5 text-center">
            <div>
              <span className="dj-header-label text-xs block">
                VS CAMPAIGN · DAY {world.day} · SEED #{world.seed}
              </span>
              <h2 className="dj-title-crest text-2xl text-[#FCE49C] mt-1">
                {world.victoryState.won ? 'IMPERIAL VICTORY' : 'CAMPAIGN DEFEAT'}
              </h2>
            </div>

            <p className="text-sm text-[#F4EDE0] leading-relaxed">
              {world.victoryState.reason}
            </p>

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleOpenVsCampaignSetup}
                className="dj-pennant-spear dj-pennant-brass text-xs"
              >
                New VS Map
              </button>
              <button
                type="button"
                onClick={() => {
                  setWorld((prev) => ({ ...prev, victoryState: null }));
                  setActiveLayer('TITLE');
                }}
                className="dj-pennant-spear dj-pennant-slate text-xs"
              >
                Title Screen
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
