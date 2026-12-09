/**
 * Dragon Joust — v3.1 World Initialization & Turn Engine
 * Builds the Three-Tier World Geography (Mainland, 4 Cardinal Noble Realms across the sea,
 * Mid-Sea Island Mini-Lairs, and Heaven/Hell Planar Realms) and executes Day/Week Turn Cadence.
 */

import {
  BODY_CATALOG,
  COLOR_CATALOG,
  FACTION_TEMPLATES,
  LAIR_ARCHETYPE_CATALOG,
  MONSTER_CATALOG,
} from './catalogs';
import {
  FantasyRace,
  gemElementToElementType,
  inferRaceFromFactionOrId,
} from '../engine/entities/RoyalMatrixAndAuras';
import {
  buildDynamicPlanarGarrison,
  calculateCastleWeeklyTax,
  calculateDragonMaxHp,
  calculateHexDistance,
  calculateReturnHexRange,
  calculateSettlementHoardThreat,
  createDeterministicRng,
  grantDragonXp,
  regurgitateMonsterIntoSettlement,
  relocateCrownAtomically,
  resolveDeterministicAutoBattle,
  resolveDragonPermadeathBoneDrop,
  severBondOnDragonDeath,
  spliceRoyalOffspring,
} from './rules';
import { createBiomeEggPoiConfig } from './eggStealing';
import { runSymmetricalNpcTurns } from './npcCampaignAi';
import {
  BodySlotId,
  CargoItem,
  ColorSlotId,
  CrownArtifact,
  DragonEntity,
  FactionId,
  FactionState,
  GemElement,
  HeadSlotId,
  LairOrCastle,
  MapPoi,
  MaterialSlotId,
  MonsterEntity,
  MonsterTypeId,
  PropulsionSlotId,
  RiderLoadout,
  RoyalPerson,
  SettlementTreasury,
  WorldState,
} from './types';

export function makeDefaultLoadout(overrides: Partial<RiderLoadout> = {}): RiderLoadout {
  return {
    helmet: 'H-01',
    helmetMaterial: 'MAT-01',
    equippedCrownId: null,
    armour: 'A-02',
    armourMaterial: 'MAT-01',
    weapon: 'WP-01',
    weaponMaterial: 'MAT-01',
    leftHandForm: 'LH-01',
    leftHandElement: 'Fire',
    leftHandMaterial: 'MAT-01',
    ...overrides,
  };
}

export function makeDragon(params: {
  id: string;
  name: string;
  factionId: FactionId;
  level: number;
  body: BodySlotId;
  color: ColorSlotId;
  head: HeadSlotId;
  propulsion: PropulsionSlotId;
  dormantColor?: ColorSlotId;
  dormantPropulsion?: PropulsionSlotId;
  secondaryColor?: ColorSlotId;
}): DragonEntity {
  const maxHp = calculateDragonMaxHp(params.body, params.level);
  return {
    id: params.id,
    name: params.name,
    factionId: params.factionId,
    level: params.level,
    xp: 0,
    hp: maxHp,
    maxHp,
    body: params.body,
    color: params.color,
    secondaryColor: params.secondaryColor,
    head: params.head,
    propulsion: params.propulsion,
    dormantColor: params.dormantColor ?? 'Y-C02',
    dormantPropulsion: params.dormantPropulsion ?? (BODY_CATALOG[params.body].isNoble ? 'W-W02' : 'W-A01'),
    stomachCargo: [],
    bondedRoyalId: null,
    breedingCooldownDays: 0,
    catalystGemDigested: null,
    catalystIngotDigested: false,
    hasFlownThisTurn: false,
  };
}

export function makeWildMonster(
  id: string,
  typeId: MonsterTypeId,
  colorOverride?: ColorSlotId,
  bannerFactionId: FactionId = 'NEUTRAL',
  slot: 1 | 2 | 3 | 4 = 1
): MonsterEntity {
  const spec = MONSTER_CATALOG[typeId];
  const primaryColor = colorOverride ?? spec.defaultColor;
  const prefix = COLOR_CATALOG[primaryColor]?.monsterPrefix;
  const name = spec.isBoss || !prefix ? spec.name : `${prefix} ${spec.name}`;
  return {
    id,
    typeId,
    name,
    primaryColor,
    bannerFactionId,
    assignedWaveSlot: slot,
    weight: spec.weight,
    hp: spec.baseHp,
    maxHp: spec.baseHp,
    isBoss: spec.isBoss,
  };
}

export function makeDefaultTreasury(mult = 1): SettlementTreasury {
  return {
    bronzeCoins: 80 * mult,
    silverCoins: 60 * mult,
    goldCoins: 15 * mult,
    bronzeIngots: 3 * mult,
    silverIngots: 2 * mult,
    goldIngots: 1 * mult,
    bulkDragonBone: 4 * mult,
    gems: {
      'GEM-01': 2,
      'GEM-02': 1,
      'GEM-03': 1,
      'GEM-04': 1,
      'GEM-05': 2,
      'GEM-06': 2,
      'GEM-07': 1,
      'GEM-08': 1,
    },
    ingredients: {
      'ING-01': 3,
      'ING-02': 3,
      'ING-03': 2,
      'ING-04': 4,
    },
  };
}

export function createInitialWorldState(seed = 20261202): WorldState {
  const crowns: CrownArtifact[] = [
    {
      id: 'crown-heartland',
      name: 'Sun-Crown of Heartland',
      linkedCastleId: 'set-castle-heartland',
      isPlanar: false,
      isCardinalNoble: false,
      location: {
        type: 'WORN',
        holderType: 'KNIGHT',
        holderId: 'knight-fac-01',
        factionId: 'FAC-01',
        settlementId: 'set-castle-heartland',
      },
    },
    {
      id: 'crown-east',
      name: 'Crown of the East (Cloud-Spire)',
      linkedCastleId: 'set-castle-east',
      isPlanar: false,
      isCardinalNoble: true,
      cardinalRealm: 'East',
      location: {
        type: 'WORN',
        holderType: 'ROYAL',
        holderId: 'royal-king-east',
        factionId: 'NEUTRAL',
        settlementId: 'set-castle-east',
      },
    },
    {
      id: 'crown-south',
      name: 'Crown of the South (Coral Atoll)',
      linkedCastleId: 'set-castle-south',
      isPlanar: false,
      isCardinalNoble: true,
      cardinalRealm: 'South',
      location: {
        type: 'WORN',
        holderType: 'ROYAL',
        holderId: 'royal-king-south',
        factionId: 'NEUTRAL',
        settlementId: 'set-castle-south',
      },
    },
    {
      id: 'crown-west',
      name: 'Crown of the West (Sun-Plume)',
      linkedCastleId: 'set-castle-west',
      isPlanar: false,
      isCardinalNoble: true,
      cardinalRealm: 'West',
      location: {
        type: 'WORN',
        holderType: 'ROYAL',
        holderId: 'royal-king-west',
        factionId: 'NEUTRAL',
        settlementId: 'set-castle-west',
      },
    },
    {
      id: 'crown-north',
      name: 'Crown of the North (Frost-Ash)',
      linkedCastleId: 'set-castle-north',
      isPlanar: false,
      isCardinalNoble: true,
      cardinalRealm: 'North',
      location: {
        type: 'WORN',
        holderType: 'ROYAL',
        holderId: 'royal-king-north',
        factionId: 'NEUTRAL',
        settlementId: 'set-castle-north',
      },
    },
    {
      id: 'crown-heaven',
      name: 'Celestial Artifact Crown',
      linkedCastleId: 'set-planar-heaven',
      isPlanar: true,
      isCardinalNoble: false,
      cardinalRealm: 'Heaven',
      location: {
        type: 'VAULT',
        settlementId: 'set-planar-heaven',
        factionId: 'NEUTRAL',
      },
    },
    {
      id: 'crown-hell',
      name: 'Infernal Artifact Crown',
      linkedCastleId: 'set-planar-hell',
      isPlanar: true,
      isCardinalNoble: false,
      cardinalRealm: 'Hell',
      location: {
        type: 'VAULT',
        settlementId: 'set-planar-hell',
        factionId: 'NEUTRAL',
      },
    },
  ];

  // Player Starting Lair: Highland Roost (LAIR-01) at (0, 0)
  const playerDragon1 = makeDragon({
    id: 'drg-player-1',
    name: 'Ignis Rex',
    factionId: 'PLAYER',
    level: 3,
    body: 'X-C02',
    color: 'Y-C01',
    head: 'Z-01',
    propulsion: 'W-W02',
    dormantColor: 'Y-R03',
    dormantPropulsion: 'W-A01',
  });

  const playerDragon2 = makeDragon({
    id: 'drg-player-2',
    name: 'Zephyr Coil',
    factionId: 'PLAYER',
    level: 2,
    body: 'X-N01',
    color: 'Y-C03',
    head: 'Z-02',
    propulsion: 'W-A01',
    dormantColor: 'Y-R01',
    dormantPropulsion: 'W-W02',
  });
  playerDragon2.bondedRoyalId = 'royal-player-1';

  const playerDragon3 = makeDragon({
    id: 'drg-player-3',
    name: 'Basalt Maw',
    factionId: 'PLAYER',
    level: 2,
    body: 'X-C01',
    color: 'Y-M03',
    head: 'Z-03',
    propulsion: 'W-W01',
    dormantColor: 'Y-C01',
    dormantPropulsion: 'W-A04',
  });

  const playerPrincess: RoyalPerson = {
    id: 'royal-player-1',
    name: 'Princess Lyanna',
    gender: 'F',
    rank: 'BIO-03',
    originFactionId: 'PLAYER',
    currentFactionId: 'PLAYER',
    isForceWed: false,
    isHostage: false,
    maturationDaysRemaining: 0,
    spouseId: 'royal-player-2',
    bondedDragonId: 'drg-player-2',
    isGovernor: true,
    woundedTurns: 0,
    hasTiara: true,
    race: FantasyRace.ELF,
    nativeElement: 'Lightning',
    secondaryElement: 'Frost',
    attunedElementsMask:
      gemElementToElementType('Lightning') | gemElementToElementType('Frost'),
    loadout: makeDefaultLoadout({
      helmet: 'H-03',
      helmetMaterial: 'MAT-02',
      armour: 'A-03',
      armourMaterial: 'MAT-02',
      weapon: 'WP-04',
      weaponMaterial: 'MAT-02',
      leftHandForm: 'LH-02',
      leftHandElement: 'Lightning',
      leftHandMaterial: 'MAT-02',
    }),
  };

  const playerPrince: RoyalPerson = {
    id: 'royal-player-2',
    name: 'Prince Cassian',
    gender: 'M',
    rank: 'BIO-03',
    originFactionId: 'PLAYER',
    currentFactionId: 'PLAYER',
    isForceWed: false,
    isHostage: false,
    maturationDaysRemaining: 0,
    spouseId: 'royal-player-1',
    bondedDragonId: null,
    isGovernor: false,
    woundedTurns: 0,
    hasTiara: true,
    race: FantasyRace.HUMAN,
    nativeElement: 'Frost',
    secondaryElement: 'Lightning',
    attunedElementsMask:
      gemElementToElementType('Frost') | gemElementToElementType('Lightning'),
    loadout: makeDefaultLoadout({
      helmet: 'H-02',
      armour: 'A-02',
      weapon: 'WP-01',
      leftHandForm: 'LH-04',
      leftHandElement: 'Frost',
    }),
  };

  const CASTLE_KEY_TO_RACE: Record<string, FantasyRace> = {
    heartland: FantasyRace.HUMAN,
    east: FantasyRace.BIRDMAN,
    south: FantasyRace.ELF,
    west: FantasyRace.PTERODACTYL_MAN,
    north: FantasyRace.DWARF,
    heaven: FantasyRace.DOGMAN,
    hell: FantasyRace.ORC,
  };

  const createCastleRoyalFamily = (opts: {
    castleKey: string;
    factionId: FactionId;
    kingName: string;
    queenName: string;
    princeName: string;
    princessName: string;
    element: GemElement;
    material: MaterialSlotId;
    race?: FantasyRace;
  }): RoyalPerson[] => {
    const kingId = `royal-${opts.castleKey}-king`;
    const queenId = `royal-${opts.castleKey}-queen`;
    const princeId = `royal-${opts.castleKey}-prince`;
    const princessId = `royal-${opts.castleKey}-princess`;
    const familyRace =
      opts.race ??
      CASTLE_KEY_TO_RACE[opts.castleKey] ??
      inferRaceFromFactionOrId(opts.factionId, opts.castleKey);
    const elemMask = gemElementToElementType(opts.element);

    return [
      {
        id: kingId,
        name: opts.kingName,
        gender: 'M',
        rank: 'BIO-04',
        originFactionId: opts.factionId,
        currentFactionId: opts.factionId,
        isForceWed: false,
        isHostage: false,
        maturationDaysRemaining: 0,
        spouseId: queenId,
        bondedDragonId: null,
        isGovernor: true,
        woundedTurns: 0,
        hasTiara: true,
        race: familyRace,
        nativeElement: opts.element,
        attunedElementsMask: elemMask,
        loadout: makeDefaultLoadout({
          helmet: 'H-REG-01',
          helmetMaterial: opts.material,
          armour: 'A-02',
          armourMaterial: opts.material,
          weapon: 'WP-04',
          weaponMaterial: opts.material,
          leftHandForm: 'LH-01',
          leftHandElement: opts.element,
          leftHandMaterial: opts.material,
        }),
      },
      {
        id: queenId,
        name: opts.queenName,
        gender: 'F',
        rank: 'BIO-04',
        originFactionId: opts.factionId,
        currentFactionId: opts.factionId,
        isForceWed: false,
        isHostage: false,
        maturationDaysRemaining: 0,
        spouseId: kingId,
        bondedDragonId: null,
        isGovernor: false,
        woundedTurns: 0,
        hasTiara: true,
        race: familyRace,
        nativeElement: opts.element,
        attunedElementsMask: elemMask,
        loadout: makeDefaultLoadout({
          helmet: 'H-REG-01',
          helmetMaterial: opts.material,
          armour: 'A-03',
          armourMaterial: opts.material,
          weapon: 'WP-02',
          weaponMaterial: opts.material,
          leftHandForm: 'LH-02',
          leftHandElement: opts.element,
          leftHandMaterial: opts.material,
        }),
      },
      {
        id: princeId,
        name: opts.princeName,
        gender: 'M',
        rank: 'BIO-03',
        originFactionId: opts.factionId,
        currentFactionId: opts.factionId,
        isForceWed: false,
        isHostage: false,
        maturationDaysRemaining: 0,
        spouseId: null,
        bondedDragonId: null,
        isGovernor: false,
        woundedTurns: 0,
        hasTiara: true,
        race: familyRace,
        nativeElement: opts.element,
        attunedElementsMask: elemMask,
        loadout: makeDefaultLoadout({
          helmet: 'H-REG-01',
          helmetMaterial: opts.material,
          armour: 'A-01',
          armourMaterial: opts.material,
          weapon: 'WP-01',
          weaponMaterial: opts.material,
          leftHandForm: 'LH-03',
          leftHandElement: opts.element,
          leftHandMaterial: opts.material,
        }),
      },
      {
        id: princessId,
        name: opts.princessName,
        gender: 'F',
        rank: 'BIO-03',
        originFactionId: opts.factionId,
        currentFactionId: opts.factionId,
        isForceWed: false,
        isHostage: false,
        maturationDaysRemaining: 0,
        spouseId: null,
        bondedDragonId: null,
        isGovernor: false,
        woundedTurns: 0,
        hasTiara: true,
        race: familyRace,
        nativeElement: opts.element,
        attunedElementsMask: elemMask,
        loadout: makeDefaultLoadout({
          helmet: 'H-REG-01',
          helmetMaterial: opts.material,
          armour: 'A-03',
          armourMaterial: opts.material,
          weapon: 'WP-02',
          weaponMaterial: opts.material,
          leftHandForm: 'LH-04',
          leftHandElement: opts.element,
          leftHandMaterial: opts.material,
        }),
      },
    ];
  };

  const heavenGarrison = buildDynamicPlanarGarrison('Heaven', []);
  const hellGarrison = buildDynamicPlanarGarrison('Hell', []);

  const settlements: LairOrCastle[] = [
    {
      id: 'set-player-roost',
      name: 'Aerie of the Sovereign',
      archetypeId: 'LAIR-01',
      environmentId: 'ENV-03',
      plane: 'Mortal',
      cardinalRealm: 'Mainland',
      hexQ: 0,
      hexR: 0,
      ownerFactionId: 'PLAYER',
      linkedCrownId: null,
      garrisonDragons: [playerDragon1, playerDragon2, playerDragon3],
      monsterDefenders: [
        makeWildMonster('mon-p1', 'M-T02', 'Y-C01', 'PLAYER', 1),
        makeWildMonster('mon-p2', 'M-T03', 'Y-C03', 'PLAYER', 2),
      ],
      hatcheryEggs: [],
      hatcheryUpgraded: false,
      sheepCount: 4,
      hostages: [
        {
          id: 'royal-hostage-1',
          name: 'Prince Valerius of Sun-Crown',
          gender: 'M',
          rank: 'BIO-03',
          originFactionId: 'FAC-01',
          currentFactionId: 'PLAYER',
          isForceWed: false,
          isHostage: true,
          maturationDaysRemaining: 0,
          spouseId: null,
          bondedDragonId: null,
          isGovernor: false,
          woundedTurns: 0,
          hasTiara: true,
          race: FantasyRace.MINOTAUR,
          nativeElement: 'Holy',
          attunedElementsMask: gemElementToElementType('Holy'),
          loadout: makeDefaultLoadout({
            helmet: 'H-REG-01',
            leftHandElement: 'Holy',
          }),
        },
      ],
      royalCourt: [playerPrincess, playerPrince],
      cryptRemains: [
        {
          id: 'bone-ancient-1',
          originalDragonId: 'drg-old-99',
          dragonName: 'Elder Verdigris',
          level: 6,
          weight: 16,
          body: 'X-N02',
          color: 'Y-C04',
          head: 'Z-04',
          propulsion: 'W-A02',
        },
      ],
      treasury: makeDefaultTreasury(2),
      forgedToday: false,
    },
    {
      id: 'set-coastal-aerie',
      name: 'Eastwatch Coastal Aerie',
      archetypeId: 'LAIR-04',
      environmentId: 'ENV-05',
      plane: 'Mortal',
      cardinalRealm: 'Mainland',
      hexQ: 3,
      hexR: -1,
      ownerFactionId: 'PLAYER',
      linkedCrownId: null,
      garrisonDragons: [
        makeDragon({
          id: 'drg-player-4',
          name: 'Gale Wyvern',
          factionId: 'PLAYER',
          level: 3,
          body: 'X-C03',
          color: 'Y-M02', // Star Void dragon!
          head: 'Z-02',
          propulsion: 'W-W02',
        }),
      ],
      monsterDefenders: [],
      hatcheryEggs: [],
      hatcheryUpgraded: false,
      sheepCount: 2,
      hostages: [],
      royalCourt: [],
      cryptRemains: [],
      treasury: makeDefaultTreasury(1),
      forgedToday: false,
    },
    {
      id: 'set-castle-heartland',
      name: 'Sun-Crown Citadel',
      archetypeId: 'LAIR-05',
      environmentId: 'ENV-05',
      plane: 'Mortal',
      cardinalRealm: 'Mainland',
      hexQ: -2,
      hexR: 2,
      ownerFactionId: 'FAC-01',
      linkedCrownId: 'crown-heartland',
      garrisonDragons: [
        makeDragon({
          id: 'drg-fac1-1',
          name: 'Sol-Vanguard',
          factionId: 'FAC-01',
          level: 3,
          body: 'X-C04',
          color: 'Y-R01',
          head: 'Z-04',
          propulsion: 'W-W02',
        }),
        makeDragon({
          id: 'drg-fac1-2',
          name: 'Aurelian Lance',
          factionId: 'FAC-01',
          level: 4,
          body: 'X-C02',
          color: 'Y-C03',
          head: 'Z-01',
          propulsion: 'W-W02',
        }),
      ],
      monsterDefenders: [makeWildMonster('mon-f1', 'M-B05', 'Y-R01', 'FAC-01', 2)],
      hatcheryEggs: [],
      hatcheryUpgraded: false,
      sheepCount: 6,
      hostages: [],
      royalCourt: createCastleRoyalFamily({
        castleKey: 'heartland',
        factionId: 'FAC-01',
        kingName: 'King Aurelius',
        queenName: 'Queen Seraphina',
        princeName: 'Prince Aldric',
        princessName: 'Princess Celestine',
        element: 'Fire',
        material: 'MAT-02',
      }),
      cryptRemains: [],
      treasury: makeDefaultTreasury(2),
      forgedToday: false,
    },
    {
      id: 'set-lair-forge',
      name: 'Caldera Forge Cavern',
      archetypeId: 'LAIR-02',
      environmentId: 'ENV-01',
      plane: 'Mortal',
      cardinalRealm: 'Mainland',
      hexQ: -3,
      hexR: -1,
      ownerFactionId: 'FAC-02',
      linkedCrownId: null,
      garrisonDragons: [
        makeDragon({
          id: 'drg-fac2-1',
          name: 'Slag Crusher',
          factionId: 'FAC-02',
          level: 4,
          body: 'X-C01',
          color: 'Y-M03',
          head: 'Z-01',
          propulsion: 'W-W03',
        }),
      ],
      monsterDefenders: [makeWildMonster('mon-f2', 'M-B01', 'Y-C01', 'FAC-02', 1)],
      hatcheryEggs: [],
      hatcheryUpgraded: false,
      sheepCount: 3,
      hostages: [],
      royalCourt: [],
      cryptRemains: [],
      treasury: makeDefaultTreasury(2),
      forgedToday: false,
    },
    {
      id: 'set-lair-crypt',
      name: 'Marrow Crypt Hollow',
      archetypeId: 'LAIR-03',
      environmentId: 'ENV-06',
      plane: 'Mortal',
      cardinalRealm: 'Mainland',
      hexQ: 1,
      hexR: 3,
      ownerFactionId: 'FAC-06',
      linkedCrownId: null,
      garrisonDragons: [
        makeDragon({
          id: 'drg-fac6-1',
          name: 'Ossuary Dread',
          factionId: 'FAC-06',
          level: 4,
          body: 'X-C02',
          color: 'Y-M01',
          head: 'Z-03',
          propulsion: 'W-W01',
        }),
      ],
      monsterDefenders: [makeWildMonster('mon-f6', 'M-T08', 'Y-R04', 'FAC-06', 1)],
      hatcheryEggs: [],
      hatcheryUpgraded: false,
      sheepCount: 2,
      hostages: [],
      royalCourt: [],
      cryptRemains: [],
      treasury: makeDefaultTreasury(2),
      forgedToday: false,
    },
    // Mid-Sea Island Mini-Lair stepping stone to East Realm
    {
      id: 'set-mini-eastsea',
      name: 'Tempest Atoll Mini-Lair',
      archetypeId: 'LAIR-M01',
      environmentId: 'ENV-03',
      plane: 'Mortal',
      cardinalRealm: 'Sea',
      hexQ: 5,
      hexR: -2,
      ownerFactionId: 'NEUTRAL',
      linkedCrownId: null,
      garrisonDragons: [
        makeDragon({
          id: 'drg-sea-1',
          name: 'Squall Watcher',
          factionId: 'NEUTRAL',
          level: 3,
          body: 'X-C03',
          color: 'Y-C02',
          head: 'Z-02',
          propulsion: 'W-W04',
        }),
      ],
      monsterDefenders: [makeWildMonster('mon-sea-1', 'M-T01', 'Y-C03', 'NEUTRAL', 1)],
      hatcheryEggs: [],
      hatcheryUpgraded: false,
      sheepCount: 0,
      hostages: [],
      royalCourt: [],
      cryptRemains: [],
      treasury: makeDefaultTreasury(1),
      forgedToday: false,
    },
    // 4 Cardinal Noble Realms Across the Sea
    {
      id: 'set-castle-east',
      name: 'Cloud-Spire Imperial Palace (East)',
      archetypeId: 'LAIR-07',
      environmentId: 'ENV-03',
      plane: 'Mortal',
      cardinalRealm: 'East',
      hexQ: 8,
      hexR: -3,
      ownerFactionId: 'NEUTRAL',
      linkedCrownId: 'crown-east',
      garrisonDragons: [
        makeDragon({
          id: 'drg-east-1',
          name: 'Azure Sovereign Lung',
          factionId: 'NEUTRAL',
          level: 6,
          body: 'X-N01',
          color: 'Y-R03',
          head: 'Z-02',
          propulsion: 'W-A01',
        }),
      ],
      monsterDefenders: [makeWildMonster('mon-east-1', 'M-B03', 'Y-C03', 'NEUTRAL', 1)],
      hatcheryEggs: [],
      hatcheryUpgraded: false,
      sheepCount: 6,
      hostages: [],
      royalCourt: createCastleRoyalFamily({
        castleKey: 'east',
        factionId: 'NEUTRAL',
        kingName: 'Emperor Shenlong',
        queenName: 'Empress Mei-Lin',
        princeName: 'Prince Jian',
        princessName: 'Princess Lian',
        element: 'Lightning',
        material: 'MAT-02',
      }),
      cryptRemains: [],
      treasury: makeDefaultTreasury(3),
      forgedToday: false,
    },
    {
      id: 'set-noble-lair-east',
      name: 'Mist-Peak Noble Sanctuary (East)',
      archetypeId: 'LAIR-06',
      environmentId: 'ENV-03',
      plane: 'Mortal',
      cardinalRealm: 'East',
      hexQ: 7,
      hexR: -1,
      ownerFactionId: 'NEUTRAL',
      linkedCrownId: null,
      garrisonDragons: [
        makeDragon({
          id: 'drg-east-wild',
          name: 'Cloud-Coil Elder',
          factionId: 'NEUTRAL',
          level: 5,
          body: 'X-N01',
          color: 'Y-C03',
          head: 'Z-02',
          propulsion: 'W-A01',
        }),
      ],
      monsterDefenders: [],
      hatcheryEggs: [],
      hatcheryUpgraded: true,
      sheepCount: 4,
      hostages: [],
      royalCourt: [],
      cryptRemains: [],
      treasury: makeDefaultTreasury(2),
      forgedToday: false,
    },
    {
      id: 'set-castle-south',
      name: 'Coral-Abyss Sovereign Keep (South)',
      archetypeId: 'LAIR-07',
      environmentId: 'ENV-04',
      plane: 'Mortal',
      cardinalRealm: 'South',
      hexQ: -1,
      hexR: 6,
      ownerFactionId: 'NEUTRAL',
      linkedCrownId: 'crown-south',
      garrisonDragons: [
        makeDragon({
          id: 'drg-south-1',
          name: 'Tidal Leviathan',
          factionId: 'NEUTRAL',
          level: 6,
          body: 'X-N02',
          color: 'Y-C04',
          head: 'Z-03',
          propulsion: 'W-A02',
        }),
      ],
      monsterDefenders: [makeWildMonster('mon-south-1', 'M-B04', 'Y-C04', 'NEUTRAL', 1)],
      hatcheryEggs: [],
      hatcheryUpgraded: false,
      sheepCount: 6,
      hostages: [],
      royalCourt: createCastleRoyalFamily({
        castleKey: 'south',
        factionId: 'NEUTRAL',
        kingName: 'King Thalassor',
        queenName: 'Queen Nerissa',
        princeName: 'Prince Corvus',
        princessName: 'Princess Ondine',
        element: 'Venom',
        material: 'MAT-02',
      }),
      cryptRemains: [],
      treasury: makeDefaultTreasury(3),
      forgedToday: false,
    },
    {
      id: 'set-castle-west',
      name: 'Sun-Plume Mesa Citadel (West)',
      archetypeId: 'LAIR-07',
      environmentId: 'ENV-01',
      plane: 'Mortal',
      cardinalRealm: 'West',
      hexQ: -7,
      hexR: 2,
      ownerFactionId: 'NEUTRAL',
      linkedCrownId: 'crown-west',
      garrisonDragons: [
        makeDragon({
          id: 'drg-west-1',
          name: 'Quetzal Solar Coil',
          factionId: 'NEUTRAL',
          level: 6,
          body: 'X-N03',
          color: 'Y-M04',
          secondaryColor: 'Y-C03',
          head: 'Z-02',
          propulsion: 'W-A03',
        }),
      ],
      monsterDefenders: [makeWildMonster('mon-west-1', 'M-T07', 'Y-C01', 'NEUTRAL', 1)],
      hatcheryEggs: [],
      hatcheryUpgraded: false,
      sheepCount: 6,
      hostages: [],
      royalCourt: createCastleRoyalFamily({
        castleKey: 'west',
        factionId: 'NEUTRAL',
        kingName: 'King Solarius',
        queenName: 'Queen Quetzala',
        princeName: 'Prince Tlaloc',
        princessName: 'Princess Itzel',
        element: 'Fire',
        material: 'MAT-03',
      }),
      cryptRemains: [],
      treasury: makeDefaultTreasury(3),
      forgedToday: false,
    },
    {
      id: 'set-castle-north',
      name: 'Frost-Ash Linnorm Bastion (North)',
      archetypeId: 'LAIR-07',
      environmentId: 'ENV-02',
      plane: 'Mortal',
      cardinalRealm: 'North',
      hexQ: 1,
      hexR: -6,
      ownerFactionId: 'NEUTRAL',
      linkedCrownId: 'crown-north',
      garrisonDragons: [
        makeDragon({
          id: 'drg-north-1',
          name: 'Jormungandr Rime-Claw',
          factionId: 'NEUTRAL',
          level: 7,
          body: 'X-N04',
          color: 'Y-C02',
          head: 'Z-04',
          propulsion: 'W-A04',
        }),
      ],
      monsterDefenders: [makeWildMonster('mon-north-1', 'M-B02', 'Y-C02', 'NEUTRAL', 1)],
      hatcheryEggs: [],
      hatcheryUpgraded: false,
      sheepCount: 6,
      hostages: [],
      royalCourt: createCastleRoyalFamily({
        castleKey: 'north',
        factionId: 'NEUTRAL',
        kingName: 'King Halvard',
        queenName: 'Queen Freya',
        princeName: 'Prince Soren',
        princessName: 'Princess Astrid',
        element: 'Frost',
        material: 'MAT-02',
      }),
      cryptRemains: [],
      treasury: makeDefaultTreasury(3),
      forgedToday: false,
    },
    // End-Game Planar Castles (Heaven & Hell)
    {
      id: 'set-planar-heaven',
      name: 'Kingdom of Heaven (Celestial Spire)',
      archetypeId: 'LAIR-P01',
      environmentId: 'ENV-P01',
      plane: 'Heaven',
      cardinalRealm: 'Heaven',
      hexQ: 0,
      hexR: -2,
      ownerFactionId: 'NEUTRAL',
      linkedCrownId: 'crown-heaven',
      garrisonDragons: heavenGarrison,
      monsterDefenders: [makeWildMonster('mon-heav-1', 'M-B07', 'Y-R01', 'NEUTRAL', 4)],
      hatcheryEggs: [],
      hatcheryUpgraded: false,
      sheepCount: 6,
      hostages: [],
      royalCourt: createCastleRoyalFamily({
        castleKey: 'heaven',
        factionId: 'NEUTRAL',
        kingName: 'Arch-King Raphael',
        queenName: 'Arch-Queen Aurelia',
        princeName: 'Prince Michaelis',
        princessName: 'Princess Gabrielia',
        element: 'Holy',
        material: 'MAT-03',
      }),
      cryptRemains: [],
      treasury: makeDefaultTreasury(5),
      forgedToday: false,
    },
    {
      id: 'set-planar-hell',
      name: 'Kingdom of Hell (Brimstone Abyss)',
      archetypeId: 'LAIR-P02',
      environmentId: 'ENV-P02',
      plane: 'Hell',
      cardinalRealm: 'Hell',
      hexQ: 0,
      hexR: 2,
      ownerFactionId: 'NEUTRAL',
      linkedCrownId: 'crown-hell',
      garrisonDragons: hellGarrison,
      monsterDefenders: [makeWildMonster('mon-hell-1', 'M-B08', 'Y-P02', 'NEUTRAL', 4)],
      hatcheryEggs: [],
      hatcheryUpgraded: false,
      sheepCount: 6,
      hostages: [],
      royalCourt: createCastleRoyalFamily({
        castleKey: 'hell',
        factionId: 'NEUTRAL',
        kingName: 'Dread-King Malphas',
        queenName: 'Dread-Queen Lilithia',
        princeName: 'Prince Baelor',
        princessName: 'Princess Morrigan',
        element: 'Dark',
        material: 'MAT-03',
      }),
      cryptRemains: [],
      treasury: makeDefaultTreasury(5),
      forgedToday: false,
    },
  ];

  const pois: MapPoi[] = [
    {
      id: 'poi-village-1',
      name: 'Oakhaven Pastoral Village',
      archetypeId: 'POI-01',
      environmentId: 'ENV-05',
      plane: 'Mortal',
      cardinalRealm: 'Mainland',
      hexQ: 1,
      hexR: -1,
      guardianDragons: [],
      guardianMonsters: [
        makeWildMonster('m-vil-1', 'M-T02', 'Y-C01'),
        makeWildMonster('m-vil-2', 'M-T03', 'Y-C03'),
      ],
      lootCargo: [
        { id: 'loot-s1', kind: 'SHEEP', name: 'Live Sheep', weight: 3 },
        { id: 'loot-s2', kind: 'SHEEP', name: 'Live Sheep', weight: 3 },
        { id: 'loot-c1', kind: 'METAL', metalId: 'MET-02', name: 'Silver Coins (10)', weight: 1, quantity: 3 },
        { id: 'loot-i1', kind: 'INGREDIENT', ingId: 'ING-04', name: 'Wool / Hide', weight: 2 },
      ],
      stolenCrownId: null,
      planarGateOpenTurns: 0,
      depletedThisWeek: false,
    },
    {
      id: 'poi-mine-1',
      name: 'Cinder-Vein Gold & Quicksilver Mine',
      archetypeId: 'POI-02',
      environmentId: 'ENV-01',
      plane: 'Mortal',
      cardinalRealm: 'Mainland',
      hexQ: -1,
      hexR: -2,
      guardianDragons: [
        makeDragon({
          id: 'drg-wild-mine',
          name: 'Magma Drake',
          factionId: 'NEUTRAL',
          level: 2,
          body: 'X-C01',
          color: 'Y-C01',
          head: 'Z-01',
          propulsion: 'W-W03',
        }),
      ],
      guardianMonsters: [makeWildMonster('m-mine-1', 'M-T05', 'Y-M03')],
      lootCargo: [
        { id: 'loot-ing1', kind: 'METAL', metalId: 'MET-05', name: 'Silver Ingot', weight: 5, quantity: 1 },
        { id: 'loot-gem1', kind: 'GEM', gemId: 'GEM-01', name: 'Fire Gem', weight: 2 },
        { id: 'loot-qs1', kind: 'INGREDIENT', ingId: 'ING-03', name: 'Quicksilver', weight: 2 },
      ],
      stolenCrownId: null,
      planarGateOpenTurns: 0,
      depletedThisWeek: false,
    },
    {
      id: 'poi-roost-1',
      name: 'Thunder-Crag Wild Roost',
      archetypeId: 'POI-03',
      environmentId: 'ENV-03',
      plane: 'Mortal',
      cardinalRealm: 'Mainland',
      hexQ: 2,
      hexR: 1,
      guardianDragons: [
        makeDragon({
          id: 'drg-wild-roost',
          name: 'Storm Wyvern',
          factionId: 'NEUTRAL',
          level: 3,
          body: 'X-C03',
          color: 'Y-C03',
          head: 'Z-02',
          propulsion: 'W-W04',
        }),
      ],
      guardianMonsters: [makeWildMonster('m-roost-1', 'M-T01', 'Y-C03')],
      lootCargo: [
        { id: 'loot-sc1', kind: 'INGREDIENT', ingId: 'ING-02', name: 'Dragon Scale', weight: 2 },
        { id: 'loot-gem3', kind: 'GEM', gemId: 'GEM-03', name: 'Lightning Gem', weight: 2 },
      ],
      stolenCrownId: null,
      planarGateOpenTurns: 0,
      depletedThisWeek: false,
    },
    {
      id: 'poi-holy-1',
      name: 'Cathedral of St. Aurelius (Holy Shrine)',
      archetypeId: 'POI-04',
      environmentId: 'ENV-05',
      plane: 'Mortal',
      cardinalRealm: 'Mainland',
      hexQ: 0,
      hexR: -2,
      guardianDragons: [],
      guardianMonsters: [makeWildMonster('m-holy-1', 'M-T04', 'Y-R01')],
      lootCargo: [
        { id: 'loot-hgem', kind: 'GEM', gemId: 'GEM-05', name: 'Holy Gem', weight: 2 },
        { id: 'loot-gc1', kind: 'METAL', metalId: 'MET-03', name: 'Gold Coins (10)', weight: 1, quantity: 2 },
      ],
      stolenCrownId: null,
      planarGateOpenTurns: 0,
      depletedThisWeek: false,
    },
    {
      id: 'poi-unholy-1',
      name: 'Brimstone Ossuary Altar (Unholy Rift)',
      archetypeId: 'POI-05',
      environmentId: 'ENV-06',
      plane: 'Mortal',
      cardinalRealm: 'Mainland',
      hexQ: -1,
      hexR: 2,
      guardianDragons: [],
      guardianMonsters: [makeWildMonster('m-unholy-1', 'M-T06', 'Y-R02')],
      lootCargo: [
        { id: 'loot-dgem', kind: 'GEM', gemId: 'GEM-06', name: 'Darkness Gem', weight: 2 },
        { id: 'loot-bb1', kind: 'BULK_BONE', name: 'Bulk Dragon Bone', weight: 2, quantity: 2 },
      ],
      stolenCrownId: null,
      planarGateOpenTurns: 0,
      depletedThisWeek: false,
    },
    {
      id: 'poi-graveyard-1',
      name: 'Titan-Rib Dragon Graveyard',
      archetypeId: 'POI-06',
      environmentId: 'ENV-06',
      plane: 'Mortal',
      cardinalRealm: 'Mainland',
      hexQ: 2,
      hexR: 2,
      guardianDragons: [
        makeDragon({
          id: 'drg-wild-ghost',
          name: 'Spectral Dread',
          factionId: 'NEUTRAL',
          level: 3,
          body: 'X-C02',
          color: 'Y-R04',
          head: 'Z-04',
          propulsion: 'W-W01',
        }),
      ],
      guardianMonsters: [makeWildMonster('m-grav-1', 'M-T08', 'Y-R04')],
      lootCargo: [
        { id: 'loot-bb2', kind: 'BULK_BONE', name: 'Bulk Dragon Bone', weight: 2, quantity: 3 },
        { id: 'loot-ggem', kind: 'GEM', gemId: 'GEM-08', name: 'Ghost Gem', weight: 2 },
      ],
      stolenCrownId: null,
      planarGateOpenTurns: 0,
      depletedThisWeek: false,
    },
    {
      id: 'poi-heaven-vault',
      name: 'Sanctum of Eternal Gold',
      archetypeId: 'POI-08',
      environmentId: 'ENV-P01',
      plane: 'Heaven',
      cardinalRealm: 'Heaven',
      hexQ: 2,
      hexR: -1,
      guardianDragons: [
        makeDragon({
          id: 'drg-heav-poi',
          name: 'Seraph Sentinel',
          factionId: 'NEUTRAL',
          level: 5,
          body: 'X-C04',
          color: 'Y-P01',
          head: 'Z-02',
          propulsion: 'W-P01',
        }),
      ],
      guardianMonsters: [makeWildMonster('m-hp-1', 'M-T04', 'Y-R01')],
      lootCargo: [
        { id: 'loot-ging', kind: 'METAL', metalId: 'MET-06', name: 'Gold Ingot', weight: 7, quantity: 1 },
        { id: 'loot-hgem2', kind: 'GEM', gemId: 'GEM-05', name: 'Holy Gem', weight: 2 },
      ],
      stolenCrownId: null,
      planarGateOpenTurns: 0,
      depletedThisWeek: false,
    },
    {
      id: 'poi-hell-vault',
      name: 'Crucible of Stygian Iron',
      archetypeId: 'POI-08',
      environmentId: 'ENV-P02',
      plane: 'Hell',
      cardinalRealm: 'Hell',
      hexQ: -2,
      hexR: 1,
      guardianDragons: [
        makeDragon({
          id: 'drg-hell-poi',
          name: 'Pit Scourge',
          factionId: 'NEUTRAL',
          level: 5,
          body: 'X-C01',
          color: 'Y-P02',
          head: 'Z-01',
          propulsion: 'W-P02',
        }),
      ],
      guardianMonsters: [makeWildMonster('m-hlp-1', 'M-T07', 'Y-P02')],
      lootCargo: [
        { id: 'loot-dgem2', kind: 'GEM', gemId: 'GEM-06', name: 'Darkness Gem', weight: 2 },
        { id: 'loot-bb3', kind: 'BULK_BONE', name: 'Bulk Dragon Bone', weight: 2, quantity: 4 },
      ],
      stolenCrownId: null,
      planarGateOpenTurns: 0,
      depletedThisWeek: false,
    },
    ...([
      {
        id: 'poi-egg-nest-env05',
        envId: 'ENV-05' as const,
        plane: 'Mortal' as const,
        realm: 'Mainland' as const,
        hexQ: 1,
        hexR: 0,
        rarity: 'Common' as const,
        monsterType: 'M-T03' as const,
      },
      {
        id: 'poi-egg-nest-env01',
        envId: 'ENV-01' as const,
        plane: 'Mortal' as const,
        realm: 'Mainland' as const,
        hexQ: -2,
        hexR: 0,
        rarity: 'Rare' as const,
        monsterType: 'M-T05' as const,
      },
      {
        id: 'poi-egg-nest-env02',
        envId: 'ENV-02' as const,
        plane: 'Mortal' as const,
        realm: 'North' as const,
        hexQ: 0,
        hexR: -5,
        rarity: 'Rare' as const,
        monsterType: 'M-B02' as const,
      },
      {
        id: 'poi-egg-nest-env03',
        envId: 'ENV-03' as const,
        plane: 'Mortal' as const,
        realm: 'East' as const,
        hexQ: 3,
        hexR: -1,
        rarity: 'Rare' as const,
        monsterType: 'M-T01' as const,
      },
      {
        id: 'poi-egg-nest-env04',
        envId: 'ENV-04' as const,
        plane: 'Mortal' as const,
        realm: 'South' as const,
        hexQ: -1,
        hexR: 3,
        rarity: 'Mythic' as const,
        monsterType: 'M-B03' as const,
      },
      {
        id: 'poi-egg-nest-env06',
        envId: 'ENV-06' as const,
        plane: 'Mortal' as const,
        realm: 'Mainland' as const,
        hexQ: 1,
        hexR: 2,
        rarity: 'Mythic' as const,
        monsterType: 'M-T08' as const,
      },
      {
        id: 'poi-egg-nest-envp01',
        envId: 'ENV-P01' as const,
        plane: 'Heaven' as const,
        realm: 'Heaven' as const,
        hexQ: 1,
        hexR: -1,
        rarity: 'Planar' as const,
        monsterType: 'M-T04' as const,
      },
      {
        id: 'poi-egg-nest-envp02',
        envId: 'ENV-P02' as const,
        plane: 'Hell' as const,
        realm: 'Hell' as const,
        hexQ: -1,
        hexR: 1,
        rarity: 'Planar' as const,
        monsterType: 'M-T07' as const,
      },
    ].map((spec, idx): MapPoi => {
      const bundle = createBiomeEggPoiConfig({
        environmentId: spec.envId,
        seed: seed + (idx + 1) * 197,
        rarityOverride: spec.rarity,
        idSuffix: spec.id,
      });
      return {
        id: spec.id,
        name: bundle.biomeSetup.lairTitle,
        archetypeId: 'POI-09',
        environmentId: spec.envId,
        plane: spec.plane,
        cardinalRealm: spec.realm,
        hexQ: spec.hexQ,
        hexR: spec.hexR,
        guardianDragons: [bundle.motherDragon],
        guardianMonsters: [
          makeWildMonster(
            `m-${spec.id}`,
            spec.monsterType,
            bundle.motherDragon.color
          ),
        ],
        lootCargo: [
          bundle.eggCargo,
          {
            id: `loot-scale-${spec.id}`,
            kind: 'INGREDIENT',
            ingId: 'ING-02',
            name: 'Dragon Scale',
            weight: 2,
          },
        ],
        stolenCrownId: null,
        planarGateOpenTurns: 0,
        depletedThisWeek: false,
        nestEgg: {
          egg: bundle.eggItem,
          rarity: bundle.rarity,
          escapeLengthPx: bundle.escapeLengthPx,
          lairTitle: bundle.biomeSetup.lairTitle,
        },
      };
    })),
  ];

  const factions: Record<FactionId, FactionState> = {
    PLAYER: {
      id: 'PLAYER',
      name: FACTION_TEMPLATES.PLAYER.name,
      color: FACTION_TEMPLATES.PLAYER.color,
      bannerHex: FACTION_TEMPLATES.PLAYER.bannerHex,
      homeEnvironment: FACTION_TEMPLATES.PLAYER.homeEnv,
      knight: {
        id: 'knight-player',
        name: FACTION_TEMPLATES.PLAYER.knightName,
        factionId: 'PLAYER',
        stationedSettlementId: 'set-player-roost',
        woundedTurns: 0,
        hasFlownThisTurn: false,
        loadout: makeDefaultLoadout({
          helmet: 'H-02',
          helmetMaterial: 'MAT-02',
          armour: 'A-02',
          armourMaterial: 'MAT-02',
          weapon: 'WP-01',
          weaponMaterial: 'MAT-02',
          leftHandForm: 'LH-01',
          leftHandElement: 'Fire',
          leftHandMaterial: 'MAT-02',
        }),
      },
      reputationWithPlayer: 100,
      graceTurnsRemaining: 3,
      eliminated: false,
    },
    'FAC-01': {
      id: 'FAC-01',
      name: FACTION_TEMPLATES['FAC-01'].name,
      color: FACTION_TEMPLATES['FAC-01'].color,
      bannerHex: FACTION_TEMPLATES['FAC-01'].bannerHex,
      homeEnvironment: FACTION_TEMPLATES['FAC-01'].homeEnv,
      knight: {
        id: 'knight-fac-01',
        name: FACTION_TEMPLATES['FAC-01'].knightName,
        factionId: 'FAC-01',
        stationedSettlementId: 'set-castle-heartland',
        woundedTurns: 0,
        hasFlownThisTurn: false,
        loadout: makeDefaultLoadout({
          helmet: 'H-REG-02',
          equippedCrownId: 'crown-heartland',
          armour: 'A-01',
          weapon: 'WP-01',
          leftHandForm: 'LH-01',
          leftHandElement: 'Holy',
        }),
      },
      reputationWithPlayer: 5,
      graceTurnsRemaining: 3,
      eliminated: false,
    },
    'FAC-02': {
      id: 'FAC-02',
      name: FACTION_TEMPLATES['FAC-02'].name,
      color: FACTION_TEMPLATES['FAC-02'].color,
      bannerHex: FACTION_TEMPLATES['FAC-02'].bannerHex,
      homeEnvironment: FACTION_TEMPLATES['FAC-02'].homeEnv,
      knight: {
        id: 'knight-fac-02',
        name: FACTION_TEMPLATES['FAC-02'].knightName,
        factionId: 'FAC-02',
        stationedSettlementId: 'set-lair-forge',
        woundedTurns: 0,
        hasFlownThisTurn: false,
        loadout: makeDefaultLoadout({
          helmet: 'H-04',
          armour: 'A-01',
          weapon: 'WP-03',
          leftHandForm: 'LH-03',
          leftHandElement: 'Fire',
        }),
      },
      reputationWithPlayer: -5,
      graceTurnsRemaining: 3,
      eliminated: false,
    },
    'FAC-03': {
      id: 'FAC-03',
      name: FACTION_TEMPLATES['FAC-03'].name,
      color: FACTION_TEMPLATES['FAC-03'].color,
      bannerHex: FACTION_TEMPLATES['FAC-03'].bannerHex,
      homeEnvironment: FACTION_TEMPLATES['FAC-03'].homeEnv,
      knight: {
        id: 'knight-fac-03',
        name: FACTION_TEMPLATES['FAC-03'].knightName,
        factionId: 'FAC-03',
        stationedSettlementId: 'set-castle-east',
        woundedTurns: 0,
        hasFlownThisTurn: false,
        loadout: makeDefaultLoadout(),
      },
      reputationWithPlayer: 10,
      graceTurnsRemaining: 3,
      eliminated: true,
    },
    'FAC-04': {
      id: 'FAC-04',
      name: FACTION_TEMPLATES['FAC-04'].name,
      color: FACTION_TEMPLATES['FAC-04'].color,
      bannerHex: FACTION_TEMPLATES['FAC-04'].bannerHex,
      homeEnvironment: FACTION_TEMPLATES['FAC-04'].homeEnv,
      knight: {
        id: 'knight-fac-04',
        name: FACTION_TEMPLATES['FAC-04'].knightName,
        factionId: 'FAC-04',
        stationedSettlementId: 'set-castle-north',
        woundedTurns: 0,
        hasFlownThisTurn: false,
        loadout: makeDefaultLoadout(),
      },
      reputationWithPlayer: 0,
      graceTurnsRemaining: 3,
      eliminated: true,
    },
    'FAC-05': {
      id: 'FAC-05',
      name: FACTION_TEMPLATES['FAC-05'].name,
      color: FACTION_TEMPLATES['FAC-05'].color,
      bannerHex: FACTION_TEMPLATES['FAC-05'].bannerHex,
      homeEnvironment: FACTION_TEMPLATES['FAC-05'].homeEnv,
      knight: {
        id: 'knight-fac-05',
        name: FACTION_TEMPLATES['FAC-05'].knightName,
        factionId: 'FAC-05',
        stationedSettlementId: 'set-castle-south',
        woundedTurns: 0,
        hasFlownThisTurn: false,
        loadout: makeDefaultLoadout(),
      },
      reputationWithPlayer: 0,
      graceTurnsRemaining: 3,
      eliminated: true,
    },
    'FAC-06': {
      id: 'FAC-06',
      name: FACTION_TEMPLATES['FAC-06'].name,
      color: FACTION_TEMPLATES['FAC-06'].color,
      bannerHex: FACTION_TEMPLATES['FAC-06'].bannerHex,
      homeEnvironment: FACTION_TEMPLATES['FAC-06'].homeEnv,
      knight: {
        id: 'knight-fac-06',
        name: FACTION_TEMPLATES['FAC-06'].knightName,
        factionId: 'FAC-06',
        stationedSettlementId: 'set-lair-crypt',
        woundedTurns: 0,
        hasFlownThisTurn: false,
        loadout: makeDefaultLoadout({
          helmet: 'H-03',
          armour: 'A-04',
          weapon: 'WP-04',
          weaponMaterial: 'MAT-04',
          leftHandForm: 'LH-03',
          leftHandElement: 'Dark',
        }),
      },
      reputationWithPlayer: -20,
      graceTurnsRemaining: 3,
      eliminated: false,
    },
    'FAC-07': {
      id: 'FAC-07',
      name: FACTION_TEMPLATES['FAC-07'].name,
      color: FACTION_TEMPLATES['FAC-07'].color,
      bannerHex: FACTION_TEMPLATES['FAC-07'].bannerHex,
      homeEnvironment: FACTION_TEMPLATES['FAC-07'].homeEnv,
      knight: {
        id: 'knight-fac-07',
        name: FACTION_TEMPLATES['FAC-07'].knightName,
        factionId: 'FAC-07',
        stationedSettlementId: 'set-castle-west',
        woundedTurns: 0,
        hasFlownThisTurn: false,
        loadout: makeDefaultLoadout(),
      },
      reputationWithPlayer: 0,
      graceTurnsRemaining: 3,
      eliminated: true,
    },
    NEUTRAL: {
      id: 'NEUTRAL',
      name: FACTION_TEMPLATES.NEUTRAL.name,
      color: FACTION_TEMPLATES.NEUTRAL.color,
      bannerHex: FACTION_TEMPLATES.NEUTRAL.bannerHex,
      homeEnvironment: FACTION_TEMPLATES.NEUTRAL.homeEnv,
      knight: {
        id: 'knight-neutral',
        name: 'Royal Castellan',
        factionId: 'NEUTRAL',
        stationedSettlementId: 'set-castle-east',
        woundedTurns: 0,
        hasFlownThisTurn: false,
        loadout: makeDefaultLoadout(),
      },
      reputationWithPlayer: 0,
      graceTurnsRemaining: 99,
      eliminated: false,
    },
  };

  return {
    seed,
    day: 1,
    week: 1,
    mapSize: 'Medium',
    activePlaneView: 'Mortal',
    selectedSettlementId: 'set-player-roost',
    selectedDragonId: 'drg-player-1',
    factions,
    settlements,
    pois,
    crowns,
    consecratedHeavenRoster: [],
    desecratedHellRoster: [],
    combatLog: [
      'Day 1 (Week 1): Campaign initialized. Select a dragon to inspect its Return Flight Sortie Radius (solid ring) and 2x Ferry Rebase Radius (dashed ring).',
    ],
    victoryState: null,
  };
}

/**
 * Advances the World State by 1 Turn (1 Day), executing:
 * - Egg incubation ticks & hatching
 * - Royal Child maturation (14 Days -> Prince/Princess)
 * - Breeding cooldown and wounded turns recovery
 * - Planar Gate countdowns
 * - Symmetrical Rival NPC Faction turns (P11)
 * - Weekly Refresh on Day % 7 === 0 (Two-Key Castle Taxes P3, Sheep breeding, Dragon Scale shedding, Royal Child birth rolls, Hoard Raids)
 */
export function advanceWorldTurn(state: WorldState): WorldState {
  const nextDay = state.day + 1;
  const isWeeklyRefresh = nextDay % 7 === 1;
  const nextWeek = Math.floor((nextDay - 1) / 7) + 1;
  const rng = createDeterministicRng(state.seed + nextDay * 7919);
  const logs: string[] = [];

  // 1. Update settlements (eggs, cooldowns, royal maturation, weekly refresh)
  let updatedCrowns = [...state.crowns];
  const updatedSettlements = state.settlements.map((settlement) => {
    const spec = LAIR_ARCHETYPE_CATALOG[settlement.archetypeId];
    let garrison = settlement.garrisonDragons.map((d) => ({
      ...d,
      hasFlownThisTurn: false,
      breedingCooldownDays: Math.max(0, d.breedingCooldownDays - 1),
    }));

    // Egg incubation progression (Section 9.3)
    const remainingEggs = [];
    for (const egg of settlement.hatcheryEggs) {
      const nextTurns = egg.turnsRemaining - 1;
      if (nextTurns <= 0 && garrison.length < spec.maxDragons) {
        const hatched = makeDragon({
          id: `drg-hatched-${nextDay}-${Math.floor(rng() * 10000)}`,
          name: egg.offspringTemplate.name,
          factionId: settlement.ownerFactionId,
          level: 1,
          body: egg.offspringTemplate.body,
          color: egg.offspringTemplate.color,
          secondaryColor: egg.offspringTemplate.secondaryColor,
          head: egg.offspringTemplate.head,
          propulsion: egg.offspringTemplate.propulsion,
          dormantColor: egg.offspringTemplate.dormantColor,
          dormantPropulsion: egg.offspringTemplate.dormantPropulsion,
        });
        garrison.push(hatched);
        logs.push(`Day ${nextDay}: Egg hatched in ${settlement.name} -> Level 1 ${hatched.name}!`);
      } else {
        remainingEggs.push({ ...egg, turnsRemaining: Math.max(1, nextTurns) });
      }
    }

    // Royal Court maturation & wounded recovery
    let court = settlement.royalCourt.map((r) => {
      const nextWounded = Math.max(0, r.woundedTurns - 1);
      if (r.rank === 'BIO-02') {
        const nextMat = r.maturationDaysRemaining - 1;
        if (nextMat <= 0) {
          logs.push(`Day ${nextDay}: ${r.name} matured into an adult ${r.gender === 'M' ? 'Prince' : 'Princess'} in ${settlement.name}!`);
          return { ...r, rank: 'BIO-03' as const, maturationDaysRemaining: 0, woundedTurns: nextWounded };
        }
        return { ...r, maturationDaysRemaining: nextMat, woundedTurns: nextWounded };
      }
      return { ...r, woundedTurns: nextWounded };
    });

    let sheepCount = settlement.sheepCount;
    const treasury = {
      ...settlement.treasury,
      gems: { ...settlement.treasury.gems },
      ingredients: { ...settlement.treasury.ingredients },
    };

    if (isWeeklyRefresh) {
      // Weekly Sheep breeding (+1 Sheep and +1 Wool/Hide per pair up to cap)
      const pairs = Math.floor(sheepCount / 2);
      if (pairs > 0 && spec.maxSheep > 0) {
        sheepCount = Math.min(spec.maxSheep, sheepCount + pairs);
        treasury.ingredients['ING-04'] += pairs;
      }

      // Weekly Dragon Scale shedding in occupied Lairs/Castles
      if (garrison.length > 0) {
        const scalesShed = settlement.archetypeId === 'LAIR-04' ? 2 : 1;
        treasury.ingredients['ING-02'] += scalesShed;
      }

      // Weekly Two-Key Castle Tax (P3 Invariant)
      const tax = calculateCastleWeeklyTax(settlement, updatedCrowns);
      if (tax > 0) {
        treasury.silverCoins += tax;
        logs.push(`Week ${nextWeek} Tax: ${settlement.name} collected +${tax} Silver Coins (Two-Key Crown + Castle verified).`);
      }

      // Weekly Royal Child Birth Roll (Section 8.1: 25% Castle / 15% Lair for wedded pair)
      const parentA = court.find((r) => r.spouseId && court.some((s) => s.id === r.spouseId));
      const parentB = parentA ? court.find((s) => s.id === parentA.spouseId) : undefined;
      const birthChance = spec.isCastle ? 0.25 : 0.15;
      if (parentA && parentB && court.length < spec.maxRoyals && rng() < birthChance) {
        const child = spliceRoyalOffspring(
          parentA,
          parentB,
          settlement.ownerFactionId,
          nextDay,
          rng
        );
        court.push(child);
        logs.push(
          `Week ${nextWeek} Dynasty: ${child.name} (${child.nativeElement}${
            child.secondaryElement ? `/${child.secondaryElement}` : ''
          } bloodline) was born to ${parentA.name} & ${parentB.name} in ${settlement.name}!`
        );
      }
    }

    return {
      ...settlement,
      garrisonDragons: garrison,
      hatcheryEggs: remainingEggs,
      royalCourt: court,
      sheepCount,
      treasury,
      forgedToday: false,
    };
  });

  // 2. Update POIs (Planar Gate countdowns & Weekly replenishment)
  const updatedPois = state.pois.map((poi) => {
    if (isWeeklyRefresh && poi.archetypeId === 'POI-09') {
      const freshBundle = createBiomeEggPoiConfig({
        environmentId: poi.environmentId,
        seed: state.seed + nextWeek * 313 + poi.hexQ * 19 + poi.hexR * 37,
        idSuffix: `${poi.id}-w${nextWeek}`,
      });
      return {
        ...poi,
        guardianDragons: [freshBundle.motherDragon],
        lootCargo: [
          freshBundle.eggCargo,
          {
            id: `loot-scale-${poi.id}-w${nextWeek}`,
            kind: 'INGREDIENT' as const,
            ingId: 'ING-02' as const,
            name: 'Dragon Scale',
            weight: 2,
          },
        ],
        planarGateOpenTurns: Math.max(0, poi.planarGateOpenTurns - 1),
        depletedThisWeek: false,
        nestEgg: {
          egg: freshBundle.eggItem,
          rarity: freshBundle.rarity,
          escapeLengthPx: freshBundle.escapeLengthPx,
          lairTitle: freshBundle.biomeSetup.lairTitle,
        },
      };
    }
    return {
      ...poi,
      planarGateOpenTurns: Math.max(0, poi.planarGateOpenTurns - 1),
      depletedThisWeek: isWeeklyRefresh ? false : poi.depletedThisWeek,
    };
  });

  // 3. Update Factions & Symmetrical Rival AI Turn (P11)
  const resetFactions: Record<FactionId, FactionState> = { ...state.factions };
  for (const facId of Object.keys(resetFactions) as FactionId[]) {
    const fac = resetFactions[facId];
    if (fac.eliminated || facId === 'NEUTRAL') continue;

    const nextWounded = Math.max(0, fac.knight.woundedTurns - 1);
    resetFactions[facId] = {
      ...fac,
      knight: {
        ...fac.knight,
        woundedTurns: nextWounded,
        hasFlownThisTurn: false,
      },
    };
  }

  const npcTurnResult = runSymmetricalNpcTurns({
    day: nextDay,
    seed: state.seed,
    campaignMode: state.campaignMode ?? 'CLASSIC',
    activeNpcFactionIds: state.activeNpcFactionIds,
    settlements: updatedSettlements,
    pois: updatedPois,
    crowns: updatedCrowns,
    factions: resetFactions,
    rng,
  });

  const combinedLogs = [...npcTurnResult.logs, ...logs];
  if (combinedLogs.length === 0) {
    combinedLogs.push(
      `Day ${nextDay} (Week ${nextWeek}): Dawn breaks across the realms. All rested mounts ready for sortie.`
    );
  }

  return {
    ...state,
    day: nextDay,
    week: nextWeek,
    settlements: npcTurnResult.settlements,
    pois: npcTurnResult.pois,
    crowns: npcTurnResult.crowns,
    factions: npcTurnResult.factions,
    lastNpcActions: npcTurnResult.actions,
    victoryState: state.victoryState ?? npcTurnResult.victoryState,
    combatLog: [...combinedLogs, ...state.combatLog].slice(0, 40),
  };
}
