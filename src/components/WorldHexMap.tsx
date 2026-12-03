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
  DRAGON_COLOR_PIXELFX,
  ENVIRONMENT_PIXELFX,
  LAIR_PIXELFX,
  POI_PIXELFX,
} from '../game/pixelfxMaps';
import {
  calculateCastleWeeklyTax,
  calculateHexDistance,
  calculateReturnHexRange,
  calculateStomachCapacity,
  calculateStomachCargoWeight,
} from '../game/rules';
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

interface WorldHexMapProps {
  world: WorldState;
  activeSettlement: LairOrCastle;
  selectedDragon: DragonEntity | null;
  selectedDragonLoadout: RiderLoadout | null;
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

function hexPolygonPoints(radius: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angleDeg = 60 * i - 30;
    const angleRad = (Math.PI / 180) * angleDeg;
    pts.push(`${(radius * Math.cos(angleRad)).toFixed(1)},${(radius * Math.sin(angleRad)).toFixed(1)}`);
  }
  return pts.join(' ');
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

  const CX = 510;
  const CY = 335;
  const HEX_R = 35;
  const outerHexPts = useMemo(() => hexPolygonPoints(HEX_R - 1.5), [HEX_R]);
  const innerHexPts = useMemo(() => hexPolygonPoints(HEX_R - 6), [HEX_R]);

  const originPixel = axialToPixel(
    activeSettlement.hexQ,
    activeSettlement.hexR,
    CX,
    CY,
    HEX_R
  );
  const inspectedPixel = activeHexCell
    ? axialToPixel(activeHexCell.q, activeHexCell.r, CX, CY, HEX_R)
    : originPixel;
  const inspectedDist = activeHexCell
    ? calculateHexDistance(
        activeSettlement.hexQ,
        activeSettlement.hexR,
        activeHexCell.q,
        activeHexCell.r
      )
    : 0;

  return (
    <div className="flex w-screen h-screen bg-slate-950 text-slate-100 overflow-hidden select-none">
      {/* Left Interactive Visual World Hex Grid Viewport */}
      <div className="relative flex-1 h-full overflow-hidden bg-slate-950">
        {/* Top Command Header Bar */}
        <div
          className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between gap-4 px-4 py-2.5 rounded-md border border-slate-800"
          style={{ backgroundColor: 'rgba(9, 11, 16, 0.94)' }}
        >
          <div className="flex items-center gap-4 min-w-0">
            <div className="whitespace-nowrap shrink-0">
              <span className="text-[11px] font-semibold tracking-widest text-amber-400 uppercase block">
                Day {world.day} · Week {world.week}
              </span>
              <span className="text-sm font-bold text-slate-100">
                {activeSettlement.name}
              </span>
            </div>

            {/* Plane Toggles (Mortal / Heaven / Hell) */}
            <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded shrink-0">
              <button
                type="button"
                onClick={() => onSelectPlane('Mortal')}
                className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                  world.activePlaneView === 'Mortal'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Mortal Hex World
              </button>
              <button
                type="button"
                onClick={() => onSelectPlane('Heaven')}
                className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                  world.activePlaneView === 'Heaven'
                    ? 'bg-amber-300 text-slate-950'
                    : 'text-amber-200/80 hover:text-amber-100'
                }`}
              >
                Heaven {heavenGateOpen ? '(Gate Active)' : ''}
              </button>
              <button
                type="button"
                onClick={() => onSelectPlane('Hell')}
                className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                  world.activePlaneView === 'Hell'
                    ? 'bg-rose-500 text-white'
                    : 'text-rose-300/80 hover:text-rose-200'
                }`}
              >
                Hell {hellGateOpen ? '(Gate Active)' : ''}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenLairDashboard('TAB_GARRISON_MONSTERS_FERRY')}
              className="px-3 py-1.5 text-xs font-bold text-amber-200 bg-slate-900 border border-amber-500/40 rounded hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              1. Slots, Monsters &amp; Ferry
            </button>
            <button
              type="button"
              onClick={() => onOpenLairDashboard('TAB_BREEDING_GENETICS')}
              className="px-3 py-1.5 text-xs font-bold text-emerald-200 bg-slate-900 border border-emerald-500/40 rounded hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              2. Dragon Breeding
            </button>
            <button
              type="button"
              onClick={() => onOpenLairDashboard('TAB_DYNASTY_FORGE_INVENTORY')}
              className="px-3 py-1.5 text-xs font-bold text-purple-200 bg-slate-900 border border-purple-500/40 rounded hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              3. Captives, Dynasty &amp; Forge
            </button>
            <button
              type="button"
              onClick={onOpenMatrixInspector}
              className="px-3 py-1.5 text-xs font-bold text-sky-200 bg-slate-900 border border-sky-500/40 rounded hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              4-Axis Matrix
            </button>
            <button
              type="button"
              onClick={onEndTurnDay}
              className="px-4 py-1.5 text-xs font-bold text-slate-950 uppercase bg-amber-400 rounded hover:bg-amber-300 cursor-pointer whitespace-nowrap"
            >
              End Day
            </button>
          </div>
        </div>

        {/* Cardinal Realm Quick-Focus & Zoom Controls (Top-Left Sub-Toolbar) */}
        <div
          className="absolute top-18 left-3 z-20 flex items-center gap-1.5 p-1.5 rounded-md border border-slate-800"
          style={{ backgroundColor: 'rgba(9, 11, 16, 0.9)' }}
        >
          <span className="px-2 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            Realm Camera:
          </span>
          <button
            type="button"
            onClick={() => {
              setPan({ x: 0, y: 0 });
              setZoom(1.0);
            }}
            className="px-2 py-1 text-xs font-semibold text-slate-200 bg-slate-900 border border-slate-700 rounded hover:bg-slate-800 cursor-pointer"
          >
            Mainland (0,0)
          </button>
          <button
            type="button"
            onClick={() => {
              setPan({ x: 0, y: 170 });
              setZoom(1.15);
            }}
            className="px-2 py-1 text-xs font-semibold text-sky-200 bg-slate-900 border border-slate-700 rounded hover:bg-slate-800 cursor-pointer"
          >
            North Realm
          </button>
          <button
            type="button"
            onClick={() => {
              setPan({ x: -240, y: 50 });
              setZoom(1.15);
            }}
            className="px-2 py-1 text-xs font-semibold text-amber-200 bg-slate-900 border border-slate-700 rounded hover:bg-slate-800 cursor-pointer"
          >
            East Realm
          </button>
          <button
            type="button"
            onClick={() => {
              setPan({ x: 20, y: -170 });
              setZoom(1.15);
            }}
            className="px-2 py-1 text-xs font-semibold text-emerald-200 bg-slate-900 border border-slate-700 rounded hover:bg-slate-800 cursor-pointer"
          >
            South Realm
          </button>
          <button
            type="button"
            onClick={() => {
              setPan({ x: 230, y: -30 });
              setZoom(1.15);
            }}
            className="px-2 py-1 text-xs font-semibold text-orange-200 bg-slate-900 border border-slate-700 rounded hover:bg-slate-800 cursor-pointer"
          >
            West Realm
          </button>
          <span className="text-slate-700 px-1">|</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
            className="px-2 py-1 text-xs font-mono text-slate-200 bg-slate-900 border border-slate-700 rounded hover:bg-slate-800 cursor-pointer"
            aria-label="Zoom In Hex Map"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
            className="px-2 py-1 text-xs font-mono text-slate-200 bg-slate-900 border border-slate-700 rounded hover:bg-slate-800 cursor-pointer"
            aria-label="Zoom Out Hex Map"
          >
            -
          </button>
          <button
            type="button"
            onClick={() => setShowFogOfWar((f) => !f)}
            className={`px-2.5 py-1 text-xs font-semibold rounded border cursor-pointer ${
              showFogOfWar
                ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                : 'bg-slate-900 border-slate-700 text-slate-300'
            }`}
          >
            {showFogOfWar ? 'Fog: ON' : 'Fog: OFF'}
          </button>
        </div>

        {/* Full-Bleed Rich Visual SVG Hex Grid */}
        <svg
          viewBox="0 0 1020 670"
          className="w-full h-full"
          aria-label="Strategic World Hex Map"
        >
          <g
            transform={`translate(${CX + pan.x}, ${CY + pan.y}) scale(${zoom}) translate(${-CX}, ${-CY})`}
          >
            {/* Cardinal Realm Geographic Banners on Map Canvas */}
            {world.activePlaneView === 'Mortal' && (
              <g pointerEvents="none" opacity="0.78">
                <text
                  x={CX}
                  y={42}
                  textAnchor="middle"
                  fill="#7dd3fc"
                  fontSize="12"
                  fontWeight="800"
                  letterSpacing="2"
                >
                  NORTH REALM · FROST-ASH WASTES (THICK LINNORM)
                </text>
                <text
                  x={CX}
                  y={648}
                  textAnchor="middle"
                  fill="#86efac"
                  fontSize="12"
                  fontWeight="800"
                  letterSpacing="2"
                >
                  SOUTH REALM · CORAL &amp; ACID ATOLLS (SEA DRAGON)
                </text>
                <text
                  x={865}
                  y={140}
                  textAnchor="middle"
                  fill="#fde047"
                  fontSize="11"
                  fontWeight="800"
                  letterSpacing="1.5"
                >
                  EAST REALM · CLOUD-SPIRE
                </text>
                <text
                  x={155}
                  y={525}
                  textAnchor="middle"
                  fill="#fdba74"
                  fontSize="11"
                  fontWeight="800"
                  letterSpacing="1.5"
                >
                  WEST REALM · SUN-PLUME MESAS
                </text>
              </g>
            )}

            {/* Layer 1: Individual Biome Hex Cells with Procedural Terrain Art */}
            {hexCells.map((cell) => {
              const { x, y } = axialToPixel(cell.q, cell.r, CX, CY, HEX_R);
              const distFromActive = calculateHexDistance(
                activeSettlement.hexQ,
                activeSettlement.hexR,
                cell.q,
                cell.r
              );
              const inReturnRange =
                activeSettlement.plane === world.activePlaneView &&
                Boolean(selectedDragon) &&
                distFromActive <= returnRange;
              const inFerryRange =
                activeSettlement.plane === world.activePlaneView &&
                Boolean(selectedDragon) &&
                distFromActive > returnRange &&
                distFromActive <= ferryRange;

              const isSelectedHex =
                selectedHexCoords.q === cell.q && selectedHexCoords.r === cell.r;
              const isHoveredHex =
                hoveredHexCoords?.q === cell.q && hoveredHexCoords?.r === cell.r;
              const isDimmedByFog = showFogOfWar && !cell.explored;

              const palette = BIOME_PALETTE[cell.environmentId];
              const outerFill = cell.isSeaChannel ? '#061527' : palette.fill;
              const innerFill = cell.isSeaChannel ? '#0a213b' : palette.innerFill;

              let strokeColor = cell.isSeaChannel ? '#1e3a5f' : palette.border;
              let strokeW = 1.2;

              if (isSelectedHex || isHoveredHex) {
                strokeColor = '#ffffff';
                strokeW = 2.6;
              } else if (inReturnRange) {
                strokeColor = '#facc15';
                strokeW = 1.9;
              } else if (inFerryRange) {
                strokeColor = '#38bdf8';
                strokeW = 1.5;
              }

              return (
                <g
                  key={`hex-${cell.q},${cell.r}`}
                  transform={`translate(${x}, ${y})`}
                  onClick={() => {
                    setSelectedHexCoords({ q: cell.q, r: cell.r });
                    if (cell.settlement && cell.settlement.ownerFactionId === 'PLAYER') {
                      onSelectSettlement(cell.settlement.id);
                    }
                  }}
                  onMouseEnter={() => setHoveredHexCoords({ q: cell.q, r: cell.r })}
                  onMouseLeave={() => setHoveredHexCoords(null)}
                  className="cursor-pointer"
                  opacity={isDimmedByFog ? 0.35 : 1}
                >
                  {/* Outer Hex Polygon */}
                  <polygon
                    points={outerHexPts}
                    fill={outerFill}
                    stroke={strokeColor}
                    strokeWidth={strokeW}
                  />
                  {/* Inner Hex Relief Surface */}
                  <polygon
                    points={innerHexPts}
                    fill={innerFill}
                    stroke={inReturnRange ? 'rgba(250, 204, 21, 0.22)' : 'none'}
                    strokeWidth="1"
                  />

                  {/* Biome Micro-Terrain Illustration (when no major icon covers center) */}
                  {!cell.settlement && !cell.poi && (
                    <g pointerEvents="none" opacity="0.72">
                      {cell.isSeaChannel ? (
                        <>
                          <path
                            d="M-10,-2 Q-5,-6 0,-2 T10,-2"
                            fill="none"
                            stroke="#38bdf8"
                            strokeWidth="1.3"
                          />
                          <path
                            d="M-7,5 Q-2,1 3,5 T11,5"
                            fill="none"
                            stroke="#0284c7"
                            strokeWidth="1.2"
                          />
                        </>
                      ) : cell.environmentId === 'ENV-01' ? (
                        /* Volcanic Caldera Cone & Lava Glow */
                        <>
                          <polygon points="-9,8 -2,-6 5,8" fill="#572016" />
                          <polygon points="-3,-5 0,-5 2,-1 -4,-1" fill="#f97316" />
                        </>
                      ) : cell.environmentId === 'ENV-02' ? (
                        /* Alpine Glacier Twin Peaks */
                        <>
                          <polygon points="-11,8 -4,-7 3,8" fill="#38bdf8" opacity="0.45" />
                          <polygon points="-2,8 5,-5 11,8" fill="#bae6fd" opacity="0.55" />
                        </>
                      ) : cell.environmentId === 'ENV-03' ? (
                        /* Storm Peaks Spire & Crag */
                        <>
                          <polygon points="-8,8 0,-8 8,8" fill="#4c1d95" />
                          <polyline
                            points="-1,-9 2,-3 -2,-2 1,4"
                            fill="none"
                            stroke="#facc15"
                            strokeWidth="1.2"
                          />
                        </>
                      ) : cell.environmentId === 'ENV-04' ? (
                        /* Acid Canopy Boughs & Pool */
                        <>
                          <ellipse cx="0" cy="5" rx="9" ry="3.5" fill="#84cc16" opacity="0.45" />
                          <circle cx="-4" cy="-2" r="5" fill="#15803d" />
                          <circle cx="4" cy="-1" r="4.5" fill="#166534" />
                        </>
                      ) : cell.environmentId === 'ENV-06' ? (
                        /* Dragon Graveyard Rib Arches */
                        <>
                          <path
                            d="M-8,6 Q-8,-5 0,-5 Q8,-5 8,6"
                            fill="none"
                            stroke="#d6d3d1"
                            strokeWidth="1.6"
                          />
                          <path
                            d="M-4,7 Q-4,-1 0,-1 Q4,-1 4,7"
                            fill="none"
                            stroke="#5eead4"
                            strokeWidth="1.2"
                          />
                        </>
                      ) : (
                        /* Pastoral Heartland Meadow Tuft */
                        <>
                          <path
                            d="M-8,5 Q0,-2 8,5"
                            fill="none"
                            stroke="#4ade80"
                            strokeWidth="1.4"
                          />
                          <circle cx="0" cy="-2" r="2" fill="#86efac" />
                        </>
                      )}
                    </g>
                  )}

                  {/* Axial Coordinate Sub-Label */}
                  <text
                    y={23}
                    textAnchor="middle"
                    fill={inReturnRange ? '#fde047' : '#64748b'}
                    fontSize="7.5"
                    fontFamily="JetBrains Mono, monospace"
                    pointerEvents="none"
                  >
                    {cell.q},{cell.r}
                  </text>
                </g>
              );
            })}

            {/* Layer 2: Return Flight Sortie Ring (Solid Amber) & 2x Ferry Rebase Ring (Dashed Cyan) */}
            {selectedDragon && activeSettlement.plane === world.activePlaneView && (() => {
              const rPx = returnRange * HEX_R * 1.54;
              const ferryPx = ferryRange * HEX_R * 1.54;
              return (
                <g pointerEvents="none">
                  <circle
                    cx={originPixel.x}
                    cy={originPixel.y}
                    r={rPx}
                    fill="rgba(250, 204, 21, 0.035)"
                    stroke="#facc15"
                    strokeWidth="2.2"
                  />
                  <circle
                    cx={originPixel.x}
                    cy={originPixel.y}
                    r={ferryPx}
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth="1.8"
                    strokeDasharray="7 6"
                  />
                </g>
              );
            })()}

            {/* Layer 3: Interactive Sortie Flight Path Line from Active Settlement to Hovered/Selected Hex */}
            {activeHexCell &&
              (activeHexCell.q !== activeSettlement.hexQ ||
                activeHexCell.r !== activeSettlement.hexR) && (
                <g pointerEvents="none">
                  <line
                    x1={originPixel.x}
                    y1={originPixel.y}
                    x2={inspectedPixel.x}
                    y2={inspectedPixel.y}
                    stroke={
                      inspectedDist <= returnRange
                        ? '#facc15'
                        : inspectedDist <= ferryRange
                        ? '#38bdf8'
                        : '#ef4444'
                    }
                    strokeWidth="2.5"
                    strokeDasharray="5 4"
                  />
                  <g
                    transform={`translate(${(originPixel.x + inspectedPixel.x) / 2}, ${
                      (originPixel.y + inspectedPixel.y) / 2 - 10
                    })`}
                  >
                    <rect
                      x={-28}
                      y={-10}
                      width={56}
                      height={18}
                      rx={4}
                      fill="#090b10"
                      stroke={inspectedDist <= returnRange ? '#facc15' : '#38bdf8'}
                      strokeWidth="1.2"
                    />
                    <text
                      y={2}
                      textAnchor="middle"
                      fill="#f8fafc"
                      fontSize="9.5"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {inspectedDist} HEX
                    </text>
                  </g>
                </g>
              )}

            {/* Layer 4: Points of Interest (POIs) with Custom Emblem Badges & Crown-Recovery Beacons */}
            {visiblePois.map((poi) => {
              const { x, y } = axialToPixel(poi.hexQ, poi.hexR, CX, CY, HEX_R);
              const hasStolenCrown = Boolean(poi.stolenCrownId);
              const gateOpen = poi.planarGateOpenTurns > 0;
              const shortName = poi.name.split(' (')[0];

              return (
                <g
                  key={poi.id}
                  transform={`translate(${x}, ${y})`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedHexCoords({ q: poi.hexQ, r: poi.hexR });
                  }}
                  onDoubleClick={() => onLaunchManualSortieToPoi(poi)}
                  className="cursor-pointer"
                >
                  {hasStolenCrown && (
                    <circle
                      r={23}
                      fill="none"
                      stroke="#facc15"
                      strokeWidth="2"
                      strokeDasharray="4 3"
                    />
                  )}
                  {gateOpen && (
                    <circle
                      r={22}
                      fill="rgba(168, 85, 247, 0.25)"
                      stroke="#c084fc"
                      strokeWidth="2"
                    />
                  )}

                  <circle
                    r={13}
                    fill={
                      hasStolenCrown
                        ? '#713f12'
                        : poi.archetypeId === 'POI-04'
                        ? '#422006'
                        : poi.archetypeId === 'POI-05'
                        ? '#3b0764'
                        : '#0f172a'
                    }
                    stroke={
                      hasStolenCrown
                        ? '#facc15'
                        : poi.archetypeId === 'POI-04'
                        ? '#fde047'
                        : poi.archetypeId === 'POI-05'
                        ? '#c084fc'
                        : '#94a3b8'
                    }
                    strokeWidth="2"
                  />

                  {/* Symbolic POI Icon */}
                  {hasStolenCrown ? (
                    <polygon points="-7,4 -5,-5 0,-1 5,-5 7,4" fill="#facc15" />
                  ) : poi.archetypeId === 'POI-01' ? (
                    /* Pastoral Village Roof */
                    <polygon points="-7,3 0,-6 7,3" fill="#4ade80" />
                  ) : poi.archetypeId === 'POI-02' ? (
                    /* Elemental Gem Diamond */
                    <polygon points="0,-7 6,0 0,7 -6,0" fill="#f97316" />
                  ) : poi.archetypeId === 'POI-04' ? (
                    /* Holy Shrine Cross */
                    <path d="M-2,-7 H2 V-2 H7 V2 H2 V7 H-2 V2 H-7 V-2 H-2 Z" fill="#fef08a" />
                  ) : poi.archetypeId === 'POI-05' ? (
                    /* Unholy Rift Crescent/Altar */
                    <polygon points="-6,-5 6,-5 3,6 -3,6" fill="#c084fc" />
                  ) : (
                    /* Wild Roost / Graveyard */
                    <circle r="5" fill="#38bdf8" />
                  )}

                  {/* Label Plaque positioned at y = -22 to guarantee zero vertical overlap with neighbor hexes */}
                  <g transform="translate(0, -22)" pointerEvents="none">
                    <rect
                      x={-45}
                      y={-7.5}
                      width={90}
                      height={13}
                      rx={3}
                      fill="rgba(9, 11, 16, 0.9)"
                      stroke="rgba(148, 163, 184, 0.45)"
                      strokeWidth="0.7"
                    />
                    <text
                      y={2}
                      textAnchor="middle"
                      fill={hasStolenCrown ? '#fde047' : '#e2e8f0'}
                      fontSize="8"
                      fontWeight="700"
                    >
                      {shortName.length > 18 ? `${shortName.slice(0, 16)}..` : shortName}
                    </text>
                  </g>
                </g>
              );
            })}

            {/* Layer 5: Lairs, Mid-Sea Mini-Lairs & Crown-Linked Castles */}
            {visibleSettlements.map((settlement) => {
              const { x, y } = axialToPixel(
                settlement.hexQ,
                settlement.hexR,
                CX,
                CY,
                HEX_R
              );
              const isSelected = settlement.id === activeSettlement.id;
              const fac = FACTION_TEMPLATES[settlement.ownerFactionId];
              const spec = LAIR_ARCHETYPE_CATALOG[settlement.archetypeId];
              const hasCrownSecured =
                spec.isCastle && calculateCastleWeeklyTax(settlement, world.crowns) > 0;

              return (
                <g
                  key={settlement.id}
                  transform={`translate(${x}, ${y})`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedHexCoords({ q: settlement.hexQ, r: settlement.hexR });
                    if (settlement.ownerFactionId === 'PLAYER') {
                      onSelectSettlement(settlement.id);
                    }
                  }}
                  className="cursor-pointer"
                >
                  {/* Active Airbase Pulse Halo */}
                  {isSelected && (
                    <circle
                      r={24}
                      fill="none"
                      stroke="#facc15"
                      strokeWidth="2.2"
                      strokeDasharray="5 3"
                    />
                  )}

                  {spec.isCastle ? (
                    /* Fortified Battlement Castle Silhouette */
                    <g>
                      <rect
                        x={-16}
                        y={-14}
                        width={32}
                        height={28}
                        rx={3}
                        fill="#090b10"
                        stroke={isSelected ? '#ffffff' : fac.bannerHex}
                        strokeWidth={isSelected ? 2.8 : 2.2}
                      />
                      {/* Battlement Crests */}
                      <rect x={-14} y={-18} width={6} height={5} fill={fac.bannerHex} />
                      <rect x={-3} y={-18} width={6} height={5} fill={fac.bannerHex} />
                      <rect x={8} y={-18} width={6} height={5} fill={fac.bannerHex} />
                      {/* Two-Key Crown Emblem above Castle */}
                      <polygon
                        points="-7,-2 -4,-9 0,-4 4,-9 7,-2"
                        fill={hasCrownSecured ? '#facc15' : '#64748b'}
                      />
                    </g>
                  ) : (
                    /* Natural Breeding Lair / Mid-Sea Mini-Lair Silhouette */
                    <g>
                      <circle
                        r={settlement.archetypeId === 'LAIR-M01' ? 13 : 16}
                        fill="#090b10"
                        stroke={isSelected ? '#ffffff' : fac.bannerHex}
                        strokeWidth={isSelected ? 2.8 : 2.2}
                      />
                      <polygon
                        points="-8,6 0,-8 8,6"
                        fill={fac.bannerHex}
                        opacity="0.85"
                      />
                    </g>
                  )}

                  {/* Garrison Dragon Wave Count Pips (Slots 1-4) */}
                  <g transform="translate(0, 9)">
                    {Array.from({ length: spec.maxDragons }).map((_, idx) => {
                      const occupied = idx < settlement.garrisonDragons.length;
                      const offset = (idx - (spec.maxDragons - 1) / 2) * 6;
                      return (
                        <circle
                          key={idx}
                          cx={offset}
                          cy={0}
                          r={2.2}
                          fill={occupied ? '#4ade80' : '#334155'}
                        />
                      );
                    })}
                  </g>

                  {/* Settlement Name Banner */}
                  <g transform="translate(0, -24)" pointerEvents="none">
                    <rect
                      x={-58}
                      y={-9}
                      width={116}
                      height={15}
                      rx={3}
                      fill="rgba(9, 11, 16, 0.9)"
                      stroke={fac.bannerHex}
                      strokeWidth="0.8"
                    />
                    <text
                      y={2}
                      textAnchor="middle"
                      fill="#f8fafc"
                      fontSize="9"
                      fontWeight="700"
                    >
                      {settlement.name.length > 22
                        ? `${settlement.name.slice(0, 20)}..`
                        : settlement.name}
                    </text>
                  </g>
                </g>
              );
            })}
          </g>
        </svg>

        {/* Bottom Map Legend & Biome Key Strip */}
        <div
          className="absolute bottom-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-4 px-4 py-2 text-xs rounded border border-slate-800"
          style={{ backgroundColor: 'rgba(9, 11, 16, 0.92)' }}
        >
          <div className="flex items-center gap-4">
            <span className="text-amber-300 font-semibold">
              Solid Amber Ring: Return Flight Sortie ({returnRange} Hexes)
            </span>
            <span className="text-slate-600">·</span>
            <span className="text-sky-300 font-semibold">
              Dashed Cyan Ring: 2x One-Way Ferry Rebase ({ferryRange} Hexes)
            </span>
          </div>

          <div className="flex items-center gap-3 text-[11px] text-slate-300">
            <span>Biomes:</span>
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

      {/* Right Selected Hex Tile Inspector & Airbase Sortie Command Dock */}
      <aside className="w-[440px] h-full bg-slate-900 border-l border-slate-800 flex flex-col justify-between overflow-y-auto p-5 space-y-4">
        <div className="space-y-4">
          {/* 1. Live Inspected Hex Tile Card with Live PixelFX Biome/POI Visualizer */}
          {activeHexCell && (() => {
            const hexFxId = activeHexCell.poi
              ? activeHexCell.poi.stolenCrownId
                ? 'pickups/power-star'
                : POI_PIXELFX[activeHexCell.poi.archetypeId]
              : activeHexCell.settlement
              ? LAIR_PIXELFX[activeHexCell.settlement.archetypeId]
              : activeHexCell.isSeaChannel
              ? 'water/whirlpool'
              : ENVIRONMENT_PIXELFX[activeHexCell.environmentId].weatherFxId;

            return (
              <div className="p-3.5 bg-slate-950 border border-amber-500/40 rounded-md space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold tracking-wider text-amber-400 uppercase">
                    Inspected Hex Tile ({activeHexCell.q}, {activeHexCell.r})
                  </span>
                  <span className="text-xs font-mono text-slate-300">
                    Distance: {inspectedDist} Hexes
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base font-bold text-slate-100 font-display truncate">
                      {activeHexCell.settlement
                        ? activeHexCell.settlement.name
                        : activeHexCell.poi
                        ? activeHexCell.poi.name
                        : activeHexCell.isSeaChannel
                        ? 'Open Sea Channel'
                        : BIOME_PALETTE[activeHexCell.environmentId].label}
                    </h2>
                    <p className="text-xs text-slate-400">
                      Realm: <strong className="text-slate-200">{activeHexCell.realm}</strong> ·{' '}
                      {ENVIRONMENT_CATALOG[activeHexCell.environmentId].hazardName}
                    </p>
                    <span className="inline-block mt-1 px-2 py-0.5 text-[10px] font-mono text-amber-300 bg-slate-900 border border-amber-500/30 rounded">
                      PixelFX: {hexFxId}
                    </span>
                  </div>

                  {/* Live PixelFX Biome/POI Miniature Stage */}
                  <div className="w-28 h-16 rounded border border-slate-800 bg-slate-900/90 overflow-hidden shrink-0">
                    <PixelFxStage
                      effectId={hexFxId}
                      pixelWidth={140}
                      pixelHeight={88}
                      className="w-full h-full pixelated"
                    />
                  </div>
                </div>

              {/* Direct Contextual Actions on the Selected Hex */}
              {activeHexCell.poi && selectedDragon && (
                <div className="pt-2 border-t border-slate-800 space-y-2">
                  <div className="text-xs text-slate-300">
                    Guardians: {activeHexCell.poi.guardianDragons.length} Dragons ·{' '}
                    {activeHexCell.poi.guardianMonsters.length} Wingmen ·{' '}
                    {activeHexCell.poi.lootCargo.length} Loot Pickups
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={
                        (activeHexCell.poi.plane === activeSettlement.plane &&
                          inspectedDist > returnRange) ||
                        selectedDragon.hasFlownThisTurn
                      }
                      onClick={() => onLaunchManualSortieToPoi(activeHexCell.poi!)}
                      className="px-3.5 py-1.5 text-xs font-bold text-slate-950 bg-amber-400 rounded hover:bg-amber-300 disabled:opacity-40 cursor-pointer"
                    >
                      Launch Manual Joust Sortie
                    </button>
                    {selectedDragon.bondedRoyalId && (
                      <button
                        type="button"
                        disabled={
                          (activeHexCell.poi.plane === activeSettlement.plane &&
                            inspectedDist > returnRange) ||
                          selectedDragon.hasFlownThisTurn
                        }
                        onClick={() =>
                          onLaunchAutoSortieToPoi(activeHexCell.poi!, selectedDragon.id)
                        }
                        className="px-3 py-1.5 text-xs font-semibold text-sky-200 bg-slate-800 border border-sky-500/40 rounded hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                      >
                        Dynasty Auto-Battle
                      </button>
                    )}
                  </div>
                </div>
              )}

              {activeHexCell.settlement &&
                activeHexCell.settlement.id !== activeSettlement.id &&
                selectedDragon && (
                  <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
                    <span className="text-xs text-slate-300">
                      Owner: {FACTION_TEMPLATES[activeHexCell.settlement.ownerFactionId].name} (
                      {activeHexCell.settlement.garrisonDragons.length} Waves)
                    </span>
                    {activeHexCell.settlement.ownerFactionId === 'PLAYER' ? (
                      <button
                        type="button"
                        disabled={inspectedDist > ferryRange || selectedDragon.hasFlownThisTurn}
                        onClick={() =>
                          onFerryRebaseDragon(activeHexCell.settlement!, selectedDragon.id)
                        }
                        className="px-3 py-1.5 text-xs font-semibold text-sky-200 bg-slate-800 border border-sky-500/40 rounded hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                      >
                        2x Ferry Rebase Here
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={inspectedDist > returnRange || selectedDragon.hasFlownThisTurn}
                        onClick={() =>
                          onLaunchManualSortieToSettlement(activeHexCell.settlement!)
                        }
                        className="px-3.5 py-1.5 text-xs font-bold text-slate-950 bg-rose-400 rounded hover:bg-rose-300 disabled:opacity-40 cursor-pointer"
                      >
                        Launch Siege Gauntlet
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* 2. Active Airbase Summary, 3-Tab Lair Launcher & Owned Lairs Switcher */}
          <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-md space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                Active Staging Airbase
              </span>
              <span className="text-xs font-mono text-amber-300">
                Hex ({activeSettlement.hexQ}, {activeSettlement.hexR})
              </span>
            </div>

            {/* Live Sand + PixelFX Treasury Strip */}
            <div className="grid grid-cols-3 gap-1.5">
              <div className="flex items-center gap-1.5 p-1.5 bg-slate-900/90 border border-slate-800 rounded">
                <div className="w-8 h-7 rounded bg-slate-950 overflow-hidden shrink-0">
                  <SandResourceSpriteStage
                    item={{ id: 'hud-silv', kind: 'METAL', metalId: 'MET-02', name: 'Silver', weight: 1, quantity: 1 }}
                    width={36}
                    height={28}
                    className="w-full h-full pixelated"
                  />
                </div>
                <div className="text-[11px] leading-tight">
                  <span className="text-slate-400 block">Silver</span>
                  <strong className="text-slate-100 font-mono">{activeSettlement.treasury.silverCoins}</strong>
                </div>
              </div>
              <div className="flex items-center gap-1.5 p-1.5 bg-slate-900/90 border border-slate-800 rounded">
                <div className="w-8 h-7 rounded bg-slate-950 overflow-hidden shrink-0">
                  <SandResourceSpriteStage
                    item={{ id: 'hud-gold', kind: 'METAL', metalId: 'MET-03', name: 'Gold', weight: 1, quantity: 1 }}
                    width={36}
                    height={28}
                    className="w-full h-full pixelated"
                  />
                </div>
                <div className="text-[11px] leading-tight">
                  <span className="text-slate-400 block">Gold</span>
                  <strong className="text-amber-300 font-mono">{activeSettlement.treasury.goldCoins}</strong>
                </div>
              </div>
              <div className="flex items-center gap-1.5 p-1.5 bg-slate-900/90 border border-slate-800 rounded">
                <div className="w-8 h-7 rounded bg-slate-950 overflow-hidden shrink-0">
                  <SandResourceSpriteStage
                    item={{ id: 'hud-sheep', kind: 'SHEEP', name: 'Sheep', weight: 3 }}
                    width={36}
                    height={28}
                    className="w-full h-full pixelated"
                  />
                </div>
                <div className="text-[11px] leading-tight">
                  <span className="text-slate-400 block">Sheep</span>
                  <strong className="text-emerald-300 font-mono">{activeSettlement.sheepCount}</strong>
                </div>
              </div>
            </div>

            {/* 3-Tab Lair Command Quick Launchers */}
            <div className="grid grid-cols-3 gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => onOpenLairDashboard('TAB_GARRISON_MONSTERS_FERRY')}
                className="px-2 py-1.5 text-[11px] font-bold text-amber-200 bg-slate-900 border border-amber-500/40 rounded hover:bg-slate-800 cursor-pointer text-center"
              >
                1. Slots &amp; Ferry
              </button>
              <button
                type="button"
                onClick={() => onOpenLairDashboard('TAB_BREEDING_GENETICS')}
                className="px-2 py-1.5 text-[11px] font-bold text-emerald-200 bg-slate-900 border border-emerald-500/40 rounded hover:bg-slate-800 cursor-pointer text-center"
              >
                2. Breeding
              </button>
              <button
                type="button"
                onClick={() => onOpenLairDashboard('TAB_DYNASTY_FORGE_INVENTORY')}
                className="px-2 py-1.5 text-[11px] font-bold text-purple-200 bg-slate-900 border border-purple-500/40 rounded hover:bg-slate-800 cursor-pointer text-center"
              >
                3. Court &amp; Forge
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
                    className={`px-2.5 py-1 text-xs font-semibold rounded cursor-pointer ${
                      s.id === activeSettlement.id
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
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
              <h3 className="text-xs font-bold tracking-wider text-slate-300 uppercase">
                Garrison Dragons (Waves 1–{activeSettlement.garrisonDragons.length})
              </h3>
              <span className="text-xs text-slate-400 font-mono">
                Cap {activeSettlement.garrisonDragons.length}/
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
                    className={`w-full text-left p-2 rounded-md border transition-colors cursor-pointer flex items-center gap-2.5 ${
                      isSelected
                        ? 'bg-slate-800/90 border-amber-400'
                        : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="w-20 h-12 rounded border border-slate-800 bg-slate-950 overflow-hidden shrink-0">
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
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-100 truncate">
                          Slot {idx + 1}: {dragon.name} (Lv.{dragon.level})
                        </span>
                        <span className="text-xs font-mono text-amber-300 shrink-0">
                          {rngHex}h / {rngHex * 2}h Ferry
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 flex items-center justify-between">
                        <span className="truncate">
                          {COLOR_CATALOG[dragon.color].name} {BODY_CATALOG[dragon.body].name} · HP{' '}
                          <span className="font-mono text-emerald-400">
                            {dragon.hp}/{dragon.maxHp}
                          </span>{' '}
                          ·{' '}
                          <span className="font-mono text-amber-200">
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
              <h3 className="text-xs font-bold tracking-wider text-amber-400 uppercase">
                Sortie Targets &amp; Planar Rituals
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
                      className="p-2.5 bg-slate-950 border border-slate-800 rounded-md space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-100">{poi.name}</span>
                        <span className="text-xs font-mono text-slate-400">{dist} Hexes</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={
                            !inRange ||
                            selectedDragon.hasFlownThisTurn ||
                            playerFaction.knight.woundedTurns > 0
                          }
                          onClick={() => onLaunchManualSortieToPoi(poi)}
                          className="px-2.5 py-1 text-xs font-bold text-slate-950 bg-amber-400 rounded hover:bg-amber-300 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                        >
                          Manual Joust Sortie
                        </button>

                        {selectedDragon.bondedRoyalId && (
                          <button
                            type="button"
                            disabled={!inRange || selectedDragon.hasFlownThisTurn}
                            onClick={() => onLaunchAutoSortieToPoi(poi, selectedDragon.id)}
                            className="px-2.5 py-1 text-xs font-semibold text-sky-200 bg-slate-800 border border-sky-500/40 rounded hover:bg-slate-700 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                          >
                            Dynasty Auto-Battle
                          </button>
                        )}

                        {poi.archetypeId === 'POI-04' && (
                          <>
                            <button
                              type="button"
                              disabled={activeSettlement.cryptRemains.length === 0}
                              onClick={() => onPerformPlanarRitualAtPoi(poi, 'CONSECRATE')}
                              className="px-2 py-1 text-[11px] font-semibold text-amber-200 bg-slate-900 border border-amber-400/40 rounded hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                            >
                              Consecrate Bone
                            </button>
                            <button
                              type="button"
                              onClick={() => onPerformPlanarRitualAtPoi(poi, 'OPEN_GATE')}
                              className="px-2 py-1 text-[11px] font-semibold text-amber-300 bg-slate-900 border border-amber-400/50 rounded hover:bg-slate-800 cursor-pointer"
                            >
                              Open Heaven Gate
                            </button>
                          </>
                        )}

                        {poi.archetypeId === 'POI-05' && (
                          <>
                            <button
                              type="button"
                              disabled={activeSettlement.cryptRemains.length === 0}
                              onClick={() => onPerformPlanarRitualAtPoi(poi, 'DESECRATE')}
                              className="px-2 py-1 text-[11px] font-semibold text-purple-200 bg-slate-900 border border-purple-400/40 rounded hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                            >
                              Desecrate Bone
                            </button>
                            <button
                              type="button"
                              onClick={() => onPerformPlanarRitualAtPoi(poi, 'OPEN_GATE')}
                              className="px-2 py-1 text-[11px] font-semibold text-rose-300 bg-slate-900 border border-rose-500/50 rounded hover:bg-slate-800 cursor-pointer"
                            >
                              Open Hellgate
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
        <div className="p-3 bg-slate-950 border border-slate-800 rounded-md space-y-1">
          <div className="text-xs font-bold tracking-wider text-amber-400 uppercase">
            Campaign Chronicle
          </div>
          <div className="space-y-1 max-h-20 overflow-y-auto text-xs text-slate-300">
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
