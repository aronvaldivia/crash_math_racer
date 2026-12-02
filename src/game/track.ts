import * as THREE from 'three';
import { heightCanvasToNormalMap } from './pbrTextures';
import {
  createTrackMath,
  type GolemBossDef,
  type GolemViewSnapshot,
  type TrackBoostPad,
  type TrackBreakableGate,
  type TrackGeyserZone,
  type TrackMudZone,
  type TrackProjection,
  type TrackRampZone,
  type TrackRockfallZone,
  type TrackSample,
  type TrackShortcut,
} from './trackMath';
import { buildMachuPicchuTrack } from './trackMachuPicchu';
import { buildVolcanoTrack } from './trackVolcano';
import { buildTronGridTrack } from './trackTronGrid';
import type { TrackId } from './types';

export type { TrackProjection, TrackSample };

export interface TrackData {
  trackId: TrackId;
  halfWidth: number;
  totalLength: number;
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
  group: THREE.Group;
  disposables: Array<{ dispose: () => void }>;
  projectPoint: (x: number, z: number, hintIndex?: number) => TrackProjection;
  getPointAtT: (t: number, lateral?: number) => {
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
  setTrafficLightStage: (stage: 'off' | 'red' | 'amber' | 'green') => void;
  updateEnvironment: (
    dt: number,
    elapsed?: number,
    gateBroken?: boolean,
    golemView?: GolemViewSnapshot | null
  ) => void;
}

function hash2D(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise2D(x: number, z: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);

  const a = hash2D(xi, zi);
  const b = hash2D(xi + 1, zi);
  const c = hash2D(xi, zi + 1);
  const d = hash2D(xi + 1, zi + 1);

  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbm2D(x: number, z: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    value += amp * valueNoise2D(x * freq, z * freq);
    freq *= 2.05;
    amp *= 0.5;
  }
  return value;
}

function createGoldenSkyTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#162d4d');   // deep dusk zenith
  grad.addColorStop(0.20, '#2c517a');  // coastal blue
  grad.addColorStop(0.36, '#7a5c74');  // warm violet dusk
  grad.addColorStop(0.46, '#df8448');  // sunset tangerine
  grad.addColorStop(0.51, '#fbca7e');  // golden horizon glow
  grad.addColorStop(0.56, '#d9ab88');  // misty sea horizon blend
  grad.addColorStop(1.0, '#264457');   // lower ocean reflection
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Soft warm sunset glow aligned near horizon (no blinding white glare)
  const sunGlow = ctx.createRadialGradient(240, 245, 10, 240, 245, 195);
  sunGlow.addColorStop(0.0, 'rgba(255, 226, 175, 0.44)');
  sunGlow.addColorStop(0.25, 'rgba(248, 182, 112, 0.30)');
  sunGlow.addColorStop(0.58, 'rgba(235, 136, 68, 0.14)');
  sunGlow.addColorStop(1.0, 'rgba(235, 136, 68, 0)');
  ctx.fillStyle = sunGlow;
  ctx.beginPath();
  ctx.arc(240, 245, 195, 0, Math.PI * 2);
  ctx.fill();

  // Layered sunlit Mediterranean dusk clouds
  for (let i = 0; i < 120; i++) {
    const cx = Math.random() * 1024;
    const cy = 125 + Math.random() * 115;
    const rx = 42 + Math.random() * 110;
    const ry = 8 + Math.random() * 20;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const cGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    const alpha = 0.08 + Math.random() * 0.15;
    const warmEdge = cy > 190;
    cGrad.addColorStop(
      0,
      warmEdge ? `rgba(255, 228, 178, ${alpha})` : `rgba(248, 212, 196, ${alpha * 0.9})`
    );
    cGrad.addColorStop(0.55, `rgba(232, 176, 152, ${alpha * 0.45})`);
    cGrad.addColorStop(1, 'rgba(232, 176, 152, 0)');
    ctx.fillStyle = cGrad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createRealisticAsphaltMaps(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 1024;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const ctx = cCanvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  // Realistic weathered charcoal highway base
  ctx.fillStyle = '#2d3138';
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#dcdcdc'; // ~0.86 roughness on raw stone
  rCtx.fillRect(0, 0, size, size);

  // Fine mineral aggregate stone speckle (60k grains at 1024px)
  for (let i = 0; i < 60000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const sz = Math.random() < 0.72 ? 2 : 3;
    const v = 30 + Math.floor(Math.random() * 44);
    ctx.fillStyle = `rgb(${v + 2},${v + 3},${v + 6})`;
    ctx.fillRect(x, y, sz, sz);

    const hv = 75 + Math.floor(Math.random() * 115);
    hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hCtx.fillRect(x, y, sz, sz);
  }

  // Subtle rubber-polished tire tracks (natural matte-satin asphalt, no mirror glare)
  for (const gx of [136, 236, 368, 464, 564, 660, 792, 888]) {
    const gGrad = ctx.createLinearGradient(gx - 42, 0, gx + 42, 0);
    gGrad.addColorStop(0, 'rgba(14, 16, 20, 0)');
    gGrad.addColorStop(0.5, 'rgba(14, 16, 20, 0.36)');
    gGrad.addColorStop(1, 'rgba(14, 16, 20, 0)');
    ctx.fillStyle = gGrad;
    ctx.fillRect(gx - 42, 0, 84, size);

    const rGrad = rCtx.createLinearGradient(gx - 34, 0, gx + 34, 0);
    rGrad.addColorStop(0, 'rgba(185, 185, 185, 0)');
    rGrad.addColorStop(0.5, 'rgba(175, 175, 175, 0.55)');
    rGrad.addColorStop(1, 'rgba(185, 185, 185, 0)');
    rCtx.fillStyle = rGrad;
    rCtx.fillRect(gx - 34, 0, 68, size);
  }

  // Tar-sealed hairline cracks (both color + slight depressed seam in heightmap + glossy tar)
  ctx.strokeStyle = 'rgba(12, 14, 17, 0.65)';
  ctx.lineWidth = 2.4;
  hCtx.strokeStyle = '#383838';
  hCtx.lineWidth = 3;
  rCtx.strokeStyle = '#707070';
  rCtx.lineWidth = 3;
  for (let c = 0; c < 14; c++) {
    let cx = 60 + Math.random() * (size - 120);
    let cy = Math.random() * size;
    const pts: Array<[number, number]> = [[cx, cy]];
    for (let s = 0; s < 6; s++) {
      cx += (Math.random() - 0.5) * 58;
      cy += 26 + Math.random() * 44;
      pts.push([cx, cy]);
    }
    for (const target of [ctx, hCtx, rCtx]) {
      target.beginPath();
      target.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < pts.length; k++) target.lineTo(pts[k][0], pts[k][1]);
      target.stroke();
    }
  }

  // Crisp weathered white outer shoulder stripes + slightly raised paint height
  const drawStripe = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    hCtx.fillStyle = '#c8c8c8';
    hCtx.fillRect(x, y, w, h);
    rCtx.fillStyle = '#b4b4b4';
    rCtx.fillRect(x, y, w, h);
  };

  drawStripe(28, 0, 14, size, 'rgba(238, 242, 247, 0.9)');
  drawStripe(size - 42, 0, 14, size, 'rgba(238, 242, 247, 0.9)');

  // Double solid center highway lines
  drawStripe(495, 0, 11, size, 'rgba(240, 244, 248, 0.92)');
  drawStripe(518, 0, 11, size, 'rgba(240, 244, 248, 0.92)');

  // Dashed lane markers on left and right dual lanes
  for (const lx of [260, 756]) {
    for (let y = 32; y < size; y += 256) {
      drawStripe(lx, y, 12, 124, 'rgba(228, 234, 242, 0.84)');
    }
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const normalMap = heightCanvasToNormalMap(hCanvas, 2.35, 1, 1, maxAnisotropy);

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, normalMap, roughnessMap };
}

function createGuardrailMaps(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const w = 256;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const hc = document.createElement('canvas');
  hc.width = w;
  hc.height = h;
  const hCtx = hc.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0.0, '#96a0ab');
  g.addColorStop(0.22, '#d5dce4');
  g.addColorStop(0.45, '#59626e');
  g.addColorStop(0.55, '#b2bbc7');
  g.addColorStop(0.78, '#d5dce4');
  g.addColorStop(1.0, '#5d6670');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const hg = hCtx.createLinearGradient(0, 0, 0, h);
  hg.addColorStop(0.0, '#888888');
  hg.addColorStop(0.25, '#ffffff');
  hg.addColorStop(0.5, '#282828');
  hg.addColorStop(0.75, '#ffffff');
  hg.addColorStop(1.0, '#606060');
  hCtx.fillStyle = hg;
  hCtx.fillRect(0, 0, w, h);

  // Subtle weathered galvanization speckle + vertical splice plate & bolts
  ctx.fillStyle = '#475569';
  ctx.fillRect(124, 0, 6, h);
  hCtx.fillStyle = '#404040';
  hCtx.fillRect(124, 0, 6, h);
  for (const by of [32, 96]) {
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(116, by, 4, 0, Math.PI * 2);
    ctx.arc(138, by, 4, 0, Math.PI * 2);
    ctx.fill();
    hCtx.fillStyle = '#ffffff';
    hCtx.beginPath();
    hCtx.arc(116, by, 4, 0, Math.PI * 2);
    hCtx.arc(138, by, 4, 0, Math.PI * 2);
    hCtx.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const normalMap = heightCanvasToNormalMap(hc, 2.4, 1, 1, maxAnisotropy);
  return { map, normalMap };
}

function createCliffDetailMaps(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const hc = document.createElement('canvas');
  hc.width = size;
  hc.height = size;
  const hCtx = hc.getContext('2d')!;

  const rc = document.createElement('canvas');
  rc.width = size;
  rc.height = size;
  const rCtx = rc.getContext('2d')!;

  // Neutral-warm stone grain overlay multiplied by vertex colors
  ctx.fillStyle = '#d6cfc4';
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#e2e2e2';
  rCtx.fillRect(0, 0, size, size);

  // Geological limestone strata bands
  for (let i = 0; i < 140; i++) {
    const y = Math.random() * size;
    const h = 6 + Math.random() * 24;
    const shade = 170 + Math.floor(Math.random() * 68);
    ctx.fillStyle = `rgba(${shade}, ${shade - 9}, ${shade - 18}, 0.34)`;
    ctx.fillRect(0, y, size, h);

    const hShade = 70 + Math.floor(Math.random() * 130);
    hCtx.fillStyle = `rgba(${hShade}, ${hShade}, ${hShade}, 0.55)`;
    hCtx.fillRect(0, y, size, h);
  }

  // Diagonal rock fractures & craggy grit
  hCtx.strokeStyle = 'rgba(32, 32, 32, 0.6)';
  ctx.strokeStyle = 'rgba(72, 58, 46, 0.38)';
  for (let f = 0; f < 45; f++) {
    let fx = Math.random() * size;
    let fy = Math.random() * size;
    ctx.lineWidth = 1.5 + Math.random() * 2;
    hCtx.lineWidth = 2 + Math.random() * 2.5;
    ctx.beginPath();
    hCtx.beginPath();
    ctx.moveTo(fx, fy);
    hCtx.moveTo(fx, fy);
    for (let s = 0; s < 4; s++) {
      fx += (Math.random() - 0.35) * 65;
      fy += 18 + Math.random() * 38;
      ctx.lineTo(fx, fy);
      hCtx.lineTo(fx, fy);
    }
    ctx.stroke();
    hCtx.stroke();
  }

  for (let i = 0; i < 32000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const sz = 1 + Math.random() * 4;
    const v = 128 + Math.floor(Math.random() * 105);
    ctx.fillStyle = `rgba(${v},${v - 6},${v - 13},0.35)`;
    ctx.fillRect(x, y, sz, sz);

    const hv = 50 + Math.floor(Math.random() * 185);
    hCtx.fillStyle = `rgba(${hv},${hv},${hv},0.55)`;
    hCtx.fillRect(x, y, sz, sz);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(34, 34);
  map.anisotropy = maxAnisotropy;

  const normalMap = heightCanvasToNormalMap(hc, 3.0, 34, 34, maxAnisotropy);

  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(34, 34);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, normalMap, roughnessMap };
}

function createSeaMaps(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const hc = document.createElement('canvas');
  hc.width = size;
  hc.height = size;
  const hCtx = hc.getContext('2d')!;

  ctx.fillStyle = '#1b536b';
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 16 + Math.random() * 58;
    const light = Math.random() > 0.48;
    ctx.fillStyle = light ? 'rgba(138, 194, 212, 0.20)' : 'rgba(14, 52, 70, 0.26)';
    ctx.fillRect(x, y, w, 3);

    hCtx.fillStyle = light ? 'rgba(220, 220, 220, 0.45)' : 'rgba(40, 40, 40, 0.45)';
    hCtx.fillRect(x, y, w, 4);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(44, 44);
  map.anisotropy = maxAnisotropy;

  const normalMap = heightCanvasToNormalMap(hc, 2.2, 44, 44, maxAnisotropy);
  return { map, normalMap };
}

function createBarkMaps(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const hc = document.createElement('canvas');
  hc.width = size;
  hc.height = size;
  const hCtx = hc.getContext('2d')!;

  ctx.fillStyle = '#543f31';
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 180; i++) {
    const x = Math.random() * size;
    const w = 2 + Math.random() * 5;
    const dark = Math.random() > 0.45;
    ctx.fillStyle = dark ? 'rgba(42, 28, 20, 0.55)' : 'rgba(105, 82, 64, 0.42)';
    ctx.fillRect(x, 0, w, size);
    hCtx.fillStyle = dark ? 'rgba(40, 40, 40, 0.65)' : 'rgba(205, 205, 205, 0.55)';
    hCtx.fillRect(x, 0, w, size);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 3);
  map.anisotropy = maxAnisotropy;

  const normalMap = heightCanvasToNormalMap(hc, 2.6, 2, 3, maxAnisotropy);
  return { map, normalMap };
}

function createStartFinishTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const size = 32;
  for (let y = 0; y < 128; y += size) {
    for (let x = 0; x < 512; x += size) {
      const white = ((x / size + y / size) & 1) === 0;
      ctx.fillStyle = white ? '#e2e8f0' : '#18181b';
      ctx.fillRect(x, y, size, size);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createRacingArrowTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(34, 197, 94, 0.8)';
  ctx.beginPath();
  ctx.moveTo(64, 18);
  ctx.lineTo(108, 66);
  ctx.lineTo(86, 66);
  ctx.lineTo(64, 42);
  ctx.lineTo(42, 66);
  ctx.lineTo(20, 66);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function buildRaceTrack(
  renderer: THREE.WebGLRenderer,
  trackId: TrackId = 'coastal'
): TrackData {
  if (trackId === 'machu_picchu') {
    return buildMachuPicchuTrack(renderer);
  }
  if (trackId === 'volcano') {
    return buildVolcanoTrack(renderer);
  }
  if (trackId === 'tron_grid') {
    return buildTronGridTrack(renderer);
  }

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const disposables: Array<{ dispose: () => void }> = [];
  const group = new THREE.Group();

  const trackMath = createTrackMath('coastal');
  const {
    halfWidth,
    totalLength,
    sampleCount,
    samples,
    minimapPoints,
    bounds,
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
    tunnelRange,
    bridgeRange,
    projectPoint,
    getPointAtT,
  } = trackMath;

  // 1. Golden-Hour Sky Dome with Warm Sunset Horizon & Sunlit Clouds
  const skyTex = createGoldenSkyTexture(maxAniso);
  const skyGeo = new THREE.SphereGeometry(1350, 40, 24);
  const skyMat = new THREE.MeshBasicMaterial({
    map: skyTex,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  disposables.push(skyTex, skyGeo, skyMat);
  const skyDomeMesh = new THREE.Mesh(skyGeo, skyMat);
  skyDomeMesh.rotation.y = 0.72; // Align sun glow with directional light direction (-185, 92, 145)
  group.add(skyDomeMesh);

  // 2. Animated Coastal Ocean Sea Plane (PBR Tangent-Space Wave Normals + Clearcoat Sheen)
  const seaMaps = createSeaMaps(maxAniso);
  const seaGeo = new THREE.PlaneGeometry(2900, 2900);
  const seaMat = new THREE.MeshPhysicalMaterial({
    map: seaMaps.map,
    normalMap: seaMaps.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.28,
    metalness: 0.25,
    clearcoat: 0.35,
    clearcoatRoughness: 0.22,
    envMapIntensity: 0.85,
  });
  disposables.push(seaMaps.map, seaMaps.normalMap, seaGeo, seaMat);
  const seaMesh = new THREE.Mesh(seaGeo, seaMat);
  seaMesh.rotation.x = -Math.PI / 2;
  seaMesh.position.y = -1.25;
  group.add(seaMesh);

  // 3. Sculpted Coastal Cliffs, Terracotta Ridges & Mediterranean Scrub Terrain (1024px Normal + Roughness)
  const terrainW = 980;
  const terrainD = 760;
  const segX = 165;
  const segZ = 132;
  const terrainGeo = new THREE.PlaneGeometry(terrainW, terrainD, segX, segZ);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const vertCount = posAttr.count;
  const colors = new Float32Array(vertCount * 3);

  const rockColor = new THREE.Color(0x9e6746);
  const cliffShadowRock = new THREE.Color(0x6c4c38);
  const grassOlive = new THREE.Color(0x5d6934);
  const dryGrass = new THREE.Color(0x827944);
  const shoulderDirt = new THREE.Color(0x7c7163);
  const workColor = new THREE.Color();

  for (let i = 0; i < vertCount; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);

    let minDistSq = Infinity;
    let nearestIdx = 0;
    for (let sIdx = 0; sIdx < sampleCount; sIdx += 4) {
      const s = samples[sIdx];
      const dx = vx - s.x;
      const dz = vz - s.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDistSq) {
        minDistSq = dSq;
        nearestIdx = sIdx;
      }
    }
    for (let off = -3; off <= 3; off++) {
      const idx = (nearestIdx + off + sampleCount) % sampleCount;
      const s = samples[idx];
      const dx = vx - s.x;
      const dz = vz - s.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDistSq) {
        minDistSq = dSq;
        nearestIdx = idx;
      }
    }

    const ns = samples[nearestIdx];
    const dist = Math.sqrt(minDistSq);
    const latSign = (vx - ns.x) * ns.nx + (vz - ns.z) * ns.nz;

    const clearRadius = halfWidth + 3.2;
    let h = -0.22;

    const ridgeNoise = fbm2D(vx * 0.014 + 3.1, vz * 0.014 - 1.7, 4);
    const detailNoise = fbm2D(vx * 0.055 - 2.2, vz * 0.055 + 4.3, 3);

    const isInnerLoop = latSign > 0;
    const inlandBias = THREE.MathUtils.clamp((-vx * 0.35 - vz * 0.45 + 140) / 360, 0, 1);

    if (dist <= clearRadius) {
      h = -0.22;
      workColor.copy(shoulderDirt);
    } else if (dist < clearRadius + 8) {
      const blend = (dist - clearRadius) / 8;
      const smooth = blend * blend * (3 - 2 * blend);
      const sideFactor = latSign < 0 ? 1.0 : 0.65;
      const targetH =
        sideFactor * (1.5 + ridgeNoise * 14 * inlandBias) -
        (latSign > 0 && inlandBias < 0.35 ? 1.8 : 0);
      h = THREE.MathUtils.lerp(-0.22, targetH, smooth);
      workColor.copy(shoulderDirt).lerp(grassOlive, smooth);
    } else {
      const away = dist - clearRadius;
      const cliffRise = Math.min(1, away / 34);
      const strata = Math.sin((vx * 0.03 + vz * 0.02 + ridgeNoise * 4) * 3.5) * 2.2;
      const mountainPeak =
        (ridgeNoise * 58 + detailNoise * 16 + strata) *
        cliffRise *
        (0.32 + inlandBias * 0.95);

      if (isInnerLoop) {
        const innerWeight = Math.min(1, away / 24);
        h = innerWeight * (4.5 + ridgeNoise * 38 + detailNoise * 9);
      } else if (inlandBias > 0.25 || vz < 80) {
        h = 3.5 + mountainPeak * 1.15;
      } else {
        const seaDrop = Math.min(1, away / 22);
        h = THREE.MathUtils.lerp(-0.2, -2.1 + detailNoise * 0.6, seaDrop);
      }

      const rockMix = THREE.MathUtils.clamp((h - 4) / 24 + (detailNoise - 0.45) * 0.6, 0, 1);
      workColor.copy(grassOlive).lerp(dryGrass, detailNoise * 0.8);
      workColor.lerp(rockColor, rockMix);
      if (ridgeNoise < 0.45) {
        workColor.lerp(cliffShadowRock, 0.25);
      }
    }

    const edgeDist = Math.max(Math.abs(vx) / (terrainW * 0.5), Math.abs(vz) / (terrainD * 0.5));
    if (edgeDist > 0.86) {
      const f = (edgeDist - 0.86) / 0.14;
      h = THREE.MathUtils.lerp(h, -3.0, f);
    }

    posAttr.setY(i, h);
    colors[i * 3] = workColor.r;
    colors[i * 3 + 1] = workColor.g;
    colors[i * 3 + 2] = workColor.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const cliffMaps = createCliffDetailMaps(maxAniso);
  const terrainMat = new THREE.MeshStandardMaterial({
    map: cliffMaps.map,
    normalMap: cliffMaps.normalMap,
    normalScale: new THREE.Vector2(1.45, 1.45),
    roughnessMap: cliffMaps.roughnessMap,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
  });
  disposables.push(
    terrainGeo,
    cliffMaps.map,
    cliffMaps.normalMap,
    cliffMaps.roughnessMap,
    terrainMat
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = true;
  group.add(terrainMesh);

  // Distant Coastal Headlands Across the Sea
  const headlandGeo = new THREE.ConeGeometry(165, 92, 9);
  const headlandMat = new THREE.MeshStandardMaterial({
    color: 0x86786e,
    roughness: 0.95,
    metalness: 0.0,
  });
  disposables.push(headlandGeo, headlandMat);
  const headlandInst = new THREE.InstancedMesh(headlandGeo, headlandMat, 18);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2;
    const rad = 760 + (i % 3) * 85;
    const hScale = 0.75 + ((i * 29) % 10) * 0.09;
    dummy.position.set(Math.cos(ang) * rad, 28 * hScale - 6, Math.sin(ang) * rad);
    dummy.rotation.set(0, ang * 1.7, 0);
    dummy.scale.set(1.4 + (i % 2) * 0.45, hScale, 1.15);
    dummy.updateMatrix();
    headlandInst.setMatrixAt(i, dummy.matrix);
  }
  headlandInst.instanceMatrix.needsUpdate = true;
  headlandInst.computeBoundingSphere();
  group.add(headlandInst);

  // 4. Ribbon Builder Helper
  function buildRibbon(
    innerOffset: number,
    outerOffset: number,
    yLow: number,
    yHigh: number,
    uRepeatV: number
  ): THREE.BufferGeometry {
    const segs = sampleCount;
    const positions = new Float32Array((segs + 1) * 2 * 3);
    const uvs = new Float32Array((segs + 1) * 2 * 2);
    const indices: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const s = samples[i % sampleCount];
      const vCoord = (i / segs) * uRepeatV;

      const x0 = s.x + s.nx * innerOffset;
      const z0 = s.z + s.nz * innerOffset;
      const x1 = s.x + s.nx * outerOffset;
      const z1 = s.z + s.nz * outerOffset;

      const idx = i * 2;
      positions[idx * 3] = x0;
      positions[idx * 3 + 1] = yLow;
      positions[idx * 3 + 2] = z0;

      positions[(idx + 1) * 3] = x1;
      positions[(idx + 1) * 3 + 1] = yHigh;
      positions[(idx + 1) * 3 + 2] = z1;

      uvs[idx * 2] = 0;
      uvs[idx * 2 + 1] = vCoord;
      uvs[(idx + 1) * 2] = 1;
      uvs[(idx + 1) * 2 + 1] = vCoord;

      if (i < segs) {
        const a = idx;
        const b = idx + 1;
        const c = idx + 2;
        const d = idx + 3;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  // Main Photorealistic 1024px Weathered Asphalt Highway (Tangent-Space Normal + Roughness + Specular Sunset Sheen)
  const asphaltMaps = createRealisticAsphaltMaps(maxAniso);
  const roadGeo = buildRibbon(-halfWidth, halfWidth, 0, 0, totalLength / 22);
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltMaps.map,
    normalMap: asphaltMaps.normalMap,
    normalScale: new THREE.Vector2(0.82, 0.82),
    roughnessMap: asphaltMaps.roughnessMap,
    roughness: 0.92,
    metalness: 0.02,
    envMapIntensity: 0.35,
  });
  disposables.push(
    asphaltMaps.map,
    asphaltMaps.normalMap,
    asphaltMaps.roughnessMap,
    roadGeo,
    roadMat
  );
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // Subtle Asphalt Shoulder Gravel Apron with Terrain Detail Normal
  const shoulderMat = new THREE.MeshStandardMaterial({
    color: 0x5c5850,
    normalMap: cliffMaps.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.94,
    metalness: 0.0,
  });
  const leftShoulderGeo = buildRibbon(-halfWidth - 2.4, -halfWidth, -0.02, -0.02, 1);
  const rightShoulderGeo = buildRibbon(halfWidth, halfWidth + 2.4, -0.02, -0.02, 1);
  disposables.push(shoulderMat, leftShoulderGeo, rightShoulderGeo);
  const leftSh = new THREE.Mesh(leftShoulderGeo, shoulderMat);
  const rightSh = new THREE.Mesh(rightShoulderGeo, shoulderMat);
  leftSh.receiveShadow = true;
  rightSh.receiveShadow = true;
  group.add(leftSh, rightSh);

  // Realistic Metallic W-Beam Highway Guardrails + Galvanized Posts
  const railMaps = createGuardrailMaps(maxAniso);
  const guardrailMat = new THREE.MeshStandardMaterial({
    map: railMaps.map,
    normalMap: railMaps.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    metalness: 0.86,
    roughness: 0.24,
    side: THREE.DoubleSide,
    envMapIntensity: 1.5,
  });
  const leftBeamGeo = buildRibbon(-halfWidth - 0.95, -halfWidth - 0.95, 0.52, 0.96, totalLength / 8);
  const rightBeamGeo = buildRibbon(halfWidth + 0.95, halfWidth + 0.95, 0.52, 0.96, totalLength / 8);
  disposables.push(railMaps.map, railMaps.normalMap, guardrailMat, leftBeamGeo, rightBeamGeo);

  const leftBeam = new THREE.Mesh(leftBeamGeo, guardrailMat);
  const rightBeam = new THREE.Mesh(rightBeamGeo, guardrailMat);
  leftBeam.castShadow = true;
  leftBeam.receiveShadow = true;
  rightBeam.castShadow = true;
  rightBeam.receiveShadow = true;
  group.add(leftBeam, rightBeam);

  // Guardrail Steel I-Beam Posts around the entire circuit
  const postGeo = new THREE.BoxGeometry(0.16, 1.0, 0.16);
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    metalness: 0.76,
    roughness: 0.38,
  });
  disposables.push(postGeo, postMat);

  const postStride = 6;
  const postCount = Math.floor(sampleCount / postStride) * 2;
  const postsInst = new THREE.InstancedMesh(postGeo, postMat, postCount);
  postsInst.castShadow = true;
  postsInst.receiveShadow = true;
  let pIdx = 0;
  for (let i = 0; i < sampleCount && pIdx + 1 < postCount; i += postStride) {
    const s = samples[i];
    const yaw = Math.atan2(s.tx, s.tz);
    for (const side of [-1, 1]) {
      const dist = side * (halfWidth + 1.08);
      dummy.position.set(s.x + s.nx * dist, 0.48, s.z + s.nz * dist);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postsInst.setMatrixAt(pIdx++, dummy.matrix);
    }
  }
  postsInst.instanceMatrix.needsUpdate = true;
  postsInst.computeBoundingSphere();
  group.add(postsInst);

  // Subtle Green Dynamic Racing-Line Guide Chevrons on the Asphalt
  const arrowTex = createRacingArrowTexture(maxAniso);
  const arrowGeo = new THREE.PlaneGeometry(2.6, 2.2);
  const arrowMat = new THREE.MeshBasicMaterial({
    map: arrowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  disposables.push(arrowTex, arrowGeo, arrowMat);

  const arrowIndices: number[] = [];
  for (let i = 10; i < sampleCount; i += 8) {
    const sPrev = samples[(i - 4 + sampleCount) % sampleCount];
    const sNext = samples[(i + 4) % sampleCount];
    const cross = sPrev.tx * sNext.tz - sPrev.tz * sNext.tx;
    if (Math.abs(cross) > 0.035) {
      arrowIndices.push(i);
    }
  }
  if (arrowIndices.length > 0) {
    const arrowInst = new THREE.InstancedMesh(arrowGeo, arrowMat, arrowIndices.length);
    for (let k = 0; k < arrowIndices.length; k++) {
      const s = samples[arrowIndices[k]];
      const yaw = Math.atan2(s.tx, s.tz);
      dummy.position.set(s.x + s.nx * 5.2, 0.022, s.z + s.nz * 5.2);
      dummy.rotation.set(-Math.PI / 2, 0, yaw);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      arrowInst.setMatrixAt(k, dummy.matrix);
    }
    arrowInst.instanceMatrix.needsUpdate = true;
    arrowInst.computeBoundingSphere();
    group.add(arrowInst);
  }

  // Start / Finish Line Strip + Clean Realistic Timing Arch + 3D Semáforo
  const s0 = samples[0];
  const startYaw = Math.atan2(s0.tx, s0.tz);
  const finishTex = createStartFinishTexture(maxAniso);
  disposables.push(finishTex);
  const finishStripGeo = new THREE.PlaneGeometry(halfWidth * 2, 4.2);
  const finishStripMat = new THREE.MeshStandardMaterial({
    map: finishTex,
    roughness: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  disposables.push(finishStripGeo, finishStripMat);
  const finishStrip = new THREE.Mesh(finishStripGeo, finishStripMat);
  finishStrip.rotation.x = -Math.PI / 2;
  finishStrip.rotation.z = startYaw;
  finishStrip.position.set(s0.x, 0.025, s0.z);
  finishStrip.receiveShadow = true;
  group.add(finishStrip);

  const gantry = new THREE.Group();
  gantry.position.set(s0.x, 0, s0.z);
  gantry.rotation.y = startYaw;
  const pillarGeo = new THREE.CylinderGeometry(0.42, 0.48, 9.2, 12);
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.82,
    roughness: 0.28,
  });
  const bannerGeo = new THREE.BoxGeometry(halfWidth * 2 + 3.8, 1.85, 1.1);
  const bannerMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.45,
    metalness: 0.35,
  });
  const bannerCheckGeo = new THREE.PlaneGeometry(halfWidth * 2 + 3.4, 1.4);
  const bannerCheckMat = new THREE.MeshStandardMaterial({
    map: finishTex,
    roughness: 0.5,
    side: THREE.DoubleSide,
  });
  disposables.push(pillarGeo, pillarMat, bannerGeo, bannerMat, bannerCheckGeo, bannerCheckMat);

  const leftPillar = new THREE.Mesh(pillarGeo, pillarMat);
  leftPillar.position.set(-(halfWidth + 1.8), 4.6, 0);
  leftPillar.castShadow = true;
  const rightPillar = new THREE.Mesh(pillarGeo, pillarMat);
  rightPillar.position.set(halfWidth + 1.8, 4.6, 0);
  rightPillar.castShadow = true;
  const topBanner = new THREE.Mesh(bannerGeo, bannerMat);
  topBanner.position.set(0, 8.8, 0);
  topBanner.castShadow = true;
  const frontCheck = new THREE.Mesh(bannerCheckGeo, bannerCheckMat);
  frontCheck.position.set(0, 8.8, -0.57);
  const backCheck = new THREE.Mesh(bannerCheckGeo, bannerCheckMat);
  backCheck.position.set(0, 8.8, 0.57);
  gantry.add(leftPillar, rightPillar, topBanner, frontCheck, backCheck);

  // 3D Overhead Race-Start Semáforo (Red -> Amber -> Green pods facing starting grid -Z)
  const signalBoxGeo = new THREE.BoxGeometry(7.2, 1.85, 0.85);
  const signalBoxMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.78,
    roughness: 0.32,
  });
  const lensGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.22, 20);
  lensGeo.rotateX(Math.PI / 2);

  const redLensMat = new THREE.MeshStandardMaterial({
    color: 0x3b0a0a,
    emissive: 0xef4444,
    emissiveIntensity: 0.08,
    roughness: 0.2,
  });
  const amberLensMat = new THREE.MeshStandardMaterial({
    color: 0x422a05,
    emissive: 0xfacc15,
    emissiveIntensity: 0.08,
    roughness: 0.2,
  });
  const greenLensMat = new THREE.MeshStandardMaterial({
    color: 0x052e16,
    emissive: 0x22c55e,
    emissiveIntensity: 0.08,
    roughness: 0.2,
  });
  disposables.push(
    signalBoxGeo,
    signalBoxMat,
    lensGeo,
    redLensMat,
    amberLensMat,
    greenLensMat
  );

  const signalHousing = new THREE.Mesh(signalBoxGeo, signalBoxMat);
  signalHousing.position.set(0, 7.1, -0.45);
  signalHousing.castShadow = true;
  gantry.add(signalHousing);

  const redLens = new THREE.Mesh(lensGeo, redLensMat);
  redLens.position.set(-2.1, 7.1, -0.84);
  const amberLens = new THREE.Mesh(lensGeo, amberLensMat);
  amberLens.position.set(0, 7.1, -0.84);
  const greenLens = new THREE.Mesh(lensGeo, greenLensMat);
  greenLens.position.set(2.1, 7.1, -0.84);
  gantry.add(redLens, amberLens, greenLens);

  function setTrafficLightStage(stage: 'off' | 'red' | 'amber' | 'green'): void {
    redLensMat.emissiveIntensity = stage === 'red' ? 3.6 : 0.08;
    redLensMat.color.setHex(stage === 'red' ? 0xff4d4d : 0x3b0a0a);

    amberLensMat.emissiveIntensity = stage === 'amber' ? 3.6 : 0.08;
    amberLensMat.color.setHex(stage === 'amber' ? 0xfef08a : 0x422a05);

    greenLensMat.emissiveIntensity = stage === 'green' ? 3.8 : 0.08;
    greenLensMat.color.setHex(stage === 'green' ? 0x4ade80 : 0x052e16);
  }

  group.add(gantry);

  // 5. Roadside Utility Power Poles & Sagging Overhead Wires along Cliffside
  const barkMaps = createBarkMaps(maxAniso);
  const poleGeo = new THREE.CylinderGeometry(0.16, 0.22, 12.5, 8);
  const poleCrossGeo = new THREE.BoxGeometry(2.6, 0.16, 0.16);
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x624d3d,
    map: barkMaps.map,
    normalMap: barkMaps.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.9,
  });
  disposables.push(barkMaps.map, barkMaps.normalMap, poleGeo, poleCrossGeo, poleMat);

  const poleStride = 36;
  const polePoints: THREE.Vector3[] = [];
  for (let i = 12; i < sampleCount; i += poleStride) {
    const s = samples[i];
    const px = s.x - s.nx * (halfWidth + 4.4);
    const pz = s.z - s.nz * (halfWidth + 4.4);
    polePoints.push(new THREE.Vector3(px, 0, pz));
  }

  const polesInst = new THREE.InstancedMesh(poleGeo, poleMat, polePoints.length);
  const crossInst = new THREE.InstancedMesh(poleCrossGeo, poleMat, polePoints.length);
  polesInst.castShadow = true;

  const wirePositions: number[] = [];
  for (let i = 0; i < polePoints.length; i++) {
    const p = polePoints[i];
    const next = polePoints[(i + 1) % polePoints.length];
    const yaw = Math.atan2(next.x - p.x, next.z - p.z);

    dummy.position.set(p.x, 6.1, p.z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    polesInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(p.x, 11.4, p.z);
    dummy.updateMatrix();
    crossInst.setMatrixAt(i, dummy.matrix);

    const spanDist = p.distanceTo(next);
    if (spanDist < 85) {
      for (const wireSide of [-1.05, 1.05]) {
        const rightX = Math.cos(yaw) * wireSide;
        const rightZ = -Math.sin(yaw) * wireSide;
        const nextYaw = Math.atan2(
          polePoints[(i + 2) % polePoints.length].x - next.x,
          polePoints[(i + 2) % polePoints.length].z - next.z
        );
        const nRightX = Math.cos(nextYaw) * wireSide;
        const nRightZ = -Math.sin(nextYaw) * wireSide;

        const segs = 6;
        for (let w = 0; w < segs; w++) {
          const u0 = w / segs;
          const u1 = (w + 1) / segs;
          const sag0 = 4 * 1.45 * u0 * (1 - u0);
          const sag1 = 4 * 1.45 * u1 * (1 - u1);

          wirePositions.push(
            THREE.MathUtils.lerp(p.x + rightX, next.x + nRightX, u0),
            11.35 - sag0,
            THREE.MathUtils.lerp(p.z + rightZ, next.z + nRightZ, u0),
            THREE.MathUtils.lerp(p.x + rightX, next.x + nRightX, u1),
            11.35 - sag1,
            THREE.MathUtils.lerp(p.z + rightZ, next.z + nRightZ, u1)
          );
        }
      }
    }
  }
  polesInst.instanceMatrix.needsUpdate = true;
  crossInst.instanceMatrix.needsUpdate = true;
  polesInst.computeBoundingSphere();
  crossInst.computeBoundingSphere();
  group.add(polesInst, crossInst);

  if (wirePositions.length > 0) {
    const wireGeo = new THREE.BufferGeometry();
    wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wirePositions, 3));
    const wireMat = new THREE.LineBasicMaterial({
      color: 0x1e293b,
      transparent: true,
      opacity: 0.72,
    });
    disposables.push(wireGeo, wireMat);
    group.add(new THREE.LineSegments(wireGeo, wireMat));
  }

  // 6. Coastal Mediterranean Villas with Warm Sunset Lit Windows & Terracotta Roofs
  const villaWallGeo = new THREE.BoxGeometry(10, 7.2, 8.5);
  const villaWallMat = new THREE.MeshStandardMaterial({
    color: 0xd9a79c,
    normalMap: cliffMaps.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.85,
  });
  const villaBaseGeo = new THREE.BoxGeometry(11.2, 3.6, 9.6);
  const villaBaseMat = new THREE.MeshStandardMaterial({
    color: 0xbcb7ae,
    normalMap: cliffMaps.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.92,
  });
  const villaRoofGeo = new THREE.ConeGeometry(7.9, 3.2, 4);
  const villaRoofMat = new THREE.MeshStandardMaterial({ color: 0x9b4d3a, roughness: 0.78 });
  const windowGeo = new THREE.BoxGeometry(1.1, 1.4, 0.16);
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0xfcd34d,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.65,
    roughness: 0.2,
    metalness: 0.4,
  });
  disposables.push(
    villaWallGeo,
    villaWallMat,
    villaBaseGeo,
    villaBaseMat,
    villaRoofGeo,
    villaRoofMat,
    windowGeo,
    windowMat
  );

  for (const [tSpot, sideDist] of [
    [0.08, halfWidth + 14],
    [0.52, -(halfWidth + 15)],
    [0.78, halfWidth + 16],
  ] as const) {
    const pt = samples[Math.floor(tSpot * sampleCount)];
    const vx = pt.x + pt.nx * sideDist;
    const vz = pt.z + pt.nz * sideDist;
    const villa = new THREE.Group();
    const base = new THREE.Mesh(villaBaseGeo, villaBaseMat);
    base.position.y = 1.6;
    base.castShadow = true;
    base.receiveShadow = true;
    const upper = new THREE.Mesh(villaWallGeo, villaWallMat);
    upper.position.y = 6.6;
    upper.castShadow = true;
    upper.receiveShadow = true;
    const roof = new THREE.Mesh(villaRoofGeo, villaRoofMat);
    roof.position.y = 11.7;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    villa.add(base, upper, roof);

    for (const wx of [-2.4, 0, 2.4]) {
      const win = new THREE.Mesh(windowGeo, windowMat);
      win.position.set(wx, 7.1, 4.3);
      const winB = new THREE.Mesh(windowGeo, windowMat);
      winB.position.set(wx, 7.1, -4.3);
      villa.add(win, winB);
    }

    villa.position.set(vx, 0.2, vz);
    villa.rotation.y = Math.atan2(pt.tx, pt.tz);
    group.add(villa);
  }

  // 7. Instanced Craggy Limestone Boulders along Cliff Toes & Coastal Verges
  const boulderGeo = new THREE.DodecahedronGeometry(1.7, 1);
  const bPos = boulderGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < bPos.count; i++) {
    const bx = bPos.getX(i);
    const by = bPos.getY(i);
    const bz = bPos.getZ(i);
    const disp = 0.78 + hash2D(bx * 3.1 + by * 1.7, bz * 2.9) * 0.42;
    bPos.setXYZ(i, bx * disp, by * disp * 0.75, bz * disp);
  }
  boulderGeo.computeVertexNormals();
  const boulderMat = new THREE.MeshStandardMaterial({
    color: 0x8f6b53,
    map: cliffMaps.map,
    normalMap: cliffMaps.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughness: 0.94,
  });
  disposables.push(boulderGeo, boulderMat);

  const boulderSpots: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];
  for (let attempt = 0; attempt < 900 && boulderSpots.length < 96; attempt++) {
    const rx = (Math.random() - 0.5) * 700;
    const rz = (Math.random() - 0.5) * 480;
    let minDistSq = Infinity;
    for (let j = 0; j < sampleCount; j += 5) {
      const s = samples[j];
      const dx = rx - s.x;
      const dz = rz - s.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDistSq) minDistSq = dSq;
    }
    if (
      minDistSq > (halfWidth + 4.8) * (halfWidth + 4.8) &&
      minDistSq < (halfWidth + 32) * (halfWidth + 32)
    ) {
      const away = Math.sqrt(minDistSq) - (halfWidth + 3.2);
      boulderSpots.push({
        x: rx,
        y: Math.max(-0.4, away * 0.14 - 0.35),
        z: rz,
        s: 0.65 + Math.random() * 1.35,
        r: Math.random() * Math.PI * 2,
      });
    }
  }
  if (boulderSpots.length > 0) {
    const boulderInst = new THREE.InstancedMesh(boulderGeo, boulderMat, boulderSpots.length);
    boulderInst.castShadow = true;
    boulderInst.receiveShadow = true;
    const bPalette = [0x92684e, 0x7c6554, 0xa27456, 0x6f5a4a];
    const bTint = new THREE.Color();
    for (let i = 0; i < boulderSpots.length; i++) {
      const b = boulderSpots[i];
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(b.r * 0.3, b.r, b.r * 0.2);
      dummy.scale.set(b.s * 1.2, b.s * 0.78, b.s);
      dummy.updateMatrix();
      boulderInst.setMatrixAt(i, dummy.matrix);
      bTint.setHex(bPalette[i % bPalette.length]);
      boulderInst.setColorAt(i, bTint);
    }
    boulderInst.instanceMatrix.needsUpdate = true;
    if (boulderInst.instanceColor) boulderInst.instanceColor.needsUpdate = true;
    boulderInst.computeBoundingSphere();
    group.add(boulderInst);
  }

  // 8. Realistic Mediterranean Pine Trees & Coastal Olive Shrubs (Bark Normal Map + 4-Tier Foliage)
  const treeSpots: Array<{ x: number; z: number; y: number }> = [];
  for (let attempt = 0; attempt < 1200 && treeSpots.length < 128; attempt++) {
    const rx = (Math.random() - 0.5) * 680;
    const rz = (Math.random() - 0.5) * 460;

    let minDistSq = Infinity;
    let nearestLat = 0;
    for (let j = 0; j < sampleCount; j += 4) {
      const s = samples[j];
      const dx = rx - s.x;
      const dz = rz - s.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDistSq) {
        minDistSq = dSq;
        nearestLat = dx * s.nx + dz * s.nz;
      }
    }

    if (
      minDistSq > (halfWidth + 7.2) * (halfWidth + 7.2) &&
      minDistSq < (halfWidth + 58) * (halfWidth + 58)
    ) {
      const away = Math.sqrt(minDistSq) - (halfWidth + 3.2);
      const estY = nearestLat < 0 ? Math.min(10, away * 0.28) : Math.min(8, away * 0.22);
      treeSpots.push({ x: rx, z: rz, y: estY });
    }
  }

  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.5, 6.4, 8);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x624a38,
    map: barkMaps.map,
    normalMap: barkMaps.normalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.94,
  });
  const foliageGeo = new THREE.IcosahedronGeometry(2.5, 1);
  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
  });
  disposables.push(trunkGeo, trunkMat, foliageGeo, foliageMat);

  const treeCount = treeSpots.length;
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const canopies = new THREE.InstancedMesh(foliageGeo, foliageMat, treeCount * 4);
  trunks.castShadow = true;
  trunks.receiveShadow = true;
  canopies.castShadow = true;
  canopies.receiveShadow = true;

  const foliagePalette = [0x3d5529, 0x4b6632, 0x2f4421, 0x5c723a];
  const tint = new THREE.Color();

  for (let i = 0; i < treeCount; i++) {
    const spot = treeSpots[i];
    const scale = 0.78 + Math.random() * 0.68;
    const rotY = Math.random() * Math.PI * 2;
    const lean = (Math.random() - 0.5) * 0.14;

    dummy.position.set(spot.x, spot.y + 3.0 * scale - 0.4, spot.z);
    dummy.rotation.set(lean, rotY, lean * 0.7);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    const clusters: Array<[number, number, number, number]> = [
      [0, 6.5, 0, 1.28],
      [-1.3, 5.6, 0.9, 0.94],
      [1.4, 5.8, -0.8, 0.96],
      [0.3, 7.1, 0.8, 0.8],
    ];
    clusters.forEach(([ox, oy, oz, cScale], cIdx) => {
      const rxOff = ox * Math.cos(rotY) - oz * Math.sin(rotY);
      const rzOff = ox * Math.sin(rotY) + oz * Math.cos(rotY);
      dummy.position.set(spot.x + rxOff * scale, spot.y + oy * scale, spot.z + rzOff * scale);
      dummy.rotation.set(cIdx * 0.3, rotY + cIdx, 0);
      dummy.scale.set(scale * cScale * 1.18, scale * cScale * 0.58, scale * cScale * 1.18);
      dummy.updateMatrix();
      const idx = i * 4 + cIdx;
      canopies.setMatrixAt(idx, dummy.matrix);
      tint.setHex(foliagePalette[(i + cIdx) % foliagePalette.length]);
      canopies.setColorAt(idx, tint);
    });
  }
  trunks.instanceMatrix.needsUpdate = true;
  canopies.instanceMatrix.needsUpdate = true;
  if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  canopies.computeBoundingSphere();
  group.add(trunks, canopies);

  // Low Mediterranean Coastal Olive Shrubs near road embankments
  const shrubGeo = new THREE.IcosahedronGeometry(1.15, 1);
  const shrubMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
  });
  disposables.push(shrubGeo, shrubMat);
  const shrubCount = 130;
  const shrubs = new THREE.InstancedMesh(shrubGeo, shrubMat, shrubCount);
  shrubs.castShadow = true;
  shrubs.receiveShadow = true;
  let shIdx = 0;
  for (let i = 0; i < shrubCount; i++) {
    const s = samples[Math.floor((i / shrubCount) * sampleCount)];
    const side = i % 2 === 0 ? -1 : 1;
    const dist = side * (halfWidth + 4.2 + (i % 5) * 1.6);
    dummy.position.set(s.x + s.nx * dist, 0.35 + (i % 3) * 0.22, s.z + s.nz * dist);
    dummy.rotation.set(0, i * 1.1, 0);
    const sc = 0.7 + (i % 4) * 0.28;
    dummy.scale.set(sc * 1.35, sc * 0.72, sc * 1.15);
    dummy.updateMatrix();
    shrubs.setMatrixAt(shIdx, dummy.matrix);
    tint.setHex(foliagePalette[(i + 1) % foliagePalette.length]);
    shrubs.setColorAt(shIdx, tint);
    shIdx++;
  }
  shrubs.instanceMatrix.needsUpdate = true;
  if (shrubs.instanceColor) shrubs.instanceColor.needsUpdate = true;
  shrubs.computeBoundingSphere();
  group.add(shrubs);

  function updateEnvironment(dt: number, _elapsed = 0, _gateBroken = false): void {
    seaMaps.map.offset.x = (seaMaps.map.offset.x + dt * 0.011) % 1;
    seaMaps.normalMap.offset.x = (seaMaps.normalMap.offset.x + dt * 0.015) % 1;
    seaMaps.normalMap.offset.y = (seaMaps.normalMap.offset.y + dt * 0.009) % 1;
  }

  return {
    trackId: 'coastal',
    halfWidth,
    totalLength,
    samples,
    minimapPoints,
    bounds,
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
    tunnelRange,
    bridgeRange,
    group,
    disposables,
    projectPoint,
    getPointAtT,
    setTrafficLightStage,
    updateEnvironment,
  };
}
