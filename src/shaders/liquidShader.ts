import * as THREE from 'three';

/**
 * Dynamic Liquid Layering, Milk-Swirl & Real-Time Botanical Latte Art GLSL Shader (v1.1.0)
 * - Multi-strata beverage rendering (syrup/tea base -> tiger-striped espresso -> milk/matcha swirl -> microfoam).
 * - Real-time blooming botanical latte art on the top meniscus as pouring progresses:
 *     artStyle 0 = Botanical Rosetta Leaf (espresso milk coffees)
 *     artStyle 1 = Layered Tulip Petals (flat white / oat latte / signatures)
 *     artStyle 2 = Ceremonial Jade Matcha Vortex (matcha & tea)
 *     artStyle 3 = Golden Qahwa & Pour-Over Crema Halo (Arabic qahwa / pour-over)
 * - Strictly 100% halal botanical/geometric art (zero faces, zero animals).
 * - Live meniscus ripple while pouring + inertial slosh tilt when sliding wooden tray.
 * - Sparkling cocoa/cardamom/pistachio/saffron garnish dusting across top crema.
 */
export function createLiquidShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uFill: { value: 0.001 },
      uSwirl: { value: 0.0 },
      uSwirlIntensity: { value: 0.75 },
      uPouring: { value: 0.0 },
      uSloshX: { value: 0.0 },
      uSloshZ: { value: 0.0 },
      uBaseColor: { value: new THREE.Color('#2B1409') },
      uMidColor: { value: new THREE.Color('#8B5024') },
      uFoamColor: { value: new THREE.Color('#FBF4E8') },
      uGarnishColor: { value: new THREE.Color('#4B2814') },
      uGarnishAmount: { value: 0.0 },
      uArtStyle: { value: 0.0 }, // 0=Rosetta, 1=Tulip, 2=Matcha Vortex, 3=Golden Halo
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
        // Normalized top disk UV in [-1, 1] using local xz scaled to typical vessel radius
        vTopUv = pos.xz * 22.0;

        float fill = max(0.015, uFill);
        pos.y *= fill;

        if (vIsTop > 0.01) {
          float radial = length(pos.xz);
          float ripple = sin(radial * 88.0 - uTime * 11.5) * 0.0020 * uPouring;
          float microWave = cos(pos.x * 46.0 + uTime * 3.1) * sin(pos.z * 46.0 - uTime * 2.5) * 0.0007;
          float slosh = (pos.x * uSloshX + pos.z * uSloshZ) * 0.18;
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

      // Procedural Botanical Rosetta Leaf Pattern (100% halal floral/leaf geometry)
      float rosettaMask(vec2 p, float progress) {
        float r = length(p);
        if (r > 0.92) return 0.0;
        // Center stem running gently along y
        float stem = smoothstep(0.055, 0.015, abs(p.x)) * smoothstep(-0.65, -0.55, p.y) * smoothstep(0.58, 0.45, p.y);
        // Paired symmetrical fern/rosetta leaves fanning outward
        float ax = abs(p.x);
        float curveY = p.y - ax * ax * 0.72;
        float leafWave = sin(curveY * 19.0) * 0.5 + 0.5;
        float envelope = smoothstep(0.76, 0.20, r) * smoothstep(-0.62, -0.25, p.y) * smoothstep(0.68, 0.25, p.y);
        float leaves = smoothstep(0.32, 0.78, leafWave) * envelope * smoothstep(0.03, 0.14, ax);
        // Crown blossom leaf at top
        float tip = smoothstep(0.24, 0.04, length((p - vec2(0.0, 0.36)) * vec2(1.15, 0.95)));
        float bloom = clamp(stem * 0.7 + leaves * 0.95 + tip * 0.9, 0.0, 1.0);
        return bloom * smoothstep(0.0, 1.0, progress * 1.15 - r * 0.28);
      }

      // Procedural Layered Tulip Petals Pattern
      float tulipMask(vec2 p, float progress) {
        float total = 0.0;
        for (int i = 0; i < 3; i++) {
          float fi = float(i);
          vec2 c = vec2(0.0, -0.24 + fi * 0.26);
          vec2 d = (p - c) * vec2(1.0 + fi * 0.14, 1.35);
          d.y -= abs(d.x) * 0.38;
          float petal = smoothstep(0.34 - fi * 0.04, 0.12, length(d));
          float stepVis = smoothstep(fi * 0.28, fi * 0.28 + 0.32, progress);
          total = max(total, petal * stepVis);
        }
        return clamp(total, 0.0, 1.0);
      }

      // Ceremonial Matcha Whisked Microfoam Spiral Vortex
      float matchaVortexMask(vec2 p, float progress, float t) {
        float r = length(p);
        float a = atan(p.y, p.x);
        float spiral = sin(a * 3.0 + r * 11.0 - t * 0.8) * 0.5 + 0.5;
        float foamBubble = fbm(p * 7.5 + vec2(t * 0.15, -t * 0.1));
        return smoothstep(0.86, 0.12, r) * (0.45 + 0.55 * spiral * foamBubble) * progress;
      }

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(vViewDir);
        vec3 L = normalize(mix(vec3(0.55, 0.82, 0.65), vec3(0.25, 0.90, 0.35), uIsDark));

        float angle = atan(vLocalPos.z, vLocalPos.x);
        float radial = length(vTopUv);

        // Side-wall organic strata & cascading ribbons
        vec2 sideUv = vec2(angle * 1.45, vHeightNorm * 4.2);
        float swirlMotion = uTime * (0.28 + uPouring * 0.68);
        float warp = fbm(sideUv + vec2(swirlMotion * 0.35, -swirlMotion * 0.45));
        float ribbon = fbm(sideUv * 1.85 + vec2(warp * 2.5, -uSwirl * 1.65));

        float h = vHeightNorm;
        float strataWarp = (ribbon - 0.5) * 0.34 * uSwirlIntensity * (0.35 + 0.65 * uSwirl);
        float hWarped = clamp(h + strataWarp, 0.0, 1.0);

        float midMask = smoothstep(0.24, 0.58, hWarped + uSwirl * 0.18 - 0.10);
        vec3 sideCol = mix(uBaseColor, uMidColor, midMask);

        float plume = smoothstep(0.40, 0.78, ribbon) * uSwirl * uSwirlIntensity * smoothstep(0.05, 0.85, h);
        sideCol = mix(sideCol, uFoamColor, plume * 0.54);

        float capMask = smoothstep(0.76, 0.93, h + (warp - 0.5) * 0.07);
        sideCol = mix(sideCol, uFoamColor, capMask);

        // Top meniscus: velvety crema canvas + real-time Botanical Latte Art bloom!
        vec2 p = vTopUv * 1.05;
        float rNorm = clamp(length(p), 0.0, 1.0);
        float cremaBorder = smoothstep(0.58, 0.98, rNorm);
        vec3 cremaCanvas = mix(uMidColor, uBaseColor, 0.32 + cremaBorder * 0.38);
        // Subtle organic tiger mottling on crema canvas
        float mottle = fbm(p * 4.2 + warp * 0.6);
        cremaCanvas = mix(cremaCanvas, uFoamColor, mottle * 0.22);

        float artMask = 0.0;
        if (uArtStyle < 0.5) {
          artMask = rosettaMask(p, uLatteArtProgress);
        } else if (uArtStyle < 1.5) {
          artMask = tulipMask(p, uLatteArtProgress);
        } else if (uArtStyle < 2.5) {
          artMask = matchaVortexMask(p, uLatteArtProgress, uTime);
        } else {
          // Golden Qahwa / Pour-Over delicate concentric crema halo
          artMask = smoothstep(0.25, 0.78, rNorm) * (1.0 - smoothstep(0.78, 0.96, rNorm)) * uLatteArtProgress * 0.75;
        }
        vec3 topCol = mix(cremaCanvas, uFoamColor, clamp(artMask * 0.94 + (1.0 - uLatteArtProgress) * 0.25, 0.0, 1.0));

        // Sparkling cocoa / cardamom / pistachio / saffron garnish dusting on top
        if (uGarnishAmount > 0.01 && vIsTop > 0.1) {
          float speck = hash21(floor(vLocalPos.xz * 440.0));
          float cluster = fbm(vLocalPos.xz * 68.0);
          float dustMask = smoothstep(0.54 - uGarnishAmount * 0.48, 0.85, speck * 0.6 + cluster * 0.65)
            * (1.0 - smoothstep(0.55, 0.98, rNorm)) * uGarnishAmount;
          topCol = mix(topCol, uGarnishColor, dustMask * 0.90);
        }

        vec3 albedo = mix(sideCol, topCol, vIsTop);
        albedo += vec3(0.18, 0.12, 0.035) * uGoldenFlow * (0.45 + 0.55 * vIsTop);

        float ndotl = max(0.0, dot(N, L));
        vec3 H = normalize(L + V);
        float spec = pow(max(0.0, dot(N, H)), mix(42.0, 108.0, 1.0 - vIsTop)) * mix(0.28, 0.48, vIsTop);
        float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.0);

        vec3 lightTint = mix(vec3(1.04, 0.98, 0.91), vec3(1.06, 0.82, 0.55), uIsDark);
        vec3 ambient = albedo * mix(vec3(0.52, 0.49, 0.45), vec3(0.28, 0.22, 0.18), uIsDark);
        vec3 diffuse = albedo * ndotl * lightTint * 0.72;
        vec3 sss = uMidColor * fresnel * 0.24;
        vec3 specCol = lightTint * spec;

        gl_FragColor = vec4(ambient + diffuse + sss + specCol, 1.0);
      }
    `,
  });
}
