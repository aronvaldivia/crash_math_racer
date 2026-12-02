import * as THREE from 'three';
import { buildLavaGolemBoss } from './golemBossMesh';
import { heightCanvasToNormalMap } from './pbrTextures';
import type { TrackData } from './track';
import {
  createTrackMath,
  getGeyserState,
  getRockfallPose,
  type GolemViewSnapshot,
} from './trackMath';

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

function createVolcanoSkyTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#09050c');
  grad.addColorStop(0.22, '#1c0b16');
  grad.addColorStop(0.39, '#5e1714');
  grad.addColorStop(0.49, '#c2410c');
  grad.addColorStop(0.54, '#fb923c');
  grad.addColorStop(0.60, '#5a160e');
  grad.addColorStop(1.0, '#160706');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Glowing volcanic ember ash clouds
  for (let i = 0; i < 120; i++) {
    const cx = Math.random() * 1024;
    const cy = 95 + Math.random() * 145;
    const rx = 42 + Math.random() * 105;
    const ry = 10 + Math.random() * 24;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const cGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    const alpha = 0.14 + Math.random() * 0.2;
    cGrad.addColorStop(0, `rgba(251, 146, 60, ${alpha})`);
    cGrad.addColorStop(0.55, `rgba(124, 45, 18, ${alpha * 0.55})`);
    cGrad.addColorStop(1, 'rgba(67, 20, 7, 0)');
    ctx.fillStyle = cGrad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Faint ember sparks in upper sky
  for (let i = 0; i < 180; i++) {
    const sx = Math.random() * 1024;
    const sy = 18 + Math.random() * 180;
    ctx.fillStyle =
      Math.random() > 0.45 ? 'rgba(253, 186, 116, 0.55)' : 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(sx, sy, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createBasaltRoadMaps(maxAnisotropy: number): {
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

  // Dark volcanic basalt surface with warm ember edge strips for high visibility
  ctx.fillStyle = '#252124';
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#dcdcdc';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 52000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const sz = Math.random() < 0.72 ? 2 : 3;
    const v = 24 + Math.floor(Math.random() * 40);
    ctx.fillStyle = `rgb(${v + 8}, ${v + 2}, ${v + 4})`;
    ctx.fillRect(x, y, sz, sz);

    const hv = 75 + Math.floor(Math.random() * 120);
    hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hCtx.fillRect(x, y, sz, sz);
  }

  // Subtle molten glowing hairline fissures near edges
  ctx.strokeStyle = 'rgba(249, 115, 22, 0.34)';
  ctx.lineWidth = 2.5;
  hCtx.strokeStyle = '#303030';
  hCtx.lineWidth = 3;
  for (let c = 0; c < 12; c++) {
    let cx = c % 2 === 0 ? 45 + Math.random() * 165 : size - 210 + Math.random() * 165;
    let cy = Math.random() * size;
    ctx.beginPath();
    hCtx.beginPath();
    ctx.moveTo(cx, cy);
    hCtx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (Math.random() - 0.5) * 42;
      cy += 24 + Math.random() * 44;
      ctx.lineTo(cx, cy);
      hCtx.lineTo(cx, cy);
    }
    ctx.stroke();
    hCtx.stroke();
  }

  // Bright amber/white lane markings so the dark basalt track reads crisply at high speed
  ctx.fillStyle = 'rgba(251, 146, 60, 0.92)';
  ctx.fillRect(24, 0, 14, size);
  ctx.fillRect(size - 38, 0, 14, size);

  ctx.fillStyle = 'rgba(253, 224, 71, 0.78)';
  for (let y = 24; y < size; y += 256) {
    ctx.fillRect(504, y, 16, 128);
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const normalMap = heightCanvasToNormalMap(hCanvas, 2.3, 1, 1, maxAnisotropy);
  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, normalMap, roughnessMap };
}

function createObsidianWallMaps(
  maxAnisotropy: number,
  repX = 4,
  repY = 2
): {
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

  ctx.fillStyle = '#18141c';
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#282828';
  hCtx.fillRect(0, 0, size, size);

  const rows = 8;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    let x = (r % 2) * -32;
    while (x < size) {
      const bw = 54 + Math.floor(Math.random() * 58);
      const bh = rowH - 5;
      const v = 32 + Math.floor(Math.random() * 34);
      ctx.fillStyle = `rgb(${v + 12}, ${v + 4}, ${v + 8})`;
      ctx.fillRect(x + 2, r * rowH + 2, bw - 4, bh);

      if (Math.random() < 0.26) {
        ctx.fillStyle = 'rgba(249, 115, 22, 0.42)';
        ctx.fillRect(x + 2, r * rowH + 2, bw - 4, 4);
      }

      const hv = 160 + Math.floor(Math.random() * 75);
      hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hCtx.fillRect(x + 3, r * rowH + 3, bw - 6, bh - 2);
      x += bw;
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repX, repY);
  map.anisotropy = maxAnisotropy;

  const normalMap = heightCanvasToNormalMap(hc, 2.7, repX, repY, maxAnisotropy);
  return { map, normalMap };
}

function createMoltenLavaTexture(maxAnisotropy: number, rep = 22): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#9a1e08';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 650; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 8 + Math.random() * 34;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    if (Math.random() > 0.35) {
      g.addColorStop(0, 'rgba(254, 240, 138, 0.85)');
      g.addColorStop(0.45, 'rgba(249, 115, 22, 0.65)');
      g.addColorStop(1, 'rgba(154, 30, 8, 0)');
    } else {
      g.addColorStop(0, 'rgba(38, 15, 12, 0.85)');
      g.addColorStop(1, 'rgba(38, 15, 12, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rep, rep);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createLavaWaterfallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0.0, 'rgba(154, 30, 8, 0.35)');
  grad.addColorStop(0.25, 'rgba(249, 115, 22, 0.88)');
  grad.addColorStop(0.5, 'rgba(254, 240, 138, 0.96)');
  grad.addColorStop(0.75, 'rgba(249, 115, 22, 0.88)');
  grad.addColorStop(1.0, 'rgba(154, 30, 8, 0.35)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  for (let i = 0; i < 360; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 512;
    const h = 24 + Math.random() * 68;
    ctx.fillStyle = Math.random() > 0.35 ? 'rgba(254, 240, 138, 0.65)' : 'rgba(67, 20, 7, 0.45)';
    ctx.fillRect(x, y, 4, h);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createBoostChevronTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 512);

  ctx.fillStyle = 'rgba(28, 12, 8, 0.78)';
  ctx.fillRect(16, 12, 224, 488);
  ctx.strokeStyle = '#f97316';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 16, 216, 480);

  const colors = ['#f97316', '#facc15', '#fef08a'];
  for (let i = 0; i < 3; i++) {
    const cy = 385 - i * 130;
    ctx.strokeStyle = colors[i];
    ctx.lineWidth = 24;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(52, cy + 54);
    ctx.lineTo(128, cy);
    ctx.lineTo(204, cy + 54);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createVolcanoShortcutSignTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#431407';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#fb923c';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 176);

  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 58px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('← ATAJO CRÁTER', 256, 72);

  ctx.fillStyle = '#fdba74';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('ROMPE PUERTAS CON PODER', 256, 138);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createThermalWaterMaps(maxAnisotropy: number): {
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

  ctx.fillStyle = '#0e7490';
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1400; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 18 + Math.random() * 54;
    const bright = Math.random() > 0.45;
    ctx.fillStyle = bright ? 'rgba(165, 243, 252, 0.36)' : 'rgba(8, 51, 68, 0.28)';
    ctx.fillRect(x, y, w, 3);
    hCtx.fillStyle = bright ? 'rgba(225,225,225,0.48)' : 'rgba(35,35,35,0.48)';
    hCtx.fillRect(x, y, w, 4);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 4);
  map.anisotropy = maxAnisotropy;

  const normalMap = heightCanvasToNormalMap(hc, 2.2, 3, 4, maxAnisotropy);
  return { map, normalMap };
}

function createAshTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#44403c';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 2 + Math.random() * 7;
    ctx.fillStyle =
      Math.random() > 0.42
        ? 'rgba(28, 25, 23, 0.48)'
        : Math.random() > 0.12
          ? 'rgba(120, 113, 108, 0.4)'
          : 'rgba(249, 115, 22, 0.35)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createFinishTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const cols = 16;
  const rows = 4;
  const cw = canvas.width / cols;
  const ch = canvas.height / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#18181b';
      ctx.fillRect(c * cw, r * ch, cw, ch);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createWarningSignTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f97316';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 112, 112);
  ctx.fillStyle = '#18181b';
  ctx.font = 'bold 82px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('!', 64, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createFireDoorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#291513';
  ctx.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x += 42) {
    ctx.fillStyle = x % 84 === 0 ? '#451a14' : '#331612';
    ctx.fillRect(x + 2, 4, 38, 248);
  }
  ctx.fillStyle = '#ea580c';
  ctx.fillRect(0, 28, 256, 18);
  ctx.fillRect(0, 210, 256, 18);

  // Glowing molten flame bolt
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.moveTo(146, 46);
  ctx.lineTo(86, 134);
  ctx.lineTo(132, 134);
  ctx.lineTo(110, 212);
  ctx.lineTo(176, 120);
  ctx.lineTo(132, 120);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function buildVolcanoTrack(renderer: THREE.WebGLRenderer): TrackData {
  const math = createTrackMath('volcano');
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
  } = math;

  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const skyTex = createVolcanoSkyTexture(maxAniso);
  const roadMaps = createBasaltRoadMaps(maxAniso);
  const obsidianMaps = createObsidianWallMaps(maxAniso, 5, 2);
  const portalMaps = createObsidianWallMaps(maxAniso, 3, 1);
  const lavaTex = createMoltenLavaTexture(maxAniso, 24);
  const lavaFallTex = createLavaWaterfallTexture(maxAniso);
  const boostTex = createBoostChevronTexture(maxAniso);
  const shortcutSignTex = createVolcanoShortcutSignTexture(maxAniso);
  const waterMaps = createThermalWaterMaps(maxAniso);
  const ashTex = createAshTexture(maxAniso);
  const finishTex = createFinishTexture(maxAniso);
  const warningTex = createWarningSignTexture(maxAniso);
  const doorTex = createFireDoorTexture(maxAniso);

  disposables.push(
    skyTex,
    roadMaps.map,
    roadMaps.normalMap,
    roadMaps.roughnessMap,
    obsidianMaps.map,
    obsidianMaps.normalMap,
    portalMaps.map,
    portalMaps.normalMap,
    lavaTex,
    lavaFallTex,
    boostTex,
    shortcutSignTex,
    waterMaps.map,
    waterMaps.normalMap,
    ashTex,
    finishTex,
    warningTex,
    doorTex
  );

  // 1. Crimson-Ember Volcanic Twilight Sky Dome
  const skyGeo = new THREE.SphereGeometry(2600, 32, 20);
  const skyMat = new THREE.MeshBasicMaterial({
    map: skyTex,
    side: THREE.BackSide,
    fog: false,
  });
  group.add(new THREE.Mesh(skyGeo, skyMat));
  disposables.push(skyGeo, skyMat);

  // 2. Boiling Magma Ocean Floor around & beneath the Caldera Gorge
  const magmaSeaGeo = new THREE.PlaneGeometry(3400, 3400);
  magmaSeaGeo.rotateX(-Math.PI / 2);
  const magmaSeaMat = new THREE.MeshBasicMaterial({
    map: lavaTex,
  });
  const magmaSeaMesh = new THREE.Mesh(magmaSeaGeo, magmaSeaMat);
  magmaSeaMesh.position.y = -20;
  group.add(magmaSeaMesh);
  disposables.push(magmaSeaGeo, magmaSeaMat);

  // 3. Sculpted Basalt Caldera Basin, Magma Gorge, Crater Rim & Towering Central Volcano
  const terrainSize = 2700;
  const terrainSeg = 172;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSeg, terrainSeg);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const tColors = new Float32Array(posAttr.count * 3);
  const col = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const wx = posAttr.getX(i);
    const wz = posAttr.getZ(i);

    let minDistSq = Infinity;
    let coarseIdx = 0;
    for (let j = 0; j < sampleCount; j += 16) {
      const s = samples[j];
      const dx = wx - s.x;
      const dz = wz - s.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDistSq) {
        minDistSq = dSq;
        coarseIdx = j;
      }
    }
    let nearestSample = samples[coarseIdx];
    for (let off = -15; off <= 15; off++) {
      const idx = (coarseIdx + off + sampleCount) % sampleCount;
      const s = samples[idx];
      const dx = wx - s.x;
      const dz = wz - s.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDistSq) {
        minDistSq = dSq;
        nearestSample = s;
      }
    }

    let scMinDistSq = Infinity;
    let scNearestY = nearestSample.y;
    if (shortcut) {
      const scSamples = shortcut.samples;
      for (let k = 0; k < scSamples.length; k += 4) {
        const s = scSamples[k];
        const dx = wx - s.x;
        const dz = wz - s.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < scMinDistSq) {
          scMinDistSq = dSq;
          scNearestY = s.y;
        }
      }
    }

    const dist = Math.sqrt(minDistSq);
    const scDist = Math.sqrt(scMinDistSq);
    const roadRefY = scDist < dist ? scNearestY : nearestSample.y;
    const minRoadDist = Math.min(dist, scDist + (shortcut ? halfWidth - shortcut.halfWidth : 0));

    const n1 = fbm2D(wx * 0.0042 + 1.9, wz * 0.0042 - 3.3, 4);
    const n2 = fbm2D(wx * 0.015, wz * 0.015, 3);

    const isBridgeSpan =
      bridgeRange &&
      nearestSample.t >= bridgeRange.tStart - 0.006 &&
      nearestSample.t <= bridgeRange.tEnd + 0.006;

    const isWaterSpan = waterZones.some(
      (wzItem) => nearestSample.t >= wzItem.tStart - 0.006 && nearestSample.t <= wzItem.tEnd + 0.006
    );

    const volcanoCx = -140;
    const volcanoCz = 320;
    const distCenter = Math.hypot(wx - volcanoCx, wz - volcanoCz);
    let h = -28;

    if (isBridgeSpan && dist < halfWidth + 52) {
      // Deep molten magma gorge underneath Puente de Obsidiana
      h = -34 + n2 * 4;
    } else if (isWaterSpan && dist < halfWidth + 24) {
      h = nearestSample.y - 0.9;
    } else if (minRoadDist < halfWidth + 3.5) {
      h = roadRefY - 0.72;
    } else if (minRoadDist < halfWidth + 115) {
      const away = minRoadDist - (halfWidth + 3.5);
      if (distCenter < 255 && minRoadDist > halfWidth + 24) {
        // Rise inward toward the central caldera base
        h = 4.0 + Math.min(24, away * 0.24) + n2 * 5.0;
      } else if (wz < -420 && wx > 30) {
        // Craggy basalt ridge behind NE Caída de Piroclastos rim
        h = roadRefY - 0.5 + Math.min(62, away * 0.58) * (0.65 + n1 * 0.7);
      } else {
        h = Math.max(-30, roadRefY - 2.2 - away * 0.34 + (n1 - 0.45) * 24);
      }
    } else if (distCenter < 245) {
      // Giant Central Volcano Cone inside the southern basin with open molten crater bowl
      const radialNorm = distCenter / 245;
      if (distCenter < 72) {
        h = 148 + (distCenter / 72) * 28 + n2 * 7;
      } else {
        h = 188 * Math.pow(Math.max(0, 1 - (radialNorm - 0.25) / 0.85), 1.25) + n1 * 22;
      }
    } else {
      const radial = Math.hypot(wx, wz);
      if (radial > 920) {
        h = -28 + Math.pow((radial - 920) / 360, 1.35) * 155 * (0.45 + n1);
      } else {
        h = -28 + n1 * 22;
      }
    }

    posAttr.setY(i, h);

    if (isWaterSpan && dist < halfWidth + 32) {
      col.setRGB(0.08, 0.38, 0.46);
    } else if (h < -16) {
      // Glowing ember crust bordering the lava sea
      col.setRGB(0.45 + n2 * 0.22, 0.14 + n1 * 0.08, 0.06);
    } else if (h > 135) {
      // Warm crater rim stone lit by summit magma
      col.setRGB(0.32 + n2 * 0.14, 0.16 + n2 * 0.08, 0.12);
    } else {
      // Basalt & volcanic ash slopes
      col.setRGB(0.14 + n2 * 0.08, 0.12 + n2 * 0.06, 0.13 + n2 * 0.06);
    }
    tColors[i * 3] = col.r;
    tColors[i * 3 + 1] = col.g;
    tColors[i * 3 + 2] = col.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(tColors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.04,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);
  disposables.push(terrainGeo, terrainMat);

  // Summit Molten Lava Crater Pool + Fiery Plume Glow Ring inside Central Volcano
  const craterLavaGeo = new THREE.CircleGeometry(74, 32);
  craterLavaGeo.rotateX(-Math.PI / 2);
  const craterLavaMat = new THREE.MeshBasicMaterial({ map: lavaTex });
  const craterLava = new THREE.Mesh(craterLavaGeo, craterLavaMat);
  craterLava.position.set(-140, 162, 320);
  group.add(craterLava);
  disposables.push(craterLavaGeo, craterLavaMat);

  const craterPlumeGeo = new THREE.ConeGeometry(58, 110, 18, 1, true);
  const craterPlumeMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const craterPlume = new THREE.Mesh(craterPlumeGeo, craterPlumeMat);
  craterPlume.position.set(-140, 214, 320);
  craterPlume.rotation.x = Math.PI;
  group.add(craterPlume);
  disposables.push(craterPlumeGeo, craterPlumeMat);

  // Outer Volcanic Jagged Caldera Peaks
  const outerPeakMat = new THREE.MeshStandardMaterial({
    color: 0x261a1a,
    roughness: 0.96,
    metalness: 0.04,
  });
  disposables.push(outerPeakMat);
  for (let m = 0; m < 18; m++) {
    const ang = (m / 18) * Math.PI * 2;
    const rad = 1420 + (m % 3) * 145;
    const height = 360 + (m % 4) * 90;
    const peakGeo = new THREE.ConeGeometry(310 + (m % 3) * 70, height, 6);
    const peak = new THREE.Mesh(peakGeo, outerPeakMat);
    peak.position.set(Math.cos(ang) * rad, height * 0.32 - 36, Math.sin(ang) * rad);
    peak.rotation.y = m * 0.8;
    group.add(peak);
    disposables.push(peakGeo);
  }

  // Drifting Volcanic Ash & Ember Haze Clouds
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0x3b1f1a,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const smokeGeo = new THREE.CylinderGeometry(90, 120, 11, 14);
  const smokeMeshes: THREE.Mesh[] = [];
  for (let c = 0; c < 22; c++) {
    const ang = (c / 22) * Math.PI * 2;
    const r = 760 + (c % 4) * 165;
    const sm = new THREE.Mesh(smokeGeo, smokeMat);
    sm.position.set(Math.cos(ang) * r, -10 + (c % 3) * 8.5, Math.sin(ang) * r);
    sm.scale.set(1.4 + (c % 2) * 0.5, 1, 0.75 + (c % 3) * 0.25);
    sm.rotation.y = ang;
    group.add(sm);
    smokeMeshes.push(sm);
  }
  disposables.push(smokeMat, smokeGeo);

  // 4. Main Basalt Road Ribbon, Obsidian Retaining Walls & Amber/Red Curbs (open at fork gaps!)
  const roadPos: number[] = [];
  const roadUvs: number[] = [];
  const roadIdx: number[] = [];

  const wallPos: number[] = [];
  const wallUvs: number[] = [];
  const wallIdx: number[] = [];

  const curbLeftPos: number[] = [];
  const curbLeftCol: number[] = [];
  const curbRightPos: number[] = [];
  const curbRightCol: number[] = [];
  const curbIdx: number[] = [];

  const isForkGap = (t: number, side: -1 | 1) =>
    Boolean(
      shortcut &&
        ((side === shortcut.forkSide &&
          t >= shortcut.entryT - 0.003 &&
          t <= shortcut.entryT + 0.011) ||
          (side === shortcut.rejoinSide &&
            t >= shortcut.exitT - 0.011 &&
            t <= shortcut.exitT + 0.003))
    );

  let accDist = 0;
  for (let i = 0; i <= sampleCount; i++) {
    const s = samples[i % sampleCount];
    if (i > 0) {
      const prev = samples[(i - 1) % sampleCount];
      accDist += Math.hypot(s.x - prev.x, s.z - prev.z);
    }

    const vCoord = accDist / 20;
    const lx = s.x - s.nx * halfWidth;
    const lz = s.z - s.nz * halfWidth;
    const rx = s.x + s.nx * halfWidth;
    const rz = s.z + s.nz * halfWidth;

    roadPos.push(lx, s.y + 0.04, lz, rx, s.y + 0.04, rz);
    roadUvs.push(0, vCoord, 1, vCoord);

    const openLeft = isForkGap(s.t, -1);
    const openRight = isForkGap(s.t, 1);
    const wTopY = s.y + 0.02;
    const wBotY = s.y - 36;
    const wlOutX = s.x - s.nx * (halfWidth + 1.45);
    const wlOutZ = s.z - s.nz * (halfWidth + 1.45);
    const wrOutX = s.x + s.nx * (halfWidth + 1.45);
    const wrOutZ = s.z + s.nz * (halfWidth + 1.45);

    wallPos.push(
      wlOutX,
      openLeft ? s.y - 36 : wTopY,
      wlOutZ,
      wlOutX,
      wBotY,
      wlOutZ,
      wrOutX,
      openRight ? s.y - 36 : wTopY,
      wrOutZ,
      wrOutX,
      wBotY,
      wrOutZ
    );
    const wallU = accDist / 16;
    wallUvs.push(wallU, 1, wallU, 0, wallU, 1, wallU, 0);

    const curbOuter = halfWidth + 1.55;
    const curbInner = halfWidth - 0.1;
    const leftDrop = openLeft ? -1.4 : 0;
    const rightDrop = openRight ? -1.4 : 0;
    curbLeftPos.push(
      s.x - s.nx * curbOuter,
      s.y + 0.24 + leftDrop,
      s.z - s.nz * curbOuter,
      s.x - s.nx * curbInner,
      s.y + 0.06 + leftDrop,
      s.z - s.nz * curbInner
    );
    curbRightPos.push(
      s.x + s.nx * curbInner,
      s.y + 0.06 + rightDrop,
      s.z + s.nz * curbInner,
      s.x + s.nx * curbOuter,
      s.y + 0.24 + rightDrop,
      s.z + s.nz * curbOuter
    );

    const stripe = Math.floor(i / 6) % 2 === 0;
    const cr = stripe ? 0.96 : 0.98;
    const cg = stripe ? 0.24 : 0.62;
    const cb = stripe ? 0.08 : 0.12;
    curbLeftCol.push(cr, cg, cb, cr, cg, cb);
    curbRightCol.push(cr, cg, cb, cr, cg, cb);

    if (i < sampleCount) {
      const rBase = i * 2;
      roadIdx.push(rBase, rBase + 1, rBase + 2, rBase + 1, rBase + 3, rBase + 2);
      curbIdx.push(rBase, rBase + 1, rBase + 2, rBase + 1, rBase + 3, rBase + 2);

      const wBase = i * 4;
      wallIdx.push(wBase, wBase + 1, wBase + 4, wBase + 1, wBase + 5, wBase + 4);
      wallIdx.push(wBase + 2, wBase + 6, wBase + 3, wBase + 3, wBase + 6, wBase + 7);
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
  roadGeo.setIndex(roadIdx);
  roadGeo.computeVertexNormals();
  roadGeo.computeTangents();

  const roadMat = new THREE.MeshStandardMaterial({
    map: roadMaps.map,
    normalMap: roadMaps.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: roadMaps.roughnessMap,
    roughness: 0.88,
    metalness: 0.05,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);
  disposables.push(roadGeo, roadMat);

  const wallGeo = new THREE.BufferGeometry();
  wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(wallPos, 3));
  wallGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wallUvs, 2));
  wallGeo.setIndex(wallIdx);
  wallGeo.computeVertexNormals();

  const wallMat = new THREE.MeshStandardMaterial({
    map: obsidianMaps.map,
    normalMap: obsidianMaps.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughness: 0.86,
    metalness: 0.14,
    side: THREE.DoubleSide,
  });
  const wallMesh = new THREE.Mesh(wallGeo, wallMat);
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  group.add(wallMesh);
  disposables.push(wallGeo, wallMat);

  const curbMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    emissive: 0x451a03,
    emissiveIntensity: 0.25,
  });
  disposables.push(curbMat);

  for (const [cPos, cCol] of [
    [curbLeftPos, curbLeftCol],
    [curbRightPos, curbRightCol],
  ]) {
    const cGeo = new THREE.BufferGeometry();
    cGeo.setAttribute('position', new THREE.Float32BufferAttribute(cPos, 3));
    cGeo.setAttribute('color', new THREE.Float32BufferAttribute(cCol, 3));
    cGeo.setIndex(curbIdx);
    cGeo.computeVertexNormals();
    const cMesh = new THREE.Mesh(cGeo, curbMat);
    cMesh.receiveShadow = true;
    group.add(cMesh);
    disposables.push(cGeo);
  }

  // Instanced Obsidian Parapet Blocks (skips fork gaps!)
  const postGeo = new THREE.BoxGeometry(1.4, 0.98, 1.0);
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x3b2d30,
    map: portalMaps.map,
    normalMap: portalMaps.normalMap,
    roughness: 0.85,
  });
  disposables.push(postGeo, postMat);
  const postDummy = new THREE.Object3D();
  const parapetCount = 320;
  const parapetMatrices: THREE.Matrix4[] = [];
  for (let i = 0; i < parapetCount; i++) {
    const s = samples[Math.floor((i / parapetCount) * sampleCount)];
    const yaw = Math.atan2(s.tx, s.tz);
    for (const side of [-1, 1] as const) {
      if (isForkGap(s.t, side)) continue;
      postDummy.position.set(
        s.x + s.nx * side * (halfWidth + 1.85),
        s.y + 0.55,
        s.z + s.nz * side * (halfWidth + 1.85)
      );
      postDummy.rotation.set(0, yaw, 0);
      postDummy.updateMatrix();
      parapetMatrices.push(postDummy.matrix.clone());
    }
  }
  const parapetInst = new THREE.InstancedMesh(postGeo, postMat, parapetMatrices.length);
  parapetMatrices.forEach((m, idx) => parapetInst.setMatrixAt(idx, m));
  parapetInst.instanceMatrix.needsUpdate = true;
  parapetInst.computeBoundingSphere();
  parapetInst.castShadow = true;
  parapetInst.receiveShadow = true;
  group.add(parapetInst);

  const obsidianStoneMat = new THREE.MeshStandardMaterial({
    color: 0x453538,
    map: portalMaps.map,
    normalMap: portalMaps.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.85,
  });
  disposables.push(obsidianStoneMat);

  // 4B. BREAKABLE-GATE SHORTCUT ("CUEVA SECRETA DEL MAGMA")
  let gateRingMesh: THREE.Mesh | null = null;
  if (shortcut) {
    const scSamples = shortcut.samples;
    const scSegs = shortcut.sampleCount;
    const scHalf = shortcut.halfWidth;
    const scRoadPos: number[] = [];
    const scRoadUvs: number[] = [];
    const scRoadIdx: number[] = [];
    const scWallPos: number[] = [];
    const scWallUvs: number[] = [];
    const scWallIdx: number[] = [];

    let scDist = 0;
    for (let i = 0; i <= scSegs; i++) {
      const s = scSamples[i];
      if (i > 0) {
        scDist += Math.hypot(s.x - scSamples[i - 1].x, s.z - scSamples[i - 1].z);
      }
      const vCoord = scDist / 18;
      scRoadPos.push(
        s.x - s.nx * scHalf,
        s.y + 0.08,
        s.z - s.nz * scHalf,
        s.x + s.nx * scHalf,
        s.y + 0.08,
        s.z + s.nz * scHalf
      );
      scRoadUvs.push(0, vCoord, 1, vCoord);

      const wlOutX = s.x - s.nx * (scHalf + 1.1);
      const wlOutZ = s.z - s.nz * (scHalf + 1.1);
      const wrOutX = s.x + s.nx * (scHalf + 1.1);
      const wrOutZ = s.z + s.nz * (scHalf + 1.1);
      scWallPos.push(
        wlOutX,
        s.y + 0.06,
        wlOutZ,
        wlOutX,
        s.y - 26,
        wlOutZ,
        wrOutX,
        s.y + 0.06,
        wrOutZ,
        wrOutX,
        s.y - 26,
        wrOutZ
      );
      const wU = scDist / 16;
      scWallUvs.push(wU, 1, wU, 0, wU, 1, wU, 0);

      if (i < scSegs) {
        const b = i * 2;
        scRoadIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        const wb = i * 4;
        scWallIdx.push(wb, wb + 1, wb + 4, wb + 1, wb + 5, wb + 4);
        scWallIdx.push(wb + 2, wb + 6, wb + 3, wb + 3, wb + 6, wb + 7);
      }
    }

    const scRoadGeo = new THREE.BufferGeometry();
    scRoadGeo.setAttribute('position', new THREE.Float32BufferAttribute(scRoadPos, 3));
    scRoadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(scRoadUvs, 2));
    scRoadGeo.setIndex(scRoadIdx);
    scRoadGeo.computeVertexNormals();
    const scRoadMat = new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      map: roadMaps.map,
      normalMap: roadMaps.normalMap,
      roughness: 0.8,
      emissive: 0x431407,
      emissiveIntensity: 0.3,
    });
    const scRoadMesh = new THREE.Mesh(scRoadGeo, scRoadMat);
    scRoadMesh.receiveShadow = true;
    group.add(scRoadMesh);
    disposables.push(scRoadGeo, scRoadMat);

    const scWallGeo = new THREE.BufferGeometry();
    scWallGeo.setAttribute('position', new THREE.Float32BufferAttribute(scWallPos, 3));
    scWallGeo.setAttribute('uv', new THREE.Float32BufferAttribute(scWallUvs, 2));
    scWallGeo.setIndex(scWallIdx);
    scWallGeo.computeVertexNormals();
    const scWallMesh = new THREE.Mesh(scWallGeo, wallMat);
    scWallMesh.castShadow = true;
    scWallMesh.receiveShadow = true;
    group.add(scWallMesh);
    disposables.push(scWallGeo);

    // Overhead "← ATAJO CRÁTER" Signboard before the fork
    const forkSignPt = getPointAtT(
      shortcut.entryT - 0.012,
      halfWidth * 0.45 * shortcut.forkSide
    );
    const signPost = new THREE.Group();
    signPost.position.set(forkSignPt.x, forkSignPt.y, forkSignPt.z);
    signPost.rotation.y = forkSignPt.yaw;
    const sPoleGeo = new THREE.CylinderGeometry(0.24, 0.28, 7.6, 8);
    const sPole = new THREE.Mesh(sPoleGeo, obsidianStoneMat);
    sPole.position.set(-halfWidth * 0.55 * shortcut.forkSide, 3.8, 0);
    const sBoardGeo = new THREE.BoxGeometry(10.5, 4.0, 0.45);
    const sBoardMat = new THREE.MeshStandardMaterial({
      map: shortcutSignTex,
      emissive: 0xea580c,
      emissiveIntensity: 0.45,
      roughness: 0.45,
    });
    const sBoard = new THREE.Mesh(sBoardGeo, sBoardMat);
    sBoard.position.set(0, 7.6, 0);
    sBoard.rotation.y = Math.PI;
    signPost.add(sPole, sBoard);
    group.add(signPost);
    disposables.push(sPoleGeo, sBoardGeo, sBoardMat);

    const scPadGeo = new THREE.PlaneGeometry(7.2, 12.0);
    scPadGeo.rotateX(-Math.PI / 2);
    const scPadMat = new THREE.MeshBasicMaterial({
      map: boostTex,
      transparent: true,
      opacity: 0.96,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const scPadMesh = new THREE.Mesh(scPadGeo, scPadMat);
    scPadMesh.position.set(shortcut.boostPad.x, shortcut.boostPad.y + 0.14, shortcut.boostPad.z);
    scPadMesh.rotation.y = shortcut.boostPad.yaw;
    group.add(scPadMesh);
    disposables.push(scPadGeo, scPadMat);
  }

  // 5. SALIDA / META Obsidian Archway + Semáforo + Ember Banners
  const startPt = getPointAtT(0, 0);
  const startGroup = new THREE.Group();
  startGroup.position.set(startPt.x, startPt.y, startPt.z);
  startGroup.rotation.y = startPt.yaw;
  group.add(startGroup);

  const finishLineGeo = new THREE.PlaneGeometry(halfWidth * 1.9, 5.2);
  finishLineGeo.rotateX(-Math.PI / 2);
  const finishLineMat = new THREE.MeshStandardMaterial({
    map: finishTex,
    roughness: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const finishLine = new THREE.Mesh(finishLineGeo, finishLineMat);
  finishLine.position.y = 0.08;
  finishLine.receiveShadow = true;
  startGroup.add(finishLine);
  disposables.push(finishLineGeo, finishLineMat);

  const pillarBaseGeo = new THREE.BoxGeometry(3.8, 11.2, 3.8);
  const leftPillar = new THREE.Mesh(pillarBaseGeo, obsidianStoneMat);
  leftPillar.position.set(-(halfWidth + 1.6), 5.6, 0);
  leftPillar.castShadow = true;
  const rightPillar = new THREE.Mesh(pillarBaseGeo, obsidianStoneMat);
  rightPillar.position.set(halfWidth + 1.6, 5.6, 0);
  rightPillar.castShadow = true;

  const lintelGeo = new THREE.BoxGeometry(halfWidth * 2 + 7.2, 2.6, 3.4);
  const lintel = new THREE.Mesh(lintelGeo, obsidianStoneMat);
  lintel.position.set(0, 11.4, 0);
  lintel.castShadow = true;

  const crownGeo = new THREE.BoxGeometry(halfWidth * 1.5, 1.4, 2.6);
  const crown = new THREE.Mesh(crownGeo, obsidianStoneMat);
  crown.position.set(0, 13.3, 0);
  crown.castShadow = true;

  const bannerGeo = new THREE.PlaneGeometry(halfWidth * 1.55, 2.2);
  const bannerMat = new THREE.MeshStandardMaterial({
    map: finishTex,
    roughness: 0.6,
    side: THREE.DoubleSide,
  });
  const bannerFront = new THREE.Mesh(bannerGeo, bannerMat);
  bannerFront.position.set(0, 11.4, 1.76);
  const bannerBack = new THREE.Mesh(bannerGeo, bannerMat);
  bannerBack.position.set(0, 11.4, -1.76);
  bannerBack.rotation.y = Math.PI;
  startGroup.add(leftPillar, rightPillar, lintel, crown, bannerFront, bannerBack);
  disposables.push(pillarBaseGeo, lintelGeo, crownGeo, bannerGeo, bannerMat);

  const emberTorchMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf97316,
    emissiveIntensity: 3.8,
  });
  const brazierGeo = new THREE.ConeGeometry(0.95, 1.6, 8);
  disposables.push(emberTorchMat, brazierGeo);
  for (const bx of [-(halfWidth + 1.6), halfWidth + 1.6]) {
    const flame = new THREE.Mesh(brazierGeo, emberTorchMat);
    flame.position.set(bx, 12.1, 0);
    startGroup.add(flame);
  }

  const housingGeo = new THREE.BoxGeometry(5.6, 1.75, 0.9);
  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x090d16,
    roughness: 0.45,
    metalness: 0.5,
  });
  const lightHousing = new THREE.Mesh(housingGeo, housingMat);
  lightHousing.position.set(0, 9.6, 0);
  startGroup.add(lightHousing);
  disposables.push(housingGeo, housingMat);

  const bulbGeo = new THREE.SphereGeometry(0.42, 16, 12);
  const redBulbMat = new THREE.MeshStandardMaterial({
    color: 0x450a0a,
    emissive: 0xef4444,
    emissiveIntensity: 0.1,
  });
  const amberBulbMat = new THREE.MeshStandardMaterial({
    color: 0x451a03,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.1,
  });
  const greenBulbMat = new THREE.MeshStandardMaterial({
    color: 0x052e16,
    emissive: 0x22c55e,
    emissiveIntensity: 0.1,
  });
  disposables.push(bulbGeo, redBulbMat, amberBulbMat, greenBulbMat);

  const redBulb = new THREE.Mesh(bulbGeo, redBulbMat);
  redBulb.position.set(-1.6, 9.6, 0.48);
  const amberBulb = new THREE.Mesh(bulbGeo, amberBulbMat);
  amberBulb.position.set(0, 9.6, 0.48);
  const greenBulb = new THREE.Mesh(bulbGeo, greenBulbMat);
  greenBulb.position.set(1.6, 9.6, 0.48);
  startGroup.add(redBulb, amberBulb, greenBulb);

  function setTrafficLightStage(stage: 'off' | 'red' | 'amber' | 'green'): void {
    redBulbMat.emissiveIntensity = stage === 'red' ? 4.8 : 0.08;
    amberBulbMat.emissiveIntensity = stage === 'amber' ? 4.8 : 0.08;
    greenBulbMat.emissiveIntensity = stage === 'green' ? 5.2 : 0.08;
  }

  // 6. TÚNEL DE MAGMA (Basalt Vault with Glowing Ember Ribs & Fire Torches)
  if (tunnelRange) {
    const tunnelWallMat = new THREE.MeshStandardMaterial({
      color: 0x291c1e,
      map: obsidianMaps.map,
      normalMap: obsidianMaps.normalMap,
      roughness: 0.9,
      side: THREE.DoubleSide,
    });
    const ribGlowMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
    });
    disposables.push(tunnelWallMat, ribGlowMat);

    const tSteps = 34;
    const archPts = 10;
    const tunPos: number[] = [];
    const tunUvs: number[] = [];
    const tunIdx: number[] = [];

    for (let i = 0; i <= tSteps; i++) {
      const tVal = THREE.MathUtils.lerp(tunnelRange.tStart, tunnelRange.tEnd, i / tSteps);
      const pt = getPointAtT(tVal, 0);
      for (let a = 0; a <= archPts; a++) {
        const theta = (a / archPts) * Math.PI;
        const lat = Math.cos(theta) * (halfWidth + 1.8);
        const h = Math.sin(theta) * 12.8 + 0.5;
        tunPos.push(pt.x + pt.nx * lat, pt.y + h, pt.z + pt.nz * lat);
        tunUvs.push(a / archPts, (i / tSteps) * 7);
      }

      if (i % 5 === 0 && i > 0 && i < tSteps) {
        const ribGeo = new THREE.TorusGeometry(halfWidth + 0.8, 0.28, 6, 18, Math.PI);
        const rib = new THREE.Mesh(ribGeo, ribGlowMat);
        rib.position.set(pt.x, pt.y + 0.4, pt.z);
        rib.rotation.y = pt.yaw + Math.PI / 2;
        group.add(rib);
        disposables.push(ribGeo);
      }
    }

    const rowStride = archPts + 1;
    for (let i = 0; i < tSteps; i++) {
      for (let a = 0; a < archPts; a++) {
        const v0 = i * rowStride + a;
        const v1 = v0 + 1;
        const v2 = v0 + rowStride;
        const v3 = v2 + 1;
        tunIdx.push(v0, v2, v1, v1, v2, v3);
      }
    }

    const tunGeo = new THREE.BufferGeometry();
    tunGeo.setAttribute('position', new THREE.Float32BufferAttribute(tunPos, 3));
    tunGeo.setAttribute('uv', new THREE.Float32BufferAttribute(tunUvs, 2));
    tunGeo.setIndex(tunIdx);
    tunGeo.computeVertexNormals();
    const tunMesh = new THREE.Mesh(tunGeo, tunnelWallMat);
    tunMesh.castShadow = true;
    tunMesh.receiveShadow = true;
    group.add(tunMesh);
    disposables.push(tunGeo);

    for (const tEnd of [tunnelRange.tStart, tunnelRange.tEnd]) {
      const ep = getPointAtT(tEnd, 0);
      const portal = new THREE.Group();
      portal.position.set(ep.x, ep.y, ep.z);
      portal.rotation.y = ep.yaw;
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(halfWidth * 2 + 6, 3.4, 3.4),
        obsidianStoneMat
      );
      cap.position.set(0, 13.0, 0);
      cap.castShadow = true;
      portal.add(cap);
      group.add(portal);
      disposables.push(cap.geometry);
    }
  }

  // 7. ACELERADORES TURBO
  const padGeo = new THREE.PlaneGeometry(7.8, 12.5);
  padGeo.rotateX(-Math.PI / 2);
  const padMat = new THREE.MeshBasicMaterial({
    map: boostTex,
    transparent: true,
    opacity: 0.96,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  disposables.push(padGeo, padMat);
  for (const pad of boostPads) {
    const padMesh = new THREE.Mesh(padGeo, padMat);
    padMesh.position.set(pad.x, pad.y + 0.09, pad.z);
    padMesh.rotation.y = pad.yaw;
    group.add(padMesh);
  }

  // 8. 2 RAMPAS FISURA
  const rampDeckMat = new THREE.MeshStandardMaterial({
    color: 0x3f2419,
    roughness: 0.78,
    emissive: 0x7c2d12,
    emissiveIntensity: 0.35,
  });
  const rampDeckGeo = new THREE.BoxGeometry(halfWidth * 1.45, 0.7, 13.0);
  const rampArrowGeo = new THREE.PlaneGeometry(8.5, 11.0);
  rampArrowGeo.rotateX(-Math.PI / 2);
  const rampArrowMat = new THREE.MeshBasicMaterial({
    map: boostTex,
    transparent: true,
    opacity: 0.96,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  disposables.push(rampDeckMat, rampDeckGeo, rampArrowGeo, rampArrowMat);

  for (const ramp of ramps) {
    const rampGroup = new THREE.Group();
    rampGroup.position.set(ramp.x, ramp.y, ramp.z);
    rampGroup.rotation.y = ramp.yaw;

    const rampDeck = new THREE.Mesh(rampDeckGeo, rampDeckMat);
    rampDeck.position.set(0, 1.35, 0);
    rampDeck.rotation.x = -0.22;
    rampDeck.castShadow = true;
    rampDeck.receiveShadow = true;

    const arrowDecal = new THREE.Mesh(rampArrowGeo, rampArrowMat);
    arrowDecal.position.set(0, 1.72, 0);
    arrowDecal.rotation.x = -0.22;

    rampGroup.add(rampDeck, arrowDecal);
    group.add(rampGroup);
  }

  // 9. 6 GÉISERES DE LAVA (Signature Caldera Volcánica Hazard!)
  const ventGeo = new THREE.TorusGeometry(3.4, 0.75, 8, 22);
  ventGeo.rotateX(Math.PI / 2);
  const ventMat = new THREE.MeshStandardMaterial({
    color: 0x1c1417,
    emissive: 0xea580c,
    emissiveIntensity: 0.6,
    roughness: 0.85,
  });
  const geyserRingGeo = new THREE.RingGeometry(2.6, 3.9, 28);
  geyserRingGeo.rotateX(-Math.PI / 2);
  const geyserColGeo = new THREE.CylinderGeometry(1.75, 2.7, 1.0, 16, 1, true);
  geyserColGeo.translate(0, 0.5, 0);
  const geyserCoreGeo = new THREE.CylinderGeometry(0.95, 1.5, 1.0, 12);
  geyserCoreGeo.translate(0, 0.5, 0);
  const geyserCrownGeo = new THREE.SphereGeometry(2.4, 14, 10);

  disposables.push(ventGeo, ventMat, geyserRingGeo, geyserColGeo, geyserCoreGeo, geyserCrownGeo);

  const animatedGeysers: Array<{
    zone: (typeof geyserZones)[number];
    ringMat: THREE.MeshBasicMaterial;
    ringMesh: THREE.Mesh;
    jetCol: THREE.Mesh;
    jetCore: THREE.Mesh;
    jetCrown: THREE.Mesh;
  }> = [];

  for (const gz of geyserZones) {
    const ventMesh = new THREE.Mesh(ventGeo, ventMat);
    ventMesh.position.set(gz.x, gz.y + 0.14, gz.z);
    group.add(ventMesh);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const ringMesh = new THREE.Mesh(geyserRingGeo, ringMat);
    ringMesh.position.set(gz.x, gz.y + 0.12, gz.z);
    group.add(ringMesh);

    const jetColMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
    });
    const jetCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.94,
    });
    const jetCol = new THREE.Mesh(geyserColGeo, jetColMat);
    jetCol.position.set(gz.x, gz.y + 0.1, gz.z);
    jetCol.visible = false;

    const jetCore = new THREE.Mesh(geyserCoreGeo, jetCoreMat);
    jetCore.position.set(gz.x, gz.y + 0.1, gz.z);
    jetCore.visible = false;

    const jetCrown = new THREE.Mesh(geyserCrownGeo, jetColMat);
    jetCrown.position.set(gz.x, gz.y + 10, gz.z);
    jetCrown.visible = false;

    group.add(jetCol, jetCore, jetCrown);
    disposables.push(ringMat, jetColMat, jetCoreMat);
    animatedGeysers.push({ zone: gz, ringMat, ringMesh, jetCol, jetCore, jetCrown });
  }

  // 9B. JEFE GÓLEM DE LAVA (Mid-track Colossal Hammer Boss!)
  const golemCtrl = golemBoss
    ? buildLavaGolemBoss(group, golemBoss, maxAniso, disposables)
    : null;

  // 10. 4 CAÍDA DE PIROCLASTOS (Glowing Magma Boulders)
  const pyroGeo = new THREE.DodecahedronGeometry(1.85, 1);
  const pyroMat = new THREE.MeshStandardMaterial({
    color: 0x3b1f1b,
    map: portalMaps.map,
    normalMap: portalMaps.normalMap,
    emissive: 0xea580c,
    emissiveIntensity: 0.72,
    roughness: 0.88,
  });
  const dangerRingGeo = new THREE.RingGeometry(2.3, 3.3, 24);
  dangerRingGeo.rotateX(-Math.PI / 2);
  const dangerRingMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const signMat = new THREE.MeshStandardMaterial({ map: warningTex, roughness: 0.5 });
  const signPostMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
  disposables.push(pyroGeo, pyroMat, dangerRingGeo, dangerRingMat, signMat, signPostMat);

  const animatedBoulders: Array<{
    mesh: THREE.Mesh;
    ring: THREE.Mesh;
    zone: (typeof rockfallZones)[number];
  }> = [];

  rockfallZones.forEach((zone, idx) => {
    const rock = new THREE.Mesh(pyroGeo, pyroMat);
    rock.castShadow = true;
    group.add(rock);

    const ring = new THREE.Mesh(dangerRingGeo, dangerRingMat);
    ring.position.set(zone.x, zone.y + 0.08, zone.z);
    group.add(ring);

    animatedBoulders.push({ mesh: rock, ring, zone });

    if (idx === 0 || idx === 2) {
      const sp = getPointAtT(zone.t - 0.012, -halfWidth - 1.2);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 4.2, 6), signPostMat);
      pole.position.set(sp.x, sp.y + 2.1, sp.z);
      const board = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 0.18), signMat);
      board.position.set(sp.x, sp.y + 4.3, sp.z);
      board.rotation.y = sp.yaw;
      board.rotation.z = Math.PI / 4;
      group.add(pole, board);
      disposables.push(pole.geometry, board.geometry);
    }
  });

  // 11. 2 ZONAS DE CENIZA / ESCORIA VOLCÁNICA
  const ashMat = new THREE.MeshStandardMaterial({
    map: ashTex,
    roughness: 0.96,
    transparent: true,
    opacity: 0.94,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  disposables.push(ashMat);

  for (const mz of mudZones) {
    const mSteps = 14;
    const mPos: number[] = [];
    const mUvs: number[] = [];
    const mIdx: number[] = [];
    for (let i = 0; i <= mSteps; i++) {
      const tVal = THREE.MathUtils.lerp(mz.tStart, mz.tEnd, i / mSteps);
      const pt = getPointAtT(tVal, 0);
      mPos.push(
        pt.x - pt.nx * (halfWidth - 0.8),
        pt.y + 0.09,
        pt.z - pt.nz * (halfWidth - 0.8),
        pt.x + pt.nx * (halfWidth - 0.8),
        pt.y + 0.09,
        pt.z + pt.nz * (halfWidth - 0.8)
      );
      mUvs.push(0, (i / mSteps) * 4, 1, (i / mSteps) * 4);
      if (i < mSteps) {
        const b = i * 2;
        mIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const mGeo = new THREE.BufferGeometry();
    mGeo.setAttribute('position', new THREE.Float32BufferAttribute(mPos, 3));
    mGeo.setAttribute('uv', new THREE.Float32BufferAttribute(mUvs, 2));
    mGeo.setIndex(mIdx);
    mGeo.computeVertexNormals();
    const mMesh = new THREE.Mesh(mGeo, ashMat);
    mMesh.receiveShadow = true;
    group.add(mMesh);
    disposables.push(mGeo);
  }

  // 12. PUERTAS ROMPIBLES DE OBSIDIANA Y FUEGO (Cueva Secreta)
  let gateDoorsGroup: THREE.Group | null = null;
  if (breakableGate && shortcut) {
    const gateHalf = shortcut.halfWidth;
    const gateGroup = new THREE.Group();
    gateGroup.position.set(breakableGate.x, breakableGate.y, breakableGate.z);
    gateGroup.rotation.y = breakableGate.yaw;
    group.add(gateGroup);

    const gPillarGeo = new THREE.BoxGeometry(2.8, 9.2, 2.8);
    const gL = new THREE.Mesh(gPillarGeo, obsidianStoneMat);
    gL.position.set(-(gateHalf + 0.5), 4.6, 0);
    gL.castShadow = true;
    const gR = new THREE.Mesh(gPillarGeo, obsidianStoneMat);
    gR.position.set(gateHalf + 0.5, 4.6, 0);
    gR.castShadow = true;
    const gTop = new THREE.Mesh(
      new THREE.BoxGeometry(gateHalf * 2 + 4.2, 2.0, 2.6),
      obsidianStoneMat
    );
    gTop.position.set(0, 9.2, 0);
    gTop.castShadow = true;
    gateGroup.add(gL, gR, gTop);
    disposables.push(gPillarGeo, gTop.geometry);

    gateDoorsGroup = new THREE.Group();
    const doorMat = new THREE.MeshStandardMaterial({
      map: doorTex,
      emissive: 0xea580c,
      emissiveIntensity: 0.72,
      roughness: 0.5,
    });
    const doorGeo = new THREE.BoxGeometry(gateHalf - 0.3, 6.8, 0.9);
    const leftDoor = new THREE.Mesh(doorGeo, doorMat);
    leftDoor.position.set(-(gateHalf * 0.5), 3.4, 0);
    const rightDoor = new THREE.Mesh(doorGeo, doorMat);
    rightDoor.position.set(gateHalf * 0.5, 3.4, 0);
    gateDoorsGroup.add(leftDoor, rightDoor);
    gateGroup.add(gateDoorsGroup);
    disposables.push(doorMat, doorGeo);

    const gRingGeo = new THREE.RingGeometry(4.5, 6.2, 24);
    gRingGeo.rotateX(-Math.PI / 2);
    const gRingMat = new THREE.MeshBasicMaterial({
      color: 0xfb923c,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
    });
    gateRingMesh = new THREE.Mesh(gRingGeo, gRingMat);
    gateRingMesh.position.set(0, 0.16, 0);
    gateGroup.add(gateRingMesh);
    disposables.push(gRingGeo, gRingMat);
  }

  // 13. PUENTE DE OBSIDIANA + CASCADA DE MAGMA
  if (bridgeRange) {
    const obsidianSlabMat = new THREE.MeshStandardMaterial({
      color: 0x292126,
      roughness: 0.82,
      metalness: 0.18,
    });
    const glowTrimMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    disposables.push(obsidianSlabMat, glowTrimMat);

    const bSteps = 40;
    const slabGeo = new THREE.BoxGeometry(halfWidth * 2 + 1.2, 0.45, 2.6);
    const postBGeo = new THREE.CylinderGeometry(0.24, 0.28, 3.0, 6);
    disposables.push(slabGeo, postBGeo);

    for (let i = 0; i <= bSteps; i++) {
      const tVal = THREE.MathUtils.lerp(bridgeRange.tStart, bridgeRange.tEnd, i / bSteps);
      const pt = getPointAtT(tVal, 0);
      const slab = new THREE.Mesh(slabGeo, obsidianSlabMat);
      slab.position.set(pt.x, pt.y + 0.14, pt.z);
      slab.rotation.y = pt.yaw;
      slab.receiveShadow = true;
      group.add(slab);

      if (i % 2 === 0) {
        for (const side of [-1, 1]) {
          const post = new THREE.Mesh(postBGeo, obsidianSlabMat);
          post.position.set(
            pt.x + pt.nx * side * (halfWidth + 0.65),
            pt.y + 1.5,
            pt.z + pt.nz * side * (halfWidth + 0.65)
          );
          post.castShadow = true;
          group.add(post);
        }
      }
    }

    for (const tEdge of [bridgeRange.tStart, bridgeRange.tEnd]) {
      const bp = getPointAtT(tEdge, 0);
      const towerGeo = new THREE.BoxGeometry(3.2, 10.0, 3.2);
      disposables.push(towerGeo);
      for (const side of [-1, 1]) {
        const tower = new THREE.Mesh(towerGeo, obsidianStoneMat);
        tower.position.set(
          bp.x + bp.nx * side * (halfWidth + 1.2),
          bp.y + 3.8,
          bp.z + bp.nz * side * (halfWidth + 1.2)
        );
        tower.castShadow = true;
        group.add(tower);
      }
    }

    const bridgeMid = getPointAtT((bridgeRange.tStart + bridgeRange.tEnd) * 0.5, 0);
    const magmaFallGeo = new THREE.PlaneGeometry(38, 66);
    const magmaFallMat = new THREE.MeshBasicMaterial({
      map: lavaFallTex,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    });
    const magmaFallMesh = new THREE.Mesh(magmaFallGeo, magmaFallMat);
    magmaFallMesh.position.set(
      bridgeMid.x - bridgeMid.nx * 56,
      bridgeMid.y - 12,
      bridgeMid.z - bridgeMid.nz * 56
    );
    magmaFallMesh.rotation.y = bridgeMid.yaw + Math.PI * 0.45;
    group.add(magmaFallMesh);
    disposables.push(magmaFallGeo, magmaFallMat);
  }

  // 14. 2 CUENCAS TERMALES (Volcanic Steam Hot-Springs)
  const thermalMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    map: waterMaps.map,
    normalMap: waterMaps.normalMap,
    roughness: 0.18,
    metalness: 0.4,
    transparent: true,
    opacity: 0.78,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  disposables.push(thermalMat);

  for (const wz of waterZones) {
    const wSteps = 18;
    const wPos: number[] = [];
    const wUvs: number[] = [];
    const wIdx: number[] = [];
    for (let i = 0; i <= wSteps; i++) {
      const tVal = THREE.MathUtils.lerp(wz.tStart, wz.tEnd, i / wSteps);
      const pt = getPointAtT(tVal, 0);
      wPos.push(
        pt.x - pt.nx * (halfWidth + 22),
        pt.y + 0.16,
        pt.z - pt.nz * (halfWidth + 22),
        pt.x + pt.nx * (halfWidth + 22),
        pt.y + 0.16,
        pt.z + pt.nz * (halfWidth + 22)
      );
      wUvs.push(0, i / wSteps, 1, i / wSteps);
      if (i < wSteps) {
        const b = i * 2;
        wIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
    wGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wUvs, 2));
    wGeo.setIndex(wIdx);
    wGeo.computeVertexNormals();
    const wMesh = new THREE.Mesh(wGeo, thermalMat);
    wMesh.receiveShadow = true;
    group.add(wMesh);
    disposables.push(wGeo);
  }

  // 15. 220 Instanced Jagged Basalt Spires & Obsidian Obelisks around the Track
  const spireSpots: Array<{ x: number; z: number; y: number }> = [];
  for (let attempt = 0; attempt < 2200 && spireSpots.length < 220; attempt++) {
    const rx = (Math.random() - 0.5) * 1450;
    const rz = (Math.random() - 0.5) * 1800;
    let minDistSq = Infinity;
    let nearestY = 0;
    for (let j = 0; j < sampleCount; j += 12) {
      const s = samples[j];
      const dx = rx - s.x;
      const dz = rz - s.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDistSq) {
        minDistSq = dSq;
        nearestY = s.y;
      }
    }
    let scClose = false;
    if (shortcut) {
      for (let k = 0; k < shortcut.samples.length; k += 8) {
        const sc = shortcut.samples[k];
        if ((rx - sc.x) ** 2 + (rz - sc.z) ** 2 < (shortcut.halfWidth + 10) ** 2) {
          scClose = true;
          break;
        }
      }
    }
    if (
      !scClose &&
      minDistSq > (halfWidth + 11) * (halfWidth + 11) &&
      minDistSq < (halfWidth + 95) * (halfWidth + 95) &&
      Math.hypot(rx + 140, rz - 320) > 215 &&
      (!golemBoss || Math.hypot(rx - golemBoss.x, rz - golemBoss.z) > 18)
    ) {
      spireSpots.push({ x: rx, z: rz, y: Math.max(-16, nearestY - 3.5) });
    }
  }

  const spireGeo = new THREE.ConeGeometry(2.4, 15.0, 5);
  const spireMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.15,
  });
  disposables.push(spireGeo, spireMat);

  const spireInst = new THREE.InstancedMesh(spireGeo, spireMat, spireSpots.length);
  spireInst.castShadow = true;
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const basaltPalette = [0x1f181c, 0x2e2022, 0x3f241f, 0x171216];

  spireSpots.forEach((sp, i) => {
    const sc = 0.8 + Math.random() * 1.45;
    dummy.position.set(sp.x, sp.y + 6.5 * sc, sp.z);
    dummy.rotation.set((Math.random() - 0.5) * 0.22, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.22);
    dummy.scale.set(sc * 0.95, sc * 1.25, sc * 0.95);
    dummy.updateMatrix();
    spireInst.setMatrixAt(i, dummy.matrix);
    tint.setHex(basaltPalette[i % basaltPalette.length]);
    spireInst.setColorAt(i, tint);
  });
  spireInst.instanceMatrix.needsUpdate = true;
  if (spireInst.instanceColor) spireInst.instanceColor.needsUpdate = true;
  spireInst.computeBoundingSphere();
  group.add(spireInst);

  function updateEnvironment(
    dt: number,
    elapsed = 0,
    gateBroken = false,
    golemView: GolemViewSnapshot | null = null
  ): void {
    boostTex.offset.y = (boostTex.offset.y - dt * 1.65) % 1;
    lavaTex.offset.x = (lavaTex.offset.x + dt * 0.015) % 1;
    lavaTex.offset.y = (lavaTex.offset.y + dt * 0.022) % 1;
    lavaFallTex.offset.y = (lavaFallTex.offset.y + dt * 0.95) % 1;
    waterMaps.map.offset.y = (waterMaps.map.offset.y + dt * 0.14) % 1;
    waterMaps.normalMap.offset.x = (waterMaps.normalMap.offset.x + dt * 0.08) % 1;

    if (golemCtrl) {
      golemCtrl.update(dt, elapsed, golemView);
    }

    // Animated Volcanic Lava Geysers synced with deterministic getGeyserState()
    for (let i = 0; i < animatedGeysers.length; i++) {
      const g = animatedGeysers[i];
      const st = getGeyserState(g.zone, elapsed);
      if (st.phaseState === 'idle') {
        g.jetCol.visible = false;
        g.jetCore.visible = false;
        g.jetCrown.visible = false;
        g.ringMat.color.setHex(0x9a3412);
        g.ringMat.opacity = 0.32;
        g.ringMesh.scale.setScalar(0.9);
      } else if (st.phaseState === 'warning') {
        g.jetCol.visible = false;
        g.jetCore.visible = false;
        g.jetCrown.visible = false;
        g.ringMat.color.setHex(0xfacc15);
        g.ringMat.opacity = 0.55 + Math.sin(elapsed * 22 + i) * 0.3;
        g.ringMesh.scale.setScalar(0.92 + Math.sin(elapsed * 18 + i) * 0.14);
      } else {
        const h = 15.0 * st.intensity;
        const wobble = 1.0 + Math.sin(elapsed * 24 + i) * 0.12;
        g.jetCol.visible = true;
        g.jetCore.visible = true;
        g.jetCrown.visible = true;
        g.jetCol.scale.set(wobble, h, wobble);
        g.jetCore.scale.set(wobble, h * 1.04, wobble);
        g.jetCrown.position.y = g.zone.y + h + 0.6;
        g.jetCrown.scale.setScalar(0.85 + st.intensity * 0.6);
        g.ringMat.color.setHex(0xef4444);
        g.ringMat.opacity = 0.9;
        g.ringMesh.scale.setScalar(1.08);
      }
    }

    // Animated Falling Magma Pyroclast Boulders
    for (let i = 0; i < animatedBoulders.length; i++) {
      const { mesh, ring, zone } = animatedBoulders[i];
      const pose = getRockfallPose(zone, elapsed);
      mesh.position.set(pose.x, pose.y, pose.z);
      mesh.rotation.x += dt * 3.1;
      mesh.rotation.z += dt * 2.2;
      mesh.visible = pose.y > zone.y - 3.5;

      const cycle = ((elapsed + zone.phase) % zone.period) / zone.period;
      ring.visible = cycle < 0.72;
      ring.scale.setScalar(0.85 + Math.sin(elapsed * 8 + i) * 0.15);
    }

    if (gateDoorsGroup) {
      gateDoorsGroup.visible = !gateBroken;
    }
    if (gateRingMesh) {
      gateRingMesh.visible = !gateBroken;
      gateRingMesh.scale.setScalar(0.92 + Math.sin(elapsed * 6) * 0.08);
    }

    for (let i = 0; i < smokeMeshes.length; i++) {
      smokeMeshes[i].position.y = -10 + (i % 3) * 8.5 + Math.sin(elapsed * 0.4 + i) * 2.4;
    }
    craterPlume.scale.setScalar(0.96 + Math.sin(elapsed * 1.4) * 0.05);
  }

  return {
    trackId: 'volcano',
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
