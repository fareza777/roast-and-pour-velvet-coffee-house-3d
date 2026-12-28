import * as THREE from 'three';

export interface ProceduralPBRSet {
  // Calm Sunlit Pale-Hinoki Cypress Wood (Diffuse Albedo + Band-Limited Normal + Matte Roughness)
  hinokiMap: THREE.CanvasTexture;
  hinokiNormal: THREE.CanvasTexture;
  hinokiRoughness: THREE.CanvasTexture;
  // Tiled High-Resolution Counter Slab Hinoki Grain (prevents UV stretch across 3.6m bar!)
  counterHinokiMap: THREE.CanvasTexture;
  counterHinokiNormal: THREE.CanvasTexture;
  counterHinokiRoughness: THREE.CanvasTexture;
  // Silky Fine Hand-Planed Serving Tray Hinoki Grain (ZERO zebra-stripe UV banding!)
  trayHinokiMap: THREE.CanvasTexture;
  trayHinokiNormal: THREE.CanvasTexture;
  // Architectural Matte Espresso Walnut Wood (Diffuse Albedo + Normal)
  walnutMap: THREE.CanvasTexture;
  walnutNormal: THREE.CanvasTexture;
  // Satin Champagne Brushed Brass & Copper (Calm Satin Metallic, ZERO mirror glare!)
  brassMap: THREE.CanvasTexture;
  brassNormal: THREE.CanvasTexture;
  brassRoughness: THREE.CanvasTexture;
  copperMap: THREE.CanvasTexture;
  // Handmade Japanese Speckled Matte Ceramic Stoneware
  ceramicMap: THREE.CanvasTexture;
  stonewareNormal: THREE.CanvasTexture;
  stonewareRoughness: THREE.CanvasTexture;
  // Subtle Warm Japanese Lime Plaster Wall Micro-Texture
  plasterMap: THREE.CanvasTexture;
  plasterNormal: THREE.CanvasTexture;
  // Crisp Roasted Specialty Arabica Coffee Beans inside Burr Grinder Hopper
  beansMap: THREE.CanvasTexture;
  beansNormal: THREE.CanvasTexture;
  // Diagonal Venetian-Blind Dappled Morning Sunlight Gobo Projection Texture
  sunGoboTex: THREE.CanvasTexture;
  // Grounding Contact Shadow & Gentle Sunlit Glass Caustics
  contactShadowTex: THREE.CanvasTexture;
  causticsTex: THREE.CanvasTexture;
}

/**
 * Overhauled v1.5.0 Architectural Photography PBR Texture Suite
 * Calibrated strictly against splash_velvet_coffee.jpg and opengame-look craft rules:
 * - Band-limited (box-blurred) height fields before normal derivation -> ZERO specular shimmer/crawl!
 * - Pale desaturated Japanese hinoki wood (`#DFCBAE`) instead of saturated carrot-orange!
 * - Satin champagne brushed brass (`#CBB27D`, roughness 0.34–0.46) -> ZERO blinding mirror glare!
 * - Calm matte walnut (`#5A402E`), warm lime plaster (`#EAE3D8`), and tactile speckled stoneware.
 */
export function createProceduralPBRTextures(maxAniso = 16): ProceduralPBRSet {
  const S = 512;
  const aniso = Math.max(4, Math.min(16, maxAniso));

  // 1. Pale Natural Oiled Hinoki Cypress (matching splash_velvet_coffee.jpg countertop & slats!)
  const hinokiRaw = generateHeightField(S, (x, y, s) => {
    const u = x / s;
    const v = y / s;
    const plankIdx = Math.floor(v * 3);
    const plankEdge = Math.min((v * 3) % 1, 1 - ((v * 3) % 1));
    const seam = plankEdge < 0.008 ? -0.22 : 0.0;
    const warp = Math.sin(u * Math.PI * 2 + plankIdx * 2.1) * 0.06 + Math.cos(v * Math.PI * 4) * 0.025;
    const grain = Math.sin((v * 22 + warp * 12) * Math.PI * 2) * 0.5 + 0.5;
    const fineFiber = Math.sin(v * Math.PI * 92 + u * 8) * 0.08;
    const mottle = Math.sin(u * Math.PI * 2) * Math.cos(v * Math.PI * 2) * 0.08;
    return clamp01(grain * 0.48 + fineFiber + mottle + 0.30 + seam);
  });
  const hinokiH = boxBlurField(hinokiRaw, S, 1);
  // Crisp sunlit pale Japanese hinoki grain (rich tactile grain, NOT orange plastic!)
  const hinokiMap = heightToColoredAlbedo(hinokiH, S, [174, 144, 108], [234, 215, 188], 3, 3);
  const hinokiNormal = heightToNormalTexture(hinokiH, S, 1.55, 3, 3);
  const hinokiRoughness = heightToRoughnessTexture(hinokiH, S, 0.66, 0.84, 3, 3);

  const counterHinokiMap = heightToColoredAlbedo(hinokiH, S, [174, 144, 108], [234, 215, 188], 6, 3, aniso);
  const counterHinokiNormal = heightToNormalTexture(hinokiH, S, 1.75, 6, 3, aniso);
  const counterHinokiRoughness = heightToRoughnessTexture(hinokiH, S, 0.64, 0.82, 6, 3, aniso);

  // Ultra-fine hand-planed pale hinoki for the foreground serving tray (silky straight grain, ZERO dark plank stripes!)
  const trayRaw = generateHeightField(S, (x, y, s) => {
    const u = x / s;
    const v = y / s;
    const fiber = Math.sin(v * Math.PI * 26 + Math.sin(u * Math.PI * 2) * 1.4) * 0.22;
    const silky = Math.sin(v * Math.PI * 64) * 0.06 + Math.cos(u * Math.PI * 2) * 0.05;
    return clamp01(0.55 + fiber + silky);
  });
  const trayH = boxBlurField(trayRaw, S, 2);
  const trayHinokiMap = heightToColoredAlbedo(trayH, S, [202, 180, 150], [236, 222, 198], 1.25, 1.25, aniso);
  const trayHinokiNormal = heightToNormalTexture(trayH, S, 0.65, 1.25, 1.25, aniso);

  // 2. Deep Rich Matte Architectural Walnut (matching splash_velvet_coffee.jpg side cheeks & handles!)
  const walnutRaw = generateHeightField(S, (x, y, s) => {
    const u = x / s;
    const v = y / s;
    const swirl = Math.sin(u * Math.PI * 3) * 0.10 + Math.sin(v * Math.PI * 2) * 0.06;
    const grain = Math.sin((u * 18 + swirl * 8) * Math.PI * 2) * 0.5 + 0.5;
    const pore = pseudoRand(x, Math.floor(y * 0.25)) * 0.14;
    return clamp01(grain * 0.65 + pore + 0.12);
  });
  const walnutH = boxBlurField(walnutRaw, S, 1);
  const walnutMap = heightToColoredAlbedo(walnutH, S, [38, 22, 13], [88, 56, 36], 2, 2);
  const walnutNormal = heightToNormalTexture(walnutH, S, 1.45, 2, 2);

  // 3. Warm Satin Champagne Brushed Brass & Copper (rich architectural gold-brass, ZERO mirror glare!)
  const brassRaw = generateHeightField(S, (x, y, s) => {
    const streak = pseudoRand(Math.floor(x * 0.06), y) * 0.42 + pseudoRand(Math.floor(x * 0.18), y) * 0.18;
    const softGrad = Math.sin((y / s) * Math.PI * 8) * 0.08 + Math.cos((x / s) * Math.PI * 2) * 0.06;
    return clamp01(streak + softGrad + 0.28);
  });
  const brassH = boxBlurField(brassRaw, S, 1);
  const brassMap = heightToColoredAlbedo(brassH, S, [192, 152, 86], [234, 198, 130], 2, 2);
  const copperMap = heightToColoredAlbedo(brassH, S, [172, 104, 70], [218, 144, 104], 2, 2);
  const brassNormal = heightToNormalTexture(brassH, S, 0.58, 2, 2);
  const brassRoughness = heightToRoughnessTexture(brassH, S, 0.28, 0.42, 2, 2);

  // 4. Handmade Matte Japanese Speckled Stoneware Ceramic
  const stoneRaw = generateHeightField(S, (x, y, s) => {
    const u = x / s;
    const v = y / s;
    const wheelLines = Math.sin(v * Math.PI * 44) * 0.05 + Math.sin(u * Math.PI * 6) * 0.03;
    const r = pseudoRand(x, y);
    const speck = r > 0.985 ? -0.35 : (pseudoRand(x * 2, y * 2) - 0.5) * 0.08;
    return clamp01(0.65 + wheelLines + speck);
  });
  const stoneH = boxBlurField(stoneRaw, S, 1);
  const ceramicMap = createSpeckledCeramicAlbedo(S);
  const stonewareNormal = heightToNormalTexture(stoneH, S, 0.75, 2, 2);
  const stonewareRoughness = heightToRoughnessTexture(stoneH, S, 0.46, 0.64, 2, 2);

  // 5. Calm Matte Warm Japanese Lime Plaster Wall
  const plasterRaw = generateHeightField(S, (x, y, s) => {
    const u = x / s;
    const v = y / s;
    const trowel = Math.sin(u * Math.PI * 4 + Math.cos(v * Math.PI * 3) * 1.4) * 0.14;
    const sand = (pseudoRand(Math.floor(x * 0.5), Math.floor(y * 0.5)) - 0.5) * 0.10;
    return clamp01(0.55 + trowel + sand);
  });
  const plasterH = boxBlurField(plasterRaw, S, 2);
  const plasterMap = heightToColoredAlbedo(plasterH, S, [224, 217, 206], [242, 237, 229], 2, 2);
  const plasterNormal = heightToNormalTexture(plasterH, S, 0.45, 2, 2);

  // 6. Freshly Roasted Specialty Arabica Coffee Beans (real individual beans inside grinder hopper!)
  const { beansMap, beansNormal } = createRoastedCoffeeBeansTextures(512);

  // 7. Venetian-Blind Dappled Morning Sunlight Gobo Cookie Texture (matches splash_velvet_coffee.jpg!)
  const sunGoboTex = createVenetianSunGoboTexture(512);

  // 8. Soft Grounding Contact Shadow & Subtle Sunlit Glass Caustics
  const contactShadowTex = createContactShadowTexture(128);
  const causticsTex = createCausticsTexture(128);

  return {
    hinokiMap,
    hinokiNormal,
    hinokiRoughness,
    counterHinokiMap,
    counterHinokiNormal,
    counterHinokiRoughness,
    trayHinokiMap,
    trayHinokiNormal,
    walnutMap,
    walnutNormal,
    brassMap,
    brassNormal,
    brassRoughness,
    copperMap,
    ceramicMap,
    stonewareNormal,
    stonewareRoughness,
    plasterMap,
    plasterNormal,
    beansMap,
    beansNormal,
    sunGoboTex,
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

/** Band-limiting box blur before Sobel normal pass prevents high-frequency specular crawl! */
function boxBlurField(src: Float32Array, size: number, radius: number): Float32Array {
  const out = new Float32Array(size * size);
  const diam = radius * 2 + 1;
  const inv = 1 / (diam * diam);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sum = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        const yy = ((y + dy + size) % size) * size;
        for (let dx = -radius; dx <= radius; dx++) {
          sum += src[yy + ((x + dx + size) % size)];
        }
      }
      out[y * size + x] = sum * inv;
    }
  }
  return out;
}

function heightToColoredAlbedo(
  heights: Float32Array,
  size: number,
  darkRgb: [number, number, number],
  lightRgb: [number, number, number],
  repX: number,
  repY: number,
  aniso = 16,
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
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = aniso;
  tex.repeat.set(repX, repY);
  return tex;
}

function createSpeckledCeramicAlbedo(size: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#F1ECE3');
  grad.addColorStop(0.5, '#ECE6DB');
  grad.addColorStop(1, '#E5DDD0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = 'rgba(130, 114, 96, 0.035)';
  for (let y = 0; y < size; y += 10) {
    ctx.fillRect(0, y, size, 2);
  }
  for (let i = 0; i < 520; i++) {
    const sx = pseudoRand(i, 17) * size;
    const sy = pseudoRand(i, 91) * size;
    const r = 0.65 + pseudoRand(i, 43) * 1.4;
    ctx.fillStyle = `rgba(104, 88, 70, ${0.16 + pseudoRand(i, 5) * 0.22})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.repeat.set(2, 2);
  return tex;
}

function heightToNormalTexture(
  heights: Float32Array,
  size: number,
  strength: number,
  repX: number,
  repY: number,
  aniso = 16,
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
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = aniso;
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
  aniso = 16,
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
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = aniso;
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
  grad.addColorStop(0.0, 'rgba(42, 32, 22, 0.54)');
  grad.addColorStop(0.45, 'rgba(48, 36, 26, 0.28)');
  grad.addColorStop(0.78, 'rgba(54, 42, 30, 0.09)');
  grad.addColorStop(1.0, 'rgba(54, 42, 30, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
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
  grad.addColorStop(0.0, 'rgba(255, 240, 205, 0.22)');
  grad.addColorStop(0.48, 'rgba(255, 232, 184, 0.34)');
  grad.addColorStop(0.76, 'rgba(255, 242, 212, 0.14)');
  grad.addColorStop(1.0, 'rgba(255, 242, 212, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(255, 250, 235, 0.32)';
  ctx.lineWidth = 2.5;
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

/**
 * Generates crisp seamless roasted Arabica coffee beans diffuse + height-derived normal map
 * so the burr grinder glass hopper holds visible individual specialty beans instead of a smooth cone!
 */
function createRoastedCoffeeBeansTextures(size: number): {
  beansMap: THREE.CanvasTexture;
  beansNormal: THREE.CanvasTexture;
} {
  const cAlb = document.createElement('canvas');
  cAlb.width = size;
  cAlb.height = size;
  const gAlb = cAlb.getContext('2d')!;
  gAlb.fillStyle = '#1E0E06';
  gAlb.fillRect(0, 0, size, size);

  const cH = document.createElement('canvas');
  cH.width = size;
  cH.height = size;
  const gH = cH.getContext('2d')!;
  gH.fillStyle = '#080808';
  gH.fillRect(0, 0, size, size);

  const drawBean = (cx: number, cy: number, rx: number, ry: number, ang: number, shade: number) => {
    // Wrap across seamless edges so UV tiling has zero seams
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const px = cx + ox;
        const py = cy + oy;
        if (px < -rx * 2 || px > size + rx * 2 || py < -ry * 2 || py > size + ry * 2) continue;

        gAlb.save();
        gAlb.translate(px, py);
        gAlb.rotate(ang);
        const r = Math.round(46 + shade * 42);
        const gr = Math.round(24 + shade * 24);
        const b = Math.round(13 + shade * 13);
        const grad = gAlb.createRadialGradient(-rx * 0.25, -ry * 0.22, rx * 0.1, 0, 0, rx * 1.1);
        grad.addColorStop(0, `rgb(${r + 22}, ${gr + 15}, ${b + 9})`);
        grad.addColorStop(0.7, `rgb(${r}, ${gr}, ${b})`);
        grad.addColorStop(1, '#1A0B05');
        gAlb.fillStyle = grad;
        gAlb.beginPath();
        gAlb.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        gAlb.fill();
        // Characteristic Arabica S-curve center cleft crease
        gAlb.strokeStyle = 'rgba(18, 7, 3, 0.85)';
        gAlb.lineWidth = Math.max(1.2, ry * 0.14);
        gAlb.beginPath();
        gAlb.moveTo(-rx * 0.72, 0);
        gAlb.bezierCurveTo(-rx * 0.2, -ry * 0.24, rx * 0.2, ry * 0.24, rx * 0.72, 0);
        gAlb.stroke();
        gAlb.restore();

        gH.save();
        gH.translate(px, py);
        gH.rotate(ang);
        const hGrad = gH.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
        hGrad.addColorStop(0, '#F0F0F0');
        hGrad.addColorStop(0.75, '#929292');
        hGrad.addColorStop(1, '#121212');
        gH.fillStyle = hGrad;
        gH.beginPath();
        gH.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        gH.fill();
        gH.strokeStyle = '#202020';
        gH.lineWidth = Math.max(1.4, ry * 0.16);
        gH.beginPath();
        gH.moveTo(-rx * 0.70, 0);
        gH.bezierCurveTo(-rx * 0.2, -ry * 0.24, rx * 0.2, ry * 0.24, rx * 0.70, 0);
        gH.stroke();
        gH.restore();
      }
    }
  };

  for (let i = 0; i < 420; i++) {
    const cx = pseudoRand(i * 3.1, 11.7) * size;
    const cy = pseudoRand(i * 7.3, 29.1) * size;
    const rx = 11 + pseudoRand(i, 41.2) * 5.5;
    const ry = rx * (0.66 + pseudoRand(i, 67.8) * 0.12);
    const ang = pseudoRand(i, 89.4) * Math.PI * 2;
    const shade = pseudoRand(i, 103.5);
    drawBean(cx, cy, rx, ry, ang, shade);
  }

  const hPixels = gH.getImageData(0, 0, size, size).data;
  const hField = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    hField[i] = hPixels[i * 4] / 255;
  }
  const beansNormal = heightToNormalTexture(boxBlurField(hField, size, 1), size, 2.4, 3, 2);

  const beansMap = new THREE.CanvasTexture(cAlb);
  beansMap.colorSpace = THREE.SRGBColorSpace;
  beansMap.wrapS = THREE.RepeatWrapping;
  beansMap.wrapT = THREE.RepeatWrapping;
  beansMap.anisotropy = 8;
  beansMap.repeat.set(3, 2);

  return { beansMap, beansNormal };
}

/**
 * Generates a warm diagonal Venetian-blind sunlit gobo projection map for SpotLight.map,
 * casting soft architectural morning sun stripes across the plaster wall and hinoki bar!
 */
function createVenetianSunGoboTexture(size: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000000';
  g.fillRect(0, 0, size, size);

  // Soft elliptical window mask so gobo fades smoothly without hard square projector borders
  g.save();
  g.translate(size * 0.5, size * 0.5);
  g.rotate(-0.34);

  const slatCount = 11;
  const bandH = size / slatCount;
  for (let i = -slatCount; i <= slatCount; i++) {
    const y0 = i * bandH;
    const grad = g.createLinearGradient(0, y0, 0, y0 + bandH);
    grad.addColorStop(0.0, 'rgba(255, 240, 210, 0.04)');
    grad.addColorStop(0.18, 'rgba(255, 242, 214, 0.92)');
    grad.addColorStop(0.64, 'rgba(255, 240, 210, 0.92)');
    grad.addColorStop(0.84, 'rgba(255, 236, 200, 0.08)');
    grad.addColorStop(1.0, 'rgba(255, 236, 200, 0.04)');
    g.fillStyle = grad;
    g.fillRect(-size, y0, size * 2, bandH);
  }
  g.restore();

  // Radial falloff mask for soft natural sunlit pool edges
  g.globalCompositeOperation = 'destination-in';
  const rad = g.createRadialGradient(size * 0.5, size * 0.5, size * 0.12, size * 0.5, size * 0.5, size * 0.49);
  rad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  rad.addColorStop(0.72, 'rgba(255, 255, 255, 0.82)');
  rad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  g.fillStyle = rad;
  g.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
