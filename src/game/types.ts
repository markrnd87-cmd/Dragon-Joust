/**
 * Dragon Joust — v3.1 Complete & Locked Specification
 * Stage 2: Formalize & Constrain (LexLean / uor-framework Type Definitions & Catalogs)
 */

export type PlaneId = 'Mortal' | 'Heaven' | 'Hell';

export type CardinalRealm = 'Mainland' | 'East' | 'South' | 'West' | 'North' | 'Sea' | 'Heaven' | 'Hell';

export type BodySlotId =
  | 'X-C01' // Drake
  | 'X-C02' // Dragon
  | 'X-C03' // Wyvern
  | 'X-C04' // Rampant
  | 'X-N01' // East (Asian Lung)
  | 'X-N02' // South (Sea Dragon)
  | 'X-N03' // West (Feathered Serpent)
  | 'X-N04'; // North (Thick Linnorm)

export type ColorSlotId =
  | 'Y-C01' // Crimson (Fire)
  | 'Y-C02' // Cobalt (Frost)
  | 'Y-C03' // Gold (Lightning)
  | 'Y-C04' // Emerald (Venom)
  | 'Y-R01' // Holy
  | 'Y-R02' // Dark
  | 'Y-R03' // Arcane
  | 'Y-R04' // Ghost
  | 'Y-M01' // Skeleton
  | 'Y-M02' // Star Void
  | 'Y-M03' // Metal
  | 'Y-M04' // Tiger Stripe
  | 'Y-P01' // Angel
  | 'Y-P02'; // Demon

export type HeadSlotId =
  | 'Z-01' // Horned (Cone)
  | 'Z-02' // Frilled (Beam)
  | 'Z-03' // Heavy Maw (Mortar Orb)
  | 'Z-04'; // Armored Crest (Lingering Cloud)

export type PropulsionSlotId =
  | 'W-W01' // Bat
  | 'W-W02' // Feather
  | 'W-W03' // Spiked
  | 'W-W04' // Blade
  | 'W-A01' // Cloud Mist (East)
  | 'W-A02' // Sea Water (South)
  | 'W-A03' // Wind Plume (West)
  | 'W-A04' // Rime / Ash (North)
  | 'W-P01' // Angelic Override
  | 'W-P02'; // Demonic Override

export type MonsterTypeId =
  | 'M-T01' // Pterodactyl
  | 'M-T02' // Knight (Buzzard / Gryphon Rider)
  | 'M-T03' // Giant Eagle
  | 'M-T04' // Angel (Seraph / Winged Warrior)
  | 'M-T05' // Gargoyle
  | 'M-T06' // Imp / Gremlin
  | 'M-T07' // Gryphon / Manticore
  | 'M-T08' // Wraith / Banshee
  | 'M-B01' // Magma Phoenix
  | 'M-B02' // Frost Roc
  | 'M-B03' // Thunderbird
  | 'M-B04' // Mire Chimera
  | 'M-B05' // Royal Pegasus
  | 'M-B06' // Dread Bat-Lord
  | 'M-B07' // Ophanim (Wheel Seraph)
  | 'M-B08'; // Pit Fiend

export type HelmetSlotId =
  | 'H-01' // Greathelm
  | 'H-02' // Plumed Sallet
  | 'H-03' // Visored Hood
  | 'H-04' // War-Crest Helm
  | 'H-REG-01' // Tiara
  | 'H-REG-02' // Castle Crown
  | 'H-REG-03'; // Planar Artifact Crown

export type ArmourSlotId =
  | 'A-01' // Full Plate
  | 'A-02' // Scale Mail
  | 'A-03' // Flight Harness
  | 'A-04'; // Runic Mantle

export type WeaponSlotId =
  | 'WP-01' // Sky-Lance
  | 'WP-02' // Warbow
  | 'WP-03' // Warhammer / Flail
  | 'WP-04'; // Sword

export type LeftHandFormId =
  | 'LH-01' // Shield
  | 'LH-02' // Orb
  | 'LH-03' // Staff
  | 'LH-04'; // Javelin

export type GemElement =
  | 'Fire'
  | 'Frost'
  | 'Lightning'
  | 'Venom'
  | 'Holy'
  | 'Dark'
  | 'Arcane'
  | 'Ghost';

export type GemSlotId =
  | 'GEM-01' // Fire Gem
  | 'GEM-02' // Frost Gem
  | 'GEM-03' // Lightning Gem
  | 'GEM-04' // Venom Gem
  | 'GEM-05' // Holy Gem
  | 'GEM-06' // Darkness Gem
  | 'GEM-07' // Arcane Gem
  | 'GEM-08'; // Ghost Gem

export type MaterialSlotId =
  | 'MAT-01' // Bronze
  | 'MAT-02' // Silver
  | 'MAT-03' // Gold
  | 'MAT-04'; // Dragon Bone

export type MetalResourceId =
  | 'MET-01' // Bronze Coins
  | 'MET-02' // Silver Coins
  | 'MET-03' // Gold Coins
  | 'MET-04' // Bronze Ingot
  | 'MET-05' // Silver Ingot
  | 'MET-06'; // Gold Ingot

export type IngredientSlotId =
  | 'ING-01' // Heartwood
  | 'ING-02' // Dragon Scale
  | 'ING-03' // Quicksilver
  | 'ING-04'; // Wool / Hide

export type EnvironmentId =
  | 'ENV-01' // Volcanic Caldera
  | 'ENV-02' // Alpine Glacier
  | 'ENV-03' // Storm Peaks
  | 'ENV-04' // Acid Canopy & Marsh
  | 'ENV-05' // Pastoral Heartland
  | 'ENV-06' // Dragon Graveyard
  | 'ENV-P01' // Celestial Spire (Heaven)
  | 'ENV-P02'; // Brimstone Abyss (Hell)

export type LairArchetypeId =
  | 'LAIR-01' // Highland Roost
  | 'LAIR-02' // Forge Cavern
  | 'LAIR-03' // Crypt Hollow
  | 'LAIR-04' // Coastal Aerie
  | 'LAIR-05' // Mortal Royal Castle
  | 'LAIR-06' // Noble Breeding Lair
  | 'LAIR-07' // Noble Realm Castle
  | 'LAIR-M01' // Mid-Sea Island Mini-Lair
  | 'LAIR-P01' // Kingdom of Heaven
  | 'LAIR-P02'; // Kingdom of Hell

export type PoiArchetypeId =
  | 'POI-01' // Pastoral Village
  | 'POI-02' // Elemental Vein / Mine
  | 'POI-03' // Wild Dragon Roost
  | 'POI-04' // Holy Shrine / Cathedral
  | 'POI-05' // Unholy Altar / Rift
  | 'POI-06' // Dragon Graveyard
  | 'POI-07' // Mid-Sea Island Mini-Lair
  | 'POI-08' // Planar Vault / Sanctum
  | 'POI-09'; // Egg-Stealing Dragon Nest / Brood-Lair

export type EggRarityTier = 'Common' | 'Rare' | 'Mythic' | 'Planar';

export type FactionId =
  | 'PLAYER'
  | 'FAC-01' // Sun-Crown Order
  | 'FAC-02' // Ember-Forge Barony
  | 'FAC-03' // Gale-Talon Freeholders
  | 'FAC-04' // Frost-Fang Jarldom
  | 'FAC-05' // Blight-Canopy Syndicate
  | 'FAC-06' // Bone-Throne Covenant
  | 'FAC-07' // Errant Banner
  | 'NEUTRAL';

export interface DragonEntity {
  id: string;
  name: string;
  factionId: FactionId;
  level: number; // 1 to 10
  xp: number;
  hp: number;
  maxHp: number;
  body: BodySlotId;
  color: ColorSlotId;
  secondaryColor?: ColorSlotId; // For Y-M04 Tiger Stripe dual-color hybrid
  head: HeadSlotId;
  propulsion: PropulsionSlotId;
  dormantColor: ColorSlotId;
  dormantPropulsion: PropulsionSlotId;
  stomachCargo: CargoItem[];
  bondedRoyalId: string | null;
  breedingCooldownDays: number;
  catalystGemDigested: GemSlotId | null;
  catalystIngotDigested: boolean;
  hasFlownThisTurn: boolean;
  specialTitle?: 'Dragon God' | 'Draco Diablo';
  intactBoneDropped?: boolean; // P1 invariant tracking
}

export interface IntactRemains {
  id: string;
  originalDragonId: string;
  dragonName: string;
  level: number;
  weight: number; // 4 + 2 * level
  body: BodySlotId;
  color: ColorSlotId;
  head: HeadSlotId;
  propulsion: PropulsionSlotId;
}

export interface MonsterEntity {
  id: string;
  typeId: MonsterTypeId;
  name: string;
  primaryColor: ColorSlotId;
  bannerFactionId: FactionId; // 'NEUTRAL' (slate grey) when wild; flips on regurgitation (P13)
  assignedWaveSlot: 1 | 2 | 3 | 4;
  weight: number;
  hp: number;
  maxHp: number;
  isBoss: boolean;
}

export interface RiderLoadout {
  helmet: HelmetSlotId;
  helmetMaterial: MaterialSlotId;
  equippedCrownId: string | null; // Physical unique Crown ID if wearing H-REG-02 or H-REG-03
  armour: ArmourSlotId;
  armourMaterial: MaterialSlotId;
  weapon: WeaponSlotId;
  weaponMaterial: MaterialSlotId;
  leftHandForm: LeftHandFormId;
  leftHandElement: GemElement;
  leftHandMaterial: MaterialSlotId;
}

export type RoyalRank = 'BIO-02' | 'BIO-03' | 'BIO-04'; // Child, Prince/Princess, King/Queen

export interface RoyalPerson {
  id: string;
  name: string;
  gender: 'M' | 'F';
  rank: RoyalRank;
  originFactionId: FactionId;
  currentFactionId: FactionId;
  isForceWed: boolean; // P9: reverts cleanly to originFactionId upon recapture
  isHostage: boolean;
  maturationDaysRemaining: number; // 14 days for BIO-02 -> BIO-03
  spouseId: string | null;
  bondedDragonId: string | null; // P9: 1:1 bond
  isGovernor: boolean;
  woundedTurns: number; // 0 if healthy, 1-3 if wounded
  hasTiara: boolean;
  loadout: RiderLoadout;
  /** 8×Element Royal Matrix fields */
  race?: number; // FantasyRace (0..7: Human, Elf, Dwarf, Orc, Dogman, Minotaur, Birdman, Pterodactyl Man)
  nativeElement?: GemElement; // Primary Elemental Bloodline
  secondaryElement?: GemElement; // Secondary Elemental Bloodline acquired via Marriage, Breeding, or Royal Duels
  attunedElementsMask?: number; // Bitmask of ElementType flags the rider's Racial Sand Aura manipulates
}

export interface CrownArtifact {
  id: string;
  name: string;
  linkedCastleId: string;
  isPlanar: boolean;
  isCardinalNoble: boolean;
  cardinalRealm?: CardinalRealm;
  // P2 Invariant: Exactly 1 location at all times
  location:
    | { type: 'WORN'; holderType: 'KNIGHT' | 'ROYAL'; holderId: string; factionId: FactionId; settlementId: string }
    | { type: 'VAULT'; settlementId: string; factionId: FactionId }
    | { type: 'ARENA_FLOOR'; hexQ: number; hexR: number }
    | { type: 'WILD_POI'; poiId: string; hexQ: number; hexR: number };
}

export type CargoItem =
  | { id: string; kind: 'METAL'; metalId: MetalResourceId; name: string; weight: number; quantity: number }
  | { id: string; kind: 'GEM'; gemId: GemSlotId; name: string; weight: number }
  | { id: string; kind: 'INGREDIENT'; ingId: IngredientSlotId; name: string; weight: number }
  | { id: string; kind: 'SHEEP'; name: string; weight: 3 }
  | { id: string; kind: 'ROAST_LAMB'; name: string; weight: 2 }
  | { id: string; kind: 'BULK_BONE'; name: string; weight: 2; quantity: number }
  | { id: string; kind: 'INTACT_BONE'; remains: IntactRemains; name: string; weight: number }
  | { id: string; kind: 'ROYAL'; royal: RoyalPerson; name: string; weight: number }
  | { id: string; kind: 'MONSTER'; monster: MonsterEntity; name: string; weight: number }
  | { id: string; kind: 'CROWN'; crownId: string; name: string; weight: 1 }
  | {
      id: string;
      kind: 'DRAGON_EGG';
      egg: EggItem;
      rarity: EggRarityTier;
      environmentId: EnvironmentId;
      escapeLengthPx: number;
      name: string;
      weight: number;
    };

export interface EggItem {
  id: string;
  sireName: string;
  damName: string;
  turnsRemaining: number; // Base 4 turns, min 1
  offspringTemplate: Omit<DragonEntity, 'id' | 'hp' | 'maxHp' | 'level' | 'xp' | 'stomachCargo' | 'bondedRoyalId' | 'breedingCooldownDays' | 'catalystGemDigested' | 'catalystIngotDigested' | 'hasFlownThisTurn'>;
}

export interface SettlementTreasury {
  bronzeCoins: number;
  silverCoins: number;
  goldCoins: number;
  bronzeIngots: number;
  silverIngots: number;
  goldIngots: number;
  bulkDragonBone: number;
  gems: Record<GemSlotId, number>;
  ingredients: Record<IngredientSlotId, number>;
}

export interface LairOrCastle {
  id: string;
  name: string;
  archetypeId: LairArchetypeId;
  environmentId: EnvironmentId;
  plane: PlaneId;
  cardinalRealm: CardinalRealm;
  hexQ: number;
  hexR: number;
  ownerFactionId: FactionId;
  linkedCrownId: string | null;
  garrisonDragons: DragonEntity[]; // Max 4 (2 for LAIR-M01)
  monsterDefenders: MonsterEntity[]; // Max 4 in Lair, 6 in Castle, 2 in Mini-Lair
  hatcheryEggs: EggItem[]; // Max 2-3 in Lair, 0 in Castle/Mini-Lair (P5)
  hatcheryUpgraded: boolean;
  sheepCount: number; // Max 6 in Lair, 8 in Castle, 0 in Mini-Lair
  hostages: RoyalPerson[]; // Max 2 in Lair, 6 in Castle, 0 in Mini-Lair
  royalCourt: RoyalPerson[]; // Max 4 in Lair, 6 in Castle, 0 in Mini-Lair
  cryptRemains: IntactRemains[]; // Max 4 (8 in LAIR-03), 6 in Castle, 0 in Mini-Lair
  treasury: SettlementTreasury;
  forgedToday: boolean;
}

export interface MapPoi {
  id: string;
  name: string;
  archetypeId: PoiArchetypeId;
  environmentId: EnvironmentId;
  plane: PlaneId;
  cardinalRealm: CardinalRealm;
  hexQ: number;
  hexR: number;
  guardianDragons: DragonEntity[];
  guardianMonsters: MonsterEntity[];
  lootCargo: CargoItem[];
  stolenCrownId: string | null; // Global Crown-Recovery flag
  planarGateOpenTurns: number; // 4 turns when ritual performed at Holy/Unholy POI
  depletedThisWeek: boolean;
  nestEgg?: {
    egg: EggItem;
    rarity: EggRarityTier;
    escapeLengthPx: number;
    lairTitle: string;
  };
}

export interface DragonKnightLeader {
  id: string;
  name: string;
  factionId: FactionId;
  stationedSettlementId: string;
  woundedTurns: number; // 0-3
  hasFlownThisTurn: boolean;
  loadout: RiderLoadout;
  race?: number;
  nativeElement?: GemElement;
  secondaryElement?: GemElement;
  attunedElementsMask?: number;
}

export interface FactionState {
  id: FactionId;
  name: string;
  color: string;
  bannerHex: string;
  homeEnvironment: EnvironmentId;
  knight: DragonKnightLeader;
  reputationWithPlayer: number; // -100 to +100
  graceTurnsRemaining: number; // 3 turns if 0 settlements held
  eliminated: boolean;
}

export type CampaignMode = 'CLASSIC' | 'VS_CAMPAIGN';

export interface ProceduralHexTile {
  q: number;
  r: number;
  realm: CardinalRealm;
  environmentId: EnvironmentId;
  isSeaChannel: boolean;
  /** 0 = Player mainland, 1..N = NPC mainlands, undefined = Sea or Cardinal Realm */
  mainlandIndex?: number;
}

export interface ProceduralWorldMapData {
  radius: number;
  /** Keyed by `${q},${r}` for O(1) lookup on the Mortal plane */
  tiles: Record<string, ProceduralHexTile>;
  /** Axial coordinates of each player/NPC starting lair for distance verification & camera focus */
  startingPositions: Partial<Record<FactionId, { q: number; r: number; settlementId: string }>>;
  /** Minimum pairwise hex distance across all player & NPC starting lairs (guaranteed >= 10) */
  minStartSeparation: number;
}

export interface NpcTurnAction {
  id: string;
  day: number;
  factionId: FactionId;
  knightName: string;
  kind:
    | 'RAID_POI'
    | 'CAPTURE_LAIR'
    | 'SIEGE_SETTLEMENT'
    | 'FERRY_REBASE'
    | 'BREED_EGG'
    | 'BOND_ROYAL'
    | 'FORGE_GEAR'
    | 'FEED_HEAL';
  fromQ: number;
  fromR: number;
  toQ: number;
  toR: number;
  dragonName: string;
  dragon?: DragonEntity;
  loadout?: RiderLoadout | null;
  targetName?: string;
  summary: string;
  victory?: boolean;
}

export interface WorldState {
  seed: number;
  campaignMode?: CampaignMode;
  activeNpcFactionIds?: FactionId[];
  proceduralMap?: ProceduralWorldMapData;
  lastNpcActions?: NpcTurnAction[];
  day: number; // 1 Turn = 1 Day; day % 7 === 0 is Weekly Refresh
  week: number;
  mapSize: 'Small' | 'Medium' | 'Large';
  activePlaneView: PlaneId;
  selectedSettlementId: string;
  selectedDragonId: string | null;
  factions: Record<FactionId, FactionState>;
  settlements: LairOrCastle[];
  pois: MapPoi[];
  crowns: CrownArtifact[];
  consecratedHeavenRoster: DragonEntity[]; // All consecrated Angel dragons, sorted for Top-4 (P10)
  desecratedHellRoster: DragonEntity[]; // All desecrated Demon dragons, sorted for Top-4 (P10)
  combatLog: string[];
  victoryState: { won: boolean; lost: boolean; reason: string } | null;
}

export interface PhysicsTuningConfig {
  gravity: number;
  flapImpulse: number;
  glideDrag: number;
  diveStoopMultiplier: number;
  nobleLoopSpeed: number;
  nobleTurnRate: number;
  heightAdvantageWeight: number;
}
