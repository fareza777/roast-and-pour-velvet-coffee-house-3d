import * as THREE from 'three';

/**
 * Volumetric Rising Steam Shader — Soft animated FBM vapor plumes billowing from hot drinks
 * and brushed-chrome espresso steam wands.
 */
export function createVolumetricSteamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.45 },
      uColor: { value: new THREE.Color('#FFF6E8') },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vec3 pos = position;
        float sway = sin(uv.y * 3.4 - uTime * 1.9 + position.x * 2.5) * 0.013 * uv.y;
        pos.x += sway;
        pos.z += cos(uv.y * 2.8 - uTime * 1.5) * 0.010 * uv.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColor;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 uv = vUv;
        float edgeX = smoothstep(0.02, 0.36, uv.x) * smoothstep(0.98, 0.64, uv.x);
        float edgeY = smoothstep(0.0, 0.22, uv.y) * smoothstep(0.96, 0.34, uv.y);
        float radial = 1.0 - smoothstep(0.20, 0.50, length((uv - vec2(0.5, 0.44)) * vec2(1.15, 0.95)));
        vec2 p = vec2(uv.x * 2.8, uv.y * 2.4 - uTime * 0.68);
        float n = fbm(p + vec2(fbm(p * 1.3 + uTime * 0.14) * 0.55, 0.0));
        float wisps = smoothstep(0.32, 0.78, n);
        float alpha = wisps * edgeX * edgeY * radial * uOpacity;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

/**
 * Golden Sunbeam Shaft Shader — Warm dappled morning light rays (balanced to NEVER wash out scene).
 */
export function createSunbeamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0.10 },
      uColor: { value: new THREE.Color('#FFCB78') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uColor;
      varying vec2 vUv;

      void main() {
        float slats = 0.45 + 0.55 * sin(vUv.y * 30.0 + sin(uTime * 0.22) * 0.25);
        float softX = smoothstep(0.0, 0.28, vUv.x) * smoothstep(1.0, 0.65, vUv.x);
        float fadeLen = smoothstep(0.0, 0.15, vUv.y) * smoothstep(1.0, 0.08, vUv.y);
        float alpha = slats * softX * fadeLen * uIntensity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

/**
 * Sunlit Courtyard Garden / 5-Venue Architectural Window / Rainy Evening Backdrop Shader
 */
export function createRainWindowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: false,
    uniforms: {
      uTime: { value: 0 },
      uDarkMix: { value: 0.0 },
      uVenueStyle: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uDarkMix;
      uniform float uVenueStyle;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(41.1, 289.7))) * 43758.5453);
      }

      void main() {
        // Day: Airy serene morning garden daylight customized per Venue (0..4)!
        vec3 daySky = mix(vec3(0.92, 0.90, 0.84), vec3(0.96, 0.95, 0.90), vUv.y);
        float gardenLeaf = smoothstep(0.45, 0.05, vUv.y) * (0.5 + 0.5 * sin(vUv.x * 14.0 + 0.8));
        daySky = mix(daySky, vec3(0.68, 0.76, 0.60), gardenLeaf * 0.42);

        if (uVenueStyle > 0.5 && uVenueStyle < 1.5) {
          // Venue 1: Sunlit Kyoto Bamboo Tea Sanctuary
          float stalks = smoothstep(0.70, 0.92, sin(vUv.x * 38.0 + sin(vUv.y * 4.0) * 0.25) * 0.5 + 0.5);
          daySky = mix(vec3(0.96, 0.93, 0.84), vec3(0.58, 0.72, 0.48), stalks * 0.36);
        } else if (uVenueStyle > 1.5 && uVenueStyle < 2.5) {
          // Venue 2: Botanical Glasshouse Conservatory
          float canopy = smoothstep(0.66, 0.16, vUv.y + sin(vUv.x * 20.0) * 0.08);
          daySky = mix(vec3(0.92, 0.96, 0.92), vec3(0.38, 0.62, 0.38), canopy * 0.52);
        } else if (uVenueStyle > 2.5 && uVenueStyle < 3.5) {
          // Venue 3: Coastal Terrace Bar (serene azure sea horizon + sunlit sky)
          vec3 sea = mix(vec3(0.38, 0.66, 0.80), vec3(0.62, 0.84, 0.92), smoothstep(0.0, 0.42, vUv.y));
          vec3 coastSky = mix(vec3(0.96, 0.94, 0.88), vec3(0.76, 0.89, 0.97), smoothstep(0.42, 1.0, vUv.y));
          daySky = mix(sea, coastSky, smoothstep(0.40, 0.44, vUv.y));
        } else if (uVenueStyle > 3.5) {
          // Venue 4: Grand 3-Floor Flagship Roastery Conservatory
          daySky = mix(vec3(0.95, 0.88, 0.76), vec3(0.99, 0.96, 0.90), vUv.y);
        }

        // Night: Deep rainy twilight indigo with warm café lantern bokeh
        vec3 nightSky = mix(vec3(0.06, 0.07, 0.12), vec3(0.02, 0.03, 0.06), vUv.y);
        vec2 b1 = vUv - vec2(0.28, 0.35);
        vec2 b2 = vUv - vec2(0.72, 0.42);
        vec2 b3 = vUv - vec2(0.52, 0.24);
        float bokeh = smoothstep(0.14, 0.02, length(b1)) * 0.55
                    + smoothstep(0.11, 0.02, length(b2)) * 0.45
                    + smoothstep(0.09, 0.01, length(b3)) * 0.35;
        nightSky += vec3(1.0, 0.66, 0.26) * bokeh;

        // Gliding raindrop streaks in Dark Mode
        vec2 grid = vec2(vUv.x * 26.0, vUv.y * 10.0 + uTime * 1.35);
        vec2 id = floor(grid);
        vec2 gv = fract(grid) - 0.5;
        float rnd = hash(id);
        float dropY = sin(uTime * (1.4 + rnd) + rnd * 6.28) * 0.32;
        float d = length((gv - vec2((rnd - 0.5) * 0.45, dropY)) * vec2(1.0, 0.38));
        float rainGlint = smoothstep(0.12, 0.02, d) * step(0.45, rnd) * uDarkMix;

        vec3 col = mix(daySky, nightSky, uDarkMix) + vec3(0.95, 0.82, 0.60) * rainGlint * 0.5;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}
