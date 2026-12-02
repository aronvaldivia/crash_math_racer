import * as THREE from 'three';
import type { GolemBossDef, GolemViewSnapshot } from './trackMath';

export interface GolemBossController {
  root: THREE.Group;
  update: (dt: number, elapsed: number, view: GolemViewSnapshot | null) => void;
}

function createGolemMagmaSkinTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const size = 512;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext('2d')!;

  const em = document.createElement('canvas');
  em.width = size;
  em.height = size;
  const eCtx = em.getContext('2d')!;

  // Deep volcanic burgundy-charcoal rock plates
  ctx.fillStyle = '#2d1216';
  ctx.fillRect(0, 0, size, size);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 650; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 6 + Math.random() * 22;
    const v = 22 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgba(${v + 24}, ${v - 2}, ${v + 4}, 0.55)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Jagged branching molten gold-orange lava veins
  for (let v = 0; v < 26; v++) {
    let x = Math.random() * size;
    let y = Math.random() * size;
    let ang = Math.random() * Math.PI * 2;
    const steps = 6 + Math.floor(Math.random() * 6);

    const drawVein = (targetCtx: CanvasRenderingContext2D, color: string, width: number) => {
      let cx = x;
      let cy = y;
      let a = ang;
      targetCtx.strokeStyle = color;
      targetCtx.lineWidth = width;
      targetCtx.lineCap = 'round';
      targetCtx.lineJoin = 'round';
      targetCtx.beginPath();
      targetCtx.moveTo(cx, cy);
      for (let s = 0; s < steps; s++) {
        a += Math.sin(v * 3.1 + s * 1.9) * 0.85;
        cx += Math.cos(a) * 24;
        cy += Math.sin(a) * 24;
        targetCtx.lineTo(cx, cy);
      }
      targetCtx.stroke();
    };

    drawVein(ctx, '#f97316', 9);
    drawVein(ctx, '#fde047', 4.5);
    drawVein(eCtx, '#ea580c', 10);
    drawVein(eCtx, '#fef08a', 4.5);
  }

  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const emissiveMap = new THREE.CanvasTexture(em);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = maxAnisotropy;

  return { map, emissiveMap };
}

function createGolemChestCoreTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 138);
  grad.addColorStop(0.0, '#fef08a');
  grad.addColorStop(0.35, '#fb923c');
  grad.addColorStop(0.75, '#ea580c');
  grad.addColorStop(1.0, '#7c2d12');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Segmented molten ab ribs & bright yellow Y-veins
  ctx.strokeStyle = '#fef9c3';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(40, 34);
  ctx.lineTo(128, 96);
  ctx.lineTo(216, 34);
  ctx.moveTo(128, 96);
  ctx.lineTo(128, 224);
  ctx.moveTo(64, 146);
  ctx.lineTo(192, 146);
  ctx.moveTo(74, 194);
  ctx.lineTo(182, 194);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function buildLavaGolemBoss(
  parentGroup: THREE.Group,
  boss: GolemBossDef,
  maxAnisotropy: number,
  disposables: Array<{ dispose: () => void }>
): GolemBossController {
  const skinMaps = createGolemMagmaSkinTextures(maxAnisotropy);
  const coreTex = createGolemChestCoreTexture(maxAnisotropy);
  disposables.push(skinMaps.map, skinMaps.emissiveMap, coreTex);

  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: skinMaps.map,
    emissive: 0xff7b1c,
    emissiveMap: skinMaps.emissiveMap,
    emissiveIntensity: 1.9,
    roughness: 0.78,
    metalness: 0.12,
  });
  const moltenCoreMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: coreTex,
    emissive: 0xf97316,
    emissiveMap: coreTex,
    emissiveIntensity: 2.3,
    roughness: 0.35,
  });
  const loinclothMat = new THREE.MeshStandardMaterial({
    color: 0x6b141c,
    roughness: 0.85,
    emissive: 0x2a0709,
    emissiveIntensity: 0.25,
  });
  const ironHammerMat = new THREE.MeshStandardMaterial({
    color: 0x262933,
    map: skinMaps.map,
    emissive: 0xea580c,
    emissiveMap: skinMaps.emissiveMap,
    emissiveIntensity: 1.1,
    roughness: 0.52,
    metalness: 0.58,
  });
  const steelCapMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.34,
    metalness: 0.78,
  });
  const rubyGemMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 2.6,
    roughness: 0.18,
    metalness: 0.2,
  });
  const eyeGlowMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.92,
  });
  const flameInnerMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  disposables.push(
    rockMat,
    moltenCoreMat,
    loinclothMat,
    ironHammerMat,
    steelCapMat,
    rubyGemMat,
    eyeGlowMat,
    flameOuterMat,
    flameInnerMat
  );

  // Obsidian Cracked Boss Pedestal grounded in the middle of the road
  const pedGeo = new THREE.CylinderGeometry(4.4, 5.2, 0.72, 12);
  const pedGlowGeo = new THREE.RingGeometry(4.5, 5.6, 24);
  pedGlowGeo.rotateX(-Math.PI / 2);
  const pedGlowMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const pedestal = new THREE.Mesh(pedGeo, rockMat);
  pedestal.position.set(boss.x, boss.y + 0.12, boss.z);
  pedestal.receiveShadow = true;
  const pedRing = new THREE.Mesh(pedGlowGeo, pedGlowMat);
  pedRing.position.set(boss.x, boss.y + 0.16, boss.z);
  parentGroup.add(pedestal, pedRing);
  disposables.push(pedGeo, pedGlowGeo, pedGlowMat);

  // Root articulated Golem rig standing in the middle of the road at 2x colossal scale
  const root = new THREE.Group();
  root.position.set(boss.x, boss.y + 0.32, boss.z);
  root.rotation.y = boss.baseYaw;
  root.scale.setScalar(2.0);
  parentGroup.add(root);

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 6.4, 0);
  root.add(pelvis);

  const pelvisMesh = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.5, 4.2), rockMat);
  pelvisMesh.castShadow = true;
  pelvis.add(pelvisMesh);
  disposables.push(pelvisMesh.geometry);

  // Crimson Tattered Loincloth
  const clothFront = new THREE.Mesh(new THREE.ConeGeometry(2.3, 5.2, 4), loinclothMat);
  clothFront.position.set(0, -1.9, 2.05);
  clothFront.rotation.z = Math.PI;
  clothFront.rotation.y = Math.PI / 4;
  clothFront.scale.set(1.1, 1.0, 0.35);
  pelvis.add(clothFront);
  disposables.push(clothFront.geometry);

  // Massive Pillar Legs & Splayed Feet (compact stance leaving wide left/right lanes)
  const buildLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 2.1, 0, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.3, 3.6, 8), rockMat);
    thigh.position.set(0, -1.8, 0.2);
    thigh.castShadow = true;
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.65, 3.4, 8), rockMat);
    shin.position.set(0, -4.6, -0.1);
    shin.castShadow = true;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.35, 4.1), rockMat);
    foot.position.set(0, -5.8, 0.7);
    foot.castShadow = true;
    leg.add(thigh, shin, foot);
    disposables.push(thigh.geometry, shin.geometry, foot.geometry);
    return leg;
  };
  const leftLeg = buildLeg(1);
  const rightLeg = buildLeg(-1);
  pelvis.add(leftLeg, rightLeg);

  // Articulated Upper Torso
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 1.2, 0);
  pelvis.add(torsoPivot);

  const chestMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(4.9, 1), rockMat);
  chestMesh.position.set(0, 4.2, 0.3);
  chestMesh.scale.set(1.28, 1.08, 0.92);
  chestMesh.castShadow = true;
  torsoPivot.add(chestMesh);
  disposables.push(chestMesh.geometry);

  const backHump = new THREE.Mesh(new THREE.DodecahedronGeometry(3.7, 0), rockMat);
  backHump.position.set(0, 5.6, -1.9);
  backHump.scale.set(1.25, 0.95, 0.9);
  backHump.castShadow = true;
  torsoPivot.add(backHump);
  disposables.push(backHump.geometry);

  // Glowing Molten Belly & Chest Abs Plate
  const corePlate = new THREE.Mesh(new THREE.BoxGeometry(5.6, 5.2, 1.5), moltenCoreMat);
  corePlate.position.set(0, 3.2, 3.35);
  corePlate.rotation.x = -0.1;
  torsoPivot.add(corePlate);
  disposables.push(corePlate.geometry);

  // Shoulder Pauldron Spikes
  const pauldronGeo = new THREE.DodecahedronGeometry(2.7, 0);
  const spikeGeo = new THREE.ConeGeometry(0.85, 2.5, 5);
  disposables.push(pauldronGeo, spikeGeo);
  for (const s of [-1, 1]) {
    const pMesh = new THREE.Mesh(pauldronGeo, rockMat);
    pMesh.position.set(s * 5.8, 6.8, 0.1);
    pMesh.castShadow = true;
    const spk = new THREE.Mesh(spikeGeo, rockMat);
    spk.position.set(s * 6.5, 9.0, -0.2);
    spk.rotation.z = -s * 0.45;
    torsoPivot.add(pMesh, spk);
  }

  // Head + Opening Furnace Jaw + Blazing Fire Crown
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 8.6, 1.45);
  torsoPivot.add(headPivot);

  const skullMesh = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.2, 3.2), rockMat);
  skullMesh.position.set(0, 1.5, 0.2);
  skullMesh.castShadow = true;
  const browMesh = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.85, 1.4), rockMat);
  browMesh.position.set(0, 2.25, 1.35);
  browMesh.rotation.x = 0.2;
  headPivot.add(skullMesh, browMesh);
  disposables.push(skullMesh.geometry, browMesh.geometry);

  const eyeGeo = new THREE.SphereGeometry(0.38, 10, 8);
  const eyeL = new THREE.Mesh(eyeGeo, eyeGlowMat);
  eyeL.position.set(0.76, 1.82, 1.72);
  const eyeR = new THREE.Mesh(eyeGeo, eyeGlowMat);
  eyeR.position.set(-0.76, 1.82, 1.72);
  headPivot.add(eyeL, eyeR);
  disposables.push(eyeGeo);

  // Hinged Lower Jaw (drops open during sky roar revealing molten mouth!)
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, 0.45, 0.4);
  headPivot.add(jawPivot);

  const chinMesh = new THREE.Mesh(new THREE.BoxGeometry(2.75, 1.3, 2.65), rockMat);
  chinMesh.position.set(0, -0.3, 0.65);
  const mouthFurnace = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.75, 1.5), flameInnerMat);
  mouthFurnace.position.set(0, 0.28, 0.85);
  jawPivot.add(chinMesh, mouthFurnace);
  disposables.push(chinMesh.geometry, mouthFurnace.geometry);

  // Blazing Fire Mohawk Crest
  const flameGroup = new THREE.Group();
  flameGroup.position.set(0, 3.05, 0.1);
  headPivot.add(flameGroup);
  const mainFlameGeo = new THREE.ConeGeometry(1.35, 3.8, 7);
  const backFlameGeo = new THREE.ConeGeometry(1.05, 3.0, 6);
  const innerFlameGeo = new THREE.ConeGeometry(0.72, 2.4, 6);
  const f1 = new THREE.Mesh(mainFlameGeo, flameOuterMat);
  f1.position.set(0, 1.6, 0.2);
  f1.rotation.x = -0.25;
  const f2 = new THREE.Mesh(backFlameGeo, flameOuterMat);
  f2.position.set(0, 1.35, -0.85);
  f2.rotation.x = -0.48;
  const f3 = new THREE.Mesh(innerFlameGeo, flameInnerMat);
  f3.position.set(0, 1.25, 0.25);
  f3.rotation.x = -0.22;
  flameGroup.add(f1, f2, f3);
  disposables.push(mainFlameGeo, backFlameGeo, innerFlameGeo);

  // Enormous Left Arm & Giant Molten Fist
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(6.4, 6.2, 0.2);
  torsoPivot.add(leftArmPivot);

  const lBicep = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.6, 5.2, 8), rockMat);
  lBicep.position.set(0.6, -2.5, 0);
  lBicep.castShadow = true;
  leftArmPivot.add(lBicep);
  disposables.push(lBicep.geometry);

  const leftForearmPivot = new THREE.Group();
  leftForearmPivot.position.set(0.7, -5.0, 0);
  leftArmPivot.add(leftForearmPivot);

  const lForearm = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 1.9, 5.2, 8), rockMat);
  lForearm.position.set(0, -2.5, 0.4);
  lForearm.castShadow = true;
  const giantFist = new THREE.Mesh(new THREE.DodecahedronGeometry(2.95, 1), rockMat);
  giantFist.position.set(0, -5.7, 0.9);
  giantFist.scale.set(1.18, 1.22, 1.15);
  giantFist.castShadow = true;
  leftForearmPivot.add(lForearm, giantFist);
  disposables.push(lForearm.geometry, giantFist.geometry);

  // Right Arm & Colossal Obsidian War Hammer (matching reference photo!)
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(-6.4, 6.2, 0.2);
  torsoPivot.add(rightArmPivot);

  const rBicep = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.55, 5.2, 8), rockMat);
  rBicep.position.set(-0.6, -2.5, 0);
  rBicep.castShadow = true;
  rightArmPivot.add(rBicep);
  disposables.push(rBicep.geometry);

  const rightForearmPivot = new THREE.Group();
  rightForearmPivot.position.set(-0.7, -5.0, 0);
  rightArmPivot.add(rightForearmPivot);

  const rForearm = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.7, 5.0, 8), rockMat);
  rForearm.position.set(0, -2.3, 0.4);
  rForearm.castShadow = true;
  const rHand = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.7, 2.7), rockMat);
  rHand.position.set(0, -5.1, 0.7);
  rHand.castShadow = true;
  rightForearmPivot.add(rForearm, rHand);
  disposables.push(rForearm.geometry, rHand.geometry);

  // Hammer mounted in Right Fist pointing forward (+Z in hand space when swung)
  const hammerGroup = new THREE.Group();
  hammerGroup.position.set(0, -5.2, 0.8);
  rightForearmPivot.add(hammerGroup);

  const handleLen = 14.8;
  const handleGeo = new THREE.CylinderGeometry(0.62, 0.76, handleLen, 10);
  handleGeo.rotateX(Math.PI / 2);
  const handleMesh = new THREE.Mesh(handleGeo, steelCapMat);
  handleMesh.position.set(0, 0, handleLen * 0.36);
  handleMesh.castShadow = true;
  hammerGroup.add(handleMesh);
  disposables.push(handleGeo);

  const hammerHeadGroup = new THREE.Group();
  hammerHeadGroup.position.set(0, 0, handleLen * 0.82);
  hammerGroup.add(hammerHeadGroup);

  const drumGeo = new THREE.CylinderGeometry(2.55, 2.55, 5.4, 14);
  drumGeo.rotateZ(Math.PI / 2);
  const drumMesh = new THREE.Mesh(drumGeo, ironHammerMat);
  drumMesh.castShadow = true;
  hammerHeadGroup.add(drumMesh);
  disposables.push(drumGeo);

  const capGeo = new THREE.CylinderGeometry(2.9, 2.25, 1.35, 12);
  capGeo.rotateZ(Math.PI / 2);
  disposables.push(capGeo);
  for (const s of [-1, 1]) {
    const cap = new THREE.Mesh(capGeo, steelCapMat);
    cap.position.set(s * 3.1, 0, 0);
    if (s < 0) cap.rotation.y = Math.PI;
    cap.castShadow = true;
    hammerHeadGroup.add(cap);
  }

  // Glowing Ruby-Red Crystal Gems on Hammer Head & Caps
  const gemGeo = new THREE.OctahedronGeometry(0.95, 0);
  gemGeo.scale(0.85, 1.25, 0.55);
  disposables.push(gemGeo);
  for (const gz of [2.5, -2.5]) {
    const gMesh = new THREE.Mesh(gemGeo, rubyGemMat);
    gMesh.position.set(0, 0, gz);
    hammerHeadGroup.add(gMesh);
  }
  for (const sx of [-3.75, 3.75]) {
    const gCap = new THREE.Mesh(gemGeo, rubyGemMat);
    gCap.position.set(sx, 0, 0);
    gCap.rotation.y = Math.PI / 2;
    hammerHeadGroup.add(gCap);
  }

  // Fiery Boss PointLight illuminating the mid-track arena
  const bossLight = new THREE.PointLight(0xff5a1f, 4.6, 95, 1.3);
  bossLight.position.set(0, 12, 5);
  root.add(bossLight);

  // Asphalt Target Zone Telegraph & Expanding Shockwave Ring
  const targetGroup = new THREE.Group();
  targetGroup.position.set(boss.roadX, boss.roadY + 0.14, boss.roadZ);
  targetGroup.visible = false;
  parentGroup.add(targetGroup);

  const outerWarnGeo = new THREE.RingGeometry(boss.smashRadius - 0.8, boss.smashRadius, 36);
  outerWarnGeo.rotateX(-Math.PI / 2);
  const outerWarnMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const outerWarnMesh = new THREE.Mesh(outerWarnGeo, outerWarnMat);

  const innerFillGeo = new THREE.CircleGeometry(boss.smashRadius - 0.85, 32);
  innerFillGeo.rotateX(-Math.PI / 2);
  const innerFillMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.32,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const innerFillMesh = new THREE.Mesh(innerFillGeo, innerFillMat);

  const pulseRingGeo = new THREE.RingGeometry(boss.smashRadius - 1.1, boss.smashRadius - 0.35, 32);
  pulseRingGeo.rotateX(-Math.PI / 2);
  const pulseRingMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });
  const pulseRingMesh = new THREE.Mesh(pulseRingGeo, pulseRingMat);

  targetGroup.add(outerWarnMesh, innerFillMesh, pulseRingMesh);
  disposables.push(
    outerWarnGeo,
    outerWarnMat,
    innerFillGeo,
    innerFillMat,
    pulseRingGeo,
    pulseRingMat
  );

  // Slam Shockwave Burst Ring
  const shockGeo = new THREE.RingGeometry(2.0, 4.4, 32);
  shockGeo.rotateX(-Math.PI / 2);
  const shockMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });
  const shockMesh = new THREE.Mesh(shockGeo, shockMat);
  shockMesh.position.set(boss.roadX, boss.roadY + 0.18, boss.roadZ);
  shockMesh.visible = false;
  parentGroup.add(shockMesh);
  disposables.push(shockGeo, shockMat);

  let currentYaw = boss.baseYaw;

  function update(dt: number, elapsed: number, view: GolemViewSnapshot | null): void {
    const phase = view?.phase ?? 'idle';
    const u = view?.phaseProgress ?? 0;
    const targetYaw = view?.aimYaw ?? boss.baseYaw;

    // Smooth yaw tracking toward target lane
    let yawDiff = targetYaw - currentYaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    currentYaw += yawDiff * Math.min(1, dt * 11);
    root.rotation.y = currentYaw;

    // Flame crown flicker + magma skin pulse
    const flicker = 1.0 + Math.sin(elapsed * 21) * 0.12 + Math.cos(elapsed * 13) * 0.08;
    const roarBoost = phase === 'roar' ? 1.55 : phase === 'windup' ? 1.25 : 1.0;
    flameGroup.scale.set(flicker * roarBoost, flicker * roarBoost * 1.12, flicker * roarBoost);
    rockMat.emissiveIntensity =
      (phase === 'roar' || phase === 'slam' ? 2.8 : 1.85) + Math.sin(elapsed * 4.2) * 0.3;
    moltenCoreMat.emissiveIntensity =
      (phase === 'roar' ? 3.4 : 2.3) + Math.sin(elapsed * 5.0) * 0.35;
    bossLight.intensity = phase === 'roar' || phase === 'slam' ? 5.8 : 3.4;

    // Default idle poses
    const breathe = Math.sin(elapsed * 2.2);
    const sway = Math.sin(elapsed * 1.15);
    pelvis.position.y = 6.4 + breathe * 0.18;
    torsoPivot.position.z = 0;
    torsoPivot.rotation.set(0.08 + breathe * 0.03, sway * 0.08, 0);
    headPivot.rotation.set(0.05 + Math.sin(elapsed * 1.7) * 0.06, Math.sin(elapsed * 0.9) * 0.38, 0);
    jawPivot.rotation.x = 0.05 + Math.max(0, breathe) * 0.06;

    leftArmPivot.rotation.set(-0.18 + sway * 0.08, 0, 0.24 + breathe * 0.04);
    leftForearmPivot.rotation.set(-0.55, 0, 0);

    rightArmPivot.rotation.set(-0.35 + breathe * 0.05, 0, -0.26);
    rightForearmPivot.rotation.set(-0.95, 0, 0);
    hammerGroup.rotation.set(-0.55, 0, 0);

    targetGroup.visible = false;
    shockMesh.visible = false;

    if (phase === 'roar') {
      // Dramatic chest-out sky roar ("gritos al cielo")
      const env = Math.sin(u * Math.PI);
      const screamShake = Math.sin(elapsed * 42) * 0.04 * env;
      torsoPivot.rotation.x = -0.36 * env + screamShake;
      torsoPivot.rotation.y = 0;
      headPivot.rotation.x = -0.78 * env + screamShake;
      headPivot.rotation.y = Math.sin(elapsed * 16) * 0.08 * env;
      jawPivot.rotation.x = 0.68 * env;

      leftArmPivot.rotation.set(-2.25 * env, 0.25 * env, 0.55 * env);
      leftForearmPivot.rotation.set(-0.35 * env, 0, 0);

      rightArmPivot.rotation.set(-2.15 * env, -0.2 * env, -0.45 * env);
      rightForearmPivot.rotation.set(-0.3 * env, 0, 0);
      hammerGroup.rotation.set(-0.3 * env, 0, 0);
    } else if (phase === 'windup' && view) {
      // Raise colossal hammer high overhead, then whip diagonally down onto target lane!
      if (u < 0.80) {
        const w = Math.sin((u / 0.80) * (Math.PI * 0.5));
        torsoPivot.rotation.set(-0.26 * w, -0.22 * w, 0);
        torsoPivot.position.z = 0;
        headPivot.rotation.set(0.18, 0, 0);
        jawPivot.rotation.x = 0.34 * w;

        rightArmPivot.rotation.set(-2.35 * w, 0.14 * w, -0.14);
        rightForearmPivot.rotation.set(-0.45 * w, 0.08 * w, 0);
        hammerGroup.rotation.set(-0.35, 0, 0);

        leftArmPivot.rotation.set(-0.72 * w, 0, 0.45);
        leftForearmPivot.rotation.set(-0.7, 0, 0);
      } else {
        const s = (u - 0.80) / 0.20;
        const ease = s * s;
        torsoPivot.rotation.set(THREE.MathUtils.lerp(-0.26, 0.42, ease), THREE.MathUtils.lerp(-0.22, -0.02, ease), 0);
        torsoPivot.position.z = 0;
        headPivot.rotation.set(0.28, 0, 0);
        jawPivot.rotation.x = 0.5;

        rightArmPivot.rotation.set(
          THREE.MathUtils.lerp(-2.35, -0.10, ease),
          THREE.MathUtils.lerp(0.14, 0.24, ease),
          THREE.MathUtils.lerp(-0.14, 0.14, ease)
        );
        rightForearmPivot.rotation.set(
          THREE.MathUtils.lerp(-0.45, -0.36, ease),
          THREE.MathUtils.lerp(0.08, 0.14, ease),
          THREE.MathUtils.lerp(0, 0.04, ease)
        );
        hammerGroup.rotation.set(THREE.MathUtils.lerp(-0.35, 0.28, ease), 0.04 * ease, 0);

        leftArmPivot.rotation.set(-0.72 + 0.95 * ease, 0, 0.42);
      }

      // Danger Target Reticle on Asphalt
      targetGroup.visible = true;
      targetGroup.position.set(view.strikeX, view.strikeY + 0.15, view.strikeZ);
      const shrink = Math.max(0.06, 1 - u);
      pulseRingMesh.scale.setScalar(shrink);
      innerFillMat.opacity = 0.24 + u * 0.48;
      outerWarnMat.opacity = 0.74 + Math.sin(elapsed * 28) * 0.26;
    } else if (phase === 'slam' && view) {
      const bounce = u < 0.28 ? Math.sin((u / 0.28) * Math.PI) * 0.06 : 0;

      torsoPivot.rotation.set(0.42 - bounce, -0.02, 0);
      torsoPivot.position.z = 0;
      headPivot.rotation.set(0.32, 0, 0);
      jawPivot.rotation.x = 0.35;

      rightArmPivot.rotation.set(-0.10 - bounce, 0.24, 0.14);
      rightForearmPivot.rotation.set(-0.36, 0.14, 0.04);
      hammerGroup.rotation.set(0.28, 0.04, 0);

      leftArmPivot.rotation.set(0.32, 0, 0.48);
      leftForearmPivot.rotation.set(-0.65, 0, 0);

      // Expanding Molten Shockwave on Road!
      shockMesh.visible = true;
      shockMesh.position.set(view.strikeX, view.strikeY + 0.18, view.strikeZ);
      shockMesh.scale.setScalar(0.85 + u * 3.8);
      shockMat.opacity = Math.max(0, 1 - u);

      targetGroup.visible = u < 0.65;
      targetGroup.position.set(view.strikeX, view.strikeY + 0.15, view.strikeZ);
      innerFillMat.opacity = 0.55 * (1 - u);
      outerWarnMat.opacity = 0.7 * (1 - u);
      pulseRingMesh.scale.setScalar(1);
    } else if (phase === 'recover' && view) {
      const r = u * u * (3 - 2 * u);

      torsoPivot.rotation.set(THREE.MathUtils.lerp(0.42, 0.08, r), THREE.MathUtils.lerp(-0.02, 0, r), 0);
      torsoPivot.position.z = 0;
      headPivot.rotation.set(THREE.MathUtils.lerp(0.32, 0.05, r), 0, 0);

      rightArmPivot.rotation.set(
        THREE.MathUtils.lerp(-0.10, -0.45, r),
        THREE.MathUtils.lerp(0.24, 0, r),
        THREE.MathUtils.lerp(0.14, -0.26, r)
      );
      rightForearmPivot.rotation.set(
        THREE.MathUtils.lerp(-0.36, -0.95, r),
        THREE.MathUtils.lerp(0.14, 0, r),
        THREE.MathUtils.lerp(0.04, 0, r)
      );
      hammerGroup.rotation.set(THREE.MathUtils.lerp(0.28, -0.55, r), THREE.MathUtils.lerp(0.04, 0, r), 0);

      leftArmPivot.rotation.set(THREE.MathUtils.lerp(0.32, -0.18, r), 0, 0.28);
    }
  }

  return { root, update };
}
