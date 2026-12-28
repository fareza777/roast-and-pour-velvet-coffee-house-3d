import * as THREE from 'three';

/**
 * AAA v2.0.0 Exact-Cavity Unit-Radius Liquid, Submerged Crystal Ice Refraction,
 * Craft-Fault Feedback & Interactive 3-Pattern Halal Botanical Latte Art GLSL Shader.
 *
 * ZERO-CLIPPING MATH:
 * Mesh geometry uses normalized unit radius (r in 0..1) and unit height (y in 0..1).
 * Vertex shader evaluates exact cavity radius r(yActual) at yActual = pos.y * uFill,
 * keeping liquid cleanly hugged inside every tapered, coupe, tulip & carafe wall.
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
      uArtStyle: { value: 0.0 }, // 0=Rosetta, 1=Tulip, 2=MatchaVortex, 3=GoldenQahwa, 4=SwirlLeaf
      uLatteArtProgress: { value: 0.0 },
      uWiggleAmount: { value: 0.0 },
      uWigglePhase: { value: 0.0 },
      uIceSubmerged: { value: 0.0 }, // 0..1 shows frosted submerged ice crystal refraction through glass sides!
      uQualityFault: { value: 0.0 }, // 0=clean silk, >0=over-extracted dark / scalded coarse foam bubbles!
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
        // Smooth quadratic Lagrange curve passing exactly through (0, rBot), (0.5, rMid), (1, rTop):
        // hugs flared coupe bowls, Turkish hourglass waists, and rounded carafes seamlessly!
        float b0 = (1.0 - y) * (1.0 - 2.0 * y);
        float b1 = 4.0 * y * (1.0 - y);
        float b2 = y * (2.0 * y - 1.0);
        return max(0.008, b0 * uRadiusBottom + b1 * uRadiusMid + b2 * uRadiusTop);
      }

      void main() {
        vHeightNorm = clamp(position.y, 0.0, 1.0);
        vIsTop = smoothstep(0.96, 0.999, position.y);
        vTopUv = position.xz;

        float fill = clamp(uFill, 0.015, 0.915);
        float yActual = position.y * fill;
        float rCavity = evalCavityRadius(yActual);

        vec3 pos = vec3(position.x * rCavity, yActual, position.z * rCavity);

        if (vIsTop > 0.01) {
          float rNorm = clamp(length(vTopUv), 0.0, 1.0);
          float foamDome = (1.0 - rNorm * rNorm) * 0.024 * smoothstep(0.50, 0.90, fill);
          float ripple = sin(rNorm * 20.0 - uTime * 13.0) * (1.0 - rNorm * 0.6) * 0.007 * uPouring;
          float microWave = cos(vTopUv.x * 5.5 + uTime * 2.6) * sin(vTopUv.y * 5.5 - uTime * 2.1) * 0.0022;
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
      uniform float uIceSubmerged;
      uniform float uQualityFault;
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

      // Pattern 0: Botanical Rosetta Leaf (100% Halal Botanical Art)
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

      // Pattern 1: Crisp Stacked 3-Petal Botanical Tulip (sharp crema separation between petals!)
      float tulipMask(vec2 p, float progress, float wiggleAmt) {
        float total = 0.0;
        for (int i = 0; i < 3; i++) {
          float fi = float(i);
          vec2 c = vec2(0.0, -0.34 + fi * 0.30);
          vec2 d = (p - c) * vec2(0.95 - wiggleAmt * 0.08 + fi * 0.16, 1.55);
          d.y -= abs(d.x) * 0.52;
          float petal = smoothstep(0.32 - fi * 0.04, 0.22 - fi * 0.03, length(d));
          float gapCut = smoothstep(0.03, 0.09, p.y - (c.y - 0.15));
          float stepVis = smoothstep(fi * 0.24, fi * 0.24 + 0.22, progress);
          total = max(total, petal * gapCut * stepVis);
        }
        float stem = smoothstep(0.035, 0.012, abs(p.x)) * smoothstep(-0.52, -0.42, p.y) * smoothstep(0.32, 0.12, p.y) * progress;
        return clamp(max(total, stem * 0.8), 0.0, 1.0);
      }

      // Pattern 2: Ceremonial Uji Jade Matcha Microfoam Vortex
      float matchaVortexMask(vec2 p, float progress, float t) {
        float r = length(p);
        float a = atan(p.y, p.x);
        float spiral = sin(a * 3.0 + r * 12.0 - t * 1.1) * 0.5 + 0.5;
        float foamBubble = fbm(p * 8.0 + vec2(t * 0.15, -t * 0.1));
        return smoothstep(0.86, 0.10, r) * smoothstep(0.28, 0.72, spiral * 0.65 + foamBubble * 0.55) * progress;
      }

      // Pattern 4: Symmetric Swirl Fern Leaf (100% Halal Geometric Floral)
      float swirlLeafMask(vec2 p, float progress, float wiggleAmt) {
        float r = length(p);
        float a = atan(p.y, p.x);
        float petals = cos(a * 4.0 + r * (4.5 + wiggleAmt * 2.5)) * 0.5 + 0.5;
        float ring = smoothstep(0.80, 0.12, r) * smoothstep(0.06, 0.20, r);
        float center = smoothstep(0.18, 0.06, r);
        float m = clamp(smoothstep(0.42, 0.72, petals) * ring + center * 0.85, 0.0, 1.0);
        return m * smoothstep(0.0, 1.0, progress * 1.25 - r * 0.22);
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

        float midMask = smoothstep(0.20, 0.56, hWarped + uSwirl * 0.18 - 0.10);
        vec3 sideCol = mix(uBaseColor, uMidColor, midMask);

        float plume = smoothstep(0.34, 0.72, ribbon) * uSwirl * uSwirlIntensity * smoothstep(0.05, 0.85, h);
        sideCol = mix(sideCol, uFoamColor, plume * 0.58);

        // Organic diagonal frosted crystal ice shimmer inside upper iced liquid (ZERO square block grid!)
        if (uIceSubmerged > 0.05) {
          vec2 rotIce = mat2(0.76, -0.65, 0.65, 0.76) * vec2(angle * 1.4, h * 3.8);
          float crystal = fbm(rotIce * 2.2);
          float glint = smoothstep(0.62, 0.86, crystal) * smoothstep(0.42, 0.90, h) * uIceSubmerged;
          sideCol = mix(sideCol, mix(sideCol, vec3(0.92, 0.97, 1.0), 0.36), glint * 0.68);
        }

        float capMask = smoothstep(0.80, 0.95, h + (warp - 0.5) * 0.05);
        sideCol = mix(sideCol, uFoamColor, capMask * (uArtStyle > 2.5 && uArtStyle < 3.5 ? 0.28 : 0.92));

        // Top meniscus: deep velvety hazelnut-espresso crema + smooth band-limited foam pores (ZERO pixel sparkle!)
        vec2 p = vTopUv;
        float rNorm = clamp(length(p), 0.0, 1.0);
        float cremaBorder = smoothstep(0.56, 0.98, rNorm);
        vec3 deepCanvas = mix(uBaseColor * 0.38, uMidColor * 0.62, 0.42);
        float tigerStripe = fbm(p * 6.5 + vec2(warp * 1.4, -warp * 0.9));
        float microBubble = smoothstep(0.64, 0.86, noise2D(p * 26.0)) * 0.12;
        vec3 cremaCanvas = mix(deepCanvas, uMidColor * 0.78, tigerStripe * 0.38 + microBubble);
        cremaCanvas = mix(cremaCanvas, uBaseColor * 0.34, cremaBorder * 0.62);

        // Craft Fault feedback (over-extracted dark thin or scalded coarse soap-bubbles!)
        if (uQualityFault > 0.05) {
          float coarseBubble = smoothstep(0.62, 0.90, noise2D(p * 18.0 + vec2(uTime * 0.2)));
          cremaCanvas = mix(cremaCanvas, cremaCanvas * 0.62 + vec3(0.10, 0.06, 0.03), uQualityFault * 0.55);
          cremaCanvas += vec3(0.24, 0.20, 0.16) * coarseBubble * uQualityFault * 0.45;
        }

        float prog = max(uLatteArtProgress, uSwirl * 0.62);
        vec3 topCol = cremaCanvas;

        // Lively double concentric pour-impact ripples + creamy splash crown on ALL drink styles during pouring!
        float rip1 = smoothstep(0.14, 0.025, abs(rNorm - fract(uTime * 2.1) * 0.82));
        float rip2 = smoothstep(0.12, 0.025, abs(rNorm - fract(uTime * 2.1 + 0.5) * 0.82)) * 0.65;
        float pourSplashCore = smoothstep(0.24, 0.03, rNorm) * (0.45 + 0.25 * sin(uTime * 16.0));
        float impactWaves = clamp((rip1 + rip2) * 0.55 + pourSplashCore * 0.52, 0.0, 1.0) * uPouring;

        if (uArtStyle > 2.5 && uArtStyle < 3.5) {
          // Authentic Arabic Qahwa / Cold Brew: warm golden-amber cardamom oil halo + golden concentric pour ripples!
          float goldenHalo = smoothstep(0.18, 0.76, rNorm) * (1.0 - smoothstep(0.76, 0.97, rNorm)) * prog;
          float spiceSwirl = fbm(p * 7.5 + vec2(uTime * 0.12, -uTime * 0.08));
          vec3 qahwaGlow = mix(uMidColor * 1.12, uFoamColor * 0.98, 0.45 + spiceSwirl * 0.35);
          topCol = mix(cremaCanvas * 1.08, qahwaGlow, clamp(goldenHalo * 0.78 + impactWaves * 0.72, 0.0, 0.92));
        } else {
          float artMask = 0.0;
          if (uArtStyle < 0.5) {
            artMask = rosettaMask(p, prog, uWiggleAmount, uWigglePhase);
          } else if (uArtStyle < 1.5) {
            artMask = tulipMask(p, prog, uWiggleAmount);
          } else if (uArtStyle < 2.5) {
            artMask = matchaVortexMask(p, prog, uTime);
          } else {
            artMask = swirlLeafMask(p, prog, uWiggleAmount);
          }
          vec3 foamInk = mix(uFoamColor, vec3(1.0, 0.988, 0.96), 0.65);
          // Screen-space derivative anti-aliasing (fwidth) for butter-smooth razor-crisp Latte Art edges!
          float aa = clamp(fwidth(artMask) * 1.45, 0.022, 0.16);
          float artBlend = smoothstep(0.28 - aa, 0.28 + aa, artMask);
          topCol = mix(cremaCanvas, foamInk, clamp(artBlend * 0.98 + impactWaves * 0.58, 0.0, 1.0));
        }

        float wetRimGlint = smoothstep(0.86, 0.98, rNorm) * 0.22;
        topCol += vec3(1.0, 0.96, 0.88) * wetRimGlint;

        if (uGarnishAmount > 0.01 && vIsTop > 0.1) {
          float speck = noise2D(vTopUv * 34.0);
          float cluster = fbm(vTopUv * 7.2);
          float dustMask = smoothstep(0.42 - uGarnishAmount * 0.36, 0.78, speck * 0.55 + cluster * 0.68)
            * (1.0 - smoothstep(0.56, 0.94, rNorm)) * uGarnishAmount;
          topCol = mix(topCol, uGarnishColor, dustMask * 0.94);
        }

        vec3 albedo = mix(sideCol, topCol, vIsTop);
        albedo += vec3(0.12, 0.08, 0.02) * uGoldenFlow * (0.4 + 0.6 * vIsTop);

        float ndotl = max(0.0, dot(N, L));
        vec3 H = normalize(L + V);
        float spec = pow(max(0.0, dot(N, H)), mix(56.0, 108.0, 1.0 - vIsTop)) * mix(0.36, 0.20, vIsTop);
        float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.0);

        vec3 lightTint = mix(vec3(1.02, 0.95, 0.84), vec3(1.08, 0.80, 0.50), uIsDark);
        vec3 ambient = albedo * mix(vec3(0.38, 0.34, 0.30), vec3(0.22, 0.17, 0.14), uIsDark);
        vec3 diffuse = albedo * ndotl * lightTint * 0.78;
        vec3 sss = uMidColor * fresnel * 0.28;
        vec3 specCol = lightTint * spec;

        gl_FragColor = vec4(ambient + diffuse + sss + specCol, 1.0);
      }
    `,
  });
}

/**
 * AAA Optical Borosilicate Glass Fresnel Shader — crystal-clear center (94% transparent!)
 * with crisp curved-glass wall reflections, specular highlight bands & sculpted lip glint.
 */
export function createBorosilicateGlassMaterial(isSmoked = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uIsDark: { value: 0.0 },
      uTint: { value: new THREE.Color(isSmoked ? '#5E4936' : '#F4F8F6') },
      uBaseAlpha: { value: isSmoked ? 0.24 : 0.055 },
      uRimStrength: { value: isSmoked ? 0.65 : 0.56 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vLocalPos = position;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uIsDark;
      uniform vec3 uTint;
      uniform float uBaseAlpha;
      uniform float uRimStrength;

      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(vViewDir);
        float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);

        // Optical Schlick-style Fresnel + Toksvig Specular Anti-Aliasing (ZERO jagged shimmer on glass flutes!)
        float nGrad = length(fwidth(N));
        float specExp1 = mix(78.0, 18.0, clamp(nGrad * 5.0, 0.0, 1.0));
        float specExp2 = mix(42.0, 14.0, clamp(nGrad * 5.0, 0.0, 1.0));
        float specAA = 1.0 / (1.0 + nGrad * 4.2);

        float fresnel = pow(1.0 - ndotv, 2.5);
        float sharpEdge = pow(1.0 - ndotv, 5.2) * specAA;

        // Twin architectural window-reflection vertical bands on curved borosilicate wall
        vec3 L1 = normalize(vec3(0.68, 0.55, 0.52));
        vec3 L2 = normalize(vec3(-0.75, 0.35, 0.45));
        float spec1 = pow(max(0.0, dot(N, normalize(L1 + V))), specExp1) * 0.66 * specAA;
        float spec2 = pow(max(0.0, dot(N, normalize(L2 + V))), specExp2) * 0.22 * specAA;

        // Subtle glass thickness glow at base & upper drinking rim
        float bottomThick = smoothstep(0.025, 0.0, vLocalPos.y) * 0.22;

        vec3 envRefl = mix(vec3(0.98, 0.96, 0.92), vec3(0.96, 0.76, 0.48), uIsDark);
        vec3 rimCol = mix(uTint, envRefl, 0.74);
        vec3 finalCol = rimCol * (0.65 + fresnel * 0.55) + envRefl * (spec1 + spec2 + sharpEdge * 0.38);

        float alpha = clamp(uBaseAlpha + fresnel * uRimStrength + spec1 * 0.55 + spec2 * 0.25 + bottomThick, 0.04, 0.82);
        gl_FragColor = vec4(finalCol, alpha);
      }
    `,
  });
}

/**
 * Silky Laminar Liquid Pour Stream Shader (ZERO segmented kinks or candy-cane rings!)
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
        // Whisper-subtle laminar flow shimmer (ZERO jagged caterpillar waves!)
        float pulse = 1.0 + sin(uv.y * 8.0 + uTime * 15.0) * 0.015;
        vec3 pos = position + normal * (pulse - 1.0) * 0.004;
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
        // Silky continuous longitudinal liquid ribbons with glossy wet sheen
        float ribbon = sin(vUv.x * 6.28318 + sin(vUv.y * 3.8 + uTime * 9.5) * 0.85) * 0.5 + 0.5;
        float flow = sin(vUv.y * 3.2 + uTime * 12.0) * 0.22 + 0.5;
        vec3 col = mix(uPrimaryColor, uStripeColor, smoothstep(0.22, 0.90, ribbon * 0.65 + flow * 0.35) * 0.52);
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewDir);
        vec3 L = normalize(vec3(0.6, 0.8, 0.7));
        float spec = pow(max(0.0, dot(N, normalize(L + V))), 84.0) * 0.42;
        float rim = pow(1.0 - max(0.0, dot(N, V)), 2.8) * 0.16;
        gl_FragColor = vec4(col * (0.72 + max(0.0, dot(N, L)) * 0.40) + vec3(1.0, 0.96, 0.88) * (spec + rim), 1.0);
      }
    `,
  });
}
