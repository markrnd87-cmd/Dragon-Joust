/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dragon-Joust V2 Engine — Pre-Compiled 1D 65,536-Entry (256x256) Alchemical Reaction LUT
 *
 * Compiles all Water-Hub alchemies, Fire/Ice/Venom/Lightning/Void/ShadowPitch/Oil/Lava
 * phase changes, and Layer-1 hazard vs Layer-2 `entityMask` (`DragonSand*`, `Gear*`, `SheepWool`)
 * interactions into a flat O(1) `Uint16Array(65536)` table indexed by `(matA << 8) | matB`.
 */

import {
  CellMat,
  DRAGON_SAND_PROFILES,
  evaluateDragonSandContact,
  ReactionStatusEvent,
  WORKBOOK_REACTIONS,
} from '../../simulation/WorkbookSandMatrix';
import { ColorSlotId } from '../../game/types';

export const UNCHANGED_MAT = 0xff;

export interface ReactionRule {
  id: number;
  actingMat: number;
  neighborMat: number;
  /** Material ID (or 0xFF for unchanged) */
  selfBecomes: number;
  /** Material ID (or 0xFF for unchanged) */
  neighborBecomes: number;
  /** 0..255 (255 = 100% instant reaction) */
  probability: number;
  /** Explosive outward impulse (e.g., Steam/Magma/Fume explosion) */
  spawnVelocityBurst: number;
  /** Blast radius in grid cells for alchemical detonations */
  explosionRadius: number;
  /** If neighbor was in Layer 2 (`entityMask`), damage dealt to the entity */
  entityDamage: number;
  /** Status effect applied when striking a Layer 2 entity */
  statusEffect: ReactionStatusEvent | null;
  /** Optional readable label for combat HUD popups */
  label?: string;
}

/**
 * 65,536-entry flat lookup table: `0` = no reaction; `1..N` = index into `REACTION_RULE_TABLE`.
 */
export const REACTION_LUT = new Uint16Array(65536);

/**
 * Indexed by `ruleId` (`1..N`). Index `0` is a dummy no-op rule.
 */
export const REACTION_RULE_TABLE: ReactionRule[] = [
  {
    id: 0,
    actingMat: 0,
    neighborMat: 0,
    selfBecomes: UNCHANGED_MAT,
    neighborBecomes: UNCHANGED_MAT,
    probability: 0,
    spawnVelocityBurst: 0,
    explosionRadius: 0,
    entityDamage: 0,
    statusEffect: null,
  },
];

export function registerReactionRule(rule: Omit<ReactionRule, 'id'>): number {
  const id = REACTION_RULE_TABLE.length;
  const full: ReactionRule = { ...rule, id };
  REACTION_RULE_TABLE.push(full);
  const key = ((rule.actingMat & 0xff) << 8) | (rule.neighborMat & 0xff);
  REACTION_LUT[key] = id;
  return id;
}

export function lookupV2Reaction(actingMat: number, neighborMat: number): ReactionRule | null {
  const id = REACTION_LUT[((actingMat & 0xff) << 8) | (neighborMat & 0xff)];
  return id > 0 ? REACTION_RULE_TABLE[id] : null;
}

// 1. Import all symmetric and directional world reactions from WORKBOOK_REACTIONS
for (const [key, wb] of WORKBOOK_REACTIONS.entries()) {
  const actingMat = (key >> 8) & 0xff;
  const neighborMat = key & 0xff;
  registerReactionRule({
    actingMat,
    neighborMat,
    selfBecomes: wb.nextSource,
    neighborBecomes: wb.nextTarget,
    probability: 255,
    spawnVelocityBurst: wb.explosionForce ? Math.min(18, Math.round(wb.explosionForce / 24)) : 0,
    explosionRadius: wb.explosionRadius ?? 0,
    entityDamage: wb.explosionRadius ? 14 : wb.statusTarget ? 6 : 0,
    statusEffect: wb.statusTarget ?? null,
    label: wb.reactionLabel,
  });
}

// 2. TimberBough combustion when contacted by Fire, Hellfire, or Lava
for (const fireMat of [CellMat.Fire, CellMat.Hellfire, CellMat.Lava] as const) {
  if (REACTION_LUT[(fireMat << 8) | CellMat.TimberBough] === 0) {
    registerReactionRule({
      actingMat: fireMat,
      neighborMat: CellMat.TimberBough,
      selfBecomes: CellMat.Fire,
      neighborBecomes: CellMat.CinderAsh,
      probability: 96,
      spawnVelocityBurst: 2,
      explosionRadius: 0,
      entityDamage: 0,
      statusEffect: 'BURN',
      label: 'TIMBER IGNITED!',
    });
  }
  if (REACTION_LUT[(CellMat.TimberBough << 8) | fireMat] === 0) {
    registerReactionRule({
      actingMat: CellMat.TimberBough,
      neighborMat: fireMat,
      selfBecomes: CellMat.CinderAsh,
      neighborBecomes: CellMat.Fire,
      probability: 96,
      spawnVelocityBurst: 2,
      explosionRadius: 0,
      entityDamage: 0,
      statusEffect: 'BURN',
      label: 'TIMBER IGNITED!',
    });
  }
}

// 3. VenomAcid corrodes TimberBough into rising ToxicVapor
if (REACTION_LUT[(CellMat.VenomAcid << 8) | CellMat.TimberBough] === 0) {
  registerReactionRule({
    actingMat: CellMat.VenomAcid,
    neighborMat: CellMat.TimberBough,
    selfBecomes: CellMat.ToxicVapor,
    neighborBecomes: CellMat.Empty,
    probability: 160,
    spawnVelocityBurst: 3,
    explosionRadius: 0,
    entityDamage: 0,
    statusEffect: 'CORRODE',
  });
}

// 4. Layer-1 Hazard Particles vs Layer-2 EntityMask (`DragonSand*`, `DragonBody`, `Gear*`, `SheepWool`)
const HAZARD_SOURCES: Array<{
  mat: CellMat;
  transformedMat: number;
  baseDamage: number;
  defaultStatus: ReactionStatusEvent;
}> = [
  { mat: CellMat.Fire, transformedMat: CellMat.Smoke, baseDamage: 8, defaultStatus: 'BURN' },
  { mat: CellMat.Hellfire, transformedMat: CellMat.Fire, baseDamage: 12, defaultStatus: 'BURN' },
  { mat: CellMat.Lava, transformedMat: CellMat.Obsidian, baseDamage: 14, defaultStatus: 'BURN' },
  { mat: CellMat.Frost, transformedMat: CellMat.PackedSnow, baseDamage: 7, defaultStatus: 'CHILL' },
  { mat: CellMat.IcicleShard, transformedMat: CellMat.Frost, baseDamage: 11, defaultStatus: 'CHILL' },
  { mat: CellMat.Lightning, transformedMat: CellMat.Empty, baseDamage: 10, defaultStatus: 'STUN' },
  { mat: CellMat.VenomAcid, transformedMat: CellMat.ToxicVapor, baseDamage: 9, defaultStatus: 'CORRODE' },
  { mat: CellMat.HolyLight, transformedMat: CellMat.Empty, baseDamage: 9, defaultStatus: 'BURN' },
  { mat: CellMat.CelestialLight, transformedMat: CellMat.Empty, baseDamage: 11, defaultStatus: 'BURN' },
  { mat: CellMat.DarkShadow, transformedMat: CellMat.Smoke, baseDamage: 8, defaultStatus: 'DRAIN_FOCUS' },
  { mat: CellMat.ArcaneAether, transformedMat: CellMat.Empty, baseDamage: 9, defaultStatus: 'STUN' },
  { mat: CellMat.GhostMist, transformedMat: CellMat.Empty, baseDamage: 7, defaultStatus: 'CHILL' },
  { mat: CellMat.BoneShrapnel, transformedMat: CellMat.CinderAsh, baseDamage: 10, defaultStatus: 'CORRODE' },
  { mat: CellMat.MoltenSlag, transformedMat: CellMat.CinderAsh, baseDamage: 11, defaultStatus: 'BURN' },
];

// Generic DragonBody (28) reactions
for (const haz of HAZARD_SOURCES) {
  registerReactionRule({
    actingMat: haz.mat,
    neighborMat: CellMat.DragonBody,
    selfBecomes: haz.transformedMat,
    neighborBecomes: UNCHANGED_MAT,
    probability: 255,
    spawnVelocityBurst: 2,
    explosionRadius: 0,
    entityDamage: haz.baseDamage,
    statusEffect: haz.defaultStatus,
  });
}

// Color-Specific DragonSand (32..45) reactions respecting exact Axis-Y elemental immunities & 1.55x weaknesses
const COLOR_KEYS = Object.keys(DRAGON_SAND_PROFILES) as ColorSlotId[];
for (let cIdx = 0; cIdx < COLOR_KEYS.length; cIdx++) {
  const colorId = COLOR_KEYS[cIdx];
  const profile = DRAGON_SAND_PROFILES[colorId];
  const dragonMat = profile.sandMat;

  for (const haz of HAZARD_SOURCES) {
    const contact = evaluateDragonSandContact(haz.mat, colorId);
    if (contact.affinity === 'IMMUNE' || contact.damageMult <= 0) {
      // Immune dragon sand: no entity damage, hazard harmlessly deflects
      continue;
    }
    const scaledDamage = Math.max(1, Math.round(haz.baseDamage * contact.damageMult));
    registerReactionRule({
      actingMat: haz.mat,
      neighborMat: dragonMat,
      selfBecomes: haz.transformedMat,
      neighborBecomes: UNCHANGED_MAT, // Living entity mask remains intact!
      probability: 255,
      spawnVelocityBurst: contact.affinity === 'WEAK' ? 4 : 2,
      explosionRadius: 0,
      entityDamage: scaledDamage,
      statusEffect: contact.status ?? haz.defaultStatus,
    });
  }
}

// Rider Gear Metallurgy vs Layer-1 Hazards (MAT-03 Gold super-conductive vs Lightning, etc.)
registerReactionRule({
  actingMat: CellMat.Lightning,
  neighborMat: CellMat.GearGold,
  selfBecomes: CellMat.Lightning,
  neighborBecomes: UNCHANGED_MAT,
  probability: 255,
  spawnVelocityBurst: 5,
  explosionRadius: 0,
  entityDamage: 16,
  statusEffect: 'SUPER_STUN',
  label: 'GOLD SUPER-CONDUCTION!',
});
registerReactionRule({
  actingMat: CellMat.Lightning,
  neighborMat: CellMat.GearBronze,
  selfBecomes: CellMat.Empty,
  neighborBecomes: UNCHANGED_MAT,
  probability: 255,
  spawnVelocityBurst: 3,
  explosionRadius: 0,
  entityDamage: 11,
  statusEffect: 'STUN',
});
registerReactionRule({
  actingMat: CellMat.Lightning,
  neighborMat: CellMat.GearSilver,
  selfBecomes: CellMat.Empty,
  neighborBecomes: UNCHANGED_MAT,
  probability: 255,
  spawnVelocityBurst: 3,
  explosionRadius: 0,
  entityDamage: 10,
  statusEffect: 'STUN',
});

// Live SheepWool roasting into RoastLamb when hit by Fire, Hellfire, Lava, or Lightning
for (const roastSource of [CellMat.Fire, CellMat.Hellfire, CellMat.Lava, CellMat.Lightning] as const) {
  registerReactionRule({
    actingMat: roastSource,
    neighborMat: CellMat.SheepWool,
    selfBecomes: CellMat.Smoke,
    neighborBecomes: CellMat.RoastLamb,
    probability: 255,
    spawnVelocityBurst: 2,
    explosionRadius: 0,
    entityDamage: 5,
    statusEffect: 'BURN',
    label: 'ROAST LAMB!',
  });
}
