/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon Joust — VS Campaign War-Table Setup & Live Procedural Hex Preview
 *
 * Lets the player roll procedural map seeds, verify >= 10 hex starting lair separation,
 * inspect the semi-random player mainlands, 4 Cardinal Noble Realms, and evenly scattered POIs,
 * and choose 2 Rival NPC Dragon Knight factions before launching the campaign.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ENVIRONMENT_CATALOG, FACTION_TEMPLATES, LAIR_ARCHETYPE_CATALOG } from '../game/catalogs';
import { calculateHexDistance } from '../game/rules';
import { EnvironmentId, FactionId, WorldState } from '../game/types';
import {
  createVsCampaignWorldState,
  PLAYABLE_NPC_FACTIONS,
} from '../game/worldGenerator';

interface VsCampaignSetupModalProps {
  initialSeed?: number;
  initialNpcFactions?: FactionId[];
  onLaunch: (generatedWorld: WorldState) => void;
  onCancel: () => void;
}

const PREVIEW_BIOME_FILL: Record<EnvironmentId | 'SEA', string> = {
  'ENV-01': '#7A2A1A', // Volcanic Caldera
  'ENV-02': '#396E96', // Alpine Glacier
  'ENV-03': '#4D4B63', // Storm Peaks
  'ENV-04': '#2B6936', // Acid Canopy & Marsh
  'ENV-05': '#477836', // Pastoral Heartland
  'ENV-06': '#39555C', // Dragon Graveyard
  'ENV-P01': '#C4A552',
  'ENV-P02': '#7F1D1D',
  SEA: '#0D2238',
};

function drawPreviewHex(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  fill: string,
  stroke?: string
) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const rad = ((60 * i - 30) * Math.PI) / 180;
    const x = cx + r * Math.cos(rad);
    const y = cy + r * Math.sin(rad);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 0.7;
    ctx.stroke();
  }
}

export const VsCampaignSetupModal: React.FC<VsCampaignSetupModalProps> = ({
  initialSeed,
  initialNpcFactions,
  onLaunch,
  onCancel,
}) => {
  const [seed, setSeed] = useState<number>(
    () => initialSeed ?? Math.floor(100000 + Math.random() * 899999)
  );
  const [npcSlotA, setNpcSlotA] = useState<FactionId>(initialNpcFactions?.[0] ?? 'FAC-01');
  const [npcSlotB, setNpcSlotB] = useState<FactionId>(initialNpcFactions?.[1] ?? 'FAC-02');
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const previewWorld = useMemo(
    () =>
      createVsCampaignWorldState({
        seed,
        npcFactions: [npcSlotA, npcSlotB],
      }),
    [seed, npcSlotA, npcSlotB]
  );

  const mortalPoisCount = useMemo(
    () => previewWorld.pois.filter((p) => p.plane === 'Mortal').length,
    [previewWorld]
  );
  const mortalSettlementsCount = useMemo(
    () => previewWorld.settlements.filter((s) => s.plane === 'Mortal').length,
    [previewWorld]
  );

  // Pairwise distance readout for the 3 contenders
  const startPairSummary = useMemo(() => {
    const pos = previewWorld.proceduralMap?.startingPositions;
    if (!pos?.PLAYER || !pos[npcSlotA] || !pos[npcSlotB]) return null;
    const d1 = calculateHexDistance(pos.PLAYER.q, pos.PLAYER.r, pos[npcSlotA]!.q, pos[npcSlotA]!.r);
    const d2 = calculateHexDistance(pos.PLAYER.q, pos.PLAYER.r, pos[npcSlotB]!.q, pos[npcSlotB]!.r);
    const d3 = calculateHexDistance(pos[npcSlotA]!.q, pos[npcSlotA]!.r, pos[npcSlotB]!.q, pos[npcSlotB]!.r);
    return {
      min: Math.min(d1, d2, d3),
      dPlayerA: d1,
      dPlayerB: d2,
      dAB: d3,
    };
  }, [previewWorld, npcSlotA, npcSlotB]);

  // Render live procedural hex map preview canvas
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !previewWorld.proceduralMap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    const cx = W / 2;
    const cy = H / 2;
    const hexR = 9.4;

    ctx.fillStyle = '#070D17';
    ctx.fillRect(0, 0, W, H);

    const toPx = (q: number, r: number) => ({
      x: cx + hexR * (Math.sqrt(3) * q + (Math.sqrt(3) / 2) * r),
      y: cy + hexR * (1.5 * r),
    });

    // 1. Draw all generated Mortal hex tiles
    const tiles = Object.values(previewWorld.proceduralMap.tiles);
    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[i];
      const { x, y } = toPx(tile.q, tile.r);
      const fill = tile.isSeaChannel
        ? PREVIEW_BIOME_FILL.SEA
        : PREVIEW_BIOME_FILL[tile.environmentId];
      const stroke = tile.isSeaChannel
        ? 'rgba(30, 64, 96, 0.35)'
        : tile.realm !== 'Mainland'
        ? 'rgba(252, 228, 156, 0.35)'
        : 'rgba(11, 9, 8, 0.55)';
      drawPreviewHex(ctx, x, y, hexR - 0.35, fill, stroke);
    }

    // 2. Draw separation lines between the 3 starting lairs
    const starts = previewWorld.proceduralMap.startingPositions;
    const startOrder: FactionId[] = ['PLAYER', npcSlotA, npcSlotB];
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(252, 228, 156, 0.4)';
    ctx.lineWidth = 1.1;
    for (let i = 0; i < startOrder.length; i++) {
      for (let j = i + 1; j < startOrder.length; j++) {
        const a = starts[startOrder[i]];
        const b = starts[startOrder[j]];
        if (!a || !b) continue;
        const pa = toPx(a.q, a.r);
        const pb = toPx(b.q, b.r);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    ctx.restore();

    // 3. Draw POIs as crisp brass diamonds
    for (const poi of previewWorld.pois) {
      if (poi.plane !== 'Mortal') continue;
      const { x, y } = toPx(poi.hexQ, poi.hexR);
      ctx.fillStyle = poi.archetypeId === 'POI-09' ? '#FCE49C' : '#D49B2A';
      ctx.beginPath();
      ctx.moveTo(x, y - 3.2);
      ctx.lineTo(x + 3.2, y);
      ctx.lineTo(x, y + 3.2);
      ctx.lineTo(x - 3.2, y);
      ctx.closePath();
      ctx.fill();
    }

    // 4. Draw Settlements & Highlight Player / NPC Starting Lairs
    for (const s of previewWorld.settlements) {
      if (s.plane !== 'Mortal') continue;
      const { x, y } = toPx(s.hexQ, s.hexR);
      const isStart =
        s.id === starts.PLAYER?.settlementId ||
        s.id === starts[npcSlotA]?.settlementId ||
        s.id === starts[npcSlotB]?.settlementId;

      if (isStart) {
        const fac = FACTION_TEMPLATES[s.ownerFactionId];
        ctx.fillStyle = '#070605';
        ctx.beginPath();
        ctx.arc(x, y, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = fac.bannerHex;
        ctx.beginPath();
        ctx.arc(x, y, 6.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FCE49C';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        const tag = s.ownerFactionId === 'PLAYER' ? 'YOU' : s.ownerFactionId === npcSlotA ? 'NPC 1' : 'NPC 2';
        ctx.font = '700 9px "Cinzel", Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#070605';
        ctx.fillRect(x - 19, y - 21, 38, 12);
        ctx.strokeStyle = fac.bannerHex;
        ctx.lineWidth = 1;
        ctx.strokeRect(x - 19, y - 21, 38, 12);
        ctx.fillStyle = '#FCE49C';
        ctx.fillText(tag, x, y - 12);
      } else if (LAIR_ARCHETYPE_CATALOG[s.archetypeId].isCastle) {
        ctx.fillStyle = '#070605';
        ctx.fillRect(x - 4.5, y - 4.5, 9, 9);
        ctx.fillStyle = '#FCE49C';
        ctx.fillRect(x - 3, y - 3, 6, 6);
      } else {
        ctx.fillStyle = s.archetypeId === 'LAIR-M01' ? '#87C4D8' : '#E6C985';
        ctx.fillRect(x - 2.5, y - 2.5, 5, 5);
      }
    }

    // 5. Cardinal Noble Realm compass headers
    ctx.font = '700 10px "Cinzel", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#87C4D8';
    ctx.fillText('NORTH · LINNORM GLACIER', cx, 16);
    ctx.fillStyle = '#88C478';
    ctx.fillText('SOUTH · SEA DRAGON ATOLLS', cx, H - 8);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#FCE49C';
    ctx.fillText('EAST · CLOUD LUNG', W - 10, cy + 4);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#E08A54';
    ctx.fillText('WEST · SUN SERPENT', 10, cy + 4);
  }, [previewWorld, npcSlotA, npcSlotB]);

  const handleRerollSeed = () => {
    setSeed((prev) => {
      const next = Math.floor(100000 + Math.random() * 899999);
      return next === prev ? prev + 137 : next;
    });
  };

  const cycleNpc = (slot: 'A' | 'B', dir: 1 | -1) => {
    const current = slot === 'A' ? npcSlotA : npcSlotB;
    const other = slot === 'A' ? npcSlotB : npcSlotA;
    const pool = PLAYABLE_NPC_FACTIONS;
    let idx = pool.indexOf(current);
    for (let step = 0; step < pool.length; step++) {
      idx = (idx + dir + pool.length) % pool.length;
      if (pool[idx] !== other) {
        if (slot === 'A') setNpcSlotA(pool[idx]);
        else setNpcSlotB(pool[idx]);
        return;
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(11, 9, 8, 0.9)' }}
      data-testid="vs-campaign-setup-modal"
    >
      <div className="w-full max-w-5xl p-5 dj-panel space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#8C6216]/60 pb-3">
          <div>
            <span className="dj-header-label text-[10px] block">
              PROCEDURAL REALM GENERATOR · 3-CONTENDER WAR TABLE
            </span>
            <h2 className="dj-title-crest text-xl text-[#FCE49C]">
              VS CAMPAIGN — RIVAL DRAGON KNIGHTS
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <span className="dj-header-label text-[10px]">SEED</span>
            <input
              type="number"
              value={seed}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                if (!Number.isNaN(v)) setSeed(Math.abs(v));
              }}
              className="w-28 px-2.5 py-1 text-xs dj-inset text-[#FCE49C] tabular-nums border border-[#8C6216] focus:outline-none focus:border-[#FCE49C]"
              aria-label="Procedural World Seed"
            />
            <button
              type="button"
              onClick={handleRerollSeed}
              className="dj-pennant-spear dj-pennant-sky text-xs"
            >
              Re-roll Map
            </button>
          </div>
        </div>

        {/* Main 2-Column Stage & Configuration */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Left: Live Procedural Hex Map Preview */}
          <div className="lg:col-span-7 flex flex-col justify-between p-3 dj-inset space-y-2.5">
            <div className="flex items-center justify-between text-xs text-[#E6C985]">
              <span className="dj-header-label text-[10px]">
                MORTAL HEX CONTINENTS &amp; CARDINAL NOBLE REALMS
              </span>
              <span className="tabular-nums text-[11px] text-[#FCE49C]">
                MIN START GAP: {startPairSummary?.min ?? 10} HEXES
              </span>
            </div>

            <div className="relative w-full flex items-center justify-center bg-[#070D17] border border-[#8C6216]/50">
              <canvas
                ref={previewCanvasRef}
                width={520}
                height={420}
                className="w-full h-auto max-h-[380px] object-contain"
                aria-label="Procedural VS Campaign World Map Preview"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#E6C985] tabular-nums">
              <span>3 Player Mainlands</span>
              <span>·</span>
              <span>4 Cardinal Noble Realms</span>
              <span>·</span>
              <span>{mortalSettlementsCount} Lairs &amp; Castles</span>
              <span>·</span>
              <span>{mortalPoisCount} Evenly Scattered POIs</span>
            </div>
          </div>

          {/* Right: Rival NPC Dragon Knights & Rules Summary */}
          <div className="lg:col-span-5 flex flex-col justify-between space-y-3">
            <div className="space-y-2.5">
              <span className="dj-header-label text-[10px] block">
                ACTIVE CONTENDERS (1 HUMAN + 2 NPC DRAGON KNIGHTS)
              </span>

              {/* Human Player Row */}
              <div className="p-2.5 dj-plate-notched border-[#FCE49C]">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-block w-3 h-3 border border-[#FCE49C]"
                      style={{ backgroundColor: FACTION_TEMPLATES.PLAYER.bannerHex }}
                    />
                    <span className="text-xs font-bold text-[#FCE49C]">
                      YOU · {FACTION_TEMPLATES.PLAYER.knightName}
                    </span>
                  </div>
                  <span className="text-[11px] text-[#E6C985]">
                    {FACTION_TEMPLATES.PLAYER.name}
                  </span>
                </div>
                <div className="text-[11px] text-[#9E927E] mt-1">
                  Own Mainland · Starting Aerie + 3 Dragons + Royal Court
                </div>
              </div>

              {/* Rival NPC 1 Selector */}
              {[
                { label: 'NPC RIVAL 1', slot: 'A' as const, facId: npcSlotA, dist: startPairSummary?.dPlayerA },
                { label: 'NPC RIVAL 2', slot: 'B' as const, facId: npcSlotB, dist: startPairSummary?.dPlayerB },
              ].map((entry) => {
                const tmpl = FACTION_TEMPLATES[entry.facId];
                const homeBiome = ENVIRONMENT_CATALOG[tmpl.homeEnv].name;
                return (
                  <div key={entry.slot} className="p-2.5 dj-plate-notched space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="inline-block w-3 h-3 border border-[#070605] shrink-0"
                          style={{ backgroundColor: tmpl.bannerHex }}
                        />
                        <span className="text-xs font-bold text-[#F4EDE0] truncate">
                          {entry.label}: {tmpl.knightName}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => cycleNpc(entry.slot, -1)}
                          className="px-2 py-0.5 text-xs dj-inset text-[#FCE49C] border border-[#8C6216] hover:border-[#FCE49C] cursor-pointer"
                          aria-label={`Previous ${entry.label}`}
                        >
                          ◀
                        </button>
                        <button
                          type="button"
                          onClick={() => cycleNpc(entry.slot, 1)}
                          className="px-2 py-0.5 text-xs dj-inset text-[#FCE49C] border border-[#8C6216] hover:border-[#FCE49C] cursor-pointer"
                          aria-label={`Next ${entry.label}`}
                        >
                          ▶
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#9E927E] tabular-nums">
                      <span>
                        {tmpl.name} · {homeBiome}
                      </span>
                      <span className="text-[#E6C985]">
                        {entry.dist ?? 10} hexes from you
                      </span>
                    </div>
                  </div>
                );
              })}

              {/* Campaign Rules Summary */}
              <div className="p-3 dj-inset text-xs text-[#E6C985] space-y-1.5 leading-relaxed">
                <div className="dj-header-label text-[10px]">
                  SYMMETRICAL VS CAMPAIGN RULES
                </div>
                <div>
                  Both NPC Dragon Knights obey identical Return Range, 2× Ferry, Breeding, Belly Hoard, and Two-Key Crown rules as you.
                </div>
                <div>
                  <strong className="text-[#FCE49C]">Victory:</strong> Eliminate both rival Dragon Knights or command <strong className="text-[#FCE49C]">3 Sovereign Crowns</strong>.
                </div>
              </div>
            </div>

            {/* Footer Action Buttons */}
            <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#8C6216]/50">
              <button
                type="button"
                onClick={onCancel}
                className="dj-pennant-spear dj-pennant-slate text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="launch-vs-campaign-btn"
                onClick={() => onLaunch(previewWorld)}
                className="dj-pennant-spear dj-pennant-brass text-xs"
              >
                Launch VS Campaign
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
