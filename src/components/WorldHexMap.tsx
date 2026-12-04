import React, { useMemo, useState } from 'react';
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
  LairOrCastle,
  MapPoi,
  PlaneId,
  RiderLoadout,
  WorldState,
} from '../game/types';
import { LairDashboardTabId } from './LairDashboard';
import { PixelFxStage } from './PixelFxStage';
import { SandDragonSpriteStage, SandResourceSpriteStage } from './SandSpriteStage';
import { WorldHexCanvas } from './WorldHexCanvas';

interface WorldHexMapProps {
  world: WorldState;
  activeSettlement: LairOrCastle;
  selectedDragon: DragonEntity | null;
  selectedDragonLoadout: RiderLoadout | null;
  activeFlight: WorldMapFlightDescriptor | null;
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
  onEndTurnDay: () => void;
  onFlightMidpoint?: (flightId: string) => void;
  onFlightComplete?: (flightId: string) => void;
  onSkipFlight?: () => void;
}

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
    fill: '#1e1633',
    innerFill: '#281d42',
    border: '#5b21b6',
    accent: '#facc15',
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
  onEndTurnDay,
  onFlightMidpoint,
  onFlightComplete,
  onSkipFlight,
}) => {
  const [selectedHexCoords, setSelectedHexCoords] = useState<{ q: number; r: number }>({
    q: activeSettlement.hexQ,
    r: activeSettlement.hexR,
  });
  const [hoveredHexCoords, setHoveredHexCoords] = useState<{ q: number; r: number } | null>(null);
  const [zoom, setZoom] = useState<number>(1.0);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [showFogOfWar, setShowFogOfWar] = useState<boolean>(false);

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

  // Build full visual Hex Grid cells
  const hexCells: HexTileCell[] = useMemo(() => {
    const cells: HexTileCell[] = [];
    const qMin = world.activePlaneView === 'Mortal' ? -8 : -4;
    const qMax = world.activePlaneView === 'Mortal' ? 9 : 4;
    const rMin = world.activePlaneView === 'Mortal' ? -6 : -3;
    const rMax = world.activePlaneView === 'Mortal' ? 6 : 3;

    for (let q = qMin; q <= qMax; q++) {
      for (let r = rMin; r <= rMax; r++) {
        if (Math.abs(q + r) <= (world.activePlaneView === 'Mortal' ? 9 : 4)) {
          const settlement = visibleSettlements.find(
            (s) => s.hexQ === q && s.hexR === r
          );
          const poi = visiblePois.find((p) => p.hexQ === q && p.hexR === r);
          const terrain = classifyHexTerrain(
            q,
            r,
            world.activePlaneView,
            settlement,
            poi
          );

          // Check Fog of War visibility from any owned settlement
          let explored = world.activePlaneView !== 'Mortal';
          for (const owned of ownedPlayerSettlements) {
            const baseVision = owned.archetypeId === 'LAIR-01' ? 7 : 5;
            const d = calculateHexDistance(owned.hexQ, owned.hexR, q, r);
            if (d <= baseVision + hoodVisionBonus) {
              explored = true;
              break;
            }
          }
          // Global Crown-Recovery beacons and Castles are always revealed on map
          if (poi?.stolenCrownId || (settlement && LAIR_ARCHETYPE_CATALOG[settlement.archetypeId].isCastle)) {
            explored = true;
          }

          cells.push({
            q,
            r,
            realm: terrain.realm,
            environmentId: terrain.environmentId,
            isSeaChannel: terrain.isSeaChannel,
            settlement,
            poi,
            explored,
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
  ]);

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
  const isFlightInProgress = Boolean(activeFlight);

  return (
    <div className="flex w-screen h-screen bg-[#0a0814] text-[#f8f1dc] overflow-hidden select-none">
      {/* Left Interactive Visual World Hex Grid Viewport */}
      <div className="relative flex-1 h-full overflow-hidden bg-[#0a0814]">
        {/* Top Arcade Command Marquee Bar */}
        <div className="absolute top-2.5 left-2.5 right-2.5 z-20 flex items-center justify-between gap-3 px-4 py-2.5 arcade-bar border-2">
          <div className="flex items-center gap-4 min-w-0">
            <div className="whitespace-nowrap shrink-0">
              <span className="font-arcade text-[9px] text-amber-300 uppercase block">
                DAY {world.day} · WK {world.week}
              </span>
              <span className="text-sm font-bold text-[#f8f1dc] tracking-wide">
                {activeSettlement.name}
              </span>
            </div>

            {/* Plane Toggles (Mortal / Heaven / Hell) */}
            <div className="flex items-center gap-1 p-1 arcade-subpanel shrink-0">
              <button
                type="button"
                onClick={() => onSelectPlane('Mortal')}
                className={`px-2.5 py-1 text-[10px] font-arcade uppercase transition-colors cursor-pointer whitespace-nowrap ${
                  world.activePlaneView === 'Mortal'
                    ? 'bg-amber-400 text-[#140d04]'
                    : 'text-[#d4c8ae] hover:text-white'
                }`}
              >
                Mortal
              </button>
              <button
                type="button"
                onClick={() => onSelectPlane('Heaven')}
                className={`px-2.5 py-1 text-[10px] font-arcade uppercase transition-colors cursor-pointer whitespace-nowrap ${
                  world.activePlaneView === 'Heaven'
                    ? 'bg-amber-200 text-[#140d04]'
                    : 'text-amber-200/80 hover:text-amber-100'
                }`}
              >
                Heaven{heavenGateOpen ? ' ★' : ''}
              </button>
              <button
                type="button"
                onClick={() => onSelectPlane('Hell')}
                className={`px-2.5 py-1 text-[10px] font-arcade uppercase transition-colors cursor-pointer whitespace-nowrap ${
                  world.activePlaneView === 'Hell'
                    ? 'bg-red-600 text-white'
                    : 'text-red-300/85 hover:text-red-200'
                }`}
              >
                Hell{hellGateOpen ? ' ★' : ''}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenLairDashboard('TAB_GARRISON_MONSTERS_FERRY')}
              className="arcade-btn arcade-btn-stone px-2.5 py-1.5 text-[9px] text-amber-200"
            >
              1. Slots &amp; Ferry
            </button>
            <button
              type="button"
              onClick={() => onOpenLairDashboard('TAB_BREEDING_GENETICS')}
              className="arcade-btn arcade-btn-emerald px-2.5 py-1.5 text-[9px]"
            >
              2. Breeding
            </button>
            <button
              type="button"
              onClick={() => onOpenLairDashboard('TAB_DYNASTY_FORGE_INVENTORY')}
              className="arcade-btn arcade-btn-violet px-2.5 py-1.5 text-[9px]"
            >
              3. Court &amp; Forge
            </button>
            <button
              type="button"
              onClick={onOpenMatrixInspector}
              className="arcade-btn arcade-btn-cobalt px-2.5 py-1.5 text-[9px]"
            >
              4-Axis Matrix
            </button>
            <button
              type="button"
              onClick={onEndTurnDay}
              className="arcade-btn arcade-btn-gold px-3.5 py-1.5 text-[10px]"
            >
              End Day
            </button>
          </div>
        </div>

        {/* Cardinal Realm Quick-Focus & Zoom Controls (Top-Left Sub-Toolbar) */}
        <div className="absolute top-[74px] left-2.5 z-20 flex items-center gap-1.5 px-2.5 py-1.5 arcade-bar border-2">
          <span className="pr-1 font-arcade text-[8px] text-amber-300 uppercase">
            CAM:
          </span>
          <button
            type="button"
            onClick={() => {
              setPan({ x: 0, y: 0 });
              setZoom(1.0);
            }}
            className="px-2 py-1 text-[11px] font-mono font-bold text-[#f8f1dc] bg-[#211a3a] border border-[#5d4e80] hover:border-amber-400 cursor-pointer"
          >
            Mainland
          </button>
          <button
            type="button"
            onClick={() => {
              setPan({ x: 0, y: 170 });
              setZoom(1.15);
            }}
            className="px-2 py-1 text-[11px] font-mono font-bold text-sky-200 bg-[#211a3a] border border-[#5d4e80] hover:border-amber-400 cursor-pointer"
          >
            North
          </button>
          <button
            type="button"
            onClick={() => {
              setPan({ x: -240, y: 50 });
              setZoom(1.15);
            }}
            className="px-2 py-1 text-[11px] font-mono font-bold text-amber-200 bg-[#211a3a] border border-[#5d4e80] hover:border-amber-400 cursor-pointer"
          >
            East
          </button>
          <button
            type="button"
            onClick={() => {
              setPan({ x: 20, y: -170 });
              setZoom(1.15);
            }}
            className="px-2 py-1 text-[11px] font-mono font-bold text-emerald-200 bg-[#211a3a] border border-[#5d4e80] hover:border-amber-400 cursor-pointer"
          >
            South
          </button>
          <button
            type="button"
            onClick={() => {
              setPan({ x: 230, y: -30 });
              setZoom(1.15);
            }}
            className="px-2 py-1 text-[11px] font-mono font-bold text-orange-200 bg-[#211a3a] border border-[#5d4e80] hover:border-amber-400 cursor-pointer"
          >
            West
          </button>
          <span className="text-[#5d4e80] px-0.5">|</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
            className="px-2 py-1 text-xs font-mono font-bold text-[#f8f1dc] bg-[#211a3a] border border-[#5d4e80] hover:border-amber-400 cursor-pointer"
            aria-label="Zoom In Hex Map"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
            className="px-2 py-1 text-xs font-mono font-bold text-[#f8f1dc] bg-[#211a3a] border border-[#5d4e80] hover:border-amber-400 cursor-pointer"
            aria-label="Zoom Out Hex Map"
          >
            -
          </button>
          <button
            type="button"
            onClick={() => setShowFogOfWar((f) => !f)}
            className={`px-2 py-1 text-[11px] font-mono font-bold border cursor-pointer ${
              showFogOfWar
                ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                : 'bg-[#211a3a] border-[#5d4e80] text-[#d4c8ae]'
            }`}
          >
            {showFogOfWar ? 'FOG: ON' : 'FOG: OFF'}
          </button>
        </div>

        {/* Full-Bleed Live 60fps PixelFX Terrain Hex Map & Flying Dragon Canvas */}
        <WorldHexCanvas
          plane={world.activePlaneView}
          hexCells={hexCells}
          visiblePois={visiblePois}
          visibleSettlements={visibleSettlements}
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
          activeFlight={activeFlight}
          onSelectHex={(cell) => {
            setSelectedHexCoords({ q: cell.q, r: cell.r });
            if (cell.settlement && cell.settlement.ownerFactionId === 'PLAYER') {
              onSelectSettlement(cell.settlement.id);
            }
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

        {/* Active Dragon Map Flight Banner */}
        {activeFlight && (
          <div className="absolute bottom-14 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-4 py-2 arcade-panel">
            <span className="font-arcade text-[10px] text-amber-200 whitespace-nowrap">
              {activeFlight.label}
            </span>
            {onSkipFlight && (
              <button
                type="button"
                onClick={onSkipFlight}
                className="arcade-btn arcade-btn-gold px-2.5 py-1 text-[9px]"
              >
                Skip Flight
              </button>
            )}
          </div>
        )}

        {/* Bottom Map Legend & Biome Key Strip */}
        <div className="absolute bottom-2.5 left-2.5 right-2.5 z-20 flex flex-wrap items-center justify-between gap-4 px-4 py-2 text-xs arcade-bar border-2">
          <div className="flex items-center gap-3 font-mono text-[11px]">
            <span className="text-amber-300 font-bold">
              SOLID GOLD: Return Sortie ({returnRange}h)
            </span>
            <span className="text-[#5d4e80]">|</span>
            <span className="text-sky-300 font-bold">
              DASHED BLUE: 2x Ferry Rebase ({ferryRange}h)
            </span>
          </div>

          <div className="flex items-center gap-2.5 text-[11px] font-mono text-[#d4c8ae]">
            <span className="text-emerald-400">Heartland</span>
            <span>·</span>
            <span className="text-orange-400">Volcanic</span>
            <span>·</span>
            <span className="text-sky-300">Alpine</span>
            <span>·</span>
            <span className="text-amber-300">Storm</span>
            <span>·</span>
            <span className="text-lime-400">Acid Marsh</span>
            <span>·</span>
            <span className="text-teal-300">Graveyard</span>
          </div>
        </div>
      </div>

      {/* Right Selected Hex Tile Inspector & Airbase Sortie Arcade Command Dock */}
      <aside className="w-[440px] h-full bg-[#110d1f] border-l-2 border-[#d9a036] flex flex-col justify-between overflow-y-auto p-4 space-y-3.5">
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
                  activeHexCell.settlement.id !== activeSettlement.id &&
                  selectedDragon && (
                    <div className="pt-2 border-t border-[#3a2f59] space-y-1.5">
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
                          {activeHexCell.settlement.garrisonDragons.length} Waves)
                        </span>
                      {activeHexCell.settlement.ownerFactionId === 'PLAYER' ? (
                        <button
                          type="button"
                          disabled={
                            isFlightInProgress ||
                            inspectedDist > ferryRange ||
                            selectedDragon.hasFlownThisTurn
                          }
                          onClick={() =>
                            onFerryRebaseDragon(activeHexCell.settlement!, selectedDragon.id)
                          }
                          className="arcade-btn arcade-btn-cobalt px-3 py-1.5 text-[9px]"
                        >
                          2x Ferry Rebase
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={
                            isFlightInProgress ||
                            inspectedDist > returnRange ||
                            selectedDragon.hasFlownThisTurn
                          }
                          onClick={() =>
                            onLaunchManualSortieToSettlement(activeHexCell.settlement!)
                          }
                          className="arcade-btn arcade-btn-crimson px-3 py-1.5 text-[9px]"
                        >
                          Siege Gauntlet
                        </button>
                      )}
                      </div>
                    </div>
                  )}
              </div>
            );
          })()}

          {/* 2. Active Airbase Summary, 3-Tab Lair Launcher & Owned Lairs Switcher */}
          <div className="p-3.5 arcade-panel space-y-2.5">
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
              <div className="flex items-center gap-1.5 p-1.5 arcade-subpanel">
                <div className="w-8 h-7 bg-[#06050c] border border-[#3a2f59] overflow-hidden shrink-0">
                  <SandResourceSpriteStage
                    item={{ id: 'hud-silv', kind: 'METAL', metalId: 'MET-02', name: 'Silver', weight: 1, quantity: 1 }}
                    width={36}
                    height={28}
                    className="w-full h-full pixelated"
                  />
                </div>
                <div className="text-[11px] leading-tight">
                  <span className="text-[#afa48f] block text-[10px] uppercase">Silver</span>
                  <strong className="text-[#f8f1dc] font-mono">{activeSettlement.treasury.silverCoins}</strong>
                </div>
              </div>
              <div className="flex items-center gap-1.5 p-1.5 arcade-subpanel">
                <div className="w-8 h-7 bg-[#06050c] border border-[#3a2f59] overflow-hidden shrink-0">
                  <SandResourceSpriteStage
                    item={{ id: 'hud-gold', kind: 'METAL', metalId: 'MET-03', name: 'Gold', weight: 1, quantity: 1 }}
                    width={36}
                    height={28}
                    className="w-full h-full pixelated"
                  />
                </div>
                <div className="text-[11px] leading-tight">
                  <span className="text-[#afa48f] block text-[10px] uppercase">Gold</span>
                  <strong className="text-amber-300 font-mono">{activeSettlement.treasury.goldCoins}</strong>
                </div>
              </div>
              <div className="flex items-center gap-1.5 p-1.5 arcade-subpanel">
                <div className="w-8 h-7 bg-[#06050c] border border-[#3a2f59] overflow-hidden shrink-0">
                  <SandResourceSpriteStage
                    item={{ id: 'hud-sheep', kind: 'SHEEP', name: 'Sheep', weight: 3 }}
                    width={36}
                    height={28}
                    className="w-full h-full pixelated"
                  />
                </div>
                <div className="text-[11px] leading-tight">
                  <span className="text-[#afa48f] block text-[10px] uppercase">Sheep</span>
                  <strong className="text-emerald-300 font-mono">{activeSettlement.sheepCount}</strong>
                </div>
              </div>
            </div>

            {/* 3-Tab Lair Command Quick Launchers */}
            <div className="grid grid-cols-3 gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => onOpenLairDashboard('TAB_GARRISON_MONSTERS_FERRY')}
                className="arcade-btn arcade-btn-stone px-1.5 py-1.5 text-[8px] text-amber-200"
              >
                1. Slots
              </button>
              <button
                type="button"
                onClick={() => onOpenLairDashboard('TAB_BREEDING_GENETICS')}
                className="arcade-btn arcade-btn-emerald px-1.5 py-1.5 text-[8px]"
              >
                2. Breed
              </button>
              <button
                type="button"
                onClick={() => onOpenLairDashboard('TAB_DYNASTY_FORGE_INVENTORY')}
                className="arcade-btn arcade-btn-violet px-1.5 py-1.5 text-[8px]"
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
                    className={`px-2.5 py-1 text-xs font-mono font-bold border cursor-pointer ${
                      s.id === activeSettlement.id
                        ? 'bg-amber-400 text-[#140d04] border-amber-100'
                        : 'bg-[#1c1633] text-[#d4c8ae] border-[#4f4370] hover:border-amber-400'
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
              <h3 className="font-arcade text-[9px] text-amber-300 uppercase">
                GARRISON ROSTER (1–{activeSettlement.garrisonDragons.length})
              </h3>
              <span className="text-xs text-[#afa48f] font-mono font-bold">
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
                    className={`w-full text-left p-2 border-2 transition-colors cursor-pointer flex items-center gap-2.5 ${
                      isSelected
                        ? 'bg-[#251d42] border-amber-400 shadow-[inset_0_0_0_1px_#090612]'
                        : 'bg-[#0d0a1a] border-[#3d3359] hover:border-[#7868a3]'
                    }`}
                  >
                    <div className="w-20 h-12 border-2 border-[#3a2f59] bg-[#06050c] overflow-hidden shrink-0">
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
                        <span className="text-xs font-bold text-[#f8f1dc] truncate">
                          #{idx + 1} {dragon.name} (Lv.{dragon.level})
                        </span>
                        <span className="text-[11px] font-mono font-bold text-amber-300 shrink-0">
                          {rngHex}h / {rngHex * 2}h
                        </span>
                      </div>
                      <div className="text-[11px] text-[#afa48f] mt-0.5 flex items-center justify-between">
                        <span className="truncate">
                          {COLOR_CATALOG[dragon.color].name} {BODY_CATALOG[dragon.body].name} · HP{' '}
                          <span className="font-mono font-bold text-emerald-400">
                            {dragon.hp}/{dragon.maxHp}
                          </span>{' '}
                          ·{' '}
                          <span className="font-mono font-bold text-amber-200">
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
