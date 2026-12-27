import * as THREE from 'three';

export interface ProceduralPBRSet {
  // Warm Sunlit Hinoki Cypress Wood (Diffuse Albedo + Normal + Roughness)
  hinokiMap: THREE.CanvasTexture;
  hinokiNormal: THREE.CanvasTexture;
  hinokiRoughness: THREE.CanvasTexture;
  // Deep Rich Espresso Walnut Wood (Diffuse Albedo + Normal + Roughness)
  walnutMap: THREE.CanvasTexture;
  walnutNormal: THREE.CanvasTexture;
  // Burnished Brushed Brass & Copper (Diffuse Albedo + Normal + Roughness)
  brassMap: THREE.CanvasTexture;
  brassNormal: THREE.CanvasTexture;
  brassRoughness: THREE.CanvasTexture;
  copperMap: THREE.CanvasTexture;
  // Handmade Japanese Speckled Ceramic Stoneware (Diffuse Albedo + Normal + Roughness)
  ceramicMap: THREE.CanvasTexture;
  stonewareNormal: THREE.CanvasTexture;
  stonewareRoughness: THREE.CanvasTexture;
  // Grounding Contact Shadow & Sunlit Glass Caustics
  contactShadowTex: THREE.CanvasTexture;
  causticsTex: THREE.CanvasTexture;
}

/**
 * Overhauled v1.2.0 Studio-Grade 512x512 Procedural PBR Texture Suite
 * Generates rich diffuse albedo textures paired with matching tangent-space normal maps
 * and calibrated roughness maps — completely eliminating flat washed-out surfaces!
 */
export function createProceduralPBRTextures(): ProceduralPBRSet {
  const S = 512;

  // 1. Warm Honeyed Pale-Hinoki Cypress Planks (inspired by flagship Japanese-Nordic splash art)
  const hinokiH = generateHeightField(S, (x, y, s) => {
    const u = x / s;
    const v = y / s;
    // Gentle plank bands along Y + organic flowing wood cathedral grain
    const plankEdge = Math.min((v * 4) % 1, 1 - ((v * 4) % 1));
    const seam = plankEdge < 0.014 ? -0.35 : 0.0;
    const warp = Math.sin(u * Math.PI * 2 + Math.floor(v * 4) * 1.7) * 0.08 + Math.cos(v * Math.PI * 6) * 0.03;
    const grain = Math.sin((v * 34 + warp * 18) * Math.PI * 2) * 0.5 + 0.5;
    const fineFiber = Math.sin(v * Math.PI * 160 + u * 12) * 0.14;
    const micro = (pseudoRand(Math.floor(x * 0.15), y) - 0.5) * 0.14;
    return clamp01(grain * 0.62 + fineFiber + micro + 0.22 + seam);
  });
  const hinokiMap = heightToColoredAlbedo(hinokiH, S, [158, 108, 58], [224, 182, 126], 4, 4);
  const hinokiNormal = heightToNormalTexture(hinokiH, S, 2.8, 4, 4);
  const hinokiRoughness = heightToRoughnessTexture(hinokiH, S, 0.32, 0.54, 4, 4);

  // 2. Deep Rich Chocolate-Walnut Wood (espresso machine side cheeks, portafilter & lever handles)
  const walnutH = generateHeightField(S, (x, y, s) => {
    const u = x / s;
    const v = y / s;
    const swirl = Math.sin(u * Math.PI * 4) * 0.12 + Math.sin(v * Math.PI * 3) * 0.08;
    const grain = Math.sin((u * 24 + swirl * 10) * Math.PI * 2) * 0.5 + 0.5;
    const pore = pseudoRand(x, Math.floor(y * 0.18)) * 0.24;
    return clamp01(grain * 0.72 + pore);
  });
  const walnutMap = heightToColoredAlbedo(walnutH, S, [42, 22, 11], [108, 63, 34], 2, 2);
  const walnutNormal = heightToNormalTexture(walnutH, S, 2.4, 2, 2);

  // 3. Burnished Brushed Brass & Copper (crisp directional metallic hairline grain)
  const brassH = generateHeightField(S, (x, y, s) => {
    const streak = pseudoRand(Math.floor(x * 0.05), y) * 0.65 + pseudoRand(Math.floor(x * 0.2), y) * 0.22;
    const band = Math.sin((y / s) * Math.PI * 22) * 0.08 + Math.cos((x / s) * Math.PI * 4) * 0.05;
    return clamp01(streak + band + 0.1);
  });
  const brassMap = heightToColoredAlbedo(brassH, S, [172, 122, 42], [232, 184, 84], 2, 2);
  const copperMap = heightToColoredAlbedo(brassH, S, [164, 78, 42], [228, 126, 78], 2, 2);
  const brassNormal = heightToNormalTexture(brassH, S, 1.4, 2, 2);
  const brassRoughness = heightToRoughnessTexture(brassH, S, 0.15, 0.32, 2, 2);

  // 4. Handmade Japanese Speckled Stoneware Ceramic (warm artisanal bone clay with iron speckles)
  const stoneH = generateHeightField(S, (x, y, s) => {
    const u = x / s;
    const v = y / s;
    const wheelLines = Math.sin(v * Math.PI * 64) * 0.08 + Math.sin(u * Math.PI * 10) * 0.04;
    const r = pseudoRand(x, y);
    const speck = r > 0.982 ? -0.48 : (pseudoRand(x * 2, y * 2) - 0.5) * 0.12;
    return clamp01(0.65 + wheelLines + speck);
  });
  const ceramicMap = createSpeckledCeramicAlbedo(S);
  const stonewareNormal = heightToNormalTexture(stoneH, S, 1.5, 2, 2);
  const stonewareRoughness = heightToRoughnessTexture(stoneH, S, 0.16, 0.36, 2, 2);

  // 5. Soft Grounding Contact Shadow & Warm Sunlit Glass Caustics
  const contactShadowTex = createContactShadowTexture(128);
  const causticsTex = createCausticsTexture(128);

  return {
    hinokiMap,
    hinokiNormal,
    hinokiRoughness,
    walnutMap,
    walnutNormal,
    brassMap,
    brassNormal,
    brassRoughness,
    copperMap,
    ceramicMap,
    stonewareNormal,
    stonewareRoughness,
    contactShadowTex,
    causticsTex,
  };
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function pseudoRand(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function generateHeightField(size: number, fn: (x: number, y: number, s: number) => number): Float32Array {
  const data = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      data[y * size + x] = fn(x, y, size);
    }
  }
  return data;
}

function heightToColoredAlbedo(
  heights: Float32Array,
  size: number,
  darkRgb: [number, number, number],
  lightRgb: [number, number, number],
  repX: number,
  repY: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const out = img.data;
  for (let i = 0; i < size * size; i++) {
    const t = heights[i];
    const idx = i * 4;
    out[idx] = Math.round(darkRgb[0] + (lightRgb[0] - darkRgb[0]) * t);
    out[idx + 1] = Math.round(darkRgb[1] + (lightRgb[1] - darkRgb[1]) * t);
    out[idx + 2] = Math.round(darkRgb[2] + (lightRgb[2] - darkRgb[2]) * t);
    out[idx + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  return tex;
}

function createSpeckledCeramicAlbedo(size: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  // Warm artisanal handmade cream glaze
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#EFE6D8');
  grad.addColorStop(0.5, '#EAE0CF');
  grad.addColorStop(1, '#E2D5C0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle potter's wheel ribs
  ctx.fillStyle = 'rgba(130, 102, 72, 0.045)';
  for (let y = 0; y < size; y += 8) {
    ctx.fillRect(0, y, size, 2);
  }
  // Organic toasted-iron clay speckles
  for (let i = 0; i < 620; i++) {
    const sx = pseudoRand(i, 17) * size;
    const sy = pseudoRand(i, 91) * size;
    const r = 0.7 + pseudoRand(i, 43) * 1.6;
    ctx.fillStyle = `rgba(98, 72, 48, ${0.18 + pseudoRand(i, 5) * 0.25})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function heightToNormalTexture(
  heights: Float32Array,
  size: number,
  strength: number,
  repX: number,
  repY: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const out = img.data;
  const at = (x: number, y: number) => heights[((y + size) % size) * size + ((x + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const invLen = 1.0 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      const idx = (y * size + x) * 4;
      out[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  return tex;
}

function heightToRoughnessTexture(
  heights: Float32Array,
  size: number,
  minR: number,
  maxR: number,
  repX: number,
  repY: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const out = img.data;
  for (let i = 0; i < size * size; i++) {
    const val = Math.round((minR + heights[i] * (maxR - minR)) * 255);
    const idx = i * 4;
    out[idx] = val;
    out[idx + 1] = val;
    out[idx + 2] = val;
    out[idx + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  return tex;
}

function createContactShadowTexture(size: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size * 0.5;
  const grad = ctx.createRadialGradient(c, c, size * 0.08, c, c, size * 0.5);
  grad.addColorStop(0.0, 'rgba(32, 18, 8, 0.62)');
  grad.addColorStop(0.45, 'rgba(38, 22, 10, 0.36)');
  grad.addColorStop(0.78, 'rgba(42, 24, 12, 0.12)');
  grad.addColorStop(1.0, 'rgba(42, 24, 12, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

function createCausticsTexture(size: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size * 0.5;
  const cy = size * 0.5;
  ctx.clearRect(0, 0, size, size);
  const grad = ctx.createRadialGradient(cx, cy, size * 0.08, cx, cy, size * 0.48);
  grad.addColorStop(0.0, 'rgba(255, 222, 148, 0.42)');
  grad.addColorStop(0.45, 'rgba(255, 210, 118, 0.64)');
  grad.addColorStop(0.72, 'rgba(255, 232, 172, 0.30)');
  grad.addColorStop(1.0, 'rgba(255, 232, 172, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(255, 246, 212, 0.55)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    const a0 = i * (Math.PI / 3) + 0.15;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.34, a0, a0 + 0.55);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
