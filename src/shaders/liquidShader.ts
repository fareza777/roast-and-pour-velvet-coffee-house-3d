import * as THREE from 'three';

/**
 * Overhauled v1.2.0 High-Contrast Dynamic Liquid Layering & Botanical Latte Art GLSL Shader
 * - Deep appetizing roasted espresso / emerald matcha / golden honey contrast (zero washed-out pastels).
 * - Crisp high-contrast Botanical Rosetta Leaf, Layered Tulip, Jade Matcha Vortex & Golden Qahwa Halo.
 * - Concentric live pour impact ripples & realistic glossy crema specular highlights.
 */
export function createLiquidShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uFill: { value: 0.001 },
      uSwirl: { value: 0.0 },
      uSwirlIntensity: { value: 0.78 },
      uPouring: { value: 0.0 },
      uSloshX: { value: 0.0 },
      uSloshZ: { value: 0.0 },
      uBaseColor: { value: new THREE.Color('#2B1409') },
      uMidColor: { value: new THREE.Color('#8B5024') },
      uFoamColor: { value: new THREE.Color('#FFF8EC') },
      uGarnishColor: { value: new THREE.Color('#3B1B0B') },
      uGarnishAmount: { value: 0.0 },
      uTopRadius: { value: 0.052 },
      uArtStyle: { value: 0.0 },
      uLatteArtProgress: { value: 0.0 },
      uIsDark: { value: 0.0 },
      uGoldenFlow: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uFill;
      uniform float uPouring;
      uniform float uSloshX;
      uniform float uSloshZ;
      uniform float uTopRadius;

      varying vec3 vLocalPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      varying vec2 vTopUv;
      varying float vHeightNorm;
      varying float vIsTop;

      void main() {
        vec3 pos = position;
        vHeightNorm = clamp(pos.y, 0.0, 1.0);
        vIsTop = smoothstep(0.95, 0.999, pos.y);
        // Exact vessel-normalized disk coordinates in [-1, +1] for ALL 52 vessels!
        vTopUv = pos.xz / max(0.015, uTopRadius);

        float fill = max(0.015, uFill);
        pos.y *= fill;

        if (vIsTop > 0.01) {
          float radial = length(pos.xz);
          float ripple = sin(radial * 95.0 - uTime * 13.0) * 0.0022 * uPouring;
          float microWave = cos(pos.x * 48.0 + uTime * 3.0) * sin(pos.z * 48.0 - uTime * 2.4) * 0.0006;
          float slosh = (pos.x * uSloshX + pos.z * uSloshZ) * 0.22;
          pos.y += (ripple + microWave + slosh) * vIsTop;
        }

        vLocalPos = pos;
        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);

        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uFill;
      uniform float uSwirl;
      uniform float uSwirlIntensity;
      uniform float uPouring;
      uniform vec3 uBaseColor;
      uniform vec3 uMidColor;
      uniform vec3 uFoamColor;
      uniform vec3 uGarnishColor;
      uniform float uGarnishAmount;
      uniform float uArtStyle;
      uniform float uLatteArtProgress;
      uniform float uIsDark;
      uniform float uGoldenFlow;

      varying vec3 vLocalPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      varying vec2 vTopUv;
      varying float vHeightNorm;
      varying float vIsTop;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2D(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float amp = 0.52;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += amp * noise2D(p);
          p = rot * p * 2.05;
          amp *= 0.5;
        }
        return v;
      }

      // Razor-Sharp High-Contrast Botanical Rosetta Leaf Pattern (100% halal botanical motif)
      float rosettaMask(vec2 p, float progress) {
        float r = length(p);
        if (r > 0.90) return 0.0;
        float stem = smoothstep(0.045, 0.015, abs(p.x)) * smoothstep(-0.68, -0.55, p.y) * smoothstep(0.56, 0.42, p.y);
        float ax = abs(p.x);
        float curveY = p.y - ax * ax * 0.78;
        float leafWave = sin(curveY * 22.0) * 0.5 + 0.5;
        float envelope = smoothstep(0.78, 0.16, r) * smoothstep(-0.62, -0.22, p.y) * smoothstep(0.64, 0.22, p.y);
        float leaves = smoothstep(0.42, 0.68, leafWave) * envelope * smoothstep(0.03, 0.11, ax);
        float tip = smoothstep(0.24, 0.11, length((p - vec2(0.0, 0.36)) * vec2(1.18, 0.92)));
        float bloom = clamp(stem * 0.85 + leaves + tip, 0.0, 1.0);
        return bloom * smoothstep(0.0, 1.0, progress * 1.25 - r * 0.25);
      }

      // Razor-Sharp 3-Tier Layered Tulip Petals
      float tulipMask(vec2 p, float progress) {
        float total = 0.0;
        for (int i = 0; i < 3; i++) {
          float fi = float(i);
          vec2 c = vec2(0.0, -0.26 + fi * 0.27);
          vec2 d = (p - c) * vec2(1.0 + fi * 0.14, 1.38);
          d.y -= abs(d.x) * 0.42;
          float petal = smoothstep(0.35 - fi * 0.04, 0.22 - fi * 0.03, length(d));
          float stepVis = smoothstep(fi * 0.26, fi * 0.26 + 0.26, progress);
          total = max(total, petal * stepVis);
        }
        return clamp(total, 0.0, 1.0);
      }

      // Ceremonial Matcha Whisked Microfoam Vortex
      float matchaVortexMask(vec2 p, float progress, float t) {
        float r = length(p);
        float a = atan(p.y, p.x);
        float spiral = sin(a * 3.0 + r * 12.0 - t * 1.1) * 0.5 + 0.5;
        float foamBubble = fbm(p * 8.0 + vec2(t * 0.15, -t * 0.1));
        return smoothstep(0.86, 0.10, r) * smoothstep(0.28, 0.72, spiral * 0.65 + foamBubble * 0.55) * progress;
      }

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(vViewDir);
        vec3 L = normalize(mix(vec3(0.55, 0.85, 0.55), vec3(0.25, 0.92, 0.35), uIsDark));

        float angle = atan(vLocalPos.z, vLocalPos.x);

        // Rich saturated side-wall strata & cascading milk/matcha marbling ribbons
        vec2 sideUv = vec2(angle * 1.5, vHeightNorm * 4.5);
        float swirlMotion = uTime * (0.28 + uPouring * 0.75);
        float warp = fbm(sideUv + vec2(swirlMotion * 0.35, -swirlMotion * 0.45));
        float ribbon = fbm(sideUv * 2.0 + vec2(warp * 2.6, -uSwirl * 1.8));

        float h = vHeightNorm;
        float strataWarp = (ribbon - 0.5) * 0.36 * uSwirlIntensity * (0.35 + 0.65 * uSwirl);
        float hWarped = clamp(h + strataWarp, 0.0, 1.0);

        float midMask = smoothstep(0.24, 0.58, hWarped + uSwirl * 0.18 - 0.10);
        vec3 sideCol = mix(uBaseColor, uMidColor, midMask);

        float plume = smoothstep(0.38, 0.76, ribbon) * uSwirl * uSwirlIntensity * smoothstep(0.05, 0.85, h);
        sideCol = mix(sideCol, uFoamColor, plume * 0.58);

        float capMask = smoothstep(0.78, 0.94, h + (warp - 0.5) * 0.06);
        sideCol = mix(sideCol, uFoamColor, capMask);

        // High-contrast top crema canvas so white rosetta/tulip art pops razor-sharp!
        vec2 p = vTopUv;
        float rNorm = clamp(length(p), 0.0, 1.0);
        float cremaBorder = smoothstep(0.55, 0.98, rNorm);
        // Deep rich roasted caramel-espresso crema canvas behind crisp silk-white foam art
        vec3 deepCanvas = mix(uBaseColor * 0.62, uMidColor * 0.72, 0.42);
        float mottle = fbm(p * 4.8 + warp * 0.7);
        vec3 cremaCanvas = mix(deepCanvas, uMidColor * 0.85, mottle * 0.28);
        cremaCanvas = mix(cremaCanvas, uBaseColor * 0.55, cremaBorder * 0.55);

        float artMask = 0.0;
        if (uArtStyle < 0.5) {
          artMask = rosettaMask(p, uLatteArtProgress);
        } else if (uArtStyle < 1.5) {
          artMask = tulipMask(p, uLatteArtProgress);
        } else if (uArtStyle < 2.5) {
          artMask = matchaVortexMask(p, uLatteArtProgress, uTime);
        } else {
          artMask = smoothstep(0.22, 0.76, rNorm) * (1.0 - smoothstep(0.76, 0.96, rNorm)) * uLatteArtProgress * 0.82;
        }
        // Crisp bright milk-foam pigment over deep roasted crema canvas + pour ripple ring
        float impactRing = smoothstep(0.16, 0.04, abs(rNorm - fract(uTime * 1.8) * 0.65)) * uPouring * 0.45;
        vec3 foamInk = mix(uFoamColor, vec3(1.0, 0.985, 0.95), 0.45);
        vec3 topCol = mix(cremaCanvas, foamInk, clamp(smoothstep(0.18, 0.62, artMask) * 0.96 + impactRing, 0.0, 1.0));

        // Vivid cocoa / emerald pistachio / crimson saffron garnish dusting on top
        if (uGarnishAmount > 0.01 && vIsTop > 0.1) {
          float speck = hash21(floor(vLocalPos.xz * 420.0));
          float cluster = fbm(vLocalPos.xz * 62.0);
          float dustMask = smoothstep(0.42 - uGarnishAmount * 0.38, 0.80, speck * 0.6 + cluster * 0.68)
            * (1.0 - smoothstep(0.58, 0.98, rNorm)) * uGarnishAmount;
          topCol = mix(topCol, uGarnishColor, dustMask * 0.95);
        }

        vec3 albedo = mix(sideCol, topCol, vIsTop);
        albedo += vec3(0.12, 0.08, 0.02) * uGoldenFlow * (0.4 + 0.6 * vIsTop);

        // Grounded directional lighting with satin top sheen (never washes out latte art!)
        float ndotl = max(0.0, dot(N, L));
        vec3 H = normalize(L + V);
        float spec = pow(max(0.0, dot(N, H)), mix(52.0, 96.0, 1.0 - vIsTop)) * mix(0.32, 0.16, vIsTop);
        float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.2);

        vec3 lightTint = mix(vec3(1.02, 0.95, 0.84), vec3(1.08, 0.80, 0.50), uIsDark);
        vec3 ambient = albedo * mix(vec3(0.36, 0.32, 0.28), vec3(0.22, 0.17, 0.14), uIsDark);
        vec3 diffuse = albedo * ndotl * lightTint * 0.78;
        vec3 sss = uMidColor * fresnel * 0.22;
        vec3 specCol = lightTint * spec;

        gl_FragColor = vec4(ambient + diffuse + sss + specCol, 1.0);
      }
    `,
  });
}

/**
 * Animated Tiger-Striped Espresso / Silky Milk / Golden Qahwa Stream Shader!
 * Renders realistic glossy flowing liquid ribbons with animated vertical flow lines
 * and specular rim highlights instead of flat static cylinders.
 */
export function createAnimatedStreamMaterial(
  primaryHex: string,
  stripeHex: string,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: false,
    uniforms: {
      uTime: { value: 0 },
      uPrimaryColor: { value: new THREE.Color(primaryHex) },
      uStripeColor: { value: new THREE.Color(stripeHex) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vec3 pos = position;
        // Subtle fluid taper & organic pulse along stream descent
        float pulse = 1.0 + sin(uv.y * 18.0 + uTime * 22.0) * 0.08;
        pos.x *= pulse;
        pos.z *= pulse;
        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uPrimaryColor;
      uniform vec3 uStripeColor;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        // Fast downward flowing tiger stripes / silky ribbons
        float flow = sin((vUv.y * 16.0 + uTime * 16.0) + sin(vUv.x * 12.56) * 0.8) * 0.5 + 0.5;
        vec3 col = mix(uPrimaryColor, uStripeColor, smoothstep(0.32, 0.78, flow));
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewDir);
        vec3 L = normalize(vec3(0.6, 0.8, 0.7));
        float spec = pow(max(0.0, dot(N, normalize(L + V))), 64.0) * 0.65;
        float rim = pow(1.0 - max(0.0, dot(N, V)), 2.4) * 0.28;
        gl_FragColor = vec4(col * (0.72 + max(0.0, dot(N, L)) * 0.45) + vec3(1.0, 0.95, 0.85) * (spec + rim), 1.0);
      }
    `,
  });
}
