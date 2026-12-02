import * as THREE from 'three';
import { buildCarRig, CarRig } from './carMesh';
import { GARAGE_CARS } from './garageCars';
import { createStudioShowroomEnvironment } from './pbrTextures';

export interface ShowroomStage {
  group: THREE.Group;
  turntableGroup: THREE.Group;
  heroRig: CarRig;
  studioEnvRT: THREE.RenderTarget;
  update: (dt: number, yawOverride: number | null) => void;
  dispose: () => void;
}

function createStudioFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(256, 256, 24, 256, 256, 256);
  grad.addColorStop(0.0, '#1d2747');
  grad.addColorStop(0.35, '#121932');
  grad.addColorStop(0.75, '#0b1022');
  grad.addColorStop(1.0, '#070a15');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle architectural tile seams
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= size; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createAtriumSkylineTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0.0, '#101936');
  sky.addColorStop(0.45, '#1f2e5e');
  sky.addColorStop(0.82, '#3b4a82');
  sky.addColorStop(1.0, '#293560');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Subtle twilight skyline silhouettes behind glass atrium
  ctx.fillStyle = 'rgba(16, 23, 48, 0.72)';
  for (let x = 20; x < w; x += 38) {
    const bw = 20 + ((x * 17) % 24);
    const bh = 70 + ((x * 31) % 150);
    ctx.fillRect(x, h - bh, bw, bh);

    ctx.fillStyle = 'rgba(147, 197, 253, 0.25)';
    for (let wy = h - bh + 12; wy < h - 18; wy += 16) {
      if ((x + wy) % 3 !== 0) {
        ctx.fillRect(x + 4, wy, bw - 8, 5);
      }
    }
    ctx.fillStyle = 'rgba(16, 23, 48, 0.72)';
  }

  // Soft horizon glow
  const hGlow = ctx.createLinearGradient(0, h * 0.55, 0, h);
  hGlow.addColorStop(0, 'rgba(99, 102, 241, 0)');
  hGlow.addColorStop(1, 'rgba(129, 140, 248, 0.28)');
  ctx.fillStyle = hGlow;
  ctx.fillRect(0, h * 0.55, w, h * 0.45);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function buildShowroomStage(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
  maxAnisotropy: number
): ShowroomStage {
  const disposables: Array<{ dispose: () => void }> = [];
  const group = new THREE.Group();
  const studioEnvRT = createStudioShowroomEnvironment(renderer);
  disposables.push(studioEnvRT);

  // Studio Lights (Three-point + warm rim + subtle cyan underglow)
  const studioHemi = new THREE.HemisphereLight(0xc7d2fe, 0x090d1a, 0.68);
  group.add(studioHemi);

  const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.3);
  keyLight.position.set(-7.5, 9.5, 8.5);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.width = 1024;
  keyLight.shadow.mapSize.height = 1024;
  keyLight.shadow.camera.left = -7;
  keyLight.shadow.camera.right = 7;
  keyLight.shadow.camera.top = 7;
  keyLight.shadow.camera.bottom = -7;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 32;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.02;
  group.add(keyLight, keyLight.target);

  const fillLight = new THREE.DirectionalLight(0x60a5fa, 0.95);
  fillLight.position.set(10, 5.5, 6);
  group.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xfbbf24, 1.18);
  rimLight.position.set(5.5, 4.5, -10.5);
  group.add(rimLight);

  const topSoftSpot = new THREE.PointLight(0xe0f2fe, 28, 22, 1.8);
  topSoftSpot.position.set(0.4, 6.2, 1.5);
  group.add(topSoftSpot);

  // Glossy Dark Studio Floor
  const floorTex = createStudioFloorTexture(maxAnisotropy);
  const floorGeo = new THREE.CircleGeometry(46, 64);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshPhysicalMaterial({
    map: floorTex,
    color: 0x94a3b8,
    metalness: 0.42,
    roughness: 0.24,
    clearcoat: 0.72,
    clearcoatRoughness: 0.16,
    envMapIntensity: 0.85,
  });
  disposables.push(floorTex, floorGeo, floorMat);
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // Circular Turntable Pedestal + Subtle Underglow Ring
  const podiumBezelGeo = new THREE.CylinderGeometry(4.15, 4.52, 0.12, 64);
  const podiumBezelMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.85,
    roughness: 0.28,
  });
  const podiumDeckGeo = new THREE.CylinderGeometry(3.96, 3.98, 0.135, 64);
  const podiumDeckMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    metalness: 0.35,
    roughness: 0.28,
    clearcoat: 0.55,
  });
  const podiumLedGeo = new THREE.RingGeometry(3.98, 4.12, 64);
  podiumLedGeo.rotateX(-Math.PI / 2);
  const podiumLedMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.65,
  });
  disposables.push(
    podiumBezelGeo,
    podiumBezelMat,
    podiumDeckGeo,
    podiumDeckMat,
    podiumLedGeo,
    podiumLedMat
  );

  const podiumBezel = new THREE.Mesh(podiumBezelGeo, podiumBezelMat);
  podiumBezel.position.y = 0.06;
  podiumBezel.receiveShadow = true;
  const podiumDeck = new THREE.Mesh(podiumDeckGeo, podiumDeckMat);
  podiumDeck.position.y = 0.065;
  podiumDeck.receiveShadow = true;
  const podiumLed = new THREE.Mesh(podiumLedGeo, podiumLedMat);
  podiumLed.position.y = 0.134;
  group.add(podiumBezel, podiumDeck, podiumLed);

  // Architectural Studio Wall & Backlit Glass Atrium Window
  const skylineTex = createAtriumSkylineTexture(maxAnisotropy);
  const atriumGeo = new THREE.CylinderGeometry(
    24,
    24,
    9.5,
    48,
    1,
    true,
    Math.PI * 0.72,
    Math.PI * 0.66
  );
  const atriumMat = new THREE.MeshBasicMaterial({
    map: skylineTex,
    side: THREE.BackSide,
  });
  disposables.push(skylineTex, atriumGeo, atriumMat);
  const atriumWall = new THREE.Mesh(atriumGeo, atriumMat);
  atriumWall.position.set(0, 4.7, 0);
  group.add(atriumWall);

  // Sleek Dark Vertical Architectural Window Mullions
  const mullionGeo = new THREE.BoxGeometry(0.26, 10.5, 0.45);
  const mullionMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.78,
    roughness: 0.32,
  });
  disposables.push(mullionGeo, mullionMat);
  for (let i = 0; i < 11; i++) {
    const a = Math.PI * (0.74 + (i / 10) * 0.62);
    const mullion = new THREE.Mesh(mullionGeo, mullionMat);
    mullion.position.set(Math.sin(a) * 23.2, 4.8, Math.cos(a) * 23.2);
    mullion.rotation.y = a;
    group.add(mullion);
  }

  // Curved Architectural Header Arch & Ceiling Softbox Bars
  const beamGeo = new THREE.BoxGeometry(10, 0.16, 0.65);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
  const rimStripGeo = new THREE.BoxGeometry(16, 0.08, 0.25);
  const rimStripMat = new THREE.MeshBasicMaterial({ color: 0x6366f1 });
  disposables.push(beamGeo, beamMat, rimStripGeo, rimStripMat);

  for (const bz of [-2.4, 0.6, 3.6]) {
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(0, 6.2, bz);
    beam.rotation.y = 0.22;
    group.add(beam);
  }
  const backHorizonStrip = new THREE.Mesh(rimStripGeo, rimStripMat);
  backHorizonStrip.position.set(1.5, 0.24, -13.5);
  backHorizonStrip.rotation.y = 0.2;
  group.add(backHorizonStrip);

  // Turntable group holding the hero car
  const turntableGroup = new THREE.Group();
  turntableGroup.position.set(0, 0.125, 0);
  group.add(turntableGroup);

  const defaultCar = GARAGE_CARS[0];
  const heroRig = buildCarRig(defaultCar.defaultColorHex, true, maxAnisotropy);
  heroRig.setWingStyle(defaultCar.wingStyle);
  // Subtle wheel turn angle for aggressive showroom stance
  heroRig.frontLeftPivot.rotation.y = -0.32;
  heroRig.frontRightPivot.rotation.y = -0.32;
  turntableGroup.add(heroRig.root);

  // Base angle frames front-3/4 toward left-facing camera
  let idleYaw = -0.78;
  turntableGroup.rotation.y = idleYaw;

  const update = (dt: number, yawOverride: number | null) => {
    if (yawOverride !== null) {
      idleYaw = yawOverride;
    } else {
      idleYaw += dt * 0.14;
    }
    turntableGroup.rotation.y = idleYaw;
  };

  const dispose = () => {
    heroRig.disposables.forEach((d) => d.dispose());
    disposables.forEach((d) => d.dispose());
  };

  return {
    group,
    turntableGroup,
    heroRig,
    studioEnvRT,
    update,
    dispose,
  };
}
