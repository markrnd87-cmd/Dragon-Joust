import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BODY_CATALOG,
  COLOR_CATALOG,
  ENVIRONMENT_CATALOG,
  FACTION_TEMPLATES,
  HELMET_CATALOG,
  LAIR_ARCHETYPE_CATALOG,
} from '../game/catalogs';
import {
  LAIR_PIXELFX,
  POI_PIXELFX,
} from '../game/pixelfxMaps';
import { getHexTerrainPixelFxId } from '../game/hexTilePixelFx';
import {
  calculateCastleWeeklyTax,
  calculateHexDistance,
  calculateReturnHexRange,
  calculateStomachCapacity,
  calculateStomachCargoWeight,
} from '../game/rules';
import { WorldMapFlightDescriptor } from '../game/worldMapFlight';
import {
  CardinalRealm,
  DragonEntity,
  EnvironmentId,
  FactionId,
  LairOrCastle,
  MapPoi,
  PlaneId,
  RiderLoadout,
  WorldState,
} from '../game/types';
import { LairDashboardTabId } from './LairDashboard';
import { PixelFxStage } from './PixelFxStage';
import { SandDragonSpriteStage, SandResourceSpriteStage } from './SandSpriteStage';
import { axialToMapPixel, MAP_CX, MAP_CY, WorldHexCanvas } from './WorldHexCanvas';

interface WorldHexMapProps {
  world: WorldState;
  activeSettlement: LairOrCastle;
  selectedDragon: DragonEntity | null;
  selectedDragonLoadout: RiderLoadout | null;
  activeFlight: WorldMapFlightDescriptor | null;
  activeFlights?: WorldMapFlightDescriptor[];
  onSelectPlane: (plane: PlaneId) => void;
  onSelectSettlement: (settlementId: string) => void;
  onSelectDragon: (dragonId: string) => void;
  onLaunchManualSortieToPoi: (poi: MapPoi) => void;
  onLaunchManualSortieToSettlement: (target: LairOrCastle) => void;
  onLaunchAutoSortieToPoi: (poi: MapPoi, dragonId: string) => void;
  onFerryRebaseDragon: (targetSettlement: LairOrCastle, dragonId: string) => void;
  onPerformPlanarRitualAtPoi: (
    poi: MapPoi,
    action: 'CONSECRATE' | 'DESECRATE' | 'OPEN_GATE'
  ) => void;
  onOpenLairDashboard: (tab?: LairDashboardTabId) => void;
  onOpenMatrixInspector: () => void;
  onOpenVsSetup?: () => void;
  onEndTurnDay: () => void;
  onFlightMidpoint?: (flightId: string) => void;
  onFlightComplete?: (flightId: string) => void;
  onSkipFlight?: () => void;
}

const TeamSwallowtailPennant: React.FC<{
  bannerHex: string;
  size?: 'sm' | 'md';
  title?: string;
}> = ({ bannerHex, size = 'md', title }) => {
  const w = size === 'sm' ? 16 : 22;
  const h = size === 'sm' ? 11 : 14;
  return (
    <svg
      width={w}
      height={h}
      viewBox="0 0 22 14"
      className="inline-block shrink-0 align-middle"
      aria-label={title ?? 'Team Conquest Pennant'}
    >
      <rect x="0.5" y="0.5" width="2" height="13" fill="#D49B2A" stroke="#070605" strokeWidth="0.8" />
      <polygon
        points="2.5,1.5 20.5,2.5 16.5,7 20.5,11.5 2.5,12.5"
        fill={bannerHex}
        stroke="#070605"
        strokeWidth="1.2"
      />
      <rect x="4.5" y="3.5" width="2" height="7" fill="#FCE49C" />
    </svg>
  );
};

export interface HexTileCell {
  q: number;
  r: number;
  realm: CardinalRealm;
  environmentId: EnvironmentId;
  isSeaChannel: boolean;
  settlement?: LairOrCastle;
  poi?: MapPoi;
  explored: boolean;
}

function axialToPixel(q: number, r: number, centerX: number, centerY: number, hexRadius = 38) {
  const x = centerX + hexRadius * (Math.sqrt(3) * q + (Math.sqrt(3) / 2) * r);
  const y = centerY + hexRadius * ((3 / 2) * r);
  return { x, y };
}

/**
 * Deterministic biome & Cardinal Realm classifier for any axial coordinate (q, r)
 */
export function classifyHexTerrain(
  q: number,
  r: number,
  plane: PlaneId,
  settlement?: LairOrCastle,
  poi?: MapPoi
): { realm: CardinalRealm; environmentId: EnvironmentId; isSeaChannel: boolean } {
  if (plane === 'Heaven') {
    return { realm: 'Heaven', environmentId: 'ENV-P01', isSeaChannel: false };
  }
  if (plane === 'Hell') {
    return { realm: 'Hell', environmentId: 'ENV-P02', isSeaChannel: false };
  }
  if (settlement) {
    return {
      realm: settlement.cardinalRealm,
      environmentId: settlement.environmentId,
      isSeaChannel: settlement.cardinalRealm === 'Sea',
    };
  }
  if (poi) {
    return {
      realm: poi.cardinalRealm,
      environmentId: poi.environmentId,
      isSeaChannel: poi.cardinalRealm === 'Sea',
    };
  }

  const dist = calculateHexDistance(0, 0, q, r);

  // Central Mainland (dist <= 3)
  if (dist <= 3) {
    if (q <= -2 && r <= 0) return { realm: 'Mainland', environmentId: 'ENV-01', isSeaChannel: false }; // Volcanic NW
    if (q >= 1 && r >= 1) return { realm: 'Mainland', environmentId: 'ENV-06', isSeaChannel: false }; // Dragon Graveyard SE
    if (q === 0 && r === 0) return { realm: 'Mainland', environmentId: 'ENV-03', isSeaChannel: false }; // Highland Roost Center
    if (r <= -2) return { realm: 'Mainland', environmentId: 'ENV-02', isSeaChannel: false }; // Alpine N
    if (q <= -2 && r >= 2) return { realm: 'Mainland', environmentId: 'ENV-04', isSeaChannel: false }; // Marsh SW
    return { realm: 'Mainland', environmentId: 'ENV-05', isSeaChannel: false }; // Pastoral Heartland
  }

  // Open Sea Channels separating Mainland from the 4 Cardinal Noble Realms (dist 4..5)
  if (dist >= 4 && dist <= 5) {
    return { realm: 'Sea', environmentId: 'ENV-03', isSeaChannel: true };
  }

  // Outer 4 Cardinal Noble Realms (dist >= 6)
  const { x, y } = axialToPixel(q, r, 0, 0, 10);
  if (Math.abs(x) >= Math.abs(y)) {
    if (x > 0) {
      return { realm: 'East', environmentId: 'ENV-03', isSeaChannel: false }; // Cloud-Spire Archipelago
    } else {
      return { realm: 'West', environmentId: 'ENV-01', isSeaChannel: false }; // Sun-Plume Mesas
    }
  } else {
    if (y > 0) {
      return { realm: 'South', environmentId: 'ENV-04', isSeaChannel: false }; // Coral & Acid Atolls
    } else {
      return { realm: 'North', environmentId: 'ENV-02', isSeaChannel: false }; // Frost-Ash Wastes
    }
  }
}

const BIOME_PALETTE: Record<
  EnvironmentId,
  { fill: string; innerFill: string; border: string; accent: string; label: string }
> = {
  'ENV-01': {
    fill: '#2c120e',
    innerFill: '#3b1711',
    border: '#7c2d12',
    accent: '#f97316',
    label: 'Volcanic Caldera',
  },
  'ENV-02': {
    fill: '#13283c',
    innerFill: '#1a3650',
    border: '#0369a1',
    accent: '#7dd3fc',
    label: 'Alpine Glacier',
  },
  'ENV-03': {
    fill: '#161B20',
    innerFill: '#1E252C',
    border: '#8C6216',
    accent: '#D49B2A',
    label: 'Storm Peaks',
  },
  'ENV-04': {
    fill: '#0f281a',
    innerFill: '#143522',
    border: '#15803d',
    accent: '#84cc16',
    label: 'Acid Canopy & Marsh',
  },
  'ENV-05': {
    fill: '#192d1e',
    innerFill: '#223b28',
    border: '#3f6212',
    accent: '#4ade80',
    label: 'Pastoral Heartland',
  },
  'ENV-06': {
    fill: '#131d21',
    innerFill: '#1a272c',
    border: '#115e59',
    accent: '#5eead4',
    label: 'Dragon Graveyard',
  },
  'ENV-P01': {
    fill: '#282518',
    innerFill: '#38331e',
    border: '#a16207',
    accent: '#fef08a',
    label: 'Celestial Spire (Heaven)',
  },
  'ENV-P02': {
    fill: '#270909',
    innerFill: '#380c0c',
    border: '#991b1b',
    accent: '#ef4444',
    label: 'Brimstone Abyss (Hell)',
  },
};

export const WorldHexMap: React.FC<WorldHexMapProps> = ({
  world,
  activeSettlement,
  selectedDragon,
  selectedDragonLoadout,
  activeFlight,
  activeFlights = [],
  onSelectPlane,
  onSelectSettlement,
  onSelectDragon,
  onLaunchManualSortieToPoi,
  onLaunchManualSortieToSettlement,
  onLaunchAutoSortieToPoi,
  onFerryRebaseDragon,
  onPerformPlanarRitualAtPoi,
  onOpenLairDashboard,
  onOpenMatrixInspector,
  onOpenVsSetup,
  onEndTurnDay,
  onFlightMidpoint,
  onFlightComplete,
  onSkipFlight,
}) => {
  const isVsCampaign = world.campaignMode === 'VS_CAMPAIGN';
  const [selectedHexCoords, setSelectedHexCoords] = useState<{ q: number; r: number }>({
    q: activeSettlement.hexQ,
    r: activeSettlement.hexR,
  });
  const [hoveredHexCoords, setHoveredHexCoords] = useState<{ q: number; r: number } | null>(null);
  const [zoom, setZoom] = useState<number>(isVsCampaign ? 0.78 : 1.0);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [showFogOfWar, setShowFogOfWar] = useState<boolean>(false);

  const focusHex = useCallback((q: number, r: number, nextZoom?: number) => {
    const z = nextZoom ?? (world.proceduralMap ? 0.82 : 1.0);
    const pt = axialToMapPixel(q, r);
    const maxPanX = world.proceduralMap ? 860 : 340;
    const maxPanY = world.proceduralMap ? 760 : 260;
    const targetPanX = Math.max(-maxPanX, Math.min(maxPanX, (MAP_CX - pt.x) * z));
    const targetPanY = Math.max(-maxPanY, Math.min(maxPanY, (MAP_CY - pt.y) * z));
    setZoom(z);
    setPan({ x: Math.round(targetPanX), y: Math.round(targetPanY) });
  }, [world.proceduralMap]);

  // Center camera on Player's starting lair whenever a new map seed / campaign mode loads
  useEffect(() => {
    setSelectedHexCoords({ q: activeSettlement.hexQ, r: activeSettlement.hexR });
    if (world.proceduralMap && world.activePlaneView === 'Mortal') {
      focusHex(activeSettlement.hexQ, activeSettlement.hexR, 0.78);
    } else {
      setPan({ x: 0, y: 0 });
      setZoom(1.0);
    }
    // Intentionally reset camera only on campaign seed/mode or plane transitions
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world.seed, world.campaignMode, world.activePlaneView]);

  // When NPC turn mission flights launch in VS Campaign, frame the camera so the back-and-forth NPC dragon flights are in view
  const firstNpcFlightId = activeFlights[0]?.id ?? null;
  useEffect(() => {
    if (!firstNpcFlightId || activeFlights.length === 0 || world.activePlaneView !== 'Mortal') {
      return;
    }
    let sumX = 0;
    let sumY = 0;
    let count = 0;
    for (let i = 0; i < activeFlights.length; i++) {
      const f = activeFlights[i];
      const p1 = axialToMapPixel(f.fromQ, f.fromR);
      const p2 = axialToMapPixel(f.toQ, f.toR);
      sumX += p1.x + p2.x;
      sumY += p1.y + p2.y;
      count += 2;
    }
    if (count > 0) {
      const cx = sumX / count;
      const cy = sumY / count;
      const targetZoom = world.proceduralMap ? 0.56 : 0.85;
      const maxPanX = world.proceduralMap ? 860 : 340;
      const maxPanY = world.proceduralMap ? 760 : 260;
      setZoom(targetZoom);
      setPan({
        x: Math.round(Math.max(-maxPanX, Math.min(maxPanX, (MAP_CX - cx) * targetZoom))),
        y: Math.round(Math.max(-maxPanY, Math.min(maxPanY, (MAP_CY - cy) * targetZoom))),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstNpcFlightId]);

  const playerFaction = world.factions.PLAYER;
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

  const returnRange = selectedDragon
    ? calculateReturnHexRange(
        selectedDragon,
        selectedDragonLoadout,
        hasCrownOfWest,
        hasCrownOfSouth
      )
    : 0;
  const ferryRange = returnRange * 2;

  const visibleSettlements = world.settlements.filter(
    (s) => s.plane === world.activePlaneView
  );
  const visiblePois = world.pois.filter((p) => p.plane === world.activePlaneView);

  const heavenGateOpen =
    world.pois.some((p) => p.archetypeId === 'POI-04' && p.planarGateOpenTurns > 0) ||
    world.settlements.some(
      (s) => s.archetypeId === 'LAIR-P01' && s.ownerFactionId === 'PLAYER'
    );
  const hellGateOpen =
    world.pois.some((p) => p.archetypeId === 'POI-05' && p.planarGateOpenTurns > 0) ||
    world.settlements.some(
      (s) => s.archetypeId === 'LAIR-P02' && s.ownerFactionId === 'PLAYER'
    );

  // Vision radius per owned settlement (Section 6.2 & LAIR-01 Highland Roost +2 vision + Visored Hood H-03 +2 vision)
  const ownedPlayerSettlements = world.settlements.filter(
    (s) => s.ownerFactionId === 'PLAYER' && s.plane === world.activePlaneView
  );
  const hoodVisionBonus =
    selectedDragonLoadout ? HELMET_CATALOG[selectedDragonLoadout.helmet].rangeVisionBonus : 0;

  // Build full visual Hex Grid cells (uses procedural world tiles when in VS Campaign Mortal plane)
  const hexCells: HexTileCell[] = useMemo(() => {
    const cells: HexTileCell[] = [];
    const settlementByCoord = new Map<string, LairOrCastle>();
    for (const s of visibleSettlements) {
      settlementByCoord.set(`${s.hexQ},${s.hexR}`, s);
    }
    const poiByCoord = new Map<string, MapPoi>();
    for (const p of visiblePois) {
      poiByCoord.set(`${p.hexQ},${p.hexR}`, p);
    }

    const computeExplored = (q: number, r: number, settlement?: LairOrCastle, poi?: MapPoi): boolean => {
      let explored = world.activePlaneView !== 'Mortal';
      for (const owned of ownedPlayerSettlements) {
        const baseVision = owned.archetypeId === 'LAIR-01' ? 7 : 5;
        const d = calculateHexDistance(owned.hexQ, owned.hexR, q, r);
        if (d <= baseVision + hoodVisionBonus) {
          explored = true;
          break;
        }
      }
      if (poi?.stolenCrownId || (settlement && LAIR_ARCHETYPE_CATALOG[settlement.archetypeId].isCastle)) {
        explored = true;
      }
      return explored;
    };

    if (world.activePlaneView === 'Mortal' && world.proceduralMap) {
      const procTiles = Object.values(world.proceduralMap.tiles);
      for (let i = 0; i < procTiles.length; i++) {
        const pt = procTiles[i];
        const key = `${pt.q},${pt.r}`;
        const settlement = settlementByCoord.get(key);
        const poi = poiByCoord.get(key);
        cells.push({
          q: pt.q,
          r: pt.r,
          realm: pt.realm,
          environmentId: pt.environmentId,
          isSeaChannel: pt.isSeaChannel,
          settlement,
          poi,
          explored: computeExplored(pt.q, pt.r, settlement, poi),
        });
      }
      return cells;
    }

    const qMin = world.activePlaneView === 'Mortal' ? -8 : -4;
    const qMax = world.activePlaneView === 'Mortal' ? 9 : 4;
    const rMin = world.activePlaneView === 'Mortal' ? -6 : -3;
    const rMax = world.activePlaneView === 'Mortal' ? 6 : 3;

    for (let q = qMin; q <= qMax; q++) {
      for (let r = rMin; r <= rMax; r++) {
        if (Math.abs(q + r) <= (world.activePlaneView === 'Mortal' ? 9 : 4)) {
          const key = `${q},${r}`;
          const settlement = settlementByCoord.get(key);
          const poi = poiByCoord.get(key);
          const terrain = classifyHexTerrain(
            q,
            r,
            world.activePlaneView,
            settlement,
            poi
          );

          cells.push({
            q,
            r,
            realm: terrain.realm,
            environmentId: terrain.environmentId,
            isSeaChannel: terrain.isSeaChannel,
            settlement,
            poi,
            explored: computeExplored(q, r, settlement, poi),
          });
        }
      }
    }
    return cells;
  }, [
    hoodVisionBonus,
    ownedPlayerSettlements,
    visiblePois,
    visibleSettlements,
    world.activePlaneView,
    world.proceduralMap,
  ]);

  const vsContenderIds: FactionId[] = useMemo(() => {
    if (!isVsCampaign) return [];
    return ['PLAYER', ...(world.activeNpcFactionIds ?? [])];
  }, [isVsCampaign, world.activeNpcFactionIds]);

  const activeHexCell =
    hexCells.find(
      (c) => c.q === (hoveredHexCoords?.q ?? selectedHexCoords.q) && c.r === (hoveredHexCoords?.r ?? selectedHexCoords.r)
    ) ??
    hexCells.find(
      (c) => c.q === activeSettlement.hexQ && c.r === activeSettlement.hexR
    ) ??
    hexCells[0];

  const inspectedDist = activeHexCell
    ? calculateHexDistance(
        activeSettlement.hexQ,
        activeSettlement.hexR,
        activeHexCell.q,
        activeHexCell.r
      )
    : 0;
  const isFlightInProgress = Boolean(activeFlight) || activeFlights.length > 0;

  return (
    <div className="flex w-screen h-screen dj-backdrop text-[#F4EDE0] overflow-hidden select-none">
      {/* Left Interactive Visual World Hex Grid Viewport */}
      <div className="relative flex-1 h-full overflow-hidden">
        {/* Top Forged Draconic Lair Crest & Lance Tab Rail */}
        <div className="absolute top-2.5 left-2.5 right-2.5 z-20 flex items-center justify-between gap-3 px-4 py-2 dj-panel">
          <div className="flex items-center gap-4 min-w-0">
            <div className="whitespace-nowrap shrink-0">
              <span className="dj-header-label text-[10px] block">
                DAY {world.day} · WK {world.week} · {activeSettlement.cardinalRealm.toUpperCase()}
              </span>
              <span className="dj-title-crest text-sm tracking-wide">
                {activeSettlement.name.toUpperCase()}
              </span>
            </div>

            {/* Plane Toggles (Mortal / Heaven / Hell) */}
            <div className="flex items-center gap-1 p-1 dj-inset shrink-0">
              <button
                type="button"
                onClick={() => onSelectPlane('Mortal')}
                className={`px-2.5 py-1 text-[10px] dj-plate-notched uppercase transition-colors cursor-pointer whitespace-nowrap ${
                  world.activePlaneView === 'Mortal'
                    ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                    : 'text-[#9E927E] hover:text-[#F4EDE0]'
                }`}
              >
                Mortal
              </button>
              <button
                type="button"
                onClick={() => onSelectPlane('Heaven')}
                className={`px-2.5 py-1 text-[10px] dj-plate-notched uppercase transition-colors cursor-pointer whitespace-nowrap ${
                  world.activePlaneView === 'Heaven'
                    ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                    : 'text-[#E6C985]/80 hover:text-[#FCE49C]'
                }`}
              >
                Heaven{heavenGateOpen ? ' ★' : ''}
              </button>
              <button
                type="button"
                onClick={() => onSelectPlane('Hell')}
                className={`px-2.5 py-1 text-[10px] dj-plate-notched uppercase transition-colors cursor-pointer whitespace-nowrap ${
                  world.activePlaneView === 'Hell'
                    ? 'border-[#E06B3C] text-[#FCE49C] font-bold'
                    : 'text-[#E07A6A] hover:text-[#F4EDE0]'
                }`}
              >
                Hell{hellGateOpen ? ' ★' : ''}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenLairDashboard('TAB_GARRISON_MONSTERS_FERRY')}
              className="dj-lance-tab dj-lance-tab-active"
            >
              <span>⚔ GARRISON ({activeSettlement.garrisonDragons.length})</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenLairDashboard('TAB_BREEDING_GENETICS')}
              className="dj-lance-tab"
            >
              <span>🥚 HATCHERY</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenLairDashboard('TAB_DYNASTY_FORGE_INVENTORY')}
              className="dj-lance-tab"
            >
              <span>♛ COURT &amp; ARMORY</span>
            </button>
            <button
              type="button"
              onClick={onOpenMatrixInspector}
              className="dj-lance-tab"
            >
              <span>❖ 4-AXIS MATRIX</span>
            </button>
            <button
              type="button"
              onClick={onEndTurnDay}
              className="dj-pennant-spear dj-pennant-brass text-xs ml-1"
            >
              <span>End Day</span>
            </button>
          </div>
        </div>

        {/* Cardinal Realm Quick-Focus & Zoom Controls (Top-Left Sub-Toolbar) */}
        <div className="absolute top-[72px] left-2.5 z-20 flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 dj-panel">
          <span className="pr-1 dj-header-label text-[10px]">
            {isVsCampaign ? `SEED #${world.seed} · JUMP:` : 'REALM:'}
          </span>
          <button
            type="button"
            onClick={() => focusHex(activeSettlement.hexQ, activeSettlement.hexR, isVsCampaign ? 0.82 : 1.0)}
            className="px-2 py-0.5 text-xs dj-plate-notched text-[#F4EDE0] hover:border-[#FCE49C] cursor-pointer"
          >
            {isVsCampaign ? 'My Lair' : 'Mainland'}
          </button>
          {isVsCampaign && (
            <button
              type="button"
              onClick={() => {
                setPan({ x: 0, y: 0 });
                setZoom(0.48);
              }}
              className="px-2 py-0.5 text-xs dj-plate-notched text-[#E6C985] hover:border-[#FCE49C] cursor-pointer"
            >
              Full Map
            </button>
          )}
          {(['North', 'East', 'South', 'West'] as const).map((realmName) => {
            const targetCastle = visibleSettlements.find((s) => s.cardinalRealm === realmName);
            const colClass =
              realmName === 'North'
                ? 'text-[#87C4D8]'
                : realmName === 'East'
                ? 'text-[#FCE49C]'
                : realmName === 'South'
                ? 'text-[#88C478]'
                : 'text-[#E08A54]';
            return (
              <button
                key={realmName}
                type="button"
                onClick={() => {
                  if (targetCastle) {
                    focusHex(targetCastle.hexQ, targetCastle.hexR, isVsCampaign ? 0.85 : 1.15);
                  } else if (realmName === 'North') {
                    setPan({ x: 0, y: 170 });
                    setZoom(1.15);
                  } else if (realmName === 'East') {
                    setPan({ x: -240, y: 50 });
                    setZoom(1.15);
                  } else if (realmName === 'South') {
                    setPan({ x: 20, y: -170 });
                    setZoom(1.15);
                  } else {
                    setPan({ x: 230, y: -30 });
                    setZoom(1.15);
                  }
                }}
                className={`px-2 py-0.5 text-xs dj-plate-notched ${colClass} hover:border-[#FCE49C] cursor-pointer`}
              >
                {realmName}
              </button>
            );
          })}
          <span className="text-[#8C6216] px-0.5">|</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.14).toFixed(2))))}
            className="px-2 py-0.5 text-xs dj-plate-notched text-[#FCE49C] cursor-pointer"
            aria-label="Zoom In Hex Map"
          >
            +
          </button>
          <button
            type="button"
            onClick={() =>
              setZoom((z) =>
                Math.max(world.proceduralMap ? 0.45 : 0.75, Number((z - 0.14).toFixed(2)))
              )
            }
            className="px-2 py-0.5 text-xs dj-plate-notched text-[#FCE49C] cursor-pointer"
            aria-label="Zoom Out Hex Map"
          >
            -
          </button>
          <button
            type="button"
            onClick={() => setShowFogOfWar((f) => !f)}
            className={`px-2 py-0.5 text-xs dj-plate-notched cursor-pointer ${
              showFogOfWar
                ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                : 'text-[#9E927E]'
            }`}
          >
            {showFogOfWar ? 'FOG: ON' : 'FOG: OFF'}
          </button>
          {isVsCampaign && onOpenVsSetup && (
            <button
              type="button"
              onClick={onOpenVsSetup}
              className="px-2.5 py-0.5 text-xs dj-plate-notched border-[#D49B2A] text-[#FCE49C] hover:border-[#FCE49C] cursor-pointer"
            >
              New VS Map
            </button>
          )}
        </div>

        {/* Full-Bleed Live 60fps PixelFX Terrain Hex Map & Flying Dragon Canvas */}
        <WorldHexCanvas
          plane={world.activePlaneView}
          hexCells={hexCells}
          visiblePois={visiblePois}
          visibleSettlements={visibleSettlements}
          factions={world.factions}
          crowns={world.crowns}
          activeSettlement={activeSettlement}
          selectedDragon={selectedDragon}
          selectedDragonLoadout={selectedDragonLoadout}
          returnRange={returnRange}
          ferryRange={ferryRange}
          selectedHexCoords={selectedHexCoords}
          hoveredHexCoords={hoveredHexCoords}
          activeHexCell={activeHexCell}
          zoom={zoom}
          pan={pan}
          showFogOfWar={showFogOfWar}
          proceduralRadius={world.proceduralMap?.radius}
          lastNpcActions={world.lastNpcActions}
          activeFlight={activeFlight}
          activeFlights={activeFlights}
          onSelectHex={(cell) => {
            setSelectedHexCoords({ q: cell.q, r: cell.r });
          }}
          onHoverHex={setHoveredHexCoords}
          onDoubleClickPoi={(poi) => {
            if (!isFlightInProgress) {
              onLaunchManualSortieToPoi(poi);
            }
          }}
          onPanChange={setPan}
          onZoomChange={setZoom}
          onFlightMidpoint={onFlightMidpoint}
          onFlightComplete={onFlightComplete}
        />

        {/* Active Dragon Map Flight Banner (Player Sortie or NPC Turn Mission Flights) */}
        {(activeFlight || activeFlights.length > 0) && (
          <div className="absolute bottom-14 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-4 py-2 dj-panel">
            {activeFlight ? (
              <span className="dj-title-crest text-xs text-[#FCE49C] whitespace-nowrap">
                {activeFlight.label}
              </span>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <span className="dj-header-label text-[10px] text-[#FCE49C]">
                  NPC TURN MISSIONS:
                </span>
                {activeFlights.map((nf) => (
                  <span
                    key={nf.id}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F4EDE0] whitespace-nowrap"
                  >
                    <TeamSwallowtailPennant
                      bannerHex={nf.bannerHex ?? '#38bdf8'}
                      size="sm"
                      title={nf.label}
                    />
                    <span>{nf.label}</span>
                  </span>
                ))}
              </div>
            )}
            {onSkipFlight && (
              <button
                type="button"
                onClick={onSkipFlight}
                className="dj-pennant-spear dj-pennant-brass text-xs"
              >
                Skip Flight
              </button>
            )}
          </div>
        )}

        {/* Bottom Map Legend, Team Conquest Pennant Key & Biome Strip */}
        <div className="absolute bottom-2.5 left-2.5 right-2.5 z-20 flex flex-wrap items-center justify-between gap-4 px-4 py-2 text-xs dj-panel">
          <div className="flex items-center gap-3 tabular-nums text-xs">
            <span className="text-[#FCE49C] font-bold">
              FORGED GOLD RING: Return Sortie ({returnRange}h)
            </span>
            <span className="text-[#8C6216]">|</span>
            <span className="text-[#87C4D8] font-bold">
              STORM TEAL RING: 2x Ferry Rebase ({ferryRange}h)
            </span>
            {isVsCampaign && vsContenderIds.length > 0 && (
              <>
                <span className="text-[#8C6216]">|</span>
                <div className="flex items-center gap-2.5">
                  <span className="text-[#E6C985] font-bold">PENNANTS:</span>
                  {vsContenderIds.map((fid) => {
                    const fac = world.factions[fid];
                    return (
                      <span
                        key={fid}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#F4EDE0]"
                      >
                        <TeamSwallowtailPennant
                          bannerHex={fac.bannerHex}
                          size="sm"
                          title={`${fac.name} Conquest Pennant`}
                        />
                        <span>{fid === 'PLAYER' ? 'You' : fac.knight.name.split(' ').slice(-1)[0]}</span>
                      </span>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          <div className="flex items-center gap-2.5 text-xs text-[#E6C985]">
            <span>Heartland</span>
            <span>·</span>
            <span>Volcanic</span>
            <span>·</span>
            <span>Alpine</span>
            <span>·</span>
            <span>Storm Peaks</span>
            <span>·</span>
            <span>Acid Marsh</span>
            <span>·</span>
            <span>Graveyard</span>
          </div>
        </div>
      </div>

      {/* Right Selected Hex Tile Inspector & Airbase Sortie Ledger Dock */}
      <aside className="w-[440px] h-full dj-panel border-y-0 border-r-0 flex flex-col justify-between overflow-y-auto p-4 space-y-3.5">
        <div className="space-y-3.5">
          {/* 1. Live Inspected Hex Tile Card with Crisp 16-Bit PixelFX Diorama Bezel */}
          {activeHexCell && (() => {
            const isPoi = Boolean(activeHexCell.poi && !activeHexCell.poi.stolenCrownId);
            const isLair = Boolean(!activeHexCell.poi && activeHexCell.settlement);
            const hexFxId = activeHexCell.poi
              ? activeHexCell.poi.stolenCrownId
                ? 'pickups/power-star'
                : POI_PIXELFX[activeHexCell.poi.archetypeId]
              : activeHexCell.settlement
              ? LAIR_PIXELFX[activeHexCell.settlement.archetypeId]
              : getHexTerrainPixelFxId(
                  activeHexCell.isSeaChannel ? 'SEA' : activeHexCell.environmentId
                );

            const stageOptions =
              activeHexCell.poi?.archetypeId === 'POI-09' && activeHexCell.poi.nestEgg
                ? { rarity: activeHexCell.poi.nestEgg.rarity }
                : isLair && activeHexCell.settlement
                ? {
                    bannerHex:
                      FACTION_TEMPLATES[activeHexCell.settlement.ownerFactionId].bannerHex,
                    hasCrown:
                      LAIR_ARCHETYPE_CATALOG[activeHexCell.settlement.archetypeId].isCastle &&
                      calculateCastleWeeklyTax(activeHexCell.settlement, world.crowns) > 0,
                  }
                : undefined;

            return (
              <div className="p-3.5 arcade-panel space-y-2.5">
                <div className="flex items-center justify-between border-b border-[#3a2f59] pb-1.5">
                  <span className="font-arcade text-[9px] text-amber-300 uppercase">
                    SECTOR ({activeHexCell.q}, {activeHexCell.r})
                  </span>
                  <span className="text-xs font-mono font-bold text-[#d4c8ae]">
                    DIST {inspectedDist} HEX
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <h2 className="font-arcade text-xs leading-relaxed text-[#f8f1dc] truncate">
                      {activeHexCell.settlement
                        ? activeHexCell.settlement.name
                        : activeHexCell.poi
                        ? activeHexCell.poi.name
                        : activeHexCell.isSeaChannel
                        ? 'Open Sea Channel'
                        : BIOME_PALETTE[activeHexCell.environmentId].label}
                    </h2>
                    <p className="text-xs text-[#b5aa95]">
                      <strong className="text-amber-200">{activeHexCell.realm}</strong> ·{' '}
                      {ENVIRONMENT_CATALOG[activeHexCell.environmentId].hazardName}
                    </p>
                  </div>

                  {/* Live PixelFX POI / Castle / Lair / Biome Arcade CRT Diorama Frame */}
                  <div className="w-24 h-20 arcade-screen-bezel overflow-hidden shrink-0">
                    <PixelFxStage
                      effectId={hexFxId}
                      pixelWidth={isPoi ? 54 : isLair ? 64 : 128}
                      pixelHeight={isPoi ? 48 : isLair ? 56 : 90}
                      effectOptions={stageOptions}
                      className="w-full h-full pixelated"
                    />
                  </div>
                </div>

                {/* Direct Contextual Actions on the Selected Hex */}
                {activeHexCell.poi && selectedDragon && (
                  <div className="pt-2 border-t border-[#3a2f59] space-y-2">
                    <div className="text-xs font-mono text-[#d4c8ae]">
                      FOES: {activeHexCell.poi.guardianDragons.length} DRAGONS ·{' '}
                      {activeHexCell.poi.guardianMonsters.length} WINGMEN ·{' '}
                      {activeHexCell.poi.lootCargo.length} LOOT
                    </div>
                    {activeHexCell.poi.archetypeId === 'POI-09' && activeHexCell.poi.nestEgg && (
                      <div className="p-2 arcade-subpanel border-amber-500/70 text-[11px] text-amber-200 space-y-0.5">
                        <div className="font-arcade text-[9px] text-amber-300">
                          ★ {activeHexCell.poi.nestEgg.rarity.toUpperCase()} EGG NEST ({Math.ceil(activeHexCell.poi.nestEgg.escapeLengthPx / 10)}M ESCAPE)
                        </div>
                        <div className="text-[#d4c8ae]">
                          Slay the defending Mother Dragon or snatch the egg and outfly her through the gauntlet.
                        </div>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={
                          isFlightInProgress ||
                          (activeHexCell.poi.plane === activeSettlement.plane &&
                            inspectedDist > returnRange) ||
                          selectedDragon.hasFlownThisTurn
                        }
                        onClick={() => onLaunchManualSortieToPoi(activeHexCell.poi!)}
                        className="arcade-btn arcade-btn-gold px-3 py-1.5 text-[9px]"
                      >
                        {activeHexCell.poi.archetypeId === 'POI-09'
                          ? 'Egg-Steal Sortie'
                          : 'Launch Sortie'}
                      </button>
                      {selectedDragon.bondedRoyalId && (
                        <button
                          type="button"
                          disabled={
                            isFlightInProgress ||
                            (activeHexCell.poi.plane === activeSettlement.plane &&
                              inspectedDist > returnRange) ||
                            selectedDragon.hasFlownThisTurn
                          }
                          onClick={() =>
                            onLaunchAutoSortieToPoi(activeHexCell.poi!, selectedDragon.id)
                          }
                          className="arcade-btn arcade-btn-cobalt px-3 py-1.5 text-[9px]"
                        >
                          Auto-Battle
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {activeHexCell.settlement &&
                  activeHexCell.settlement.id !== activeSettlement.id && (
                    <div className="pt-2 border-t border-[#3a2f59] space-y-2">
                      {LAIR_ARCHETYPE_CATALOG[activeHexCell.settlement.archetypeId].isCastle && (
                        <div className="flex items-center justify-between text-[11px] font-mono text-amber-300">
                          <span>
                            ♛ Royal Family: {activeHexCell.settlement.royalCourt.length} in Court
                          </span>
                          <span className="text-[#d4c8ae]">
                            {activeHexCell.settlement.royalCourt.length > 0
                              ? '1 Royal defends Wave 1'
                              : 'Court Captured'}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono text-[#d4c8ae] truncate">
                          {FACTION_TEMPLATES[activeHexCell.settlement.ownerFactionId].name} (
                          {activeHexCell.settlement.garrisonDragons.length}/
                          {LAIR_ARCHETYPE_CATALOG[activeHexCell.settlement.archetypeId].maxDragons}{' '}
                          Dragons)
                        </span>
                      </div>

                      {activeHexCell.settlement.ownerFactionId === 'PLAYER' ? (
                        (() => {
                          const targetSet = activeHexCell.settlement!;
                          const targetCap = LAIR_ARCHETYPE_CATALOG[targetSet.archetypeId].maxDragons;
                          const targetFull = targetSet.garrisonDragons.length >= targetCap;
                          const samePlane = targetSet.plane === activeSettlement.plane;
                          const canFerry =
                            Boolean(selectedDragon) &&
                            !isFlightInProgress &&
                            samePlane &&
                            !targetFull &&
                            inspectedDist <= ferryRange &&
                            !selectedDragon!.hasFlownThisTurn;
                          const ferryReason = !selectedDragon
                            ? 'No Dragon'
                            : !samePlane
                            ? 'Other Plane'
                            : targetFull
                            ? `Full (${targetSet.garrisonDragons.length}/${targetCap})`
                            : selectedDragon.hasFlownThisTurn
                            ? 'Flown Today'
                            : inspectedDist > ferryRange
                            ? `Out of Range (${ferryRange}h)`
                            : null;

                          return (
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={!canFerry}
                                onClick={() =>
                                  selectedDragon && onFerryRebaseDragon(targetSet, selectedDragon.id)
                                }
                                className="arcade-btn arcade-btn-cobalt px-3 py-1.5 text-[9px]"
                              >
                                {ferryReason
                                  ? `Ferry: ${ferryReason}`
                                  : `2x Ferry ${selectedDragon!.name}`}
                              </button>
                              <button
                                type="button"
                                onClick={() => onSelectSettlement(targetSet.id)}
                                className="arcade-btn arcade-btn-gold px-3 py-1.5 text-[9px]"
                              >
                                Set Active Base
                              </button>
                            </div>
                          );
                        })()
                      ) : selectedDragon ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={
                              isFlightInProgress ||
                              activeHexCell.settlement.plane !== activeSettlement.plane ||
                              inspectedDist > returnRange ||
                              selectedDragon.hasFlownThisTurn
                            }
                            onClick={() =>
                              onLaunchManualSortieToSettlement(activeHexCell.settlement!)
                            }
                            className="arcade-btn arcade-btn-crimson px-3 py-1.5 text-[9px]"
                          >
                            {selectedDragon.hasFlownThisTurn
                              ? 'Siege: Flown Today'
                              : inspectedDist > returnRange
                              ? `Siege: Out of Range (${returnRange}h)`
                              : 'Siege Gauntlet'}
                          </button>
                        </div>
                      ) : null}
                    </div>
                  )}
              </div>
            );
          })()}

          {/* 1B. VS Campaign Contender Standings & Rival Dragon Knights Quick-Jump */}
          {isVsCampaign && vsContenderIds.length > 0 && (
            <div className="p-3 dj-plate-notched space-y-2">
              <div className="flex items-center justify-between border-b border-[#8C6216]/50 pb-1">
                <span className="dj-header-label text-[10px]">
                  VS CAMPAIGN CONTENDERS (3 CROWNS TO WIN)
                </span>
                <span className="text-[10px] text-[#E6C985] tabular-nums">
                  GAP {world.proceduralMap?.minStartSeparation ?? 10}+ HEX
                </span>
              </div>

              <div className="space-y-1.5">
                {vsContenderIds.map((fid) => {
                  const fac = world.factions[fid];
                  const ownedSets = world.settlements.filter((s) => s.ownerFactionId === fid);
                  const drgCount = ownedSets.reduce((acc, s) => acc + s.garrisonDragons.length, 0);
                  const crownCount = world.crowns.filter(
                    (c) =>
                      (c.location.type === 'WORN' || c.location.type === 'VAULT') &&
                      c.location.factionId === fid
                  ).length;
                  const focusTarget =
                    ownedSets[0] ??
                    world.settlements.find(
                      (s) => s.id === world.proceduralMap?.startingPositions[fid]?.settlementId
                    );

                  return (
                    <button
                      key={fid}
                      type="button"
                      onClick={() => {
                        if (focusTarget) {
                          setSelectedHexCoords({ q: focusTarget.hexQ, r: focusTarget.hexR });
                          focusHex(focusTarget.hexQ, focusTarget.hexR, 0.85);
                        }
                      }}
                      className={`w-full text-left px-2.5 py-1.5 dj-inset border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                        fid === 'PLAYER'
                          ? 'border-[#FCE49C]/70'
                          : fac.eliminated
                          ? 'border-[#3A3530] opacity-55'
                          : 'border-[#8C6216]/60 hover:border-[#FCE49C]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <TeamSwallowtailPennant
                          bannerHex={fac.bannerHex}
                          size="md"
                          title={`${fac.name} Conquest Pennant`}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#F4EDE0] truncate">
                            {fid === 'PLAYER' ? 'YOU · ' : ''}
                            {fac.knight.name}
                          </div>
                          <div className="text-[10px] text-[#9E927E] truncate">
                            {fac.eliminated ? 'ELIMINATED' : fac.name}
                          </div>
                        </div>
                      </div>
                      <div className="text-[11px] tabular-nums text-right shrink-0 text-[#E6C985]">
                        <div>
                          {ownedSets.length} Lairs · {drgCount} Drg
                        </div>
                        <div className="text-[#FCE49C] font-bold">
                          ♛ {crownCount}/3 Crowns
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {world.lastNpcActions && world.lastNpcActions.length > 0 && (
                <div className="pt-1.5 border-t border-[#8C6216]/40 space-y-1">
                  <div className="dj-header-label text-[9px]">
                    RIVAL MOVEMENTS (DAY {world.day})
                  </div>
                  <div className="space-y-0.5 max-h-20 overflow-y-auto text-[11px] text-[#E6C985]">
                    {world.lastNpcActions.slice(0, 4).map((act) => (
                      <div key={act.id} className="leading-snug truncate" title={act.summary}>
                        <span className="mr-1.5">
                          <TeamSwallowtailPennant
                            bannerHex={
                              world.factions[act.factionId]?.bannerHex ??
                              FACTION_TEMPLATES[act.factionId]?.bannerHex ??
                              '#D49B2A'
                            }
                            size="sm"
                          />
                        </span>
                        {act.summary}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 2. Active Airbase Summary, 3-Tab Lair Launcher & Owned Lairs Switcher */}
          <div className="p-3.5 dj-plate-notched space-y-2.5">
            <div className="flex items-center justify-between border-b border-[#3a2f59] pb-1.5">
              <span className="font-arcade text-[9px] text-amber-300 uppercase">
                STAGING AIRBASE
              </span>
              <span className="text-xs font-mono font-bold text-[#d4c8ae]">
                HEX ({activeSettlement.hexQ}, {activeSettlement.hexR})
              </span>
            </div>

            {/* Live Sand + PixelFX Treasury Strip */}
            <div className="grid grid-cols-3 gap-1.5">
              <div className="flex items-center gap-1.5 p-1.5 dj-plate-notched">
                <div className="w-8 h-7 dj-inset overflow-hidden shrink-0">
                  <SandResourceSpriteStage
                    item={{ id: 'hud-silv', kind: 'METAL', metalId: 'MET-02', name: 'Silver', weight: 1, quantity: 1 }}
                    width={36}
                    height={28}
                    className="w-full h-full pixelated"
                  />
                </div>
                <div className="text-[11px] leading-tight">
                  <span className="text-[#9E927E] block text-[10px] uppercase">Silver</span>
                  <strong className="text-[#F4EDE0] tabular-nums">{activeSettlement.treasury.silverCoins}</strong>
                </div>
              </div>
              <div className="flex items-center gap-1.5 p-1.5 dj-plate-notched">
                <div className="w-8 h-7 dj-inset overflow-hidden shrink-0">
                  <SandResourceSpriteStage
                    item={{ id: 'hud-gold', kind: 'METAL', metalId: 'MET-03', name: 'Gold', weight: 1, quantity: 1 }}
                    width={36}
                    height={28}
                    className="w-full h-full pixelated"
                  />
                </div>
                <div className="text-[11px] leading-tight">
                  <span className="text-[#9E927E] block text-[10px] uppercase">Gold</span>
                  <strong className="text-[#FCE49C] tabular-nums">{activeSettlement.treasury.goldCoins}</strong>
                </div>
              </div>
              <div className="flex items-center gap-1.5 p-1.5 dj-plate-notched">
                <div className="w-8 h-7 dj-inset overflow-hidden shrink-0">
                  <SandResourceSpriteStage
                    item={{ id: 'hud-sheep', kind: 'SHEEP', name: 'Sheep', weight: 3 }}
                    width={36}
                    height={28}
                    className="w-full h-full pixelated"
                  />
                </div>
                <div className="text-[11px] leading-tight">
                  <span className="text-[#9E927E] block text-[10px] uppercase">Sheep</span>
                  <strong className="text-[#E6C985] tabular-nums">{activeSettlement.sheepCount}</strong>
                </div>
              </div>
            </div>

            {/* 3-Tab Lair Command Quick Launchers */}
            <div className="grid grid-cols-3 gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => onOpenLairDashboard('TAB_GARRISON_MONSTERS_FERRY')}
                className="dj-pennant-spear dj-pennant-slate text-[10px] !py-1"
              >
                1. Garrison
              </button>
              <button
                type="button"
                onClick={() => onOpenLairDashboard('TAB_BREEDING_GENETICS')}
                className="dj-pennant-spear dj-pennant-brass text-[10px] !py-1"
              >
                2. Hatchery
              </button>
              <button
                type="button"
                onClick={() => onOpenLairDashboard('TAB_DYNASTY_FORGE_INVENTORY')}
                className="dj-pennant-spear dj-pennant-sky text-[10px] !py-1"
              >
                3. Court
              </button>
            </div>

            <div className="pt-1 flex flex-wrap gap-1.5">
              {world.settlements
                .filter((s) => s.ownerFactionId === 'PLAYER')
                .map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      onSelectSettlement(s.id);
                      setSelectedHexCoords({ q: s.hexQ, r: s.hexR });
                    }}
                    className={`px-2.5 py-1 text-xs dj-plate-notched cursor-pointer ${
                      s.id === activeSettlement.id
                        ? 'border-[#FCE49C] text-[#FCE49C] font-bold'
                        : 'text-[#9E927E] hover:text-[#F4EDE0]'
                    }`}
                  >
                    {s.name}
                  </button>
                ))}
            </div>
          </div>

          {/* 3. Stationed Garrison Dragons with Live Sand+PixelFX Sprite Cards */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="dj-header-label text-xs">
                GARRISON ROSTER (1–{activeSettlement.garrisonDragons.length})
              </h3>
              <span className="text-xs text-[#E6C985] tabular-nums font-bold">
                CAP {activeSettlement.garrisonDragons.length}/
                {LAIR_ARCHETYPE_CATALOG[activeSettlement.archetypeId].maxDragons}
              </span>
            </div>

            <div className="space-y-1.5">
              {activeSettlement.garrisonDragons.map((dragon, idx) => {
                const isSelected = selectedDragon?.id === dragon.id;
                const bondedRoyal = activeSettlement.royalCourt.find(
                  (r) => r.id === dragon.bondedRoyalId
                );
                const riderLoadout = bondedRoyal ? bondedRoyal.loadout : playerFaction.knight.loadout;
                const rngHex = calculateReturnHexRange(
                  dragon,
                  riderLoadout,
                  hasCrownOfWest,
                  hasCrownOfSouth
                );
                const cargoWt = calculateStomachCargoWeight(dragon.stomachCargo);
                const maxWt = calculateStomachCapacity(dragon);

                return (
                  <button
                    key={dragon.id}
                    type="button"
                    onClick={() => onSelectDragon(dragon.id)}
                    className={`w-full text-left p-2 dj-plate-notched transition-colors cursor-pointer flex items-center gap-2.5 ${
                      isSelected
                        ? 'border-[#FCE49C] shadow-[inset_0_0_0_1px_#D49B2A]'
                        : 'hover:border-[#D49B2A]'
                    }`}
                  >
                    <div className="w-20 h-12 dj-inset overflow-hidden shrink-0">
                      <SandDragonSpriteStage
                        dragon={dragon}
                        loadout={riderLoadout}
                        width={84}
                        height={50}
                        showBreathFx={isSelected}
                        className="w-full h-full pixelated"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#F4EDE0] truncate">
                          #{idx + 1} {dragon.name} (Lv.{dragon.level})
                          {idx === 0 && (
                            <span className="ml-1.5 text-[9px] text-[#FCE49C] uppercase tracking-wider">
                              · Map Patrol
                            </span>
                          )}
                        </span>
                        <span className="text-[11px] tabular-nums font-bold text-[#FCE49C] shrink-0">
                          {rngHex}h / {rngHex * 2}h
                        </span>
                      </div>
                      <div className="text-[11px] text-[#9E927E] mt-0.5 flex items-center justify-between">
                        <span className="truncate">
                          {COLOR_CATALOG[dragon.color].name} {BODY_CATALOG[dragon.body].name} · HP{' '}
                          <span className="tabular-nums font-bold text-[#FCE49C]">
                            {dragon.hp}/{dragon.maxHp}
                          </span>{' '}
                          ·{' '}
                          <span className="tabular-nums font-bold text-[#E6C985]">
                            {cargoWt}/{maxWt}wt
                          </span>
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Quick Sortie Target Directory */}
          {selectedDragon && (
            <div className="space-y-2">
              <h3 className="font-arcade text-[9px] text-amber-300 uppercase">
                SORTIE TARGETS &amp; RITUALS
              </h3>

              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {visiblePois.map((poi) => {
                  const dist = calculateHexDistance(
                    activeSettlement.hexQ,
                    activeSettlement.hexR,
                    poi.hexQ,
                    poi.hexR
                  );
                  const inRange =
                    (poi.plane === activeSettlement.plane && dist <= returnRange) ||
                    (poi.plane === 'Heaven' && heavenGateOpen) ||
                    (poi.plane === 'Hell' && hellGateOpen);

                  return (
                    <div
                      key={poi.id}
                      onMouseEnter={() => setHoveredHexCoords({ q: poi.hexQ, r: poi.hexR })}
                      onMouseLeave={() => setHoveredHexCoords(null)}
                      className="p-2.5 arcade-subpanel space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#f8f1dc]">{poi.name}</span>
                        <span className="text-xs font-mono text-[#afa48f]">{dist} HEX</span>
                      </div>
                      {poi.archetypeId === 'POI-09' && poi.nestEgg && (
                        <div className="flex items-center justify-between text-[11px] font-mono text-amber-300 bg-[#1e1508] border border-amber-500/50 px-2 py-0.5">
                          <span>{poi.nestEgg.rarity.toUpperCase()} EGG</span>
                          <span>{Math.ceil(poi.nestEgg.escapeLengthPx / 10)}M ESCAPE</span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={
                            isFlightInProgress ||
                            !inRange ||
                            selectedDragon.hasFlownThisTurn ||
                            playerFaction.knight.woundedTurns > 0
                          }
                          onClick={() => onLaunchManualSortieToPoi(poi)}
                          className="arcade-btn arcade-btn-gold px-2.5 py-1 text-[9px]"
                        >
                          {poi.archetypeId === 'POI-09' ? 'Egg-Steal' : 'Joust Sortie'}
                        </button>

                        {selectedDragon.bondedRoyalId && (
                          <button
                            type="button"
                            disabled={
                              isFlightInProgress || !inRange || selectedDragon.hasFlownThisTurn
                            }
                            onClick={() => onLaunchAutoSortieToPoi(poi, selectedDragon.id)}
                            className="arcade-btn arcade-btn-cobalt px-2.5 py-1 text-[9px]"
                          >
                            Auto-Battle
                          </button>
                        )}

                        {poi.archetypeId === 'POI-04' && (
                          <>
                            <button
                              type="button"
                              disabled={activeSettlement.cryptRemains.length === 0}
                              onClick={() => onPerformPlanarRitualAtPoi(poi, 'CONSECRATE')}
                              className="arcade-btn arcade-btn-stone px-2 py-1 text-[8px] text-amber-200"
                            >
                              Consecrate
                            </button>
                            <button
                              type="button"
                              onClick={() => onPerformPlanarRitualAtPoi(poi, 'OPEN_GATE')}
                              className="arcade-btn arcade-btn-gold px-2 py-1 text-[8px]"
                            >
                              Heaven Gate
                            </button>
                          </>
                        )}

                        {poi.archetypeId === 'POI-05' && (
                          <>
                            <button
                              type="button"
                              disabled={activeSettlement.cryptRemains.length === 0}
                              onClick={() => onPerformPlanarRitualAtPoi(poi, 'DESECRATE')}
                              className="arcade-btn arcade-btn-violet px-2 py-1 text-[8px]"
                            >
                              Desecrate
                            </button>
                            <button
                              type="button"
                              onClick={() => onPerformPlanarRitualAtPoi(poi, 'OPEN_GATE')}
                              className="arcade-btn arcade-btn-crimson px-2 py-1 text-[8px]"
                            >
                              Hellgate
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Campaign Chronicle */}
        <div className="p-3 arcade-subpanel space-y-1">
          <div className="font-arcade text-[8px] text-amber-300 uppercase">
            CAMPAIGN LOG
          </div>
          <div className="space-y-1 max-h-20 overflow-y-auto text-xs text-[#d4c8ae]">
            {world.combatLog.slice(0, 3).map((entry, idx) => (
              <div key={idx} className="leading-snug">
                {entry}
              </div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
};
