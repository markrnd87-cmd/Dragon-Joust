import React, { useEffect, useRef, useState } from 'react';
import {
  clearFrame,
  composite,
  createFrame,
  createFx,
  hex,
  PixelFxInstance,
} from 'pixelfx';
import {
  ARMOUR_CATALOG,
  BODY_CATALOG,
  COLOR_CATALOG,
  ENVIRONMENT_CATALOG,
  GEM_CATALOG,
  HEAD_CATALOG,
  LEFT_HAND_CATALOG,
  MATERIAL_CATALOG,
  MONSTER_CATALOG,
  PROPULSION_CATALOG,
  WEAPON_CATALOG,
} from '../game/catalogs';
import {
  DRAGON_COLOR_PIXELFX,
  ENVIRONMENT_PIXELFX,
  getDragonBreathPixelFxId,
  getPixelFxModule,
  LEFT_HAND_PIXELFX,
  NOBLE_AURA_PIXELFX,
  WEAPON_PIXELFX,
} from '../game/pixelfxMaps';
import {
  ActiveReactionBurst,
  BREATH_HITBOX_SPEC,
  calculateElementalCombatDamage,
  CombatStatusKind,
  computeMortarLaunchVelocity,
  drawActiveReactionBursts,
  evaluateBreathWeaponHitbox,
  evaluateReactionBurstHit,
  evaluateRelicAbilityHitbox,
  getGemElementPalette,
  REACTION_PIXELFX_CONFIGS,
  ReactionBurstCoalescer,
  RELIC_HITBOX_SPEC,
  wrapDeltaX,
} from '../game/customJoustPixelFx';
import { computeDragonMouthPose } from '../game/dragonRig';
import {
  applyDragonKickToPickup,
  applyExplosionImpulseToPickup,
  findBestInstantPickupTarget,
  isMetalCargo,
  PhysicalPickupBody,
  roastSheepItem,
  stampResourcePickupSprite,
  stepPhysicalPickupBody,
  stepRoyalBehavior,
  stepSheepBehavior,
  triggerRoyalMagicShield,
} from '../game/resourceSprites';
import {
  BowState,
  createBowState,
  resetBowState,
  stampBowArrowsToSandMatrix,
  stepBow,
} from '../game/bow';
import {
  createWarhammerState,
  resetWarhammerState,
  stampWarhammerToSandMatrix,
  stepWarhammer,
  WarhammerState,
} from '../game/warhammer';
import {
  advanceSerpentineHistory,
  createSerpentineHistory,
  drawModularDragonAndRider,
  drawModularMonster,
  evaluateRampantClawAttack,
  evaluateWyvernStingerAttack,
  SerpentinePathHistory,
  shiftSerpentineHistory,
  soundEngine,
} from '../game/renderSprites';
import {
  calculateClashScore,
  calculateDragonMass,
  calculateDragonScale,
  calculateLoadRatio,
  calculateStomachCapacity,
  calculateStomachCargoWeight,
  GauntletWaveDescriptor,
  resolveDragonPermadeathBoneDrop,
} from '../game/rules';
import {
  CargoItem,
  ColorSlotId,
  DragonEntity,
  EggRarityTier,
  EnvironmentId,
  GemElement,
  HeadSlotId,
  IntactRemains,
  LeftHandFormId,
  MaterialSlotId,
  MonsterEntity,
  PhysicsTuningConfig,
  RiderLoadout,
} from '../game/types';

type CombatElement = GemElement | 'Bone' | 'Void' | 'Metal' | 'Hybrid';
import {
  CELL_OWNER_ENEMY,
  CELL_OWNER_NEUTRAL,
  CELL_OWNER_PLAYER,
  CellMat,
  dragonColorToCellMat,
  elementToCellMat,
  getBiomeArenaLedges,
  materialSlotToGearCellMat,
  WorkbookSandMatrix,
} from '../simulation/WorkbookSandMatrix';
import {
  generateInfiniteArenaStage,
  generateRandomDragonAndRider,
} from '../game/infiniteDragons';
import {
  BiomeEggLairSetup,
  createEggEscapeState,
  EGG_RARITY_ESCAPE_CONFIG,
  EggEscapeState,
  EggEscapeStepResult,
  stepEggEscapeScroll,
  triggerEggSnatchEscape,
} from '../game/eggStealing';

export interface ArenaSessionConfig {
  title: string;
  environmentId: EnvironmentId;
  hexQ: number;
  hexR: number;
  playerDragon: DragonEntity;
  playerRiderName: string;
  playerLoadout: RiderLoadout | null;
  waves: GauntletWaveDescriptor[];
  initialPickups: CargoItem[];
  floatingCrownId: string | null;
  floatingCrownName: string | null;
  infiniteMode?: boolean;
  initialStageNumber?: number;
  eggStealConfig?: {
    biomeSetup: BiomeEggLairSetup;
    eggCargo: Extract<CargoItem, { kind: 'DRAGON_EGG' }>;
    rarity: EggRarityTier;
    escapeLengthPx: number;
  };
}

export interface ArenaOutcome {
  status: 'VICTORY' | 'RETREATED' | 'DEFEATED';
  survivingHp: number;
  xpEarned: number;
  swallowedCargo: CargoItem[];
  claimedCrownId: string | null;
  unclaimedCrownOnFloorId: string | null;
  droppedPlayerCrownId: string | null;
  playerDragonRemains: IntactRemains | null;
  enemyRemainsDropped: IntactRemains[];
  infiniteStats?: {
    stageNumber: number;
    dragonsSlain: number;
    mountsUsed: number;
  };
}

interface JoustArenaProps {
  session: ArenaSessionConfig;
  physicsTuning: PhysicsTuningConfig;
  isPaused: boolean;
  onTogglePause: () => void;
  onComplete: (outcome: ArenaOutcome) => void;
}

interface ArenaPickupActor extends PhysicalPickupBody {
  isFloatingCrown: boolean;
  crownId?: string;
}

function createArenaPickupActor(opts: {
  id: string;
  x: number;
  y: number;
  item: CargoItem;
  vx?: number;
  vy?: number;
  isFloatingCrown?: boolean;
  crownId?: string;
  facing?: 1 | -1;
  armedNova?: boolean;
  novaOwnerPlayer?: boolean;
  novaFuse?: number;
}): ArenaPickupActor {
  const isCrown = opts.isFloatingCrown ?? opts.item.kind === 'CROWN';
  return {
    id: opts.id,
    x: opts.x,
    y: opts.y,
    vx: opts.vx ?? 0,
    vy: opts.vy ?? 0,
    item: opts.item,
    isFloatingCrown: isCrown,
    floatingCrown: isCrown,
    crownId:
      opts.crownId ?? (opts.item.kind === 'CROWN' ? opts.item.crownId : undefined),
    facing: opts.facing ?? (Math.random() < 0.5 ? 1 : -1),
    wanderTimer: 0.8 + Math.random() * 1.8,
    hopTimer: 0.7 + Math.random() * 1.6,
    hopPhase: Math.random() * Math.PI * 2,
    kickCooldown: 0,
    spinPhase: 0,
    armedNova: opts.armedNova,
    novaOwnerPlayer: opts.novaOwnerPlayer,
    novaFuse: opts.novaFuse,
  };
}

interface ArenaCombatZone {
  id: string;
  kind: 'BREATH' | 'RELIC';
  fromPlayer: boolean;
  headSlot?: HeadSlotId;
  colorSlot?: ColorSlotId;
  secondaryColorSlot?: ColorSlotId;
  relicForm?: LeftHandFormId;
  element: CombatElement;
  colorHex: string;
  originX: number;
  originY: number;
  aimAngle: number;
  facing: 1 | -1;
  elapsed: number;
  duration: number;
  tickTimer: number;
  tickInterval: number;
  followOwnerMouth?: boolean;
  beamEffectiveLengthArena?: number;
  mortarX?: number;
  mortarY?: number;
  mortarVx?: number;
  mortarVy?: number;
  mortarDetonated?: boolean;
  pillarTopY?: number;
  pillarBottomY?: number;
  javelinX?: number;
  javelinY?: number;
  javelinVx?: number;
}

interface ArenaDamagePopup {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  ttl: number;
  maxTtl: number;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

export const JoustArena: React.FC<JoustArenaProps> = ({
  session,
  physicsTuning,
  isPaused,
  onTogglePause,
  onComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sandMatrixRef = useRef<WorkbookSandMatrix>(new WorkbookSandMatrix(300, 170, 1337));

  // HUD throttled display state
  const [hudState, setHudState] = useState({
    hp: session.playerDragon.hp,
    maxHp: session.playerDragon.maxHp,
    poise: 100,
    maxPoise: 100,
    focus: 35,
    cargoWeight: calculateStomachCargoWeight(session.playerDragon.stomachCargo),
    stomachCap: calculateStomachCapacity(session.playerDragon),
    waveIdx: 1,
    totalWaves: Math.max(1, session.waves.length),
    enemyName: session.waves[0]?.dragon.name ?? 'Arena Guardians',
    enemyHp: session.waves[0]?.dragon.hp ?? 100,
    enemyMaxHp: session.waves[0]?.dragon.maxHp ?? 100,
    gulpProgress: 0,
    statusBanner: '',
    betweenWavesPrompt: false,
    activeSandCells: 0,
    riderName: session.playerRiderName,
    dragonName: session.playerDragon.name,
    dragonLevel: session.playerDragon.level,
    dragonColorName: COLOR_CATALOG[session.playerDragon.color].name,
    dragonBodyName: BODY_CATALOG[session.playerDragon.body].name,
    weaponId: session.playerLoadout?.weapon ?? 'WP-01',
    arenaTitle: session.title,
    environmentName: ENVIRONMENT_CATALOG[session.environmentId].name,
    infiniteMode: Boolean(session.infiniteMode),
    infiniteStage: session.initialStageNumber ?? 1,
    dragonsSlain: 0,
    mountsUsed: 1,
    startCountdownSec: 3.0,
    victoryCountdownSec: 0,
    eggStealMode: Boolean(session.eggStealConfig),
    eggPhase: (session.eggStealConfig ? 'NEST' : 'NONE') as
      | 'NONE'
      | 'NEST'
      | 'ESCAPING'
      | 'ESCAPED',
    eggRarity: (session.eggStealConfig?.rarity ?? 'Common') as EggRarityTier,
    eggName: session.eggStealConfig?.eggCargo.name ?? '',
    eggLairTitle: session.eggStealConfig?.biomeSetup.lairTitle ?? '',
    eggProgressRatio: 0,
    eggRemainingMeters: session.eggStealConfig
      ? Math.ceil(session.eggStealConfig.escapeLengthPx / 10)
      : 0,
    eggTotalMeters: session.eggStealConfig
      ? Math.ceil(session.eggStealConfig.escapeLengthPx / 10)
      : 0,
    eggMotherChasing: false,
    eggGatesCleared: 0,
    eggTotalGates: 0,
  });

  // Mutable simulation ref so 60Hz loop never tears down on HUD updates or Infinite Mode transitions
  const simRef = useRef({
    finished: false,
    betweenWaves: false,
    waveIndex: 0,
    xpEarned: 0,
    hitstopTimer: 0,
    shakeTrauma: 0,
    animTime: 0,
    startCountdownTimer: 3.0,
    victoryCountdownTimer: 0,
    victoryTimerActive: false,
    infiniteMode: Boolean(session.infiniteMode),
    infiniteStage: session.initialStageNumber ?? 1,
    dragonsSlain: 0,
    mountsUsed: 1,
    transitionTimer: 0,
    transitionKind: null as 'NEXT_WAVE' | 'NEXT_ARENA' | null,
    eggStealConfig: session.eggStealConfig ?? null,
    eggEscape: (session.eggStealConfig
      ? createEggEscapeState({
          environmentId: session.environmentId,
          rarity: session.eggStealConfig.rarity,
          targetDistancePx: session.eggStealConfig.escapeLengthPx,
        })
      : null) as EggEscapeState | null,
    eggScrollSandAccum: 0,
    eggGapHazardTimer: 0,
    lastEggEscapeStep: null as EggEscapeStepResult | null,
    playerDragon: session.playerDragon,
    playerRiderName: session.playerRiderName,
    playerLoadout: session.playerLoadout,
    environmentId: session.environmentId,
    title: session.title,
    waves: session.waves,
    player: {
      x: 240,
      y: 260,
      vx: 0,
      vy: 0,
      facing: 1 as 1 | -1,
      pitchAngle: 0,
      flapPhase: 0,
      hp: session.playerDragon.hp,
      maxHp: session.playerDragon.maxHp,
      poise: 100,
      maxPoise: 100,
      focus: 35,
      staggerTimer: 0,
      parryTimer: 0,
      orbTimer: 0,
      orbTickTimer: 0,
      tetherTimer: 0,
      bow: createBowState(),
      warhammer: createWarhammerState(),
      chillTimer: 0,
      sandDmgCooldown: 0,
      auraFxTimer: 0,
      relicCooldown: 0,
      breathCooldown: 1.6,
      jawGlow: 0,
      isCrouching: false,
      eatAnimTimer: 0,
      gulpTimer: 0,
      hitFlashTimer: 0,
      clashCooldown: 0,
      clawCooldown: 0,
      clawSlashTimer: 0,
      stingerCooldown: 0,
      stingerStrikeTimer: 0,
      spawnInvulnTimer: 3.5,
      squashX: 1,
      squashY: 1,
      cargo: [...session.playerDragon.stomachCargo] as CargoItem[],
      claimedCrownId: null as string | null,
      droppedOwnCrown: false,
      lastHitMat: undefined as CellMat | undefined,
      serpentineHistory: createSerpentineHistory(240, 260, 0),
    },
    enemyDragon: null as {
      entity: DragonEntity;
      loadout: RiderLoadout | null;
      riderName: string | null;
      x: number;
      y: number;
      vx: number;
      vy: number;
      facing: 1 | -1;
      pitchAngle: number;
      flapPhase: number;
      hp: number;
      maxHp: number;
      poise: number;
      staggerTimer: number;
      chillTimer: number;
      sandDmgCooldown: number;
      auraFxTimer: number;
      breathCooldown: number;
      jawGlow: number;
      hitFlashTimer: number;
      clawCooldown: number;
      clawSlashTimer: number;
      stingerCooldown: number;
      stingerStrikeTimer: number;
      lastHitMat?: CellMat;
      bow: BowState;
      warhammer: WarhammerState;
      serpentineHistory: SerpentinePathHistory;
    } | null,
    monsters: [] as {
      entity: MonsterEntity;
      x: number;
      y: number;
      vx: number;
      vy: number;
      facing: 1 | -1;
      flapPhase: number;
      hp: number;
      isStunnedEgg: boolean;
      stunTimer: number;
      hitCooldown: number;
      sandDmgCooldown: number;
    }[],
    pickups: [] as ArenaPickupActor[],
    combatZones: [] as ArenaCombatZone[],
    damagePopups: [] as ArenaDamagePopup[],
    enemyRemainsList: [] as IntactRemains[],
    reactionBurstCoalescer: new ReactionBurstCoalescer(),
    activeReactionBursts: [] as ActiveReactionBurst[],
    keysHeld: new Set<string>(),
    justPressed: new Set<string>(),
    pendingHookPointer: null as { x: number; y: number } | null,
  });

  // Live PixelFX active effects list (rendered in 300x170 pixel-art space -> 4x scaled to 1200x680)
  const activePixelFxRef = useRef<
    {
      id: string;
      fx: PixelFxInstance;
      followTarget?: 'PLAYER_MOUTH' | 'ENEMY_MOUTH' | 'PLAYER_CENTER' | 'ENEMY_CENTER';
      ttl?: number;
      zoneId?: string;
      isBreathFx?: boolean;
      isWeatherFx?: boolean;
    }[]
  >([]);

  const spawnArenaPixelFx = (
    fxId: string,
    arenaX: number,
    arenaY: number,
    opts: {
      flip?: boolean;
      angle?: number;
      palette?: string[];
      secondaryPalette?: string[];
      followTarget?: 'PLAYER_MOUTH' | 'ENEMY_MOUTH' | 'PLAYER_CENTER' | 'ENEMY_CENTER';
      ttl?: number;
      aimAngle?: number;
      beamEffectiveLengthGrid?: number;
      headSlot?: HeadSlotId;
      colorSlot?: ColorSlotId;
      secondaryColorSlot?: ColorSlotId;
      element?: CombatElement;
      weaponMaterial?: MaterialSlotId;
      owner?: number;
      zoneId?: string;
      isBreathFx?: boolean;
      isWeatherFx?: boolean;
    } = {}
  ) => {
    const mod = getPixelFxModule(fxId);
    const fxOpts: Record<string, any> = {
      x: Math.round(arenaX / 4),
      y: Math.round(arenaY / 4),
      flip: Boolean(opts.flip),
      sandMatrix: sandMatrixRef.current,
      owner: opts.owner ?? CELL_OWNER_PLAYER,
    };
    if (opts.angle !== undefined) fxOpts.angle = opts.angle;
    if (opts.palette && opts.palette.length > 0) {
      fxOpts.palette = opts.palette;
    }
    if (opts.secondaryPalette && opts.secondaryPalette.length > 0) {
      fxOpts.secondaryPalette = opts.secondaryPalette;
    }
    if (opts.aimAngle !== undefined) fxOpts.aimAngle = opts.aimAngle;
    if (opts.beamEffectiveLengthGrid !== undefined) {
      fxOpts.beamEffectiveLengthGrid = opts.beamEffectiveLengthGrid;
    }
    if (opts.headSlot) fxOpts.headSlot = opts.headSlot;
    if (opts.colorSlot) fxOpts.colorSlot = opts.colorSlot;
    if (opts.secondaryColorSlot) fxOpts.secondaryColorSlot = opts.secondaryColorSlot;
    if (opts.element) fxOpts.element = opts.element;
    if (opts.weaponMaterial) fxOpts.weaponMaterial = opts.weaponMaterial;

    const instance = createFx(mod, fxOpts);
    // Cap concurrent non-weather effects to 18 to keep 60fps rock-solid
    if (activePixelFxRef.current.length >= 18) {
      const nonWeatherIdx = activePixelFxRef.current.findIndex((e) => !e.isWeatherFx);
      if (nonWeatherIdx !== -1) {
        activePixelFxRef.current.splice(nonWeatherIdx, 1);
      } else {
        activePixelFxRef.current.shift();
      }
    }
    activePixelFxRef.current.push({
      id: `${fxId}-${Date.now()}-${Math.random()}`,
      fx: instance,
      followTarget: opts.followTarget,
      ttl: opts.ttl,
      zoneId: opts.zoneId,
      isBreathFx: opts.isBreathFx,
      isWeatherFx: opts.isWeatherFx,
    });
  };

  const spawnDamagePopup = (x: number, y: number, text: string, color = '#facc15') => {
    const popups = simRef.current.damagePopups;
    if (popups.length >= 24) {
      popups.shift();
    }
    popups.push({
      x,
      y: y - 18,
      vy: -48,
      text,
      color,
      ttl: 0.85,
      maxTtl: 0.85,
    });
  };

  // Pre-allocated Zero-GC Particle Ring Buffer
  const particlePoolRef = useRef<Particle[]>(
    Array.from({ length: 120 }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      color: '#ffffff',
      size: 3,
      life: 0,
      maxLife: 0.4,
    }))
  );

  const spawnParticles = (x: number, y: number, color: string, count: number, speed = 140) => {
    const pool = particlePoolRef.current;
    let spawned = 0;
    for (let i = 0; i < pool.length && spawned < count; i++) {
      if (!pool[i].active) {
        const angle = (Math.PI * 2 * spawned) / count + Math.random() * 0.5;
        const mag = speed * (0.4 + Math.random() * 0.8);
        pool[i].active = true;
        pool[i].x = x;
        pool[i].y = y;
        pool[i].vx = Math.cos(angle) * mag;
        pool[i].vy = Math.sin(angle) * mag;
        pool[i].color = color;
        pool[i].size = 2 + Math.floor(Math.random() * 4);
        pool[i].life = 0;
        pool[i].maxLife = 0.25 + Math.random() * 0.35;
        spawned++;
      }
    }
  };

  // Load a specific wave into simRef
  const loadWave = (idx: number) => {
    const sim = simRef.current;
    const wave = sim.waves[idx];
    sim.waveIndex = idx;
    sim.betweenWaves = false;
    sim.transitionTimer = 0;
    sim.transitionKind = null;
    sim.victoryTimerActive = false;
    sim.victoryCountdownTimer = 0;
    sim.player.spawnInvulnTimer = 2.5;
    sim.player.tetherTimer = 0;
    resetBowState(sim.player.bow);
    resetWarhammerState(sim.player.warhammer);
    sim.combatZones = [];

    if (wave) {
      const motherStart = sim.eggStealConfig?.biomeSetup.motherStartPos;
      const startX = motherStart ? motherStart.x : 920;
      const startY = motherStart ? motherStart.y : 230;
      sim.enemyDragon = {
        entity: wave.dragon,
        loadout: wave.loadout,
        riderName: wave.riderName,
        x: startX,
        y: startY,
        vx: -40,
        vy: 0,
        facing: -1,
        pitchAngle: 0,
        flapPhase: 0,
        hp: wave.dragon.hp,
        maxHp: wave.dragon.maxHp,
        poise: 100,
        staggerTimer: 0,
        chillTimer: 0,
        sandDmgCooldown: 0,
        auraFxTimer: 0,
        breathCooldown: 2.2,
        jawGlow: 0,
        hitFlashTimer: 0,
        clawCooldown: 0,
        clawSlashTimer: 0,
        stingerCooldown: 0,
        stingerStrikeTimer: 0,
        lastHitMat: undefined,
        bow: createBowState(),
        warhammer: createWarhammerState(),
        serpentineHistory: createSerpentineHistory(startX, startY, Math.PI),
      };
      sim.monsters = wave.wingmanMonsters.map((m, mIdx) => ({
        entity: m,
        x: 780 + mIdx * 90,
        y: 150 + (mIdx % 2) * 120,
        vx: -60,
        vy: 0,
        facing: -1,
        flapPhase: mIdx,
        hp: m.hp,
        isStunnedEgg: false,
        stunTimer: 0,
        hitCooldown: 0,
        sandDmgCooldown: 0,
      }));
      // Spawn wave arrival PixelFX portal
      spawnArenaPixelFx('spawn/spawn-portal', startX, startY);
    } else {
      sim.enemyDragon = null;
      sim.monsters = [];
    }
  };

  // Initialize arena pickups, cellular terrain matrix, ambient environment weather PixelFX, and wave 1 on mount
  useEffect(() => {
    const sim = simRef.current;
    activePixelFxRef.current = [];

    const activeMountLedges = sim.eggStealConfig
      ? sim.eggStealConfig.biomeSetup.protectorLedges.map((l) => ({
          ...l,
          cracked: false,
        }))
      : getBiomeArenaLedges(sim.environmentId);

    sandMatrixRef.current.initBiomeArena(sim.environmentId, activeMountLedges);

    // If this is an Egg-Stealing Nest POI, sculpt the physical Dragon Nest bowl in the sand matrix!
    if (sim.eggStealConfig) {
      const setup = sim.eggStealConfig.biomeSetup;
      const nestGx0 = Math.floor((setup.eggSpawnX - 48) / 4);
      const nestGx1 = Math.floor((setup.eggSpawnX + 48) / 4);
      const nestBaseGy = Math.floor(setup.nestPedestalRect.y / 4);
      for (let gx = nestGx0; gx <= nestGx1; gx++) {
        const dxNorm = (gx - Math.floor(setup.eggSpawnX / 4)) / 12;
        const rimHeight = Math.round(dxNorm * dxNorm * 4);
        for (let h = 1; h <= Math.max(1, rimHeight); h++) {
          sandMatrixRef.current.setCell(
            gx,
            nestBaseGy - h,
            h === rimHeight ? setup.nestBeddingMaterial : setup.nestRimMaterial,
            CELL_OWNER_NEUTRAL,
            180
          );
        }
      }
      spawnArenaPixelFx('arcane/rune-circle', setup.eggSpawnX, setup.eggSpawnY + 6);
    }

    // Spawn full-screen original biome weather PixelFX centered cleanly at (600, 340) -> (150, 85)
    const envFx = ENVIRONMENT_PIXELFX[sim.environmentId];
    spawnArenaPixelFx(envFx.weatherFxId, 600, 340, { isWeatherFx: true });

    const pickupPositions = activeMountLedges.slice(0, 4).map((l) => ({
      x: l.x + Math.round(l.w * 0.36),
      y: l.y - 18,
    }));

    sim.pickups = session.initialPickups
      .filter((item) => item.kind !== 'DRAGON_EGG')
      .map((item, i) => {
        const pos = pickupPositions[i % pickupPositions.length];
        return createArenaPickupActor({
          id: `pk-${i}-${item.id}`,
          x: pos.x + (i >= 4 ? (i - 3) * 38 : 0),
          y: pos.y,
          vy: 0,
          item,
          isFloatingCrown: item.kind === 'CROWN',
          crownId: item.kind === 'CROWN' ? item.crownId : undefined,
          facing: i % 2 === 0 ? 1 : -1,
        });
      });

    if (sim.eggStealConfig) {
      const setup = sim.eggStealConfig.biomeSetup;
      sim.pickups.unshift(
        createArenaPickupActor({
          id: `pk-nest-egg-${sim.eggStealConfig.eggCargo.id}`,
          x: setup.eggSpawnX,
          y: setup.eggSpawnY,
          vy: 0,
          item: sim.eggStealConfig.eggCargo,
          isFloatingCrown: false,
          facing: 1,
        })
      );
      spawnArenaPixelFx('pickups/loot-beam', setup.eggSpawnX, setup.eggSpawnY);
    }

    if (session.floatingCrownId) {
      sim.pickups.push(
        createArenaPickupActor({
          id: `pk-crown-${session.floatingCrownId}`,
          x: 600,
          y: 520,
          vy: 0,
          item: {
            id: `cargo-${session.floatingCrownId}`,
            kind: 'CROWN',
            crownId: session.floatingCrownId,
            name: session.floatingCrownName ?? 'Sovereign Crown',
            weight: 1,
          },
          isFloatingCrown: true,
          crownId: session.floatingCrownId,
        })
      );
      spawnArenaPixelFx('pickups/loot-beam', 600, 520);
    }

    loadWave(0);
  }, []);

  // Unified keyboard listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        onTogglePause();
        return;
      }
      const code = e.code;
      if (!simRef.current.keysHeld.has(code)) {
        simRef.current.justPressed.add(code);
      }
      simRef.current.keysHeld.add(code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      simRef.current.keysHeld.delete(e.code);
    };

    const onBlur = () => {
      simRef.current.keysHeld.clear();
      simRef.current.justPressed.clear();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [onTogglePause]);

  // Main 60Hz Simulation & Rendering Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Offscreen 300x170 PixelFX & Falling-Sand Framebuffer (exact 1:4 pixel scale of 1200x680 arena)
    const FX_W = 300;
    const FX_H = 170;
    const fxFrame = createFrame(FX_W, FX_H);
    const fxOffscreen = document.createElement('canvas');
    fxOffscreen.width = FX_W;
    fxOffscreen.height = FX_H;
    const fxCtx = fxOffscreen.getContext('2d');
    const fxImgData = fxCtx ? fxCtx.createImageData(FX_W, FX_H) : null;

    let animId = 0;
    let lastTime = performance.now();
    let hudTick = 0;

    const finishSession = (status: 'VICTORY' | 'RETREATED' | 'DEFEATED') => {
      const sim = simRef.current;
      if (sim.finished) return;
      sim.finished = true;

      // Check if any floating crown remains unclaimed on the arena floor
      const unclaimedCrown = sim.pickups.find((p) => p.isFloatingCrown && p.crownId);
      let playerRemains: IntactRemains | null = null;
      if (status === 'DEFEATED') {
        const res = resolveDragonPermadeathBoneDrop(sim.playerDragon);
        playerRemains = res.droppedRemains;
      }

      onComplete({
        status,
        survivingHp: status === 'DEFEATED' ? 0 : Math.max(1, Math.round(sim.player.hp)),
        xpEarned: sim.xpEarned,
        swallowedCargo: status === 'DEFEATED' ? [] : sim.player.cargo,
        claimedCrownId: sim.player.claimedCrownId,
        unclaimedCrownOnFloorId: unclaimedCrown?.crownId ?? null,
        droppedPlayerCrownId: sim.player.droppedOwnCrown
          ? sim.playerLoadout?.equippedCrownId ?? null
          : null,
        playerDragonRemains: playerRemains,
        enemyRemainsDropped: sim.enemyRemainsList,
        infiniteStats: sim.infiniteMode
          ? {
              stageNumber: sim.infiniteStage,
              dragonsSlain: sim.dragonsSlain,
              mountsUsed: sim.mountsUsed,
            }
          : undefined,
      });
    };

    const step = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05); // Clamped dt <= 0.05s

      const sim = simRef.current;
      const sandMatrix = sandMatrixRef.current;
      const envSpec = ENVIRONMENT_CATALOG[sim.environmentId];
      const bodySpec = BODY_CATALOG[sim.playerDragon.body];
      const headSpec = HEAD_CATALOG[sim.playerDragon.head];
      const propSpec = PROPULSION_CATALOG[sim.playerDragon.propulsion];
      const ledges =
        sim.eggEscape && sim.eggEscape.phase !== 'NEST'
          ? []
          : sim.eggStealConfig
          ? sim.eggStealConfig.biomeSetup.protectorLedges.map((l) => ({
              ...l,
              cracked: false,
            }))
          : getBiomeArenaLedges(sim.environmentId);

      const W = 1200;
      const H = 680;
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }

      // Helper: activate the Golden Magic Royal Shield on an unshielded Royal defender when damaged!
      const activateRoyalShield = (pk: ArenaPickupActor) => {
        if (!triggerRoyalMagicShield(pk)) return;
        soundEngine.playClash(true);
        spawnDamagePopup(
          pk.x,
          pk.y - 34,
          'MAGIC ROYAL SHIELD!',
          '#facc15'
        );
        spawnParticles(pk.x, pk.y, '#facc15', 16, 155);
        spawnArenaPixelFx('pickups/power-star', pk.x, pk.y);
      };

      // Helper: blast nearby physical pickups (especially invulnerable Coins & Ingots!) outward from explosions
      const blastPickupsFromExplosion = (
        blastX: number,
        blastY: number,
        blastRadius: number,
        blastStrength: number
      ) => {
        for (const pk of sim.pickups) {
          if (pk.item.kind === 'ROYAL' && !pk.royalShielded) {
            const distRoyal = Math.hypot(
              wrapDeltaX(blastX, pk.x, W),
              pk.y - blastY
            );
            if (distRoyal <= blastRadius) {
              activateRoyalShield(pk);
              continue;
            }
          }
          if (
            applyExplosionImpulseToPickup(
              pk,
              blastX,
              blastY,
              blastRadius,
              blastStrength,
              W
            )
          ) {
            if (isMetalCargo(pk.item)) {
              spawnParticles(pk.x, pk.y, '#fef08a', 6, 175);
              spawnArenaPixelFx('impacts/hit-spark', pk.x, pk.y);
            }
          }
        }
      };

      // Unified Post-Mortem Enemy Dragon Death Handler:
      // Triggers Dragon Sand Alchemy Death Reaction (e.g., Cobalt killed by Fire melts into
      // falling SeaWater + Steam plume) AND drops Intact Bone pickup per Invariant P1!
      const triggerEnemyDragonDeath = (killerMat?: CellMat) => {
        const curEd = sim.enemyDragon;
        if (!curEd) return;
        sim.dragonsSlain += 1;
        sim.xpEarned += curEd.entity.level * 65;
        sim.player.tetherTimer = 0;
        soundEngine.playClash(true);

        const reaction = sandMatrix.triggerDragonDeathReaction({
          arenaX: curEd.x,
          arenaY: curEd.y,
          dragonColor: curEd.entity.color,
          killerMat: killerMat ?? curEd.lastHitMat,
          owner: CELL_OWNER_ENEMY,
        });

        spawnDamagePopup(
          curEd.x,
          curEd.y - 32,
          reaction.popupLabel,
          reaction.resultMat === CellMat.SeaWater ? '#38bdf8' : '#facc15'
        );
        // Toned down dragon death nova: subtle ascending soul wisp + gentle local pickup nudge
        spawnArenaPixelFx('spawn/soul-rise', curEd.x, curEd.y);
        blastPickupsFromExplosion(curEd.x, curEd.y, 85, 115);

        const { droppedRemains } = resolveDragonPermadeathBoneDrop(curEd.entity);
        if (droppedRemains) {
          sim.enemyRemainsList.push(droppedRemains);
          sim.pickups.push(
            createArenaPickupActor({
              id: `pk-rem-${droppedRemains.id}`,
              x: curEd.x,
              y: Math.min(430, curEd.y + 12),
              vy: 50,
              item: {
                id: `it-${droppedRemains.id}`,
                kind: 'INTACT_BONE',
                remains: droppedRemains,
                name: `Intact Remains (${curEd.entity.name} Lv.${curEd.entity.level})`,
                weight: droppedRemains.weight,
              },
              isFloatingCrown: false,
            })
          );
        }
      };

      if (!isPaused && !sim.finished && !sim.betweenWaves) {
        sim.animTime += dt;
        sim.shakeTrauma = Math.max(0, sim.shakeTrauma - dt * 1.8);

        if (sim.startCountdownTimer > 0) {
          // 3-Second Opening Joust Countdown Timer: dragons hover in ready stance while weather & sand animate
          sim.startCountdownTimer = Math.max(0, sim.startCountdownTimer - dt);
          sim.player.flapPhase += 4.2 * dt;
          if (sim.enemyDragon) {
            sim.enemyDragon.flapPhase += 4.2 * dt;
          }
          for (const m of sim.monsters) {
            m.flapPhase += 5.0 * dt;
          }
          if (sim.startCountdownTimer === 0) {
            soundEngine.playClash(true);
            spawnDamagePopup(600, 220, 'JOUST!', '#facc15');
          }
          sim.justPressed.clear();
          sim.pendingHookPointer = null;
        } else if (sim.hitstopTimer > 0) {
          sim.hitstopTimer = Math.max(0, sim.hitstopTimer - dt);
        } else {
          // --- PLAYER PHYSICS & CONTROLS ---
          const p = sim.player;
          p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
          p.clashCooldown = Math.max(0, p.clashCooldown - dt);
          p.clawCooldown = Math.max(0, p.clawCooldown - dt);
          p.clawSlashTimer = Math.max(0, p.clawSlashTimer - dt);
          p.stingerCooldown = Math.max(0, p.stingerCooldown - dt);
          p.stingerStrikeTimer = Math.max(0, p.stingerStrikeTimer - dt);
          p.spawnInvulnTimer = Math.max(0, p.spawnInvulnTimer - dt);
          p.staggerTimer = Math.max(0, p.staggerTimer - dt);
          p.parryTimer = Math.max(0, p.parryTimer - dt);
          p.orbTimer = Math.max(0, p.orbTimer - dt);
          p.orbTickTimer = Math.max(0, p.orbTickTimer - dt);
          p.tetherTimer = Math.max(0, p.tetherTimer - dt);
          p.chillTimer = Math.max(0, p.chillTimer - dt);
          p.sandDmgCooldown = Math.max(0, p.sandDmgCooldown - dt);
          p.auraFxTimer = Math.max(0, p.auraFxTimer - dt);
          p.relicCooldown = Math.max(0, p.relicCooldown - dt);
          p.squashX += (1 - p.squashX) * Math.min(1, dt * 14);
          p.squashY += (1 - p.squashY) * Math.min(1, dt * 14);

          const ed = sim.enemyDragon;

          // Helper: roast a live Wool Sheep into an eat-only Roast Lamb when hit by Fire or Lightning!
          const roastPickupToLamb = (
            pk: ArenaPickupActor,
            cause: 'FIRE' | 'LIGHTNING'
          ) => {
            if (pk.item.kind !== 'SHEEP') return;
            pk.item = roastSheepItem(pk.item);
            pk.vx *= 0.45;
            pk.vy = Math.min(pk.vy, -110);
            spawnDamagePopup(
              pk.x,
              pk.y - 24,
              cause === 'LIGHTNING'
                ? 'ZAPPED → ROAST LAMB!'
                : 'ROASTED → ROAST LAMB!',
              cause === 'LIGHTNING' ? '#facc15' : '#fb923c'
            );
            spawnParticles(
              pk.x,
              pk.y,
              cause === 'LIGHTNING' ? '#fde047' : '#f97316',
              12,
              150
            );
            spawnArenaPixelFx(
              cause === 'LIGHTNING' ? 'impacts/hit-spark' : 'spawn/poof',
              pk.x,
              pk.y
            );
          };

          // Helper to apply combat damage to Enemy Dragon (from Breath, Relic, or Cellular Sand contact)
          const applyCombatHitToEnemyDragon = (
            rawDmg: number,
            poiseDmg: number,
            status: CombatStatusKind | undefined,
            isSuperEffective: boolean,
            labelPrefix: string,
            colorHex: string,
            attackElement: CombatElement,
            opts?: { isImmune?: boolean; isResisted?: boolean; incomingMat?: CellMat }
          ) => {
            if (!ed || ed.hp <= 0) return;

            // Color-Specific Dragon Sand Immunity: 0 damage, no status, no reaction while alive!
            if (opts?.isImmune || rawDmg <= 0) {
              spawnDamagePopup(
                ed.x + (Math.random() - 0.5) * 20,
                ed.y - 16,
                `IMMUNE (${attackElement.toUpperCase()})`,
                '#94a3b8'
              );
              return;
            }

            const hitMat = opts?.incomingMat ?? elementToCellMat(attackElement);
            ed.lastHitMat = hitMat;
            ed.hp = Math.max(0, ed.hp - rawDmg);
            ed.poise = Math.max(0, ed.poise - poiseDmg);
            ed.hitFlashTimer = 0.12;

            if (status === 'SUPER_STUN') {
              ed.staggerTimer = Math.max(ed.staggerTimer, 1.15);
            } else if (status === 'STUN') {
              ed.staggerTimer = Math.max(ed.staggerTimer, 0.42);
            } else if (status === 'CHILL') {
              ed.chillTimer = Math.max(ed.chillTimer, 1.8);
            } else if (status === 'CORRODE') {
              ed.poise = Math.max(0, ed.poise - 14);
            }

            const critTag = isSuperEffective
              ? ' WEAKNESS CRIT!'
              : opts?.isResisted
              ? ' RESIST'
              : '';
            const statusTag =
              status === 'SUPER_STUN'
                ? ' [GOLD OVERLOAD!]'
                : status === 'STUN'
                ? ' [STUN]'
                : status === 'CHILL'
                ? ' [CHILL]'
                : '';
            spawnDamagePopup(
              ed.x + (Math.random() - 0.5) * 28,
              ed.y - 12,
              `-${rawDmg} ${labelPrefix}${critTag}${statusTag}`,
              isSuperEffective ? '#fde047' : colorHex
            );
            spawnParticles(ed.x, ed.y, colorHex, 10, 165);

            // Knock enemy Crown loose on 0 Poise or defeat (Section 1.4 & Invariant P2)
            if ((ed.poise <= 0 || ed.hp <= 0) && ed.loadout?.equippedCrownId) {
              const droppedCrownId = ed.loadout.equippedCrownId;
              ed.loadout = { ...ed.loadout, equippedCrownId: null };
              sim.pickups.push(
                createArenaPickupActor({
                  id: `drop-crown-${droppedCrownId}`,
                  x: ed.x,
                  y: H - 95,
                  vy: 0,
                  item: {
                    id: `c-${droppedCrownId}`,
                    kind: 'CROWN',
                    crownId: droppedCrownId,
                    name: 'Knocked-Loose Sovereign Crown',
                    weight: 1,
                  },
                  isFloatingCrown: true,
                  crownId: droppedCrownId,
                })
              );
              soundEngine.playCrownDrop();
              spawnArenaPixelFx('pickups/power-star', ed.x, H - 95);
            }

            if (ed.hp <= 0) {
              triggerEnemyDragonDeath(hitMat);
            }
          };

          // Helper to apply combat damage to a Wingman Monster (stunning it into an egg on 0 HP!)
          const applyCombatHitToMonster = (
            mon: (typeof sim.monsters)[number],
            rawDmg: number,
            isSuperEffective: boolean,
            labelPrefix: string,
            colorHex: string
          ) => {
            if (mon.isStunnedEgg || mon.hp <= 0) return;
            mon.hp = Math.max(0, mon.hp - rawDmg);
            spawnDamagePopup(
              mon.x + (Math.random() - 0.5) * 20,
              mon.y - 10,
              `-${rawDmg} ${labelPrefix}${isSuperEffective ? ' CRIT!' : ''}`,
              colorHex
            );
            spawnParticles(mon.x, mon.y, colorHex, 8, 145);
            if (mon.hp <= 0) {
              mon.hp = 0;
              mon.isStunnedEgg = true;
              mon.stunTimer = 9.0; // 9s classic Joust egg-catch window
              sim.xpEarned += mon.entity.isBoss ? 120 : 35;
              soundEngine.playClash(true);
              spawnDamagePopup(mon.x, mon.y - 26, 'EGG STUNNED!', '#a855f7');
              sandMatrix.spawnPhysicalSpriteDebris(
                mon.x,
                mon.y,
                dragonColorToCellMat(mon.entity.primaryColor),
                hex(COLOR_CATALOG[mon.entity.primaryColor].primaryHex),
                18,
                150,
                CELL_OWNER_ENEMY
              );
              spawnArenaPixelFx('joust-impact/bone-burst', mon.x, mon.y);
            }
          };

          // Helper to apply combat damage to Player Dragon (respecting Dragon Sand Immunity, LH-01 Parry & A-04 Runic Mantle)
          const applyCombatHitToPlayer = (
            rawDmg: number,
            poiseDmg: number,
            focusDelta: number,
            status: CombatStatusKind | undefined,
            labelPrefix: string,
            colorHex: string,
            opts?: { isImmune?: boolean; isResisted?: boolean; isSuperEffective?: boolean; incomingMat?: CellMat }
          ) => {
            if (p.spawnInvulnTimer > 0) return;
            if (opts?.isImmune || rawDmg <= 0) {
              spawnDamagePopup(p.x, p.y - 18, `IMMUNE (${labelPrefix})`, '#94a3b8');
              return;
            }
            if (p.parryTimer > 0) {
              spawnDamagePopup(p.x, p.y - 22, 'WARD PARRY!', '#38bdf8');
              spawnArenaPixelFx('impacts/shield-block', p.x, p.y);
              return;
            }
            if (opts?.incomingMat !== undefined) {
              p.lastHitMat = opts.incomingMat;
            }
            p.hp = Math.max(0, p.hp - rawDmg);
            p.poise = Math.max(0, p.poise - poiseDmg);
            p.focus = Math.max(0, Math.min(100, p.focus + focusDelta));
            p.hitFlashTimer = 0.12;

            if (status === 'SUPER_STUN') {
              p.staggerTimer = Math.max(p.staggerTimer, 1.1);
            } else if (status === 'STUN') {
              p.staggerTimer = Math.max(p.staggerTimer, 0.38);
            } else if (status === 'CHILL') {
              p.chillTimer = Math.max(p.chillTimer, 1.6);
            }

            const tag = opts?.isSuperEffective
              ? ' WEAKNESS!'
              : opts?.isResisted
              ? ' RESIST'
              : '';
            spawnDamagePopup(
              p.x + (Math.random() - 0.5) * 20,
              p.y - 14,
              `-${rawDmg} ${labelPrefix}${tag}`,
              opts?.isSuperEffective ? '#fde047' : colorHex
            );
            spawnParticles(p.x, p.y, colorHex, 8, 140);
          };

          // Passive Focus (FO) generation (+4/s in flight)
          const focusRate = 4 + headSpec.focusRateBonus + (sim.playerLoadout?.helmet === 'H-03' ? 3 : 0);
          p.focus = Math.min(100, p.focus + focusRate * dt);

          // Cargo weight penalty (0 for Star Void Y-M02)
          const tempDragon: DragonEntity = {
            ...sim.playerDragon,
            stomachCargo: p.cargo,
          };
          const loadRatio = calculateLoadRatio(tempDragon, sim.playerLoadout);
          const chillMult = p.chillTimer > 0 ? 0.72 : 1.0;
          const agilityMult = Math.max(0.65, 1 - 0.3 * Math.min(1, loadRatio)) * chillMult;

          const leftHeld = sim.keysHeld.has('KeyA') || sim.keysHeld.has('ArrowLeft');
          const rightHeld = sim.keysHeld.has('KeyD') || sim.keysHeld.has('ArrowRight');
          const eatJustPressed =
            sim.justPressed.has('KeyS') ||
            sim.justPressed.has('ArrowDown') ||
            sim.justPressed.has('KeyE');
          const hookJustPressed =
            sim.justPressed.has('KeyC') || sim.justPressed.has('KeyK');
          const flapJustPressed =
            sim.justPressed.has('KeyW') ||
            sim.justPressed.has('ArrowUp') ||
            sim.justPressed.has('Space');
          const relicJustPressed =
            sim.justPressed.has('ShiftLeft') ||
            sim.justPressed.has('ShiftRight') ||
            sim.justPressed.has('KeyJ');
          const breathJustPressed = sim.justPressed.has('KeyF');
          const jettisonJustPressed = sim.justPressed.has('KeyQ');
          const rerollMountJustPressed = sim.infiniteMode && sim.justPressed.has('KeyR');

          // Helper: detonate a swallowed & jettisoned Gem into an elemental Energy Nova!
          const detonateGemEnergyNova = (pk: ArenaPickupActor) => {
            if (pk.item.kind !== 'GEM') return;
            const gemSpec = GEM_CATALOG[pk.item.gemId];
            if (!gemSpec) return;

            const novaRes = sandMatrix.triggerGemEnergyNova({
              arenaX: pk.x,
              arenaY: pk.y,
              gemElement: gemSpec.element,
              owner: pk.novaOwnerPlayer ? CELL_OWNER_PLAYER : CELL_OWNER_ENEMY,
            });
            sim.shakeTrauma = Math.max(sim.shakeTrauma, 0.65);
            soundEngine.playClash(true);
            spawnParticles(pk.x, pk.y, gemSpec.hex, 28, 280);
            spawnArenaPixelFx(
              DRAGON_COLOR_PIXELFX[gemSpec.colorLink].impactFxId,
              pk.x,
              pk.y
            );
            spawnDamagePopup(
              pk.x,
              pk.y - 26,
              `${gemSpec.element.toUpperCase()} GEM NOVA!`,
              gemSpec.hex
            );

            // Elemental AoE combat damage against Enemy Dragon & Wingman Monsters
            const radius = novaRes.radiusArena;
            if (ed && ed.hp > 0) {
              const distEd = Math.hypot(wrapDeltaX(pk.x, ed.x, W), ed.y - pk.y);
              if (distEd <= radius + 28 * calculateDragonScale(ed.entity.level)) {
                const dmgRes = calculateElementalCombatDamage({
                  baseDamage: 44,
                  attackerLevel: sim.playerDragon.level,
                  attackColor: gemSpec.colorLink,
                  attackElement: gemSpec.element,
                  defenderColor: ed.entity.color,
                  defenderSecondaryColor:
                    ed.entity.secondaryColor ?? ed.entity.dormantColor,
                  defenderLoadout: ed.loadout,
                });
                applyCombatHitToEnemyDragon(
                  dmgRes.finalDamage,
                  dmgRes.poiseDamage + 18,
                  dmgRes.statusApplied,
                  dmgRes.isSuperEffective,
                  `${gemSpec.element.toUpperCase()} NOVA`,
                  gemSpec.hex,
                  gemSpec.element,
                  {
                    isImmune: dmgRes.isImmune,
                    isResisted: dmgRes.isResisted,
                    incomingMat: dmgRes.incomingMat,
                  }
                );
              }
            }
            for (const mon of sim.monsters) {
              if (mon.isStunnedEgg || mon.hp <= 0) continue;
              const distMon = Math.hypot(wrapDeltaX(pk.x, mon.x, W), mon.y - pk.y);
              if (distMon <= radius + 22) {
                const dmgRes = calculateElementalCombatDamage({
                  baseDamage: 48,
                  attackerLevel: sim.playerDragon.level,
                  attackColor: gemSpec.colorLink,
                  attackElement: gemSpec.element,
                  defenderColor: mon.entity.primaryColor,
                  defenderLoadout: null,
                });
                applyCombatHitToMonster(
                  mon,
                  dmgRes.finalDamage,
                  dmgRes.isSuperEffective,
                  `${gemSpec.element.toUpperCase()} NOVA`,
                  gemSpec.hex
                );
              }
            }

            // Roast nearby live Sheep if the Gem Energy Nova is Fire or Lightning!
            if (gemSpec.element === 'Fire' || gemSpec.element === 'Lightning') {
              const cause =
                gemSpec.element === 'Lightning' ? 'LIGHTNING' : 'FIRE';
              for (const otherPk of sim.pickups) {
                if (otherPk.id === pk.id || otherPk.item.kind !== 'SHEEP') continue;
                const dSheep = Math.hypot(
                  wrapDeltaX(pk.x, otherPk.x, W),
                  otherPk.y - pk.y
                );
                if (dSheep <= radius) {
                  roastPickupToLamb(otherPk, cause);
                }
              }
            }

            // Physically blast nearby invulnerable Metals & loose pickups across the arena!
            blastPickupsFromExplosion(pk.x, pk.y, 210, 440);
          };

          // Mid-Air Cargo Jettison (Q) — Jettisoned swallowed Gems arm & explode in an Elemental Energy Nova!
          if (jettisonJustPressed && p.cargo.length > 0) {
            // Prioritize swallowed Gems when jettisoning during combat; never spit out the objective Dragon Egg during an escape!
            const escapingWithEgg = sim.eggEscape && sim.eggEscape.phase !== 'NEST';
            let dropIdx = p.cargo.findIndex((c) => c.kind === 'GEM');
            if (dropIdx === -1) {
              let bestW = -1;
              p.cargo.forEach((c, idx) => {
                if (escapingWithEgg && c.kind === 'DRAGON_EGG') return;
                if (c.weight > bestW) {
                  bestW = c.weight;
                  dropIdx = idx;
                }
              });
            }
            if (dropIdx === -1) {
              spawnDamagePopup(p.x, p.y - 26, 'HOLDING STOLEN EGG — FLY RIGHT TO ESCAPE!', '#facc15');
            } else {
              const [spitItem] = p.cargo.splice(dropIdx, 1);
            const spitMouth = computeDragonMouthPose({
              x: p.x,
              y: p.y,
              facing: p.facing,
              pitchAngle: p.pitchAngle,
              dragon: sim.playerDragon,
              isCrouching: p.isCrouching,
              jawGlowProgress: 0.75,
              squashX: p.squashX,
              squashY: p.squashY,
            });
            const isArmedGem = spitItem.kind === 'GEM';
            const launchAng = bodySpec.isNoble
              ? spitMouth.headDirAngle
              : p.facing === 1
                ? -0.18
                : Math.PI + 0.18;
            const launchSpd = isArmedGem ? 320 : 185;
            sim.pickups.push(
              createArenaPickupActor({
                id: `jettison-${Date.now()}-${Math.random()}`,
                x: spitMouth.mouthX,
                y: spitMouth.mouthY,
                vx: p.vx * 0.4 + Math.cos(launchAng) * launchSpd,
                vy: p.vy * 0.35 + Math.sin(launchAng) * launchSpd - (isArmedGem ? 55 : 25),
                item: spitItem,
                isFloatingCrown: spitItem.kind === 'CROWN',
                crownId: spitItem.kind === 'CROWN' ? spitItem.crownId : undefined,
                facing: p.facing,
                armedNova: isArmedGem,
                novaOwnerPlayer: true,
                novaFuse: isArmedGem ? 0.78 : undefined,
              })
            );
            soundEngine.playGulp();
            spawnArenaPixelFx('spawn/poof', spitMouth.mouthX, spitMouth.mouthY);
            if (isArmedGem) {
              const gSpec = GEM_CATALOG[spitItem.gemId];
              spawnDamagePopup(
                spitMouth.mouthX,
                spitMouth.mouthY - 22,
                `ARMED ${gSpec.element.toUpperCase()} NOVA!`,
                gSpec.hex
              );
            }
            }
          }

          // Left-Hand Elemental Relic Activation (Shift / J) — Custom Hitbox-Locked PixelFX + Cellular Falling-Sand + Combat Zone!
          if (relicJustPressed && sim.playerLoadout && p.relicCooldown <= 0) {
            const lhForm = sim.playerLoadout.leftHandForm;
            const lhElem = sim.playerLoadout.leftHandElement;
            const lhSpec = LEFT_HAND_CATALOG[lhForm];
            if (p.focus >= lhSpec.focusCost) {
              p.focus -= lhSpec.focusCost;
              p.relicCooldown = lhSpec.cooldownSec;
              soundEngine.playRelicCast();

              const gemEntry = Object.values(GEM_CATALOG).find((g) => g.element === lhElem);
              const elemHex = gemEntry?.hex ?? '#38bdf8';
              const elemPalette = getGemElementPalette(lhElem);
              const customRelicFxId = LEFT_HAND_PIXELFX[lhForm];

              sandMatrix.emitLeftHandRelic({
                form: lhForm,
                element: lhElem,
                arenaX: p.x,
                arenaY: p.y,
                facing: p.facing,
                dragonScale: calculateDragonScale(sim.playerDragon.level),
                animTime: sim.animTime,
                owner: CELL_OWNER_PLAYER,
              });

              if (lhForm === 'LH-01') {
                // LH-01 Ward Shield: 1.6s barrier + 56px frontal parry/repulse arc
                p.parryTimer = RELIC_HITBOX_SPEC['LH-01'].durationSec;
                spawnArenaPixelFx(customRelicFxId, p.x, p.y, {
                  flip: p.facing < 0,
                  element: lhElem,
                  palette: elemPalette,
                  followTarget: 'PLAYER_CENTER',
                  ttl: RELIC_HITBOX_SPEC['LH-01'].durationSec,
                  owner: CELL_OWNER_PLAYER,
                });
                sim.combatZones.push({
                  id: `relic-lh01-${Date.now()}`,
                  kind: 'RELIC',
                  fromPlayer: true,
                  relicForm: 'LH-01',
                  element: lhElem,
                  colorHex: elemHex,
                  originX: p.x,
                  originY: p.y,
                  aimAngle: p.facing === 1 ? 0 : Math.PI,
                  facing: p.facing,
                  elapsed: 0,
                  duration: RELIC_HITBOX_SPEC['LH-01'].durationSec,
                  tickTimer: 0,
                  tickInterval: 0.25,
                });
              } else if (lhForm === 'LH-02') {
                // LH-02 3 Orbiting Satellites: 5.0s continuous orbital hitbox + sand trail
                p.orbTimer = RELIC_HITBOX_SPEC['LH-02'].durationSec;
                p.orbTickTimer = 0;
                spawnArenaPixelFx(customRelicFxId, p.x, p.y, {
                  flip: p.facing < 0,
                  element: lhElem,
                  palette: elemPalette,
                  followTarget: 'PLAYER_CENTER',
                  ttl: 2.2,
                  owner: CELL_OWNER_PLAYER,
                });
              } else if (lhForm === 'LH-03') {
                // LH-03 Vertical Staff Column: 144px ahead, respects TimberBough canopy occlusion unless Ghost
                const colX = ((p.x + p.facing * RELIC_HITBOX_SPEC['LH-03'].forwardOffsetArena) % W + W) % W;
                const colGx = Math.round(colX / 4);
                let topY = 16;
                let bottomY = H - 52;
                const risesFromFloor = lhElem === 'Fire' || lhElem === 'Dark' || lhElem === 'Venom';
                if (lhElem !== 'Ghost') {
                  if (risesFromFloor) {
                    for (let gy = Math.round(bottomY / 4); gy >= 4; gy--) {
                      if (sandMatrix.getMat(colGx, gy) === CellMat.TimberBough) {
                        topY = gy * 4;
                        break;
                      }
                    }
                  } else {
                    for (let gy = 4; gy <= Math.round(bottomY / 4); gy++) {
                      if (sandMatrix.getMat(colGx, gy) === CellMat.TimberBough) {
                        bottomY = gy * 4;
                        break;
                      }
                    }
                  }
                }
                spawnArenaPixelFx(customRelicFxId, p.x, p.y, {
                  flip: p.facing < 0,
                  element: lhElem,
                  palette: elemPalette,
                  ttl: RELIC_HITBOX_SPEC['LH-03'].durationSec,
                  owner: CELL_OWNER_PLAYER,
                });
                sim.combatZones.push({
                  id: `relic-lh03-${Date.now()}`,
                  kind: 'RELIC',
                  fromPlayer: true,
                  relicForm: 'LH-03',
                  element: lhElem,
                  colorHex: elemHex,
                  originX: p.x,
                  originY: p.y,
                  aimAngle: p.facing === 1 ? 0 : Math.PI,
                  facing: p.facing,
                  elapsed: 0,
                  duration: RELIC_HITBOX_SPEC['LH-03'].durationSec,
                  tickTimer: 0,
                  tickInterval: 0.22,
                  pillarTopY: topY,
                  pillarBottomY: bottomY,
                });
              } else {
                // LH-04 Screen-Wrapping Javelin Bolt
                const startX = p.x + p.facing * 26;
                const startY = p.y - 6;
                spawnArenaPixelFx(customRelicFxId, p.x, p.y, {
                  flip: p.facing < 0,
                  element: lhElem,
                  palette: elemPalette,
                  ttl: RELIC_HITBOX_SPEC['LH-04'].durationSec,
                  owner: CELL_OWNER_PLAYER,
                });
                sim.combatZones.push({
                  id: `relic-lh04-${Date.now()}`,
                  kind: 'RELIC',
                  fromPlayer: true,
                  relicForm: 'LH-04',
                  element: lhElem,
                  colorHex: elemHex,
                  originX: startX,
                  originY: startY,
                  aimAngle: p.facing === 1 ? 0 : Math.PI,
                  facing: p.facing,
                  elapsed: 0,
                  duration: RELIC_HITBOX_SPEC['LH-04'].durationSec,
                  tickTimer: 0,
                  tickInterval: 0.08,
                  javelinX: startX,
                  javelinY: startY,
                  javelinVx: p.facing * RELIC_HITBOX_SPEC['LH-04'].speedArenaPerSec,
                });
              }
            }
          }

          // Continuous LH-02 Orbiting Satellite Cellular Emission & Hitbox Damage while active
          if (p.orbTimer > 0 && sim.playerLoadout) {
            const lhElem = sim.playerLoadout.leftHandElement;
            const gemEntry = Object.values(GEM_CATALOG).find((g) => g.element === lhElem);
            const elemHex = gemEntry?.hex ?? '#c084fc';
            const dScale = calculateDragonScale(sim.playerDragon.level);
            sandMatrix.emitLeftHandRelic({
              form: 'LH-02',
              element: lhElem,
              arenaX: p.x,
              arenaY: p.y,
              facing: p.facing,
              dragonScale: dScale,
              animTime: sim.animTime,
              owner: CELL_OWNER_PLAYER,
            });

            if (p.orbTickTimer <= 0) {
              if (ed && ed.hp > 0) {
                const hitEd = evaluateRelicAbilityHitbox({
                  form: 'LH-02',
                  originX: p.x,
                  originY: p.y,
                  facing: p.facing,
                  dragonScale: dScale,
                  animTime: sim.animTime,
                  targetX: ed.x,
                  targetY: ed.y,
                  targetRadius: 28 * calculateDragonScale(ed.entity.level),
                });
                if (hitEd) {
                  p.orbTickTimer = 0.28;
                  const res = calculateElementalCombatDamage({
                    baseDamage: RELIC_HITBOX_SPEC['LH-02'].baseDamage,
                    attackerLevel: sim.playerDragon.level,
                    attackElement: lhElem,
                    defenderColor: ed.entity.color,
                    defenderLoadout: ed.loadout,
                  });
                  applyCombatHitToEnemyDragon(
                    res.finalDamage,
                    res.poiseDamage,
                    res.statusApplied,
                    res.isSuperEffective,
                    `ORB (${lhElem.toUpperCase()})`,
                    elemHex,
                    lhElem
                  );
                }
              }
              for (const mon of sim.monsters) {
                if (mon.isStunnedEgg || mon.hp <= 0) continue;
                const hitMon = evaluateRelicAbilityHitbox({
                  form: 'LH-02',
                  originX: p.x,
                  originY: p.y,
                  facing: p.facing,
                  dragonScale: dScale,
                  animTime: sim.animTime,
                  targetX: mon.x,
                  targetY: mon.y,
                  targetRadius: 22,
                });
                if (hitMon) {
                  p.orbTickTimer = 0.28;
                  const res = calculateElementalCombatDamage({
                    baseDamage: RELIC_HITBOX_SPEC['LH-02'].baseDamage + 6,
                    attackerLevel: sim.playerDragon.level,
                    attackElement: lhElem,
                    defenderColor: mon.entity.primaryColor,
                    defenderLoadout: null,
                  });
                  applyCombatHitToMonster(
                    mon,
                    res.finalDamage,
                    res.isSuperEffective,
                    'ORB',
                    elemHex
                  );
                }
              }
            }
          }

          const isEggEscaping = Boolean(
            sim.eggEscape && sim.eggEscape.phase === 'ESCAPING'
          );

          if (p.staggerTimer <= 0) {
            if (isEggEscaping && bodySpec.isNoble) {
              // Side-Scrolling Flappy Corridor Steering for Noble Dragons (smooth forward pitch, no backward wall-trap)
              const climbHeld =
                sim.keysHeld.has('KeyW') ||
                sim.keysHeld.has('ArrowUp') ||
                sim.keysHeld.has('Space');
              const diveHeld =
                sim.keysHeld.has('KeyS') || sim.keysHeld.has('ArrowDown');
              const desiredPitch = climbHeld ? -0.62 : diveHeld ? 0.62 : 0;
              p.pitchAngle += (desiredPitch - p.pitchAngle) * Math.min(1, 7.5 * dt);
              p.pitchAngle = Math.max(-0.85, Math.min(0.85, p.pitchAngle));
              const corrAccelX = 520 * agilityMult;
              if (leftHeld) p.vx -= corrAccelX * dt;
              else if (rightHeld) p.vx += corrAccelX * dt;
              else p.vx *= Math.pow(0.9, dt * 60);
              p.vx = Math.max(-240, Math.min(260, p.vx));
              const vertSpeed =
                physicsTuning.nobleLoopSpeed * propSpec.flapLiftMod * agilityMult;
              p.vy = Math.sin(p.pitchAngle) * vertSpeed * 1.15;
              p.facing = 1;
            } else if (bodySpec.isNoble) {
              // Noble Loop-Flight Physics Formula (Snake.io continuous 360-degree path steering)
              const turnRate = physicsTuning.nobleTurnRate * agilityMult;
              if (leftHeld) p.pitchAngle -= turnRate * dt;
              if (rightHeld) p.pitchAngle += turnRate * dt;
              // Soft boundary auto-bank so loop dragons gracefully arc away from ceiling/floor
              if (!leftHeld && !rightHeld) {
                if (p.y < 95 && Math.sin(p.pitchAngle) < 0) {
                  p.pitchAngle += (Math.cos(p.pitchAngle) >= 0 ? 1 : -1) * turnRate * 0.75 * dt;
                } else if (p.y > H - 125 && Math.sin(p.pitchAngle) > 0) {
                  p.pitchAngle -= (Math.cos(p.pitchAngle) >= 0 ? 1 : -1) * turnRate * 0.85 * dt;
                }
              }
              const thrustHeld =
                sim.keysHeld.has('KeyW') ||
                sim.keysHeld.has('ArrowUp') ||
                sim.keysHeld.has('Space');
              const speed =
                physicsTuning.nobleLoopSpeed *
                propSpec.flapLiftMod *
                agilityMult *
                (thrustHeld ? 1.25 : 0.85);
              p.vx = Math.cos(p.pitchAngle) * speed;
              p.vy = Math.sin(p.pitchAngle) * speed + physicsTuning.gravity * 0.08 * dt;
              p.facing = Math.cos(p.pitchAngle) >= 0 ? 1 : -1;
            } else {
              // Common Flap-Flight Physics Formula
              const accel = 580 * agilityMult;
              if (leftHeld) {
                p.vx -= accel * dt;
                if (!isEggEscaping) p.facing = -1;
              }
              if (rightHeld) {
                p.vx += accel * dt;
                p.facing = 1;
              }
              if (flapJustPressed) {
                p.vy = -physicsTuning.flapImpulse * propSpec.flapLiftMod * agilityMult;
                p.flapPhase += 1.6;
                p.squashX = 0.86;
                p.squashY = 1.16;
                soundEngine.playFlap();
              }
              const grav =
                physicsTuning.gravity * envSpec.gravityMod * (isEggEscaping ? 0.82 : 1.0);
              p.vy += grav * dt;
              p.vx *= Math.pow(physicsTuning.glideDrag, dt * 60);
              if (isEggEscaping) {
                p.facing = 1;
                p.pitchAngle = Math.atan2(p.vy * 0.25, 220);
              } else {
                p.pitchAngle = Math.atan2(p.vy * 0.25, p.facing * 200);
              }
            }
          }

          // Cellular Environment Forces: Thermal Updrafts (ENV-01 / ENV-03 / ENV-P01) & Crosswind Gusts (ENV-03)
          const pGridMat = sandMatrix.getMat(Math.round(p.x / 4), Math.round(p.y / 4));
          if (pGridMat === CellMat.ThermalUpdraft || pGridMat === CellMat.WindPlume) {
            p.vy -= 210 * dt;
          }
          if (sandMatrix.windVx !== 0) {
            const pMass = calculateDragonMass(
              sim.playerDragon.body,
              sim.playerDragon.color,
              sim.playerDragon.level
            );
            const windResistance = Math.max(0.35, 32 / Math.max(20, pMass));
            p.vx += sandMatrix.windVx * windResistance * 0.45 * dt;
          }

          p.flapPhase += (Math.abs(p.vx) * 0.03 + (isEggEscaping ? 6.5 : 4)) * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;

          // Classic Joust Horizontal Screen Wrap (or Smooth Side-Scrolling Flight Corridor during Flappy Egg Escape!)
          if (isEggEscaping && sim.eggEscape) {
            // Soft aerodynamic screen corridor (no jarring invisible wall — pushing right accelerates the side-scroll!)
            const minX = 115;
            const maxX = W - 135;
            if (p.x < minX) {
              p.x = minX;
              if (p.vx < 0) p.vx *= 0.25;
            } else if (p.x > maxX) {
              p.x = maxX;
              if (p.vx > 0) p.vx *= 0.25;
            }
            // Gently center forward momentum if flying deep into right side so player sees upcoming obstacles
            if (p.x > 640 && !rightHeld) {
              p.vx -= 140 * dt;
            }
            p.facing = 1;

            // Step Flappy-Style Side-Scrolling Escape Gauntlet!
            const scrollMult =
              1.0 +
              (rightHeld ? 0.3 : leftHeld ? -0.2 : 0) +
              Math.max(0, (p.x - 420) / 1400);
            const escRes = stepEggEscapeScroll(sim.eggEscape, {
              dt,
              playerX: p.x,
              playerY: p.y,
              playerRadius: Math.round(
                14 * Math.min(1.15, calculateDragonScale(sim.playerDragon.level))
              ),
              arenaH: H,
              motherAlive: Boolean(ed && ed.hp > 0),
              scrollSpeedMultiplier: scrollMult,
            });
            sim.lastEggEscapeStep = escRes;

            // Scroll the cellular falling-sand matrix, loose nest pickups, non-following PixelFX & Noble serpentine wake leftward!
            if (escRes.deltaScrollPx > 0) {
              sim.eggScrollSandAccum += escRes.deltaScrollPx;
              const shiftCols = Math.floor(sim.eggScrollSandAccum / 4);
              if (shiftCols > 0) {
                sim.eggScrollSandAccum -= shiftCols * 4;
                sandMatrix.scrollArenaSandLeft(shiftCols);
                for (let bIdx = sim.activeReactionBursts.length - 1; bIdx >= 0; bIdx--) {
                  sim.activeReactionBursts[bIdx].sandX -= shiftCols;
                  if (sim.activeReactionBursts[bIdx].sandX < -16) {
                    sim.activeReactionBursts.splice(bIdx, 1);
                  }
                }
              }
              shiftSerpentineHistory(p.serpentineHistory, -escRes.deltaScrollPx * 0.55, 0);

              for (let i = sim.pickups.length - 1; i >= 0; i--) {
                sim.pickups[i].x -= escRes.deltaScrollPx;
                if (sim.pickups[i].x < -80) {
                  sim.pickups.splice(i, 1);
                }
              }
              for (const item of activePixelFxRef.current) {
                if (!item.isWeatherFx && !item.followTarget && item.fx.options.x !== undefined) {
                  item.fx.options.x -= escRes.deltaScrollPx / 4;
                }
              }
              for (const pop of sim.damagePopups) {
                pop.x -= escRes.deltaScrollPx * 0.35;
              }
            }

            // Emit atmospheric biome sparks/drips from visible pillar lips (visual telegraph only, never lethal sand)
            sim.eggGapHazardTimer -= dt;
            if (sim.eggGapHazardTimer <= 0 && sim.eggStealConfig) {
              sim.eggGapHazardTimer = 0.2;
              const dripColor = sim.eggStealConfig.biomeSetup.columnHighlightHex;
              for (const gate of sim.eggEscape.obstacles) {
                if (gate.x < -30 || gate.x > W + 30) continue;
                const gapTop = gate.gapCenterY - gate.gapHeight * 0.5;
                const gapBottom = gate.gapCenterY + gate.gapHeight * 0.5;
                const lipX = gate.x + (Math.random() - 0.5) * (gate.width * 0.55);
                spawnParticles(lipX, gapTop + 2, dripColor, 2, 48);
                if (Math.random() < 0.55) {
                  spawnParticles(lipX, gapBottom - 2, dripColor, 2, 42);
                }
              }
            }

            if (escRes.hitObstacle) {
              p.vx = escRes.bounceVx;
              p.vy = escRes.bounceVy;
              if (p.spawnInvulnTimer <= 0) {
                p.hp = Math.max(0, p.hp - escRes.damage);
                p.hitFlashTimer = 0.35;
                sim.shakeTrauma = Math.max(sim.shakeTrauma, 0.38);
                soundEngine.playClash(false);
                spawnParticles(
                  p.x + 18,
                  p.y,
                  sim.eggStealConfig?.biomeSetup.columnHighlightHex ?? '#fb923c',
                  14,
                  180
                );
                spawnArenaPixelFx('impacts/hit-spark', p.x + 16, p.y);
                spawnDamagePopup(
                  p.x,
                  p.y - 26,
                  `-${escRes.damage} PILLAR GRAZE`,
                  '#f87171'
                );
                if (sim.eggStealConfig) {
                  sandMatrix.spawnPhysicalSpriteDebris(
                    p.x + 16,
                    p.y,
                    sim.eggStealConfig.biomeSetup.gapHazardMaterial,
                    hex(sim.eggStealConfig.biomeSetup.columnHighlightHex),
                    8,
                    120,
                    CELL_OWNER_PLAYER
                  );
                }
              }
            }

            if (escRes.justClearedGate) {
              sim.xpEarned += 12;
              spawnDamagePopup(p.x, p.y - 30, '+12 XP GATE CLEARED!', '#4ade80');
            }

            if (escRes.justEscaped) {
              sim.xpEarned += EGG_RARITY_ESCAPE_CONFIG[sim.eggEscape.rarity].bonusXp;
              sim.victoryCountdownTimer = 1.6;
              soundEngine.playCrownDrop();
              spawnArenaPixelFx('ui/achievement', p.x, p.y);
              spawnArenaPixelFx('spawn/spawn-portal', p.x + 28, p.y);
              spawnDamagePopup(
                p.x,
                p.y - 36,
                'ESCAPED WITH THE STOLEN DRAGON EGG!',
                '#4ade80'
              );
            }
          } else if (sim.eggEscape && sim.eggEscape.phase === 'ESCAPED') {
            p.x = Math.max(115, Math.min(W - 115, p.x));
            p.facing = 1;
          } else {
            if (p.x < 0) {
              p.x += W;
              shiftSerpentineHistory(p.serpentineHistory, W, 0);
            }
            if (p.x > W) {
              p.x -= W;
              shiftSerpentineHistory(p.serpentineHistory, -W, 0);
            }
          }

          // Top boundary: clamp
          if (p.y < 24) {
            p.y = 24;
            p.vy = Math.max(0, p.vy);
          }

          // Advance Snake.io breadcrumb history along actual head trajectory
          const headHeading = bodySpec.isNoble
            ? p.pitchAngle
            : Math.atan2(p.vy, p.vx || p.facing * 150);
          advanceSerpentineHistory(p.serpentineHistory, p.x, p.y, headHeading);

          // Emit Noble Aura Wake (W-A01..W-A04) into Cellular Sand Matrix + Custom PixelFX Wake
          if (bodySpec.isNoble) {
            sandMatrix.emitNobleAuraWake({
              arenaX: p.x - Math.cos(headHeading) * 18,
              arenaY: p.y - Math.sin(headHeading) * 18,
              propulsion: sim.playerDragon.propulsion,
              primaryColor: sim.playerDragon.color,
              secondaryColor: sim.playerDragon.secondaryColor ?? sim.playerDragon.dormantColor,
              owner: CELL_OWNER_PLAYER,
            });
            if (p.auraFxTimer <= 0) {
              p.auraFxTimer = 0.55;
              const auraFxId = (NOBLE_AURA_PIXELFX as Record<string, string>)[
                sim.playerDragon.propulsion
              ];
              if (auraFxId) {
                spawnArenaPixelFx(
                  auraFxId,
                  p.x - Math.cos(headHeading) * 20,
                  p.y - Math.sin(headHeading) * 20,
                  {
                    flip: p.facing < 0,
                    colorSlot: sim.playerDragon.color,
                    secondaryColorSlot:
                      sim.playerDragon.secondaryColor ?? sim.playerDragon.dormantColor,
                    owner: CELL_OWNER_PLAYER,
                  }
                );
              }
            }
          }

          // Ledge Collisions (checked against Cellular Sand Terrain so shattered CrackedBasalt & phased CloudLedges open up!)
          let onLedge = false;
          let onSlipperyIce = false;
          for (const ledge of ledges) {
            if (
              p.vy >= 0 &&
              p.x >= ledge.x - 14 &&
              p.x <= ledge.x + ledge.w + 14 &&
              p.y + 16 >= ledge.y &&
              p.y + 16 <= ledge.y + ledge.h + 14
            ) {
              const footGx = Math.round(p.x / 4);
              const footGy = Math.round((ledge.y + 4) / 4);
              const cellUnderFoot = sandMatrix.getMat(footGx, footGy);
              const stillSolid =
                !ledge.cracked ||
                sandMatrix.isSolidTerrain(footGx, footGy) ||
                sandMatrix.isSolidTerrain(footGx - 2, footGy) ||
                sandMatrix.isSolidTerrain(footGx + 2, footGy);

              if (stillSolid) {
                if (p.vy > 130) {
                  const isHeavyChopper =
                    sim.playerDragon.body === 'X-C01' ||
                    sim.playerDragon.body === 'X-N04';
                  sandMatrix.triggerTerrainImpactShockwave(
                    p.x,
                    ledge.y + 4,
                    8,
                    isHeavyChopper
                  );
                }
                p.y = ledge.y - 16;
                p.vy = 0;
                onSlipperyIce =
                  cellUnderFoot === CellMat.RimeIce ||
                  sim.environmentId === 'ENV-02';
                p.vx *= onSlipperyIce ? 0.96 : 0.85;
                onLedge = true;
                break;
              }
            }
          }

          // Floor Hazard Bounce / Damage + PixelFX Hazard Burst + Falling-Sand Splash
          if (p.y > H - 56) {
            p.y = H - 56;
            p.vy = isEggEscaping ? -245 : -210;
            const canTakeFloorDmg =
              sim.environmentId !== 'ENV-05' &&
              sim.playerDragon.color !== 'Y-M01' &&
              sim.playerDragon.color !== 'Y-M03' &&
              (!isEggEscaping || (p.spawnInvulnTimer <= 0 && p.hitFlashTimer <= 0));
            if (canTakeFloorDmg) {
              const floorDmg = isEggEscaping ? 5 : 12;
              p.hp = Math.max(0, p.hp - floorDmg);
              p.hitFlashTimer = isEggEscaping ? 0.55 : 0.12;
              sim.shakeTrauma = isEggEscaping ? 0.22 : 0.35;
              spawnParticles(p.x, p.y, envSpec.hazardHex, 10);
              if (isEggEscaping) {
                spawnDamagePopup(p.x, p.y - 22, `-${floorDmg} FLOOR SCORCH`, '#fb923c');
              } else {
                sandMatrix.spawnPhysicalSpriteDebris(
                  p.x,
                  H - 48,
                  sim.environmentId === 'ENV-04' ? CellMat.VenomAcid : CellMat.Fire,
                  hex(envSpec.hazardHex),
                  12,
                  140,
                  CELL_OWNER_NEUTRAL
                );
              }
              spawnArenaPixelFx(
                ENVIRONMENT_PIXELFX[sim.environmentId].hazardFxId,
                p.x,
                H - 48
              );
            }
          }

          // Reusable Instant Swallow Helpers (triggered by single button press [S]/[Down]/[E])
          const swallowPickupByIndex = (idx: number): boolean => {
            if (idx < 0 || idx >= sim.pickups.length) return false;
            const pk = sim.pickups[idx];
            if (pk.armedNova) return false;

            if (pk.isFloatingCrown && pk.crownId) {
              p.claimedCrownId = pk.crownId;
              sim.pickups.splice(idx, 1);
              p.eatAnimTimer = 0.24;
              soundEngine.playCrownDrop();
              spawnDamagePopup(p.x, p.y - 28, 'CROWN CLAIMED!', '#facc15');
              spawnParticles(p.x, p.y, '#facc15', 18);
              spawnArenaPixelFx('ui/achievement', p.x, p.y);
              return true;
            }

            const cap = calculateStomachCapacity(sim.playerDragon);
            const curW = calculateStomachCargoWeight(p.cargo);
            const isQuestEgg = pk.item.kind === 'DRAGON_EGG';
            if (isQuestEgg || curW + pk.item.weight <= cap) {
              p.cargo.push(pk.item);
              sim.pickups.splice(idx, 1);
              p.eatAnimTimer = 0.24;
              soundEngine.playGulp();
              if (pk.item.kind === 'DRAGON_EGG') {
                const escMeters = EGG_RARITY_ESCAPE_CONFIG[pk.item.rarity].escapeDistanceMeters;
                if (sim.eggEscape && sim.eggEscape.phase === 'NEST') {
                  const motherAlive = Boolean(sim.enemyDragon && sim.enemyDragon.hp > 0);
                  sim.eggEscape = triggerEggSnatchEscape(sim.eggEscape, {
                    motherAlive,
                    arenaW: W,
                    arenaH: H,
                    seed: session.hexQ * 31 + session.hexR * 17,
                  });
                  sim.eggScrollSandAccum = 0;
                  sim.eggGapHazardTimer = 0.15;
                  sim.lastEggEscapeStep = null;
                  // Clear static nest ledges, stray enemy breath zones, and nest wingmen to open the escape corridor!
                  sandMatrix.initBiomeArena(sim.environmentId, []);
                  sim.combatZones = sim.combatZones.filter((z) => z.fromPlayer);
                  sim.monsters = [];
                  const prevX = p.x;
                  p.x = Math.min(420, Math.max(280, p.x));
                  shiftSerpentineHistory(p.serpentineHistory, p.x - prevX, 0);
                  p.facing = 1;
                  p.vx = Math.max(40, p.vx);
                  p.vy = Math.min(0, p.vy);
                  p.pitchAngle = 0;
                  p.staggerTimer = 0;
                  // Launch grace period + adrenaline rally heal so snatching the egg after a nest brawl is always survivable
                  p.spawnInvulnTimer = Math.max(p.spawnInvulnTimer, 1.8);
                  p.hp = Math.min(
                    p.maxHp,
                    Math.max(Math.round(p.maxHp * 0.45), p.hp + Math.round(p.maxHp * 0.25))
                  );
                  if (motherAlive && sim.enemyDragon) {
                    const prevEdX = sim.enemyDragon.x;
                    sim.enemyDragon.x = Math.max(84, p.x - 235);
                    sim.enemyDragon.y = Math.max(100, Math.min(H - 120, p.y - 12));
                    sim.enemyDragon.facing = 1;
                    sim.enemyDragon.pitchAngle = 0;
                    sim.enemyDragon.breathCooldown = Math.max(sim.enemyDragon.breathCooldown, 3.2);
                    shiftSerpentineHistory(
                      sim.enemyDragon.serpentineHistory,
                      sim.enemyDragon.x - prevEdX,
                      0
                    );
                    spawnDamagePopup(
                      p.x,
                      p.y - 36,
                      `EGG SNATCHED! MOTHER CHASING (${escMeters}m ESCAPE)!`,
                      '#f43f5e'
                    );
                  } else {
                    spawnDamagePopup(
                      p.x,
                      p.y - 36,
                      `EGG SECURED! FLY THE ${escMeters}m GAUNTLET TO ESCAPE!`,
                      '#38bdf8'
                    );
                  }
                  spawnArenaPixelFx('ui/achievement', p.x, p.y);
                } else {
                  spawnDamagePopup(p.x, p.y - 26, `+ ${pk.item.name}`, '#facc15');
                }
              } else if (pk.item.kind === 'ROAST_LAMB') {
                p.hp = Math.min(p.maxHp, p.hp + 16);
                spawnDamagePopup(p.x, p.y - 26, '+16 HP ROAST LAMB!', '#fbbf24');
              } else if (pk.item.kind === 'SHEEP') {
                p.hp = Math.min(p.maxHp, p.hp + 8);
                spawnDamagePopup(p.x, p.y - 26, '+8 HP FLEECE SHEEP!', '#4ade80');
              } else if (pk.item.kind === 'GEM') {
                spawnDamagePopup(
                  p.x,
                  p.y - 26,
                  'GEM SWALLOWED (Q = NOVA!)',
                  GEM_CATALOG[pk.item.gemId].hex
                );
              } else if (pk.item.kind === 'ROYAL') {
                spawnDamagePopup(
                  p.x,
                  p.y - 28,
                  `♛ CAPTURED ${pk.item.name.toUpperCase()}! (RETURN TO LAIR)`,
                  '#facc15'
                );
                spawnParticles(p.x, p.y, '#facc15', 16, 150);
              } else {
                spawnDamagePopup(p.x, p.y - 26, `+ ${pk.item.name}`, '#4ade80');
              }
              spawnParticles(p.x, p.y, '#4ade80', 10);
              spawnArenaPixelFx('pickups/collect-burst', p.x, p.y);
              return true;
            } else {
              spawnDamagePopup(p.x, p.y - 26, 'STOMACH FULL! [Q] JETTISON', '#f87171');
              return false;
            }
          };

          const swallowStunnedMonsterByIndex = (idx: number): boolean => {
            if (idx < 0 || idx >= sim.monsters.length) return false;
            const mon = sim.monsters[idx];
            if (!mon.isStunnedEgg) return false;
            const cap = calculateStomachCapacity(sim.playerDragon);
            const curW = calculateStomachCargoWeight(p.cargo);
            if (curW + mon.entity.weight <= cap) {
              p.cargo.push({
                id: `cap-${mon.entity.id}`,
                kind: 'MONSTER',
                monster: mon.entity,
                name: `Captured ${mon.entity.name}`,
                weight: mon.entity.weight,
              });
              sim.monsters.splice(idx, 1);
              p.eatAnimTimer = 0.24;
              soundEngine.playGulp();
              spawnDamagePopup(p.x, p.y - 26, `CAPTURED ${mon.entity.name}!`, '#c084fc');
              spawnParticles(p.x, p.y, '#a855f7', 14);
              spawnArenaPixelFx('pickups/collect-burst', p.x, p.y);
              return true;
            } else {
              spawnDamagePopup(p.x, p.y - 26, 'STOMACH FULL! [Q] JETTISON', '#f87171');
              return false;
            }
          };

          // Instant Single-Button Item Pickup & Floating Crown Grab ([S] / [ArrowDown] / [E])
          // Works smoothly on ledges AND mid-air; Fast-Gulp perks expand grab reach from 96px to 116px!
          const fastGulp =
            headSpec.fastGulp ||
            (sim.playerLoadout && ARMOUR_CATALOG[sim.playerLoadout.armour].fastGulp);
          const pickupReachPx = fastGulp ? 116 : 96;
          p.eatAnimTimer = Math.max(0, p.eatAnimTimer - dt);
          p.isCrouching = p.eatAnimTimer > 0;
          p.gulpTimer = 0;

          if (eatJustPressed) {
            const target = findBestInstantPickupTarget({
              playerX: p.x,
              playerY: p.y,
              arenaW: W,
              reachPx: pickupReachPx,
              pickups: sim.pickups,
              monsters: sim.monsters,
            });
            if (target) {
              if (target.kind === 'PICKUP') {
                swallowPickupByIndex(target.index);
              } else {
                swallowStunnedMonsterByIndex(target.index);
              }
            }
          }

          // Active WP-02 Warbow: Auto-Targeting Little Sand Arrows ([Auto] or [C] / [K] / Click)
          const hasBow = sim.playerLoadout?.weapon === 'WP-02';
          const hookAnchorX = p.x + p.facing * 12;
          const hookAnchorY = p.y - 6;

          if (hasBow || p.bow.arrows.length > 0) {
            const ptr = hasBow ? sim.pendingHookPointer : null;
            if (hasBow && sim.pendingHookPointer !== null) {
              sim.pendingHookPointer = null;
            }
            const edBowRef =
              ed && ed.hp > 0
                ? {
                    x: ed.x,
                    y: ed.y,
                    vx: ed.vx,
                    vy: ed.vy,
                    hp: ed.hp,
                    radius: 26 * calculateDragonScale(ed.entity.level),
                  }
                : null;
            const monBowRefs = sim.monsters.map((m) => ({
              id: m.entity.id,
              x: m.x,
              y: m.y,
              vx: m.vx,
              vy: m.vy,
              hp: m.hp,
              isStunnedEgg: m.isStunnedEgg,
            }));

            const sampleArrowLocalWind = (ax: number, ay: number) => {
              const mat = sandMatrix.getMat(Math.round(ax / 4), Math.round(ay / 4));
              if (mat === CellMat.ThermalUpdraft || mat === CellMat.WindPlume) {
                return { vx: sandMatrix.windVx * 18, vy: -360 };
              }
              return { vx: 0, vy: 0 };
            };

            const bowEvents = stepBow({
              bow: p.bow,
              dt,
              anchorX: hookAnchorX,
              anchorY: hookAnchorY,
              facing: p.facing,
              arenaW: W,
              arenaH: H,
              enemyDragon: edBowRef,
              monsters: monBowRefs,
              autoFireEnabled: hasBow && !sim.betweenWaves && sim.startCountdownTimer <= 0,
              manualTrigger: hasBow && (hookJustPressed || ptr !== null),
              pointerX: ptr?.x,
              pointerY: ptr?.y,
              disableHorizontalWrap: isEggEscaping,
              windVx: sandMatrix.windVx,
              localWindAtArena: sampleArrowLocalWind,
              isSolidTerrainAtArena: (ax, ay) =>
                sandMatrix.isSolidTerrain(Math.round(ax / 4), Math.round(ay / 4)),
            });

            if (bowEvents.firedArrow) {
              soundEngine.playFlap();
              spawnArenaPixelFx(WEAPON_PIXELFX['WP-02'], bowEvents.firedArrow.x, bowEvents.firedArrow.y, {
                flip: Math.cos(bowEvents.firedArrow.angle) < 0,
                weaponMaterial: sim.playerLoadout?.weaponMaterial,
                owner: CELL_OWNER_PLAYER,
              });
            }

            if (bowEvents.struckEnemyDragonCount > 0 && ed && ed.hp > 0) {
              const matMult = sim.playerLoadout?.weaponMaterial
                ? MATERIAL_CATALOG[sim.playerLoadout.weaponMaterial].powerMultiplier
                : 1.0;
              const arrowDmg = Math.max(
                3,
                Math.round(
                  (WEAPON_CATALOG['WP-02'].baseDamage * 0.55 + sim.playerDragon.level * 0.85) *
                    matMult
                )
              );
              const gearMat = materialSlotToGearCellMat(
                sim.playerLoadout?.weaponMaterial ?? 'MAT-02'
              );
              for (const imp of bowEvents.enemyImpacts) {
                soundEngine.playClash(true);
                spawnArenaPixelFx('impacts/hit-spark', imp.x, imp.y);
                sandMatrix.spawnPhysicalSpriteDebris(
                  imp.x,
                  imp.y,
                  gearMat,
                  hex('#fde047'),
                  6,
                  120,
                  CELL_OWNER_PLAYER
                );
                applyCombatHitToEnemyDragon(
                  arrowDmg,
                  4,
                  undefined,
                  false,
                  'SAND ARROW',
                  '#38bdf8',
                  'Metal'
                );
              }
            }

            for (const mId of bowEvents.struckMonsterIds) {
              const mon = sim.monsters.find((m) => m.entity.id === mId);
              if (mon && !mon.isStunnedEgg && mon.hp > 0) {
                const matMult = sim.playerLoadout?.weaponMaterial
                  ? MATERIAL_CATALOG[sim.playerLoadout.weaponMaterial].powerMultiplier
                  : 1.0;
                const arrowMonDmg = Math.max(
                  5,
                  Math.round((7 + sim.playerDragon.level * 1.0) * matMult)
                );
                soundEngine.playClash(true);
                spawnArenaPixelFx('impacts/hit-spark', mon.x, mon.y);
                sandMatrix.spawnPhysicalSpriteDebris(
                  mon.x,
                  mon.y,
                  materialSlotToGearCellMat(sim.playerLoadout?.weaponMaterial ?? 'MAT-02'),
                  hex('#38bdf8'),
                  5,
                  110,
                  CELL_OWNER_PLAYER
                );
                applyCombatHitToMonster(mon, arrowMonDmg, false, 'ARROW', '#38bdf8');
              }
            }

            for (const imp of bowEvents.terrainImpacts) {
              spawnParticles(imp.x, imp.y, '#fde047', 4, 80);
              sandMatrix.spawnPhysicalSpriteDebris(
                imp.x,
                imp.y,
                materialSlotToGearCellMat(sim.playerLoadout?.weaponMaterial ?? 'MAT-02'),
                hex('#e2e8f0'),
                4,
                75,
                CELL_OWNER_PLAYER
              );
            }

            // Check Player Warbow arrows grazing an unshielded Royal defender -> trigger Magic Royal Shield!
            for (let ai = p.bow.arrows.length - 1; ai >= 0; ai--) {
              const arr = p.bow.arrows[ai];
              for (const pk of sim.pickups) {
                if (pk.item.kind !== 'ROYAL' || pk.royalShielded) continue;
                if (Math.hypot(wrapDeltaX(arr.x, pk.x, W), pk.y - arr.y) <= 24) {
                  activateRoyalShield(pk);
                  p.bow.arrows.splice(ai, 1);
                  break;
                }
              }
            }
          }

          // Enemy WP-02 Warbow: Auto-Aiming Ballistic Sand Arrows against Player
          if (
            ed &&
            ed.hp > 0 &&
            (ed.loadout?.weapon === 'WP-02' || ed.bow.arrows.length > 0)
          ) {
            const edBowAnchorX = ed.x + ed.facing * 12;
            const edBowAnchorY = ed.y - 6;
            const edBowEvents = stepBow({
              bow: ed.bow,
              dt,
              anchorX: edBowAnchorX,
              anchorY: edBowAnchorY,
              facing: ed.facing,
              arenaW: W,
              arenaH: H,
              enemyDragon: {
                x: p.x,
                y: p.y,
                vx: p.vx,
                vy: p.vy,
                hp: p.hp,
                radius: 24 * calculateDragonScale(sim.playerDragon.level),
              },
              monsters: [],
              autoFireEnabled:
                ed.loadout?.weapon === 'WP-02' &&
                !isEggEscaping &&
                sim.startCountdownTimer <= 0,
              disableHorizontalWrap: isEggEscaping,
              windVx: sandMatrix.windVx,
              localWindAtArena: (ax, ay) => {
                const mat = sandMatrix.getMat(Math.round(ax / 4), Math.round(ay / 4));
                if (mat === CellMat.ThermalUpdraft || mat === CellMat.WindPlume) {
                  return { vx: sandMatrix.windVx * 18, vy: -360 };
                }
                return { vx: 0, vy: 0 };
              },
              isSolidTerrainAtArena: (ax, ay) =>
                sandMatrix.isSolidTerrain(Math.round(ax / 4), Math.round(ay / 4)),
            });
            if (edBowEvents.firedArrow) {
              spawnArenaPixelFx(WEAPON_PIXELFX['WP-02'], edBowEvents.firedArrow.x, edBowEvents.firedArrow.y, {
                flip: Math.cos(edBowEvents.firedArrow.angle) < 0,
                weaponMaterial: ed.loadout?.weaponMaterial,
                owner: CELL_OWNER_ENEMY,
              });
            }
            if (edBowEvents.struckEnemyDragonCount > 0) {
              const edArrowDmg = Math.max(3, Math.round(4 + ed.entity.level * 0.75));
              for (const imp of edBowEvents.enemyImpacts) {
                soundEngine.playClash(false);
                spawnArenaPixelFx('impacts/hit-spark', imp.x, imp.y);
                applyCombatHitToPlayer(
                  edArrowDmg,
                  4,
                  2,
                  undefined,
                  'ENEMY ARROW',
                  '#fb923c'
                );
              }
            }
            for (const imp of edBowEvents.terrainImpacts) {
              spawnParticles(imp.x, imp.y, '#fb923c', 3, 65);
            }
          }

          // Active WP-03 Warhammer: 360° Spin & Auto-Targeting Returning Projectile!
          const hasWarhammer = sim.playerLoadout?.weapon === 'WP-03';
          if (hasWarhammer || p.warhammer.phase !== 'IDLE') {
            const manualHammerTrigger =
              hasWarhammer && (hookJustPressed || sim.pendingHookPointer !== null);
            if (hasWarhammer && sim.pendingHookPointer !== null) {
              sim.pendingHookPointer = null;
            }
            const edHammerRef =
              ed && ed.hp > 0
                ? {
                    x: ed.x,
                    y: ed.y,
                    hp: ed.hp,
                    radius: 26 * calculateDragonScale(ed.entity.level),
                  }
                : null;
            const monHammerRefs = sim.monsters.map((m) => ({
              id: m.entity.id,
              x: m.x,
              y: m.y,
              hp: m.hp,
              isStunnedEgg: m.isStunnedEgg,
            }));

            const hammerEvents = stepWarhammer({
              hammer: p.warhammer,
              dt,
              anchorX: hookAnchorX,
              anchorY: hookAnchorY,
              facing: p.facing,
              arenaW: W,
              arenaH: H,
              enemyDragon: edHammerRef,
              monsters: monHammerRefs,
              manualTrigger: manualHammerTrigger,
              isSolidTerrainAtArena: (ax, ay) =>
                sandMatrix.isSolidTerrain(Math.round(ax / 4), Math.round(ay / 4)),
            });

            if (hammerEvents.startedSpin360) {
              soundEngine.playFlap();
              spawnDamagePopup(p.x, p.y - 28, 'WARHAMMER 360° SPIN!', '#fde047');
            }
            if (hammerEvents.launchedProjectile) {
              soundEngine.playRelicCast();
              spawnArenaPixelFx(WEAPON_PIXELFX['WP-03'], hookAnchorX, hookAnchorY, {
                flip: p.facing < 0,
                weaponMaterial: sim.playerLoadout?.weaponMaterial,
                owner: CELL_OWNER_PLAYER,
              });
            }
            if (hammerEvents.struckEnemyDragon && ed && ed.hp > 0) {
              const matMult =
                sim.playerLoadout?.weaponMaterial
                  ? MATERIAL_CATALOG[sim.playerLoadout.weaponMaterial].powerMultiplier
                  : 1.0;
              const hammerDmg = Math.round(
                (WEAPON_CATALOG['WP-03'].baseDamage + sim.playerDragon.level * 4) *
                  matMult
              );
              soundEngine.playClash(true);
              sim.shakeTrauma = Math.max(sim.shakeTrauma, 0.45);
              sandMatrix.triggerTerrainImpactShockwave(ed.x, ed.y, 8, true);
              spawnArenaPixelFx(WEAPON_PIXELFX['WP-03'], ed.x, ed.y, {
                flip: p.facing < 0,
                weaponMaterial: sim.playerLoadout?.weaponMaterial,
                owner: CELL_OWNER_PLAYER,
              });
              applyCombatHitToEnemyDragon(
                hammerDmg,
                52,
                'STUN',
                false,
                'WARHAMMER',
                '#fde047',
                'Metal'
              );
            }
            for (const mId of hammerEvents.struckMonsterIds) {
              const mon = sim.monsters.find((m) => m.entity.id === mId);
              if (mon && !mon.isStunnedEgg && mon.hp > 0) {
                const hammerMonDmg = 48 + sim.playerDragon.level * 4;
                soundEngine.playClash(true);
                spawnArenaPixelFx(WEAPON_PIXELFX['WP-03'], mon.x, mon.y, {
                  flip: p.facing < 0,
                  weaponMaterial: sim.playerLoadout?.weaponMaterial,
                  owner: CELL_OWNER_PLAYER,
                });
                applyCombatHitToMonster(mon, hammerMonDmg, false, 'WARHAMMER', '#fde047');
              }
            }
            if (hammerEvents.hitTerrain) {
              sandMatrix.triggerTerrainImpactShockwave(
                p.warhammer.x,
                p.warhammer.y,
                6,
                true
              );
              spawnParticles(p.warhammer.x, p.warhammer.y, '#fde047', 6, 110);
            }
            if (hammerEvents.returnedToHand) {
              spawnParticles(hookAnchorX, hookAnchorY, '#fef08a', 4, 70);
            }
            if (p.warhammer.phase !== 'IDLE') {
              for (const pk of sim.pickups) {
                if (pk.item.kind !== 'ROYAL' || pk.royalShielded) continue;
                if (
                  Math.hypot(
                    wrapDeltaX(p.warhammer.x, pk.x, W),
                    pk.y - p.warhammer.y
                  ) <= 36
                ) {
                  activateRoyalShield(pk);
                }
              }
            }
          }

          // Enemy WP-03 Warhammer 360° Spin & Auto-Targeting Returning Projectile!
          if (
            ed &&
            ed.hp > 0 &&
            (ed.loadout?.weapon === 'WP-03' || ed.warhammer.phase !== 'IDLE')
          ) {
            const edAnchorX = ed.x + ed.facing * 12;
            const edAnchorY = ed.y - 6;
            const edHammerEv = stepWarhammer({
              hammer: ed.warhammer,
              dt,
              anchorX: edAnchorX,
              anchorY: edAnchorY,
              facing: ed.facing,
              arenaW: W,
              arenaH: H,
              enemyDragon: {
                x: p.x,
                y: p.y,
                hp: p.hp,
                radius: 26 * calculateDragonScale(sim.playerDragon.level),
              },
              monsters: [],
              isSolidTerrainAtArena: (ax, ay) =>
                sandMatrix.isSolidTerrain(Math.round(ax / 4), Math.round(ay / 4)),
            });
            if (edHammerEv.startedSpin360) {
              spawnDamagePopup(ed.x, ed.y - 26, 'ENEMY HAMMER 360°!', '#fb923c');
            }
            if (edHammerEv.struckEnemyDragon) {
              soundEngine.playClash(false);
              spawnArenaPixelFx(WEAPON_PIXELFX['WP-03'], p.x, p.y, {
                flip: ed.facing < 0,
                weaponMaterial: ed.loadout?.weaponMaterial,
                owner: CELL_OWNER_ENEMY,
              });
              applyCombatHitToPlayer(22, 34, 0, 'STUN', 'WARHAMMER', '#fb923c');
            }
          }

          // --- BODY-SPECIFIC ANATOMICAL ATTACKS: RAMPANT (X-C04) FRONT CLAW & WYVERN (X-C03) REAR STINGER ---
          // 1. Player Rampant (X-C04): 4 legs standing on 2 hind legs -> Front-Leg Claw Attack on enemies ahead!
          if (sim.playerDragon.body === 'X-C04' && p.clawCooldown <= 0 && p.staggerTimer <= 0) {
            let struckWithClaws = false;
            if (ed && ed.hp > 0) {
              const clawRes = evaluateRampantClawAttack({
                attackerX: p.x,
                attackerY: p.y,
                attackerFacing: p.facing,
                attackerDragon: sim.playerDragon,
                targetX: ed.x,
                targetY: ed.y,
                targetRadius: 26 * calculateDragonScale(ed.entity.level),
                arenaW: W,
                disableHorizontalWrap: isEggEscaping,
              });
              if (clawRes.hit) {
                struckWithClaws = true;
                p.clawCooldown = clawRes.cooldownSec;
                p.clawSlashTimer = 0.36;
                ed.vx = clawRes.knockbackVx;
                ed.vy = clawRes.knockbackVy;
                soundEngine.playClash(true);
                sim.shakeTrauma = Math.max(sim.shakeTrauma, 0.35);
                spawnArenaPixelFx('impacts/hit-spark', clawRes.clawOriginX, clawRes.clawOriginY, {
                  flip: p.facing < 0,
                  owner: CELL_OWNER_PLAYER,
                });
                sandMatrix.spawnPhysicalSpriteDebris(
                  clawRes.clawOriginX,
                  clawRes.clawOriginY,
                  dragonColorToCellMat(sim.playerDragon.color),
                  hex(COLOR_CATALOG[sim.playerDragon.color].highlightHex),
                  8,
                  145,
                  CELL_OWNER_PLAYER
                );
                applyCombatHitToEnemyDragon(
                  clawRes.damage,
                  clawRes.poiseDamage,
                  undefined,
                  false,
                  'RAMPANT CLAW',
                  '#fbbf24',
                  COLOR_CATALOG[sim.playerDragon.color].element
                );
              }
            }
            if (!struckWithClaws) {
              for (const mon of sim.monsters) {
                if (mon.isStunnedEgg || mon.hp <= 0) continue;
                const clawMonRes = evaluateRampantClawAttack({
                  attackerX: p.x,
                  attackerY: p.y,
                  attackerFacing: p.facing,
                  attackerDragon: sim.playerDragon,
                  targetX: mon.x,
                  targetY: mon.y,
                  targetRadius: 20,
                  arenaW: W,
                  disableHorizontalWrap: isEggEscaping,
                });
                if (clawMonRes.hit) {
                  p.clawCooldown = clawMonRes.cooldownSec;
                  p.clawSlashTimer = 0.36;
                  mon.vx = clawMonRes.knockbackVx;
                  mon.vy = clawMonRes.knockbackVy;
                  soundEngine.playClash(true);
                  spawnArenaPixelFx('impacts/hit-spark', clawMonRes.clawOriginX, clawMonRes.clawOriginY);
                  applyCombatHitToMonster(mon, clawMonRes.damage, false, 'RAMPANT CLAW', '#fbbf24');
                  break;
                }
              }
            }
          }

          // 2. Player Wyvern (X-C03): 2 legs + long trailing tail -> Rear Tail-Stinger Attack on opponents behind!
          if (sim.playerDragon.body === 'X-C03' && p.stingerCooldown <= 0 && p.staggerTimer <= 0) {
            let struckWithStinger = false;
            if (ed && ed.hp > 0) {
              const stingerRes = evaluateWyvernStingerAttack({
                attackerX: p.x,
                attackerY: p.y,
                attackerFacing: p.facing,
                attackerDragon: sim.playerDragon,
                targetX: ed.x,
                targetY: ed.y,
                targetRadius: 26 * calculateDragonScale(ed.entity.level),
                arenaW: W,
                disableHorizontalWrap: isEggEscaping,
              });
              if (stingerRes.hit) {
                struckWithStinger = true;
                p.stingerCooldown = stingerRes.cooldownSec;
                p.stingerStrikeTimer = 0.36;
                ed.vx = stingerRes.knockbackVx;
                ed.vy = stingerRes.knockbackVy;
                soundEngine.playClash(true);
                sim.shakeTrauma = Math.max(sim.shakeTrauma, 0.32);
                spawnArenaPixelFx('impacts/hit-spark', stingerRes.stingerOriginX, stingerRes.stingerOriginY, {
                  flip: p.facing > 0,
                  owner: CELL_OWNER_PLAYER,
                });
                sandMatrix.spawnPhysicalSpriteDebris(
                  stingerRes.stingerOriginX,
                  stingerRes.stingerOriginY,
                  CellMat.VenomAcid,
                  hex('#a3e635'),
                  8,
                  140,
                  CELL_OWNER_PLAYER
                );
                applyCombatHitToEnemyDragon(
                  stingerRes.damage,
                  stingerRes.poiseDamage,
                  stingerRes.status,
                  false,
                  'WYVERN STINGER',
                  '#a3e635',
                  COLOR_CATALOG[sim.playerDragon.color].element
                );
              }
            }
            if (!struckWithStinger) {
              for (const mon of sim.monsters) {
                if (mon.isStunnedEgg || mon.hp <= 0) continue;
                const stingerMonRes = evaluateWyvernStingerAttack({
                  attackerX: p.x,
                  attackerY: p.y,
                  attackerFacing: p.facing,
                  attackerDragon: sim.playerDragon,
                  targetX: mon.x,
                  targetY: mon.y,
                  targetRadius: 20,
                  arenaW: W,
                  disableHorizontalWrap: isEggEscaping,
                });
                if (stingerMonRes.hit) {
                  p.stingerCooldown = stingerMonRes.cooldownSec;
                  p.stingerStrikeTimer = 0.36;
                  mon.vx = stingerMonRes.knockbackVx;
                  mon.vy = stingerMonRes.knockbackVy;
                  soundEngine.playClash(true);
                  spawnArenaPixelFx('impacts/hit-spark', stingerMonRes.stingerOriginX, stingerMonRes.stingerOriginY);
                  applyCombatHitToMonster(mon, stingerMonRes.damage, false, 'WYVERN STINGER', '#a3e635');
                  break;
                }
              }
            }
          }

          // Smart Target-Assisted Aim helper for Common Flap Dragons (tracks targets in front within ±0.45 rad)
          const computeBreathAimAngle = (
            shooterX: number,
            shooterY: number,
            facing: 1 | -1,
            isNobleMount: boolean,
            pitchAngle: number,
            isPlayerShooter: boolean
          ): number => {
            if (isNobleMount) return pitchAngle;
            const defaultAim = facing === 1 ? 0 : Math.PI;
            let bestTarget: { dx: number; dy: number; dist: number } | null = null;
            if (isPlayerShooter) {
              if (ed && ed.hp > 0) {
                const dx = wrapDeltaX(shooterX, ed.x, W);
                const dy = ed.y - shooterY;
                if (dx * facing > 10) {
                  bestTarget = { dx, dy, dist: Math.hypot(dx, dy) };
                }
              }
              for (const mon of sim.monsters) {
                if (mon.isStunnedEgg || mon.hp <= 0) continue;
                const dx = wrapDeltaX(shooterX, mon.x, W);
                const dy = mon.y - shooterY;
                const dist = Math.hypot(dx, dy);
                if (dx * facing > 10 && (!bestTarget || dist < bestTarget.dist)) {
                  bestTarget = { dx, dy, dist };
                }
              }
            } else {
              const dx = wrapDeltaX(shooterX, p.x, W);
              const dy = p.y - shooterY;
              if (dx * facing > 10) {
                bestTarget = { dx, dy, dist: Math.hypot(dx, dy) };
              }
            }
            if (!bestTarget) return defaultAim;
            const rawAngle = Math.atan2(bestTarget.dy, Math.abs(bestTarget.dx));
            const clampedPitch = Math.max(-0.45, Math.min(0.45, rawAngle));
            return facing === 1 ? clampedPitch : Math.PI - clampedPitch;
          };

          // Helper to spawn a complete Hitbox-Locked Breath Weapon (Custom PixelFX + Cellular Sand + Combat Zone)
          const fireDragonBreathWeapon = (
            dragon: DragonEntity,
            mouthX: number,
            mouthY: number,
            aimAngle: number,
            facing: 1 | -1,
            fromPlayer: boolean
          ) => {
            const ownerFlag = fromPlayer ? CELL_OWNER_PLAYER : CELL_OWNER_ENEMY;
            const headSlot = dragon.head;
            const colorSlot = dragon.color;
            const secondarySlot = dragon.secondaryColor ?? dragon.dormantColor;
            const colorEntry = COLOR_CATALOG[colorSlot];
            const pfxProfile = DRAGON_COLOR_PIXELFX[colorSlot];
            const secProfile = DRAGON_COLOR_PIXELFX[secondarySlot];

            // 1. Emit initial cellular falling-sand breath burst (and measure Z-02 DDA beam effective length!)
            let beamLenArena: number = BREATH_HITBOX_SPEC['Z-02'].maxLengthArena;
            if (headSlot === 'Z-02') {
              const matA = dragonColorToCellMat(colorSlot);
              const matB =
                colorSlot === 'Y-M04'
                  ? dragonColorToCellMat(secondarySlot)
                  : matA;
              const piercesSolid =
                matA === CellMat.ArcaneAether ||
                matA === CellMat.GhostMist ||
                colorSlot === 'Y-M02';
              const ddaRes = sandMatrix.castScreenWrappingDdaBeam({
                startX: Math.round(mouthX / 4),
                startY: Math.round(mouthY / 4),
                angle: aimAngle,
                lengthPx: BREATH_HITBOX_SPEC['Z-02'].maxLengthGrid,
                matA,
                matB,
                owner: ownerFlag,
                pierceSolidTerrain: piercesSolid,
              });
              beamLenArena = Math.max(48, ddaRes.stepsTaken * 4);
            } else {
              sandMatrix.emitDragonBreath({
                headSlot,
                primaryColor: colorSlot,
                secondaryColor: secondarySlot,
                arenaX: mouthX,
                arenaY: mouthY,
                aimAngle,
                owner: ownerFlag,
              });
            }

            // 2. Spawn Custom Hitbox-Locked PixelFX Breath Module (which continuously deposits falling-sand cells as it animates!)
            const customBreathFxId = getDragonBreathPixelFxId(headSlot, colorSlot);
            const zoneId = `breath-${headSlot}-${Date.now()}-${Math.random()}`;
            const followMouth =
              headSlot === 'Z-01' || headSlot === 'Z-02'
                ? fromPlayer
                  ? 'PLAYER_MOUTH'
                  : 'ENEMY_MOUTH'
                : undefined;

            spawnArenaPixelFx(customBreathFxId, mouthX, mouthY, {
              flip: false,
              angle: headSlot === 'Z-01' || headSlot === 'Z-02' ? aimAngle : 0,
              palette: pfxProfile.palette,
              secondaryPalette: secProfile.palette,
              followTarget: followMouth,
              ttl: BREATH_HITBOX_SPEC[headSlot].durationSec,
              aimAngle,
              beamEffectiveLengthGrid: Math.round(beamLenArena / 4),
              headSlot,
              colorSlot,
              secondaryColorSlot: secondarySlot,
              owner: ownerFlag,
              zoneId,
              isBreathFx: true,
            });

            // 3. Register Active Hitbox-Locked Combat Zone
            const spec = BREATH_HITBOX_SPEC[headSlot];
            const mortarVel = computeMortarLaunchVelocity(aimAngle);
            sim.combatZones.push({
              id: zoneId,
              kind: 'BREATH',
              fromPlayer,
              headSlot,
              colorSlot,
              secondaryColorSlot: secondarySlot,
              element: colorEntry.element,
              colorHex: colorEntry.accentHex,
              originX: mouthX,
              originY: mouthY,
              aimAngle,
              facing,
              elapsed: 0,
              duration: spec.durationSec,
              tickTimer: 0, // Immediate first tick evaluation!
              tickInterval: spec.tickIntervalSec,
              followOwnerMouth: headSlot === 'Z-01' || headSlot === 'Z-02',
              beamEffectiveLengthArena: beamLenArena,
              mortarX: mouthX,
              mortarY: mouthY,
              mortarVx: mortarVel.vx,
              mortarVy: mortarVel.vy,
              mortarDetonated: false,
            });
          };

          // Autonomous & On-Demand [F] Player Dragon Elemental Breath
          p.breathCooldown -= dt;
          if (breathJustPressed && p.breathCooldown > 0.08) {
            p.breathCooldown = 0;
          }
          if (p.breathCooldown <= 0.55 && p.breathCooldown > 0) {
            p.jawGlow = (0.55 - p.breathCooldown) / 0.55;
          } else if (p.breathCooldown > 0.55) {
            p.jawGlow = Math.max(0, p.jawGlow - dt * 2.4);
          } else if (p.breathCooldown <= 0) {
            p.breathCooldown = 2.1;
            p.jawGlow = 0.85;
            const pMouth = computeDragonMouthPose({
              x: p.x,
              y: p.y,
              facing: p.facing,
              pitchAngle: p.pitchAngle,
              dragon: sim.playerDragon,
              isCrouching: p.isCrouching,
              jawGlowProgress: 0.85,
              squashX: p.squashX,
              squashY: p.squashY,
            });
            const aimAngle = computeBreathAimAngle(
              pMouth.mouthX,
              pMouth.mouthY,
              p.facing,
              bodySpec.isNoble,
              pMouth.headDirAngle,
              true
            );
            fireDragonBreathWeapon(
              sim.playerDragon,
              pMouth.mouthX,
              pMouth.mouthY,
              aimAngle,
              p.facing,
              true
            );
          }

          // --- ENEMY DRAGON AI & JOUST CLASH ---
          if (ed && ed.hp > 0) {
            ed.hitFlashTimer = Math.max(0, ed.hitFlashTimer - dt);
            ed.staggerTimer = Math.max(0, ed.staggerTimer - dt);
            ed.chillTimer = Math.max(0, ed.chillTimer - dt);
            ed.sandDmgCooldown = Math.max(0, ed.sandDmgCooldown - dt);
            ed.auraFxTimer = Math.max(0, ed.auraFxTimer - dt);
            ed.clawCooldown = Math.max(0, ed.clawCooldown - dt);
            ed.clawSlashTimer = Math.max(0, ed.clawSlashTimer - dt);
            ed.stingerCooldown = Math.max(0, ed.stingerCooldown - dt);
            ed.stingerStrikeTimer = Math.max(0, ed.stingerStrikeTimer - dt);
            ed.flapPhase += 6 * dt;

            const edChillMult = ed.chillTimer > 0 ? 0.72 : 1.0;
            const edIsNoble = BODY_CATALOG[ed.entity.body].isNoble;
            const isMotherChasingEscape = Boolean(
              sim.eggEscape &&
                sim.eggEscape.phase === 'ESCAPING' &&
                sim.eggEscape.motherChasing
            );
            const isEscapeFinished = Boolean(
              sim.eggEscape && sim.eggEscape.phase === 'ESCAPED'
            );

            if (isEscapeFinished) {
              // Mother Dragon breaks off behind the Lair Exit Portal
              ed.vx = -260;
              ed.vy = -40;
              ed.facing = 1;
              ed.x += ed.vx * dt;
              ed.y = Math.max(60, Math.min(H - 90, ed.y + ed.vy * dt));
              advanceSerpentineHistory(ed.serpentineHistory, ed.x, ed.y, 0);
            } else if (isMotherChasingEscape && sim.lastEggEscapeStep) {
              // Enraged Mother Dragon chases from behind, weaving smoothly through obstacle gaps!
              const escStep = sim.lastEggEscapeStep;
              const desiredX = escStep.motherShouldLunge
                ? Math.max(84, p.x - 105)
                : escStep.motherTargetX;
              const desiredY = escStep.motherTargetY;
              if (ed.staggerTimer <= 0) {
                ed.vx = (desiredX - ed.x) * 4.4 * edChillMult;
                ed.vy = (desiredY - ed.y) * 5.2 * edChillMult;
                ed.vx = Math.max(-240, Math.min(280, ed.vx));
                ed.vy = Math.max(-280, Math.min(280, ed.vy));
              }
              ed.facing = 1;
              ed.pitchAngle = Math.atan2(ed.vy * 0.35, 220);
              ed.x = Math.max(58, Math.min(p.x - 110, ed.x + ed.vx * dt));
              ed.y = Math.max(56, Math.min(H - 86, ed.y + ed.vy * dt));
              shiftSerpentineHistory(
                ed.serpentineHistory,
                -escStep.deltaScrollPx * 0.45,
                0
              );
              advanceSerpentineHistory(ed.serpentineHistory, ed.x, ed.y, ed.pitchAngle);
            } else {
              if (ed.staggerTimer <= 0) {
                if (edIsNoble) {
                  // Enemy Noble Dragon executes continuous looping / figure-8 path so its body flows like snake.io
                  const targetY = Math.max(110, Math.min(H - 130, p.y - 45));
                  const desiredAngle = Math.atan2(
                    targetY - ed.y + Math.sin(sim.animTime * 2.4) * 120,
                    p.x - ed.x + Math.cos(sim.animTime * 1.7) * 160
                  );
                  let diff = desiredAngle - ed.pitchAngle;
                  while (diff > Math.PI) diff -= Math.PI * 2;
                  while (diff < -Math.PI) diff += Math.PI * 2;
                  ed.pitchAngle +=
                    (Math.max(-2.6 * dt, Math.min(2.6 * dt, diff * 2.2 * dt)) +
                      Math.sin(sim.animTime * 1.8) * 1.1 * dt) *
                    edChillMult;
                  const edSpeed = 195 * edChillMult;
                  ed.vx = Math.cos(ed.pitchAngle) * edSpeed;
                  ed.vy = Math.sin(ed.pitchAngle) * edSpeed;
                  ed.facing = ed.vx >= 0 ? 1 : -1;
                } else {
                  // AI seeks height advantage above player
                  const targetY = Math.max(90, p.y - 55 + Math.sin(sim.animTime * 2.2) * 65);
                  if (ed.y > targetY) {
                    ed.vy -= 360 * edChillMult * dt;
                  } else {
                    ed.vy += 260 * edChillMult * dt;
                  }
                  const dx = p.x - ed.x;
                  ed.facing = dx >= 0 ? 1 : -1;
                  ed.vx += ed.facing * 240 * edChillMult * dt;
                  ed.vx = Math.max(-210, Math.min(210, ed.vx));
                  ed.vy = Math.max(-180, Math.min(180, ed.vy));
                  ed.pitchAngle = Math.atan2(ed.vy * 0.25, ed.facing * 180);
                }
              }

              // Enemy movement step

              ed.x += ed.vx * dt;
              ed.y += ed.vy * dt;
              if (ed.x < 0) {
                ed.x += W;
                shiftSerpentineHistory(ed.serpentineHistory, W, 0);
              }
              if (ed.x > W) {
                ed.x -= W;
                shiftSerpentineHistory(ed.serpentineHistory, -W, 0);
              }
              ed.y = Math.max(50, Math.min(H - 80, ed.y));
              advanceSerpentineHistory(ed.serpentineHistory, ed.x, ed.y, ed.pitchAngle);
            }

            if (edIsNoble) {
              sandMatrix.emitNobleAuraWake({
                arenaX: ed.x - Math.cos(ed.pitchAngle) * 18,
                arenaY: ed.y - Math.sin(ed.pitchAngle) * 18,
                propulsion: ed.entity.propulsion,
                primaryColor: ed.entity.color,
                secondaryColor: ed.entity.secondaryColor ?? ed.entity.dormantColor,
                owner: CELL_OWNER_ENEMY,
              });
              if (ed.auraFxTimer <= 0) {
                ed.auraFxTimer = 0.65;
                const auraFxId = (NOBLE_AURA_PIXELFX as Record<string, string>)[
                  ed.entity.propulsion
                ];
                if (auraFxId) {
                  spawnArenaPixelFx(
                    auraFxId,
                    ed.x - Math.cos(ed.pitchAngle) * 20,
                    ed.y - Math.sin(ed.pitchAngle) * 20,
                    {
                      flip: ed.facing < 0,
                      colorSlot: ed.entity.color,
                      secondaryColorSlot: ed.entity.secondaryColor ?? ed.entity.dormantColor,
                      owner: CELL_OWNER_ENEMY,
                    }
                  );
                }
              }
            }

            // Enemy autonomous breath with jaw-glow telegraph + Hitbox-Locked Custom PixelFX & Cellular Sand Breath
            ed.breathCooldown -= dt;
            if (ed.breathCooldown <= 0.65 && ed.breathCooldown > 0) {
              ed.jawGlow = (0.65 - ed.breathCooldown) / 0.65;
            } else if (ed.breathCooldown > 0.65) {
              ed.jawGlow = Math.max(0, ed.jawGlow - dt * 2.4);
            } else if (
              ed.breathCooldown <= 0 &&
              !isEscapeFinished &&
              (!isMotherChasingEscape || sim.lastEggEscapeStep?.motherShouldFireBreath)
            ) {
              ed.breathCooldown = isMotherChasingEscape ? 4.6 : 3.1;
              ed.jawGlow = 0.85;
              const edMouth = computeDragonMouthPose({
                x: ed.x,
                y: ed.y,
                facing: ed.facing,
                pitchAngle: ed.pitchAngle,
                dragon: ed.entity,
                isCrouching: false,
                jawGlowProgress: 0.85,
              });
              const edAim = isMotherChasingEscape
                ? Math.max(
                    -0.38,
                    Math.min(0.38, Math.atan2(p.y - edMouth.mouthY, Math.max(80, p.x - edMouth.mouthX)))
                  )
                : computeBreathAimAngle(
                    edMouth.mouthX,
                    edMouth.mouthY,
                    ed.facing,
                    edIsNoble,
                    edMouth.headDirAngle,
                    false
                  );
              fireDragonBreathWeapon(
                ed.entity,
                edMouth.mouthX,
                edMouth.mouthY,
                edAim,
                ed.facing,
                false
              );
            }

            // Enemy Rampant (X-C04) Front-Leg Claw Attack & Enemy Wyvern (X-C03) Rear Tail-Stinger Attack
            if (
              !isEscapeFinished &&
              !isMotherChasingEscape &&
              ed.staggerTimer <= 0 &&
              p.spawnInvulnTimer <= 0
            ) {
              if (ed.entity.body === 'X-C04' && ed.clawCooldown <= 0) {
                const edClawRes = evaluateRampantClawAttack({
                  attackerX: ed.x,
                  attackerY: ed.y,
                  attackerFacing: ed.facing,
                  attackerDragon: ed.entity,
                  targetX: p.x,
                  targetY: p.y,
                  targetRadius: 24 * calculateDragonScale(sim.playerDragon.level),
                  arenaW: W,
                });
                if (edClawRes.hit) {
                  ed.clawCooldown = edClawRes.cooldownSec + 0.35;
                  ed.clawSlashTimer = 0.36;
                  p.vx = edClawRes.knockbackVx * 0.75;
                  p.vy = edClawRes.knockbackVy * 0.75;
                  soundEngine.playClash(false);
                  spawnArenaPixelFx('impacts/hit-spark', edClawRes.clawOriginX, edClawRes.clawOriginY);
                  applyCombatHitToPlayer(
                    Math.max(8, Math.round(edClawRes.damage * 0.65)),
                    18,
                    0,
                    undefined,
                    'RAMPANT CLAW',
                    '#fb923c'
                  );
                }
              } else if (ed.entity.body === 'X-C03' && ed.stingerCooldown <= 0) {
                const edStingerRes = evaluateWyvernStingerAttack({
                  attackerX: ed.x,
                  attackerY: ed.y,
                  attackerFacing: ed.facing,
                  attackerDragon: ed.entity,
                  targetX: p.x,
                  targetY: p.y,
                  targetRadius: 24 * calculateDragonScale(sim.playerDragon.level),
                  arenaW: W,
                });
                if (edStingerRes.hit) {
                  ed.stingerCooldown = edStingerRes.cooldownSec + 0.35;
                  ed.stingerStrikeTimer = 0.36;
                  p.vx = edStingerRes.knockbackVx * 0.75;
                  p.vy = edStingerRes.knockbackVy * 0.75;
                  soundEngine.playClash(false);
                  spawnArenaPixelFx('impacts/hit-spark', edStingerRes.stingerOriginX, edStingerRes.stingerOriginY);
                  applyCombatHitToPlayer(
                    Math.max(7, Math.round(edStingerRes.damage * 0.65)),
                    16,
                    0,
                    edStingerRes.status,
                    'WYVERN STINGER',
                    '#a3e635'
                  );
                }
              }
            }

            // Dragon-to-Dragon Joust Collision
            const dist = Math.hypot(p.x - ed.x, p.y - ed.y);
            const clashRadius =
              28 * calculateDragonScale(sim.playerDragon.level) +
              26 * calculateDragonScale(ed.entity.level);

            if (dist < clashRadius && p.clashCooldown <= 0) {
              if (isMotherChasingEscape) {
                // Fair escape lunge nip: small knock-forward, no poise-break stunlock, Mother drops back to regroup!
                p.clashCooldown = 1.4;
                if (p.spawnInvulnTimer <= 0) {
                  p.hp = Math.max(0, p.hp - 8);
                  p.hitFlashTimer = 0.35;
                  p.vx = Math.max(p.vx, 125);
                  sim.shakeTrauma = Math.max(sim.shakeTrauma, 0.32);
                  soundEngine.playClash(false);
                  spawnDamagePopup(p.x, p.y - 26, '-8 MOTHER SNAP!', '#fb7185');
                  spawnArenaPixelFx('impacts/hit-spark', (p.x + ed.x) / 2, (p.y + ed.y) / 2);
                }
                if (sim.eggEscape) {
                  sim.eggEscape.motherPursuitLagPx = 240;
                }
                ed.x = Math.max(58, p.x - 210);
              } else {
              p.clashCooldown = 0.65;
              // Height advantage: lower y on screen means higher altitude!
              const heightDiff = Math.max(-1, Math.min(1, (ed.y - p.y) / 60));
              const closingSpeed = Math.hypot(p.vx - ed.vx, p.vy - ed.vy);

              const playerScore = calculateClashScore({
                heightAdvantageNormalized: heightDiff,
                closingSpeed,
                dragon: sim.playerDragon,
                loadout: sim.playerLoadout,
                parryActive: p.parryTimer > 0,
                heightWeight: physicsTuning.heightAdvantageWeight,
              });

              const enemyScore = calculateClashScore({
                heightAdvantageNormalized: -heightDiff,
                closingSpeed,
                dragon: ed.entity,
                loadout: ed.loadout,
                parryActive: false,
                heightWeight: physicsTuning.heightAdvantageWeight,
              });

              p.focus = Math.min(100, p.focus + 20); // +20 Focus on weapon clashes
              sim.hitstopTimer = 0.055;
              sim.shakeTrauma = 0.55;

              const pushAngle = Math.atan2(p.y - ed.y, p.x - ed.x);
              p.vx = Math.cos(pushAngle) * 260;
              p.vy = Math.sin(pushAngle) * 210 - 65;
              ed.vx = -Math.cos(pushAngle) * 260;
              ed.vy = -Math.sin(pushAngle) * 210 - 65;

              const clashX = (p.x + ed.x) / 2;
              const clashY = (p.y + ed.y) / 2;

              // Trigger Cellular Sand Terrain Shockwave on Heavy Clash + knock loose Metals/Pickups!
              sandMatrix.triggerTerrainImpactShockwave(
                clashX,
                clashY,
                10,
                sim.playerDragon.body === 'X-C01' || sim.playerDragon.body === 'X-N04'
              );
              blastPickupsFromExplosion(clashX, clashY, 130, 240);

              if (playerScore >= enemyScore || p.spawnInvulnTimer > 0) {
                const dmg = Math.round(28 + Math.min(35, Math.max(0, playerScore - enemyScore) * 0.45));
                soundEngine.playClash(true);

                // Trigger Custom Weapon Melee Clash PixelFX (with physical Gear metallurgy sparks!)
                if (sim.playerLoadout) {
                  spawnArenaPixelFx(
                    WEAPON_PIXELFX[sim.playerLoadout.weapon],
                    clashX,
                    clashY,
                    {
                      flip: p.facing < 0,
                      weaponMaterial: sim.playerLoadout.weaponMaterial,
                      owner: CELL_OWNER_PLAYER,
                    }
                  );
                }

                applyCombatHitToEnemyDragon(
                  dmg,
                  40,
                  undefined,
                  false,
                  'CLASH',
                  '#facc15',
                  COLOR_CATALOG[sim.playerDragon.color].element
                );
              } else {
                const poiseMult = p.isCrouching ? 1.5 : 1.0;
                const dmg = Math.round(16 + Math.min(20, (enemyScore - playerScore) * 0.3));
                p.gulpTimer = 0;
                soundEngine.playClash(false);
                applyCombatHitToPlayer(
                  dmg,
                  Math.round(30 * poiseMult),
                  0,
                  undefined,
                  'CLASH',
                  '#ef4444'
                );
                sandMatrix.spawnPhysicalSpriteDebris(
                  p.x,
                  p.y,
                  dragonColorToCellMat(sim.playerDragon.color),
                  hex(COLOR_CATALOG[sim.playerDragon.color].primaryHex),
                  18,
                  165,
                  CELL_OWNER_PLAYER
                );
                spawnArenaPixelFx('impacts/parry', clashX, clashY, {
                  flip: ed.facing < 0,
                });

                // Poise Break Rule: 0.6s stagger & knocks equipped Crown loose onto floor
                if (p.poise <= 0) {
                  p.poise = 100;
                  p.staggerTimer = 0.6;
                  if (sim.playerLoadout?.equippedCrownId && !p.droppedOwnCrown) {
                    p.droppedOwnCrown = true;
                    const cid = sim.playerLoadout.equippedCrownId;
                    sim.pickups.push(
                      createArenaPickupActor({
                        id: `pdrop-crown-${cid}`,
                        x: p.x,
                        y: H - 95,
                        vy: 0,
                        item: {
                          id: `c-${cid}`,
                          kind: 'CROWN',
                          crownId: cid,
                          name: 'Your Dropped Crown',
                          weight: 1,
                        },
                        isFloatingCrown: true,
                        crownId: cid,
                      })
                    );
                    soundEngine.playCrownDrop();
                  }
                }
              }
              }
            }
          }

          // --- MONSTER WINGMEN AI & STUNNED CAPTURE WINDOW ---
          for (const mon of sim.monsters) {
            mon.hitCooldown = Math.max(0, mon.hitCooldown - dt);
            mon.sandDmgCooldown = Math.max(0, mon.sandDmgCooldown - dt);
            if (mon.isStunnedEgg) {
              mon.stunTimer -= dt;
              // Rests on nearest ledge or floor waiting to be swallowed
              mon.y = Math.min(H - 72, mon.y + 110 * dt);
              if (mon.stunTimer <= 0) {
                // Recovers if not swallowed in time
                mon.isStunnedEgg = false;
                mon.hp = Math.round(mon.entity.maxHp * 0.5);
              }
              continue;
            }

            const spec = MONSTER_CATALOG[mon.entity.typeId];
            mon.flapPhase += 8 * dt;
            if (spec.behaviorPolicy === 'Swooper') {
              mon.vx = mon.facing * 240;
              mon.vy = Math.sin(sim.animTime * 4) * 55;
            } else if (spec.behaviorPolicy === 'StoopSnatcher') {
              const targetX = sim.pickups[0]?.x ?? p.x;
              mon.facing = targetX >= mon.x ? 1 : -1;
              mon.vx = mon.facing * 170;
              mon.vy = Math.cos(sim.animTime * 3) * 110;
            } else {
              mon.facing = p.x >= mon.x ? 1 : -1;
              mon.vx = mon.facing * 145;
              mon.vy = p.y - 30 > mon.y ? 95 : -95;
            }

            if (sim.eggEscape && sim.eggEscape.phase !== 'NEST') {
              // Nest wingmen are left behind as the side-scrolling escape leaves the nest
              mon.x -= (sim.lastEggEscapeStep?.deltaScrollPx ?? 220 * dt);
              continue;
            }

            mon.x += mon.vx * dt;
            mon.y += mon.vy * dt;
            if (mon.x < 0) mon.x += W;
            if (mon.x > W) mon.x -= W;
            mon.y = Math.max(55, Math.min(H - 85, mon.y));

            const mDist = Math.hypot(p.x - mon.x, p.y - mon.y);
            if (mDist < 42 && mon.hitCooldown <= 0) {
              mon.hitCooldown = 0.7;
              if (p.y <= mon.y + 16 || p.parryTimer > 0 || p.orbTimer > 0 || p.spawnInvulnTimer > 0) {
                applyCombatHitToMonster(mon, mon.hp + 10, false, 'LANCE', '#a855f7');
              } else {
                applyCombatHitToPlayer(10, 15, 0, undefined, 'SWOOP', '#f87171');
                p.vx = -p.facing * 200;
                p.vy = -120;
                mon.vx = -mon.facing * 220;
                soundEngine.playClash(false);
                spawnArenaPixelFx('impacts/hit-spark', (p.x + mon.x) / 2, (p.y + mon.y) / 2);
              }
            }
          }

          // --- HITBOX-LOCKED BREATH & RELIC COMBAT ZONES (Z-01..Z-04 & LH-01..LH-04) ---
          for (let i = sim.combatZones.length - 1; i >= 0; i--) {
            const zone = sim.combatZones[i];
            zone.elapsed += dt;
            zone.tickTimer -= dt;

            // Keep Z-01 Cone and Z-02 Beam anchored to dragon's live rigged mouth position & Noble head flow
            if (zone.followOwnerMouth) {
              if (zone.fromPlayer) {
                const pMouth = computeDragonMouthPose({
                  x: p.x,
                  y: p.y,
                  facing: p.facing,
                  pitchAngle: p.pitchAngle,
                  dragon: sim.playerDragon,
                  isCrouching: p.isCrouching,
                  jawGlowProgress: Math.max(0.65, p.jawGlow),
                  squashX: p.squashX,
                  squashY: p.squashY,
                });
                zone.originX = pMouth.mouthX;
                zone.originY = pMouth.mouthY;
                if (bodySpec.isNoble) {
                  zone.aimAngle = pMouth.headDirAngle;
                } else if (zone.facing !== p.facing) {
                  zone.aimAngle = Math.PI - zone.aimAngle;
                }
                zone.facing = p.facing;
                p.jawGlow = Math.max(p.jawGlow, 0.55);
              } else if (ed && ed.hp > 0) {
                const edMouth = computeDragonMouthPose({
                  x: ed.x,
                  y: ed.y,
                  facing: ed.facing,
                  pitchAngle: ed.pitchAngle,
                  dragon: ed.entity,
                  isCrouching: false,
                  jawGlowProgress: Math.max(0.65, ed.jawGlow),
                });
                zone.originX = edMouth.mouthX;
                zone.originY = edMouth.mouthY;
                if (BODY_CATALOG[ed.entity.body].isNoble) {
                  zone.aimAngle = edMouth.headDirAngle;
                } else if (zone.facing !== ed.facing) {
                  zone.aimAngle = Math.PI - zone.aimAngle;
                }
                zone.facing = ed.facing;
                ed.jawGlow = Math.max(ed.jawGlow, 0.55);
              }

              // Re-clip Z-02 Focused Beam length in real time as dragon turns/sweeps across terrain
              if (zone.headSlot === 'Z-02') {
                const pierces =
                  zone.colorSlot === 'Y-R03' ||
                  zone.colorSlot === 'Y-R04' ||
                  zone.colorSlot === 'Y-M02';
                const maxGrid = BREATH_HITBOX_SPEC['Z-02'].maxLengthGrid;
                let steps: number = maxGrid;
                if (!pierces) {
                  const dx = Math.cos(zone.aimAngle);
                  const dy = Math.sin(zone.aimAngle);
                  const sx0 = zone.originX / 4;
                  const sy0 = zone.originY / 4;
                  for (let s = 4; s <= maxGrid; s += 2) {
                    const gx =
                      (((sx0 + dx * s) % sandMatrix.width) + sandMatrix.width) %
                      sandMatrix.width;
                    const gy = sy0 + dy * s;
                    if (gy < 0 || gy >= sandMatrix.height || sandMatrix.isSolidTerrain(gx, gy)) {
                      steps = s;
                      break;
                    }
                  }
                }
                zone.beamEffectiveLengthArena = Math.max(48, steps * 4);
              }
            }

            // Advance Z-03 Heavy Maw Parabolic Mortar Orb & check detonation
            if (zone.kind === 'BREATH' && zone.headSlot === 'Z-03' && !zone.mortarDetonated) {
              zone.mortarVy = (zone.mortarVy ?? 0) + BREATH_HITBOX_SPEC['Z-03'].gravityArena * dt;
              zone.mortarX = (((zone.mortarX ?? zone.originX) + (zone.mortarVx ?? 0) * dt) % W + W) % W;
              zone.mortarY = (zone.mortarY ?? zone.originY) + (zone.mortarVy ?? 0) * dt;

              const mx = zone.mortarX;
              const my = zone.mortarY;
              const hitTerrain =
                my >= H - 64 ||
                sandMatrix.isSolidTerrain(Math.round(mx / 4), Math.round(my / 4));
              let hitActor = false;
              if (zone.fromPlayer) {
                if (
                  ed &&
                  ed.hp > 0 &&
                  Math.hypot(wrapDeltaX(mx, ed.x, W), ed.y - my) <=
                    BREATH_HITBOX_SPEC['Z-03'].orbRadiusArena + 28
                ) {
                  hitActor = true;
                }
                for (const mon of sim.monsters) {
                  if (
                    !mon.isStunnedEgg &&
                    mon.hp > 0 &&
                    Math.hypot(wrapDeltaX(mx, mon.x, W), mon.y - my) <=
                      BREATH_HITBOX_SPEC['Z-03'].orbRadiusArena + 22
                  ) {
                    hitActor = true;
                  }
                }
              } else if (
                Math.hypot(wrapDeltaX(mx, p.x, W), p.y - my) <=
                BREATH_HITBOX_SPEC['Z-03'].orbRadiusArena + 24
              ) {
                hitActor = true;
              }

              if (hitTerrain || hitActor || zone.elapsed >= zone.duration * 0.52) {
                zone.mortarDetonated = true;
                zone.tickTimer = 0; // Immediate blast evaluation!
                blastPickupsFromExplosion(mx, my, 175, 360);
                if (zone.colorSlot) {
                  sandMatrix.spawnPhysicalSpriteDebris(
                    mx,
                    my,
                    dragonColorToCellMat(zone.colorSlot),
                    hex(zone.colorHex),
                    24,
                    195,
                    zone.fromPlayer ? CELL_OWNER_PLAYER : CELL_OWNER_ENEMY
                  );
                }
              }
            }

            // Advance LH-04 Screen-Wrapping Javelin Bolt
            if (zone.kind === 'RELIC' && zone.relicForm === 'LH-04') {
              zone.javelinX =
                (((zone.javelinX ?? zone.originX) + (zone.javelinVx ?? 0) * dt) % W + W) % W;
              zone.javelinY = zone.originY;
              const jGx = Math.round((zone.javelinX ?? zone.originX) / 4);
              const jGy = Math.round((zone.javelinY ?? zone.originY) / 4);
              if (
                zone.element !== 'Arcane' &&
                zone.element !== 'Ghost' &&
                sandMatrix.isSolidTerrain(jGx, jGy)
              ) {
                zone.elapsed = zone.duration; // Stop on solid terrain unless Arcane or Ghost
              }
            }

            // Keep LH-01 Ward Shield anchored to player
            if (zone.kind === 'RELIC' && zone.relicForm === 'LH-01' && zone.fromPlayer) {
              zone.originX = p.x;
              zone.originY = p.y;
              zone.facing = p.facing;
            }

            // Evaluate Hitbox Damage on Tick
            if (zone.tickTimer <= 0) {
              zone.tickTimer = zone.tickInterval;

              if (zone.fromPlayer) {
                const attackerLv = sim.playerDragon.level;

                // 1. Check against Enemy Dragon
                if (ed && ed.hp > 0) {
                  const edRadius = 28 * calculateDragonScale(ed.entity.level);
                  const isHit =
                    zone.kind === 'BREATH' && zone.headSlot
                      ? evaluateBreathWeaponHitbox({
                          headSlot: zone.headSlot,
                          originX: zone.originX,
                          originY: zone.originY,
                          aimAngle: zone.aimAngle,
                          targetX: ed.x,
                          targetY: ed.y,
                          targetRadius: edRadius,
                          arenaWidth: W,
                          beamEffectiveLengthArena: zone.beamEffectiveLengthArena,
                          mortarOrbX: zone.mortarX,
                          mortarOrbY: zone.mortarY,
                          mortarDetonated: zone.mortarDetonated,
                        })
                      : zone.relicForm
                      ? evaluateRelicAbilityHitbox({
                          form: zone.relicForm,
                          originX: zone.originX,
                          originY: zone.originY,
                          facing: zone.facing,
                          dragonScale: calculateDragonScale(attackerLv),
                          animTime: sim.animTime,
                          targetX: ed.x,
                          targetY: ed.y,
                          targetRadius: edRadius,
                          arenaWidth: W,
                          pillarTopY: zone.pillarTopY,
                          pillarBottomY: zone.pillarBottomY,
                          javelinX: zone.javelinX,
                          javelinY: zone.javelinY,
                        })
                      : false;

                  if (isHit) {
                    const baseDmg =
                      zone.kind === 'BREATH' && zone.headSlot
                        ? BREATH_HITBOX_SPEC[zone.headSlot].baseDamagePerTick
                        : zone.relicForm
                        ? RELIC_HITBOX_SPEC[zone.relicForm].baseDamage
                        : 18;
                    const dmgRes = calculateElementalCombatDamage({
                      baseDamage: baseDmg,
                      attackerLevel: attackerLv,
                      attackColor: zone.colorSlot,
                      attackElement: zone.element,
                      defenderColor: ed.entity.color,
                      defenderSecondaryColor: ed.entity.secondaryColor ?? ed.entity.dormantColor,
                      defenderLoadout: ed.loadout,
                    });
                    const tag =
                      zone.kind === 'BREATH'
                        ? `${zone.element.toUpperCase()} ${
                            zone.headSlot === 'Z-02'
                              ? 'BEAM'
                              : zone.headSlot === 'Z-03'
                              ? 'MORTAR'
                              : zone.headSlot === 'Z-04'
                              ? 'CLOUD'
                              : 'BREATH'
                          }`
                        : `${zone.relicForm} ${zone.element.toUpperCase()}`;

                    applyCombatHitToEnemyDragon(
                      dmgRes.finalDamage,
                      dmgRes.poiseDamage,
                      dmgRes.statusApplied,
                      dmgRes.isSuperEffective,
                      tag,
                      zone.colorHex,
                      zone.element,
                      {
                        isImmune: dmgRes.isImmune,
                        isResisted: dmgRes.isResisted,
                        incomingMat: dmgRes.incomingMat,
                      }
                    );

                    // Single-impact zones (Z-03 detonated blast or LH-04 Javelin) consume on hit
                    if (
                      (zone.kind === 'BREATH' && zone.headSlot === 'Z-03' && zone.mortarDetonated) ||
                      (zone.kind === 'RELIC' && zone.relicForm === 'LH-04')
                    ) {
                      zone.elapsed = zone.duration;
                    }
                  }
                }

                // 2. Check against All Active Wingman Monsters!
                for (const mon of sim.monsters) {
                  if (mon.isStunnedEgg || mon.hp <= 0) continue;
                  const monRadius = 22;
                  const isMonHit =
                    zone.kind === 'BREATH' && zone.headSlot
                      ? evaluateBreathWeaponHitbox({
                          headSlot: zone.headSlot,
                          originX: zone.originX,
                          originY: zone.originY,
                          aimAngle: zone.aimAngle,
                          targetX: mon.x,
                          targetY: mon.y,
                          targetRadius: monRadius,
                          arenaWidth: W,
                          beamEffectiveLengthArena: zone.beamEffectiveLengthArena,
                          mortarOrbX: zone.mortarX,
                          mortarOrbY: zone.mortarY,
                          mortarDetonated: zone.mortarDetonated,
                        })
                      : zone.relicForm
                      ? evaluateRelicAbilityHitbox({
                          form: zone.relicForm,
                          originX: zone.originX,
                          originY: zone.originY,
                          facing: zone.facing,
                          dragonScale: calculateDragonScale(attackerLv),
                          animTime: sim.animTime,
                          targetX: mon.x,
                          targetY: mon.y,
                          targetRadius: monRadius,
                          arenaWidth: W,
                          pillarTopY: zone.pillarTopY,
                          pillarBottomY: zone.pillarBottomY,
                          javelinX: zone.javelinX,
                          javelinY: zone.javelinY,
                        })
                      : false;

                  if (isMonHit) {
                    const baseDmg =
                      zone.kind === 'BREATH' && zone.headSlot
                        ? BREATH_HITBOX_SPEC[zone.headSlot].baseDamagePerTick + 6
                        : zone.relicForm
                        ? RELIC_HITBOX_SPEC[zone.relicForm].baseDamage + 8
                        : 20;
                    const dmgRes = calculateElementalCombatDamage({
                      baseDamage: baseDmg,
                      attackerLevel: attackerLv,
                      attackColor: zone.colorSlot,
                      attackElement: zone.element,
                      defenderColor: mon.entity.primaryColor,
                      defenderLoadout: null,
                    });
                    applyCombatHitToMonster(
                      mon,
                      dmgRes.finalDamage,
                      dmgRes.isSuperEffective,
                      zone.element.toUpperCase(),
                      zone.colorHex
                    );
                  }
                }
              } else {
                // Enemy Breath Zone evaluated against Player Dragon
                const pRadius = 24 * calculateDragonScale(sim.playerDragon.level);
                const hitPlayer =
                  zone.headSlot &&
                  evaluateBreathWeaponHitbox({
                    headSlot: zone.headSlot,
                    originX: zone.originX,
                    originY: zone.originY,
                    aimAngle: zone.aimAngle,
                    targetX: p.x,
                    targetY: p.y,
                    targetRadius: pRadius,
                    arenaWidth: W,
                    beamEffectiveLengthArena: zone.beamEffectiveLengthArena,
                    mortarOrbX: zone.mortarX,
                    mortarOrbY: zone.mortarY,
                    mortarDetonated: zone.mortarDetonated,
                  });

                if (hitPlayer) {
                  // LH-01 Ward Shield Reflects Enemy Z-02 Beams & Z-03 Mortars back at the Enemy!
                  if (p.parryTimer > 0) {
                    zone.fromPlayer = true;
                    zone.aimAngle += Math.PI;
                    if (zone.mortarVx !== undefined) zone.mortarVx = -zone.mortarVx;
                    spawnDamagePopup(p.x, p.y - 24, 'REFLECTED!', '#38bdf8');
                    spawnArenaPixelFx('impacts/shield-block', p.x, p.y);
                  } else {
                    const enemyLv = ed?.entity.level ?? 2;
                    const baseDmg = zone.headSlot
                      ? Math.round(BREATH_HITBOX_SPEC[zone.headSlot].baseDamagePerTick * 0.65)
                      : 11;
                    const dmgRes = calculateElementalCombatDamage({
                      baseDamage: baseDmg,
                      attackerLevel: enemyLv,
                      attackColor: zone.colorSlot,
                      attackElement: zone.element,
                      defenderColor: sim.playerDragon.color,
                      defenderSecondaryColor:
                        sim.playerDragon.secondaryColor ?? sim.playerDragon.dormantColor,
                      defenderLoadout: sim.playerLoadout,
                    });
                    const isEscapingChase = sim.eggEscape?.phase === 'ESCAPING';
                    const escapeBreathDmg = isEscapingChase
                      ? Math.max(2, Math.round(dmgRes.finalDamage * 0.45))
                      : dmgRes.finalDamage;
                    applyCombatHitToPlayer(
                      escapeBreathDmg,
                      isEscapingChase ? 0 : dmgRes.poiseDamage,
                      dmgRes.focusDeltaDefender,
                      isEscapingChase ? undefined : dmgRes.statusApplied,
                      `${zone.element.toUpperCase()} BREATH`,
                      zone.colorHex,
                      {
                        isImmune: dmgRes.isImmune,
                        isResisted: dmgRes.isResisted,
                        isSuperEffective: dmgRes.isSuperEffective,
                        incomingMat: dmgRes.incomingMat,
                      }
                    );
                    if (zone.headSlot === 'Z-03' && zone.mortarDetonated) {
                      zone.elapsed = zone.duration;
                    }
                  }
                }
              }
              // Check Fire / Lightning Breath & Relic Zones against Live Wool Sheep (Roast → Roast Lamb!)
              if (zone.element === 'Fire' || zone.element === 'Lightning') {
                const roastCause =
                  zone.element === 'Lightning' ? 'LIGHTNING' : 'FIRE';
                for (const pk of sim.pickups) {
                  if (pk.item.kind !== 'SHEEP') continue;
                  const hitSheep =
                    zone.kind === 'BREATH' && zone.headSlot
                      ? evaluateBreathWeaponHitbox({
                          headSlot: zone.headSlot,
                          originX: zone.originX,
                          originY: zone.originY,
                          aimAngle: zone.aimAngle,
                          targetX: pk.x,
                          targetY: pk.y,
                          targetRadius: 24,
                          arenaWidth: W,
                          beamEffectiveLengthArena: zone.beamEffectiveLengthArena,
                          mortarOrbX: zone.mortarX,
                          mortarOrbY: zone.mortarY,
                          mortarDetonated: zone.mortarDetonated,
                        })
                      : zone.relicForm
                        ? evaluateRelicAbilityHitbox({
                            form: zone.relicForm,
                            originX: zone.originX,
                            originY: zone.originY,
                            facing: zone.facing,
                            dragonScale: calculateDragonScale(
                              sim.playerDragon.level
                            ),
                            animTime: sim.animTime,
                            targetX: pk.x,
                            targetY: pk.y,
                            targetRadius: 24,
                            arenaWidth: W,
                            pillarTopY: zone.pillarTopY,
                            pillarBottomY: zone.pillarBottomY,
                            javelinX: zone.javelinX,
                            javelinY: zone.javelinY,
                          })
                        : false;
                  if (hitSheep) {
                    roastPickupToLamb(pk, roastCause);
                  }
                }
              }
              // Check ALL Breath & Relic Combat Zones against unshielded Royal Defenders (activates Magic Royal Shield!)
              for (const pk of sim.pickups) {
                if (pk.item.kind !== 'ROYAL' || pk.royalShielded) continue;
                const hitRoyal =
                  zone.kind === 'BREATH' && zone.headSlot
                    ? evaluateBreathWeaponHitbox({
                        headSlot: zone.headSlot,
                        originX: zone.originX,
                        originY: zone.originY,
                        aimAngle: zone.aimAngle,
                        targetX: pk.x,
                        targetY: pk.y,
                        targetRadius: 26,
                        arenaWidth: W,
                        beamEffectiveLengthArena: zone.beamEffectiveLengthArena,
                        mortarOrbX: zone.mortarX,
                        mortarOrbY: zone.mortarY,
                        mortarDetonated: zone.mortarDetonated,
                      })
                    : zone.relicForm
                      ? evaluateRelicAbilityHitbox({
                          form: zone.relicForm,
                          originX: zone.originX,
                          originY: zone.originY,
                          facing: zone.facing,
                          dragonScale: calculateDragonScale(
                            sim.playerDragon.level
                          ),
                          animTime: sim.animTime,
                          targetX: pk.x,
                          targetY: pk.y,
                          targetRadius: 26,
                          arenaWidth: W,
                          pillarTopY: zone.pillarTopY,
                          pillarBottomY: zone.pillarBottomY,
                          javelinX: zone.javelinX,
                          javelinY: zone.javelinY,
                        })
                      : false;
                if (hitRoyal) {
                  activateRoyalShield(pk);
                }
              }
            }

            if (zone.elapsed >= zone.duration) {
              sim.combatZones.splice(i, 1);
            }
          }

          // --- PHYSICAL PICKUPS: WANDERING/SKIPPING SHEEP, ROYAL DEFENDERS, KICKABLE INVULNERABLE METALS & ARMED GEM NOVAS ---
          const playerScale = calculateDragonScale(sim.playerDragon.level);
          const enemyScale = ed ? calculateDragonScale(ed.entity.level) : 1;
          for (let i = sim.pickups.length - 1; i >= 0; i--) {
            const pk = sim.pickups[i];
            if (pk.isFloatingCrown || pk.item.kind === 'DRAGON_EGG') continue;

            let hitTerrain = false;
            if (pk.item.kind === 'SHEEP') {
              stepSheepBehavior(pk, dt, ledges, W, H);
            } else if (pk.item.kind === 'ROYAL') {
              stepRoyalBehavior(pk, dt, ledges, W, H);
              // Check hazardous falling-sand contact on unshielded Royals -> Magic Royal Shield!
              if (!pk.royalShielded) {
                const rgx = Math.round(pk.x / 4);
                const rgy = Math.round(pk.y / 4);
                let hitHazardSand = false;
                for (let oy = -3; oy <= 3 && !hitHazardSand; oy += 3) {
                  for (let ox = -3; ox <= 3; ox += 3) {
                    const mat = sandMatrix.getMat(rgx + ox, rgy + oy);
                    if (
                      mat === CellMat.Fire ||
                      mat === CellMat.Frost ||
                      mat === CellMat.Lightning ||
                      mat === CellMat.VenomAcid ||
                      mat === CellMat.HolyLight ||
                      mat === CellMat.DarkShadow ||
                      mat === CellMat.Hellfire ||
                      mat === CellMat.ArcaneAether ||
                      mat === CellMat.GhostMist ||
                      mat === CellMat.Lava ||
                      mat === CellMat.IcicleShard
                    ) {
                      hitHazardSand = true;
                      break;
                    }
                  }
                }
                if (hitHazardSand) {
                  activateRoyalShield(pk);
                }
              }
            } else {
              const physRes = stepPhysicalPickupBody(pk, dt, ledges, W, H);
              hitTerrain = physRes.hitTerrain;
            }

            // Dragons flying past physically kick invulnerable Metals (and loose non-armed pickups)!
            // Fast dragon impact on an unshielded Royal activates their golden Magic Royal Shield!
            if (!pk.armedNova) {
              if (
                !p.isCrouching &&
                !eatJustPressed &&
                applyDragonKickToPickup(
                  pk,
                  p.x,
                  p.y,
                  p.vx,
                  p.vy,
                  playerScale,
                  W
                )
              ) {
                if (pk.item.kind === 'ROYAL' && !pk.royalShielded) {
                  activateRoyalShield(pk);
                } else if (isMetalCargo(pk.item)) {
                  spawnParticles(pk.x, pk.y, '#fef08a', 6, 155);
                  spawnArenaPixelFx('impacts/hit-spark', pk.x, pk.y);
                }
              } else if (
                ed &&
                ed.hp > 0 &&
                applyDragonKickToPickup(
                  pk,
                  ed.x,
                  ed.y,
                  ed.vx,
                  ed.vy,
                  enemyScale,
                  W
                )
              ) {
                if (pk.item.kind === 'ROYAL' && !pk.royalShielded) {
                  activateRoyalShield(pk);
                } else if (isMetalCargo(pk.item)) {
                  spawnParticles(pk.x, pk.y, '#fef08a', 6, 155);
                  spawnArenaPixelFx('impacts/hit-spark', pk.x, pk.y);
                }
              }
            }

            // Armed Swallowed-and-Jettisoned Gem Energy Nova detonation check!
            if (pk.armedNova && pk.item.kind === 'GEM') {
              pk.novaFuse = (pk.novaFuse ?? 0.5) - dt;
              const hitEnemy =
                ed &&
                ed.hp > 0 &&
                Math.hypot(wrapDeltaX(pk.x, ed.x, W), ed.y - pk.y) <= 56;
              const hitMon = sim.monsters.some(
                (m) =>
                  !m.isStunnedEgg &&
                  m.hp > 0 &&
                  Math.hypot(wrapDeltaX(pk.x, m.x, W), m.y - pk.y) <= 46
              );
              if (pk.novaFuse <= 0 || hitTerrain || hitEnemy || hitMon) {
                detonateGemEnergyNova(pk);
                sim.pickups.splice(i, 1);
                continue;
              }
            }
          }

          // Advance Floating Combat Damage Popups
          for (let i = sim.damagePopups.length - 1; i >= 0; i--) {
            const pop = sim.damagePopups[i];
            pop.ttl -= dt;
            pop.y += pop.vy * dt;
            pop.vy *= 0.92;
            if (pop.ttl <= 0) {
              sim.damagePopups.splice(i, 1);
            }
          }

          // Helper: Spawn player on a brand-new random 4-axis dragon & rider in Infinite Dragons mode!
          const respawnPlayerOnRandomDragon = (isDeathRespawn: boolean) => {
            if (isDeathRespawn) {
              const reaction = sandMatrix.triggerDragonDeathReaction({
                arenaX: p.x,
                arenaY: p.y,
                dragonColor: sim.playerDragon.color,
                killerMat: p.lastHitMat,
                owner: CELL_OWNER_PLAYER,
              });
              spawnDamagePopup(p.x, p.y - 36, reaction.popupLabel, '#f87171');
              // Toned down death nova: subtle soul rise + gentle local pickup nudge
              spawnArenaPixelFx('spawn/soul-rise', p.x, p.y);
              blastPickupsFromExplosion(p.x, p.y, 85, 115);

              const { droppedRemains } = resolveDragonPermadeathBoneDrop(sim.playerDragon);
              if (droppedRemains) {
                sim.pickups.push(
                  createArenaPickupActor({
                    id: `pk-player-rem-${droppedRemains.id}`,
                    x: p.x,
                    y: Math.min(430, p.y + 12),
                    vy: 50,
                    item: {
                      id: `it-${droppedRemains.id}`,
                      kind: 'INTACT_BONE',
                      remains: droppedRemains,
                      name: `Fallen Mount Bones (${sim.playerDragon.name})`,
                      weight: droppedRemains.weight,
                    },
                    isFloatingCrown: false,
                  })
                );
              }
            }

            const targetLv = Math.min(
              6,
              1 +
                Math.floor((sim.infiniteStage - 1) / 2) +
                (Math.random() < 0.45 ? 1 : 0)
            );
            const nextMount = generateRandomDragonAndRider(Math.random, {
              level: targetLv,
              idPrefix: `inf-mount-${sim.mountsUsed + 1}-${Date.now()}`,
            });
            sim.playerDragon = nextMount.dragon;
            sim.playerRiderName = nextMount.riderName;
            sim.playerLoadout = nextMount.loadout;
            sim.mountsUsed += 1;

            p.x = 240;
            p.y = 220;
            p.vx = 55;
            p.vy = -45;
            p.facing = 1;
            p.pitchAngle = 0;
            p.hp = nextMount.dragon.maxHp;
            p.maxHp = nextMount.dragon.maxHp;
            p.poise = 100;
            p.focus = 45;
            p.staggerTimer = 0;
            p.chillTimer = 0;
            p.parryTimer = 0;
            p.orbTimer = 0;
            p.tetherTimer = 0;
            resetBowState(p.bow);
            resetWarhammerState(p.warhammer);
            p.spawnInvulnTimer = 3.2;
            p.squashX = 1.15;
            p.squashY = 0.85;
            p.serpentineHistory = createSerpentineHistory(240, 220, 0);

            soundEngine.playRelicCast();
            spawnArenaPixelFx('spawn/spawn-portal', 240, 220);
            spawnDamagePopup(
              240,
              186,
              `NEW MOUNT: ${nextMount.dragon.name.toUpperCase()}!`,
              COLOR_CATALOG[nextMount.dragon.color].accentHex
            );
          };

          // Manual [R] Random Mount Reroll in Infinite Dragons mode
          if (rerollMountJustPressed) {
            respawnPlayerOnRandomDragon(false);
          }

          // Check player defeat (trigger player Dragon Sand post-mortem death reaction!)
          if (p.hp <= 0) {
            if (sim.infiniteMode) {
              respawnPlayerOnRandomDragon(true);
            } else {
              sandMatrix.triggerDragonDeathReaction({
                arenaX: p.x,
                arenaY: p.y,
                dragonColor: sim.playerDragon.color,
                killerMat: p.lastHitMat,
                owner: CELL_OWNER_PLAYER,
              });
              finishSession('DEFEATED');
            }
          }

          // Check Egg-Stealing Escape completion OR standard wave cleared / Infinite Dragons advance
          const dragonCleared = !ed || ed.hp <= 0;
          const activeMonstersLeft = sim.monsters.some((m) => !m.isStunnedEgg && m.hp > 0);
          if (sim.eggEscape) {
            if (sim.eggEscape.phase === 'ESCAPED') {
              sim.victoryCountdownTimer = Math.max(0, sim.victoryCountdownTimer - dt);
              if (sim.victoryCountdownTimer <= 0) {
                finishSession('VICTORY');
              }
            }
          } else if (dragonCleared && !activeMonstersLeft) {
            if (sim.infiniteMode) {
              if (sim.transitionKind === null) {
                if (sim.waveIndex + 1 < sim.waves.length) {
                  sim.transitionKind = 'NEXT_WAVE';
                  sim.transitionTimer = 1.35;
                  spawnDamagePopup(
                    600,
                    180,
                    `WAVE ${sim.waveIndex + 1}/4 CLEARED! NEXT WAVE INCOMING...`,
                    '#38bdf8'
                  );
                } else {
                  // 5-second timer after all 4 dragons in the arena are defeated!
                  sim.transitionKind = 'NEXT_ARENA';
                  sim.transitionTimer = 5.0;
                  sim.victoryCountdownTimer = 5.0;
                  spawnArenaPixelFx('ui/level-up', p.x, p.y);
                  spawnDamagePopup(
                    600,
                    180,
                    `ALL DRAGONS DEFEATED! NEXT ARENA IN 5s...`,
                    '#facc15'
                  );
                }
              } else {
                sim.transitionTimer -= dt;
                if (sim.transitionKind === 'NEXT_ARENA') {
                  sim.victoryCountdownTimer = Math.max(0, sim.transitionTimer);
                }
                if (sim.transitionTimer <= 0) {
                  const kind = sim.transitionKind;
                  sim.transitionKind = null;
                  sim.transitionTimer = 0;
                  sim.victoryCountdownTimer = 0;

                  if (kind === 'NEXT_WAVE') {
                    p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.2));
                    loadWave(sim.waveIndex + 1);
                  } else if (kind === 'NEXT_ARENA') {
                    const nextStage = generateInfiniteArenaStage(
                      Math.random,
                      sim.infiniteStage + 1,
                      sim.environmentId
                    );
                    sim.infiniteStage = nextStage.stageNumber;
                    sim.environmentId = nextStage.environmentId;
                    sim.title = nextStage.title;
                    sim.waves = nextStage.waves;
                    sim.startCountdownTimer = 3.0;

                    const nextLedges = getBiomeArenaLedges(nextStage.environmentId);
                    sandMatrix.initBiomeArena(nextStage.environmentId, nextLedges);
                    activePixelFxRef.current = activePixelFxRef.current.filter(
                      (e) => !e.isWeatherFx
                    );
                    const nextEnvFx = ENVIRONMENT_PIXELFX[nextStage.environmentId];
                    spawnArenaPixelFx(nextEnvFx.weatherFxId, 600, 340, {
                      isWeatherFx: true,
                    });

                    const pickupPositions = nextLedges.slice(0, 4).map((l) => ({
                      x: l.x + Math.round(l.w * 0.36),
                      y: l.y - 18,
                    }));
                    sim.pickups = nextStage.pickups.map((item, i) => {
                      const pos = pickupPositions[i % pickupPositions.length];
                      return createArenaPickupActor({
                        id: `pk-s${nextStage.stageNumber}-${i}-${item.id}`,
                        x: pos.x + (i >= 4 ? (i - 3) * 38 : 0),
                        y: pos.y,
                        vy: 0,
                        item,
                        isFloatingCrown: false,
                        facing: i % 2 === 0 ? 1 : -1,
                      });
                    });

                    p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.35));
                    p.poise = 100;
                    spawnArenaPixelFx('spawn/spawn-portal', p.x, p.y);
                    spawnDamagePopup(
                      p.x,
                      p.y - 32,
                      `STAGE ${nextStage.stageNumber}: ${ENVIRONMENT_CATALOG[nextStage.environmentId].name.toUpperCase()}!`,
                      '#a855f7'
                    );
                    loadWave(0);
                  }
                }
              }
            } else if (sim.waveIndex + 1 < sim.waves.length) {
              sim.betweenWaves = true;
            } else {
              // 5-Second Post-Victory Timer after all dragons in the joust are defeated!
              if (!sim.victoryTimerActive) {
                sim.victoryTimerActive = true;
                sim.victoryCountdownTimer = 5.0;
                spawnArenaPixelFx('ui/level-up', p.x, p.y);
                spawnDamagePopup(
                  600,
                  180,
                  'ALL DRAGONS DEFEATED! VICTORY IN 5s — GRAB SPOILS!',
                  '#4ade80'
                );
              } else {
                sim.victoryCountdownTimer = Math.max(0, sim.victoryCountdownTimer - dt);
                if (sim.victoryCountdownTimer <= 0) {
                  finishSession('VICTORY');
                }
              }
            }
          }
        }

        // Update particles
        for (const pt of particlePoolRef.current) {
          if (!pt.active) continue;
          pt.life += dt;
          if (pt.life >= pt.maxLife) {
            pt.active = false;
            continue;
          }
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          pt.vy += 240 * dt;
        }

        // Update active PixelFX instances and sync rigged mouth/center & Z-03 mortar followers
        const livePlayerMouth = computeDragonMouthPose({
          x: sim.player.x,
          y: sim.player.y,
          facing: sim.player.facing,
          pitchAngle: sim.player.pitchAngle,
          dragon: sim.playerDragon,
          isCrouching: sim.player.isCrouching,
          jawGlowProgress: Math.max(0.65, sim.player.jawGlow),
          squashX: sim.player.squashX,
          squashY: sim.player.squashY,
        });
        const liveEnemyMouth =
          sim.enemyDragon && sim.enemyDragon.hp > 0
            ? computeDragonMouthPose({
                x: sim.enemyDragon.x,
                y: sim.enemyDragon.y,
                facing: sim.enemyDragon.facing,
                pitchAngle: sim.enemyDragon.pitchAngle,
                dragon: sim.enemyDragon.entity,
                isCrouching: false,
                jawGlowProgress: Math.max(0.65, sim.enemyDragon.jawGlow),
              })
            : null;

        for (let i = activePixelFxRef.current.length - 1; i >= 0; i--) {
          const item = activePixelFxRef.current[i];
          const linkedZone = item.zoneId
            ? sim.combatZones.find((z) => z.id === item.zoneId)
            : undefined;

          if (item.followTarget === 'PLAYER_MOUTH') {
            item.fx.options.x = Math.round(livePlayerMouth.mouthX / 4);
            item.fx.options.y = Math.round(livePlayerMouth.mouthY / 4);
            if (item.isBreathFx) {
              item.fx.options.flip = false;
              const liveAngle = linkedZone
                ? linkedZone.aimAngle
                : bodySpec.isNoble
                ? livePlayerMouth.headDirAngle
                : item.fx.options.aimAngle;
              if (liveAngle !== undefined) {
                item.fx.options.aimAngle = liveAngle;
                item.fx.options.angle = liveAngle;
              }
              if (linkedZone?.beamEffectiveLengthArena !== undefined) {
                item.fx.options.beamEffectiveLengthGrid = Math.round(
                  linkedZone.beamEffectiveLengthArena / 4
                );
              }
            } else {
              item.fx.options.flip = sim.player.facing < 0;
            }
          } else if (item.followTarget === 'PLAYER_CENTER') {
            item.fx.options.x = Math.round(sim.player.x / 4);
            item.fx.options.y = Math.round((sim.player.y + 4) / 4);
          } else if (item.followTarget === 'ENEMY_MOUTH' && sim.enemyDragon && liveEnemyMouth) {
            item.fx.options.x = Math.round(liveEnemyMouth.mouthX / 4);
            item.fx.options.y = Math.round(liveEnemyMouth.mouthY / 4);
            if (item.isBreathFx) {
              item.fx.options.flip = false;
              const edIsNobleLive = BODY_CATALOG[sim.enemyDragon.entity.body].isNoble;
              const liveAngle = linkedZone
                ? linkedZone.aimAngle
                : edIsNobleLive
                ? liveEnemyMouth.headDirAngle
                : item.fx.options.aimAngle;
              if (liveAngle !== undefined) {
                item.fx.options.aimAngle = liveAngle;
                item.fx.options.angle = liveAngle;
              }
              if (linkedZone?.beamEffectiveLengthArena !== undefined) {
                item.fx.options.beamEffectiveLengthGrid = Math.round(
                  linkedZone.beamEffectiveLengthArena / 4
                );
              }
            } else {
              item.fx.options.flip = sim.enemyDragon.facing < 0;
            }
          } else if (item.followTarget === 'ENEMY_CENTER' && sim.enemyDragon) {
            item.fx.options.x = Math.round(sim.enemyDragon.x / 4);
            item.fx.options.y = Math.round(sim.enemyDragon.y / 4);
          }

          // Sync Z-03 Heavy Maw Mortar PixelFX orb & detonation coordinates directly with physics zone
          if (linkedZone && linkedZone.kind === 'BREATH' && linkedZone.headSlot === 'Z-03') {
            item.fx.options.mortarRelGx =
              wrapDeltaX(linkedZone.originX, linkedZone.mortarX ?? linkedZone.originX, W) / 4;
            item.fx.options.mortarRelGy =
              ((linkedZone.mortarY ?? linkedZone.originY) - linkedZone.originY) / 4;
            item.fx.options.mortarDetonated = Boolean(linkedZone.mortarDetonated);
          }

          if (item.ttl !== undefined) {
            item.ttl -= dt;
            if (item.ttl <= 0) {
              item.fx.stop();
            }
          }
          item.fx.update(dt);
          if (item.fx.done()) {
            activePixelFxRef.current.splice(i, 1);
          }
        }

        sim.justPressed.clear();
      }

      // --- CLEAR TRANSIENT SPRITE MASKS IN CELLULAR FALLING-SAND MATRIX ---
      sandMatrix.clearTransientSpriteMasks();

      // Stamp Dedicated Pixel-Art Falling-Sand Sprites for All Arena Gems, Wool Sheep, Roast Lamb, Invulnerable Metals & Crowns!
      for (const pk of sim.pickups) {
        const renderY = pk.isFloatingCrown
          ? Math.min(H - 58, pk.y + Math.sin(sim.animTime * 4 + pk.x) * 4)
          : pk.y;
        stampResourcePickupSprite({
          sandMatrix,
          arenaX: pk.x,
          arenaY: renderY,
          item: pk.item,
          animTime: sim.animTime,
          facing: pk.facing,
          hopPhase: pk.hopPhase,
          isAirborne: Math.abs(pk.vy) > 26,
          armedNova: pk.armedNova,
          spinPhase: pk.spinPhase,
          royalShielded: pk.royalShielded,
        });
      }

      // Stamp active WP-02 Warbow little sand arrows & WP-03 Warhammer into Cellular Sand Matrix
      const p = sim.player;
      const ed = sim.enemyDragon;
      if (p.bow.arrows.length > 0) {
        stampBowArrowsToSandMatrix({
          sandMatrix,
          bow: p.bow,
          weaponMaterial: sim.playerLoadout?.weaponMaterial ?? 'MAT-02',
          owner: CELL_OWNER_PLAYER,
        });
      }
      if (ed && ed.hp > 0 && ed.bow.arrows.length > 0) {
        stampBowArrowsToSandMatrix({
          sandMatrix,
          bow: ed.bow,
          weaponMaterial: ed.loadout?.weaponMaterial ?? 'MAT-02',
          owner: CELL_OWNER_ENEMY,
        });
      }
      if (p.warhammer.phase !== 'IDLE') {
        stampWarhammerToSandMatrix({
          sandMatrix,
          hammer: p.warhammer,
          anchorX: p.x + p.facing * 12,
          anchorY: p.y - 6,
          weaponMaterial: sim.playerLoadout?.weaponMaterial ?? 'MAT-02',
          arenaW: W,
          owner: CELL_OWNER_PLAYER,
        });
      }
      if (ed && ed.hp > 0 && ed.warhammer.phase !== 'IDLE') {
        stampWarhammerToSandMatrix({
          sandMatrix,
          hammer: ed.warhammer,
          anchorX: ed.x + ed.facing * 12,
          anchorY: ed.y - 6,
          weaponMaterial: ed.loadout?.weaponMaterial ?? 'MAT-02',
          arenaW: W,
          owner: CELL_OWNER_ENEMY,
        });
      }

      // --- RENDER ARENA ---
      ctx.save();
      if (sim.shakeTrauma > 0) {
        const mag = sim.shakeTrauma * sim.shakeTrauma * 14;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }

      // Sky gradient backdrop
      const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
      skyGrad.addColorStop(0, envSpec.skyTopHex);
      skyGrad.addColorStop(1, envSpec.skyBottomHex);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, H);

      // Ambient floor horizon radiance & architectural ledge under-shadow relief behind the 4x cellular canvas
      ctx.save();
      const horizonGlow = ctx.createLinearGradient(0, H - 140, 0, H - 44);
      horizonGlow.addColorStop(0, 'rgba(0, 0, 0, 0)');
      horizonGlow.addColorStop(1, envSpec.hazardHex + '28');
      ctx.fillStyle = horizonGlow;
      ctx.fillRect(0, H - 140, W, 96);

      for (const l of ledges) {
        // Soft architectural drop shadow beneath the sculpted floating island / viaduct corbel
        ctx.fillStyle = 'rgba(7, 6, 5, 0.42)';
        ctx.fillRect(l.x + 8, l.y + l.h, l.w - 16, 8);
        ctx.fillStyle = 'rgba(7, 6, 5, 0.22)';
        ctx.fillRect(l.x + 20, l.y + l.h + 8, Math.max(0, l.w - 40), 6);
      }
      ctx.restore();

      // Side-Scrolling Parallax Cavern/Sky Silhouette Layers & Wind Speed-Lines during Egg Escape!
      if (
        sim.eggEscape &&
        sim.eggStealConfig &&
        (sim.eggEscape.phase === 'ESCAPING' || sim.eggEscape.phase === 'ESCAPED')
      ) {
        const scrollPx = sim.eggEscape.distanceScrolledPx;
        const setup = sim.eggStealConfig.biomeSetup;

        // Far parallax ridge / cavern arches (0.22x speed)
        ctx.save();
        ctx.fillStyle = setup.columnOutlineHex;
        ctx.globalAlpha = 0.42;
        const farSpan = 260;
        const farOffset = ((scrollPx * 0.22) % farSpan + farSpan) % farSpan;
        for (let bx = -farOffset - farSpan; bx < W + farSpan; bx += farSpan) {
          // Ceiling stalactite / cavern arch silhouette
          ctx.beginPath();
          ctx.moveTo(bx, 0);
          ctx.lineTo(bx + farSpan * 0.3, 0);
          ctx.lineTo(bx + farSpan * 0.5, 96);
          ctx.lineTo(bx + farSpan * 0.72, 0);
          ctx.closePath();
          ctx.fill();

          // Distant lower peak / spire silhouette
          ctx.beginPath();
          ctx.moveTo(bx + 20, H - 42);
          ctx.lineTo(bx + farSpan * 0.52, H - 185);
          ctx.lineTo(bx + farSpan * 0.92, H - 42);
          ctx.closePath();
          ctx.fill();
        }

        // Mid-ground rushing wind speed-streaks (0.85x speed) so horizontal flight speed is unmistakable
        ctx.strokeStyle = setup.columnHighlightHex;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.24;
        const streakSpan = 320;
        const streakOffset = ((scrollPx * 0.85) % streakSpan + streakSpan) % streakSpan;
        for (let row = 0; row < 7; row++) {
          const sy = 64 + row * 82;
          const rowPhase = (row * 97) % streakSpan;
          for (let sx = -streakOffset - rowPhase; sx < W + streakSpan; sx += streakSpan) {
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(sx + 58 + (row % 3) * 24, sy);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // Stamp All Sprites (Monsters, Enemy Dragon & Rider, Player Dragon & Rider) into Cellular Falling-Sand Matrix
      for (const mon of sim.monsters) {
        drawModularMonster({
          ctx,
          x: mon.x,
          y: mon.y,
          facing: mon.facing,
          flapPhase: mon.flapPhase,
          monster: mon.entity,
          isStunnedEggState: mon.isStunnedEgg,
          sandMatrix,
          sandOwner: CELL_OWNER_ENEMY,
        });
      }

      if (ed && ed.hp > 0) {
        drawModularDragonAndRider({
          ctx,
          x: ed.x,
          y: ed.y,
          facing: ed.facing,
          pitchAngle: ed.pitchAngle,
          animTime: sim.animTime,
          flapPhase: ed.flapPhase,
          dragon: ed.entity,
          loadout: ed.loadout,
          isCrouching: false,
          jawGlowProgress: ed.jawGlow,
          parryShieldActive: false,
          hitFlash: ed.hitFlashTimer > 0,
          serpentineHistory: ed.serpentineHistory,
          sandMatrix,
          sandOwner: CELL_OWNER_ENEMY,
          weaponSpinAngle:
            ed.warhammer.phase === 'SPINNING_360'
              ? ed.warhammer.spinAngle
              : undefined,
          weaponThrownOutOfHand:
            ed.warhammer.phase === 'THROWN' || ed.warhammer.phase === 'RETURNING',
          clawSlashPhase: ed.clawSlashTimer > 0 ? ed.clawSlashTimer / 0.36 : 0,
          stingerStrikePhase: ed.stingerStrikeTimer > 0 ? ed.stingerStrikeTimer / 0.36 : 0,
        });
      }

      drawModularDragonAndRider({
        ctx,
        x: p.x,
        y: p.y,
        facing: p.facing,
        pitchAngle: p.pitchAngle,
        animTime: sim.animTime,
        flapPhase: p.flapPhase,
        dragon: sim.playerDragon,
        loadout: sim.playerLoadout,
        isCrouching: p.isCrouching,
        jawGlowProgress: p.jawGlow,
        parryShieldActive: p.parryTimer > 0,
        hitFlash: p.hitFlashTimer > 0,
        squashX: p.squashX,
        squashY: p.squashY,
        serpentineHistory: p.serpentineHistory,
        sandMatrix,
        sandOwner: CELL_OWNER_PLAYER,
        weaponSpinAngle:
          p.warhammer.phase === 'SPINNING_360' ? p.warhammer.spinAngle : undefined,
        weaponThrownOutOfHand:
          p.warhammer.phase === 'THROWN' || p.warhammer.phase === 'RETURNING',
        clawSlashPhase: p.clawSlashTimer > 0 ? p.clawSlashTimer / 0.36 : 0,
        stingerStrikePhase: p.stingerStrikeTimer > 0 ? p.stingerStrikeTimer / 0.36 : 0,
      });

      // Step Cellular Falling-Sand Automaton & Process Physical Sand Particle Contact Damage!
      if (!isPaused && !sim.finished && !sim.betweenWaves) {
        sandMatrix.step(dt);

        for (const trig of sandMatrix.statusTriggers) {
          const trigArenaX = trig.x * 4;
          const trigArenaY = trig.y * 4;
          const dmgMult = trig.damageMult ?? 1.0;
          if (dmgMult <= 0) continue;

          if (
            trig.targetOwner === CELL_OWNER_PLAYER &&
            p.spawnInvulnTimer <= 0 &&
            p.sandDmgCooldown <= 0
          ) {
            const isEscapingSand = sim.eggEscape?.phase === 'ESCAPING';
            p.sandDmgCooldown = isEscapingSand ? 0.7 : 0.22;
            const scaleEscapeSand = (raw: number) =>
              isEscapingSand ? Math.min(3, Math.max(1, Math.round(raw * 0.4))) : Math.max(1, Math.round(raw));
            if (trig.sourceMat !== undefined) {
              p.lastHitMat = trig.sourceMat;
            }
            const weakTag = trig.isSuperEffective ? ' WEAKNESS!' : '';
            if (trig.status === 'SUPER_STUN') {
              const dmg = scaleEscapeSand(12 * dmgMult);
              if (!isEscapingSand) {
                p.staggerTimer = Math.max(p.staggerTimer, 1.1);
                p.focus = Math.max(0, p.focus - 18);
              }
              p.hp = Math.max(0, p.hp - dmg);
              p.hitFlashTimer = 0.16;
              spawnDamagePopup(p.x, p.y - 16, `-${dmg} GOLD OVERLOAD!`, '#facc15');
            } else if (trig.status === 'STUN') {
              const dmg = scaleEscapeSand(6 * dmgMult);
              if (!isEscapingSand) {
                p.staggerTimer = Math.max(p.staggerTimer, 0.35);
              }
              p.hp = Math.max(0, p.hp - dmg);
              spawnDamagePopup(p.x, p.y - 16, `-${dmg} SAND SHOCK${weakTag}`, '#fde047');
            } else if (trig.status === 'CORRODE') {
              const dmg = scaleEscapeSand(5 * dmgMult);
              if (!isEscapingSand) {
                p.poise = Math.max(0, p.poise - 12);
              }
              p.hp = Math.max(0, p.hp - dmg);
              spawnDamagePopup(p.x, p.y - 16, `-${dmg} ACID SAND${weakTag}`, '#4ade80');
            } else if (trig.status === 'BURN') {
              const isRunicMantle = sim.playerLoadout?.armour === 'A-04';
              if (isRunicMantle) {
                p.focus = Math.min(100, p.focus + 4);
              }
              const dmg = scaleEscapeSand(5 * dmgMult);
              p.hp = Math.max(0, p.hp - dmg);
              spawnDamagePopup(p.x, p.y - 16, `-${dmg} FIRE SAND${weakTag}`, '#fb923c');
            } else if (trig.status === 'CHILL') {
              const dmg = scaleEscapeSand(4 * dmgMult);
              if (!isEscapingSand) {
                p.chillTimer = Math.max(p.chillTimer, 1.4);
              }
              p.hp = Math.max(0, p.hp - dmg);
              spawnDamagePopup(p.x, p.y - 16, `-${dmg} FROST SAND${weakTag}`, '#38bdf8');
            } else if (trig.status === 'DRAIN_FOCUS') {
              const dmg = scaleEscapeSand(5 * dmgMult);
              p.focus = Math.max(0, p.focus - 9);
              p.hp = Math.max(0, p.hp - dmg);
              spawnDamagePopup(p.x, p.y - 16, `-${dmg} SHADOW SAND${weakTag}`, '#a855f7');
            }
          } else if (trig.targetOwner === CELL_OWNER_ENEMY) {
            // Determine whether the physical sand pixel struck the Enemy Dragon or a Wingman Monster
            let struckMonster: (typeof sim.monsters)[number] | null = null;
            for (const mon of sim.monsters) {
              if (
                !mon.isStunnedEgg &&
                mon.hp > 0 &&
                Math.hypot(mon.x - trigArenaX, mon.y - trigArenaY) < 42
              ) {
                struckMonster = mon;
                break;
              }
            }

            if (struckMonster && struckMonster.sandDmgCooldown <= 0) {
              struckMonster.sandDmgCooldown = 0.18;
              const baseSandDmg = trig.status === 'SUPER_STUN' || trig.status === 'SILVER_BANE' ? 16 : 9;
              const sandDmg = Math.max(1, Math.round(baseSandDmg * dmgMult));
              struckMonster.hp = Math.max(0, struckMonster.hp - sandDmg);
              spawnDamagePopup(
                struckMonster.x,
                struckMonster.y - 12,
                `-${sandDmg} SAND`,
                '#fb923c'
              );
              if (struckMonster.hp <= 0) {
                struckMonster.hp = 0;
                struckMonster.isStunnedEgg = true;
                struckMonster.stunTimer = 9.0;
                sim.xpEarned += struckMonster.entity.isBoss ? 120 : 35;
                soundEngine.playClash(true);
                spawnDamagePopup(struckMonster.x, struckMonster.y - 26, 'EGG STUNNED!', '#a855f7');
                spawnArenaPixelFx('joust-impact/bone-burst', struckMonster.x, struckMonster.y);
              }
            } else if (ed && ed.hp > 0 && ed.sandDmgCooldown <= 0) {
              ed.sandDmgCooldown = 0.18;
              if (trig.sourceMat !== undefined) {
                ed.lastHitMat = trig.sourceMat;
              }
              const baseSandDmg =
                trig.status === 'SUPER_STUN'
                  ? 16
                  : trig.status === 'SILVER_BANE'
                  ? 14
                  : trig.status === 'STUN'
                  ? 10
                  : 8;
              const sandDmg = Math.max(1, Math.round(baseSandDmg * dmgMult));
              if (trig.status === 'SUPER_STUN') {
                ed.staggerTimer = Math.max(ed.staggerTimer, 1.1);
              } else if (trig.status === 'STUN') {
                ed.staggerTimer = Math.max(ed.staggerTimer, 0.35);
              } else if (trig.status === 'CORRODE') {
                ed.poise = Math.max(0, ed.poise - 12);
              } else if (trig.status === 'CHILL') {
                ed.chillTimer = Math.max(ed.chillTimer, 1.4);
              }
              ed.hp = Math.max(0, ed.hp - sandDmg);
              ed.hitFlashTimer = 0.1;
              spawnDamagePopup(
                ed.x + (Math.random() - 0.5) * 22,
                ed.y - 14,
                `-${sandDmg} SAND (${trig.status})${trig.isSuperEffective ? ' WEAKNESS!' : ''}`,
                trig.isSuperEffective ? '#fde047' : '#fb923c'
              );
              if (ed.hp <= 0) {
                triggerEnemyDragonDeath(trig.sourceMat ?? ed.lastHitMat);
              }
            }
          }
        }

        // Process Cellular Falling-Sand Sheep Roasting & Royal Magic Shield Triggers
        for (const rTrig of sandMatrix.roastTriggers) {
          const rx = rTrig.x * 4;
          const ry = rTrig.y * 4;
          for (const pk of sim.pickups) {
            if (pk.item.kind === 'ROYAL' && !pk.royalShielded) {
              if (Math.hypot(wrapDeltaX(rx, pk.x, W), pk.y - ry) <= 50) {
                activateRoyalShield(pk);
                break;
              }
              continue;
            }
            if (pk.item.kind !== 'SHEEP') continue;
            if (Math.hypot(wrapDeltaX(rx, pk.x, W), pk.y - ry) <= 48) {
              pk.item = roastSheepItem(pk.item);
              pk.vx *= 0.45;
              pk.vy = Math.min(pk.vy, -110);
              spawnDamagePopup(
                pk.x,
                pk.y - 24,
                rTrig.cause === 'LIGHTNING'
                  ? 'ZAPPED → ROAST LAMB!'
                  : 'ROASTED → ROAST LAMB!',
                rTrig.cause === 'LIGHTNING' ? '#facc15' : '#fb923c'
              );
              spawnParticles(
                pk.x,
                pk.y,
                rTrig.cause === 'LIGHTNING' ? '#fde047' : '#f97316',
                12,
                150
              );
              break;
            }
          }
        }

        const fxMap: Record<string, string> = {
          SPARK_BURST: 'impacts/hit-spark',
          STEAM_CLOUD: 'spawn/poof',
          SHATTER_SHARDS: 'joust-impact/cryo-glint',
          HOLY_PURGE: 'holy/feather-burst',
          ALCHEMICAL_DETONATION: 'joust-impact/alchemical-pop',
        };
        const spawnedTrigPts: { x: number; y: number }[] = [];
        for (const fxTrig of sandMatrix.fxTriggers) {
          if (spawnedTrigPts.length >= 2) break;
          const ax = fxTrig.x * 4;
          const ay = fxTrig.y * 4;
          if (spawnedTrigPts.some((pt) => Math.hypot(pt.x - ax, pt.y - ay) < 48)) {
            continue;
          }
          spawnedTrigPts.push({ x: ax, y: ay });
          const fxId = fxMap[fxTrig.fx] ?? 'impacts/hit-spark';
          spawnArenaPixelFx(fxId, ax, ay);
        }

        // Physical Alchemical Sand Detonations: shockwave blast pickups/metals, shake camera & damage nearby flyers
        for (const exp of sandMatrix.explosionTriggers) {
          const ex = exp.x * 4;
          const ey = exp.y * 4;
          const blastRadiusArena = exp.radiusGrid * 4 + 36;
          blastPickupsFromExplosion(ex, ey, blastRadiusArena, exp.force);
          sim.shakeTrauma = Math.max(sim.shakeTrauma, 0.34);
          spawnParticles(ex, ey, '#f97316', 14, 185);
          if (exp.label) {
            spawnDamagePopup(ex, ey - 18, exp.label, '#fde047');
          }

          // Proximity blast impulse & alchemical burn to nearby Enemy Dragon
          const enemyDrg = sim.enemyDragon;
          const dragonHitRadius = 32;
          if (enemyDrg && enemyDrg.hp > 0) {
            const edx = enemyDrg.x - ex;
            const edy = enemyDrg.y - ey;
            const edist = Math.hypot(edx, edy);
            if (edist < blastRadiusArena + dragonHitRadius) {
              const falloff = Math.max(0.25, 1 - edist / (blastRadiusArena + dragonHitRadius));
              const nx = edist > 0.1 ? edx / edist : 0;
              const ny = edist > 0.1 ? edy / edist : -1;
              enemyDrg.vx += nx * exp.force * 0.55 * falloff;
              enemyDrg.vy += (ny * exp.force * 0.55 - 80) * falloff;
              const alchDmg = Math.max(4, Math.round(14 * falloff));
              enemyDrg.hp = Math.max(0, enemyDrg.hp - alchDmg);
            }
          }

          // Proximity blast impulse & damage to nearby Wild Monsters
          const monsterHitRadius = 22;
          for (const m of sim.monsters) {
            if (m.hp <= 0 || m.isStunnedEgg) continue;
            const mdx = m.x - ex;
            const mdy = m.y - ey;
            const mdist = Math.hypot(mdx, mdy);
            if (mdist < blastRadiusArena + monsterHitRadius) {
              const falloff = Math.max(0.25, 1 - mdist / (blastRadiusArena + monsterHitRadius));
              const nx = mdist > 0.1 ? mdx / mdist : 0;
              const ny = mdist > 0.1 ? mdy / mdist : -1;
              m.vx += nx * exp.force * 0.65 * falloff;
              m.vy += (ny * exp.force * 0.65 - 90) * falloff;
              const alchDmg = Math.max(3, Math.round(12 * falloff));
              m.hp = Math.max(0, m.hp - alchDmg);
            }
          }

          // Proximity blast impulse to Player Dragon
          if (sim.player.hp > 0) {
            const pdx = sim.player.x - ex;
            const pdy = sim.player.y - ey;
            const pdist = Math.hypot(pdx, pdy);
            if (pdist < blastRadiusArena + dragonHitRadius) {
              const falloff = Math.max(0.2, 1 - pdist / (blastRadiusArena + dragonHitRadius));
              const nx = pdist > 0.1 ? pdx / pdist : 0;
              const ny = pdist > 0.1 ? pdy / pdist : -1;
              sim.player.vx += nx * exp.force * 0.45 * falloff;
              sim.player.vy += (ny * exp.force * 0.45 - 65) * falloff;
            }
          }
        }

        // Hitbox-Locked Reaction PixelFX Coalescer & Combat Hit Evaluation (Section 11)
        const nowSimMs = Math.round(sim.animTime * 1000);
        if (sandMatrix.reactionBurstTriggers.length > 0) {
          const spawnedBursts = sim.reactionBurstCoalescer.trySpawnBursts(
            sandMatrix.reactionBurstTriggers,
            nowSimMs
          );
          let maxShakePx = 0;
          for (const sb of spawnedBursts) {
            sim.activeReactionBursts.push(sb);
            const cfg = REACTION_PIXELFX_CONFIGS[sb.kind];
            maxShakePx = Math.max(maxShakePx, cfg.cameraShakePx);
          }
          if (maxShakePx > 0) {
            sim.shakeTrauma = Math.max(sim.shakeTrauma, Math.min(0.55, maxShakePx * 0.08));
          }
        }

        // Step active reaction bursts & evaluate exact hitbox collisions against combatants
        for (let bIdx = sim.activeReactionBursts.length - 1; bIdx >= 0; bIdx--) {
          const burst = sim.activeReactionBursts[bIdx];
          const cfg = REACTION_PIXELFX_CONFIGS[burst.kind];
          if (nowSimMs - burst.spawnedAtMs >= cfg.durationMs) {
            sim.activeReactionBursts.splice(bIdx, 1);
            continue;
          }

          if (sim.enemyDragon && sim.enemyDragon.hp > 0) {
            const eHit = evaluateReactionBurstHit(
              burst,
              sim.enemyDragon.entity.id,
              sim.enemyDragon.x,
              sim.enemyDragon.y,
              28,
              W
            );
            if (eHit.hit) {
              sim.enemyDragon.hp = Math.max(0, sim.enemyDragon.hp - eHit.damage);
              sim.enemyDragon.poise = Math.max(0, sim.enemyDragon.poise - eHit.poiseDamage);
              sim.enemyDragon.vx += eHit.impulseX * 0.55;
              sim.enemyDragon.vy += eHit.impulseY * 0.55;
            }
          }

          for (const mon of sim.monsters) {
            if (mon.hp <= 0 || mon.isStunnedEgg) continue;
            const mHit = evaluateReactionBurstHit(
              burst,
              mon.entity.id,
              mon.x,
              mon.y,
              20,
              W
            );
            if (mHit.hit) {
              mon.hp = Math.max(0, mon.hp - mHit.damage);
              mon.vx += mHit.impulseX * 0.65;
              mon.vy += mHit.impulseY * 0.65;
            }
          }

          if (sim.player.hp > 0 && sim.player.spawnInvulnTimer <= 0) {
            const pHit = evaluateReactionBurstHit(
              burst,
              sim.playerDragon.id,
              sim.player.x,
              sim.player.y,
              26,
              W
            );
            if (pHit.hit) {
              sim.player.vx += pHit.impulseX * 0.4;
              sim.player.vy += pHit.impulseY * 0.4;
            }
          }
        }
      }

      // Composite Unified 300x170 Cellular Falling-Sand Matrix + Live PixelFX Framebuffer onto 1200x680 Arena Canvas (4x nearest-neighbor)
      if (fxCtx && fxImgData) {
        clearFrame(fxFrame);
        sandMatrix.drawToPixelFxFrame(fxFrame);
        for (const item of activePixelFxRef.current) {
          item.fx.draw(fxFrame);
        }
        composite(fxFrame, fxImgData.data, null, 1.15);
        fxCtx.putImageData(fxImgData, 0, 0);
        const prevSmoothing = ctx.imageSmoothingEnabled;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(fxOffscreen, 0, 0, W, H);
        ctx.imageSmoothingEnabled = prevSmoothing;
      }

      // Render Hitbox-Locked Reaction Burst rings & Celestial Eclipse coronae (Section 11)
      drawActiveReactionBursts(
        ctx,
        sim.activeReactionBursts,
        Math.round(sim.animTime * 1000)
      );

      // Crisp Pickup, Magic Royal Shield Bubble Overlay & Stunned Egg Labels above the 4x Pixel Canvas
      for (const pk of sim.pickups) {
        const labelY = pk.isFloatingCrown
          ? Math.min(H - 58, pk.y + Math.sin(sim.animTime * 4 + pk.x) * 4)
          : pk.y;

        // Luminous Golden Magic Royal Shield Bubble + Floating Crown Emblem
        if (pk.item.kind === 'ROYAL' && pk.royalShielded) {
          const pulse = 0.5 + 0.5 * Math.sin(sim.animTime * 5.2 + pk.x * 0.05);
          const bubbleR = 37 + pulse * 2.5;
          ctx.save();
          const grad = ctx.createRadialGradient(
            pk.x - 10,
            labelY - 12,
            4,
            pk.x,
            labelY,
            bubbleR
          );
          grad.addColorStop(0, 'rgba(254, 249, 195, 0.34)');
          grad.addColorStop(0.55, 'rgba(250, 204, 21, 0.18)');
          grad.addColorStop(0.86, 'rgba(234, 179, 8, 0.38)');
          grad.addColorStop(1, 'rgba(254, 240, 138, 0.72)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(pk.x, labelY, bubbleR, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle =
            pulse > 0.5 ? 'rgba(254, 240, 138, 0.95)' : 'rgba(250, 204, 21, 0.85)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(pk.x, labelY, bubbleR, 0, Math.PI * 2);
          ctx.stroke();

          // Glossy bubble highlight crescent
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(pk.x, labelY, bubbleR - 5, -Math.PI * 0.82, -Math.PI * 0.45);
          ctx.stroke();

          // Floating Golden Crown perched right atop the shield bubble
          const crownY = labelY - bubbleR - 8 + Math.sin(sim.animTime * 4.5) * 2.2;
          ctx.fillStyle = '#facc15';
          ctx.strokeStyle = '#713f12';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(pk.x - 13, crownY + 8);
          ctx.lineTo(pk.x - 15, crownY - 4);
          ctx.lineTo(pk.x - 6, crownY + 2);
          ctx.lineTo(pk.x, crownY - 8);
          ctx.lineTo(pk.x + 6, crownY + 2);
          ctx.lineTo(pk.x + 15, crownY - 4);
          ctx.lineTo(pk.x + 13, crownY + 8);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Ruby & diamond crown jewels
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(pk.x - 2, crownY + 2, 4, 4);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(pk.x - 1, crownY - 5, 2, 2);
          ctx.restore();
        }

        ctx.font =
          pk.armedNova ||
          pk.item.kind === 'DRAGON_EGG' ||
          (pk.item.kind === 'ROYAL' && pk.royalShielded)
            ? '800 11px "JetBrains Mono", monospace'
            : '600 11px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        if (pk.armedNova && pk.item.kind === 'GEM') {
          ctx.fillStyle = GEM_CATALOG[pk.item.gemId]?.hex ?? '#38bdf8';
          ctx.fillText('ARMED NOVA!', pk.x, labelY - 24);
        } else if (pk.item.kind === 'DRAGON_EGG') {
          const rarityHex = EGG_RARITY_ESCAPE_CONFIG[pk.item.rarity].badgeHex;
          ctx.fillStyle = rarityHex;
          ctx.fillText(
            `★ ${pk.item.name.toUpperCase()} — PRESS [S / E] TO STEAL! ★`,
            pk.x,
            labelY - 30
          );
        } else if (pk.item.kind === 'ROYAL') {
          if (pk.royalShielded) {
            ctx.fillStyle = '#fde047';
            ctx.fillText(
              `♛ ${pk.item.name.toUpperCase()} — MAGIC SHIELD [S/E CAPTURE]`,
              pk.x,
              labelY - 58
            );
          } else {
            ctx.fillStyle = '#fef08a';
            ctx.fillText(`♛ ${pk.item.name} (Royal · ${pk.item.weight}wt)`, pk.x, labelY - 26);
          }
        } else if (pk.item.kind === 'ROAST_LAMB') {
          ctx.fillStyle = '#fbbf24';
          ctx.fillText('Roast Lamb (Eat Only · 2wt)', pk.x, labelY - 20);
        } else if (pk.item.kind === 'METAL') {
          ctx.fillStyle = '#fef08a';
          ctx.fillText(`${pk.item.name} (${pk.item.weight}wt)`, pk.x, labelY - 20);
        } else {
          ctx.fillStyle = '#f8fafc';
          ctx.fillText(`${pk.item.name} (${pk.item.weight}wt)`, pk.x, labelY - 22);
        }
      }

      // Render Sculpted Biome-Specific Scrolling Obstacle Columns & Lair Exit Portal during Flappy Egg Escape!
      if (
        sim.eggEscape &&
        sim.eggStealConfig &&
        (sim.eggEscape.phase === 'ESCAPING' || sim.eggEscape.phase === 'ESCAPED')
      ) {
        const setup = sim.eggStealConfig.biomeSetup;
        const floorY = H - 44;
        const scrollPx = sim.eggEscape.distanceScrolledPx;

        // Scrolling upper cavern / sky ceiling crust border
        ctx.save();
        ctx.fillStyle = setup.columnOutlineHex;
        ctx.fillRect(0, 0, W, 16);
        const ceilTile = 32;
        const ceilOff = ((scrollPx) % ceilTile + ceilTile) % ceilTile;
        for (let cx = -ceilOff; cx < W + ceilTile; cx += ceilTile) {
          ctx.fillStyle = setup.columnPrimaryHex;
          ctx.fillRect(Math.round(cx), 0, ceilTile - 4, 12);
          ctx.fillStyle = setup.columnHighlightHex;
          ctx.fillRect(Math.round(cx) + 4, 12, ceilTile - 12, 4);
        }

        // Render every visible Flappy-style vertical obstacle column pair
        let highlightedNextGap = false;
        for (const gate of sim.eggEscape.obstacles) {
          const halfW = gate.width * 0.5;
          if (gate.x + halfW < -24 || gate.x - halfW > W + 24) continue;

          const colLeft = Math.round(gate.x - halfW);
          const colW = Math.round(gate.width);
          const gapTop = Math.round(gate.gapCenterY - gate.gapHeight * 0.5);
          const gapBottom = Math.round(gate.gapCenterY + gate.gapHeight * 0.5);
          const capH = 18;

          const drawBiomeColumn = (
            x: number,
            y: number,
            w: number,
            h: number,
            isTop: boolean
          ) => {
            if (h <= 0) return;
            // Outer dark pixel-art frame
            ctx.fillStyle = setup.columnOutlineHex;
            ctx.fillRect(x, y, w, h);

            // Inner beveled shaft
            ctx.fillStyle = setup.columnPrimaryHex;
            ctx.fillRect(x + 4, y + (isTop ? 0 : 4), w - 8, Math.max(0, h - 4));

            // Left highlight bevel + right shadow bevel
            ctx.fillStyle = setup.columnHighlightHex;
            ctx.globalAlpha = 0.45;
            ctx.fillRect(x + 6, y, 6, h);
            ctx.globalAlpha = 1;
            ctx.fillStyle = setup.columnOutlineHex;
            ctx.globalAlpha = 0.55;
            ctx.fillRect(x + w - 10, y, 6, h);
            ctx.globalAlpha = 1;

            // Biome-specific architectural masonry / ribbing / glow veins (4px pixel-grid aligned)
            for (let by = y + 12; by < y + h - 16; by += 24) {
              ctx.fillStyle = setup.columnOutlineHex;
              ctx.fillRect(x + 4, by, w - 8, 4);
              if (
                setup.escapeColumnStyle === 'VOLCANIC_PIPES' ||
                setup.escapeColumnStyle === 'BRIMSTONE_FANGS' ||
                setup.escapeColumnStyle === 'STORM_OBELISKS'
              ) {
                ctx.fillStyle = setup.columnHighlightHex;
                ctx.fillRect(x + 14, by + 6, w - 28, 4);
              } else if (
                setup.escapeColumnStyle === 'GLACIAL_ICICLES' ||
                setup.escapeColumnStyle === 'CLOUD_COLONNADES'
              ) {
                ctx.fillStyle = setup.columnHighlightHex;
                ctx.fillRect(x + 12, by + 4, 8, 12);
                ctx.fillRect(x + w - 24, by + 4, 8, 12);
              } else if (setup.escapeColumnStyle === 'RIBCAGE_SPIRES') {
                ctx.fillStyle = setup.columnHighlightHex;
                ctx.fillRect(x + 8, by + 6, w - 16, 6);
              } else {
                ctx.fillStyle = setup.columnHighlightHex;
                ctx.globalAlpha = 0.35;
                ctx.fillRect(x + 8, by + 4, w - 16, 4);
                ctx.globalAlpha = 1;
              }
            }

            // Flared column cap bordering the safe vertical gap
            const capY = isTop ? y + h - capH : y;
            ctx.fillStyle = setup.columnOutlineHex;
            ctx.fillRect(x - 6, capY, w + 12, capH);
            ctx.fillStyle = setup.columnPrimaryHex;
            ctx.fillRect(x - 2, capY + 3, w + 4, capH - 6);
            ctx.fillStyle = setup.columnHighlightHex;
            ctx.fillRect(x - 2, isTop ? capY + capH - 5 : capY + 2, w + 4, 3);

            // Pointed icicle / fang teeth for jagged biomes
            if (
              setup.escapeColumnStyle === 'GLACIAL_ICICLES' ||
              setup.escapeColumnStyle === 'BRIMSTONE_FANGS'
            ) {
              ctx.fillStyle = setup.columnHighlightHex;
              const tipBaseY = isTop ? capY + capH : capY;
              const dir = isTop ? 1 : -1;
              for (let tx = x + 6; tx < x + w - 10; tx += 16) {
                ctx.beginPath();
                ctx.moveTo(tx, tipBaseY);
                ctx.lineTo(tx + 6, tipBaseY + dir * 10);
                ctx.lineTo(tx + 12, tipBaseY);
                ctx.closePath();
                ctx.fill();
              }
            }
          };

          drawBiomeColumn(colLeft, 16, colW, Math.max(0, gapTop - 16), true);
          drawBiomeColumn(colLeft, gapBottom, colW, Math.max(0, floorY - gapBottom), false);

          // Highlight the next upcoming vertical gap with subtle pulsing flight chevrons
          if (!gate.passed && !highlightedNextGap && gate.x + halfW >= p.x - 16) {
            highlightedNextGap = true;
            const pulse = 0.55 + Math.sin(sim.animTime * 8) * 0.25;
            ctx.save();
            ctx.globalAlpha = pulse;
            ctx.fillStyle = setup.columnHighlightHex;
            ctx.font = '900 18px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('»', gate.x, gate.gapCenterY);
            ctx.restore();
          }
        }

        // Draw dramatic glowing Lair Exit Portal when approaching the end of the escape!
        const remPx = sim.eggEscape.targetDistancePx - sim.eggEscape.distanceScrolledPx;
        const exitX = p.x + remPx;
        if (exitX < W + 100) {
          const portalGrad = ctx.createLinearGradient(exitX - 28, 0, exitX + 28, 0);
          portalGrad.addColorStop(0, 'rgba(74, 222, 128, 0)');
          portalGrad.addColorStop(0.5, 'rgba(74, 222, 128, 0.36)');
          portalGrad.addColorStop(1, 'rgba(74, 222, 128, 0)');
          ctx.fillStyle = portalGrad;
          ctx.fillRect(exitX - 28, 16, 56, floorY - 16);

          ctx.strokeStyle = '#4ade80';
          ctx.lineWidth = 4;
          ctx.setLineDash([12, 8]);
          ctx.beginPath();
          ctx.moveTo(exitX, 20);
          ctx.lineTo(exitX, floorY);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = '#090b10';
          ctx.fillRect(exitX - 54, 34, 108, 22);
          ctx.strokeStyle = '#4ade80';
          ctx.lineWidth = 2;
          ctx.strokeRect(exitX - 54, 34, 108, 22);
          ctx.fillStyle = '#4ade80';
          ctx.font = '800 12px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText('LAIR EXIT', exitX, 49);
        }
        ctx.restore();
      }

      for (const mon of sim.monsters) {
        if (mon.isStunnedEgg) {
          ctx.fillStyle = '#facc15';
          ctx.font = '700 11px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText('STUNNED (Press S / E to Swallow)', mon.x, mon.y - 16);
        }
      }

      // Floating Combat Damage Popups
      for (const pop of sim.damagePopups) {
        const alpha = Math.max(0, Math.min(1, pop.ttl / pop.maxTtl));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '800 13px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#090b10';
        ctx.fillText(pop.text, pop.x + 1, pop.y + 1);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
        ctx.restore();
      }

      // High-velocity spark particles
      for (const pt of particlePoolRef.current) {
        if (!pt.active) continue;
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x, pt.y, pt.size, pt.size);
      }

      ctx.restore();

      // Throttle HUD updates to ~12Hz
      hudTick += dt;
      if (hudTick >= 0.08) {
        hudTick = 0;
        const waveClearedAll =
          !sim.infiniteMode &&
          !sim.eggEscape &&
          (!ed || ed.hp <= 0) &&
          !sim.monsters.some((m) => !m.isStunnedEgg && m.hp > 0) &&
          sim.waveIndex + 1 >= sim.waves.length;

        const infiniteTransitionBanner =
          sim.infiniteMode && sim.transitionKind === 'NEXT_ARENA'
            ? `ALL DRAGONS DEFEATED! Next biome arena in ${Math.ceil(sim.victoryCountdownTimer)}s (${sim.victoryCountdownTimer.toFixed(1)}s)...`
            : sim.infiniteMode && sim.transitionKind === 'NEXT_WAVE'
            ? `WAVE ${sim.waveIndex + 1}/4 CLEARED! Next random dragon wave incoming...`
            : '';

        const eggBanner =
          sim.eggEscape?.phase === 'NEST'
            ? ed && ed.hp > 0
              ? 'PHASE 1: Defeat the Mother Dragon OR snatch the egg [S / E] and run!'
              : 'MOTHER DRAGON SLAIN! Snatch the Dragon Egg [S / E] from the nest to begin escape!'
            : sim.eggEscape?.phase === 'ESCAPING'
            ? sim.eggEscape.motherChasing
              ? `MOTHER DRAGON CHASING! Flap [Space] through the lair gaps (${Math.max(0, Math.ceil((sim.eggEscape.targetDistancePx - sim.eggEscape.distanceScrolledPx) / 10))}m left)!`
              : `UNPURSUED ESCAPE! Flap [Space] through the lair gaps (${Math.max(0, Math.ceil((sim.eggEscape.targetDistancePx - sim.eggEscape.distanceScrolledPx) / 10))}m left)!`
            : sim.eggEscape?.phase === 'ESCAPED'
            ? 'ESCAPED WITH THE STOLEN DRAGON EGG! Returning to World Map...'
            : '';

        setHudState({
          hp: Math.round(p.hp),
          maxHp: p.maxHp,
          poise: Math.round(p.poise),
          maxPoise: p.maxPoise,
          focus: Math.round(p.focus),
          cargoWeight: calculateStomachCargoWeight(p.cargo),
          stomachCap: calculateStomachCapacity(sim.playerDragon),
          waveIdx: sim.waveIndex + 1,
          totalWaves: Math.max(1, sim.waves.length),
          enemyName:
            ed && ed.hp > 0
              ? `${ed.riderName ? `${ed.riderName} · ` : ''}${ed.entity.name} (Lv.${ed.entity.level})`
              : sim.eggEscape
              ? sim.eggEscape.phase === 'NEST'
                ? 'Mother Dragon Slain — Grab the Egg from the Nest!'
                : 'Mother Dragon Slain — Navigate the Escape Gauntlet!'
              : sim.infiniteMode
              ? 'Wave Cleared — Auto-Advancing Endless Gauntlet'
              : 'All Dragons Defeated — Grab Spoils!',
          enemyHp: ed ? Math.max(0, Math.round(ed.hp)) : 0,
          enemyMaxHp: ed ? ed.maxHp : 100,
          gulpProgress: p.gulpTimer,
          statusBanner:
            sim.startCountdownTimer > 0
              ? `JOUST BEGINS IN ${Math.ceil(sim.startCountdownTimer)}s (${sim.startCountdownTimer.toFixed(1)}s)...`
              : sim.eggEscape
              ? eggBanner
              : sim.infiniteMode
              ? infiniteTransitionBanner
              : waveClearedAll
              ? `ALL DRAGONS DEFEATED! Victory in ${Math.ceil(sim.victoryCountdownTimer)}s (${sim.victoryCountdownTimer.toFixed(1)}s) — Swallow remaining loot!`
              : '',
          betweenWavesPrompt: sim.betweenWaves,
          activeSandCells: sandMatrix.activeCellCount,
          riderName: sim.playerRiderName,
          dragonName: sim.playerDragon.name,
          dragonLevel: sim.playerDragon.level,
          dragonColorName: COLOR_CATALOG[sim.playerDragon.color].name,
          dragonBodyName: BODY_CATALOG[sim.playerDragon.body].name,
          weaponId: sim.playerLoadout?.weapon ?? 'WP-01',
          arenaTitle: sim.title,
          environmentName: ENVIRONMENT_CATALOG[sim.environmentId].name,
          infiniteMode: sim.infiniteMode,
          infiniteStage: sim.infiniteStage,
          dragonsSlain: sim.dragonsSlain,
          mountsUsed: sim.mountsUsed,
          startCountdownSec: sim.startCountdownTimer,
          victoryCountdownSec: sim.victoryCountdownTimer,
          eggStealMode: Boolean(sim.eggStealConfig),
          eggPhase: sim.eggEscape?.phase ?? 'NONE',
          eggRarity: sim.eggEscape?.rarity ?? 'Common',
          eggName: sim.eggStealConfig?.eggCargo.name ?? '',
          eggLairTitle: sim.eggStealConfig?.biomeSetup.lairTitle ?? '',
          eggProgressRatio:
            sim.eggEscape && sim.eggEscape.targetDistancePx > 0
              ? Math.min(1, sim.eggEscape.distanceScrolledPx / sim.eggEscape.targetDistancePx)
              : 0,
          eggRemainingMeters: sim.eggEscape
            ? Math.max(
                0,
                Math.ceil(
                  (sim.eggEscape.targetDistancePx - sim.eggEscape.distanceScrolledPx) / 10
                )
              )
            : 0,
          eggTotalMeters: sim.eggEscape
            ? Math.ceil(sim.eggEscape.targetDistancePx / 10)
            : 0,
          eggMotherChasing: Boolean(sim.eggEscape?.motherChasing && ed && ed.hp > 0),
          eggGatesCleared: sim.eggEscape?.gatesCleared ?? 0,
          eggTotalGates: sim.eggEscape?.totalGates ?? 0,
        });
      }

      animId = requestAnimationFrame(step);
    };

    animId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animId);
  }, [isPaused, onComplete, physicsTuning, session]);

  const triggerManualVictoryOrRetreat = (isVictory: boolean) => {
    const sim = simRef.current;
    if (sim.finished) return;
    sim.finished = true;
    const unclaimedCrown = sim.pickups.find((p) => p.isFloatingCrown && p.crownId);
    onComplete({
      status: isVictory ? 'VICTORY' : 'RETREATED',
      survivingHp: Math.max(1, Math.round(sim.player.hp)),
      xpEarned: sim.xpEarned + (isVictory ? 75 : 25),
      swallowedCargo: sim.player.cargo,
      claimedCrownId: sim.player.claimedCrownId,
      unclaimedCrownOnFloorId: unclaimedCrown?.crownId ?? null,
      droppedPlayerCrownId: sim.player.droppedOwnCrown
        ? sim.playerLoadout?.equippedCrownId ?? null
        : null,
      playerDragonRemains: null,
      enemyRemainsDropped: sim.enemyRemainsList,
      infiniteStats: sim.infiniteMode
        ? {
            stageNumber: sim.infiniteStage,
            dragonsSlain: sim.dragonsSlain,
            mountsUsed: sim.mountsUsed,
          }
        : undefined,
    });
  };

  return (
    <div className="relative w-screen h-screen bg-slate-950 overflow-hidden select-none">
      <canvas
        ref={canvasRef}
        data-testid="joust-arena-canvas"
        onClick={(e) => {
          const wId = simRef.current.playerLoadout?.weapon;
          if (wId !== 'WP-02' && wId !== 'WP-03') return;
          const rect = e.currentTarget.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) return;
          const aspect = 1200 / 680;
          const rectAspect = rect.width / rect.height;
          let renderW = rect.width;
          let renderH = rect.height;
          let offsetX = 0;
          let offsetY = 0;
          if (rectAspect > aspect) {
            renderW = rect.height * aspect;
            offsetX = (rect.width - renderW) * 0.5;
          } else {
            renderH = rect.width / aspect;
            offsetY = (rect.height - renderH) * 0.5;
          }
          const x = Math.max(0, Math.min(1200, ((e.clientX - rect.left - offsetX) / renderW) * 1200));
          const y = Math.max(0, Math.min(680, ((e.clientY - rect.top - offsetY) / renderH) * 680));
          simRef.current.pendingHookPointer = { x, y };
        }}
        className={`w-full h-full object-contain pixelated ${
          hudState.weaponId === 'WP-02' || hudState.weaponId === 'WP-03'
            ? 'cursor-crosshair'
            : ''
        }`}
      />

      {/* 3-Second Opening Joust Countdown Banner Overlay */}
      {hudState.startCountdownSec > 0 && (
        <div
          data-testid="joust-start-countdown"
          className="fixed inset-x-0 top-28 z-30 flex flex-col items-center justify-center pointer-events-none"
        >
          <div className="px-8 py-4 arcade-panel text-center">
            <span className="font-arcade text-[10px] text-amber-300 uppercase block">
              {hudState.arenaTitle} · READY!
            </span>
            <div className="font-arcade text-5xl text-amber-300 tabular-nums mt-2">
              {Math.ceil(hudState.startCountdownSec)}
            </div>
            <span className="text-[11px] font-mono font-bold text-[#d4c8ae] block mt-1.5">
              LAUNCHING IN {hudState.startCountdownSec.toFixed(1)}s
            </span>
          </div>
        </div>
      )}

      {/* 5-Second Post-Victory Countdown Banner After All Dragons Are Defeated */}
      {hudState.victoryCountdownSec > 0 && hudState.startCountdownSec <= 0 && (
        <div
          data-testid="joust-victory-countdown"
          className="fixed inset-x-0 top-28 z-30 flex flex-col items-center justify-center pointer-events-none"
        >
          <div className="px-7 py-3.5 arcade-panel border-emerald-400 text-center">
            <span className="font-arcade text-[10px] text-emerald-300 uppercase block">
              STAGE CLEAR · SWALLOW SPOILS!
            </span>
            <div className="font-arcade text-lg text-amber-300 tabular-nums mt-1.5">
              {hudState.infiniteMode ? 'NEXT ARENA' : 'VICTORY'} IN{' '}
              {hudState.victoryCountdownSec.toFixed(1)}s
            </div>
          </div>
        </div>
      )}

      {/* Top Perimeter Arcade HUD (Pointer Pass-Through) */}
      <div className="fixed inset-x-0 top-0 z-20 flex items-start justify-between px-4 py-3 pointer-events-none">
        {/* Left Cluster: Dragon HP, Rider Poise, Focus, Stomach Cargo Pips */}
        <div className="p-3 arcade-panel space-y-2 pointer-events-auto">
          <div className="flex items-center justify-between gap-5">
            <div>
              <span className="font-arcade text-[9px] text-amber-300 uppercase block">
                {hudState.riderName} · {hudState.dragonName} (LV.{hudState.dragonLevel})
              </span>
              <span className="text-[10px] font-mono text-[#afa48f] block mt-0.5">
                {hudState.dragonColorName} · {hudState.dragonBodyName} · {WEAPON_CATALOG[hudState.weaponId].name}
              </span>
              <div className="flex items-baseline gap-4 mt-1">
                <div>
                  <span className="font-arcade text-[8px] text-[#afa48f] mr-1.5">HP</span>
                  <span className="text-lg font-bold text-emerald-400 font-mono tabular-nums">
                    {hudState.hp}/{hudState.maxHp}
                  </span>
                </div>
                <div>
                  <span className="font-arcade text-[8px] text-[#afa48f] mr-1.5">POISE</span>
                  <span className="text-lg font-bold text-amber-300 font-mono tabular-nums">
                    {hudState.poise}
                  </span>
                </div>
                <div>
                  <span className="font-arcade text-[8px] text-[#afa48f] mr-1.5">FOCUS</span>
                  <span className="text-lg font-bold text-sky-300 font-mono tabular-nums">
                    {hudState.focus}%
                  </span>
                </div>
              </div>
            </div>

            {/* Stomach Weight Readout */}
            <div className="text-right">
              <span className="font-arcade text-[8px] text-[#afa48f] uppercase block">
                CARGO
              </span>
              <span className="text-lg font-bold text-amber-200 font-mono tabular-nums">
                {hudState.cargoWeight}/{hudState.stomachCap} wt
              </span>
            </div>
          </div>

          {/* Stomach Capacity Visual Arcade Meter Pips */}
          <div className="flex items-center gap-1 p-1 arcade-meter">
            {Array.from({ length: Math.min(20, hudState.stomachCap) }).map((_, idx) => {
              const filled =
                idx <
                Math.round(
                  (hudState.cargoWeight / hudState.stomachCap) *
                    Math.min(20, hudState.stomachCap)
                );
              return (
                <div
                  key={idx}
                  className={`h-2 flex-1 ${
                    filled ? 'bg-amber-400' : 'bg-[#1c1630]'
                  }`}
                />
              );
            })}
          </div>
        </div>

        {/* Center Stage, Wave & Boss Arcade Marquee */}
        <div className="px-5 py-2.5 arcade-panel text-center min-w-[350px]">
          {hudState.infiniteMode && (
            <div
              data-testid="infinite-dragons-hud-badge"
              className="font-arcade text-[9px] text-amber-300 uppercase mb-1"
            >
              INFINITE · STG {hudState.infiniteStage} · KO {hudState.dragonsSlain} · MOUNTS {hudState.mountsUsed}
            </div>
          )}
          {hudState.eggStealMode && (
            <div
              data-testid="egg-escape-hud"
              className="mb-1.5 pb-1.5 border-b border-[#3a2f59] space-y-1"
            >
              <div className="flex items-center justify-between gap-3 text-[10px] font-mono font-bold uppercase">
                <span className="text-amber-300">
                  {hudState.eggPhase === 'NEST'
                    ? 'PHASE 1: DRAGON NEST'
                    : hudState.eggPhase === 'ESCAPING'
                    ? 'PHASE 2: ESCAPE RUN'
                    : 'LAIR ESCAPED!'}
                </span>
                <span
                  className={
                    hudState.eggRarity === 'Planar'
                      ? 'text-red-400'
                      : hudState.eggRarity === 'Mythic'
                      ? 'text-purple-300'
                      : hudState.eggRarity === 'Rare'
                      ? 'text-sky-300'
                      : 'text-amber-300'
                  }
                >
                  {hudState.eggName.toUpperCase()} ({hudState.eggTotalMeters}M)
                </span>
              </div>
              {hudState.eggPhase !== 'NEST' && (
                <div className="space-y-0.5">
                  <div className="relative h-3 w-full arcade-meter overflow-hidden">
                    <div
                      className={`h-full transition-all duration-75 ${
                        hudState.eggMotherChasing ? 'bg-red-500' : 'bg-emerald-400'
                      }`}
                      style={{
                        width: `${Math.round(hudState.eggProgressRatio * 100)}%`,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono">
                    <span
                      className={
                        hudState.eggMotherChasing
                          ? 'text-red-400 font-bold'
                          : 'text-emerald-400 font-bold'
                      }
                    >
                      {hudState.eggMotherChasing
                        ? '! MOTHER CHASING !'
                        : 'MOTHER SLAIN — CLEAR'}
                    </span>
                    <span className="text-[#f8f1dc] tabular-nums">
                      GATES {hudState.eggGatesCleared}/{hudState.eggTotalGates} ·{' '}
                      {hudState.eggRemainingMeters}M LEFT
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
          <div className="font-arcade text-[9px] text-amber-300 uppercase">
            {hudState.arenaTitle} · WAVE {hudState.waveIdx}/{hudState.totalWaves}
          </div>
          <div className="text-sm font-bold text-[#f8f1dc] mt-1">
            {hudState.enemyName}
            {hudState.enemyHp > 0 && (
              <span className="ml-2 text-red-400 font-mono tabular-nums">
                ({hudState.enemyHp}/{hudState.enemyMaxHp} HP)
              </span>
            )}
          </div>
          {hudState.statusBanner && (
            <div className="text-xs font-mono font-bold text-emerald-300 mt-1">
              {hudState.statusBanner}
            </div>
          )}
        </div>

        {/* Right Cluster: Tactical Sortie Arcade Actions */}
        <div className="flex items-center gap-2 pointer-events-auto">
          {hudState.infiniteMode && (
            <button
              type="button"
              data-testid="infinite-reroll-mount-btn"
              onClick={() => simRef.current.justPressed.add('KeyR')}
              className="arcade-btn arcade-btn-violet px-3 py-2 text-[9px]"
            >
              Reroll Dragon [R]
            </button>
          )}
          {!hudState.infiniteMode &&
            ((!hudState.eggStealMode &&
              hudState.enemyHp <= 0 &&
              hudState.waveIdx >= hudState.totalWaves) ||
              (hudState.eggStealMode && hudState.eggPhase === 'ESCAPED')) && (
              <button
                type="button"
                onClick={() => triggerManualVictoryOrRetreat(true)}
                className="arcade-btn arcade-btn-emerald px-3.5 py-2 text-[9px]"
              >
                Claim Spoils
              </button>
            )}
          <button
            type="button"
            onClick={() => triggerManualVictoryOrRetreat(false)}
            className="arcade-btn arcade-btn-stone px-3 py-2 text-[9px] text-amber-200"
          >
            {hudState.infiniteMode ? 'Exit Mode' : 'Retreat'}
          </button>
          <button
            type="button"
            aria-label="Pause Game"
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePause();
            }}
            className="arcade-btn arcade-btn-stone px-3 py-2 text-[9px]"
          >
            Pause [P]
          </button>
        </div>
      </div>

      {/* Progressive 4-Wave Gauntlet Break-Off Modal (Campaign Mode) */}
      {hudState.betweenWavesPrompt && !hudState.infiniteMode && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center"
          style={{ backgroundColor: 'rgba(10, 8, 20, 0.84)' }}
        >
          <div className="w-full max-w-md p-6 arcade-panel space-y-4">
            <h2 className="font-arcade text-base text-amber-300">
              WAVE {hudState.waveIdx} CLEARED!
            </h2>
            <p className="text-sm text-[#d4c8ae] leading-relaxed">
              Dragon HP ({hudState.hp}/{hudState.maxHp}) and Stomach Cargo (
              {hudState.cargoWeight}/{hudState.stomachCap} wt) carry into Wave{' '}
              {hudState.waveIdx + 1}. Press forward or break off with your spoils?
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => triggerManualVictoryOrRetreat(false)}
                className="arcade-btn arcade-btn-stone px-3.5 py-2.5 text-[9px]"
              >
                Break Off
              </button>
              <button
                type="button"
                onClick={() => {
                  loadWave(simRef.current.waveIndex + 1);
                  setHudState((prev) => ({ ...prev, betweenWavesPrompt: false }));
                }}
                className="arcade-btn arcade-btn-gold px-4 py-2.5 text-[10px]"
              >
                Start Wave {hudState.waveIdx + 1}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Touch / Mobile & Quick Arcade Cabinet Control Deck (Bottom Perimeter) */}
      <div className="fixed inset-x-0 bottom-3 z-20 flex items-center justify-between px-4 pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onMouseDown={() => simRef.current.keysHeld.add('KeyA')}
            onMouseUp={() => simRef.current.keysHeld.delete('KeyA')}
            onTouchStart={() => simRef.current.keysHeld.add('KeyA')}
            onTouchEnd={() => simRef.current.keysHeld.delete('KeyA')}
            className="arcade-btn arcade-btn-stone px-3.5 py-2.5 text-[9px]"
          >
            LEFT [A]
          </button>
          <button
            type="button"
            onClick={() => simRef.current.justPressed.add('KeyS')}
            className="arcade-btn arcade-btn-emerald px-3.5 py-2.5 text-[9px]"
          >
            EAT/GRAB [S]
          </button>
          <button
            type="button"
            onMouseDown={() => simRef.current.keysHeld.add('KeyD')}
            onMouseUp={() => simRef.current.keysHeld.delete('KeyD')}
            onTouchStart={() => simRef.current.keysHeld.add('KeyD')}
            onTouchEnd={() => simRef.current.keysHeld.delete('KeyD')}
            className="arcade-btn arcade-btn-stone px-3.5 py-2.5 text-[9px]"
          >
            RIGHT [D]
          </button>
        </div>

        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={() => simRef.current.justPressed.add('KeyQ')}
            className="arcade-btn arcade-btn-stone px-3 py-2.5 text-[9px] text-amber-200"
          >
            DROP [Q]
          </button>
          <button
            type="button"
            onClick={() => simRef.current.justPressed.add('KeyF')}
            className="arcade-btn arcade-btn-crimson px-3.5 py-2.5 text-[9px]"
          >
            BREATH [F]
          </button>
          {hudState.weaponId === 'WP-02' && (
            <button
              type="button"
              onClick={() => simRef.current.justPressed.add('KeyC')}
              className="arcade-btn arcade-btn-cobalt px-3.5 py-2.5 text-[9px]"
            >
              WARBOW [C]
            </button>
          )}
          {hudState.weaponId === 'WP-03' && (
            <button
              type="button"
              onClick={() => simRef.current.justPressed.add('KeyC')}
              className="arcade-btn arcade-btn-gold px-3.5 py-2.5 text-[9px]"
            >
              HAMMER [C]
            </button>
          )}
          <button
            type="button"
            onClick={() => simRef.current.justPressed.add('KeyJ')}
            className="arcade-btn arcade-btn-violet px-3.5 py-2.5 text-[9px]"
          >
            RELIC [SHIFT]
          </button>
          <button
            type="button"
            onClick={() => {
              simRef.current.justPressed.add('Space');
              simRef.current.keysHeld.add('Space');
              setTimeout(() => simRef.current.keysHeld.delete('Space'), 120);
            }}
            className="arcade-btn arcade-btn-gold px-5 py-2.5 text-[10px]"
          >
            FLAP [SPACE]
          </button>
        </div>
      </div>
    </div>
  );
};
