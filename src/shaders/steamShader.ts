import * as THREE from 'three';

/**
 * Volumetric Rising Steam Shader — Soft animated FBM vapor plumes billowing from hot drinks
 * and brushed-chrome espresso steam wands. Zero hard quads or blocky sprite edges.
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
      uColor: { value: new THREE.Color('#FFF8EE') },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vec3 pos = position;
        // Gentle billowing horizontal sway increasing with height
        float sway = sin(pos.y * 12.0 - uTime * 2.4 + position.x * 6.0) * 0.016 * uv.y;
        pos.x += sway;
        pos.z += cos(pos.y * 9.0 - uTime * 1.9) * 0.012 * uv.y;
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
        float edgeX = smoothstep(0.0, 0.32, uv.x) * smoothstep(1.0, 0.68, uv.x);
        float edgeY = smoothstep(0.0, 0.18, uv.y) * smoothstep(1.0, 0.28, uv.y);
        vec2 p = vec2(uv.x * 3.0, uv.y * 2.6 - uTime * 0.68);
        float n = fbm(p + vec2(fbm(p * 1.3 + uTime * 0.15) * 0.6, 0.0));
        float wisps = smoothstep(0.30, 0.78, n);
        float alpha = wisps * edgeX * edgeY * uOpacity;
        if (alpha < 0.005) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

/**
 * Golden Sunbeam Shaft Shader — Dappled morning light rays streaming through slatted hinoki blinds.
 */
export function createSunbeamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0.22 },
      uColor: { value: new THREE.Color('#FFE4AE') },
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
        // Slatted window blind shafts
        float slats = 0.55 + 0.45 * sin(vUv.y * 28.0 + sin(uTime * 0.25) * 0.3);
        float softX = smoothstep(0.0, 0.28, vUv.x) * smoothstep(1.0, 0.65, vUv.x);
        float fadeLen = smoothstep(0.0, 0.15, vUv.y) * smoothstep(1.0, 0.05, vUv.y);
        float alpha = slats * softX * fadeLen * uIntensity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

/**
 * Rainy Evening Window Glass Shader (Dark Mode) — Soft glowing amber bokeh & gliding raindrops.
 */
export function createRainWindowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uDarkMix: { value: 0.0 },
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
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(41.1, 289.7))) * 43758.5453);
      }

      void main() {
        // Day: bright sunlit garden cream-gold sky; Night: deep rainy cobalt-amber dusk
        vec3 daySky = mix(vec3(1.0, 0.96, 0.87), vec3(0.95, 0.98, 1.0), vUv.y);
        vec3 nightSky = mix(vec3(0.08, 0.09, 0.14), vec3(0.03, 0.04, 0.08), vUv.y);

        // Warm distant café lantern bokeh in evening mode
        vec2 b1 = vUv - vec2(0.28, 0.35);
        vec2 b2 = vUv - vec2(0.72, 0.42);
        vec2 b3 = vUv - vec2(0.52, 0.24);
        float bokeh = smoothstep(0.14, 0.02, length(b1)) * 0.45
                    + smoothstep(0.11, 0.02, length(b2)) * 0.38
                    + smoothstep(0.09, 0.01, length(b3)) * 0.30;
        nightSky += vec3(1.0, 0.68, 0.30) * bokeh;

        // Gliding raindrop streaks on glass when Dark Mode is active
        vec2 grid = vec2(vUv.x * 26.0, vUv.y * 10.0 + uTime * 1.35);
        vec2 id = floor(grid);
        vec2 gv = fract(grid) - 0.5;
        float rnd = hash(id);
        float dropY = sin(uTime * (1.4 + rnd) + rnd * 6.28) * 0.32;
        float d = length((gv - vec2((rnd - 0.5) * 0.45, dropY)) * vec2(1.0, 0.38));
        float rainGlint = smoothstep(0.12, 0.02, d) * step(0.45, rnd) * uDarkMix;

        vec3 col = mix(daySky, nightSky, uDarkMix) + vec3(0.95, 0.82, 0.62) * rainGlint * 0.45;
        gl_FragColor = vec4(col, 0.96);
      }
    `,
  });
}
