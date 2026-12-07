/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon Joust — Live 60fps PixelFX World Hex Terrain Canvas & Flying Dragon Map Renderer
 *
 * Renders:
 * - Every biome hex tile as an animated PixelFX pixel-art terrain sprite (4 spatial variants
 *   per biome + Open Sea Channel, crisp nearest-neighbor scaling)
 * - Handcrafted pixel-art Castles, Lairs, Villages, Gem Mines, Roosts, Holy Shrines & Rifts
 * - Return Flight (Amber) & 2x Ferry Rebase (Cyan) range projections + curved sortie paths
 * - Live modular Dragon & Rider sprites flying across the map on Outbound Joust Sorties,
 *   Return Flights home, Dynasty Auto-Battle round trips, and 2x Ferry Rebases!
 */

import React, { useEffect, useRef } from 'react';
import {
  clearFrame,
  composite,
  createFrame,
  createFx,
  PixelFxInstance,
} from 'pixelfx';
import {
  BODY_CATALOG,
  FACTION_TEMPLATES,
  LAIR_ARCHETYPE_CATALOG,
} from '../game/catalogs';
import {
  ALL_HEX_TERRAIN_KEYS,
  getHexTerrainPixelFxId,
  getHexTerrainVariant,
  HEX_TILE_TEX_H,
  HEX_TILE_TEX_W,
  HEX_TILE_VARIANTS,
  HexTerrainKey,
} from '../game/hexTilePixelFx';
import {
  ALL_POI_ARCHETYPES,
  getPoiSpritePixelFxId,
  POI_SPRITE_TEX_H,
  POI_SPRITE_TEX_W,
} from '../game/poiSpritePixelFx';
import {
  getLairSpritePixelFxId,
  LAIR_SPRITE_TEX_H,
  LAIR_SPRITE_TEX_W,
} from '../game/lairSpritePixelFx';
import { DRAGON_COLOR_PIXELFX, getPixelFxModule } from '../game/pixelfxMaps';
import {
  advanceSerpentineHistory,
  createSerpentineHistory,
  drawModularDragonAndRider,
  SerpentinePathHistory,
} from '../game/renderSprites';
import { calculateCastleWeeklyTax, calculateHexDistance } from '../game/rules';
import {
  CrownArtifact,
  DragonEntity,
  FactionId,
  FactionState,
  LairOrCastle,
  MapPoi,
  NpcTurnAction,
  PlaneId,
  RiderLoadout,
} from '../game/types';
import {
  ActiveWorldMapFlight,
  createActiveWorldFlight,
  getStationedFirstSlotDragonsForMap,
  stepActiveWorldFlight,
  WorldMapFlightDescriptor,
} from '../game/worldMapFlight';
import type { HexTileCell } from './WorldHexMap';

export const MAP_VIRTUAL_W = 1020;
export const MAP_VIRTUAL_H = 670;
export const MAP_CX = 510;
export const MAP_CY = 335;
export const MAP_HEX_R = 35;

export function axialToMapPixel(
  q: number,
  r: number,
  centerX = MAP_CX,
  centerY = MAP_CY,
  hexRadius = MAP_HEX_R
): { x: number; y: number } {
  const x = centerX + hexRadius * (Math.sqrt(3) * q + (Math.sqrt(3) / 2) * r);
  const y = centerY + hexRadius * ((3 / 2) * r);
  return { x, y };
}

interface FlightSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface TileFxEntry {
  key: HexTerrainKey;
  variant: number;
  fx: PixelFxInstance;
  frame: ReturnType<typeof createFrame>;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  imgData: ImageData;
}

interface PoiFxEntry {
  cacheKey: string;
  fx: PixelFxInstance;
  frame: ReturnType<typeof createFrame>;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  imgData: ImageData;
}

function getPoiAtlasCacheKey(poi: MapPoi): string {
  if (poi.archetypeId === 'POI-09') {
    return `POI-09:${poi.nestEgg?.rarity ?? 'Common'}`;
  }
  return poi.archetypeId;
}

function getLairAtlasCacheKey(
  settlement: LairOrCastle,
  bannerHex: string,
  hasCrown: boolean
): string {
  return `${settlement.archetypeId}:${bannerHex}:${hasCrown ? 1 : 0}`;
}

export interface WorldHexCanvasProps {
  plane: PlaneId;
  hexCells: HexTileCell[];
  visiblePois: MapPoi[];
  visibleSettlements: LairOrCastle[];
  factions?: Record<FactionId, FactionState>;
  crowns: CrownArtifact[];
  activeSettlement: LairOrCastle;
  selectedDragon: DragonEntity | null;
  selectedDragonLoadout: RiderLoadout | null;
  returnRange: number;
  ferryRange: number;
  selectedHexCoords: { q: number; r: number };
  hoveredHexCoords: { q: number; r: number } | null;
  activeHexCell: HexTileCell | undefined;
  zoom: number;
  pan: { x: number; y: number };
  showFogOfWar: boolean;
  proceduralRadius?: number;
  lastNpcActions?: NpcTurnAction[];
  activeFlight: WorldMapFlightDescriptor | null;
  activeFlights?: WorldMapFlightDescriptor[];
  onSelectHex: (cell: HexTileCell) => void;
  onHoverHex: (coords: { q: number; r: number } | null) => void;
  onDoubleClickPoi: (poi: MapPoi) => void;
  onPanChange: (nextPan: { x: number; y: number }) => void;
  onZoomChange: (nextZoom: number) => void;
  onFlightMidpoint?: (flightId: string) => void;
  onFlightComplete?: (flightId: string) => void;
}

/**
 * Draws a crisp pointy-top hex outline path on a 2D canvas.
 */
function tracePointyHexPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number
) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const rad = ((60 * i - 30) * Math.PI) / 180;
    const vx = cx + radius * Math.cos(rad);
    const vy = cy + radius * Math.sin(rad);
    if (i === 0) ctx.moveTo(vx, vy);
    else ctx.lineTo(vx, vy);
  }
  ctx.closePath();
}

/**
 * Draws a fluttering heraldic swallowtail team conquest pennant on a forged lance pole
 * planted next to a conquered Lair or Castle so player & NPC team ownership stands out across the map.
 */
function drawTeamConquestPennant(
  ctx: CanvasRenderingContext2D,
  baseX: number,
  baseY: number,
  bannerHex: string,
  ownerId: FactionId,
  animTime: number,
  isCastle: boolean
) {
  const poleH = isCastle ? 32 : 28;
  const topY = baseY - poleH;
  const flutter = Math.sin(animTime * 5.2 + baseX * 0.17) * 1.8;
  const flagW = isCastle ? 19 : 16;
  const flagH = isCastle ? 11 : 10;

  ctx.save();

  // Lance pole shadow & iron/brass mast
  ctx.fillStyle = '#070605';
  ctx.fillRect(baseX - 1, topY - 2, 4, poleH + 3);
  ctx.fillStyle = ownerId === 'NEUTRAL' ? '#8C6216' : '#D49B2A';
  ctx.fillRect(baseX, topY - 1, 2, poleH + 1);
  // Spear finial tip
  ctx.fillStyle = '#FCE49C';
  ctx.fillRect(baseX - 1, topY - 3, 4, 2);

  // Fluttering swallowtail pennant body
  ctx.beginPath();
  ctx.moveTo(baseX + 2, topY);
  ctx.lineTo(baseX + 2 + flagW, topY + 1 + flutter);
  ctx.lineTo(baseX + 2 + flagW - 4.5, topY + flagH * 0.5 + flutter * 0.7);
  ctx.lineTo(baseX + 2 + flagW, topY + flagH + flutter);
  ctx.lineTo(baseX + 2, topY + flagH);
  ctx.closePath();

  ctx.fillStyle = ownerId === 'NEUTRAL' ? '#475569' : bannerHex;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = '#070605';
  ctx.stroke();

  // Inner gold/white heraldic chevron trim inside the pennant
  ctx.fillStyle = ownerId === 'NEUTRAL' ? '#cbd5e1' : '#FCE49C';
  ctx.fillRect(baseX + 4, topY + 2, 3, flagH - 4);
  ctx.fillRect(
    baseX + 8,
    Math.round(topY + flagH * 0.5 - 1 + flutter * 0.4),
    4,
    2
  );

  ctx.restore();
}

/**
 * Draws a live 56x56 animated PixelFX / falling-sand Castle, Natural Lair, or Planar Citadel
 * sprite directly on the map with active airbase highlight ring, team conquest pennant,
 * garrison wave pips, and team-badged arcade plaque.
 */
function drawPixelSettlement(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  settlement: LairOrCastle,
  bannerHex: string,
  isSelected: boolean,
  animTime: number,
  lairCanvas?: HTMLCanvasElement
) {
  const spec = LAIR_ARCHETYPE_CATALOG[settlement.archetypeId];
  const px = Math.round(x);
  const py = Math.round(y);
  const isConquered = settlement.ownerFactionId !== 'NEUTRAL';

  ctx.save();

  // Team-colored territory conquest aura ring underneath owned settlements
  if (isConquered) {
    ctx.save();
    ctx.strokeStyle = bannerHex;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(px, py + 11, spec.isCastle ? 25 : 22, 8.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Active staging airbase animated pulsing ring
  if (isSelected) {
    ctx.strokeStyle = '#FCE49C';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    ctx.arc(px, py, 26 + Math.sin(animTime * 4) * 1.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Soft ground shadow beneath structure
  ctx.fillStyle = 'rgba(7, 6, 5, 0.62)';
  ctx.beginPath();
  ctx.ellipse(px, py + 13, spec.isCastle ? 22 : 19, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Crisp nearest-neighbor 56x56 animated PixelFX/Sand Castle or Lair Diorama Sprite!
  if (lairCanvas) {
    const prevSmooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    const drawSize = spec.isCastle
      ? 58
      : settlement.archetypeId === 'LAIR-M01'
      ? 48
      : 54;
    ctx.drawImage(
      lairCanvas,
      Math.round(px - drawSize / 2),
      Math.round(py - drawSize / 2 - 4),
      drawSize,
      drawSize
    );
    ctx.imageSmoothingEnabled = prevSmooth;
  }

  // Planted Team Conquest Swallowtail Pennant beside the Lair / Castle!
  drawTeamConquestPennant(
    ctx,
    px + (spec.isCastle ? 21 : 18),
    py + 11,
    bannerHex,
    settlement.ownerFactionId,
    animTime,
    spec.isCastle
  );

  // Garrison Dragon Wave Pips (Slots 1..maxDragons) colored by team pennant
  for (let i = 0; i < spec.maxDragons; i++) {
    const occupied = i < settlement.garrisonDragons.length;
    const ox = (i - (spec.maxDragons - 1) / 2) * 6;
    ctx.fillStyle = '#070605';
    ctx.fillRect(px + ox - 2, py + 14, 5, 5);
    ctx.fillStyle = occupied
      ? isConquered
        ? bannerHex
        : '#FCE49C'
      : '#3A3530';
    ctx.fillRect(px + ox - 1, py + 15, 3, 3);
  }

  // Forged Iron & Brass Name Plaque with Left Team Swallowtail Pennant Tab
  const label =
    settlement.name.length > 22 ? `${settlement.name.slice(0, 20)}..` : settlement.name;
  ctx.font = '700 8.5px "Cinzel", Georgia, serif';
  const textW = ctx.measureText(label).width;
  const pennantTabW = isConquered ? 14 : 0;
  const tw = Math.max(68, textW + 14 + pennantTabW);
  const plaqueX = px - tw / 2;
  const plaqueY = spec.isCastle ? py - 42 : py - 39;

  ctx.fillStyle = '#070605';
  ctx.fillRect(plaqueX - 1, plaqueY - 1, tw + 2, 16);
  ctx.fillStyle = '#171513';
  ctx.fillRect(plaqueX, plaqueY, tw, 14);

  // Colored swallowtail team pennant tab on left side of settlement plaque
  if (isConquered) {
    ctx.beginPath();
    ctx.moveTo(plaqueX - 6, plaqueY);
    ctx.lineTo(plaqueX + pennantTabW, plaqueY);
    ctx.lineTo(plaqueX + pennantTabW, plaqueY + 14);
    ctx.lineTo(plaqueX - 6, plaqueY + 14);
    ctx.lineTo(plaqueX - 2, plaqueY + 7);
    ctx.closePath();
    ctx.fillStyle = bannerHex;
    ctx.fill();
    ctx.strokeStyle = '#070605';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Inner bright vertical bar on team pennant tab
    ctx.fillStyle = '#FCE49C';
    ctx.fillRect(plaqueX + 3, plaqueY + 3, 2, 8);
  }

  ctx.strokeStyle = isSelected
    ? '#FCE49C'
    : isConquered
    ? bannerHex
    : '#8C6216';
  ctx.lineWidth = isConquered ? 1.8 : 1.3;
  ctx.strokeRect(plaqueX, plaqueY, tw, 14);
  ctx.fillStyle = isSelected ? '#FCE49C' : '#F4EDE0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, plaqueX + pennantTabW / 2 + tw / 2, plaqueY + 7);

  ctx.restore();
}

/**
 * Draws a live 48x48 animated PixelFX / falling-sand POI landmark sprite directly on the hex map
 * with optional Planar Gate aura, floating Sovereign Crown recovery beacon, and arcade plaque.
 */
function drawPixelPoi(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  poi: MapPoi,
  animTime: number,
  poiCanvas?: HTMLCanvasElement
) {
  const px = Math.round(x);
  const py = Math.round(y);
  const hasStolenCrown = Boolean(poi.stolenCrownId);
  const gateOpen = poi.planarGateOpenTurns > 0;
  const bob = Math.round(Math.sin(animTime * 4 + px * 0.2) * 2);

  ctx.save();

  if (gateOpen) {
    ctx.fillStyle = 'rgba(217, 70, 239, 0.22)';
    ctx.beginPath();
    ctx.arc(px, py, 23 + Math.sin(animTime * 5) * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e879f9';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  if (hasStolenCrown) {
    ctx.strokeStyle = '#f5b82e';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(px, py, 24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Soft ground shadow beneath diorama
  ctx.fillStyle = 'rgba(5, 4, 10, 0.52)';
  ctx.beginPath();
  ctx.ellipse(px, py + 13, 18, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Crisp nearest-neighbor 48x48 animated PixelFX/Sand POI Diorama Sprite!
  if (poiCanvas) {
    const prevSmooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    const drawSize = 46;
    ctx.drawImage(
      poiCanvas,
      Math.round(px - drawSize / 2),
      Math.round(py - drawSize / 2 - 4),
      drawSize,
      drawSize
    );
    ctx.imageSmoothingEnabled = prevSmooth;
  }

  // Floating Sovereign Crown Beacon if a Wild Roost stole a Crown!
  if (hasStolenCrown) {
    const cy = py - 21 + bob;
    ctx.fillStyle = '#0c0914';
    ctx.fillRect(px - 8, cy - 6, 16, 9);
    ctx.fillStyle = '#f5b82e';
    ctx.fillRect(px - 6, cy - 1, 12, 3);
    ctx.fillRect(px - 6, cy - 4, 2, 3);
    ctx.fillRect(px - 1, cy - 5, 2, 4);
    ctx.fillRect(px + 4, cy - 4, 2, 3);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(px - 1, cy - 5, 2, 1);
  }

  // Forged Beveled Label Plaque
  const shortName = poi.name.split(' (')[0];
  const label = shortName.length > 18 ? `${shortName.slice(0, 16)}..` : shortName;
  ctx.font = '700 8px "Marcellus", Georgia, serif';
  const tw = Math.max(58, ctx.measureText(label).width + 12);
  const plaqueY = py - 35;
  ctx.fillStyle = '#070605';
  ctx.fillRect(px - tw / 2 - 1, plaqueY - 1, tw + 2, 15);
  ctx.fillStyle = '#171513';
  ctx.fillRect(px - tw / 2, plaqueY, tw, 13);
  ctx.strokeStyle = hasStolenCrown
    ? '#FCE49C'
    : poi.archetypeId === 'POI-09'
    ? '#D49B2A'
    : '#8C6216';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(px - tw / 2, plaqueY, tw, 13);
  ctx.fillStyle = hasStolenCrown ? '#fef08a' : '#f8f1dc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, px, plaqueY + 6.5);

  ctx.restore();
}

export const WorldHexCanvas: React.FC<WorldHexCanvasProps> = ({
  plane,
  hexCells,
  visiblePois,
  visibleSettlements,
  factions,
  crowns,
  activeSettlement,
  selectedDragon,
  selectedDragonLoadout,
  returnRange,
  ferryRange,
  selectedHexCoords,
  hoveredHexCoords,
  activeHexCell,
  zoom,
  pan,
  showFogOfWar,
  proceduralRadius,
  lastNpcActions,
  activeFlight,
  activeFlights,
  onSelectHex,
  onHoverHex,
  onDoubleClickPoi,
  onPanChange,
  onZoomChange,
  onFlightMidpoint,
  onFlightComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Latest props ref so the 60fps rAF loop never drops frames or restarts unnecessarily
  const propsRef = useRef({
    plane,
    hexCells,
    visiblePois,
    visibleSettlements,
    factions,
    crowns,
    activeSettlement,
    selectedDragon,
    selectedDragonLoadout,
    returnRange,
    ferryRange,
    selectedHexCoords,
    hoveredHexCoords,
    activeHexCell,
    zoom,
    pan,
    showFogOfWar,
    proceduralRadius,
    lastNpcActions,
    onFlightMidpoint,
    onFlightComplete,
  });
  propsRef.current = {
    plane,
    hexCells,
    visiblePois,
    visibleSettlements,
    factions,
    crowns,
    activeSettlement,
    selectedDragon,
    selectedDragonLoadout,
    returnRange,
    ferryRange,
    selectedHexCoords,
    hoveredHexCoords,
    activeHexCell,
    zoom,
    pan,
    showFogOfWar,
    proceduralRadius,
    lastNpcActions,
    onFlightMidpoint,
    onFlightComplete,
  };

  // Live animated flights state ref (supports player flight + simultaneous NPC turn flights)
  const activeFlightsRef = useRef<ActiveWorldMapFlight[]>([]);
  const flightSparksRef = useRef<FlightSpark[]>([]);

  // Sync incoming `activeFlight` and `activeFlights` descriptors into mutable animation state
  useEffect(() => {
    const incoming: WorldMapFlightDescriptor[] = [];
    if (activeFlight) {
      incoming.push(activeFlight);
    }
    if (activeFlights && activeFlights.length > 0) {
      for (let i = 0; i < activeFlights.length; i++) {
        const desc = activeFlights[i];
        if (!incoming.some((f) => f.id === desc.id)) {
          incoming.push(desc);
        }
      }
    }

    if (incoming.length === 0) {
      activeFlightsRef.current = [];
      return;
    }

    const existingById = new Map<string, ActiveWorldMapFlight>();
    for (let i = 0; i < activeFlightsRef.current.length; i++) {
      const f = activeFlightsRef.current[i];
      existingById.set(f.id, f);
    }

    let addedNew = false;
    const nextList: ActiveWorldMapFlight[] = [];
    for (let i = 0; i < incoming.length; i++) {
      const desc = incoming[i];
      const existing = existingById.get(desc.id);
      if (existing) {
        nextList.push(existing);
      } else {
        const fromPx = axialToMapPixel(desc.fromQ, desc.fromR);
        const toPx = axialToMapPixel(desc.toQ, desc.toR);
        nextList.push(
          createActiveWorldFlight(desc, fromPx.x, fromPx.y, toPx.x, toPx.y)
        );
        addedNew = true;
      }
    }
    activeFlightsRef.current = nextList;
    if (addedNew && nextList.length === incoming.length && existingById.size === 0) {
      flightSparksRef.current = [];
    }
  }, [activeFlight, activeFlights]);

  // Drag-to-pan state
  const dragRef = useRef<{
    dragging: boolean;
    moved: boolean;
    startClientX: number;
    startClientY: number;
    startPanX: number;
    startPanY: number;
  }>({
    dragging: false,
    moved: false,
    startClientX: 0,
    startClientY: 0,
    startPanX: 0,
    startPanY: 0,
  });

  // 60fps PixelFX Terrain Tile Atlas + Flying Dragon World Renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Build all 9 terrain keys x 4 spatial variants = 36 live animated PixelFX tile spriters
    const tileAtlas = new Map<string, TileFxEntry>();
    for (const key of ALL_HEX_TERRAIN_KEYS) {
      const mod = getPixelFxModule(getHexTerrainPixelFxId(key));
      for (let variant = 0; variant < HEX_TILE_VARIANTS; variant++) {
        const off = document.createElement('canvas');
        off.width = HEX_TILE_TEX_W;
        off.height = HEX_TILE_TEX_H;
        const offCtx = off.getContext('2d');
        if (!offCtx) continue;
        const fx = createFx(mod, {
          x: HEX_TILE_TEX_W / 2,
          y: HEX_TILE_TEX_H / 2,
          variant,
        });
        // Stagger animation phase so neighboring hex tiles never pulse in unison
        fx.update(variant * 0.58);
        tileAtlas.set(`${key}:${variant}`, {
          key,
          variant,
          fx,
          frame: createFrame(HEX_TILE_TEX_W, HEX_TILE_TEX_H),
          canvas: off,
          ctx: offCtx,
          imgData: offCtx.createImageData(HEX_TILE_TEX_W, HEX_TILE_TEX_H),
        });
      }
    }

    // Build live 48x48 animated PixelFX/Sand POI Diorama Sprite Atlas
    const poiAtlas = new Map<string, PoiFxEntry>();
    const registerPoiSprite = (
      cacheKey: string,
      archetypeId: MapPoi['archetypeId'],
      rarity?: 'Common' | 'Rare' | 'Mythic' | 'Planar'
    ) => {
      const mod = getPixelFxModule(getPoiSpritePixelFxId(archetypeId));
      const off = document.createElement('canvas');
      off.width = POI_SPRITE_TEX_W;
      off.height = POI_SPRITE_TEX_H;
      const offCtx = off.getContext('2d');
      if (!offCtx) return;
      const fx = createFx(mod, {
        x: POI_SPRITE_TEX_W / 2,
        y: POI_SPRITE_TEX_H / 2,
        rarity,
      });
      fx.update(0.35);
      poiAtlas.set(cacheKey, {
        cacheKey,
        fx,
        frame: createFrame(POI_SPRITE_TEX_W, POI_SPRITE_TEX_H),
        canvas: off,
        ctx: offCtx,
        imgData: offCtx.createImageData(POI_SPRITE_TEX_W, POI_SPRITE_TEX_H),
      });
    };
    for (const poiId of ALL_POI_ARCHETYPES) {
      if (poiId === 'POI-09') {
        for (const r of ['Common', 'Rare', 'Mythic', 'Planar'] as const) {
          registerPoiSprite(`POI-09:${r}`, 'POI-09', r);
        }
      } else {
        registerPoiSprite(poiId, poiId);
      }
    }

    // Dynamic 56x56 animated PixelFX/Sand Castle & Lair Diorama Sprite Atlas
    // Keyed by `${archetypeId}:${bannerHex}:${hasCrown ? 1 : 0}` so faction captures & crowns update live
    const lairAtlas = new Map<string, PoiFxEntry>();
    const ensureLairSprite = (
      cacheKey: string,
      archetypeId: LairOrCastle['archetypeId'],
      bannerHex: string,
      hasCrown: boolean
    ): PoiFxEntry | undefined => {
      const existing = lairAtlas.get(cacheKey);
      if (existing) return existing;
      const mod = getPixelFxModule(getLairSpritePixelFxId(archetypeId));
      const off = document.createElement('canvas');
      off.width = LAIR_SPRITE_TEX_W;
      off.height = LAIR_SPRITE_TEX_H;
      const offCtx = off.getContext('2d');
      if (!offCtx) return undefined;
      const fx = createFx(mod, {
        x: LAIR_SPRITE_TEX_W / 2,
        y: LAIR_SPRITE_TEX_H / 2,
        bannerHex,
        hasCrown,
      });
      fx.update(0.35);
      const entry: PoiFxEntry = {
        cacheKey,
        fx,
        frame: createFrame(LAIR_SPRITE_TEX_W, LAIR_SPRITE_TEX_H),
        canvas: off,
        ctx: offCtx,
        imgData: offCtx.createImageData(LAIR_SPRITE_TEX_W, LAIR_SPRITE_TEX_H),
      };
      lairAtlas.set(cacheKey, entry);
      return entry;
    };

    // Per-lair idle patrol serpentine histories for every stationed first-slot Noble dragon
    const patrolSerpMap = new Map<string, SerpentinePathHistory>();

    let animId = 0;
    let t = 0;
    let lastNow = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.005, (now - lastNow) / 1000));
      lastNow = now;
      t += dt;

      const P = propsRef.current;

      // Determine which terrain keys, POI sprites & Castle/Lair sprites are currently visible
      const activeKeys = new Set<HexTerrainKey>();
      for (let i = 0; i < P.hexCells.length; i++) {
        const cell = P.hexCells[i];
        activeKeys.add(cell.isSeaChannel ? 'SEA' : cell.environmentId);
      }
      const activePoiKeys = new Set<string>();
      for (let i = 0; i < P.visiblePois.length; i++) {
        activePoiKeys.add(getPoiAtlasCacheKey(P.visiblePois[i]));
      }
      const activeLairKeys = new Set<string>();
      for (let i = 0; i < P.visibleSettlements.length; i++) {
        const s = P.visibleSettlements[i];
        const bannerHex =
          P.factions?.[s.ownerFactionId]?.bannerHex ??
          FACTION_TEMPLATES[s.ownerFactionId]?.bannerHex ??
          '#8C6216';
        const spec = LAIR_ARCHETYPE_CATALOG[s.archetypeId];
        const hasCrown =
          spec.isCastle && calculateCastleWeeklyTax(s, P.crowns) > 0;
        const key = getLairAtlasCacheKey(s, bannerHex, hasCrown);
        activeLairKeys.add(key);
        ensureLairSprite(key, s.archetypeId, bannerHex, hasCrown);
      }

      // Step & composite active PixelFX hex tile sprites
      for (const entry of tileAtlas.values()) {
        if (!activeKeys.has(entry.key)) continue;
        entry.fx.update(dt);
        clearFrame(entry.frame);
        entry.fx.draw(entry.frame);
        composite(entry.frame, entry.imgData.data, null, 1.15);
        entry.ctx.putImageData(entry.imgData, 0, 0);
      }

      // Step & composite active PixelFX/Sand POI Diorama sprites
      for (const entry of poiAtlas.values()) {
        if (!activePoiKeys.has(entry.cacheKey)) continue;
        entry.fx.update(dt);
        clearFrame(entry.frame);
        entry.fx.draw(entry.frame);
        composite(entry.frame, entry.imgData.data, null, 1.2);
        entry.ctx.putImageData(entry.imgData, 0, 0);
      }

      // Step & composite active PixelFX/Sand Castle & Lair Diorama sprites
      for (const entry of lairAtlas.values()) {
        if (!activeLairKeys.has(entry.cacheKey)) continue;
        entry.fx.update(dt);
        clearFrame(entry.frame);
        entry.fx.draw(entry.frame);
        composite(entry.frame, entry.imgData.data, null, 1.18);
        entry.ctx.putImageData(entry.imgData, 0, 0);
      }

      // Deep ocean / cosmic background fill
      ctx.fillStyle =
        P.plane === 'Heaven'
          ? '#1a160c'
          : P.plane === 'Hell'
          ? '#120306'
          : '#040b16';
      ctx.fillRect(0, 0, MAP_VIRTUAL_W, MAP_VIRTUAL_H);

      ctx.save();
      ctx.translate(MAP_CX + P.pan.x, MAP_CY + P.pan.y);
      ctx.scale(P.zoom, P.zoom);
      ctx.translate(-MAP_CX, -MAP_CY);

      // Cardinal Realm banners on Mortal World (dynamically anchored to classic or procedural bounds)
      if (P.plane === 'Mortal') {
        const ring = P.proceduralRadius ? P.proceduralRadius - 1 : 6;
        const half = Math.round(ring / 2);
        const northPt = P.proceduralRadius ? axialToMapPixel(half, -ring - 1) : { x: MAP_CX, y: 40 };
        const southPt = P.proceduralRadius ? axialToMapPixel(-half, ring + 1) : { x: MAP_CX, y: 646 };
        const eastPt = P.proceduralRadius ? axialToMapPixel(ring + 1, 0) : { x: 865, y: 138 };
        const westPt = P.proceduralRadius ? axialToMapPixel(-ring - 1, 0) : { x: 155, y: 524 };

        ctx.save();
        ctx.globalAlpha = 0.86;
        ctx.textAlign = 'center';
        ctx.font = '700 11px "Cinzel", Georgia, serif';
        ctx.fillStyle = '#87C4D8';
        ctx.fillText('NORTH REALM · FROST-ASH WASTES (THICK LINNORM)', northPt.x, northPt.y - (P.proceduralRadius ? 12 : 0));
        ctx.fillStyle = '#88C478';
        ctx.fillText('SOUTH REALM · CORAL & ACID ATOLLS (SEA DRAGON)', southPt.x, southPt.y + (P.proceduralRadius ? 18 : 0));
        ctx.fillStyle = '#FCE49C';
        ctx.fillText('EAST REALM · CLOUD-SPIRE', eastPt.x, eastPt.y - (P.proceduralRadius ? 26 : 0));
        ctx.fillStyle = '#E08A54';
        ctx.fillText('WEST REALM · SUN-PLUME MESAS', westPt.x, westPt.y - (P.proceduralRadius ? 26 : 0));
        ctx.restore();
      }

      // Layer 1: Crisp Nearest-Neighbor PixelFX Biome Hex Tiles!
      const drawW = MAP_HEX_R * Math.sqrt(3) + 1.4;
      const drawH = MAP_HEX_R * 2 + 1.4;
      const prevSmooth = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = false;

      for (let i = 0; i < P.hexCells.length; i++) {
        const cell = P.hexCells[i];
        const { x, y } = axialToMapPixel(cell.q, cell.r);
        const terrainKey: HexTerrainKey = cell.isSeaChannel ? 'SEA' : cell.environmentId;
        const variant = getHexTerrainVariant(cell.q, cell.r);
        const tile = tileAtlas.get(`${terrainKey}:${variant}`);

        const isDimmedByFog = P.showFogOfWar && !cell.explored;
        if (tile) {
          if (isDimmedByFog) {
            ctx.save();
            ctx.globalAlpha = 0.28;
            ctx.drawImage(tile.canvas, x - drawW / 2, y - drawH / 2, drawW, drawH);
            ctx.restore();
          } else {
            ctx.drawImage(tile.canvas, x - drawW / 2, y - drawH / 2, drawW, drawH);
          }
        }

        // Conquered settlement hex territory rim in team pennant color
        if (
          !isDimmedByFog &&
          cell.settlement &&
          cell.settlement.ownerFactionId !== 'NEUTRAL'
        ) {
          const ownerId = cell.settlement.ownerFactionId;
          const teamHex =
            P.factions?.[ownerId]?.bannerHex ??
            FACTION_TEMPLATES[ownerId]?.bannerHex ??
            '#D49B2A';
          ctx.save();
          tracePointyHexPath(ctx, x, y, MAP_HEX_R - 2.2);
          ctx.strokeStyle = teamHex;
          ctx.globalAlpha = 0.78;
          ctx.lineWidth = 2.4;
          ctx.stroke();
          ctx.restore();
        }

        const distFromActive = calculateHexDistance(
          P.activeSettlement.hexQ,
          P.activeSettlement.hexR,
          cell.q,
          cell.r
        );
        const inReturnRange =
          P.activeSettlement.plane === P.plane &&
          Boolean(P.selectedDragon) &&
          distFromActive <= P.returnRange;
        const inFerryRange =
          P.activeSettlement.plane === P.plane &&
          Boolean(P.selectedDragon) &&
          distFromActive > P.returnRange &&
          distFromActive <= P.ferryRange;

        const isSelectedHex =
          P.selectedHexCoords.q === cell.q && P.selectedHexCoords.r === cell.r;
        const isHoveredHex =
          P.hoveredHexCoords?.q === cell.q && P.hoveredHexCoords?.r === cell.r;

        if (isSelectedHex || isHoveredHex) {
          tracePointyHexPath(ctx, x, y, MAP_HEX_R - 1.5);
          ctx.strokeStyle = isSelectedHex ? '#ffffff' : 'rgba(255, 255, 255, 0.85)';
          ctx.lineWidth = isSelectedHex ? 2.6 : 1.8;
          ctx.stroke();
        } else if (inReturnRange) {
          tracePointyHexPath(ctx, x, y, MAP_HEX_R - 1.6);
          ctx.strokeStyle = 'rgba(212, 155, 42, 0.45)';
          ctx.lineWidth = 1.25;
          ctx.stroke();
        } else if (inFerryRange) {
          tracePointyHexPath(ctx, x, y, MAP_HEX_R - 1.6);
          ctx.strokeStyle = 'rgba(82, 152, 173, 0.34)';
          ctx.lineWidth = 1.0;
          ctx.stroke();
        }

        // Subtle axial coordinate footer on empty hexes
        if (!cell.settlement && !cell.poi && !isDimmedByFog) {
          ctx.font = '600 7px "Alegreya", Georgia, serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = inReturnRange
            ? 'rgba(252, 228, 156, 0.72)'
            : 'rgba(158, 146, 126, 0.38)';
          ctx.fillText(`${cell.q},${cell.r}`, x, y + 23);
        }
      }
      ctx.imageSmoothingEnabled = prevSmooth;

      // Layer 2: Return Flight Ring (Forged Gold) & 2x Ferry Rebase Ring (Storm Teal)
      const originPx = axialToMapPixel(P.activeSettlement.hexQ, P.activeSettlement.hexR);
      if (P.selectedDragon && P.activeSettlement.plane === P.plane) {
        const rPx = P.returnRange * MAP_HEX_R * 1.54;
        const ferryPx = P.ferryRange * MAP_HEX_R * 1.54;

        ctx.save();
        ctx.beginPath();
        ctx.arc(originPx.x, originPx.y, rPx, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(212, 155, 42, 0.03)';
        ctx.fill();
        ctx.strokeStyle = '#D49B2A';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(originPx.x, originPx.y, ferryPx, 0, Math.PI * 2);
        ctx.setLineDash([7, 6]);
        ctx.strokeStyle = '#5298AD';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Layer 3: Preview Sortie Flight Path from Active Airbase to Inspected Hex
      if (
        P.activeHexCell &&
        (P.activeHexCell.q !== P.activeSettlement.hexQ ||
          P.activeHexCell.r !== P.activeSettlement.hexR)
      ) {
        const targetPx = axialToMapPixel(P.activeHexCell.q, P.activeHexCell.r);
        const dist = calculateHexDistance(
          P.activeSettlement.hexQ,
          P.activeSettlement.hexR,
          P.activeHexCell.q,
          P.activeHexCell.r
        );
        const lineCol =
          dist <= P.returnRange
            ? '#FCE49C'
            : dist <= P.ferryRange
            ? '#87C4D8'
            : '#C85A49';

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(originPx.x, originPx.y);
        ctx.lineTo(targetPx.x, targetPx.y);
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = lineCol;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.setLineDash([]);

        const midX = (originPx.x + targetPx.x) / 2;
        const midY = (originPx.y + targetPx.y) / 2 - 11;
        ctx.fillStyle = '#070605';
        ctx.fillRect(midX - 27, midY - 9, 54, 17);
        ctx.strokeStyle = lineCol;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(midX - 27, midY - 9, 54, 17);
        ctx.fillStyle = '#F4EDE0';
        ctx.font = '700 9px "Cinzel", Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${dist} HEX`, midX, midY);
        ctx.restore();
      }

      // Layer 3B: Previous-Day Rival NPC Dragon Knight Flight Trails
      if (P.plane === 'Mortal' && P.lastNpcActions && P.lastNpcActions.length > 0) {
        ctx.save();
        for (let i = 0; i < P.lastNpcActions.length; i++) {
          const act = P.lastNpcActions[i];
          if (act.fromQ === act.toQ && act.fromR === act.toR) continue;
          const fromPx = axialToMapPixel(act.fromQ, act.fromR);
          const toPx = axialToMapPixel(act.toQ, act.toR);
          const bannerHex =
            P.factions?.[act.factionId]?.bannerHex ??
            FACTION_TEMPLATES[act.factionId]?.bannerHex ??
            '#E06B3C';
          const ctrlX = (fromPx.x + toPx.x) / 2;
          const ctrlY = (fromPx.y + toPx.y) / 2 - 28;

          ctx.beginPath();
          ctx.moveTo(fromPx.x, fromPx.y);
          ctx.quadraticCurveTo(ctrlX, ctrlY, toPx.x, toPx.y);
          ctx.strokeStyle = bannerHex;
          ctx.globalAlpha = 0.72;
          ctx.lineWidth = 2.2;
          ctx.setLineDash([6, 4]);
          ctx.stroke();
          ctx.setLineDash([]);

          // Target impact beacon diamond
          ctx.globalAlpha = 0.92;
          ctx.fillStyle = bannerHex;
          ctx.beginPath();
          ctx.moveTo(toPx.x, toPx.y - 6);
          ctx.lineTo(toPx.x + 6, toPx.y);
          ctx.lineTo(toPx.x, toPx.y + 6);
          ctx.lineTo(toPx.x - 6, toPx.y);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#070605';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        ctx.restore();
      }

      // Layer 4: Live 48x48 PixelFX / Falling-Sand POI Diorama Sprites
      for (let i = 0; i < P.visiblePois.length; i++) {
        const poi = P.visiblePois[i];
        const pos = axialToMapPixel(poi.hexQ, poi.hexR);
        const poiEntry = poiAtlas.get(getPoiAtlasCacheKey(poi));
        drawPixelPoi(ctx, pos.x, pos.y, poi, t, poiEntry?.canvas);
      }

      // Layer 5: Live 56x56 PixelFX / Falling-Sand Castles, Natural Lairs & Planar Citadels + Team Pennants
      for (let i = 0; i < P.visibleSettlements.length; i++) {
        const settlement = P.visibleSettlements[i];
        const pos = axialToMapPixel(settlement.hexQ, settlement.hexR);
        const isSel = settlement.id === P.activeSettlement.id;
        const bannerHex =
          P.factions?.[settlement.ownerFactionId]?.bannerHex ??
          FACTION_TEMPLATES[settlement.ownerFactionId]?.bannerHex ??
          '#8C6216';
        const spec = LAIR_ARCHETYPE_CATALOG[settlement.archetypeId];
        const hasCrown =
          spec.isCastle && calculateCastleWeeklyTax(settlement, P.crowns) > 0;
        const lairEntry = lairAtlas.get(
          getLairAtlasCacheKey(settlement, bannerHex, hasCrown)
        );
        drawPixelSettlement(
          ctx,
          pos.x,
          pos.y,
          settlement,
          bannerHex,
          isSel,
          t,
          lairEntry?.canvas
        );
      }

      // Layer 6: Stationed First-Slot Dragons Flying Over Every Occupied Lair on the Map!
      const currentFlights = activeFlightsRef.current;
      const stationedEntries = getStationedFirstSlotDragonsForMap({
        visibleSettlements: P.visibleSettlements,
        factions: P.factions,
        activeSettlementId: P.activeSettlement.id,
        selectedDragon: P.selectedDragon,
        selectedDragonLoadout: P.selectedDragonLoadout,
        activeFlights: currentFlights,
      });

      for (let i = 0; i < stationedEntries.length; i++) {
        const entry = stationedEntries[i];
        const { settlement, dragon, loadout } = entry;
        const lairPx = axialToMapPixel(settlement.hexQ, settlement.hexR);
        const isNoble = BODY_CATALOG[dragon.body].isNoble;
        const phaseOffset =
          (settlement.hexQ * 1.93 + settlement.hexR * 2.67) % (Math.PI * 2);
        const orbitAngle = t * 1.45 + phaseOffset;
        const ox = lairPx.x + Math.cos(orbitAngle) * 20;
        const oy = lairPx.y - 17 + Math.sin(orbitAngle) * 10;
        const vx = -Math.sin(orbitAngle) * 20;
        const vy = Math.cos(orbitAngle) * 10;
        const pitch = Math.atan2(vy, vx);
        const facing: 1 | -1 = vx < 0 ? -1 : 1;

        const serpKey = `${settlement.id}:${dragon.id}`;
        let serp = patrolSerpMap.get(serpKey);
        if (!serp) {
          serp = createSerpentineHistory(ox, oy, pitch);
          patrolSerpMap.set(serpKey, serp);
        }
        if (isNoble) {
          advanceSerpentineHistory(serp, ox, oy, pitch);
        }

        // Ground shadow projected over lair roof
        ctx.fillStyle = 'rgba(2, 6, 14, 0.36)';
        ctx.beginPath();
        ctx.ellipse(ox + 3, oy + 18, 12, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(ox, oy);
        ctx.scale(0.38, 0.38);
        ctx.translate(-ox, -oy);
        drawModularDragonAndRider({
          ctx,
          x: ox,
          y: oy,
          facing,
          pitchAngle: isNoble ? pitch : pitch * 0.25,
          animTime: t,
          flapPhase: t * 9.5 + phaseOffset * 2,
          dragon,
          loadout,
          isCrouching: false,
          jawGlowProgress: 0.15,
          parryShieldActive: false,
          hitFlash: false,
          serpentineHistory: isNoble ? serp : undefined,
        });
        ctx.restore();
      }

      // Layer 7: Active Cross-Map Dragon Flights (Player Sorties, 2x Ferries, & NPC Turn Back-and-Forth Missions!)
      if (currentFlights.length > 0) {
        const completedIds: string[] = [];
        const midpointIds: string[] = [];

        for (let fIdx = 0; fIdx < currentFlights.length; fIdx++) {
          const flight = currentFlights[fIdx];
          const fromPx = axialToMapPixel(flight.fromQ, flight.fromR);
          const toPx = axialToMapPixel(flight.toQ, flight.toR);
          const { sample, justHitMidpoint, justCompleted } = stepActiveWorldFlight(
            flight,
            dt,
            fromPx.x,
            fromPx.y,
            toPx.x,
            toPx.y
          );

          const pal = DRAGON_COLOR_PIXELFX[flight.dragon.color].palette;
          const isFerry = flight.kind === 'FERRY_REBASE';
          const isNoble = BODY_CATALOG[flight.dragon.body].isNoble;
          const teamBannerHex = flight.bannerHex;

          // Spawn crisp pixel wake sparks behind the flying dragon
          const sparkCount = isFerry ? 3 : 2;
          for (let s = 0; s < sparkCount; s++) {
            const sparkCol = isFerry
              ? s === 0
                ? '#e0f2fe'
                : '#38bdf8'
              : teamBannerHex && s === 1
              ? teamBannerHex
              : flight.hasCargoGlint && s === 0
              ? '#fde047'
              : pal[5 + (s % 3)];
            flightSparksRef.current.push({
              x: sample.x - Math.cos(sample.pitchAngle) * 14 + (Math.random() - 0.5) * 8,
              y: sample.y - Math.sin(sample.pitchAngle) * 14 + (Math.random() - 0.5) * 8,
              vx: -Math.cos(sample.pitchAngle) * 18 + (Math.random() - 0.5) * 14,
              vy: -Math.sin(sample.pitchAngle) * 18 + (Math.random() - 0.5) * 14,
              life: 0,
              maxLife: 0.35 + Math.random() * 0.25,
              color: sparkCol,
              size: Math.random() < 0.4 ? 3 : 2,
            });
          }

          // Burst of sparks on target clash midpoint or landing
          if (justHitMidpoint || justCompleted) {
            for (let b = 0; b < 18; b++) {
              const ang = (b / 18) * Math.PI * 2;
              const spd = 25 + Math.random() * 55;
              flightSparksRef.current.push({
                x: sample.x,
                y: sample.y,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                life: 0,
                maxLife: 0.45,
                color:
                  b % 2 === 0
                    ? '#ffffff'
                    : teamBannerHex
                    ? teamBannerHex
                    : isFerry
                    ? '#38bdf8'
                    : pal[6],
                size: 3,
              });
            }
          }

          // Draw glowing flight arc trajectory between origin and destination
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(fromPx.x, fromPx.y);
          const ctrlX = (fromPx.x + toPx.x) / 2;
          const ctrlY = (fromPx.y + toPx.y) / 2 - (isFerry ? 46 : 32);
          ctx.quadraticCurveTo(ctrlX, ctrlY, toPx.x, toPx.y);
          ctx.strokeStyle = teamBannerHex
            ? teamBannerHex
            : isFerry
            ? 'rgba(56, 189, 248, 0.7)'
            : sample.isReturning
            ? 'rgba(74, 222, 128, 0.75)'
            : 'rgba(250, 204, 21, 0.75)';
          ctx.lineWidth = 2.4;
          ctx.setLineDash([6, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();

          // Ground shadow projected below soaring dragon
          const shadowScale = Math.max(0.55, 1 - sample.altitudePx / 95);
          ctx.fillStyle = 'rgba(2, 6, 16, 0.45)';
          ctx.beginPath();
          ctx.ellipse(
            sample.shadowX,
            sample.shadowY,
            20 * shadowScale,
            7 * shadowScale,
            0,
            0,
            Math.PI * 2
          );
          ctx.fill();

          // Draw the actual modular Dragon + Rider Sprite flying across the hex map!
          ctx.save();
          ctx.translate(sample.x, sample.y);
          ctx.scale(sample.scale, sample.scale);
          ctx.translate(-sample.x, -sample.y);
          drawModularDragonAndRider({
            ctx,
            x: sample.x,
            y: sample.y,
            facing: sample.facing,
            pitchAngle: isNoble ? sample.pitchAngle : sample.pitchAngle * 0.25,
            animTime: t,
            flapPhase: t * 14 + fIdx * 1.9,
            dragon: flight.dragon,
            loadout: flight.loadout,
            isCrouching: false,
            jawGlowProgress: isFerry ? 0.3 : 0.75,
            parryShieldActive: false,
            hitFlash: false,
            serpentineHistory: isNoble ? flight.serpentineHistory : undefined,
          });
          ctx.restore();

          // Overhead status callout with team pennant color traveling with the dragon
          ctx.save();
          const tag = flight.factionId
            ? sample.isReturning
              ? `Returning · ${flight.dragon.name}`
              : `Mission · ${flight.label}`
            : flight.kind === 'FERRY_REBASE'
            ? `2x Ferry · ${flight.dragon.name}`
            : sample.isReturning
            ? `Returning · ${flight.dragon.name}`
            : `Sortie · ${flight.dragon.name}`;
          ctx.font = '700 9.5px "Cinzel", Georgia, serif';
          const tw = ctx.measureText(tag).width + 16;
          const bx = sample.x - tw / 2;
          const by = sample.y - 34;
          ctx.fillStyle = 'rgba(7, 6, 5, 0.94)';
          ctx.fillRect(bx, by, tw, 16);
          ctx.strokeStyle =
            teamBannerHex ??
            (isFerry ? '#87C4D8' : sample.isReturning ? '#88C478' : '#FCE49C');
          ctx.lineWidth = 1.4;
          ctx.strokeRect(bx, by, tw, 16);
          if (teamBannerHex) {
            ctx.fillStyle = teamBannerHex;
            ctx.fillRect(bx, by, 4, 16);
          }
          ctx.fillStyle = '#F4EDE0';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(tag, sample.x + (teamBannerHex ? 2 : 0), by + 8);
          ctx.restore();

          if (justHitMidpoint) {
            midpointIds.push(flight.id);
          }
          if (justCompleted) {
            completedIds.push(flight.id);
          }
        }

        // Update & draw pixel trail sparks across all active flights
        const sparks = flightSparksRef.current;
        for (let i = sparks.length - 1; i >= 0; i--) {
          const sp = sparks[i];
          sp.life += dt;
          if (sp.life >= sp.maxLife) {
            sparks.splice(i, 1);
            continue;
          }
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          const alpha = 1 - sp.life / sp.maxLife;
          ctx.fillStyle = sp.color;
          ctx.globalAlpha = alpha;
          ctx.fillRect(Math.round(sp.x), Math.round(sp.y), sp.size, sp.size);
        }
        ctx.globalAlpha = 1;

        for (let i = 0; i < midpointIds.length; i++) {
          P.onFlightMidpoint?.(midpointIds[i]);
        }
        if (completedIds.length > 0) {
          activeFlightsRef.current = activeFlightsRef.current.filter(
            (f) => !completedIds.includes(f.id)
          );
          for (let i = 0; i < completedIds.length; i++) {
            P.onFlightComplete?.(completedIds[i]);
          }
        }
      }

      ctx.restore();

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, []);

  /**
   * Converts a pointer event to virtual map space and finds the hex tile under the cursor.
   */
  const pickHexAtPointer = (clientX: number, clientY: number): HexTileCell | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    // Account for object-contain aspect scaling inside the full-bleed viewport
    const scaleX = MAP_VIRTUAL_W / rect.width;
    const scaleY = MAP_VIRTUAL_H / rect.height;
    const canvasX = (clientX - rect.left) * scaleX;
    const canvasY = (clientY - rect.top) * scaleY;

    // Invert pan & zoom transform
    const worldX = (canvasX - (MAP_CX + pan.x)) / zoom + MAP_CX;
    const worldY = (canvasY - (MAP_CY + pan.y)) / zoom + MAP_CY;

    let bestCell: HexTileCell | null = null;
    let bestDist = MAP_HEX_R * 0.96;
    for (let i = 0; i < hexCells.length; i++) {
      const c = hexCells[i];
      const pos = axialToMapPixel(c.q, c.r);
      const d = Math.hypot(worldX - pos.x, worldY - pos.y);
      if (d < bestDist) {
        bestDist = d;
        bestCell = c;
      }
    }
    return bestCell;
  };

  return (
    <canvas
      ref={canvasRef}
      width={MAP_VIRTUAL_W}
      height={MAP_VIRTUAL_H}
      aria-label="Strategic PixelFX World Hex Map"
      className="w-full h-full cursor-pointer pixelated"
      onMouseDown={(e) => {
        dragRef.current = {
          dragging: true,
          moved: false,
          startClientX: e.clientX,
          startClientY: e.clientY,
          startPanX: pan.x,
          startPanY: pan.y,
        };
      }}
      onMouseMove={(e) => {
        if (dragRef.current.dragging) {
          const dx = e.clientX - dragRef.current.startClientX;
          const dy = e.clientY - dragRef.current.startClientY;
          if (Math.hypot(dx, dy) > 5) {
            dragRef.current.moved = true;
            const canvas = canvasRef.current;
            const scale = canvas ? MAP_VIRTUAL_W / Math.max(1, canvas.clientWidth) : 1;
            const maxPanX = proceduralRadius ? 860 : 340;
            const maxPanY = proceduralRadius ? 760 : 260;
            onPanChange({
              x: Math.max(-maxPanX, Math.min(maxPanX, dragRef.current.startPanX + dx * scale)),
              y: Math.max(-maxPanY, Math.min(maxPanY, dragRef.current.startPanY + dy * scale)),
            });
            return;
          }
        }
        const hit = pickHexAtPointer(e.clientX, e.clientY);
        onHoverHex(hit ? { q: hit.q, r: hit.r } : null);
      }}
      onMouseUp={(e) => {
        const wasDrag = dragRef.current.moved;
        dragRef.current.dragging = false;
        dragRef.current.moved = false;
        if (!wasDrag) {
          const hit = pickHexAtPointer(e.clientX, e.clientY);
          if (hit) onSelectHex(hit);
        }
      }}
      onMouseLeave={() => {
        dragRef.current.dragging = false;
        onHoverHex(null);
      }}
      onDoubleClick={(e) => {
        const hit = pickHexAtPointer(e.clientX, e.clientY);
        if (hit?.poi) onDoubleClickPoi(hit.poi);
      }}
      onWheel={(e) => {
        const delta = e.deltaY < 0 ? 0.1 : -0.1;
        const minZoom = proceduralRadius ? 0.45 : 0.75;
        const next = Math.max(minZoom, Math.min(1.6, Number((zoom + delta).toFixed(2))));
        onZoomChange(next);
      }}
    />
  );
};
