import * as THREE from 'three';
import { generateRandomPowerPack, generateSingleMathCard } from '../src/game/mathGen.ts';
import type {
  LobbyMember,
  NetCarDef,
  NetCarSnapshot,
  NetEventItem,
  NetHazardSnapshot,
  NetRaceSnapshot,
  NetTorpedoSnapshot,
} from '../src/game/netTypes.ts';
import {
  createGolemBossState,
  createTrackMath,
  getGeyserState,
  getGolemViewSnapshot,
  getRockfallPose,
  stepGolemBossState,
  type GolemBossState,
  type TrackMathData,
} from '../src/game/trackMath.ts';
import type { GameMode, MathCard, PowerType, TrackId } from '../src/game/types.ts';

const CAR_RADIUS = 1.9;
const BASE_TOP_SPEED = 62;

const BOT_CONFIGS = [
  { name: 'Viper', colorHex: 0x15803d, colorCss: '#22c55e', skill: 0.96 },
  { name: 'Apex', colorHex: 0x1d4ed8, colorCss: '#3b82f6', skill: 0.93 },
  { name: 'Titan', colorHex: 0x334155, colorCss: '#64748b', skill: 0.90 },
  { name: 'Bolt', colorHex: 0xb91c1c, colorCss: '#ef4444', skill: 0.94 },
  { name: 'Nova', colorHex: 0x94a3b8, colorCss: '#cbd5e1', skill: 0.88 },
  { name: 'Spark', colorHex: 0x0284c7, colorCss: '#38bdf8', skill: 0.91 },
];

interface SimCar {
  id: number;
  memberId: string | null;
  name: string;
  isBot: boolean;
  colorHex: number;
  colorCss: string;
  x: number;
  groundY: number;
  y: number;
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
  steerInput: number;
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
}

interface SimCrate {
  id: number;
  x: number;
  z: number;
  active: boolean;
  respawnTimer: number;
}

interface SimTorpedo {
  id: number;
  ownerId: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  life: number;
  sampleIndex: number;
}

interface SimHazard {
  id: number;
  kind: 'meteor' | 'thunder';
  ownerId: number;
  x: number;
  z: number;
  radius: number;
  timer: number;
  duration: number;
  detonated: boolean;
  aftermathTimer: number;
  aftermathDuration: number;
}

interface HumanRuntime {
  memberId: string;
  carId: number;
  throttle: number;
  steer: number;
  handbrake: boolean;
  inventory: PowerType[];
  activeMath: {
    card: MathCard;
    timeRemaining: number;
    maxTime: number;
  } | null;
  mathSolved: number;
  mathAttempts: number;
}

export interface RaceSimCallbacks {
  onSnapshot: (snapshot: NetRaceSnapshot, humans: Map<string, { inventory: PowerType[]; mathSolved: number; mathAttempts: number }>) => void;
  onMathPrompt: (memberId: string, card: Omit<MathCard, 'answer'>, timeRemaining: number, maxTime: number) => void;
  onMathResult: (
    memberId: string,
    payload: {
      ok: boolean;
      message: string;
      grantedPowers?: PowerType[];
      inventory: PowerType[];
      mathSolved: number;
      mathAttempts: number;
    }
  ) => void;
  onInventorySync: (memberId: string, inventory: PowerType[]) => void;
  onGameOver: (winnerName: string, winnerCarId: number | null) => void;
}

// Module-level shared track math cache per TrackId
const trackMathCache = new Map<TrackId, TrackMathData>();
function getTrackMath(trackId: TrackId): TrackMathData {
  let cached = trackMathCache.get(trackId);
  if (!cached) {
    cached = createTrackMath(trackId);
    trackMathCache.set(trackId, cached);
  }
  return cached;
}

export class ServerRaceSim {
  private trackId: TrackId;
  private track: TrackMathData;
  private mode: GameMode;
  private totalLaps: number;
  private callbacks: RaceSimCallbacks;
  private gateBrokenTimer = 0;
  private golemState: GolemBossState | null = null;

  private cars: SimCar[] = [];
  private carDefs: NetCarDef[] = [];
  private humans = new Map<string, HumanRuntime>();
  private crates: SimCrate[] = [];
  private torpedoes: SimTorpedo[] = [];
  private hazards: SimHazard[] = [];
  private pendingEvents: NetEventItem[] = [];

  private nextTorpedoId = 1;
  private nextHazardId = 1;
  private tickCount = 0;
  private raceElapsed = 0;
  private countdownTimer = 3.0;
  private goDisplayTimer = 0;
  private lastCountdownStep = 3;
  private finished = false;
  private winnerName: string | null = null;
  private winnerCarId: number | null = null;

  private simInterval: ReturnType<typeof setInterval> | null = null;
  private broadcastAccum = 0;

  constructor(
    members: LobbyMember[],
    mode: GameMode,
    trackId: TrackId,
    fillWithBots: boolean,
    callbacks: RaceSimCallbacks
  ) {
    this.trackId = trackId;
    this.track = getTrackMath(trackId);
    this.mode = mode;
    this.totalLaps = mode === 'race' ? 3 : 99;
    this.callbacks = callbacks;
    this.golemState = this.track.golemBoss ? createGolemBossState(this.track.golemBoss) : null;

    this.initEntities(members, fillWithBots);
  }

  private initEntities(members: LobbyMember[], fillWithBots: boolean): void {
    const carsToCreate: Array<{
      memberId: string | null;
      name: string;
      isBot: boolean;
      colorHex: number;
      colorCss: string;
      aiSkill: number;
    }> = [];

    for (const m of members) {
      carsToCreate.push({
        memberId: m.id,
        name: m.name,
        isBot: false,
        colorHex: m.colorHex,
        colorCss: m.colorCss,
        aiSkill: 1.0,
      });
    }

    if (fillWithBots) {
      const usedNames = new Set(members.map((m) => m.name.toLowerCase()));
      let botCursor = 0;
      while (carsToCreate.length < 6 && botCursor < BOT_CONFIGS.length) {
        const cfg = BOT_CONFIGS[botCursor++];
        const name = usedNames.has(cfg.name.toLowerCase()) ? `${cfg.name} AI` : cfg.name;
        carsToCreate.push({
          memberId: null,
          name,
          isBot: true,
          colorHex: cfg.colorHex,
          colorCss: cfg.colorCss,
          aiSkill: cfg.skill,
        });
      }
    }

    this.cars = carsToCreate.map((def, idx) => {
      const row = Math.floor(idx / 2);
      const col = idx % 2 === 0 ? -4.2 : 4.2;
      const startT = 0.985 - row * 0.015;
      const pt = this.track.getPointAtT(startT, col);
      const proj = this.track.projectPoint(pt.x, pt.z);

      if (def.memberId) {
        this.humans.set(def.memberId, {
          memberId: def.memberId,
          carId: idx,
          throttle: 0,
          steer: 0,
          handbrake: false,
          inventory: [],
          activeMath: null,
          mathSolved: 0,
          mathAttempts: 0,
        });
      }

      return {
        id: idx,
        memberId: def.memberId,
        name: def.name,
        isBot: def.isBot,
        colorHex: def.colorHex,
        colorCss: def.colorCss,
        x: pt.x,
        groundY: proj.groundY,
        y: proj.groundY,
        z: pt.z,
        vx: 0,
        vz: 0,
        yaw: pt.yaw,
        speed: 0,
        hp: 160,
        maxHp: 160,
        alive: true,
        respawnTimer: 0,
        invulnTimer: 0,
        hitFlash: 0,
        steerInput: 0,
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
        fireTickAccum: 0,
        fireHitCooldowns: new Map<number, number>(),
        trackT: proj.t,
        prevTrackT: proj.t,
        sampleIndex: proj.sampleIndex,
        onShortcut: false,
        lap: 1,
        totalProgress: proj.t > 0.5 ? proj.t - 1 : proj.t,
        kills: 0,
        score: 0,
        lastAttackerId: null,
        lastAttackerTimer: 0,
        aiLaneOffset: ((idx % 3) - 1) * 4.2,
        aiLaneTimer: 1 + Math.random() * 2,
        aiSkill: def.aiSkill,
        aiInventory: [],
        aiPowerCooldown: 0.5,
      };
    });

    this.carDefs = this.cars.map((c) => ({
      id: c.id,
      memberId: c.memberId,
      name: c.name,
      isBot: c.isBot,
      colorHex: c.colorHex,
      colorCss: c.colorCss,
    }));

    this.crates = this.track.crateSpawns.map((s) => ({
      id: s.id,
      x: s.x,
      z: s.z,
      active: true,
      respawnTimer: 0,
    }));
  }

  public getCarDefs(): NetCarDef[] {
    return this.carDefs;
  }

  public getCarIdForMember(memberId: string): number {
    return this.humans.get(memberId)?.carId ?? 0;
  }

  public getHumanState(memberId: string): { inventory: PowerType[]; mathSolved: number; mathAttempts: number } {
    const h = this.humans.get(memberId);
    return h
      ? { inventory: [...h.inventory], mathSolved: h.mathSolved, mathAttempts: h.mathAttempts }
      : { inventory: [], mathSolved: 0, mathAttempts: 0 };
  }

  public start(): void {
    if (this.simInterval) return;
    const fixedDt = 1 / 30;
    this.simInterval = setInterval(() => {
      this.step(fixedDt);
    }, 33);
  }

  public stop(): void {
    if (this.simInterval) {
      clearInterval(this.simInterval);
      this.simInterval = null;
    }
  }

  public setMemberDisconnected(memberId: string, disconnected: boolean): void {
    const h = this.humans.get(memberId);
    if (!h) return;
    const car = this.cars[h.carId];
    if (car) {
      car.isBot = disconnected;
      if (disconnected) {
        h.throttle = 0;
        h.steer = 0;
        h.handbrake = false;
      }
    }
  }

  public handleDriverInput(memberId: string, throttle: number, steer: number, handbrake: boolean): void {
    const h = this.humans.get(memberId);
    if (!h) return;
    h.throttle = THREE.MathUtils.clamp(Number.isFinite(throttle) ? throttle : 0, -1, 1);
    h.steer = THREE.MathUtils.clamp(Number.isFinite(steer) ? steer : 0, -1, 1);
    h.handbrake = Boolean(handbrake);
  }

  public handleMathAnswer(memberId: string, choiceIndex: number): void {
    if (this.finished) return;
    const h = this.humans.get(memberId);
    if (!h || !h.activeMath) return;

    const card = h.activeMath.card;
    if (!Number.isInteger(choiceIndex) || choiceIndex < 0 || choiceIndex >= card.choices.length) return;

    const chosen = card.choices[choiceIndex];
    h.mathAttempts += 1;
    const car = this.cars[h.carId];

    if (chosen === card.answer) {
      h.mathSolved += 1;
      const openSlots = 3 - h.inventory.length;
      if (openSlots > 0) {
        const rolled = generateRandomPowerPack(3, h.inventory);
        const granted = rolled.slice(0, openSlots);
        const overflow = 3 - granted.length;
        if (overflow > 0 && car) {
          car.score += overflow * 75;
        }
        h.inventory = [...h.inventory, ...granted];
        h.activeMath = null;
        this.callbacks.onMathResult(memberId, {
          ok: true,
          message:
            granted.length === 3
              ? '¡GANASTE 3 PODERES! [Q · E · R]'
              : `¡+${granted.length} PODERES! (+${overflow * 75} pts extra)`,
          grantedPowers: granted,
          inventory: [...h.inventory],
          mathSolved: h.mathSolved,
          mathAttempts: h.mathAttempts,
        });
      } else {
        if (car) car.score += 200;
        h.activeMath = null;
        this.callbacks.onMathResult(memberId, {
          ok: true,
          message: '¡CORRECTO! Ranuras llenas (+200 pts)',
          inventory: [...h.inventory],
          mathSolved: h.mathSolved,
          mathAttempts: h.mathAttempts,
        });
      }
    } else {
      h.activeMath = null;
      this.callbacks.onMathResult(memberId, {
        ok: false,
        message: `¡Perdiste la caja! Era ${card.answer}`,
        inventory: [...h.inventory],
        mathSolved: h.mathSolved,
        mathAttempts: h.mathAttempts,
      });
    }
  }

  public handleActivateSlot(memberId: string, slotIndex: number): void {
    if (this.finished || this.countdownTimer > 0) return;
    const h = this.humans.get(memberId);
    if (!h) return;
    const car = this.cars[h.carId];
    if (!car || !car.alive) return;
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= h.inventory.length) return;

    const power = h.inventory[slotIndex];
    if (power === 'meteor' || power === 'thunder') {
      // Targeted powers require world coordinates via cast_targeted
      return;
    }

    h.inventory.splice(slotIndex, 1);
    this.activatePowerOnCar(power, car);
    this.callbacks.onInventorySync(memberId, [...h.inventory]);
  }

  public handleCastTargeted(memberId: string, slotIndex: number, rawX: number, rawZ: number): void {
    if (this.finished || this.countdownTimer > 0) return;
    if (!Number.isFinite(rawX) || !Number.isFinite(rawZ)) return;
    const h = this.humans.get(memberId);
    if (!h) return;
    const car = this.cars[h.carId];
    if (!car || !car.alive) return;
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= h.inventory.length) return;

    const power = h.inventory[slotIndex];
    if (power !== 'meteor' && power !== 'thunder') return;

    // Snap onto drivable main track or shortcut ribbon on server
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

    h.inventory.splice(slotIndex, 1);
    this.spawnHazard(power, car, targetX, targetZ);
    this.callbacks.onInventorySync(memberId, [...h.inventory]);
  }

  private step(dt: number): void {
    if (this.finished) return;
    this.tickCount += 1;

    // Tick active math timers
    for (const h of this.humans.values()) {
      if (h.activeMath) {
        h.activeMath.timeRemaining -= dt;
        if (h.activeMath.timeRemaining <= 0) {
          h.mathAttempts += 1;
          h.activeMath = null;
          this.callbacks.onMathResult(h.memberId, {
            ok: false,
            message: '¡Tiempo agotado! Caja perdida',
            inventory: [...h.inventory],
            mathSolved: h.mathSolved,
            mathAttempts: h.mathAttempts,
          });
        }
      }
    }

    // Countdown 3..2..1..GO!
    if (this.countdownTimer > 0) {
      this.countdownTimer = Math.max(0, this.countdownTimer - dt);
      if (this.countdownTimer > 0) {
        const step = Math.ceil(this.countdownTimer);
        if (step !== this.lastCountdownStep) {
          this.lastCountdownStep = step;
        }
      } else {
        this.lastCountdownStep = 0;
        this.goDisplayTimer = 1.15;
        this.pendingEvents.push({
          kind: 'banner',
          targetCarId: null,
          text: this.mode === 'race' ? '¡A CORRER! 3 VUELTAS' : 'MODO DERBY KO — ¡DESTRUYE RIVALES!',
          color: '#4ade80',
          duration: 1.8,
        });
      }
      this.broadcastTick(dt);
      return;
    }

    if (this.goDisplayTimer > 0) {
      this.goDisplayTimer = Math.max(0, this.goDisplayTimer - dt);
      if (this.goDisplayTimer === 0) {
        this.lastCountdownStep = -1;
      }
    }

    this.raceElapsed += dt;
    if (this.gateBrokenTimer > 0) {
      this.gateBrokenTimer = Math.max(0, this.gateBrokenTimer - dt);
    }

    for (let i = 0; i < this.cars.length; i++) {
      this.updateCar(this.cars[i], dt);
    }

    this.resolveCarCollisions();
    this.updateFireAuras(dt);
    this.updateTorpedoes(dt);
    this.updateHazards(dt);
    this.updateGolemBoss(dt);
    this.updateCrates(dt);

    this.broadcastTick(dt);
  }

  private broadcastTick(dt: number, force = false): void {
    this.broadcastAccum += dt;
    if (!force && this.broadcastAccum < 0.05 && !this.finished) return;
    this.broadcastAccum = 0;

    const humanStates = new Map<string, { inventory: PowerType[]; mathSolved: number; mathAttempts: number }>();
    for (const [id, h] of this.humans.entries()) {
      humanStates.set(id, {
        inventory: [...h.inventory],
        mathSolved: h.mathSolved,
        mathAttempts: h.mathAttempts,
      });
    }

    const snapshot = this.buildSnapshot();
    this.pendingEvents = [];
    this.callbacks.onSnapshot(snapshot, humanStates);
  }

  public buildSnapshot(): NetRaceSnapshot {
    const countdownStep =
      this.countdownTimer > 0
        ? Math.ceil(this.countdownTimer)
        : this.goDisplayTimer > 0
          ? 0
          : -1;

    const cars: NetCarSnapshot[] = this.cars.map((c) => ({
      id: c.id,
      x: Math.round(c.x * 100) / 100,
      y: Math.round(c.y * 100) / 100,
      z: Math.round(c.z * 100) / 100,
      vx: Math.round(c.vx * 100) / 100,
      vz: Math.round(c.vz * 100) / 100,
      yaw: Math.round(c.yaw * 1000) / 1000,
      speed: Math.round(c.speed * 10) / 10,
      hp: Math.round(c.hp),
      maxHp: c.maxHp,
      alive: c.alive,
      respawnTimer: Math.round(c.respawnTimer * 10) / 10,
      invulnTimer: Math.round(c.invulnTimer * 100) / 100,
      hitFlash: Math.round(c.hitFlash * 100) / 100,
      steerInput: Math.round(c.steerInput * 100) / 100,
      isDrifting: c.isDrifting,
      driftCharge: Math.round(c.driftCharge * 100) / 100,
      activePower: c.activePower,
      powerTimer: Math.round(c.powerTimer * 100) / 100,
      powerMaxTimer: c.powerMaxTimer,
      slowTimer: Math.round(c.slowTimer * 100) / 100,
      lap: c.lap,
      totalProgress: Math.round(c.totalProgress * 10000) / 10000,
      kills: c.kills,
      score: c.score,
    }));

    const activeCratesMask: number[] = [];
    for (let i = 0; i < this.crates.length; i++) {
      if (this.crates[i].active) activeCratesMask.push(this.crates[i].id);
    }

    const torpedoes: NetTorpedoSnapshot[] = this.torpedoes.map((tp) => ({
      id: tp.id,
      ownerId: tp.ownerId,
      x: Math.round(tp.x * 100) / 100,
      z: Math.round(tp.z * 100) / 100,
      vx: Math.round(tp.vx * 100) / 100,
      vz: Math.round(tp.vz * 100) / 100,
      yaw: Math.round(tp.yaw * 1000) / 1000,
    }));

    const hazards: NetHazardSnapshot[] = this.hazards.map((hz) => ({
      id: hz.id,
      kind: hz.kind,
      ownerId: hz.ownerId,
      x: Math.round(hz.x * 100) / 100,
      z: Math.round(hz.z * 100) / 100,
      radius: hz.radius,
      timer: Math.round(hz.timer * 100) / 100,
      duration: hz.duration,
      detonated: hz.detonated,
      aftermathTimer: Math.round(hz.aftermathTimer * 100) / 100,
      aftermathDuration: hz.aftermathDuration,
    }));

    return {
      tick: this.tickCount,
      raceElapsed: Math.round(this.raceElapsed * 10) / 10,
      countdownStep,
      totalLaps: this.totalLaps,
      mode: this.mode,
      trackId: this.trackId,
      gateBrokenTimer: Math.round(this.gateBrokenTimer * 10) / 10,
      golem: this.golemState
        ? (() => {
            const v = getGolemViewSnapshot(this.golemState);
            return {
              phase: v.phase,
              phaseProgress: Math.round(v.phaseProgress * 1000) / 1000,
              strikeX: Math.round(v.strikeX * 100) / 100,
              strikeY: Math.round(v.strikeY * 100) / 100,
              strikeZ: Math.round(v.strikeZ * 100) / 100,
              aimYaw: Math.round(v.aimYaw * 1000) / 1000,
            };
          })()
        : null,
      cars,
      activeCratesMask,
      torpedoes,
      hazards,
      events: this.pendingEvents,
      winnerName: this.winnerName,
      winnerCarId: this.winnerCarId,
    };
  }

  private activatePowerOnCar(power: PowerType, car: SimCar): void {
    const fx = Math.sin(car.yaw);
    const fz = Math.cos(car.yaw);

    if (power === 'repair') {
      car.hp = Math.min(car.maxHp, car.hp + 60);
      car.score += 100;
      if (!car.isBot) {
        this.pendingEvents.push({
          kind: 'banner',
          targetCarId: car.id,
          text: '¡REPARACIÓN +60 HP!',
          color: '#22c55e',
          duration: 1.6,
        });
      }
    } else if (power === 'nitro') {
      car.activePower = 'nitro';
      car.powerMaxTimer = 5.0;
      car.powerTimer = 5.0;
      car.score += 100;
      car.vx += fx * 22;
      car.vz += fz * 22;
      if (!car.isBot) {
        this.pendingEvents.push({
          kind: 'banner',
          targetCarId: car.id,
          text: '¡NITRO TURBO ACTIVADO!',
          color: '#38bdf8',
          duration: 1.8,
        });
      }
    } else if (power === 'shield') {
      car.activePower = 'shield';
      car.powerMaxTimer = 6.0;
      car.powerTimer = 6.0;
      car.score += 100;
      if (!car.isBot) {
        this.pendingEvents.push({
          kind: 'banner',
          targetCarId: car.id,
          text: '¡EMBESTIDA TITAN + ESCUDO!',
          color: '#f59e0b',
          duration: 1.8,
        });
      }
    } else if (power === 'fire') {
      car.activePower = 'fire';
      car.powerMaxTimer = 6.0;
      car.powerTimer = 6.0;
      car.fireTickAccum = 0;
      car.fireHitCooldowns.clear();
      car.score += 100;
      if (!car.isBot) {
        this.pendingEvents.push({
          kind: 'banner',
          targetCarId: car.id,
          text: '¡PRENDER FUEGO ACTIVADO!',
          color: '#f97316',
          duration: 1.8,
        });
      }
    } else if (power === 'torpedo') {
      car.score += 75;
      this.spawnTorpedo(car);
      if (!car.isBot) {
        this.pendingEvents.push({
          kind: 'banner',
          targetCarId: car.id,
          text: '¡TORPEDO LANZADO!',
          color: '#fb7185',
          duration: 1.4,
        });
      }
    } else if (power === 'blink') {
      car.jumpDuration = 0.84;
      car.jumpTimer = 0.84;
      car.jumpHeight = 5.6;
      car.score += 90;
      const vFwd = car.vx * fx + car.vz * fz;
      const targetFwd = Math.max(vFwd + 18, 66);
      car.vx += fx * (targetFwd - vFwd);
      car.vz += fz * (targetFwd - vFwd);
      if (!car.isBot) {
        this.pendingEvents.push({
          kind: 'banner',
          targetCarId: car.id,
          text: '¡SALTO BLINK!',
          color: '#c084fc',
          duration: 1.3,
        });
      }
    }

    this.pendingEvents.push({
      kind: 'power_activate',
      carId: car.id,
      power,
      x: car.x,
      y: car.y,
      z: car.z,
    });
  }

  private spawnTorpedo(shooter: SimCar): void {
    const fx = Math.sin(shooter.yaw);
    const fz = Math.cos(shooter.yaw);
    const startX = shooter.x + fx * 3.2;
    const startZ = shooter.z + fz * 3.2;
    const speed = 138;
    this.torpedoes.push({
      id: this.nextTorpedoId++,
      ownerId: shooter.id,
      x: startX,
      z: startZ,
      vx: fx * speed,
      vz: fz * speed,
      yaw: shooter.yaw,
      life: 2.8,
      sampleIndex: shooter.sampleIndex,
    });
  }

  private spawnHazard(kind: 'meteor' | 'thunder', caster: SimCar, x: number, z: number): void {
    const radius = kind === 'meteor' ? 15.5 : 13.0;
    const duration = kind === 'meteor' ? 2.0 : 1.5;
    const aftermathDuration = kind === 'meteor' ? 0.45 : 0.42;

    this.hazards.push({
      id: this.nextHazardId++,
      kind,
      ownerId: caster.id,
      x,
      z,
      radius,
      timer: duration,
      duration,
      detonated: false,
      aftermathTimer: aftermathDuration,
      aftermathDuration,
    });

    caster.score += 75;
    this.pendingEvents.push({
      kind: 'hazard_spawn',
      hazardKind: kind,
      ownerId: caster.id,
      x,
      z,
    });

    if (!caster.isBot) {
      this.pendingEvents.push({
        kind: 'banner',
        targetCarId: caster.id,
        text: kind === 'meteor' ? '¡METEORO EN CAMINO! Impacto en 2.0s' : '¡TRUENO MARCADO! Rayo en 1.5s',
        color: kind === 'meteor' ? '#fb923c' : '#facc15',
        duration: kind === 'meteor' ? 1.7 : 1.5,
      });
    }
  }

  private updateCar(car: SimCar, dt: number): void {
    if (!car.alive) {
      car.respawnTimer -= dt;
      if (car.respawnTimer <= 0) {
        const pt = this.track.getPointAtT(car.trackT, 0);
        car.x = pt.x;
        car.groundY = pt.y;
        car.y = pt.y;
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

    let throttle = 0;
    let steerInput = 0;
    let handbrake = false;

    const human = car.memberId && !car.isBot ? this.humans.get(car.memberId) : undefined;
    if (human) {
      throttle = human.throttle;
      steerInput = human.steer;
      handbrake = human.handbrake;
    } else {
      car.aiLaneTimer -= dt;
      if (car.aiLaneTimer <= 0) {
        car.aiLaneTimer = 1.8 + Math.random() * 2.6;
        car.aiLaneOffset = (Math.random() - 0.5) * (this.track.halfWidth * 1.15);
      }

      const scLook = this.track.shortcut;
      let aimX = car.x;
      let aimZ = car.z;
      if (car.onShortcut && scLook) {
        const scCur = scLook.projectPoint(car.x, car.z);
        const lookS = Math.min(1, scCur.t + 62 / scLook.totalLength);
        const targetPt = scLook.getPointAtS(
          lookS,
          THREE.MathUtils.clamp(car.aiLaneOffset * 0.55, -5.5, 5.5)
        );
        aimX = targetPt.x;
        aimZ = targetPt.z;
      } else {
        const lookT = (car.trackT + 62 / this.track.totalLength) % 1;
        const targetPt = this.track.getPointAtT(lookT, car.aiLaneOffset);
        aimX = targetPt.x;
        aimZ = targetPt.z;
      }

      for (let cIdx = 0; cIdx < this.crates.length; cIdx++) {
        const cr = this.crates[cIdx];
        if (!cr.active) continue;
        const dx = cr.x - car.x;
        const dz = cr.z - car.z;
        if (dx * dx + dz * dz < 34 * 34) {
          const fx = Math.sin(car.yaw);
          const fz = Math.cos(car.yaw);
          if (dx * fx + dz * fz > 4) {
            aimX = cr.x;
            aimZ = cr.z;
            break;
          }
        }
      }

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
          if ((tp.x - car.x) ** 2 + (tp.z - car.z) ** 2 < 26 * 26) {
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
          if (fwdDot > 5 && fwdDot < 82 && sideDot < 5.5) targetInFront = true;
          if (fwdDot > 2.5 && fwdDot < 13 && sideDot < 4.0) carBlockingClose = true;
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
          if ((meteorIdx !== -1 || thunderIdx !== -1) && this.countdownTimer <= 0) {
            const globalKind: 'meteor' | 'thunder' = meteorIdx !== -1 ? 'meteor' : 'thunder';
            const removeIdx = meteorIdx !== -1 ? meteorIdx : thunderIdx;
            let bestTarget: SimCar | null = null;
            let bestProgress = -999;
            for (let k = 0; k < this.cars.length; k++) {
              const cand = this.cars[k];
              if (cand.id === car.id || !cand.alive) continue;
              const scoreBias = !cand.isBot ? 0.15 : 0;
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

    car.steerInput = steerInput;

    const nitroActive = car.activePower === 'nitro';
    const slowMult = car.slowTimer > 0 ? 0.7 : 1.0;
    const maxFwdSpeed = BASE_TOP_SPEED * (nitroActive ? 1.62 : 1.0) * slowMult;
    const accel = (nitroActive ? 68 : 42) * slowMult;

    const fx = Math.sin(car.yaw);
    const fz = Math.cos(car.yaw);
    const rx = Math.cos(car.yaw);
    const rz = -Math.sin(car.yaw);

    let vFwd = car.vx * fx + car.vz * fz;
    let vRight = car.vx * rx + car.vz * rz;

    if (throttle > 0) {
      vFwd += throttle * accel * dt;
    } else if (throttle < 0) {
      if (vFwd > 2) {
        vFwd += throttle * 58 * dt;
      } else {
        vFwd += throttle * 26 * dt;
      }
    } else {
      vFwd *= Math.exp(-1.4 * dt);
    }

    if (nitroActive && vFwd < maxFwdSpeed * 0.7) {
      vFwd += 36 * dt;
    }
    vFwd = THREE.MathUtils.clamp(vFwd, -20, maxFwdSpeed);

    const wasDrifting = car.isDrifting;
    car.isDrifting = handbrake && Math.abs(vFwd) > 14 && Math.abs(steerInput) > 0.15;

    if (car.isDrifting) {
      car.driftCharge = Math.min(1.4, car.driftCharge + dt);
    } else {
      if (wasDrifting && car.driftCharge >= 0.45) {
        vFwd = Math.min(maxFwdSpeed * 1.2, vFwd + 11);
      }
      car.driftCharge = 0;
    }

    const speedTurnFactor = THREE.MathUtils.clamp(Math.abs(vFwd) / 14, 0.25, 1.0);
    const reverseSign = vFwd >= -0.5 ? 1 : -1;
    const turnRate = car.isDrifting ? 2.85 : 2.15;
    car.yaw += steerInput * turnRate * speedTurnFactor * reverseSign * dt;

    const lateralGrip = car.isDrifting ? 2.3 : 9.2;
    vRight *= Math.exp(-lateralGrip * dt);

    const nfx = Math.sin(car.yaw);
    const nfz = Math.cos(car.yaw);
    const nrx = Math.cos(car.yaw);
    const nrz = -Math.sin(car.yaw);

    car.vx = nfx * vFwd + nrx * vRight;
    car.vz = nfz * vFwd + nrz * vRight;
    car.speed = Math.hypot(car.vx, car.vz);

    car.x += car.vx * dt;
    car.z += car.vz * dt;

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

    car.trackT =
      car.onShortcut && sc
        ? THREE.MathUtils.lerp(sc.entryT, sc.exitT, shortcutS)
        : mainProj.t;
    car.groundY = activeProj.groundY;

    if (car.jumpTimer > 0) {
      car.jumpTimer = Math.max(0, car.jumpTimer - dt);
      const u = 1 - car.jumpTimer / car.jumpDuration;
      car.y = car.groundY + 4 * car.jumpHeight * u * (1 - u);
      if (car.jumpTimer === 0) {
        car.y = car.groundY;
        car.jumpHeight = 5.6;
      }
    } else {
      car.y = car.groundY;
    }

    const deltaT = car.trackT - car.prevTrackT;
    if (deltaT < -0.6) {
      car.lap += 1;
      if (!car.isBot) car.score += 150;
      if (this.mode === 'race' && car.lap > this.totalLaps) {
        this.finishRace(car.name, car.id);
      } else if (this.mode === 'race' && !car.isBot) {
        this.pendingEvents.push({
          kind: 'lap',
          carId: car.id,
          lap: car.lap,
          totalLaps: this.totalLaps,
        });
      }
    } else if (deltaT > 0.6) {
      car.lap = Math.max(1, car.lap - 1);
    }
    car.totalProgress = car.lap - 1 + car.trackT;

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
        if (impactSpd > 22 && car.invulnTimer <= 0 && car.activePower !== 'shield') {
          this.applyDamage(car, Math.round((impactSpd - 20) * 0.35), null);
        }
      }
    }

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
            this.pendingEvents.push({
              kind: 'crash',
              x: car.x,
              z: car.z,
              intensity: Math.min(0.85, hitSpd / 32),
              carA: car.id,
              carB: -1,
            });
            if (hitSpd > 18 && car.invulnTimer <= 0 && car.activePower !== 'shield') {
              this.applyDamage(car, Math.round((hitSpd - 16) * 0.45), null);
            }
          }
        }
      }
    }

    this.updateTrackInteractions(car, car.trackT, shortcutS, activeProj.lateralOffset, nfx, nfz, dt);
  }

  private updateTrackInteractions(
    car: SimCar,
    trackT: number,
    shortcutS: number,
    lateralOffset: number,
    fx: number,
    fz: number,
    dt: number
  ): void {
    const airClearance = car.y - car.groundY;
    const sc = this.track.shortcut;

    // 1. Boost Pads (>>>) on main track and inside shortcut
    if (car.boostPadCooldown <= 0 && airClearance < 1.5) {
      if (car.onShortcut && sc) {
        const pad = sc.boostPad;
        if (Math.abs(shortcutS - pad.t) < 8.5 / sc.totalLength && Math.abs(lateralOffset) < 4.4) {
          car.boostPadCooldown = 1.1;
          car.vx += fx * 18;
          car.vz += fz * 18;
          this.pendingEvents.push({
            kind: 'boost_pad',
            carId: car.id,
            x: car.x,
            y: car.y,
            z: car.z,
          });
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
            this.pendingEvents.push({
              kind: 'boost_pad',
              carId: car.id,
              x: car.x,
              y: car.y,
              z: car.z,
            });
            break;
          }
        }
      }
    }

    // 2. Rampa Aérea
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
          if (!car.isBot) car.score += 60;
          this.pendingEvents.push({
            kind: 'ramp_launch',
            carId: car.id,
            x: car.x,
            y: car.y,
            z: car.z,
          });
          break;
        }
      }
    }

    // 3. Zona de Agua
    if (!car.onShortcut && airClearance < 0.9 && this.track.waterZones.length > 0) {
      const inWater = this.track.waterZones.some((wz) => trackT >= wz.tStart && trackT <= wz.tEnd);
      if (inWater) {
        const waterDrag = Math.exp(-0.55 * dt);
        car.vx *= waterDrag;
        car.vz *= waterDrag;
      }
    }

    // 3B. Zonas de Derrumbe / Lodo (Nitro ignores mud drag!)
    if (!car.onShortcut && airClearance < 0.9 && this.track.mudZones.length > 0) {
      const inMud = this.track.mudZones.some((mz) => trackT >= mz.tStart && trackT <= mz.tEnd);
      if (inMud && car.activePower !== 'nitro') {
        const mudDrag = Math.exp(-0.42 * dt);
        car.vx *= mudDrag;
        car.vz *= mudDrag;
      }
    }

    // 4. Caída de Rocas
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
          this.pendingEvents.push({
            kind: 'rock_hit',
            carId: car.id,
            x: pose.x,
            y: pose.y,
            z: pose.z,
            dmg: 14,
          });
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
          this.pendingEvents.push({
            kind: 'geyser_hit',
            carId: car.id,
            x: gz.x,
            y: gz.y,
            z: gz.z,
            dmg: 16,
          });
          break;
        }
      }
    }

    // 5. Atajo / Puertas Rompibles (Solo se abren con habilidades o saltando)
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
          if (!car.isBot) car.score += 150;
          this.pendingEvents.push({
            kind: 'gate_smash',
            carId: car.id,
            x: gate.x,
            y: gate.y,
            z: gate.z,
          });
        } else {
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
          if (!car.isBot) {
            this.pendingEvents.push({
              kind: 'banner',
              targetCarId: car.id,
              text: '¡ATAJO CERRADO! Rómpelo con Nitro, Escudo, Fuego, Blink, Torpedo o Meteoro',
              color: '#f59e0b',
              duration: 2.3,
            });
          }
        }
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
        if (Math.abs(a.y - b.y) > 1.8) continue;

        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dSq = dx * dx + dz * dz;
        if (dSq >= minDistSq || dSq < 0.0001) continue;

        const dist = Math.sqrt(dSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = minDist - dist;

        a.x -= nx * overlap * 0.5;
        a.z -= nz * overlap * 0.5;
        b.x += nx * overlap * 0.5;
        b.z += nz * overlap * 0.5;

        const relVx = a.vx - b.vx;
        const relVz = a.vz - b.vz;
        const relVn = relVx * nx + relVz * nz;
        if (relVn <= 0) continue;

        const impulse = relVn * 0.88;
        a.vx -= impulse * nx;
        a.vz -= impulse * nz;
        b.vx += impulse * nx;
        b.vz += impulse * nz;

        if (relVn > 7.0) {
          const afx = Math.sin(a.yaw);
          const afz = Math.cos(a.yaw);
          const bfx = Math.sin(b.yaw);
          const bfz = Math.cos(b.yaw);

          const alignA = Math.max(0, afx * nx + afz * nz);
          const alignB = Math.max(0, bfx * -nx + bfz * -nz);

          const baseDmg = (relVn - 5.5) * 0.92;
          const multA = a.activePower === 'shield' ? 2.2 : a.activePower === 'fire' ? 1.85 : 1.0;
          const multB = b.activePower === 'shield' ? 2.2 : b.activePower === 'fire' ? 1.85 : 1.0;

          const dmgToB = Math.round(baseDmg * (0.55 + alignA * 1.05) * multA);
          const dmgToA = Math.round(baseDmg * (0.55 + alignB * 1.05) * multB);

          if (b.invulnTimer <= 0 && b.activePower !== 'shield' && dmgToB > 0) {
            this.applyDamage(b, dmgToB, a);
          }
          if (a.invulnTimer <= 0 && a.activePower !== 'shield' && dmgToA > 0) {
            this.applyDamage(a, dmgToA, b);
          }

          this.pendingEvents.push({
            kind: 'crash',
            x: (a.x + b.x) * 0.5,
            z: (a.z + b.z) * 0.5,
            intensity: Math.min(1, relVn / 36),
            carA: a.id,
            carB: b.id,
          });
        }
      }
    }
  }

  private applyDamage(target: SimCar, amount: number, attacker: SimCar | null): void {
    if (!target.alive || this.finished) return;
    target.hp = Math.max(0, target.hp - amount);
    target.hitFlash = 1.0;
    if (attacker) {
      target.lastAttackerId = attacker.id;
      target.lastAttackerTimer = 5.0;
      if (!attacker.isBot) {
        attacker.score += amount * 2;
      }
    }
    if (target.hp <= 0) {
      this.destroyCar(target);
    }
  }

  private destroyCar(target: SimCar): void {
    target.alive = false;
    target.respawnTimer = 2.0;
    target.vx = 0;
    target.vz = 0;

    this.pendingEvents.push({
      kind: 'explosion',
      x: target.x,
      z: target.z,
      colorHex: target.colorHex,
      targetId: target.id,
    });

    if (target.lastAttackerId !== null) {
      const killer = this.cars.find((c) => c.id === target.lastAttackerId);
      if (killer && killer.id !== target.id) {
        killer.kills += 1;
        killer.score += 250;
        this.pendingEvents.push({
          kind: 'kill',
          killerId: killer.id,
          victimId: target.id,
          victimName: target.name,
        });
        if (this.mode === 'derby' && killer.kills >= 5) {
          this.finishRace(killer.name, killer.id);
        }
      }
    }
  }

  private finishRace(winnerName: string, winnerCarId: number): void {
    if (this.finished) return;
    this.finished = true;
    this.winnerName = winnerName;
    this.winnerCarId = winnerCarId;
    this.broadcastTick(0.05, true);
    this.stop();
    this.callbacks.onGameOver(winnerName, winnerCarId);
  }

  private updateFireAuras(dt: number): void {
    const auraRadiusSq = 6.8 * 6.8;
    for (let i = 0; i < this.cars.length; i++) {
      const burner = this.cars[i];
      if (!burner.alive || burner.activePower !== 'fire') continue;

      burner.fireHitCooldowns.forEach((cd, id) => {
        if (cd - dt <= 0) burner.fireHitCooldowns.delete(id);
        else burner.fireHitCooldowns.set(id, cd - dt);
      });

      burner.fireTickAccum += dt;
      const shouldTickBurn = burner.fireTickAccum >= 0.25;
      if (shouldTickBurn) burner.fireTickAccum -= 0.25;

      for (let j = 0; j < this.cars.length; j++) {
        if (i === j) continue;
        const target = this.cars[j];
        if (!target.alive || Math.abs(target.y - burner.y) > 1.8) continue;

        const dx = target.x - burner.x;
        const dz = target.z - burner.z;
        const dSq = dx * dx + dz * dz;
        if (dSq > auraRadiusSq) continue;

        const dist = Math.max(0.1, Math.sqrt(dSq));
        const nx = dx / dist;
        const nz = dz / dist;

        if (!burner.fireHitCooldowns.has(target.id)) {
          burner.fireHitCooldowns.set(target.id, 0.42);
          target.vx += nx * 24;
          target.vz += nz * 24;
          if (target.invulnTimer <= 0 && target.activePower !== 'shield') {
            this.applyDamage(target, 12, burner);
          }
          this.pendingEvents.push({
            kind: 'crash',
            x: target.x,
            z: target.z,
            intensity: 0.45,
            carA: burner.id,
            carB: target.id,
          });
        }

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

      let exploded = false;
      for (let cIdx = 0; cIdx < this.cars.length; cIdx++) {
        const car = this.cars[cIdx];
        if (!car.alive || car.id === tp.ownerId) continue;
        if (car.y - car.groundY > 1.8) continue;
        const dx = car.x - tp.x;
        const dz = car.z - tp.z;
        if (dx * dx + dz * dz < 2.9 * 2.9) {
          exploded = true;
          const shooter = this.cars.find((c) => c.id === tp.ownerId) ?? null;
          if (car.invulnTimer <= 0) {
            const dmg = car.activePower === 'shield' ? 20 : 42;
            this.applyDamage(car, dmg, shooter);
          }
          car.slowTimer = 1.0;
          car.vx *= 0.7;
          car.vz *= 0.7;

          this.pendingEvents.push({
            kind: 'torpedo_hit',
            targetId: car.id,
            ownerId: tp.ownerId,
            x: tp.x,
            z: tp.z,
          });
          break;
        }
      }

      // Torpedo shatters closed shortcut gate!
      const gate = this.track.breakableGate;
      if (!exploded && gate && this.gateBrokenTimer <= 0) {
        if (Math.hypot(tp.x - gate.x, tp.z - gate.z) < 9.5) {
          exploded = true;
          this.gateBrokenTimer = 8.0;
          const shooter = this.cars.find((c) => c.id === tp.ownerId) ?? null;
          if (shooter && !shooter.isBot) shooter.score += 150;
          this.pendingEvents.push({
            kind: 'gate_smash',
            carId: shooter ? shooter.id : -1,
            x: gate.x,
            y: gate.y,
            z: gate.z,
          });
        }
      }

      if (!exploded) {
        const proj = this.track.projectPoint(tp.x, tp.z, tp.sampleIndex);
        tp.sampleIndex = proj.sampleIndex;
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
          this.pendingEvents.push({
            kind: 'explosion',
            x: tp.x,
            z: tp.z,
            colorHex: 0xf43f5e,
            targetId: -1,
          });
        }
        this.torpedoes.splice(i, 1);
      }
    }
  }

  private updateHazards(dt: number): void {
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const hz = this.hazards[i];
      if (!hz.detonated) {
        hz.timer = Math.max(0, hz.timer - dt);
        if (hz.timer <= 0) {
          hz.detonated = true;
          hz.aftermathTimer = hz.aftermathDuration;
          const caster = this.cars.find((c) => c.id === hz.ownerId) ?? null;
          const hitCarIds: number[] = [];
          const hitNames: string[] = [];

          for (let cIdx = 0; cIdx < this.cars.length; cIdx++) {
            const car = this.cars[cIdx];
            if (!car.alive) continue;
            if (car.id === hz.ownerId) continue;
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
            } else {
              car.slowTimer = Math.max(car.slowTimer, 1.0);
              car.vx *= 0.7;
              car.vz *= 0.7;
              if (caster) caster.score += 65;
            }
            hitCarIds.push(car.id);
            hitNames.push(car.name);
          }

          // Meteor / Thunder blast also shatters closed shortcut doors!
          const gate = this.track.breakableGate;
          if (gate && this.gateBrokenTimer <= 0) {
            if (Math.hypot(gate.x - hz.x, gate.z - hz.z) <= hz.radius + 4.5) {
              this.gateBrokenTimer = 8.0;
              if (caster && !caster.isBot) caster.score += 150;
              this.pendingEvents.push({
                kind: 'gate_smash',
                carId: caster ? caster.id : -1,
                x: gate.x,
                y: gate.y,
                z: gate.z,
              });
            }
          }

          this.pendingEvents.push({
            kind: 'hazard_impact',
            hazardKind: hz.kind,
            ownerId: hz.ownerId,
            x: hz.x,
            z: hz.z,
            hitCarIds,
            hitNames,
          });
        }
      } else {
        hz.aftermathTimer -= dt;
        if (hz.aftermathTimer <= 0) {
          this.hazards.splice(i, 1);
        }
      }
    }
  }

  private updateGolemBoss(dt: number): void {
    const boss = this.track.golemBoss;
    const state = this.golemState;
    if (!boss || !state) return;

    const { startedRoar, slamImpact } = stepGolemBossState(boss, state, this.cars, dt);
    if (startedRoar) {
      this.pendingEvents.push({
        kind: 'golem_roar',
        x: boss.x,
        y: boss.y,
        z: boss.z,
      });
    }

    if (slamImpact) {
      this.pendingEvents.push({
        kind: 'golem_slam',
        x: state.strikeX,
        y: state.strikeY,
        z: state.strikeZ,
      });

      for (let i = 0; i < this.cars.length; i++) {
        const car = this.cars[i];
        if (!car.alive) continue;
        const dx = car.x - state.strikeX;
        const dz = car.z - state.strikeZ;
        const d = Math.hypot(dx, dz);

        if (d > boss.smashRadius) {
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
          this.pendingEvents.push({
            kind: 'golem_crush',
            carId: car.id,
            x: car.x,
            y: car.groundY,
            z: car.z,
            shielded: true,
          });
        } else {
          this.applyDamage(car, car.maxHp + 50, null);
          this.pendingEvents.push({
            kind: 'golem_crush',
            carId: car.id,
            x: car.x,
            y: car.groundY,
            z: car.z,
            shielded: false,
          });
        }
      }
    }
  }

  private updateCrates(dt: number): void {
    for (let i = 0; i < this.crates.length; i++) {
      const cr = this.crates[i];
      if (!cr.active) {
        cr.respawnTimer -= dt;
        if (cr.respawnTimer <= 0) {
          cr.active = true;
        }
        continue;
      }

      for (let cIdx = 0; cIdx < this.cars.length; cIdx++) {
        const car = this.cars[cIdx];
        if (!car.alive || car.y - car.groundY > 2.2) continue;
        const dx = car.x - cr.x;
        const dz = car.z - cr.z;
        if (dx * dx + dz * dz < 3.1 * 3.1) {
          cr.active = false;
          cr.respawnTimer = 4.5;
          this.pendingEvents.push({
            kind: 'crate_pickup',
            crateId: cr.id,
            x: cr.x,
            z: cr.z,
            carId: car.id,
          });

          const human = car.memberId && !car.isBot ? this.humans.get(car.memberId) : undefined;
          if (human) {
            if (!human.activeMath) {
              const card = generateSingleMathCard();
              human.activeMath = { card, timeRemaining: 7.0, maxTime: 7.0 };
              const { answer: _omitted, ...publicCard } = card;
              this.callbacks.onMathPrompt(human.memberId, publicCard, 7.0, 7.0);
            }
          } else if (car.aiInventory.length < 3 && Math.random() < 0.85) {
            const botPack = generateRandomPowerPack(3 - car.aiInventory.length, car.aiInventory);
            car.aiInventory.push(...botPack);
          }
          break;
        }
      }
    }
  }
}
