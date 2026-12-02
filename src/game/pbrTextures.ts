import * as THREE from 'three';

/**
 * Converts a grayscale heightfield canvas (0..255) into a tangent-space RGB normal map.
 * Red = X slope, Green = Y slope, Blue = Z up.
 */
export function heightCanvasToNormalMap(
  heightCanvas: HTMLCanvasElement,
  strength = 2.0,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const oCtx = outCanvas.getContext('2d')!;
  const dstImg = oCtx.createImageData(w, h);
  const dst = dstImg.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Sobel 3x3 gradient for crisp smooth normals without aliasing
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  oCtx.putImageData(dstImg, 0, 0);

  const tex = new THREE.CanvasTexture(outCanvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates an outdoor golden-hour Mediterranean coastal PMREM environment map
 * so metallic car clearcoat, windshield glass, guardrails, and ocean waves reflect
 * authentic warm sunset sky, sun disc highlights, and sea/cliff bounce tones.
 */
export function createGoldenHourEnvironment(renderer: THREE.WebGLRenderer): THREE.RenderTarget {
  const envScene = new THREE.Scene();

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Equirectangular sky-to-ocean vertical gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#132a4a'); // deep zenith blue
  grad.addColorStop(0.24, '#2b4f78'); // upper coastal sky
  grad.addColorStop(0.40, '#805c72'); // dusk violet-rose transition
  grad.addColorStop(0.48, '#eb8242'); // warm sunset amber horizon
  grad.addColorStop(0.515, '#ffd485'); // golden horizon glow band
  grad.addColorStop(0.54, '#6b655c'); // coastal cliff/sea reflection rim
  grad.addColorStop(0.70, '#22475a'); // Mediterranean ocean bounce
  grad.addColorStop(1.0, '#17232c'); // dark ground bounce
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Soft warm golden-lit cloud streaks across upper horizon
  for (let i = 0; i < 24; i++) {
    const cx = Math.random() * 512;
    const cy = 88 + Math.random() * 34;
    const rx = 24 + Math.random() * 52;
    const ry = 4 + Math.random() * 9;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const cg = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    cg.addColorStop(0, 'rgba(245, 198, 145, 0.22)');
    cg.addColorStop(1, 'rgba(245, 175, 120, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Soft amber sunset glow (no blinding white hotspot glare)
  const sunX = 115;
  const sunY = 120;
  const sunHalo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 58);
  sunHalo.addColorStop(0.0, 'rgba(255, 215, 155, 0.48)');
  sunHalo.addColorStop(0.35, 'rgba(245, 158, 82, 0.32)');
  sunHalo.addColorStop(1.0, 'rgba(245, 140, 65, 0)');
  ctx.fillStyle = sunHalo;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 58, 0, Math.PI * 2);
  ctx.fill();

  const envTex = new THREE.CanvasTexture(canvas);
  envTex.colorSpace = THREE.SRGBColorSpace;
  envTex.mapping = THREE.EquirectangularReflectionMapping;

  const sphereGeo = new THREE.SphereGeometry(50, 32, 16);
  const sphereMat = new THREE.MeshBasicMaterial({
    map: envTex,
    side: THREE.BackSide,
  });
  const skyDome = new THREE.Mesh(sphereGeo, sphereMat);
  envScene.add(skyDome);

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromScene(envScene, 0.035);

  pmrem.dispose();
  envTex.dispose();
  sphereGeo.dispose();
  sphereMat.dispose();

  return envRT;
}

/**
 * Generates an indoor dark automotive showroom PMREM environment map
 * with crisp overhead softbox strips, cool indigo studio bounce, and warm rim highlight.
 */
export function createStudioShowroomEnvironment(
  renderer: THREE.WebGLRenderer
): THREE.RenderTarget {
  const envScene = new THREE.Scene();

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#090d1c');
  grad.addColorStop(0.28, '#17203d');
  grad.addColorStop(0.49, '#2b3963');
  grad.addColorStop(0.52, '#161e36');
  grad.addColorStop(0.75, '#0b1020');
  grad.addColorStop(1.0, '#05070e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Soft overhead studio LED lightboxes for sharp car clearcoat streaks
  const strips = [
    { x: 64, y: 26, w: 150, h: 16, color: 'rgba(226, 238, 255, 0.92)' },
    { x: 258, y: 20, w: 185, h: 14, color: 'rgba(248, 250, 252, 0.88)' },
    { x: 110, y: 66, w: 280, h: 10, color: 'rgba(186, 214, 255, 0.55)' },
    { x: 22, y: 108, w: 115, h: 24, color: 'rgba(147, 197, 253, 0.45)' },
    { x: 382, y: 106, w: 96, h: 22, color: 'rgba(251, 191, 36, 0.42)' },
  ];
  for (const s of strips) {
    ctx.fillStyle = s.color;
    ctx.fillRect(s.x, s.y, s.w, s.h);
  }

  const envTex = new THREE.CanvasTexture(canvas);
  envTex.colorSpace = THREE.SRGBColorSpace;
  envTex.mapping = THREE.EquirectangularReflectionMapping;

  const sphereGeo = new THREE.SphereGeometry(50, 32, 16);
  const sphereMat = new THREE.MeshBasicMaterial({
    map: envTex,
    side: THREE.BackSide,
  });
  const skyDome = new THREE.Mesh(sphereGeo, sphereMat);
  envScene.add(skyDome);

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromScene(envScene, 0.025);

  pmrem.dispose();
  envTex.dispose();
  sphereGeo.dispose();
  sphereMat.dispose();

  return envRT;
}

/**
 * Generates a bright sunlit Andean mountain PMREM environment map (Machu Picchu)
 * with crisp alpine azure sky, sunlit white cumulus clouds, and emerald valley bounce.
 */
export function createAndeanMountainEnvironment(
  renderer: THREE.WebGLRenderer
): THREE.RenderTarget {
  const envScene = new THREE.Scene();

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#1d56a8');
  grad.addColorStop(0.28, '#4a95dc');
  grad.addColorStop(0.47, '#b9dcf7');
  grad.addColorStop(0.51, '#e6f1f8');
  grad.addColorStop(0.56, '#48763e');
  grad.addColorStop(0.76, '#315230');
  grad.addColorStop(1.0, '#223127');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  for (let i = 0; i < 20; i++) {
    const cx = Math.random() * 512;
    const cy = 54 + Math.random() * 52;
    const rx = 28 + Math.random() * 56;
    const ry = 8 + Math.random() * 14;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const cg = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    cg.addColorStop(0, 'rgba(255, 255, 255, 0.52)');
    cg.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const sunHalo = ctx.createRadialGradient(140, 72, 4, 140, 72, 54);
  sunHalo.addColorStop(0.0, 'rgba(255, 252, 232, 0.72)');
  sunHalo.addColorStop(0.4, 'rgba(255, 236, 178, 0.28)');
  sunHalo.addColorStop(1.0, 'rgba(255, 236, 178, 0)');
  ctx.fillStyle = sunHalo;
  ctx.beginPath();
  ctx.arc(140, 72, 54, 0, Math.PI * 2);
  ctx.fill();

  const envTex = new THREE.CanvasTexture(canvas);
  envTex.colorSpace = THREE.SRGBColorSpace;
  envTex.mapping = THREE.EquirectangularReflectionMapping;

  const sphereGeo = new THREE.SphereGeometry(50, 32, 16);
  const sphereMat = new THREE.MeshBasicMaterial({
    map: envTex,
    side: THREE.BackSide,
  });
  envScene.add(new THREE.Mesh(sphereGeo, sphereMat));

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromScene(envScene, 0.035);

  pmrem.dispose();
  envTex.dispose();
  sphereGeo.dispose();
  sphereMat.dispose();

  return envRT;
}

/**
 * Generates a dramatic crimson-ember volcanic twilight PMREM environment map
 * so metallic car clearcoats reflect glowing magma horizon bands and obsidian shadow bounce.
 */
export function createVolcanicCalderaEnvironment(
  renderer: THREE.WebGLRenderer
): THREE.RenderTarget {
  const envScene = new THREE.Scene();

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#0a050b');
  grad.addColorStop(0.24, '#1b0b16');
  grad.addColorStop(0.42, '#5c1816');
  grad.addColorStop(0.49, '#c2410c');
  grad.addColorStop(0.525, '#fb923c');
  grad.addColorStop(0.58, '#45120c');
  grad.addColorStop(0.76, '#1f0b09');
  grad.addColorStop(1.0, '#0b0505');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Smoky volcanic ash clouds backlit by magma glow
  for (let i = 0; i < 24; i++) {
    const cx = Math.random() * 512;
    const cy = 60 + Math.random() * 62;
    const rx = 28 + Math.random() * 56;
    const ry = 8 + Math.random() * 14;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const cg = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    cg.addColorStop(0, 'rgba(251, 146, 60, 0.24)');
    cg.addColorStop(1, 'rgba(124, 45, 18, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Molten volcano eruption glow halo near horizon
  const calderaGlow = ctx.createRadialGradient(256, 128, 6, 256, 128, 72);
  calderaGlow.addColorStop(0.0, 'rgba(254, 215, 170, 0.65)');
  calderaGlow.addColorStop(0.42, 'rgba(249, 115, 22, 0.35)');
  calderaGlow.addColorStop(1.0, 'rgba(249, 115, 22, 0)');
  ctx.fillStyle = calderaGlow;
  ctx.beginPath();
  ctx.arc(256, 128, 72, 0, Math.PI * 2);
  ctx.fill();

  const envTex = new THREE.CanvasTexture(canvas);
  envTex.colorSpace = THREE.SRGBColorSpace;
  envTex.mapping = THREE.EquirectangularReflectionMapping;

  const sphereGeo = new THREE.SphereGeometry(50, 32, 16);
  const sphereMat = new THREE.MeshBasicMaterial({
    map: envTex,
    side: THREE.BackSide,
  });
  envScene.add(new THREE.Mesh(sphereGeo, sphereMat));

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromScene(envScene, 0.035);

  pmrem.dispose();
  envTex.dispose();
  sphereGeo.dispose();
  sphereMat.dispose();

  return envRT;
}



