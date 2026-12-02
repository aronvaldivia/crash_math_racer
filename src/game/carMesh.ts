import * as THREE from 'three';
import { heightCanvasToNormalMap } from './pbrTextures';

import type { GarageCarSpec } from './garageCars';

export interface CarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  bodyMat: THREE.MeshPhysicalMaterial;
  caliperMat: THREE.MeshPhysicalMaterial;
  seatAccentMat: THREE.MeshStandardMaterial;
  tailLedMat: THREE.MeshStandardMaterial;
  reverseLedMat: THREE.MeshStandardMaterial;
  shadowPlane: THREE.Mesh;
  frontLeftPivot: THREE.Group;
  frontRightPivot: THREE.Group;
  wheels: THREE.Mesh[];
  flameLeft: THREE.Mesh;
  flameRight: THREE.Mesh;
  shieldDome: THREE.Mesh;
  fireAura: THREE.Group;
  hpBarBg: THREE.Mesh | null;
  hpBarFill: THREE.Mesh | null;
  setPaintColor: (hex: number) => void;
  setWingStyle: (style: GarageCarSpec['wingStyle']) => void;
  disposables: Array<{ dispose: () => void }>;
}

let sharedShadowTex: THREE.CanvasTexture | null = null;
let sharedCarbonColorTex: THREE.CanvasTexture | null = null;
let sharedCarbonNormalTex: THREE.CanvasTexture | null = null;
let sharedCarbonRoughTex: THREE.CanvasTexture | null = null;
let sharedGrilleTex: THREE.CanvasTexture | null = null;
let sharedGrilleNormalTex: THREE.CanvasTexture | null = null;
let sharedPlateTex: THREE.CanvasTexture | null = null;
let sharedRotorTex: THREE.CanvasTexture | null = null;
let sharedRotorRoughTex: THREE.CanvasTexture | null = null;
let sharedTireNormalTex: THREE.CanvasTexture | null = null;

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 28, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.88)');
  grad.addColorStop(0.52, 'rgba(0, 0, 0, 0.48)');
  grad.addColorStop(0.82, 'rgba(0, 0, 0, 0.14)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCarbonTextures(maxAnisotropy: number): {
  color: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const size = 256;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const cCtx = cCanvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  cCtx.fillStyle = '#12151a';
  cCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#555555';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#606060';
  rCtx.fillRect(0, 0, size, size);

  // 2x2 Twill weave pattern
  const cell = 16;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const idx = (x / cell + y / cell) & 3;
      const warp = idx < 2;
      cCtx.fillStyle = warp ? '#252b34' : '#101318';
      cCtx.fillRect(x + 1, y + 1, cell - 2, cell - 2);

      hCtx.fillStyle = warp ? '#d8d8d8' : '#3a3a3a';
      hCtx.fillRect(x + 1, y + 1, cell - 2, cell - 2);

      rCtx.fillStyle = warp ? '#3c3c3c' : '#7a7a7a';
      rCtx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
    }
  }

  const color = new THREE.CanvasTexture(cCanvas);
  color.colorSpace = THREE.SRGBColorSpace;
  color.wrapS = THREE.RepeatWrapping;
  color.wrapT = THREE.RepeatWrapping;
  color.repeat.set(14, 14);
  color.anisotropy = maxAnisotropy;

  const normal = heightCanvasToNormalMap(hCanvas, 2.2, 14, 14, maxAnisotropy);

  const roughness = new THREE.CanvasTexture(rCanvas);
  roughness.colorSpace = THREE.NoColorSpace;
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  roughness.repeat.set(14, 14);
  roughness.anisotropy = maxAnisotropy;

  return { color, normal, roughness };
}

function createMeshGrilleTextures(maxAnisotropy: number): {
  color: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
} {
  const w = 256;
  const h = 128;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = w;
  cCanvas.height = h;
  const ctx = cCanvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = w;
  hCanvas.height = h;
  const hCtx = hCanvas.getContext('2d')!;

  ctx.fillStyle = '#06080b';
  ctx.fillRect(0, 0, w, h);
  hCtx.fillStyle = '#202020';
  hCtx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#262f3b';
  ctx.lineWidth = 3;
  hCtx.strokeStyle = '#e5e5e5';
  hCtx.lineWidth = 3;

  for (let y = 0; y < h; y += 16) {
    for (let x = 0; x < w; x += 20) {
      const ox = (y / 16) % 2 === 0 ? 0 : 10;
      ctx.strokeRect(x + ox, y, 14, 10);
      hCtx.strokeRect(x + ox, y, 14, 10);
    }
  }

  const color = new THREE.CanvasTexture(cCanvas);
  color.colorSpace = THREE.SRGBColorSpace;
  color.wrapS = THREE.RepeatWrapping;
  color.wrapT = THREE.RepeatWrapping;
  color.repeat.set(4, 2);
  color.anisotropy = maxAnisotropy;

  const normal = heightCanvasToNormalMap(hCanvas, 2.6, 4, 2, maxAnisotropy);
  return { color, normal };
}

function createPlateTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e8edf3';
  ctx.fillRect(0, 0, 512, 128);
  // Subtle blue EU/coastal side band
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(6, 6, 44, 116);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 506, 122);

  ctx.fillStyle = '#0f172a';
  ctx.font = '900 italic 66px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('570S', 228, 68);
  ctx.fillStyle = '#dc2626';
  ctx.fillText('GT', 376, 68);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createBrakeRotorTextures(maxAnisotropy: number): {
  color: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  ctx.fillStyle = '#1a2028';
  ctx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#909090';
  rCtx.fillRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(128, 128, 34, 128, 128, 118);
  grad.addColorStop(0, '#334155');
  grad.addColorStop(0.38, '#94a3b8');
  grad.addColorStop(0.75, '#dbe3ec');
  grad.addColorStop(0.92, '#475569');
  grad.addColorStop(1, '#111827');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(128, 128, 118, 0, Math.PI * 2);
  ctx.fill();

  // Concentric brushed lathe grooves
  for (let r = 46; r < 114; r += 5) {
    ctx.strokeStyle = r % 10 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.16)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(128, 128, r, 0, Math.PI * 2);
    ctx.stroke();

    rCtx.strokeStyle = r % 10 === 0 ? '#404040' : '#787878';
    rCtx.lineWidth = 2;
    rCtx.beginPath();
    rCtx.arc(128, 128, r, 0, Math.PI * 2);
    rCtx.stroke();
  }

  // Cross-drilled ventilation holes
  ctx.fillStyle = '#0f172a';
  rCtx.fillStyle = '#e0e0e0';
  for (let a = 0; a < 16; a++) {
    const ang = (a / 16) * Math.PI * 2;
    for (const [idx, rad] of [64, 84, 102].entries()) {
      const aOff = ang + idx * 0.08;
      const hx = 128 + Math.cos(aOff) * rad;
      const hy = 128 + Math.sin(aOff) * rad;
      ctx.beginPath();
      ctx.arc(hx, hy, 3.2, 0, Math.PI * 2);
      ctx.fill();
      rCtx.beginPath();
      rCtx.arc(hx, hy, 3.2, 0, Math.PI * 2);
      rCtx.fill();
    }
  }

  const color = new THREE.CanvasTexture(canvas);
  color.colorSpace = THREE.SRGBColorSpace;
  color.anisotropy = maxAnisotropy;

  const roughness = new THREE.CanvasTexture(rCanvas);
  roughness.colorSpace = THREE.NoColorSpace;
  roughness.anisotropy = maxAnisotropy;

  return { color, roughness };
}

function createTireNormalTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const ctx = hCanvas.getContext('2d')!;
  ctx.fillStyle = '#9a9a9a';
  ctx.fillRect(0, 0, size, size);

  // Sport semi-slick circumferential channels + diagonal sipes
  ctx.fillStyle = '#202020';
  ctx.fillRect(58, 0, 14, size);
  ctx.fillRect(121, 0, 14, size);
  ctx.fillRect(184, 0, 14, size);

  ctx.strokeStyle = '#262626';
  ctx.lineWidth = 7;
  for (let y = -16; y < size + 16; y += 24) {
    ctx.beginPath();
    ctx.moveTo(14, y);
    ctx.lineTo(54, y + 14);
    ctx.moveTo(242, y);
    ctx.lineTo(202, y + 14);
    ctx.stroke();
  }

  return heightCanvasToNormalMap(hCanvas, 2.8, 1, 6, maxAnisotropy);
}

function ensureSharedCarTextures(maxAnisotropy: number): void {
  if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
  if (!sharedCarbonColorTex || !sharedCarbonNormalTex || !sharedCarbonRoughTex) {
    const carbon = createCarbonTextures(maxAnisotropy);
    sharedCarbonColorTex = carbon.color;
    sharedCarbonNormalTex = carbon.normal;
    sharedCarbonRoughTex = carbon.roughness;
  }
  if (!sharedGrilleTex || !sharedGrilleNormalTex) {
    const grille = createMeshGrilleTextures(maxAnisotropy);
    sharedGrilleTex = grille.color;
    sharedGrilleNormalTex = grille.normal;
  }
  if (!sharedPlateTex) sharedPlateTex = createPlateTexture(maxAnisotropy);
  if (!sharedRotorTex || !sharedRotorRoughTex) {
    const rotor = createBrakeRotorTextures(maxAnisotropy);
    sharedRotorTex = rotor.color;
    sharedRotorRoughTex = rotor.roughness;
  }
  if (!sharedTireNormalTex) sharedTireNormalTex = createTireNormalTexture(maxAnisotropy);
}

export function buildCarRig(
  colorHex: number,
  isPlayer: boolean,
  maxAnisotropy = 4,
  labelName?: string
): CarRig {
  ensureSharedCarTextures(maxAnisotropy);

  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Soft contact shadow grounded at y = 0.03
  const shadowGeo = new THREE.PlaneGeometry(3.75, 5.9);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: sharedShadowTex!,
    transparent: true,
    depthWrite: false,
    opacity: 0.88,
  });
  disposables.push(shadowGeo, shadowMat);
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  root.add(shadowPlane);

  // Photorealistic Metallic Clearcoat Automotive Paint catching golden-hour IBL
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    metalness: 0.54,
    roughness: 0.2,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
    reflectivity: 0.75,
    envMapIntensity: 1.0,
  });

  // Glossy Exposed Twill Carbon-Fiber with Tangent-Space Normal & Roughness Maps
  const carbonMat = new THREE.MeshPhysicalMaterial({
    color: 0x1d222a,
    map: sharedCarbonColorTex!,
    normalMap: sharedCarbonNormalTex!,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: sharedCarbonRoughTex!,
    metalness: 0.28,
    roughness: 0.46,
    clearcoat: 0.72,
    clearcoatRoughness: 0.12,
    envMapIntensity: 0.9,
  });

  const matteCarbonMat = new THREE.MeshStandardMaterial({
    color: 0x111419,
    map: sharedCarbonColorTex!,
    normalMap: sharedCarbonNormalTex!,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughnessMap: sharedCarbonRoughTex!,
    metalness: 0.22,
    roughness: 0.72,
  });

  const wheelWellMat = new THREE.MeshStandardMaterial({
    color: 0x06070a,
    roughness: 0.96,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const meshGrilleMat = new THREE.MeshStandardMaterial({
    map: sharedGrilleTex!,
    normalMap: sharedGrilleNormalTex!,
    normalScale: new THREE.Vector2(0.8, 0.8),
    metalness: 0.35,
    roughness: 0.65,
  });

  const alloyMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbe2eb,
    metalness: 0.94,
    roughness: 0.14,
    clearcoat: 0.6,
    envMapIntensity: 1.6,
  });

  const exhaustMat = new THREE.MeshStandardMaterial({
    color: 0xa5b4c7,
    metalness: 0.92,
    roughness: 0.2,
    envMapIntensity: 1.4,
  });

  // Semi-transparent tinted smoked cockpit glass revealing seats & dash inside
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x060d18,
    metalness: 0.08,
    roughness: 0.08,
    clearcoat: 0.8,
    clearcoatRoughness: 0.06,
    transparent: true,
    opacity: 0.76,
    envMapIntensity: 1.15,
  });

  const interiorMat = new THREE.MeshStandardMaterial({
    color: 0x131720,
    roughness: 0.85,
    metalness: 0.08,
  });

  const seatAccentMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.72,
    metalness: 0.12,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x15171c,
    normalMap: sharedTireNormalTex!,
    normalScale: new THREE.Vector2(0.9, 0.9),
    metalness: 0.04,
    roughness: 0.88,
  });

  const rotorMat = new THREE.MeshStandardMaterial({
    map: sharedRotorTex!,
    roughnessMap: sharedRotorRoughTex!,
    metalness: 0.86,
    roughness: 0.32,
  });

  const caliperMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    metalness: 0.45,
    roughness: 0.22,
    clearcoat: 0.8,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xfef3c7,
    emissiveIntensity: 1.9,
    roughness: 0.08,
  });

  // Tail LED dynamically boosted when braking or drifting
  const tailLedMat = new THREE.MeshStandardMaterial({
    color: 0xff2a1a,
    emissive: 0xef1f10,
    emissiveIntensity: 1.85,
    roughness: 0.12,
  });

  const tailAmberMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xea580c,
    emissiveIntensity: 1.45,
    roughness: 0.15,
  });

  const reverseLedMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: 0xf8fafc,
    emissiveIntensity: 0.08,
    roughness: 0.18,
  });

  const plateMat = new THREE.MeshStandardMaterial({
    map: sharedPlateTex!,
    roughness: 0.3,
    metalness: 0.12,
  });

  disposables.push(
    bodyMat,
    carbonMat,
    matteCarbonMat,
    wheelWellMat,
    meshGrilleMat,
    alloyMat,
    exhaustMat,
    glassMat,
    interiorMat,
    seatAccentMat,
    tireMat,
    rotorMat,
    caliperMat,
    headlightMat,
    tailLedMat,
    tailAmberMat,
    reverseLedMat,
    plateMat
  );

  // 1. Carbon Underbody Splitter, Aero Canards, Side Skirts & Deep Rear Diffuser
  const underbodyGeo = new THREE.BoxGeometry(2.34, 0.14, 4.54);
  const frontLipGeo = new THREE.BoxGeometry(2.42, 0.06, 0.36);
  const canardGeo = new THREE.BoxGeometry(0.05, 0.16, 0.28);
  const skirtGeo = new THREE.BoxGeometry(2.46, 0.08, 2.34);
  const diffuserFinGeo = new THREE.BoxGeometry(0.06, 0.26, 0.5);
  disposables.push(underbodyGeo, frontLipGeo, canardGeo, skirtGeo, diffuserFinGeo);

  const underbody = new THREE.Mesh(underbodyGeo, matteCarbonMat);
  underbody.position.set(0, 0.25, 0.02);
  underbody.castShadow = true;
  bodyGroup.add(underbody);

  const frontLip = new THREE.Mesh(frontLipGeo, carbonMat);
  frontLip.position.set(0, 0.22, 2.24);
  frontLip.castShadow = true;
  bodyGroup.add(frontLip);

  for (const side of [-1, 1]) {
    const canard = new THREE.Mesh(canardGeo, carbonMat);
    canard.position.set(side * 1.21, 0.29, 2.2);
    bodyGroup.add(canard);
  }

  const skirts = new THREE.Mesh(skirtGeo, matteCarbonMat);
  skirts.position.set(0, 0.23, 0);
  bodyGroup.add(skirts);

  for (const fx of [-0.62, -0.34, -0.1, 0.1, 0.34, 0.62]) {
    const fin = new THREE.Mesh(diffuserFinGeo, matteCarbonMat);
    fin.position.set(fx, 0.25, -2.14);
    bodyGroup.add(fin);
  }

  // Dark Recessed Wheel-Arch Wells behind all 4 wheels (prevents see-through gaps)
  const archWellGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.46, 16, 1, false, 0, Math.PI);
  archWellGeo.rotateZ(Math.PI / 2);
  archWellGeo.rotateX(Math.PI / 2);
  disposables.push(archWellGeo);
  for (const [wx, wz] of [
    [-1.02, 1.38],
    [1.02, 1.38],
    [-1.04, -1.36],
    [1.04, -1.36],
  ]) {
    const well = new THREE.Mesh(archWellGeo, wheelWellMat);
    well.position.set(wx, 0.46, wz);
    bodyGroup.add(well);
  }

  // 2. Signature Two-Tone Exposed Carbon Center Spine & Engine Bay Deck
  const spineProfile = new THREE.Shape();
  spineProfile.moveTo(-2.24, 0.28);
  spineProfile.lineTo(2.26, 0.26);
  spineProfile.lineTo(2.18, 0.52);
  spineProfile.quadraticCurveTo(1.55, 0.72, 1.05, 0.78);
  spineProfile.lineTo(0.42, 1.21);
  spineProfile.quadraticCurveTo(-0.08, 1.28, -0.58, 1.21);
  spineProfile.quadraticCurveTo(-1.12, 1.06, -1.62, 0.94);
  spineProfile.lineTo(-2.18, 0.92);
  spineProfile.lineTo(-2.26, 0.65);
  spineProfile.closePath();

  const spineGeo = new THREE.ExtrudeGeometry(spineProfile, {
    depth: 1.04,
    bevelEnabled: true,
    bevelThickness: 0.11,
    bevelSize: 0.08,
    bevelSegments: 4,
    curveSegments: 16,
  });
  spineGeo.translate(0, 0, -0.52);
  spineGeo.rotateY(-Math.PI / 2);
  disposables.push(spineGeo);
  const centerSpine = new THREE.Mesh(spineGeo, carbonMat);
  centerSpine.castShadow = true;
  centerSpine.receiveShadow = true;
  bodyGroup.add(centerSpine);

  // 3. Sculpted Painted Side Haunches, Flying Buttresses & Flared Wheel Arches
  const haunchProfile = new THREE.Shape();
  haunchProfile.moveTo(-2.18, 0.29);
  haunchProfile.lineTo(2.14, 0.27);
  haunchProfile.quadraticCurveTo(2.22, 0.48, 2.02, 0.65);
  haunchProfile.quadraticCurveTo(1.52, 0.84, 1.12, 0.79);
  haunchProfile.quadraticCurveTo(0.55, 0.75, 0.12, 0.76);
  haunchProfile.quadraticCurveTo(-0.62, 0.82, -1.18, 0.96);
  haunchProfile.quadraticCurveTo(-1.72, 1.01, -2.21, 0.91);
  haunchProfile.quadraticCurveTo(-2.28, 0.56, -2.18, 0.29);

  const haunchGeo = new THREE.ExtrudeGeometry(haunchProfile, {
    depth: 0.54,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.1,
    bevelSegments: 5,
    curveSegments: 16,
  });
  haunchGeo.translate(0, 0, -0.27);
  haunchGeo.rotateY(-Math.PI / 2);
  disposables.push(haunchGeo);

  const leftHaunch = new THREE.Mesh(haunchGeo, bodyMat);
  leftHaunch.position.x = -0.82;
  leftHaunch.castShadow = true;
  leftHaunch.receiveShadow = true;

  const rightHaunch = new THREE.Mesh(haunchGeo, bodyMat);
  rightHaunch.position.x = 0.82;
  rightHaunch.castShadow = true;
  rightHaunch.receiveShadow = true;
  bodyGroup.add(leftHaunch, rightHaunch);

  // Painted Hood Side Flanks + Front Fender Nose Bridge
  const hoodGeo = new THREE.BoxGeometry(1.16, 0.14, 1.15);
  disposables.push(hoodGeo);
  const hoodBridge = new THREE.Mesh(hoodGeo, bodyMat);
  hoodBridge.position.set(0, 0.66, 1.48);
  hoodBridge.rotation.x = 0.14;
  hoodBridge.castShadow = true;
  bodyGroup.add(hoodBridge);

  // McLaren-style Door Side Air-Intake Blades (Dark Carbon Sculpted Channels)
  const intakeBladeGeo = new THREE.BoxGeometry(0.08, 0.34, 1.12);
  disposables.push(intakeBladeGeo);
  const intakeL = new THREE.Mesh(intakeBladeGeo, matteCarbonMat);
  intakeL.position.set(-1.17, 0.62, -0.28);
  intakeL.rotation.y = -0.08;
  const intakeR = new THREE.Mesh(intakeBladeGeo, matteCarbonMat);
  intakeR.position.set(1.17, 0.62, -0.28);
  intakeR.rotation.y = 0.08;
  bodyGroup.add(intakeL, intakeR);

  // 4. Cockpit Interior Silhouette (Bucket Seats, Dash, Steering Wheel, Pillars) + Smoked Canopy Glass
  const seatBackGeo = new THREE.BoxGeometry(0.36, 0.44, 0.12);
  const headrestGeo = new THREE.BoxGeometry(0.24, 0.14, 0.1);
  const dashGeo = new THREE.BoxGeometry(1.06, 0.18, 0.42);
  const wheelRimGeo = new THREE.TorusGeometry(0.14, 0.025, 8, 16);
  const pillarGeo = new THREE.BoxGeometry(0.06, 0.42, 0.06);
  disposables.push(seatBackGeo, headrestGeo, dashGeo, wheelRimGeo, pillarGeo);

  for (const sx of [-0.28, 0.28]) {
    const seat = new THREE.Mesh(seatBackGeo, interiorMat);
    seat.position.set(sx, 0.88, -0.26);
    seat.rotation.x = -0.26;
    const hr = new THREE.Mesh(headrestGeo, seatAccentMat);
    hr.position.set(sx, 1.12, -0.34);
    bodyGroup.add(seat, hr);
  }
  const dash = new THREE.Mesh(dashGeo, interiorMat);
  dash.position.set(0, 0.88, 0.44);
  const steeringWheel = new THREE.Mesh(wheelRimGeo, matteCarbonMat);
  steeringWheel.position.set(-0.28, 0.96, 0.24);
  steeringWheel.rotation.x = -0.32;
  bodyGroup.add(dash, steeringWheel);

  for (const side of [-1, 1]) {
    const aPillar = new THREE.Mesh(pillarGeo, matteCarbonMat);
    aPillar.position.set(side * 0.56, 1.03, 0.48);
    aPillar.rotation.x = 0.82;
    aPillar.rotation.z = side * 0.15;
    bodyGroup.add(aPillar);
  }

  const canopyProfile = new THREE.Shape();
  canopyProfile.moveTo(-1.12, 0.92);
  canopyProfile.lineTo(0.86, 0.80);
  canopyProfile.quadraticCurveTo(0.55, 1.16, 0.32, 1.24);
  canopyProfile.quadraticCurveTo(-0.12, 1.30, -0.56, 1.24);
  canopyProfile.closePath();

  const canopyGeo = new THREE.ExtrudeGeometry(canopyProfile, {
    depth: 1.22,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.07,
    bevelSegments: 4,
    curveSegments: 12,
  });
  canopyGeo.translate(0, 0, -0.61);
  canopyGeo.rotateY(-Math.PI / 2);
  disposables.push(canopyGeo);
  const canopy = new THREE.Mesh(canopyGeo, glassMat);
  bodyGroup.add(canopy);

  // Sleek Carbon Side Mirrors with Body-Color Caps
  const mirrorStalkGeo = new THREE.BoxGeometry(0.22, 0.05, 0.06);
  const mirrorCapGeo = new THREE.BoxGeometry(0.24, 0.11, 0.16);
  disposables.push(mirrorStalkGeo, mirrorCapGeo);
  for (const side of [-1, 1]) {
    const stalk = new THREE.Mesh(mirrorStalkGeo, matteCarbonMat);
    stalk.position.set(side * 1.03, 0.9, 0.45);
    stalk.rotation.z = side * -0.25;
    const cap = new THREE.Mesh(mirrorCapGeo, bodyMat);
    cap.position.set(side * 1.16, 0.95, 0.43);
    cap.rotation.y = side * 0.16;
    cap.castShadow = true;
    bodyGroup.add(stalk, cap);
  }

  // 5. Recessed Honeycomb Rear Grille, Engine Deck Louvers, Aero Ducktail & License Plate
  const rearGrilleGeo = new THREE.BoxGeometry(2.08, 0.36, 0.12);
  const louverSlotGeo = new THREE.BoxGeometry(0.92, 0.035, 0.14);
  const plateGeo = new THREE.PlaneGeometry(0.68, 0.17);
  const ducktailGeo = new THREE.BoxGeometry(2.14, 0.09, 0.24);
  const endplateGeo = new THREE.BoxGeometry(0.05, 0.18, 0.3);
  disposables.push(rearGrilleGeo, louverSlotGeo, plateGeo, ducktailGeo, endplateGeo);

  const rearGrille = new THREE.Mesh(rearGrilleGeo, meshGrilleMat);
  rearGrille.position.set(0, 0.66, -2.26);
  bodyGroup.add(rearGrille);

  // Integrated sculpted ducktail lip + aero endplates on rear deck
  const ducktail = new THREE.Mesh(ducktailGeo, carbonMat);
  ducktail.position.set(0, 0.97, -2.22);
  ducktail.rotation.x = -0.24;
  ducktail.castShadow = true;
  bodyGroup.add(ducktail);

  for (const side of [-1, 1]) {
    const ep = new THREE.Mesh(endplateGeo, bodyMat);
    ep.position.set(side * 1.07, 1.01, -2.22);
    ep.castShadow = true;
    bodyGroup.add(ep);
  }

  // Optional GT / Aero / Heavy / Drift Wing Assembly (switchable per garage build)
  const gtWingGroup = new THREE.Group();
  const gtWingBladeGeo = new THREE.BoxGeometry(2.26, 0.065, 0.34);
  const gtWingPylonGeo = new THREE.BoxGeometry(0.06, 0.36, 0.24);
  const gtWingEndGeo = new THREE.BoxGeometry(0.055, 0.24, 0.42);
  disposables.push(gtWingBladeGeo, gtWingPylonGeo, gtWingEndGeo);

  const gtWingBlade = new THREE.Mesh(gtWingBladeGeo, carbonMat);
  gtWingBlade.position.set(0, 1.32, -2.14);
  gtWingBlade.rotation.x = 0.09;
  gtWingBlade.castShadow = true;
  gtWingGroup.add(gtWingBlade);

  for (const side of [-1, 1]) {
    const pylon = new THREE.Mesh(gtWingPylonGeo, matteCarbonMat);
    pylon.position.set(side * 0.56, 1.13, -2.14);
    pylon.rotation.x = -0.15;
    const endp = new THREE.Mesh(gtWingEndGeo, bodyMat);
    endp.position.set(side * 1.13, 1.31, -2.14);
    gtWingGroup.add(pylon, endp);
  }
  bodyGroup.add(gtWingGroup);

  const setWingStyle = (style: GarageCarSpec['wingStyle']) => {
    if (style === 'ducktail') {
      gtWingGroup.visible = false;
      return;
    }
    gtWingGroup.visible = true;
    if (style === 'gt') {
      gtWingGroup.scale.set(1.0, 1.0, 1.0);
    } else if (style === 'aero') {
      gtWingGroup.scale.set(1.08, 1.18, 1.15);
    } else if (style === 'heavy') {
      gtWingGroup.scale.set(0.95, 0.72, 1.35);
    } else if (style === 'drift') {
      gtWingGroup.scale.set(1.12, 1.24, 0.95);
    }
  };
  setWingStyle('gt');

  // Twin engine-bay vent slats
  for (let i = 0; i < 4; i++) {
    const vent = new THREE.Mesh(louverSlotGeo, matteCarbonMat);
    vent.position.set(0, 1.04 - i * 0.038, -1.28 - i * 0.2);
    vent.rotation.x = 0.18;
    bodyGroup.add(vent);
  }

  // Rear Bumper Plate ("570S GT")
  const plateMesh = new THREE.Mesh(plateGeo, plateMat);
  plateMesh.position.set(0, 0.46, -2.35);
  plateMesh.rotation.y = Math.PI;
  bodyGroup.add(plateMesh);

  // 6. Sculpted Curved Blade LED Taillights, Reverse Bars & Front Boomerang Headlights
  const tailBarGeo = new THREE.BoxGeometry(0.58, 0.058, 0.1);
  const tailInnerGeo = new THREE.BoxGeometry(0.32, 0.042, 0.08);
  const reverseGeo = new THREE.BoxGeometry(0.18, 0.032, 0.06);
  const headLampGeo = new THREE.BoxGeometry(0.46, 0.1, 0.18);
  const frontIntakeGeo = new THREE.BoxGeometry(1.56, 0.16, 0.14);
  disposables.push(tailBarGeo, tailInnerGeo, reverseGeo, headLampGeo, frontIntakeGeo);

  for (const side of [-1, 1]) {
    const outerBlade = new THREE.Mesh(tailBarGeo, tailLedMat);
    outerBlade.position.set(side * 0.84, 0.74, -2.31);
    outerBlade.rotation.z = side * 0.24;
    outerBlade.rotation.y = side * -0.14;

    const lowerBlade = new THREE.Mesh(tailInnerGeo, tailAmberMat);
    lowerBlade.position.set(side * 0.92, 0.64, -2.29);
    lowerBlade.rotation.z = side * -0.18;
    lowerBlade.rotation.y = side * -0.14;

    const revBar = new THREE.Mesh(reverseGeo, reverseLedMat);
    revBar.position.set(side * 0.56, 0.63, -2.31);
    bodyGroup.add(outerBlade, lowerBlade, revBar);

    // Sleek front LED boomerang headlights
    const hl = new THREE.Mesh(headLampGeo, headlightMat);
    hl.position.set(side * 0.76, 0.54, 2.24);
    hl.rotation.y = side * -0.16;
    bodyGroup.add(hl);
  }

  const frontIntake = new THREE.Mesh(frontIntakeGeo, meshGrilleMat);
  frontIntake.position.set(0, 0.36, 2.28);
  bodyGroup.add(frontIntake);

  // 7. Twin Sculpted Exhaust Finishers + Inner Dark Bore + Nitro Flame Cones
  const pipeGeo = new THREE.CylinderGeometry(0.11, 0.125, 0.3, 14);
  pipeGeo.rotateX(Math.PI / 2);
  const pipeInnerGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.31, 12);
  pipeInnerGeo.rotateX(Math.PI / 2);
  const flameGeo = new THREE.ConeGeometry(0.22, 1.5, 8);
  flameGeo.rotateX(-Math.PI / 2);
  flameGeo.translate(0, 0, -0.75);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.92,
  });
  disposables.push(pipeGeo, pipeInnerGeo, flameGeo, flameMat);

  for (const px of [-0.74, 0.74]) {
    const pipe = new THREE.Mesh(pipeGeo, exhaustMat);
    pipe.position.set(px, 0.32, -2.28);
    const bore = new THREE.Mesh(pipeInnerGeo, wheelWellMat);
    bore.position.set(px, 0.32, -2.29);
    bodyGroup.add(pipe, bore);
  }
  const flameLeft = new THREE.Mesh(flameGeo, flameMat);
  flameLeft.position.set(-0.74, 0.32, -2.38);
  flameLeft.visible = false;
  const flameRight = new THREE.Mesh(flameGeo, flameMat);
  flameRight.position.set(0.74, 0.32, -2.38);
  flameRight.visible = false;
  bodyGroup.add(flameLeft, flameRight);

  // 8. 4 Multi-Spoke Forged Alloy Wheels with Cross-Drilled Brake Rotors & Painted Calipers
  const tireGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.38, 22);
  tireGeo.rotateZ(Math.PI / 2);
  const rimBarrelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.39, 20);
  rimBarrelGeo.rotateZ(Math.PI / 2);
  const rotorGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.14, 20);
  rotorGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.41, 0.6, 0.045);
  const hubGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.42, 12);
  hubGeo.rotateZ(Math.PI / 2);
  const caliperGeo = new THREE.BoxGeometry(0.22, 0.18, 0.14);
  disposables.push(tireGeo, rimBarrelGeo, rotorGeo, spokeGeo, hubGeo, caliperGeo);

  const wheels: THREE.Mesh[] = [];
  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(-1.12, 0.45, 1.38);
  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(1.12, 0.45, 1.38);

  function makeWheel(): THREE.Mesh {
    const tire = new THREE.Mesh(tireGeo, tireMat);
    const barrel = new THREE.Mesh(rimBarrelGeo, matteCarbonMat);
    const rotor = new THREE.Mesh(rotorGeo, rotorMat);
    const hub = new THREE.Mesh(hubGeo, alloyMat);
    tire.add(barrel, rotor, hub);
    for (let s = 0; s < 5; s++) {
      const spoke = new THREE.Mesh(spokeGeo, alloyMat);
      spoke.rotation.x = (s * Math.PI) / 5;
      tire.add(spoke);
    }
    tire.castShadow = true;
    wheels.push(tire);
    return tire;
  }

  frontLeftPivot.add(makeWheel());
  frontRightPivot.add(makeWheel());

  // Static brake calipers on front & rear hubs
  for (const [cx, cz] of [
    [-1.12, 1.24],
    [1.12, 1.24],
    [-1.14, -1.5],
    [1.14, -1.5],
  ]) {
    const cal = new THREE.Mesh(caliperGeo, caliperMat);
    cal.position.set(cx, 0.47, cz);
    root.add(cal);
  }

  const rearLeft = makeWheel();
  rearLeft.position.set(-1.14, 0.45, -1.36);
  const rearRight = makeWheel();
  rearRight.position.set(1.14, 0.45, -1.36);

  root.add(frontLeftPivot, frontRightPivot, rearLeft, rearRight);

  // Translucent Hexagonal Energy Shield Dome (for Shield/Titan Ram power)
  const shieldGeo = new THREE.IcosahedronGeometry(2.7, 1);
  const shieldMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.78,
    transparent: true,
    opacity: 0.24,
    wireframe: true,
    depthWrite: false,
  });
  disposables.push(shieldGeo, shieldMat);
  const shieldDome = new THREE.Mesh(shieldGeo, shieldMat);
  shieldDome.position.y = 0.92;
  shieldDome.visible = false;
  root.add(shieldDome);

  // Fiery Lateral & Roof Aura (for Prender Fuego power)
  const fireAura = new THREE.Group();
  const fireRingGeo = new THREE.TorusGeometry(2.75, 0.15, 8, 24);
  fireRingGeo.rotateX(Math.PI / 2);
  const fireTongueGeo = new THREE.ConeGeometry(0.4, 1.3, 7);
  const fireMat = new THREE.MeshBasicMaterial({
    color: 0xff6b00,
    transparent: true,
    opacity: 0.88,
  });
  const fireCoreMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.92,
  });
  disposables.push(fireRingGeo, fireTongueGeo, fireMat, fireCoreMat);

  const fireRing = new THREE.Mesh(fireRingGeo, fireMat);
  fireRing.position.y = 0.5;
  fireAura.add(fireRing);

  const tongueCoords: Array<[number, number, number, number]> = [
    [-1.48, 0.9, 0.85, 0.35],
    [-1.48, 0.9, -0.85, 0.35],
    [1.48, 0.9, 0.85, -0.35],
    [1.48, 0.9, -0.85, -0.35],
    [0, 1.65, 0.2, 0],
    [0, 1.55, -1.1, 0],
  ];
  tongueCoords.forEach(([tx, ty, tz, rz], idx) => {
    const tMesh = new THREE.Mesh(
      fireTongueGeo,
      idx % 2 === 0 ? fireMat : fireCoreMat
    );
    tMesh.position.set(tx, ty, tz);
    tMesh.rotation.z = rz;
    fireAura.add(tMesh);
  });
  fireAura.visible = false;
  root.add(fireAura);

  // Floating 3D HP bar above rival cars
  let hpBarBg: THREE.Mesh | null = null;
  let hpBarFill: THREE.Mesh | null = null;
  if (!isPlayer) {
    const bgGeo = new THREE.PlaneGeometry(2.2, 0.2);
    const bgMat = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      side: THREE.DoubleSide,
    });
    const fillGeo = new THREE.PlaneGeometry(2.08, 0.13);
    const fillMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      side: THREE.DoubleSide,
    });
    disposables.push(bgGeo, bgMat, fillGeo, fillMat);
    hpBarBg = new THREE.Mesh(bgGeo, bgMat);
    hpBarBg.position.set(0, 2.3, 0);
    hpBarFill = new THREE.Mesh(fillGeo, fillMat);
    hpBarFill.position.set(0, 0, 0.01);
    hpBarBg.add(hpBarFill);

    if (labelName) {
      const nameCanvas = document.createElement('canvas');
      nameCanvas.width = 256;
      nameCanvas.height = 56;
      const nCtx = nameCanvas.getContext('2d');
      if (nCtx) {
        nCtx.fillStyle = 'rgba(2, 6, 23, 0.78)';
        nCtx.fillRect(10, 6, 236, 44);
        nCtx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
        nCtx.lineWidth = 3;
        nCtx.strokeRect(10, 6, 236, 44);
        nCtx.font = 'bold 26px system-ui, sans-serif';
        nCtx.textAlign = 'center';
        nCtx.textBaseline = 'middle';
        nCtx.fillStyle = '#f8fafc';
        nCtx.fillText(labelName.slice(0, 14), 128, 29);
      }
      const nameTex = new THREE.CanvasTexture(nameCanvas);
      nameTex.colorSpace = THREE.SRGBColorSpace;
      const nameGeo = new THREE.PlaneGeometry(2.3, 0.5);
      const nameMat = new THREE.MeshBasicMaterial({
        map: nameTex,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      disposables.push(nameTex, nameGeo, nameMat);
      const nameMesh = new THREE.Mesh(nameGeo, nameMat);
      nameMesh.position.set(0, 0.42, 0);
      hpBarBg.add(nameMesh);
    }

    root.add(hpBarBg);
  }

  const setPaintColor = (hex: number) => {
    bodyMat.color.setHex(hex);
    caliperMat.color.setHex(hex);
    seatAccentMat.color.setHex(hex);
  };

  return {
    root,
    bodyGroup,
    bodyMat,
    caliperMat,
    seatAccentMat,
    tailLedMat,
    reverseLedMat,
    shadowPlane,
    frontLeftPivot,
    frontRightPivot,
    wheels,
    flameLeft,
    flameRight,
    shieldDome,
    fireAura,
    hpBarBg,
    hpBarFill,
    setPaintColor,
    setWingStyle,
    disposables,
  };
}

export function buildTorpedoMesh(): {
  group: THREE.Group;
  plume: THREE.Mesh;
  disposables: Array<{ dispose: () => void }>;
} {
  const disposables: Array<{ dispose: () => void }> = [];
  const group = new THREE.Group();

  const bodyGeo = new THREE.CylinderGeometry(0.28, 0.28, 1.55, 14);
  bodyGeo.rotateX(Math.PI / 2);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.88,
    roughness: 0.18,
  });

  const headGeo = new THREE.ConeGeometry(0.3, 0.65, 14);
  headGeo.rotateX(Math.PI / 2);
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: 0xe11d48,
    emissiveIntensity: 1.85,
    metalness: 0.4,
    roughness: 0.2,
  });

  const finGeo = new THREE.BoxGeometry(0.95, 0.06, 0.45);
  const finMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    metalness: 0.5,
    roughness: 0.35,
  });

  const plumeGeo = new THREE.ConeGeometry(0.24, 1.15, 10);
  plumeGeo.rotateX(-Math.PI / 2);
  plumeGeo.translate(0, 0, -0.58);
  const plumeMat = new THREE.MeshBasicMaterial({
    color: 0xfb923c,
    transparent: true,
    opacity: 0.92,
  });

  disposables.push(
    bodyGeo,
    bodyMat,
    headGeo,
    headMat,
    finGeo,
    finMat,
    plumeGeo,
    plumeMat
  );

  const body = new THREE.Mesh(bodyGeo, bodyMat);
  const head = new THREE.Mesh(headGeo, headMat);
  head.position.z = 1.08;
  const finH = new THREE.Mesh(finGeo, finMat);
  finH.position.z = -0.55;
  const finV = new THREE.Mesh(finGeo, finMat);
  finV.rotation.z = Math.PI / 2;
  finV.position.z = -0.55;
  const plume = new THREE.Mesh(plumeGeo, plumeMat);
  plume.position.z = -0.78;

  group.add(body, head, finH, finV, plume);
  return { group, plume, disposables };
}

export interface MeteorHazardBundle {
  group: THREE.Group;
  pulseRing: THREE.Mesh;
  outerRing: THREE.Mesh;
  fillDisc: THREE.Mesh;
  meteorBody: THREE.Group;
  shockwave: THREE.Mesh;
  disposables: Array<{ dispose: () => void }>;
}

export function buildMeteorHazardMesh(
  radius: number,
  isSafeForPlayer: boolean
): MeteorHazardBundle {
  const disposables: Array<{ dispose: () => void }> = [];
  const group = new THREE.Group();

  const ringColor = isSafeForPlayer ? 0x10b981 : 0xef4444;
  const innerColor = isSafeForPlayer ? 0x2dd4bf : 0xf97316;

  const outerGeo = new THREE.RingGeometry(radius - 0.65, radius, 48);
  outerGeo.rotateX(-Math.PI / 2);
  const outerMat = new THREE.MeshBasicMaterial({
    color: ringColor,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const outerRing = new THREE.Mesh(outerGeo, outerMat);
  outerRing.position.y = 0.08;

  const fillGeo = new THREE.CircleGeometry(radius - 0.5, 44);
  fillGeo.rotateX(-Math.PI / 2);
  const fillMat = new THREE.MeshBasicMaterial({
    color: ringColor,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  const fillDisc = new THREE.Mesh(fillGeo, fillMat);
  fillDisc.position.y = 0.05;

  const pulseGeo = new THREE.RingGeometry(radius * 0.82, radius * 0.96, 48);
  pulseGeo.rotateX(-Math.PI / 2);
  const pulseMat = new THREE.MeshBasicMaterial({
    color: innerColor,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const pulseRing = new THREE.Mesh(pulseGeo, pulseMat);
  pulseRing.position.y = 0.11;

  // Falling Meteor Rock + Molten Tail
  const meteorBody = new THREE.Group();
  const rockGeo = new THREE.DodecahedronGeometry(2.8, 1);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x3b1810,
    emissive: 0xea580c,
    emissiveIntensity: 1.45,
    roughness: 0.72,
    metalness: 0.2,
  });
  const tailGeo = new THREE.ConeGeometry(2.3, 12.5, 12);
  tailGeo.translate(0, 6.2, 0);
  const tailMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
  });
  const coreTailGeo = new THREE.ConeGeometry(1.25, 9.5, 10);
  coreTailGeo.translate(0, 4.8, 0);
  const coreTailMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });

  const rockMesh = new THREE.Mesh(rockGeo, rockMat);
  const tailMesh = new THREE.Mesh(tailGeo, tailMat);
  const coreTailMesh = new THREE.Mesh(coreTailGeo, coreTailMat);
  meteorBody.add(rockMesh, tailMesh, coreTailMesh);
  meteorBody.position.set(0, 72, 0);

  // Post-impact expanding blast ring
  const shockGeo = new THREE.RingGeometry(0.9, 2.2, 44);
  shockGeo.rotateX(-Math.PI / 2);
  const shockMat = new THREE.MeshBasicMaterial({
    color: 0xfb923c,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const shockwave = new THREE.Mesh(shockGeo, shockMat);
  shockwave.position.y = 0.18;
  shockwave.visible = false;

  disposables.push(
    outerGeo,
    outerMat,
    fillGeo,
    fillMat,
    pulseGeo,
    pulseMat,
    rockGeo,
    rockMat,
    tailGeo,
    tailMat,
    coreTailGeo,
    coreTailMat,
    shockGeo,
    shockMat
  );

  group.add(fillDisc, outerRing, pulseRing, meteorBody, shockwave);
  return { group, pulseRing, outerRing, fillDisc, meteorBody, shockwave, disposables };
}

export interface ThunderHazardBundle {
  group: THREE.Group;
  pulseRing: THREE.Mesh;
  outerRing: THREE.Mesh;
  fillDisc: THREE.Mesh;
  boltGroup: THREE.Group;
  disposables: Array<{ dispose: () => void }>;
}

export function buildThunderHazardMesh(
  radius: number,
  isSafeForPlayer: boolean
): ThunderHazardBundle {
  const disposables: Array<{ dispose: () => void }> = [];
  const group = new THREE.Group();

  const outerColor = isSafeForPlayer ? 0x10b981 : 0xef4444;
  const electricColor = isSafeForPlayer ? 0x38bdf8 : 0xfacc15;

  const outerGeo = new THREE.RingGeometry(radius - 0.55, radius, 44);
  outerGeo.rotateX(-Math.PI / 2);
  const outerMat = new THREE.MeshBasicMaterial({
    color: outerColor,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const outerRing = new THREE.Mesh(outerGeo, outerMat);
  outerRing.position.y = 0.08;

  const fillGeo = new THREE.CircleGeometry(radius - 0.45, 40);
  fillGeo.rotateX(-Math.PI / 2);
  const fillMat = new THREE.MeshBasicMaterial({
    color: electricColor,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  const fillDisc = new THREE.Mesh(fillGeo, fillMat);
  fillDisc.position.y = 0.05;

  const pulseGeo = new THREE.RingGeometry(radius * 0.78, radius * 0.92, 44);
  pulseGeo.rotateX(-Math.PI / 2);
  const pulseMat = new THREE.MeshBasicMaterial({
    color: electricColor,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const pulseRing = new THREE.Mesh(pulseGeo, pulseMat);
  pulseRing.position.y = 0.12;

  // Jagged vertical lightning bolt mesh (shown on strike)
  const boltGroup = new THREE.Group();
  const boltMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
  });
  const glowBeamGeo = new THREE.CylinderGeometry(0.95, 1.55, 58, 10);
  glowBeamGeo.translate(0, 29, 0);
  const glowBeamMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  disposables.push(outerGeo, outerMat, fillGeo, fillMat, pulseGeo, pulseMat, boltMat, glowBeamGeo, glowBeamMat);

  boltGroup.add(new THREE.Mesh(glowBeamGeo, glowBeamMat));
  const segPts = [
    [0, 0],
    [1.4, 9],
    [-1.2, 18],
    [1.8, 27],
    [-1.6, 37],
    [1.1, 47],
    [0, 58],
  ];
  for (let i = 0; i < segPts.length - 1; i++) {
    const [x0, y0] = segPts[i];
    const [x1, y1] = segPts[i + 1];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    const segGeo = new THREE.CylinderGeometry(0.32, 0.44, len, 6);
    disposables.push(segGeo);
    const seg = new THREE.Mesh(segGeo, boltMat);
    seg.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, 0);
    seg.rotation.z = -Math.atan2(dx, dy);
    boltGroup.add(seg);
  }
  boltGroup.visible = false;

  group.add(fillDisc, outerRing, pulseRing, boltGroup);
  return { group, pulseRing, outerRing, fillDisc, boltGroup, disposables };
}

export function buildPowerCrateMesh(): {
  group: THREE.Group;
  core: THREE.Mesh;
  ring: THREE.Mesh;
  disposables: Array<{ dispose: () => void }>;
} {
  const disposables: Array<{ dispose: () => void }> = [];
  const group = new THREE.Group();

  // Sleek Carbon & Titanium Road Tech Power Pod
  const haloGeo = new THREE.TorusGeometry(1.12, 0.11, 14, 32);
  const haloMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e293b,
    metalness: 0.9,
    roughness: 0.14,
    clearcoat: 1.0,
  });

  const coreGeo = new THREE.CylinderGeometry(0.62, 0.62, 1.1, 8);
  const coreMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.35,
    metalness: 0.35,
    roughness: 0.1,
    clearcoat: 1.0,
  });

  const ringGeo = new THREE.RingGeometry(1.15, 1.45, 32);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x22c55e,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.72,
  });
  disposables.push(haloGeo, haloMat, coreGeo, coreMat, ringGeo, ringMat);

  const halo = new THREE.Mesh(haloGeo, haloMat);
  halo.position.y = 1.45;
  halo.castShadow = true;
  const core = new THREE.Mesh(coreGeo, coreMat);
  core.position.y = 1.45;
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;

  group.add(halo, core, ring);
  return { group, core, ring, disposables };
}

// Zero-GC Circular Buffer of Persistent Tire Skid Marks on Asphalt
export class SkidMarkPool {
  public mesh: THREE.InstancedMesh;
  private maxCount: number;
  private cursor = 0;
  private dummy = new THREE.Object3D();
  private geo: THREE.PlaneGeometry;
  private mat: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene, maxCount = 360) {
    this.maxCount = maxCount;
    this.geo = new THREE.PlaneGeometry(0.36, 1.35);
    this.geo.rotateX(-Math.PI / 2);
    this.mat = new THREE.MeshBasicMaterial({
      color: 0x090b0e,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, maxCount);
    this.mesh.frustumCulled = false;

    this.dummy.position.set(0, -40, 0);
    this.dummy.scale.setScalar(0.001);
    this.dummy.updateMatrix();
    for (let i = 0; i < maxCount; i++) {
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    scene.add(this.mesh);
  }

  public spawnPair(
    x: number,
    z: number,
    yaw: number,
    streakLength = 1.2,
    y = 0,
    slopePitch = 0
  ): void {
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const rearX = x - fx * 1.36;
    const rearZ = z - fz * 1.36;

    this.dummy.rotation.order = 'YXZ';
    for (const side of [-1.12, 1.12]) {
      this.dummy.position.set(rearX + rx * side, y + 0.024, rearZ + rz * side);
      this.dummy.rotation.set(-slopePitch, yaw, 0);
      this.dummy.scale.set(1, 1, Math.max(0.75, streakLength));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(this.cursor, this.dummy.matrix);
      this.cursor = (this.cursor + 1) % this.maxCount;
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public clear(): void {
    this.dummy.position.set(0, -40, 0);
    this.dummy.scale.setScalar(0.001);
    this.dummy.updateMatrix();
    for (let i = 0; i < this.maxCount; i++) {
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}

// Pooled 3D particle system (sparks, drift smoke, explosions)
interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  gravity: number;
  color: THREE.Color;
}

export class ParticlePool {
  public mesh: THREE.InstancedMesh;
  private slots: ParticleSlot[];
  private maxCount: number;
  private cursor = 0;
  private dummy = new THREE.Object3D();
  private geo: THREE.DodecahedronGeometry;
  private mat: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene, maxCount = 280) {
    this.maxCount = maxCount;
    this.geo = new THREE.DodecahedronGeometry(0.32, 0);
    this.mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, maxCount);
    this.mesh.frustumCulled = false;
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(maxCount * 3),
      3
    );

    this.slots = [];
    for (let i = 0; i < maxCount; i++) {
      this.slots.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 0,
        gravity: 16,
        color: new THREE.Color(0xffffff),
      });
      this.dummy.position.set(0, -50, 0);
      this.dummy.scale.setScalar(0.001);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, this.slots[i].color);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    scene.add(this.mesh);
  }

  public spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    speed = 14,
    scale = 1,
    gravity = 18,
    life = 0.55
  ): void {
    for (let i = 0; i < count; i++) {
      const s = this.slots[this.cursor];
      this.cursor = (this.cursor + 1) % this.maxCount;
      const angle = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.85) * speed;
      s.active = true;
      s.x = x + (Math.random() - 0.5) * 0.6;
      s.y = y + Math.random() * 0.5;
      s.z = z + (Math.random() - 0.5) * 0.6;
      s.vx = Math.cos(angle) * spd;
      s.vy = (0.3 + Math.random() * 0.9) * speed * 0.75;
      s.vz = Math.sin(angle) * spd;
      s.life = life * (0.65 + Math.random() * 0.6);
      s.maxLife = s.life;
      s.scale = scale * (0.6 + Math.random() * 0.8);
      s.gravity = gravity;
      s.color.setHex(colorHex);
    }
  }

  public spawnExplosion(x: number, y: number, z: number, carColor: number): void {
    this.spawnBurst(x, y + 0.8, z, 24, 0xff6b00, 22, 1.9, 15, 0.85);
    this.spawnBurst(x, y + 0.6, z, 18, 0xfacc15, 18, 1.4, 12, 0.7);
    this.spawnBurst(x, y + 0.9, z, 14, carColor, 20, 1.35, 24, 0.95);
    this.spawnBurst(x, y + 1.0, z, 12, 0x334155, 12, 2.2, 4, 1.05);
  }

  public update(dt: number): void {
    let dirtyColor = false;
    for (let i = 0; i < this.maxCount; i++) {
      const s = this.slots[i];
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        this.dummy.position.set(0, -50, 0);
        this.dummy.scale.setScalar(0.001);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      s.vy -= s.gravity * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      if (s.y < 0.15) {
        s.y = 0.15;
        s.vy = Math.abs(s.vy) * 0.35;
        s.vx *= 0.7;
        s.vz *= 0.7;
      }
      const ratio = s.life / s.maxLife;
      this.dummy.position.set(s.x, s.y, s.z);
      this.dummy.rotation.set(s.life * 6, s.life * 4, 0);
      this.dummy.scale.setScalar(Math.max(0.05, s.scale * ratio));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, s.color);
      dirtyColor = true;
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (dirtyColor && this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}
