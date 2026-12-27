import * as THREE from 'three';

/**
 * Overhauled v1.4.0 Exact-Cavity Unit-Radius Liquid Layering, Wet Meniscus Dome,
 * Tiger-Stripe Crema & Interactive Botanical Latte Art GLSL Shader.
 *
 * CRITICAL ZERO-CLIPPING MATH:
 * The mesh geometry uses normalized unit radius (r in 0..1) and unit height (y in 0..1).
 * The vertex shader computes exact vessel cavity radius r(yActual) at yActual = pos.y * uFill,
 * guaranteeing the liquid surface hugs tapered, tulip, coupe, and carafe walls with ZERO
 * bulging or clipping through the vessel wall at ANY fill level (0% -> 92%)!
 */
export function createLiquidShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: false,
    side: THREE.FrontSide,
    uniforms: {
      uTime: { value: 0 },
      uFill: { value: 0.001 },
      uSwirl: { value: 0.0 },
      uSwirlIntensity: { value: 0.78 },
      uPouring: { value: 0.0 },
      uSloshX: { value: 0.0 },
      uSloshZ: { value: 0.0 },
      uRadiusBottom: { value: 0.030 },
      uRadiusMid: { value: 0.034 },
      uRadiusTop: { value: 0.038 },
      uBaseColor: { value: new THREE.Color('#2B1409') },
      uMidColor: { value: new THREE.Color('#8B5024') },
      uFoamColor: { value: new THREE.Color('#FFF8EC') },
      uGarnishColor: { value: new THREE.Color('#3B1B0B') },
      uGarnishAmount: { value: 0.0 },
      uArtStyle: { value: 0.0 },
      uLatteArtProgress: { value: 0.0 },
      uWiggleAmount: { value: 0.0 },
      uWigglePhase: { value: 0.0 },
      uIsDark: { value: 0.0 },
      uGoldenFlow: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uFill;
      uniform float uPouring;
      uniform float uSloshX;
      uniform float uSloshZ;
      uniform float uRadiusBottom;
      uniform float uRadiusMid;
      uniform float uRadiusTop;

      varying vec3 vLocalPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      varying vec2 vTopUv;
      varying float vHeightNorm;
      varying float vIsTop;

      float evalCavityRadius(float yN) {
        float y = clamp(yN, 0.0, 1.0);
        if (y < 0.5) {
          return mix(uRadiusBottom, uRadiusMid, y * 2.0);
        }
        return mix(uRadiusMid, uRadiusTop, (y - 0.5) * 2.0);
      }

      void main() {
        // Input geometry has radial coords in [-1..1] (unit radius) and y in [0..1]
        vHeightNorm = clamp(position.y, 0.0, 1.0);
        vIsTop = smoothstep(0.96, 0.999, position.y);
        vTopUv = position.xz; // Exact [-1..1] radial disk coordinates for razor-sharp Latte Art!

        float fill = clamp(uFill, 0.015, 0.915);
        float yActual = position.y * fill;
        float rCavity = evalCavityRadius(yActual);

        vec3 pos = vec3(position.x * rCavity, yActual, position.z * rCavity);

        if (vIsTop > 0.01) {
          float rNorm = clamp(length(vTopUv), 0.0, 1.0);
          // Convex velvety microfoam pillow strictly contained within 6% rim headroom -> ZERO overflow/tumpah!
          float foamDome = (1.0 - rNorm * rNorm) * 0.024 * smoothstep(0.50, 0.90, fill);
          float ripple = sin(rNorm * 22.0 - uTime * 14.0) * (1.0 - rNorm * 0.6) * 0.008 * uPouring;
          float microWave = cos(vTopUv.x * 6.0 + uTime * 3.0) * sin(vTopUv.y * 6.0 - uTime * 2.4) * 0.0025;
          // Gentle physically bounded slosh that stays strictly below the glass rim
          float slosh = clamp((vTopUv.x * uSloshX + vTopUv.y * uSloshZ) * 0.028, -0.024, 0.024);
          pos.y = min(0.975, pos.y + (foamDome + ripple + microWave + slosh) * vIsTop);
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
      uniform float uWiggleAmount;
      uniform float uWigglePhase;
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

      // Interactive Botanical Rosetta Leaf Pattern (expands lushly with player finger wiggle!)
      float rosettaMask(vec2 p, float progress, float wiggleAmt, float wigglePh) {
        float r = length(p);
        if (r > 0.92) return 0.0;
        vec2 wp = p;
        wp.x += sin(p.y * 8.5 + wigglePh) * 0.068 * wiggleAmt;
        float stem = smoothstep(0.045, 0.015, abs(wp.x)) * smoothstep(-0.68, -0.55, wp.y) * smoothstep(0.56, 0.42, wp.y);
        float ax = abs(wp.x);
        float curveY = wp.y - ax * ax * (0.76 - wiggleAmt * 0.14);
        float leafWave = sin(curveY * (22.0 + wiggleAmt * 6.0)) * 0.5 + 0.5;
        float envelope = smoothstep(0.78 + wiggleAmt * 0.09, 0.15, r) * smoothstep(-0.62, -0.20, wp.y) * smoothstep(0.66, 0.22, wp.y);
        float leaves = smoothstep(0.40, 0.66, leafWave) * envelope * smoothstep(0.03, 0.10, ax);
        float tip = smoothstep(0.25, 0.11, length((wp - vec2(0.0, 0.36)) * vec2(1.15, 0.92)));
        float bloom = clamp(stem * 0.85 + leaves + tip, 0.0, 1.0);
        return bloom * smoothstep(0.0, 1.0, progress * 1.25 - r * 0.25);
      }

      float tulipMask(vec2 p, float progress, float wiggleAmt) {
        float total = 0.0;
        for (int i = 0; i < 3; i++) {
          float fi = float(i);
          vec2 c = vec2(0.0, -0.26 + fi * 0.27);
          vec2 d = (p - c) * vec2(0.96 - wiggleAmt * 0.10 + fi * 0.14, 1.38);
          d.y -= abs(d.x) * 0.44;
          float petal = smoothstep(0.36 - fi * 0.04, 0.22 - fi * 0.03, length(d));
          float stepVis = smoothstep(fi * 0.26, fi * 0.26 + 0.26, progress);
          total = max(total, petal * stepVis);
        }
        return clamp(total, 0.0, 1.0);
      }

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

        float angle = atan(vTopUv.y, vTopUv.x);

        // Organic vertical swirling ribbons visible cleanly through transparent borosilicate glass
        vec2 sideUv = vec2(angle * 1.5, vHeightNorm * 4.5);
        float swirlMotion = uTime * (0.28 + uPouring * 0.75);
        float warp = fbm(sideUv + vec2(swirlMotion * 0.35, -swirlMotion * 0.45));
        float ribbon = fbm(sideUv * 2.0 + vec2(warp * 2.6, -uSwirl * 1.8));

        float h = vHeightNorm;
        float strataWarp = (ribbon - 0.5) * 0.36 * uSwirlIntensity * (0.35 + 0.65 * uSwirl);
        float hWarped = clamp(h + strataWarp, 0.0, 1.0);

        float midMask = smoothstep(0.22, 0.56, hWarped + uSwirl * 0.18 - 0.10);
        vec3 sideCol = mix(uBaseColor, uMidColor, midMask);

        float plume = smoothstep(0.36, 0.74, ribbon) * uSwirl * uSwirlIntensity * smoothstep(0.05, 0.85, h);
        sideCol = mix(sideCol, uFoamColor, plume * 0.60);

        float capMask = smoothstep(0.78, 0.94, h + (warp - 0.5) * 0.06);
        sideCol = mix(sideCol, uFoamColor, capMask);

        // Top meniscus: deep velvety hazelnut-espresso crema + fine micro-bubbles + crisp ivory Botanical Latte Art
        vec2 p = vTopUv;
        float rNorm = clamp(length(p), 0.0, 1.0);
        float cremaBorder = smoothstep(0.56, 0.98, rNorm);
        vec3 deepCanvas = mix(uBaseColor * 0.38, uMidColor * 0.62, 0.42);
        float tigerStripe = fbm(p * 6.5 + vec2(warp * 1.4, -warp * 0.9));
        float microBubble = smoothstep(0.76, 0.95, hash21(floor(p * 38.0))) * 0.14;
        vec3 cremaCanvas = mix(deepCanvas, uMidColor * 0.78, tigerStripe * 0.38 + microBubble);
        cremaCanvas = mix(cremaCanvas, uBaseColor * 0.34, cremaBorder * 0.62);

        float artMask = 0.0;
        if (uArtStyle < 0.5) {
          artMask = rosettaMask(p, max(uLatteArtProgress, uSwirl * 0.65), uWiggleAmount, uWigglePhase);
        } else if (uArtStyle < 1.5) {
          artMask = tulipMask(p, max(uLatteArtProgress, uSwirl * 0.65), uWiggleAmount);
        } else if (uArtStyle < 2.5) {
          artMask = matchaVortexMask(p, max(uLatteArtProgress, uSwirl * 0.65), uTime);
        } else {
          artMask = smoothstep(0.22, 0.76, rNorm) * (1.0 - smoothstep(0.76, 0.96, rNorm)) * uLatteArtProgress * 0.82;
        }

        float impactRing = smoothstep(0.15, 0.03, abs(rNorm - fract(uTime * 1.9) * 0.62)) * uPouring * 0.44;
        vec3 foamInk = mix(uFoamColor, vec3(1.0, 0.988, 0.96), 0.62);
        vec3 topCol = mix(cremaCanvas, foamInk, clamp(smoothstep(0.10, 0.46, artMask) * 0.98 + impactRing, 0.0, 1.0));

        // Wet glossy capillary meniscus ring right where top surface meets vessel wall
        float wetRimGlint = smoothstep(0.86, 0.99, rNorm) * 0.18;
        topCol += vec3(1.0, 0.96, 0.88) * wetRimGlint;

        if (uGarnishAmount > 0.01 && vIsTop > 0.1) {
          float speck = hash21(floor(vTopUv * 46.0));
          float cluster = fbm(vTopUv * 7.2);
          float dustMask = smoothstep(0.42 - uGarnishAmount * 0.38, 0.80, speck * 0.6 + cluster * 0.68)
            * (1.0 - smoothstep(0.56, 0.94, rNorm)) * uGarnishAmount;
          topCol = mix(topCol, uGarnishColor, dustMask * 0.95);
        }

        vec3 albedo = mix(sideCol, topCol, vIsTop);
        albedo += vec3(0.12, 0.08, 0.02) * uGoldenFlow * (0.4 + 0.6 * vIsTop);

        float ndotl = max(0.0, dot(N, L));
        vec3 H = normalize(L + V);
        float spec = pow(max(0.0, dot(N, H)), mix(56.0, 108.0, 1.0 - vIsTop)) * mix(0.36, 0.20, vIsTop);
        float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.0);

        vec3 lightTint = mix(vec3(1.02, 0.95, 0.84), vec3(1.08, 0.80, 0.50), uIsDark);
        vec3 ambient = albedo * mix(vec3(0.36, 0.32, 0.28), vec3(0.22, 0.17, 0.14), uIsDark);
        vec3 diffuse = albedo * ndotl * lightTint * 0.78;
        vec3 sss = uMidColor * fresnel * 0.28;
        vec3 specCol = lightTint * spec;

        gl_FragColor = vec4(ambient + diffuse + sss + specCol, 1.0);
      }
    `,
  });
}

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
        float pulse = 1.0 + sin(uv.y * 18.0 + uTime * 22.0) * 0.07;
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
        // Silky longitudinal liquid stream with organic golden crema ribbons (NO candy-cane horizontal rings!)
        float ribbon = sin(vUv.x * 12.566 + sin(vUv.y * 5.0 + uTime * 11.0) * 1.4) * 0.5 + 0.5;
        float surge = sin(vUv.y * 4.2 + uTime * 13.5) * 0.25 + 0.5;
        vec3 col = mix(uPrimaryColor, uStripeColor, smoothstep(0.25, 0.88, ribbon * 0.65 + surge * 0.35) * 0.72);
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewDir);
        vec3 L = normalize(vec3(0.6, 0.8, 0.7));
        float spec = pow(max(0.0, dot(N, normalize(L + V))), 72.0) * 0.38;
        float rim = pow(1.0 - max(0.0, dot(N, V)), 2.8) * 0.16;
        gl_FragColor = vec4(col * (0.68 + max(0.0, dot(N, L)) * 0.44) + vec3(1.0, 0.94, 0.82) * (spec + rim), 1.0);
      }
    `,
  });
}
