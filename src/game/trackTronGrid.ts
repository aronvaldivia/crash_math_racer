import * as THREE from 'three';
import { heightCanvasToNormalMap } from './pbrTextures';
import type { TrackData } from './track';
import { createTrackMath } from './trackMath';

function createTronSkyTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#030712');
  grad.addColorStop(0.35, '#082f49');
  grad.addColorStop(0.55, '#0284c7');
  grad.addColorStop(0.65, '#ea580c');
  grad.addColorStop(0.85, '#0c0a09');
  grad.addColorStop(1.0, '#000000');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  ctx.strokeStyle = 'rgba(6, 182, 212, 0.22)';
  ctx.lineWidth = 1.5;
  for (let x = 0; x < 1024; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 256);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  for (let y = 260; y < 512; y += 24) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }

  for (let i = 0; i < 160; i++) {
    const sx = Math.random() * 1024;
    const sy = Math.random() * 320;
    ctx.fillStyle = Math.random() > 0.4 ? 'rgba(6, 182, 212, 0.75)' : 'rgba(249, 115, 22, 0.85)';
    ctx.fillRect(sx, sy, 2.5, 2.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createTronRoadMaps(maxAnisotropy: number): {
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

  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#101010';
  rCtx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(6, 182, 212, 0.28)';
  ctx.lineWidth = 2;
  for (let x = 0; x < size; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size);
    ctx.stroke();
  }
  for (let y = 0; y < size; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  ctx.fillStyle = '#06b6d4';
  ctx.fillRect(16, 0, 18, size);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(size - 34, 0, 18, size);

  ctx.fillStyle = '#fef08a';
  for (let y = 16; y < size; y += 128) {
    ctx.fillRect(504, y, 16, 64);
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const normalMap = heightCanvasToNormalMap(hCanvas, 1.8, 1, 1, maxAnisotropy);
  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, normalMap, roughnessMap };
}

function createMegaNitroFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#022336';
  ctx.fillRect(0, 0, size, size);

  // Pulsing electric cyan & magenta cyber waves
  for (let i = 0; i < 18; i++) {
    const y = i * 32;
    ctx.strokeStyle = i % 2 === 0 ? '#06b6d4' : '#ec4899';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= size; x += 32) {
      ctx.lineTo(x, y + Math.sin(x * 0.03 + i) * 16);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 8);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createObsidianMonolithMaps(maxAnisotropy: number): {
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

  ctx.fillStyle = '#050508';
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#06b6d4';
  ctx.lineWidth = 3;
  for (let i = 40; i < size; i += 80) {
    ctx.strokeRect(i, 20, 60, size - 40);
  }
  ctx.fillStyle = '#f97316';
  for (let y = 60; y < size; y += 120) {
    ctx.fillRect(30, y, size - 60, 6);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 6);
  map.anisotropy = maxAnisotropy;

  const normalMap = heightCanvasToNormalMap(hc, 3.0, 2, 6, maxAnisotropy);
  return { map, normalMap };
}

function createTronBoostTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 512);

  ctx.fillStyle = 'rgba(3, 7, 18, 0.85)';
  ctx.fillRect(16, 12, 224, 488);
  ctx.strokeStyle = '#06b6d4';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 16, 216, 480);

  const colors = ['#06b6d4', '#38bdf8', '#fef08a'];
  for (let i = 0; i < 3; i++) {
    const cy = 385 - i * 130;
    ctx.strokeStyle = colors[i];
    ctx.lineWidth = 22;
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

function createTronFinishTexture(maxAnisotropy: number): THREE.CanvasTexture {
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
      ctx.fillStyle = (r + c) % 2 === 0 ? '#06b6d4' : '#030712';
      ctx.fillRect(c * cw, r * ch, cw, ch);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function buildTronGridTrack(renderer: THREE.WebGLRenderer): TrackData {
  const math = createTrackMath('tron_grid');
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

  const skyTex = createTronSkyTexture(maxAniso);
  const roadMaps = createTronRoadMaps(maxAniso);
  const nitroFloorTex = createMegaNitroFloorTexture(maxAniso);
  const monolithMaps = createObsidianMonolithMaps(maxAniso);
  const boostTex = createTronBoostTexture(maxAniso);
  const finishTex = createTronFinishTexture(maxAniso);

  disposables.push(
    skyTex,
    roadMaps.map,
    roadMaps.normalMap,
    roadMaps.roughnessMap,
    nitroFloorTex,
    monolithMaps.map,
    monolithMaps.normalMap,
    boostTex,
    finishTex
  );

  // 1. Cybernetic Tron Sky Dome
  const skyGeo = new THREE.SphereGeometry(2800, 32, 20);
  const skyMat = new THREE.MeshBasicMaterial({
    map: skyTex,
    side: THREE.BackSide,
    fog: false,
  });
  group.add(new THREE.Mesh(skyGeo, skyMat));
  disposables.push(skyGeo, skyMat);

  // 2. Dark Infinite Digital Floor with Glowing Cyan Grid
  const gridFloorGeo = new THREE.PlaneGeometry(3600, 3600, 80, 80);
  gridFloorGeo.rotateX(-Math.PI / 2);
  const gridFloorMat = new THREE.MeshStandardMaterial({
    color: 0x030712,
    roughness: 0.2,
    metalness: 0.8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.15,
  });
  const gridFloor = new THREE.Mesh(gridFloorGeo, gridFloorMat);
  gridFloor.position.y = -1.2;
  gridFloor.receiveShadow = true;
  group.add(gridFloor);
  disposables.push(gridFloorGeo, gridFloorMat);

  // 3. Main Vitreous Road Ribbon with Cyan & Orange Neon Light Edges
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

    const wTopY = s.y + 0.02;
    const wBotY = s.y - 28;
    const wlOutX = s.x - s.nx * (halfWidth + 1.2);
    const wlOutZ = s.z - s.nz * (halfWidth + 1.2);
    const wrOutX = s.x + s.nx * (halfWidth + 1.2);
    const wrOutZ = s.z + s.nz * (halfWidth + 1.2);

    wallPos.push(
      wlOutX, wTopY, wlOutZ,
      wlOutX, wBotY, wlOutZ,
      wrOutX, wTopY, wrOutZ,
      wrOutX, wBotY, wrOutZ
    );
    const wallU = accDist / 16;
    wallUvs.push(wallU, 1, wallU, 0, wallU, 1, wallU, 0);

    const curbOuter = halfWidth + 1.35;
    const curbInner = halfWidth - 0.1;
    curbLeftPos.push(
      s.x - s.nx * curbOuter, s.y + 0.22, s.z - s.nz * curbOuter,
      s.x - s.nx * curbInner, s.y + 0.06, s.z - s.nz * curbInner
    );
    curbRightPos.push(
      s.x + s.nx * curbInner, s.y + 0.06, s.z + s.nz * curbInner,
      s.x + s.nx * curbOuter, s.y + 0.22, s.z + s.nz * curbOuter
    );

    curbLeftCol.push(0.02, 0.71, 0.83, 0.02, 0.71, 0.83);
    curbRightCol.push(0.98, 0.45, 0.09, 0.98, 0.45, 0.09);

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
    roughnessMap: roadMaps.roughnessMap,
    roughness: 0.18,
    metalness: 0.85,
    emissive: 0x0284c7,
    emissiveIntensity: 0.22,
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
    map: monolithMaps.map,
    normalMap: monolithMaps.normalMap,
    roughness: 0.25,
    metalness: 0.8,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.35,
    side: THREE.DoubleSide,
  });
  const wallMesh = new THREE.Mesh(wallGeo, wallMat);
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  group.add(wallMesh);
  disposables.push(wallGeo, wallMat);

  const curbMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.2,
    metalness: 0.5,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.9,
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

  // 3B. MEGA-NITRO FLOOR ZONES (Pulsing cyber waves span ~30s of lap distance: t = 0.38 to 0.58)
  const megaNitroMat = new THREE.MeshBasicMaterial({
    map: nitroFloorTex,
    transparent: true,
    opacity: 0.94,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  disposables.push(megaNitroMat);

  const nitroStartT = 0.38;
  const nitroEndT = 0.58;
  const nSteps = 30;
  const nPos: number[] = [];
  const nUvs: number[] = [];
  const nIdx: number[] = [];

  for (let i = 0; i <= nSteps; i++) {
    const tVal = THREE.MathUtils.lerp(nitroStartT, nitroEndT, i / nSteps);
    const pt = getPointAtT(tVal, 0);
    nPos.push(
      pt.x - pt.nx * (halfWidth - 0.4), pt.y + 0.12, pt.z - pt.nz * (halfWidth - 0.4),
      pt.x + pt.nx * (halfWidth - 0.4), pt.y + 0.12, pt.z + pt.nz * (halfWidth - 0.4)
    );
    nUvs.push(0, (i / nSteps) * 6, 1, (i / nSteps) * 6);
    if (i < nSteps) {
      const b = i * 2;
      nIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const nGeo = new THREE.BufferGeometry();
  nGeo.setAttribute('position', new THREE.Float32BufferAttribute(nPos, 3));
  nGeo.setAttribute('uv', new THREE.Float32BufferAttribute(nUvs, 2));
  nGeo.setIndex(nIdx);
  nGeo.computeVertexNormals();
  const megaNitroMesh = new THREE.Mesh(nGeo, megaNitroMat);
  megaNitroMesh.receiveShadow = true;
  group.add(megaNitroMesh);
  disposables.push(nGeo);

  // 3C. BEAT-SYNCED LIGHTNING HAZARD ZONE (t = 0.72 to 0.82)
  const lightningZones = [
    { tStart: 0.72, tEnd: 0.75 },
    { tStart: 0.78, tEnd: 0.81 },
  ];
  const zapMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });
  disposables.push(zapMat);

  const lightningBolts: Array<{ mesh: THREE.Mesh; tCenter: number }> = [];
  for (const lz of lightningZones) {
    const midT = (lz.tStart + lz.tEnd) * 0.5;
    const pt = getPointAtT(midT, 0);
    const boltGeo = new THREE.CylinderGeometry(0.35, 1.8, 24, 6);
    const bolt = new THREE.Mesh(boltGeo, zapMat);
    bolt.position.set(pt.x, pt.y + 12, pt.z);
    bolt.visible = false;
    group.add(bolt);
    disposables.push(boltGeo);
    lightningBolts.push({ mesh: bolt, tCenter: midT });
  }

  // 4. Start/Finish Digital Cyber-Arch
  const startPt = getPointAtT(0, 0);
  const startGroup = new THREE.Group();
  startGroup.position.set(startPt.x, startPt.y, startPt.z);
  startGroup.rotation.y = startPt.yaw;
  group.add(startGroup);

  const finishLineGeo = new THREE.PlaneGeometry(halfWidth * 1.9, 5.2);
  finishLineGeo.rotateX(-Math.PI / 2);
  const finishLineMat = new THREE.MeshStandardMaterial({
    map: finishTex,
    roughness: 0.2,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.8,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const finishLine = new THREE.Mesh(finishLineGeo, finishLineMat);
  finishLine.position.y = 0.08;
  startGroup.add(finishLine);
  disposables.push(finishLineGeo, finishLineMat);

  const archPillarGeo = new THREE.BoxGeometry(2.6, 12.0, 2.6);
  const archMat = new THREE.MeshStandardMaterial({
    color: 0x030712,
    roughness: 0.2,
    metalness: 0.9,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.6,
  });
  disposables.push(archPillarGeo, archMat);
  for (const px of [-(halfWidth + 1.8), halfWidth + 1.8]) {
    const p = new THREE.Mesh(archPillarGeo, archMat);
    p.position.set(px, 6.0, 0);
    startGroup.add(p);
  }
  const archLintel = new THREE.Mesh(new THREE.BoxGeometry(halfWidth * 2 + 6.2, 2.4, 2.6), archMat);
  archLintel.position.set(0, 12.2, 0);
  startGroup.add(archLintel);

  // 5. Instanced Glowing Monolith Towers
  const towerGeo = new THREE.BoxGeometry(6, 45, 6);
  const towerMat = new THREE.MeshStandardMaterial({
    color: 0x020617,
    roughness: 0.3,
    metalness: 0.9,
    emissive: 0xf97316,
    emissiveIntensity: 0.45,
  });
  disposables.push(towerGeo, towerMat);

  const towerSpots: Array<{ x: number; z: number }> = [];
  for (let attempt = 0; attempt < 1500 && towerSpots.length < 80; attempt++) {
    const rx = (Math.random() - 0.5) * 1600;
    const rz = (Math.random() - 0.5) * 1600;
    let minDistSq = Infinity;
    for (let j = 0; j < sampleCount; j += 15) {
      const s = samples[j];
      const dSq = (rx - s.x) ** 2 + (rz - s.z) ** 2;
      if (dSq < minDistSq) minDistSq = dSq;
    }
    if (minDistSq > (halfWidth + 14) ** 2 && minDistSq < (halfWidth + 85) ** 2) {
      towerSpots.push({ x: rx, z: rz });
    }
  }

  const towerInst = new THREE.InstancedMesh(towerGeo, towerMat, towerSpots.length);
  const dummy = new THREE.Object3D();
  towerSpots.forEach((ts, idx) => {
    dummy.position.set(ts.x, 22, ts.z);
    dummy.rotation.y = idx * 0.7;
    const sc = 0.8 + (idx % 3) * 0.5;
    dummy.scale.set(sc, sc * (1 + (idx % 2) * 0.5), sc);
    dummy.updateMatrix();
    towerInst.setMatrixAt(idx, dummy.matrix);
  });
  towerInst.instanceMatrix.needsUpdate = true;
  group.add(towerInst);

  // 6. Boost Pads
  const padGeo = new THREE.PlaneGeometry(7.8, 12.5);
  padGeo.rotateX(-Math.PI / 2);
  const padMat = new THREE.MeshBasicMaterial({
    map: boostTex,
    transparent: true,
    opacity: 0.96,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  disposables.push(padGeo, padMat);
  for (const pad of boostPads) {
    const padMesh = new THREE.Mesh(padGeo, padMat);
    padMesh.position.set(pad.x, pad.y + 0.09, pad.z);
    padMesh.rotation.y = pad.yaw;
    group.add(padMesh);
  }

  function updateEnvironment(dt: number, elapsed = 0, _gateBroken = false): void {
    boostTex.offset.y = (boostTex.offset.y - dt * 2.2) % 1;
    nitroFloorTex.offset.y = (nitroFloorTex.offset.y - dt * 3.5) % 1;
    gridFloorMat.emissiveIntensity = 0.15 + Math.sin(elapsed * 3) * 0.06;

    // Beat-synced lightning flash on beat (~132 BPM kick pulse)
    const beatPulse = Math.sin(elapsed * 6.9);
    const isLightningActive = beatPulse > 0.82;
    for (const lb of lightningBolts) {
      lb.mesh.visible = isLightningActive;
      lb.mesh.scale.setScalar(0.8 + Math.random() * 0.4);
    }
  }

  return {
    trackId: 'tron_grid',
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
    golemBoss: null,
    breakableGate: null,
    shortcut: null,
    tunnelRange: null,
    bridgeRange: null,
    group,
    disposables,
    projectPoint,
    getPointAtT,
    setTrafficLightStage: () => {},
    updateEnvironment,
  };
}
