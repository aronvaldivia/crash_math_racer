import * as THREE from 'three';
import type { TrackId } from './types.ts';

export interface TrackCatalogItem {
  id: TrackId;
  name: string;
  subtitle: string;
  difficulty: 'Práctica' | 'Desafío' | 'Extremo';
  accentCss: string;
  features: string[];
}

export const TRACK_CATALOG: TrackCatalogItem[] = [
  {
    id: 'coastal',
    name: 'Circuito Costa',
    subtitle: 'Atardecer mediterráneo amplio y fluido · Ideal para practicar',
    difficulty: 'Práctica',
    accentCss: '#38bdf8',
    features: ['Curvas amplias', 'Sin obstáculos'],
  },
  {
    id: 'machu_picchu',
    name: 'Circuito Machu Picchu',
    subtitle: 'Circuito andino gigante (~2 min/vuelta) con peligros, rampas y atajo inca',
    difficulty: 'Desafío',
    accentCss: '#22c55e',
    features: [
      '~2 min / vuelta',
      'Túnel Inca',
      'Caída de Rocas',
      '3 Rampas',
      'Atajo (Puertas)',
      'Derrumbes y Ríos',
    ],
  },
  {
    id: 'volcano',
    name: 'Caldera Volcánica',
    subtitle: 'Circuito de 15 curvas con magma hirviente, géiseres de lava y atajo en el cráter',
    difficulty: 'Extremo',
    accentCss: '#f97316',
    features: [
      '15 Curvas GP',
      'Jefe Gólem de Lava',
      'Géiseres de Lava',
      'Túnel de Magma',
      'Puente de Obsidiana',
      'Atajo Cráter',
    ],
  },
  {
    id: 'tron_grid',
    name: 'Grid Trónico (Tron)',
    subtitle: 'Circuito cibernético neón inspirado en Tron Legacy con música electro exclusiva',
    difficulty: 'Desafío',
    accentCss: '#06b6d4',
    features: [
      'Estética Neón Tron',
      'Música Electro MP3',
      'Torres de Luz',
      'Rutas Cibernéticas',
      'Atajos de Datos',
      'Reflejos Espejo',
    ],
  },
];

export function getTrackCatalogItem(id: TrackId): TrackCatalogItem {
  return TRACK_CATALOG.find((t) => t.id === id) ?? TRACK_CATALOG[0];
}

export interface TrackSample {
  x: number;
  y: number;
  z: number;
  tx: number; // unit forward tangent X
  tz: number; // unit forward tangent Z
  nx: number; // unit right normal X
  nz: number; // unit right normal Z
  slopeY: number; // vertical slope dy / ds
  t: number; // normalized 0..1 progress along loop
}

export interface TrackProjection {
  sampleIndex: number;
  t: number;
  closestX: number;
  closestZ: number;
  groundY: number;
  slopeY: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  lateralOffset: number; // signed distance along right normal
}

export interface TrackBoostPad {
  id: number;
  t: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  lat: number;
}

export interface TrackRampZone {
  id: number;
  t: number;
  tStart: number;
  tEnd: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface TrackRockfallZone {
  id: number;
  t: number;
  x: number;
  y: number;
  z: number;
  nx: number;
  nz: number;
  lat: number;
  period: number;
  phase: number;
}

export interface TrackBreakableGate {
  t: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface TrackMudZone {
  tStart: number;
  tEnd: number;
}

export interface TrackGeyserZone {
  id: number;
  t: number;
  x: number;
  y: number;
  z: number;
  lat: number;
  period: number;
  phase: number;
}

export interface TrackShortcut {
  entryT: number;
  exitT: number;
  forkSide: -1 | 1;
  rejoinSide: -1 | 1;
  halfWidth: number;
  totalLength: number;
  sampleCount: number;
  samples: TrackSample[];
  minimapPoints: Array<{ x: number; z: number }>;
  gateS: number;
  gatePose: { x: number; y: number; z: number; yaw: number };
  boostPad: TrackBoostPad;
  projectPoint: (x: number, z: number) => TrackProjection;
  getPointAtS: (
    s: number,
    lateral?: number
  ) => {
    x: number;
    y: number;
    z: number;
    tx: number;
    tz: number;
    nx: number;
    nz: number;
    slopeY: number;
    yaw: number;
  };
}

export type GolemBossPhase = 'idle' | 'roar' | 'windup' | 'slam' | 'recover';

export interface GolemBossDef {
  t: number;
  x: number;
  y: number;
  z: number;
  roadX: number;
  roadY: number;
  roadZ: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  slopeY: number;
  baseYaw: number;
  minLat: number;
  maxLat: number;
  smashRadius: number;
  bodyRadius: number;
}

export interface GolemBossState {
  phase: GolemBossPhase;
  phaseTimer: number;
  phaseDuration: number;
  slamCount: number;
  strikeX: number;
  strikeY: number;
  strikeZ: number;
  strikeLat: number;
  aimYaw: number;
}

export interface GolemViewSnapshot {
  phase: GolemBossPhase;
  phaseProgress: number;
  strikeX: number;
  strikeY: number;
  strikeZ: number;
  aimYaw: number;
}

export interface TrackMathData {
  trackId: TrackId;
  halfWidth: number;
  totalLength: number;
  sampleCount: number;
  samples: TrackSample[];
  minimapPoints: Array<{ x: number; z: number }>;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  crateSpawns: Array<{ id: number; x: number; y: number; z: number; phase: number }>;
  boostPads: TrackBoostPad[];
  ramps: TrackRampZone[];
  waterZones: Array<{ tStart: number; tEnd: number }>;
  mudZones: TrackMudZone[];
  rockfallZones: TrackRockfallZone[];
  geyserZones: TrackGeyserZone[];
  golemBoss: GolemBossDef | null;
  breakableGate: TrackBreakableGate | null;
  shortcut: TrackShortcut | null;
  tunnelRange: { tStart: number; tEnd: number } | null;
  bridgeRange: { tStart: number; tEnd: number } | null;
  projectPoint: (x: number, z: number, hintIndex?: number) => TrackProjection;
  getPointAtT: (
    t: number,
    lateral?: number
  ) => {
    x: number;
    y: number;
    z: number;
    tx: number;
    tz: number;
    nx: number;
    nz: number;
    slopeY: number;
    yaw: number;
  };
}

/**
 * Computes deterministic falling boulder world coordinates for any rockfall hazard
 * so both 3D visuals, solo collision, and online server collision stay 100% synced.
 */
export function getRockfallPose(
  zone: TrackRockfallZone,
  elapsed: number
): { x: number; y: number; z: number; activeDanger: boolean } {
  const cycle = ((elapsed + zone.phase) % zone.period) / zone.period;
  // 0..0.46 = boulder tumbling down mountain slope onto track lane
  // 0.46..0.72 = boulder resting / bouncing across the lane (danger!)
  // 0.72..1.0 = cleared / resetting
  if (cycle < 0.46) {
    const u = cycle / 0.46;
    const dropHeight = (1 - u * u) * 18.0;
    const latOffset = -9.5 * (1 - u);
    return {
      x: zone.x + zone.nx * latOffset,
      y: zone.y + 1.15 + dropHeight,
      z: zone.z + zone.nz * latOffset,
      activeDanger: dropHeight < 2.6,
    };
  }
  if (cycle < 0.72) {
    const u = (cycle - 0.46) / 0.26;
    const bounce = Math.abs(Math.sin(u * Math.PI * 2)) * 1.15;
    const rollOut = u * 7.2;
    return {
      x: zone.x + zone.nx * rollOut,
      y: zone.y + 1.15 + bounce,
      z: zone.z + zone.nz * rollOut,
      activeDanger: true,
    };
  }
  return {
    x: zone.x + zone.nx * 8.0,
    y: zone.y - 6.0,
    z: zone.z + zone.nz * 8.0,
    activeDanger: false,
  };
}

/**
 * Deterministic volcanic geyser eruption state shared across 3D visuals,
 * solo physics, and multiplayer server simulation.
 */
export function getGeyserState(
  zone: TrackGeyserZone,
  elapsed: number
): { phaseState: 'idle' | 'warning' | 'erupting'; intensity: number } {
  const cycle = ((elapsed + zone.phase) % zone.period) / zone.period;
  // 0..0.44 = dormant vent
  // 0.44..0.68 = bubbling magma warning ring telegraph
  // 0.68..0.94 = full vertical lava geyser eruption!
  // 0.94..1.0 = subsiding
  if (cycle < 0.44) {
    return { phaseState: 'idle', intensity: 0 };
  }
  if (cycle < 0.68) {
    const u = (cycle - 0.44) / 0.24;
    return { phaseState: 'warning', intensity: u };
  }
  if (cycle < 0.94) {
    const u = (cycle - 0.68) / 0.26;
    const bell = Math.sin(u * Math.PI);
    return { phaseState: 'erupting', intensity: Math.max(0.35, bell) };
  }
  return { phaseState: 'idle', intensity: 0 };
}

const GOLEM_LANE_PATTERN = [-11.5, 11.5, -9.2, 11.5, -11.5, 9.2];

export function createGolemBossState(boss: GolemBossDef): GolemBossState {
  const firstLat = GOLEM_LANE_PATTERN[0];
  const sx = boss.roadX - boss.tx * 22.5 + boss.nx * firstLat;
  const sz = boss.roadZ - boss.tz * 22.5 + boss.nz * firstLat;
  return {
    phase: 'windup',
    phaseTimer: 0.95,
    phaseDuration: 0.95,
    slamCount: 0,
    strikeX: sx,
    strikeY: boss.roadY - boss.slopeY * 22.5,
    strikeZ: sz,
    strikeLat: firstLat,
    aimYaw: Math.atan2(sx - boss.x, sz - boss.z),
  };
}

export function getGolemViewSnapshot(state: GolemBossState): GolemViewSnapshot {
  const dur = Math.max(0.01, state.phaseDuration);
  const phaseProgress =
    state.phase === 'idle' ? 0 : THREE.MathUtils.clamp(1 - state.phaseTimer / dur, 0, 1);
  return {
    phase: state.phase,
    phaseProgress,
    strikeX: state.strikeX,
    strikeY: state.strikeY,
    strikeZ: state.strikeZ,
    aimYaw: state.aimYaw,
  };
}

export function stepGolemBossState(
  boss: GolemBossDef,
  state: GolemBossState,
  _cars: ReadonlyArray<{ alive: boolean; x: number; z: number }>,
  dt: number
): { startedRoar: boolean; slamImpact: boolean } {
  let startedRoar = false;
  let slamImpact = false;

  if (state.phaseTimer > 0) state.phaseTimer = Math.max(0, state.phaseTimer - dt);

  const beginNextWindup = () => {
    const laneLat = THREE.MathUtils.clamp(
      GOLEM_LANE_PATTERN[state.slamCount % GOLEM_LANE_PATTERN.length],
      boss.minLat,
      boss.maxLat
    );
    state.strikeLat = laneLat;
    // Strike the oncoming road section ~22.5u in front of the colossus
    state.strikeX = boss.roadX - boss.tx * 22.5 + boss.nx * laneLat;
    state.strikeY = boss.roadY - boss.slopeY * 22.5;
    state.strikeZ = boss.roadZ - boss.tz * 22.5 + boss.nz * laneLat;
    state.aimYaw = Math.atan2(state.strikeX - boss.x, state.strikeZ - boss.z);
    state.phase = 'windup';
    state.phaseDuration = 0.95;
    state.phaseTimer = 0.95;
  };

  if (state.phase === 'idle') {
    beginNextWindup();
  } else if (state.phase === 'roar') {
    let diff = boss.baseYaw - state.aimYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    state.aimYaw += diff * Math.min(1, dt * 5.0);

    if (state.phaseTimer <= 0) {
      beginNextWindup();
    }
  } else if (state.phase === 'windup') {
    if (state.phaseTimer <= 0) {
      state.phase = 'slam';
      state.phaseDuration = 0.38;
      state.phaseTimer = 0.38;
      slamImpact = true;
    }
  } else if (state.phase === 'slam') {
    if (state.phaseTimer <= 0) {
      state.phase = 'recover';
      state.phaseDuration = 0.50;
      state.phaseTimer = 0.50;
      state.slamCount += 1;
    }
  } else if (state.phase === 'recover') {
    if (state.phaseTimer <= 0) {
      if (state.slamCount > 0 && state.slamCount % 5 === 0) {
        state.phase = 'roar';
        state.phaseDuration = 1.65;
        state.phaseTimer = 1.65;
        startedRoar = true;
      } else {
        beginNextWindup();
      }
    }
  }

  return { startedRoar, slamImpact };
}

function buildTrackShortcut(
  mainCurve: THREE.CatmullRomCurve3,
  entryT: number,
  exitT: number,
  forkSide: -1 | 1,
  rejoinSide: -1 | 1,
  midWaypoints: THREE.Vector3[],
  gateS = 0.18
): TrackShortcut {
  const pIn = mainCurve.getPointAt(entryT);
  const tIn = mainCurve.getTangentAt(entryT);
  const pOut = mainCurve.getPointAt(exitT);
  const tOut = mainCurve.getTangentAt(exitT);

  const inH = Math.hypot(tIn.x, tIn.z) || 1;
  const fInX = tIn.x / inH;
  const fInZ = tIn.z / inH;
  const rInX = -fInZ;
  const rInZ = fInX;

  const outH = Math.hypot(tOut.x, tOut.z) || 1;
  const fOutX = tOut.x / outH;
  const fOutZ = tOut.z / outH;
  const rOutX = -fOutZ;
  const rOutZ = fOutX;

  const scWaypoints = [
    pIn.clone(),
    new THREE.Vector3(
      pIn.x + fInX * 44 + rInX * forkSide * 40,
      pIn.y - 1.1,
      pIn.z + fInZ * 44 + rInZ * forkSide * 40
    ),
    ...midWaypoints,
    new THREE.Vector3(
      pOut.x - fOutX * 48 + rOutX * rejoinSide * 38,
      pOut.y + 1.3,
      pOut.z - fOutZ * 48 + rOutZ * rejoinSide * 38
    ),
    pOut.clone(),
  ];

  const scCurve = new THREE.CatmullRomCurve3(scWaypoints, false, 'catmullrom', 0.5);
  const totalLength = scCurve.getLength();
  const sampleCount = 240;
  const halfWidth = 10.5;
  const samples: TrackSample[] = [];

  for (let i = 0; i <= sampleCount; i++) {
    const s = i / sampleCount;
    const p = scCurve.getPointAt(s);
    const tan3 = scCurve.getTangentAt(s);
    const horizLen = Math.hypot(tan3.x, tan3.z) || 1;
    const tx = tan3.x / horizLen;
    const tz = tan3.z / horizLen;
    const nx = -tz;
    const nz = tx;
    const slopeY = tan3.y / horizLen;
    samples.push({
      x: p.x,
      y: p.y,
      z: p.z,
      tx,
      tz,
      nx,
      nz,
      slopeY,
      t: s,
    });
  }

  const minimapPoints: Array<{ x: number; z: number }> = [];
  for (let i = 0; i <= sampleCount; i += 8) {
    minimapPoints.push({ x: samples[i].x, z: samples[i].z });
  }

  function projectPoint(x: number, z: number): TrackProjection {
    let bestIdx = 0;
    let bestDistSq = Infinity;
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      const dx = x - s.x;
      const dz = z - s.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }

    const sCurr = samples[bestIdx];
    const sNext = samples[Math.min(sampleCount, bestIdx + 1)];
    const sPrev = samples[Math.max(0, bestIdx - 1)];

    const dx = x - sCurr.x;
    const dz = z - sCurr.z;
    const along = dx * sCurr.tx + dz * sCurr.tz;
    const refSeg = along >= 0 ? sNext : sPrev;
    const segLen = Math.hypot(refSeg.x - sCurr.x, refSeg.z - sCurr.z) || 1;
    const frac = THREE.MathUtils.clamp(along / segLen, -0.5, 0.5);

    const interp = frac >= 0 ? sNext : sPrev;
    const w = Math.abs(frac);
    const cx = THREE.MathUtils.lerp(sCurr.x, interp.x, w);
    const cy = THREE.MathUtils.lerp(sCurr.y, interp.y, w);
    const cz = THREE.MathUtils.lerp(sCurr.z, interp.z, w);
    let tx = THREE.MathUtils.lerp(sCurr.tx, interp.tx, w);
    let tz = THREE.MathUtils.lerp(sCurr.tz, interp.tz, w);
    const tLen = Math.hypot(tx, tz) || 1;
    tx /= tLen;
    tz /= tLen;
    const nx = -tz;
    const nz = tx;
    const slopeY = THREE.MathUtils.lerp(sCurr.slopeY, interp.slopeY, w);
    const lateralOffset = (x - cx) * nx + (z - cz) * nz;
    const sVal = THREE.MathUtils.clamp(sCurr.t + frac / sampleCount, 0, 1);

    return {
      sampleIndex: bestIdx,
      t: sVal,
      closestX: cx,
      closestZ: cz,
      groundY: cy,
      slopeY,
      tx,
      tz,
      nx,
      nz,
      lateralOffset,
    };
  }

  function getPointAtS(s: number, lateral = 0) {
    const clamped = THREE.MathUtils.clamp(s, 0, 1);
    const fIdx = clamped * sampleCount;
    const i0 = Math.min(sampleCount - 1, Math.floor(fIdx));
    const i1 = Math.min(sampleCount, i0 + 1);
    const alpha = fIdx - i0;
    const s0 = samples[i0];
    const s1 = samples[i1];

    const xBase = THREE.MathUtils.lerp(s0.x, s1.x, alpha);
    const yBase = THREE.MathUtils.lerp(s0.y, s1.y, alpha);
    const zBase = THREE.MathUtils.lerp(s0.z, s1.z, alpha);
    let tx = THREE.MathUtils.lerp(s0.tx, s1.tx, alpha);
    let tz = THREE.MathUtils.lerp(s0.tz, s1.tz, alpha);
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    const nx = -tz;
    const nz = tx;

    return {
      x: xBase + nx * lateral,
      y: yBase,
      z: zBase + nz * lateral,
      tx,
      tz,
      nx,
      nz,
      slopeY: THREE.MathUtils.lerp(s0.slopeY, s1.slopeY, alpha),
      yaw: Math.atan2(tx, tz),
    };
  }

  const gp = getPointAtS(gateS, 0);
  const bp = getPointAtS(0.52, 0);

  return {
    entryT,
    exitT,
    forkSide,
    rejoinSide,
    halfWidth,
    totalLength,
    sampleCount,
    samples,
    minimapPoints,
    gateS,
    gatePose: { x: gp.x, y: gp.y, z: gp.z, yaw: gp.yaw },
    boostPad: {
      id: 99,
      t: 0.52,
      lat: 0,
      x: bp.x,
      y: bp.y,
      z: bp.z,
      yaw: bp.yaw,
    },
    projectPoint,
    getPointAtS,
  };
}

export function createTrackMath(trackId: TrackId = 'coastal'): TrackMathData {
  const isMachu = trackId === 'machu_picchu';
  const isVolcano = trackId === 'volcano';
  const isTron = trackId === 'tron_grid';
  const isComplex = isMachu || isVolcano || isTron;
  const halfWidth = isMachu ? 15.5 : isVolcano ? 18.5 : isTron ? 17.2 : 16.5;

  const waypoints = isMachu
    ? [
        new THREE.Vector3(60, 0, 645),     // 0: Salida / Meta (heading -X)
        new THREE.Vector3(-300, 1.8, 635), // 1: Straight & Rampa Andenes
        new THREE.Vector3(-620, 6, 510),   // 2: SW sweeping curve
        new THREE.Vector3(-800, 12, 240),  // 3: Climbing West ridge
        new THREE.Vector3(-860, 18, -50),  // 4: Túnel Inca entrance
        new THREE.Vector3(-780, 25, -330), // 5: Túnel Inca exit
        new THREE.Vector3(-890, 32, -550), // 6: West outer hairpin
        new THREE.Vector3(-640, 38, -760), // 7: NW mountain terrace
        new THREE.Vector3(-330, 42, -650), // 8: Switchback 1
        new THREE.Vector3(-120, 45, -790), // 9: Caída de Rocas cliff ridge
        new THREE.Vector3(210, 47, -770),  // 10: Caída de Rocas ledge
        new THREE.Vector3(460, 44, -570),  // 11: Rampa Cóndor crest
        new THREE.Vector3(280, 36, -310),  // 12: Fork bend
        new THREE.Vector3(630, 31, -460),  // 13: Outer Canyon Loop N
        new THREE.Vector3(960, 26, -420),  // 14: Outer Canyon Loop NE
        new THREE.Vector3(1020, 22, -130), // 15: Outer Canyon Loop E
        new THREE.Vector3(770, 18, 130),   // 16: Rejoin after shortcut -> Puente Colgante
        new THREE.Vector3(900, 14, 420),   // 17: Puente Colgante span
        new THREE.Vector3(650, 11, 590),   // 18: Canyon ramp
        new THREE.Vector3(460, 4, 410),    // 19: River bend
        new THREE.Vector3(380, 0.5, 625),  // 20: River Urubamba ford
        new THREE.Vector3(215, 0.2, 645),  // 21: Final turbo straight
      ]
    : isVolcano
      ? [
          new THREE.Vector3(-435, 8, 175),    // 0: Salida / Meta on West main straight (heading SSW)
          new THREE.Vector3(-505, 4, 440),    // 1: Main straight braking into Turn 1
          new THREE.Vector3(-555, 2, 620),    // 2: Turn 1 (bottom-left sweeping entry)
          new THREE.Vector3(-420, 2, 615),    // 3: Turn 2 (fast chicane kink)
          new THREE.Vector3(-250, 1, 745),    // 4: Turn 3 (southern hairpin apex)
          new THREE.Vector3(20, 6, 560),      // 5: Back straight NE climb -> Túnel de Magma
          new THREE.Vector3(270, 14, 340),    // 6: Back straight mid -> Atajo Cráter fork (left)
          new THREE.Vector3(530, 24, 110),    // 7: Turn 4 (wide eastern sweep)
          new THREE.Vector3(380, 28, -110),   // 8: Turn 5 (elevated basalt corner)
          new THREE.Vector3(100, 23, -30),    // 9: Puente de Obsidiana gorge span
          new THREE.Vector3(-190, 18, 45),    // 10: Turn 6 (center-left bend)
          new THREE.Vector3(-285, 22, -105),  // 11: Turn 7 (climbing infield -> Géiseres)
          new THREE.Vector3(-165, 30, -305),  // 12: Turn 8 (volcanic crest)
          new THREE.Vector3(-35, 34, -195),   // 13: Turn 9 (magma dip)
          new THREE.Vector3(-30, 38, -365),   // 14: Turn 10 (uphill switchback)
          new THREE.Vector3(65, 43, -535),    // 15: Turn 11 (north hairpin -> Piroclastos)
          new THREE.Vector3(215, 40, -285),   // 16: Turn 12 (NE caldera bowl)
          new THREE.Vector3(525, 35, -395),   // 17: Turn 13 (far NE sweeping rim)
          new THREE.Vector3(410, 38, -595),   // 18: NE-to-N outer ridge
          new THREE.Vector3(90, 40, -685),    // 19: Turn 14 (top crest -> Rampa Fisura 2 plunge)
          new THREE.Vector3(-305, 24, -335),  // 20: Turn 15 (fast downhill onto main straight)
          new THREE.Vector3(-385, 13, -65),   // 21: Upper main straight blast
        ]
      : isTron
      ? [
          new THREE.Vector3(-180, 0, 180),   // 1: Start/Finish straight (bottom)
          new THREE.Vector3(260, 0, 180),    // 2: Turn 2 (bottom right)
          new THREE.Vector3(420, 0, 120),    // 12: Turn 12 (far right hairpin)
          new THREE.Vector3(420, 0, -20),    // 11: Turn 11 (upper right corner)
          new THREE.Vector3(120, 0, 50),     // 10: Turn 10 (return straight elbow)
          new THREE.Vector3(120, 0, -280),   // 9: Turn 9 (top center loop hairpin)
          new THREE.Vector3(20, 0, -280),    // 8: Turn 8
          new THREE.Vector3(-20, 0, -180),   // 7: Turn 7
          new THREE.Vector3(-120, 0, -240),  // 6: Turn 6 (left loop top)
          new THREE.Vector3(-160, 0, -120),  // 5: Turn 5 (left loop bottom)
          new THREE.Vector3(-120, 0, 20),    // 4: Turn 4
          new THREE.Vector3(-220, 0, 80),    // 3: Turn 3 (left extension)
        ]
      : [
          new THREE.Vector3(0, 0, 175),
          new THREE.Vector3(165, 0, 175),
          new THREE.Vector3(280, 0, 110),
          new THREE.Vector3(295, 0, -45),
          new THREE.Vector3(195, 0, -155),
          new THREE.Vector3(65, 0, -115),
          new THREE.Vector3(-42, 0, -182),
          new THREE.Vector3(-195, 0, -172),
          new THREE.Vector3(-288, 0, -55),
          new THREE.Vector3(-255, 0, 102),
          new THREE.Vector3(-140, 0, 170),
        ];

  const curve = new THREE.CatmullRomCurve3(waypoints, true, 'catmullrom', 0.5);
  const totalLength = curve.getLength();
  const sampleCount = isComplex ? 2400 : 720;
  const samples: TrackSample[] = [];

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < sampleCount; i++) {
    const t = i / sampleCount;
    const p = curve.getPointAt(t);
    const tan3 = curve.getTangentAt(t);
    const horizLen = Math.hypot(tan3.x, tan3.z) || 1;
    const tx = tan3.x / horizLen;
    const tz = tan3.z / horizLen;
    const nx = -tz;
    const nz = tx;
    const slopeY = tan3.y / horizLen;

    samples.push({
      x: p.x,
      y: p.y,
      z: p.z,
      tx,
      tz,
      nx,
      nz,
      slopeY,
      t,
    });
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }

  const minimapStride = isComplex ? 12 : 6;
  const minimapPoints: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < sampleCount; i += minimapStride) {
    minimapPoints.push({ x: samples[i].x, z: samples[i].z });
  }

  function projectPoint(x: number, z: number, hintIndex?: number): TrackProjection {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintIndex !== undefined && hintIndex >= 0 && hintIndex < sampleCount) {
      const windowRadius = sampleCount > 1000 ? 36 : 22;
      const fallbackSq = sampleCount > 1000 ? 55 * 55 : 45 * 45;
      for (let off = -windowRadius; off <= windowRadius; off++) {
        const idx = (hintIndex + off + sampleCount) % sampleCount;
        const s = samples[idx];
        const dx = x - s.x;
        const dz = z - s.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }
      if (bestDistSq > fallbackSq) {
        for (let i = 0; i < sampleCount; i++) {
          const s = samples[i];
          const dx = x - s.x;
          const dz = z - s.z;
          const dSq = dx * dx + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestIdx = i;
          }
        }
      }
    } else {
      for (let i = 0; i < sampleCount; i++) {
        const s = samples[i];
        const dx = x - s.x;
        const dz = z - s.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
    }

    const sCurr = samples[bestIdx];
    const sNext = samples[(bestIdx + 1) % sampleCount];
    const sPrev = samples[(bestIdx - 1 + sampleCount) % sampleCount];

    const dx = x - sCurr.x;
    const dz = z - sCurr.z;
    const along = dx * sCurr.tx + dz * sCurr.tz;
    const segLen = Math.hypot(sNext.x - sCurr.x, sNext.z - sCurr.z) || 1;
    const frac = THREE.MathUtils.clamp(along / segLen, -0.5, 0.5);

    const interp = frac >= 0 ? sNext : sPrev;
    const w = Math.abs(frac);
    const cx = THREE.MathUtils.lerp(sCurr.x, interp.x, w);
    const cy = THREE.MathUtils.lerp(sCurr.y, interp.y, w);
    const cz = THREE.MathUtils.lerp(sCurr.z, interp.z, w);
    let tx = THREE.MathUtils.lerp(sCurr.tx, interp.tx, w);
    let tz = THREE.MathUtils.lerp(sCurr.tz, interp.tz, w);
    const tLen = Math.hypot(tx, tz) || 1;
    tx /= tLen;
    tz /= tLen;
    const nx = -tz;
    const nz = tx;
    const slopeY = THREE.MathUtils.lerp(sCurr.slopeY, interp.slopeY, w);

    const lateralOffset = (x - cx) * nx + (z - cz) * nz;
    let t = sCurr.t + frac / sampleCount;
    if (t < 0) t += 1;
    if (t >= 1) t -= 1;

    return {
      sampleIndex: bestIdx,
      t,
      closestX: cx,
      closestZ: cz,
      groundY: cy,
      slopeY,
      tx,
      tz,
      nx,
      nz,
      lateralOffset,
    };
  }

  function getPointAtT(t: number, lateral = 0) {
    let normT = t % 1;
    if (normT < 0) normT += 1;
    const fIdx = normT * sampleCount;
    const i0 = Math.floor(fIdx) % sampleCount;
    const i1 = (i0 + 1) % sampleCount;
    const alpha = fIdx - Math.floor(fIdx);
    const s0 = samples[i0];
    const s1 = samples[i1];

    const xBase = THREE.MathUtils.lerp(s0.x, s1.x, alpha);
    const yBase = THREE.MathUtils.lerp(s0.y, s1.y, alpha);
    const zBase = THREE.MathUtils.lerp(s0.z, s1.z, alpha);
    let tx = THREE.MathUtils.lerp(s0.tx, s1.tx, alpha);
    let tz = THREE.MathUtils.lerp(s0.tz, s1.tz, alpha);
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    const nx = -tz;
    const nz = tx;

    return {
      x: xBase + nx * lateral,
      y: yBase,
      z: zBase + nz * lateral,
      tx,
      tz,
      nx,
      nz,
      slopeY: THREE.MathUtils.lerp(s0.slopeY, s1.slopeY, alpha),
      yaw: Math.atan2(tx, tz),
    };
  }

  const shortcut: TrackShortcut | null = isMachu
    ? buildTrackShortcut(
        curve,
        0.588,
        0.786,
        1,
        1,
        [new THREE.Vector3(485, 29.0, -210), new THREE.Vector3(595, 23.0, -55)],
        0.18
      )
    : isVolcano
      ? buildTrackShortcut(
          curve,
          0.244,
          0.392,
          -1,
          -1,
          [new THREE.Vector3(175, 17.0, 175), new THREE.Vector3(190, 21.0, 55)],
          0.22
        )
      : null;

  const rowTs = isMachu
    ? [0.065, 0.145, 0.255, 0.338, 0.455, 0.538, 0.625, 0.715, 0.796, 0.892, 0.942]
    : isVolcano
      ? [0.055, 0.145, 0.232, 0.330, 0.425, 0.515, 0.610, 0.700, 0.805, 0.925]
      : [0.09, 0.22, 0.35, 0.48, 0.62, 0.76, 0.90];
  const rowLats = isMachu
    ? [-10.2, -3.4, 3.4, 10.2]
    : isVolcano
      ? [-10.4, -3.5, 3.5, 10.4]
      : [-11.2, -3.75, 3.75, 11.2];
  const crateSpawns: Array<{ id: number; x: number; y: number; z: number; phase: number }> = [];
  let crateId = 0;
  rowTs.forEach((tVal, rIdx) => {
    rowLats.forEach((lat, lIdx) => {
      const pt = getPointAtT(tVal, lat);
      crateSpawns.push({
        id: crateId++,
        x: pt.x,
        y: pt.y,
        z: pt.z,
        phase: rIdx * 0.7 + lIdx * 0.45,
      });
    });
  });

  // Extra pair of reward crates inside the breakable-gate shortcut!
  if (shortcut) {
    for (const scLat of [-4.2, 4.2]) {
      const sp = shortcut.getPointAtS(0.62, scLat);
      crateSpawns.push({
        id: crateId++,
        x: sp.x,
        y: sp.y,
        z: sp.z,
        phase: crateId * 0.55,
      });
    }
  }

  const boostPads: TrackBoostPad[] = isMachu
    ? [
        { t: 0.036, lat: 0 },
        { t: 0.236, lat: 0 },
        { t: 0.308, lat: 0 },
        { t: 0.478, lat: 0 },
        { t: 0.655, lat: 0 },
        { t: 0.862, lat: 0 },
        { t: 0.968, lat: 0 },
      ].map((cfg, id) => {
        const pt = getPointAtT(cfg.t, cfg.lat);
        return { id, t: cfg.t, lat: cfg.lat, x: pt.x, y: pt.y, z: pt.z, yaw: pt.yaw };
      })
    : isVolcano
      ? [
          { t: 0.032, lat: 0 },
          { t: 0.205, lat: 0 },
          { t: 0.405, lat: 0 },
          { t: 0.725, lat: 0 },
          { t: 0.855, lat: 0 },
          { t: 0.968, lat: 0 },
        ].map((cfg, id) => {
          const pt = getPointAtT(cfg.t, cfg.lat);
          return { id, t: cfg.t, lat: cfg.lat, x: pt.x, y: pt.y, z: pt.z, yaw: pt.yaw };
        })
      : [];

  const ramps: TrackRampZone[] = isMachu
    ? [
        { t: 0.095, halfSpan: 0.0024 }, // Rampa de los Andenes
        { t: 0.494, halfSpan: 0.0024 }, // Gran Rampa Aérea del Cóndor
        { t: 0.874, halfSpan: 0.0024 }, // Rampa Aérea del Cañón
      ].map((cfg, id) => {
        const pt = getPointAtT(cfg.t, 0);
        return {
          id,
          t: cfg.t,
          tStart: cfg.t - cfg.halfSpan,
          tEnd: cfg.t + cfg.halfSpan,
          x: pt.x,
          y: pt.y,
          z: pt.z,
          yaw: pt.yaw,
        };
      })
    : isVolcano
      ? [
          { t: 0.130, halfSpan: 0.0026 }, // Rampa Fisura Sur (Turn 2 -> Turn 3)
          { t: 0.875, halfSpan: 0.0026 }, // Rampa Volcánica del Cráter (Turn 14 -> Turn 15 plunge)
        ].map((cfg, id) => {
          const pt = getPointAtT(cfg.t, 0);
          return {
            id,
            t: cfg.t,
            tStart: cfg.t - cfg.halfSpan,
            tEnd: cfg.t + cfg.halfSpan,
            x: pt.x,
            y: pt.y,
            z: pt.z,
            yaw: pt.yaw,
          };
        })
      : [];

  const waterZones: Array<{ tStart: number; tEnd: number }> = isMachu
    ? [
        { tStart: 0.905, tEnd: 0.928 },
        { tStart: 0.946, tEnd: 0.962 },
      ]
    : isVolcano
      ? [
          { tStart: 0.902, tEnd: 0.918 },
          { tStart: 0.934, tEnd: 0.948 },
        ]
      : [];

  const mudZones: TrackMudZone[] = isMachu
    ? [
        { tStart: 0.344, tEnd: 0.362 },
        { tStart: 0.410, tEnd: 0.428 },
      ]
    : isVolcano
      ? [
          { tStart: 0.285, tEnd: 0.312 },
          { tStart: 0.352, tEnd: 0.376 },
        ]
      : [];

  const rockfallZones: TrackRockfallZone[] = isMachu
    ? [
        { t: 0.352, lat: -4.6, period: 3.4, phase: 0.2 },
        { t: 0.370, lat: 3.8, period: 3.8, phase: 1.4 },
        { t: 0.388, lat: -1.8, period: 3.1, phase: 2.3 },
        { t: 0.405, lat: 4.4, period: 3.6, phase: 0.9 },
        { t: 0.422, lat: -3.5, period: 3.3, phase: 2.0 },
        { t: 0.438, lat: 1.5, period: 3.7, phase: 2.8 },
      ].map((cfg, id) => {
        const pt = getPointAtT(cfg.t, cfg.lat);
        return {
          id,
          t: cfg.t,
          x: pt.x,
          y: pt.y,
          z: pt.z,
          nx: pt.nx,
          nz: pt.nz,
          lat: cfg.lat,
          period: cfg.period,
          phase: cfg.phase,
        };
      })
    : isVolcano
      ? [
          { t: 0.680, lat: -4.4, period: 3.5, phase: 0.3 },
          { t: 0.712, lat: 4.2, period: 3.9, phase: 1.5 },
          { t: 0.745, lat: -1.5, period: 3.2, phase: 2.4 },
          { t: 0.778, lat: 3.6, period: 3.7, phase: 0.8 },
        ].map((cfg, id) => {
          const pt = getPointAtT(cfg.t, cfg.lat);
          return {
            id,
            t: cfg.t,
            x: pt.x,
            y: pt.y,
            z: pt.z,
            nx: pt.nx,
            nz: pt.nz,
            lat: cfg.lat,
            period: cfg.period,
            phase: cfg.phase,
          };
        })
      : [];

  const geyserZones: TrackGeyserZone[] = isVolcano
    ? [
        { t: 0.505, lat: -4.8, period: 4.6, phase: 0.2 },
        { t: 0.528, lat: 4.6, period: 4.9, phase: 1.5 },
        { t: 0.552, lat: -1.4, period: 4.4, phase: 2.8 },
        { t: 0.576, lat: 4.8, period: 5.0, phase: 0.9 },
        { t: 0.600, lat: -4.4, period: 4.5, phase: 2.1 },
        { t: 0.624, lat: 1.6, period: 4.8, phase: 3.3 },
      ].map((cfg, id) => {
        const pt = getPointAtT(cfg.t, cfg.lat);
        return {
          id,
          t: cfg.t,
          x: pt.x,
          y: pt.y,
          z: pt.z,
          lat: cfg.lat,
          period: cfg.period,
          phase: cfg.phase,
        };
      })
    : [];

  const golemBoss: GolemBossDef | null = isVolcano
    ? (() => {
        const t = 0.478;
        const roadPt = getPointAtT(t, 0);
        return {
          t,
          x: roadPt.x,
          y: roadPt.y,
          z: roadPt.z,
          roadX: roadPt.x,
          roadY: roadPt.y,
          roadZ: roadPt.z,
          tx: roadPt.tx,
          tz: roadPt.tz,
          nx: roadPt.nx,
          nz: roadPt.nz,
          slopeY: roadPt.slopeY,
          baseYaw: Math.atan2(-roadPt.tx, -roadPt.tz),
          minLat: -12.0,
          maxLat: 12.0,
          smashRadius: 9.0,
          bodyRadius: 4.8,
        };
      })()
    : null;

  const breakableGate: TrackBreakableGate | null = shortcut
    ? { t: shortcut.gateS, ...shortcut.gatePose }
    : null;

  return {
    trackId,
    halfWidth,
    totalLength,
    sampleCount,
    samples,
    minimapPoints,
    bounds: {
      minX: minX - halfWidth - 18,
      maxX: maxX + halfWidth + 18,
      minZ: minZ - halfWidth - 18,
      maxZ: maxZ + halfWidth + 18,
    },
    crateSpawns,
    boostPads,
    ramps,
    waterZones,
    mudZones,
    rockfallZones,
    geyserZones,
    golemBoss,
    breakableGate,
    shortcut,
    tunnelRange: isMachu
      ? { tStart: 0.180, tEnd: 0.228 }
      : isVolcano
        ? { tStart: 0.178, tEnd: 0.220 }
        : null,
    bridgeRange: isMachu
      ? { tStart: 0.805, tEnd: 0.855 }
      : isVolcano
        ? { tStart: 0.412, tEnd: 0.448 }
        : null,
    projectPoint,
    getPointAtT,
  };
}
