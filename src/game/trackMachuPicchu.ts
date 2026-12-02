import * as THREE from 'three';
import { heightCanvasToNormalMap } from './pbrTextures';
import type { TrackData } from './track';
import { createTrackMath, getRockfallPose, type GolemViewSnapshot } from './trackMath';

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

function createAndeanSkyTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#16468f');
  grad.addColorStop(0.24, '#3882d4');
  grad.addColorStop(0.42, '#86c0ee');
  grad.addColorStop(0.50, '#d8ecf9');
  grad.addColorStop(0.56, '#c4d8cf');
  grad.addColorStop(1.0, '#2c462f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  for (let i = 0; i < 120; i++) {
    const cx = Math.random() * 1024;
    const cy = 90 + Math.random() * 148;
    const rx = 38 + Math.random() * 98;
    const ry = 12 + Math.random() * 24;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const cGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    const alpha = 0.16 + Math.random() * 0.25;
    cGrad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    cGrad.addColorStop(0.6, `rgba(241, 248, 255, ${alpha * 0.55})`);
    cGrad.addColorStop(1, 'rgba(241, 248, 255, 0)');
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

function createIncaRoadMaps(maxAnisotropy: number): {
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

  ctx.fillStyle = '#a98a62';
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#e5e5e5';
  rCtx.fillRect(0, 0, size, size);

  const rows = 14;
  const cols = 12;
  const cellH = size / rows;
  const cellW = size / cols;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cellW * 0.45);
    for (let c = -1; c <= cols; c++) {
      const sx = c * cellW + offset + 3;
      const sy = r * cellH + 3;
      const sw = cellW - 6;
      const sh = cellH - 6;
      const warmStone = c < 2 || c > cols - 3;
      const baseV = warmStone
        ? 120 + Math.floor(Math.random() * 35)
        : 155 + Math.floor(Math.random() * 30);
      ctx.fillStyle = warmStone
        ? `rgba(${baseV}, ${baseV - 8}, ${baseV - 18}, 0.52)`
        : `rgba(${baseV + 18}, ${baseV - 4}, ${baseV - 34}, 0.36)`;
      ctx.fillRect(sx, sy, sw, sh);

      const hv = 135 + Math.floor(Math.random() * 40);
      hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hCtx.fillRect(sx, sy, sw, sh);
    }
  }

  for (let i = 0; i < 42000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const sz = Math.random() < 0.7 ? 2 : 3;
    const shade = 92 + Math.floor(Math.random() * 88);
    ctx.fillStyle = `rgba(${shade + 22}, ${shade + 5}, ${shade - 18}, 0.45)`;
    ctx.fillRect(x, y, sz, sz);
    const hv = 85 + Math.floor(Math.random() * 115);
    hCtx.fillStyle = `rgba(${hv},${hv},${hv},0.65)`;
    hCtx.fillRect(x, y, sz, sz);
  }

  for (const gx of [235, 365, 655, 785]) {
    const grad = ctx.createLinearGradient(gx - 48, 0, gx + 48, 0);
    grad.addColorStop(0, 'rgba(92, 69, 44, 0)');
    grad.addColorStop(0.5, 'rgba(92, 69, 44, 0.38)');
    grad.addColorStop(1, 'rgba(92, 69, 44, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(gx - 48, 0, 96, size);
  }

  ctx.fillStyle = 'rgba(248, 240, 224, 0.65)';
  ctx.fillRect(26, 0, 10, size);
  ctx.fillRect(size - 36, 0, 10, size);

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const normalMap = heightCanvasToNormalMap(hCanvas, 2.2, 1, 1, maxAnisotropy);
  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, normalMap, roughnessMap };
}

function createIncaStoneWallMaps(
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

  ctx.fillStyle = '#383634';
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#242424';
  hCtx.fillRect(0, 0, size, size);

  const rows = 8;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    let x = (r % 2) * -32;
    while (x < size) {
      const bw = 54 + Math.floor(Math.random() * 58);
      const bh = rowH - 5;
      const g = 102 + Math.floor(Math.random() * 44);
      const warm = Math.floor(Math.random() * 14);
      ctx.fillStyle = `rgb(${g + warm}, ${g + warm - 3}, ${g - 6})`;
      ctx.fillRect(x + 2, r * rowH + 2, bw - 4, bh);

      if (Math.random() < 0.35) {
        ctx.fillStyle = 'rgba(84, 118, 52, 0.55)';
        ctx.fillRect(x + 4, r * rowH + 2, Math.min(bw - 8, 22), 5);
      }

      const hv = 165 + Math.floor(Math.random() * 75);
      hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hCtx.fillRect(x + 3, r * rowH + 3, bw - 6, bh - 2);
      x += bw;
    }
  }

  for (let i = 0; i < 8500; i++) {
    const px = Math.random() * size;
    const py = Math.random() * size;
    const v = 70 + Math.floor(Math.random() * 110);
    ctx.fillStyle = `rgba(${v},${v},${v - 4},0.28)`;
    ctx.fillRect(px, py, 2, 2);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repX, repY);
  map.anisotropy = maxAnisotropy;

  const normalMap = heightCanvasToNormalMap(hc, 2.8, repX, repY, maxAnisotropy);
  return { map, normalMap };
}

function createBoostChevronTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 512);

  ctx.fillStyle = 'rgba(10, 25, 48, 0.72)';
  ctx.fillRect(16, 12, 224, 488);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 16, 216, 480);

  const colors = ['#38bdf8', '#facc15', '#fb923c'];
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

function createShortcutSignTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#064e3b';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 176);

  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ATAJO INCA →', 256, 72);

  ctx.fillStyle = '#6ee7b7';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('ROMPE PUERTAS CON PODER', 256, 138);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createTurquoiseWaterMaps(maxAnisotropy: number): {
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

  ctx.fillStyle = '#1896b8';
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1400; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 18 + Math.random() * 54;
    const bright = Math.random() > 0.45;
    ctx.fillStyle = bright ? 'rgba(186, 242, 255, 0.34)' : 'rgba(12, 96, 128, 0.28)';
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

function createMudTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#6b472b';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 2200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 2 + Math.random() * 8;
    ctx.fillStyle =
      Math.random() > 0.45 ? 'rgba(72, 46, 24, 0.45)' : 'rgba(130, 96, 62, 0.38)';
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

function createWaterfallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0.0, 'rgba(186, 242, 255, 0.25)');
  grad.addColorStop(0.2, 'rgba(214, 248, 255, 0.82)');
  grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.8, 'rgba(194, 244, 255, 0.82)');
  grad.addColorStop(1.0, 'rgba(186, 242, 255, 0.25)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 512;
    const h = 24 + Math.random() * 68;
    ctx.fillStyle = Math.random() > 0.3 ? 'rgba(255,255,255,0.55)' : 'rgba(56,189,248,0.45)';
    ctx.fillRect(x, y, 3, h);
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
  ctx.fillStyle = '#facc15';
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

function createLightningDoorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#713f12';
  ctx.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x += 42) {
    ctx.fillStyle = x % 84 === 0 ? '#854d0e' : '#6b3e11';
    ctx.fillRect(x + 2, 4, 38, 248);
  }
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 28, 256, 18);
  ctx.fillRect(0, 210, 256, 18);

  // Glowing golden lightning bolt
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

function buildLlamaMesh(
  woolMat: THREE.Material,
  accentMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.72, 1.35), woolMat);
  body.position.set(0, 1.05, 0);
  body.castShadow = true;

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.95, 7), woolMat);
  neck.position.set(0, 1.65, 0.5);
  neck.rotation.x = 0.14;
  neck.castShadow = true;

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.35, 0.52), woolMat);
  head.position.set(0, 2.08, 0.68);
  head.castShadow = true;

  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.16, 0.55), accentMat);
  saddle.position.set(0, 1.4, -0.05);

  const legGeo = new THREE.CylinderGeometry(0.09, 0.08, 0.75, 6);
  for (const [lx, lz] of [
    [-0.22, 0.44],
    [0.22, 0.44],
    [-0.22, -0.44],
    [0.22, -0.44],
  ]) {
    const leg = new THREE.Mesh(legGeo, woolMat);
    leg.position.set(lx, 0.37, lz);
    leg.castShadow = true;
    g.add(leg);
  }
  g.add(body, neck, head, saddle);
  return g;
}

export function buildMachuPicchuTrack(renderer: THREE.WebGLRenderer): TrackData {
  const math = createTrackMath('machu_picchu');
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

  const skyTex = createAndeanSkyTexture(maxAniso);
  const roadMaps = createIncaRoadMaps(maxAniso);
  const stoneWallMaps = createIncaStoneWallMaps(maxAniso, 5, 2);
  const citadelWallMaps = createIncaStoneWallMaps(maxAniso, 3, 1);
  const boostTex = createBoostChevronTexture(maxAniso);
  const shortcutSignTex = createShortcutSignTexture(maxAniso);
  const waterMaps = createTurquoiseWaterMaps(maxAniso);
  const mudTex = createMudTexture(maxAniso);
  const waterfallTex = createWaterfallTexture(maxAniso);
  const finishTex = createFinishTexture(maxAniso);
  const warningTex = createWarningSignTexture(maxAniso);
  const doorTex = createLightningDoorTexture(maxAniso);

  disposables.push(
    skyTex,
    roadMaps.map,
    roadMaps.normalMap,
    roadMaps.roughnessMap,
    stoneWallMaps.map,
    stoneWallMaps.normalMap,
    citadelWallMaps.map,
    citadelWallMaps.normalMap,
    boostTex,
    shortcutSignTex,
    waterMaps.map,
    waterMaps.normalMap,
    mudTex,
    waterfallTex,
    finishTex,
    warningTex,
    doorTex
  );

  // 1. Crisp Expansive Andean Sky Dome
  const skyGeo = new THREE.SphereGeometry(2600, 32, 20);
  const skyMat = new THREE.MeshBasicMaterial({
    map: skyTex,
    side: THREE.BackSide,
    fog: false,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyMesh);
  disposables.push(skyGeo, skyMat);

  // 2. Sculpted Giant Andean Valley, Ridges, Canyon & Huayna Picchu Peaks
  const terrainSize = 2850;
  const terrainSeg = 176;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSeg, terrainSeg);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const tColors = new Float32Array(posAttr.count * 3);
  const col = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const wx = posAttr.getX(i);
    const wz = posAttr.getZ(i);

    // Coarse-to-fine lookup on 2400 main road samples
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

    // Also measure clearance to shortcut corridor so terrain sits cleanly underneath it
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

    const n1 = fbm2D(wx * 0.0038 + 3.4, wz * 0.0038 - 2.1, 4);
    const n2 = fbm2D(wx * 0.014, wz * 0.014, 3);

    const isBridgeSpan =
      bridgeRange &&
      nearestSample.t >= bridgeRange.tStart - 0.006 &&
      nearestSample.t <= bridgeRange.tEnd + 0.006;

    const isWaterSpan = waterZones.some(
      (wzItem) => nearestSample.t >= wzItem.tStart - 0.006 && nearestSample.t <= wzItem.tEnd + 0.006
    );

    const inCenterBowl = Math.hypot(wx + 80, wz + 20) < 430;

    let h = -8;
    if (isBridgeSpan && dist < halfWidth + 48) {
      // Deep gorge carved underneath the Puente Colgante
      h = -36 + n2 * 4;
    } else if (isWaterSpan && dist < halfWidth + 24) {
      h = nearestSample.y - 0.9;
    } else if (minRoadDist < halfWidth + 3.5) {
      // Hug cleanly just underneath main/shortcut road ribbon
      h = roadRefY - 0.72;
    } else if (minRoadDist < halfWidth + 110) {
      const away = minRoadDist - (halfWidth + 3.5);
      if (inCenterBowl) {
        h = 5.0 + Math.min(18, away * 0.16) + n2 * 4.2;
      } else if (wz < -420 && wx < 420) {
        // Towering granite cliff ridge behind Caída de Rocas
        h = roadRefY - 0.5 + Math.min(58, away * 0.56) * (0.65 + n1 * 0.7);
      } else {
        h = Math.max(-34, roadRefY - 2.0 - away * 0.28 + (n1 - 0.45) * 26);
      }
    } else if (inCenterBowl) {
      h = 7.5 + n2 * 5.0;
    } else {
      const radial = Math.hypot(wx, wz);
      if (radial > 880) {
        h = -42 + Math.pow((radial - 880) / 360, 1.32) * 145 * (0.45 + n1);
      } else {
        h = -34 + n1 * 36;
      }
    }

    // Iconic Huayna Picchu spire looming north of the citadel
    const dHuayna = Math.hypot((wx + 60) * 1.15, (wz + 1090) * 0.95);
    if (dHuayna < 390) {
      const peakH =
        310 * Math.pow(Math.max(0, 1 - dHuayna / 390), 1.42) * (0.85 + n2 * 0.28);
      h = Math.max(h, peakH - 20);
    }

    // Twin peak Uña Picchu to the right of Huayna Picchu
    const dTwin = Math.hypot((wx - 280) * 1.22, (wz + 1020) * 1.02);
    if (dTwin < 270) {
      const twinH =
        215 * Math.pow(Math.max(0, 1 - dTwin / 270), 1.38) * (0.85 + n2 * 0.25);
      h = Math.max(h, twinH - 16);
    }

    posAttr.setY(i, h);

    if (isWaterSpan && dist < halfWidth + 32) {
      col.setRGB(0.11, 0.44, 0.54);
    } else if (h > 92 || (wz < -450 && h > 44 && n1 > 0.52)) {
      col.setRGB(0.41 + n2 * 0.1, 0.41 + n2 * 0.1, 0.39 + n2 * 0.08);
    } else if (h > 10) {
      col.setRGB(0.24 + n2 * 0.14, 0.48 + n1 * 0.16, 0.18 + n2 * 0.08);
    } else {
      col.setRGB(0.19 + n2 * 0.1, 0.4 + n1 * 0.12, 0.15 + n2 * 0.06);
    }
    tColors[i * 3] = col.r;
    tColors[i * 3 + 1] = col.g;
    tColors[i * 3 + 2] = col.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(tColors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);
  disposables.push(terrainGeo, terrainMat);

  // 3. Distant Andean Mountain Ring & Drifting Valley Mist Clouds
  const mountainMat = new THREE.MeshStandardMaterial({
    color: 0x3b5c49,
    roughness: 0.96,
    metalness: 0.02,
  });
  disposables.push(mountainMat);
  for (let m = 0; m < 20; m++) {
    const ang = (m / 20) * Math.PI * 2;
    const rad = 1480 + (m % 3) * 145;
    const height = 380 + (m % 4) * 95;
    const peakGeo = new THREE.ConeGeometry(340 + (m % 3) * 75, height, 6);
    const peak = new THREE.Mesh(peakGeo, mountainMat);
    peak.position.set(Math.cos(ang) * rad, height * 0.34 - 40, Math.sin(ang) * rad);
    peak.rotation.y = m * 0.7;
    group.add(peak);
    disposables.push(peakGeo);
  }

  const cloudMat = new THREE.MeshBasicMaterial({
    color: 0xf1f5f9,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });
  const cloudGeo = new THREE.CylinderGeometry(85, 115, 9.5, 14);
  const cloudMeshes: THREE.Mesh[] = [];
  for (let c = 0; c < 26; c++) {
    const ang = (c / 26) * Math.PI * 2;
    const r = 820 + (c % 4) * 155;
    const cm = new THREE.Mesh(cloudGeo, cloudMat);
    cm.position.set(Math.cos(ang) * r, -24 + (c % 3) * 7.5, Math.sin(ang) * r);
    cm.scale.set(1.4 + (c % 2) * 0.5, 1, 0.75 + (c % 3) * 0.25);
    cm.rotation.y = ang;
    group.add(cm);
    cloudMeshes.push(cm);
  }
  disposables.push(cloudMat, cloudGeo);

  // 4. Main Inca Trail Road Ribbon, Retaining Walls & Red/White Curbs (leaving Shortcut Fork open!)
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
    const cr = stripe ? 0.88 : 0.96;
    const cg = stripe ? 0.16 : 0.96;
    const cb = stripe ? 0.16 : 0.96;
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
    roughness: 0.9,
    metalness: 0.02,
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
    map: stoneWallMaps.map,
    normalMap: stoneWallMaps.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughness: 0.92,
    side: THREE.DoubleSide,
  });
  const wallMesh = new THREE.Mesh(wallGeo, wallMat);
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  group.add(wallMesh);
  disposables.push(wallGeo, wallMat);

  const curbMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.65,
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

  // Instanced Inca Stone Parapet Blocks (skips fork gaps so shortcut mouth is wide open)
  const postGeo = new THREE.BoxGeometry(1.4, 0.95, 1.0);
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x8a857e,
    map: citadelWallMaps.map,
    normalMap: citadelWallMaps.normalMap,
    roughness: 0.92,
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

  // Shared Inca stone material
  const incaStoneMat = new THREE.MeshStandardMaterial({
    color: 0x9c968d,
    map: citadelWallMaps.map,
    normalMap: citadelWallMaps.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.9,
  });
  disposables.push(incaStoneMat);

  // 4B. TRUE BREAKABLE-GATE SHORTCUT ROAD ("ATAJO DEL TEMPLO DORADO")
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
      color: 0xfde68a,
      map: roadMaps.map,
      normalMap: roadMaps.normalMap,
      roughness: 0.85,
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

    // Overhead "ATAJO INCA →" Signboard just before the fork
    const forkSignPt = getPointAtT(
      shortcut.entryT - 0.012,
      halfWidth * 0.45 * shortcut.forkSide
    );
    const signPost = new THREE.Group();
    signPost.position.set(forkSignPt.x, forkSignPt.y, forkSignPt.z);
    signPost.rotation.y = forkSignPt.yaw;
    const sPoleGeo = new THREE.CylinderGeometry(0.24, 0.28, 7.6, 8);
    const sPole = new THREE.Mesh(sPoleGeo, incaStoneMat);
    sPole.position.set(halfWidth * 0.55 * shortcut.forkSide, 3.8, 0);
    const sBoardGeo = new THREE.BoxGeometry(10.5, 4.0, 0.45);
    const sBoardMat = new THREE.MeshStandardMaterial({
      map: shortcutSignTex,
      emissive: 0x059669,
      emissiveIntensity: 0.35,
      roughness: 0.45,
    });
    const sBoard = new THREE.Mesh(sBoardGeo, sBoardMat);
    sBoard.position.set(0, 7.6, 0);
    sBoard.rotation.y = Math.PI; // face approaching drivers
    signPost.add(sPole, sBoard);
    group.add(signPost);
    disposables.push(sPoleGeo, sBoardGeo, sBoardMat);

    // Boost Pad inside the shortcut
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

  // 5. SALIDA / META Inca Stone Archway + Traffic Lights + Festive Flags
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
  const leftPillar = new THREE.Mesh(pillarBaseGeo, incaStoneMat);
  leftPillar.position.set(-(halfWidth + 1.6), 5.6, 0);
  leftPillar.castShadow = true;
  const rightPillar = new THREE.Mesh(pillarBaseGeo, incaStoneMat);
  rightPillar.position.set(halfWidth + 1.6, 5.6, 0);
  rightPillar.castShadow = true;

  const lintelGeo = new THREE.BoxGeometry(halfWidth * 2 + 7.2, 2.6, 3.4);
  const lintel = new THREE.Mesh(lintelGeo, incaStoneMat);
  lintel.position.set(0, 11.4, 0);
  lintel.castShadow = true;

  const crownGeo = new THREE.BoxGeometry(halfWidth * 1.5, 1.4, 2.6);
  const crown = new THREE.Mesh(crownGeo, incaStoneMat);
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

  const flagColors = [0xef4444, 0xfacc15, 0x22c55e, 0x38bdf8, 0xa855f7];
  const buntingGeo = new THREE.ConeGeometry(0.45, 0.95, 3);
  buntingGeo.rotateX(Math.PI);
  disposables.push(buntingGeo);
  for (let f = 0; f < 16; f++) {
    const fMat = new THREE.MeshStandardMaterial({
      color: flagColors[f % flagColors.length],
      roughness: 0.75,
    });
    disposables.push(fMat);
    const fm = new THREE.Mesh(buntingGeo, fMat);
    const fx = -halfWidth + 1.5 + (f / 15) * (halfWidth * 2 - 3);
    const sag = Math.sin((f / 15) * Math.PI) * 1.15;
    fm.position.set(fx, 9.5 - sag, 1.9);
    startGroup.add(fm);
  }

  const housingGeo = new THREE.BoxGeometry(5.6, 1.75, 0.9);
  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x1c1917,
    roughness: 0.55,
    metalness: 0.3,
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

  // 6. TÚNEL INCA (320-unit stone vault with interior flaming torches)
  if (tunnelRange) {
    const tunnelWallMat = new THREE.MeshStandardMaterial({
      color: 0x625e57,
      map: stoneWallMaps.map,
      normalMap: stoneWallMaps.normalMap,
      roughness: 0.94,
      side: THREE.DoubleSide,
    });
    const torchFlameMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf97316,
      emissiveIntensity: 3.4,
      roughness: 0.25,
    });
    const torchWoodMat = new THREE.MeshStandardMaterial({
      color: 0x451a03,
      roughness: 0.9,
    });
    disposables.push(tunnelWallMat, torchFlameMat, torchWoodMat);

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
        const h = Math.sin(theta) * 12.6 + 0.5;
        tunPos.push(pt.x + pt.nx * lat, pt.y + h, pt.z + pt.nz * lat);
        tunUvs.push(a / archPts, (i / tSteps) * 7);
      }

      if (i % 4 === 0 && i > 0 && i < tSteps) {
        for (const side of [-1, 1]) {
          const stick = new THREE.Mesh(
            new THREE.CylinderGeometry(0.12, 0.1, 1.2, 6),
            torchWoodMat
          );
          stick.position.set(
            pt.x + pt.nx * side * (halfWidth + 0.2),
            pt.y + 4.0,
            pt.z + pt.nz * side * (halfWidth + 0.2)
          );
          const flame = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.95, 6), torchFlameMat);
          flame.position.set(stick.position.x, stick.position.y + 0.85, stick.position.z);
          group.add(stick, flame);
          disposables.push(stick.geometry, flame.geometry);
        }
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
        incaStoneMat
      );
      cap.position.set(0, 13.0, 0);
      cap.castShadow = true;
      portal.add(cap);
      group.add(portal);
      disposables.push(cap.geometry);
    }
  }

  // 7. ACELERADORES (7 Main Track Turbo Boost Pads)
  const padGeo = new THREE.PlaneGeometry(7.8, 12.5);
  padGeo.rotateX(-Math.PI / 2);
  const padMat = new THREE.MeshBasicMaterial({
    map: boostTex,
    transparent: true,
    opacity: 0.95,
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

  // 8. 3 RAMPAS AÉREAS (Andenes, Cóndor, Cañón)
  const timberMat = new THREE.MeshStandardMaterial({ color: 0x7c4a21, roughness: 0.85 });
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
  disposables.push(timberMat, rampDeckGeo, rampArrowGeo, rampArrowMat);

  for (const ramp of ramps) {
    const rampGroup = new THREE.Group();
    rampGroup.position.set(ramp.x, ramp.y, ramp.z);
    rampGroup.rotation.y = ramp.yaw;

    const rampDeck = new THREE.Mesh(rampDeckGeo, timberMat);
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

  // 9. 6 CAÍDA DE ROCAS (Animated Boulders + Ground Danger Target Circles + Warning Signs)
  const boulderGeo = new THREE.DodecahedronGeometry(1.85, 1);
  const boulderMat = new THREE.MeshStandardMaterial({
    color: 0x847462,
    map: citadelWallMaps.map,
    normalMap: citadelWallMaps.normalMap,
    roughness: 0.92,
  });
  const dangerRingGeo = new THREE.RingGeometry(2.3, 3.3, 24);
  dangerRingGeo.rotateX(-Math.PI / 2);
  const dangerRingMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const signMat = new THREE.MeshStandardMaterial({
    map: warningTex,
    roughness: 0.5,
  });
  const signPostMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
  disposables.push(boulderGeo, boulderMat, dangerRingGeo, dangerRingMat, signMat, signPostMat);

  const animatedBoulders: Array<{
    mesh: THREE.Mesh;
    ring: THREE.Mesh;
    zone: (typeof rockfallZones)[number];
  }> = [];

  rockfallZones.forEach((zone, idx) => {
    const rock = new THREE.Mesh(boulderGeo, boulderMat);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);

    const ring = new THREE.Mesh(dangerRingGeo, dangerRingMat);
    ring.position.set(zone.x, zone.y + 0.08, zone.z);
    group.add(ring);

    animatedBoulders.push({ mesh: rock, ring, zone });

    if (idx === 0 || idx === 3) {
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

  // 9B. 2 ZONAS DE DERRUMBE / LODO (Landslide Mud & Loose Scree Decals)
  const mudMat = new THREE.MeshStandardMaterial({
    map: mudTex,
    roughness: 0.96,
    transparent: true,
    opacity: 0.92,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  disposables.push(mudMat);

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
    const mMesh = new THREE.Mesh(mGeo, mudMat);
    mMesh.receiveShadow = true;
    group.add(mMesh);
    disposables.push(mGeo);
  }

  // 10. PUERTAS ROMPIBLES DEL ATAJO (Golden Lightning Doors inside Shortcut Corridor)
  let gateDoorsGroup: THREE.Group | null = null;
  if (breakableGate && shortcut) {
    const gateHalf = shortcut.halfWidth;
    const gateGroup = new THREE.Group();
    gateGroup.position.set(breakableGate.x, breakableGate.y, breakableGate.z);
    gateGroup.rotation.y = breakableGate.yaw;
    group.add(gateGroup);

    const gPillarGeo = new THREE.BoxGeometry(2.8, 9.2, 2.8);
    const gL = new THREE.Mesh(gPillarGeo, incaStoneMat);
    gL.position.set(-(gateHalf + 0.5), 4.6, 0);
    gL.castShadow = true;
    const gR = new THREE.Mesh(gPillarGeo, incaStoneMat);
    gR.position.set(gateHalf + 0.5, 4.6, 0);
    gR.castShadow = true;
    const gTop = new THREE.Mesh(
      new THREE.BoxGeometry(gateHalf * 2 + 4.2, 2.0, 2.6),
      incaStoneMat
    );
    gTop.position.set(0, 9.2, 0);
    gTop.castShadow = true;
    gateGroup.add(gL, gR, gTop);
    disposables.push(gPillarGeo, gTop.geometry);

    gateDoorsGroup = new THREE.Group();
    const doorMat = new THREE.MeshStandardMaterial({
      map: doorTex,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.55,
      roughness: 0.55,
    });
    const doorGeo = new THREE.BoxGeometry(gateHalf - 0.3, 6.8, 0.9);
    const leftDoor = new THREE.Mesh(doorGeo, doorMat);
    leftDoor.position.set(-(gateHalf * 0.5), 3.4, 0);
    const rightDoor = new THREE.Mesh(doorGeo, doorMat);
    rightDoor.position.set(gateHalf * 0.5, 3.4, 0);
    gateDoorsGroup.add(leftDoor, rightDoor);
    gateGroup.add(gateDoorsGroup);
    disposables.push(doorMat, doorGeo);

    // Golden floor ring right ahead of gate
    const gRingGeo = new THREE.RingGeometry(4.5, 6.2, 24);
    gRingGeo.rotateX(-Math.PI / 2);
    const gRingMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    gateRingMesh = new THREE.Mesh(gRingGeo, gRingMat);
    gateRingMesh.position.set(0, 0.16, 0);
    gateGroup.add(gateRingMesh);
    disposables.push(gRingGeo, gRingMat);
  }

  // 11. GRAN PUENTE COLGANTE + ROARING CASCADA OVER GORGE
  if (bridgeRange) {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4a21, roughness: 0.88 });
    disposables.push(woodMat);

    const bSteps = 44;
    const plankGeo = new THREE.BoxGeometry(halfWidth * 2 + 1.2, 0.4, 2.5);
    const postBGeo = new THREE.CylinderGeometry(0.22, 0.25, 2.8, 6);
    disposables.push(plankGeo, postBGeo);

    for (let i = 0; i <= bSteps; i++) {
      const tVal = THREE.MathUtils.lerp(bridgeRange.tStart, bridgeRange.tEnd, i / bSteps);
      const pt = getPointAtT(tVal, 0);
      const plank = new THREE.Mesh(plankGeo, woodMat);
      plank.position.set(pt.x, pt.y + 0.14, pt.z);
      plank.rotation.y = pt.yaw;
      plank.receiveShadow = true;
      group.add(plank);

      if (i % 2 === 0) {
        for (const side of [-1, 1]) {
          const post = new THREE.Mesh(postBGeo, woodMat);
          post.position.set(
            pt.x + pt.nx * side * (halfWidth + 0.65),
            pt.y + 1.4,
            pt.z + pt.nz * side * (halfWidth + 0.65)
          );
          post.castShadow = true;
          group.add(post);
        }
      }
    }

    for (const tEdge of [bridgeRange.tStart, bridgeRange.tEnd]) {
      const bp = getPointAtT(tEdge, 0);
      const towerGeo = new THREE.BoxGeometry(3.0, 9.2, 3.0);
      disposables.push(towerGeo);
      for (const side of [-1, 1]) {
        const tower = new THREE.Mesh(towerGeo, incaStoneMat);
        tower.position.set(
          bp.x + bp.nx * side * (halfWidth + 1.2),
          bp.y + 3.4,
          bp.z + bp.nz * side * (halfWidth + 1.2)
        );
        tower.castShadow = true;
        group.add(tower);
      }
    }

    // Roaring Animated Multi-Stream Cascada pouring beside the suspension bridge
    const bridgeMid = getPointAtT((bridgeRange.tStart + bridgeRange.tEnd) * 0.5, 0);
    const waterfallGeo = new THREE.PlaneGeometry(42, 68);
    const waterfallMat = new THREE.MeshBasicMaterial({
      map: waterfallTex,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    });
    const waterfallMesh = new THREE.Mesh(waterfallGeo, waterfallMat);
    waterfallMesh.position.set(
      bridgeMid.x - bridgeMid.nx * 58,
      bridgeMid.y - 12,
      bridgeMid.z - bridgeMid.nz * 58
    );
    waterfallMesh.rotation.y = bridgeMid.yaw + Math.PI * 0.45;
    group.add(waterfallMesh);
    disposables.push(waterfallGeo, waterfallMat);
  }

  // 12. 2 ZONAS DE AGUA (Turquoise Urubamba River Crossings + Dry Plank Skill Edge)
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    map: waterMaps.map,
    normalMap: waterMaps.normalMap,
    roughness: 0.16,
    metalness: 0.45,
    transparent: true,
    opacity: 0.78,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  disposables.push(waterMat);

  for (const wz of waterZones) {
    const wSteps = 18;
    const wPos: number[] = [];
    const wUvs: number[] = [];
    const wIdx: number[] = [];
    for (let i = 0; i <= wSteps; i++) {
      const tVal = THREE.MathUtils.lerp(wz.tStart, wz.tEnd, i / wSteps);
      const pt = getPointAtT(tVal, 0);
      wPos.push(
        pt.x - pt.nx * (halfWidth + 24),
        pt.y + 0.16,
        pt.z - pt.nz * (halfWidth + 24),
        pt.x + pt.nx * (halfWidth + 24),
        pt.y + 0.16,
        pt.z + pt.nz * (halfWidth + 24)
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
    const wMesh = new THREE.Mesh(wGeo, waterMat);
    wMesh.receiveShadow = true;
    group.add(wMesh);
    disposables.push(wGeo);
  }

  // 13. ENLARGED CENTRAL CIUDADELA DE MACHU PICCHU (5 Stepped Green Andenes + Stone Ruins + Llamas)
  const citadelGroup = new THREE.Group();
  citadelGroup.position.set(-110, 7.0, -35);
  group.add(citadelGroup);

  const grassMat = new THREE.MeshStandardMaterial({ color: 0x5d9635, roughness: 0.88 });
  const graniteMat = new THREE.MeshStandardMaterial({
    color: 0x999288,
    map: citadelWallMaps.map,
    normalMap: citadelWallMaps.normalMap,
    roughness: 0.9,
  });
  disposables.push(grassMat, graniteMat);

  const terraceConfigs = [
    { w: 340, d: 260, h: 7.5, y: 0 },
    { w: 280, d: 210, h: 7.0, y: 7.2 },
    { w: 220, d: 162, h: 6.5, y: 13.9 },
    { w: 165, d: 120, h: 6.0, y: 20.1 },
    { w: 112, d: 82, h: 5.5, y: 25.8 },
  ];
  for (const tc of terraceConfigs) {
    const stoneWall = new THREE.Mesh(new THREE.BoxGeometry(tc.w, tc.h, tc.d), graniteMat);
    stoneWall.position.set(0, tc.y + tc.h * 0.5, 0);
    stoneWall.castShadow = true;
    stoneWall.receiveShadow = true;

    const topLawn = new THREE.Mesh(
      new THREE.BoxGeometry(tc.w - 2.0, 0.5, tc.d - 2.0),
      grassMat
    );
    topLawn.position.set(0, tc.y + tc.h + 0.16, 0);
    topLawn.receiveShadow = true;

    citadelGroup.add(stoneWall, topLawn);
    disposables.push(stoneWall.geometry, topLawn.geometry);
  }

  // Stone ruins houses + Intihuatana altar on top citadel plaza (y = 31.5)
  const buildingLayouts: Array<[number, number, number, number, number, number]> = [
    [-34, 31.5, -18, 18, 7.5, 11],
    [-8, 31.5, -22, 22, 8.2, 13],
    [26, 31.5, -16, 18, 7.5, 11],
    [-30, 31.5, 16, 17, 7.2, 11],
    [24, 31.5, 18, 19, 7.8, 12],
    [-4, 31.5, 22, 15, 6.8, 9],
    [-72, 26.2, -8, 15, 6.2, 10],
    [68, 26.2, 6, 15, 6.2, 10],
    [0, 31.5, 0, 7.5, 10.5, 7.5], // Intihuatana solar stone pillar
  ];
  for (const [bx, by, bz, bw, bh, bd] of buildingLayouts) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), graniteMat);
    wall.position.set(bx, by + bh * 0.5, bz);
    wall.castShadow = true;
    wall.receiveShadow = true;
    citadelGroup.add(wall);
    disposables.push(wall.geometry);
  }

  // 8 Grazing Llamas across terraces
  const woolMat = new THREE.MeshStandardMaterial({ color: 0xf5efe6, roughness: 0.9 });
  const saddleMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.7 });
  disposables.push(woolMat, saddleMat);
  const llamaSpots: Array<[number, number, number, number]> = [
    [-64, 26.3, 38, 0.6],
    [-56, 26.3, 44, 1.4],
    [12, 31.6, 6, -0.5],
    [66, 20.5, -42, 2.2],
    [-92, 20.5, -36, 0.9],
    [88, 14.3, 46, -1.2],
    [-118, 14.3, 52, 2.6],
    [18, 31.6, -8, 1.1],
  ];
  for (const [lx, ly, lz, rot] of llamaSpots) {
    const llama = buildLlamaMesh(woolMat, saddleMat);
    llama.position.set(lx, ly, lz);
    llama.rotation.y = rot;
    llama.scale.setScalar(1.35);
    citadelGroup.add(llama);
  }

  // 14. 260 Instanced Andean Cloud-Forest Trees around Mountain Ridges
  const treeSpots: Array<{ x: number; z: number; y: number }> = [];
  for (let attempt = 0; attempt < 2400 && treeSpots.length < 260; attempt++) {
    const rx = (Math.random() - 0.5) * 2100;
    const rz = (Math.random() - 0.5) * 1650;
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
        if ((rx - sc.x) ** 2 + (rz - sc.z) ** 2 < (shortcut.halfWidth + 9) ** 2) {
          scClose = true;
          break;
        }
      }
    }
    if (
      !scClose &&
      minDistSq > (halfWidth + 10) * (halfWidth + 10) &&
      minDistSq < (halfWidth + 95) * (halfWidth + 95) &&
      Math.hypot(rx + 110, rz + 35) > 195
    ) {
      treeSpots.push({ x: rx, z: rz, y: Math.max(-4, nearestY - 1.8) });
    }
  }

  const trunkGeo = new THREE.CylinderGeometry(0.26, 0.48, 5.8, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.94 });
  const canopyGeo = new THREE.IcosahedronGeometry(2.8, 1);
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });
  disposables.push(trunkGeo, trunkMat, canopyGeo, canopyMat);

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeSpots.length * 2);
  trunks.castShadow = true;
  canopies.castShadow = true;
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const greenPalette = [0x2d6a2e, 0x3b7d34, 0x4e8e38, 0x245424];

  treeSpots.forEach((sp, i) => {
    const sc = 0.9 + Math.random() * 0.75;
    dummy.position.set(sp.x, sp.y + 2.6 * sc, sp.z);
    dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    for (let k = 0; k < 2; k++) {
      dummy.position.set(sp.x, sp.y + (5.6 + k * 1.5) * sc, sp.z);
      dummy.scale.set(sc * (1.2 - k * 0.3), sc * 0.72, sc * (1.2 - k * 0.3));
      dummy.updateMatrix();
      const idx = i * 2 + k;
      canopies.setMatrixAt(idx, dummy.matrix);
      tint.setHex(greenPalette[(i + k) % greenPalette.length]);
      canopies.setColorAt(idx, tint);
    }
  });
  trunks.instanceMatrix.needsUpdate = true;
  canopies.instanceMatrix.needsUpdate = true;
  if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  canopies.computeBoundingSphere();
  group.add(trunks, canopies);

  function updateEnvironment(
    dt: number,
    elapsed = 0,
    gateBroken = false,
    _golemView: GolemViewSnapshot | null = null
  ): void {
    boostTex.offset.y = (boostTex.offset.y - dt * 1.65) % 1;
    waterMaps.map.offset.y = (waterMaps.map.offset.y + dt * 0.14) % 1;
    waterMaps.normalMap.offset.x = (waterMaps.normalMap.offset.x + dt * 0.08) % 1;
    waterfallTex.offset.y = (waterfallTex.offset.y + dt * 0.85) % 1;

    for (let i = 0; i < animatedBoulders.length; i++) {
      const { mesh, ring, zone } = animatedBoulders[i];
      const pose = getRockfallPose(zone, elapsed);
      mesh.position.set(pose.x, pose.y, pose.z);
      mesh.rotation.x += dt * 3.1;
      mesh.rotation.z += dt * 2.2;
      mesh.visible = pose.y > zone.y - 3.5;

      const cycle = ((elapsed + zone.phase) % zone.period) / zone.period;
      ring.visible = cycle < 0.72;
      const pulse = 0.85 + Math.sin(elapsed * 8 + i) * 0.15;
      ring.scale.setScalar(pulse);
    }

    if (gateDoorsGroup) {
      gateDoorsGroup.visible = !gateBroken;
    }
    if (gateRingMesh) {
      gateRingMesh.visible = !gateBroken;
      gateRingMesh.scale.setScalar(0.92 + Math.sin(elapsed * 6) * 0.08);
    }

    for (let i = 0; i < cloudMeshes.length; i++) {
      cloudMeshes[i].position.y = -24 + (i % 3) * 7.5 + Math.sin(elapsed * 0.35 + i) * 2.1;
    }
  }

  return {
    trackId: 'machu_picchu',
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
