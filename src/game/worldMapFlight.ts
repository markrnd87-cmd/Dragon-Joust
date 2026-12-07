/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon Joust — Strategic World Map Dragon Flight & Ferry Trajectory Engine
 *
 * Animates physical dragon + rider sprites flying across the hex world map for:
 * - Outbound Manual Joust Sorties (Airbase -> POI or Enemy Settlement)
 * - Return Sortie Flights (Mission Hex -> Home Airbase after Victory or Retreat)
 * - Dynasty Auto-Battle Round Trips (Airbase -> POI -> clash -> Home Airbase)
 * - 2x One-Way Ferry Rebasing (Origin Lair/Castle -> Destination Lair/Castle)
 */

import { BODY_CATALOG, FACTION_TEMPLATES } from './catalogs';
import {
  advanceSerpentineHistory,
  createSerpentineHistory,
  SerpentinePathHistory,
} from './renderSprites';
import {
  DragonEntity,
  FactionId,
  FactionState,
  LairOrCastle,
  NpcTurnAction,
  PlaneId,
  RiderLoadout,
} from './types';

export type WorldFlightKind =
  | 'OUTBOUND_SORTIE'
  | 'RETURN_SORTIE'
  | 'AUTO_ROUNDTRIP'
  | 'FERRY_REBASE';

export interface WorldFlightSample {
  x: number;
  y: number;
  shadowX: number;
  shadowY: number;
  altitudePx: number;
  pitchAngle: number;
  facing: 1 | -1;
  leg: 'OUTBOUND' | 'RETURN';
  legProgress: number; // 0..1 within current leg
  totalProgress: number; // 0..1 across entire animation
  scale: number;
  isReturning: boolean;
}

export interface WorldMapFlightDescriptor {
  id: string;
  kind: WorldFlightKind;
  plane?: PlaneId;
  dragon: DragonEntity;
  loadout: RiderLoadout | null;
  fromQ: number;
  fromR: number;
  toQ: number;
  toR: number;
  label: string;
  hasCargoGlint?: boolean;
  /** Total duration in seconds for single-leg flights, or per-leg for AUTO_ROUNDTRIP */
  durationSec: number;
  factionId?: FactionId;
  bannerHex?: string;
  targetName?: string;
}

export interface StationedLairDragonEntry {
  settlement: LairOrCastle;
  dragon: DragonEntity;
  loadout: RiderLoadout | null;
  ownerFactionId: FactionId;
  bannerHex: string;
}

/**
 * Pure selector returning the first-slot dragon (`garrisonDragons[0]`) stationed at each
 * visible settlement so every occupied lair or castle shows its lead dragon flying overhead
 * on the World Map (excluding any dragon currently mid-flight on a cross-map sortie).
 */
export function getStationedFirstSlotDragonsForMap(params: {
  visibleSettlements: LairOrCastle[];
  factions?: Record<FactionId, FactionState>;
  activeSettlementId?: string;
  selectedDragon?: DragonEntity | null;
  selectedDragonLoadout?: RiderLoadout | null;
  activeFlights?: Array<Pick<WorldMapFlightDescriptor, 'dragon' | 'fromQ' | 'fromR'>>;
}): StationedLairDragonEntry[] {
  const {
    visibleSettlements,
    factions,
    activeSettlementId,
    selectedDragon,
    selectedDragonLoadout,
    activeFlights = [],
  } = params;

  const inFlightDragonIds = new Set<string>();
  for (let i = 0; i < activeFlights.length; i++) {
    inFlightDragonIds.add(activeFlights[i].dragon.id);
  }

  const result: StationedLairDragonEntry[] = [];
  for (let i = 0; i < visibleSettlements.length; i++) {
    const settlement = visibleSettlements[i];
    if (!settlement.garrisonDragons || settlement.garrisonDragons.length === 0) {
      continue;
    }
    const firstSlotDragon = settlement.garrisonDragons[0];
    if (!firstSlotDragon || inFlightDragonIds.has(firstSlotDragon.id)) {
      continue;
    }

    const ownerId = settlement.ownerFactionId;
    const facState = factions?.[ownerId];
    const bannerHex =
      facState?.bannerHex ?? FACTION_TEMPLATES[ownerId]?.bannerHex ?? '#8C6216';

    let loadout: RiderLoadout | null = null;
    if (
      settlement.id === activeSettlementId &&
      selectedDragon?.id === firstSlotDragon.id &&
      selectedDragonLoadout
    ) {
      loadout = selectedDragonLoadout;
    } else if (facState?.knight?.loadout) {
      loadout = facState.knight.loadout;
    }

    result.push({
      settlement,
      dragon: firstSlotDragon,
      loadout,
      ownerFactionId: ownerId,
      bannerHex,
    });
  }

  return result;
}

/**
 * Converts NPC turn actions (`RAID_POI`, `CAPTURE_LAIR`, `SIEGE_SETTLEMENT`, `FERRY_REBASE`)
 * into live back-and-forth (`AUTO_ROUNDTRIP`) world-map flight descriptors so rival NPC
 * dragons visibly fly out from their lairs to their mission targets and back during NPC turns.
 */
export function buildNpcTurnFlightDescriptors(
  actions: NpcTurnAction[],
  plane: PlaneId = 'Mortal'
): WorldMapFlightDescriptor[] {
  if (plane !== 'Mortal' || !actions || actions.length === 0) {
    return [];
  }
  const flights: WorldMapFlightDescriptor[] = [];
  for (let i = 0; i < actions.length; i++) {
    const act = actions[i];
    if (!act.dragon) continue;
    if (act.fromQ === act.toQ && act.fromR === act.toR) continue;
    const bannerHex = FACTION_TEMPLATES[act.factionId]?.bannerHex ?? '#E06B3C';
    const targetTag = act.targetName ?? 'Mission Target';
    flights.push({
      id: `npc-flight-${act.id}-${i}`,
      kind: 'AUTO_ROUNDTRIP',
      plane: 'Mortal',
      dragon: act.dragon,
      loadout: act.loadout ?? null,
      fromQ: act.fromQ,
      fromR: act.fromR,
      toQ: act.toQ,
      toR: act.toR,
      label: `${act.knightName} (${act.dragon.name}) → ${targetTag}`,
      hasCargoGlint: Boolean(act.victory),
      durationSec: 0.95,
      factionId: act.factionId,
      bannerHex,
      targetName: targetTag,
    });
  }
  return flights;
}

export interface ActiveWorldMapFlight extends WorldMapFlightDescriptor {
  elapsedSec: number;
  reachedMidpoint: boolean;
  completed: boolean;
  serpentineHistory: SerpentinePathHistory;
}

/**
 * Pure smoothstep ease-in-out curve for liftoff & landing deceleration.
 */
function easeInOutQuad(u: number): number {
  const t = Math.max(0, Math.min(1, u));
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

/**
 * Evaluates exact world-map screen coordinates, shadow offset, banking pitch, facing,
 * and scale for a dragon flying from `(fromX, fromY)` to `(toX, toY)` at `elapsedSec`.
 */
export function evaluateWorldFlightSample(params: {
  kind: WorldFlightKind;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  elapsedSec: number;
  durationSec: number;
  isNoble: boolean;
}): WorldFlightSample {
  const { kind, fromX, fromY, toX, toY, elapsedSec, durationSec, isNoble } = params;
  const safeDur = Math.max(0.2, durationSec);

  let leg: 'OUTBOUND' | 'RETURN' = kind === 'RETURN_SORTIE' ? 'RETURN' : 'OUTBOUND';
  let legRaw = Math.max(0, Math.min(1, elapsedSec / safeDur));
  let totalProgress = legRaw;

  let startX = fromX;
  let startY = fromY;
  let endX = toX;
  let endY = toY;

  if (kind === 'AUTO_ROUNDTRIP') {
    const pauseSec = 0.28;
    const totalDur = safeDur * 2 + pauseSec;
    totalProgress = Math.max(0, Math.min(1, elapsedSec / totalDur));
    if (elapsedSec < safeDur) {
      leg = 'OUTBOUND';
      legRaw = elapsedSec / safeDur;
    } else if (elapsedSec < safeDur + pauseSec) {
      leg = 'OUTBOUND';
      legRaw = 1;
    } else {
      leg = 'RETURN';
      legRaw = Math.max(0, Math.min(1, (elapsedSec - safeDur - pauseSec) / safeDur));
      startX = toX;
      startY = toY;
      endX = fromX;
      endY = fromY;
    }
  }

  const u = easeInOutQuad(legRaw);
  const dx = endX - startX;
  const dy = endY - startY;
  const dist = Math.hypot(dx, dy);

  // Perpendicular curved flight arc so outbound & return paths separate gracefully
  const nx = dist > 1 ? -dy / dist : 0;
  const ny = dist > 1 ? dx / dist : -1;
  const arcSign = leg === 'RETURN' ? -1 : 1;
  const lateralCurve = Math.min(44, dist * 0.14) * Math.sin(u * Math.PI) * arcSign;
  // Noble dragons weave with a slight serpentine S-curve across the hex map
  const nobleWave = isNoble ? Math.sin(u * Math.PI * 3.5) * 8 * Math.sin(u * Math.PI) : 0;

  const groundX = startX + dx * u + nx * (lateralCurve + nobleWave);
  const groundY = startY + dy * u + ny * (lateralCurve + nobleWave);

  // Altitude lift creates a dramatic 3D soaring arc above the hex terrain + ground shadow
  const peakAltitude = kind === 'FERRY_REBASE' ? 46 : 34;
  const altitudePx = Math.sin(u * Math.PI) * peakAltitude;

  const x = groundX;
  const y = groundY - altitudePx;
  const shadowX = groundX + 6;
  const shadowY = groundY + 10;

  // Finite-difference tangent for exact nose/head pitch angle & facing
  const uNext = Math.min(1, u + 0.025);
  const latNext = Math.min(44, dist * 0.14) * Math.sin(uNext * Math.PI) * arcSign;
  const waveNext = isNoble ? Math.sin(uNext * Math.PI * 3.5) * 8 * Math.sin(uNext * Math.PI) : 0;
  const gxNext = startX + dx * uNext + nx * (latNext + waveNext);
  const gyNext = startY + dy * uNext + ny * (latNext + waveNext) - Math.sin(uNext * Math.PI) * peakAltitude;

  let tx = gxNext - x;
  let ty = gyNext - y;
  if (Math.hypot(tx, ty) < 0.01) {
    tx = dx || 1;
    ty = dy;
  }

  const pitchAngle = Math.atan2(ty, tx);
  const facing: 1 | -1 = tx < -0.001 ? -1 : 1;
  const scale = 0.56 + Math.sin(u * Math.PI) * 0.16;

  return {
    x,
    y,
    shadowX,
    shadowY,
    altitudePx,
    pitchAngle,
    facing,
    leg,
    legProgress: legRaw,
    totalProgress,
    scale,
    isReturning: leg === 'RETURN',
  };
}

/**
 * Instantiates an active animated flight with initialized Snake.io serpentine spine history.
 */
export function createActiveWorldFlight(
  desc: WorldMapFlightDescriptor,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number
): ActiveWorldMapFlight {
  const initAngle = Math.atan2(toY - fromY, toX - fromX);
  return {
    ...desc,
    elapsedSec: 0,
    reachedMidpoint: false,
    completed: false,
    serpentineHistory: createSerpentineHistory(fromX, fromY, initAngle),
  };
}

/**
 * Advances an active world-map dragon flight by `dt`, updating serpentine spine history
 * and reporting midpoint/completion milestones.
 */
export function stepActiveWorldFlight(
  flight: ActiveWorldMapFlight,
  dt: number,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number
): { sample: WorldFlightSample; justHitMidpoint: boolean; justCompleted: boolean } {
  const isNoble = BODY_CATALOG[flight.dragon.body].isNoble;
  flight.elapsedSec += dt;

  const sample = evaluateWorldFlightSample({
    kind: flight.kind,
    fromX,
    fromY,
    toX,
    toY,
    elapsedSec: flight.elapsedSec,
    durationSec: flight.durationSec,
    isNoble,
  });

  if (isNoble) {
    advanceSerpentineHistory(flight.serpentineHistory, sample.x, sample.y, sample.pitchAngle);
  }

  let justHitMidpoint = false;
  if (
    flight.kind === 'AUTO_ROUNDTRIP' &&
    !flight.reachedMidpoint &&
    flight.elapsedSec >= flight.durationSec
  ) {
    flight.reachedMidpoint = true;
    justHitMidpoint = true;
  }

  let justCompleted = false;
  if (!flight.completed && sample.totalProgress >= 1) {
    flight.completed = true;
    justCompleted = true;
  }

  return { sample, justHitMidpoint, justCompleted };
}
