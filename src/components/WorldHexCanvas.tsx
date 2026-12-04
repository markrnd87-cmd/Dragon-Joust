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
import { DRAGON_COLOR_PIXELFX, getPixelFxModule } from '../game/pixelfxMaps';
import {
  advanceSerpentineHistory,
  createSerpentineHistory,
  drawModularDragonAndRider,
} from '../game/renderSprites';
import { calculateCastleWeeklyTax, calculateHexDistance } from '../game/rules';
import {
  CrownArtifact,
  DragonEntity,
  LairOrCastle,
  MapPoi,
  PlaneId,
  RiderLoadout,
} from '../game/types';
import {
  ActiveWorldMapFlight,
  createActiveWorldFlight,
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

export interface WorldHexCanvasProps {
  plane: PlaneId;
  hexCells: HexTileCell[];
  visiblePois: MapPoi[];
  visibleSettlements: LairOrCastle[];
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
  activeFlight: WorldMapFlightDescriptor | null;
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
 * Draws handcrafted pixel-art Castles, Natural Lairs & Mid-Sea Mini-Lairs directly on the map.
 */
function drawPixelSettlement(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  settlement: LairOrCastle,
  isSelected: boolean,
  hasCrownSecured: boolean,
  animTime: number
) {
  const fac = FACTION_TEMPLATES[settlement.ownerFactionId];
  const spec = LAIR_ARCHETYPE_CATALOG[settlement.archetypeId];
  const px = Math.round(x);
  const py = Math.round(y);
  const wave = Math.round(Math.sin(animTime * 5 + px * 0.1) * 1.6);

  ctx.save();

  // Active staging airbase animated pulsing ring
  if (isSelected) {
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    ctx.arc(px, py, 24 + Math.sin(animTime * 4) * 1.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Soft ground shadow beneath structure
  ctx.fillStyle = 'rgba(4, 6, 12, 0.55)';
  ctx.beginPath();
  ctx.ellipse(px, py + 11, 18, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  if (spec.isCastle) {
    // 16-bit Stone Keep & Twin Battlement Towers
    // Outer shadow outline
    ctx.fillStyle = '#090b10';
    ctx.fillRect(px - 17, py - 15, 34, 26);
    // Main limestone curtain wall
    ctx.fillStyle = '#64748b';
    ctx.fillRect(px - 15, py - 11, 30, 20);
    // Sunlit left highlights & right shadow face
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(px - 15, py - 11, 12, 18);
    ctx.fillStyle = '#334155';
    ctx.fillRect(px + 5, py - 11, 10, 20);
    // Left & right crenellated turrets
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(px - 16, py - 16, 8, 6);
    ctx.fillRect(px + 8, py - 16, 8, 6);
    ctx.fillStyle = '#475569';
    ctx.fillRect(px - 12, py - 16, 4, 6);
    ctx.fillRect(px + 12, py - 16, 4, 6);
    // Center spire
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(px - 5, py - 18, 10, 8);
    // Merlons
    ctx.fillStyle = '#090b10';
    ctx.fillRect(px - 14, py - 16, 2, 2);
    ctx.fillRect(px - 1, py - 18, 2, 2);
    ctx.fillRect(px + 11, py - 16, 2, 2);
    // Arched portcullis gate
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(px - 4, py + 1, 8, 8);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(px - 3, py + 2, 6, 7);
    // Faction banner pennant flying from keep
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(px, py - 24, 1, 7);
    ctx.fillStyle = fac.bannerHex;
    ctx.fillRect(px + 1, py - 24, 8, 4);
    ctx.fillRect(px + 7, py - 24 + Math.sign(wave), 4, 3);
    // Two-Key Crown emblem on central facade
    ctx.fillStyle = hasCrownSecured ? '#facc15' : '#475569';
    ctx.fillRect(px - 4, py - 7, 8, 3);
    ctx.fillRect(px - 4, py - 9, 2, 2);
    ctx.fillRect(px - 1, py - 10, 2, 3);
    ctx.fillRect(px + 2, py - 9, 2, 2);
  } else {
    // Natural Dragon Lair Cavern / Mid-Sea Mini-Lair Roost
    const isMini = settlement.archetypeId === 'LAIR-M01';
    const w = isMini ? 12 : 15;
    // Rocky cavern mound silhouette
    ctx.fillStyle = '#090b10';
    ctx.beginPath();
    ctx.moveTo(px - w - 1, py + 10);
    ctx.lineTo(px - w + 4, py - 6);
    ctx.lineTo(px, py - 14);
    ctx.lineTo(px + w - 4, py - 6);
    ctx.lineTo(px + w + 1, py + 10);
    ctx.closePath();
    ctx.fill();

    // Sunlit stone slope & shaded slope
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.moveTo(px - w + 1, py + 9);
    ctx.lineTo(px - w + 5, py - 5);
    ctx.lineTo(px, py - 12);
    ctx.lineTo(px, py + 9);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(px, py - 12);
    ctx.lineTo(px + w - 5, py - 5);
    ctx.lineTo(px + w - 1, py + 9);
    ctx.lineTo(px, py + 9);
    ctx.closePath();
    ctx.fill();

    // Glowing cavern mouth
    ctx.fillStyle = '#090b10';
    ctx.fillRect(px - 5, py - 1, 10, 10);
    const ember = Math.sin(animTime * 6 + px) > 0 ? '#f97316' : '#facc15';
    ctx.fillStyle = ember;
    ctx.fillRect(px - 3, py + 4, 6, 3);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(px - 1, py + 5, 2, 2);

    // Faction banner stake
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(px + w - 5, py - 18, 1, 12);
    ctx.fillStyle = fac.bannerHex;
    ctx.fillRect(px + w - 4, py - 18, 7, 4);
    ctx.fillRect(px + w + 1, py - 18 + Math.sign(wave), 3, 3);
  }

  // Garrison Dragon Wave Pips (Slots 1..maxDragons)
  for (let i = 0; i < spec.maxDragons; i++) {
    const occupied = i < settlement.garrisonDragons.length;
    const ox = (i - (spec.maxDragons - 1) / 2) * 6;
    ctx.fillStyle = '#090b10';
    ctx.fillRect(px + ox - 2, py + 11, 5, 5);
    ctx.fillStyle = occupied ? '#4ade80' : '#334155';
    ctx.fillRect(px + ox - 1, py + 12, 3, 3);
  }

  // Name Plaque
  const label =
    settlement.name.length > 22 ? `${settlement.name.slice(0, 20)}..` : settlement.name;
  ctx.font = '700 9px "Plus Jakarta Sans", system-ui, sans-serif';
  const tw = Math.max(64, ctx.measureText(label).width + 12);
  ctx.fillStyle = 'rgba(9, 11, 16, 0.92)';
  ctx.fillRect(px - tw / 2, py - 35, tw, 14);
  ctx.strokeStyle = isSelected ? '#facc15' : fac.bannerHex;
  ctx.lineWidth = 1;
  ctx.strokeRect(px - tw / 2, py - 35, tw, 14);
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, px, py - 28);

  ctx.restore();
}

/**
 * Draws handcrafted pixel-art POI landmarks (Villages, Gem Mines, Roosts, Holy Shrines, Rifts)
 * plus Crown-Recovery floating beacons.
 */
function drawPixelPoi(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  poi: MapPoi,
  animTime: number
) {
  const px = Math.round(x);
  const py = Math.round(y);
  const hasStolenCrown = Boolean(poi.stolenCrownId);
  const gateOpen = poi.planarGateOpenTurns > 0;
  const bob = Math.round(Math.sin(animTime * 4 + px * 0.2) * 2);

  ctx.save();

  if (gateOpen) {
    ctx.fillStyle = 'rgba(168, 85, 247, 0.26)';
    ctx.beginPath();
    ctx.arc(px, py, 20 + Math.sin(animTime * 5) * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  if (hasStolenCrown) {
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(px, py, 21, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(4, 6, 12, 0.5)';
  ctx.beginPath();
  ctx.ellipse(px, py + 9, 13, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (poi.archetypeId === 'POI-01') {
    // Pastoral Village: Two pixel thatched cottages + rising smoke pixel
    ctx.fillStyle = '#090b10';
    ctx.fillRect(px - 11, py - 3, 12, 11);
    ctx.fillRect(px + 1, py - 1, 10, 9);
    // Walls
    ctx.fillStyle = '#e7e5e4';
    ctx.fillRect(px - 9, py + 1, 8, 6);
    ctx.fillRect(px + 2, py + 2, 7, 5);
    // Thatch roofs
    ctx.fillStyle = '#d97706';
    ctx.fillRect(px - 10, py - 2, 10, 3);
    ctx.fillRect(px - 8, py - 5, 6, 3);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(px + 1, py, 9, 3);
    ctx.fillRect(px + 3, py - 2, 5, 2);
    // Warm hearth windows
    ctx.fillStyle = '#fde047';
    ctx.fillRect(px - 6, py + 3, 2, 2);
    ctx.fillRect(px + 5, py + 4, 2, 2);
    // Rising chimney smoke puff
    const smokeY = py - 8 - Math.round((animTime * 8) % 7);
    ctx.fillStyle = 'rgba(226, 232, 240, 0.75)';
    ctx.fillRect(px - 5, smokeY, 2, 2);
  } else if (poi.archetypeId === 'POI-02') {
    // Elemental Gem Vein / Mine: Timber tunnel + sparkling faceted crystal
    ctx.fillStyle = '#090b10';
    ctx.fillRect(px - 10, py - 6, 20, 15);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(px - 9, py - 5, 18, 13);
    ctx.fillStyle = '#1e1b4b';
    ctx.fillRect(px - 6, py - 2, 12, 10);
    // Glittering crystal cluster
    const sparkle = Math.sin(animTime * 7 + px) > 0;
    ctx.fillStyle = '#f97316';
    ctx.fillRect(px - 4, py + 1, 4, 6);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(px + 1, py - 1, 4, 8);
    ctx.fillStyle = sparkle ? '#ffffff' : '#fde047';
    ctx.fillRect(px - 3, py + 1, 2, 2);
    ctx.fillRect(px + 2, py, 2, 2);
  } else if (poi.archetypeId === 'POI-04') {
    // Holy Shrine / Cathedral Spire
    ctx.fillStyle = '#090b10';
    ctx.fillRect(px - 9, py - 11, 18, 20);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(px - 7, py - 6, 14, 14);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(px - 2, py - 13, 4, 12);
    ctx.fillRect(px - 6, py - 9, 12, 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(px - 1, py - 11, 2, 8);
  } else if (poi.archetypeId === 'POI-05') {
    // Unholy Rift / Abyssal Altar
    ctx.fillStyle = '#090b10';
    ctx.fillRect(px - 10, py - 9, 20, 18);
    ctx.fillStyle = '#4c1d95';
    ctx.fillRect(px - 8, py - 7, 16, 14);
    ctx.fillStyle = '#a855f7';
    ctx.fillRect(px - 5, py - 4, 10, 8);
    ctx.fillStyle = '#f0abfc';
    ctx.fillRect(px - 2, py - 2 + Math.round(Math.sin(animTime * 6)), 4, 4);
  } else if (poi.archetypeId === 'POI-09') {
    // Egg-Stealing Dragon Nest / Brood-Lair: Woven Nest Bowl + Glowing Spotted Dragon Egg
    const rarity = poi.nestEgg?.rarity ?? 'Common';
    const eggTrim =
      rarity === 'Planar'
        ? '#f43f5e'
        : rarity === 'Mythic'
        ? '#c084fc'
        : rarity === 'Rare'
        ? '#38bdf8'
        : '#facc15';
    // Dark outline
    ctx.fillStyle = '#090b10';
    ctx.fillRect(px - 11, py - 8, 22, 17);
    // Woven nest cradle rim
    ctx.fillStyle = '#78350f';
    ctx.fillRect(px - 9, py + 1, 18, 6);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(px - 8, py + 2, 16, 3);
    // Spotted Dragon Egg in nest center
    const pulse = Math.sin(animTime * 6 + px) > 0.2;
    ctx.fillStyle = eggTrim;
    ctx.fillRect(px - 5, py - 6, 10, 9);
    ctx.fillRect(px - 3, py - 8, 6, 2);
    ctx.fillStyle = pulse ? '#ffffff' : '#fef08a';
    ctx.fillRect(px - 3, py - 5, 2, 2);
    ctx.fillRect(px + 1, py - 3, 2, 2);
    ctx.fillRect(px - 1, py - 1, 2, 2);
  } else {
    // Wild Dragon Roost / Graveyard / Sea Vault
    ctx.fillStyle = '#090b10';
    ctx.fillRect(px - 9, py - 7, 18, 15);
    ctx.fillStyle = poi.archetypeId === 'POI-06' ? '#a8a29e' : '#334155';
    ctx.fillRect(px - 7, py - 5, 14, 11);
    ctx.fillStyle = poi.archetypeId === 'POI-06' ? '#5eead4' : '#38bdf8';
    ctx.fillRect(px - 4, py - 2, 8, 5);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(px - 1, py - 1, 2, 2);
  }

  // Floating Sovereign Crown Beacon if a Wild Roost stole a Crown!
  if (hasStolenCrown) {
    const cy = py - 14 + bob;
    ctx.fillStyle = '#090b10';
    ctx.fillRect(px - 7, cy - 5, 14, 8);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(px - 6, cy - 1, 12, 3);
    ctx.fillRect(px - 6, cy - 4, 2, 3);
    ctx.fillRect(px - 1, cy - 5, 2, 4);
    ctx.fillRect(px + 4, cy - 4, 2, 3);
  }

  // Label Plaque
  const shortName = poi.name.split(' (')[0];
  const label = shortName.length > 18 ? `${shortName.slice(0, 16)}..` : shortName;
  ctx.font = '700 8.5px "Plus Jakarta Sans", system-ui, sans-serif';
  const tw = Math.max(54, ctx.measureText(label).width + 10);
  ctx.fillStyle = 'rgba(9, 11, 16, 0.9)';
  ctx.fillRect(px - tw / 2, py - 28, tw, 13);
  ctx.strokeStyle = hasStolenCrown ? '#facc15' : 'rgba(148, 163, 184, 0.55)';
  ctx.lineWidth = 0.9;
  ctx.strokeRect(px - tw / 2, py - 28, tw, 13);
  ctx.fillStyle = hasStolenCrown ? '#fde047' : '#e2e8f0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, px, py - 21.5);

  ctx.restore();
}

export const WorldHexCanvas: React.FC<WorldHexCanvasProps> = ({
  plane,
  hexCells,
  visiblePois,
  visibleSettlements,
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
  activeFlight,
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
    onFlightMidpoint,
    onFlightComplete,
  });
  propsRef.current = {
    plane,
    hexCells,
    visiblePois,
    visibleSettlements,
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
    onFlightMidpoint,
    onFlightComplete,
  };

  // Live animated flight state ref
  const activeFlightRef = useRef<ActiveWorldMapFlight | null>(null);
  const flightSparksRef = useRef<FlightSpark[]>([]);
  const lastFlightIdRef = useRef<string | null>(null);

  // Sync incoming `activeFlight` descriptor into active mutable animation state
  useEffect(() => {
    if (!activeFlight) {
      activeFlightRef.current = null;
      lastFlightIdRef.current = null;
      return;
    }
    if (lastFlightIdRef.current !== activeFlight.id) {
      lastFlightIdRef.current = activeFlight.id;
      const fromPx = axialToMapPixel(activeFlight.fromQ, activeFlight.fromR);
      const toPx = axialToMapPixel(activeFlight.toQ, activeFlight.toR);
      activeFlightRef.current = createActiveWorldFlight(
        activeFlight,
        fromPx.x,
        fromPx.y,
        toPx.x,
        toPx.y
      );
      flightSparksRef.current = [];
    }
  }, [activeFlight]);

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

    // Idle patrol serpentine history for selected Noble dragon orbiting its home airbase
    const patrolSerp = createSerpentineHistory(MAP_CX, MAP_CY, 0);

    let animId = 0;
    let t = 0;
    let lastNow = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.005, (now - lastNow) / 1000));
      lastNow = now;
      t += dt;

      const P = propsRef.current;

      // Determine which terrain keys are currently visible so we only step active tiles
      const activeKeys = new Set<HexTerrainKey>();
      for (let i = 0; i < P.hexCells.length; i++) {
        const cell = P.hexCells[i];
        activeKeys.add(cell.isSeaChannel ? 'SEA' : cell.environmentId);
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

      // Cardinal Realm banners on Mortal World
      if (P.plane === 'Mortal') {
        ctx.save();
        ctx.globalAlpha = 0.78;
        ctx.textAlign = 'center';
        ctx.font = '800 11px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillStyle = '#7dd3fc';
        ctx.fillText('NORTH REALM · FROST-ASH WASTES (THICK LINNORM)', MAP_CX, 40);
        ctx.fillStyle = '#86efac';
        ctx.fillText('SOUTH REALM · CORAL & ACID ATOLLS (SEA DRAGON)', MAP_CX, 646);
        ctx.fillStyle = '#fde047';
        ctx.fillText('EAST REALM · CLOUD-SPIRE', 865, 138);
        ctx.fillStyle = '#fdba74';
        ctx.fillText('WEST REALM · SUN-PLUME MESAS', 155, 524);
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
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.42)';
          ctx.lineWidth = 1.25;
          ctx.stroke();
        } else if (inFerryRange) {
          tracePointyHexPath(ctx, x, y, MAP_HEX_R - 1.6);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
          ctx.lineWidth = 1.0;
          ctx.stroke();
        }

        // Subtle axial coordinate footer on empty hexes
        if (!cell.settlement && !cell.poi && !isDimmedByFog) {
          ctx.font = '600 7px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = inReturnRange
            ? 'rgba(254, 240, 138, 0.72)'
            : 'rgba(203, 213, 225, 0.36)';
          ctx.fillText(`${cell.q},${cell.r}`, x, y + 23);
        }
      }
      ctx.imageSmoothingEnabled = prevSmooth;

      // Layer 2: Return Flight Ring (Solid Amber) & 2x Ferry Rebase Ring (Dashed Cyan)
      const originPx = axialToMapPixel(P.activeSettlement.hexQ, P.activeSettlement.hexR);
      if (P.selectedDragon && P.activeSettlement.plane === P.plane) {
        const rPx = P.returnRange * MAP_HEX_R * 1.54;
        const ferryPx = P.ferryRange * MAP_HEX_R * 1.54;

        ctx.save();
        ctx.beginPath();
        ctx.arc(originPx.x, originPx.y, rPx, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(250, 204, 21, 0.03)';
        ctx.fill();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(originPx.x, originPx.y, ferryPx, 0, Math.PI * 2);
        ctx.setLineDash([7, 6]);
        ctx.strokeStyle = '#38bdf8';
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
            ? '#facc15'
            : dist <= P.ferryRange
            ? '#38bdf8'
            : '#ef4444';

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
        ctx.fillStyle = '#090b10';
        ctx.fillRect(midX - 27, midY - 9, 54, 17);
        ctx.strokeStyle = lineCol;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(midX - 27, midY - 9, 54, 17);
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${dist} HEX`, midX, midY);
        ctx.restore();
      }

      // Layer 4: Handcrafted Pixel-Art POIs
      for (let i = 0; i < P.visiblePois.length; i++) {
        const poi = P.visiblePois[i];
        const pos = axialToMapPixel(poi.hexQ, poi.hexR);
        drawPixelPoi(ctx, pos.x, pos.y, poi, t);
      }

      // Layer 5: Handcrafted Pixel-Art Castles, Natural Lairs & Mini-Lairs
      for (let i = 0; i < P.visibleSettlements.length; i++) {
        const settlement = P.visibleSettlements[i];
        const pos = axialToMapPixel(settlement.hexQ, settlement.hexR);
        const isSel = settlement.id === P.activeSettlement.id;
        const spec = LAIR_ARCHETYPE_CATALOG[settlement.archetypeId];
        const hasCrown =
          spec.isCastle && calculateCastleWeeklyTax(settlement, P.crowns) > 0;
        drawPixelSettlement(ctx, pos.x, pos.y, settlement, isSel, hasCrown, t);
      }

      // Layer 6: Ambient Stationed Dragon Patrol Hovering Over Selected Airbase (when not flying away)
      const flight = activeFlightRef.current;
      if (!flight && P.selectedDragon && P.activeSettlement.plane === P.plane) {
        const isNoble = BODY_CATALOG[P.selectedDragon.body].isNoble;
        const orbitAngle = t * 1.45;
        const ox = originPx.x + Math.cos(orbitAngle) * 20;
        const oy = originPx.y - 16 + Math.sin(orbitAngle) * 10;
        const vx = -Math.sin(orbitAngle) * 20;
        const vy = Math.cos(orbitAngle) * 10;
        const pitch = Math.atan2(vy, vx);
        const facing: 1 | -1 = vx < 0 ? -1 : 1;

        if (isNoble) {
          advanceSerpentineHistory(patrolSerp, ox, oy, pitch);
        }

        // Ground shadow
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
          flapPhase: t * 9.5,
          dragon: P.selectedDragon,
          loadout: P.selectedDragonLoadout,
          isCrouching: false,
          jawGlowProgress: 0.15,
          parryShieldActive: false,
          hitFlash: false,
          serpentineHistory: isNoble ? patrolSerp : undefined,
        });
        ctx.restore();
      }

      // Layer 7: Active Cross-Map Dragon Flight (Outbound Sortie / Return Home / Auto-Battle / 2x Ferry!)
      if (flight) {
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

        // Spawn crisp pixel wake sparks behind the flying dragon
        const sparkCount = isFerry ? 3 : 2;
        for (let s = 0; s < sparkCount; s++) {
          const sparkCol = isFerry
            ? s === 0
              ? '#e0f2fe'
              : '#38bdf8'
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
              color: b % 2 === 0 ? '#ffffff' : isFerry ? '#38bdf8' : pal[6],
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
        ctx.strokeStyle = isFerry
          ? 'rgba(56, 189, 248, 0.7)'
          : sample.isReturning
          ? 'rgba(74, 222, 128, 0.75)'
          : 'rgba(250, 204, 21, 0.75)';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([6, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // Update & draw pixel trail sparks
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
          flapPhase: t * 14,
          dragon: flight.dragon,
          loadout: flight.loadout,
          isCrouching: false,
          jawGlowProgress: isFerry ? 0.3 : 0.75,
          parryShieldActive: false,
          hitFlash: false,
          serpentineHistory: isNoble ? flight.serpentineHistory : undefined,
        });
        ctx.restore();

        // Subtle overhead status callout traveling with the dragon
        ctx.save();
        const tag =
          flight.kind === 'FERRY_REBASE'
            ? `2x Ferry · ${flight.dragon.name}`
            : sample.isReturning
            ? `Returning · ${flight.dragon.name}`
            : `Sortie · ${flight.dragon.name}`;
        ctx.font = '700 9.5px "Plus Jakarta Sans", system-ui, sans-serif';
        const tw = ctx.measureText(tag).width + 14;
        const bx = sample.x - tw / 2;
        const by = sample.y - 34;
        ctx.fillStyle = 'rgba(9, 11, 16, 0.92)';
        ctx.fillRect(bx, by, tw, 16);
        ctx.strokeStyle = isFerry ? '#38bdf8' : sample.isReturning ? '#4ade80' : '#facc15';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(bx, by, tw, 16);
        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tag, sample.x, by + 8);
        ctx.restore();

        if (justHitMidpoint && P.onFlightMidpoint) {
          P.onFlightMidpoint(flight.id);
        }
        if (justCompleted && P.onFlightComplete) {
          const doneId = flight.id;
          activeFlightRef.current = null;
          P.onFlightComplete(doneId);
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
            onPanChange({
              x: Math.max(-340, Math.min(340, dragRef.current.startPanX + dx * scale)),
              y: Math.max(-260, Math.min(260, dragRef.current.startPanY + dy * scale)),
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
        const delta = e.deltaY < 0 ? 0.12 : -0.12;
        const next = Math.max(0.75, Math.min(1.6, Number((zoom + delta).toFixed(2))));
        onZoomChange(next);
      }}
    />
  );
};
