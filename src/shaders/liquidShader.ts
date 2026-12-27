import * as THREE from 'three';

/**
 * Dynamic Liquid Layering & Milk-Swirl Real-Time GLSL Shader
 * - Multi-strata beverage rendering (syrup/tea base -> tiger-striped espresso -> milk/matcha swirl -> microfoam).
 * - Organic FBM/curl marbling during milk & emerald matcha pours.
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
      varying float vHeightNorm;
      varying float vIsTop;

      void main() {
        // Geometry is normalized cylinder: y in [0, 1], radius normalized to vessel profile
        vec3 pos = position;
        vHeightNorm = clamp(pos.y, 0.0, 1.0);
        vIsTop = smoothstep(0.95, 0.999, pos.y);

        // Scale vertical height cleanly to uFill
        float fill = max(0.015, uFill);
        pos.y *= fill;

        // Top meniscus ripple + inertial slosh tilt during tray slide
        if (vIsTop > 0.01) {
          float radial = length(pos.xz);
          float ripple = sin(radial * 85.0 - uTime * 11.0) * 0.0018 * uPouring;
          float microWave = cos(pos.x * 45.0 + uTime * 3.2) * sin(pos.z * 45.0 - uTime * 2.6) * 0.0007;
          float slosh = (pos.x * uSloshX + pos.z * uSloshZ) * 0.14;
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
      uniform float uIsDark;
      uniform float uGoldenFlow;

      varying vec3 vLocalPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      varying float vHeightNorm;
      varying float vIsTop;

      // Fast smooth procedural 2D hash & FBM for organic milk/matcha swirls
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

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(vViewDir);
        vec3 L = normalize(mix(vec3(0.55, 0.82, 0.65), vec3(0.25, 0.90, 0.35), uIsDark));

        float angle = atan(vLocalPos.z, vLocalPos.x);
        float radial = length(vLocalPos.xz) * 26.0;

        // Organic marbling turbulence along glass side wall
        vec2 sideUv = vec2(angle * 1.45, vHeightNorm * 4.2);
        float swirlMotion = uTime * (0.28 + uPouring * 0.65);
        float warp = fbm(sideUv + vec2(swirlMotion * 0.35, -swirlMotion * 0.45));
        float ribbon = fbm(sideUv * 1.8 + vec2(warp * 2.4, -uSwirl * 1.6));

        // 3 distinct drink strata blending organically as uSwirl progresses
        float h = vHeightNorm;
        float strataWarp = (ribbon - 0.5) * 0.32 * uSwirlIntensity * (0.35 + 0.65 * uSwirl);
        float hWarped = clamp(h + strataWarp, 0.0, 1.0);

        // Layer 1 -> Layer 2 (Base syrup/espresso -> Mid milk/matcha)
        float midMask = smoothstep(0.24, 0.58, hWarped + uSwirl * 0.18 - 0.10);
        vec3 sideCol = mix(uBaseColor, uMidColor, midMask);

        // Silky cascading milk / emerald matcha ribbons swirling down into lower strata
        float plume = smoothstep(0.42, 0.78, ribbon) * uSwirl * uSwirlIntensity * smoothstep(0.05, 0.85, h);
        sideCol = mix(sideCol, uFoamColor, plume * 0.52);

        // Distinct velvety crema / microfoam cap along top 16%
        float capMask = smoothstep(0.76, 0.93, h + (warp - 0.5) * 0.07);
        sideCol = mix(sideCol, uFoamColor, capMask);

        // Top meniscus latte rosetta & velvet crema pattern
        float rNorm = clamp(radial, 0.0, 1.0);
        float spiralAngle = angle + rNorm * 4.6 - uTime * (0.18 + uPouring * 0.7);
        float rosetta = fbm(vec2(cos(spiralAngle) * rNorm * 2.6, sin(spiralAngle) * rNorm * 2.6) + warp * 0.9);
        float cremaRing = smoothstep(0.48, 0.96, rNorm);
        vec3 topCol = mix(uFoamColor, uMidColor, (1.0 - smoothstep(0.32, 0.72, rosetta)) * 0.42 * (0.4 + 0.6 * uSwirl));
        topCol = mix(topCol, mix(uBaseColor, uMidColor, 0.6), cremaRing * 0.38);

        // Sparkling cocoa / cardamom / pistachio / saffron garnish dusting on top
        if (uGarnishAmount > 0.01 && vIsTop > 0.1) {
          float speck = hash21(floor(vLocalPos.xz * 420.0));
          float cluster = fbm(vLocalPos.xz * 65.0);
          float dustMask = smoothstep(0.55 - uGarnishAmount * 0.48, 0.85, speck * 0.6 + cluster * 0.65)
            * (1.0 - smoothstep(0.55, 0.98, rNorm)) * uGarnishAmount;
          topCol = mix(topCol, uGarnishColor, dustMask * 0.88);
        }

        vec3 albedo = mix(sideCol, topCol, vIsTop);

        // Subtle golden radiance shimmer when Golden Crema Flow combo is active
        albedo += vec3(0.16, 0.11, 0.03) * uGoldenFlow * (0.4 + 0.6 * vIsTop);

        // Studio lighting: warm diffuse + glossy crema specular + soft subsurface rim
        float ndotl = max(0.0, dot(N, L));
        vec3 H = normalize(L + V);
        float spec = pow(max(0.0, dot(N, H)), mix(42.0, 96.0, 1.0 - vIsTop)) * mix(0.28, 0.45, vIsTop);
        float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.0);

        vec3 lightTint = mix(vec3(1.04, 0.98, 0.91), vec3(1.05, 0.82, 0.56), uIsDark);
        vec3 ambient = albedo * mix(vec3(0.52, 0.49, 0.45), vec3(0.28, 0.22, 0.18), uIsDark);
        vec3 diffuse = albedo * ndotl * lightTint * 0.72;
        vec3 sss = uMidColor * fresnel * 0.22;
        vec3 specCol = lightTint * spec;

        vec3 finalCol = ambient + diffuse + sss + specCol;
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });
}
