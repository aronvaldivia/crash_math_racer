import * as THREE from 'three';
import { soundEngine } from './audio';
import {
  buildCarRig,
  buildMeteorHazardMesh,
  buildPowerCrateMesh,
  buildThunderHazardMesh,
  buildTorpedoMesh,
  CarRig,
  MeteorHazardBundle,
  ParticlePool,
  SkidMarkPool,
  ThunderHazardBundle,
} from './carMesh';
import { generateRandomPowerPack, generateSingleMathCard } from './mathGen';
import { GARAGE_CARS, GarageCarSpec, getGarageCarById } from './garageCars';
import type { NetCarDef, NetRaceSnapshot } from './netTypes';
import {
  createAndeanMountainEnvironment,
  createGoldenHourEnvironment,
  createVolcanicCalderaEnvironment,
} from './pbrTextures';
import { buildShowroomStage, ShowroomStage } from './showroom';
import { buildRaceTrack, TrackData } from './track';
import {
  createGolemBossState,
  getGeyserState,
  getGolemViewSnapshot,
  getRockfallPose,
  stepGolemBossState,
  type GolemBossState,
  type GolemViewSnapshot,
} from './trackMath';
import {
  GameMode,
  GamePhase,
  HudSnapshot,
  MathCard,
  MathChallengeState,
  PowerType,
  TrackId,
} from './types';

interface CarEntity {
  id: number;
  name: string;
  isPlayer: boolean;
  colorHex: number;
  colorCss: string;
  rig: CarRig;
  x: number;
  y: number;
  groundY: number;
  slopePitch: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  speed: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  invulnTimer: number;
  hitFlash: number;
  steerVisual: number;
  wheelSpin: number;
  isDrifting: boolean;
  driftCharge: number;
  activePower: PowerType | null;
  powerTimer: number;
  powerMaxTimer: number;
  jumpTimer: number;
  jumpDuration: number;
  jumpHeight: number;
  slowTimer: number;
  boostPadCooldown: number;
  rampCooldown: number;
  rockHitCooldown: number;
  geyserHitCooldown: number;
  gateHitCooldown: number;
  waterSplashAccum: number;
  fireTickAccum: number;
  fireHitCooldowns: Map<number, number>;
  trackT: number;
  prevTrackT: number;
  sampleIndex: number;
  onShortcut: boolean;
  lap: number;
  totalProgress: number;
  kills: number;
  score: number;
  lastAttackerId: number | null;
  lastAttackerTimer: number;
  aiLaneOffset: number;
  aiLaneTimer: number;
  aiSkill: number;
  aiInventory: PowerType[];
  aiPowerCooldown: number;
  netTargetX: number;
  netTargetY: number;
  netTargetZ: number;
  netTargetVx: number;
  netTargetVz: number;
  netTargetYaw: number;
  netSteerInput: number;
  speedMult: number;
  accelMult: number;
  turnMult: number;
}

interface PowerCrate {
  id: number;
  x: number;
  y: number;
  z: number;
  active: boolean;
  respawnTimer: number;
  phase: number;
  group: THREE.Group;
  core: THREE.Mesh;
  ring: THREE.Mesh;
  disposables: Array<{ dispose: () => void }>;
}

interface TorpedoProjectile {
  id: number;
  ownerId: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  life: number;
  sampleIndex: number;
  group: THREE.Group;
  plume: THREE.Mesh;
  disposables: Array<{ dispose: () => void }>;
}

interface HazardZone {
  id: number;
  kind: 'meteor' | 'thunder';
  ownerId: number;
  isPlayerOwned: boolean;
  x: number;
  z: number;
  radius: number;
  timer: number;
  duration: number;
  detonated: boolean;
  aftermathTimer: number;
  aftermathDuration: number;
  meteorBundle?: MeteorHazardBundle;
  thunderBundle?: ThunderHazardBundle;
  group: THREE.Group;
  disposables: Array<{ dispose: () => void }>;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onMathChange: (math: MathChallengeState) => void;
  onPhaseChange: (phase: GamePhase) => void;
  onSendInput?: (throttle: number, steer: number, handbrake: boolean) => void;
  onSendMathAnswer?: (choiceIndex: number) => void;
  onSendActivateSlot?: (slotIndex: number) => void;
  onSendCastTargeted?: (slotIndex: number, worldX: number, worldZ: number) => void;
}

// Pre-allocated math scratch objects for zero GC inside tick loop
const _camGoal = new THREE.Vector3();
const _lookGoal = new THREE.Vector3();
const _camCurrentLook = new THREE.Vector3();

const CAR_RADIUS = 1.9;
const BASE_TOP_SPEED = 62; // ~223 km/h visual display
const RIVAL_CONFIGS = [
  { name: 'Viper', colorHex: 0x15803d, colorCss: '#22c55e', skill: 0.96 },
  { name: 'Apex', colorHex: 0x1d4ed8, colorCss: '#3b82f6', skill: 0.93 },
  { name: 'Titan', colorHex: 0x334155, colorCss: '#64748b', skill: 0.90 },
  { name: 'Bolt', colorHex: 0xb91c1c, colorCss: '#ef4444', skill: 0.94 },
  { name: 'Nova', colorHex: 0x94a3b8, colorCss: '#cbd5e1', skill: 0.88 },
];

export class CrashCarEngine {
  private container: HTMLElement;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private callbacks: EngineCallbacks;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private outdoorLightsGroup!: THREE.Group;
  private outdoorEnvRT!: THREE.RenderTarget;
  private andeanEnvRT!: THREE.RenderTarget;
  private volcanoEnvRT!: THREE.RenderTarget;
  private outdoorSkyColor = new THREE.Color(0xc99c7c);
  private andeanSkyColor = new THREE.Color(0x64a8e0);
  private volcanoSkyColor = new THREE.Color(0x1b0b0e);
  private studioSkyColor = new THREE.Color(0x0d1429);
  private outdoorFog = new THREE.FogExp2(0xc99c7c, 0.0012);
  private andeanFog = new THREE.FogExp2(0x9bc4e2, 0.00038);
  private volcanoFog = new THREE.FogExp2(0x280e10, 0.00044);
  private studioFog = new THREE.FogExp2(0x0d1429, 0.015);
  private showroomStage!: ShowroomStage;
  private readonly sunOffset = new THREE.Vector3(-185, 92, 145);
  private isSoftwareGl = false;
  private selectedTrackId: TrackId = 'coastal';
  private track!: TrackData;
  private particles!: ParticlePool;
  private skidMarks!: SkidMarkPool;

  private cars: CarEntity[] = [];
  private crates: PowerCrate[] = [];
  private torpedoes: TorpedoProjectile[] = [];
  private hazards: HazardZone[] = [];
  private nextTorpedoId = 1;
  private nextHazardId = 1;
  private gateBrokenTimer = 0;
  private golemState: GolemBossState | null = null;
  private onlineGolemView: GolemViewSnapshot | null = null;
  private disposables: Array<{ dispose: () => void }> = [];

  private phase: GamePhase = 'title';
  private mode: GameMode = 'race';
  private totalLaps = 3;

  private keysHeld = new Set<string>();
  private frameId = 0;
  private disposed = false;
  private lastTime = performance.now();
  private hudEmitAccum = 0;

  // Dynamic camera & game-feel state
  private cameraShake = 0;
  private trackTrembleTimer = 0;
  private trackTrembleStrength = 0;
  private hitstopTimer = 0;
  private damageFlash = 0;
  private showroomYaw: number | null = null;
  private showroomDragging = false;
  private showroomLastPointerX = 0;
  private selectedCarSpec: GarageCarSpec = GARAGE_CARS[0];
  private selectedColorHex: number = GARAGE_CARS[0].defaultColorHex;
  private raceElapsed = 0;
  private bannerText: string | null = null;
  private bannerColor = '#38bdf8';
  private bannerTimer = 0;
  private winnerName: string | null = null;
  private countdownTimer = 0;
  private goDisplayTimer = 0;
  private lastCountdownStep = -1;

  // Math challenge state (no slow-mo, full-speed continuous driving)
  private mathState: MathChallengeState = {
    active: false,
    card: null,
    timeRemaining: 0,
    maxTime: 7,
    feedback: null,
  };
  private mathFeedbackTimer = 0;
  private mathSolved = 0;
  private mathAttempts = 0;
  private playerInventory: PowerType[] = [];
  private targetingSlot: number | null = null;

  // Online multiplayer mode state
  private isOnlineMode = false;
  private localCarIndex = 0;
  private allowTitleEnterStart = true;
  private onlineCountdownStep = -1;
  private onlineInputAccum = 0;
  private lastSentThrottle = 0;
  private lastSentSteer = 0;
  private lastSentHandbrake = false;
  private mathAnswerLocked = false;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.initScene();
    this.bindEvents();
    this.resetEntities();
    this.applySceneVisualMode(true);
    this.lastTime = performance.now();
    this.tick();
  }

  private getLocalCar(): CarEntity | undefined {
    return this.cars[this.localCarIndex];
  }

  public setShowroomPreview(carId: string, colorHex: number): void {
    const spec = getGarageCarById(carId);
    this.selectedCarSpec = spec;
    this.selectedColorHex = colorHex;
    if (this.showroomStage) {
      this.showroomStage.heroRig.setPaintColor(colorHex);
      this.showroomStage.heroRig.setWingStyle(spec.wingStyle);
    }
  }

  public setTrackId(trackId: TrackId): void {
    this.selectedTrackId = trackId;
    if (this.track && this.track.trackId !== trackId) {
      this.rebuildTrack(trackId);
    }
  }

  private rebuildCratesFromTrack(): void {
    for (const cr of this.crates) {
      this.scene.remove(cr.group);
      cr.disposables.forEach((d) => d.dispose());
    }
    this.crates = [];
    for (const spawn of this.track.crateSpawns) {
      const meshBundle = buildPowerCrateMesh();
      meshBundle.group.position.set(spawn.x, spawn.y, spawn.z);
      meshBundle.group.visible = this.phase !== 'title';
      this.scene.add(meshBundle.group);
      this.crates.push({
        id: spawn.id,
        x: spawn.x,
        y: spawn.y,
        z: spawn.z,
        active: true,
        respawnTimer: 0,
        phase: spawn.phase,
        ...meshBundle,
      });
    }
  }

  private rebuildTrack(trackId: TrackId): void {
    this.selectedTrackId = trackId;
    if (this.track) {
      this.scene.remove(this.track.group);
      this.track.disposables.forEach((d) => d.dispose());
    }
    this.track = buildRaceTrack(this.renderer, trackId);
    this.track.group.visible = this.phase !== 'title';
    this.scene.add(this.track.group);
    this.golemState = this.track.golemBoss ? createGolemBossState(this.track.golemBoss) : null;
    this.onlineGolemView = null;
    this.rebuildCratesFromTrack();
    if (this.phase !== 'title') {
      this.applySceneVisualMode(false);
    } else {
      soundEngine.stopBackgroundMusic();
    }
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private applySceneVisualMode(isShowroom: boolean): void {
    if (!this.showroomStage || !this.track) return;
    this.showroomStage.group.visible = isShowroom;
    this.track.group.visible = !isShowroom;
    this.outdoorLightsGroup.visible = !isShowroom;
    this.particles.mesh.visible = !isShowroom;
    this.skidMarks.mesh.visible = !isShowroom;

    for (let i = 0; i < this.crates.length; i++) {
      this.crates[i].group.visible = !isShowroom && this.crates[i].active;
    }
    for (let i = 0; i < this.cars.length; i++) {
      this.cars[i].rig.root.visible = !isShowroom && this.cars[i].alive;
    }

    const isMachu = this.track.trackId === 'machu_picchu';
    const isVolcano = this.track.trackId === 'volcano';
    const isTron = this.track.trackId === 'tron_grid';
    if (isShowroom) {
      this.scene.background = this.studioSkyColor;
      this.scene.fog = this.studioFog;
      this.scene.environment = this.showroomStage.studioEnvRT.texture;
      this.renderer.toneMappingExposure = 1.08;
    } else if (isMachu) {
      this.scene.background = this.andeanSkyColor;
      this.scene.fog = this.andeanFog;
      this.scene.environment = this.andeanEnvRT.texture;
      this.renderer.toneMappingExposure = 1.02;
      if (this.hemiLight) {
        this.hemiLight.color.setHex(0xdbeafe);
        this.hemiLight.groundColor.setHex(0x3a4d2b);
        this.hemiLight.intensity = 0.98;
      }
      if (this.sunLight) {
        this.sunLight.color.setHex(0xfff5e4);
        this.sunLight.intensity = 2.25;
      }
      if (this.rimLight) {
        this.rimLight.color.setHex(0x93c5fd);
        this.rimLight.intensity = 0.78;
      }
    } else if (isVolcano) {
      this.scene.background = this.volcanoSkyColor;
      this.scene.fog = this.volcanoFog;
      this.scene.environment = this.volcanoEnvRT.texture;
      this.renderer.toneMappingExposure = 1.08;
      if (this.hemiLight) {
        this.hemiLight.color.setHex(0xfdba74);
        this.hemiLight.groundColor.setHex(0x7c2d12);
        this.hemiLight.intensity = 0.92;
      }
      if (this.sunLight) {
        this.sunLight.color.setHex(0xffb38a);
        this.sunLight.intensity = 2.15;
      }
      if (this.rimLight) {
        this.rimLight.color.setHex(0xf97316);
        this.rimLight.intensity = 0.95;
      }
    } else if (isTron) {
      this.scene.background = new THREE.Color(0x030712);
      this.scene.fog = new THREE.FogExp2(0x030712, 0.0014);
      this.scene.environment = this.volcanoEnvRT.texture;
      this.renderer.toneMappingExposure = 1.15;
      if (this.hemiLight) {
        this.hemiLight.color.setHex(0x06b6d4);
        this.hemiLight.groundColor.setHex(0x030712);
        this.hemiLight.intensity = 1.2;
      }
      if (this.sunLight) {
        this.sunLight.color.setHex(0x38bdf8);
        this.sunLight.intensity = 2.6;
      }
      if (this.rimLight) {
        this.rimLight.color.setHex(0xf97316);
        this.rimLight.intensity = 1.4;
      }
    } else {
      this.scene.background = this.outdoorSkyColor;
      this.scene.fog = this.outdoorFog;
      this.scene.environment = this.outdoorEnvRT.texture;
      this.renderer.toneMappingExposure = 0.96;
      if (this.hemiLight) {
        this.hemiLight.color.setHex(0xfde68a);
        this.hemiLight.groundColor.setHex(0x3b312a);
        this.hemiLight.intensity = 0.86;
      }
      if (this.sunLight) {
        this.sunLight.color.setHex(0xffcb8c);
        this.sunLight.intensity = 2.05;
      }
      if (this.rimLight) {
        this.rimLight.color.setHex(0x7dd3fc);
        this.rimLight.intensity = 0.72;
      }
    }

    if (isShowroom) {
      this.showroomYaw = null;
      this.camera.position.set(-2.2, 1.95, 5.65);
      _camCurrentLook.set(-1.1, 0.72, 0.0);
      this.camera.lookAt(_camCurrentLook);
      this.camera.fov = 40;
      this.camera.updateProjectionMatrix();
    } else if (Math.abs(this.camera.fov - 58) > 0.1) {
      this.camera.fov = 58;
      this.camera.updateProjectionMatrix();
    }
  }

  public setTitleEnterEnabled(enabled: boolean): void {
    this.allowTitleEnterStart = enabled;
  }

  public setMinimapCanvas(canvas: HTMLCanvasElement | null): void {
    this.minimapCanvas = canvas;
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  private rebuildRoster(
    defs: Array<{
      id: number;
      name: string;
      isLocal: boolean;
      colorHex: number;
      colorCss: string;
      skill: number;
    }>
  ): void {
    for (const c of this.cars) {
      this.scene.remove(c.rig.root);
      c.rig.disposables.forEach((d) => d.dispose());
    }
    this.cars = [];
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    let localIdx = 0;

    defs.forEach((def, idx) => {
      if (def.isLocal) localIdx = idx;
      const rig = buildCarRig(
        def.colorHex,
        def.isLocal,
        maxAniso,
        def.isLocal ? undefined : def.name
      );
      this.scene.add(rig.root);
      this.cars.push(
        this.createCarEntity(
          def.id,
          def.name,
          def.isLocal,
          def.colorHex,
          def.colorCss,
          rig,
          def.skill
        )
      );
    });
    this.localCarIndex = localIdx;
  }

  private restoreSoloRoster(): void {
    const hex = this.selectedColorHex;
    const css = `#${hex.toString(16).padStart(6, '0')}`;
    const defs = [
      { id: 0, name: 'TÚ', isLocal: true, colorHex: hex, colorCss: css, skill: 1.0 },
      ...RIVAL_CONFIGS.map((cfg, idx) => ({
        id: idx + 1,
        name: cfg.name,
        isLocal: false,
        colorHex: cfg.colorHex,
        colorCss: cfg.colorCss,
        skill: cfg.skill,
      })),
    ];
    this.rebuildRoster(defs);
    const localCar = this.getLocalCar();
    if (localCar) {
      localCar.maxHp = this.selectedCarSpec.maxHp;
      localCar.hp = this.selectedCarSpec.maxHp;
      localCar.speedMult = this.selectedCarSpec.speedMult;
      localCar.accelMult = this.selectedCarSpec.accelMult;
      localCar.turnMult = this.selectedCarSpec.turnMult;
      localCar.rig.setWingStyle(this.selectedCarSpec.wingStyle);
    }
  }

  public startGame(mode: GameMode, trackId?: TrackId): void {
    soundEngine.unlock();
    this.isOnlineMode = false;
    const targetTrackId = trackId ?? this.selectedTrackId;
    if (this.track.trackId !== targetTrackId) {
      this.rebuildTrack(targetTrackId);
    } else {
      this.selectedTrackId = targetTrackId;
    }
    this.restoreSoloRoster();
    this.mode = mode;
    this.totalLaps = mode === 'race' ? 3 : 99;
    this.winnerName = null;
    this.raceElapsed = 0;
    this.gateBrokenTimer = 0;
    this.mathSolved = 0;
    this.mathAttempts = 0;
    this.mathAnswerLocked = false;
    this.damageFlash = 0;
    this.cameraShake = 0;
    this.hitstopTimer = 0;
    this.clearMathChallenge(false);
    this.targetingSlot = null;
    this.resetEntities();
    this.applySceneVisualMode(false);
    this.countdownTimer = 3.0;
    this.goDisplayTimer = 0;
    this.lastCountdownStep = 3;
    this.track.setTrafficLightStage('red');
    soundEngine.playCountdownBeep(false);
    this.phase = 'playing';
    if (targetTrackId === 'tron_grid') {
      soundEngine.playBackgroundMusic('tron_grid', '/public/assets/aistudio/MONTAGEM_TOPGGO__Ultra_Slowed_Version__43f4fd94.mp3');
    } else {
      soundEngine.stopBackgroundMusic();
    }
    this.bannerText = null;
    this.bannerTimer = 0;
    this.callbacks.onPhaseChange('playing');
    this.emitHudNow();
  }

  public startOnlineRace(payload: {
    mode: GameMode;
    trackId: TrackId;
    totalLaps: number;
    myCarId: number;
    carDefs: NetCarDef[];
    snapshot: NetRaceSnapshot;
  }): void {
    soundEngine.unlock();
    this.isOnlineMode = true;
    const targetTrackId = payload.trackId ?? payload.snapshot.trackId ?? 'coastal';
    if (this.track.trackId !== targetTrackId) {
      this.rebuildTrack(targetTrackId);
    } else {
      this.selectedTrackId = targetTrackId;
    }
    this.mode = payload.mode;
    this.totalLaps = payload.totalLaps;
    this.winnerName = null;
    this.raceElapsed = payload.snapshot.raceElapsed;
    this.gateBrokenTimer = payload.snapshot.gateBrokenTimer ?? 0;
    this.onlineGolemView = payload.snapshot.golem ?? null;
    this.mathSolved = 0;
    this.mathAttempts = 0;
    this.mathAnswerLocked = false;
    this.damageFlash = 0;
    this.cameraShake = 0;
    this.hitstopTimer = 0;
    this.playerInventory = [];
    this.targetingSlot = null;
    this.clearMathChallenge(false);
    this.clearAllTorpedoes();
    this.clearAllHazards();
    this.skidMarks?.clear();

    this.rebuildRoster(
      payload.carDefs.map((d) => ({
        id: d.id,
        name: d.name,
        isLocal: d.id === payload.myCarId,
        colorHex: d.colorHex,
        colorCss: d.colorCss,
        skill: 1.0,
      }))
    );

    this.onlineCountdownStep = -1;
    this.lastSentThrottle = 0;
    this.lastSentSteer = 0;
    this.lastSentHandbrake = false;
    this.bannerText = null;
    this.bannerTimer = 0;
    this.phase = 'playing';
    this.applySceneVisualMode(false);
    if (targetTrackId === 'tron_grid') {
      soundEngine.playBackgroundMusic('tron_grid', '/public/assets/aistudio/MONTAGEM_TOPGGO__Ultra_Slowed_Version__43f4fd94.mp3');
    } else {
      soundEngine.stopBackgroundMusic();
    }

    this.applyOnlineSnapshot({
      snapshot: payload.snapshot,
      myInventory: [],
      myMathSolved: 0,
      myMathAttempts: 0,
    });

    // Snap cars and camera directly to starting grid pose
    for (const car of this.cars) {
      car.x = car.netTargetX;
      car.y = car.netTargetY;
      car.z = car.netTargetZ;
      car.yaw = car.netTargetYaw;
      const proj = this.track.projectPoint(car.x, car.z);
      car.sampleIndex = proj.sampleIndex;
      car.groundY = proj.groundY;
      car.slopePitch = Math.atan(proj.slopeY);
      car.rig.root.position.set(car.x, car.y, car.z);
      car.rig.root.rotation.order = 'YXZ';
      car.rig.root.rotation.set(-car.slopePitch, car.yaw, 0);
    }
    const localCar = this.getLocalCar();
    if (localCar) {
      const fx = Math.sin(localCar.yaw);
      const fz = Math.cos(localCar.yaw);
      this.camera.position.set(
        localCar.x - fx * 11,
        localCar.groundY + 5.2,
        localCar.z - fz * 11
      );
      _camCurrentLook.set(
        localCar.x + fx * 6,
        localCar.groundY + 1.5,
        localCar.z + fz * 6
      );
      this.camera.lookAt(_camCurrentLook);
    }

    this.callbacks.onPhaseChange('playing');
    this.emitHudNow();
  }

  public applyOnlineSnapshot(payload: {
    snapshot: NetRaceSnapshot;
    myInventory: PowerType[];
    myMathSolved: number;
    myMathAttempts: number;
  }): void {
    if (!this.isOnlineMode) return;
    const snap = payload.snapshot;
    this.mode = snap.mode;
    this.totalLaps = snap.totalLaps;
    this.raceElapsed = snap.raceElapsed;
    this.gateBrokenTimer = snap.gateBrokenTimer ?? 0;
    this.onlineGolemView = snap.golem ?? null;
    this.playerInventory = payload.myInventory;
    this.mathSolved = payload.myMathSolved;
    this.mathAttempts = payload.myMathAttempts;

    // Sync countdown semáforo transitions
    if (snap.countdownStep !== this.onlineCountdownStep) {
      this.onlineCountdownStep = snap.countdownStep;
      if (snap.countdownStep === 3) {
        this.track.setTrafficLightStage('red');
        soundEngine.playCountdownBeep(false);
      } else if (snap.countdownStep === 2 || snap.countdownStep === 1) {
        this.track.setTrafficLightStage('amber');
        soundEngine.playCountdownBeep(false);
      } else if (snap.countdownStep === 0) {
        this.track.setTrafficLightStage('green');
        soundEngine.playCountdownBeep(true);
      } else {
        this.track.setTrafficLightStage('off');
      }
    }

    // Reconcile cars
    for (const sc of snap.cars) {
      const car = this.cars.find((c) => c.id === sc.id);
      if (!car) continue;

      const wasAlive = car.alive;
      if (car.isPlayer && sc.hp < car.hp) {
        this.damageFlash = Math.min(1, this.damageFlash + 0.6);
      }

      car.netTargetX = sc.x;
      car.netTargetY = sc.y;
      car.netTargetZ = sc.z;
      car.netTargetVx = sc.vx;
      car.netTargetVz = sc.vz;
      car.netTargetYaw = sc.yaw;
      car.netSteerInput = sc.steerInput;

      const distSnap = Math.hypot(sc.x - car.x, sc.z - car.z);
      if ((!wasAlive && sc.alive) || distSnap > 30) {
        car.x = sc.x;
        car.y = sc.y;
        car.z = sc.z;
        car.yaw = sc.yaw;
      }

      car.vx = sc.vx;
      car.vz = sc.vz;
      car.speed = sc.speed;
      car.hp = sc.hp;
      car.maxHp = sc.maxHp;
      car.alive = sc.alive;
      car.respawnTimer = sc.respawnTimer;
      car.invulnTimer = sc.invulnTimer;
      car.hitFlash = sc.hitFlash;
      car.isDrifting = sc.isDrifting;
      car.driftCharge = sc.driftCharge;
      car.activePower = sc.activePower;
      car.powerTimer = sc.powerTimer;
      car.powerMaxTimer = sc.powerMaxTimer;
      car.slowTimer = sc.slowTimer;
      car.lap = sc.lap;
      car.totalProgress = sc.totalProgress;
      car.kills = sc.kills;
      car.score = sc.score;
      if (!car.alive) {
        car.rig.root.visible = false;
      }
    }

    // Reconcile crates
    const activeSet = new Set(snap.activeCratesMask);
    for (const cr of this.crates) {
      const shouldBeActive = activeSet.has(cr.id);
      cr.active = shouldBeActive;
      cr.group.visible = shouldBeActive;
    }

    // Reconcile torpedoes
    const snapTorpMap = new Map(snap.torpedoes.map((t) => [t.id, t]));
    for (let i = this.torpedoes.length - 1; i >= 0; i--) {
      const tp = this.torpedoes[i];
      const next = snapTorpMap.get(tp.id);
      if (!next) {
        this.removeTorpedoAt(i);
      } else {
        tp.x = next.x;
        tp.z = next.z;
        tp.vx = next.vx;
        tp.vz = next.vz;
        tp.yaw = next.yaw;
        const proj = this.track.projectPoint(tp.x, tp.z, tp.sampleIndex);
        tp.sampleIndex = proj.sampleIndex;
        tp.group.position.set(tp.x, proj.groundY + 1.05, tp.z);
        tp.group.rotation.y = tp.yaw;
        snapTorpMap.delete(tp.id);
      }
    }
    for (const nt of snapTorpMap.values()) {
      const bundle = buildTorpedoMesh();
      const proj = this.track.projectPoint(nt.x, nt.z);
      bundle.group.position.set(nt.x, proj.groundY + 1.05, nt.z);
      bundle.group.rotation.y = nt.yaw;
      this.scene.add(bundle.group);
      this.torpedoes.push({
        id: nt.id,
        ownerId: nt.ownerId,
        x: nt.x,
        z: nt.z,
        vx: nt.vx,
        vz: nt.vz,
        yaw: nt.yaw,
        life: 3,
        sampleIndex: proj.sampleIndex,
        ...bundle,
      });
    }

    // Reconcile hazards
    const localCarId = this.getLocalCar()?.id ?? -1;
    const snapHzMap = new Map(snap.hazards.map((h) => [h.id, h]));
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const hz = this.hazards[i];
      const next = snapHzMap.get(hz.id);
      if (!next) {
        this.removeHazardAt(i);
      } else {
        hz.timer = next.timer;
        hz.detonated = next.detonated;
        hz.aftermathTimer = next.aftermathTimer;
        if (hz.detonated) {
          if (hz.kind === 'meteor' && hz.meteorBundle) {
            hz.meteorBundle.meteorBody.visible = false;
            hz.meteorBundle.pulseRing.visible = false;
            hz.meteorBundle.shockwave.visible = true;
          } else if (hz.kind === 'thunder' && hz.thunderBundle) {
            hz.thunderBundle.pulseRing.visible = false;
            hz.thunderBundle.boltGroup.visible = true;
          }
        }
        snapHzMap.delete(hz.id);
      }
    }
    for (const nh of snapHzMap.values()) {
      const isPlayerOwned = nh.ownerId === localCarId;
      const hzGroundY = this.track.projectPoint(nh.x, nh.z).groundY;
      if (nh.kind === 'meteor') {
        const bundle = buildMeteorHazardMesh(nh.radius, isPlayerOwned);
        bundle.group.position.set(nh.x, hzGroundY, nh.z);
        this.scene.add(bundle.group);
        this.hazards.push({
          id: nh.id,
          kind: 'meteor',
          ownerId: nh.ownerId,
          isPlayerOwned,
          x: nh.x,
          z: nh.z,
          radius: nh.radius,
          timer: nh.timer,
          duration: nh.duration,
          detonated: nh.detonated,
          aftermathTimer: nh.aftermathTimer,
          aftermathDuration: nh.aftermathDuration,
          meteorBundle: bundle,
          group: bundle.group,
          disposables: bundle.disposables,
        });
      } else {
        const bundle = buildThunderHazardMesh(nh.radius, isPlayerOwned);
        bundle.group.position.set(nh.x, hzGroundY, nh.z);
        this.scene.add(bundle.group);
        this.hazards.push({
          id: nh.id,
          kind: 'thunder',
          ownerId: nh.ownerId,
          isPlayerOwned,
          x: nh.x,
          z: nh.z,
          radius: nh.radius,
          timer: nh.timer,
          duration: nh.duration,
          detonated: nh.detonated,
          aftermathTimer: nh.aftermathTimer,
          aftermathDuration: nh.aftermathDuration,
          thunderBundle: bundle,
          group: bundle.group,
          disposables: bundle.disposables,
        });
      }
    }

    // Trigger local VFX, SFX & Banners from authoritative server events
    const localCar = this.getLocalCar();
    for (const ev of snap.events) {
      if (ev.kind === 'crash') {
        const evGroundY = this.track.projectPoint(ev.x, ev.z).groundY;
        this.particles.spawnBurst(ev.x, evGroundY + 0.85, ev.z, 10, 0xfbbf24, 14, 0.95, 18, 0.42);
        if (ev.carA === localCarId || ev.carB === localCarId) {
          soundEngine.playCrash(ev.intensity);
          this.cameraShake = Math.min(1.0, this.cameraShake + 0.25 + ev.intensity * 0.48);
        }
      } else if (ev.kind === 'explosion') {
        const evGroundY = this.track.projectPoint(ev.x, ev.z).groundY;
        this.particles.spawnExplosion(ev.x, evGroundY + 0.2, ev.z, ev.colorHex);
        const d = localCar ? Math.hypot(localCar.x - ev.x, localCar.z - ev.z) : 999;
        if (ev.targetId === localCarId || d < 120) {
          soundEngine.playExplosion();
        }
        if (ev.targetId === localCarId) {
          this.cameraShake = 1.0;
          this.showBanner('¡AUTO DESTRUIDO! Reapareciendo...', '#ef4444', 1.9);
        }
      } else if (ev.kind === 'crate_pickup') {
        const evGroundY = this.track.projectPoint(ev.x, ev.z).groundY;
        this.particles.spawnBurst(ev.x, evGroundY + 1.3, ev.z, 16, 0x38bdf8, 13, 1.1, 10, 0.55);
        if (ev.carId === localCarId) {
          soundEngine.playCratePickup();
        }
      } else if (ev.kind === 'power_activate') {
        if (ev.power === 'repair') {
          this.particles.spawnBurst(ev.x, ev.y + 1.0, ev.z, 18, 0x22c55e, 10, 1.1, 6, 0.6);
          if (ev.carId === localCarId) soundEngine.playCratePickup();
        } else if (ev.power === 'fire') {
          this.particles.spawnBurst(ev.x, ev.y + 1.0, ev.z, 20, 0xff6b00, 14, 1.2, 8, 0.55);
          if (ev.carId === localCarId) soundEngine.playFireIgnite();
        } else if (ev.power === 'torpedo') {
          if (ev.carId === localCarId) soundEngine.playTorpedoLaunch();
        } else if (ev.power === 'blink') {
          this.particles.spawnBurst(ev.x, ev.y + 0.45, ev.z, 18, 0xc084fc, 15, 1.15, 8, 0.45);
          if (ev.carId === localCarId) soundEngine.playBlinkJump();
        } else if (ev.carId === localCarId) {
          soundEngine.playCratePickup();
        }
      } else if (ev.kind === 'boost_pad') {
        this.particles.spawnBurst(ev.x, ev.y + 0.45, ev.z, 12, 0x38bdf8, 12, 0.9, 6, 0.35);
        if (ev.carId === localCarId) {
          soundEngine.playCratePickup();
          this.showBanner('¡ACELERADOR TURBO!', '#38bdf8', 0.9);
        }
      } else if (ev.kind === 'ramp_launch') {
        this.particles.spawnBurst(ev.x, ev.y + 0.5, ev.z, 16, 0xfacc15, 14, 1.1, 8, 0.45);
        if (ev.carId === localCarId) {
          soundEngine.playBlinkJump();
          this.showBanner('¡RAMPA AÉREA! +60', '#facc15', 1.1);
        }
      } else if (ev.kind === 'gate_smash') {
        this.particles.spawnBurst(ev.x, ev.y + 2.2, ev.z, 26, 0xfacc15, 18, 1.3, 14, 0.55);
        if (ev.carId === localCarId) {
          soundEngine.playCrash(0.8);
          this.cameraShake = Math.min(1, this.cameraShake + 0.35);
          this.showBanner('¡PUERTA DEL ATAJO DESTROZADA! +150', '#facc15', 1.6);
        }
      } else if (ev.kind === 'rock_hit') {
        this.particles.spawnBurst(ev.x, ev.y + 1.0, ev.z, 14, 0xd6d3d1, 14, 1.0, 12, 0.42);
        if (ev.carId === localCarId) {
          soundEngine.playCrash(0.75);
          this.cameraShake = Math.min(1, this.cameraShake + 0.48);
          this.showBanner(`¡ROCA DE MONTAÑA! -${ev.dmg} HP`, '#fb923c', 1.2);
        }
      } else if (ev.kind === 'geyser_hit') {
        this.particles.spawnBurst(ev.x, ev.y + 2.2, ev.z, 22, 0xf97316, 16, 1.35, 16, 0.52);
        this.particles.spawnBurst(ev.x, ev.y + 3.0, ev.z, 12, 0xfef08a, 14, 1.0, 18, 0.42);
        if (ev.carId === localCarId) {
          soundEngine.playCrash(0.8);
          this.cameraShake = Math.min(1, this.cameraShake + 0.52);
          this.showBanner(`¡GÉISER DE LAVA! -${ev.dmg} HP`, '#fb923c', 1.3);
        }
      } else if (ev.kind === 'golem_roar') {
        this.particles.spawnBurst(ev.x, ev.y + 30.0, ev.z, 36, 0xf97316, 20, 1.8, 28, 0.78);
        this.particles.spawnBurst(ev.x, ev.y + 32.0, ev.z, 18, 0xfef08a, 18, 1.3, 32, 0.65);
        const d = localCar ? Math.hypot(localCar.x - ev.x, localCar.z - ev.z) : 999;
        if (d < 260) {
          soundEngine.playGolemRoar();
          if (d < 110) {
            this.cameraShake = Math.min(1, this.cameraShake + 0.32 * (1 - d / 110));
          }
        }
      } else if (ev.kind === 'golem_slam') {
        this.particles.spawnBurst(ev.x, ev.y + 0.8, ev.z, 42, 0xf97316, 28, 1.9, 20, 0.62);
        this.particles.spawnBurst(ev.x, ev.y + 1.0, ev.z, 22, 0xfef08a, 22, 1.4, 26, 0.50);
        const d = localCar ? Math.hypot(localCar.x - ev.x, localCar.z - ev.z) : 999;
        if (d < 175) {
          const prox = THREE.MathUtils.clamp(1 - d / 175, 0, 1);
          soundEngine.playGolemSlam(0.28 + prox * 0.85);
          this.cameraShake = Math.min(1.0, this.cameraShake + 0.28 + prox * 0.72);
          this.trackTrembleTimer = 0.44;
          this.trackTrembleStrength = Math.max(this.trackTrembleStrength, 0.25 + prox * 0.8);
        }
      } else if (ev.kind === 'golem_crush') {
        if (ev.shielded) {
          this.particles.spawnBurst(ev.x, ev.y + 1.2, ev.z, 24, 0x38bdf8, 18, 1.3, 12, 0.5);
          if (ev.carId === localCarId) {
            this.cameraShake = Math.min(1, this.cameraShake + 0.65);
            this.showBanner('¡TU ESCUDO RESISTIÓ EL MARTILLAZO!', '#38bdf8', 1.6);
          }
        } else {
          this.particles.spawnExplosion(ev.x, ev.y + 0.3, ev.z, 0xf97316);
          if (ev.carId === localCarId) {
            this.cameraShake = 1.0;
            this.showBanner('¡APLASTADO POR EL GÓLEM DE LAVA!', '#ef4444', 2.0);
          }
        }
      } else if (ev.kind === 'hazard_spawn') {
        const d = localCar ? Math.hypot(localCar.x - ev.x, localCar.z - ev.z) : 999;
        if (ev.ownerId === localCarId || d < 95) {
          if (ev.hazardKind === 'meteor') soundEngine.playMeteorIncoming();
          else soundEngine.playThunderCharge();
        }
      } else if (ev.kind === 'hazard_impact') {
        const d = localCar ? Math.hypot(localCar.x - ev.x, localCar.z - ev.z) : 999;
        const isOwned = ev.ownerId === localCarId;
        const evGroundY = this.track.projectPoint(ev.x, ev.z).groundY;
        if (ev.hazardKind === 'meteor') {
          this.particles.spawnExplosion(ev.x, evGroundY + 0.5, ev.z, 0xf97316);
          if (isOwned || d < 130) soundEngine.playMeteorImpact();
          if (d < 45) this.cameraShake = Math.min(1.0, this.cameraShake + 0.45 * (1 - d / 45));
        } else {
          this.particles.spawnBurst(ev.x, evGroundY + 0.9, ev.z, 26, 0xfef08a, 18, 1.35, 14, 0.48);
          this.particles.spawnBurst(ev.x, evGroundY + 1.2, ev.z, 14, 0x38bdf8, 16, 1.15, 8, 0.42);
          if (isOwned || d < 130) soundEngine.playThunderStrike();
          if (d < 40) this.cameraShake = Math.min(1.0, this.cameraShake + 0.3 * (1 - d / 40));
        }

        if (isOwned && ev.hitNames.length > 0) {
          this.showBanner(
            ev.hazardKind === 'meteor'
              ? `¡METEORO ALCANZÓ A ${ev.hitNames.slice(0, 2).join(', ').toUpperCase()}!`
              : `¡TRUENO RALENTIZÓ A ${ev.hitNames.slice(0, 2).join(', ').toUpperCase()}!`,
            ev.hazardKind === 'meteor' ? '#fb923c' : '#facc15',
            1.7
          );
        } else if (ev.hitCarIds.includes(localCarId)) {
          if (ev.hazardKind === 'meteor') {
            this.cameraShake = Math.min(1.0, this.cameraShake + 0.65);
            this.showBanner('¡IMPACTO DE METEORO!', '#ef4444', 1.6);
          } else {
            this.cameraShake = Math.min(1.0, this.cameraShake + 0.45);
            this.showBanner('¡TRUENO! Ralentizado -30% (1.0s)', '#facc15', 1.4);
          }
        }
      } else if (ev.kind === 'torpedo_hit') {
        if (ev.targetId === localCarId) {
          this.cameraShake = Math.min(1.0, this.cameraShake + 0.65);
          this.showBanner('¡IMPACTO DE TORPEDO! -30% Vel (1s)', '#fb7185', 1.3);
        } else if (ev.ownerId === localCarId) {
          const victim = this.cars.find((c) => c.id === ev.targetId);
          this.showBanner(
            `¡TORPEDO IMPACTO A ${(victim?.name ?? 'RIVAL').toUpperCase()}!`,
            '#fb7185',
            1.4
          );
        }
      } else if (ev.kind === 'kill') {
        if (ev.killerId === localCarId) {
          this.showBanner(`¡ELIMINASTE A ${ev.victimName.toUpperCase()}! +250`, '#facc15', 1.8);
        }
      } else if (ev.kind === 'lap') {
        if (ev.carId === localCarId) {
          const isFinal = ev.lap === ev.totalLaps;
          soundEngine.playLapBeep(isFinal);
          this.showBanner(
            isFinal ? '¡ÚLTIMA VUELTA!' : `VUELTA ${ev.lap} / ${ev.totalLaps}`,
            '#facc15',
            1.7
          );
        }
      } else if (ev.kind === 'banner') {
        if (ev.targetCarId === null || ev.targetCarId === localCarId) {
          this.showBanner(ev.text, ev.color, ev.duration);
        }
      }
    }

    if (snap.winnerName !== null && this.phase !== 'gameover') {
      this.winnerName = snap.winnerName;
      this.phase = 'gameover';
      this.keysHeld.clear();
      this.targetingSlot = null;
      this.clearMathChallenge(true);
      soundEngine.updateEngine(0, false, false, false, 1);
      soundEngine.playMathSuccess();
      soundEngine.stopBackgroundMusic();
      this.emitHudNow();
      this.callbacks.onPhaseChange('gameover');
    }
  }

  public applyOnlineMathPrompt(payload: {
    card: Omit<MathCard, 'answer'>;
    timeRemaining: number;
    maxTime: number;
  }): void {
    if (!this.isOnlineMode) return;
    this.mathAnswerLocked = false;
    this.mathState = {
      active: true,
      card: { ...payload.card, answer: 0 },
      timeRemaining: payload.timeRemaining,
      maxTime: payload.maxTime,
      feedback: null,
    };
    this.callbacks.onMathChange({ ...this.mathState });
  }

  public applyOnlineMathResult(payload: {
    ok: boolean;
    message: string;
    grantedPowers?: PowerType[];
    inventory: PowerType[];
    mathSolved: number;
    mathAttempts: number;
  }): void {
    if (!this.isOnlineMode) return;
    this.mathAnswerLocked = false;
    this.playerInventory = payload.inventory;
    this.mathSolved = payload.mathSolved;
    this.mathAttempts = payload.mathAttempts;

    if (payload.ok) soundEngine.playMathSuccess();
    else soundEngine.playMathFail();

    this.mathState = {
      ...this.mathState,
      active: true,
      feedback: {
        ok: payload.ok,
        message: payload.message,
        grantedPowers: payload.grantedPowers,
      },
    };
    this.mathFeedbackTimer = payload.ok ? 1.05 : 0.8;
    this.callbacks.onMathChange({ ...this.mathState });
    this.emitHudNow();
  }

  public syncOnlineInventory(inventory: PowerType[]): void {
    if (!this.isOnlineMode) return;
    this.playerInventory = inventory;
    this.emitHudNow();
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.targetingSlot = null;
      this.keysHeld.clear();
      if (this.isOnlineMode) {
        this.callbacks.onSendInput?.(0, 0, false);
      }
      soundEngine.updateEngine(0, false, false, false, 1);
      this.callbacks.onPhaseChange('paused');
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.lastTime = performance.now();
      this.callbacks.onPhaseChange('playing');
    }
  }

  public returnToTitle(): void {
    this.isOnlineMode = false;
    this.restoreSoloRoster();
    this.phase = 'title';
    this.countdownTimer = 0;
    this.goDisplayTimer = 0;
    this.lastCountdownStep = -1;
    this.onlineCountdownStep = -1;
    this.targetingSlot = null;
    this.track.setTrafficLightStage('off');
    this.keysHeld.clear();
    this.clearMathChallenge(false);
    this.resetEntities();
    this.applySceneVisualMode(true);
    soundEngine.updateEngine(0, false, false, false, 1);
    soundEngine.stopBackgroundMusic();
    this.callbacks.onPhaseChange('title');
  }

  public answerMathChoice(choiceIndex: number): void {
    if (!this.mathState.active || this.mathState.feedback || !this.mathState.card) {
      return;
    }
    const card = this.mathState.card;
    if (choiceIndex < 0 || choiceIndex >= card.choices.length) return;

    if (this.isOnlineMode) {
      if (this.mathAnswerLocked) return;
      this.mathAnswerLocked = true;
      this.callbacks.onSendMathAnswer?.(choiceIndex);
      return;
    }

    const chosen = card.choices[choiceIndex];
    this.mathAttempts++;

    if (chosen === card.answer) {
      this.mathSolved++;
      soundEngine.playMathSuccess();
      const player = this.getLocalCar();
      const openSlots = 3 - this.playerInventory.length;
      if (openSlots > 0) {
        const rolled = generateRandomPowerPack(3, this.playerInventory);
        const granted = rolled.slice(0, openSlots);
        const overflow = 3 - granted.length;
        if (overflow > 0 && player) {
          player.score += overflow * 75;
        }
        this.playerInventory = [...this.playerInventory, ...granted];
        this.mathState = {
          ...this.mathState,
          feedback: {
            ok: true,
            message:
              granted.length === 3
                ? '¡GANASTE 3 PODERES! [Q · E · R]'
                : `¡+${granted.length} PODERES! (+${overflow * 75} pts extra)`,
            grantedPowers: granted,
          },
        };
      } else {
        if (player) player.score += 200;
        this.mathState = {
          ...this.mathState,
          feedback: { ok: true, message: '¡CORRECTO! Ranuras llenas (+200 pts)' },
        };
      }
      this.mathFeedbackTimer = 1.05;
      this.emitHudNow();
    } else {
      soundEngine.playMathFail();
      this.mathState = {
        ...this.mathState,
        feedback: { ok: false, message: `¡Perdiste la caja! Era ${card.answer}` },
      };
      this.mathFeedbackTimer = 0.8;
    }
    this.callbacks.onMathChange({ ...this.mathState });
  }

  public activateInventorySlot(slotIndex: number): void {
    const activeCountdown = this.isOnlineMode
      ? this.onlineCountdownStep > 0
      : this.countdownTimer > 0;
    if (this.phase !== 'playing' || activeCountdown) return;
    const player = this.getLocalCar();
    if (!player || !player.alive) return;
    if (slotIndex < 0 || slotIndex >= this.playerInventory.length) return;

    const power = this.playerInventory[slotIndex];

    // Targeted global powers enter enlarged minimap aiming mode on Q/E/R or slot click
    if (power === 'meteor' || power === 'thunder') {
      if (this.targetingSlot === slotIndex) {
        this.targetingSlot = null;
      } else {
        this.targetingSlot = slotIndex;
        soundEngine.playTargetLock();
      }
      this.emitHudNow();
      return;
    }

    this.targetingSlot = null;

    if (this.isOnlineMode) {
      this.callbacks.onSendActivateSlot?.(slotIndex);
      return;
    }

    const next = [...this.playerInventory];
    next.splice(slotIndex, 1);
    this.playerInventory = next;

    soundEngine.playCratePickup();
    this.activatePowerOnCar(power, player);
    this.emitHudNow();
  }

  public cancelTargeting(): void {
    if (this.targetingSlot === null) return;
    this.targetingSlot = null;
    this.emitHudNow();
  }

  public castTargetedPowerOnMinimap(normX: number, normY: number): void {
    const activeCountdown = this.isOnlineMode
      ? this.onlineCountdownStep > 0
      : this.countdownTimer > 0;
    if (this.phase !== 'playing' || activeCountdown) return;
    if (this.targetingSlot === null) return;
    const player = this.getLocalCar();
    if (!player || !player.alive) {
      this.targetingSlot = null;
      this.emitHudNow();
      return;
    }

    const slotIdx = this.targetingSlot;
    if (slotIdx < 0 || slotIdx >= this.playerInventory.length) {
      this.targetingSlot = null;
      this.emitHudNow();
      return;
    }

    const power = this.playerInventory[slotIdx];
    if (power !== 'meteor' && power !== 'thunder') {
      this.targetingSlot = null;
      this.emitHudNow();
      return;
    }

    const canvas = this.minimapCanvas;
    const w = canvas ? canvas.width : 368;
    const h = canvas ? canvas.height : 272;
    const { minX, minZ, scale, offsetX, offsetY } = this.getMinimapMetrics(w, h);

    const mx = THREE.MathUtils.clamp(normX, 0, 1) * w;
    const my = THREE.MathUtils.clamp(normY, 0, 1) * h;
    const rawX = minX + (mx - offsetX) / scale;
    const rawZ = minZ + (my - offsetY) / scale;

    // Snap onto drivable track or shortcut ribbon so minimap clicks hit cleanly
    const proj = this.track.projectPoint(rawX, rawZ);
    let targetX = proj.closestX;
    let targetZ = proj.closestZ;
    const sc = this.track.shortcut;
    if (sc) {
      const scProj = sc.projectPoint(rawX, rawZ);
      const dMain = Math.hypot(rawX - proj.closestX, rawZ - proj.closestZ);
      const dSc = Math.hypot(rawX - scProj.closestX, rawZ - scProj.closestZ);
      if (dSc < dMain && dSc < sc.halfWidth + 14) {
        const clampedScLat = THREE.MathUtils.clamp(
          scProj.lateralOffset,
          -(sc.halfWidth - 1.5),
          sc.halfWidth - 1.5
        );
        targetX = scProj.closestX + scProj.nx * clampedScLat;
        targetZ = scProj.closestZ + scProj.nz * clampedScLat;
      } else {
        const clampedLat = THREE.MathUtils.clamp(
          proj.lateralOffset,
          -(this.track.halfWidth - 1.5),
          this.track.halfWidth - 1.5
        );
        targetX = proj.closestX + proj.nx * clampedLat;
        targetZ = proj.closestZ + proj.nz * clampedLat;
      }
    } else {
      const clampedLat = THREE.MathUtils.clamp(
        proj.lateralOffset,
        -(this.track.halfWidth - 1.5),
        this.track.halfWidth - 1.5
      );
      targetX = proj.closestX + proj.nx * clampedLat;
      targetZ = proj.closestZ + proj.nz * clampedLat;
    }

    this.targetingSlot = null;

    if (this.isOnlineMode) {
      this.callbacks.onSendCastTargeted?.(slotIdx, targetX, targetZ);
      this.emitHudNow();
      return;
    }

    const next = [...this.playerInventory];
    next.splice(slotIdx, 1);
    this.playerInventory = next;

    this.spawnHazard(power, player, targetX, targetZ);
    this.emitHudNow();
  }

  public cancelMathChallenge(): void {
    if (!this.mathState.active) return;
    this.clearMathChallenge(true);
  }

  private activatePowerOnCar(power: PowerType, car: CarEntity): void {
    const fx = Math.sin(car.yaw);
    const fz = Math.cos(car.yaw);

    if (power === 'repair') {
      car.hp = Math.min(car.maxHp, car.hp + 60);
      car.score += 100;
      this.particles.spawnBurst(car.x, car.y + 1.0, car.z, 18, 0x22c55e, 10, 1.1, 6, 0.6);
      if (car.isPlayer) this.showBanner('¡REPARACIÓN +60 HP!', '#22c55e', 1.6);
    } else if (power === 'nitro') {
      car.activePower = 'nitro';
      car.powerMaxTimer = 5.0;
      car.powerTimer = 5.0;
      car.score += 100;
      car.vx += fx * 22;
      car.vz += fz * 22;
      if (car.isPlayer) this.showBanner('¡NITRO TURBO ACTIVADO!', '#38bdf8', 1.8);
    } else if (power === 'shield') {
      car.activePower = 'shield';
      car.powerMaxTimer = 6.0;
      car.powerTimer = 6.0;
      car.score += 100;
      if (car.isPlayer) this.showBanner('¡EMBESTIDA TITAN + ESCUDO!', '#f59e0b', 1.8);
    } else if (power === 'fire') {
      car.activePower = 'fire';
      car.powerMaxTimer = 6.0;
      car.powerTimer = 6.0;
      car.fireTickAccum = 0;
      car.fireHitCooldowns.clear();
      car.score += 100;
      this.particles.spawnBurst(car.x, car.y + 1.0, car.z, 20, 0xff6b00, 14, 1.2, 8, 0.55);
      if (car.isPlayer) {
        soundEngine.playFireIgnite();
        this.showBanner('¡PRENDER FUEGO ACTIVADO!', '#f97316', 1.8);
      }
    } else if (power === 'torpedo') {
      car.score += 75;
      this.spawnTorpedo(car);
      if (car.isPlayer) {
        soundEngine.playTorpedoLaunch();
        this.showBanner('¡TORPEDO LANZADO!', '#fb7185', 1.4);
      }
    } else if (power === 'blink') {
      car.jumpDuration = 0.84;
      car.jumpTimer = 0.84;
      car.jumpHeight = 5.6;
      car.score += 90;
      // Forward surge so the leap clears up to 3 cars in a row cleanly
      const vFwd = car.vx * fx + car.vz * fz;
      const targetFwd = Math.max(vFwd + 18, 66);
      car.vx += fx * (targetFwd - vFwd);
      car.vz += fz * (targetFwd - vFwd);
      this.particles.spawnBurst(car.x, car.groundY + 0.45, car.z, 18, 0xc084fc, 15, 1.15, 8, 0.45);
      if (car.isPlayer) {
        soundEngine.playBlinkJump();
        this.showBanner('¡SALTO BLINK!', '#c084fc', 1.3);
      }
    }
  }

  private spawnTorpedo(shooter: CarEntity): void {
    const fx = Math.sin(shooter.yaw);
    const fz = Math.cos(shooter.yaw);
    const startX = shooter.x + fx * 3.2;
    const startZ = shooter.z + fz * 3.2;
    const speed = 138;
    const bundle = buildTorpedoMesh();
    const proj = this.track.projectPoint(startX, startZ, shooter.sampleIndex);
    bundle.group.position.set(startX, proj.groundY + 1.05, startZ);
    bundle.group.rotation.y = shooter.yaw;
    this.scene.add(bundle.group);

    this.torpedoes.push({
      id: this.nextTorpedoId++,
      ownerId: shooter.id,
      x: startX,
      z: startZ,
      vx: fx * speed,
      vz: fz * speed,
      yaw: shooter.yaw,
      life: 2.8,
      sampleIndex: proj.sampleIndex,
      ...bundle,
    });
  }

  private spawnHazard(
    kind: 'meteor' | 'thunder',
    caster: CarEntity,
    x: number,
    z: number
  ): void {
    const isPlayerOwned = caster.isPlayer;
    const radius = kind === 'meteor' ? 15.5 : 13.0;
    const duration = kind === 'meteor' ? 2.0 : 1.5;
    const aftermathDuration = kind === 'meteor' ? 0.45 : 0.42;
    const groundY = this.track.projectPoint(x, z).groundY;

    if (kind === 'meteor') {
      const bundle = buildMeteorHazardMesh(radius, isPlayerOwned);
      bundle.group.position.set(x, groundY, z);
      this.scene.add(bundle.group);
      this.hazards.push({
        id: this.nextHazardId++,
        kind,
        ownerId: caster.id,
        isPlayerOwned,
        x,
        z,
        radius,
        timer: duration,
        duration,
        detonated: false,
        aftermathTimer: aftermathDuration,
        aftermathDuration,
        meteorBundle: bundle,
        group: bundle.group,
        disposables: bundle.disposables,
      });
    } else {
      const bundle = buildThunderHazardMesh(radius, isPlayerOwned);
      bundle.group.position.set(x, groundY, z);
      this.scene.add(bundle.group);
      this.hazards.push({
        id: this.nextHazardId++,
        kind,
        ownerId: caster.id,
        isPlayerOwned,
        x,
        z,
        radius,
        timer: duration,
        duration,
        detonated: false,
        aftermathTimer: aftermathDuration,
        aftermathDuration,
        thunderBundle: bundle,
        group: bundle.group,
        disposables: bundle.disposables,
      });
    }

    caster.score += 75;
    const player = this.getLocalCar();
    const distToPlayer = player ? Math.hypot(player.x - x, player.z - z) : 999;

    if (isPlayerOwned) {
      if (kind === 'meteor') {
        soundEngine.playMeteorIncoming();
        this.showBanner('¡METEORO EN CAMINO! Impacto en 2.0s', '#fb923c', 1.7);
      } else {
        soundEngine.playThunderCharge();
        this.showBanner('¡TRUENO MARCADO! Rayo en 1.5s', '#facc15', 1.5);
      }
    } else if (distToPlayer < 95) {
      if (kind === 'meteor') {
        soundEngine.playMeteorIncoming();
      } else {
        soundEngine.playThunderCharge();
      }
    }
  }

  private clearMathChallenge(emit = true): void {
    this.mathState = {
      active: false,
      card: null,
      timeRemaining: 0,
      maxTime: 7,
      feedback: null,
    };
    this.mathFeedbackTimer = 0;
    if (emit) {
      this.callbacks.onMathChange({ ...this.mathState });
    }
  }

  private showBanner(text: string, color: string, duration = 1.8): void {
    this.bannerText = text;
    this.bannerColor = color;
    this.bannerTimer = duration;
  }

  private initScene(): void {
    // Software-WebGL detection (probe and immediately lose context)
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = this.outdoorSkyColor;
    this.scene.fog = this.outdoorFog;

    // Outdoor golden-hour coastal + Andean + Volcanic PMREM reflection environments
    this.outdoorEnvRT = createGoldenHourEnvironment(this.renderer);
    this.andeanEnvRT = createAndeanMountainEnvironment(this.renderer);
    this.volcanoEnvRT = createVolcanicCalderaEnvironment(this.renderer);
    this.scene.environment = this.outdoorEnvRT.texture;
    this.disposables.push(this.outdoorEnvRT, this.andeanEnvRT, this.volcanoEnvRT);

    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.4, 4600);
    this.camera.position.set(0, 12, -20);

    this.outdoorLightsGroup = new THREE.Group();
    this.scene.add(this.outdoorLightsGroup);

    // Hemisphere sky + warm cliff/soil bounce light
    this.hemiLight = new THREE.HemisphereLight(0xfde68a, 0x3b312a, 0.86);
    this.outdoorLightsGroup.add(this.hemiLight);

    // Player-tracking HD sunset/mountain directional light
    this.sunLight = new THREE.DirectionalLight(0xffcb8c, 2.05);
    this.sunLight.position.copy(this.sunOffset);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    const d = 76;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 520;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.025;
    this.outdoorLightsGroup.add(this.sunLight, this.sunLight.target);

    // Cool sky rim light for carbon & metallic body separation
    this.rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.72);
    this.rimLight.position.set(140, 75, -160);
    this.outdoorLightsGroup.add(this.rimLight);

    // 3D Garage Showroom Stage (visible during 'title' phase)
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.showroomStage = buildShowroomStage(this.renderer, this.isSoftwareGl, maxAniso);
    this.scene.add(this.showroomStage.group);

    // Track & Scenery
    this.track = buildRaceTrack(this.renderer, this.selectedTrackId);
    this.scene.add(this.track.group);

    // Pooled Particles & Persistent Tire Skid Marks
    this.particles = new ParticlePool(this.scene, 280);
    this.skidMarks = new SkidMarkPool(this.scene, 360);

    // Build Player + 5 AI Rivals (Player in Papaya Spark Orange like McLaren 570S)
    const playerRig = buildCarRig(0xf97316, true, maxAniso);
    this.scene.add(playerRig.root);
    this.cars.push(this.createCarEntity(0, 'TÚ', true, 0xf97316, '#fb923c', playerRig, 1.0));

    RIVAL_CONFIGS.forEach((cfg, idx) => {
      const rig = buildCarRig(cfg.colorHex, false, maxAniso);
      this.scene.add(rig.root);
      this.cars.push(
        this.createCarEntity(
          idx + 1,
          cfg.name,
          false,
          cfg.colorHex,
          cfg.colorCss,
          rig,
          cfg.skill
        )
      );
    });

    // Build Power Crates from track-defined spawn rows
    this.rebuildCratesFromTrack();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private createCarEntity(
    id: number,
    name: string,
    isPlayer: boolean,
    colorHex: number,
    colorCss: string,
    rig: CarRig,
    aiSkill: number
  ): CarEntity {
    return {
      id,
      name,
      isPlayer,
      colorHex,
      colorCss,
      rig,
      x: 0,
      y: 0,
      groundY: 0,
      slopePitch: 0,
      z: 0,
      vx: 0,
      vz: 0,
      yaw: 0,
      speed: 0,
      hp: 160,
      maxHp: 160,
      alive: true,
      respawnTimer: 0,
      invulnTimer: 0,
      hitFlash: 0,
      steerVisual: 0,
      wheelSpin: 0,
      isDrifting: false,
      driftCharge: 0,
      activePower: null,
      powerTimer: 0,
      powerMaxTimer: 1,
      jumpTimer: 0,
      jumpDuration: 0.84,
      jumpHeight: 5.6,
      slowTimer: 0,
      boostPadCooldown: 0,
      rampCooldown: 0,
      rockHitCooldown: 0,
      geyserHitCooldown: 0,
      gateHitCooldown: 0,
      waterSplashAccum: 0,
      fireTickAccum: 0,
      fireHitCooldowns: new Map<number, number>(),
      trackT: 0,
      prevTrackT: 0,
      sampleIndex: 0,
      onShortcut: false,
      lap: 1,
      totalProgress: 0,
      kills: 0,
      score: 0,
      lastAttackerId: null,
      lastAttackerTimer: 0,
      aiLaneOffset: (id % 3 - 1) * 4.2,
      aiLaneTimer: 1 + Math.random() * 2,
      aiSkill,
      aiInventory: [],
      aiPowerCooldown: 0.5,
      netTargetX: 0,
      netTargetY: 0,
      netTargetZ: 0,
      netTargetVx: 0,
      netTargetVz: 0,
      netTargetYaw: 0,
      netSteerInput: 0,
      speedMult: 1.0,
      accelMult: 1.0,
      turnMult: 1.0,
    };
  }

  private resetEntities(): void {
    this.playerInventory = [];
    this.targetingSlot = null;
    this.gateBrokenTimer = 0;
    this.golemState = this.track.golemBoss ? createGolemBossState(this.track.golemBoss) : null;
    this.onlineGolemView = null;
    this.trackTrembleTimer = 0;
    this.trackTrembleStrength = 0;
    this.track.group.position.set(0, 0, 0);
    this.clearAllTorpedoes();
    this.clearAllHazards();
    this.skidMarks?.clear();
    // Grid start formation behind start line (t = 0.965..0.992)
    this.cars.forEach((car, idx) => {
      const row = Math.floor(idx / 2);
      const col = idx % 2 === 0 ? -4.2 : 4.2;
      const startT = 0.985 - row * 0.015;
      const pt = this.track.getPointAtT(startT, col);
      car.x = pt.x;
      car.groundY = pt.y;
      car.y = pt.y;
      car.slopePitch = Math.atan(pt.slopeY);
      car.z = pt.z;
      car.vx = 0;
      car.vz = 0;
      car.yaw = pt.yaw;
      car.speed = 0;
      const targetMaxHp = car.isPlayer && !this.isOnlineMode ? this.selectedCarSpec.maxHp : 160;
      car.maxHp = targetMaxHp;
      car.hp = targetMaxHp;
      car.alive = true;
      car.respawnTimer = 0;
      car.invulnTimer = 0;
      car.hitFlash = 0;
      car.isDrifting = false;
      car.driftCharge = 0;
      car.activePower = null;
      car.powerTimer = 0;
      car.jumpTimer = 0;
      car.jumpHeight = 5.6;
      car.slowTimer = 0;
      car.boostPadCooldown = 0;
      car.rampCooldown = 0;
      car.rockHitCooldown = 0;
      car.geyserHitCooldown = 0;
      car.gateHitCooldown = 0;
      car.waterSplashAccum = 0;
      car.fireTickAccum = 0;
      car.fireHitCooldowns.clear();
      car.lap = 1;
      car.kills = 0;
      car.score = 0;
      car.lastAttackerId = null;
      car.lastAttackerTimer = 0;
      car.aiInventory = [];
      car.aiPowerCooldown = 0.5;

      const proj = this.track.projectPoint(car.x, car.z);
      car.trackT = proj.t;
      car.prevTrackT = proj.t;
      car.sampleIndex = proj.sampleIndex;
      car.onShortcut = false;
      car.totalProgress = proj.t > 0.5 ? proj.t - 1 : proj.t;

      car.rig.root.visible = true;
      car.rig.root.position.set(car.x, car.y, car.z);
      car.rig.root.rotation.order = 'YXZ';
      car.rig.root.rotation.set(-car.slopePitch, car.yaw, 0);
      car.rig.shadowPlane.position.y = 0.03;
      car.rig.shadowPlane.scale.setScalar(1);
      (car.rig.shadowPlane.material as THREE.MeshBasicMaterial).opacity = 0.75;
      car.rig.flameLeft.visible = false;
      car.rig.flameRight.visible = false;
      car.rig.shieldDome.visible = false;
      car.rig.fireAura.visible = false;
    });

    this.crates.forEach((c) => {
      c.active = true;
      c.respawnTimer = 0;
      c.group.visible = true;
    });

    const player = this.getLocalCar();
    if (player) {
      const fx = Math.sin(player.yaw);
      const fz = Math.cos(player.yaw);
      this.camera.position.set(player.x - fx * 11, player.groundY + 5.2, player.z - fz * 11);
      _camCurrentLook.set(player.x + fx * 6, player.groundY + 1.5, player.z + fz * 6);
      this.camera.lookAt(_camCurrentLook);
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.onCanvasPointerDown);
    window.addEventListener('pointermove', this.onCanvasPointerMove);
    window.addEventListener('pointerup', this.onCanvasPointerUp);
    canvas.addEventListener('webglcontextlost', this.onWebGlContextLost);
    canvas.addEventListener('webglcontextrestored', this.onWebGlContextRestored);
  }

  private onWebGlContextLost = (e: Event): void => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
  };

  private onWebGlContextRestored = (): void => {
    if (!this.disposed) {
      this.lastTime = performance.now();
      this.tick();
    }
  };

  private onCanvasPointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'title') return;
    this.showroomDragging = true;
    this.showroomLastPointerX = e.clientX;
    if (this.showroomYaw === null) {
      this.showroomYaw = this.showroomStage.turntableGroup.rotation.y;
    }
  };

  private onCanvasPointerMove = (e: PointerEvent): void => {
    if (!this.showroomDragging || this.phase !== 'title') return;
    const dx = e.clientX - this.showroomLastPointerX;
    this.showroomLastPointerX = e.clientX;
    this.showroomYaw = (this.showroomYaw ?? this.showroomStage.turntableGroup.rotation.y) + dx * 0.008;
  };

  private onCanvasPointerUp = (): void => {
    this.showroomDragging = false;
  };

  private onResize = (): void => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const dpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(dpr);
  };

  private onBlur = (): void => {
    this.keysHeld.clear();
    this.showroomDragging = false;
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;

    if (code === 'KeyM') {
      soundEngine.toggleMute();
      return;
    }

    if (this.phase === 'title') {
      const target = e.target as HTMLElement | null;
      const isTextInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (!isTextInput && this.allowTitleEnterStart && (code === 'Enter' || code === 'Space')) {
        e.preventDefault();
        this.startGame(this.mode);
      }
      return;
    }

    if (code === 'Escape') {
      e.preventDefault();
      if (this.targetingSlot !== null) {
        this.cancelTargeting();
      } else if (this.mathState.active) {
        this.cancelMathChallenge();
      } else if (this.phase === 'playing' || this.phase === 'paused') {
        this.togglePause();
      }
      return;
    }

    if (this.phase !== 'playing') return;

    // Answer active math challenge with 1 / 2 / 3 (instant 1-keypress)
    if (this.mathState.active && !this.mathState.feedback) {
      if (code === 'Digit1' || code === 'Numpad1') {
        e.preventDefault();
        this.answerMathChoice(0);
        return;
      }
      if (code === 'Digit2' || code === 'Numpad2') {
        e.preventDefault();
        this.answerMathChoice(1);
        return;
      }
      if (code === 'Digit3' || code === 'Numpad3') {
        e.preventDefault();
        this.answerMathChoice(2);
        return;
      }
    }

    // Activate stacked abilities whenever player wants (Q, E, R)
    if (code === 'KeyQ') {
      e.preventDefault();
      this.activateInventorySlot(0);
      return;
    }
    if (code === 'KeyE') {
      e.preventDefault();
      this.activateInventorySlot(1);
      return;
    }
    if (code === 'KeyR') {
      e.preventDefault();
      this.activateInventorySlot(2);
      return;
    }

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    this.keysHeld.add(code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const realDt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.stepSimulation(realDt);
    this.updateSunShadowTarget();
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private updateSunShadowTarget(): void {
    if (this.isSoftwareGl || !this.sunLight) return;
    const player = this.getLocalCar();
    let fx = 0;
    let fy = 0;
    let fz = 0;
    if (player && this.phase !== 'title') {
      fx = player.x + Math.sin(player.yaw) * 16;
      fy = player.groundY;
      fz = player.z + Math.cos(player.yaw) * 16;
    } else if (player) {
      fx = player.x;
      fy = player.groundY;
      fz = player.z;
    }
    // Snap shadow target to texel increments to prevent edge swimming while driving
    const texelWorld = (76 * 2) / 2048;
    const sx = Math.round(fx / texelWorld) * texelWorld;
    const sz = Math.round(fz / texelWorld) * texelWorld;
    this.sunLight.target.position.set(sx, fy, sz);
    this.sunLight.target.updateMatrixWorld();
    this.sunLight.position.set(
      sx + this.sunOffset.x,
      fy + this.sunOffset.y,
      sz + this.sunOffset.z
    );
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private stepSimulation(realDt: number): void {
    if (this.phase === 'title') {
      this.showroomStage.update(realDt, this.showroomYaw);
      if (!this.showroomDragging && this.showroomYaw !== null) {
        this.showroomYaw += realDt * 0.14;
      }
      this.updateCamera(realDt, 1.0);
      soundEngine.updateEngine(0, false, false, false, 1);
      return;
    }

    // Subtle wave/waterfall/rockfall/boost/golem animation even on pause/countdown
    const golemView = this.isOnlineMode
      ? this.onlineGolemView
      : this.golemState
        ? getGolemViewSnapshot(this.golemState)
        : null;
    this.track.updateEnvironment(realDt, this.raceElapsed, this.gateBrokenTimer > 0, golemView);

    // Banner & flash decay in real time
    if (this.bannerTimer > 0) {
      this.bannerTimer -= realDt;
      if (this.bannerTimer <= 0) this.bannerText = null;
    }
    if (this.damageFlash > 0) {
      this.damageFlash = Math.max(0, this.damageFlash - realDt * 2.8);
    }
    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - realDt * 3.1);
    }
    if (this.trackTrembleTimer > 0) {
      this.trackTrembleTimer = Math.max(0, this.trackTrembleTimer - realDt);
      const fade = this.trackTrembleTimer / 0.44;
      const amp = this.trackTrembleStrength * fade * 0.58;
      this.track.group.position.set(
        (Math.random() - 0.5) * amp * 0.55,
        Math.sin(this.raceElapsed * 68) * amp,
        (Math.random() - 0.5) * amp * 0.55
      );
      if (this.trackTrembleTimer <= 0) {
        this.trackTrembleStrength = 0;
        this.track.group.position.set(0, 0, 0);
      }
    }

    // No slow-mo on crate pickup — cars keep full normal speed!
    const timeScale = 1.0;
    if ((this.phase === 'playing' || (this.isOnlineMode && this.phase === 'paused')) && this.mathState.active) {
      if (this.mathState.feedback) {
        this.mathFeedbackTimer -= realDt;
        if (this.mathFeedbackTimer <= 0) {
          this.clearMathChallenge(true);
        }
      } else {
        this.mathState.timeRemaining = Math.max(0, this.mathState.timeRemaining - realDt);
        if (!this.isOnlineMode && this.mathState.timeRemaining <= 0) {
          soundEngine.playMathFail();
          this.mathAttempts++;
          this.mathState = {
            ...this.mathState,
            feedback: { ok: false, message: '¡Tiempo agotado! Caja perdida' },
          };
          this.mathFeedbackTimer = 0.7;
          this.callbacks.onMathChange({ ...this.mathState });
        } else {
          this.callbacks.onMathChange({ ...this.mathState });
        }
      }
    }

    // Online multiplayer visual interpolation loop (runs even if local menu overlay is open)
    if (this.isOnlineMode && (this.phase === 'playing' || this.phase === 'paused' || this.phase === 'gameover')) {
      this.stepOnlineVisuals(realDt);
      return;
    }

    // Hitstop freeze on heavy crash
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= realDt;
      this.updateCamera(realDt, timeScale);
      return;
    }

    if (this.phase === 'paused' || this.phase === 'gameover') {
      this.updateCrates(realDt * 0.4);
      this.updateCamera(realDt, 1.0);
      return;
    }

    const simDt = realDt * timeScale;
    const isDemo = false;

    if (this.phase === 'playing' && this.countdownTimer > 0) {
      this.countdownTimer = Math.max(0, this.countdownTimer - realDt);
      if (this.countdownTimer > 0) {
        const step = Math.ceil(this.countdownTimer); // 3, 2, 1
        if (step !== this.lastCountdownStep) {
          this.lastCountdownStep = step;
          soundEngine.playCountdownBeep(false);
          this.track.setTrafficLightStage(step === 3 ? 'red' : 'amber');
          this.emitHudNow();
        }
        // Allow player to rev engine and turn wheels on the grid
        const player = this.getLocalCar();
        if (player) {
          let steerRev = 0;
          if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) steerRev += 1;
          if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) steerRev -= 1;
          player.steerVisual = THREE.MathUtils.damp(player.steerVisual, steerRev * 0.42, 12, realDt);
          player.rig.frontLeftPivot.rotation.y = player.steerVisual;
          player.rig.frontRightPivot.rotation.y = player.steerVisual;
          const revving = this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp');
          soundEngine.updateEngine(revving ? 0.55 : 0.08, false, false, true, 1);
        }
        this.updateCrates(simDt);
        this.updateCamera(realDt, 1.0);
        this.drawMinimap();
        this.hudEmitAccum += realDt;
        if (this.hudEmitAccum >= 0.055) {
          this.hudEmitAccum = 0;
          this.emitHudNow();
        }
        return;
      }

      // Countdown reached 0 -> GREEN LIGHT!
      this.lastCountdownStep = 0;
      this.goDisplayTimer = 1.15;
      this.track.setTrafficLightStage('green');
      soundEngine.playCountdownBeep(true);
      this.showBanner(
        this.mode === 'race' ? '¡A CORRER! 3 VUELTAS' : 'MODO DERBY KO — ¡DESTRUYE RIVALES!',
        '#4ade80',
        1.8
      );
      this.emitHudNow();
    } else if (this.phase === 'playing' && this.goDisplayTimer > 0) {
      this.goDisplayTimer = Math.max(0, this.goDisplayTimer - realDt);
      if (this.goDisplayTimer === 0) {
        this.lastCountdownStep = -1;
        this.track.setTrafficLightStage('off');
      }
    }

    if (this.phase === 'playing') {
      this.raceElapsed += simDt;
      if (this.gateBrokenTimer > 0) {
        this.gateBrokenTimer = Math.max(0, this.gateBrokenTimer - simDt);
      }
    }

    // Update all cars (in title mode, all cars including car[0] run AI demo!)
    for (let i = 0; i < this.cars.length; i++) {
      this.updateCar(this.cars[i], simDt, isDemo);
    }

    // Car-to-car collision physics & directional crash damage
    this.resolveCarCollisions();

    // Fire aura side-burn & knockback
    this.updateFireAuras(simDt);

    // Torpedo projectiles
    this.updateTorpedoes(simDt);

    // Global Meteor & Thunder ground telegraphs and impacts
    this.updateHazards(simDt);

    // Mid-track Giant Lava Golem Boss (Caldera Volcánica)
    this.updateGolemBossSolo(simDt);

    // Update crates & pickup checks
    this.updateCrates(simDt);

    // Update particles
    this.particles.update(simDt);

    // Update camera
    this.updateCamera(realDt, timeScale);

    // Update engine synth
    const player = this.getLocalCar();
    if (player && this.phase === 'playing') {
      soundEngine.updateEngine(
        player.speed / BASE_TOP_SPEED,
        player.isDrifting,
        player.activePower === 'nitro',
        player.alive,
        timeScale
      );
    } else {
      soundEngine.updateEngine(0, false, false, false, 1);
    }

    // Render 2D Minimap & throttle React HUD snapshots (~18Hz)
    if (this.phase === 'playing') {
      this.drawMinimap();
      this.hudEmitAccum += realDt;
      if (this.hudEmitAccum >= 0.055) {
        this.hudEmitAccum = 0;
        this.emitHudNow();
      }
    }
  }

  private stepOnlineVisuals(dt: number): void {
    const localCar = this.getLocalCar();

    // Send driving controls to server immediately on change + 20Hz heartbeat
    let throttle = 0;
    let steer = 0;
    let handbrake = false;
    if (this.phase === 'playing') {
      if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) throttle += 1;
      if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) throttle -= 1;
      if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) steer += 1;
      if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) steer -= 1;
      handbrake = this.keysHeld.has('Space');
    }

    this.onlineInputAccum += dt;
    const inputChanged =
      throttle !== this.lastSentThrottle ||
      steer !== this.lastSentSteer ||
      handbrake !== this.lastSentHandbrake;

    if (this.phase === 'playing' && (inputChanged || this.onlineInputAccum >= 0.05)) {
      this.onlineInputAccum = 0;
      this.lastSentThrottle = throttle;
      this.lastSentSteer = steer;
      this.lastSentHandbrake = handbrake;
      this.callbacks.onSendInput?.(throttle, steer, handbrake);
    }

    // Smoothly interpolate & extrapolate all cars toward authoritative server poses
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      if (!car.alive) {
        car.rig.root.visible = false;
        continue;
      }

      if (this.onlineCountdownStep > 0) {
        if (car.isPlayer) {
          car.steerVisual = THREE.MathUtils.damp(car.steerVisual, steer * 0.42, 12, dt);
          car.rig.frontLeftPivot.rotation.y = car.steerVisual;
          car.rig.frontRightPivot.rotation.y = car.steerVisual;
        }
        car.rig.root.position.set(car.x, car.y, car.z);
        car.rig.root.rotation.order = 'YXZ';
        car.rig.root.rotation.set(-car.slopePitch, car.yaw, 0);
        continue;
      }

      // Predict target forward slightly between 50ms snapshots
      car.netTargetX += car.netTargetVx * dt * 0.65;
      car.netTargetZ += car.netTargetVz * dt * 0.65;

      const lerpLambda = car.isPlayer ? 22 : 16;
      car.x = THREE.MathUtils.damp(car.x, car.netTargetX, lerpLambda, dt);
      car.y = THREE.MathUtils.damp(car.y, car.netTargetY, 22, dt);
      car.z = THREE.MathUtils.damp(car.z, car.netTargetZ, lerpLambda, dt);

      let yawDiff = car.netTargetYaw - car.yaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      car.yaw += yawDiff * (1 - Math.exp(-18 * dt));

      const proj = this.track.projectPoint(car.x, car.z, car.sampleIndex);
      car.sampleIndex = proj.sampleIndex;
      const scOnline = this.track.shortcut;
      let activeOnlineProj = proj;
      let onScOnline = false;
      if (scOnline) {
        const scProj = scOnline.projectPoint(car.x, car.z);
        if (
          scProj.t > 0.01 &&
          scProj.t < 0.99 &&
          Math.abs(scProj.lateralOffset) < scOnline.halfWidth + 2.5 &&
          Math.abs(scProj.lateralOffset) < Math.abs(proj.lateralOffset)
        ) {
          activeOnlineProj = scProj;
          onScOnline = true;
        }
      }
      car.trackT =
        onScOnline && scOnline
          ? THREE.MathUtils.lerp(scOnline.entryT, scOnline.exitT, activeOnlineProj.t)
          : proj.t;
      car.groundY = activeOnlineProj.groundY;
      car.slopePitch = THREE.MathUtils.damp(car.slopePitch, Math.atan(activeOnlineProj.slopeY), 14, dt);

      const fx = Math.sin(car.yaw);
      const fz = Math.cos(car.yaw);
      const nrx = Math.cos(car.yaw);
      const nrz = -Math.sin(car.yaw);
      const vFwd = car.vx * fx + car.vz * fz;
      const carSteer = car.isPlayer ? steer : car.netSteerInput;
      const carThrottle = car.isPlayer ? throttle : car.speed > 5 ? 0.8 : 0;

      if (car.isDrifting && Math.random() < 0.45) {
        this.particles.spawnBurst(
          car.x - fx * 1.4,
          car.groundY + 0.25,
          car.z - fz * 1.4,
          1,
          0xdbeafe,
          3.5,
          0.95,
          -1.5,
          0.35
        );
      }

      // Local turquoise water splashes & landslide mud bursts in online mode
      if (!onScOnline && car.speed > 6 && car.y - car.groundY < 0.9) {
        const inWater =
          this.track.waterZones.length > 0 &&
          this.track.waterZones.some((wz) => proj.t >= wz.tStart && proj.t <= wz.tEnd);
        const inMud =
          !inWater &&
          this.track.mudZones.length > 0 &&
          this.track.mudZones.some((mz) => proj.t >= mz.tStart && proj.t <= mz.tEnd);
        if (inWater || inMud) {
          car.waterSplashAccum += dt;
          if (car.waterSplashAccum >= 0.065) {
            car.waterSplashAccum = 0;
            const c1 = inWater ? 0x38bdf8 : 0x78502c;
            const c2 = inWater ? 0xbae6fd : 0x9a6b42;
            this.particles.spawnBurst(
              car.x - fx * 1.3 + nrx * 0.9,
              car.groundY + 0.35,
              car.z - fz * 1.3 + nrz * 0.9,
              2,
              c1,
              7,
              0.75,
              -8,
              0.32
            );
            this.particles.spawnBurst(
              car.x - fx * 1.3 - nrx * 0.9,
              car.groundY + 0.35,
              car.z - fz * 1.3 - nrz * 0.9,
              2,
              c2,
              7,
              0.75,
              -8,
              0.32
            );
          }
        }
      }

      this.updateCarVisualRig(car, dt, carThrottle, carSteer, vFwd, nrx, nrz);
    }

    // Advance torpedo visuals smoothly between snapshots
    for (let i = 0; i < this.torpedoes.length; i++) {
      const tp = this.torpedoes[i];
      tp.x += tp.vx * dt;
      tp.z += tp.vz * dt;
      const proj = this.track.projectPoint(tp.x, tp.z, tp.sampleIndex);
      tp.sampleIndex = proj.sampleIndex;
      tp.group.position.set(tp.x, proj.groundY + 1.05, tp.z);
      tp.plume.scale.set(1, 1, 0.8 + Math.random() * 0.55);
      if (Math.random() < 0.65) {
        this.particles.spawnBurst(tp.x, proj.groundY + 1.0, tp.z, 1, 0xfb923c, 4, 0.75, 0, 0.25);
      }
    }

    // Animate hazards smoothly at 60fps
    for (let i = 0; i < this.hazards.length; i++) {
      const hz = this.hazards[i];
      if (!hz.detonated) {
        hz.timer = Math.max(0, hz.timer - dt);
        const progress = 1 - hz.timer / hz.duration;
        if (hz.kind === 'meteor' && hz.meteorBundle) {
          const b = hz.meteorBundle;
          b.meteorBody.position.y = Math.max(0, 72 * (1 - progress * progress));
          b.meteorBody.rotation.y += dt * 5.2;
          b.meteorBody.rotation.x += dt * 2.4;
          b.pulseRing.scale.setScalar(Math.max(0.12, 1 - progress * 0.88));
          (b.outerRing.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(progress * Math.PI * 10) * 0.25;
        } else if (hz.kind === 'thunder' && hz.thunderBundle) {
          const b = hz.thunderBundle;
          b.pulseRing.scale.setScalar(Math.max(0.15, 1 - progress * 0.85));
          (b.outerRing.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(progress * Math.PI * 12) * 0.3;
        }
      } else {
        hz.aftermathTimer = Math.max(0, hz.aftermathTimer - dt);
        const fade = Math.max(0, hz.aftermathTimer / hz.aftermathDuration);
        if (hz.kind === 'meteor' && hz.meteorBundle) {
          const b = hz.meteorBundle;
          b.shockwave.scale.setScalar(1 + (1 - fade) * (hz.radius * 0.58));
          (b.shockwave.material as THREE.MeshBasicMaterial).opacity = fade * 0.85;
          (b.outerRing.material as THREE.MeshBasicMaterial).opacity = fade * 0.55;
          (b.fillDisc.material as THREE.MeshBasicMaterial).opacity = fade * 0.14;
        } else if (hz.kind === 'thunder' && hz.thunderBundle) {
          const b = hz.thunderBundle;
          b.boltGroup.rotation.y += dt * 18;
          (b.outerRing.material as THREE.MeshBasicMaterial).opacity = fade * 0.6;
          (b.fillDisc.material as THREE.MeshBasicMaterial).opacity = fade * 0.18;
        }
      }
    }

    // Rotate active crates
    for (let i = 0; i < this.crates.length; i++) {
      const cr = this.crates[i];
      if (!cr.active) continue;
      cr.phase += dt * 2.4;
      cr.core.rotation.y += dt * 2.2;
      cr.core.rotation.x += dt * 1.1;
      cr.core.position.y = 1.45 + Math.sin(cr.phase) * 0.25;
      cr.ring.scale.setScalar(1 + Math.sin(cr.phase * 1.5) * 0.1);
    }

    this.particles.update(dt);
    this.updateCamera(dt, 1.0);

    if (localCar && this.phase === 'playing') {
      if (this.onlineCountdownStep > 0) {
        const revving = this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp');
        soundEngine.updateEngine(revving ? 0.55 : 0.08, false, false, true, 1);
      } else {
        soundEngine.updateEngine(
          localCar.speed / BASE_TOP_SPEED,
          localCar.isDrifting,
          localCar.activePower === 'nitro',
          localCar.alive,
          1.0
        );
      }
    } else {
      soundEngine.updateEngine(0, false, false, false, 1);
    }

    if (this.phase === 'playing') {
      this.drawMinimap();
      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.055) {
        this.hudEmitAccum = 0;
        this.emitHudNow();
      }
    }
  }

  private updateCar(car: CarEntity, dt: number, forceAi: boolean): void {
    // Respawn countdown
    if (!car.alive) {
      if (car.isPlayer && this.targetingSlot !== null) {
        this.targetingSlot = null;
      }
      car.respawnTimer -= dt;
      if (car.respawnTimer <= 0) {
        const pt = this.track.getPointAtT(car.trackT, 0);
        car.x = pt.x;
        car.groundY = pt.y;
        car.y = pt.y;
        car.slopePitch = Math.atan(pt.slopeY);
        car.z = pt.z;
        car.vx = pt.tx * 12;
        car.vz = pt.tz * 12;
        car.yaw = pt.yaw;
        car.hp = car.maxHp;
        car.alive = true;
        car.invulnTimer = 1.6;
        car.activePower = null;
        car.powerTimer = 0;
        car.jumpTimer = 0;
        car.jumpHeight = 5.6;
        car.slowTimer = 0;
        car.boostPadCooldown = 0;
        car.rampCooldown = 0;
        car.rockHitCooldown = 0;
        car.geyserHitCooldown = 0;
        car.gateHitCooldown = 0;
        car.onShortcut = false;
        car.fireHitCooldowns.clear();
        car.rig.root.visible = true;
        this.particles.spawnBurst(car.x, car.groundY + 1.0, car.z, 14, 0x38bdf8, 10, 1.0, 6, 0.5);
      }
      return;
    }

    if (car.invulnTimer > 0) car.invulnTimer -= dt;
    if (car.slowTimer > 0) car.slowTimer = Math.max(0, car.slowTimer - dt);
    if (car.hitFlash > 0) car.hitFlash = Math.max(0, car.hitFlash - dt * 5);
    if (car.boostPadCooldown > 0) car.boostPadCooldown = Math.max(0, car.boostPadCooldown - dt);
    if (car.rampCooldown > 0) car.rampCooldown = Math.max(0, car.rampCooldown - dt);
    if (car.rockHitCooldown > 0) car.rockHitCooldown = Math.max(0, car.rockHitCooldown - dt);
    if (car.geyserHitCooldown > 0) car.geyserHitCooldown = Math.max(0, car.geyserHitCooldown - dt);
    if (car.gateHitCooldown > 0) car.gateHitCooldown = Math.max(0, car.gateHitCooldown - dt);
    if (car.lastAttackerTimer > 0) {
      car.lastAttackerTimer -= dt;
      if (car.lastAttackerTimer <= 0) car.lastAttackerId = null;
    }

    if (car.activePower) {
      car.powerTimer -= dt;
      if (car.powerTimer <= 0) {
        car.activePower = null;
        car.powerTimer = 0;
      }
    }

    // Determine controls (Player vs AI)
    let throttle = 0;
    let steerInput = 0;
    let handbrake = false;

    if (car.isPlayer && !forceAi) {
      if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) throttle += 1;
      if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) throttle -= 1;
      if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) steerInput += 1;
      if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) steerInput -= 1;
      handbrake = this.keysHeld.has('Space');
    } else {
      // AI Steering & Power-Crate / Ramming Logic
      car.aiLaneTimer -= dt;
      if (car.aiLaneTimer <= 0) {
        car.aiLaneTimer = 1.8 + Math.random() * 2.6;
        car.aiLaneOffset = (Math.random() - 0.5) * (this.track.halfWidth * 1.15);
      }

      // Look ahead along track (or shortcut if inside shortcut corridor)
      const scLook = this.track.shortcut;
      let aimX = car.x;
      let aimZ = car.z;
      if (car.onShortcut && scLook) {
        const scCur = scLook.projectPoint(car.x, car.z);
        const lookS = Math.min(1, scCur.t + 62 / scLook.totalLength);
        const targetPt = scLook.getPointAtS(lookS, THREE.MathUtils.clamp(car.aiLaneOffset * 0.55, -5.5, 5.5));
        aimX = targetPt.x;
        aimZ = targetPt.z;
      } else {
        const lookT = (car.trackT + 62 / this.track.totalLength) % 1;
        const targetPt = this.track.getPointAtT(lookT, car.aiLaneOffset);
        aimX = targetPt.x;
        aimZ = targetPt.z;
      }

      // Steer toward nearby active power crate if in front
      for (let cIdx = 0; cIdx < this.crates.length; cIdx++) {
        const cr = this.crates[cIdx];
        if (!cr.active) continue;
        const dx = cr.x - car.x;
        const dz = cr.z - car.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < 34 * 34) {
          const fx = Math.sin(car.yaw);
          const fz = Math.cos(car.yaw);
          if (dx * fx + dz * fz > 4) {
            aimX = cr.x;
            aimZ = cr.z;
            break;
          }
        }
      }

      // Nudge toward nearby rival for arcade combat feel
      const player = this.getLocalCar();
      if (player && !car.isPlayer && player.alive) {
        const dx = player.x - car.x;
        const dz = player.z - car.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < 15 * 15) {
          const fx = Math.sin(car.yaw);
          const fz = Math.cos(car.yaw);
          if (dx * fx + dz * fz > 2) {
            aimX = THREE.MathUtils.lerp(aimX, player.x, 0.5);
            aimZ = THREE.MathUtils.lerp(aimZ, player.z, 0.5);
          }
        }
      }

      // Dodge central Giant Lava Golem legs and active hammer smash lane!
      const boss = this.track.golemBoss;
      if (boss && this.golemState && !car.onShortcut) {
        const dxB = car.x - boss.roadX;
        const dzB = car.z - boss.roadZ;
        const alongB = dxB * boss.tx + dzB * boss.tz;
        if (alongB > -98 && alongB < 16) {
          const safeLat = this.golemState.strikeLat >= 0 ? -13.2 : 13.2;
          const dodgeT = (car.trackT + 36 / this.track.totalLength) % 1;
          const dodgePt = this.track.getPointAtT(dodgeT, safeLat);
          aimX = dodgePt.x;
          aimZ = dodgePt.z;
        }
      }

      const desiredYaw = Math.atan2(aimX - car.x, aimZ - car.z);
      let diff = desiredYaw - car.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      steerInput = THREE.MathUtils.clamp(diff * 2.2, -1, 1);
      throttle = Math.abs(diff) > 0.75 ? 0.68 : car.aiSkill;
      handbrake = Math.abs(diff) > 0.85 && car.speed > 26;

      // Smart AI Power Activation from stacked inventory
      car.aiPowerCooldown -= dt;
      if (car.aiPowerCooldown <= 0 && car.aiInventory.length > 0) {
        car.aiPowerCooldown = 0.45;
        const cfx = Math.sin(car.yaw);
        const cfz = Math.cos(car.yaw);

        const repairIdx = car.aiInventory.indexOf('repair');
        const blinkIdx = car.aiInventory.indexOf('blink');
        const torpedoIdx = car.aiInventory.indexOf('torpedo');

        let incomingTorp = false;
        for (let tIdx = 0; tIdx < this.torpedoes.length; tIdx++) {
          const tp = this.torpedoes[tIdx];
          if (tp.ownerId === car.id) continue;
          const dSq = (tp.x - car.x) ** 2 + (tp.z - car.z) ** 2;
          if (dSq < 26 * 26) {
            incomingTorp = true;
            break;
          }
        }

        let targetInFront = false;
        let carBlockingClose = false;
        let nearCar = false;
        for (let otherIdx = 0; otherIdx < this.cars.length; otherIdx++) {
          const other = this.cars[otherIdx];
          if (other.id === car.id || !other.alive) continue;
          const ox = other.x - car.x;
          const oz = other.z - car.z;
          const dSq = ox * ox + oz * oz;
          if (dSq < 19 * 19) nearCar = true;
          const fwdDot = ox * cfx + oz * cfz;
          const sideDot = Math.abs(ox * cfz - oz * cfx);
          if (fwdDot > 5 && fwdDot < 82 && sideDot < 5.5) {
            targetInFront = true;
          }
          if (fwdDot > 2.5 && fwdDot < 13 && sideDot < 4.0) {
            carBlockingClose = true;
          }
        }

        if (repairIdx !== -1 && car.hp <= 105) {
          car.aiInventory.splice(repairIdx, 1);
          this.activatePowerOnCar('repair', car);
        } else if (blinkIdx !== -1 && car.jumpTimer <= 0 && (incomingTorp || carBlockingClose)) {
          car.aiInventory.splice(blinkIdx, 1);
          this.activatePowerOnCar('blink', car);
        } else if (torpedoIdx !== -1 && targetInFront) {
          car.aiInventory.splice(torpedoIdx, 1);
          this.activatePowerOnCar('torpedo', car);
        } else {
          const meteorIdx = car.aiInventory.indexOf('meteor');
          const thunderIdx = car.aiInventory.indexOf('thunder');
          if ((meteorIdx !== -1 || thunderIdx !== -1) && this.phase === 'playing' && this.countdownTimer <= 0) {
            const globalKind: 'meteor' | 'thunder' = meteorIdx !== -1 ? 'meteor' : 'thunder';
            const removeIdx = meteorIdx !== -1 ? meteorIdx : thunderIdx;
            // Pick highest-progress rival (or player) to lead-target globally
            let bestTarget: CarEntity | null = null;
            let bestProgress = -999;
            for (let k = 0; k < this.cars.length; k++) {
              const cand = this.cars[k];
              if (cand.id === car.id || !cand.alive) continue;
              const scoreBias = cand.isPlayer ? 0.15 : 0;
              if (cand.totalProgress + scoreBias > bestProgress) {
                bestProgress = cand.totalProgress + scoreBias;
                bestTarget = cand;
              }
            }
            if (bestTarget) {
              const leadSec = globalKind === 'meteor' ? 1.75 : 1.3;
              const leadT =
                (bestTarget.trackT + (bestTarget.speed * leadSec) / this.track.totalLength) % 1;
              const lat = (Math.random() - 0.5) * 6;
              const strikePt = this.track.getPointAtT(leadT, lat);
              car.aiInventory.splice(removeIdx, 1);
              this.spawnHazard(globalKind, car, strikePt.x, strikePt.z);
              return;
            }
          }

          if (!car.activePower) {
            const fireIdx = car.aiInventory.indexOf('fire');
            const shieldIdx = car.aiInventory.indexOf('shield');
            const nitroIdx = car.aiInventory.indexOf('nitro');
            if (fireIdx !== -1 && nearCar) {
              car.aiInventory.splice(fireIdx, 1);
              this.activatePowerOnCar('fire', car);
            } else if (shieldIdx !== -1 && nearCar) {
              car.aiInventory.splice(shieldIdx, 1);
              this.activatePowerOnCar('shield', car);
            } else if (nitroIdx !== -1 && Math.abs(diff) < 0.35) {
              car.aiInventory.splice(nitroIdx, 1);
              this.activatePowerOnCar('nitro', car);
            }
          }
        }
      }
    }

    const nitroActive = car.activePower === 'nitro';
    const slowMult = car.slowTimer > 0 ? 0.7 : 1.0;
    const maxFwdSpeed = BASE_TOP_SPEED * car.speedMult * (nitroActive ? 1.62 : 1.0) * slowMult;
    const accel = (nitroActive ? 68 : 42) * car.accelMult * slowMult;

    const fx = Math.sin(car.yaw);
    const fz = Math.cos(car.yaw);
    const rx = Math.cos(car.yaw);
    const rz = -Math.sin(car.yaw);

    // Decompose velocity into forward & lateral components
    let vFwd = car.vx * fx + car.vz * fz;
    let vRight = car.vx * rx + car.vz * rz;

    // Acceleration / Braking
    if (throttle > 0) {
      vFwd += throttle * accel * dt;
    } else if (throttle < 0) {
      if (vFwd > 2) {
        vFwd += throttle * 58 * dt; // strong brakes
      } else {
        vFwd += throttle * 26 * dt; // reverse
      }
    } else {
      vFwd *= Math.exp(-1.4 * dt); // engine drag
    }

    // Clamp top speed
    if (nitroActive && vFwd < maxFwdSpeed * 0.7) {
      vFwd += 36 * dt;
    }
    vFwd = THREE.MathUtils.clamp(vFwd, -20, maxFwdSpeed);

    // Drift & Steering
    const wasDrifting = car.isDrifting;
    car.isDrifting = handbrake && Math.abs(vFwd) > 14 && Math.abs(steerInput) > 0.15;

    if (car.isDrifting) {
      car.driftCharge = Math.min(1.4, car.driftCharge + dt);
      if (Math.random() < 0.55) {
        this.particles.spawnBurst(
          car.x - fx * 1.4,
          0.25,
          car.z - fz * 1.4,
          1,
          0xdbeafe,
          3.5,
          0.95,
          -1.5,
          0.35
        );
      }
    } else {
      // Drift exit mini boost!
      if (wasDrifting && car.driftCharge >= 0.45) {
        vFwd = Math.min(maxFwdSpeed * 1.2, vFwd + 11);
        this.particles.spawnBurst(
          car.x - fx * 1.8,
          0.4,
          car.z - fz * 1.8,
          6,
          0x38bdf8,
          8,
          0.8,
          2,
          0.35
        );
      }
      car.driftCharge = 0;
    }

    const speedTurnFactor = THREE.MathUtils.clamp(Math.abs(vFwd) / 14, 0.25, 1.0);
    const reverseSign = vFwd >= -0.5 ? 1 : -1;
    const turnRate = (car.isDrifting ? 2.85 : 2.15) * car.turnMult;
    car.yaw += steerInput * turnRate * speedTurnFactor * reverseSign * dt;

    // Lateral tire grip (low during drift -> arcade slide!)
    const lateralGrip = car.isDrifting ? 2.3 : 9.2;
    vRight *= Math.exp(-lateralGrip * dt);

    // Reconstruct world velocity from updated yaw
    const nfx = Math.sin(car.yaw);
    const nfz = Math.cos(car.yaw);
    const nrx = Math.cos(car.yaw);
    const nrz = -Math.sin(car.yaw);

    car.vx = nfx * vFwd + nrx * vRight;
    car.vz = nfz * vFwd + nrz * vRight;
    car.speed = Math.hypot(car.vx, car.vz);

    // Integrate position
    car.x += car.vx * dt;
    car.z += car.vz * dt;

    // Track / Shortcut spline projection, Elevation & Wall Elastic Bounce
    let mainProj = this.track.projectPoint(car.x, car.z, car.sampleIndex);
    const wasOnShortcut = car.onShortcut;
    car.prevTrackT = car.trackT;

    const sc = this.track.shortcut;
    let activeProj = mainProj;
    let activeHalfWidth = this.track.halfWidth;
    let shortcutS = 0;

    if (sc) {
      const scProj = sc.projectPoint(car.x, car.z);
      if (!car.onShortcut) {
        const inEntryMouth =
          mainProj.t >= sc.entryT - 0.002 &&
          mainProj.t <= sc.entryT + 0.012 &&
          mainProj.lateralOffset * sc.forkSide > this.track.halfWidth * 0.52 &&
          Math.abs(scProj.lateralOffset) < sc.halfWidth + 2.5;
        const onMidShortcut =
          scProj.t > 0.12 &&
          scProj.t < 0.88 &&
          Math.abs(scProj.lateralOffset) < sc.halfWidth &&
          Math.abs(scProj.lateralOffset) + 4 < Math.abs(mainProj.lateralOffset);
        if (inEntryMouth || onMidShortcut) {
          car.onShortcut = true;
        }
      }
      if (car.onShortcut) {
        const inJunctionWedge = scProj.t < 0.095 || scProj.t > 0.905;
        const crossedBackToMain =
          inJunctionWedge &&
          scProj.lateralOffset * sc.forkSide < -sc.halfWidth * 0.5 &&
          Math.abs(mainProj.lateralOffset) < this.track.halfWidth - 1.0 &&
          Math.abs(mainProj.lateralOffset) < Math.abs(scProj.lateralOffset);
        const exitedEnd = scProj.t >= 0.985;
        const backedOutEntry = scProj.t <= 0.012 && mainProj.t < sc.entryT + 0.004;

        if (exitedEnd || backedOutEntry || crossedBackToMain) {
          car.onShortcut = false;
          mainProj = this.track.projectPoint(car.x, car.z);
        } else {
          activeProj = scProj;
          activeHalfWidth = sc.halfWidth;
          shortcutS = scProj.t;
        }
      } else if (wasOnShortcut) {
        mainProj = this.track.projectPoint(car.x, car.z);
      }
    }
    car.sampleIndex = mainProj.sampleIndex;

    car.trackT = car.onShortcut && sc
      ? THREE.MathUtils.lerp(sc.entryT, sc.exitT, shortcutS)
      : mainProj.t;
    car.groundY = activeProj.groundY;
    car.slopePitch = THREE.MathUtils.damp(car.slopePitch, Math.atan(activeProj.slopeY), 14, dt);

    // Blink / Aerial Ramp vertical arc above track surface
    if (car.jumpTimer > 0) {
      car.jumpTimer = Math.max(0, car.jumpTimer - dt);
      const u = 1 - car.jumpTimer / car.jumpDuration;
      car.y = car.groundY + 4 * car.jumpHeight * u * (1 - u);
      if (car.jumpTimer === 0) {
        car.y = car.groundY;
        if (car.jumpHeight > 1.5) {
          this.particles.spawnBurst(car.x, car.groundY + 0.35, car.z, 12, 0xc084fc, 10, 0.9, 10, 0.35);
        }
        car.jumpHeight = 5.6;
      }
    } else {
      car.y = car.groundY;
    }

    // Lap counting & total progress
    const deltaT = car.trackT - car.prevTrackT;
    if (deltaT < -0.6) {
      car.lap += 1;
      if (car.isPlayer && this.phase === 'playing') {
        car.score += 150;
        if (this.mode === 'race' && car.lap > this.totalLaps) {
          this.finishRace(car.name);
        } else if (this.mode === 'race') {
          const isFinal = car.lap === this.totalLaps;
          soundEngine.playLapBeep(isFinal);
          this.showBanner(
            isFinal ? '¡ÚLTIMA VUELTA!' : `VUELTA ${car.lap} / ${this.totalLaps}`,
            '#facc15',
            1.7
          );
        }
      } else if (!car.isPlayer && this.phase === 'playing' && this.mode === 'race') {
        if (car.lap > this.totalLaps) {
          this.finishRace(car.name);
        }
      }
    } else if (deltaT > 0.6) {
      car.lap = Math.max(1, car.lap - 1);
    }
    car.totalProgress = (car.lap - 1) + car.trackT;

    // Wall boundary enforcement & smooth bounce (open Y-fork mouths & inner junction wedges)
    const wallLimit = activeHalfWidth - CAR_RADIUS * 0.85;
    const isMainForkMouth =
      !car.onShortcut &&
      sc !== null &&
      ((mainProj.t >= sc.entryT - 0.003 &&
        mainProj.t <= sc.entryT + 0.011 &&
        activeProj.lateralOffset * sc.forkSide > 0) ||
        (mainProj.t >= sc.exitT - 0.011 &&
          mainProj.t <= sc.exitT + 0.003 &&
          activeProj.lateralOffset * sc.rejoinSide > 0));
    const isShortcutInnerWedge =
      car.onShortcut &&
      sc !== null &&
      (shortcutS < 0.095 || shortcutS > 0.905) &&
      activeProj.lateralOffset * sc.forkSide < 0 &&
      Math.abs(mainProj.lateralOffset) < this.track.halfWidth;

    if (!isMainForkMouth && !isShortcutInnerWedge && Math.abs(activeProj.lateralOffset) > wallLimit) {
      const sign = Math.sign(activeProj.lateralOffset);
      car.x = activeProj.closestX + activeProj.nx * (sign * wallLimit);
      car.z = activeProj.closestZ + activeProj.nz * (sign * wallLimit);

      const vDotN = car.vx * activeProj.nx + car.vz * activeProj.nz;
      if (vDotN * sign > 0) {
        car.vx -= 1.48 * vDotN * activeProj.nx;
        car.vz -= 1.48 * vDotN * activeProj.nz;
        car.vx *= 0.86;
        car.vz *= 0.86;

        const impactSpd = Math.abs(vDotN);
        if (impactSpd > 9) {
          this.particles.spawnBurst(
            car.x + activeProj.nx * sign * 0.9,
            car.groundY + 0.7,
            car.z + activeProj.nz * sign * 0.9,
            6,
            0xfbbf24,
            10,
            0.8,
            16,
            0.35
          );
          if (car.isPlayer) {
            this.cameraShake = Math.min(0.6, this.cameraShake + impactSpd * 0.012);
            soundEngine.playCrash(Math.min(0.7, impactSpd / 35));
          }
          if (impactSpd > 22 && car.invulnTimer <= 0 && car.activePower !== 'shield') {
            this.applyDamage(car, Math.round((impactSpd - 20) * 0.35), null);
          }
        }
      }
    }

    // Physical collision against mid-road Giant Lava Golem pedestal & legs
    const boss = this.track.golemBoss;
    if (boss && !car.onShortcut && car.y - car.groundY < 16) {
      const dxB = car.x - boss.x;
      const dzB = car.z - boss.z;
      const distB = Math.hypot(dxB, dzB);
      const minSep = boss.bodyRadius + 1.4;
      if (distB < minSep) {
        const nxB = distB > 0.05 ? dxB / distB : boss.nx;
        const nzB = distB > 0.05 ? dzB / distB : boss.nz;
        car.x = boss.x + nxB * minSep;
        car.z = boss.z + nzB * minSep;
        const vIn = car.vx * nxB + car.vz * nzB;
        if (vIn < 0) {
          car.vx -= 1.5 * vIn * nxB;
          car.vz -= 1.5 * vIn * nzB;
          car.vx *= 0.8;
          car.vz *= 0.8;
          const hitSpd = Math.abs(vIn);
          if (hitSpd > 8) {
            this.particles.spawnBurst(car.x, car.y + 1.0, car.z, 10, 0xf97316, 12, 0.9, 14, 0.35);
            if (car.isPlayer) {
              this.cameraShake = Math.min(0.85, this.cameraShake + 0.32);
              soundEngine.playCrash(Math.min(0.8, hitSpd / 32));
            }
            if (hitSpd > 18 && car.invulnTimer <= 0 && car.activePower !== 'shield') {
              this.applyDamage(car, Math.round((hitSpd - 16) * 0.45), null);
            }
          }
        }
      }
    }

    // Track hazards, boost pads, ramps, breakable shortcut & river ford
    if (this.phase === 'playing') {
      this.updateTrackInteractions(
        car,
        car.trackT,
        shortcutS,
        activeProj.lateralOffset,
        nfx,
        nfz,
        nrx,
        nrz,
        dt
      );
    }

    // Update 3D Visual Rig (wheels, steering, body roll/pitch, flames, shield, fire, shadow, HP bar)
    this.updateCarVisualRig(car, dt, throttle, steerInput, vFwd, nrx, nrz);
  }

  private updateTrackInteractions(
    car: CarEntity,
    trackT: number,
    shortcutS: number,
    lateralOffset: number,
    fx: number,
    fz: number,
    rx: number,
    rz: number,
    dt: number
  ): void {
    const airClearance = car.y - car.groundY;
    const sc = this.track.shortcut;

    // 1. Glowing Turbo Boost Pads (>>>) on main track and inside shortcut
    if (car.boostPadCooldown <= 0 && airClearance < 1.5) {
      if (car.onShortcut && sc) {
        const pad = sc.boostPad;
        if (Math.abs(shortcutS - pad.t) < 8.5 / sc.totalLength && Math.abs(lateralOffset) < 4.4) {
          car.boostPadCooldown = 1.1;
          car.vx += fx * 18;
          car.vz += fz * 18;
          this.particles.spawnBurst(car.x, car.y + 0.45, car.z, 12, 0x38bdf8, 12, 0.9, 6, 0.35);
          if (car.isPlayer) {
            soundEngine.playCratePickup();
            this.showBanner('¡ACELERADOR DEL ATAJO!', '#38bdf8', 0.9);
          }
        }
      } else if (this.track.boostPads.length > 0) {
        const padHalfT = 8.5 / this.track.totalLength;
        for (let i = 0; i < this.track.boostPads.length; i++) {
          const pad = this.track.boostPads[i];
          let tDiff = Math.abs(trackT - pad.t);
          if (tDiff > 0.5) tDiff = 1 - tDiff;
          if (tDiff < padHalfT && Math.abs(lateralOffset - pad.lat) < 4.4) {
            car.boostPadCooldown = 1.1;
            car.vx += fx * 18;
            car.vz += fz * 18;
            this.particles.spawnBurst(car.x, car.y + 0.45, car.z, 12, 0x38bdf8, 12, 0.9, 6, 0.35);
            if (car.isPlayer) {
              soundEngine.playCratePickup();
              this.showBanner('¡ACELERADOR TURBO!', '#38bdf8', 0.9);
            }
            break;
          }
        }
      }
    }

    // 2. Rampas Aéreas
    if (!car.onShortcut && car.rampCooldown <= 0 && this.track.ramps.length > 0) {
      for (let i = 0; i < this.track.ramps.length; i++) {
        const ramp = this.track.ramps[i];
        if (trackT >= ramp.tStart && trackT <= ramp.tEnd) {
          car.rampCooldown = 2.0;
          car.jumpDuration = 1.05;
          car.jumpTimer = 1.05;
          car.jumpHeight = 6.8;
          car.vx += fx * 16;
          car.vz += fz * 16;
          this.particles.spawnBurst(car.x, car.y + 0.5, car.z, 16, 0xfacc15, 14, 1.1, 8, 0.45);
          if (car.isPlayer) {
            car.score += 60;
            soundEngine.playBlinkJump();
            this.showBanner('¡RAMPA AÉREA! +60', '#facc15', 1.1);
          }
          break;
        }
      }
    }

    // 3. Zona de Agua (Turquoise river crossing — dry skill edge near outer verge)
    if (!car.onShortcut && airClearance < 0.9 && this.track.waterZones.length > 0) {
      const inWater = this.track.waterZones.some((wz) => trackT >= wz.tStart && trackT <= wz.tEnd);
      if (inWater) {
        const waterDrag = Math.exp(-0.55 * dt);
        car.vx *= waterDrag;
        car.vz *= waterDrag;
        if (car.speed > 6) {
          car.waterSplashAccum += dt;
          if (car.waterSplashAccum >= 0.065) {
            car.waterSplashAccum = 0;
            this.particles.spawnBurst(
              car.x - fx * 1.3 + rx * 0.9,
              car.groundY + 0.35,
              car.z - fz * 1.3 + rz * 0.9,
              2,
              0x38bdf8,
              7,
              0.75,
              -8,
              0.32
            );
            this.particles.spawnBurst(
              car.x - fx * 1.3 - rx * 0.9,
              car.groundY + 0.35,
              car.z - fz * 1.3 - rz * 0.9,
              2,
              0xbae6fd,
              7,
              0.75,
              -8,
              0.32
            );
          }
        }
      }
    }

    // 3B. Zonas de Derrumbe / Lodo (Landslide mud drag unless Nitro active)
    if (!car.onShortcut && airClearance < 0.9 && this.track.mudZones.length > 0) {
      const inMud = this.track.mudZones.some((mz) => trackT >= mz.tStart && trackT <= mz.tEnd);
      if (inMud) {
        if (car.activePower !== 'nitro') {
          const mudDrag = Math.exp(-0.42 * dt);
          car.vx *= mudDrag;
          car.vz *= mudDrag;
        }
        if (car.speed > 6) {
          car.waterSplashAccum += dt;
          if (car.waterSplashAccum >= 0.07) {
            car.waterSplashAccum = 0;
            this.particles.spawnBurst(
              car.x - fx * 1.3,
              car.groundY + 0.35,
              car.z - fz * 1.3,
              2,
              0x78502c,
              7,
              0.75,
              -8,
              0.32
            );
          }
        }
      }
    }

    // 4. Caída de Rocas (Peligro)
    if (!car.onShortcut && car.rockHitCooldown <= 0 && airClearance < 2.2 && this.track.rockfallZones.length > 0) {
      for (let i = 0; i < this.track.rockfallZones.length; i++) {
        const rzZone = this.track.rockfallZones[i];
        const pose = getRockfallPose(rzZone, this.raceElapsed);
        if (!pose.activeDanger) continue;
        const dHoriz = Math.hypot(car.x - pose.x, car.z - pose.z);
        if (dHoriz < 3.4 && Math.abs(car.y + 0.8 - pose.y) < 3.4) {
          car.rockHitCooldown = 1.6;
          car.slowTimer = Math.max(car.slowTimer, 0.65);
          car.vx *= 0.68;
          car.vz *= 0.68;
          if (car.invulnTimer <= 0 && car.activePower !== 'shield') {
            this.applyDamage(car, 14, null);
          }
          this.particles.spawnBurst(pose.x, pose.y, pose.z, 14, 0xd6d3d1, 14, 1.0, 12, 0.42);
          if (car.isPlayer) {
            soundEngine.playCrash(0.75);
            this.cameraShake = Math.min(1, this.cameraShake + 0.48);
            this.showBanner('¡ROCA DE MONTAÑA! -14 HP', '#fb923c', 1.2);
          }
          break;
        }
      }
    }

    // 4B. Géiseres de Lava (Caldera Volcánica)
    if (!car.onShortcut && car.geyserHitCooldown <= 0 && airClearance < 4.5 && this.track.geyserZones.length > 0) {
      for (let i = 0; i < this.track.geyserZones.length; i++) {
        const gz = this.track.geyserZones[i];
        const st = getGeyserState(gz, this.raceElapsed);
        if (st.phaseState !== 'erupting') continue;
        const dHoriz = Math.hypot(car.x - gz.x, car.z - gz.z);
        if (dHoriz < 4.4) {
          car.geyserHitCooldown = 1.8;
          car.slowTimer = Math.max(car.slowTimer, 0.65);
          car.vx *= 0.72;
          car.vz *= 0.72;
          if (car.jumpTimer <= 0) {
            car.jumpDuration = 0.68;
            car.jumpTimer = 0.68;
            car.jumpHeight = 4.2;
          }
          if (car.invulnTimer <= 0 && car.activePower !== 'shield') {
            this.applyDamage(car, 16, null);
          }
          this.particles.spawnBurst(gz.x, gz.y + 2.2, gz.z, 22, 0xf97316, 16, 1.35, 16, 0.52);
          this.particles.spawnBurst(gz.x, gz.y + 3.0, gz.z, 12, 0xfef08a, 14, 1.0, 18, 0.42);
          if (car.isPlayer) {
            soundEngine.playCrash(0.8);
            this.cameraShake = Math.min(1, this.cameraShake + 0.52);
            this.showBanner('¡GÉISER DE LAVA! -16 HP', '#fb923c', 1.3);
          }
          break;
        }
      }
    }

    // 5. Puertas Rompibles del Atajo (Only smashable using abilities or jumps!)
    const gate = this.track.breakableGate;
    if (gate && car.onShortcut && this.gateBrokenTimer <= 0 && car.gateHitCooldown <= 0) {
      const dGate = Math.hypot(car.x - gate.x, car.z - gate.z);
      if (dGate < 10.5 && Math.abs(shortcutS - gate.t) < 0.028) {
        const canBreak =
          car.activePower === 'nitro' ||
          car.activePower === 'shield' ||
          car.activePower === 'fire' ||
          airClearance > 0.75;
        if (canBreak) {
          this.gateBrokenTimer = 8.0;
          car.gateHitCooldown = 2.0;
          car.vx += fx * 16;
          car.vz += fz * 16;
          this.particles.spawnBurst(gate.x, gate.y + 2.2, gate.z, 30, 0xfacc15, 18, 1.35, 14, 0.58);
          if (car.isPlayer) {
            car.score += 150;
            soundEngine.playCrash(0.85);
            this.cameraShake = Math.min(1, this.cameraShake + 0.38);
            this.showBanner('¡PUERTA DEL ATAJO DESTROZADA! +150', '#facc15', 1.6);
          }
        } else {
          // Bounce car back behind closed doors
          const gFx = Math.sin(gate.yaw);
          const gFz = Math.cos(gate.yaw);
          car.gateHitCooldown = 0.7;
          car.x = gate.x - gFx * 4.5;
          car.z = gate.z - gFz * 4.5;
          const vDotG = car.vx * gFx + car.vz * gFz;
          if (vDotG > 0) {
            car.vx -= 1.45 * vDotG * gFx;
            car.vz -= 1.45 * vDotG * gFz;
          }
          car.vx *= 0.65;
          car.vz *= 0.65;
          this.particles.spawnBurst(gate.x, gate.y + 2.0, gate.z, 12, 0xf59e0b, 12, 1.0, 10, 0.4);
          if (car.isPlayer) {
            soundEngine.playCrash(0.65);
            this.cameraShake = Math.min(1, this.cameraShake + 0.35);
            this.showBanner(
              '¡ATAJO CERRADO! Rómpelo con Nitro, Escudo, Fuego, Blink, Torpedo o Meteoro',
              '#f59e0b',
              2.3
            );
          }
        }
      }
    }
  }

  private updateCarVisualRig(
    car: CarEntity,
    dt: number,
    throttle: number,
    steerInput: number,
    vFwd: number,
    nrx: number,
    nrz: number
  ): void {
    car.rig.root.position.set(car.x, car.y, car.z);
    car.rig.root.rotation.order = 'YXZ';
    car.rig.root.rotation.set(-car.slopePitch, car.yaw, 0);

    // Keep contact shadow anchored on the track surface even during Blink/Ramp jumps
    const airOffset = Math.max(0, car.y - car.groundY);
    car.rig.shadowPlane.position.y = 0.03 - airOffset;
    const shadowScale = Math.max(0.45, 1 - airOffset * 0.08);
    car.rig.shadowPlane.scale.setScalar(shadowScale);
    (car.rig.shadowPlane.material as THREE.MeshBasicMaterial).opacity = Math.max(
      0.2,
      0.75 - airOffset * 0.09
    );

    car.steerVisual = THREE.MathUtils.damp(car.steerVisual, steerInput * 0.42, 12, dt);
    car.rig.frontLeftPivot.rotation.y = car.steerVisual;
    car.rig.frontRightPivot.rotation.y = car.steerVisual;

    car.wheelSpin += (vFwd / 0.46) * dt;
    for (let w = 0; w < car.rig.wheels.length; w++) {
      car.rig.wheels[w].rotation.x = car.wheelSpin;
    }

    const rollTarget = THREE.MathUtils.clamp(-steerInput * (car.speed / 45) * 0.11, -0.14, 0.14);
    let pitchTarget = THREE.MathUtils.clamp(-throttle * 0.045, -0.06, 0.06);
    if (car.jumpTimer > 0) {
      const u = 1 - car.jumpTimer / car.jumpDuration;
      pitchTarget = (u - 0.5) * 0.45;
    }
    car.rig.bodyGroup.rotation.z = THREE.MathUtils.damp(car.rig.bodyGroup.rotation.z, rollTarget, 10, dt);
    car.rig.bodyGroup.rotation.x = THREE.MathUtils.damp(car.rig.bodyGroup.rotation.x, pitchTarget, 10, dt);

    const isBraking = (throttle < -0.25 && vFwd > 2) || car.isDrifting;
    const isReversing = throttle < -0.25 && vFwd <= 0.5;
    car.rig.tailLedMat.emissiveIntensity = isBraking ? 4.6 : 1.75;
    car.rig.reverseLedMat.emissiveIntensity = isReversing ? 3.2 : 0.08;
    if (airOffset < 0.25 && (car.isDrifting || (throttle < -0.6 && vFwd > 15))) {
      this.skidMarks.spawnPair(
        car.x,
        car.z,
        car.yaw,
        Math.max(0.85, car.speed * dt * 1.15),
        car.groundY,
        car.slopePitch
      );
    }

    if (car.invulnTimer > 0) {
      car.rig.root.visible = Math.floor(car.invulnTimer * 14) % 2 === 0;
    } else {
      car.rig.root.visible = true;
    }

    const onFire = car.activePower === 'fire';
    if (car.hitFlash > 0) {
      car.rig.bodyMat.emissive.setHex(0xffffff);
      car.rig.bodyMat.emissiveIntensity = car.hitFlash * 0.85;
    } else if (onFire) {
      car.rig.bodyMat.emissive.setHex(0xff5500);
      car.rig.bodyMat.emissiveIntensity = 0.45 + Math.sin(this.raceElapsed * 18) * 0.15;
    } else if (car.slowTimer > 0) {
      car.rig.bodyMat.emissive.setHex(0xe11d48);
      car.rig.bodyMat.emissiveIntensity = 0.35;
    } else {
      car.rig.bodyMat.emissive.setHex(0x000000);
      car.rig.bodyMat.emissiveIntensity = 0;
    }

    const nitroActive = car.activePower === 'nitro';
    const showFlames = nitroActive || (car.isPlayer && car.driftCharge > 0.45 && !car.isDrifting);
    car.rig.flameLeft.visible = showFlames;
    car.rig.flameRight.visible = showFlames;
    if (showFlames) {
      const flicker = 0.8 + Math.random() * 0.55;
      car.rig.flameLeft.scale.set(1, 1, flicker);
      car.rig.flameRight.scale.set(1, 1, flicker);
    }

    const hasShield = car.activePower === 'shield';
    car.rig.shieldDome.visible = hasShield;
    if (hasShield) {
      car.rig.shieldDome.rotation.y += dt * 2.2;
      car.rig.shieldDome.rotation.x += dt * 1.1;
    }

    car.rig.fireAura.visible = onFire;
    if (onFire) {
      car.rig.fireAura.rotation.y += dt * 4.5;
      const pulse = 0.92 + Math.random() * 0.25;
      car.rig.fireAura.scale.set(pulse, 0.9 + Math.random() * 0.35, pulse);
      if (Math.random() < 0.75) {
        const sideSign = Math.random() < 0.5 ? -1.4 : 1.4;
        this.particles.spawnBurst(
          car.x + nrx * sideSign,
          car.y + 0.8,
          car.z + nrz * sideSign,
          1,
          Math.random() < 0.5 ? 0xff6b00 : 0xfacc15,
          6,
          1.1,
          -4,
          0.32
        );
      }
    }

    if (car.rig.hpBarBg && car.rig.hpBarFill) {
      car.rig.hpBarBg.lookAt(this.camera.position);
      const hpRatio = THREE.MathUtils.clamp(car.hp / car.maxHp, 0, 1);
      car.rig.hpBarFill.scale.x = Math.max(0.001, hpRatio);
      car.rig.hpBarFill.position.x = -(1 - hpRatio) * 1.04;
      const fillMat = car.rig.hpBarFill.material as THREE.MeshBasicMaterial;
      if (hpRatio <= 0.35) {
        fillMat.color.setHex(0xef4444);
      } else if (hpRatio <= 0.65) {
        fillMat.color.setHex(0xfacc15);
      } else {
        fillMat.color.setHex(0x22c55e);
      }
    }
  }

  private resolveCarCollisions(): void {
    const minDist = CAR_RADIUS * 2;
    const minDistSq = minDist * minDist;

    for (let i = 0; i < this.cars.length; i++) {
      const a = this.cars[i];
      if (!a.alive) continue;

      for (let j = i + 1; j < this.cars.length; j++) {
        const b = this.cars[j];
        if (!b.alive) continue;
        // Cars airborne via Blink or Ramp pass cleanly over grounded cars!
        if (Math.abs((a.y - a.groundY) - (b.y - b.groundY)) > 1.8) continue;

        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dSq = dx * dx + dz * dz;
        if (dSq >= minDistSq || dSq < 0.0001) continue;

        const dist = Math.sqrt(dSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = minDist - dist;

        // Positional separation
        a.x -= nx * overlap * 0.5;
        a.z -= nz * overlap * 0.5;
        b.x += nx * overlap * 0.5;
        b.z += nz * overlap * 0.5;

        const relVx = a.vx - b.vx;
        const relVz = a.vz - b.vz;
        const relVn = relVx * nx + relVz * nz;
        if (relVn <= 0) continue;

        // Arcade elastic restitution impulse
        const impulse = relVn * 0.88;
        a.vx -= impulse * nx;
        a.vz -= impulse * nz;
        b.vx += impulse * nx;
        b.vz += impulse * nz;

        // Impact angle alignment: nose-first ramming deals more damage to rival
        if (relVn > 7.0) {
          const afx = Math.sin(a.yaw);
          const afz = Math.cos(a.yaw);
          const bfx = Math.sin(b.yaw);
          const bfz = Math.cos(b.yaw);

          const alignA = Math.max(0, afx * nx + afz * nz);      // A hitting B with front
          const alignB = Math.max(0, bfx * -nx + bfz * -nz);   // B hitting A with front

          const baseDmg = (relVn - 5.5) * 0.92;
          const multA =
            a.activePower === 'shield' ? 2.2 : a.activePower === 'fire' ? 1.85 : 1.0;
          const multB =
            b.activePower === 'shield' ? 2.2 : b.activePower === 'fire' ? 1.85 : 1.0;

          const dmgToB = Math.round(baseDmg * (0.55 + alignA * 1.05) * multA);
          const dmgToA = Math.round(baseDmg * (0.55 + alignB * 1.05) * multB);

          if (b.invulnTimer <= 0 && b.activePower !== 'shield' && dmgToB > 0) {
            this.applyDamage(b, dmgToB, a);
          }
          if (a.invulnTimer <= 0 && a.activePower !== 'shield' && dmgToA > 0) {
            this.applyDamage(a, dmgToA, b);
          }

          // Visual & Audio Impact Feedback
          const mx = (a.x + b.x) * 0.5;
          const mz = (a.z + b.z) * 0.5;
          this.particles.spawnBurst(mx, 0.85, mz, 10, 0xfbbf24, 14, 0.95, 18, 0.42);

          if (a.isPlayer || b.isPlayer) {
            const intensity = Math.min(1, relVn / 36);
            soundEngine.playCrash(intensity);
            this.cameraShake = Math.min(1.0, this.cameraShake + 0.28 + intensity * 0.52);
            if (relVn > 22) {
              this.hitstopTimer = 0.042; // 42ms impact crunch
            }
          }
        }
      }
    }
  }

  private applyDamage(target: CarEntity, amount: number, attacker: CarEntity | null): void {
    if (!target.alive) return;
    target.hp = Math.max(0, target.hp - amount);
    target.hitFlash = 1.0;
    if (attacker) {
      target.lastAttackerId = attacker.id;
      target.lastAttackerTimer = 5.0;
      if (attacker.isPlayer && this.phase === 'playing') {
        attacker.score += amount * 2;
      }
    }
    if (target.isPlayer) {
      this.damageFlash = Math.min(1, this.damageFlash + 0.65);
    }

    if (target.hp <= 0) {
      this.destroyCar(target);
    }
  }

  private updateGolemBossSolo(dt: number): void {
    const boss = this.track.golemBoss;
    const state = this.golemState;
    if (!boss || !state) return;

    const { startedRoar, slamImpact } = stepGolemBossState(boss, state, this.cars, dt);
    const localCar = this.getLocalCar();

    if (startedRoar) {
      this.particles.spawnBurst(boss.x, boss.y + 30.0, boss.z, 36, 0xf97316, 20, 1.8, 28, 0.78);
      this.particles.spawnBurst(boss.x, boss.y + 32.0, boss.z, 18, 0xfef08a, 18, 1.3, 32, 0.65);
      if (this.phase === 'playing' && localCar) {
        const d = Math.hypot(localCar.x - boss.x, localCar.z - boss.z);
        if (d < 260) {
          soundEngine.playGolemRoar();
          if (d < 110) {
            this.cameraShake = Math.min(1, this.cameraShake + 0.32 * (1 - d / 110));
          }
        }
      }
    }

    if (slamImpact) {
      this.particles.spawnBurst(state.strikeX, state.strikeY + 0.8, state.strikeZ, 42, 0xf97316, 28, 1.9, 20, 0.62);
      this.particles.spawnBurst(state.strikeX, state.strikeY + 1.0, state.strikeZ, 22, 0xfef08a, 22, 1.4, 26, 0.50);
      if (this.phase === 'playing' && localCar) {
        const d = Math.hypot(localCar.x - state.strikeX, localCar.z - state.strikeZ);
        if (d < 175) {
          const prox = THREE.MathUtils.clamp(1 - d / 175, 0, 1);
          soundEngine.playGolemSlam(0.28 + prox * 0.85);
          this.cameraShake = Math.min(1.0, this.cameraShake + 0.28 + prox * 0.72);
          this.trackTrembleTimer = 0.44;
          this.trackTrembleStrength = Math.max(this.trackTrembleStrength, 0.25 + prox * 0.8);
        }
      }

      for (let i = 0; i < this.cars.length; i++) {
        const car = this.cars[i];
        if (!car.alive) continue;
        const dx = car.x - state.strikeX;
        const dz = car.z - state.strikeZ;
        const d = Math.hypot(dx, dz);

        if (d > boss.smashRadius) {
          // Seismic track shockwave jolts nearby grounded cars as they approach!
          if (d < 115 && car.jumpTimer <= 0 && car.y - car.groundY < 0.5) {
            const jolt = 1 - d / 115;
            car.jumpDuration = 0.24;
            car.jumpTimer = 0.24;
            car.jumpHeight = 0.32 + jolt * 0.65;
          }
          continue;
        }

        if (car.invulnTimer > 0 || car.y - car.groundY > 3.2) continue;

        if (car.activePower === 'shield') {
          this.applyDamage(car, 30, null);
          const nx = d > 0.1 ? dx / d : boss.tx;
          const nz = d > 0.1 ? dz / d : boss.tz;
          car.vx += nx * 24;
          car.vz += nz * 24;
          this.particles.spawnBurst(car.x, car.y + 1.2, car.z, 22, 0x38bdf8, 18, 1.3, 12, 0.5);
          if (car.isPlayer && this.phase === 'playing') {
            this.cameraShake = Math.min(1, this.cameraShake + 0.65);
            this.showBanner('¡TU ESCUDO RESISTIÓ EL MARTILLAZO!', '#38bdf8', 1.6);
          }
        } else {
          this.applyDamage(car, car.maxHp + 50, null);
          this.particles.spawnExplosion(car.x, car.groundY + 0.3, car.z, 0xf97316);
          if (car.isPlayer && this.phase === 'playing') {
            this.cameraShake = 1.0;
            this.showBanner('¡APLASTADO POR EL GÓLEM DE LAVA!', '#ef4444', 2.0);
          }
        }
      }
    }
  }

  private destroyCar(target: CarEntity): void {
    target.alive = false;
    target.respawnTimer = 2.0;
    target.vx = 0;
    target.vz = 0;
    target.rig.root.visible = false;
    this.particles.spawnExplosion(target.x, 0, target.z, target.colorHex);
    soundEngine.playExplosion();

    if (target.isPlayer) {
      this.cameraShake = 1.0;
      this.showBanner('¡AUTO DESTRUIDO! Reapareciendo...', '#ef4444', 1.9);
    }

    if (target.lastAttackerId !== null) {
      const killer = this.cars.find((c) => c.id === target.lastAttackerId);
      if (killer && killer.id !== target.id) {
        killer.kills += 1;
        killer.score += 250;
        if (killer.isPlayer && this.phase === 'playing') {
          this.showBanner(`¡ELIMINASTE A ${target.name.toUpperCase()}! +250`, '#facc15', 1.8);
          if (this.mode === 'derby' && killer.kills >= 5) {
            this.finishRace(killer.name);
          }
        }
      }
    }
  }

  private finishRace(winnerName: string): void {
    this.winnerName = winnerName;
    this.phase = 'gameover';
    this.keysHeld.clear();
    this.clearMathChallenge(true);
    soundEngine.playMathSuccess();
    soundEngine.stopBackgroundMusic();
    this.emitHudNow();
    this.callbacks.onPhaseChange('gameover');
  }

  private updateFireAuras(dt: number): void {
    if (this.phase !== 'playing' && this.phase !== 'title') return;
    const auraRadiusSq = 6.8 * 6.8;

    for (let i = 0; i < this.cars.length; i++) {
      const burner = this.cars[i];
      if (!burner.alive || burner.activePower !== 'fire') continue;

      // Decay per-target lateral knockback cooldowns
      burner.fireHitCooldowns.forEach((cd, id) => {
        if (cd - dt <= 0) burner.fireHitCooldowns.delete(id);
        else burner.fireHitCooldowns.set(id, cd - dt);
      });

      burner.fireTickAccum += dt;
      const shouldTickBurn = burner.fireTickAccum >= 0.25;
      if (shouldTickBurn) {
        burner.fireTickAccum -= 0.25;
      }

      for (let j = 0; j < this.cars.length; j++) {
        if (i === j) continue;
        const target = this.cars[j];
        if (!target.alive || Math.abs((target.y - target.groundY) - (burner.y - burner.groundY)) > 1.8) continue;

        const dx = target.x - burner.x;
        const dz = target.z - burner.z;
        const dSq = dx * dx + dz * dz;
        if (dSq > auraRadiusSq) continue;

        const dist = Math.max(0.1, Math.sqrt(dSq));
        const nx = dx / dist;
        const nz = dz / dist;

        // Lateral / radial flame knockback slam
        if (!burner.fireHitCooldowns.has(target.id)) {
          burner.fireHitCooldowns.set(target.id, 0.42);
          target.vx += nx * 24;
          target.vz += nz * 24;
          this.particles.spawnBurst(target.x, target.y + 0.9, target.z, 10, 0xff6b00, 12, 1.0, 10, 0.4);
          if (target.invulnTimer <= 0 && target.activePower !== 'shield') {
            this.applyDamage(target, 12, burner);
          }
          if (burner.isPlayer || target.isPlayer) {
            soundEngine.playCrash(0.45);
            this.cameraShake = Math.min(0.8, this.cameraShake + 0.22);
          }
        }

        // Continuous side-burn damage
        if (shouldTickBurn && target.invulnTimer <= 0 && target.activePower !== 'shield') {
          this.applyDamage(target, 6, burner);
        }
      }
    }
  }

  private updateTorpedoes(dt: number): void {
    for (let i = this.torpedoes.length - 1; i >= 0; i--) {
      const tp = this.torpedoes[i];
      tp.life -= dt;
      tp.x += tp.vx * dt;
      tp.z += tp.vz * dt;
      const proj = this.track.projectPoint(tp.x, tp.z, tp.sampleIndex);
      tp.sampleIndex = proj.sampleIndex;
      tp.group.position.set(tp.x, proj.groundY + 1.05, tp.z);
      tp.plume.scale.set(1, 1, 0.8 + Math.random() * 0.55);

      if (Math.random() < 0.75) {
        this.particles.spawnBurst(tp.x, proj.groundY + 1.0, tp.z, 1, 0xfb923c, 4, 0.75, 0, 0.25);
      }

      let exploded = false;

      // Check car impact (ignores owner and cars airborne via Blink/Ramp!)
      for (let cIdx = 0; cIdx < this.cars.length; cIdx++) {
        const car = this.cars[cIdx];
        if (!car.alive || car.id === tp.ownerId) continue;
        if (car.y - car.groundY > 1.8) continue; // Airborne Blink dodges the torpedo!
        const dx = car.x - tp.x;
        const dz = car.z - tp.z;
        if (dx * dx + dz * dz < 2.9 * 2.9) {
          exploded = true;
          const shooter = this.cars.find((c) => c.id === tp.ownerId) ?? null;
          if (car.invulnTimer <= 0) {
            const dmg = car.activePower === 'shield' ? 20 : 42;
            this.applyDamage(car, dmg, shooter);
          }
          // Apply 30% slow for 1.0 second
          car.slowTimer = 1.0;
          car.vx *= 0.7;
          car.vz *= 0.7;

          if (car.isPlayer) {
            this.cameraShake = Math.min(1.0, this.cameraShake + 0.65);
            this.showBanner('¡IMPACTO DE TORPEDO! -30% Vel (1s)', '#fb7185', 1.3);
          } else if (shooter?.isPlayer) {
            this.showBanner(`¡TORPEDO IMPACTO A ${car.name.toUpperCase()}!`, '#fb7185', 1.4);
          }
          break;
        }
      }

      // Check breakable shortcut gate impact (Torpedo shatters doors!)
      const gate = this.track.breakableGate;
      if (!exploded && gate && this.gateBrokenTimer <= 0) {
        if (Math.hypot(tp.x - gate.x, tp.z - gate.z) < 9.5) {
          exploded = true;
          this.gateBrokenTimer = 8.0;
          const shooter = this.cars.find((c) => c.id === tp.ownerId) ?? null;
          if (shooter) shooter.score += 150;
          this.particles.spawnBurst(gate.x, gate.y + 2.2, gate.z, 30, 0xfacc15, 18, 1.35, 14, 0.58);
          if (shooter?.isPlayer) {
            this.showBanner('¡TORPEDO ABRIÓ EL ATAJO! +150', '#facc15', 1.6);
          }
        }
      }

      // Check track wall impact (allows flying down shortcut corridor too)
      if (!exploded) {
        const sc = this.track.shortcut;
        let hitWall = Math.abs(proj.lateralOffset) >= this.track.halfWidth - 0.55;
        if (hitWall && sc) {
          const scProj = sc.projectPoint(tp.x, tp.z);
          if (scProj.t > 0.01 && scProj.t < 0.99 && Math.abs(scProj.lateralOffset) < sc.halfWidth - 0.55) {
            hitWall = false;
          }
        }
        if (hitWall) {
          exploded = true;
        }
      }

      if (exploded || tp.life <= 0) {
        if (exploded) {
          this.particles.spawnExplosion(tp.x, proj.groundY + 0.4, tp.z, 0xf43f5e);
          soundEngine.playExplosion();
        }
        this.removeTorpedoAt(i);
      }
    }
  }

  private removeTorpedoAt(index: number): void {
    const tp = this.torpedoes[index];
    this.scene.remove(tp.group);
    tp.disposables.forEach((d) => d.dispose());
    this.torpedoes.splice(index, 1);
  }

  private clearAllTorpedoes(): void {
    for (let i = this.torpedoes.length - 1; i >= 0; i--) {
      this.removeTorpedoAt(i);
    }
  }

  private updateHazards(dt: number): void {
    const player = this.getLocalCar();
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const hz = this.hazards[i];

      if (!hz.detonated) {
        hz.timer = Math.max(0, hz.timer - dt);
        const progress = 1 - hz.timer / hz.duration;

        if (hz.kind === 'meteor' && hz.meteorBundle) {
          const b = hz.meteorBundle;
          b.meteorBody.position.y = Math.max(0, 72 * (1 - progress * progress));
          b.meteorBody.rotation.y += dt * 5.2;
          b.meteorBody.rotation.x += dt * 2.4;

          const shrink = Math.max(0.12, 1 - progress * 0.88);
          b.pulseRing.scale.setScalar(shrink);
          (b.outerRing.material as THREE.MeshBasicMaterial).opacity =
            0.55 + Math.sin(progress * Math.PI * 10) * 0.25;

          if (Math.random() < 0.55) {
            this.particles.spawnBurst(
              hz.x + (Math.random() - 0.5) * 2.2,
              b.meteorBody.position.y + 1.5,
              hz.z + (Math.random() - 0.5) * 2.2,
              1,
              0xf97316,
              6,
              1.1,
              -2,
              0.32
            );
          }
        } else if (hz.kind === 'thunder' && hz.thunderBundle) {
          const b = hz.thunderBundle;
          const shrink = Math.max(0.15, 1 - progress * 0.85);
          b.pulseRing.scale.setScalar(shrink);
          (b.outerRing.material as THREE.MeshBasicMaterial).opacity =
            0.55 + Math.sin(progress * Math.PI * 12) * 0.3;

          if (Math.random() < 0.45) {
            const ang = Math.random() * Math.PI * 2;
            const r = Math.random() * hz.radius * 0.75;
            this.particles.spawnBurst(
              hz.x + Math.cos(ang) * r,
              0.45,
              hz.z + Math.sin(ang) * r,
              1,
              hz.isPlayerOwned ? 0x38bdf8 : 0xfacc15,
              5,
              0.65,
              -5,
              0.24
            );
          }
        }

        if (hz.timer <= 0) {
          hz.detonated = true;
          hz.aftermathTimer = hz.aftermathDuration;
          const caster = this.cars.find((c) => c.id === hz.ownerId) ?? null;
          const hitNames: string[] = [];

          for (let cIdx = 0; cIdx < this.cars.length; cIdx++) {
            const car = this.cars[cIdx];
            if (!car.alive) continue;
            // Confirmed rule: owner (and player's own attacks) never hit the player
            if (car.id === hz.ownerId) continue;
            if (hz.isPlayerOwned && car.isPlayer) continue;
            // Blink/Ramp airborne jump dodges ground-impact hazards
            if (car.y - car.groundY > 2.2) continue;

            const dx = car.x - hz.x;
            const dz = car.z - hz.z;
            const dist = Math.hypot(dx, dz);
            if (dist > hz.radius) continue;

            if (hz.kind === 'meteor') {
              const prox = Math.max(0, 1 - dist / hz.radius);
              let dmg = Math.round(22 + 50 * Math.pow(prox, 0.85));
              if (car.activePower === 'shield') {
                dmg = Math.round(dmg * 0.45);
              }
              if (car.invulnTimer <= 0) {
                this.applyDamage(car, dmg, caster);
              }
              const nx = dist > 0.1 ? dx / dist : 0;
              const nz = dist > 0.1 ? dz / dist : 1;
              const knock = 10 + prox * 16;
              car.vx += nx * knock;
              car.vz += nz * knock;
              hitNames.push(car.name);

              if (car.isPlayer) {
                this.cameraShake = Math.min(1.0, this.cameraShake + 0.55 + prox * 0.45);
                this.showBanner(`¡IMPACTO DE METEORO! -${dmg} HP`, '#ef4444', 1.6);
              }
            } else {
              car.slowTimer = Math.max(car.slowTimer, 1.0);
              car.vx *= 0.7;
              car.vz *= 0.7;
              if (caster) {
                caster.score += 65;
              }
              this.particles.spawnBurst(car.x, car.y + 1.0, car.z, 12, 0xfef08a, 14, 0.9, 10, 0.42);
              hitNames.push(car.name);

              if (car.isPlayer) {
                this.cameraShake = Math.min(1.0, this.cameraShake + 0.45);
                this.showBanner('¡TRUENO! Ralentizado -30% (1.0s)', '#facc15', 1.4);
              }
            }
          }

          // Meteor / Thunder blast also shatters closed shortcut doors!
          const gate = this.track.breakableGate;
          if (gate && this.gateBrokenTimer <= 0) {
            if (Math.hypot(gate.x - hz.x, gate.z - hz.z) <= hz.radius + 4.5) {
              this.gateBrokenTimer = 8.0;
              if (caster) caster.score += 150;
              this.particles.spawnBurst(gate.x, gate.y + 2.2, gate.z, 30, 0xfacc15, 18, 1.35, 14, 0.58);
              if (hz.isPlayerOwned) {
                this.showBanner('¡PODER DESTRUYÓ LA PUERTA DEL ATAJO! +150', '#facc15', 1.7);
              }
            }
          }

          if (hz.isPlayerOwned && hitNames.length > 0) {
            if (hz.kind === 'meteor') {
              this.showBanner(
                `¡METEORO ALCANZÓ A ${hitNames.slice(0, 2).join(', ').toUpperCase()}!`,
                '#fb923c',
                1.7
              );
            } else {
              this.showBanner(
                `¡TRUENO RALENTIZÓ A ${hitNames.slice(0, 2).join(', ').toUpperCase()}!`,
                '#facc15',
                1.6
              );
            }
          }

          const distToPlayer = player ? Math.hypot(player.x - hz.x, player.z - hz.z) : 999;
          if (hz.kind === 'meteor' && hz.meteorBundle) {
            hz.meteorBundle.meteorBody.visible = false;
            hz.meteorBundle.pulseRing.visible = false;
            hz.meteorBundle.shockwave.visible = true;
            this.particles.spawnExplosion(hz.x, 0.5, hz.z, 0xf97316);
            if (hz.isPlayerOwned || distToPlayer < 130) {
              soundEngine.playMeteorImpact();
            }
            if (distToPlayer < 45) {
              this.cameraShake = Math.min(
                1.0,
                this.cameraShake + 0.45 * (1 - distToPlayer / 45)
              );
            }
          } else if (hz.kind === 'thunder' && hz.thunderBundle) {
            hz.thunderBundle.pulseRing.visible = false;
            hz.thunderBundle.boltGroup.visible = true;
            this.particles.spawnBurst(hz.x, 0.9, hz.z, 26, 0xfef08a, 18, 1.35, 14, 0.48);
            this.particles.spawnBurst(hz.x, 1.2, hz.z, 14, 0x38bdf8, 16, 1.15, 8, 0.42);
            if (hz.isPlayerOwned || distToPlayer < 130) {
              soundEngine.playThunderStrike();
            }
            if (distToPlayer < 40) {
              this.cameraShake = Math.min(
                1.0,
                this.cameraShake + 0.3 * (1 - distToPlayer / 40)
              );
            }
          }
        }
      } else {
        hz.aftermathTimer -= dt;
        const fade = Math.max(0, hz.aftermathTimer / hz.aftermathDuration);

        if (hz.kind === 'meteor' && hz.meteorBundle) {
          const b = hz.meteorBundle;
          const expand = 1 + (1 - fade) * (hz.radius * 0.58);
          b.shockwave.scale.setScalar(expand);
          (b.shockwave.material as THREE.MeshBasicMaterial).opacity = fade * 0.85;
          (b.outerRing.material as THREE.MeshBasicMaterial).opacity = fade * 0.55;
          (b.fillDisc.material as THREE.MeshBasicMaterial).opacity = fade * 0.14;
        } else if (hz.kind === 'thunder' && hz.thunderBundle) {
          const b = hz.thunderBundle;
          b.boltGroup.rotation.y += dt * 18;
          (b.outerRing.material as THREE.MeshBasicMaterial).opacity = fade * 0.6;
          (b.fillDisc.material as THREE.MeshBasicMaterial).opacity = fade * 0.18;
        }

        if (hz.aftermathTimer <= 0) {
          this.removeHazardAt(i);
        }
      }
    }
  }

  private removeHazardAt(index: number): void {
    const hz = this.hazards[index];
    this.scene.remove(hz.group);
    hz.disposables.forEach((d) => d.dispose());
    this.hazards.splice(index, 1);
  }

  private clearAllHazards(): void {
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      this.removeHazardAt(i);
    }
  }

  private updateCrates(dt: number): void {
    for (let i = 0; i < this.crates.length; i++) {
      const cr = this.crates[i];
      if (!cr.active) {
        cr.respawnTimer -= dt;
        if (cr.respawnTimer <= 0) {
          cr.active = true;
          cr.group.visible = true;
        }
        continue;
      }

      cr.phase += dt * 2.4;
      cr.core.rotation.y += dt * 2.2;
      cr.core.rotation.x += dt * 1.1;
      cr.core.position.y = 1.45 + Math.sin(cr.phase) * 0.25;
      cr.ring.scale.setScalar(1 + Math.sin(cr.phase * 1.5) * 0.1);

      if (this.phase !== 'playing') continue;

      for (let cIdx = 0; cIdx < this.cars.length; cIdx++) {
        const car = this.cars[cIdx];
        if (!car.alive || car.y - car.groundY > 2.2) continue;
        const dx = car.x - cr.x;
        const dz = car.z - cr.z;
        if (dx * dx + dz * dz < 3.1 * 3.1) {
          cr.active = false;
          cr.respawnTimer = 4.5;
          cr.group.visible = false;
          this.particles.spawnBurst(cr.x, cr.y + 1.3, cr.z, 16, 0x38bdf8, 13, 1.1, 10, 0.55);

          if (car.isPlayer) {
            soundEngine.playCratePickup();
            if (!this.mathState.active) {
              this.triggerMathPowerChallenge();
            }
          } else {
            // Bots also collect crates and receive up to 3 random powers (max 2 repeats, max 1 nitro)
            if (car.aiInventory.length < 3 && Math.random() < 0.85) {
              const botPack = generateRandomPowerPack(
                3 - car.aiInventory.length,
                car.aiInventory
              );
              car.aiInventory.push(...botPack);
            }
          }
          break;
        }
      }
    }
  }

  private triggerMathPowerChallenge(): void {
    const card = generateSingleMathCard();
    this.mathState = {
      active: true,
      card,
      timeRemaining: 7.0,
      maxTime: 7.0,
      feedback: null,
    };
    this.callbacks.onMathChange({ ...this.mathState });
  }

  private updateCamera(realDt: number, timeScale: number): void {
    if (this.phase === 'title') {
      // Studio Garage Showroom Camera: frames hero car cleanly center-right, leaving left & bottom open for UI
      const camX = -2.2;
      const camY = 1.95;
      const camZ = 5.65;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, camX, 6, realDt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, camY, 6, realDt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, camZ, 6, realDt);

      // Look slightly left of car center so car rests clearly right-of-center above bottom cards
      _camCurrentLook.set(-1.1, 0.72, 0.0);
      this.camera.lookAt(_camCurrentLook);
      if (Math.abs(this.camera.fov - 40) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 40, 6, realDt);
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    const player = this.getLocalCar();
    if (!player) return;

    const fx = Math.sin(player.yaw);
    const fz = Math.cos(player.yaw);

    const speedRatio = THREE.MathUtils.clamp(player.speed / BASE_TOP_SPEED, 0, 1.6);
    const nitroBoost = player.activePower === 'nitro' ? 1 : 0;

    // Low realistic chase camera framing rear carbon diffuser, cliffs & track elevation
    const airLift = Math.max(0, player.y - player.groundY);
    const dist = 7.75 + speedRatio * 1.45 + nitroBoost * 1.1;
    const height = player.groundY + 2.95 + speedRatio * 0.35 + airLift * 0.65;

    _camGoal.set(player.x - fx * dist, height, player.z - fz * dist);
    _lookGoal.set(
      player.x + fx * (11 + speedRatio * 4),
      player.groundY + 1.55 + airLift * 0.5,
      player.z + fz * (11 + speedRatio * 4)
    );

    const camLambda = timeScale < 0.5 ? 14 : 10.0;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camGoal.x, camLambda, realDt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camGoal.y, camLambda, realDt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camGoal.z, camLambda, realDt);

    _camCurrentLook.x = THREE.MathUtils.damp(_camCurrentLook.x, _lookGoal.x, 12.5, realDt);
    _camCurrentLook.y = THREE.MathUtils.damp(_camCurrentLook.y, _lookGoal.y, 12.5, realDt);
    _camCurrentLook.z = THREE.MathUtils.damp(_camCurrentLook.z, _lookGoal.z, 12.5, realDt);

    // Apply decaying camera shake
    if (this.cameraShake > 0.005) {
      const mag = this.cameraShake * 0.82;
      this.camera.position.x += (Math.random() - 0.5) * mag;
      this.camera.position.y += (Math.random() - 0.5) * mag * 0.78;
      this.camera.position.z += (Math.random() - 0.5) * mag;
    }

    this.camera.lookAt(_camCurrentLook);

    // Dynamic FOV surge on speed & nitro
    const targetFov = 58 + speedRatio * 13 + nitroBoost * 7;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, realDt);
      this.camera.updateProjectionMatrix();
    }
  }

  private getMinimapMetrics(w: number, h: number) {
    const { minX, maxX, minZ, maxZ } = this.track.bounds;
    const spanX = maxX - minX;
    const spanZ = maxZ - minZ;
    const pad = Math.max(14, Math.round(16 * (w / 186)));
    const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
    const offsetX = (w - spanX * scale) * 0.5;
    const offsetY = (h - spanZ * scale) * 0.5;
    return { minX, maxX, minZ, maxZ, spanX, spanZ, scale, offsetX, offsetY };
  }

  private drawMinimap(): void {
    const canvas = this.minimapCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const mScale = Math.max(1, w / 186);
    ctx.clearRect(0, 0, w, h);

    // Background radar circle/panel
    ctx.fillStyle = 'rgba(10, 15, 28, 0.88)';
    ctx.fillRect(0, 0, w, h);

    // Subtle radar grid
    ctx.strokeStyle =
      this.targetingSlot !== null ? 'rgba(16, 185, 129, 0.18)' : 'rgba(56, 189, 248, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    const { minX, minZ, scale, offsetX, offsetY } = this.getMinimapMetrics(w, h);

    // Note: in top-down view facing +Z or standard North-up (-Z top), keep consistent:
    const toMapX = (wx: number) => offsetX + (wx - minX) * scale;
    const toMapY = (wz: number) => offsetY + (wz - minZ) * scale;

    const pts = this.track.minimapPoints;
    if (pts.length > 2) {
      // Outer border
      ctx.beginPath();
      ctx.moveTo(toMapX(pts[0].x), toMapY(pts[0].z));
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(toMapX(pts[i].x), toMapY(pts[i].z));
      }
      ctx.closePath();
      ctx.strokeStyle =
        this.targetingSlot !== null ? 'rgba(148, 163, 184, 0.65)' : 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 11 * mScale;
      ctx.lineJoin = 'round';
      ctx.stroke();

      // Road core
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 7 * mScale;
      ctx.stroke();

      // Shortcut branch (dashed gold when closed, glowing emerald when broken open)
      const sc = this.track.shortcut;
      if (sc && sc.minimapPoints.length > 1) {
        const scPts = sc.minimapPoints;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(toMapX(scPts[0].x), toMapY(scPts[0].z));
        for (let i = 1; i < scPts.length; i++) {
          ctx.lineTo(toMapX(scPts[i].x), toMapY(scPts[i].z));
        }
        ctx.strokeStyle = this.gateBrokenTimer > 0 ? '#22c55e' : '#f59e0b';
        ctx.lineWidth = 4.5 * mScale;
        ctx.setLineDash(this.gateBrokenTimer > 0 ? [] : [5 * mScale, 4 * mScale]);
        ctx.stroke();
        ctx.restore();

        // Breakable gate diamond icon on shortcut
        if (this.track.breakableGate) {
          const gx = toMapX(this.track.breakableGate.x);
          const gy = toMapY(this.track.breakableGate.z);
          const gs = 4.2 * Math.min(1.5, mScale);
          ctx.save();
          ctx.translate(gx, gy);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = this.gateBrokenTimer > 0 ? '#22c55e' : '#facc15';
          ctx.fillRect(-gs, -gs, gs * 2, gs * 2);
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.4;
          ctx.strokeRect(-gs, -gs, gs * 2, gs * 2);
          ctx.restore();
        }
      }

      // Subtle orange rockfall hazard marker & cyan ramp ticks
      for (let i = 0; i < this.track.ramps.length; i++) {
        const rp = this.track.ramps[i];
        ctx.beginPath();
        ctx.arc(toMapX(rp.x), toMapY(rp.z), 3.0 * Math.min(1.4, mScale), 0, Math.PI * 2);
        ctx.fillStyle = '#38bdf8';
        ctx.fill();
      }
      if (this.track.rockfallZones.length > 0) {
        const rMid = this.track.rockfallZones[Math.floor(this.track.rockfallZones.length / 2)];
        ctx.beginPath();
        ctx.arc(toMapX(rMid.x), toMapY(rMid.z), 3.6 * Math.min(1.4, mScale), 0, Math.PI * 2);
        ctx.fillStyle = '#fb923c';
        ctx.fill();
      }
      if (this.track.geyserZones.length > 0) {
        for (let i = 0; i < this.track.geyserZones.length; i++) {
          const gz = this.track.geyserZones[i];
          ctx.beginPath();
          ctx.arc(toMapX(gz.x), toMapY(gz.z), 2.8 * Math.min(1.4, mScale), 0, Math.PI * 2);
          ctx.fillStyle = '#ef4444';
          ctx.fill();
        }
      }
      if (this.track.golemBoss) {
        const gb = this.track.golemBoss;
        const bx = toMapX(gb.roadX);
        const by = toMapY(gb.roadZ);
        ctx.beginPath();
        ctx.arc(bx, by, 5.2 * Math.min(1.4, mScale), 0, Math.PI * 2);
        ctx.fillStyle = '#dc2626';
        ctx.fill();
        ctx.lineWidth = 1.6 * mScale;
        ctx.strokeStyle = '#fef08a';
        ctx.stroke();
      }

      // Start/finish marker tick
      const s0 = this.track.samples[0];
      const sx = toMapX(s0.x);
      const sy = toMapY(s0.z);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3 * mScale;
      ctx.beginPath();
      ctx.moveTo(sx - s0.nx * 7 * mScale, sy - s0.nz * 7 * mScale);
      ctx.lineTo(sx + s0.nx * 7 * mScale, sy + s0.nz * 7 * mScale);
      ctx.stroke();
    }

    // Active Power Crates
    for (let i = 0; i < this.crates.length; i++) {
      const cr = this.crates[i];
      if (!cr.active) continue;
      const cx = toMapX(cr.x);
      const cy = toMapY(cr.z);
      const hs = 3.2 * Math.min(1.5, mScale);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-hs, -hs, hs * 2, hs * 2);
      ctx.strokeStyle = '#0ea5e9';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-hs, -hs, hs * 2, hs * 2);
      ctx.restore();
    }

    // Global Meteor & Thunder Hazard Zones (Safe Zone vs Enemy Danger)
    for (let i = 0; i < this.hazards.length; i++) {
      const hz = this.hazards[i];
      const hx = toMapX(hz.x);
      const hy = toMapY(hz.z);
      const mapRadius = Math.max(8 * mScale, hz.radius * scale);

      ctx.save();
      if (hz.isPlayerOwned) {
        ctx.fillStyle = 'rgba(16, 185, 129, 0.24)';
        ctx.strokeStyle = '#10b981';
      } else {
        ctx.fillStyle =
          hz.kind === 'meteor' ? 'rgba(239, 68, 68, 0.26)' : 'rgba(250, 204, 21, 0.26)';
        ctx.strokeStyle = hz.kind === 'meteor' ? '#ef4444' : '#facc15';
      }

      ctx.beginPath();
      ctx.arc(hx, hy, mapRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1.8 * Math.min(1.5, mScale);
      ctx.stroke();

      // Countdown progress ring
      if (!hz.detonated) {
        const remainRatio = THREE.MathUtils.clamp(hz.timer / hz.duration, 0, 1);
        ctx.beginPath();
        ctx.arc(
          hx,
          hy,
          mapRadius * 0.72,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * remainRatio
        );
        ctx.strokeStyle = hz.isPlayerOwned ? '#5eead4' : '#ffffff';
        ctx.lineWidth = 1.6 * Math.min(1.5, mScale);
        ctx.stroke();
      }

      if (mScale >= 1.4 || hz.isPlayerOwned) {
        ctx.font = `700 ${Math.round(8 * Math.min(1.3, mScale))}px monospace`;
        ctx.textAlign = 'center';
        ctx.fillStyle = hz.isPlayerOwned ? '#6ee7b7' : '#fecaca';
        ctx.fillText(hz.isPlayerOwned ? 'SEGURA' : hz.kind === 'meteor' ? 'MET' : 'RAYO', hx, hy - mapRadius - 3);
      }
      ctx.restore();
    }

    // Rival Cars (highlight low HP <= 55 with red danger ring!)
    for (let i = 0; i < this.cars.length; i++) {
      if (i === this.localCarIndex) continue;
      const c = this.cars[i];
      if (!c.alive) continue;
      const mx = toMapX(c.x);
      const my = toMapY(c.z);
      const lowHp = c.hp <= 55;
      const dotR = 4.2 * Math.min(1.45, mScale);
      const ringR = 7.3 * Math.min(1.45, mScale);

      if (c.activePower === 'fire') {
        ctx.beginPath();
        ctx.arc(mx, my, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (c.y - c.groundY > 0.5) {
        ctx.beginPath();
        ctx.arc(mx, my, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (lowHp) {
        ctx.beginPath();
        ctx.arc(mx, my, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(mx, my, dotR, 0, Math.PI * 2);
      ctx.fillStyle = lowHp ? '#ef4444' : c.colorCss;
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Active Torpedoes on minimap
    for (let i = 0; i < this.torpedoes.length; i++) {
      const tp = this.torpedoes[i];
      const tx = toMapX(tp.x);
      const ty = toMapY(tp.z);
      ctx.beginPath();
      ctx.arc(tx, ty, 3.0 * Math.min(1.4, mScale), 0, Math.PI * 2);
      ctx.fillStyle = '#fb7185';
      ctx.fill();
    }

    // Player Car Arrow (oriented with yaw)
    const p = this.getLocalCar();
    if (p) {
      const px = toMapX(p.x);
      const py = toMapY(p.z);
      const fx = Math.sin(p.yaw);
      const fz = Math.cos(p.yaw);
      const angle = Math.atan2(fz, fx);
      const aScale = Math.min(1.45, mScale);

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(8 * aScale, 0);
      ctx.lineTo(-5.5 * aScale, -5 * aScale);
      ctx.lineTo(-3 * aScale, 0);
      ctx.lineTo(-5.5 * aScale, 5 * aScale);
      ctx.closePath();
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }
  }

  private getPlayerPosition(): number {
    const player = this.getLocalCar();
    if (!player) return 1;
    let rank = 1;
    for (let i = 0; i < this.cars.length; i++) {
      if (i === this.localCarIndex) continue;
      if (this.mode === 'derby') {
        if (this.cars[i].kills > player.kills || (this.cars[i].kills === player.kills && this.cars[i].score > player.score)) {
          rank++;
        }
      } else {
        if (this.cars[i].totalProgress > player.totalProgress) {
          rank++;
        }
      }
    }
    return rank;
  }

  private emitHudNow(): void {
    const p = this.getLocalCar();
    if (!p) return;
    const countdownStep = this.isOnlineMode
      ? this.onlineCountdownStep
      : this.countdownTimer > 0
        ? Math.ceil(this.countdownTimer)
        : this.goDisplayTimer > 0
          ? 0
          : -1;

    this.callbacks.onHudUpdate({
      hp: Math.round(p.hp),
      maxHp: p.maxHp,
      speedKmh: Math.round(p.speed * 3.6),
      kills: p.kills,
      score: p.score,
      lap: Math.min(p.lap, this.totalLaps),
      totalLaps: this.totalLaps,
      position: this.getPlayerPosition(),
      totalCars: this.cars.length,
      activePower: p.activePower,
      powerTimer: p.powerTimer,
      powerMaxTimer: p.powerMaxTimer,
      slowTimer: p.slowTimer,
      isAirborne: p.y - p.groundY > 0.5,
      inventory: this.playerInventory,
      targetingSlot: this.targetingSlot,
      targetingPower:
        this.targetingSlot !== null
          ? (this.playerInventory[this.targetingSlot] ?? null)
          : null,
      isDrifting: p.isDrifting,
      isRespawning: !p.alive,
      respawnTimer: Math.max(0, p.respawnTimer),
      bannerText: this.bannerText,
      bannerColor: this.bannerColor,
      damageFlash: this.damageFlash,
      raceElapsed: this.raceElapsed,
      mathSolved: this.mathSolved,
      mathAttempts: this.mathAttempts,
      winnerName: this.winnerName,
      countdownStep,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onCanvasPointerDown);
    canvas.removeEventListener('webglcontextlost', this.onWebGlContextLost);
    canvas.removeEventListener('webglcontextrestored', this.onWebGlContextRestored);
    window.removeEventListener('pointermove', this.onCanvasPointerMove);
    window.removeEventListener('pointerup', this.onCanvasPointerUp);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);

    this.clearAllTorpedoes();
    this.clearAllHazards();
    this.showroomStage?.dispose();
    this.track.disposables.forEach((d) => d.dispose());
    this.cars.forEach((c) => c.rig.disposables.forEach((d) => d.dispose()));
    this.crates.forEach((cr) => cr.disposables.forEach((d) => d.dispose()));
    this.particles.dispose();
    this.skidMarks.dispose();
    this.disposables.forEach((d) => d.dispose());

    this.renderer.dispose();
    if (canvas.parentNode === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
