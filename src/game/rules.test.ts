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

test('Instant Pickup, Full-Screen Biome Weather PixelFX, Sculpted Ledges/Lava & Active WP-02 Chain Hook', async () => {
  const { composite, createFrame, createFx } = await import('pixelfx');
  const { ENVIRONMENT_PIXELFX, PIXELFX_EFFECTS } = await import('./pixelfxMaps');
  const {
    CellMat,
    WorkbookSandMatrix,
  } = await import('../simulation/WorkbookSandMatrix');
  const { findBestInstantPickupTarget } = await import('./resourceSprites');
  const {
    computeChainHookAimAngle,
    createChainHookState,
    stampChainHookToSandMatrix,
    stepChainHook,
    triggerChainHookAction,
  } = await import('./chainHook');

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

  // 4. Active WP-02 Chain Hook: fire -> latch enemy dragon -> mass-weighted reel + Hard Yank + sand chain stamping
  const hook = createChainHookState();
  const enemy = { x: 410, y: 260, vx: 0, vy: 0, hp: 120, mass: 1.5, radius: 26 };
  const aim = computeChainHookAimAngle({
    anchorX: 252,
    anchorY: 254,
    facing: 1,
    arenaW: 1200,
    candidates: [{ x: enemy.x, y: enemy.y, priority: 4 }],
  });
  assert.equal(triggerChainHookAction(hook, 252, 254, aim), 'FIRED', 'Chain hook fires cleanly from IDLE');
  assert.equal(hook.phase, 'EXTENDING');

  let latchedEnemy = false;
  let pulledEnemy = false;
  for (let i = 0; i < 20; i++) {
    const res = stepChainHook({
      hook,
      dt: 0.03,
      anchorX: 252,
      anchorY: 254,
      playerVx: 0,
      playerVy: 0,
      playerMass: 1.2,
      arenaW: 1200,
      arenaH: 680,
      enemyDragon: enemy,
      monsters: [],
      pickups: [],
      isSolidTerrainAtArena: () => false,
    });
    if (res.events.latchedEnemyDragon) latchedEnemy = true;
    if (res.enemyDvX < -1) pulledEnemy = true;
  }
  assert.equal(latchedEnemy, true, 'Chain hook latches onto enemy dragon in flight');
  assert.equal(hook.phase, 'LATCHED');
  assert.equal(pulledEnemy, true, 'Latched chain hook reels enemy dragon toward player');
  assert.equal(
    triggerChainHookAction(hook, 252, 254, aim),
    'HARD_YANK',
    'Re-pressing Chain Hook while latched executes a Hard Yank burst'
  );

  // Stamp active Chain Hook links & barbed 3-prong head into WorkbookSandMatrix
  const chainSand = new WorkbookSandMatrix(300, 170, 8803);
  chainSand.clearTransientSpriteMasks();
  const stampedChainPx = stampChainHookToSandMatrix({
    sandMatrix: chainSand,
    hook,
    anchorX: 252,
    anchorY: 254,
    weaponMaterial: 'MAT-03',
    arenaW: 1200,
    animTime: 0.5,
  });
  assert.ok(stampedChainPx >= 20, `Chain hook stamped ${stampedChainPx} metallic chain & harpoon pixels`);

  // 5. Active WP-02 Chain Hook reels an Arena Pickup straight into the dragon!
  const lootHook = createChainHookState();
  const pickups = [{ id: 'pk-gem-1', x: 380, y: 260, vx: 0, vy: 0, armedNova: false }];
  assert.equal(triggerChainHookAction(lootHook, 252, 260, 0), 'FIRED');
  let hookedId: string | undefined;
  let reeledId: string | undefined;
  for (let i = 0; i < 30; i++) {
    const res = stepChainHook({
      hook: lootHook,
      dt: 0.03,
      anchorX: 252,
      anchorY: 260,
      playerVx: 0,
      playerVy: 0,
      playerMass: 1.0,
      arenaW: 1200,
      arenaH: 680,
      enemyDragon: null,
      monsters: [],
      pickups,
      isSolidTerrainAtArena: () => false,
    });
    if (res.events.hookedPickupId) hookedId = res.events.hookedPickupId;
    if (res.events.reeledPickupId) reeledId = res.events.reeledPickupId;
  }
  assert.equal(hookedId, 'pk-gem-1', 'Chain hook snags arena pickup mid-flight');
  assert.equal(reeledId, 'pk-gem-1', 'Chain hook reels snagged pickup all the way back to the player for instant capture');
  assert.equal(lootHook.phase, 'IDLE', 'Chain hook resets cleanly to IDLE after reeling loot');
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

