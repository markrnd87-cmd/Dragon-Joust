/**
 * Dragon Joust — v3.1 Prism Verification Invariants Unit Tests (P1 through P13)
 * Run via: npx --yes tsx --test src/game/rules.test.ts
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bondRoyalToDragon,
  buildDynamicPlanarGarrison,
  buildOrderedGauntletWaves,
  calculateCastleWeeklyTax,
  calculateDragonMaxHp,
  calculateDragonScale,
  calculateHexDistance,
  calculateReturnHexRange,
  calculateStomachCapacity,
  createDeterministicRng,
  regurgitateMonsterIntoSettlement,
  relocateCrownAtomically,
  resolveDeterministicAutoBattle,
  resolveDragonPermadeathBoneDrop,
  revertRecapturedRoyal,
  severBondOnDragonDeath,
  spliceDragonGenetics,
  transformRemainsToPlanarDragon,
  validateBreedingAttempt,
  verifyCrownUniqueness,
} from './rules';
import {
  CrownArtifact,
  DragonEntity,
  LairOrCastle,
  MonsterEntity,
  RiderLoadout,
  RoyalPerson,
} from './types';

function makeTestDragon(overrides: Partial<DragonEntity> = {}): DragonEntity {
  return {
    id: 'drg-1',
    name: 'Ignis',
    factionId: 'PLAYER',
    level: 1,
    xp: 0,
    hp: 110,
    maxHp: 110,
    body: 'X-C02',
    color: 'Y-C01',
    head: 'Z-01',
    propulsion: 'W-W01',
    dormantColor: 'Y-C02',
    dormantPropulsion: 'W-A01',
    stomachCargo: [],
    bondedRoyalId: null,
    breedingCooldownDays: 0,
    catalystGemDigested: null,
    catalystIngotDigested: false,
    hasFlownThisTurn: false,
    ...overrides,
  };
}

function makeTestSettlement(overrides: Partial<LairOrCastle> = {}): LairOrCastle {
  return {
    id: 'lair-1',
    name: 'Highland Aerie',
    archetypeId: 'LAIR-01',
    environmentId: 'ENV-03',
    plane: 'Mortal',
    cardinalRealm: 'Mainland',
    hexQ: 0,
    hexR: 0,
    ownerFactionId: 'PLAYER',
    linkedCrownId: null,
    garrisonDragons: [],
    monsterDefenders: [],
    hatcheryEggs: [],
    hatcheryUpgraded: false,
    sheepCount: 4,
    hostages: [],
    royalCourt: [],
    cryptRemains: [],
    treasury: {
      bronzeCoins: 50,
      silverCoins: 60,
      goldCoins: 10,
      bronzeIngots: 2,
      silverIngots: 2,
      goldIngots: 1,
      bulkDragonBone: 4,
      gems: {
        'GEM-01': 2,
        'GEM-02': 1,
        'GEM-03': 1,
        'GEM-04': 0,
        'GEM-05': 1,
        'GEM-06': 1,
        'GEM-07': 1,
        'GEM-08': 0,
      },
      ingredients: {
        'ING-01': 2,
        'ING-02': 2,
        'ING-03': 2,
        'ING-04': 2,
      },
    },
    forgedToday: false,
    ...overrides,
  };
}

test('Section 1.2: Level-to-Size Growth formulas (Scale, Stomach, Range)', () => {
  assert.equal(calculateDragonScale(1), 0.65);
  assert.equal(calculateDragonScale(10), 1.64);

  const wyvernLv1 = makeTestDragon({ body: 'X-C03', head: 'Z-01', level: 1 });
  assert.equal(calculateStomachCapacity(wyvernLv1), 8);

  const linnormLv10 = makeTestDragon({ body: 'X-N04', head: 'Z-03', level: 10 });
  // Base 22 + 4*(9) + 6 (Heavy Maw) = 64
  assert.equal(calculateStomachCapacity(linnormLv10), 64);
});

test('P1: Bone & Afterlife Conservation — Living drops once; Skeleton/Angel/Demon drop 0 bones', () => {
  const living = makeTestDragon({ level: 5 });
  const firstDeath = resolveDragonPermadeathBoneDrop(living);
  assert.ok(firstDeath.droppedRemains);
  assert.equal(firstDeath.droppedRemains.weight, 4 + 5 * 2);

  // Attempting to drop again from already dropped dragon returns null
  const secondDrop = resolveDragonPermadeathBoneDrop(firstDeath.deadDragon);
  assert.equal(secondDrop.droppedRemains, null);

  // Skeleton, Angel, Demon leave 0 bones
  for (const state of ['Y-M01', 'Y-P01', 'Y-P02'] as const) {
    const afterlifeDragon = makeTestDragon({ color: state, level: 8 });
    const res = resolveDragonPermadeathBoneDrop(afterlifeDragon);
    assert.equal(res.droppedRemains, null);
  }
});

test('P2 & P3: Crown Uniqueness and Two-Key Castle Taxation', () => {
  const crowns: CrownArtifact[] = [
    {
      id: 'crown-main',
      name: 'Sun-Crown of Heartland',
      linkedCastleId: 'castle-1',
      isPlanar: false,
      isCardinalNoble: false,
      location: {
        type: 'WORN',
        holderType: 'KNIGHT',
        holderId: 'k-1',
        factionId: 'PLAYER',
        settlementId: 'castle-1',
      },
    },
  ];
  assert.equal(verifyCrownUniqueness(crowns), true);

  const castle = makeTestSettlement({
    id: 'castle-1',
    archetypeId: 'LAIR-05',
    ownerFactionId: 'PLAYER',
    linkedCrownId: 'crown-main',
  });

  // 100% tax when worn inside linked Castle by owning faction
  assert.equal(calculateCastleWeeklyTax(castle, crowns), 120);

  // 50% tax when stored in a Vault by owning faction
  const vaultedCrowns = relocateCrownAtomically(crowns, 'crown-main', {
    type: 'VAULT',
    settlementId: 'lair-1',
    factionId: 'PLAYER',
  });
  assert.equal(calculateCastleWeeklyTax(castle, vaultedCrowns), 60);

  // 0% tax when held by rival faction or stolen by Wild Dragon POI
  const stolenCrowns = relocateCrownAtomically(crowns, 'crown-main', {
    type: 'WILD_POI',
    poiId: 'poi-roost-1',
    hexQ: 3,
    hexR: -2,
  });
  assert.equal(calculateCastleWeeklyTax(castle, stolenCrowns), 0);
});

test('P4: Garrison Cap & Slot Order with Stationed Dragon Knight in Final Wave', () => {
  const d1 = makeTestDragon({ id: 'd1', name: 'Scout', level: 2, maxHp: 110 });
  const d2 = makeTestDragon({ id: 'd2', name: 'Titan', level: 7, maxHp: 280 });
  const d3 = makeTestDragon({ id: 'd3', name: 'Guard', level: 4, maxHp: 160 });

  const lair = makeTestSettlement({
    garrisonDragons: [d1, d2, d3],
  });

  const dummyLoadout: RiderLoadout = {
    helmet: 'H-01',
    helmetMaterial: 'MAT-02',
    equippedCrownId: null,
    armour: 'A-01',
    armourMaterial: 'MAT-02',
    weapon: 'WP-01',
    weaponMaterial: 'MAT-02',
    leftHandForm: 'LH-01',
    leftHandElement: 'Fire',
    leftHandMaterial: 'MAT-02',
  };

  const waves = buildOrderedGauntletWaves(lair, {
    name: 'Sir Aldric',
    loadout: dummyLoadout,
    woundedTurns: 0,
  });

  assert.equal(waves.length, 3);
  // d2 (Titan, Lv7) is the strongest dragon and should be moved to Wave 3 with Sir Aldric riding it
  assert.equal(waves[0].dragon.id, 'd1');
  assert.equal(waves[1].dragon.id, 'd3');
  assert.equal(waves[2].dragon.id, 'd2');
  assert.equal(waves[2].riderType, 'DRAGON_KNIGHT');
});

test('P5 & P6: Castle No-Breeding Boundary & Afterlife Sterility + Noble Propulsion', () => {
  const sire = makeTestDragon({ id: 'sire' });
  const dam = makeTestDragon({ id: 'dam' });

  const castle = makeTestSettlement({ archetypeId: 'LAIR-05' });
  const castleCheck = validateBreedingAttempt(castle, sire, dam);
  assert.equal(castleCheck.valid, false);

  const naturalLair = makeTestSettlement({ archetypeId: 'LAIR-01' });
  const validCheck = validateBreedingAttempt(naturalLair, sire, dam);
  assert.equal(validCheck.valid, true);

  // Sterile Skeleton rejected
  const skeletonSire = makeTestDragon({ id: 'skel', color: 'Y-M01' });
  const sterileCheck = validateBreedingAttempt(naturalLair, skeletonSire, dam);
  assert.equal(sterileCheck.valid, false);

  // Consecrating a Wingless Noble dragon preserves its Noble body (wingless loop mode)
  const nobleDragon = makeTestDragon({
    id: 'noble-east',
    body: 'X-N01',
    propulsion: 'W-A01',
    level: 8,
  });
  const { droppedRemains } = resolveDragonPermadeathBoneDrop(nobleDragon);
  assert.ok(droppedRemains);
  const { planarDragon, gemRewardCount } = transformRemainsToPlanarDragon(
    droppedRemains,
    'Y-P01',
    'PLAYER'
  );
  assert.equal(planarDragon.body, 'X-N01');
  assert.equal(planarDragon.color, 'Y-P01');
  assert.equal(gemRewardCount, 3); // Level 8+ rewards 3 Holy Gems
});

test('P7 & P8: Stomach Weight Penalty, Star Void Immunity & Hex Range Bound', () => {
  const regularDragon = makeTestDragon({
    body: 'X-C02',
    level: 1,
    stomachCargo: [{ id: 'c1', kind: 'METAL', metalId: 'MET-06', name: 'Gold Ingot', weight: 7, quantity: 2 }],
  });
  const unloadedDragon = makeTestDragon({ body: 'X-C02', level: 1, stomachCargo: [] });
  const starVoidDragon = makeTestDragon({
    body: 'X-C02',
    color: 'Y-M02',
    level: 1,
    stomachCargo: [{ id: 'c1', kind: 'METAL', metalId: 'MET-06', name: 'Gold Ingot', weight: 7, quantity: 2 }],
  });

  const baseRange = calculateReturnHexRange(unloadedDragon);
  const loadedRange = calculateReturnHexRange(regularDragon);
  const voidRange = calculateReturnHexRange(starVoidDragon);

  assert.ok(loadedRange < baseRange, 'Heavy cargo should reduce Return Hex Range');
  assert.equal(voidRange, baseRange, 'Star Void dragon ignores cargo weight range penalty');
  assert.equal(calculateHexDistance(0, 0, 3, -1), 3);
});

test('P9: 1:1 Dynasty Bond, Atomic Severance & Recapture Reversion', () => {
  const dummyLoadout: RiderLoadout = {
    helmet: 'H-REG-01',
    helmetMaterial: 'MAT-02',
    equippedCrownId: null,
    armour: 'A-03',
    armourMaterial: 'MAT-02',
    weapon: 'WP-04',
    weaponMaterial: 'MAT-02',
    leftHandForm: 'LH-02',
    leftHandElement: 'Arcane',
    leftHandMaterial: 'MAT-02',
  };
  const princess: RoyalPerson = {
    id: 'roy-1',
    name: 'Princess Aurelia',
    gender: 'F',
    rank: 'BIO-03',
    originFactionId: 'FAC-01',
    currentFactionId: 'PLAYER',
    isForceWed: true,
    isHostage: false,
    maturationDaysRemaining: 0,
    spouseId: 'roy-2',
    bondedDragonId: null,
    isGovernor: false,
    woundedTurns: 0,
    hasTiara: true,
    loadout: dummyLoadout,
  };
  const mount = makeTestDragon({ id: 'drg-99' });

  const { updatedRoyal, updatedDragon } = bondRoyalToDragon(princess, mount);
  assert.equal(updatedRoyal.bondedDragonId, 'drg-99');
  assert.equal(updatedDragon.bondedRoyalId, 'roy-1');

  // Sever on permadeath
  const afterDeath = severBondOnDragonDeath([updatedRoyal], 'drg-99');
  assert.equal(afterDeath[0].bondedDragonId, null);

  // Recapture reversion when FAC-01 recaptures their force-wed Princess
  const reverted = revertRecapturedRoyal(afterDeath[0], 'FAC-01');
  assert.equal(reverted.currentFactionId, 'FAC-01');
  assert.equal(reverted.isForceWed, false);
  assert.equal(reverted.isHostage, false);
});

test('P10: Dynamic Planar Top-4 Roster assigns Dragon God / Draco Diablo to Wave 4', () => {
  const consecrated = [
    makeTestDragon({ id: 'a1', level: 9, color: 'Y-P01', maxHp: calculateDragonMaxHp('X-C02', 9) }),
    makeTestDragon({ id: 'a2', level: 6, color: 'Y-P01', maxHp: calculateDragonMaxHp('X-C02', 6) }),
  ];
  const roster = buildDynamicPlanarGarrison('Heaven', consecrated);
  assert.equal(roster.length, 4);
  // Weakest to strongest: 2 backfilled Level 4 guardians, then Level 6, then Level 9 Dragon God in Wave 4
  assert.equal(roster[0].level, 4);
  assert.equal(roster[1].level, 4);
  assert.equal(roster[2].level, 6);
  assert.equal(roster[3].level, 9);
  assert.equal(roster[3].specialTitle, 'Dragon God');
});

test('P12: Deterministic Auto-Battle Replay produces bit-identical outcomes', () => {
  const attacker = makeTestDragon({ level: 5, hp: 198, maxHp: 198 });
  const def = [makeTestDragon({ id: 'wild-1', level: 2, hp: 110, maxHp: 110 })];
  const loot = [{ id: 's1', kind: 'SHEEP' as const, name: 'Sheep', weight: 3 as const }];

  const runA = resolveDeterministicAutoBattle({
    seed: 424242,
    attackerDragon: attacker,
    attackerLoadout: null,
    defenderDragons: def,
    defenderMonsters: [],
    availableLoot: loot,
  });

  const runB = resolveDeterministicAutoBattle({
    seed: 424242,
    attackerDragon: attacker,
    attackerLoadout: null,
    defenderDragons: def,
    defenderMonsters: [],
    availableLoot: loot,
  });

  assert.deepEqual(runA, runB);
  assert.equal(runA.victory, true);
});

test('P13: Monster Cap, Atomic Banner Flip & Even Wave Spread', () => {
  const d1 = makeTestDragon({ id: 'd1' });
  const d2 = makeTestDragon({ id: 'd2' });
  let lair = makeTestSettlement({
    ownerFactionId: 'PLAYER',
    garrisonDragons: [d1, d2],
    monsterDefenders: [],
  });

  const makeWildMonster = (id: string): MonsterEntity => ({
    id,
    typeId: 'M-T01',
    name: 'Pterodactyl',
    primaryColor: 'Y-C04',
    bannerFactionId: 'NEUTRAL',
    assignedWaveSlot: 1,
    weight: 4,
    hp: 55,
    maxHp: 55,
    isBoss: false,
  });

  const r1 = regurgitateMonsterIntoSettlement(lair, makeWildMonster('m1'));
  assert.equal(r1.accepted, true);
  assert.equal(r1.updatedSettlement.monsterDefenders[0].bannerFactionId, 'PLAYER');
  assert.equal(r1.updatedSettlement.monsterDefenders[0].assignedWaveSlot, 1);

  const r2 = regurgitateMonsterIntoSettlement(r1.updatedSettlement, makeWildMonster('m2'));
  assert.equal(r2.accepted, true);
  assert.equal(r2.updatedSettlement.monsterDefenders[1].assignedWaveSlot, 2); // Even spread across 2 occupied dragon slots
});

test('PixelFX Domain Mapping Invariant: All 14 Dragon Colors, 8 Environments, POIs, Lairs & Weapons resolve to live pixelfx modules', async () => {
  const { createFrame, createFx, composite } = await import('pixelfx');
  const {
    DRAGON_COLOR_PIXELFX,
    ENVIRONMENT_PIXELFX,
    LAIR_PIXELFX,
    PIXELFX_EFFECTS,
    POI_PIXELFX,
    WEAPON_PIXELFX,
  } = await import('./pixelfxMaps');

  assert.ok(Object.keys(PIXELFX_EFFECTS).length >= 240, 'Full 244 pixelfx catalog loaded');

  for (const [colorId, profile] of Object.entries(DRAGON_COLOR_PIXELFX)) {
    assert.ok(PIXELFX_EFFECTS[profile.breathFxId], `Missing breathFxId for ${colorId}`);
    assert.ok(PIXELFX_EFFECTS[profile.impactFxId], `Missing impactFxId for ${colorId}`);
    assert.ok(PIXELFX_EFFECTS[profile.auraFxId], `Missing auraFxId for ${colorId}`);

    const frame = createFrame(120, 80);
    const fx = createFx(PIXELFX_EFFECTS[profile.breathFxId], {
      x: 40,
      y: 45,
      palette: profile.palette,
    });
    fx.update(0.05);
    fx.draw(frame);
    const out = new Uint8ClampedArray(120 * 80 * 4);
    composite(frame, out, null);
    let nonZero = 0;
    for (let i = 3; i < out.length; i += 4) {
      if (out[i] > 0) nonZero++;
    }
    assert.ok(nonZero > 0, `PixelFX breath ${profile.breathFxId} rendered 0 pixels for ${colorId}`);
  }

  for (const envProfile of Object.values(ENVIRONMENT_PIXELFX)) {
    assert.ok(PIXELFX_EFFECTS[envProfile.weatherFxId]);
    assert.ok(PIXELFX_EFFECTS[envProfile.hazardFxId]);
  }
  for (const fxId of Object.values(POI_PIXELFX)) {
    assert.ok(PIXELFX_EFFECTS[fxId]);
  }
  for (const fxId of Object.values(LAIR_PIXELFX)) {
    assert.ok(PIXELFX_EFFECTS[fxId]);
  }
  for (const fxId of Object.values(WEAPON_PIXELFX)) {
    assert.ok(PIXELFX_EFFECTS[fxId]);
  }
});

test('PixelFX 3D IK Rigging & Snake.io Serpentine Loop Path-Following Invariant', async () => {
  const { posed, skeleton } = await import('pixelfx');
  const {
    advanceSerpentineHistory,
    createSerpentineHistory,
    NOBLE_SPINE_JOINT_COUNT,
    sampleSerpentineSpine,
    shiftSerpentineHistory,
    solveIk3D,
  } = await import('./dragonRig');

  // 1. Verify PixelFX 3D IK Rider pose and skeleton solver
  const riderPose = {
    y: -2,
    crouch: 4,
    lean: 3,
    fx: 10,
    fy: -20,
    bx: 5,
    by: -19,
    ffx: 3,
    ffy: -7,
    fbx: -2,
    fby: -7,
    weapon: 'spear' as const,
    sa: 0.15,
  };
  const pr = posed(riderPose);
  const sk = skeleton(riderPose);
  assert.ok(pr.n > 150, 'PixelFX 3D rider rig rasterizes voxel silhouette');
  assert.ok(Array.isArray(sk.joints.head) && sk.joints.head.length === 3);
  assert.ok(Array.isArray(sk.joints.handN) && sk.joints.handN.length === 3);
  assert.ok(Array.isArray(sk.joints.handF) && sk.joints.handF.length === 3);

  // 2. Verify 2-bone 3D Dragon Limb IK solver
  const limb = solveIk3D([0, 0, 0], [6, 8, 0], 6, 6, [1, 0, 0]);
  const d1 = Math.hypot(limb.joint[0], limb.joint[1], limb.joint[2]);
  const d2 = Math.hypot(
    limb.end[0] - limb.joint[0],
    limb.end[1] - limb.joint[1],
    limb.end[2] - limb.joint[2]
  );
  assert.ok(Math.abs(d1 - 6) < 0.15, 'Upper limb bone preserves length L1');
  assert.ok(Math.abs(d2 - 6) < 0.15, 'Lower limb bone preserves length L2');

  // 3. Verify Snake.io Circular Loop Path-Following Spine Invariant
  const cx = 300;
  const cy = 200;
  const loopR = 60;
  const spacing = 8;
  const history = createSerpentineHistory(cx + loopR, cy, Math.PI / 2, spacing);

  // Fly the head around a 270-degree circular loop
  let headX = cx + loopR;
  let headY = cy;
  let headAngle = Math.PI / 2;
  const steps = 90;
  for (let i = 1; i <= steps; i++) {
    const theta = (i / steps) * (Math.PI * 1.5);
    headX = cx + Math.cos(theta) * loopR;
    headY = cy + Math.sin(theta) * loopR;
    headAngle = theta + Math.PI / 2;
    advanceSerpentineHistory(history, headX, headY, headAngle);
  }

  const spine = sampleSerpentineSpine(
    history,
    headX,
    headY,
    headAngle,
    spacing,
    NOBLE_SPINE_JOINT_COUNT,
    0,
    0 // 0 slither amplitude to test exact geometric loop tracking
  );

  assert.equal(spine.length, NOBLE_SPINE_JOINT_COUNT);
  assert.ok(Math.hypot(spine[0].x - headX, spine[0].y - headY) < 1e-4, 'Head joint anchored at head');

  // Every trailing vertebra must lie along the circular loop trajectory at radius ~ loopR
  for (let k = 1; k < spine.length; k++) {
    const distFromCenter = Math.hypot(spine[k].x - cx, spine[k].y - cy);
    assert.ok(
      Math.abs(distFromCenter - loopR) < 3.5,
      `Vertebra ${k} follows circular loop radius (${distFromCenter.toFixed(2)} vs ${loopR})`
    );
    const interJointDist = Math.hypot(
      spine[k].x - spine[k - 1].x,
      spine[k].y - spine[k - 1].y
    );
    assert.ok(
      Math.abs(interJointDist - spacing) < 1.5,
      `Vertebra ${k} maintains snake.io segment spacing (${interJointDist.toFixed(2)} vs ${spacing})`
    );
  }

  // 4. Verify Wrap-Safe Continuity when crossing arena screen edge (+1200px)
  shiftSerpentineHistory(history, 1200, 0);
  const wrappedSpine = sampleSerpentineSpine(
    history,
    headX + 1200,
    headY,
    headAngle,
    spacing,
    NOBLE_SPINE_JOINT_COUNT,
    0,
    0
  );
  for (let k = 1; k < wrappedSpine.length; k++) {
    const interDist = Math.hypot(
      wrappedSpine[k].x - wrappedSpine[k - 1].x,
      wrappedSpine[k].y - wrappedSpine[k - 1].y
    );
    assert.ok(interDist < spacing * 1.25, 'No screen-spanning stretch across horizontal wrap');
  }
});

test('WorkbookSandMatrix Cellular Falling-Sand, Metallurgy Reactions, DDA Wrap & Physical Sprite Pixels', async () => {
  const { createFrame } = await import('pixelfx');
  const {
    CELL_OWNER_ENEMY,
    CELL_OWNER_NEUTRAL,
    CELL_OWNER_PLAYER,
    CellMat,
    packCell,
    unpackClock,
    unpackLife,
    unpackMat,
    unpackOwner,
    reactionKey,
    WORKBOOK_REACTIONS,
    WorkbookSandMatrix,
  } = await import('../simulation/WorkbookSandMatrix');

  // 1. Verify 32-bit cell packing & unpacking invariants
  const cell = packCell(CellMat.GearGold, CELL_OWNER_PLAYER, 210, 1);
  assert.equal(unpackMat(cell), CellMat.GearGold);
  assert.equal(unpackOwner(cell), CELL_OWNER_PLAYER);
  assert.equal(unpackLife(cell), 210);
  assert.equal(unpackClock(cell), 1);

  // 2. Verify O(1) WORKBOOK_REACTIONS metallurgy & elemental table
  const fireIceRule = WORKBOOK_REACTIONS.get(reactionKey(CellMat.Fire, CellMat.RimeIce));
  assert.ok(fireIceRule);
  assert.equal(fireIceRule.nextSource, CellMat.Steam);
  assert.equal(fireIceRule.nextTarget, CellMat.SeaWater);

  const lightningGoldRule = WORKBOOK_REACTIONS.get(reactionKey(CellMat.Lightning, CellMat.GearGold));
  assert.ok(lightningGoldRule);
  assert.equal(lightningGoldRule.statusTarget, 'SUPER_STUN', 'MAT-03 Gold Gear triggers SUPER_STUN on Lightning hit');

  const lightningBoneRule = WORKBOOK_REACTIONS.get(reactionKey(CellMat.Lightning, CellMat.GearDragonBone));
  assert.ok(lightningBoneRule);
  assert.equal(lightningBoneRule.statusTarget, undefined, 'MAT-04 Dragon Bone is electrically insulated');

  const acidBoneRule = WORKBOOK_REACTIONS.get(reactionKey(CellMat.VenomAcid, CellMat.GearDragonBone));
  assert.ok(acidBoneRule);
  assert.equal(acidBoneRule.nextTarget, CellMat.GearDragonBone, 'MAT-04 Dragon Bone resists VenomAcid');
  assert.equal(acidBoneRule.statusTarget, undefined);

  // 3. Verify LH-03 Vertical Staff blocked by TimberBough canopy unless Ghost (GEM-08)
  const sand = new WorkbookSandMatrix(300, 170, 2026);
  const ledges = [{ x: 120, y: 200, w: 200, h: 16, cracked: false }];
  sand.initBiomeArena('ENV-04', ledges); // ENV-04 uses TimberBough ledges (gx = 30..80, gy = 50..53)

  // Fire LH-03 at arenaX = 56 (gx = 14) with facing = 1 -> colX = 14 + 36 = 50
  // Frost strikes from ceiling (y = 4 downward) and hits TimberBough at y = 50
  sand.emitLeftHandRelic({
    form: 'LH-03',
    element: 'Frost',
    arenaX: 56,
    arenaY: 300,
    facing: 1,
    dragonScale: 1,
    animTime: 0,
    owner: CELL_OWNER_PLAYER,
  });
  assert.equal(
    sand.getMat(50, 75),
    CellMat.Empty,
    'Non-Ghost LH-03 Vertical Staff is blocked below TimberBough canopy'
  );

  // Ghost LH-03 (GEM-08) phases through TimberBough canopy
  sand.emitLeftHandRelic({
    form: 'LH-03',
    element: 'Ghost',
    arenaX: 56,
    arenaY: 300,
    facing: 1,
    dragonScale: 1,
    animTime: 0,
    owner: CELL_OWNER_PLAYER,
  });
  assert.equal(
    sand.getMat(50, 75),
    CellMat.GhostMist,
    'Ghost LH-03 Vertical Staff phases straight through TimberBough canopy'
  );

  // 4. Verify Z-02 Screen-Wrapping DDA Raycast Beam & Arcane/Ghost Solid-Terrain Piercing
  const wrapSand = new WorkbookSandMatrix(300, 170, 99);
  // Place a solid Basalt wall at gx = 10, gy = 40
  wrapSand.setCell(10, 40, CellMat.Basalt, CELL_OWNER_NEUTRAL, 255);
  // Fire Z-02 beam from gx = 290, gy = 40 rightward (aimAngle = 0) with Arcane (Y-R03)
  wrapSand.emitDragonBreath({
    headSlot: 'Z-02',
    primaryColor: 'Y-R03', // Arcane Aether pierces solid ledges
    arenaX: 290 * 4,
    arenaY: 40 * 4,
    aimAngle: 0,
    owner: CELL_OWNER_PLAYER,
  });
  // Beam should wrap across gx = 299 -> 0 and pierce past the Basalt wall at gx = 10 to gx = 15
  assert.equal(
    wrapSand.getMat(15, 40),
    CellMat.ArcaneAether,
    'Z-02 Arcane DDA beam wraps across horizontal screen boundary and pierces solid Basalt'
  );

  // 5. Verify Invariant P1 & P2: CrownToken and BoneToken cannot be overwritten by Lava or VenomAcid
  wrapSand.stampSpritePixel(80, 80, CellMat.CrownToken, 0xff15ccfa, CELL_OWNER_NEUTRAL);
  wrapSand.setCell(80, 80, CellMat.Lava, CELL_OWNER_NEUTRAL, 255);
  assert.equal(
    wrapSand.getMat(80, 80),
    CellMat.CrownToken,
    'Invariant P2: CrownToken is indestructible and cannot be overwritten by Lava'
  );

  // 6. Verify Physical Sprite Pixels render into PixelFX Framebuffer
  const fxFrame = createFrame(300, 170);
  wrapSand.drawToPixelFxFrame(fxFrame);
  assert.ok(wrapSand.activeCellCount > 0, 'Active falling-sand and sprite cells tracked');
  assert.notEqual(fxFrame.color[80 * 300 + 80], 0, 'CrownToken pixel written to PixelFX framebuffer');
});

test('Custom Hitbox-Locked Joust PixelFX Breath & Relic Modules, Falling-Sand Deposition, Hitbox Geometry & Combat Damage', async () => {
  const { createFrame, createFx, composite } = await import('pixelfx');
  const {
    DRAGON_COLOR_PIXELFX,
    getDragonBreathPixelFxId,
    LEFT_HAND_PIXELFX,
    NOBLE_AURA_PIXELFX,
    PIXELFX_EFFECTS,
    WEAPON_PIXELFX,
  } = await import('./pixelfxMaps');
  const {
    calculateElementalCombatDamage,
    evaluateBreathWeaponHitbox,
    evaluateRelicAbilityHitbox,
  } = await import('./customJoustPixelFx');
  const { CELL_OWNER_PLAYER, CellMat, WorkbookSandMatrix } = await import(
    '../simulation/WorkbookSandMatrix'
  );

  // 1. Verify all 4 Head Geometries (Z-01..Z-04) x 14 Colors render custom PixelFX AND deposit falling-sand cells
  const headSlots = ['Z-01', 'Z-02', 'Z-03', 'Z-04'] as const;
  const sampleColors = ['Y-C01', 'Y-C02', 'Y-C03', 'Y-C04', 'Y-R01', 'Y-R03', 'Y-M04', 'Y-P02'] as const;

  for (const head of headSlots) {
    for (const color of sampleColors) {
      const fxId = getDragonBreathPixelFxId(head, color);
      const mod = PIXELFX_EFFECTS[fxId];
      assert.ok(mod, `Custom breath module registered for ${fxId}`);

      const sand = new WorkbookSandMatrix(300, 170, 777);
      const frame = createFrame(300, 170);
      const fx = createFx(mod, {
        x: 60,
        y: 80,
        aimAngle: 0,
        headSlot: head,
        colorSlot: color,
        secondaryColorSlot: 'Y-C02',
        palette: DRAGON_COLOR_PIXELFX[color].palette,
        sandMatrix: sand,
        owner: CELL_OWNER_PLAYER,
      });

      fx.update(0.08);
      fx.draw(frame);
      sand.step(0.016);

      const out = new Uint8ClampedArray(300 * 170 * 4);
      composite(frame, out, null);
      let drawnPixels = 0;
      for (let i = 3; i < out.length; i += 4) {
        if (out[i] > 0) drawnPixels++;
      }
      assert.ok(drawnPixels > 0, `Custom breath ${fxId} rendered ${drawnPixels} pixels`);
      assert.ok(
        sand.activeCellCount > 0,
        `Custom breath ${fxId} deposited ${sand.activeCellCount} falling-sand cells into WorkbookSandMatrix`
      );
    }
  }

  // 2. Verify all 4 Left-Hand Relics (LH-01..LH-04), 4 Noble Auras (W-A01..W-A04), and 4 Melee Weapons (WP-01..WP-04) deposit sand cells
  for (const [form, fxId] of Object.entries(LEFT_HAND_PIXELFX)) {
    const sand = new WorkbookSandMatrix(300, 170, 888);
    const frame = createFrame(300, 170);
    const fx = createFx(PIXELFX_EFFECTS[fxId], {
      x: 80,
      y: 85,
      element: 'Fire',
      sandMatrix: sand,
      owner: CELL_OWNER_PLAYER,
    });
    fx.update(0.08);
    fx.draw(frame);
    sand.step(0.016);
    assert.ok(sand.activeCellCount > 0, `Relic ${form} (${fxId}) deposited falling-sand cells`);
  }

  for (const [propId, fxId] of Object.entries(NOBLE_AURA_PIXELFX)) {
    const sand = new WorkbookSandMatrix(300, 170, 889);
    const frame = createFrame(300, 170);
    const fx = createFx(PIXELFX_EFFECTS[fxId], {
      x: 90,
      y: 85,
      sandMatrix: sand,
      owner: CELL_OWNER_PLAYER,
    });
    fx.update(0.08);
    fx.draw(frame);
    sand.step(0.016);
    assert.ok(sand.activeCellCount > 0, `Noble Aura ${propId} (${fxId}) deposited falling-sand cells`);
  }

  for (const [wpId, fxId] of Object.entries(WEAPON_PIXELFX)) {
    const sand = new WorkbookSandMatrix(300, 170, 890);
    const frame = createFrame(300, 170);
    const fx = createFx(PIXELFX_EFFECTS[fxId], {
      x: 100,
      y: 85,
      weaponMaterial: 'MAT-03',
      sandMatrix: sand,
      owner: CELL_OWNER_PLAYER,
    });
    fx.update(0.08);
    fx.draw(frame);
    sand.step(0.016);
    assert.ok(sand.activeCellCount > 0, `Weapon clash ${wpId} (${fxId}) shed physical Gear sparks`);
  }

  // 3. Verify Exact Hitbox Geometry Evaluators (Z-01 Cone, Z-02 Wrapping Beam, Z-03 Mortar, Z-04 Cloud)
  // Z-01 Cone: range 192px, half-angle 0.38 rad
  assert.equal(
    evaluateBreathWeaponHitbox({
      headSlot: 'Z-01',
      originX: 200,
      originY: 250,
      aimAngle: 0,
      targetX: 340,
      targetY: 265,
      targetRadius: 24,
    }),
    true,
    'Z-01 Cone hits enemy inside 192px forward sector'
  );
  assert.equal(
    evaluateBreathWeaponHitbox({
      headSlot: 'Z-01',
      originX: 200,
      originY: 250,
      aimAngle: 0,
      targetX: 120,
      targetY: 250,
      targetRadius: 24,
    }),
    false,
    'Z-01 Cone rejects target behind dragon mouth'
  );

  // Z-02 Screen-Wrapping Beam: wraps across x = 1150 -> x = 60 (distance 110px along +X)
  assert.equal(
    evaluateBreathWeaponHitbox({
      headSlot: 'Z-02',
      originX: 1150,
      originY: 220,
      aimAngle: 0,
      targetX: 60,
      targetY: 224,
      targetRadius: 24,
      arenaWidth: 1200,
    }),
    true,
    'Z-02 Focused Beam hits target across horizontal screen wrap boundary'
  );

  // Z-03 Mortar Blast: hits within 68px blast radius on detonation
  assert.equal(
    evaluateBreathWeaponHitbox({
      headSlot: 'Z-03',
      originX: 200,
      originY: 250,
      aimAngle: 0,
      targetX: 420,
      targetY: 280,
      targetRadius: 24,
      mortarOrbX: 390,
      mortarOrbY: 265,
      mortarDetonated: true,
    }),
    true,
    'Z-03 Mortar cluster detonation hits enemy inside blast radius'
  );

  // Z-04 Lingering Cloud: elliptical cloud centered 110px ahead
  assert.equal(
    evaluateBreathWeaponHitbox({
      headSlot: 'Z-04',
      originX: 300,
      originY: 250,
      aimAngle: 0,
      targetX: 415,
      targetY: 270,
      targetRadius: 24,
    }),
    true,
    'Z-04 Lingering Cloud hits enemy inside elliptical zone'
  );

  // 4. Verify Left-Hand Relic Hitboxes (LH-01..LH-04)
  assert.equal(
    evaluateRelicAbilityHitbox({
      form: 'LH-03',
      originX: 200,
      originY: 300,
      facing: 1,
      dragonScale: 1,
      animTime: 0,
      targetX: 344, // 200 + 144
      targetY: 180,
      targetRadius: 24,
      pillarTopY: 16,
      pillarBottomY: 600,
    }),
    true,
    'LH-03 Vertical Staff Pillar hits enemy inside column'
  );
  assert.equal(
    evaluateRelicAbilityHitbox({
      form: 'LH-03',
      originX: 200,
      originY: 300,
      facing: 1,
      dragonScale: 1,
      animTime: 0,
      targetX: 344,
      targetY: 480,
      targetRadius: 20,
      pillarTopY: 16,
      pillarBottomY: 240, // Occluded by TimberBough canopy at y = 240
    }),
    false,
    'LH-03 Vertical Staff Pillar respects TimberBough canopy occlusion bound'
  );

  // 5. Verify Elemental & Metallurgy Combat Damage Formula + Physical Sand DragonBody Reaction
  const holyVsDemon = calculateElementalCombatDamage({
    baseDamage: 24,
    attackerLevel: 5,
    attackColor: 'Y-R01',
    attackElement: 'Holy',
    defenderColor: 'Y-P02', // Demon
    defenderLoadout: null,
  });
  assert.equal(holyVsDemon.isSuperEffective, true);
  assert.ok(holyVsDemon.finalDamage >= 35, 'Holy deals 1.35x super-effective damage vs Demon');

  const goldLoadout: RiderLoadout = {
    helmet: 'H-01',
    helmetMaterial: 'MAT-03',
    equippedCrownId: null,
    armour: 'A-04', // Runic Mantle (+12 Focus on breath hit)
    armourMaterial: 'MAT-03', // Gold (Super-conductive)
    weapon: 'WP-01',
    weaponMaterial: 'MAT-03',
    leftHandForm: 'LH-01',
    leftHandElement: 'Fire',
    leftHandMaterial: 'MAT-03',
  };
  const lightningVsGold = calculateElementalCombatDamage({
    baseDamage: 24,
    attackerLevel: 4,
    attackColor: 'Y-C03',
    attackElement: 'Lightning',
    defenderColor: 'Y-C01',
    defenderLoadout: goldLoadout,
  });
  assert.equal(lightningVsGold.statusApplied, 'SUPER_STUN', 'MAT-03 Gold triggers SUPER_STUN on Lightning breath');
  assert.equal(lightningVsGold.focusDeltaDefender, 12, 'A-04 Runic Mantle converts breath hit into +12 Focus');

  // Verify physical falling-sand breath pixel touching DragonBody triggers statusTriggers
  const combatSand = new WorkbookSandMatrix(300, 170, 5150);
  combatSand.clearTransientSpriteMasks();
  combatSand.stampSpritePixel(100, 80, CellMat.DragonBody, 0xff4444ff, 2); // Enemy DragonBody voxel
  combatSand.setCell(100, 79, CellMat.Fire, 1, 180); // Player Fire pixel directly touching Enemy DragonBody
  combatSand.step(0.016);
  assert.ok(
    combatSand.statusTriggers.some((t) => t.targetOwner === 2 && t.status === 'BURN'),
    'Physical falling-sand Fire pixel contacting Enemy DragonBody triggers BURN combat status'
  );
});

test('Dragon Sand Sprites: Color-Specific Immunity, Weakness, No Living Reaction & Post-Mortem Melt + Bone Drop', async () => {
  const {
    CELL_OWNER_ENEMY,
    CELL_OWNER_PLAYER,
    CellMat,
    DRAGON_SAND_PROFILES,
    WorkbookSandMatrix,
    dragonColorToDragonSandMat,
    evaluateDragonSandContact,
    isDragonSandMat,
  } = await import('../simulation/WorkbookSandMatrix');
  const { calculateElementalCombatDamage } = await import('./customJoustPixelFx');

  // 1. All 14 dragon colors map to 14 unique Dragon Sand materials with complete profiles
  const allColors = [
    'Y-C01',
    'Y-C02',
    'Y-C03',
    'Y-C04',
    'Y-R01',
    'Y-R02',
    'Y-R03',
    'Y-R04',
    'Y-M01',
    'Y-M02',
    'Y-M03',
    'Y-M04',
    'Y-P01',
    'Y-P02',
  ] as const;

  const seenMats = new Set<number>();
  for (const color of allColors) {
    const mat = dragonColorToDragonSandMat(color);
    assert.equal(isDragonSandMat(mat), true, `${color} maps to a Dragon Sand material`);
    assert.equal(seenMats.has(mat), false, `${color} has a unique Dragon Sand CellMat (${mat})`);
    seenMats.add(mat);
    const profile = DRAGON_SAND_PROFILES[color];
    assert.ok(profile, `DRAGON_SAND_PROFILES has entry for ${color}`);
    assert.equal(profile.sandMat, mat);
  }

  // 2. Red (Y-C01) & Metal (Y-M03) dragons must NEVER die from their own Fire breath (same-owner OR opposing Fire)
  for (const fireDragonColor of ['Y-C01', 'Y-M03'] as const) {
    const sandMat = dragonColorToDragonSandMat(fireDragonColor);
    const selfSand = new WorkbookSandMatrix(300, 170, 9101);
    selfSand.registerDragonOwnerProfile(CELL_OWNER_PLAYER, fireDragonColor);
    selfSand.clearTransientSpriteMasks();
    selfSand.stampSpritePixel(100, 80, sandMat, 0xff3322dd, CELL_OWNER_PLAYER);
    selfSand.stampSpritePixel(101, 80, sandMat, 0xff3322dd, CELL_OWNER_PLAYER);
    // Player's own rising Fire breath directly below their snout/body
    selfSand.setCell(100, 81, CellMat.Fire, CELL_OWNER_PLAYER, 190);
    selfSand.setCell(101, 81, CellMat.Lava, CELL_OWNER_PLAYER, 220);
    // Even opposing enemy Fire hitting their Dragon Sand is resisted/immune
    selfSand.setCell(100, 79, CellMat.Fire, CELL_OWNER_ENEMY, 190);
    selfSand.step(0.016);

    assert.equal(
      selfSand.statusTriggers.filter((t) => t.targetOwner === CELL_OWNER_PLAYER).length,
      0,
      `${fireDragonColor} Dragon Sand takes 0 statusTriggers from Fire/Lava (self or opposing)`
    );

    const dmgResult = calculateElementalCombatDamage({
      baseDamage: 28,
      attackerLevel: 5,
      attackColor: fireDragonColor,
      attackElement: 'Fire',
      defenderColor: fireDragonColor,
      defenderLoadout: null,
    });
    assert.equal(dmgResult.isImmune, true, `${fireDragonColor} is immune to Fire breath`);
    assert.equal(dmgResult.finalDamage, 0, `${fireDragonColor} takes 0 damage from Fire breath`);
  }

  // 3. Cobalt (Y-C02) Dragon Sand: immune to Cold/Frost, weak to Fire, NO living transmutation
  const cobaltMat = dragonColorToDragonSandMat('Y-C02');
  assert.equal(cobaltMat, CellMat.DragonSandCobalt);

  // 3a. Cold/Frost immunity
  const frostAffinity = evaluateDragonSandContact(CellMat.Frost, 'Y-C02');
  assert.equal(frostAffinity.affinity, 'IMMUNE');
  assert.equal(frostAffinity.damageMult, 0);

  const frostVsCobaltDmg = calculateElementalCombatDamage({
    baseDamage: 24,
    attackerLevel: 4,
    attackColor: 'Y-C02',
    attackElement: 'Frost',
    defenderColor: 'Y-C02',
    defenderLoadout: null,
  });
  assert.equal(frostVsCobaltDmg.isImmune, true);
  assert.equal(frostVsCobaltDmg.finalDamage, 0);

  const frostSand = new WorkbookSandMatrix(300, 170, 9202);
  frostSand.registerDragonOwnerProfile(CELL_OWNER_ENEMY, 'Y-C02');
  frostSand.clearTransientSpriteMasks();
  frostSand.stampSpritePixel(120, 80, CellMat.DragonSandCobalt, 0xffee9933, CELL_OWNER_ENEMY);
  frostSand.setCell(120, 79, CellMat.Frost, CELL_OWNER_PLAYER, 200);
  frostSand.step(0.016);
  assert.equal(
    frostSand.statusTriggers.filter((t) => t.targetOwner === CELL_OWNER_ENEMY).length,
    0,
    'Cobalt Dragon Sand takes 0 triggers from Frost sand'
  );

  // 3b. Fire weakness with NO chemical reaction while alive
  const fireAffinity = evaluateDragonSandContact(CellMat.Fire, 'Y-C02');
  assert.equal(fireAffinity.affinity, 'WEAK');
  assert.equal(fireAffinity.damageMult, 1.55);

  const fireVsCobaltDmg = calculateElementalCombatDamage({
    baseDamage: 24,
    attackerLevel: 4,
    attackColor: 'Y-C01',
    attackElement: 'Fire',
    defenderColor: 'Y-C02',
    defenderLoadout: null,
  });
  assert.equal(fireVsCobaltDmg.isSuperEffective, true);
  assert.equal(fireVsCobaltDmg.isImmune, false);
  assert.ok(fireVsCobaltDmg.finalDamage > 34, 'Cobalt takes 1.55x super-effective Fire damage');

  const livingMeltCheck = new WorkbookSandMatrix(300, 170, 9303);
  livingMeltCheck.registerDragonOwnerProfile(CELL_OWNER_ENEMY, 'Y-C02');
  livingMeltCheck.clearTransientSpriteMasks();
  // Stamp a small patch of living Cobalt dragon body & wing voxels
  for (let dx = -2; dx <= 2; dx++) {
    for (let dy = -2; dy <= 2; dy++) {
      livingMeltCheck.stampSpritePixel(
        140 + dx,
        80 + dy,
        CellMat.DragonSandCobalt,
        0xffee9933,
        CELL_OWNER_ENEMY
      );
    }
  }
  // Surround with rising Fire sand from the Player
  livingMeltCheck.setCell(140, 83, CellMat.Fire, CELL_OWNER_PLAYER, 210);
  livingMeltCheck.setCell(139, 83, CellMat.Fire, CELL_OWNER_PLAYER, 210);
  livingMeltCheck.setCell(141, 83, CellMat.Fire, CELL_OWNER_PLAYER, 210);
  livingMeltCheck.step(0.016);

  const fireTrigger = livingMeltCheck.statusTriggers.find(
    (t) => t.targetOwner === CELL_OWNER_ENEMY && t.sourceMat === CellMat.Fire
  );
  assert.ok(fireTrigger, 'Fire sand contacting living Cobalt Dragon Sand records a combat trigger');
  assert.equal(fireTrigger!.isSuperEffective, true, 'Trigger is flagged super-effective');
  assert.equal(fireTrigger!.damageMult, 1.55, 'Trigger carries 1.55x weakness multiplier');

  // Verify NO living melt reaction occurred: body voxels stay DragonSandCobalt and 0 SeaWater exists
  let seaWaterWhileAlive = 0;
  let cobaltCellsWhileAlive = 0;
  for (let y = 0; y < livingMeltCheck.height; y++) {
    for (let x = 0; x < livingMeltCheck.width; x++) {
      const m = livingMeltCheck.getMat(x, y);
      if (m === CellMat.SeaWater) seaWaterWhileAlive++;
      if (m === CellMat.DragonSandCobalt) cobaltCellsWhileAlive++;
    }
  }
  assert.equal(seaWaterWhileAlive, 0, 'Living Cobalt dragon must NOT melt into SeaWater before dying');
  assert.ok(cobaltCellsWhileAlive >= 20, 'Living Cobalt Dragon Sand remains intact until death');

  // 4. Post-mortem death reaction: Cobalt dying from Fire melts into falling SeaWater + drops Intact Bone (P1)
  const deathReaction = livingMeltCheck.triggerDragonDeathReaction({
    arenaX: 140 * 3, // grid cell 140 -> arenaX ~ 420
    arenaY: 80 * 3,
    dragonColor: 'Y-C02',
    killerMat: CellMat.Fire,
    owner: CELL_OWNER_ENEMY,
  });
  assert.equal(deathReaction.resultMat, CellMat.SeaWater, 'Cobalt killed by Fire melts into SeaWater');
  assert.equal(deathReaction.popupLabel, 'MELTED INTO WATER!');
  assert.ok(deathReaction.convertedVoxels >= 20, 'Living Cobalt body voxels were converted on death');

  let seaWaterAfterDeath = 0;
  let cobaltCellsAfterDeath = 0;
  for (let y = 0; y < livingMeltCheck.height; y++) {
    for (let x = 0; x < livingMeltCheck.width; x++) {
      const m = livingMeltCheck.getMat(x, y);
      if (m === CellMat.SeaWater) seaWaterAfterDeath++;
      if (m === CellMat.DragonSandCobalt) cobaltCellsAfterDeath++;
    }
  }
  assert.equal(cobaltCellsAfterDeath, 0, 'All dead Cobalt Dragon Sand voxels transformed upon death');
  assert.ok(seaWaterAfterDeath >= 20, 'Melted Cobalt dragon leaves falling SeaWater sand cells');

  // Verify Bone pickup obeys Invariant P1 (Cobalt drops bone; Skeleton/Angel/Demon drop 0)
  const cobaltDragon = makeTestDragon({ id: 'drg-cobalt', color: 'Y-C02', hp: 0 });
  const cobaltBoneDrop = resolveDragonPermadeathBoneDrop(cobaltDragon);
  assert.ok(
    cobaltBoneDrop.droppedRemains,
    'Melted Cobalt dragon leaves its Intact Bone pickup (P1)'
  );

  const demonDragon = makeTestDragon({ id: 'drg-demon', color: 'Y-P02', hp: 0 });
  assert.equal(
    resolveDragonPermadeathBoneDrop(demonDragon).droppedRemains,
    null,
    'Demon dragon still drops 0 bones per Invariant P1'
  );

  // 5. Verify Tiger Stripe (Y-M04) inherits secondary/dormant color immunity via Dragon Sand profiles
  const tigerVsCobaltFrost = evaluateDragonSandContact(CellMat.Frost, 'Y-M04', 'Y-C02');
  assert.equal(
    tigerVsCobaltFrost.affinity,
    'IMMUNE',
    'Tiger Stripe (Y-M04) with Cobalt stripe is immune to Frost sand'
  );
  const tigerSand = new WorkbookSandMatrix(300, 170, 9404);
  tigerSand.registerDragonOwnerProfile(CELL_OWNER_PLAYER, 'Y-M04', 'Y-C02');
  tigerSand.clearTransientSpriteMasks();
  tigerSand.stampSpritePixel(150, 85, CellMat.DragonSandTiger, 0xffddaa44, CELL_OWNER_PLAYER);
  tigerSand.setCell(150, 84, CellMat.Frost, CELL_OWNER_ENEMY, 200);
  tigerSand.step(0.016);
  assert.equal(
    tigerSand.statusTriggers.filter((t) => t.targetOwner === CELL_OWNER_PLAYER).length,
    0,
    'Tiger Stripe with Cobalt secondary color takes 0 triggers from Frost sand'
  );
});

test('Dragon Mouth Alignment (All 8 Bodies incl. Rampant) & Noble 360° Up/Down Breath Weapons (Cone, Beam, Mortar, Cloud)', async () => {
  const { composite, createFrame, createFx } = await import('pixelfx');
  const { computeDragonMouthPose } = await import('./dragonRig');
  const {
    computeMortarLaunchVelocity,
    evaluateBreathWeaponHitbox,
  } = await import('./customJoustPixelFx');
  const { DRAGON_COLOR_PIXELFX, getDragonBreathPixelFxId, PIXELFX_EFFECTS } = await import(
    './pixelfxMaps'
  );
  const { CELL_OWNER_PLAYER, WorkbookSandMatrix } = await import('../simulation/WorkbookSandMatrix');

  // 1. Rampant (X-C04) mouth sits significantly higher than horizontal Dragon (X-C02) and scales cleanly
  const rampantRight = computeDragonMouthPose({
    x: 400,
    y: 300,
    facing: 1,
    pitchAngle: 0,
    dragon: { body: 'X-C04', head: 'Z-01', level: 2 },
  });
  const dragonRight = computeDragonMouthPose({
    x: 400,
    y: 300,
    facing: 1,
    pitchAngle: 0,
    dragon: { body: 'X-C02', head: 'Z-01', level: 2 },
  });
  assert.ok(
    rampantRight.mouthY < dragonRight.mouthY - 6,
    `Rampant mouthY (${rampantRight.mouthY.toFixed(1)}) sits higher than Dragon mouthY (${dragonRight.mouthY.toFixed(1)})`
  );
  assert.ok(
    rampantRight.mouthX > 400 + 28,
    `Rampant right-facing mouth (${rampantRight.mouthX.toFixed(1)}) aligns with raised snout`
  );
  const rampantLv8 = computeDragonMouthPose({
    x: 400,
    y: 300,
    facing: 1,
    pitchAngle: 0,
    dragon: { body: 'X-C04', head: 'Z-01', level: 8 },
  });
  assert.ok(
    rampantLv8.mouthX > rampantRight.mouthX + 12 && rampantLv8.mouthY < rampantRight.mouthY - 6,
    'Mouth emission scales accurately forward & upward as dragon level grows'
  );
  const rampantLeft = computeDragonMouthPose({
    x: 400,
    y: 300,
    facing: -1,
    pitchAngle: Math.PI,
    dragon: { body: 'X-C04', head: 'Z-01', level: 2 },
  });
  assert.ok(
    Math.abs((rampantRight.mouthX - 400) + (rampantLeft.mouthX - 400)) < 0.01,
    'Rampant left/right mouth X offsets are symmetric around body pivot'
  );
  assert.ok(
    Math.abs(rampantRight.mouthY - rampantLeft.mouthY) < 0.01,
    'Rampant left/right mouth Y offsets stay identical when flipping facing'
  );

  // Verify crouch lowers common dragon mouth accurately
  const dragonCrouch = computeDragonMouthPose({
    x: 400,
    y: 300,
    facing: 1,
    pitchAngle: 0,
    dragon: { body: 'X-C02', head: 'Z-01', level: 2 },
    isCrouching: true,
  });
  assert.ok(
    dragonCrouch.mouthY > dragonRight.mouthY + 5,
    'Crouching lowers common dragon mouth emission point with the head rig'
  );

  // 2. Noble Dragons (X-N01..X-N04) rotate mouth pose 360° strictly along pitchAngle (up, down, left, diagonal)
  for (const nobleBody of ['X-N01', 'X-N02', 'X-N03', 'X-N04'] as const) {
    const upMouth = computeDragonMouthPose({
      x: 500,
      y: 300,
      facing: 1,
      pitchAngle: -Math.PI / 2,
      dragon: { body: nobleBody, head: 'Z-02', level: 2 },
    });
    assert.equal(upMouth.headDirAngle, -Math.PI / 2);
    assert.ok(
      upMouth.mouthY < 300 - 13,
      `${nobleBody} flying straight UP emits from top snout (got ${upMouth.mouthY.toFixed(1)})`
    );
    assert.ok(Math.abs(upMouth.mouthX - 500) < 5, `${nobleBody} straight UP mouth stays centered in X`);

    const downMouth = computeDragonMouthPose({
      x: 500,
      y: 300,
      facing: 1,
      pitchAngle: Math.PI / 2,
      dragon: { body: nobleBody, head: 'Z-03', level: 2 },
    });
    assert.equal(downMouth.headDirAngle, Math.PI / 2);
    assert.ok(
      downMouth.mouthY > 300 + 13,
      `${nobleBody} flying straight DOWN emits from bottom snout (got ${downMouth.mouthY.toFixed(1)})`
    );
    assert.ok(Math.abs(downMouth.mouthX - 500) < 5, `${nobleBody} straight DOWN mouth stays centered in X`);
  }

  // Helper to compute pixel bounding box & centroid of a rendered PixelFX effect on 300x170 grid
  const measureRenderedBounds = (fxId: string, opts: Record<string, any>, stepTime = 0.22) => {
    const frame = createFrame(300, 170);
    const fx = createFx(PIXELFX_EFFECTS[fxId], opts);
    fx.update(stepTime);
    fx.draw(frame);
    const out = new Uint8ClampedArray(300 * 170 * 4);
    composite(frame, out, null);
    let count = 0;
    let sumX = 0;
    let sumY = 0;
    let minY = 170;
    let maxY = 0;
    for (let y = 0; y < 170; y++) {
      for (let x = 0; x < 300; x++) {
        if (out[(y * 300 + x) * 4 + 3] > 0) {
          count++;
          sumX += x;
          sumY += y;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    return {
      count,
      avgX: count > 0 ? sumX / count : 0,
      avgY: count > 0 ? sumY / count : 0,
      minY,
      maxY,
    };
  };

  // 3. Z-01 Cone shot straight UP (-PI/2) renders strictly above mouth & hits overhead targets
  const sandUp = new WorkbookSandMatrix(300, 170, 5101);
  const z01Up = measureRenderedBounds(getDragonBreathPixelFxId('Z-01', 'Y-C01'), {
    x: 150,
    y: 120,
    flip: false,
    angle: -Math.PI / 2,
    aimAngle: -Math.PI / 2,
    headSlot: 'Z-01',
    colorSlot: 'Y-C01',
    palette: DRAGON_COLOR_PIXELFX['Y-C01'].palette,
    sandMatrix: sandUp,
    owner: CELL_OWNER_PLAYER,
  });
  assert.ok(z01Up.count > 40, 'Z-01 upward cone rendered pixels');
  assert.ok(
    z01Up.avgY < 115 && z01Up.minY < 95,
    `Z-01 upward cone extends strictly above mouth y=120 (avgY=${z01Up.avgY.toFixed(1)}, minY=${z01Up.minY})`
  );
  assert.ok(Math.abs(z01Up.avgX - 150) < 12, `Z-01 upward cone stays centered around x=150 (got ${z01Up.avgX.toFixed(1)})`);
  assert.equal(
    evaluateBreathWeaponHitbox({
      headSlot: 'Z-01',
      originX: 600,
      originY: 480,
      aimAngle: -Math.PI / 2,
      targetX: 600,
      targetY: 360,
    }),
    true,
    'Z-01 upward cone hits target overhead'
  );
  assert.equal(
    evaluateBreathWeaponHitbox({
      headSlot: 'Z-01',
      originX: 600,
      originY: 480,
      aimAngle: -Math.PI / 2,
      targetX: 720,
      targetY: 480,
    }),
    false,
    'Z-01 upward cone rejects horizontal target to the side'
  );

  // 4. Z-02 Line/Beam shot straight DOWN (+PI/2) renders strictly downward & hits target below
  const sandDown = new WorkbookSandMatrix(300, 170, 5102);
  const z02Down = measureRenderedBounds(getDragonBreathPixelFxId('Z-02', 'Y-C03'), {
    x: 150,
    y: 30,
    flip: false,
    angle: Math.PI / 2,
    aimAngle: Math.PI / 2,
    headSlot: 'Z-02',
    colorSlot: 'Y-C03',
    palette: DRAGON_COLOR_PIXELFX['Y-C03'].palette,
    sandMatrix: sandDown,
    owner: CELL_OWNER_PLAYER,
  });
  assert.ok(z02Down.count > 60, 'Z-02 downward beam rendered pixels');
  assert.ok(z02Down.maxY > 90, `Z-02 downward beam extends far below mouth y=30 (maxY=${z02Down.maxY})`);
  assert.ok(Math.abs(z02Down.avgX - 150) < 8, `Z-02 downward beam stays aligned on x=150 (avgX=${z02Down.avgX.toFixed(1)})`);
  assert.equal(
    evaluateBreathWeaponHitbox({
      headSlot: 'Z-02',
      originX: 600,
      originY: 120,
      aimAngle: Math.PI / 2,
      targetX: 600,
      targetY: 360,
    }),
    true,
    'Z-02 downward beam hits target directly below'
  );

  // 5. Z-03 Mortar shot straight UP (-PI/2) and straight DOWN (+PI/2) aligns velocity & rendered orb
  const mortarUpVel = computeMortarLaunchVelocity(-Math.PI / 2);
  assert.ok(Math.abs(mortarUpVel.vx) < 1e-4, 'Upward mortar has ~0 horizontal drift');
  assert.ok(mortarUpVel.vy < -300, 'Upward mortar fires straight up at full launch speed');

  const mortarDownVel = computeMortarLaunchVelocity(Math.PI / 2);
  assert.ok(Math.abs(mortarDownVel.vx) < 1e-4, 'Downward mortar has ~0 horizontal drift');
  assert.ok(mortarDownVel.vy > 300, 'Downward mortar fires straight down without upward lob conflict');

  const z03Down = measureRenderedBounds(
    getDragonBreathPixelFxId('Z-03', 'Y-C04'),
    {
      x: 150,
      y: 40,
      flip: false,
      angle: 0,
      aimAngle: Math.PI / 2,
      headSlot: 'Z-03',
      colorSlot: 'Y-C04',
      palette: DRAGON_COLOR_PIXELFX['Y-C04'].palette,
    },
    0.25
  );
  assert.ok(z03Down.count > 20, 'Z-03 downward mortar rendered pixels');
  assert.ok(z03Down.avgY > 55, `Z-03 downward mortar orb travels downward (avgY=${z03Down.avgY.toFixed(1)})`);
  assert.ok(Math.abs(z03Down.avgX - 150) < 6, `Z-03 downward mortar stays centered in X (avgX=${z03Down.avgX.toFixed(1)})`);

  // 6. Z-04 Cloud shot straight DOWN (+PI/2) centers hitbox & PixelFX cloud directly below mouth
  const z04Down = measureRenderedBounds(getDragonBreathPixelFxId('Z-04', 'Y-R03'), {
    x: 150,
    y: 60,
    flip: false,
    angle: 0,
    aimAngle: Math.PI / 2,
    headSlot: 'Z-04',
    colorSlot: 'Y-R03',
    palette: DRAGON_COLOR_PIXELFX['Y-R03'].palette,
  });
  assert.ok(z04Down.avgY > 75, `Z-04 downward cloud centers below mouth y=60 (avgY=${z04Down.avgY.toFixed(1)})`);
  assert.equal(
    evaluateBreathWeaponHitbox({
      headSlot: 'Z-04',
      originX: 600,
      originY: 240,
      aimAngle: Math.PI / 2,
      targetX: 600,
      targetY: 328,
    }),
    true,
    'Z-04 downward cloud hits enemy directly beneath mouth'
  );
});

test('Resource & Gem Sand Sprites: Gem Energy Nova, Wandering/Roasting Wool Sheep & Invulnerable Kickable Metals', async () => {
  const {
    CELL_OWNER_NEUTRAL,
    CELL_OWNER_PLAYER,
    CellMat,
    WorkbookSandMatrix,
  } = await import('../simulation/WorkbookSandMatrix');
  const {
    applyDragonKickToPickup,
    applyExplosionImpulseToPickup,
    isMetalCargo,
    roastSheepItem,
    stampResourcePickupSprite,
    stepPhysicalPickupBody,
    stepSheepBehavior,
  } = await import('./resourceSprites');

  // 1. Dedicated multi-pixel falling-sand sprites stamp exact materials for Gems, Wool Sheep, Roast Lamb & Coins/Ingots
  const sand = new WorkbookSandMatrix(300, 170, 7701);
  sand.clearTransientSpriteMasks();

  const gemItem = {
    id: 'gem-fire-1',
    kind: 'GEM' as const,
    gemId: 'GEM-01' as const,
    name: 'Fire Gem',
    weight: 1,
  };
  const sheepItem = {
    id: 'sheep-1',
    kind: 'SHEEP' as const,
    name: 'Live Sheep',
    weight: 3 as const,
  };
  const roastItem = roastSheepItem(sheepItem);
  assert.equal(roastItem.kind, 'ROAST_LAMB', 'roastSheepItem converts live SHEEP into eat-only ROAST_LAMB');
  assert.equal(roastItem.weight, 2);

  const coinsItem = {
    id: 'coins-1',
    kind: 'METAL' as const,
    metalId: 'MET-03' as const,
    name: 'Gold Coins',
    weight: 2,
    quantity: 1,
  };
  const ingotItem = {
    id: 'ingot-1',
    kind: 'METAL' as const,
    metalId: 'MET-05' as const,
    name: 'Silver Ingot',
    weight: 3,
    quantity: 1,
  };
  assert.equal(isMetalCargo(coinsItem), true);
  assert.equal(isMetalCargo(ingotItem), true);
  assert.equal(isMetalCargo(sheepItem), false);

  const gemPx = stampResourcePickupSprite({
    sandMatrix: sand,
    arenaX: 200,
    arenaY: 200,
    item: gemItem,
    animTime: 0.4,
  });
  const sheepPx = stampResourcePickupSprite({
    sandMatrix: sand,
    arenaX: 400,
    arenaY: 200,
    item: sheepItem,
    animTime: 0.4,
    facing: 1,
  });
  const roastPx = stampResourcePickupSprite({
    sandMatrix: sand,
    arenaX: 600,
    arenaY: 200,
    item: roastItem,
    animTime: 0.4,
  });
  const coinsPx = stampResourcePickupSprite({
    sandMatrix: sand,
    arenaX: 800,
    arenaY: 200,
    item: coinsItem,
    animTime: 0.4,
  });
  const ingotPx = stampResourcePickupSprite({
    sandMatrix: sand,
    arenaX: 960,
    arenaY: 200,
    item: ingotItem,
    animTime: 0.4,
  });

  assert.ok(gemPx >= 30, `Gem sprite stamped ${gemPx} crystal pixels`);
  assert.ok(sheepPx >= 45, `Sheep sprite stamped ${sheepPx} wool pixels`);
  assert.ok(roastPx >= 35, `Roast Lamb sprite stamped ${roastPx} seared pixels`);
  assert.ok(coinsPx >= 35, `Coins sprite stamped ${coinsPx} invulnerable metal pixels`);
  assert.ok(ingotPx >= 45, `Ingot sprite stamped ${ingotPx} invulnerable metal pixels`);

  assert.equal(sand.getMat(50, 50), CellMat.GemCrystal, 'Gem center cell is CellMat.GemCrystal');
  assert.equal(sand.getMat(100, 50), CellMat.SheepWool, 'Sheep body cell is CellMat.SheepWool');
  assert.equal(sand.getMat(150, 50), CellMat.RoastLamb, 'Roast Lamb center cell is CellMat.RoastLamb');
  assert.equal(sand.getMat(200, 50), CellMat.InvulnMetal, 'Coins center cell is CellMat.InvulnMetal');
  assert.equal(sand.getMat(240, 50), CellMat.InvulnMetal, 'Ingot center cell is CellMat.InvulnMetal');

  // 2. Swallowed & Jettisoned Gem Energy Nova deposits elemental sand + ballistic ring
  for (const [elem, expectedMat] of [
    ['Fire', CellMat.Fire],
    ['Frost', CellMat.Frost],
    ['Lightning', CellMat.Lightning],
    ['Ghost', CellMat.GhostMist],
  ] as const) {
    const novaSand = new WorkbookSandMatrix(300, 170, 7702);
    const res = novaSand.triggerGemEnergyNova({
      arenaX: 600,
      arenaY: 320,
      gemElement: elem,
      owner: CELL_OWNER_PLAYER,
    });
    assert.equal(res.mat, expectedMat, `Gem Energy Nova for ${elem} maps to CellMat ${expectedMat}`);
    assert.ok(res.particleCount >= 60, `Gem Energy Nova spawned ${res.particleCount} ballistic sand particles`);
    assert.equal(novaSand.getMat(150, 80), expectedMat, `Gem Energy Nova filled center with ${elem} falling sand`);
  }

  // 3. Live Wool Sheep wanders, reverses at ledge edge, skips/hops, and roasts on Fire or Lightning sand contact
  const ledges = [{ x: 140, y: 450, w: 240, h: 18 }];
  const sheepBody = {
    id: 'sheep-phys',
    item: sheepItem,
    x: 220,
    y: 434,
    vx: 0,
    vy: 0,
    floatingCrown: false,
    facing: 1 as 1 | -1,
    wanderTimer: 2.0,
    hopTimer: 0.05,
    hopPhase: 0,
    kickCooldown: 0,
    spinPhase: 0,
  };
  const startX = sheepBody.x;
  let sawHop = false;
  for (let tick = 0; tick < 30; tick++) {
    stepSheepBehavior(sheepBody, 0.03, ledges, 1200, 680, () => 0.4);
    if (sheepBody.vy < -100) sawHop = true;
  }
  assert.ok(Math.abs(sheepBody.x - startX) > 10, `Live sheep wandered from x=${startX} to x=${sheepBody.x.toFixed(1)}`);
  assert.equal(sawHop, true, 'Live sheep executed a skipping hop while wandering');

  // Fire sand contacting SheepWool emits FIRE roastTrigger
  const fireRoastSand = new WorkbookSandMatrix(300, 170, 7703);
  fireRoastSand.clearTransientSpriteMasks();
  stampResourcePickupSprite({
    sandMatrix: fireRoastSand,
    arenaX: 400,
    arenaY: 300,
    item: sheepItem,
    animTime: 0,
  });
  fireRoastSand.setCell(100, 77, CellMat.Fire, CELL_OWNER_PLAYER, 180);
  fireRoastSand.step(0.016);
  assert.ok(
    fireRoastSand.roastTriggers.some((r) => r.cause === 'FIRE'),
    'Fire falling sand contacting CellMat.SheepWool triggers FIRE roast event'
  );

  // Lightning sand contacting SheepWool emits LIGHTNING roastTrigger
  const zapRoastSand = new WorkbookSandMatrix(300, 170, 7704);
  zapRoastSand.clearTransientSpriteMasks();
  zapRoastSand.setCell(100, 75, CellMat.Lightning, CELL_OWNER_PLAYER, 180);
  stampResourcePickupSprite({
    sandMatrix: zapRoastSand,
    arenaX: 400,
    arenaY: 300,
    item: sheepItem,
    animTime: 0,
  });
  assert.ok(
    zapRoastSand.roastTriggers.some((r) => r.cause === 'LIGHTNING'),
    'Lightning falling sand contacting CellMat.SheepWool triggers LIGHTNING roast event'
  );

  // 4. Invulnerable Metals resist Fire/Lava/Acid/Lightning/Explosions AND can be kicked & blasted physically
  const metalSand = new WorkbookSandMatrix(300, 170, 7705);
  metalSand.clearTransientSpriteMasks();
  stampResourcePickupSprite({
    sandMatrix: metalSand,
    arenaX: 600,
    arenaY: 320,
    item: ingotItem,
    animTime: 0,
  });
  assert.equal(metalSand.getMat(150, 80), CellMat.InvulnMetal);
  // Attempt to overwrite InvulnMetal directly with Fire, Lava, VenomAcid, Lightning & Radial Explosion
  metalSand.setCell(150, 80, CellMat.Fire, CELL_OWNER_PLAYER, 200);
  metalSand.setCell(150, 80, CellMat.Lava, CELL_OWNER_NEUTRAL, 200);
  metalSand.setCell(150, 80, CellMat.VenomAcid, CELL_OWNER_PLAYER, 200);
  metalSand.setCell(150, 80, CellMat.Lightning, CELL_OWNER_PLAYER, 200);
  metalSand.stampRadialExplosion(150, 80, 10, CellMat.Fire, CELL_OWNER_PLAYER);
  assert.equal(
    metalSand.getMat(150, 80),
    CellMat.InvulnMetal,
    'CellMat.InvulnMetal remains completely invulnerable to Fire, Lava, Acid, Lightning, and explosions'
  );

  // Physical dragon kick & explosion blast on Gold Ingot
  const metalBody = {
    id: 'metal-phys',
    item: ingotItem,
    x: 600,
    y: 430,
    vx: 0,
    vy: 0,
    floatingCrown: false,
    facing: 1 as 1 | -1,
    wanderTimer: 0,
    hopTimer: 0,
    hopPhase: 0,
    kickCooldown: 0,
    spinPhase: 0,
  };
  const kicked = applyDragonKickToPickup(metalBody, 585, 428, 220, -20, 1.0, 1200);
  assert.equal(kicked, true, 'Flying dragon physically kicks nearby invulnerable metal ingot');
  assert.ok(metalBody.vx > 200 && metalBody.vy < -120, `Kicked ingot launched with vx=${metalBody.vx.toFixed(1)}, vy=${metalBody.vy.toFixed(1)}`);

  metalBody.vx = 0;
  metalBody.vy = 0;
  const blasted = applyExplosionImpulseToPickup(metalBody, 560, 440, 180, 360, 1200);
  assert.equal(blasted, true, 'Explosion blasts invulnerable metal ingot outward');
  assert.ok(metalBody.vx > 150 && metalBody.vy < -150, `Exploded ingot launched with vx=${metalBody.vx.toFixed(1)}, vy=${metalBody.vy.toFixed(1)}`);

  const beforeBounceX = metalBody.x;
  for (let tick = 0; tick < 20; tick++) {
    stepPhysicalPickupBody(metalBody, 0.03, ledges, 1200, 680);
  }
  assert.ok(Math.abs(metalBody.x - beforeBounceX) > 40, 'Kicked/blasted invulnerable metal travels and bounces physically across the arena');
});

test('Instant Pickup, Full-Screen Biome Weather PixelFX, Sculpted Ledges/Lava & Auto-Targeting WP-02 Warbow', async () => {
  const { composite, createFrame, createFx } = await import('pixelfx');
  const { ENVIRONMENT_PIXELFX, PIXELFX_EFFECTS } = await import('./pixelfxMaps');
  const {
    CellMat,
    WorkbookSandMatrix,
  } = await import('../simulation/WorkbookSandMatrix');
  const { findBestInstantPickupTarget } = await import('./resourceSprites');
  const {
    createBowState,
    findNearestBowTarget,
    stampBowArrowsToSandMatrix,
    stepBow,
  } = await import('./bow');

  const allBiomes = [
    'ENV-01',
    'ENV-02',
    'ENV-03',
    'ENV-04',
    'ENV-05',
    'ENV-06',
    'ENV-P01',
    'ENV-P02',
  ] as const;

  // 1. All 8 original full-screen biome weather PixelFX modules render cleanly across the 300x170 screen
  for (const envId of allBiomes) {
    const fxId = ENVIRONMENT_PIXELFX[envId].weatherFxId;
    assert.equal(fxId, `joust-weather/${envId}`, `${envId} maps to original full-screen joust-weather module`);
    const mod = PIXELFX_EFFECTS[fxId];
    assert.ok(mod, `Module ${fxId} is registered in PIXELFX_EFFECTS`);
    assert.deepEqual(mod.meta?.size, [300, 170], `${fxId} matches full 300x170 PixelFX arena framebuffer`);

    const frame = createFrame(300, 170);
    const fx = createFx(mod, { x: 150, y: 85 });
    fx.update(0.6);
    fx.draw(frame);
    const out = new Uint8ClampedArray(300 * 170 * 4);
    composite(frame, out, null);

    let minX = 300;
    let maxX = 0;
    let lit = 0;
    for (let y = 0; y < 170; y++) {
      for (let x = 0; x < 300; x++) {
        if (out[(y * 300 + x) * 4 + 3] > 0) {
          lit++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
        }
      }
    }
    assert.ok(lit > 30, `${fxId} renders ambient weather pixels (lit=${lit})`);
    assert.ok(
      maxX - minX > 140,
      `${fxId} spans across the arena width rather than a centered pillar (span=${maxX - minX})`
    );
  }

  // 2. Sculpted pixel-art ledges + animated lava/biome floor across all 8 biomes
  const ledges = [
    { x: 140, y: 450, w: 240, h: 18, cracked: false },
    { x: 480, y: 340, w: 240, h: 18, cracked: true },
  ];
  for (const envId of allBiomes) {
    const sand = new WorkbookSandMatrix(300, 170, 8801);
    sand.initBiomeArena(envId, ledges);
    // Check sculpted multi-toned ledge pixels on left ledge (grid x=35..95, y=112..116)
    const distinctLedgeColors = new Set<number>();
    for (let gy = 112; gy <= 116; gy++) {
      for (let gx = 36; gx <= 90; gx++) {
        const col = sand.spriteColors[gy * 300 + gx];
        if (col !== 0) distinctLedgeColors.add(col);
      }
    }
    assert.ok(
      distinctLedgeColors.size >= 3,
      `${envId} sculpted ledge has multi-toned pixel art colors (distinct=${distinctLedgeColors.size})`
    );

    // Step weather & render frame to confirm animated lava / biome floor draws cleanly
    sand.step(0.016);
    const frame = createFrame(300, 170);
    sand.drawToPixelFxFrame(frame);
    assert.ok(sand.activeCellCount > 1000, `${envId} arena populated active terrain & floor cells`);
  }

  // Verify ENV-01 molten lava floor specifically
  const volcanoSand = new WorkbookSandMatrix(300, 170, 8802);
  volcanoSand.initBiomeArena('ENV-01', ledges);
  assert.equal(volcanoSand.getMat(150, 166), CellMat.Lava, 'ENV-01 floor is molten CellMat.Lava');

  // 3. Instant single-button pickup targeting (Floating Crown priority, wrap-safe reach, ignores armed Gem Nova)
  const crownPick = findBestInstantPickupTarget({
    playerX: 1190,
    playerY: 300,
    arenaW: 1200,
    reachPx: 96,
    pickups: [
      { x: 1195, y: 300, armedNova: false, isFloatingCrown: false }, // 5px away regular item
      { x: 20, y: 300, armedNova: false, isFloatingCrown: true },    // 30px away across wrap, Floating Crown!
      { x: 1192, y: 300, armedNova: true, isFloatingCrown: false },  // Armed Gem Nova -> ignored
    ],
    monsters: [{ x: 1185, y: 300, isStunnedEgg: true }],
  });
  assert.deepEqual(
    crownPick?.kind,
    'PICKUP',
    'Instant pickup selects Floating Crown across wrap'
  );
  assert.equal(crownPick?.index, 1, 'Floating Crown is prioritized over closer regular pickup');

  const monsterPick = findBestInstantPickupTarget({
    playerX: 400,
    playerY: 300,
    arenaW: 1200,
    reachPx: 96,
    pickups: [{ x: 410, y: 300, armedNova: true, isFloatingCrown: false }],
    monsters: [{ x: 440, y: 310, isStunnedEgg: true }],
  });
  assert.equal(monsterPick?.kind, 'STUNNED_MONSTER', 'Instant pickup ignores armed Gem Nova and grabs stunned egg');

  // 4. Auto-Targeting WP-02 Warbow: locks onto nearest enemy (monster vs dragon), fires little sand arrows & stamps sand pixels
  const bow = createBowState();
  bow.cooldown = 0;
  const farDragon = { x: 640, y: 260, vx: 0, vy: 0, hp: 120, radius: 26 };
  const nearMonster = { id: 'mon-1', x: 400, y: 260, vx: 0, vy: 0, hp: 40, isStunnedEgg: false };

  const nearestPick = findNearestBowTarget({
    originX: 252,
    originY: 254,
    arenaW: 1200,
    maxRange: 540,
    enemyDragon: farDragon,
    monsters: [nearMonster],
  });
  assert.equal(nearestPick?.kind, 'MONSTER', 'Warbow auto-targets nearest active enemy (closer wingman monster)');
  assert.equal(nearestPick?.id, 'mon-1');

  let firedAtMonster = false;
  let struckMonster = false;
  let stampedArrowPx = 0;
  const bowSand = new WorkbookSandMatrix(300, 170, 8803);

  for (let i = 0; i < 20; i++) {
    const ev = stepBow({
      bow,
      dt: 0.03,
      anchorX: 252,
      anchorY: 254,
      facing: 1,
      arenaW: 1200,
      arenaH: 680,
      enemyDragon: farDragon,
      monsters: [nearMonster],
      autoFireEnabled: true,
      isSolidTerrainAtArena: () => false,
    });
    if (ev.firedArrow) firedAtMonster = true;
    if (bow.arrows.length > 0 && stampedArrowPx === 0) {
      bowSand.clearTransientSpriteMasks();
      stampedArrowPx = stampBowArrowsToSandMatrix({
        sandMatrix: bowSand,
        bow,
        weaponMaterial: 'MAT-03',
      });
    }
    if (ev.struckMonsterIds.includes('mon-1')) {
      struckMonster = true;
      break;
    }
  }
  assert.equal(firedAtMonster, true, 'Warbow automatically fires little sand arrows when an enemy is in range');
  assert.ok(stampedArrowPx >= 9, `Warbow arrow stamped ${stampedArrowPx} miniature sand arrow pixels`);
  assert.equal(struckMonster, true, 'Auto-targeted sand arrow hits the nearest enemy');

  // 5. WP-02 Warbow switches auto-target to Enemy Dragon once monster is down and hits cleanly!
  const dragonBow = createBowState();
  dragonBow.cooldown = 0;
  const dragonTarget = { x: 440, y: 220, vx: 0, vy: 0, hp: 100, radius: 26 };
  let struckDragonCount = 0;
  for (let i = 0; i < 25; i++) {
    const ev = stepBow({
      bow: dragonBow,
      dt: 0.03,
      anchorX: 252,
      anchorY: 254,
      facing: 1,
      arenaW: 1200,
      arenaH: 680,
      enemyDragon: dragonTarget,
      monsters: [],
      autoFireEnabled: true,
      isSolidTerrainAtArena: () => false,
    });
    struckDragonCount += ev.struckEnemyDragonCount;
  }
  assert.ok(struckDragonCount >= 1, 'Warbow auto-targets and strikes the Enemy Dragon with sand arrows');

  // 6. Balanced Warbow physics: slower fire rate, lower damage, strong gravity drop & wind deflection
  const {
    BOW_AUTO_COOLDOWN,
    BOW_MANUAL_COOLDOWN,
    BOW_ARROW_GRAVITY,
    BOW_HOMING_TURN_RATE,
  } = await import('./bow');
  const { WEAPON_CATALOG } = await import('./catalogs');

  assert.ok(BOW_AUTO_COOLDOWN >= 1.0, 'Warbow auto-fire cooldown is tuned slower to prevent auto-win spam');
  assert.ok(BOW_MANUAL_COOLDOWN >= 0.7, 'Warbow manual-fire cooldown prevents rapid-click spam');
  assert.equal(BOW_HOMING_TURN_RATE, 0, 'Warbow arrows do not heat-seek mid-air');
  assert.ok(BOW_ARROW_GRAVITY >= 250, 'Warbow arrows experience strong gravitational drop');
  assert.ok(WEAPON_CATALOG['WP-02'].baseDamage <= 10, 'Warbow base damage is lowered for balanced chip DPS');

  // Verify crosswind & gravity visibly deflect airborne arrows compared to calm flight
  const calmBow = createBowState();
  calmBow.cooldown = 0;
  const windyBow = createBowState();
  windyBow.cooldown = 0;

  // Fire straight up-right manually with no targets so arrows fly freely for 0.6s
  stepBow({
    bow: calmBow,
    dt: 0.02,
    anchorX: 300,
    anchorY: 320,
    facing: 1,
    arenaW: 1200,
    arenaH: 680,
    enemyDragon: null,
    monsters: [],
    autoFireEnabled: false,
    manualTrigger: true,
    pointerX: 400,
    pointerY: 220,
    windVx: 0,
    isSolidTerrainAtArena: () => false,
  });
  stepBow({
    bow: windyBow,
    dt: 0.02,
    anchorX: 300,
    anchorY: 320,
    facing: 1,
    arenaW: 1200,
    arenaH: 680,
    enemyDragon: null,
    monsters: [],
    autoFireEnabled: false,
    manualTrigger: true,
    pointerX: 400,
    pointerY: 220,
    windVx: -14,
    isSolidTerrainAtArena: () => false,
  });

  const initialVy = calmBow.arrows[0].vy;
  for (let s = 0; s < 25; s++) {
    stepBow({
      bow: calmBow,
      dt: 0.02,
      anchorX: 300,
      anchorY: 320,
      facing: 1,
      arenaW: 1200,
      arenaH: 680,
      enemyDragon: null,
      monsters: [],
      autoFireEnabled: false,
      windVx: 0,
      isSolidTerrainAtArena: () => false,
    });
    stepBow({
      bow: windyBow,
      dt: 0.02,
      anchorX: 300,
      anchorY: 320,
      facing: 1,
      arenaW: 1200,
      arenaH: 680,
      enemyDragon: null,
      monsters: [],
      autoFireEnabled: false,
      windVx: -14,
      isSolidTerrainAtArena: () => false,
    });
  }
  assert.ok(
    calmBow.arrows[0].vy > initialVy + 100,
    'Gravity significantly arcs airborne sand arrows downward'
  );
  assert.ok(
    windyBow.arrows[0].x < calmBow.arrows[0].x - 30,
    'Headwind crosswind strongly pushes airborne sand arrows backward'
  );
});

test('3-Tab Lair Breeding Genetics Calculator: Mendelian Inheritance, Gem/Ingot Catalysts & Noble Realm Resonance', async () => {
  const { computeBreedingGeneticsOdds } = await import('../components/SandSpriteStage');

  // 1. Standard Mendelian cross without catalysts
  const sire = makeTestDragon({
    id: 'sire-1',
    body: 'X-C02',
    color: 'Y-C01',
    head: 'Z-01',
    propulsion: 'W-W01',
    dormantColor: 'Y-C03',
  });
  const dam = makeTestDragon({
    id: 'dam-1',
    body: 'X-C01',
    color: 'Y-C02',
    head: 'Z-03',
    propulsion: 'W-W02',
    dormantColor: 'Y-C04',
  });

  const mendelian = computeBreedingGeneticsOdds(sire, dam, 'LAIR-01', 'Mainland', 0);
  assert.equal(mendelian.incubationTurns, 4, 'Base incubation is 4 turns without LAIR-04 bonus');
  assert.equal(mendelian.bodyOdds[0].id, 'X-C02');
  assert.equal(mendelian.colorOdds[0].id, 'Y-C01');
  assert.ok(mendelian.colorOdds.length >= 4, 'Mendelian cross surfaces active, dormant, and hybrid colors');

  // 2. Dual Bronze Ingots + LAIR-02 Volcanic Caldera Lair unlocks Y-M03 Metal Dragon (50%)
  const metalSire = makeTestDragon({
    id: 'sire-metal',
    color: 'Y-C01',
    catalystIngotDigested: true,
  });
  const metalDam = makeTestDragon({
    id: 'dam-metal',
    color: 'Y-C03',
    catalystIngotDigested: true,
  });
  const forgeOdds = computeBreedingGeneticsOdds(metalSire, metalDam, 'LAIR-02', 'Mainland', 1);
  assert.equal(forgeOdds.incubationTurns, 3, 'LAIR-04 +1 incubation bonus reduces turns to 3');
  assert.equal(forgeOdds.mutationCatalysts.metalDragonPct, 50);
  assert.ok(
    forgeOdds.colorOdds.some((o) => o.id === 'Y-M03' && o.pct === 50),
    'Y-M03 Metal Dragon mutation appears at 50% probability in LAIR-02'
  );

  // 3. Rare x Rare in LAIR-01 Highland Roost unlocks Y-M02 Star Void Dragon (25%)
  const rareSire = makeTestDragon({ id: 'sire-rare', color: 'Y-R01' });
  const rareDam = makeTestDragon({ id: 'dam-rare', color: 'Y-R03' });
  const ruinOdds = computeBreedingGeneticsOdds(rareSire, rareDam, 'LAIR-01', 'Mainland', 0);
  assert.equal(ruinOdds.mutationCatalysts.starVoidPct, 25);
  assert.ok(
    ruinOdds.colorOdds.some((o) => o.id === 'Y-M02' && o.pct === 25),
    'Y-M02 Star Void mutation appears at 25% probability'
  );

  // 4. Noble Realm Resonance (East Realm in LAIR-06 -> X-N01 Imperial Lung favored)
  const nobleSire = makeTestDragon({ id: 'sire-noble', body: 'X-N01', propulsion: 'W-A01' });
  const eastOdds = computeBreedingGeneticsOdds(nobleSire, dam, 'LAIR-06', 'East', 0);
  assert.equal(eastOdds.bodyOdds[0].id, 'X-N01', 'East Realm LAIR-06 resonance favors X-N01 Imperial Lung');
  assert.equal(eastOdds.mutationCatalysts.dormantAwakenPct, 50);
});

test('PixelFX World Map Hex Terrain Tiles & Animated Dragon Flight / Ferry Trajectories', async () => {
  const { clearFrame, composite, createFrame, createFx } = await import('pixelfx');
  const {
    ALL_HEX_TERRAIN_KEYS,
    getHexTerrainPixelFxId,
    getHexTerrainVariant,
    HEX_TILE_TEX_H,
    HEX_TILE_TEX_W,
    HEX_TILE_VARIANTS,
    isInsidePointyHex,
  } = await import('./hexTilePixelFx');
  const { PIXELFX_EFFECTS } = await import('./pixelfxMaps');
  const {
    createActiveWorldFlight,
    evaluateWorldFlightSample,
    stepActiveWorldFlight,
  } = await import('./worldMapFlight');

  // 1. Deterministic spatial terrain variation across hex coordinates
  const seenVariants = new Set<number>();
  for (let q = -4; q <= 4; q++) {
    for (let r = -4; r <= 4; r++) {
      const v1 = getHexTerrainVariant(q, r);
      const v2 = getHexTerrainVariant(q, r);
      assert.equal(v1, v2, 'getHexTerrainVariant is deterministic');
      assert.ok(v1 >= 0 && v1 < HEX_TILE_VARIANTS, 'Variant lies in 0..3');
      seenVariants.add(v1);
    }
  }
  assert.equal(seenVariants.size, HEX_TILE_VARIANTS, 'All 4 spatial variants appear across the map');

  // 2. All 9 biome/sea joust-hex/* PixelFX modules register, render strictly inside pointy-top hex mask, and vary across variants
  for (const key of ALL_HEX_TERRAIN_KEYS) {
    const fxId = getHexTerrainPixelFxId(key);
    const mod = PIXELFX_EFFECTS[fxId];
    assert.ok(mod, `PIXELFX_EFFECTS registers ${fxId}`);

    const variantSnapshots: Uint8ClampedArray[] = [];
    for (let variant = 0; variant < HEX_TILE_VARIANTS; variant++) {
      const fx = createFx(mod, {
        x: Math.floor(HEX_TILE_TEX_W / 2),
        y: Math.floor(HEX_TILE_TEX_H / 2),
        variant,
        seed: 1009 + variant * 137,
      });
      const frame = createFrame(HEX_TILE_TEX_W, HEX_TILE_TEX_H);
      const rgba = new Uint8ClampedArray(HEX_TILE_TEX_W * HEX_TILE_TEX_H * 4);
      fx.update(0.25);
      clearFrame(frame);
      fx.draw(frame);
      composite(frame, rgba, null, 1.15);

      let opaqueInside = 0;
      let leakedOutside = 0;
      const cx = HEX_TILE_TEX_W / 2;
      const cy = HEX_TILE_TEX_H / 2;
      for (let py = 0; py < HEX_TILE_TEX_H; py++) {
        for (let px = 0; px < HEX_TILE_TEX_W; px++) {
          const alpha = rgba[(py * HEX_TILE_TEX_W + px) * 4 + 3];
          if (alpha > 0) {
            if (isInsidePointyHex(px - cx + 0.5, py - cy + 0.5, 25.4)) {
              opaqueInside++;
            } else {
              leakedOutside++;
            }
          }
        }
      }
      assert.ok(opaqueInside > 600, `${fxId} variant ${variant} fills hex interior (${opaqueInside} px)`);
      assert.equal(leakedOutside, 0, `${fxId} variant ${variant} has zero pixel bleed outside hex mask`);
      variantSnapshots.push(rgba);
    }

    // Verify variant 0 and variant 1 have genuinely distinct terrain pixels
    let diffBytes = 0;
    for (let i = 0; i < variantSnapshots[0].length; i += 4) {
      if (
        variantSnapshots[0][i] !== variantSnapshots[1][i] ||
        variantSnapshots[0][i + 1] !== variantSnapshots[1][i + 1] ||
        variantSnapshots[0][i + 2] !== variantSnapshots[1][i + 2]
      ) {
        diffBytes++;
      }
    }
    assert.ok(diffBytes >= 40, `${fxId} variants 0 and 1 produce distinct pixel terrain (${diffBytes} differing px)`);
  }

  // 3. Outbound Sortie & Return Sortie trajectories curve cleanly and return to home hex
  const outboundMid = evaluateWorldFlightSample({
    kind: 'OUTBOUND_SORTIE',
    fromX: 400,
    fromY: 300,
    toX: 640,
    toY: 220,
    elapsedSec: 0.5,
    durationSec: 1.0,
    isNoble: false,
  });
  assert.ok(outboundMid.altitudePx > 25, 'Outbound sortie lifts dragon smoothly above terrain');
  assert.ok(outboundMid.shadowY > outboundMid.y + 30, 'Ground shadow tracks below elevated dragon');
  assert.equal(outboundMid.facing, 1, 'Flying east faces right (+1)');

  const returnMid = evaluateWorldFlightSample({
    kind: 'RETURN_SORTIE',
    fromX: 640,
    fromY: 220,
    toX: 400,
    toY: 300,
    elapsedSec: 0.5,
    durationSec: 1.0,
    isNoble: false,
  });
  assert.equal(returnMid.isReturning, true);
  assert.equal(returnMid.facing, -1, 'Returning west faces left (-1)');

  // 4. AUTO_ROUNDTRIP flies out, triggers midpoint clash event, then returns home and completes
  const nobleDragon = makeTestDragon({ id: 'drg-lung', body: 'X-N01', propulsion: 'W-A01' });
  const roundTrip = createActiveWorldFlight(
    {
      id: 'flight-auto-1',
      kind: 'AUTO_ROUNDTRIP',
      plane: 'Mortal',
      dragon: nobleDragon,
      loadout: null,
      fromQ: 0,
      fromR: 0,
      toQ: 3,
      toR: -1,
      label: 'Lung Auto-Sortie',
      durationSec: 0.6,
    },
    510,
    335,
    700,
    260
  );

  let hitMidpointCount = 0;
  let completedCount = 0;
  let finalSample = evaluateWorldFlightSample({
    kind: 'AUTO_ROUNDTRIP',
    fromX: 510,
    fromY: 335,
    toX: 700,
    toY: 260,
    elapsedSec: 0,
    durationSec: 0.6,
    isNoble: true,
  });

  for (let i = 0; i < 60; i++) {
    const step = stepActiveWorldFlight(roundTrip, 0.03, 510, 335, 700, 260);
    finalSample = step.sample;
    if (step.justHitMidpoint) hitMidpointCount++;
    if (step.justCompleted) completedCount++;
  }
  assert.equal(hitMidpointCount, 1, 'AUTO_ROUNDTRIP triggers midpoint clash event exactly once');
  assert.equal(completedCount, 1, 'AUTO_ROUNDTRIP completes cleanly after return leg');
  assert.ok(Math.hypot(finalSample.x - 510, finalSample.y - 335) < 2, 'Round-trip lands back at origin airbase');
  assert.ok(roundTrip.serpentineHistory.breadcrumbs.length >= 10, 'Noble dragon updates serpentine spine history during flight');

  // 5. FERRY_REBASE climbs to higher cruise altitude than standard sorties
  const ferryPeak = evaluateWorldFlightSample({
    kind: 'FERRY_REBASE',
    fromX: 200,
    fromY: 300,
    toX: 800,
    toY: 300,
    elapsedSec: 0.5,
    durationSec: 1.0,
    isNoble: false,
  });
  assert.ok(ferryPeak.altitudePx > outboundMid.altitudePx, '2x Ferry Rebase flies at higher strategic altitude');
});

test('PixelFX Title Screen Artwork Animator: Landmark Alignment & Animated Frame Output', async () => {
  const { clearFrame, composite, createFrame, createFx } = await import('pixelfx');
  const { PIXELFX_EFFECTS } = await import('./pixelfxMaps');
  const {
    TITLE_ART_LANDMARKS,
    TITLE_ARTWORK_PATH,
    TITLE_FX_HEIGHT,
    TITLE_FX_WIDTH,
    TITLE_PIXELFX_ID,
  } = await import('./titleScreenPixelFx');

  assert.equal(
    TITLE_ARTWORK_PATH,
    '/assets/aistudio/image_ddd1634b-1994-420e-9550-ee8e3a3931f7_05bde508.jpg',
    'Title screen uses exact attached pixel-art illustration path'
  );
  const mod = PIXELFX_EFFECTS[TITLE_PIXELFX_ID];
  assert.ok(mod, `${TITLE_PIXELFX_ID} is registered in PIXELFX_EFFECTS`);

  const fx = createFx(mod, {
    x: Math.floor(TITLE_FX_WIDTH / 2),
    y: Math.floor(TITLE_FX_HEIGHT / 2),
    seed: 777,
  });
  const frame = createFrame(TITLE_FX_WIDTH, TITLE_FX_HEIGHT);
  const rgbaA = new Uint8ClampedArray(TITLE_FX_WIDTH * TITLE_FX_HEIGHT * 4);
  const rgbaB = new Uint8ClampedArray(TITLE_FX_WIDTH * TITLE_FX_HEIGHT * 4);

  fx.update(0.2);
  clearFrame(frame);
  fx.draw(frame);
  composite(frame, rgbaA, null, 1.2);

  fx.update(0.45);
  clearFrame(frame);
  fx.draw(frame);
  composite(frame, rgbaB, null, 1.2);

  // Verify central cyan star landmark has active animated PixelFX pixels
  const starX = Math.round(TITLE_ART_LANDMARKS.centerStar.u * TITLE_FX_WIDTH);
  const starY = Math.round(TITLE_ART_LANDMARKS.centerStar.v * TITLE_FX_HEIGHT);
  const starAlpha = rgbaA[(starY * TITLE_FX_WIDTH + starX) * 4 + 3];
  assert.ok(starAlpha > 0, 'Central cyan star landmark emits radiant PixelFX flare pixels');

  // Verify frame animates over time across landmarks (falling sand embers, border flames, purple smoke)
  let activePixels = 0;
  let animatedDiffPixels = 0;
  for (let i = 0; i < rgbaA.length; i += 4) {
    if (rgbaA[i + 3] > 0) activePixels++;
    if (
      rgbaA[i] !== rgbaB[i] ||
      rgbaA[i + 1] !== rgbaB[i + 1] ||
      rgbaA[i + 2] !== rgbaB[i + 2]
    ) {
      animatedDiffPixels++;
    }
  }
  assert.ok(activePixels > 250, `Title screen PixelFX emits rich particle & glow coverage (${activePixels} px)`);
  assert.ok(animatedDiffPixels > 120, `Title screen PixelFX animates dynamically across frames (${animatedDiffPixels} changed px)`);
});

test('Infinite Dragons Mode: Random 4-Axis Dragon/Rider Generation (P6 Compliance) & 4-Wave Rotating Biome Arena Stages', async () => {
  const {
    generateInfiniteArenaStage,
    generateRandomDragonAndRider,
    generateRandomWingmanMonster,
  } = await import('./infiniteDragons');

  const rng = createDeterministicRng(777888);

  // 1. Verify random dragon & rider generator produces diverse 4-axis combinations obeying P6 propulsion pairing
  const seenBodies = new Set<string>();
  const seenColors = new Set<string>();
  const seenWeapons = new Set<string>();

  for (let i = 0; i < 60; i++) {
    const bundle = generateRandomDragonAndRider(rng, {
      level: 3,
      factionId: 'PLAYER',
      idPrefix: `test-inf-${i}`,
    });
    seenBodies.add(bundle.dragon.body);
    seenColors.add(bundle.dragon.color);
    seenWeapons.add(bundle.loadout.weapon);

    const isNoble = bundle.dragon.body.startsWith('X-N');
    if (isNoble) {
      assert.ok(
        bundle.dragon.propulsion.startsWith('W-A'),
        `Noble body ${bundle.dragon.body} always pairs with an Aura propulsion (${bundle.dragon.propulsion})`
      );
    } else {
      assert.ok(
        bundle.dragon.propulsion.startsWith('W-W'),
        `Common body ${bundle.dragon.body} always pairs with a Wing propulsion (${bundle.dragon.propulsion})`
      );
    }

    if (bundle.dragon.color === 'Y-M04') {
      assert.ok(
        bundle.dragon.secondaryColor && bundle.dragon.secondaryColor !== 'Y-M04',
        'Tiger Stripe (Y-M04) dragon always receives a valid secondary breath color'
      );
    }
    assert.ok(bundle.riderName.length > 3, 'Random rider receives a generated title and name');
  }

  assert.ok(seenBodies.size >= 6, 'Random generator samples across both Common and Noble dragon bodies');
  assert.ok(seenColors.size >= 8, 'Random generator samples across diverse dragon colors');
  assert.ok(seenWeapons.size >= 3, 'Random generator samples across rider weapons');

  // 2. Verify 4-wave Infinite Arena Stage generation and guaranteed biome rotation across stages
  let prevEnv: import('./types').EnvironmentId | undefined = undefined;
  for (let stageNum = 1; stageNum <= 6; stageNum++) {
    const stage = generateInfiniteArenaStage(rng, stageNum, prevEnv);
    assert.equal(stage.stageNumber, stageNum);
    assert.equal(stage.waves.length, 4, `Stage ${stageNum} always has exactly 4 waves of random dragons`);
    if (prevEnv) {
      assert.notEqual(
        stage.environmentId,
        prevEnv,
        `Stage ${stageNum} rotates to a new arena biome (${stage.environmentId} !== ${prevEnv})`
      );
    }
    prevEnv = stage.environmentId;

    for (let w = 0; w < 4; w++) {
      const wave = stage.waves[w];
      assert.equal(wave.waveIndex, w + 1);
      assert.ok(wave.dragon && wave.dragon.maxHp > 0);
      assert.ok(wave.loadout, 'Infinite wave enemy dragon rider has a valid 4-axis loadout');
    }
    assert.ok(stage.pickups.length >= 3, 'Each infinite stage spawns fresh sheep, gem, and metal arena pickups');
  }

  const wingman = generateRandomWingmanMonster(rng, 2, 4);
  assert.equal(wingman.assignedWaveSlot, 4);
  assert.ok(wingman.maxHp > 0);
});

test('WP-03 Warhammer: 360° Spin, Auto-Targeting Short-Range Projectile Throw & Return to Knight Hand', async () => {
  const {
    createWarhammerState,
    stampWarhammerToSandMatrix,
    stepWarhammer,
    WARHAMMER_SPIN_DURATION,
  } = await import('./warhammer');
  const { WorkbookSandMatrix } = await import('../simulation/WorkbookSandMatrix');

  const hammer = createWarhammerState();
  const anchorX = 300;
  const anchorY = 260;

  // 1. Out of short range (> 235px) -> stays IDLE in knight's hand
  const farEvents = stepWarhammer({
    hammer,
    dt: 0.05,
    anchorX,
    anchorY,
    facing: 1,
    arenaW: 1200,
    arenaH: 680,
    enemyDragon: { x: 800, y: 260, hp: 120, radius: 28 },
    monsters: [],
  });
  assert.equal(hammer.phase, 'IDLE', 'Hammer stays IDLE when enemy is outside short range');
  assert.equal( Boolean(farEvents.startedSpin360), false);

  // 2. Enemy enters short range (dist = 180px <= 235px) -> auto-targets and starts 360° spin!
  const enemy = { x: 480, y: 250, hp: 120, radius: 28 };
  const startSpinEv = stepWarhammer({
    hammer,
    dt: 0.02,
    anchorX,
    anchorY,
    facing: 1,
    arenaW: 1200,
    arenaH: 680,
    enemyDragon: enemy,
    monsters: [],
  });
  assert.equal(startSpinEv.startedSpin360, true, 'Auto-triggers 360° spin when enemy enters short range');
  assert.equal(hammer.phase, 'SPINNING_360');
  assert.equal(hammer.targetKind, 'ENEMY_DRAGON');

  // Verify 360-degree spin stamps metallic arc & hammer into WorkbookSandMatrix
  const sand = new WorkbookSandMatrix(300, 170, 8899);
  sand.clearTransientSpriteMasks();
  const stampedSpin = stampWarhammerToSandMatrix({
    sandMatrix: sand,
    hammer,
    anchorX,
    anchorY,
    weaponMaterial: 'MAT-03',
    arenaW: 1200,
  });
  assert.ok(stampedSpin >= 20, 'Stamps spinning Warhammer & 360° arc into sand matrix');

  // 3. Step through full 360° spin (WARHAMMER_SPIN_DURATION = 0.34s) -> launches projectile
  let launched = false;
  for (let i = 0; i < 20; i++) {
    const ev = stepWarhammer({
      hammer,
      dt: WARHAMMER_SPIN_DURATION / 10,
      anchorX,
      anchorY,
      facing: 1,
      arenaW: 1200,
      arenaH: 680,
      enemyDragon: enemy,
      monsters: [],
    });
    if (ev.launchedProjectile) {
      launched = true;
      break;
    }
  }
  assert.equal(launched, true, 'Completing the 360° spin launches the hammer projectile');
  assert.equal(hammer.phase, 'THROWN');
  assert.ok(Math.abs(hammer.spinAngle) >= Math.PI * 2 - 0.01, 'Knight spun the hammer a full 360 degrees (2π rad)');

  // 4. Step thrown projectile: auto-targets enemy, strikes it, and transitions to RETURNING
  let struckEnemy = false;
  for (let i = 0; i < 30; i++) {
    const ev = stepWarhammer({
      hammer,
      dt: 0.02,
      anchorX,
      anchorY,
      facing: 1,
      arenaW: 1200,
      arenaH: 680,
      enemyDragon: enemy,
      monsters: [],
    });
    if (ev.struckEnemyDragon) {
      struckEnemy = true;
      break;
    }
  }
  assert.equal(struckEnemy, true, 'Thrown Warhammer auto-targets and strikes the short-range enemy');
  assert.equal(hammer.phase, 'RETURNING', 'Warhammer transitions to RETURNING immediately after striking target');

  // 5. Step returning projectile: flies back and returns to the knight's hand
  let returned = false;
  for (let i = 0; i < 40; i++) {
    const ev = stepWarhammer({
      hammer,
      dt: 0.02,
      anchorX,
      anchorY,
      facing: 1,
      arenaW: 1200,
      arenaH: 680,
      enemyDragon: enemy,
      monsters: [],
    });
    if (ev.returnedToHand) {
      returned = true;
      break;
    }
  }
  assert.equal(returned, true, 'Warhammer returns cleanly to the knight hand');
  assert.equal(hammer.phase, 'IDLE');
  assert.ok(hammer.cooldown > 0, 'Warhammer enters brief cooldown after returning to hand');
});

// ============================================================================
// 24. FALLING-SAND DENSITY STRATIFICATION (WATER & OIL) & ALCHEMICAL REACTIONS
// ============================================================================
test('Falling-Sand Chemistry: Density Stratification (Oil/Water/Acid Layering), Phase Transforms & Alchemical Detonations', async () => {
  const {
    CellMat,
    WORKBOOK_REACTIONS,
    WorkbookSandMatrix,
    canDensitySwap,
    getMaterialDensity,
    reactionKey,
  } = await import('../simulation/WorkbookSandMatrix');

  // 1. Verify relative density scale for liquid & powder stratification (Oil < Frost < Ash < Water < Acid < Napalm < Magma)
  assert.ok(
    getMaterialDensity(CellMat.DarkShadow) < getMaterialDensity(CellMat.SeaWater),
    'DarkShadow (Shadow-Oil) is lighter than SeaWater and floats on top'
  );
  assert.ok(
    getMaterialDensity(CellMat.Frost) < getMaterialDensity(CellMat.SeaWater),
    'Frost slush is lighter than SeaWater'
  );
  assert.ok(
    getMaterialDensity(CellMat.SeaWater) < getMaterialDensity(CellMat.VenomAcid),
    'VenomAcid (Vitriol) is denser than SeaWater and sinks beneath it'
  );
  assert.ok(
    getMaterialDensity(CellMat.VenomAcid) < getMaterialDensity(CellMat.Hellfire),
    'Hellfire (Liquid Napalm) is denser than VenomAcid'
  );
  assert.ok(
    getMaterialDensity(CellMat.Hellfire) < getMaterialDensity(CellMat.Lava),
    'Lava (Molten Magma) is the densest liquid'
  );

  // Verify canDensitySwap rules
  assert.equal(
    canDensitySwap(CellMat.SeaWater, CellMat.DarkShadow),
    true,
    'Denser SeaWater above lighter DarkShadow oil swaps downward'
  );
  assert.equal(
    canDensitySwap(CellMat.DarkShadow, CellMat.SeaWater),
    false,
    'Lighter DarkShadow oil already on top of SeaWater does not sink'
  );
  assert.equal(
    canDensitySwap(CellMat.VenomAcid, CellMat.SeaWater),
    true,
    'Denser VenomAcid above SeaWater sinks through water'
  );
  assert.equal(
    canDensitySwap(CellMat.SeaWater, CellMat.Steam),
    true,
    'Buoyant Steam trapped beneath SeaWater bubbles upward'
  );

  // 2. Simulate Water & Oil (DarkShadow) + Acid (VenomAcid) stratification in a confined basin
  const basinSand = new WorkbookSandMatrix(300, 170, 4242);
  const bx = 120;
  const floorY = 120;
  // Build an indestructible U-shaped basin at x in [119..121], y in [115..120]
  for (let y = 114; y <= floorY; y++) {
    basinSand.setCell(bx - 1, y, CellMat.Obsidian, 0, 255);
    basinSand.setCell(bx + 1, y, CellMat.Obsidian, 0, 255);
  }
  basinSand.setCell(bx, floorY, CellMat.Obsidian, 0, 255);

  // Place lighter DarkShadow (Shadow-Oil, density 35) at the bottom of the column (y=119)
  // Place medium SeaWater (Water, density 50) in the middle (y=118)
  // Place heavy VenomAcid (Vitriol, density 68) at the top (y=117)
  basinSand.setCell(bx, 119, CellMat.DarkShadow, 1, 220);
  basinSand.setCell(bx, 118, CellMat.SeaWater, 1, 220);
  basinSand.setCell(bx, 117, CellMat.VenomAcid, 1, 220);

  // Step simulation several ticks so density stratification swaps them into equilibrium
  for (let i = 0; i < 8; i++) {
    basinSand.step(0.016);
  }

  assert.equal(
    basinSand.getMat(bx, 119),
    CellMat.VenomAcid,
    'Heaviest liquid (VenomAcid) sinks to the bottom of the basin'
  );
  assert.equal(
    basinSand.getMat(bx, 118),
    CellMat.SeaWater,
    'Medium-density liquid (SeaWater) settles in the middle layer'
  );
  assert.equal(
    basinSand.getMat(bx, 117),
    CellMat.DarkShadow,
    'Lightest liquid (DarkShadow Shadow-Oil) floats to the top layer'
  );

  // 3. Verify Chemical Phase Transformations (Non-Explosive)
  // 3a. Frost + SeaWater -> RimeIce (Cryo Flash-Freeze)
  const freezeReaction = WORKBOOK_REACTIONS.get(reactionKey(CellMat.Frost, CellMat.SeaWater));
  assert.ok(freezeReaction, 'Frost + SeaWater reaction exists');
  assert.equal(freezeReaction.nextSource, CellMat.RimeIce);
  assert.equal(freezeReaction.nextTarget, CellMat.RimeIce);

  const freezeSand = new WorkbookSandMatrix(300, 170, 5151);
  freezeSand.setCell(140, 130, CellMat.Obsidian, 0, 255);
  freezeSand.setCell(140, 129, CellMat.SeaWater, 1, 200);
  freezeSand.setCell(140, 128, CellMat.Frost, 2, 200);
  freezeSand.step(0.016);
  assert.equal(
    freezeSand.getMat(140, 129),
    CellMat.RimeIce,
    'Pooled SeaWater touched by Frost flash-freezes into solid RimeIce'
  );

  // 3b. HolyLight + VenomAcid -> SeaWater (Alchemical Purification)
  const purifySand = new WorkbookSandMatrix(300, 130, 6161);
  purifySand.setCell(150, 100, CellMat.Obsidian, 0, 255);
  purifySand.setCell(150, 99, CellMat.VenomAcid, 2, 200);
  purifySand.setCell(150, 98, CellMat.HolyLight, 1, 200);
  purifySand.step(0.016);
  assert.equal(
    purifySand.getMat(150, 99),
    CellMat.SeaWater,
    'VenomAcid purified by HolyLight transforms into clean SeaWater'
  );

  // 4. Verify Volatile Alchemical Detonations (Explosive Sand Chemistry)
  // 4a. VenomAcid + Fire -> Volatile Acid Detonation
  const acidFireSand = new WorkbookSandMatrix(300, 170, 7171);
  acidFireSand.setCell(160, 130, CellMat.Obsidian, 0, 255);
  acidFireSand.setCell(160, 129, CellMat.VenomAcid, 2, 210);
  acidFireSand.setCell(160, 128, CellMat.Fire, 1, 210);
  acidFireSand.step(0.016);

  assert.ok(
    acidFireSand.explosionTriggers.length >= 1,
    'VenomAcid + Fire triggers a physical alchemical detonation in explosionTriggers'
  );
  assert.equal(
    acidFireSand.explosionTriggers[0]?.label,
    'VOLATILE ACID IGNITION!',
    'Alchemical detonation records VOLATILE ACID IGNITION! reaction label'
  );
  assert.ok(
    acidFireSand.fxTriggers.some((f) => f.fx === 'ALCHEMICAL_DETONATION'),
    'Alchemical detonation emits ALCHEMICAL_DETONATION PixelFX trigger'
  );

  // 4b. Lateral 4-cardinal explosion: DarkShadow (Shadow-Oil) + Fire side-by-side on a ledge
  const oilFireSand = new WorkbookSandMatrix(300, 170, 8181);
  oilFireSand.setCell(170, 130, CellMat.Obsidian, 0, 255);
  oilFireSand.setCell(171, 130, CellMat.Obsidian, 0, 255);
  oilFireSand.setCell(170, 129, CellMat.DarkShadow, 2, 210);
  oilFireSand.setCell(171, 129, CellMat.Fire, 1, 210);
  oilFireSand.step(0.016);

  assert.ok(
    oilFireSand.explosionTriggers.some((e) => e.label === 'SHADOW-OIL IGNITION!'),
    'Adjacent DarkShadow oil and Fire on a ledge ignite laterally into a SHADOW-OIL IGNITION!'
  );
});

test('Suite 25: Egg-Stealing POI (POI-09), 8 Biome Lair Setups, Rarity Escape Lengths, Mother Dragon Pursuit & Flappy Side-Scroll Gauntlet', async () => {
  const {
    BIOME_EGG_LAIR_SETUPS,
    EGG_RARITY_ESCAPE_CONFIG,
    createBiomeEggPoiConfig,
    createEggEscapeState,
    stepEggEscapeScroll,
    triggerEggSnatchEscape,
  } = await import('./eggStealing');
  const { createInitialWorldState } = await import('./worldInit');

  // 1. Verify Rarity Escape Lengths increase monotonically: Common < Rare < Mythic < Planar
  assert.ok(
    EGG_RARITY_ESCAPE_CONFIG.Common.escapeLengthPx < EGG_RARITY_ESCAPE_CONFIG.Rare.escapeLengthPx &&
      EGG_RARITY_ESCAPE_CONFIG.Rare.escapeLengthPx < EGG_RARITY_ESCAPE_CONFIG.Mythic.escapeLengthPx &&
      EGG_RARITY_ESCAPE_CONFIG.Mythic.escapeLengthPx < EGG_RARITY_ESCAPE_CONFIG.Planar.escapeLengthPx,
    'Escape length scales strictly with Egg Rarity (Common < Rare < Mythic < Planar)'
  );

  // 2. Verify all 8 Biomes have unique Lair Setups, Nest Pedestals, Obstacle Styles & Mother Templates
  const allBiomes = [
    'ENV-01',
    'ENV-02',
    'ENV-03',
    'ENV-04',
    'ENV-05',
    'ENV-06',
    'ENV-P01',
    'ENV-P02',
  ] as const;
  const lairTitles = new Set<string>();
  const columnStyles = new Set<string>();

  for (const envId of allBiomes) {
    const setup = BIOME_EGG_LAIR_SETUPS[envId];
    assert.ok(setup, `BIOME_EGG_LAIR_SETUPS defines setup for ${envId}`);
    assert.equal(setup.environmentId, envId);
    assert.ok(setup.protectorLedges.length >= 2, `${envId} has biome-specific protector ledges`);
    assert.ok(setup.nestPedestalRect.w > 0, `${envId} has a nest pedestal ledge`);
    assert.equal(lairTitles.has(setup.lairTitle), false, `${envId} has unique lairTitle`);
    assert.equal(columnStyles.has(setup.escapeColumnStyle), false, `${envId} has unique escapeColumnStyle`);
    lairTitles.add(setup.lairTitle);
    columnStyles.add(setup.escapeColumnStyle);

    const poiConfig = createBiomeEggPoiConfig(envId, `test-${envId}`, 1);
    assert.equal(poiConfig.eggCargo.kind, 'DRAGON_EGG');
    assert.equal(poiConfig.eggCargo.environmentId, envId);
    assert.equal(
      poiConfig.escapeLengthPx,
      EGG_RARITY_ESCAPE_CONFIG[poiConfig.rarity].escapeLengthPx,
      `${envId} egg escape length matches its rarity tier (${poiConfig.rarity})`
    );
    assert.ok(poiConfig.motherDragon.maxHp > 0, `${envId} spawns a defending Mother Dragon`);
  }

  // 3. Verify Fight vs. Snatch-and-Run choice in triggerEggSnatchEscape
  const volcanicConfig = createBiomeEggPoiConfig('ENV-05', 'nest-volcanic', 1);

  // Case A: Snatch egg while Mother Dragon is still alive -> motherChasing = true
  const initialAliveState = createEggEscapeState({
    environmentId: 'ENV-05',
    rarity: volcanicConfig.rarity,
    targetDistancePx: volcanicConfig.escapeLengthPx,
  });
  assert.equal(initialAliveState.phase, 'NEST');
  const snatchedAliveState = triggerEggSnatchEscape(initialAliveState, {
    motherAlive: true,
    arenaW: 900,
    arenaH: 500,
    seed: 12345,
  });
  assert.equal(snatchedAliveState.phase, 'ESCAPING');
  assert.equal(
    snatchedAliveState.motherChasing,
    true,
    'Snatching the egg while Mother Dragon is alive triggers hot pursuit during the Flappy escape'
  );

  // Case B: Defeat Mother Dragon first, then pick up egg -> motherChasing = false
  const initialDefeatedState = createEggEscapeState({
    environmentId: 'ENV-05',
    rarity: volcanicConfig.rarity,
    targetDistancePx: volcanicConfig.escapeLengthPx,
  });
  const snatchedAfterKillState = triggerEggSnatchEscape(initialDefeatedState, {
    motherAlive: false,
    arenaW: 900,
    arenaH: 500,
    seed: 12345,
  });
  assert.equal(snatchedAfterKillState.phase, 'ESCAPING');
  assert.equal(
    snatchedAfterKillState.motherChasing,
    false,
    'Defeating Mother Dragon before taking the egg disables Mother Dragon chase during the escape'
  );

  // 4. Verify Flappy-style side-scroll obstacle collision, gate passage, and escape completion
  const firstGate = snatchedAliveState.obstacles[0];
  assert.ok(firstGate, 'Escape gauntlet generates scrolling obstacle gates');

  // Position first gate right at playerX so a 0.25s step scrolls it past playerX
  firstGate.x = 345;
  const safeStep = stepEggEscapeScroll(snatchedAliveState, {
    dt: 0.25,
    playerX: 350,
    playerY: firstGate.gapCenterY,
    playerRadius: 20,
    arenaH: 500,
    motherAlive: true,
  });
  assert.equal(safeStep.hitObstacle, false, 'Flying through the vertical gap avoids pillar collision');
  assert.equal(safeStep.justClearedGate, true, 'Passing gate x marks gate as cleared');
  assert.ok(safeStep.deltaScrollPx > 40, 'Side-scroll step returns positive deltaScrollPx');
  assert.equal(snatchedAliveState.gatesCleared, 1);

  // Verify scrollSpeedMultiplier modulates scroll speed smoothly
  const boostedStep = stepEggEscapeScroll(snatchedAfterKillState, {
    dt: 0.25,
    playerX: 400,
    playerY: 250,
    playerRadius: 20,
    arenaH: 500,
    motherAlive: false,
    scrollSpeedMultiplier: 1.3,
  });
  assert.ok(
    boostedStep.deltaScrollPx > safeStep.deltaScrollPx,
    'Pushing right accelerates side-scroll deltaScrollPx smoothly'
  );

  // Verify WorkbookSandMatrix.scrollArenaSandLeft shifts airborne sand left while keeping biome floor intact
  const { CellMat, WorkbookSandMatrix } = await import('../simulation/WorkbookSandMatrix');
  const scrollSand = new WorkbookSandMatrix(300, 170, 9988);
  scrollSand.initBiomeArena('ENV-01', []);
  scrollSand.setCell(120, 60, CellMat.Fire, 1, 200);
  scrollSand.scrollArenaSandLeft(5);
  assert.equal(
    scrollSand.getMat(115, 60),
    CellMat.Fire,
    'scrollArenaSandLeft shifts airborne falling-sand cells leftward by exact column count'
  );
  assert.equal(scrollSand.getMat(120, 60), CellMat.Empty);
  assert.notEqual(
    scrollSand.getMat(298, 165),
    CellMat.Empty,
    'scrollArenaSandLeft wrap-scrolls the biome floor seamlessly with no right-edge gap'
  );

  // Step with player colliding into the top pillar of the second gate
  const secondGate = snatchedAliveState.obstacles[1];
  secondGate.x = 352;
  snatchedAliveState.hitCooldown = 0;
  const lagBeforeHit = snatchedAliveState.motherPursuitLagPx;
  const hitStep = stepEggEscapeScroll(snatchedAliveState, {
    dt: 0.01,
    playerX: 350,
    playerY: 18, // inside top pillar
    playerRadius: 22,
    arenaH: 500,
    motherAlive: true,
  });
  assert.equal(hitStep.hitObstacle, true, 'Colliding with top obstacle pillar triggers hitObstacle');
  assert.ok(hitStep.damage > 0, 'Obstacle collision deals damage');
  assert.ok(
    snatchedAliveState.motherPursuitLagPx < lagBeforeHit,
    'Clipping an obstacle pillar allows the chasing Mother Dragon to close distance'
  );

  // Step across targetDistancePx to complete the escape
  snatchedAliveState.distanceScrolledPx = snatchedAliveState.targetDistancePx - 5;
  const finishStep = stepEggEscapeScroll(snatchedAliveState, {
    dt: 0.2,
    playerX: 350,
    playerY: 240,
    playerRadius: 20,
    arenaH: 500,
    motherAlive: true,
  });
  assert.equal(finishStep.justEscaped, true, 'Crossing targetDistancePx triggers justEscaped');
  assert.equal(snatchedAliveState.phase, 'ESCAPED');

  // 5. Verify WorldState initializes POI-09 Egg-Stealing Brood-Nests across biomes
  const world = createInitialWorldState(777);
  const eggPois = world.pois.filter((p) => p.archetypeId === 'POI-09');
  assert.equal(eggPois.length, 8, 'World map initializes 8 biome-specific POI-09 Egg-Stealing Nests');
  for (const poi of eggPois) {
    assert.ok(poi.nestEgg, `${poi.id} has nestEgg metadata`);
    assert.ok(
      poi.lootCargo.some((c) => c.kind === 'DRAGON_EGG'),
      `${poi.id} contains a physical DRAGON_EGG cargo pickup`
    );
  }
});

test('World Map PixelFX POI Dioramas (POI-01..POI-09): registered, animated 48x48 sand sprites & rarity variants', async () => {
  const { createFrame, clearFrame, createFx, composite } = await import('pixelfx');
  const {
    ALL_POI_ARCHETYPES,
    POI_SPRITE_TEX_W,
    POI_SPRITE_TEX_H,
    getPoiSpritePixelFxId,
  } = await import('./poiSpritePixelFx');
  const { POI_PIXELFX, getPixelFxModule } = await import('./pixelfxMaps');

  assert.equal(ALL_POI_ARCHETYPES.length, 9, 'All 9 POI archetypes (POI-01..POI-09) are defined');
  assert.equal(POI_SPRITE_TEX_W, 48);
  assert.equal(POI_SPRITE_TEX_H, 48);

  const countVisiblePixels = (rgba: Uint8ClampedArray): number => {
    let count = 0;
    for (let i = 3; i < rgba.length; i += 4) {
      if (rgba[i] > 0) count++;
    }
    return count;
  };

  const countChangedPixels = (a: Uint8ClampedArray, b: Uint8ClampedArray): number => {
    let changed = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) {
        changed++;
      }
    }
    return changed;
  };

  for (const poiId of ALL_POI_ARCHETYPES) {
    const fxId = getPoiSpritePixelFxId(poiId);
    assert.equal(POI_PIXELFX[poiId], fxId, `POI_PIXELFX[${poiId}] points to ${fxId}`);

    const mod = getPixelFxModule(fxId);
    assert.ok(mod, `Module ${fxId} is registered`);
    assert.deepEqual(
      mod.meta?.size,
      [POI_SPRITE_TEX_W, POI_SPRITE_TEX_H],
      `${fxId} declares 48x48 diorama dimensions`
    );

    const frame = createFrame(POI_SPRITE_TEX_W, POI_SPRITE_TEX_H);
    const rgbaA = new Uint8ClampedArray(POI_SPRITE_TEX_W * POI_SPRITE_TEX_H * 4);
    const rgbaB = new Uint8ClampedArray(POI_SPRITE_TEX_W * POI_SPRITE_TEX_H * 4);
    const inst = createFx(mod, {
      x: POI_SPRITE_TEX_W / 2,
      y: POI_SPRITE_TEX_H / 2,
      loop: true,
    });

    // Step 10 frames and capture snapshot A
    for (let f = 0; f < 10; f++) {
      inst.update(1 / 60);
    }
    clearFrame(frame);
    inst.draw(frame);
    composite(frame, rgbaA, null, 1.0);

    const visibleA = countVisiblePixels(rgbaA);
    assert.ok(
      visibleA >= 80,
      `${fxId} renders a substantial pixel diorama (${visibleA} visible pixels)`
    );

    // Step 18 more frames and capture snapshot B to verify live animation
    for (let f = 0; f < 18; f++) {
      inst.update(1 / 60);
    }
    clearFrame(frame);
    inst.draw(frame);
    composite(frame, rgbaB, null, 1.0);

    const diffPixels = countChangedPixels(rgbaA, rgbaB);
    assert.ok(
      diffPixels > 0,
      `${fxId} animates falling-sand / particle pixels across frames (${diffPixels} changed pixels)`
    );
  }

  // Verify POI-09 rarity tinting produces distinct egg visuals across rarities
  const modNest = getPixelFxModule(getPoiSpritePixelFxId('POI-09'));
  const renderRarity = (rarity: 'Common' | 'Rare' | 'Mythic' | 'Planar'): Uint8ClampedArray => {
    const frame = createFrame(POI_SPRITE_TEX_W, POI_SPRITE_TEX_H);
    const rgba = new Uint8ClampedArray(POI_SPRITE_TEX_W * POI_SPRITE_TEX_H * 4);
    const inst = createFx(modNest, {
      x: POI_SPRITE_TEX_W / 2,
      y: POI_SPRITE_TEX_H / 2,
      loop: true,
      rarity,
    } as Record<string, unknown>);
    for (let f = 0; f < 12; f++) {
      inst.update(1 / 60);
    }
    clearFrame(frame);
    inst.draw(frame);
    composite(frame, rgba, null, 1.0);
    return rgba;
  };

  const commonBuf = renderRarity('Common');
  const mythicBuf = renderRarity('Mythic');
  const planarBuf = renderRarity('Planar');

  const diffCommonMythic = countChangedPixels(commonBuf, mythicBuf);
  const diffMythicPlanar = countChangedPixels(mythicBuf, planarBuf);
  assert.ok(diffCommonMythic > 10, 'POI-09 Common vs Mythic egg dioramas render distinct palettes');
  assert.ok(diffMythicPlanar > 10, 'POI-09 Mythic vs Planar egg dioramas render distinct palettes');
});

test('World Map PixelFX Castle & Lair Dioramas (LAIR-01..LAIR-P02): registered, animated 56x56 sand sprites, faction banners & crowns', async () => {
  const { createFrame, clearFrame, createFx, composite } = await import('pixelfx');
  const {
    ALL_LAIR_ARCHETYPES,
    LAIR_SPRITE_TEX_W,
    LAIR_SPRITE_TEX_H,
    getLairSpritePixelFxId,
  } = await import('./lairSpritePixelFx');
  const { LAIR_PIXELFX, getPixelFxModule } = await import('./pixelfxMaps');

  assert.equal(ALL_LAIR_ARCHETYPES.length, 10, 'All 10 Castle & Lair archetypes (LAIR-01..LAIR-P02) are defined');
  assert.equal(LAIR_SPRITE_TEX_W, 56);
  assert.equal(LAIR_SPRITE_TEX_H, 56);

  const countVisiblePixels = (rgba: Uint8ClampedArray): number => {
    let count = 0;
    for (let i = 3; i < rgba.length; i += 4) {
      if (rgba[i] > 0) count++;
    }
    return count;
  };

  const countChangedPixels = (a: Uint8ClampedArray, b: Uint8ClampedArray): number => {
    let changed = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) {
        changed++;
      }
    }
    return changed;
  };

  for (const lairId of ALL_LAIR_ARCHETYPES) {
    const fxId = getLairSpritePixelFxId(lairId);
    assert.equal(LAIR_PIXELFX[lairId], fxId, `LAIR_PIXELFX[${lairId}] points to ${fxId}`);

    const mod = getPixelFxModule(fxId);
    assert.ok(mod, `Module ${fxId} is registered`);
    assert.deepEqual(
      mod.meta?.size,
      [LAIR_SPRITE_TEX_W, LAIR_SPRITE_TEX_H],
      `${fxId} declares 56x56 diorama dimensions`
    );

    const frame = createFrame(LAIR_SPRITE_TEX_W, LAIR_SPRITE_TEX_H);
    const rgbaA = new Uint8ClampedArray(LAIR_SPRITE_TEX_W * LAIR_SPRITE_TEX_H * 4);
    const rgbaB = new Uint8ClampedArray(LAIR_SPRITE_TEX_W * LAIR_SPRITE_TEX_H * 4);
    const inst = createFx(mod, {
      x: LAIR_SPRITE_TEX_W / 2,
      y: LAIR_SPRITE_TEX_H / 2,
      loop: true,
      bannerHex: '#f59e0b',
      hasCrown: true,
    } as Record<string, unknown>);

    for (let f = 0; f < 10; f++) {
      inst.update(1 / 60);
    }
    clearFrame(frame);
    inst.draw(frame);
    composite(frame, rgbaA, null, 1.0);

    const visibleA = countVisiblePixels(rgbaA);
    assert.ok(
      visibleA >= 180,
      `${fxId} renders a substantial 56x56 fortress/lair diorama (${visibleA} visible pixels)`
    );

    for (let f = 0; f < 18; f++) {
      inst.update(1 / 60);
    }
    clearFrame(frame);
    inst.draw(frame);
    composite(frame, rgbaB, null, 1.0);

    const diffPixels = countChangedPixels(rgbaA, rgbaB);
    assert.ok(
      diffPixels > 0,
      `${fxId} animates banners, embers, halos, or surf across frames (${diffPixels} changed pixels)`
    );
  }

  // Verify dynamic faction banner coloring & Two-Key Crown crest toggle on LAIR-05 Castle
  const castleMod = getPixelFxModule(getLairSpritePixelFxId('LAIR-05'));
  const renderCastle = (bannerHex: string, hasCrown: boolean): Uint8ClampedArray => {
    const frame = createFrame(LAIR_SPRITE_TEX_W, LAIR_SPRITE_TEX_H);
    const rgba = new Uint8ClampedArray(LAIR_SPRITE_TEX_W * LAIR_SPRITE_TEX_H * 4);
    const inst = createFx(castleMod, {
      x: LAIR_SPRITE_TEX_W / 2,
      y: LAIR_SPRITE_TEX_H / 2,
      loop: true,
      bannerHex,
      hasCrown,
    } as Record<string, unknown>);
    for (let f = 0; f < 12; f++) inst.update(1 / 60);
    clearFrame(frame);
    inst.draw(frame);
    composite(frame, rgba, null, 1.0);
    return rgba;
  };

  const goldCrowned = renderCastle('#f59e0b', true);
  const crimsonUncrowned = renderCastle('#ef4444', false);
  const goldUncrowned = renderCastle('#f59e0b', false);

  assert.ok(
    countChangedPixels(goldCrowned, crimsonUncrowned) > 25,
    'Castle dioramas visibly recolor roofs and fluttering faction banners'
  );
  assert.ok(
    countChangedPixels(goldCrowned, goldUncrowned) > 8,
    'Castle dioramas visibly toggle the golden Two-Key Sovereign Crown crest'
  );
});

test('Castle 4-Member Royal Families, Animated Royal Resource Sprite, Magic Royal Shield Bubble & Feast XP', async () => {
  const { LAIR_ARCHETYPE_CATALOG } = await import('./catalogs');
  const { grantDragonXp } = await import('./rules');
  const { createInitialWorldState } = await import('./worldInit');
  const {
    applyDragonKickToPickup,
    applyExplosionImpulseToPickup,
    calculateRoyalFeastXp,
    stampResourcePickupSprite,
    stepRoyalBehavior,
    triggerRoyalMagicShield,
  } = await import('./resourceSprites');
  const { CellMat, WorkbookSandMatrix } = await import('../simulation/WorkbookSandMatrix');

  // 1. Every castle in the world starts with a full Royal Family of 4 (King, Queen, Prince, Princess)
  const world = createInitialWorldState(1337);
  const castles = world.settlements.filter(
    (s) => LAIR_ARCHETYPE_CATALOG[s.archetypeId].isCastle
  );
  assert.ok(castles.length >= 7, `Expected all 7 castles in world (got ${castles.length})`);

  for (const castle of castles) {
    assert.equal(
      castle.royalCourt.length,
      4,
      `${castle.name} starts with a full Royal Family of 4`
    );
    const sovereigns = castle.royalCourt.filter((r) => r.rank === 'BIO-04');
    const heirs = castle.royalCourt.filter((r) => r.rank === 'BIO-03');
    assert.equal(sovereigns.length, 2, `${castle.name} has 2 Sovereigns (King & Queen)`);
    assert.equal(heirs.length, 2, `${castle.name} has 2 Heirs (Prince & Princess)`);
    assert.equal(sovereigns[0].spouseId, sovereigns[1].id);
    assert.equal(sovereigns[1].spouseId, sovereigns[0].id);
  }

  // 2. Royal resource sprite stamps cleanly into WorkbookSandMatrix while walking AND inside golden Magic Royal Shield
  const heartlandCastle = castles.find((c) => c.id === 'set-castle-heartland')!;
  const royalDefender = heartlandCastle.royalCourt[0];
  const royalCargo = {
    id: `siege-royal-${royalDefender.id}`,
    kind: 'ROYAL' as const,
    royal: royalDefender,
    name: royalDefender.name,
    weight: 4,
  };

  const sandWalk = new WorkbookSandMatrix(300, 170, 8801);
  sandWalk.clearTransientSpriteMasks();
  const walkPixels = stampResourcePickupSprite({
    sandMatrix: sandWalk,
    arenaX: 600,
    arenaY: 320,
    item: royalCargo,
    animTime: 0.4,
    facing: 1,
    hopPhase: 0.2,
    royalShielded: false,
  });
  assert.ok(walkPixels >= 50, `Walking Royal sprite stamps crisp pixel art (${walkPixels} px)`);

  const sandShield = new WorkbookSandMatrix(300, 170, 8802);
  sandShield.clearTransientSpriteMasks();
  const shieldPixels = stampResourcePickupSprite({
    sandMatrix: sandShield,
    arenaX: 600,
    arenaY: 320,
    item: royalCargo,
    animTime: 0.4,
    facing: 1,
    hopPhase: 0.2,
    royalShielded: true,
  });
  assert.ok(
    shieldPixels > walkPixels + 45,
    `Magic Royal Shield adds golden bubble + crown crest pixels (${shieldPixels} vs ${walkPixels})`
  );

  // Verify the shielded bubble + crown crest stamped CrownToken cells
  let crownTokenCells = 0;
  for (let y = 0; y < sandShield.height; y++) {
    for (let x = 0; x < sandShield.width; x++) {
      if (sandShield.getMat(x, y) === CellMat.CrownToken) crownTokenCells++;
    }
  }
  assert.ok(
    crownTokenCells >= 90,
    `Magic Royal Shield stamps golden CrownToken bubble & crown (${crownTokenCells} cells)`
  );

  // 3. Behavior: walks/hops like sheep until damaged -> Magic Royal Shield protects from kicks/explosions
  const ledges = [{ x: 460, y: 340, w: 280, h: 16 }];
  const royalBody: import('./resourceSprites').PhysicalPickupBody = {
    id: 'pk-royal-test',
    item: royalCargo,
    x: 600,
    y: 324,
    vx: 0,
    vy: 0,
    floatingCrown: false,
    facing: 1,
    wanderTimer: 2,
    hopTimer: 0.2,
    hopPhase: 0,
    kickCooldown: 0,
    spinPhase: 0,
  };

  const startX = royalBody.x;
  for (let i = 0; i < 30; i++) {
    stepRoyalBehavior(royalBody, 1 / 60, ledges, 1200, 680, () => 0.4);
  }
  assert.ok(
    Math.abs(royalBody.x - startX) > 8,
    'Unshielded Royal walks/hops across ledges like sheep'
  );

  // Trigger Magic Royal Shield on first damage (idempotent on repeated hits)
  assert.equal(triggerRoyalMagicShield(royalBody), true, 'First damage activates Magic Royal Shield');
  assert.equal(royalBody.royalShielded, true);
  assert.equal(
    triggerRoyalMagicShield(royalBody),
    false,
    'Already shielded Royal ignores subsequent shield activation'
  );

  // Shielded Royal is protected from dragon kicks & explosion blasts
  assert.equal(
    applyDragonKickToPickup(royalBody, royalBody.x - 10, royalBody.y, 260, 0, 1.0, 1200),
    false,
    'Magic Royal Shield blocks dragon kick knockback'
  );
  assert.equal(
    applyExplosionImpulseToPickup(royalBody, royalBody.x + 12, royalBody.y, 200, 450, 1200),
    false,
    'Magic Royal Shield blocks explosion blast impulse'
  );

  // Shielded Royal hovers safely in place instead of falling to the bottom
  const shieldY = royalBody.y;
  for (let i = 0; i < 40; i++) {
    stepRoyalBehavior(royalBody, 1 / 60, ledges, 1200, 680, () => 0.4);
  }
  assert.ok(
    Math.abs(royalBody.y - shieldY) < 40,
    'Shielded Royal hovers safely in the golden bubble awaiting pickup'
  );

  // 4. Feeding captured Royals to Dragons grants significant XP & levels them up
  const kingXp = calculateRoyalFeastXp(heartlandCastle.royalCourt[0]); // BIO-04
  const princeXp = calculateRoyalFeastXp(heartlandCastle.royalCourt[2]); // BIO-03
  assert.ok(kingXp >= 600, `Feeding a captured Sovereign grants major XP (${kingXp} XP)`);
  assert.ok(princeXp >= 400, `Feeding a captured Heir grants significant XP (${princeXp} XP)`);

  const youngDragon = makeTestDragon({ id: 'drg-feast-test', level: 1, xp: 0 });
  const fedDragon = grantDragonXp(youngDragon, kingXp);
  assert.ok(
    fedDragon.level >= 3,
    `Feeding a captured Sovereign levels a Lv 1 dragon significantly (now Lv ${fedDragon.level})`
  );
});

// ============================================================================
// SUITE 29: ELEMENT & FALLING-SAND CHEMISTRY OVERHAUL (22 MATERIALS, REACTION LUT,
//           WATER HUB MICRO-SOURCES, ZERO-G & ELECTRIFIED FLAGS, HITBOX-LOCKED BURSTS)
// ============================================================================

test('Suite 29: Element Catalog, 22-Material Chemistry LUT, Water Hub, Zero-G/Electrified Flags & Hitbox-Locked Bursts', async () => {
  const {
    COLOR_CATALOG,
    DRAGON_ELEMENTS,
    DUAL_ELEMENT_COMBOS,
    formatGemElementLabel,
    GEM_CATALOG,
    getDualComboTag,
    getElementDisplayName,
    MONSTER_CATALOG,
  } = await import('./catalogs');
  const { DRAGON_COLOR_PIXELFX } = await import('./pixelfxMaps');
  const {
    CellMat,
    CELL_OWNER_ENEMY,
    CELL_OWNER_NEUTRAL,
    CELL_OWNER_PLAYER,
    dragonColorToCellMat,
    FLAG_ELECTRIFIED,
    FLAG_SUSPENDED,
    hexToAbgr,
    isCellElectrified,
    isCellSuspended,
    lookupReactionRule,
    MAT_PROPS,
    WorkbookSandMatrix,
  } = await import('../simulation/WorkbookSandMatrix');
  const {
    CELESTIAL_ECLIPSE_COLORS,
    evaluateReactionBurstHit,
    REACTION_PIXELFX_CONFIGS,
    ReactionBurstCoalescer,
    SAND_TO_CANVAS_SCALE,
  } = await import('./customJoustPixelFx');

  // 1. Verify all 14 Dragon Element definitions (Y-C01..Y-P02) & Seraph disambiguation
  const expectedNames: Record<string, string> = {
    'Y-C01': 'Fire',
    'Y-C02': 'Ice',
    'Y-C03': 'Lightning',
    'Y-C04': 'Acid',
    'Y-R01': 'Holy',
    'Y-R02': 'Dark',
    'Y-R03': 'Arcane',
    'Y-R04': 'Ghost',
    'Y-M01': 'Skeleton',
    'Y-M02': 'Star Void',
    'Y-M03': 'Metal',
    'Y-M04': 'Dual-Element',
    'Y-P01': 'Angel',
    'Y-P02': 'Demon',
  };
  for (const [id, expectedName] of Object.entries(expectedNames)) {
    const def = DRAGON_ELEMENTS[id as keyof typeof DRAGON_ELEMENTS];
    assert.ok(def, `DRAGON_ELEMENTS[${id}] exists`);
    assert.equal(def.name, expectedName, `DRAGON_ELEMENTS[${id}].name === ${expectedName}`);
    assert.equal(COLOR_CATALOG[id as keyof typeof COLOR_CATALOG].name, expectedName);
    assert.ok(
      def.palette.outline && def.palette.midtone && def.palette.highlight && def.palette.accent
    );
    assert.equal(
      DRAGON_COLOR_PIXELFX[id as keyof typeof DRAGON_COLOR_PIXELFX].palette.length,
      9,
      `DRAGON_COLOR_PIXELFX[${id}] has 9-step palette`
    );
  }

  assert.equal(
    getElementDisplayName('Y-M04', 'Y-C01'),
    'Dual-Element (Fire/Ice)',
    'Dual-Element displays primary/secondary element pair'
  );
  assert.equal(getDualComboTag('Y-C01', 'Y-C02')?.comboName, 'Thermal Geyser');
  assert.equal(getDualComboTag('Y-R01', 'Y-R02')?.comboName, 'Twilight Eclipse');
  assert.equal(DUAL_ELEMENT_COMBOS.length, 7);
  assert.equal(GEM_CATALOG['GEM-02'].name, 'Ice Gem');
  assert.equal(GEM_CATALOG['GEM-04'].name, 'Acid Gem');
  assert.equal(formatGemElementLabel('Frost'), 'Ice');
  assert.equal(formatGemElementLabel('Venom'), 'Acid');
  assert.equal(MONSTER_CATALOG['M-T04'].name, 'Seraph', 'M-T04 renamed to Seraph to disambiguate from Angel');

  // 2. Verify all 22 falling-sand materials, dragonColorToCellMat mappings & surfaceGlint
  assert.equal(dragonColorToCellMat('Y-M01'), CellMat.BoneShrapnel);
  assert.equal(dragonColorToCellMat('Y-M02'), CellMat.VoidMotes);
  assert.equal(dragonColorToCellMat('Y-M03'), CellMat.MoltenSlag);
  assert.equal(dragonColorToCellMat('Y-P01'), CellMat.CelestialLight);
  assert.equal(dragonColorToCellMat('Y-P02'), CellMat.Lava);
  assert.equal(MAT_PROPS[CellMat.DarkShadow].surfaceGlint, hexToAbgr('#8E54CC'));
  assert.equal(MAT_PROPS[CellMat.Oil].surfaceGlint, hexToAbgr('#78634A'));
  assert.equal(MAT_PROPS[CellMat.VenomAcid].surfaceGlint, hexToAbgr('#C8FF66'));
  assert.equal(MAT_PROPS[CellMat.SeaWater].surfaceGlint, hexToAbgr('#91C8FF'));

  // 3. Verify O(1) REACTION_LUT across all 7 reaction families
  const lavaWater = lookupReactionRule(CellMat.Lava, CellMat.SeaWater);
  assert.ok(lavaWater, 'Lava + SeaWater reaction exists in LUT');
  assert.equal(lavaWater.outA, CellMat.Obsidian);
  assert.equal(lavaWater.outB, CellMat.Steam);
  assert.equal(lavaWater.fx, 'OBSIDIAN_CRUST');

  const acidBone = lookupReactionRule(CellMat.VenomAcid, CellMat.BoneShrapnel);
  assert.ok(acidBone, 'VenomAcid + BoneShrapnel reaction exists in LUT');
  assert.equal(acidBone.outA, CellMat.ToxicVapor);
  assert.equal(acidBone.outB, CellMat.Empty);

  const eclipse = lookupReactionRule(CellMat.CelestialLight, CellMat.DarkShadow);
  assert.ok(eclipse, 'CelestialLight + DarkShadow reaction exists in LUT');
  assert.equal(eclipse.fx, 'ECLIPSE_FLASH');
  assert.equal(CELESTIAL_ECLIPSE_COLORS.coreFill, '#1B0C2E');

  const voidErase = lookupReactionRule(CellMat.VoidMotes, CellMat.VenomAcid);
  assert.ok(voidErase, 'VoidMotes erases normal hazard materials');
  assert.equal(voidErase.outB, CellMat.Empty);

  const voidBedrock = lookupReactionRule(CellMat.VoidMotes, CellMat.Obsidian);
  assert.equal(voidBedrock, null, 'VoidMotes cannot erase Obsidian/Bedrock');

  // 4. Verify Water Hub micro-sources (ENV-03 puddles, ENV-05 trough, ENV-01 meltwater)
  const sandEnv03 = new WorkbookSandMatrix(240, 136, 303);
  sandEnv03.initBiomeArena('ENV-03', [{ x: 200, y: 240, w: 120, h: 20, cracked: false }]);
  let env03WaterCount = 0;
  for (let i = 0; i < sandEnv03.cells.length; i++) {
    if ((sandEnv03.cells[i] & 0xff) === CellMat.SeaWater) env03WaterCount++;
  }
  assert.ok(env03WaterCount > 0, `ENV-03 Storm Peaks has rain puddle SeaWater cells (${env03WaterCount})`);

  const sandEnv05 = new WorkbookSandMatrix(240, 136, 305);
  sandEnv05.initBiomeArena('ENV-05', []);
  let env05WaterCount = 0;
  for (let i = 0; i < sandEnv05.cells.length; i++) {
    if ((sandEnv05.cells[i] & 0xff) === CellMat.SeaWater) env05WaterCount++;
  }
  assert.ok(env05WaterCount >= 20, `ENV-05 Pastoral Heartland has stone fountain trough SeaWater cells (${env05WaterCount})`);

  // Verify Frost thaws into SeaWater droplets in hot biomes (ENV-01)
  const sandMelt = new WorkbookSandMatrix(40, 40, 401);
  sandMelt.environmentId = 'ENV-01';
  for (let x = 5; x < 25; x++) {
    sandMelt.setCell(x, 15, CellMat.Frost, CELL_OWNER_NEUTRAL, 2);
  }
  sandMelt.step(1 / 60);
  let meltedToWater = 0;
  for (let i = 0; i < sandMelt.cells.length; i++) {
    if ((sandMelt.cells[i] & 0xff) === CellMat.SeaWater) meltedToWater++;
  }
  assert.ok(meltedToWater > 0, `Expiring Frost cells thaw into SeaWater droplets (${meltedToWater} cells)`);

  // 5. Verify FLAG_SUSPENDED (Zero-G from ArcaneAether) & FLAG_ELECTRIFIED (BFS pool conduction)
  const sandFlags = new WorkbookSandMatrix(40, 40, 501);
  sandFlags.setCell(15, 15, CellMat.Fire, CELL_OWNER_PLAYER, 20, 0, FLAG_SUSPENDED);
  assert.equal(isCellSuspended(sandFlags.getRaw(15, 15)), true, 'FLAG_SUSPENDED bit is packed at bit 25');

  // Place a connected pool of 6 SeaWater cells in an Obsidian basin and electrify via Lightning reaction
  for (let x = 9; x <= 16; x++) {
    sandFlags.setCell(x, 26, CellMat.Obsidian, CELL_OWNER_NEUTRAL, 255);
  }
  sandFlags.setCell(9, 25, CellMat.Obsidian, CELL_OWNER_NEUTRAL, 255);
  sandFlags.setCell(16, 25, CellMat.Obsidian, CELL_OWNER_NEUTRAL, 255);
  for (let x = 10; x < 16; x++) {
    sandFlags.setCell(x, 25, CellMat.SeaWater, CELL_OWNER_NEUTRAL, 180);
  }
  sandFlags.setCell(12, 24, CellMat.Lightning, CELL_OWNER_PLAYER, 25);
  sandFlags.step(1 / 60);
  let electrifiedWaterCells = 0;
  for (let x = 10; x < 16; x++) {
    const raw = sandFlags.getRaw(x, 25);
    if ((raw & 0xff) === CellMat.SeaWater && isCellElectrified(raw)) {
      electrifiedWaterCells++;
    }
  }
  assert.ok(
    electrifiedWaterCells >= 4,
    `Lightning electrifies connected SeaWater pool via BFS (${electrifiedWaterCells} cells)`
  );

  // 6. Verify Hitbox-Locked Reaction Bursts (hitboxRadiusPx === sandRadiusCells * 4, Coalescer & Damage)
  for (const [kind, cfg] of Object.entries(REACTION_PIXELFX_CONFIGS)) {
    assert.equal(
      cfg.hitboxRadiusPx,
      cfg.sandRadiusCells * SAND_TO_CANVAS_SCALE,
      `${kind}: hitboxRadiusPx (${cfg.hitboxRadiusPx}) === sandRadiusCells (${cfg.sandRadiusCells}) * ${SAND_TO_CANVAS_SCALE}`
    );
  }

  const coalescer = new ReactionBurstCoalescer();
  const frame1Bursts = coalescer.trySpawnBursts(
    [
      { kind: 'NAPALM_POP', x: 50, y: 50, owner: CELL_OWNER_PLAYER },
      // Same 12x12 bucket within 80ms -> must coalesce
      { kind: 'NAPALM_POP', x: 52, y: 53, owner: CELL_OWNER_PLAYER },
      { kind: 'SPARK_OIL_BLAST', x: 90, y: 40, owner: CELL_OWNER_NEUTRAL },
      { kind: 'FUME_BURST', x: 130, y: 60, owner: CELL_OWNER_ENEMY },
      { kind: 'ECLIPSE_FLASH', x: 170, y: 80, owner: CELL_OWNER_PLAYER },
      // 5th distinct bucket in same frame -> capped at max 4 bursts/frame
      { kind: 'OBSIDIAN_CRUST', x: 210, y: 100, owner: CELL_OWNER_PLAYER },
    ],
    1000
  );
  assert.equal(
    frame1Bursts.length,
    4,
    'ReactionBurstCoalescer deduplicates 12x12 buckets and caps at 4 bursts per frame'
  );

  const napalmBurst = frame1Bursts[0];
  const hitInside = evaluateReactionBurstHit(
    napalmBurst,
    'target-1',
    napalmBurst.sandX * SAND_TO_CANVAS_SCALE + 16,
    napalmBurst.sandY * SAND_TO_CANVAS_SCALE,
    18,
    1200
  );
  assert.equal(hitInside.hit, true, 'Actor inside hitboxRadiusPx receives reaction burst hit');
  assert.ok(hitInside.damage > 0);

  const duplicateHit = evaluateReactionBurstHit(
    napalmBurst,
    'target-1',
    napalmBurst.sandX * SAND_TO_CANVAS_SCALE + 16,
    napalmBurst.sandY * SAND_TO_CANVAS_SCALE,
    18,
    1200
  );
  assert.equal(duplicateHit.hit, false, 'hitEntityIds prevents hitting the same actor twice in one burst');
});

test('Suite 30: Common Dragon Body & Wing Refinements (Drake 2-Leg, Dragon 4-Leg Grounded, Rampant 4-Leg Rearing + Front Claw Attack, Wyvern 2-Leg + Long Stinger Tail Attack)', async () => {
  const {
    evaluateRampantClawAttack,
    evaluateWyvernStingerAttack,
    getCommonDragonAnatomySpec,
    inspectCommonDragonRigParts,
  } = await import('./dragonRig');

  // 1. Verify getCommonDragonAnatomySpec invariants across all 4 common bodies
  const drakeSpec = getCommonDragonAnatomySpec('X-C01');
  assert.equal(drakeSpec.totalLegs, 2, 'Drake (X-C01) has 2 legs');
  assert.equal(drakeSpec.hindLegCount, 2);
  assert.equal(drakeSpec.foreLegCount, 0);
  assert.equal(drakeSpec.wingArchetype, 'ARMORED_PINION');

  const dragonSpec = getCommonDragonAnatomySpec('X-C02');
  assert.equal(dragonSpec.totalLegs, 4, 'Dragon (X-C02) has 4 legs');
  assert.equal(dragonSpec.groundedFourLegs, true, 'Dragon (X-C02) has all 4 legs planted on the ground');
  assert.equal(dragonSpec.wingArchetype, 'ROYAL_BROAD_BAT');

  const wyvernSpec = getCommonDragonAnatomySpec('X-C03');
  assert.equal(wyvernSpec.totalLegs, 2, 'Wyvern (X-C03) has 2 legs');
  assert.equal(wyvernSpec.foreLegCount, 0);
  assert.equal(wyvernSpec.hasRearStingerAttack, true, 'Wyvern (X-C03) has rear stinger tail attack');
  assert.ok(wyvernSpec.tailSegmentCount >= 9, 'Wyvern (X-C03) has a 9-segment long trailing tail');
  assert.equal(wyvernSpec.wingArchetype, 'SWEPT_WING_ARM');

  const rampantSpec = getCommonDragonAnatomySpec('X-C04');
  assert.equal(rampantSpec.totalLegs, 4, 'Rampant (X-C04) has 4 legs');
  assert.equal(rampantSpec.rearingUpright, true, 'Rampant (X-C04) stands upright on its 2 hind legs');
  assert.equal(rampantSpec.hasFrontClawAttack, true, 'Rampant (X-C04) has front-leg claw attack');
  assert.equal(rampantSpec.wingArchetype, 'HERALDIC_MANTLE');

  // 2. Verify actual 3D voxel buffer anatomy via inspectCommonDragonRigParts
  const drakeRig = inspectCommonDragonRigParts({
    dragon: makeTestDragon({ body: 'X-C01' }),
  });
  const dragonRig = inspectCommonDragonRigParts({
    dragon: makeTestDragon({ body: 'X-C02' }),
  });
  const wyvernRig = inspectCommonDragonRigParts({
    dragon: makeTestDragon({ body: 'X-C03' }),
  });
  const rampantRig = inspectCommonDragonRigParts({
    dragon: makeTestDragon({ body: 'X-C04' }),
  });

  // Drake (X-C01) has heavy hind legs and ZERO forelegs
  assert.ok(drakeRig.hindLegVoxelCount > 40, 'Drake has muscular hind leg voxels');
  assert.equal(drakeRig.foreLegVoxelCount, 0, 'Drake (2 legs) has 0 foreleg voxels');

  // Dragon (X-C02) has 4 legs with both hind feet and forefeet planted on the same ground plane
  assert.ok(dragonRig.hindLegVoxelCount > 30, 'Dragon has hind leg voxels');
  assert.ok(dragonRig.foreLegVoxelCount > 25, 'Dragon (4 legs) has foreleg voxels');
  assert.ok(
    dragonRig.foreFootMaxWy !== null &&
      Math.abs(dragonRig.hindFootMaxWy - dragonRig.foreFootMaxWy) <= 1,
    `Dragon 4 legs rest on shared ground plane (hindMaxY=${dragonRig.hindFootMaxWy}, foreMaxY=${dragonRig.foreFootMaxWy})`
  );

  // Rampant (X-C04) has 4 legs, standing on 2 hind legs while its 2 front legs are raised high for a front claw attack
  assert.ok(rampantRig.hindLegVoxelCount > 30, 'Rampant has standing hind leg voxels');
  assert.ok(rampantRig.foreLegVoxelCount > 25, 'Rampant has raised front claw-leg voxels');
  assert.ok(
    rampantRig.foreFootMaxWy !== null &&
      rampantRig.foreFootMaxWy < rampantRig.hindFootMaxWy - 9,
    `Rampant front legs are raised high off the ground (foreMaxY=${rampantRig.foreFootMaxWy} vs hindMaxY=${rampantRig.hindFootMaxWy})`
  );
  assert.ok(
    rampantRig.foreClawForwardMostWx !== null &&
      dragonRig.foreClawForwardMostWx !== null &&
      rampantRig.foreClawForwardMostWx > dragonRig.foreClawForwardMostWx + 4,
    `Rampant front claws reach forward ahead of chest (rampantWx=${rampantRig.foreClawForwardMostWx} vs dragonWx=${dragonRig.foreClawForwardMostWx})`
  );

  // Wyvern (X-C03) has 2 legs, wide swept wings, and a curled scorpion stinger tail extending behind Dragon
  assert.ok(wyvernRig.hindLegVoxelCount > 30, 'Wyvern has 2 hind legs');
  assert.equal(wyvernRig.foreLegVoxelCount, 0, 'Wyvern (2 legs) has 0 foreleg voxels');
  assert.ok(wyvernRig.stingerVoxelCount > 40, `Wyvern has prominent curled barbed tail stinger voxels (${wyvernRig.stingerVoxelCount})`);
  assert.ok(
    wyvernRig.tailRearMostWx < dragonRig.tailRearMostWx - 8 &&
      wyvernRig.tailRearMostWx <= drakeRig.tailRearMostWx,
    `Wyvern curled stinger tail extends well behind Dragon (${wyvernRig.tailRearMostWx} vs Dragon ${dragonRig.tailRearMostWx}, Drake ${drakeRig.tailRearMostWx})`
  );
  assert.ok(
    wyvernRig.wingOuterSpanWx >= drakeRig.wingOuterSpanWx + 6,
    `Wyvern swept wing-arms have wider span (${wyvernRig.wingOuterSpanWx}) than Drake compact armored pinions (${drakeRig.wingOuterSpanWx})`
  );

  // 3. Verify Rampant (X-C04) Front-Leg Claw Attack hits opponents in front and ignores opponents behind
  const rampantFrontHit = evaluateRampantClawAttack({
    attackerX: 400,
    attackerY: 300,
    attackerFacing: 1,
    attackerDragon: { body: 'X-C04', level: 3 },
    targetX: 465,
    targetY: 292,
  });
  assert.equal(rampantFrontHit.canStrike, true);
  assert.equal(rampantFrontHit.hit, true, 'Rampant front-leg claw attack hits opponent in front');
  assert.ok(rampantFrontHit.damage >= 25);
  assert.ok(rampantFrontHit.knockbackVx > 0, 'Rampant facing right knocks frontal opponent rightward');

  const rampantRearMiss = evaluateRampantClawAttack({
    attackerX: 400,
    attackerY: 300,
    attackerFacing: 1,
    attackerDragon: { body: 'X-C04', level: 3 },
    targetX: 330,
    targetY: 292,
  });
  assert.equal(rampantRearMiss.hit, false, 'Rampant front-leg claw attack does NOT hit opponents behind it');

  // 4. Verify Wyvern (X-C03) Rear Tail-Stinger Attack hits opponents behind and ignores opponents in front
  const wyvernRearHit = evaluateWyvernStingerAttack({
    attackerX: 500,
    attackerY: 300,
    attackerFacing: 1,
    attackerDragon: { body: 'X-C03', level: 3 },
    targetX: 410,
    targetY: 304,
  });
  assert.equal(wyvernRearHit.canStrike, true);
  assert.equal(wyvernRearHit.hit, true, 'Wyvern rear tail-stinger attack hits opponent behind the Wyvern');
  assert.equal(wyvernRearHit.status, 'CORRODE');
  assert.ok(wyvernRearHit.knockbackVx < 0, 'Wyvern facing right knocks rear opponent leftward away from tail');

  const wyvernFrontMiss = evaluateWyvernStingerAttack({
    attackerX: 500,
    attackerY: 300,
    attackerFacing: 1,
    attackerDragon: { body: 'X-C03', level: 3 },
    targetX: 575,
    targetY: 304,
  });
  assert.equal(wyvernFrontMiss.hit, false, 'Wyvern rear tail-stinger attack does NOT hit opponents in front of it');
});

test('Suite 31 — 4-Colour Grey Dragon Bodies (All 4 Common + All 4 Noble) & Heads (4 Common + 4 Noble) + 4-Axis Matrix Recovery', async () => {
  const {
    COMMON_BODY_4GREY_SPRITES,
    composeCommonDragonBodyWithHead4Grey,
    composeDragonBodyWithHead4Grey,
    composeNobleDragonBodyWithHead4Grey,
    computeWingFlapTransform,
    DRAGON_4GREY_PALETTE,
    DRAGON_BASE_BODY_4GREY,
    DRAGON_BASE_BODY_HEIGHT,
    DRAGON_BASE_BODY_WIDTH,
    DRAGON_HEAD_4GREY_SPRITES,
    DRAGON_HEADLESS_BODY_4GREY,
    NOBLE_BODY_4GREY_SPRITES,
    NOBLE_HEAD_4GREY_SPRITES,
    parse4GreyChar,
    recoverDragonColorFrom4Grey,
    SEPARATED_WINGED_DRAGON_SPRITES,
    UNWRAPPED_NOBLE_BODY_4GREY_SPRITES,
  } = await import('./dragonBaseSprites');
  const {
    advanceSerpentineHistory,
    createSerpentineHistory,
    inspectCommonDragonRigParts,
    inspectNobleDragonSerpentineFlow,
  } = await import('./dragonRig');
  const { COLOR_CATALOG } = await import('./catalogs');

  // 1. Verify strictly 4-colour grey palette
  assert.equal(DRAGON_4GREY_PALETTE.length, 4, 'Base sprite palette has strictly 4 grey levels');
  for (const hexStr of DRAGON_4GREY_PALETTE) {
    const r = parseInt(hexStr.slice(1, 3), 16);
    const g = parseInt(hexStr.slice(3, 5), 16);
    const b = parseInt(hexStr.slice(5, 7), 16);
    assert.equal(r, g, `Palette entry ${hexStr} is pure achromatic grey (R===G)`);
    assert.equal(g, b, `Palette entry ${hexStr} is pure achromatic grey (G===B)`);
  }

  // 2. Verify all 4 Common Bodies (X-C01..X-C04) full + headless grids use strictly 4 grey tones ('0'..'3') + '.'
  assert.equal(DRAGON_BASE_BODY_4GREY.length, DRAGON_BASE_BODY_HEIGHT);
  assert.equal(DRAGON_HEADLESS_BODY_4GREY[0].length, DRAGON_BASE_BODY_WIDTH);
  for (const bodyId of ['X-C01', 'X-C02', 'X-C03', 'X-C04'] as const) {
    const tmpl = COMMON_BODY_4GREY_SPRITES[bodyId];
    for (const [label, grid] of [
      [`${bodyId}.fullGrid`, tmpl.fullGrid],
      [`${bodyId}.headlessGrid`, tmpl.headlessGrid],
    ] as const) {
      assert.equal(grid.length, tmpl.height, `${label} height matches template`);
      const toneCounts = [0, 0, 0, 0];
      for (const row of grid) {
        assert.equal(row.length, tmpl.width, `${label} row width matches template`);
        for (const ch of row) {
          if (ch === '.') continue;
          const tone = parse4GreyChar(ch);
          assert.ok(tone !== null, `${label} contains only '0'..'3' or '.' (found '${ch}')`);
          toneCounts[tone!]++;
        }
      }
      for (let t = 0; t < 4; t++) {
        assert.ok(toneCounts[t] > 40, `${label} uses grey tone ${t} (${toneCounts[t]} pixels)`);
      }
    }
    const swapped = composeCommonDragonBodyWithHead4Grey(bodyId, 'Z-02');
    assert.equal(swapped.length, tmpl.height, `${bodyId} head-swap preserves height`);
  }

  // 3. Verify all 4 Noble Bodies (X-N01..X-N04) full + headless grids use strictly 4 grey tones ('0'..'3') + '.'
  for (const nobleId of ['X-N01', 'X-N02', 'X-N03', 'X-N04'] as const) {
    const tmpl = NOBLE_BODY_4GREY_SPRITES[nobleId];
    for (const [label, grid] of [
      [`${nobleId}.fullGrid`, tmpl.fullGrid],
      [`${nobleId}.headlessGrid`, tmpl.headlessGrid],
    ] as const) {
      assert.equal(grid.length, tmpl.height, `${label} height matches template`);
      const toneCounts = [0, 0, 0, 0];
      for (const row of grid) {
        assert.equal(row.length, tmpl.width, `${label} row width matches template`);
        for (const ch of row) {
          if (ch === '.') continue;
          const tone = parse4GreyChar(ch);
          assert.ok(tone !== null, `${label} contains only '0'..'3' or '.' (found '${ch}')`);
          toneCounts[tone!]++;
        }
      }
      for (let t = 0; t < 4; t++) {
        assert.ok(toneCounts[t] > 100, `${label} uses grey tone ${t} (${toneCounts[t]} pixels)`);
      }
    }
    const swapped = composeNobleDragonBodyWithHead4Grey(nobleId, 'Z-01');
    assert.equal(swapped.length, tmpl.height, `${nobleId} Noble head-swap preserves height`);
  }

  // 4. Verify all 4 Common Axis-Z Heads AND all 4 Noble Axis-Z Heads use strictly 4 grey tones
  for (const headId of ['Z-01', 'Z-02', 'Z-03', 'Z-04'] as const) {
    for (const [tier, head] of [
      ['Common', DRAGON_HEAD_4GREY_SPRITES[headId]],
      ['Noble', NOBLE_HEAD_4GREY_SPRITES[headId]],
    ] as const) {
      assert.equal(head.grid.length, head.height, `${tier} ${headId} grid height matches template height`);
      const toneCounts = [0, 0, 0, 0];
      for (const row of head.grid) {
        assert.equal(row.length, head.width, `${tier} ${headId} row width matches template width`);
        for (const ch of row) {
          if (ch === '.') continue;
          const tone = parse4GreyChar(ch);
          assert.ok(tone !== null, `${tier} ${headId} contains only 4-grey chars '0'..'3' or '.'`);
          toneCounts[tone!]++;
        }
      }
      for (let t = 0; t < 4; t++) {
        assert.ok(toneCounts[t] > 8, `${tier} ${headId} uses grey tone ${t} (${toneCounts[t]} pixels)`);
      }
    }

    const composited = composeDragonBodyWithHead4Grey(headId);
    assert.equal(composited.length, DRAGON_BASE_BODY_HEIGHT);
    assert.equal(composited[0].length, DRAGON_BASE_BODY_WIDTH);

    // Verify rigged X-C02 with this head rasterizes cleanly into the volumetric buffer
    const rig = inspectCommonDragonRigParts({
      dragon: makeTestDragon({ body: 'X-C02', head: headId }),
    });
    assert.ok(rig.wingVoxelCount > 200, `X-C02 with ${headId} has full wing canopy voxels`);
    assert.ok(rig.hindLegVoxelCount > 30 && rig.foreLegVoxelCount > 25, `X-C02 with ${headId} has 4 grounded legs`);
  }

  // 5. Verify 4-Axis Matrix color recovery across all 14 Axis-Y Elements (Y-C01..Y-P02)
  const colorIds = Object.keys(COLOR_CATALOG) as (keyof typeof COLOR_CATALOG)[];
  assert.equal(colorIds.length, 14, 'All 14 Axis-Y elements tested for 4-grey matrix recovery');
  for (const colorId of colorIds) {
    const spec = COLOR_CATALOG[colorId];
    const c0 = recoverDragonColorFrom4Grey(0, colorId);
    const c1 = recoverDragonColorFrom4Grey(1, colorId);
    const c2 = recoverDragonColorFrom4Grey(2, colorId);
    const c3 = recoverDragonColorFrom4Grey(3, colorId);
    assert.equal(c0, colorId === 'Y-M02' ? '#B8B5FF' : spec.outlineHex);
    assert.equal(c1, spec.primaryHex);
    assert.equal(c2, spec.highlightHex);
    assert.equal(c3, spec.accentHex);
  }

  // 6. Verify Separated Wing & Inpainted Wingless Body Templates for all 5 Winged Dragons (X-C01..X-C04 + X-N03)
  //    and Full Up-to-Down Wing Flap Motion around Shoulder Hinges
  for (const wingedId of ['X-C01', 'X-C02', 'X-C03', 'X-C04', 'X-N03'] as const) {
    const sep = SEPARATED_WINGED_DRAGON_SPRITES[wingedId];
    assert.equal(sep.wingGrid.length, sep.height, `${wingedId} separated wingGrid height matches`);
    assert.equal(sep.winglessHeadlessGrid.length, sep.height, `${wingedId} winglessHeadlessGrid height matches`);

    const wingTones = [0, 0, 0, 0];
    const bodyTones = [0, 0, 0, 0];
    for (let r = 0; r < sep.height; r++) {
      for (let c = 0; c < sep.width; c++) {
        const wch = sep.wingGrid[r][c];
        if (wch !== '.') {
          const wt = parse4GreyChar(wch);
          assert.ok(wt !== null, `${wingedId} wingGrid uses strictly 4-grey tones`);
          wingTones[wt!]++;
        }
        const bch = sep.winglessHeadlessGrid[r][c];
        if (bch !== '.') {
          const bt = parse4GreyChar(bch);
          assert.ok(bt !== null, `${wingedId} winglessHeadlessGrid uses strictly 4-grey tones`);
          bodyTones[bt!]++;
        }
      }
    }
    for (let t = 0; t < 4; t++) {
      assert.ok(wingTones[t] > 20, `${wingedId} separated wingGrid uses grey tone ${t} (${wingTones[t]} px)`);
      assert.ok(bodyTones[t] > 30, `${wingedId} winglessHeadlessGrid uses grey tone ${t} (${bodyTones[t]} px)`);
    }
  }

  // Verify X-N03 Feathered Serpent has its occluded serpentine S-curve arch reconstructed underneath the wing
  const n03Sep = SEPARATED_WINGED_DRAGON_SPRITES['X-N03'];
  let n03ArchPixels = 0;
  for (let r = 40; r <= 75; r++) {
    for (let c = 92; c <= 132; c++) {
      if (n03Sep.winglessHeadlessGrid[r][c] !== '.') {
        n03ArchPixels++;
      }
    }
  }
  assert.ok(
    n03ArchPixels > 350,
    `X-N03 wingless body has reconstructed serpentine arch under the wing (${n03ArchPixels} 4-grey pixels)`
  );

  // Verify full up-to-down wing flap motion across all 4 Common Winged bodies
  const upFlap = computeWingFlapTransform(0);
  const midFlap = computeWingFlapTransform(Math.PI * 0.5);
  const downFlap = computeWingFlapTransform(Math.PI);
  assert.equal(upFlap.scaleY, 1.0, 'flapPhase=0 is full upstroke (scaleY = +1.0)');
  assert.ok(midFlap.scaleY > 0 && midFlap.scaleY < 0.5, `flapPhase=PI/2 is foreshortened mid-stroke (scaleY=${midFlap.scaleY})`);
  assert.ok(downFlap.scaleY < -0.7, `flapPhase=PI is full downstroke below shoulder (scaleY=${downFlap.scaleY})`);

  for (const commonId of ['X-C01', 'X-C02', 'X-C03', 'X-C04'] as const) {
    const upRig = inspectCommonDragonRigParts({
      dragon: makeTestDragon({ body: commonId }),
      flapPhase: 0,
    });
    const downRig = inspectCommonDragonRigParts({
      dragon: makeTestDragon({ body: commonId }),
      flapPhase: Math.PI,
    });
    assert.ok(
      upRig.wingMinWy <= -14,
      `${commonId} upstroke raises wing high above dorsal back (wingMinWy=${upRig.wingMinWy})`
    );
    assert.ok(
      downRig.wingMaxWy >= upRig.wingMaxWy + 10 &&
        downRig.wingMinWy >= upRig.wingMinWy + 10 &&
        downRig.wingMaxWy - upRig.wingMinWy >= 30,
      `${commonId} downstroke sweeps wing down below shoulder across flank/legs (upMinY=${upRig.wingMinWy}, upMaxY=${upRig.wingMaxWy} -> downMinY=${downRig.wingMinWy}, downMaxY=${downRig.wingMaxWy})`
    );
  }

  // 7. Verify Unwrapped 4-Colour Grey Noble Ribbons & True Snake.io Path-Following Deformation (X-N01..X-N04)
  for (const nobleId of ['X-N01', 'X-N02', 'X-N03', 'X-N04'] as const) {
    const unwrapped = UNWRAPPED_NOBLE_BODY_4GREY_SPRITES[nobleId];
    assert.equal(unwrapped.ribbonGrid.length, unwrapped.ribbonHeight, `${nobleId} unwrapped ribbon height matches`);
    assert.ok(unwrapped.ribbonLength >= 220, `${nobleId} unwrapped ribbon length (${unwrapped.ribbonLength}) spans full serpentine arc`);

    const ribbonTones = [0, 0, 0, 0];
    for (const row of unwrapped.ribbonGrid) {
      assert.equal(row.length, unwrapped.ribbonLength, `${nobleId} unwrapped ribbon row width matches`);
      for (const ch of row) {
        if (ch === '.') continue;
        const tone = parse4GreyChar(ch);
        assert.ok(tone !== null, `${nobleId} unwrapped ribbon uses strictly 4-grey chars`);
        ribbonTones[tone!]++;
      }
    }
    for (let t = 0; t < 4; t++) {
      assert.ok(ribbonTones[t] > 150, `${nobleId} unwrapped ribbon uses grey tone ${t} (${ribbonTones[t]} px)`);
    }

    if (nobleId === 'X-N03') {
      assert.equal(unwrapped.frontLeg, null, 'X-N03 Feathered Serpent is legless');
      assert.equal(unwrapped.hindLeg, null, 'X-N03 Feathered Serpent is legless');
    } else {
      assert.ok(unwrapped.frontLeg && unwrapped.hindLeg, `${nobleId} has articulated front & hind 4-grey limbs`);
      for (const limb of [unwrapped.frontLeg!, unwrapped.hindLeg!]) {
        for (const row of limb.grid) {
          for (const ch of row) {
            if (ch === '.') continue;
            assert.ok(parse4GreyChar(ch) !== null, `${nobleId} limb sub-sprite uses strictly 4-grey tones`);
          }
        }
      }
    }

    // Compare straight flight path vs tight U-turn circular loop path
    const straightFlow = inspectNobleDragonSerpentineFlow({
      dragon: makeTestDragon({ body: nobleId, level: 1 }),
      x: 400,
      y: 300,
      pitchAngle: 0,
      flapPhase: 0,
    });
    assert.ok(straightFlow.bodyVoxelCount > 1100, `${nobleId} renders full serpentine body (${straightFlow.bodyVoxelCount} voxels)`);
    assert.equal(
      straightFlow.jointCoverageCount,
      straightFlow.totalJoints,
      `${nobleId} body voxels cover all ${straightFlow.totalJoints} spine joints in straight flight`
    );
    assert.ok(
      straightFlow.meanSpineDistance < 8.5,
      `${nobleId} body voxels hug the serpentine spine tightly (meanDist=${straightFlow.meanSpineDistance.toFixed(2)})`
    );

    if (nobleId === 'X-N03') {
      assert.ok(straightFlow.wingVoxelCount > 600, `X-N03 renders separated feathered wing (${straightFlow.wingVoxelCount} voxels)`);
      const downWingFlow = inspectNobleDragonSerpentineFlow({
        dragon: makeTestDragon({ body: 'X-N03', level: 1 }),
        x: 400,
        y: 300,
        pitchAngle: 0,
        flapPhase: Math.PI,
      });
      assert.ok(
        downWingFlow.wingMaxWy >= straightFlow.wingMaxWy + 20,
        `X-N03 feathered wing flaps down below shoulder on downstroke (upMaxY=${straightFlow.wingMaxWy} -> downMaxY=${downWingFlow.wingMaxWy})`
      );
    } else {
      assert.ok(
        straightFlow.frontLegVoxelCount > 80 && straightFlow.hindLegVoxelCount > 60,
        `${nobleId} stamps articulated front (${straightFlow.frontLegVoxelCount}) and hind (${straightFlow.hindLegVoxelCount}) legs along spine`
      );
    }

    // Build a 180-degree circular loop serpentineHistory and verify the body curves along the loop
    const loopCx = 400;
    const loopCy = 300;
    const loopR = 45;
    const loopHist = createSerpentineHistory(loopCx, loopCy - loopR, 0, 12);
    let hx = loopCx;
    let hy = loopCy - loopR;
    let hAngle = 0;
    for (let step = 1; step <= 60; step++) {
      const theta = -Math.PI / 2 + (step / 60) * Math.PI * 1.25;
      hx = loopCx + Math.cos(theta) * loopR;
      hy = loopCy + Math.sin(theta) * loopR;
      hAngle = theta + Math.PI / 2;
      advanceSerpentineHistory(loopHist, hx, hy, hAngle);
    }

    const loopFlow = inspectNobleDragonSerpentineFlow({
      dragon: makeTestDragon({ body: nobleId, level: 1 }),
      x: hx,
      y: hy,
      pitchAngle: hAngle,
      serpentineHistory: loopHist,
    });
    assert.equal(
      loopFlow.jointCoverageCount,
      loopFlow.totalJoints,
      `${nobleId} deformed body follows all ${loopFlow.totalJoints} spine joints around tight circular loop`
    );
    assert.ok(
      loopFlow.meanSpineDistance < 8.5,
      `${nobleId} deformed body hugs curved loop spine without rigid-box drift (meanDist=${loopFlow.meanSpineDistance.toFixed(2)})`
    );
    const tailShift = Math.hypot(
      loopFlow.tailSpinePos[0] - straightFlow.tailSpinePos[0],
      loopFlow.tailSpinePos[1] - straightFlow.tailSpinePos[1]
    );
    assert.ok(
      tailShift > 60,
      `${nobleId} tail physically bends along the snake.io loop trajectory (tailShift=${tailShift.toFixed(1)}px)`
    );
  }
});

test('VS Campaign Mode: Procedural World Map Generator (>=10 Hex Separation, Mainlands, Cardinal Realms, Even-Random POIs) & Symmetrical NPC AI', async () => {
  const { createVsCampaignWorldState, VS_CAMPAIGN_MIN_START_SEPARATION } = await import('./worldGenerator');
  const { advanceWorldTurn } = await import('./worldInit');

  const testSeeds = [101, 20261207, 40409, 777123, 88842, 991991, 1337, 54321, 90001, 314159];
  const poiSignatures = new Set<string>();
  const biomeSignatures = new Set<string>();

  for (const seed of testSeeds) {
    const world = createVsCampaignWorldState({
      seed,
      npcFactions: ['FAC-01', 'FAC-04'],
    });

    assert.equal(world.campaignMode, 'VS_CAMPAIGN');
    assert.deepEqual(world.activeNpcFactionIds, ['FAC-01', 'FAC-04']);
    assert.ok(world.proceduralMap, `Seed ${seed} produces proceduralMap metadata`);

    const contenders = ['PLAYER', 'FAC-01', 'FAC-04'] as const;
    // Active vs eliminated factions
    for (const fid of contenders) {
      assert.equal(world.factions[fid].eliminated, false, `${fid} is active in VS Campaign`);
    }
    for (const inactive of ['FAC-02', 'FAC-03', 'FAC-05', 'FAC-06', 'FAC-07'] as const) {
      assert.equal(world.factions[inactive].eliminated, true, `${inactive} is inactive in 2-NPC VS Campaign`);
    }

    // 1. All 3 starting lairs must be strictly >= 10 hexes apart pairwise
    const starts = contenders.map((fid) => {
      const pos = world.proceduralMap!.startingPositions[fid];
      assert.ok(pos, `Starting position exists for ${fid} on seed ${seed}`);
      return pos;
    });

    for (let i = 0; i < starts.length; i++) {
      for (let j = i + 1; j < starts.length; j++) {
        const dist = calculateHexDistance(starts[i].q, starts[i].r, starts[j].q, starts[j].r);
        assert.ok(
          dist >= VS_CAMPAIGN_MIN_START_SEPARATION,
          `Seed ${seed}: Start separation between ${contenders[i]} and ${contenders[j]} is ${dist} (must be >= 10)`
        );
      }
    }
    assert.ok(
      world.proceduralMap!.minStartSeparation >= 10,
      `Seed ${seed}: recorded minStartSeparation (${world.proceduralMap!.minStartSeparation}) >= 10`
    );

    // 2. Dedicated mainland per player with semi-random biome diversity
    const tiles = Object.values(world.proceduralMap!.tiles);
    for (let mIdx = 0; mIdx < 3; mIdx++) {
      const mainlandTiles = tiles.filter((t) => t.mainlandIndex === mIdx && !t.isSeaChannel);
      assert.ok(
        mainlandTiles.length >= 25,
        `Seed ${seed}: Mainland ${mIdx} has ${mainlandTiles.length} organic land hexes (>= 25)`
      );
      const distinctBiomes = new Set(mainlandTiles.map((t) => t.environmentId));
      assert.ok(
        distinctBiomes.size >= 2,
        `Seed ${seed}: Mainland ${mIdx} has semi-random multi-biome variety (${distinctBiomes.size} biomes)`
      );
    }

    // 3. Cardinal Noble Realms placed in true North / East / South / West directions
    const axialToXY = (q: number, r: number) => ({
      x: Math.sqrt(3) * q + (Math.sqrt(3) / 2) * r,
      y: 1.5 * r,
    });
    const cardinalCheck: Array<{ realm: 'North' | 'East' | 'South' | 'West'; check: (x: number, y: number) => boolean }> = [
      { realm: 'North', check: (x, y) => y < -10 && Math.abs(x) < Math.abs(y) * 0.4 },
      { realm: 'South', check: (x, y) => y > 10 && Math.abs(x) < Math.abs(y) * 0.4 },
      { realm: 'East', check: (x, y) => x > 10 && Math.abs(y) < Math.abs(x) * 0.4 },
      { realm: 'West', check: (x, y) => x < -10 && Math.abs(y) < Math.abs(x) * 0.4 },
    ];
    for (const { realm, check } of cardinalCheck) {
      const nobleCastle = world.settlements.find(
        (s) => s.plane === 'Mortal' && s.cardinalRealm === realm && s.archetypeId === 'LAIR-07'
      );
      const nobleLair = world.settlements.find(
        (s) => s.plane === 'Mortal' && s.cardinalRealm === realm && s.archetypeId === 'LAIR-06'
      );
      assert.ok(nobleCastle, `Seed ${seed}: ${realm} Cardinal Noble Castle (LAIR-07) exists`);
      assert.ok(nobleLair, `Seed ${seed}: ${realm} Cardinal Noble Breeding Lair (LAIR-06) exists`);
      const xy = axialToXY(nobleCastle!.hexQ, nobleCastle!.hexR);
      assert.ok(
        check(xy.x, xy.y),
        `Seed ${seed}: ${realm} Castle sits in true ${realm} cardinal direction (x=${xy.x.toFixed(1)}, y=${xy.y.toFixed(1)})`
      );
    }

    // 4. Even-yet-random POI placement: balanced per mainland, zero overlap with settlements or other POIs
    const mortalSettlementKeys = new Set(
      world.settlements.filter((s) => s.plane === 'Mortal').map((s) => `${s.hexQ},${s.hexR}`)
    );
    const mortalPois = world.pois.filter((p) => p.plane === 'Mortal');
    const seenPoiKeys = new Set<string>();
    const poisPerMainland = [0, 0, 0];

    for (const poi of mortalPois) {
      const k = `${poi.hexQ},${poi.hexR}`;
      assert.equal(seenPoiKeys.has(k), false, `Seed ${seed}: No duplicate POI at ${k}`);
      assert.equal(mortalSettlementKeys.has(k), false, `Seed ${seed}: POI at ${k} does not overlap a settlement`);
      seenPoiKeys.add(k);
      const tile = world.proceduralMap!.tiles[k];
      if (tile && tile.mainlandIndex !== undefined && tile.mainlandIndex >= 0 && tile.mainlandIndex < 3) {
        poisPerMainland[tile.mainlandIndex]++;
      }
    }

    for (let mIdx = 0; mIdx < 3; mIdx++) {
      assert.ok(
        poisPerMainland[mIdx] >= 5,
        `Seed ${seed}: Mainland ${mIdx} received ${poisPerMainland[mIdx]} evenly distributed POIs (>= 5)`
      );
    }

    // Verify P2 Crown uniqueness on generated map
    assert.equal(verifyCrownUniqueness(world.crowns), true, `Seed ${seed}: P2 Crown uniqueness invariant holds`);

    // Track procedural layout uniqueness across seeds
    poiSignatures.add(
      mortalPois
        .slice(0, 12)
        .map((p) => `${p.hexQ},${p.hexR}`)
        .join('|')
    );
    biomeSignatures.add(
      tiles
        .filter((t) => !t.isSeaChannel)
        .slice(0, 30)
        .map((t) => `${t.q},${t.r}:${t.environmentId}`)
        .join('|')
    );
  }

  assert.ok(
    poiSignatures.size >= 8,
    `Different seeds produce randomized POI layouts (${poiSignatures.size}/10 unique)`
  );
  assert.ok(
    biomeSignatures.size >= 8,
    `Different seeds produce randomized semi-random biome layouts (${biomeSignatures.size}/10 unique)`
  );

  // 5. Symmetrical NPC Dragon Knight AI turns: active, rule-abiding, and deterministic
  let simA = createVsCampaignWorldState({ seed: 20261207, npcFactions: ['FAC-01', 'FAC-02'] });
  let simB = createVsCampaignWorldState({ seed: 20261207, npcFactions: ['FAC-01', 'FAC-02'] });

  const actedFactions = new Set<string>();
  let totalNpcActions = 0;
  let totalNpcRaidsOrAttacks = 0;

  for (let d = 0; d < 6; d++) {
    simA = advanceWorldTurn(simA);
    simB = advanceWorldTurn(simB);
    assert.equal(verifyCrownUniqueness(simA.crowns), true, `Day ${d + 2}: P2 Crown uniqueness invariant holds`);

    for (const act of simA.lastNpcActions ?? []) {
      actedFactions.add(act.factionId);
      totalNpcActions++;
      if (
        act.kind === 'RAID_POI' ||
        act.kind === 'CAPTURE_LAIR' ||
        act.kind === 'SIEGE_SETTLEMENT' ||
        act.kind === 'FERRY_REBASE'
      ) {
        totalNpcRaidsOrAttacks++;
      }
      // Verify every NPC flight respected hex distance bounds (within dragon range or 2x ferry range)
      const dist = calculateHexDistance(act.fromQ, act.fromR, act.toQ, act.toR);
      assert.ok(dist <= 16, `NPC ${act.factionId} action ${act.kind} hex distance ${dist} is realistic & bounded`);
    }
  }

  assert.equal(actedFactions.has('FAC-01'), true, 'NPC #1 (FAC-01) executed symmetrical campaign turns');
  assert.equal(actedFactions.has('FAC-02'), true, 'NPC #2 (FAC-02) executed symmetrical campaign turns');
  assert.ok(totalNpcActions >= 4, `Both NPC Dragon Knights took ${totalNpcActions} actions across 6 turns`);
  assert.ok(
    totalNpcRaidsOrAttacks >= 2,
    `NPC Dragon Knights actively raided POIs or attacked/rebased across settlements (${totalNpcRaidsOrAttacks})`
  );

  // Deterministic replay verification
  assert.deepEqual(
    simA.lastNpcActions,
    simB.lastNpcActions,
    'VS Campaign NPC AI turns are 100% deterministic for identical seed & player inputs'
  );
  assert.equal(
    simA.combatLog.length,
    simB.combatLog.length,
    'VS Campaign combat log length matches deterministically across runs'
  );
});

test('Menu Regressions: Left-Hand Relics Render Selected Element Palettes (All 8 Elements × LH-01..LH-04) & Wingman Wave Ring Assignment', async () => {
  const { composite, createFrame, createFx } = await import('pixelfx');
  const {
    createCustomRelicPixelFxModule,
    getGemElementPalette,
  } = await import('./customJoustPixelFx');
  const { createInitialWorldState } = await import('./worldInit');

  const elements = ['Fire', 'Frost', 'Lightning', 'Venom', 'Holy', 'Dark', 'Arcane', 'Ghost'] as const;
  const forms = ['LH-01', 'LH-02', 'LH-03', 'LH-04'] as const;

  // 1. All 8 GemElements return distinct 9-stop palettes
  const midStops = new Set(elements.map((el) => getGemElementPalette(el)[4]));
  assert.equal(midStops.size, 8, 'All 8 GemElements have distinct primary elemental colors');

  // 2. Rendering each Left-Hand Relic form with only { element } produces elemental colors (NOT stuck on default cyan)
  const sampleAvgRgb = (form: (typeof forms)[number], element: (typeof elements)[number]) => {
    const mod = createCustomRelicPixelFxModule(form);
    const frame = createFrame(140, 140);
    const fx = createFx(mod, { x: 70, y: 70, element });
    fx.update(0.25);
    fx.draw(frame);
    const out = new Uint8ClampedArray(140 * 140 * 4);
    composite(frame, out, null);
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let count = 0;
    for (let i = 0; i < out.length; i += 4) {
      if (out[i + 3] > 20) {
        rSum += out[i];
        gSum += out[i + 1];
        bSum += out[i + 2];
        count++;
      }
    }
    return { count, r: rSum / Math.max(1, count), g: gSum / Math.max(1, count), b: bSum / Math.max(1, count) };
  };

  for (const form of forms) {
    const fire = sampleAvgRgb(form, 'Fire');
    const venom = sampleAvgRgb(form, 'Venom');
    const frost = sampleAvgRgb(form, 'Frost');
    assert.ok(fire.count > 20 && venom.count > 20 && frost.count > 20, `${form} renders visible pixels`);
    assert.ok(
      fire.r > fire.b + 30,
      `${form} Fire relic is red/orange dominant (r=${fire.r.toFixed(1)}, b=${fire.b.toFixed(1)})`
    );
    assert.ok(
      venom.g > venom.b + 20,
      `${form} Venom relic is green dominant (g=${venom.g.toFixed(1)}, b=${venom.b.toFixed(1)})`
    );
    assert.ok(
      frost.b > frost.r + 20,
      `${form} Frost relic is blue/frost dominant (b=${frost.b.toFixed(1)}, r=${frost.r.toFixed(1)})`
    );
  }

  // 3. Wingman Garrison Ring wave reassignment moves monsters directly into target waves W1..W4
  const world = createInitialWorldState(9001);
  const roost = world.settlements.find((s) => s.id === 'set-player-roost')!;
  assert.ok(roost.monsterDefenders.length >= 2);
  const movedRoost = {
    ...roost,
    monsterDefenders: roost.monsterDefenders.map((m, idx) =>
      idx === 0 ? { ...m, assignedWaveSlot: 3 as const } : m
    ),
  };
  const waves = buildOrderedGauntletWaves(movedRoost, null);
  assert.equal(
    waves.find((w) => w.waveIndex === 1)?.wingmanMonsters.some((m) => m.id === roost.monsterDefenders[0].id),
    false,
    'Wingman moved out of Wave 1 ring no longer spawns in Wave 1'
  );
  assert.equal(
    waves.find((w) => w.waveIndex === 3)?.wingmanMonsters.some((m) => m.id === roost.monsterDefenders[0].id),
    true,
    'Wingman moved to Wave 3 ring deploys directly with Wave 3 dragon'
  );
});

test('VS Campaign World Map: Stationed First-Slot Dragons Over All Occupied Lairs, Back-and-Forth NPC Mission Flights & Team Conquest Pennants', async () => {
  const { FACTION_TEMPLATES } = await import('./catalogs');
  const { createVsCampaignWorldState } = await import('./worldGenerator');
  const { advanceWorldTurn } = await import('./worldInit');
  const {
    buildNpcTurnFlightDescriptors,
    createActiveWorldFlight,
    getStationedFirstSlotDragonsForMap,
    stepActiveWorldFlight,
  } = await import('./worldMapFlight');

  // 1. All 4 VS Campaign contender teams have unique, high-contrast team conquest pennant colors
  const contenderFactions = ['PLAYER', 'FAC-01', 'FAC-02', 'FAC-03'] as const;
  const pennantColors = new Set(contenderFactions.map((fid) => FACTION_TEMPLATES[fid].bannerHex));
  assert.equal(
    pennantColors.size,
    contenderFactions.length,
    'All VS Campaign contenders have distinct colored conquest pennants (bannerHex)'
  );

  // 2. Every lair/castle with stationed dragons exposes its Slot 1 dragon (garrisonDragons[0]) for overhead patrol
  const vsWorld = createVsCampaignWorldState({
    seed: 7742,
    npcFactions: ['FAC-01', 'FAC-02'],
  });
  const mortalSettlements = vsWorld.settlements.filter((s) => s.plane === 'Mortal');
  const occupiedSettlements = mortalSettlements.filter((s) => s.garrisonDragons.length > 0);
  assert.ok(occupiedSettlements.length >= 6, 'Multiple player, NPC, and neutral lairs have stationed dragons');

  const stationedOnMap = getStationedFirstSlotDragonsForMap({
    visibleSettlements: mortalSettlements,
    factions: vsWorld.factions,
    activeSettlementId: vsWorld.selectedSettlementId,
    selectedDragon: occupiedSettlements[0].garrisonDragons[0],
    selectedDragonLoadout: vsWorld.factions.PLAYER.knight.loadout,
    activeFlights: [],
  });

  assert.equal(
    stationedOnMap.length,
    occupiedSettlements.length,
    'Every occupied lair on the World Map shows its first-slot dragon flying overhead'
  );
  for (let i = 0; i < stationedOnMap.length; i++) {
    const entry = stationedOnMap[i];
    assert.equal(
      entry.dragon.id,
      entry.settlement.garrisonDragons[0].id,
      `Settlement ${entry.settlement.name} displays strictly its first-slot dragon (${entry.dragon.name})`
    );
    assert.equal(
      entry.bannerHex,
      FACTION_TEMPLATES[entry.ownerFactionId].bannerHex,
      `Settlement ${entry.settlement.name} carries its owner team's conquest pennant color`
    );
  }

  // Verify that when a lair's first-slot dragon is actively flying a mission, it leaves the idle lair orbit
  const flyingDragon = stationedOnMap[0].dragon;
  const whileInFlight = getStationedFirstSlotDragonsForMap({
    visibleSettlements: mortalSettlements,
    factions: vsWorld.factions,
    activeFlights: [
      {
        dragon: flyingDragon,
        fromQ: stationedOnMap[0].settlement.hexQ,
        fromR: stationedOnMap[0].settlement.hexR,
      },
    ],
  });
  assert.equal(
    whileInFlight.length,
    occupiedSettlements.length - 1,
    'Mid-flight dragon is excluded from idle lair hover while flying its mission'
  );

  // 3. Advancing NPC turns emits mission actions with dragon + loadout snapshots that animate back-and-forth (AUTO_ROUNDTRIP)
  const afterDay1 = advanceWorldTurn(vsWorld);
  const npcActions = afterDay1.lastNpcActions ?? [];
  assert.ok(npcActions.length >= 2, 'Both rival NPC Dragon Knights executed turn missions');

  const npcFlights = buildNpcTurnFlightDescriptors(npcActions, 'Mortal');
  assert.ok(
    npcFlights.length >= 2,
    `NPC turn generated ${npcFlights.length} live back-and-forth dragon mission flights`
  );

  for (const desc of npcFlights) {
    assert.equal(desc.kind, 'AUTO_ROUNDTRIP', 'NPC mission flight uses AUTO_ROUNDTRIP back-and-forth trajectory');
    assert.ok(desc.dragon && desc.dragon.id, 'NPC flight descriptor carries actual NPC dragon entity');
    assert.ok(desc.bannerHex, 'NPC flight descriptor carries team pennant color');

    // Simulate stepping the flight from origin (100, 100) to mission target (320, 180) and back to (100, 100)
    const active = createActiveWorldFlight(desc, 100, 100, 320, 180);
    let sawOutbound = false;
    let sawMidpoint = false;
    let sawReturn = false;
    let sawComplete = false;
    let lastSample = stepActiveWorldFlight(active, 0.1, 100, 100, 320, 180).sample;
    if (lastSample.leg === 'OUTBOUND') sawOutbound = true;

    for (let step = 0; step < 30; step++) {
      const res = stepActiveWorldFlight(active, 0.1, 100, 100, 320, 180);
      lastSample = res.sample;
      if (res.sample.leg === 'OUTBOUND') sawOutbound = true;
      if (res.justHitMidpoint) sawMidpoint = true;
      if (res.sample.leg === 'RETURN') sawReturn = true;
      if (res.justCompleted) {
        sawComplete = true;
        break;
      }
    }

    assert.equal(sawOutbound, true, 'NPC dragon flies outbound toward mission target');
    assert.equal(sawMidpoint, true, 'NPC dragon clashes at mission target midpoint');
    assert.equal(sawReturn, true, 'NPC dragon flies back to its home lair on return leg');
    assert.equal(sawComplete, true, 'NPC dragon completes its back-and-forth mission flight');
    assert.ok(
      Math.hypot(lastSample.x - 100, lastSample.y - 100) < 2,
      'NPC dragon lands back at its origin lair coordinates'
    );
  }
});

test('Suite 35: Dragon-Joust V2 Falling-Sand Engine (SoA SandWorld, 64K ReactionLUT, Two-Layer EntityMask, Ballistic Projectiles, Multi-Genre Kinematics & Zero-Copy LevelStreamer)', async () => {
  const { CellMat } = await import('../simulation/WorkbookSandMatrix');
  const {
    EntityManager,
    KinematicsController,
    LevelStreamer,
    MATERIAL_REGISTRY,
    MoveArchetype,
    OffscreenRenderer,
    ProjectileSystem,
    SandWorld,
    bisectSerpentineTail,
    createKinematicActor,
    lookupV2Reaction,
    resolveJoustLanceCollision,
  } = await import('../engine');

  // =========================================================================
  // MILESTONE 1: SoA SandWorld (336x170), Ring-Buffer Indexing, 16x16 Chunks & OffscreenRenderer
  // =========================================================================
  const world = new SandWorld(2026, 'WRAP_ARENA');
  assert.equal(world.viewWidth, 300);
  assert.equal(world.viewHeight, 170);
  assert.equal(world.memWidth, 336);
  assert.equal(world.memHeight, 170);
  assert.equal(world.totalCells, 57120);
  assert.equal(world.chunksX, 21);
  assert.equal(world.chunksY, 11);

  // Verify toroidal wrap in WRAP_ARENA (0..299) vs SIDE_SCROLL (0..335)
  assert.equal(
    world.getIndex(300, 10),
    world.getIndex(0, 10),
    'In WRAP_ARENA mode, logicalX=300 wraps toroidally to logicalX=0'
  );
  assert.equal(
    world.getIndex(-1, 10),
    world.getIndex(299, 10),
    'In WRAP_ARENA mode, logicalX=-1 wraps toroidally to logicalX=299'
  );

  // Verify 16x16 chunk sleep and boundary wake propagation
  world.chunkActive.fill(0);
  world.chunkActiveNextTick.fill(0);
  world.wakeCell(16, 32); // Boundary of chunk (1, 2) -> also wakes (0, 2) and (1, 1)
  assert.equal(world.chunkActiveNextTick[2 * world.chunksX + 1], 1, 'Wakes primary chunk (1,2)');
  assert.equal(world.chunkActiveNextTick[2 * world.chunksX + 0], 1, 'Wakes left neighbor chunk on x=16 boundary');
  assert.equal(world.chunkActiveNextTick[1 * world.chunksX + 1], 1, 'Wakes top neighbor chunk on y=32 boundary');

  // Verify Powder pyramid settling and OffscreenRenderer 300x170 compositing
  for (let x = 140; x <= 160; x++) {
    world.setCell(x, 150, CellMat.Basalt);
  }
  world.setCell(150, 145, CellMat.CinderAsh);
  for (let t = 0; t < 10; t++) {
    world.step();
  }
  assert.equal(
    world.getCell(150, 149),
    CellMat.CinderAsh,
    'POWDER CinderAsh falls onto the Basalt ledge at y=149'
  );

  const renderer = new OffscreenRenderer(300, 170);
  const compPixels = renderer.composeWorldBuffer(world);
  assert.notEqual(
    compPixels[149 * 300 + 150],
    0,
    'OffscreenRenderer composites Layer 1 cell color into 300x170 uint32 buffer'
  );

  // =========================================================================
  // MILESTONE 2: 64K REACTION_LUT, Density Stratification & Alchemical Detonations
  // =========================================================================
  assert.equal(MATERIAL_REGISTRY[CellMat.Basalt].archetype, MoveArchetype.STATIC);
  assert.equal(MATERIAL_REGISTRY[CellMat.CinderAsh].archetype, MoveArchetype.POWDER);
  assert.equal(MATERIAL_REGISTRY[CellMat.SeaWater].archetype, MoveArchetype.LIQUID);
  assert.equal(MATERIAL_REGISTRY[CellMat.Fire].archetype, MoveArchetype.GAS_ENERGY);

  const waterLavaRule = lookupV2Reaction(CellMat.SeaWater, CellMat.Lava);
  assert.ok(waterLavaRule, '64K REACTION_LUT resolves SeaWater + Lava in O(1)');
  assert.equal(waterLavaRule.selfBecomes, CellMat.Steam);
  assert.equal(waterLavaRule.neighborBecomes, CellMat.Obsidian);

  // Test live reaction in SandWorld: SeaWater + Lava -> Steam + Obsidian
  world.setCell(80, 100, CellMat.Obsidian);
  world.setCell(80, 99, CellMat.Lava);
  world.setCell(80, 98, CellMat.SeaWater);
  world.step();
  assert.equal(
    world.getCell(80, 99),
    CellMat.Obsidian,
    'Lava quenched by SeaWater solidifies into Obsidian via 64K REACTION_LUT'
  );

  // =========================================================================
  // MILESTONE 3: Layer-2 EntityMask, Fluid Splashing, Corpse Baking & Ballistic Arrows
  // =========================================================================
  const entityMgr = new EntityManager(world);
  // Create a pool of SeaWater on the Basalt ledge and stamp a fast-moving entity into it
  world.setCell(148, 149, CellMat.SeaWater);
  world.setCell(149, 149, CellMat.SeaWater);
  const dragonEnt = entityMgr.registerEntity({
    id: 7,
    name: 'Test-Drake',
    x: 148,
    y: 149,
    vx: 2.5,
    vy: -1.5,
    width: 4,
    height: 4,
    bodyMaterial: CellMat.DragonSandCobalt,
    corpseMaterial: CellMat.BoneShrapnel,
    hp: 25,
    maxHp: 25,
  });

  const splashCount = entityMgr.stampAllEntities(world);
  assert.ok(
    splashCount >= 1,
    `Stamping living entity into SeaWater displaces & splashes fluid particles (${splashCount} splashed)`
  );
  const maskAtEnt = world.entityMask[world.getIndex(148, 149)];
  assert.equal(maskAtEnt >>> 8, 7, 'Upper byte of entityMask stores entity.id (7)');
  assert.equal(maskAtEnt & 0xff, CellMat.DragonSandCobalt, 'Lower byte of entityMask stores bodyMaterial');

  // Verify Layer-1 hazard (Lava) adjacent to Layer-2 entityMask triggers onEntityPixelHit
  world.setCell(148, 146, CellMat.Lava);
  world.step();
  assert.ok(
    dragonEnt.hp < 25,
    `Layer-1 Lava reacting with Layer-2 entityMask deals alchemical damage (HP now ${dragonEnt.hp})`
  );

  // Deal lethal hit and verify automatic bakeEntityToWorldSand corpse dissolution into Layer 1 BoneShrapnel
  entityMgr.applyPixelHit(dragonEnt.id, 100, 'BURN', 148, 149, CellMat.Lava);
  assert.equal(dragonEnt.alive, false, 'Entity dies when HP reaches 0');
  assert.equal(dragonEnt.bakedToSand, true, 'Dead entity silhouette is baked into Layer 1 sand');
  assert.equal(
    world.getCell(148, 149),
    CellMat.BoneShrapnel,
    'Dead entity pixels transform into physical Layer-1 corpseMaterial (BoneShrapnel)'
  );

  // Verify ProjectileSystem sub-pixel Bresenham raycasting: embeds physical wooden arrow into Basalt wall
  const projSys = new ProjectileSystem();
  // Build a vertical Basalt wall at x = 210, y = 50..70
  for (let y = 50; y <= 70; y++) {
    world.setCell(210, y, CellMat.Basalt);
  }
  const arrow = projSys.spawnProjectile({
    ownerEntityId: 1,
    x: 195,
    y: 60,
    vx: 18, // Fast projectile that would tunnel without Bresenham raycasting
    vy: 0,
    gravity: 0,
    tipMaterial: CellMat.GearSilver,
    shaftMaterial: CellMat.TimberBough,
    lengthPx: 5,
  });
  projSys.stepProjectiles(world, entityMgr);
  assert.equal(arrow.active, false, 'Bresenham raycast stops fast arrow at 1px Basalt wall without tunneling');
  assert.equal(arrow.embeddedInWall, true, 'Arrow embeds into the Basalt wall');
  assert.equal(
    world.getCell(209, 60),
    CellMat.TimberBough,
    'Arrow shaft bakes physical CellMat.TimberBough pixels sticking out of the wall into Layer 1'
  );

  // =========================================================================
  // MILESTONE 4: Hot-Swappable Kinematics (FlapGlide, Serpentine & Grounded)
  // =========================================================================
  const kinCtrl = new KinematicsController();

  // 4A. FlapGlide Height-Superiority Joust Lancing: Equal-height clang vs Higher-lance victory
  const joustA = kinCtrl.registerActor(
    createKinematicActor({ id: 10, x: 100, y: 80, vx: 2.0, vy: 0, mode: 'FLAP_GLIDE' })
  );
  const joustB = kinCtrl.registerActor(
    createKinematicActor({ id: 11, x: 104, y: 81, vx: -2.0, vy: 0, mode: 'FLAP_GLIDE' })
  );
  const clangRes = resolveJoustLanceCollision(world, joustA, joustB);
  assert.equal(clangRes.outcome, 'CLANG_REBOUND', '|yA - yB| <= 2 triggers equal-height CLANG_REBOUND');
  assert.equal(clangRes.sparksSpawned, 6, 'Clang spawns 6 Layer-1 spark particles');
  assert.ok(joustA.vx < 0 && joustB.vx > 0, 'Both jousters rebound elastically in opposite directions');

  // Position joustA higher (smaller Y = higher altitude)
  joustA.y = 74;
  joustB.y = 81;
  const winRes = resolveJoustLanceCollision(world, joustA, joustB);
  assert.equal(winRes.outcome, 'HIGHER_LANCE_WIN');
  assert.equal(winRes.winnerId, joustA.id, 'Higher jouster (smaller Y) wins the lance clash');
  assert.equal(winRes.loserId, joustB.id);

  // Verify automatic ledge landing hot-swap from FLAP_GLIDE to GROUNDED
  const lander = kinCtrl.registerActor(
    createKinematicActor({
      id: 12,
      x: 150,
      y: 145,
      vx: 0.5,
      vy: 0.4,
      width: 8,
      height: 8,
      mode: 'FLAP_GLIDE',
    })
  );
  // Build clean Basalt floor at y = 150 under x = 144..158
  for (let x = 144; x <= 158; x++) {
    world.setCell(x, 149, CellMat.Empty);
    world.setCell(x, 150, CellMat.Basalt);
  }
  kinCtrl.stepActor(world, lander, {
    moveX: 1,
    moveY: 0,
    flapPressed: false,
    glideHeld: false,
  });
  assert.equal(
    lander.mode,
    'GROUNDED',
    'Descending gently onto a solid Basalt ledge automatically hot-swaps FLAP_GLIDE -> GROUNDED'
  );

  // 4B. Grounded 3-Pixel Auto-Step-Up & Flap Takeoff Hot-Swap back to FLAP_GLIDE
  // Place a 2-pixel high Basalt step right in front of `lander`
  const stepX = Math.floor(lander.x) + 5;
  world.setCell(stepX, 149, CellMat.Basalt);
  world.setCell(stepX, 148, CellMat.Basalt);
  const startGroundX = lander.x;
  const startGroundY = lander.y;
  for (let i = 0; i < 6; i++) {
    kinCtrl.stepActor(world, lander, {
      moveX: 1,
      moveY: 0,
      flapPressed: false,
      glideHeld: false,
    });
  }
  assert.ok(lander.x > startGroundX + 2, 'Grounded actor walks forward over jagged 2px sand step without halting');
  assert.ok(lander.y <= startGroundY, 'Grounded 3px auto-step-up elevates actor smoothly onto the step');

  // Press flap while GROUNDED -> hot-swaps back to FLAP_GLIDE
  kinCtrl.stepActor(world, lander, {
    moveX: 1,
    moveY: 0,
    flapPressed: true,
    glideHeld: false,
  });
  assert.equal(lander.mode, 'FLAP_GLIDE', 'Pressing flap while GROUNDED immediately hot-swaps back to FLAP_GLIDE');

  // 4C. Serpentine Fixed-Arc-Length Spine, Snake.io Sand Eating & Tail Bisection into Layer-1 Sand
  const serpent = kinCtrl.registerActor(
    createKinematicActor({
      id: 20,
      x: 60,
      y: 60,
      mode: 'SERPENTINE',
      bodyMaterial: CellMat.DragonSandMetal,
      corpseMaterial: CellMat.CinderAsh,
    })
  );
  // Place collectible RoastLamb in front of serpent head
  world.setCell(62, 60, CellMat.RoastLamb);
  world.setCell(63, 60, CellMat.RoastLamb);
  kinCtrl.stepActor(world, serpent, {
    moveX: 1,
    moveY: 0,
    flapPressed: false,
    glideHeld: false,
    targetAngleRad: 0,
  });
  assert.ok(
    serpent.growthPoints >= 2,
    `Serpentine Noble Dragon eats collectible RoastLamb pixels in Layer 1 (growthPoints=${serpent.growthPoints})`
  );
  assert.equal(world.getCell(62, 60), CellMat.Empty, 'Eaten pixel is cleared from Layer 1');

  // Verify fixed-arc-length spacing between adjacent spine segments
  const poses = serpent.serpentine!.segmentPositions;
  assert.equal(poses.length, 10, 'Serpent initializes 10 articulated spine segments');
  const dist01 = Math.hypot(poses[1].x - poses[0].x, poses[1].y - poses[0].y);
  assert.ok(
    Math.abs(dist01 - serpent.serpentine!.segmentSpacing) < 0.25,
    `Adjacent spine segments maintain fixed Euclidean arc-length (${dist01.toFixed(2)}px ≈ 5.00px)`
  );

  // Bisect serpent tail at segment 5 and verify severed segments 5..9 bake into Layer-1 CinderAsh sand
  const bakedTailCells = bisectSerpentineTail(world, serpent, 5, entityMgr);
  assert.ok(bakedTailCells > 20, `Tail bisection bakes severed segments into Layer 1 sand (${bakedTailCells} cells)`);
  assert.equal(
    serpent.serpentine!.segmentCount,
    5,
    'Living serpent spine truncates cleanly to 5 segments after bisection'
  );

  // =========================================================================
  // MILESTONE 5: Zero-Copy Ring-Buffer LevelStreamer (36px Off-Screen Staging Zone 300..335)
  // =========================================================================
  const streamer = new LevelStreamer();
  const prefilled = streamer.prefillStagingBuffer(world);
  assert.equal(world.scrollMode, 'SIDE_SCROLL');
  assert.equal(prefilled.length, 36, 'Prefills all 36 columns (logicalX = 300..335) of the off-screen staging buffer');

  const prevCameraX = world.cameraX;
  const streamedCols = streamer.advanceCameraAndStream(world, 8);
  assert.equal(streamedCols.length, 8);
  assert.equal(
    world.cameraX,
    (prevCameraX + 8) % world.memWidth,
    'LevelStreamer advances ring-buffer cameraX in O(1) with zero array copies'
  );
  assert.ok(
    streamedCols.every((c) => c.logicalX === 335 && c.cellsWritten > 10),
    'Newly recycled staging column at logicalX=335 is populated with procedural cavern/pipe terrain'
  );
});

// ============================================================================
// 36. BREATH WEAPON SHAPE TUNING & COMPACT SHATTER / RIME-ICE DECAY INVARIANTS
// ============================================================================
test('Breath Weapon Shape Tuning & Toned-Down Compact Shatter / Rime-Ice Decay Invariants', async () => {
  const {
    DRAGON_COLOR_PIXELFX,
    ENVIRONMENT_PIXELFX,
    PIXELFX_EFFECTS,
  } = await import('./pixelfxMaps');
  const { BREATH_HITBOX_SPEC } = await import('./customJoustPixelFx');
  const { CELL_OWNER_PLAYER, CellMat, WorkbookSandMatrix } = await import(
    '../simulation/WorkbookSandMatrix'
  );

  // 1. No dragon color or environment maps to oversized stock 'spawn/shatter-death', 'ice/ice-shatter', or 'ice/icicle-fall'
  const bannedGiantIceFx = new Set([
    'spawn/shatter-death',
    'ice/ice-shatter',
    'ice/icicle-fall',
  ]);
  for (const [colorId, profile] of Object.entries(DRAGON_COLOR_PIXELFX)) {
    assert.equal(
      bannedGiantIceFx.has(profile.impactFxId),
      false,
      `${colorId} impactFxId (${profile.impactFxId}) does not use oversized stock ice-block effect`
    );
  }
  for (const [envId, envFx] of Object.entries(ENVIRONMENT_PIXELFX)) {
    assert.equal(
      bannedGiantIceFx.has(envFx.hazardFxId),
      false,
      `${envId} hazardFxId (${envFx.hazardFxId}) does not use oversized stock icicle effect`
    );
  }

  for (const compactId of [
    'joust-impact/cryo-glint',
    'joust-impact/bone-burst',
    'joust-impact/alchemical-pop',
  ]) {
    const mod = PIXELFX_EFFECTS[compactId];
    assert.ok(mod && mod.meta, `${compactId} is registered in PIXELFX_EFFECTS`);
    assert.deepEqual(mod.meta.size, [48, 48], `${compactId} uses compact 48x48 bounds`);
    assert.ok(
      (mod.meta.duration ?? 0) <= 0.4,
      `${compactId} has crisp short duration (${mod.meta.duration}s)`
    );
  }

  // 2. Refined BREATH_HITBOX_SPEC values are balanced across all 4 breath weapons
  assert.equal(BREATH_HITBOX_SPEC['Z-01'].gridRange, 44);
  assert.equal(BREATH_HITBOX_SPEC['Z-02'].gridRange, 135);
  assert.equal(BREATH_HITBOX_SPEC['Z-03'].blastRadiusGrid, 14);
  assert.equal(BREATH_HITBOX_SPEC['Z-04'].rxGrid, 22);

  // 3. Transient reaction-formed RimeIce (life < 240) sublimates cleanly while permanent biome RimeIce (life === 255) stays solid
  const sand = new WorkbookSandMatrix(300, 170, 9912);
  sand.setCell(100, 80, CellMat.RimeIce, CELL_OWNER_PLAYER, 10); // transient reaction RimeIce
  sand.setCell(120, 80, CellMat.RimeIce, CELL_OWNER_PLAYER, 255); // permanent glacier terrain RimeIce

  for (let i = 0; i < 8; i++) {
    sand.step(0.016);
  }
  assert.equal(
    sand.getMat(100, 80),
    CellMat.Empty,
    'Transient reaction-formed RimeIce sublimates away instead of hanging forever in mid-air'
  );
  assert.equal(
    sand.getMat(120, 80),
    CellMat.RimeIce,
    'Permanent biome RimeIce (life === 255) remains intact'
  );

  // 4. Mid-air Frost cloud sublimates without self-freezing into mid-air RimeIce blocks
  const frostSand = new WorkbookSandMatrix(300, 170, 9913);
  frostSand.setCell(150, 60, CellMat.Frost, CELL_OWNER_PLAYER, 2);
  frostSand.setCell(151, 60, CellMat.Frost, CELL_OWNER_PLAYER, 10);
  for (let i = 0; i < 6; i++) {
    frostSand.step(0.016);
  }
  let rimeCount = 0;
  for (let y = 50; y <= 75; y++) {
    for (let x = 140; x <= 160; x++) {
      if (frostSand.getMat(x, y) === CellMat.RimeIce) rimeCount++;
    }
  }
  assert.equal(rimeCount, 0, 'Mid-air Frost particles sublimate without creating floating RimeIce blocks');
});

test('Suite 37: Biome Joust Arena Ledge Sculpting, Contained Ledge Basins, Match-Start Liquid Stability & Transient Sprite Ledge Preservation', async () => {
  const {
    CELL_OWNER_PLAYER,
    CellMat,
    getBiomeArenaLedges,
    WorkbookSandMatrix,
  } = await import('../simulation/WorkbookSandMatrix');

  const envIds = [
    'ENV-01',
    'ENV-02',
    'ENV-03',
    'ENV-04',
    'ENV-05',
    'ENV-06',
    'ENV-P01',
    'ENV-P02',
  ] as const;

  for (const envId of envIds) {
    const ledges = getBiomeArenaLedges(envId);
    assert.equal(ledges.length, 5, `${envId} defines 5 biome-tailored arena ledges`);
    for (const l of ledges) {
      assert.ok(l.h >= 20, `${envId} ledge height (${l.h}px) has rich multi-tier thickness`);
    }

    const sand = new WorkbookSandMatrix(300, 170, 4242);
    sand.initBiomeArena(envId, ledges);

    // Count initial bottom 12-row biome floor cells (y = 158..169)
    const countFloorCells = () => {
      let c = 0;
      for (let y = 158; y < 170; y++) {
        for (let x = 0; x < 300; x++) {
          if (sand.getMat(x, y) !== CellMat.Empty) c++;
        }
      }
      return c;
    };

    const initialFloorCells = countFloorCells();
    assert.ok(
      initialFloorCells >= 3500,
      `${envId} seeds full 12-row bottom floor sea/bed (${initialFloorCells} cells)`
    );

    // Verify 3-tier sculpted ledge structure (raised corner parapets on y0 - 1, solid core y0..y0+gh-1, and stepped corbel under-keel on y0 + gh)
    const l0 = ledges[0];
    const x0 = Math.floor(l0.x / 4);
    const y0 = Math.floor(l0.y / 4);
    const gw = Math.floor(l0.w / 4);
    const gh = Math.floor(l0.h / 4);
    assert.notEqual(
      sand.getMat(x0, y0 - 1),
      CellMat.Empty,
      `${envId} ledge has raised architectural corner parapet at (x0, y0 - 1)`
    );
    assert.notEqual(
      sand.getMat(x0 + Math.floor(gw * 0.5), y0 + gh),
      CellMat.Empty,
      `${envId} ledge has contiguous stepped corbel under-keel at (center, y0 + gh)`
    );

    // Step 120 frames (2 full seconds of match start countdown) and verify floor bed never floats away or turns to vapor
    for (let tick = 0; tick < 120; tick++) {
      sand.step(0.016);
    }

    const postCountdownFloorCells = countFloorCells();
    assert.equal(
      postCountdownFloorCells,
      initialFloorCells,
      `${envId} preserves 100% of its permanent floor sea/mist bed after 120 match-start ticks (${postCountdownFloorCells}/${initialFloorCells})`
    );
  }

  // 2. Verify ENV-04 VenomAcid floor sea does NOT chain-vaporize when struck by Fire, Hellfire, Lava, or ArcaneAether
  const acidArena = new WorkbookSandMatrix(300, 170, 5151);
  acidArena.initBiomeArena('ENV-04');
  // Drop Fire, Hellfire, and ArcaneAether directly onto the ENV-04 VenomAcid floor sea surface (y = 157)
  for (let x = 40; x <= 240; x += 25) {
    acidArena.setCell(x, 157, CellMat.Fire, CELL_OWNER_PLAYER, 180);
    acidArena.setCell(x + 4, 157, CellMat.Hellfire, CELL_OWNER_PLAYER, 180);
    acidArena.setCell(x + 8, 157, CellMat.ArcaneAether, CELL_OWNER_PLAYER, 180);
  }
  for (let tick = 0; tick < 60; tick++) {
    acidArena.step(0.016);
  }
  let remainingAcidFloor = 0;
  for (let y = 158; y < 170; y++) {
    for (let x = 0; x < 300; x++) {
      if (acidArena.getMat(x, y) === CellMat.VenomAcid) remainingAcidFloor++;
    }
  }
  assert.equal(
    remainingAcidFloor,
    300 * 12,
    `ENV-04 VenomAcid floor sea stays 100% intact without chain-vaporizing under Fire/Hellfire/Arcane bombardment (${remainingAcidFloor}/${300 * 12})`
  );

  // 3. Verify ENV-03 Storm Peaks recessed ledge rainwater basins remain contained inside stone retaining curbs
  const stormArena = new WorkbookSandMatrix(300, 170, 6161);
  const stormLedges = getBiomeArenaLedges('ENV-03');
  stormArena.initBiomeArena('ENV-03', stormLedges);
  const sl0 = stormLedges[0];
  const sx0 = Math.floor(sl0.x / 4);
  const sy0 = Math.floor(sl0.y / 4);
  const sgw = Math.floor(sl0.w / 4);
  const puddleMidX = sx0 + Math.floor(sgw * 0.5);
  assert.equal(
    stormArena.getMat(puddleMidX, sy0 - 1),
    CellMat.SeaWater,
    'ENV-03 ledge basin holds pooled SeaWater at y0 - 1'
  );
  for (let tick = 0; tick < 90; tick++) {
    stormArena.step(0.016);
  }
  assert.equal(
    stormArena.getMat(puddleMidX, sy0 - 1),
    CellMat.SeaWater,
    'ENV-03 recessed ledge rainwater basin stays pooled after 90 storm ticks without spilling off or evaporating'
  );

  // 4. Verify stamping transient sprites (SheepWool, DragonSandCrimson, GemCrystal, RelicWard) overlapping ledges never erases ledge pixels
  const ledgeArena = new WorkbookSandMatrix(300, 170, 7171);
  const env01Ledges = getBiomeArenaLedges('ENV-01');
  ledgeArena.initBiomeArena('ENV-01', env01Ledges);
  const el0 = env01Ledges[0];
  const lx0 = Math.floor(el0.x / 4);
  const ly0 = Math.floor(el0.y / 4);

  // Stamp transient sprites directly over top rows of the Basalt ledge and over the Lava floor sea
  for (let dx = 0; dx < 12; dx++) {
    ledgeArena.stampSpritePixel(lx0 + 10 + dx, ly0, CellMat.SheepWool, 0xffffffff, 0);
    ledgeArena.stampSpritePixel(lx0 + 25 + dx, ly0 + 1, CellMat.DragonSandCrimson, 0xff2222ff, 1);
    ledgeArena.stampSpritePixel(lx0 + 40 + dx, ly0, CellMat.GemCrystal, 0xff00ffff, 0);
    ledgeArena.setCell(lx0 + 15 + dx, ly0, CellMat.RelicWard, 1, 120);
    ledgeArena.stampSpritePixel(100 + dx, 160, CellMat.DragonSandCrimson, 0xff2222ff, 1);
  }
  ledgeArena.clearTransientSpriteMasks();

  for (let dx = 0; dx < 12; dx++) {
    assert.equal(
      ledgeArena.getMat(lx0 + 10 + dx, ly0),
      CellMat.Basalt,
      'SheepWool & RelicWard transient sprite clear preserves 100% of underlying Basalt ledge pixels'
    );
    assert.equal(
      ledgeArena.getMat(lx0 + 25 + dx, ly0 + 1),
      CellMat.Basalt,
      'DragonSand transient sprite clear preserves 100% of underlying Basalt ledge pixels'
    );
    assert.equal(
      ledgeArena.getMat(100 + dx, 160),
      CellMat.Lava,
      'DragonSand transient sprite clear preserves 100% of underlying permanent Lava floor sea pixels'
    );
  }
});

// ============================================================================
// 38. ROYAL MATRIX (8 RACES x ELEMENTS), ALWAYS-ON SAND-PHYSICS AURAS,
//     HOLD-UP DISMOUNT/RECALL, TWO-WAY MOUNT HIJACKING & DISMOUNTED POIS
// ============================================================================
test('Suite 38: 8xElement Royal Matrix, 8 Always-On Same-Element Sand-Physics Auras, Hold-UP Dismount/Recall, Two-Way Mount Hijacking & Dismounted POIs', async () => {
  const {
    CELL_FLAG_AURA_LOCKED,
    ElementType,
    MoveArchetype,
    SandWorld,
    ProjectileSystem,
    FantasyRace,
    FeudalRank,
    UNIVERSAL_HUMANOID_BODY_6X8,
    RACIAL_HEAD_MASKS_6X5,
    composeRoyalMatrixSprite12x12,
    createDefaultRPGProfile,
    getAuraRadiusForRank,
    getForceMultForRank,
    updateRacialSandAura,
    RiderAndMountController,
    RoyalDuelPOI,
    resolveRoyalDuelVictory,
    DungeonSideScrollPOI,
    claimDungeonVaultReward,
    fireEquippedRunedWeapon,
  } = await import('../engine/index');
  const { CellMat } = await import('../simulation/WorkbookSandMatrix');

  // =========================================================================
  // 1. Universal 6x8 Humanoid Body + 8 Swappable 6x5 Racial Head Masks
  // =========================================================================
  assert.equal(
    UNIVERSAL_HUMANOID_BODY_6X8.length,
    6 * 8,
    'Universal Humanoid Body rig is 6x8 (48 cells)'
  );
  const allRaces = [
    FantasyRace.HUMAN,
    FantasyRace.ELF,
    FantasyRace.DWARF,
    FantasyRace.ORC,
    FantasyRace.DOGMAN,
    FantasyRace.MINOTAUR,
    FantasyRace.BIRDMAN,
    FantasyRace.PTERODACTYL_MAN,
  ];
  for (const race of allRaces) {
    const mask = RACIAL_HEAD_MASKS_6X5[race];
    assert.ok(mask, `Racial head mask exists for race ${race}`);
    assert.equal(mask.length, 6 * 5, `Racial head mask for race ${race} is 6x5 (30 cells)`);

    const composed = composeRoyalMatrixSprite12x12(
      race,
      ElementType.FIRE,
      FeudalRank.MONARCH
    );
    assert.ok(
      composed.length >= 25,
      `Composed 12x12 Royal Matrix sprite for race ${race} produces ${composed.length} non-transparent pixels`
    );
  }

  // Feudal Rank Aura Radius & Force Scaling
  assert.equal(getAuraRadiusForRank(FeudalRank.KNIGHT), 10);
  assert.equal(getAuraRadiusForRank(FeudalRank.BARON), 13);
  assert.equal(getAuraRadiusForRank(FeudalRank.DUKE), 16);
  assert.equal(getAuraRadiusForRank(FeudalRank.MONARCH), 20);
  assert.equal(getForceMultForRank(FeudalRank.KNIGHT), 1.0);
  assert.equal(getForceMultForRank(FeudalRank.MONARCH), 2.0);

  // =========================================================================
  // 2. All 8 Always-On Same-Element Sand-Physics Auras (Strict Element Filter)
  // =========================================================================
  // 2.0 Strict Same-Element Filter: Fire-attuned aura must NOT affect Ice (Frost) particles
  const world = new SandWorld(8080, 'WRAP_ARENA');
  world.setCell(104, 100, CellMat.Frost); // ElementType.ICE
  world.setCell(96, 100, CellMat.Fire); // ElementType.FIRE
  const fireHumanRpg = createDefaultRPGProfile(
    FantasyRace.HUMAN,
    ElementType.FIRE,
    FeudalRank.KNIGHT
  );
  const resHuman = updateRacialSandAura(
    world,
    100,
    100,
    0,
    0,
    1,
    false,
    fireHumanRpg
  );
  assert.equal(resHuman.affectedCells, 1, 'Fire-attuned Human Aura affects only the 1 Fire cell and ignores the Ice cell');
  const fireIdx = world.getIndex(96, 100);
  const frostIdx = world.getIndex(104, 100);
  assert.notEqual(
    Math.hypot(world.vx[fireIdx], world.vy[fireIdx]),
    0,
    'Human Orbiting Shield Aura imparts centripetal + tangential orbital velocity to matching Fire particle'
  );
  assert.equal(
    Math.hypot(world.vx[frostIdx], world.vy[frostIdx]),
    0,
    'Non-matching Ice particle velocity remains completely untouched (0, 0)'
  );

  // 2.1 ELF: Surface Tension / Lightfoot Aura (sets vy = 0 and flags |= 4 auraLocked underfoot)
  world.clearAll();
  world.setCell(100, 106, CellMat.SeaWater); // dy = +6 underfoot, ElementType.ICE
  const iceElfRpg = createDefaultRPGProfile(
    FantasyRace.ELF,
    ElementType.ICE,
    FeudalRank.KNIGHT
  );
  updateRacialSandAura(world, 100, 100, 0, 0, 1, false, iceElfRpg);
  const elfUnderfootIdx = world.getIndex(100, 106);
  assert.ok(
    (world.flags[elfUnderfootIdx] & CELL_FLAG_AURA_LOCKED) !== 0,
    'Elf Lightfoot Aura sets auraLocked bitflag (bit 2 = 4) on matching liquid/sand underfoot'
  );

  // 2.2 DWARF: Crystallize / Forge Aura (hardens loose matching powder/liquid underfoot into STATIC stone/ice)
  world.clearAll();
  world.setCell(100, 106, CellMat.Frost); // POWDER (ElementType.ICE) at dy = +6
  const iceDwarfRpg = createDefaultRPGProfile(
    FantasyRace.DWARF,
    ElementType.ICE,
    FeudalRank.KNIGHT
  );
  updateRacialSandAura(world, 100, 100, 0, 0, 1, false, iceDwarfRpg);
  assert.equal(
    world.getCell(100, 106),
    CellMat.RimeIce,
    'Ice-attuned Dwarf Forge Aura crystallizes loose Frost powder underfoot into solid STATIC RimeIce'
  );
  assert.equal(
    world.materials[world.getCell(100, 106)].archetype,
    MoveArchetype.STATIC
  );

  // 2.3 ORC: Combustion / Repulsor Aura (outward blast + extends particle life)
  world.clearAll();
  world.setCell(104, 100, CellMat.Fire, 0, 20);
  const fireOrcRpg = createDefaultRPGProfile(
    FantasyRace.ORC,
    ElementType.FIRE,
    FeudalRank.BARON
  );
  updateRacialSandAura(world, 100, 100, 0, 0, 1, false, fireOrcRpg);
  const orcFireIdx = world.getIndex(104, 100);
  assert.ok(world.vx[orcFireIdx] > 1.5, 'Orc Repulsor Aura blasts matching particles outward');
  assert.equal(world.life[orcFireIdx], 24, 'Orc Combustion Aura extends matching flame lifespan by +4 ticks');

  // 2.4 DOGMAN: Subterranean Burrow Aura (fluidizes matching POWDER around hitbox)
  world.clearAll();
  world.setCell(102, 100, CellMat.CinderAsh); // ElementType.FIRE POWDER
  const fireDogmanRpg = createDefaultRPGProfile(
    FantasyRace.DOGMAN,
    ElementType.FIRE,
    FeudalRank.KNIGHT
  );
  updateRacialSandAura(world, 100, 100, 2.0, 0, 1, false, fireDogmanRpg);
  // Either swapped down to y=101 or given upward fluidization velocity
  const movedDown = world.getCell(102, 101) === CellMat.CinderAsh;
  const fluidized = world.vy[world.getIndex(102, 100)] < 0;
  assert.ok(
    movedDown || fluidized,
    'Dogman Subterranean Burrow Aura fluidizes and displaces dense matching powder around body'
  );

  // 2.5 MINOTAUR: Seismic Eruption Aura (launches matching sand straight up in twin geysers on hard landing)
  world.clearAll();
  world.setCell(94, 102, CellMat.CinderAsh); // Left geyser zone (dx = -6, dy = +2)
  world.setCell(106, 102, CellMat.CinderAsh); // Right geyser zone (dx = +6, dy = +2)
  const fireMinotaurRpg = createDefaultRPGProfile(
    FantasyRace.MINOTAUR,
    ElementType.FIRE,
    FeudalRank.DUKE
  );
  updateRacialSandAura(world, 100, 100, 0, 4.0, 1, true, fireMinotaurRpg);
  assert.ok(
    world.vy[world.getIndex(94, 102)] <= -8.5,
    'Minotaur Seismic Eruption launches left matching floor sand straight up'
  );
  assert.ok(
    world.vy[world.getIndex(106, 102)] <= -8.5,
    'Minotaur Seismic Eruption launches right matching floor sand straight up'
  );

  // 2.6 BIRDMAN: Vortex Updraft Aura (funnels matching sand into rising thermal column)
  world.clearAll();
  world.setCell(103, 104, CellMat.WindPlume); // ElementType.STORM
  const stormBirdmanRpg = createDefaultRPGProfile(
    FantasyRace.BIRDMAN,
    ElementType.STORM,
    FeudalRank.KNIGHT
  );
  const birdRes = updateRacialSandAura(
    world,
    100,
    100,
    0,
    3.5,
    1,
    false,
    stormBirdmanRpg
  );
  assert.equal(
    world.vy[world.getIndex(103, 104)],
    -4.0,
    'Birdman Vortex Updraft Aura drives matching storm particles upward at vy = -4.0'
  );
  assert.ok(
    birdRes.adjustedRiderVy <= 1.8,
    'Birdman Vortex Updraft Aura cushions rider descent velocity'
  );

  // 2.7 PTERODACTYL_MAN: Slipstream Jet Aura (accelerates matching sand into horizontal railgun stream)
  world.clearAll();
  world.setCell(102, 101, CellMat.Lightning); // ElementType.STORM
  const stormPteroRpg = createDefaultRPGProfile(
    FantasyRace.PTERODACTYL_MAN,
    ElementType.STORM,
    FeudalRank.KNIGHT
  );
  updateRacialSandAura(world, 100, 100, 0, 0, 1, false, stormPteroRpg);
  assert.equal(
    world.vx[world.getIndex(102, 101)],
    9.0,
    'Pterodactyl Man Slipstream Jet Aura accelerates matching sand horizontally at vx = +9.0 in facingDir'
  );

  // =========================================================================
  // 3. Hold-UP Dismount/Recall, Forced Dragon-Death Ejection, Wild Taming & Two-Way Mount Hijacking
  // =========================================================================
  world.clearAll();
  // Create a solid basalt floor at y = 140..169
  for (let y = 140; y < 170; y++) {
    for (let x = 0; x < 300; x++) {
      world.setCell(x, y, CellMat.Basalt);
    }
  }

  const mountCtrl = new RiderAndMountController();
  const dragon1 = {
    id: 1,
    teamId: 1,
    x: 100,
    y: 90,
    vx: 1.2,
    vy: 0,
    facingDir: 1 as 1 | -1,
    hp: 100,
    maxHp: 100,
    mountState: 'RIDDEN' as const,
    currentRiderId: 10,
    bondedOwnerRiderId: 10,
  };
  const rider1 = {
    id: 10,
    teamId: 1,
    x: 100,
    y: 84,
    vx: 0,
    vy: 0,
    facingDir: 1 as 1 | -1,
    isGrounded: false,
    mountedDragonId: 1 as number | null,
    bondedDragonId: 1 as number | null,
    holdUpTimerSec: 0,
    hijackCooldownSec: 0,
    rpg: createDefaultRPGProfile(FantasyRace.ELF, ElementType.ICE, FeudalRank.BARON),
  };

  // 3A. Hold UP for 0.45s while mounted -> Voluntary Tactical Dismount!
  mountCtrl.updateRiderAndMounts(
    world,
    rider1,
    [rider1],
    [dragon1],
    { left: false, right: false, upHeld: true, jumpJustPressed: false, firePressed: false },
    0.45
  );
  assert.equal(rider1.mountedDragonId, null, 'Holding UP >= 0.4s dismounts the rider');
  assert.equal(
    dragon1.mountState,
    'AI_STANDBY_CANOPY',
    'Dismounted dragon enters AI_STANDBY_CANOPY state'
  );
  assert.equal(rider1.vy, -5.0, 'Dismounting rider vaults upward out of the saddle at vy = -5.0');

  // 3B. Hold UP for 0.45s while dismounted -> Summon Bonded Dragon ('AI_RECALL_SWOOP')
  mountCtrl.updateRiderAndMounts(
    world,
    rider1,
    [rider1],
    [dragon1],
    { left: false, right: false, upHeld: true, jumpJustPressed: false, firePressed: false },
    0.45
  );
  assert.equal(
    dragon1.mountState,
    'AI_RECALL_SWOOP',
    'Holding UP >= 0.4s while on foot summons bonded dragon into AI_RECALL_SWOOP'
  );

  // 3C. Wild Dragon Taming & Two-Way Mount Hijacking (Landing into Enemy Dragon's Saddle Zone)
  const enemyDragon = {
    id: 2,
    teamId: 2,
    x: 150,
    y: 110,
    vx: 0,
    vy: 0,
    facingDir: -1 as 1 | -1,
    hp: 100,
    maxHp: 100,
    mountState: 'RIDDEN' as const,
    currentRiderId: 20 as number | null,
    bondedOwnerRiderId: 20 as number | null,
  };
  const enemyRider = {
    id: 20,
    teamId: 2,
    x: 150,
    y: 104,
    vx: 0,
    vy: 0,
    facingDir: -1 as 1 | -1,
    isGrounded: false,
    mountedDragonId: 2 as number | null,
    bondedDragonId: 2 as number | null,
    holdUpTimerSec: 0,
    hijackCooldownSec: 0,
    rpg: createDefaultRPGProfile(FantasyRace.ORC, ElementType.FIRE, FeudalRank.KNIGHT),
  };

  // Position rider1 descending right into enemyDragon's saddle socket (150, 104) with hijackCooldownSec = 0
  rider1.x = 150;
  rider1.y = 102;
  rider1.vy = 1.5;
  rider1.hijackCooldownSec = 0;

  mountCtrl.updateRiderAndMounts(
    world,
    rider1,
    [rider1, enemyRider],
    [dragon1, enemyDragon],
    { left: false, right: false, upHeld: false, jumpJustPressed: false, firePressed: false },
    0.016
  );
  assert.equal(
    rider1.mountedDragonId,
    enemyDragon.id,
    'Descending rider hijacks the enemy dragon upon entering its Saddle Zone'
  );
  assert.equal(
    enemyDragon.currentRiderId,
    rider1.id,
    'Hijacked dragon now seats rider1'
  );
  assert.equal(
    enemyRider.mountedDragonId,
    null,
    'Previously seated enemy rider is violently ejected from the saddle'
  );
  assert.equal(
    enemyRider.hijackCooldownSec,
    0.35,
    'Ejected rider receives 0.35s hijack cooldown to prevent same-frame re-hijack'
  );

  // 3D. Forced Ejection on Dragon Death (dragon HP hits 0 -> rider survives on foot!)
  enemyDragon.hp = 0;
  mountCtrl.updateRiderAndMounts(
    world,
    rider1,
    [rider1, enemyRider],
    [dragon1, enemyDragon],
    { left: false, right: false, upHeld: false, jumpJustPressed: false, firePressed: false },
    0.016
  );
  assert.equal(
    rider1.mountedDragonId,
    null,
    'When mounted dragon HP reaches 0, rider survives and is ejected onto the battlefield on foot'
  );

  // =========================================================================
  // 4. Dismounted POI Mode 1: Royal Duel Coliseum & 3 Victory Rewards
  // =========================================================================
  const duelWorld = new SandWorld(9191, 'BOUNDED_DUEL');
  const duelChallenger = {
    id: 1,
    teamId: 1,
    x: 70,
    y: 142,
    vx: 0,
    vy: 0,
    facingDir: 1 as 1 | -1,
    isGrounded: true,
    mountedDragonId: null,
    bondedDragonId: 1,
    holdUpTimerSec: 0,
    hijackCooldownSec: 0,
    hp: 100,
    maxHp: 100,
    rpg: createDefaultRPGProfile(FantasyRace.HUMAN, ElementType.FIRE, FeudalRank.KNIGHT),
  };
  const duelRival = {
    id: 2,
    teamId: 2,
    x: 230,
    y: 142,
    vx: 0,
    vy: 0,
    facingDir: -1 as 1 | -1,
    isGrounded: true,
    mountedDragonId: null,
    bondedDragonId: 2,
    holdUpTimerSec: 0,
    hijackCooldownSec: 0,
    hp: 10,
    maxHp: 100,
    rpg: createDefaultRPGProfile(FantasyRace.ELF, ElementType.ICE, FeudalRank.BARON),
  };
  const rivalMount = {
    id: 2,
    teamId: 2,
    x: 220,
    y: 28,
    vx: -1,
    vy: 0,
    facingDir: -1 as 1 | -1,
    hp: 100,
    maxHp: 100,
    mountState: 'AI_STANDBY_CANOPY' as const,
    currentRiderId: null,
    bondedOwnerRiderId: 2,
  };

  const duelPoi = new RoyalDuelPOI(duelWorld, duelChallenger, duelRival, [rivalMount]);
  assert.equal(duelWorld.scrollMode, 'BOUNDED_DUEL');
  const chuteSpawned = duelPoi.stepElementalChutes();
  assert.ok(chuteSpawned >= 4, 'Coliseum overhead chutes pour both duelists native elemental sand into the arena');

  // Defeat rival and verify all 3 Royal Duel Victory Rewards
  duelRival.hp = 0;
  const duelReward = resolveRoyalDuelVictory(duelChallenger, duelRival, [rivalMount]);
  assert.equal(
    duelReward.newRank,
    FeudalRank.BARON,
    'Victory Reward 1: Promotes challenger FeudalRank from KNIGHT to BARON'
  );
  assert.equal(
    duelChallenger.rpg.attunedElementsMask,
    ElementType.FIRE | ElementType.ICE,
    'Victory Reward 2: Absorbs defeated rival nativeElement into attunedElementsMask (Dual-Element Bloodline)'
  );
  assert.equal(
    rivalMount.teamId,
    duelChallenger.teamId,
    'Victory Reward 3: Converts defeated rival waiting standby dragon to victor faction'
  );

  // =========================================================================
  // 5. Dismounted POI Mode 2: Side-Scrolling Dungeon Streamer & 3 Vault Rewards
  // =========================================================================
  const dungeonWorld = new SandWorld(9292, 'SIDE_SCROLL');
  const dungeonPoi = new DungeonSideScrollPOI(dungeonWorld, ElementType.FIRE);
  const writtenCells = dungeonPoi.advanceDungeonScroll(4);
  assert.ok(
    writtenCells > 80,
    `DungeonSideScrollPOI streams ceiling, floor, and elemental moats into the 36px staging buffer (${writtenCells} cells)`
  );
  assert.equal(dungeonWorld.cameraX, 4, 'Dungeon scroll advances zero-copy ring-buffer cameraX');

  // Vault Reward 1: Primordial Relic (Self-Fueling Aura Engine)
  const relicRes = claimDungeonVaultReward(duelChallenger.rpg, 'PRIMORDIAL_RELIC');
  assert.ok(relicRes.relic && duelChallenger.rpg.equippedRelic, 'Equips Primordial Relic');
  dungeonWorld.clearAll();
  updateRacialSandAura(
    dungeonWorld,
    120,
    80,
    0,
    0,
    1,
    false,
    duelChallenger.rpg
  );
  let relicEmittedCount = 0;
  for (let dy = -6; dy <= 6; dy++) {
    for (let dx = -6; dx <= 6; dx++) {
      if (dungeonWorld.getCell(120 + dx, 80 + dy) === duelChallenger.rpg.equippedRelic!.emittedMaterialId) {
        relicEmittedCount++;
      }
    }
  }
  assert.ok(
    relicEmittedCount >= 1,
    'Equipped Primordial Relic passively trickles matching elemental sand into empty air around the rider'
  );

  // Vault Reward 2: Runed Weapon (Ballistic Sand-Caster leaving elemental sand trail)
  const weaponRes = claimDungeonVaultReward(duelChallenger.rpg, 'RUNED_WEAPON');
  assert.ok(weaponRes.weapon && duelChallenger.rpg.equippedWeapon, 'Equips Runed Weapon');
  const projSys = new ProjectileSystem();
  dungeonWorld.clearAll();
  const firedProj = fireEquippedRunedWeapon(projSys, duelChallenger, 0);
  assert.ok(firedProj, 'Fires equipped Runed Weapon projectile');
  projSys.stepProjectiles(dungeonWorld);
  let trailCells = 0;
  for (let x = 60; x <= 90; x++) {
    for (let y = 135; y <= 145; y++) {
      if (dungeonWorld.getCell(x, y) === duelChallenger.rpg.equippedWeapon!.trailMaterialId) {
        trailCells++;
      }
    }
  }
  assert.ok(
    trailCells >= 1,
    `Runed Weapon projectile leaves an elemental sand trail (${trailCells} cells) behind its Bresenham flight path`
  );

  // Vault Reward 3: Serpentine Ascension Tome (mountEvolutionTier = 3)
  const tomeRes = claimDungeonVaultReward(
    duelChallenger.rpg,
    'SERPENTINE_ASCENSION_TOME'
  );
  assert.equal(tomeRes.newMountEvolutionTier, 3);
  assert.equal(
    duelChallenger.rpg.mountEvolutionTier,
    3,
    'Serpentine Ascension Tome evolves rider mountEvolutionTier to Tier-3 Elder Noble Serpent'
  );
});

// ============================================================================
// 39. ROYAL MATRIX COURT, CASTLE POI ROYALTY, MARRIAGE/BREEDING & UNHELMETED MENU VIEWS
// ============================================================================
test('Suite 39: Royal Matrix Court System, Castle POI Royalty, Marriage & Breeding Dual-Bloodlines, Unhelmeted Menu Masks & True Elemental Colors', async () => {
  const {
    composeRoyalMatrixSprite12x12,
    ElementType,
    FeudalRank,
    GEM_ELEMENT_PALETTE_SPECS,
    resolveRoyalMatrixIdentity,
    UNHELMETED_RACIAL_HEAD_MASKS_6X5,
  } = await import('../engine/entities/RoyalMatrixAndAuras');
  const {
    gemElementToDragonColor,
    spliceDragonGenetics,
    spliceRoyalOffspring,
    wedRoyals,
  } = await import('./rules');
  const { createInitialWorldState } = await import('./worldInit');
  const { createVsCampaignWorldState } = await import('./worldGenerator');
  const { computeBreedingGeneticsOdds } = await import('../components/SandSpriteStage');
  const { drawModularDragonAndRider } = await import('./dragonRig');
  const { WorkbookSandMatrix } = await import('../simulation/WorkbookSandMatrix');

  // 1. All 8 unhelmeted 6x5 racial head masks and 8 GemElement color palettes are populated
  for (let raceIdx = 0; raceIdx < 8; raceIdx++) {
    const mask =
      UNHELMETED_RACIAL_HEAD_MASKS_6X5[
        raceIdx as import('../engine/entities/RoyalMatrixAndAuras').FantasyRace
      ];
    assert.equal(mask.length, 30, `Unhelmeted racial head mask ${raceIdx} has 30 cells (6x5)`);
    const nonZero = mask.filter((v) => v !== 0).length;
    assert.ok(
      nonZero >= 10,
      `Unhelmeted racial head mask ${raceIdx} has distinct silhouette pixels`
    );

    const unhelmetedSprite = composeRoyalMatrixSprite12x12(
      raceIdx as import('../engine/entities/RoyalMatrixAndAuras').FantasyRace,
      ElementType.FIRE,
      FeudalRank.MONARCH,
      false,
      true,
      'Fire'
    );
    assert.ok(
      unhelmetedSprite.length >= 30,
      `Unhelmeted 12x12 royal sprite for race ${raceIdx} has >=30 pixels`
    );
  }

  const allGemElements: import('./types').GemElement[] = [
    'Fire',
    'Frost',
    'Lightning',
    'Venom',
    'Holy',
    'Dark',
    'Arcane',
    'Ghost',
  ];
  for (const el of allGemElements) {
    const spec = GEM_ELEMENT_PALETTE_SPECS[el];
    assert.ok(spec, `GEM_ELEMENT_PALETTE_SPECS defines exact colors for ${el}`);
    assert.ok(spec.armorHex.startsWith('#') && spec.glowHex.startsWith('#'));
    const mappedColor = gemElementToDragonColor(el);
    assert.ok(mappedColor.startsWith('Y-'), `gemElementToDragonColor maps ${el} -> ${mappedColor}`);
  }

  // 2. Castle POI Royalty & Starting Courts in createInitialWorldState() and createVsCampaignWorldState()
  const initialWorld = createInitialWorldState();
  const procWorld = createVsCampaignWorldState({
    seed: 1337,
    npcFactions: ['FAC-02', 'FAC-07'],
  });
  const seenCastleRaces = new Set<number>();
  const seenCastleElements = new Set<string>();

  for (const s of [...initialWorld.settlements, ...procWorld.settlements]) {
    for (const r of [...s.royalCourt, ...s.hostages]) {
      assert.equal(typeof r.race, 'number', `Royal ${r.name} in ${s.name} has explicit FantasyRace`);
      assert.ok(r.race! >= 0 && r.race! <= 7, `Royal ${r.name} race (${r.race}) is in 0..7`);
      assert.ok(r.nativeElement, `Royal ${r.name} in ${s.name} has explicit nativeElement`);
      assert.ok(
        (r.attunedElementsMask ?? 0) > 0,
        `Royal ${r.name} in ${s.name} has non-zero attunedElementsMask`
      );
      seenCastleRaces.add(r.race!);
      seenCastleElements.add(r.nativeElement!);

      const identity = resolveRoyalMatrixIdentity(r, r.loadout, r.originFactionId);
      assert.equal(identity.race, r.race);
      assert.equal(identity.nativeGemElement, r.nativeElement);
      assert.equal(
        identity.primaryHex,
        GEM_ELEMENT_PALETTE_SPECS[r.nativeElement!].armorHex,
        `resolveRoyalMatrixIdentity returns exact primaryHex for ${r.name} (${r.nativeElement})`
      );
    }
  }
  assert.equal(
    seenCastleRaces.size,
    8,
    'Castle POI Royal Families and starting courts cover all 8 FantasyRace types (Human, Elf, Dwarf, Orc, Dogman, Minotaur, Birdman, Pterodactyl Man)'
  );
  assert.ok(
    seenCastleElements.size >= 6,
    'Castle POI Royal Families span elemental bloodlines across the realm'
  );

  // 3. Royal Marriage (wedRoyals): Promotes both spouses to BIO-04 Monarchs (20px Aura) and grants Dual-Element Bloodline Union
  const playerLair = initialWorld.settlements.find((s) => s.ownerFactionId === 'PLAYER')!;
  const princess: RoyalPerson = {
    ...playerLair.royalCourt[0],
    spouseId: null,
    secondaryElement: undefined,
  }; // Elf, Lightning
  const hostage = playerLair.hostages[0]; // Minotaur, Holy
  const { updatedRoyalA: updatedA, updatedRoyalB: updatedB } = wedRoyals(princess, hostage, true);

  assert.equal(updatedA.rank, 'BIO-04', 'Spouse A promoted to BIO-04 Monarch');
  assert.equal(updatedB.rank, 'BIO-04', 'Hostage Spouse B promoted to BIO-04 Monarch');
  assert.equal(updatedB.isHostage, false, 'Forced wedding converts hostage to Royal Court');
  assert.equal(updatedB.isForceWed, true, 'Forced wedding sets isForceWed flag for P9 recapture');
  assert.equal(
    updatedA.secondaryElement,
    hostage.nativeElement,
    'Spouse A absorbs Spouse B nativeElement as secondaryElement (Dual-Element Bloodline)'
  );
  assert.equal(
    updatedB.secondaryElement,
    princess.nativeElement,
    'Spouse B absorbs Spouse A nativeElement as secondaryElement (Dual-Element Bloodline)'
  );
  const wedIdentityA = resolveRoyalMatrixIdentity(
    updatedA,
    updatedA.loadout,
    updatedA.originFactionId
  );
  assert.equal(wedIdentityA.feudalRank, FeudalRank.MONARCH);
  assert.equal(
    wedIdentityA.auraRadiusPx,
    20,
    'Monarch rank expands Always-On Racial Sand Aura to 20px'
  );
  assert.equal(wedIdentityA.isDualElement, true);

  // 4. Royal Breeding (spliceRoyalOffspring): Mendelian inheritance of Race, Native Element, and Dual-Element Bloodline
  const inheritedRaces = new Set<number>();
  const inheritedElements = new Set<string>();
  for (let seed = 1; seed <= 20; seed++) {
    const child = spliceRoyalOffspring(
      updatedA,
      updatedB,
      'PLAYER',
      seed,
      createDeterministicRng(seed * 97)
    );
    assert.equal(child.rank, 'BIO-02', 'Offspring is born as BIO-02 Royal Child');
    assert.ok(
      child.race === updatedA.race || child.race === updatedB.race,
      'Royal Child inherits race from either Sire or Dam'
    );
    assert.ok(
      child.nativeElement === updatedA.nativeElement ||
        child.nativeElement === updatedB.nativeElement,
      'Royal Child inherits nativeElement from either Sire or Dam'
    );
    assert.ok(
      child.secondaryElement && child.secondaryElement !== child.nativeElement,
      'Royal Child from parents of two different elements inherits Dual-Element Bloodline'
    );
    assert.equal(
      child.loadout.leftHandElement,
      child.nativeElement,
      'Royal Child loadout leftHandElement matches inherited nativeElement'
    );
    inheritedRaces.add(child.race!);
    inheritedElements.add(child.nativeElement!);
  }
  assert.equal(inheritedRaces.size, 2, '50/50 Mendelian roll samples both parent races');
  assert.equal(inheritedElements.size, 2, '50/50 Mendelian roll samples both parent elements');

  // 5. Dragon Breeding Resonance with Bonded Royals
  const sireDragon = { ...playerLair.garrisonDragons[0], bondedRoyalId: updatedA.id };
  const damDragon = { ...playerLair.garrisonDragons[1], bondedRoyalId: updatedB.id };
  const oddsWithRoyals = computeBreedingGeneticsOdds(
    sireDragon,
    damDragon,
    playerLair.archetypeId,
    playerLair.cardinalRealm,
    0,
    updatedA,
    updatedB
  );
  assert.ok(
    oddsWithRoyals.bondedRoyalResonance &&
      oddsWithRoyals.bondedRoyalResonance.sireRoyalName === updatedA.name,
    'computeBreedingGeneticsOdds reports Bonded Royal Bloodline Resonance'
  );

  const lairWithWedCourt = {
    ...playerLair,
    royalCourt: [updatedA, updatedB],
    garrisonDragons: [sireDragon, damDragon],
  };
  const resonantEgg = spliceDragonGenetics(
    lairWithWedCourt,
    sireDragon,
    damDragon,
    createDeterministicRng(42)
  );
  assert.ok(resonantEgg.offspringTemplate.color.startsWith('Y-'));

  // 6. Unhelmeted 3D Rider Stamping via drawModularDragonAndRider with hideHelmet: true & riderRoyal
  const testSand = new WorkbookSandMatrix(150, 90, 777);
  testSand.clearTransientSpriteMasks();
  const noopCtx = {
    save() {},
    restore() {},
    translate() {},
    scale() {},
    drawImage() {},
    strokeRect() {},
    imageSmoothingEnabled: false,
    strokeStyle: '',
    lineWidth: 1,
  } as unknown as CanvasRenderingContext2D;
  drawModularDragonAndRider({
    ctx: noopCtx,
    x: 300,
    y: 180,
    facing: 1,
    pitchAngle: 0,
    animTime: 0.5,
    flapPhase: 0.5,
    dragon: sireDragon,
    loadout: updatedA.loadout,
    isCrouching: false,
    jawGlowProgress: 0.5,
    parryShieldActive: false,
    hitFlash: false,
    sandMatrix: testSand,
    hideHelmet: true,
    riderRoyal: updatedA,
  });
  let stampedCells = 0;
  for (let i = 0; i < testSand.spriteColors.length; i++) {
    if (testSand.spriteColors[i] !== 0) stampedCells++;
  }
  assert.ok(
    stampedCells > 80,
    `Unhelmeted 3D dragon & rider rig stamps racial head and elemental armor into sand buffer (${stampedCells} cells)`
  );
});


