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
  BREATH_HITBOX_SPEC,
  calculateElementalCombatDamage,
  CombatStatusKind,
  computeMortarLaunchVelocity,
  evaluateBreathWeaponHitbox,
  evaluateRelicAbilityHitbox,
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
  stepSheepBehavior,
} from '../game/resourceSprites';
import {
  ChainHookAimCandidate,
  computeChainHookAimAngle,
  createChainHookState,
  resetChainHookState,
  stampChainHookToSandMatrix,
  stepChainHook,
  triggerChainHookAction,
} from '../game/chainHook';
import {
  advanceSerpentineHistory,
  createSerpentineHistory,
  drawModularDragonAndRider,
  drawModularMonster,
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
  WorkbookSandMatrix,
} from '../simulation/WorkbookSandMatrix';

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
  });

  // Mutable simulation ref so 60Hz loop never tears down on HUD updates
  const simRef = useRef({
    finished: false,
    betweenWaves: false,
    waveIndex: 0,
    xpEarned: 0,
    hitstopTimer: 0,
    shakeTrauma: 0,
    animTime: 0,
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
      chainHook: createChainHookState(),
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
      lastHitMat?: CellMat;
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
    // Cap concurrent effects to 18 to keep 60fps rock-solid
    if (activePixelFxRef.current.length >= 18) {
      activePixelFxRef.current.shift();
    }
    activePixelFxRef.current.push({
      id: `${fxId}-${Date.now()}-${Math.random()}`,
      fx: instance,
      followTarget: opts.followTarget,
      ttl: opts.ttl,
      zoneId: opts.zoneId,
      isBreathFx: opts.isBreathFx,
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
    const wave = session.waves[idx];
    sim.waveIndex = idx;
    sim.betweenWaves = false;
    sim.player.spawnInvulnTimer = 2.5;
    sim.player.tetherTimer = 0;
    resetChainHookState(sim.player.chainHook);
    sim.combatZones = [];

    if (wave) {
      sim.enemyDragon = {
        entity: wave.dragon,
        loadout: wave.loadout,
        riderName: wave.riderName,
        x: 920,
        y: 230,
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
        lastHitMat: undefined,
        serpentineHistory: createSerpentineHistory(920, 230, Math.PI),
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
      spawnArenaPixelFx('spawn/spawn-portal', 920, 240);
    } else {
      sim.enemyDragon = null;
      sim.monsters = [];
    }
  };

  // Initialize arena pickups, cellular terrain matrix, ambient environment weather PixelFX, and wave 1 on mount
  useEffect(() => {
    const sim = simRef.current;
    activePixelFxRef.current = [];

    const ledges = [
      { x: 140, y: 450, w: 240, h: 18, cracked: false },
      { x: 480, y: 340, w: 240, h: 18, cracked: true },
      { x: 820, y: 450, w: 240, h: 18, cracked: false },
      { x: 260, y: 210, w: 200, h: 16, cracked: false },
      { x: 740, y: 210, w: 200, h: 16, cracked: false },
    ];
    sandMatrixRef.current.initBiomeArena(session.environmentId, ledges);

    // Spawn full-screen original biome weather PixelFX centered cleanly at (600, 340) -> (150, 85)
    const envFx = ENVIRONMENT_PIXELFX[session.environmentId];
    spawnArenaPixelFx(envFx.weatherFxId, 600, 340);

    const pickupPositions = [
      { x: 220, y: 432 }, // Left ledge
      { x: 580, y: 322 }, // Center cracked ledge
      { x: 920, y: 432 }, // Right ledge
      { x: 350, y: 192 }, // Upper left ledge
    ];
    sim.pickups = session.initialPickups.map((item, i) => {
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

    const ledges = [
      { x: 140, y: 450, w: 240, h: 18, cracked: false },
      { x: 480, y: 340, w: 240, h: 18, cracked: true },
      { x: 820, y: 450, w: 240, h: 18, cracked: false },
      { x: 260, y: 210, w: 200, h: 16, cracked: false },
      { x: 740, y: 210, w: 200, h: 16, cracked: false },
    ];

    const finishSession = (status: 'VICTORY' | 'RETREATED' | 'DEFEATED') => {
      const sim = simRef.current;
      if (sim.finished) return;
      sim.finished = true;

      // Check if any floating crown remains unclaimed on the arena floor
      const unclaimedCrown = sim.pickups.find((p) => p.isFloatingCrown && p.crownId);
      let playerRemains: IntactRemains | null = null;
      if (status === 'DEFEATED') {
        const res = resolveDragonPermadeathBoneDrop(session.playerDragon);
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
          ? session.playerLoadout?.equippedCrownId ?? null
          : null,
        playerDragonRemains: playerRemains,
        enemyRemainsDropped: sim.enemyRemainsList,
      });
    };

    const step = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05); // Clamped dt <= 0.05s

      const sim = simRef.current;
      const sandMatrix = sandMatrixRef.current;
      const envSpec = ENVIRONMENT_CATALOG[session.environmentId];
      const bodySpec = BODY_CATALOG[session.playerDragon.body];
      const headSpec = HEAD_CATALOG[session.playerDragon.head];
      const propSpec = PROPULSION_CATALOG[session.playerDragon.propulsion];

      const W = 1200;
      const H = 680;
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }

      if (!isPaused && !sim.finished && !sim.betweenWaves) {
        sim.animTime += dt;
        sim.shakeTrauma = Math.max(0, sim.shakeTrauma - dt * 1.8);

        if (sim.hitstopTimer > 0) {
          sim.hitstopTimer = Math.max(0, sim.hitstopTimer - dt);
        } else {
          // --- PLAYER PHYSICS & CONTROLS ---
          const p = sim.player;
          p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
          p.clashCooldown = Math.max(0, p.clashCooldown - dt);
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

          // Helper: blast nearby physical pickups (especially invulnerable Coins & Ingots!) outward from explosions
          const blastPickupsFromExplosion = (
            blastX: number,
            blastY: number,
            blastRadius: number,
            blastStrength: number
          ) => {
            for (const pk of sim.pickups) {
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

          // Unified Post-Mortem Enemy Dragon Death Handler:
          // Triggers Dragon Sand Alchemy Death Reaction (e.g., Cobalt killed by Fire melts into
          // falling SeaWater + Steam plume) AND drops Intact Bone pickup per Invariant P1!
          const triggerEnemyDragonDeath = (killerMat?: CellMat) => {
            if (!ed) return;
            sim.xpEarned += ed.entity.level * 65;
            p.tetherTimer = 0;
            if (p.chainHook.targetKind === 'ENEMY_DRAGON') {
              resetChainHookState(p.chainHook);
            }
            soundEngine.playClash(true);

            const reaction = sandMatrix.triggerDragonDeathReaction({
              arenaX: ed.x,
              arenaY: ed.y,
              dragonColor: ed.entity.color,
              killerMat: killerMat ?? ed.lastHitMat,
              owner: CELL_OWNER_ENEMY,
            });

            spawnDamagePopup(
              ed.x,
              ed.y - 32,
              reaction.popupLabel,
              reaction.resultMat === CellMat.SeaWater ? '#38bdf8' : '#facc15'
            );
            spawnArenaPixelFx(
              DRAGON_COLOR_PIXELFX[ed.entity.color].impactFxId,
              ed.x,
              ed.y
            );
            spawnArenaPixelFx('spawn/soul-rise', ed.x, ed.y);
            blastPickupsFromExplosion(ed.x, ed.y, 190, 340);

            const { droppedRemains } = resolveDragonPermadeathBoneDrop(ed.entity);
            if (droppedRemains) {
              sim.enemyRemainsList.push(droppedRemains);
              sim.pickups.push(
                createArenaPickupActor({
                  id: `pk-rem-${droppedRemains.id}`,
                  x: ed.x,
                  y: Math.min(430, ed.y + 12),
                  vy: 50,
                  item: {
                    id: `it-${droppedRemains.id}`,
                    kind: 'INTACT_BONE',
                    remains: droppedRemains,
                    name: `Intact Remains (${ed.entity.name} Lv.${ed.entity.level})`,
                    weight: droppedRemains.weight,
                  },
                  isFloatingCrown: false,
                })
              );
            }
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
              spawnArenaPixelFx('spawn/shatter-death', mon.x, mon.y);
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
          const focusRate = 4 + headSpec.focusRateBonus + (session.playerLoadout?.helmet === 'H-03' ? 3 : 0);
          p.focus = Math.min(100, p.focus + focusRate * dt);

          // Cargo weight penalty (0 for Star Void Y-M02)
          const tempDragon: DragonEntity = {
            ...session.playerDragon,
            stomachCargo: p.cargo,
          };
          const loadRatio = calculateLoadRatio(tempDragon, session.playerLoadout);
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
            spawnArenaPixelFx('spawn/shatter-death', pk.x, pk.y);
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
                  attackerLevel: session.playerDragon.level,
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
                  attackerLevel: session.playerDragon.level,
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
            // Prioritize swallowed Gems when jettisoning during combat; otherwise drop heaviest item
            let dropIdx = p.cargo.findIndex((c) => c.kind === 'GEM');
            if (dropIdx === -1) {
              dropIdx = 0;
              let bestW = -1;
              p.cargo.forEach((c, idx) => {
                if (c.weight > bestW) {
                  bestW = c.weight;
                  dropIdx = idx;
                }
              });
            }
            const [spitItem] = p.cargo.splice(dropIdx, 1);
            const spitMouth = computeDragonMouthPose({
              x: p.x,
              y: p.y,
              facing: p.facing,
              pitchAngle: p.pitchAngle,
              dragon: session.playerDragon,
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

          // Left-Hand Elemental Relic Activation (Shift / J) — Custom Hitbox-Locked PixelFX + Cellular Falling-Sand + Combat Zone!
          if (relicJustPressed && session.playerLoadout && p.relicCooldown <= 0) {
            const lhForm = session.playerLoadout.leftHandForm;
            const lhElem = session.playerLoadout.leftHandElement;
            const lhSpec = LEFT_HAND_CATALOG[lhForm];
            if (p.focus >= lhSpec.focusCost) {
              p.focus -= lhSpec.focusCost;
              p.relicCooldown = lhSpec.cooldownSec;
              soundEngine.playRelicCast();

              const gemEntry = Object.values(GEM_CATALOG).find((g) => g.element === lhElem);
              const elemHex = gemEntry?.hex ?? '#38bdf8';
              const customRelicFxId = LEFT_HAND_PIXELFX[lhForm];

              sandMatrix.emitLeftHandRelic({
                form: lhForm,
                element: lhElem,
                arenaX: p.x,
                arenaY: p.y,
                facing: p.facing,
                dragonScale: calculateDragonScale(session.playerDragon.level),
                animTime: sim.animTime,
                owner: CELL_OWNER_PLAYER,
              });

              if (lhForm === 'LH-01') {
                // LH-01 Ward Shield: 1.6s barrier + 56px frontal parry/repulse arc
                p.parryTimer = RELIC_HITBOX_SPEC['LH-01'].durationSec;
                spawnArenaPixelFx(customRelicFxId, p.x, p.y, {
                  flip: p.facing < 0,
                  element: lhElem,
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
          if (p.orbTimer > 0 && session.playerLoadout) {
            const lhElem = session.playerLoadout.leftHandElement;
            const gemEntry = Object.values(GEM_CATALOG).find((g) => g.element === lhElem);
            const elemHex = gemEntry?.hex ?? '#c084fc';
            const dScale = calculateDragonScale(session.playerDragon.level);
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
                    attackerLevel: session.playerDragon.level,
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
                    attackerLevel: session.playerDragon.level,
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

          if (p.staggerTimer <= 0) {
            if (bodySpec.isNoble) {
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
                p.facing = -1;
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
              const grav = physicsTuning.gravity * envSpec.gravityMod;
              p.vy += grav * dt;
              p.vx *= Math.pow(physicsTuning.glideDrag, dt * 60);
              p.pitchAngle = Math.atan2(p.vy * 0.25, p.facing * 200);
            }
          }

          // Cellular Environment Forces: Thermal Updrafts (ENV-01 / ENV-03 / ENV-P01) & Crosswind Gusts (ENV-03)
          const pGridMat = sandMatrix.getMat(Math.round(p.x / 4), Math.round(p.y / 4));
          if (pGridMat === CellMat.ThermalUpdraft || pGridMat === CellMat.WindPlume) {
            p.vy -= 210 * dt;
          }
          if (sandMatrix.windVx !== 0) {
            const pMass = calculateDragonMass(
              session.playerDragon.body,
              session.playerDragon.color,
              session.playerDragon.level
            );
            const windResistance = Math.max(0.35, 32 / Math.max(20, pMass));
            p.vx += sandMatrix.windVx * windResistance * 0.45 * dt;
          }

          p.flapPhase += (Math.abs(p.vx) * 0.03 + 4) * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;

          // Classic Joust Horizontal Screen Wrap (with wrap-safe SerpentinePathHistory shift)
          if (p.x < 0) {
            p.x += W;
            shiftSerpentineHistory(p.serpentineHistory, W, 0);
          }
          if (p.x > W) {
            p.x -= W;
            shiftSerpentineHistory(p.serpentineHistory, -W, 0);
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
              propulsion: session.playerDragon.propulsion,
              primaryColor: session.playerDragon.color,
              secondaryColor: session.playerDragon.secondaryColor ?? session.playerDragon.dormantColor,
              owner: CELL_OWNER_PLAYER,
            });
            if (p.auraFxTimer <= 0) {
              p.auraFxTimer = 0.55;
              const auraFxId = (NOBLE_AURA_PIXELFX as Record<string, string>)[
                session.playerDragon.propulsion
              ];
              if (auraFxId) {
                spawnArenaPixelFx(
                  auraFxId,
                  p.x - Math.cos(headHeading) * 20,
                  p.y - Math.sin(headHeading) * 20,
                  {
                    flip: p.facing < 0,
                    colorSlot: session.playerDragon.color,
                    secondaryColorSlot:
                      session.playerDragon.secondaryColor ?? session.playerDragon.dormantColor,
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
                    session.playerDragon.body === 'X-C01' ||
                    session.playerDragon.body === 'X-N04';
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
                  session.environmentId === 'ENV-02';
                p.vx *= onSlipperyIce ? 0.96 : 0.85;
                onLedge = true;
                break;
              }
            }
          }

          // Floor Hazard Bounce / Damage + PixelFX Hazard Burst + Falling-Sand Splash
          if (p.y > H - 56) {
            p.y = H - 56;
            p.vy = -210;
            if (
              session.environmentId !== 'ENV-05' &&
              session.playerDragon.color !== 'Y-M01' &&
              session.playerDragon.color !== 'Y-M03'
            ) {
              p.hp = Math.max(0, p.hp - 12);
              p.hitFlashTimer = 0.12;
              sim.shakeTrauma = 0.35;
              spawnParticles(p.x, p.y, envSpec.hazardHex, 12);
              sandMatrix.spawnPhysicalSpriteDebris(
                p.x,
                H - 48,
                session.environmentId === 'ENV-04' ? CellMat.VenomAcid : CellMat.Fire,
                hex(envSpec.hazardHex),
                12,
                140,
                CELL_OWNER_NEUTRAL
              );
              spawnArenaPixelFx(
                ENVIRONMENT_PIXELFX[session.environmentId].hazardFxId,
                p.x,
                H - 48
              );
            }
          }

          // Reusable Instant Swallow Helpers (triggered by single button press [S]/[Down]/[E] or WP-02 Chain Hook reel!)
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

            const cap = calculateStomachCapacity(session.playerDragon);
            const curW = calculateStomachCargoWeight(p.cargo);
            if (curW + pk.item.weight <= cap) {
              p.cargo.push(pk.item);
              sim.pickups.splice(idx, 1);
              p.eatAnimTimer = 0.24;
              soundEngine.playGulp();
              if (pk.item.kind === 'ROAST_LAMB') {
                p.hp = Math.min(p.maxHp, p.hp + 12);
                spawnDamagePopup(p.x, p.y - 26, '+12 HP ROAST LAMB!', '#fbbf24');
              } else if (pk.item.kind === 'GEM') {
                spawnDamagePopup(
                  p.x,
                  p.y - 26,
                  'GEM SWALLOWED (Q = NOVA!)',
                  GEM_CATALOG[pk.item.gemId].hex
                );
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
            const cap = calculateStomachCapacity(session.playerDragon);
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
            (session.playerLoadout && ARMOUR_CATALOG[session.playerLoadout.armour].fastGulp);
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

          // Active WP-02 Chain-Harpoon / Chain Hook ([C] / [K] / Click Arena / HUD Button)
          const hasChainHook = session.playerLoadout?.weapon === 'WP-02';
          const hookAnchorX = p.x + p.facing * 12;
          const hookAnchorY = p.y - 6;

          if (hasChainHook && (hookJustPressed || sim.pendingHookPointer !== null)) {
            const ptr = sim.pendingHookPointer;
            sim.pendingHookPointer = null;

            const candidates: ChainHookAimCandidate[] = [];
            if (ed && ed.hp > 0) {
              candidates.push({ x: ed.x, y: ed.y, priority: 4.0 });
            }
            for (const m of sim.monsters) {
              if (!m.isStunnedEgg && m.hp <= 0) continue;
              candidates.push({
                x: m.x,
                y: m.y,
                priority: m.isStunnedEgg ? 2.8 : 3.0,
              });
            }
            for (const pk of sim.pickups) {
              if (pk.armedNova) continue;
              candidates.push({
                x: pk.x,
                y: pk.y,
                priority: pk.isFloatingCrown ? 3.5 : 2.0,
              });
            }

            const aimAngle = computeChainHookAimAngle({
              anchorX: hookAnchorX,
              anchorY: hookAnchorY,
              facing: p.facing,
              arenaW: W,
              pointerX: ptr?.x,
              pointerY: ptr?.y,
              candidates,
            });

            const actionRes = triggerChainHookAction(
              p.chainHook,
              hookAnchorX,
              hookAnchorY,
              aimAngle
            );

            if (actionRes === 'FIRED') {
              soundEngine.playRelicCast();
              spawnArenaPixelFx('joust-ability/wp02-harpoon', hookAnchorX, hookAnchorY, {
                flip: Math.cos(aimAngle) < 0,
                weaponMaterial: session.playerLoadout?.weaponMaterial,
                owner: CELL_OWNER_PLAYER,
              });
              spawnDamagePopup(p.x, p.y - 28, 'CHAIN HOOK!', '#e2e8f0');
            } else if (actionRes === 'HARD_YANK' && p.chainHook.targetKind === 'ENEMY_DRAGON' && ed && ed.hp > 0) {
              const dx = wrapDeltaX(ed.x, hookAnchorX, W);
              const dy = hookAnchorY - ed.y;
              const dist = Math.max(1, Math.hypot(dx, dy));
              ed.vx += (dx / dist) * 260;
              ed.vy += (dy / dist) * 240;
              soundEngine.playClash(true);
              spawnArenaPixelFx('impacts/hit-spark', ed.x, ed.y);
              applyCombatHitToEnemyDragon(
                10,
                18,
                undefined,
                false,
                'YANK',
                '#f1f5f9',
                'Metal'
              );
            }
          } else if (!hasChainHook && sim.pendingHookPointer !== null) {
            sim.pendingHookPointer = null;
          }

          if (hasChainHook || p.chainHook.phase !== 'IDLE') {
            const pMass = calculateDragonMass(
              session.playerDragon.body,
              session.playerDragon.color,
              session.playerDragon.level
            );
            const edHookRef =
              ed && ed.hp > 0
                ? {
                    x: ed.x,
                    y: ed.y,
                    vx: ed.vx,
                    vy: ed.vy,
                    hp: ed.hp,
                    mass: calculateDragonMass(
                      ed.entity.body,
                      ed.entity.color,
                      ed.entity.level
                    ),
                    radius: 26 * calculateDragonScale(ed.entity.level),
                  }
                : null;
            const monsterHookRefs = sim.monsters.map((m) => ({
              ref: m,
              id: m.entity.id,
              x: m.x,
              y: m.y,
              vx: m.vx,
              vy: m.vy,
              hp: m.hp,
              isStunnedEgg: m.isStunnedEgg,
            }));

            const hookStep = stepChainHook({
              hook: p.chainHook,
              dt,
              anchorX: hookAnchorX,
              anchorY: hookAnchorY,
              playerVx: p.vx,
              playerVy: p.vy,
              playerMass: pMass,
              arenaW: W,
              arenaH: H,
              enemyDragon: edHookRef,
              monsters: monsterHookRefs,
              pickups: sim.pickups,
              isSolidTerrainAtArena: (ax, ay) =>
                sandMatrix.isSolidTerrain(Math.round(ax / 4), Math.round(ay / 4)),
            });

            // Apply updated monster reel coordinates/velocities
            for (const mr of monsterHookRefs) {
              mr.ref.x = mr.x;
              mr.ref.y = mr.y;
              mr.ref.vx = mr.vx;
              mr.ref.vy = mr.vy;
            }

            // Apply mass-weighted tether forces cleanly
            p.vx = Math.max(-440, Math.min(440, p.vx + hookStep.playerDvX));
            p.vy = Math.max(-420, Math.min(420, p.vy + hookStep.playerDvY));
            if (ed && ed.hp > 0) {
              ed.vx = Math.max(-420, Math.min(420, ed.vx + hookStep.enemyDvX));
              ed.vy = Math.max(-380, Math.min(380, ed.vy + hookStep.enemyDvY));
            }

            // Handle Chain Hook contact & retrieval events
            const ev = hookStep.events;
            if (ev.latchedEnemyDragon && ed && ed.hp > 0) {
              const hookDmg = 18 + session.playerDragon.level * 2;
              soundEngine.playClash(true);
              spawnArenaPixelFx('joust-ability/wp02-harpoon', ed.x, ed.y, {
                flip: p.facing < 0,
                weaponMaterial: session.playerLoadout?.weaponMaterial,
                owner: CELL_OWNER_PLAYER,
              });
              applyCombatHitToEnemyDragon(
                hookDmg,
                24,
                undefined,
                false,
                'HOOKED',
                '#e2e8f0',
                'Metal'
              );
            }
            if (ev.latchedMonsterId) {
              const mon = sim.monsters.find((m) => m.entity.id === ev.latchedMonsterId);
              if (mon) {
                if (mon.isStunnedEgg) {
                  soundEngine.playRelicCast();
                  spawnDamagePopup(mon.x, mon.y - 20, 'REELING EGG!', '#facc15');
                } else {
                  mon.hp = Math.max(0, mon.hp - 30);
                  soundEngine.playClash(true);
                  spawnArenaPixelFx('impacts/hit-spark', mon.x, mon.y);
                  spawnDamagePopup(mon.x, mon.y - 20, '-30 HOOKED!', '#e2e8f0');
                  if (mon.hp <= 0) {
                    mon.isStunnedEgg = true;
                    mon.stunTimer = 6.5;
                    p.chainHook.phase = 'RETRACTING';
                  }
                }
              }
            }
            if (ev.hookedPickupId) {
              const pk = sim.pickups.find((item) => item.id === ev.hookedPickupId);
              if (pk) {
                soundEngine.playRelicCast();
                spawnArenaPixelFx('impacts/hit-spark', pk.x, pk.y);
                spawnDamagePopup(pk.x, pk.y - 18, 'HOOKED LOOT!', '#4ade80');
              }
            }
            if (ev.reeledPickupId) {
              const pkIdx = sim.pickups.findIndex((item) => item.id === ev.reeledPickupId);
              if (pkIdx !== -1) {
                swallowPickupByIndex(pkIdx);
              }
            }
            if (ev.reeledMonsterId) {
              const monIdx = sim.monsters.findIndex((m) => m.entity.id === ev.reeledMonsterId);
              if (monIdx !== -1) {
                swallowStunnedMonsterByIndex(monIdx);
              }
            }
            if (ev.hitTerrain) {
              spawnParticles(p.chainHook.tipX, p.chainHook.tipY, '#e2e8f0', 7, 130);
              spawnArenaPixelFx('impacts/hit-spark', p.chainHook.tipX, p.chainHook.tipY);
            }
            if (ev.snapped) {
              spawnDamagePopup(p.x, p.y - 26, 'CHAIN SNAPPED!', '#94a3b8');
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
              dragon: session.playerDragon,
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
              session.playerDragon,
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
            ed.flapPhase += 6 * dt;

            const edChillMult = ed.chillTimer > 0 ? 0.72 : 1.0;
            const edIsNoble = BODY_CATALOG[ed.entity.body].isNoble;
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

            // (WP-02 Chain-Harpoon tether forces are now driven by active wrap-aware stepChainHook above)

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
            } else if (ed.breathCooldown <= 0) {
              ed.breathCooldown = 3.1;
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
              const edAim = computeBreathAimAngle(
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

            // Dragon-to-Dragon Joust Collision
            const dist = Math.hypot(p.x - ed.x, p.y - ed.y);
            const clashRadius =
              28 * calculateDragonScale(session.playerDragon.level) +
              26 * calculateDragonScale(ed.entity.level);

            if (dist < clashRadius && p.clashCooldown <= 0) {
              p.clashCooldown = 0.65;
              // Height advantage: lower y on screen means higher altitude!
              const heightDiff = Math.max(-1, Math.min(1, (ed.y - p.y) / 60));
              const closingSpeed = Math.hypot(p.vx - ed.vx, p.vy - ed.vy);

              const playerScore = calculateClashScore({
                heightAdvantageNormalized: heightDiff,
                closingSpeed,
                dragon: session.playerDragon,
                loadout: session.playerLoadout,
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
                session.playerDragon.body === 'X-C01' || session.playerDragon.body === 'X-N04'
              );
              blastPickupsFromExplosion(clashX, clashY, 130, 240);

              if (playerScore >= enemyScore || p.spawnInvulnTimer > 0) {
                const dmg = Math.round(28 + Math.min(35, Math.max(0, playerScore - enemyScore) * 0.45));
                soundEngine.playClash(true);

                // WP-02 Chain-Harpoon also auto-latches on melee clash win if idle!
                if (
                  session.playerLoadout?.weapon === 'WP-02' &&
                  p.chainHook.phase === 'IDLE'
                ) {
                  p.chainHook.phase = 'LATCHED';
                  p.chainHook.targetKind = 'ENEMY_DRAGON';
                  p.chainHook.targetId = 'ENEMY_DRAGON';
                  p.chainHook.latchTimer = 2.4;
                  p.chainHook.tipX = ed.x;
                  p.chainHook.tipY = ed.y;
                }

                // Trigger Custom Weapon Melee Clash PixelFX (with physical Gear metallurgy sparks!)
                if (session.playerLoadout) {
                  spawnArenaPixelFx(
                    WEAPON_PIXELFX[session.playerLoadout.weapon],
                    clashX,
                    clashY,
                    {
                      flip: p.facing < 0,
                      weaponMaterial: session.playerLoadout.weaponMaterial,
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
                  COLOR_CATALOG[session.playerDragon.color].element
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
                  dragonColorToCellMat(session.playerDragon.color),
                  hex(COLOR_CATALOG[session.playerDragon.color].primaryHex),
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
                  if (session.playerLoadout?.equippedCrownId && !p.droppedOwnCrown) {
                    p.droppedOwnCrown = true;
                    const cid = session.playerLoadout.equippedCrownId;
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
                  dragon: session.playerDragon,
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
                const attackerLv = session.playerDragon.level;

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
                const pRadius = 24 * calculateDragonScale(session.playerDragon.level);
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
                      defenderColor: session.playerDragon.color,
                      defenderSecondaryColor:
                        session.playerDragon.secondaryColor ?? session.playerDragon.dormantColor,
                      defenderLoadout: session.playerLoadout,
                    });
                    applyCombatHitToPlayer(
                      dmgRes.finalDamage,
                      dmgRes.poiseDamage,
                      dmgRes.focusDeltaDefender,
                      dmgRes.statusApplied,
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
                              session.playerDragon.level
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
            }

            if (zone.elapsed >= zone.duration) {
              sim.combatZones.splice(i, 1);
            }
          }

          // --- PHYSICAL PICKUPS: WANDERING/SKIPPING SHEEP, KICKABLE INVULNERABLE METALS & ARMED GEM NOVAS ---
          const playerScale = calculateDragonScale(session.playerDragon.level);
          const enemyScale = ed ? calculateDragonScale(ed.entity.level) : 1;
          for (let i = sim.pickups.length - 1; i >= 0; i--) {
            const pk = sim.pickups[i];
            if (pk.isFloatingCrown) continue;

            let hitTerrain = false;
            if (pk.item.kind === 'SHEEP') {
              stepSheepBehavior(pk, dt, ledges, W, H);
            } else {
              const physRes = stepPhysicalPickupBody(pk, dt, ledges, W, H);
              hitTerrain = physRes.hitTerrain;
            }

            // Dragons flying past physically kick invulnerable Metals (and loose non-armed pickups)!
            if (!pk.armedNova) {
              if (
                !p.isCrouching &&
                !eatJustPressed &&
                !(p.chainHook.targetKind === 'PICKUP' && p.chainHook.targetId === pk.id) &&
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
                if (isMetalCargo(pk.item)) {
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
                if (isMetalCargo(pk.item)) {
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

          // Check player defeat (trigger player Dragon Sand post-mortem death reaction!)
          if (p.hp <= 0) {
            sandMatrix.triggerDragonDeathReaction({
              arenaX: p.x,
              arenaY: p.y,
              dragonColor: session.playerDragon.color,
              killerMat: p.lastHitMat,
              owner: CELL_OWNER_PLAYER,
            });
            finishSession('DEFEATED');
          }

          // Check wave cleared
          const dragonCleared = !ed || ed.hp <= 0;
          const activeMonstersLeft = sim.monsters.some((m) => !m.isStunnedEgg && m.hp > 0);
          if (dragonCleared && !activeMonstersLeft) {
            if (sim.waveIndex + 1 < session.waves.length) {
              sim.betweenWaves = true;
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
          dragon: session.playerDragon,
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
        });
      }

      // Stamp active WP-02 Chain-Harpoon metallic chain links & 3-prong barbed hook into Cellular Sand Matrix
      const p = sim.player;
      const ed = sim.enemyDragon;
      if (p.chainHook.phase !== 'IDLE') {
        stampChainHookToSandMatrix({
          sandMatrix,
          hook: p.chainHook,
          anchorX: p.x + p.facing * 12,
          anchorY: p.y - 6,
          weaponMaterial: session.playerLoadout?.weaponMaterial ?? 'MAT-02',
          arenaW: W,
          animTime: sim.animTime,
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
        dragon: session.playerDragon,
        loadout: session.playerLoadout,
        isCrouching: p.isCrouching,
        jawGlowProgress: p.jawGlow,
        parryShieldActive: p.parryTimer > 0,
        hitFlash: p.hitFlashTimer > 0,
        squashX: p.squashX,
        squashY: p.squashY,
        serpentineHistory: p.serpentineHistory,
        sandMatrix,
        sandOwner: CELL_OWNER_PLAYER,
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
            p.sandDmgCooldown = 0.22;
            if (trig.sourceMat !== undefined) {
              p.lastHitMat = trig.sourceMat;
            }
            const weakTag = trig.isSuperEffective ? ' WEAKNESS!' : '';
            if (trig.status === 'SUPER_STUN') {
              const dmg = Math.max(1, Math.round(12 * dmgMult));
              p.staggerTimer = Math.max(p.staggerTimer, 1.1);
              p.focus = Math.max(0, p.focus - 18);
              p.hp = Math.max(0, p.hp - dmg);
              p.hitFlashTimer = 0.16;
              spawnDamagePopup(p.x, p.y - 16, `-${dmg} GOLD OVERLOAD!`, '#facc15');
            } else if (trig.status === 'STUN') {
              const dmg = Math.max(1, Math.round(6 * dmgMult));
              p.staggerTimer = Math.max(p.staggerTimer, 0.35);
              p.hp = Math.max(0, p.hp - dmg);
              spawnDamagePopup(p.x, p.y - 16, `-${dmg} SAND SHOCK${weakTag}`, '#fde047');
            } else if (trig.status === 'CORRODE') {
              const dmg = Math.max(1, Math.round(5 * dmgMult));
              p.poise = Math.max(0, p.poise - 12);
              p.hp = Math.max(0, p.hp - dmg);
              spawnDamagePopup(p.x, p.y - 16, `-${dmg} ACID SAND${weakTag}`, '#4ade80');
            } else if (trig.status === 'BURN') {
              const isRunicMantle = session.playerLoadout?.armour === 'A-04';
              if (isRunicMantle) {
                p.focus = Math.min(100, p.focus + 4);
              }
              const dmg = Math.max(1, Math.round(5 * dmgMult));
              p.hp = Math.max(0, p.hp - dmg);
              spawnDamagePopup(p.x, p.y - 16, `-${dmg} FIRE SAND${weakTag}`, '#fb923c');
            } else if (trig.status === 'CHILL') {
              const dmg = Math.max(1, Math.round(4 * dmgMult));
              p.chillTimer = Math.max(p.chillTimer, 1.4);
              p.hp = Math.max(0, p.hp - dmg);
              spawnDamagePopup(p.x, p.y - 16, `-${dmg} FROST SAND${weakTag}`, '#38bdf8');
            } else if (trig.status === 'DRAIN_FOCUS') {
              const dmg = Math.max(1, Math.round(5 * dmgMult));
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
                spawnArenaPixelFx('spawn/shatter-death', struckMonster.x, struckMonster.y);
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
                // Trigger Post-Mortem Dragon Sand Melt/Transmutation + Bone Drop (P1)!
                sim.xpEarned += ed.entity.level * 65;
                p.tetherTimer = 0;
                if (p.chainHook.targetKind === 'ENEMY_DRAGON') {
                  resetChainHookState(p.chainHook);
                }
                soundEngine.playClash(true);
                const reaction = sandMatrix.triggerDragonDeathReaction({
                  arenaX: ed.x,
                  arenaY: ed.y,
                  dragonColor: ed.entity.color,
                  killerMat: trig.sourceMat ?? ed.lastHitMat,
                  owner: CELL_OWNER_ENEMY,
                });
                spawnDamagePopup(
                  ed.x,
                  ed.y - 32,
                  reaction.popupLabel,
                  reaction.resultMat === CellMat.SeaWater ? '#38bdf8' : '#facc15'
                );
                spawnArenaPixelFx('spawn/soul-rise', ed.x, ed.y);
                const { droppedRemains } = resolveDragonPermadeathBoneDrop(ed.entity);
                if (droppedRemains) {
                  sim.enemyRemainsList.push(droppedRemains);
                  sim.pickups.push(
                    createArenaPickupActor({
                      id: `pk-rem-sand-${droppedRemains.id}`,
                      x: ed.x,
                      y: Math.min(430, ed.y + 12),
                      vy: 50,
                      item: {
                        id: `it-${droppedRemains.id}`,
                        kind: 'INTACT_BONE',
                        remains: droppedRemains,
                        name: `Intact Remains (${ed.entity.name} Lv.${ed.entity.level})`,
                        weight: droppedRemains.weight,
                      },
                      isFloatingCrown: false,
                    })
                  );
                }
              }
            }
          }
        }

        // Process Cellular Falling-Sand Sheep Roasting Triggers (Fire, Lava, Hellfire, CinderAsh, Lightning touching Wool!)
        for (const rTrig of sandMatrix.roastTriggers) {
          const rx = rTrig.x * 4;
          const ry = rTrig.y * 4;
          for (const pk of sim.pickups) {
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
          SHATTER_SHARDS: 'spawn/shatter-death',
          HOLY_PURGE: 'holy/feather-burst',
        };
        for (const fxTrig of sandMatrix.fxTriggers) {
          const fxId = fxMap[fxTrig.fx] ?? 'impacts/hit-spark';
          spawnArenaPixelFx(fxId, fxTrig.x * 4, fxTrig.y * 4);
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

      // Crisp Pickup & Stunned Egg Labels above the 4x Pixel Canvas
      for (const pk of sim.pickups) {
        const labelY = pk.isFloatingCrown
          ? Math.min(H - 58, pk.y + Math.sin(sim.animTime * 4 + pk.x) * 4)
          : pk.y;
        ctx.font = pk.armedNova
          ? '800 11px "JetBrains Mono", monospace'
          : '600 11px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        if (pk.armedNova && pk.item.kind === 'GEM') {
          ctx.fillStyle = GEM_CATALOG[pk.item.gemId]?.hex ?? '#38bdf8';
          ctx.fillText('ARMED NOVA!', pk.x, labelY - 24);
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
          (!ed || ed.hp <= 0) &&
          !sim.monsters.some((m) => !m.isStunnedEgg && m.hp > 0) &&
          sim.waveIndex + 1 >= session.waves.length;

        setHudState({
          hp: Math.round(p.hp),
          maxHp: p.maxHp,
          poise: Math.round(p.poise),
          maxPoise: p.maxPoise,
          focus: Math.round(p.focus),
          cargoWeight: calculateStomachCargoWeight(p.cargo),
          stomachCap: calculateStomachCapacity(session.playerDragon),
          waveIdx: sim.waveIndex + 1,
          totalWaves: Math.max(1, session.waves.length),
          enemyName:
            ed && ed.hp > 0
              ? `${ed.entity.name} (Lv.${ed.entity.level})`
              : 'Wave Cleared — Swallow Spoils or Complete Sortie',
          enemyHp: ed ? Math.max(0, Math.round(ed.hp)) : 0,
          enemyMaxHp: ed ? ed.maxHp : 100,
          gulpProgress: p.gulpTimer,
          statusBanner: waveClearedAll
            ? 'ALL WAVES CLEARED! Press [S / E] to swallow loot or claim Victory.'
            : '',
          betweenWavesPrompt: sim.betweenWaves,
          activeSandCells: sandMatrix.activeCellCount,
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
        ? session.playerLoadout?.equippedCrownId ?? null
        : null,
      playerDragonRemains: null,
      enemyRemainsDropped: sim.enemyRemainsList,
    });
  };

  return (
    <div className="relative w-screen h-screen bg-slate-950 overflow-hidden select-none">
      <canvas
        ref={canvasRef}
        data-testid="joust-arena-canvas"
        onClick={(e) => {
          if (session.playerLoadout?.weapon !== 'WP-02') return;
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
          session.playerLoadout?.weapon === 'WP-02' ? 'cursor-crosshair' : ''
        }`}
      />

      {/* Top Perimeter HUD (Pointer Pass-Through) */}
      <div className="fixed inset-x-0 top-0 z-20 flex items-start justify-between px-6 py-4 pointer-events-none">
        {/* Left Cluster: Dragon HP, Rider Poise, Focus, Stomach Cargo Pips */}
        <div
          className="p-3.5 rounded-md border border-amber-500/30 space-y-2 pointer-events-auto"
          style={{ backgroundColor: 'rgba(9, 11, 16, 0.88)' }}
        >
          <div className="flex items-center justify-between gap-6">
            <div>
              <span className="text-[11px] font-semibold tracking-wider text-amber-400 uppercase block">
                {session.playerRiderName} · {session.playerDragon.name} (Lv.{session.playerDragon.level})
              </span>
              <div className="flex items-baseline gap-4 mt-0.5">
                <div>
                  <span className="text-[10px] text-slate-400 uppercase mr-1.5">HP</span>
                  <span className="text-xl font-bold text-emerald-400 font-mono tabular-nums">
                    {hudState.hp}/{hudState.maxHp}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase mr-1.5">POISE</span>
                  <span className="text-xl font-bold text-amber-300 font-mono tabular-nums">
                    {hudState.poise}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase mr-1.5">FOCUS</span>
                  <span className="text-xl font-bold text-sky-400 font-mono tabular-nums">
                    {hudState.focus}%
                  </span>
                </div>
              </div>
            </div>

            {/* Stomach Weight Readout */}
            <div className="text-right">
              <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase block">
                STOMACH CARGO
              </span>
              <span className="text-xl font-bold text-amber-200 font-mono tabular-nums">
                {hudState.cargoWeight}/{hudState.stomachCap} wt
              </span>
            </div>
          </div>

          {/* Stomach Capacity Visual Pips */}
          <div className="flex items-center gap-1">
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
                  className={`h-2 flex-1 rounded-xs ${
                    filled ? 'bg-amber-400' : 'bg-slate-800'
                  }`}
                />
              );
            })}
          </div>
        </div>

        {/* Center Wave & Cellular Falling-Sand Arena Banner */}
        <div
          className="px-5 py-2.5 rounded-md border border-slate-700/70 text-center"
          style={{ backgroundColor: 'rgba(9, 11, 16, 0.88)' }}
        >
          <div className="text-xs font-semibold tracking-widest text-amber-400 uppercase">
            {session.title} · WAVE {hudState.waveIdx}/{hudState.totalWaves} ·{' '}
            <span className="text-emerald-400 font-mono">
              SAND+PIXELFX ({hudState.activeSandCells} VOXELS)
            </span>
          </div>
          <div className="text-sm font-bold text-slate-100 mt-0.5">
            {hudState.enemyName}
            {hudState.enemyHp > 0 && (
              <span className="ml-2 text-rose-400 font-mono tabular-nums">
                ({hudState.enemyHp}/{hudState.enemyMaxHp} HP)
              </span>
            )}
          </div>
          {hudState.statusBanner && (
            <div className="text-xs font-semibold text-emerald-400 mt-1">
              {hudState.statusBanner}
            </div>
          )}
        </div>

        {/* Right Cluster: Tactical Sortie Actions */}
        <div className="flex items-center gap-2 pointer-events-auto">
          {hudState.enemyHp <= 0 && hudState.waveIdx >= hudState.totalWaves && (
            <button
              type="button"
              onClick={() => triggerManualVictoryOrRetreat(true)}
              className="px-4 py-2 text-xs font-bold text-slate-950 uppercase bg-emerald-400 rounded hover:bg-emerald-300 cursor-pointer whitespace-nowrap"
            >
              Claim Spoils &amp; Return
            </button>
          )}
          <button
            type="button"
            onClick={() => triggerManualVictoryOrRetreat(false)}
            className="px-3.5 py-2 text-xs font-semibold text-amber-200 uppercase bg-slate-900 border border-amber-500/40 rounded hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            Break Off / Retreat
          </button>
          <button
            type="button"
            aria-label="Pause Game"
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePause();
            }}
            className="px-3 py-2 text-xs font-semibold text-slate-200 bg-slate-900 border border-slate-700 rounded hover:bg-slate-800 cursor-pointer"
          >
            Pause [P]
          </button>
        </div>
      </div>

      {/* Progressive 4-Wave Gauntlet Break-Off Modal */}
      {hudState.betweenWavesPrompt && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center"
          style={{ backgroundColor: 'rgba(9, 11, 16, 0.78)' }}
        >
          <div className="w-full max-w-md p-6 bg-slate-900 border border-amber-500/50 rounded-lg shadow-2xl space-y-4">
            <h2 className="text-2xl font-bold text-amber-200 font-display">
              Wave {hudState.waveIdx} Cleared
            </h2>
            <p className="text-sm text-slate-300">
              Attacker HP ({hudState.hp}/{hudState.maxHp}) and swallowed Stomach Cargo (
              {hudState.cargoWeight}/{hudState.stomachCap} wt) carry into Wave{' '}
              {hudState.waveIdx + 1}. Press forward or Break Off now with your current spoils?
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => triggerManualVictoryOrRetreat(false)}
                className="px-4 py-2.5 text-xs font-semibold text-slate-200 bg-slate-800 border border-slate-600 rounded hover:bg-slate-700 cursor-pointer whitespace-nowrap"
              >
                Break Off With Current Loot
              </button>
              <button
                type="button"
                onClick={() => {
                  loadWave(simRef.current.waveIndex + 1);
                  setHudState((prev) => ({ ...prev, betweenWavesPrompt: false }));
                }}
                className="px-5 py-2.5 text-xs font-bold text-slate-950 uppercase bg-amber-400 rounded hover:bg-amber-300 cursor-pointer whitespace-nowrap"
              >
                Launch Wave {hudState.waveIdx + 1}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Touch / Mobile & Quick Arcade Control Bar (Bottom Perimeter) */}
      <div className="fixed inset-x-0 bottom-3 z-20 flex items-center justify-between px-6 pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onMouseDown={() => simRef.current.keysHeld.add('KeyA')}
            onMouseUp={() => simRef.current.keysHeld.delete('KeyA')}
            onTouchStart={() => simRef.current.keysHeld.add('KeyA')}
            onTouchEnd={() => simRef.current.keysHeld.delete('KeyA')}
            className="px-4 py-2.5 text-xs font-bold text-slate-200 bg-slate-900/90 border border-slate-700 rounded cursor-pointer"
          >
            LEFT [A]
          </button>
          <button
            type="button"
            onClick={() => simRef.current.justPressed.add('KeyS')}
            className="px-4 py-2.5 text-xs font-bold text-emerald-300 bg-slate-900/90 border border-emerald-600/50 rounded hover:bg-emerald-950/60 cursor-pointer whitespace-nowrap"
          >
            EAT / GRAB [S / E]
          </button>
          <button
            type="button"
            onMouseDown={() => simRef.current.keysHeld.add('KeyD')}
            onMouseUp={() => simRef.current.keysHeld.delete('KeyD')}
            onTouchStart={() => simRef.current.keysHeld.add('KeyD')}
            onTouchEnd={() => simRef.current.keysHeld.delete('KeyD')}
            className="px-4 py-2.5 text-xs font-bold text-slate-200 bg-slate-900/90 border border-slate-700 rounded cursor-pointer"
          >
            RIGHT [D]
          </button>
        </div>

        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={() => simRef.current.justPressed.add('KeyQ')}
            className="px-3.5 py-2.5 text-xs font-semibold text-amber-300 bg-slate-900/90 border border-amber-500/40 rounded cursor-pointer whitespace-nowrap"
          >
            Jettison Cargo [Q]
          </button>
          <button
            type="button"
            onClick={() => simRef.current.justPressed.add('KeyF')}
            className="px-3.5 py-2.5 text-xs font-bold text-orange-300 bg-slate-900/90 border border-orange-500/50 rounded cursor-pointer whitespace-nowrap"
          >
            Sand+PixelFX Breath [F]
          </button>
          {session.playerLoadout?.weapon === 'WP-02' && (
            <button
              type="button"
              onClick={() => simRef.current.justPressed.add('KeyC')}
              className="px-3.5 py-2.5 text-xs font-bold text-slate-100 bg-slate-800/95 border border-slate-400/70 rounded hover:bg-slate-700 cursor-pointer whitespace-nowrap"
            >
              Chain Hook [C / Click]
            </button>
          )}
          <button
            type="button"
            onClick={() => simRef.current.justPressed.add('KeyJ')}
            className="px-4 py-2.5 text-xs font-bold text-sky-300 bg-slate-900/90 border border-sky-500/50 rounded cursor-pointer whitespace-nowrap"
          >
            Left-Hand Relic [Shift / J]
          </button>
          <button
            type="button"
            onClick={() => {
              simRef.current.justPressed.add('Space');
              simRef.current.keysHeld.add('Space');
              setTimeout(() => simRef.current.keysHeld.delete('Space'), 120);
            }}
            className="px-6 py-2.5 text-xs font-bold text-slate-950 uppercase bg-amber-400 rounded hover:bg-amber-300 cursor-pointer whitespace-nowrap"
          >
            Flap / Thrust [Space]
          </button>
        </div>
      </div>
    </div>
  );
};
