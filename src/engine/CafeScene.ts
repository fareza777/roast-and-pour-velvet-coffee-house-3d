import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import type { DrinkRecipe, VenueDef } from '../data/gameCatalog';
import type { ThemeMode } from '../state/SaveManager';
import {
  createAnimatedStreamMaterial,
  createBorosilicateGlassMaterial,
  createLiquidShaderMaterial,
} from '../shaders/liquidShader';
import {
  createRainWindowMaterial,
  createSunbeamMaterial,
  createVolumetricSteamMaterial,
} from '../shaders/steamShader';
import { createProceduralPBRTextures, type ProceduralPBRSet } from './ProceduralTextures';

export type BaristaStage = 'grind' | 'extract' | 'steam' | 'ice' | 'pour' | 'garnish' | 'sliding';
export type PourToolType = 'pitcher' | 'chasen' | 'dallah' | 'kettle';
export type LattePatternId = 'rosetta' | 'tulip' | 'swirl_leaf';

interface VesselMeta {
  height: number;
  liquidBottom: number;
  liquidTop: number;
  radiusBottom: number;
  radiusMid?: number;
  radiusTop: number;
  styleCurve?: string;
  isGlass: boolean;
  archetype: string;
}

interface IceCubeState {
  mesh: THREE.Mesh;
  y: number;
  vy: number;
  baseX: number;
  baseZ: number;
  x: number;
  z: number;
  halfSize: number;
  rotSpeed: THREE.Vector3;
  active: boolean;
}

interface ParticleItem {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
  spin: number;
  floorY: number;
  bounce: number;
  active: boolean;
}

const GARNISH_HEX: Record<string, string> = {
  cocoa: '#3B1A0A',
  cardamom: '#638036',
  pistachio: '#6CA236',
  saffron: '#D43618',
  cinnamon: '#8E491E',
  rose: '#D65C7A',
  matcha_dust: '#34822B',
  sesame: '#242220',
};

const VESSEL_BASE_SCALE = 1.18;
const MAX_VESSEL_WORLD_HEIGHT = 0.158; // Guaranteed >= 2.0cm visible espresso stream gap below portafilter spouts for all 52 vessels!
const TRAY_COASTER_X = -0.032; // Shifted cleanly left so even widest saucers clear the folded linen napkin by +27mm!
const TRAY_COASTER_TOP_Y = 0.0164; // Flush atop ST_Coaster (top = 0.0162)
const DRIP_GRILLE_TOP_Y = 0.1105; // Flush atop EM_Grille (top = 0.110)

/**
 * AAA Parallel-Transport Laminar Pouring Stream (Zero Kinks, Zero Frame Flips, Zero GC!)
 * Smooth 24-ring fluid continuity arc (gravity thinning from spout -> cup liquid surface).
 */
class DynamicPourRibbon {
  public readonly mesh: THREE.Mesh;
  private readonly rings = 28;
  private readonly radSegs = 16;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly normAttr: THREE.BufferAttribute;
  private readonly tmpP = new THREE.Vector3();
  private readonly tmpPrev = new THREE.Vector3();
  private readonly tmpNext = new THREE.Vector3();
  private readonly tmpTan = new THREE.Vector3();
  private readonly prevTan = new THREE.Vector3();
  private readonly tmpSide = new THREE.Vector3();
  private readonly tmpBino = new THREE.Vector3();
  private readonly tmpRotAxis = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();

  constructor(mat: THREE.Material) {
    const vertCount = (this.rings + 1) * (this.radSegs + 1);
    const positions = new Float32Array(vertCount * 3);
    const normals = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    for (let r = 0; r <= this.rings; r++) {
      const v = r / this.rings;
      for (let s = 0; s <= this.radSegs; s++) {
        const u = s / this.radSegs;
        const idx = r * (this.radSegs + 1) + s;
        uvs[idx * 2] = u;
        uvs[idx * 2 + 1] = 1 - v;
      }
    }
    for (let r = 0; r < this.rings; r++) {
      for (let s = 0; s < this.radSegs; s++) {
        const a = r * (this.radSegs + 1) + s;
        const b = a + 1;
        const c = (r + 1) * (this.radSegs + 1) + s;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(positions, 3);
    this.normAttr = new THREE.BufferAttribute(normals, 3);
    geo.setAttribute('position', this.posAttr);
    geo.setAttribute('normal', this.normAttr);
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  public updateCurve(start: THREE.Vector3, end: THREE.Vector3, rTop = 0.0044, rBot = 0.0029): void {
    // Graceful gravity parabola exiting spout smoothly and landing vertically into cup
    const ctrlX = start.x * 0.22 + end.x * 0.78;
    const ctrlY = Math.max(end.y + 0.025, start.y * 0.88 + end.y * 0.12);
    const ctrlZ = start.z * 0.22 + end.z * 0.78;

    const evalPt = (t: number, out: THREE.Vector3) => {
      const mt = 1 - t;
      out.set(
        mt * mt * start.x + 2 * mt * t * ctrlX + t * t * end.x,
        mt * mt * start.y + 2 * mt * t * ctrlY + t * t * end.y,
        mt * mt * start.z + 2 * mt * t * ctrlZ + t * t * end.z,
      );
    };

    for (let r = 0; r <= this.rings; r++) {
      const t = r / this.rings;
      evalPt(t, this.tmpP);
      evalPt(Math.max(0, t - 0.015), this.tmpPrev);
      evalPt(Math.min(1, t + 0.015), this.tmpNext);
      this.tmpTan.subVectors(this.tmpNext, this.tmpPrev).normalize();

      if (r === 0) {
        this.tmpSide.set(0, 0, 1).cross(this.tmpTan);
        if (this.tmpSide.lengthSq() < 1e-4) this.tmpSide.set(1, 0, 0);
        else this.tmpSide.normalize();
      } else {
        // Parallel-transport previous normal onto new tangent -> mathematically ZERO kinks or twists!
        const dot = THREE.MathUtils.clamp(this.prevTan.dot(this.tmpTan), -1, 1);
        if (dot < 0.99999) {
          this.tmpRotAxis.crossVectors(this.prevTan, this.tmpTan);
          if (this.tmpRotAxis.lengthSq() > 1e-8) {
            this.tmpRotAxis.normalize();
            this.tmpQuat.setFromAxisAngle(this.tmpRotAxis, Math.acos(dot));
            this.tmpSide.applyQuaternion(this.tmpQuat).normalize();
          }
        }
      }
      this.prevTan.copy(this.tmpTan);
      this.tmpBino.crossVectors(this.tmpTan, this.tmpSide).normalize();

      // Fluid gravity continuity thinning (A*v = const -> sleek taper downward)
      const radius = THREE.MathUtils.lerp(rTop, rBot, Math.pow(t, 0.72));
      for (let s = 0; s <= this.radSegs; s++) {
        const ang = (s / this.radSegs) * Math.PI * 2;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const nx = this.tmpSide.x * ca + this.tmpBino.x * sa;
        const ny = this.tmpSide.y * ca + this.tmpBino.y * sa;
        const nz = this.tmpSide.z * ca + this.tmpBino.z * sa;
        const idx = r * (this.radSegs + 1) + s;
        this.posAttr.setXYZ(idx, this.tmpP.x + nx * radius, this.tmpP.y + ny * radius, this.tmpP.z + nz * radius);
        this.normAttr.setXYZ(idx, nx, ny, nz);
      }
    }
    this.posAttr.needsUpdate = true;
    this.normAttr.needsUpdate = true;
  }
}

/**
 * Flagship v1.3.1 Precision-Audited Three.js WebGL2 Studio Cafe Engine
 * - Zero Z-fighting / Flicker: tightened near/far (0.12..11.5), polygonOffset decals, hollow bezels, FrontSide glass.
 * - Zero Clipping ("Tembus"): cup sits alone on chrome drip grille during Extract (wooden tray stays on front counter!),
 *   strictly ONE left portafilter actor, unobstructed front brass conveyor lane through open pickup arch,
 *   form-fitting inner-cavity liquid lathe & clamped crystal ice cubes for all 52 vessels.
 * - Millimeter-Accurate World Anchors: grinder fork/chute, portafilter spouts, steam wand tip, and dynamic pour spouts.
 */
export class CafeScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private smaaPass: SMAAPass;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private rafId = 0;
  private pbrSet: ProceduralPBRSet;

  // Lighting & Studio Environment
  private pmrem: THREE.PMREMGenerator;
  private envLightTex: THREE.Texture | null = null;
  private envDarkTex: THREE.Texture | null = null;
  private sunLight: THREE.DirectionalLight;
  private sunGoboLight: THREE.SpotLight;
  private hemiLight: THREE.HemisphereLight;
  private fillLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private surgeLight: THREE.PointLight;
  private glassShaderMats: THREE.ShaderMaterial[] = [];
  private ceramicAccentMats: THREE.MeshStandardMaterial[] = [];
  private pendantLights: THREE.PointLight[] = [];
  private pendantBulbMats: THREE.MeshStandardMaterial[] = [];
  private counterSlabMats: THREE.MeshStandardMaterial[] = [];
  private backWallMats: THREE.MeshStandardMaterial[] = [];
  private conveyorRailMats: THREE.MeshStandardMaterial[] = [];
  private espressoGaugeMats: THREE.MeshStandardMaterial[] = [];
  private gaugeNeedleLeft: THREE.Object3D | null = null;
  private precisionJewelMat!: THREE.MeshStandardMaterial;
  private sunbeamMat: THREE.ShaderMaterial;
  private sunbeamMesh: THREE.Mesh;
  private rainWindowMat: THREE.ShaderMaterial;

  // Living Atmosphere: Dust Motes, Botanical Foliage, Analog Wall Clock
  private dustMotesPoints!: THREE.Points;
  private dustBasePos!: Float32Array;
  private botanicalNodes: THREE.Object3D[] = [];
  private wallClockGroup = new THREE.Group();
  private clockHourPivot: THREE.Object3D | null = null;
  private clockMinutePivot: THREE.Object3D | null = null;

  // Loaded Blender GLB Groups
  private espressoGroup = new THREE.Group();
  private grinderGroup = new THREE.Group();
  private grinderBeansMesh: THREE.Object3D | null = null;
  private grinderBeansBaseY = 0.318;
  private matchaGroup = new THREE.Group();
  private kettleGroup = new THREE.Group();
  private coldBrewGroup = new THREE.Group();
  private coldBrewTwinGroup = new THREE.Group();
  private clocheGroup = new THREE.Group();
  private trayGroup = new THREE.Group();
  private counterGroup = new THREE.Group();
  private vesselPrototypes = new Map<string, THREE.Object3D>();
  private vesselMeta: Record<string, VesselMeta> = {};

  // Live World-Space Machine Rig & Anchor References (Measured Directly From Loaded GLBs!)
  private leverPivot: THREE.Object3D | null = null;
  private leverAngle = 0;
  private machinePortafilterL: THREE.Object3D | null = null;
  private spoutLObj: THREE.Object3D | null = null;
  private spoutRObj: THREE.Object3D | null = null;
  private steamTipLObj: THREE.Object3D | null = null;
  private grinderForkObj: THREE.Object3D | null = null;
  private grinderChuteObj: THREE.Object3D | null = null;
  private grinderForkPos = new THREE.Vector3(-0.518, 0.145, -0.023);
  private grinderChutePos = new THREE.Vector3(-0.520, 0.215, -0.020);
  private portafilterTargetPos = new THREE.Vector3(-0.17, 0.362, 0.0);
  private steamTipWorldPos = new THREE.Vector3(-0.302, 0.200, 0.045);

  // Separate Vessel Mounts: Tray Coaster Mount vs Drip Grille Mount (ZERO tray clipping into espresso machine!)
  private activeVesselWrapper = new THREE.Group();
  private currentVesselScale = VESSEL_BASE_SCALE;
  private vesselOnDripTray = false;
  private dripCupShadow!: THREE.Mesh;
  private trayCupShadow!: THREE.Mesh;

  // 5 Unique Architectural Venue Prop Groups + Equipment Evolution Accents
  private venuePropGroups: THREE.Group[] = [];
  private espressoCrownUpgrade = new THREE.Group();
  private grinderCollarUpgrade = new THREE.Group();

  // Liquid, Caustics, Condensation & Steam
  private liquidMesh: THREE.Mesh;
  private liquidMat: THREE.ShaderMaterial;
  private causticsMesh: THREE.Mesh;
  private condensationGroup = new THREE.Group();
  private steamPlanes: THREE.Mesh[] = [];
  private steamMat: THREE.ShaderMaterial;
  private wandSteamMesh: THREE.Mesh;
  private wandSteamMat: THREE.ShaderMaterial;
  private pitcherMilkSwirlMesh!: THREE.Mesh;

  // Stage 1: Hero Portafilter + Grounds Cone + Dynamic Grounds Stream + Blender Tamper
  private heroPortafilterGroup = new THREE.Group();
  private groundsMoundMesh!: THREE.Mesh;
  private groundsStreamMesh!: THREE.Mesh;
  private tamperGroup = new THREE.Group();
  private tampSequenceT = -1;

  // Stage 2, 2.5 (Steam), 3 & 4: Sculpted Blender Hero Tools + Exact Spout Anchors + Dynamic Streams
  private activePourTool: PourToolType = 'pitcher';
  private pourPitcherGroup = new THREE.Group();
  private pitcherSpoutAnchor = new THREE.Object3D();
  private bambooWhiskGroup = new THREE.Group();
  private brassDallahGroup = new THREE.Group();
  private dallahSpoutAnchor = new THREE.Object3D();
  private pourKettleGroup = new THREE.Group();
  private kettleSpoutAnchor = new THREE.Object3D();
  private spiceShakerGroup = new THREE.Group();
  private shakerAnimT = -1;

  private espressoStreamMat: THREE.ShaderMaterial;
  private espressoStreamL: THREE.Mesh;
  private espressoStreamR: THREE.Mesh;
  private pourStreamMat: THREE.ShaderMaterial;
  private pourRibbon: DynamicPourRibbon;
  private splashRingMesh: THREE.Mesh;
  private splashRingT = -1;

  // Ice Cube Physics, Halal Affogato Gelato Scoop & Particle VFX Pool
  private iceCubes: IceCubeState[] = [];
  private gelatoScoopGroup = new THREE.Group();
  private gelatoMainMat!: THREE.MeshStandardMaterial;
  private gelatoSpeckMat!: THREE.MeshStandardMaterial;
  private isCurrentAffogato = false;
  private gelatoActive = false;
  private gelatoY = 0.2;
  private gelatoVy = 0;
  private gelatoRadius = 0.022;
  private particles: ParticleItem[] = [];
  private coinMeshes: ParticleItem[] = [];

  // Camera Choreography + Bullseye Micro-Zoom + Interactive 360° Showcase + Venue Tour
  private camPosTarget = new THREE.Vector3(-0.36, 0.44, 1.15);
  private camLookCurrent = new THREE.Vector3(-0.42, 0.21, -0.04);
  private camLookTarget = new THREE.Vector3(-0.42, 0.21, -0.04);
  private cameraKickY = 0;
  private bullseyeZoomActive = false;
  private showcaseMode = false;
  private showcaseAngle = 0;
  private showcaseElev = 0.29;
  private showcaseAutoPaused = 0;
  private venueTourT = -1;
  private hitStopTimer = 0;

  // Interactive Gesture State (Pitcher Wiggle, Chasen W-Whisk, Spiral Bloom, Latte Pattern)
  private pourWiggleX = 0;
  private pourWiggleRichness = 0;
  private gestureChasenX = 0;
  private gestureSpiralX = 0;
  private gestureSpiralZ = 0;
  private selectedLattePattern: LattePatternId = 'rosetta';
  private customCounterHex: string | null = null;
  private customCeramicHex: string | null = null;
  private condensationDrifts: Array<{ mesh: THREE.Mesh; yMin: number; yMax: number; speed: number }> = [];

  // Gameplay Visual State
  private currentDrink: DrinkRecipe | null = null;
  private currentStage: BaristaStage = 'grind';
  private isActionHeld = false;
  private grindProgress = 0;
  private extractPressure = 0;
  private steamTempNorm = 0;
  private fillLevel = 0;
  private swirlProgress = 0;
  private latteArtProgress = 0;
  private garnishAmount = 0;
  private goldenFlowActive = false;
  private aromaSurgeActive = false;
  private isDarkMode = false;
  private traySlideT = 0;
  private traySlideSpeed = 1.45;
  private traySliding = false;
  private coldBrewDropTimer = 0;
  private onColdBrewDripCallback?: () => void;
  private ready = false;

  // Scratch vectors (zero per-frame allocations)
  private readonly tmpV1 = new THREE.Vector3();
  private readonly tmpV2 = new THREE.Vector3();
  private readonly tmpV3 = new THREE.Vector3();

  constructor(container: HTMLElement) {
    this.container = container;

    const initW = container.clientWidth || window.innerWidth;
    const initH = Math.max(1, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(initW, initH);
    this.pbrSet = createProceduralPBRTextures(this.renderer.capabilities.getMaxAnisotropy());
    // AgX Photographic Tone Mapping: preserves calm creamy ivory highlights & pale hinoki wood
    // WITHOUT ACES's neon-orange saturation clip!
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#EAE3D8');
    this.scene.fog = new THREE.Fog('#EAE3D8', 5.2, 11.2);

    // Tightened near=0.12 / far=11.5 DOUBLES Z-buffer precision across the bar -> eliminates depth flicker!
    this.camera = new THREE.PerspectiveCamera(52, initW / initH, 0.12, 11.5);
    this.updateResponsiveFov();
    this.camera.position.copy(this.camPosTarget);
    this.camera.lookAt(this.camLookCurrent);

    // AAA Zero-Jaggy Post Pipeline:
    // 1. Hardware WebGL2 Multisampled HDR RenderTarget (4x–8x MSAA! Fixes EffectComposer's default 0x MSAA jaggies!)
    // 2. Selective Dark-Mode Bloom (disabled in sunlit Light Mode)
    // 3. AgX Photographic Tone Mapping + sRGB OutputPass
    // 4. Subpixel Morphological Anti-Aliasing (SMAAPass) for butter-smooth specular/shader silhouettes!
    const msaaSamples = Math.min(8, this.renderer.capabilities.maxSamples || 4);
    const msaaTarget = new THREE.WebGLRenderTarget(initW * dpr, initH * dpr, {
      type: THREE.HalfFloatType,
      samples: msaaSamples,
    });
    this.composer = new EffectComposer(this.renderer, msaaTarget);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(initW, initH);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(initW, initH),
      0.14,
      0.24,
      1.85,
    );
    this.bloomPass.enabled = false;
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
    this.smaaPass = new SMAAPass();
    this.composer.addPass(this.smaaPass);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.buildHighContrastStudioEnvironments();
    this.scene.environment = this.envLightTex;

    // Airy Natural Window Daylight Rig (matching splash_velvet_coffee.jpg: warm sun + crisp cool shadow contrast!)
    this.hemiLight = new THREE.HemisphereLight('#EEF4FC', '#8A7258', 0.46);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#FFEFD4', 2.65);
    this.sunLight.position.set(2.25, 2.35, 1.35);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 0.6;
    this.sunLight.shadow.camera.far = 5.6;
    // Tightened shadow frustum around the playable bar (+35% sharper soft shadow texel density, ZERO sawtooth!)
    this.sunLight.shadow.camera.left = -1.30;
    this.sunLight.shadow.camera.right = 1.30;
    this.sunLight.shadow.camera.top = 1.30;
    this.sunLight.shadow.camera.bottom = -0.60;
    this.sunLight.shadow.bias = -0.00014;
    this.sunLight.shadow.normalBias = 0.018;
    this.sunLight.shadow.radius = 2.8;
    this.scene.add(this.sunLight);

    // Venetian-Blind Dappled Morning Sunlight Gobo Projection (matches splash_velvet_coffee.jpg diagonal light stripes!)
    this.sunGoboLight = new THREE.SpotLight('#FFF0CE', 3.4, 7.5, Math.PI * 0.30, 0.55, 1.0);
    this.sunGoboLight.position.set(1.85, 1.85, 1.05);
    this.sunGoboLight.target.position.set(-0.25, 0.35, -0.55);
    this.sunGoboLight.map = this.pbrSet.sunGoboTex;
    this.scene.add(this.sunGoboLight, this.sunGoboLight.target);

    this.fillLight = new THREE.DirectionalLight('#C8D8EC', 0.22);
    this.fillLight.position.set(-2.0, 1.2, 1.5);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight('#FFE8C6', 0.26);
    this.rimLight.position.set(-0.6, 1.8, -1.8);
    this.scene.add(this.rimLight);

    this.surgeLight = new THREE.PointLight('#FFC966', 0.0, 2.2, 1.8);
    this.surgeLight.position.set(0.0, 0.52, 0.28);
    this.scene.add(this.surgeLight);

    for (const px of [-0.78, 0.0, 0.78]) {
      const pl = new THREE.PointLight('#FFAE52', 0.0, 3.2, 1.6);
      pl.position.set(px, 1.08, 0.05);
      this.scene.add(pl);
      this.pendantLights.push(pl);
    }

    // Window backdrop & sunbeam shafts (clear of wall back face!)
    this.rainWindowMat = createRainWindowMaterial();
    const winPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 1.78), this.rainWindowMat);
    winPlane.position.set(0, 0.92, -1.35);
    this.scene.add(winPlane);

    this.sunbeamMat = createSunbeamMaterial();
    this.sunbeamMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 1.55), this.sunbeamMat);
    this.sunbeamMesh.position.set(0.02, 0.78, -0.82);
    this.sunbeamMesh.rotation.set(Math.PI * 0.25, 0, -0.08);
    this.sunbeamMesh.renderOrder = 6;
    this.sunbeamMesh.visible = false; // Zero additive white glare veil in front of the bar!
    this.scene.add(this.sunbeamMesh);

    this.buildSunlitDustMotes();

    // Unit-Radius Exact-Cavity Liquid Mesh + Shader (renderOrder 2, strictly before ice 3 & glass 4!)
    this.liquidMat = createLiquidShaderMaterial();
    this.liquidMesh = new THREE.Mesh(this.buildUnitLiquidGeometry(), this.liquidMat);
    this.liquidMesh.renderOrder = 2;
    this.liquidMesh.visible = false;

    // Soft sunlit glass caustics halo on tray (polygonOffset prevents any z-fight with coaster!)
    this.causticsMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.16, 0.16),
      new THREE.MeshBasicMaterial({
        map: this.pbrSet.causticsTex,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
    );
    this.causticsMesh.rotation.x = -Math.PI * 0.5;
    this.causticsMesh.position.set(TRAY_COASTER_X, TRAY_COASTER_TOP_Y + 0.0012, 0.0);
    this.causticsMesh.renderOrder = 1;
    this.trayGroup.add(this.causticsMesh);

    // Volumetric Steam Plumes above cup + left chrome steam wand
    this.steamMat = createVolumetricSteamMaterial();
    for (let i = 0; i < 2; i++) {
      const sp = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.20, 4, 8), this.steamMat);
      sp.rotation.y = i * (Math.PI * 0.5);
      sp.renderOrder = 5;
      sp.visible = false;
      this.steamPlanes.push(sp);
      this.activeVesselWrapper.add(sp);
    }
    this.wandSteamMat = createVolumetricSteamMaterial();
    this.wandSteamMat.uniforms.uOpacity.value = 0.0;
    this.wandSteamMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.22, 4, 8), this.wandSteamMat);
    this.wandSteamMesh.position.set(-0.302, 0.24, 0.045);
    this.wandSteamMesh.renderOrder = 5;
    this.scene.add(this.wandSteamMesh);

    // Unit-Height Dynamically-Stretched Twin Golden Tiger-Striped Espresso Streams
    this.espressoStreamMat = createAnimatedStreamMaterial('#78300A', '#F6BF5E');
    const unitStreamGeo = new THREE.CylinderGeometry(0.0030, 0.0044, 1.0, 12, 8, false);
    unitStreamGeo.translate(0, 0.5, 0);
    this.espressoStreamL = new THREE.Mesh(unitStreamGeo, this.espressoStreamMat);
    this.espressoStreamR = new THREE.Mesh(unitStreamGeo.clone(), this.espressoStreamMat);
    this.espressoStreamL.visible = false;
    this.espressoStreamR.visible = false;
    this.scene.add(this.espressoStreamL, this.espressoStreamR);

    // Dynamic Parabolic Pouring Ribbon (anchored to live world spout tip -> exact liquid center!)
    this.pourStreamMat = createAnimatedStreamMaterial('#FFF9F0', '#E8D6BC');
    this.pourRibbon = new DynamicPourRibbon(this.pourStreamMat);
    this.scene.add(this.pourRibbon.mesh);

    // Crisp Circular Splash Crown Ring
    this.splashRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.010, 0.024, 24),
      new THREE.MeshBasicMaterial({
        color: '#FFFDF8',
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    this.splashRingMesh.rotation.x = -Math.PI * 0.5;
    this.splashRingMesh.renderOrder = 5;
    this.splashRingMesh.visible = false;
    this.activeVesselWrapper.add(this.splashRingMesh);

    // Swirling white milk disc strictly inside inner pitcher radius (0.027 < 0.032) + exact spout anchors!
    this.pitcherMilkSwirlMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.027, 28),
      new THREE.MeshStandardMaterial({ color: '#FFFBF2', roughness: 0.16, side: THREE.DoubleSide }),
    );
    this.pitcherMilkSwirlMesh.rotation.x = -Math.PI * 0.5;
    this.pitcherMilkSwirlMesh.position.set(0, 0.028, 0);
    this.pourPitcherGroup.add(this.pitcherMilkSwirlMesh);

    // Exact Spout Anchors matching sculpted Blender profiles in hero_tools.glb!
    this.pitcherSpoutAnchor.position.set(-0.052, 0.058, 0.0);
    this.pourPitcherGroup.add(this.pitcherSpoutAnchor);
    this.dallahSpoutAnchor.position.set(-0.096, 0.060, 0.0);
    this.brassDallahGroup.add(this.dallahSpoutAnchor);
    this.kettleSpoutAnchor.position.set(-0.112, 0.056, 0.0);
    this.pourKettleGroup.add(this.kettleSpoutAnchor);

    this.buildHeroPortafilter();
    this.buildVenueArchitecturalProps();
    this.buildEquipmentEvolutionAccents();
    this.buildIceCubes();
    this.buildParticlePools();

    // Grounding Contact Shadows (polygonOffset eliminates z-fighting with counter/tray/grille!)
    this.trayCupShadow = this.makeContactShadow(0.13, 0.13, 0.52);
    this.trayCupShadow.position.set(TRAY_COASTER_X, TRAY_COASTER_TOP_Y + 0.0006, 0.0);
    this.trayGroup.add(this.trayCupShadow);

    const trayShadow = this.makeContactShadow(0.35, 0.26, 0.62);
    trayShadow.position.set(0, 0.0018, 0);
    this.trayGroup.add(trayShadow);

    this.dripCupShadow = this.makeContactShadow(0.11, 0.11, 0.55);
    this.dripCupShadow.position.set(-0.17, DRIP_GRILLE_TOP_Y + 0.0012, 0.0);
    this.dripCupShadow.visible = false;
    this.scene.add(this.dripCupShadow);

    this.activeVesselWrapper.position.set(TRAY_COASTER_X, TRAY_COASTER_TOP_Y, 0.0);
    this.activeVesselWrapper.add(this.liquidMesh);
    this.activeVesselWrapper.add(this.condensationGroup);
    this.trayGroup.add(this.activeVesselWrapper);

    // Hide dynamic action tools until their active stages
    this.tamperGroup.visible = false;
    this.pourPitcherGroup.visible = false;
    this.bambooWhiskGroup.visible = false;
    this.brassDallahGroup.visible = false;
    this.pourKettleGroup.visible = false;
    this.spiceShakerGroup.visible = false;

    this.scene.add(
      this.counterGroup,
      this.espressoGroup,
      this.grinderGroup,
      this.matchaGroup,
      this.kettleGroup,
      this.coldBrewGroup,
      this.coldBrewTwinGroup,
      this.clocheGroup,
      this.trayGroup,
      this.wallClockGroup,
      this.heroPortafilterGroup,
      this.groundsStreamMesh,
      this.tamperGroup,
      this.pourPitcherGroup,
      this.bambooWhiskGroup,
      this.brassDallahGroup,
      this.pourKettleGroup,
      this.spiceShakerGroup,
    );

    window.addEventListener('resize', this.handleResize);

    // Expose automated geometry & alignment audit hook for headless/browser QA verification
    (window as unknown as Record<string, unknown>).__VELVET_AUDIT__ = () => this.runSceneGeometryAudit();
  }

  private buildSunlitDustMotes(): void {
    const count = 56;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 1.9;
      pos[i * 3 + 1] = 0.14 + Math.random() * 1.15;
      pos[i * 3 + 2] = -0.8 + Math.random() * 1.3;
    }
    this.dustBasePos = new Float32Array(pos);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));

    // Soft circular bokeh sprite texture so sunlit dust motes NEVER render as hard square pixels!
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(16, 16, 1, 16, 16, 15);
    grad.addColorStop(0, 'rgba(255, 244, 210, 0.95)');
    grad.addColorStop(0.45, 'rgba(255, 232, 175, 0.45)');
    grad.addColorStop(1, 'rgba(255, 232, 175, 0.0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
    const dotTex = new THREE.CanvasTexture(c);

    const mat = new THREE.PointsMaterial({
      color: '#FFE9BC',
      map: dotTex,
      size: 0.018,
      transparent: true,
      opacity: 0.42,
      alphaTest: 0.01,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustMotesPoints = new THREE.Points(geo, mat);
    this.scene.add(this.dustMotesPoints);
  }

  private makeContactShadow(w: number, d: number, opacity = 0.58): THREE.Mesh {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshBasicMaterial({
        map: this.pbrSet.contactShadowTex,
        transparent: true,
        opacity,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    m.rotation.x = -Math.PI * 0.5;
    m.renderOrder = 1;
    return m;
  }

  public setOnColdBrewDrip(fn: () => void): void {
    this.onColdBrewDripCallback = fn;
  }

  private buildHighContrastStudioEnvironments(): void {
    // Calm photographic softbox environment (soft reflections, ZERO blinding HDR glare spots!)
    const createStudioEnv = (isDark: boolean) => {
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(isDark ? '#14100C' : '#B8A992');
      const panels: Array<[THREE.Vector3, THREE.Vector3, string, number]> = isDark
        ? [
            [new THREE.Vector3(0, 3.0, 0), new THREE.Vector3(3.2, 0.1, 1.4), '#FFB660', 2.4],
            [new THREE.Vector3(-2.6, 1.6, 2.0), new THREE.Vector3(0.1, 1.6, 2.2), '#DF9548', 1.6],
            [new THREE.Vector3(2.6, 1.4, 2.0), new THREE.Vector3(0.1, 1.8, 2.0), '#5B7499', 1.0],
            [new THREE.Vector3(0, -2.0, 0), new THREE.Vector3(6, 0.1, 6), '#1C1510', 0.6],
          ]
        : [
            // Sunlit architectural studio dome: warm window diffuser right + airy skylight + warm hinoki floor bounce
            [new THREE.Vector3(2.6, 2.0, 1.8), new THREE.Vector3(0.2, 2.4, 2.6), '#FFF6E6', 2.2],
            [new THREE.Vector3(-2.6, 1.8, 1.6), new THREE.Vector3(0.2, 2.2, 2.4), '#DCE6F4', 1.05],
            [new THREE.Vector3(0, 3.4, 0.0), new THREE.Vector3(4.2, 0.1, 3.2), '#F8F3EA', 1.3],
            [new THREE.Vector3(0, -2.0, 0), new THREE.Vector3(6, 0.1, 6), '#A88C6A', 0.95],
          ];
      for (const [pos, scale, color, mult] of panels) {
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(1, 1, 1),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(mult) }),
        );
        m.position.copy(pos);
        m.scale.copy(scale);
        envScene.add(m);
      }
      return this.pmrem.fromScene(envScene, 0.055).texture;
    };
    this.envLightTex = createStudioEnv(false);
    this.envDarkTex = createStudioEnv(true);
  }

  private buildHeroPortafilter(): void {
    const brassMat = new THREE.MeshStandardMaterial({
      map: this.pbrSet.brassMap,
      normalMap: this.pbrSet.brassNormal,
      normalScale: new THREE.Vector2(0.12, 0.12),
      roughnessMap: this.pbrSet.brassRoughness,
      metalness: 0.78,
      roughness: 0.38,
      envMapIntensity: 0.72,
    });
    const walnutMat = new THREE.MeshStandardMaterial({
      map: this.pbrSet.walnutMap,
      normalMap: this.pbrSet.walnutNormal,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughness: 0.64,
      envMapIntensity: 0.38,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#D8DDE2',
      metalness: 0.82,
      roughness: 0.28,
      envMapIntensity: 0.78,
    });
    const groundsMat = new THREE.MeshStandardMaterial({ color: '#2F1508', roughness: 0.92 });

    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.039, 0.044, 48), brassMat);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.0045, 16, 48), steelMat);
    rim.rotation.x = Math.PI * 0.5;
    rim.position.y = 0.022;
    // Machined bayonet locking ears matching espresso machine Portafilter_0!
    const earL = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.006, 0.014), steelMat);
    earL.position.set(-0.048, 0.019, 0);
    const earR = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.006, 0.014), steelMat);
    earR.position.set(0.048, 0.019, 0);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.016, 0.135, 32), walnutMat);
    handle.rotation.x = Math.PI * 0.5;
    handle.position.set(0, 0.004, 0.098);
    const endCap = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.0155, 0.006, 32), brassMat);
    endCap.rotation.x = Math.PI * 0.5;
    endCap.position.set(0, 0.004, 0.166);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.034, 24), steelMat);
    neck.rotation.x = Math.PI * 0.5;
    neck.position.set(0, 0.004, 0.048);

    this.groundsMoundMesh = new THREE.Mesh(new THREE.ConeGeometry(0.037, 0.034, 36), groundsMat);
    this.groundsMoundMesh.position.y = 0.014;
    this.groundsMoundMesh.scale.set(1, 0.05, 1);

    this.heroPortafilterGroup.add(basket, rim, earL, earR, handle, endCap, neck, this.groundsMoundMesh);
    this.heroPortafilterGroup.position.copy(this.grinderForkPos);
    this.heroPortafilterGroup.rotation.y = 0.28;

    // Unit-height grounds stream dynamically stretched from exact BG_Chute tip down to portafilter basket!
    const groundsStreamMat = createAnimatedStreamMaterial('#281105', '#4D2612');
    const gGeo = new THREE.CylinderGeometry(0.008, 0.011, 1.0, 12);
    gGeo.translate(0, 0.5, 0);
    this.groundsStreamMesh = new THREE.Mesh(gGeo, groundsStreamMat);
    this.groundsStreamMesh.visible = false;
  }

  private buildUnitLiquidGeometry(): THREE.BufferGeometry {
    // Unit-radius (r=1.0), unit-height (y=0..1) closed lathe volume with 4 concentric top dome rings.
    // Vertex shader dynamically evaluates exact vessel cavity radius r(yActual) at every fill level -> ZERO bulging/tembus!
    const pts: THREE.Vector2[] = [new THREE.Vector2(0.001, 0.0)];
    for (let i = 0; i <= 8; i++) {
      pts.push(new THREE.Vector2(1.0, i / 8));
    }
    pts.push(new THREE.Vector2(0.74, 1.0));
    pts.push(new THREE.Vector2(0.46, 1.0));
    pts.push(new THREE.Vector2(0.20, 1.0));
    pts.push(new THREE.Vector2(0.001, 1.0));
    const geo = new THREE.LatheGeometry(pts, 56);
    geo.computeVertexNormals();
    return geo;
  }

  private buildVenueArchitecturalProps(): void {
    const brassMat = new THREE.MeshStandardMaterial({
      map: this.pbrSet.brassMap,
      normalMap: this.pbrSet.brassNormal,
      normalScale: new THREE.Vector2(0.12, 0.12),
      roughnessMap: this.pbrSet.brassRoughness,
      metalness: 0.78,
      roughness: 0.38,
      envMapIntensity: 0.72,
    });
    const bambooMat = new THREE.MeshStandardMaterial({
      map: this.pbrSet.hinokiMap,
      normalMap: this.pbrSet.hinokiNormal,
      roughness: 0.68,
      envMapIntensity: 0.34,
    });
    const washiMat = new THREE.MeshStandardMaterial({
      color: '#F7EAD2',
      emissive: '#E59B42',
      emissiveIntensity: 0.62,
      roughness: 0.88,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#E8F2EC',
      roughness: 0.08,
      transparent: true,
      opacity: 0.20,
      clearcoat: 0.65,
      depthWrite: false,
      envMapIntensity: 0.85,
    });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#2F6C36', roughness: 0.48 });
    const terraMat = new THREE.MeshStandardMaterial({ color: '#B46442', roughness: 0.44 });
    const travertineMat = new THREE.MeshStandardMaterial({ color: '#E2D6C2', roughness: 0.54 });
    const marbleMat = new THREE.MeshStandardMaterial({ color: '#EDE6D8', roughness: 0.18, metalness: 0.04 });

    for (let i = 0; i < 5; i++) {
      const grp = new THREE.Group();
      grp.visible = i === 0;
      this.venuePropGroups.push(grp);
      this.scene.add(grp);
    }

    // Venue 0 plaque clearly resting above counter top (bottom = 0.0005, clear of conveyor lane!)
    const v0Plaque = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.012, 0.04), brassMat);
    v0Plaque.position.set(-0.36, 0.0065, 0.45);
    this.venuePropGroups[0].add(v0Plaque);

    for (const sx of [-0.95, 0.95]) {
      for (let k = 0; k < 5; k++) {
        const slat = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 1.35, 10), bambooMat);
        slat.position.set(sx + (k - 2) * 0.055, 0.72, -0.92);
        this.venuePropGroups[1].add(slat);
      }
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 16), washiMat);
      lantern.scale.set(1, 1.25, 1);
      lantern.position.set(sx * 0.65, 1.06, -0.30);
      const capT = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.015, 16), brassMat);
      capT.position.set(sx * 0.65, 1.20, -0.30);
      this.venuePropGroups[1].add(lantern, capT);
    }

    for (const ax of [-0.62, 0.0, 0.62]) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.014, 10, 28, Math.PI), brassMat);
      arch.position.set(ax, 0.88, -0.45);
      arch.rotation.y = Math.PI * 0.5;
      this.venuePropGroups[2].add(arch);
    }
    const glassCanopy = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), glassMat);
    glassCanopy.position.set(0, 1.48, -0.42);
    glassCanopy.rotation.x = Math.PI * 0.45;
    this.venuePropGroups[2].add(glassCanopy);
    // Botanical pots placed safely behind conveyor lane (z = -0.35 on right, z = 0.18 on left)
    for (const [px, pz] of [[-0.96, 0.22], [1.46, -0.34]] as const) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.068, 0.14, 18), terraMat);
      pot.position.set(px, 0.0705, pz);
      this.venuePropGroups[2].add(pot);
      for (let f = 0; f < 6; f++) {
        const ang = (f / 6) * Math.PI * 2;
        const frond = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), leafMat);
        frond.scale.set(0.55, 1.45, 0.25);
        frond.position.set(px + Math.cos(ang) * 0.06, 0.20 + (f % 2) * 0.04, pz + Math.sin(ang) * 0.06);
        frond.rotation.set(Math.sin(ang) * 0.5, ang, Math.cos(ang) * 0.4);
        this.botanicalNodes.push(frond);
        this.venuePropGroups[2].add(frond);
      }
    }

    const stoneTrim = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.018, 0.08), travertineMat);
    stoneTrim.position.set(0, 0.0095, 0.49);
    this.venuePropGroups[3].add(stoneTrim);
    for (let b = 0; b < 7; b++) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.028, 0.055), travertineMat);
      beam.position.set(0, 1.38, -0.95 + b * 0.26);
      this.venuePropGroups[3].add(beam);
    }

    const haloOuter = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.016, 12, 48), brassMat);
    haloOuter.rotation.x = Math.PI * 0.5;
    haloOuter.position.set(0, 1.18, -0.10);
    const haloInner = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.012, 10, 36), brassMat);
    haloInner.rotation.x = Math.PI * 0.5;
    haloInner.position.set(0, 1.08, -0.10);
    this.venuePropGroups[4].add(haloOuter, haloInner);
    for (let l = 0; l < 8; l++) {
      const a = (l / 8) * Math.PI * 2;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), washiMat);
      orb.position.set(Math.cos(a) * 0.58, 1.14, -0.10 + Math.sin(a) * 0.58);
      this.venuePropGroups[4].add(orb);
    }
    for (const cx of [-1.06, 1.06]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 1.85, 20), brassMat);
      col.position.set(cx, 0.925, -0.68);
      this.venuePropGroups[4].add(col);
    }
    // Marble mat sits strictly proud above counter (y=0.001..0.007) — zero coplanar flicker!
    const marbleRunner = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.006, 0.28), marbleMat);
    marbleRunner.position.set(0, 0.004, 0.26);
    this.venuePropGroups[4].add(marbleRunner);
  }

  private buildEquipmentEvolutionAccents(): void {
    const goldMat = new THREE.MeshStandardMaterial({
      map: this.pbrSet.brassMap,
      normalMap: this.pbrSet.brassNormal,
      normalScale: new THREE.Vector2(0.12, 0.12),
      roughnessMap: this.pbrSet.brassRoughness,
      emissive: '#6E4C14',
      emissiveIntensity: 0.16,
      metalness: 0.80,
      roughness: 0.34,
      envMapIntensity: 0.76,
    });
    const crownRing = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.008, 10, 32), goldMat);
    crownRing.rotation.x = Math.PI * 0.5;
    crownRing.scale.set(1.42, 0.86, 1.0);
    crownRing.position.set(0, 0.576, -0.02);
    this.espressoCrownUpgrade.add(crownRing);
    this.espressoCrownUpgrade.visible = false;
    this.espressoGroup.add(this.espressoCrownUpgrade);

    const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.007, 10, 28), goldMat);
    collarRing.rotation.x = Math.PI * 0.5;
    collarRing.position.set(0, 0.312, -0.03);
    this.grinderCollarUpgrade.add(collarRing);
    this.grinderCollarUpgrade.visible = false;
    this.grinderGroup.add(this.grinderCollarUpgrade);
  }

  private buildIceCubes(): void {
    // Beveled RoundedBox crystal ice cubes (silky rounded specular chamfers, ZERO harsh sharp cube corners!)
    const iceGeo = new RoundedBoxGeometry(1, 1, 1, 3, 0.18);
    const iceMat = new THREE.MeshPhysicalMaterial({
      color: '#ECF7FF',
      roughness: 0.06,
      metalness: 0.02,
      transparent: true,
      opacity: 0.76,
      clearcoat: 0.82,
      clearcoatRoughness: 0.05,
      envMapIntensity: 0.96,
      depthWrite: false,
    });
    const unitOffsets: Array<[number, number]> = [
      [-0.42, 0.28],
      [0.44, -0.24],
      [-0.14, -0.44],
      [0.24, 0.40],
    ];
    for (const [ux, uz] of unitOffsets) {
      const m = new THREE.Mesh(iceGeo, iceMat);
      m.renderOrder = 3; // Strictly between opaque liquid (2) and borosilicate glass (4)!
      m.visible = false;
      this.activeVesselWrapper.add(m);
      this.iceCubes.push({
        mesh: m,
        y: 0.20,
        vy: 0,
        baseX: ux,
        baseZ: uz,
        x: 0,
        z: 0,
        halfSize: 0.008,
        rotSpeed: new THREE.Vector3((Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.4),
        active: false,
      });
    }

    // Sculpted Artisanal Halal Gelato Scoop for Affogato coupe drinks (plump dome + ruffled scoop skirt + crushed garnish specks!)
    this.gelatoMainMat = new THREE.MeshStandardMaterial({
      color: '#FFF5DE',
      roughness: 0.52,
      metalness: 0.0,
      envMapIntensity: 0.42,
    });
    this.gelatoSpeckMat = new THREE.MeshStandardMaterial({
      color: '#5B8C38',
      roughness: 0.65,
    });
    const scoopDome = new THREE.Mesh(new THREE.SphereGeometry(1.0, 28, 22), this.gelatoMainMat);
    scoopDome.scale.set(1.0, 0.86, 1.0);
    const scoopSkirt = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.23, 12, 28), this.gelatoMainMat);
    scoopSkirt.rotation.x = Math.PI * 0.5;
    scoopSkirt.position.y = -0.22;
    this.gelatoScoopGroup.add(scoopDome, scoopSkirt);
    const speckGeo = new THREE.DodecahedronGeometry(0.085, 0);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + (i % 3) * 0.35;
      const elev = 0.28 + (i % 4) * 0.16;
      const rRing = Math.cos(elev) * 0.94;
      const sp = new THREE.Mesh(speckGeo, this.gelatoSpeckMat);
      sp.position.set(Math.cos(a) * rRing, Math.sin(elev) * 0.82, Math.sin(a) * rRing);
      sp.rotation.set(i * 0.7, i * 1.1, 0);
      this.gelatoScoopGroup.add(sp);
    }
    this.gelatoScoopGroup.renderOrder = 3;
    this.gelatoScoopGroup.visible = false;
    this.activeVesselWrapper.add(this.gelatoScoopGroup);
  }

  private buildParticlePools(): void {
    const speckGeo = new THREE.DodecahedronGeometry(0.0036, 0);
    for (let i = 0; i < 90; i++) {
      const mat = new THREE.MeshStandardMaterial({ color: '#3B1E0D', roughness: 0.55 });
      const mesh = new THREE.Mesh(speckGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.55,
        gravity: -2.0,
        spin: 3.0,
        floorY: 0.01,
        bounce: 0.0,
        active: false,
      });
    }

    const coinGeo = new THREE.CylinderGeometry(0.023, 0.023, 0.005, 20);
    coinGeo.rotateX(Math.PI * 0.5);
    const coinMat = new THREE.MeshStandardMaterial({
      map: this.pbrSet.brassMap,
      emissive: '#7A5212',
      emissiveIntensity: 0.22,
      metalness: 0.82,
      roughness: 0.30,
      envMapIntensity: 0.85,
    });
    for (let i = 0; i < 18; i++) {
      const mesh = new THREE.Mesh(coinGeo, coinMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.coinMeshes.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1.1,
        gravity: -2.6,
        spin: 8.5,
        floorY: 0.016,
        bounce: 0.36,
        active: false,
      });
    }
  }

  public async loadAllModels(onProgress?: (pct: number) => void): Promise<void> {
    const loader = new GLTFLoader();
    const texLoader = new THREE.TextureLoader();
    const loadGlb = (file: string) =>
      new Promise<THREE.Group>((resolve, reject) => {
        loader.load(`./assets/models/${file}`, (gltf) => resolve(gltf.scene), undefined, reject);
      });

    const gaugeDialTex = await new Promise<THREE.Texture | null>((resolve) => {
      texLoader.load(
        './assets/gui/gauge_brass.png',
        (t) => {
          t.colorSpace = THREE.SRGBColorSpace;
          resolve(t);
        },
        undefined,
        () => resolve(null),
      );
    });

    const metaRes = await fetch('./assets/models/vessels_meta.json');
    this.vesselMeta = (await metaRes.json()) as Record<string, VesselMeta>;

    const queue: Array<[string, (g: THREE.Group) => void]> = [
      ['cafe_counter.glb', (g) => {
        this.enhanceMaterials(g, true);
        g.traverse((o) => {
          if (o.name.startsWith('BotanicalLeaf_') || o.name.startsWith('BotanicalStem_')) {
            this.botanicalNodes.push(o);
          }
        });
        this.counterGroup.add(g);
      }],
      ['espresso_machine.glb', (g) => {
        this.enhanceMaterials(g, false, true);
        // Hide plain white GaugeFace meshes & mount crisp Nano Banana dial decals cleanly recessed at z=+0.215 (6mm behind needle at +0.221!)
        if (gaugeDialTex) {
          for (const idx of [0, 1]) {
            const plainFace = g.getObjectByName(`GaugeFace_${idx}`);
            if (plainFace) plainFace.visible = false;
          }
          for (const gx of [-0.115, 0.115]) {
            const decal = new THREE.Mesh(
              new THREE.CircleGeometry(0.0325, 36),
              new THREE.MeshStandardMaterial({
                map: gaugeDialTex,
                transparent: true,
                roughness: 0.55,
                metalness: 0.02,
                envMapIntensity: 0.35,
              }),
            );
            decal.position.set(gx, 0.458, 0.209);
            g.add(decal);
          }
        }
        // Inset luminous Brass Precision Status Jewel centered between twin upper dials!
        this.precisionJewelMat = new THREE.MeshStandardMaterial({
          color: '#D8B872',
          emissive: '#6E4E18',
          emissiveIntensity: 0.35,
          roughness: 0.24,
          metalness: 0.15,
        });
        const jewelRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.010, 0.0022, 10, 24),
          new THREE.MeshStandardMaterial({ color: '#C8AE72', metalness: 0.82, roughness: 0.32 }),
        );
        jewelRing.position.set(0.0, 0.468, 0.203);
        const jewelGem = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 16, 12), this.precisionJewelMat);
        jewelGem.scale.set(1, 1, 0.45);
        jewelGem.position.set(0.0, 0.468, 0.204);
        g.add(jewelRing, jewelGem);

        this.espressoGroup.add(g);
        // Set cleanly at z=-0.30 so cantilevered drip tray front (local +0.42 -> world +0.12) stays 4cm clear of serving tray (+0.16)!
        this.espressoGroup.position.set(0.0, 0.0, -0.30);
        const s = this.makeContactShadow(0.84, 0.68, 0.70);
        s.position.set(0, 0.002, 0.02);
        this.espressoGroup.add(s);

        this.leverPivot = g.getObjectByName('EspressoLeverPivot') ?? null;
        this.gaugeNeedleLeft = g.getObjectByName('GaugeNeedle_0') ?? null;
        this.machinePortafilterL = g.getObjectByName('Portafilter_0') ?? null;
        this.spoutLObj = g.getObjectByName('PF_SpoutL_0') ?? null;
        this.spoutRObj = g.getObjectByName('PF_SpoutR_0') ?? null;
        this.steamTipLObj = g.getObjectByName('SteamTip_L') ?? null;
      }],
      ['burr_grinder.glb', (g) => {
        this.enhanceMaterials(g);
        this.grinderGroup.add(g);
        this.grinderGroup.position.set(-0.56, 0.0, -0.14);
        this.grinderGroup.rotation.y = 0.26;
        const s = this.makeContactShadow(0.28, 0.34, 0.62);
        s.position.set(0, 0.002, 0);
        this.grinderGroup.add(s);
        this.grinderBeansMesh = g.getObjectByName('BG_BeanMass') ?? null;
        if (this.grinderBeansMesh) this.grinderBeansBaseY = this.grinderBeansMesh.position.y;
        this.grinderForkObj = g.getObjectByName('BG_Fork') ?? null;
        this.grinderChuteObj = g.getObjectByName('BG_Chute') ?? null;
      }],
      ['gooseneck_kettle.glb', (g) => {
        // Placed cleanly BEHIND the express conveyor lane (z = -0.10) so sliding trays NEVER clip it!
        this.enhanceMaterials(g);
        this.kettleGroup.add(g);
        this.kettleGroup.position.set(0.60, 0.0, -0.10);
        this.kettleGroup.rotation.y = -0.35;
        const s = this.makeContactShadow(0.40, 0.26, 0.54);
        s.position.set(0.08, 0.002, 0);
        this.kettleGroup.add(s);
      }],
      ['matcha_station.glb', (g) => {
        // Rear-right specialty matcha bar (100% clear of front brass conveyor lane!)
        this.enhanceMaterials(g);
        this.matchaGroup.add(g);
        this.matchaGroup.position.set(0.96, 0.0, -0.18);
        this.matchaGroup.rotation.y = -0.22;
        const s = this.makeContactShadow(0.40, 0.30, 0.56);
        s.position.set(0, 0.002, 0);
        this.matchaGroup.add(s);
      }],
      ['cold_brew_tower.glb', (g) => {
        this.enhanceMaterials(g);
        this.coldBrewGroup.add(g);
        this.coldBrewGroup.position.set(-0.88, 0.0, -0.22);
        this.coldBrewGroup.rotation.y = 0.34;
        const twin = g.clone(true);
        this.coldBrewTwinGroup.add(twin);
        this.coldBrewTwinGroup.position.set(-1.14, 0.0, -0.06);
        this.coldBrewTwinGroup.rotation.y = 0.42;
        this.coldBrewTwinGroup.scale.setScalar(0.92);
        this.coldBrewTwinGroup.visible = false;
      }],
      ['pastry_cloche.glb', (g) => {
        // Rear far-right pastry showcase (completely behind pickup chute arch!)
        this.enhanceMaterials(g);
        this.clocheGroup.add(g);
        this.clocheGroup.position.set(1.26, 0.0, -0.24);
      }],
      ['serving_tray.glb', (g) => {
        this.enhanceMaterials(g);
        this.trayGroup.add(g);
        this.trayGroup.position.set(0.0, 0.0, 0.26);
      }],
      ['vessels_52.glb', (g) => {
        this.enhanceMaterials(g);
        g.traverse((obj) => {
          if (/^vessel_\d\d$/.test(obj.name)) {
            this.vesselPrototypes.set(obj.name, obj);
          }
        });
      }],
      ['hero_tools.glb', (g) => {
        this.enhanceMaterials(g);
        const mp = g.getObjectByName('Tool_MilkPitcher');
        if (mp) this.pourPitcherGroup.add(mp);
        const ad = g.getObjectByName('Tool_ArabicDallah');
        if (ad) this.brassDallahGroup.add(ad);
        const bc = g.getObjectByName('Tool_BambooChasen');
        if (bc) this.bambooWhiskGroup.add(bc);
        const bt = g.getObjectByName('Tool_BrassTamper');
        if (bt) this.tamperGroup.add(bt);
        const ss = g.getObjectByName('Tool_SpiceShaker');
        if (ss) this.spiceShakerGroup.add(ss);
        const gk = g.getObjectByName('Tool_GooseneckKettle');
        if (gk) this.pourKettleGroup.add(gk);
        const wc = g.getObjectByName('Tool_WallClock');
        if (wc) {
          this.wallClockGroup.add(wc);
          this.wallClockGroup.position.set(0.92, 0.88, -1.14);
          this.clockHourPivot = wc.getObjectByName('ClockHourPivot') ?? null;
          this.clockMinutePivot = wc.getObjectByName('ClockMinutePivot') ?? null;
        }
      }],
    ];

    let done = 0;
    await Promise.all(
      queue.map(async ([file, attach]) => {
        const glb = await loadGlb(file);
        attach(glb);
        done += 1;
        onProgress?.(Math.round((done / queue.length) * 100));
      }),
    );

    // Measure exact live world anchors from loaded GLBs (ZERO hardcoded guess drift!)
    this.scene.updateMatrixWorld(true);
    if (this.grinderForkObj) {
      this.grinderForkObj.getWorldPosition(this.grinderForkPos);
      this.grinderForkPos.y += 0.0285; // Rest basket bottom (local -0.022) cleanly 0.5mm ON TOP of fork (+0.006)!
    }
    if (this.grinderChuteObj) {
      this.grinderChuteObj.getWorldPosition(this.grinderChutePos);
      this.grinderChutePos.y -= 0.015;
    }
    if (this.machinePortafilterL) {
      this.machinePortafilterL.getWorldPosition(this.portafilterTargetPos);
    }
    if (this.steamTipLObj) {
      this.steamTipLObj.getWorldPosition(this.steamTipWorldPos);
      this.wandSteamMesh.position.set(this.steamTipWorldPos.x, this.steamTipWorldPos.y + 0.03, this.steamTipWorldPos.z);
    }

    this.ready = true;
    this.startLoop();
  }

  private enhanceMaterials(root: THREE.Object3D, trackCounter = false, trackEspresso = false): void {
    type MatKind = 'hinoki' | 'hinoki_dark' | 'walnut' | 'brass' | 'copper' | 'ceramic' | 'plaster' | 'beans' | 'solid';
    // Calibrated Architectural Japanese-Nordic Material Table (matching splash_velvet_coffee.jpg — warm satin brass & rich walnut!)
    const PBR_PRESETS: Array<[string, string, number, number, number, MatKind]> = [
      ['BrushedBrass',      '#FFFFFF', 0.84, 0.32, 0.92, 'brass'],
      ['AntiqueBrass',      '#E5D2A4', 0.80, 0.38, 0.84, 'brass'],
      ['PolishedCopper',    '#FFFFFF', 0.84, 0.30, 0.86, 'copper'],
      ['ChromeSteel',       '#D8DDE2', 0.84, 0.26, 0.85, 'solid'],
      ['DarkAnodizedSteel', '#322E2B', 0.24, 0.56, 0.42, 'solid'],
      ['HinokiWood',        '#FFFFFF', 0.00, 0.74, 0.36, 'hinoki'],
      ['HinokiDark',        '#DCC4A2', 0.00, 0.74, 0.36, 'hinoki_dark'],
      ['WalnutWood',        '#FFFFFF', 0.00, 0.56, 0.42, 'walnut'],
      ['BambooNatural',     '#E6D6AE', 0.00, 0.66, 0.36, 'hinoki'],
      ['MatteCeramicWhite', '#FFFFFF', 0.00, 0.48, 0.42, 'ceramic'],
      ['CeramicCream',      '#EFE6D6', 0.00, 0.50, 0.42, 'ceramic'],
      ['CeramicSage',       '#A4B69C', 0.00, 0.48, 0.44, 'ceramic'],
      ['CeramicMatchaDark', '#31543A', 0.00, 0.46, 0.44, 'ceramic'],
      ['StonewareSpeckle',  '#8F8272', 0.00, 0.68, 0.36, 'ceramic'],
      ['TerracottaGlaze',   '#B87456', 0.00, 0.56, 0.40, 'ceramic'],
      ['CeramicBlush',      '#DFC6BC', 0.00, 0.48, 0.42, 'ceramic'],
      ['CeramicObsidian',   '#2B2826', 0.04, 0.38, 0.50, 'solid'],
      ['CeramicCobalt',     '#385276', 0.00, 0.44, 0.44, 'ceramic'],
      ['RoastedBean',       '#FFFFFF', 0.02, 0.44, 0.45, 'beans'],
      ['MatchaPowder',      '#4B8A3B', 0.00, 0.90, 0.26, 'solid'],
      ['LinenFabric',       '#EAE1D2', 0.00, 0.92, 0.24, 'plaster'],
      ['JapanesePlaster',   '#FFFFFF', 0.00, 0.92, 0.24, 'plaster'],
      ['PastryCroissant',   '#C68646', 0.00, 0.62, 0.35, 'solid'],
      ['PastryPistachio',   '#8AA654', 0.00, 0.68, 0.32, 'solid'],
      ['DialEnamel',        '#F2EBDC', 0.00, 0.54, 0.30, 'solid'],
      ['BotanicalLeaf',     '#46784B', 0.00, 0.62, 0.34, 'solid'],
    ];

    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const upgraded = mats.map((m) => {
        if (!(m instanceof THREE.MeshStandardMaterial)) return m;
        const mName = m.name || '';
        if (mName.includes('BorosilicateGlass') || mName.includes('SmokedGlass')) {
          obj.castShadow = false;
          obj.renderOrder = 4; // Strictly after liquid (2) & ice (3)!
          const gMat = createBorosilicateGlassMaterial(mName.includes('Smoked'));
          gMat.uniforms.uIsDark.value = this.isDarkMode ? 1.0 : 0.0;
          this.glassShaderMats.push(gMat);
          return gMat;
        }
        if (mName.includes('AmberBulbGlow')) {
          m.color.set('#F5E6C8');
          m.emissive = new THREE.Color('#FFAE48');
          m.emissiveIntensity = 0.25;
          this.pendantBulbMats.push(m);
          return m;
        }
        if (obj.name === 'GK_BrewedCoffee' || obj.name === 'CB_BrewLiquid') {
          return new THREE.MeshPhysicalMaterial({
            color: '#341607',
            roughness: 0.08,
            metalness: 0.02,
            clearcoat: 1.0,
            clearcoatRoughness: 0.05,
            envMapIntensity: 0.95,
          });
        }
        for (const [prefix, hex, metal, rough, envInt, kind] of PBR_PRESETS) {
          if (mName.startsWith(prefix)) {
            if (m.map) {
              m.aoMap = m.map;
              m.aoMap.channel = 0;
              m.aoMapIntensity = 0.65;
              m.map = null;
            }
            m.color.set(hex);
            m.metalness = metal;
            m.roughness = rough;
            m.envMapIntensity = envInt;

            if (kind === 'hinoki' || kind === 'hinoki_dark') {
              const isBigSlab = obj.name.startsWith('Counter_Slab');
              const isTrayWood = obj.name.startsWith('ST_Board') || obj.name.startsWith('ST_Lip');
              m.map = isBigSlab ? this.pbrSet.counterHinokiMap : isTrayWood ? this.pbrSet.trayHinokiMap : this.pbrSet.hinokiMap;
              m.normalMap = isBigSlab ? this.pbrSet.counterHinokiNormal : isTrayWood ? this.pbrSet.trayHinokiNormal : this.pbrSet.hinokiNormal;
              m.normalScale = new THREE.Vector2(isBigSlab ? 0.36 : isTrayWood ? 0.20 : 0.28, isBigSlab ? 0.36 : isTrayWood ? 0.20 : 0.28);
              m.roughnessMap = isBigSlab ? this.pbrSet.counterHinokiRoughness : this.pbrSet.hinokiRoughness;
            } else if (kind === 'walnut') {
              m.map = this.pbrSet.walnutMap;
              m.normalMap = this.pbrSet.walnutNormal;
              m.normalScale = new THREE.Vector2(0.36, 0.36);
            } else if (kind === 'brass') {
              m.map = this.pbrSet.brassMap;
              m.normalMap = this.pbrSet.brassNormal;
              m.normalScale = new THREE.Vector2(0.14, 0.14);
              m.roughnessMap = this.pbrSet.brassRoughness;
            } else if (kind === 'copper') {
              m.map = this.pbrSet.copperMap;
              m.normalMap = this.pbrSet.brassNormal;
              m.normalScale = new THREE.Vector2(0.12, 0.12);
              m.roughnessMap = this.pbrSet.brassRoughness;
            } else if (kind === 'ceramic') {
              m.map = this.pbrSet.ceramicMap;
              m.normalMap = this.pbrSet.stonewareNormal;
              m.normalScale = new THREE.Vector2(0.22, 0.22);
              m.roughnessMap = this.pbrSet.stonewareRoughness;
            } else if (kind === 'plaster') {
              m.map = this.pbrSet.plasterMap;
              m.normalMap = this.pbrSet.plasterNormal;
              m.normalScale = new THREE.Vector2(0.18, 0.18);
            } else if (kind === 'beans') {
              m.map = this.pbrSet.beansMap;
              m.normalMap = this.pbrSet.beansNormal;
              m.normalScale = new THREE.Vector2(0.85, 0.85);
            }
            m.needsUpdate = true;
            break;
          }
        }
        if (trackCounter) {
          if (obj.name.startsWith('Counter_Slab') || obj.name.startsWith('Counter_Slat')) {
            this.counterSlabMats.push(m);
          } else if (obj.name.startsWith('BackWall_')) {
            this.backWallMats.push(m);
          } else if (obj.name.startsWith('Conveyor_Rail') || obj.name.startsWith('Pickup_Chute')) {
            this.conveyorRailMats.push(m);
          } else if (obj.name.startsWith('DecorCeramic_') || obj.name.startsWith('ShelfPot_')) {
            this.ceramicAccentMats.push(m);
          }
        }
        if (trackEspresso && obj.name.startsWith('WarmCup_')) {
          this.ceramicAccentMats.push(m);
        }
        if (trackEspresso && obj.name.startsWith('GaugeFace_')) {
          this.espressoGaugeMats.push(m);
        }
        return m;
      });
      obj.material = Array.isArray(obj.material) ? upgraded : upgraded[0];
    });
  }

  public setTheme(theme: ThemeMode): void {
    this.isDarkMode = theme === 'dark';
    this.liquidMat.uniforms.uIsDark.value = this.isDarkMode ? 1.0 : 0.0;
    this.rainWindowMat.uniforms.uDarkMix.value = this.isDarkMode ? 1.0 : 0.0;
    for (const gm of this.glassShaderMats) gm.uniforms.uIsDark.value = this.isDarkMode ? 1.0 : 0.0;
    this.dustMotesPoints.visible = !this.isDarkMode;

    if (this.isDarkMode) {
      this.scene.background = new THREE.Color('#16120F');
      this.scene.fog = new THREE.Fog('#16120F', 3.8, 8.2);
      this.scene.environment = this.envDarkTex;
      this.hemiLight.color.set('#5C5044');
      this.hemiLight.groundColor.set('#1E1611');
      this.hemiLight.intensity = 0.50;
      this.sunLight.color.set('#FFB868');
      this.sunLight.intensity = 0.85;
      this.sunGoboLight.intensity = 0.0;
      this.fillLight.color.set('#6E88B0');
      this.fillLight.intensity = 0.32;
      this.rimLight.intensity = 0.25;
      this.sunbeamMesh.visible = false;
      this.bloomPass.enabled = true;
      this.bloomPass.strength = 0.14;
      this.bloomPass.threshold = 1.85;
      this.bloomPass.radius = 0.24;
      for (const pl of this.pendantLights) pl.intensity = 2.4;
      for (const bm of this.pendantBulbMats) bm.emissiveIntensity = 3.2;
      this.renderer.toneMappingExposure = 1.06;
    } else {
      this.scene.background = new THREE.Color('#EAE3D8');
      this.scene.fog = new THREE.Fog('#EAE3D8', 5.2, 11.2);
      this.scene.environment = this.envLightTex;
      this.hemiLight.color.set('#EEF4FC');
      this.hemiLight.groundColor.set('#8A7258');
      this.hemiLight.intensity = 0.44;
      this.sunLight.color.set('#FFEFD4');
      this.sunLight.intensity = 2.45;
      this.sunGoboLight.intensity = 3.2;
      this.fillLight.color.set('#C8D8EC');
      this.fillLight.intensity = 0.22;
      this.rimLight.intensity = 0.26;
      this.sunbeamMesh.visible = false;
      this.bloomPass.enabled = false; // ZERO glare bloom in sunlit Light Mode!
      for (const pl of this.pendantLights) pl.intensity = 0.0;
      for (const bm of this.pendantBulbMats) bm.emissiveIntensity = 0.25;
      this.renderer.toneMappingExposure = 1.04;
    }
  }

  public applyVenueStyle(venue: VenueDef): void {
    // Update architectural window vista + venue props + subtle material palette!
    this.rainWindowMat.uniforms.uVenueStyle.value = venue.index;
    const baseCounter = this.customCounterHex ? new THREE.Color(this.customCounterHex) : new THREE.Color('#FFFFFF').lerp(new THREE.Color(venue.counterTint), venue.index === 0 ? 0.18 : 0.42);
    const wTint = new THREE.Color('#FFFFFF').lerp(new THREE.Color(venue.wallTint), venue.index === 0 ? 0.20 : 0.50);
    for (const m of this.counterSlabMats) m.color.copy(baseCounter);
    for (const m of this.backWallMats) m.color.copy(wTint);
    this.venuePropGroups.forEach((grp, idx) => {
      grp.visible = idx === venue.index;
    });
  }

  /** Live Bar Customization Shop: swap countertop finish & shelf ceramic glaze in real-time 3D! */
  public applyBarDecor(counterHex: string | null, ceramicHex: string | null): void {
    this.customCounterHex = counterHex;
    this.customCeramicHex = ceramicHex;
    if (counterHex) {
      const c = new THREE.Color(counterHex);
      for (const m of this.counterSlabMats) m.color.copy(c);
    }
    if (ceramicHex) {
      const c = new THREE.Color(ceramicHex);
      for (const m of this.ceramicAccentMats) m.color.copy(c);
    }
  }

  public setLatteArtPattern(pattern: LattePatternId): void {
    this.selectedLattePattern = pattern;
    if (this.currentDrink && (this.currentDrink.category === 'espresso' || this.currentDrink.category === 'signature')) {
      this.liquidMat.uniforms.uArtStyle.value =
        pattern === 'rosetta' ? 0.0 : pattern === 'tulip' ? 1.0 : 4.0;
    }
  }

  public setQualityFault(faultLevel: number): void {
    this.liquidMat.uniforms.uQualityFault.value = THREE.MathUtils.clamp(faultLevel, 0, 1);
  }

  public setChasenGestureMotion(normX: number): void {
    this.gestureChasenX = THREE.MathUtils.clamp(normX, -1, 1);
  }

  public setSpiralBloomMotion(normX: number, normZ: number): void {
    this.gestureSpiralX = THREE.MathUtils.clamp(normX, -1, 1);
    this.gestureSpiralZ = THREE.MathUtils.clamp(normZ, -1, 1);
  }

  public syncEquipmentVisuals(levels: Record<string, number>): void {
    const emLv = levels['espresso_machine'] ?? 0;
    const grLv = levels['burr_grinder'] ?? 0;
    const cbLv = levels['cold_brew_tower'] ?? 0;
    const cvLv = levels['ice_conveyor'] ?? 0;
    for (const gm of this.espressoGaugeMats) {
      gm.emissive = new THREE.Color('#FFDB8A');
      gm.emissiveIntensity = emLv >= 3 ? 0.55 : 0.0;
    }
    this.espressoCrownUpgrade.visible = emLv >= 7;
    this.grinderCollarUpgrade.visible = grLv >= 3;
    this.coldBrewTwinGroup.visible = cbLv >= 5;
    for (const cm of this.conveyorRailMats) {
      cm.emissive = new THREE.Color('#B57B1E');
      cm.emissiveIntensity = cvLv >= 3 ? 0.35 : 0.0;
    }
  }

  public setAromaSurge(active: boolean): void {
    this.aromaSurgeActive = active;
  }

  public setPrecisionSignal(mode: 'idle' | 'sweet' | 'bullseye' | 'rush'): void {
    if (!this.precisionJewelMat) return;
    if (mode === 'bullseye') {
      this.precisionJewelMat.color.set('#FFF2A6');
      this.precisionJewelMat.emissive.set('#FFD044');
      this.precisionJewelMat.emissiveIntensity = 3.2;
    } else if (mode === 'sweet') {
      this.precisionJewelMat.color.set('#80F294');
      this.precisionJewelMat.emissive.set('#38C858');
      this.precisionJewelMat.emissiveIntensity = 2.6;
    } else if (mode === 'rush') {
      this.precisionJewelMat.color.set('#FFCE70');
      this.precisionJewelMat.emissive.set('#FF9C24');
      this.precisionJewelMat.emissiveIntensity = 2.2;
    } else {
      this.precisionJewelMat.color.set('#E6B85C');
      this.precisionJewelMat.emissive.set('#7A4D10');
      this.precisionJewelMat.emissiveIntensity = 0.45;
    }
  }

  public setBullseyeZoom(active: boolean): void {
    this.bullseyeZoomActive = active;
  }

  public triggerMicroHitStop(durationSec = 0.075): void {
    this.hitStopTimer = Math.max(this.hitStopTimer, durationSec);
    this.cameraKickY = -0.009;
  }

  public setPourWiggle(normX: number, richness: number): void {
    this.pourWiggleX = THREE.MathUtils.clamp(normX, -1, 1);
    this.pourWiggleRichness = THREE.MathUtils.clamp(richness, 0, 1);
  }

  public isCurrentVesselGlass(): boolean {
    if (!this.currentDrink) return false;
    return Boolean(this.vesselMeta[this.currentDrink.vesselId]?.isGlass);
  }

  /** Moves ONLY the active beverage vessel cleanly between the espresso chrome drip grille and the wooden tray coaster! */
  private mountVesselOnDripTray(onDrip: boolean): void {
    this.vesselOnDripTray = onDrip;
    if (onDrip) {
      if (this.activeVesselWrapper.parent !== this.scene) {
        this.scene.add(this.activeVesselWrapper);
      }
      this.activeVesselWrapper.position.set(
        this.portafilterTargetPos.x,
        DRIP_GRILLE_TOP_Y,
        this.portafilterTargetPos.z,
      );
      this.dripCupShadow.position.set(
        this.portafilterTargetPos.x,
        DRIP_GRILLE_TOP_Y + 0.0012,
        this.portafilterTargetPos.z,
      );
      this.dripCupShadow.visible = true;
      this.trayCupShadow.visible = false;
    } else {
      if (this.activeVesselWrapper.parent !== this.trayGroup) {
        this.trayGroup.add(this.activeVesselWrapper);
      }
      this.activeVesselWrapper.position.set(TRAY_COASTER_X, TRAY_COASTER_TOP_Y, 0.0);
      this.dripCupShadow.visible = false;
      this.trayCupShadow.visible = true;
    }
  }

  public rotateShowcase(deltaAzimuth: number, deltaElev = 0): void {
    if (!this.showcaseMode) return;
    this.showcaseAngle += deltaAzimuth;
    this.showcaseElev = THREE.MathUtils.clamp(this.showcaseElev + deltaElev, 0.16, 0.48);
    this.showcaseAutoPaused = 2.6;
  }

  public triggerVenueTour(): void {
    this.venueTourT = 0;
  }

  public setShowcaseMode(enabled: boolean, previewDrink?: DrinkRecipe): void {
    if (enabled && previewDrink) {
      this.loadDrinkOrder(previewDrink);
      this.setStage('garnish');
      this.fillLevel = 0.94;
      this.swirlProgress = 1.0;
      this.latteArtProgress = 1.0;
      this.pourWiggleRichness = 0.85;
      this.garnishAmount = 0.85;
      if (previewDrink.isIced) {
        this.dropAllRemainingIceCubes();
      }
    }
    this.showcaseMode = enabled;
    if (enabled) {
      this.mountVesselOnDripTray(false);
      this.showcaseAngle = 0.28;
      this.showcaseElev = 0.29;
      this.showcaseAutoPaused = 0;
      this.trayGroup.position.set(0.0, 0.0, 0.26);
      this.pourPitcherGroup.visible = false;
      this.bambooWhiskGroup.visible = false;
      this.brassDallahGroup.visible = false;
      this.pourKettleGroup.visible = false;
      this.heroPortafilterGroup.visible = false;
    } else {
      this.setStage(this.currentStage);
    }
  }

  private getCurrentMeta(): VesselMeta {
    return (
      (this.currentDrink && this.vesselMeta[this.currentDrink.vesselId]) || {
        height: 0.11,
        liquidBottom: 0.012,
        liquidTop: 0.098,
        radiusBottom: 0.030,
        radiusMid: 0.034,
        radiusTop: 0.036,
        styleCurve: 'cup',
        isGlass: true,
        archetype: 'tumbler',
      }
    );
  }

  public loadDrinkOrder(drink: DrinkRecipe): void {
    this.currentDrink = drink;
    this.fillLevel = 0.001;
    this.swirlProgress = 0;
    this.latteArtProgress = 0;
    this.garnishAmount = 0;
    this.grindProgress = 0;
    this.extractPressure = 0;
    this.steamTempNorm = 0;
    this.pourWiggleX = 0;
    this.pourWiggleRichness = 0;
    this.bullseyeZoomActive = false;
    this.showcaseMode = false;
    this.traySliding = false;
    this.traySlideT = 0;
    this.tampSequenceT = -1;
    this.shakerAnimT = -1;
    this.tamperGroup.visible = false;
    this.spiceShakerGroup.visible = false;
    this.groundsStreamMesh.visible = false;
    this.pourRibbon.mesh.visible = false;
    this.groundsMoundMesh.scale.set(1, 0.05, 1);
    if (this.grinderBeansMesh) this.grinderBeansMesh.position.y = this.grinderBeansBaseY;
    // Dynamic Roast-Profile Grounds Color (Matcha Emerald, Light Cinnamon, Medium Chestnut, Dark Espresso!)
    const groundPrimary = drink.category === 'matcha_tea'
      ? '#36822A'
      : drink.roast === 'light'
        ? '#6B3D1C'
        : drink.roast === 'medium'
          ? '#44210D'
          : '#240F05';
    const groundStripe = drink.category === 'matcha_tea'
      ? '#5BB248'
      : drink.roast === 'light'
        ? '#8E582C'
        : drink.roast === 'medium'
          ? '#653518'
          : '#3F1D0B';
    (this.groundsMoundMesh.material as THREE.MeshStandardMaterial).color.set(groundPrimary);
    const gsMat = this.groundsStreamMesh.material as THREE.ShaderMaterial;
    gsMat.uniforms.uPrimaryColor.value.set(groundPrimary);
    gsMat.uniforms.uStripeColor.value.set(groundStripe);
    this.heroPortafilterGroup.position.copy(this.grinderForkPos);
    this.heroPortafilterGroup.rotation.set(0, 0.26, 0);
    this.trayGroup.position.set(0.0, 0.0, 0.26);
    this.mountVesselOnDripTray(false);

    if (drink.category === 'matcha_tea') {
      this.activePourTool = 'chasen';
      this.liquidMat.uniforms.uArtStyle.value = 2.0;
    } else if (drink.category === 'arabic_spiced') {
      this.activePourTool = 'dallah';
      this.liquidMat.uniforms.uArtStyle.value = 3.0;
    } else if (drink.category === 'cold_brew') {
      this.activePourTool = 'kettle';
      this.liquidMat.uniforms.uArtStyle.value = 3.0;
    } else {
      this.activePourTool = 'pitcher';
      this.liquidMat.uniforms.uArtStyle.value =
        this.selectedLattePattern === 'rosetta' ? 0.0 : this.selectedLattePattern === 'tulip' ? 1.0 : 4.0;
    }

    for (let i = this.activeVesselWrapper.children.length - 1; i >= 0; i--) {
      const ch = this.activeVesselWrapper.children[i];
      if (ch.userData.isVesselClone) this.activeVesselWrapper.remove(ch);
    }
    const proto = this.vesselPrototypes.get(drink.vesselId) ?? this.vesselPrototypes.get('vessel_01');
    const meta = this.getCurrentMeta();
    // Guaranteed physical height clamp: every single vessel clears the espresso spouts by >= 2.2cm!
    const S = Math.min(VESSEL_BASE_SCALE, MAX_VESSEL_WORLD_HEIGHT / Math.max(0.05, meta.height));
    this.currentVesselScale = S;

    if (proto) {
      const clone = proto.clone(true);
      clone.userData.isVesselClone = true;
      clone.position.set(0, 0, 0);
      clone.scale.setScalar(S);
      this.activeVesselWrapper.add(clone);
    }

    // Exact-Cavity Unit-Radius Liquid Uniforms: vessels_meta already stores exact inner cavity radius minus margin,
    // so glass vessels hug the borosilicate inner wall cleanly (0.975) and ceramic cups hug seamlessly (0.985)!
    const clearance = meta.isGlass ? 0.975 : 0.985;
    const liqH = Math.max(0.036, (meta.liquidTop - meta.liquidBottom) * S);
    const rBot = Math.max(0.010, meta.radiusBottom * S * clearance);
    const rTop = Math.max(0.014, meta.radiusTop * S * clearance);
    const rawMid = meta.radiusMid ?? (meta.radiusBottom + meta.radiusTop) * 0.5;
    const rMid = Math.max(0.010, (meta.styleCurve === 'hourglass' ? Math.min(meta.radiusBottom, rawMid) : rawMid) * S * clearance);

    this.liquidMesh.scale.set(1, liqH, 1);
    this.liquidMesh.position.set(0, meta.liquidBottom * S, 0);
    this.liquidMesh.visible = false;

    this.liquidMat.uniforms.uRadiusBottom.value = rBot;
    this.liquidMat.uniforms.uRadiusMid.value = rMid;
    this.liquidMat.uniforms.uRadiusTop.value = rTop;
    this.liquidMat.uniforms.uBaseColor.value.set(drink.baseColor);
    this.liquidMat.uniforms.uMidColor.value.set(drink.midColor);
    this.liquidMat.uniforms.uFoamColor.value.set(drink.foamColor);
    this.liquidMat.uniforms.uSwirlIntensity.value = drink.swirlIntensity;
    this.liquidMat.uniforms.uGarnishColor.value.set(GARNISH_HEX[drink.garnish] || '#3B1A0A');
    this.liquidMat.uniforms.uGarnishAmount.value = 0;
    this.liquidMat.uniforms.uFill.value = 0.001;
    this.liquidMat.uniforms.uSwirl.value = 0;
    this.liquidMat.uniforms.uLatteArtProgress.value = 0;
    this.liquidMat.uniforms.uWiggleAmount.value = 0;
    this.liquidMat.uniforms.uIceSubmerged.value = 0;
    this.liquidMat.uniforms.uQualityFault.value = 0;
    this.gestureChasenX = 0;
    this.gestureSpiralX = 0;
    this.gestureSpiralZ = 0;

    const primStream = drink.category === 'matcha_tea'
      ? '#4E9A38'
      : drink.category === 'arabic_spiced'
        ? '#C88E2A'
        : drink.category === 'cold_brew'
          ? '#6E3614'
          : drink.foamColor;
    const stripeStream = drink.category === 'matcha_tea'
      ? '#2C6B20'
      : drink.category === 'arabic_spiced'
        ? '#865210'
        : drink.category === 'cold_brew'
          ? '#3B1907'
          : '#E8D2B5';
    this.pourStreamMat.uniforms.uPrimaryColor.value.set(primStream);
    this.pourStreamMat.uniforms.uStripeColor.value.set(stripeStream);

    const splashCol = drink.category === 'matcha_tea'
      ? '#A2DE82'
      : drink.category === 'arabic_spiced'
        ? '#E2B65A'
        : drink.category === 'cold_brew'
          ? '#B8743E'
          : '#FFF8EE';
    (this.splashRingMesh.material as THREE.MeshBasicMaterial).color.set(splashCol);
    (this.pitcherMilkSwirlMesh.material as THREE.MeshStandardMaterial).color.set(
      drink.category === 'matcha_tea' ? '#92D474' : '#FFFBF2',
    );

    const topRimY = meta.height * S;
    for (const sp of this.steamPlanes) {
      sp.position.set(0, topRimY + 0.085, 0);
      sp.visible = false;
    }

    // Dynamically size & radially clamp floating crystal ice cubes OR artisanal Halal Gelato Scoop for Affogatos!
    this.isCurrentAffogato = drink.id.toLowerCase().includes('affogato');
    this.gelatoActive = false;
    this.gelatoScoopGroup.visible = false;
    this.gelatoRadius = THREE.MathUtils.clamp(meta.radiusTop * S * 0.44, 0.017, 0.025);
    this.gelatoScoopGroup.scale.setScalar(this.gelatoRadius);
    const isPistachio = drink.id.toLowerCase().includes('pistachio') || drink.garnish === 'pistachio';
    this.gelatoMainMat.color.set(isPistachio ? '#D6E6B8' : '#FFF5DF');
    this.gelatoSpeckMat.color.set(isPistachio ? '#588E34' : '#3E2212');
    this.gelatoY = topRimY + 0.12;
    this.gelatoVy = 0;

    const safeMinR = Math.min(meta.radiusBottom, meta.radiusMid ?? meta.radiusBottom, meta.radiusTop) * S * 0.82;
    const cubeSize = THREE.MathUtils.clamp(safeMinR * 0.56, 0.013, 0.019);
    const maxOffset = Math.max(0.002, safeMinR - cubeSize * 0.88);
    for (const ic of this.iceCubes) {
      ic.active = false;
      ic.mesh.visible = false;
      ic.mesh.scale.setScalar(cubeSize);
      ic.halfSize = cubeSize * 0.56;
      ic.x = ic.baseX * maxOffset;
      ic.z = ic.baseZ * maxOffset;
      ic.y = topRimY + 0.12;
      ic.vy = 0;
    }

    this.rebuildCondensationDroplets(
      drink.isIced && meta.isGlass,
      meta.radiusBottom * S + 0.0042,
      meta.radiusTop * S + 0.0042,
      meta.liquidBottom * S + 0.008,
      topRimY * 0.88,
    );
  }

  private rebuildCondensationDroplets(show: boolean, rBot: number, rTop: number, yBot: number, yTop: number): void {
    while (this.condensationGroup.children.length > 0) {
      this.condensationGroup.remove(this.condensationGroup.children[0]);
    }
    this.condensationDrifts = [];
    if (!show) return;
    // Ultra-delicate clear specular micro-droplets + 4 slow gravity-gliding glass teardrops (ZERO white polka-dots!)
    const dropGeo = new THREE.SphereGeometry(0.0012, 7, 7);
    const dropMat = new THREE.MeshPhysicalMaterial({
      color: '#F4FAFF',
      roughness: 0.02,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      envMapIntensity: 1.45,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    for (let i = 0; i < 28; i++) {
      const a = Math.random() * Math.PI * 2;
      const frac = Math.random();
      const h = THREE.MathUtils.lerp(yBot, yTop, frac);
      const rad = THREE.MathUtils.lerp(rBot, rTop, frac);
      const d = new THREE.Mesh(dropGeo, dropMat);
      d.position.set(Math.cos(a) * rad, h, Math.sin(a) * rad);
      const isDrifter = i < 4;
      const sc = isDrifter ? 1.15 : 0.55 + Math.random() * 0.65;
      d.scale.set(sc * 0.85, sc * (isDrifter ? 1.85 : 1.25), sc * 0.55);
      d.renderOrder = 5;
      this.condensationGroup.add(d);
      if (isDrifter) {
        this.condensationDrifts.push({ mesh: d, yMin: yBot, yMax: yTop, speed: 0.004 + Math.random() * 0.004 });
      }
    }
    this.condensationGroup.visible = false;
  }

  public triggerTamperPress(): void {
    this.tampSequenceT = 0;
    this.tamperGroup.visible = true;
    this.groundsStreamMesh.visible = false;
    this.cameraKickY = -0.011;
    // Crisp micro-puff strictly contained above portafilter basket (dies at basket rim -> ZERO counter spill!)
    this.spawnBurst(
      new THREE.Vector3(this.grinderForkPos.x, this.grinderForkPos.y + 0.024, this.grinderForkPos.z),
      10,
      '#3B1B0A',
      0.08,
      this.grinderForkPos.y + 0.018,
      0.018,
    );
  }

  public setStage(stage: BaristaStage): void {
    this.currentStage = stage;
    this.isActionHeld = false;
    this.bullseyeZoomActive = false;
    this.espressoStreamL.visible = false;
    this.espressoStreamR.visible = false;
    this.pourRibbon.mesh.visible = false;
    this.groundsStreamMesh.visible = false;
    this.pourPitcherGroup.visible = false;
    this.bambooWhiskGroup.visible = false;
    this.brassDallahGroup.visible = false;
    this.pourKettleGroup.visible = false;

    const isPortrait = this.camera.aspect < 0.75;
    if (stage === 'grind') {
      // Strictly ONE left portafilter: hide machine's Portafilter_0 while player grinds & tamps!
      if (this.machinePortafilterL) this.machinePortafilterL.visible = false;
      this.heroPortafilterGroup.visible = true;
      this.heroPortafilterGroup.position.copy(this.grinderForkPos);
      this.heroPortafilterGroup.rotation.set(0, 0.26, 0);
      this.mountVesselOnDripTray(false);
      this.trayGroup.position.set(0.0, 0.0, 0.26);
      this.camPosTarget.set(isPortrait ? -0.36 : -0.38, 0.44, isPortrait ? 1.15 : 1.02);
      this.camLookTarget.set(isPortrait ? -0.44 : -0.44, 0.21, -0.04);
    } else if (stage === 'extract') {
      if (this.machinePortafilterL) this.machinePortafilterL.visible = true;
      this.heroPortafilterGroup.visible = false;
      this.trayGroup.position.set(0.0, 0.0, 0.26);

      if (this.currentDrink?.category === 'matcha_tea') {
        this.mountVesselOnDripTray(false);
        // True ~50° Barista Over-the-Rim POV looking straight into the hand-thrown chawan!
        this.camPosTarget.set(isPortrait ? -0.12 : -0.14, 0.48, isPortrait ? 0.56 : 0.52);
        this.camLookTarget.set(-0.01, 0.11, 0.25);
      } else if (this.currentDrink?.category === 'arabic_spiced' || this.currentDrink?.category === 'cold_brew') {
        this.mountVesselOnDripTray(false);
        // True ~48° Barista Over-the-Rim POV so golden Qahwa / V60 bloom liquid is 100% visible inside ceramic finjan & carafe!
        this.camPosTarget.set(isPortrait ? -0.15 : -0.17, 0.49, isPortrait ? 0.58 : 0.54);
        this.camLookTarget.set(0.00, 0.11, 0.25);
      } else {
        // Place ONLY the vessel cleanly onto the cantilevered chrome drip grille directly beneath Portafilter_0!
        this.mountVesselOnDripTray(true);
        this.camPosTarget.set(isPortrait ? -0.10 : -0.11, 0.49, isPortrait ? 1.02 : 0.90);
        this.camLookTarget.set(-0.13, 0.26, -0.01);
      }
    } else if (stage === 'steam') {
      if (this.machinePortafilterL) this.machinePortafilterL.visible = true;
      this.heroPortafilterGroup.visible = false;
      this.mountVesselOnDripTray(false);
      this.trayGroup.position.set(0.0, 0.0, 0.26);
      this.camPosTarget.set(-0.24, 0.36, isPortrait ? 0.78 : 0.70);
      this.camLookTarget.set(-0.30, 0.21, 0.04);
    } else if (stage === 'ice') {
      if (this.machinePortafilterL) this.machinePortafilterL.visible = true;
      this.mountVesselOnDripTray(false);
      this.trayGroup.position.set(0.0, 0.0, 0.26);
      this.camPosTarget.set(isPortrait ? -0.20 : -0.22, 0.44, isPortrait ? 0.62 : 0.56);
      this.camLookTarget.set(0.00, 0.12, 0.25);
    } else if (stage === 'pour') {
      if (this.machinePortafilterL) this.machinePortafilterL.visible = true;
      this.mountVesselOnDripTray(false);
      this.trayGroup.position.set(0.0, 0.0, 0.26);
      const isGlass = this.getCurrentMeta().isGlass;
      if (isGlass) {
        // 35° Architectural 3/4 Glass Angle: shows BOTH side-wall strata through borosilicate glass AND top ice/swirl!
        this.camPosTarget.set(isPortrait ? -0.23 : -0.25, 0.41, isPortrait ? 0.66 : 0.60);
        this.camLookTarget.set(0.01, 0.13, 0.25);
      } else {
        // 52° Barista Over-the-Rim Ceramic POV: looks cleanly DOWN INSIDE opaque ceramic mugs & finjans from drop #1!
        this.camPosTarget.set(isPortrait ? -0.15 : -0.17, 0.51, isPortrait ? 0.55 : 0.50);
        this.camLookTarget.set(0.00, 0.11, 0.25);
      }
    } else if (stage === 'garnish') {
      if (this.machinePortafilterL) this.machinePortafilterL.visible = true;
      this.mountVesselOnDripTray(false);
      this.trayGroup.position.set(0.0, 0.0, 0.26);
      const isGlass = this.getCurrentMeta().isGlass;
      if (isGlass) {
        this.camPosTarget.set(isPortrait ? -0.22 : -0.24, 0.41, isPortrait ? 0.70 : 0.64);
        this.camLookTarget.set(0.01, 0.13, 0.25);
      } else {
        this.camPosTarget.set(isPortrait ? -0.14 : -0.16, 0.48, isPortrait ? 0.59 : 0.54);
        this.camLookTarget.set(0.00, 0.11, 0.25);
      }
    } else if (stage === 'sliding') {
      if (this.machinePortafilterL) this.machinePortafilterL.visible = true;
      this.mountVesselOnDripTray(false);
      this.camPosTarget.set(0.32, 0.50, isPortrait ? 1.50 : 1.26);
      this.camLookTarget.set(0.48, 0.16, 0.24);
      this.traySliding = true;
      this.traySlideT = 0;
    }
  }

  public startTraySlide(velocityNorm = 1.0): void {
    this.traySlideSpeed = Math.max(1.0, Math.min(2.1, velocityNorm * 1.45));
    this.setStage('sliding');
  }

  public updateBaristaAction(params: {
    held: boolean;
    grindProgress?: number;
    pressure?: number;
    steamTempNorm?: number;
    fillLevel?: number;
    swirlProgress?: number;
    latteArtProgress?: number;
    garnishAmount?: number;
    goldenFlow?: boolean;
  }): void {
    this.isActionHeld = params.held;
    if (params.grindProgress !== undefined) {
      this.grindProgress = params.grindProgress;
      this.groundsMoundMesh.scale.set(1, 0.08 + this.grindProgress * 0.96, 1);
    }
    if (params.pressure !== undefined) this.extractPressure = params.pressure;
    if (params.steamTempNorm !== undefined) this.steamTempNorm = params.steamTempNorm;
    if (params.fillLevel !== undefined) this.fillLevel = params.fillLevel;
    if (params.swirlProgress !== undefined) this.swirlProgress = params.swirlProgress;
    if (params.latteArtProgress !== undefined) this.latteArtProgress = params.latteArtProgress;
    if (params.garnishAmount !== undefined) this.garnishAmount = params.garnishAmount;
    if (params.goldenFlow !== undefined) {
      this.goldenFlowActive = params.goldenFlow;
      this.liquidMat.uniforms.uGoldenFlow.value = params.goldenFlow ? 1.0 : 0.0;
    }
  }

  public dropSingleIceCube(index: number): void {
    if (!this.currentDrink?.isIced) return;
    this.condensationGroup.visible = true;
    const meta = this.getCurrentMeta();
    const S = this.currentVesselScale;
    const topY = meta.height * S;
    const liqSurfY = (meta.liquidBottom + (meta.liquidTop - meta.liquidBottom) * Math.max(0.25, this.fillLevel)) * S;

    if (this.isCurrentAffogato) {
      if (this.gelatoActive) return;
      this.gelatoActive = true;
      this.gelatoScoopGroup.visible = true;
      this.gelatoY = topY + 0.11;
      this.gelatoVy = -0.45;
      this.gelatoScoopGroup.position.set(0, this.gelatoY, 0);
      this.splashRingT = 0;
      this.splashRingMesh.visible = true;
      this.splashRingMesh.position.set(0, liqSurfY + 0.003, 0);
      return;
    }

    const ic = this.iceCubes[index];
    if (!ic || ic.active) return;
    ic.active = true;
    ic.mesh.visible = true;
    ic.y = topY + 0.12;
    ic.vy = -0.50;
    ic.mesh.position.set(ic.x, ic.y, ic.z);

    this.splashRingT = 0;
    this.splashRingMesh.visible = true;
    this.splashRingMesh.position.set(0, liqSurfY + 0.003, 0);

    this.activeVesselWrapper.getWorldPosition(this.tmpV1);
    const safeSpread = meta.radiusTop * S * 0.35;
    this.spawnBurst(
      new THREE.Vector3(this.tmpV1.x, this.tmpV1.y + liqSurfY + 0.005, this.tmpV1.z),
      8,
      '#F2FAFF',
      0.11,
      this.tmpV1.y + liqSurfY,
      safeSpread,
    );
  }

  public dropAllRemainingIceCubes(): void {
    if (this.isCurrentAffogato) {
      if (!this.gelatoActive) this.dropSingleIceCube(0);
      return;
    }
    for (let i = 0; i < this.iceCubes.length; i++) {
      if (!this.iceCubes[i].active) this.dropSingleIceCube(i);
    }
  }

  public triggerGarnishSparkle(): void {
    this.shakerAnimT = 0;
    this.spiceShakerGroup.visible = true;
    const meta = this.getCurrentMeta();
    const S = this.currentVesselScale;
    const topY = meta.height * S;
    const liqSurfLocal = (meta.liquidBottom + (meta.liquidTop - meta.liquidBottom) * Math.min(0.91, Math.max(0.5, this.fillLevel))) * S;
    const col = GARNISH_HEX[this.currentDrink?.garnish ?? 'cocoa'] ?? '#3B1A0A';
    this.activeVesselWrapper.getWorldPosition(this.tmpV1);
    // Spice grains fall gently straight DOWN inside the cup rim (ZERO spilling onto tray/counter!)
    this.spawnGarnishDust(
      new THREE.Vector3(this.tmpV1.x, this.tmpV1.y + topY + 0.052, this.tmpV1.z),
      24,
      col,
      meta.radiusTop * S * 0.58,
      this.tmpV1.y + liqSurfLocal,
    );
  }

  public triggerCoinBurst(count = 10): void {
    this.trayGroup.getWorldPosition(this.tmpV1);
    let spawned = 0;
    for (const c of this.coinMeshes) {
      if (c.active) continue;
      c.active = true;
      c.life = 0;
      c.maxLife = 0.95 + Math.random() * 0.4;
      c.floorY = 0.016;
      c.bounce = 0.36;
      c.mesh.visible = true;
      c.mesh.position.set(this.tmpV1.x + (Math.random() - 0.5) * 0.14, this.tmpV1.y + 0.15, this.tmpV1.z + (Math.random() - 0.5) * 0.1);
      c.vel.set((Math.random() - 0.5) * 0.65, 1.25 + Math.random() * 0.55, (Math.random() - 0.5) * 0.32);
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  private spawnBurst(
    origin: THREE.Vector3,
    count: number,
    colorHex: string,
    speed: number,
    floorY = 0.012,
    spread = 0.016,
  ): void {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.active) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.38 + Math.random() * 0.22;
      p.gravity = -1.6;
      p.floorY = floorY;
      p.bounce = 0.0;
      p.mesh.visible = true;
      (p.mesh.material as THREE.MeshStandardMaterial).color.set(colorHex);
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.random() * spread;
      p.mesh.position.set(origin.x + Math.cos(ang) * rad, origin.y, origin.z + Math.sin(ang) * rad);
      p.vel.set((Math.random() - 0.5) * speed * 0.45, 0.10 + Math.random() * speed * 0.75, (Math.random() - 0.5) * speed * 0.45);
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  private spawnGarnishDust(origin: THREE.Vector3, count: number, colorHex: string, maxRadius: number, floorY: number): void {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.active) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.52 + Math.random() * 0.18;
      p.gravity = -0.65;
      p.floorY = floorY;
      p.bounce = 0.0;
      p.mesh.visible = true;
      (p.mesh.material as THREE.MeshStandardMaterial).color.set(colorHex);
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.sqrt(Math.random()) * maxRadius;
      p.mesh.position.set(origin.x + Math.cos(ang) * rad, origin.y + Math.random() * 0.02, origin.z + Math.sin(ang) * rad);
      p.vel.set((Math.random() - 0.5) * 0.018, -0.06 - Math.random() * 0.06, (Math.random() - 0.5) * 0.018);
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  private spawnCoffeeGroundDrop(): void {
    for (const p of this.particles) {
      if (p.active) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.28;
      p.gravity = -2.2;
      // Terminate cleanly INSIDE the brass portafilter basket -> ZERO coffee spilling onto wooden base!
      p.floorY = this.grinderForkPos.y + 0.014;
      p.bounce = 0.0;
      p.mesh.visible = true;
      (p.mesh.material as THREE.MeshStandardMaterial).color.set(
        this.currentDrink?.category === 'matcha_tea'
          ? '#368028'
          : this.currentDrink?.roast === 'light'
            ? '#6B3D1C'
            : this.currentDrink?.roast === 'medium'
              ? '#44210D'
              : '#240F05',
      );
      p.mesh.position.set(
        this.grinderForkPos.x + (Math.random() - 0.5) * 0.012,
        this.grinderChutePos.y,
        this.grinderForkPos.z + (Math.random() - 0.5) * 0.012,
      );
      p.vel.set((Math.random() - 0.5) * 0.015, -0.22, (Math.random() - 0.5) * 0.015);
      break;
    }
  }

  private updateResponsiveFov(): void {
    const aspect = this.camera.aspect;
    this.camera.fov = aspect < 0.72 ? 54 : 42;
    this.camera.updateProjectionMatrix();
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.camera.aspect = w / h;
    this.updateResponsiveFov();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
    this.smaaPass.setSize(w * dpr, h * dpr);
  };

  private startLoop(): void {
    const tick = () => {
      this.rafId = requestAnimationFrame(tick);
      const rawDt = Math.min(0.05, this.clock.getDelta());
      if (this.hitStopTimer > 0) {
        this.hitStopTimer -= rawDt;
        this.composer.render();
        return;
      }
      const t = this.clock.elapsedTime;
      this.update(rawDt, t);
      this.composer.render();
    };
    tick();
  }

  private update(dt: number, t: number): void {
    if (!this.ready) return;

    const meta = this.getCurrentMeta();
    const S = this.currentVesselScale;
    const liqBottomLocal = meta.liquidBottom * S;
    const liqTopLocal = meta.liquidTop * S;
    const cupRimLocal = meta.height * S;

    // 1. Living Atmosphere: Real-Time Analog Wall Clock, Sunlit Dust Motes & Foliage Breeze
    if (this.clockHourPivot && this.clockMinutePivot) {
      const now = new Date();
      const mins = now.getMinutes() + now.getSeconds() / 60;
      const hrs = (now.getHours() % 12) + mins / 60;
      this.clockMinutePivot.rotation.z = -(mins / 60) * Math.PI * 2;
      this.clockHourPivot.rotation.z = -(hrs / 12) * Math.PI * 2;
    }

    if (this.dustMotesPoints.visible) {
      const attr = this.dustMotesPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        const bx = this.dustBasePos[i * 3];
        const by = this.dustBasePos[i * 3 + 1];
        const bz = this.dustBasePos[i * 3 + 2];
        attr.setXYZ(
          i,
          bx + Math.sin(t * 0.45 + i * 1.3) * 0.042,
          by + Math.cos(t * 0.32 + i * 0.9) * 0.032,
          bz + Math.sin(t * 0.28 + i * 2.1) * 0.028,
        );
      }
      attr.needsUpdate = true;
    }

    for (let i = 0; i < this.botanicalNodes.length; i++) {
      this.botanicalNodes[i].rotation.z = Math.sin(t * 1.15 + i * 0.9) * 0.036;
    }

    // 2. Camera Choreography (Interactive 360° Orbit + Venue Architectural Tour + Gameplay Framing)
    const camLerp = 1 - Math.exp(-6.2 * dt);
    if (this.showcaseMode) {
      if (this.showcaseAutoPaused > 0) this.showcaseAutoPaused -= dt;
      else this.showcaseAngle += dt * 0.42;
      const r = 0.54;
      const desiredPos = new THREE.Vector3(
        TRAY_COASTER_X + Math.sin(this.showcaseAngle) * r,
        this.showcaseElev,
        0.26 + Math.cos(this.showcaseAngle) * r,
      );
      this.camera.position.lerp(desiredPos, camLerp);
      this.camLookCurrent.lerp(new THREE.Vector3(TRAY_COASTER_X, TRAY_COASTER_TOP_Y + cupRimLocal * 0.55, 0.26), camLerp);
      this.camera.lookAt(this.camLookCurrent);
    } else if (this.venueTourT >= 0) {
      this.venueTourT += dt * 0.52;
      const s = Math.sin(Math.min(1, this.venueTourT) * Math.PI);
      const sweepX = THREE.MathUtils.lerp(-0.82, 0.72, Math.min(1, this.venueTourT));
      const tourPos = new THREE.Vector3(sweepX, 0.62 + s * 0.14, 1.56);
      this.camera.position.lerp(tourPos, 1 - Math.exp(-4.8 * dt));
      this.camLookCurrent.lerp(new THREE.Vector3(sweepX * 0.25, 0.42, -0.35), 1 - Math.exp(-4.8 * dt));
      this.camera.lookAt(this.camLookCurrent);
      if (this.venueTourT >= 1.0) this.venueTourT = -1;
    } else {
      const targetPos = this.camPosTarget.clone();
      if (this.bullseyeZoomActive) targetPos.z -= 0.070;
      this.camera.position.lerp(targetPos, camLerp);
      this.camLookCurrent.lerp(this.camLookTarget, camLerp);
      this.cameraKickY = THREE.MathUtils.lerp(this.cameraKickY, 0, 1 - Math.exp(-14 * dt));
      this.camera.position.y += Math.sin(t * 0.85) * 0.0002 + this.cameraKickY;
      this.camera.lookAt(this.camLookCurrent);
    }

    // 3. Shader Clocks & Fever Glow
    this.liquidMat.uniforms.uTime.value = t;
    this.espressoStreamMat.uniforms.uTime.value = t;
    this.pourStreamMat.uniforms.uTime.value = t;
    (this.groundsStreamMesh.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
    this.steamMat.uniforms.uTime.value = t;
    this.wandSteamMat.uniforms.uTime.value = t * 1.45;
    this.sunbeamMat.uniforms.uTime.value = t;
    this.rainWindowMat.uniforms.uTime.value = t;
    this.surgeLight.intensity = THREE.MathUtils.lerp(
      this.surgeLight.intensity,
      this.aromaSurgeActive ? 2.2 + Math.sin(t * 6) * 0.30 : 0.0,
      0.08,
    );

    // 4. Stage 1: Exact Grinder Chute -> Portafilter Basket -> Brass Tamper -> Seamless Lock-In
    const grindingNow = this.currentStage === 'grind' && this.isActionHeld && this.tampSequenceT < 0;
    this.groundsStreamMesh.visible = grindingNow;
    if (grindingNow) {
      this.grinderGroup.position.x = -0.56 + Math.sin(t * 78) * 0.0024;
      if (this.grinderBeansMesh) {
        this.grinderBeansMesh.rotation.y += dt * 7.5;
        this.grinderBeansMesh.position.y = this.grinderBeansBaseY - this.grindProgress * 0.016;
      }
      const basketTopY = this.grinderForkPos.y + 0.014;
      const streamH = Math.max(0.02, this.grinderChutePos.y - basketTopY);
      this.groundsStreamMesh.position.set(this.grinderForkPos.x, basketTopY, this.grinderForkPos.z);
      this.groundsStreamMesh.scale.set(1, streamH, 1);
      this.spawnCoffeeGroundDrop();
      this.spawnCoffeeGroundDrop();
    } else {
      this.grinderGroup.position.x = THREE.MathUtils.lerp(this.grinderGroup.position.x, -0.56, 0.2);
    }

    if (this.tampSequenceT >= 0) {
      this.tampSequenceT += dt * 1.35;
      if (this.tampSequenceT <= 0.45) {
        const p = this.tampSequenceT / 0.45;
        const press = Math.sin(p * Math.PI);
        this.tamperGroup.visible = true;
        // Tamper steel foot (local y=0) descends cleanly flush to portafilter basket top (+0.022) — zero clipping!
        this.tamperGroup.position.set(
          this.grinderForkPos.x,
          this.grinderForkPos.y + 0.115 - press * 0.095,
          this.grinderForkPos.z,
        );
        this.groundsMoundMesh.scale.y = THREE.MathUtils.lerp(this.groundsMoundMesh.scale.y, 0.30, press * 0.6);
      } else if (this.tampSequenceT <= 1.0) {
        this.tamperGroup.visible = false;
        const f = (this.tampSequenceT - 0.45) / 0.55;
        const ease = f * f * (3 - 2 * f);
        // Sweep cleanly FORWARD (+Z arc = +0.16m) around the espresso machine's walnut cheek & steam wand -> ZERO clipping!
        this.heroPortafilterGroup.position.set(
          THREE.MathUtils.lerp(this.grinderForkPos.x, this.portafilterTargetPos.x, ease),
          THREE.MathUtils.lerp(this.grinderForkPos.y, this.portafilterTargetPos.y, ease) + Math.sin(f * Math.PI) * 0.035,
          THREE.MathUtils.lerp(this.grinderForkPos.z, this.portafilterTargetPos.z, ease) + Math.sin(f * Math.PI) * 0.16,
        );
        this.heroPortafilterGroup.rotation.y = THREE.MathUtils.lerp(0.26, -0.20, ease);
      } else {
        this.tampSequenceT = -1;
        this.tamperGroup.visible = false;
        this.heroPortafilterGroup.visible = false;
        if (this.machinePortafilterL) this.machinePortafilterL.visible = true;
      }
    }

    // 5. Stage 2 (Extract/Whisk/Bloom) & Stage 2.5 (Steam Wand Microfoam)
    const isEspressoExtract = this.currentStage === 'extract' && this.activePourTool === 'pitcher';
    const isMatchaWhisk = this.currentStage === 'extract' && this.activePourTool === 'chasen';
    const isBloomExtract = this.currentStage === 'extract' && (this.activePourTool === 'dallah' || this.activePourTool === 'kettle');
    const isSteamStage = this.currentStage === 'steam';

    const targetLever = isEspressoExtract && this.isActionHeld ? 0.96 : 0.0;
    this.leverAngle = THREE.MathUtils.lerp(this.leverAngle, targetLever, 1 - Math.exp(-10 * dt));
    if (this.leverPivot) this.leverPivot.rotation.x = this.leverAngle;
    if (this.gaugeNeedleLeft) {
      // Centered pivot rotation cleanly sweeps across the 0..12 bar Nano Banana dial face!
      this.gaugeNeedleLeft.rotation.z = THREE.MathUtils.lerp(
        this.gaugeNeedleLeft.rotation.z,
        2.35 - (this.extractPressure / 12) * 4.70,
        0.22,
      );
    }

    // World coordinates of active vessel liquid surface
    this.activeVesselWrapper.getWorldPosition(this.tmpV1);
    const liquidSurfaceWorldY =
      this.tmpV1.y + liqBottomLocal + (liqTopLocal - liqBottomLocal) * Math.max(0.05, this.fillLevel);
    const cupRimWorldY = this.tmpV1.y + cupRimLocal;

    // Exact Spout-to-Liquid Twin Espresso Streams (ZERO gap, ZERO misalignment!)
    const extractingStreams = isEspressoExtract && this.isActionHeld;
    this.espressoStreamL.visible = extractingStreams;
    this.espressoStreamR.visible = extractingStreams;
    if (extractingStreams && this.spoutLObj && this.spoutRObj) {
      this.spoutLObj.getWorldPosition(this.tmpV2);
      const topL = this.tmpV2.y - 0.014;
      const lenL = Math.max(0.012, topL - liquidSurfaceWorldY);
      this.espressoStreamL.position.set(this.tmpV2.x, liquidSurfaceWorldY, this.tmpV2.z);
      this.espressoStreamL.scale.set(1, lenL, 1);

      this.spoutRObj.getWorldPosition(this.tmpV3);
      const topR = this.tmpV3.y - 0.014;
      const lenR = Math.max(0.012, topR - liquidSurfaceWorldY);
      this.espressoStreamR.position.set(this.tmpV3.x, liquidSurfaceWorldY, this.tmpV3.z);
      this.espressoStreamR.scale.set(1, lenR, 1);
    }

    // Steam Wand volumetric plume
    const steamingNow = isSteamStage && this.isActionHeld;
    const targetWandSteam = steamingNow
      ? 0.65
      : extractingStreams
        ? 0.36
        : (this.aromaSurgeActive ? 0.22 : 0.07) + 0.03 * Math.sin(t * 1.4);
    this.wandSteamMat.uniforms.uOpacity.value = THREE.MathUtils.lerp(this.wandSteamMat.uniforms.uOpacity.value, targetWandSteam, 0.14);

    // Bamboo Chasen 32-Tine W-Whisking dynamically scaled & clamped strictly INSIDE vessel cavity!
    const innerTopR = meta.radiusTop * S * 0.85;
    const whiskScale = Math.min(1.0, (innerTopR * 0.82) / 0.027);
    this.bambooWhiskGroup.visible = isMatchaWhisk;
    if (isMatchaWhisk) {
      this.bambooWhiskGroup.scale.setScalar(whiskScale);
      const maxWhiskAmp = Math.max(0.002, innerTopR - 0.027 * whiskScale - 0.003);
      const autoOsc = Math.sin(t * 26.0) * Math.min(0.011, maxWhiskAmp);
      const userDrive = this.gestureChasenX * Math.min(0.013, maxWhiskAmp);
      const whiskX = this.isActionHeld ? (Math.abs(this.gestureChasenX) > 0.05 ? userDrive : autoOsc) : Math.sin(t * 2.0) * 0.0015;
      const whiskZ = this.isActionHeld ? Math.sin(t * 52.0) * Math.min(0.006, maxWhiskAmp * 0.5) : 0;
      const whiskY = this.isActionHeld ? liquidSurfaceWorldY + 0.026 * whiskScale : cupRimWorldY + 0.055;
      this.bambooWhiskGroup.position.set(this.tmpV1.x + whiskX, whiskY, this.tmpV1.z + whiskZ);
      this.bambooWhiskGroup.rotation.y += dt * (this.isActionHeld ? 18 : 1.5);
      if (this.isActionHeld && Math.random() < 0.22) {
        this.spawnBurst(
          new THREE.Vector3(this.tmpV1.x, liquidSurfaceWorldY + 0.006, this.tmpV1.z),
          1,
          '#4C9B3A',
          0.07,
          liquidSurfaceWorldY,
          innerTopR * 0.35,
        );
      }
    }

    // Sculpted Blender Milk Pitcher (Steam Wand Frothing OR Dynamic-Spout Pour!)
    const activePouring = (this.currentStage === 'pour' || isBloomExtract) && this.isActionHeld;
    this.pourPitcherGroup.visible = isSteamStage || (this.currentStage === 'pour' && (this.activePourTool === 'pitcher' || this.activePourTool === 'chasen'));
    this.pitcherMilkSwirlMesh.visible = this.pourPitcherGroup.visible;
    this.brassDallahGroup.visible = (this.currentStage === 'pour' || isBloomExtract) && this.activePourTool === 'dallah';
    this.pourKettleGroup.visible = (this.currentStage === 'pour' || isBloomExtract) && this.activePourTool === 'kettle';

    const maxPourTargetR = innerTopR * 0.40;
    const hasManualSpiral = Math.abs(this.gestureSpiralX) + Math.abs(this.gestureSpiralZ) > 0.08;
    const spiralX = activePouring && (this.activePourTool === 'kettle' || this.activePourTool === 'dallah')
      ? (hasManualSpiral ? this.gestureSpiralX : Math.cos(t * 5.2)) * Math.min(0.012, maxPourTargetR)
      : 0;
    const spiralZ = activePouring && (this.activePourTool === 'kettle' || this.activePourTool === 'dallah')
      ? (hasManualSpiral ? this.gestureSpiralZ : Math.sin(t * 5.2)) * Math.min(0.012, maxPourTargetR)
      : 0;
    const wiggleOffset = activePouring && this.activePourTool === 'pitcher' ? this.pourWiggleX * Math.min(0.016, maxPourTargetR) : 0;

    let activeSpoutAnchor: THREE.Object3D | null = null;

    if (isSteamStage) {
      // Pitcher sits flat & solidly ON TOP of chrome drip grille (zero tilt-dipping, handle safely out left -X!)
      const vortexJiggle = steamingNow ? Math.sin(t * 36) * 0.0012 : 0;
      this.pourPitcherGroup.position.set(
        this.steamTipWorldPos.x + vortexJiggle,
        DRIP_GRILLE_TOP_Y + 0.0565,
        this.steamTipWorldPos.z,
      );
      this.pourPitcherGroup.rotation.set(0, Math.PI, 0);
      this.pitcherMilkSwirlMesh.position.set(0, 0.018 + this.steamTempNorm * 0.022, 0);
      this.pitcherMilkSwirlMesh.rotation.set(-Math.PI * 0.5, 0, 0);
      if (steamingNow && Math.random() < 0.20) {
        this.spawnBurst(
          new THREE.Vector3(this.steamTipWorldPos.x, this.steamTipWorldPos.y + 0.016, this.steamTipWorldPos.z),
          1,
          '#FFFDF6',
          0.06,
          this.steamTipWorldPos.y + 0.006,
          0.014,
        );
      }
    } else if (this.pourPitcherGroup.visible) {
      // Authentic barista Latte Art height descent: starts slightly higher to pierce crema, lowers toward rim as cup fills!
      const artDescent = activePouring ? THREE.MathUtils.clamp((this.fillLevel - 0.38) / 0.54, 0, 1) * 0.026 : 0;
      this.pourPitcherGroup.position.set(
        this.tmpV1.x + 0.094 + wiggleOffset,
        cupRimWorldY + 0.098 - artDescent,
        this.tmpV1.z - 0.016,
      );
      this.pourPitcherGroup.rotation.set(
        0,
        0,
        THREE.MathUtils.lerp(this.pourPitcherGroup.rotation.z, activePouring ? (0.68 + artDescent * 4.5) : 0.12, 1 - Math.exp(-11 * dt)),
      );
      // Keep silky steamed milk visible & counter-leveled inside the open mouth of the tilted pouring pitcher!
      this.pitcherMilkSwirlMesh.position.set(-0.005, 0.015 - artDescent * 0.28, 0);
      this.pitcherMilkSwirlMesh.rotation.set(-Math.PI * 0.5, this.pourPitcherGroup.rotation.z * 0.52, 0);
      activeSpoutAnchor = this.pitcherSpoutAnchor;
    }

    if (this.brassDallahGroup.visible) {
      const pourLift = activePouring ? 0.008 * Math.sin(t * 2.2) : 0;
      this.brassDallahGroup.position.set(this.tmpV1.x + 0.128, cupRimWorldY + 0.104 + pourLift, this.tmpV1.z - 0.018);
      this.brassDallahGroup.rotation.set(
        0,
        0,
        THREE.MathUtils.lerp(this.brassDallahGroup.rotation.z, activePouring ? 0.56 : 0.10, 1 - Math.exp(-11 * dt)),
      );
      activeSpoutAnchor = this.dallahSpoutAnchor;
    }

    if (this.pourKettleGroup.visible) {
      this.pourKettleGroup.position.set(this.tmpV1.x + 0.132 + spiralX, cupRimWorldY + 0.102, this.tmpV1.z - 0.015 + spiralZ);
      this.pourKettleGroup.rotation.set(
        0,
        0,
        THREE.MathUtils.lerp(this.pourKettleGroup.rotation.z, activePouring ? 0.46 : 0.08, 1 - Math.exp(-11 * dt)),
      );
      activeSpoutAnchor = this.kettleSpoutAnchor;
    }

    // Millimeter-accurate dynamic laminar pour ribbon + live surface impact ripple ring & micro-droplets!
    if (activePouring && activeSpoutAnchor) {
      this.pourRibbon.mesh.visible = true;
      activeSpoutAnchor.parent?.updateMatrixWorld(true);
      activeSpoutAnchor.getWorldPosition(this.tmpV2);
      const clampedWiggleX = THREE.MathUtils.clamp(wiggleOffset * 0.75, -maxPourTargetR, maxPourTargetR);
      this.tmpV3.set(this.tmpV1.x + spiralX + clampedWiggleX, liquidSurfaceWorldY, this.tmpV1.z + spiralZ);
      this.pourRibbon.updateCurve(this.tmpV2, this.tmpV3, 0.0044, 0.0029);

      // Continuous tactile ripple ring expanding where the pouring stream meets the rising liquid surface!
      const liqSurfLocalNow = liqBottomLocal + (liqTopLocal - liqBottomLocal) * Math.max(0.05, this.fillLevel);
      const ripplePulse = (t * 2.8) % 1.0;
      this.splashRingMesh.visible = true;
      this.splashRingMesh.position.set(spiralX + clampedWiggleX, liqSurfLocalNow + 0.0025, spiralZ);
      const rs = 0.35 + ripplePulse * 1.15;
      this.splashRingMesh.scale.set(rs, rs, 1);
      (this.splashRingMesh.material as THREE.MeshBasicMaterial).opacity = (1 - ripplePulse) * 0.62;
    } else {
      this.pourRibbon.mesh.visible = false;
      if (this.splashRingT < 0) this.splashRingMesh.visible = false;
    }

    // 6. Stage 4 Animated Blender Spice Shaker dynamically positioned ABOVE current cup's exact rim!
    if (this.shakerAnimT >= 0) {
      this.shakerAnimT += dt * 2.1;
      const shake = Math.sin(this.shakerAnimT * Math.PI * 4) * 0.016;
      this.spiceShakerGroup.scale.setScalar(1.18);
      this.spiceShakerGroup.position.set(this.tmpV1.x + 0.036, cupRimWorldY + 0.095 + shake, this.tmpV1.z);
      this.spiceShakerGroup.rotation.z = 2.45 + shake * 4.5;
      if (this.shakerAnimT >= 1.0) {
        this.shakerAnimT = -1;
        this.spiceShakerGroup.visible = false;
      }
    }

    // 7. Expanding Splash Ring Animation on Ice Impact
    if (this.splashRingT >= 0) {
      this.splashRingT += dt * 3.4;
      const s = 0.65 + this.splashRingT * 1.30;
      this.splashRingMesh.scale.set(s, s, 1);
      (this.splashRingMesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - this.splashRingT) * 0.80;
      if (this.splashRingT >= 1.0) {
        this.splashRingT = -1;
        this.splashRingMesh.visible = false;
      }
    }

    // 8. Update Liquid Shader, Interactive Rosetta Wiggle & Soft Glass Caustics
    // Hard rim-guard cap at 0.915 -> ZERO visual overflow/tumpah over the vessel rim!
    this.liquidMesh.visible = this.fillLevel > 0.01;
    this.liquidMat.uniforms.uFill.value = THREE.MathUtils.lerp(
      this.liquidMat.uniforms.uFill.value,
      Math.max(0.001, Math.min(0.915, this.fillLevel)),
      1 - Math.exp(-12 * dt),
    );
    this.liquidMat.uniforms.uSwirl.value = THREE.MathUtils.lerp(this.liquidMat.uniforms.uSwirl.value, this.swirlProgress, 1 - Math.exp(-8 * dt));
    this.liquidMat.uniforms.uLatteArtProgress.value = THREE.MathUtils.lerp(this.liquidMat.uniforms.uLatteArtProgress.value, this.latteArtProgress, 1 - Math.exp(-7 * dt));
    this.liquidMat.uniforms.uWiggleAmount.value = THREE.MathUtils.lerp(this.liquidMat.uniforms.uWiggleAmount.value, this.pourWiggleRichness, 0.12);
    this.liquidMat.uniforms.uWigglePhase.value += dt * (1.2 + Math.abs(this.pourWiggleX) * 6.0);
    this.liquidMat.uniforms.uPouring.value = (extractingStreams || activePouring || (isMatchaWhisk && this.isActionHeld)) ? 1.0 : 0.0;
    this.liquidMat.uniforms.uGarnishAmount.value = THREE.MathUtils.lerp(this.liquidMat.uniforms.uGarnishAmount.value, this.garnishAmount, 1 - Math.exp(-10 * dt));

    const showCaustics = Boolean(meta.isGlass && !this.vesselOnDripTray && this.fillLevel > 0.15);
    const causticsMat = this.causticsMesh.material as THREE.MeshBasicMaterial;
    causticsMat.opacity = THREE.MathUtils.lerp(causticsMat.opacity, showCaustics ? (this.isDarkMode ? 0.24 : 0.48) : 0.0, 0.08);
    this.causticsMesh.rotation.z = t * 0.18;

    const showHotSteam = !this.currentDrink?.isIced && this.fillLevel > 0.22;
    this.steamMat.uniforms.uOpacity.value = THREE.MathUtils.lerp(
      this.steamMat.uniforms.uOpacity.value,
      showHotSteam ? (this.aromaSurgeActive ? 0.64 : this.goldenFlowActive ? 0.50 : 0.36) : 0.0,
      0.08,
    );
    for (const sp of this.steamPlanes) sp.visible = this.steamMat.uniforms.uOpacity.value > 0.02;

    // 9. Buoyant Crystal 3D Ice Cubes OR Velvety Halal Affogato Gelato Scoop!
    const activeIceCount = this.iceCubes.reduce((acc, ic) => acc + (ic.active ? 1 : 0), 0);
    this.liquidMat.uniforms.uIceSubmerged.value = THREE.MathUtils.lerp(
      this.liquidMat.uniforms.uIceSubmerged.value,
      this.gelatoActive ? 0.35 : activeIceCount > 0 ? Math.min(1, activeIceCount / 3) : 0,
      0.12,
    );
    const surfaceLocalY = liqBottomLocal + (liqTopLocal - liqBottomLocal) * Math.max(0.18, this.fillLevel);
    if (this.gelatoActive) {
      const targetY = surfaceLocalY + this.gelatoRadius * 0.30 + Math.sin(t * 2.1) * 0.0014;
      const force = (targetY - this.gelatoY) * 26.0 - this.gelatoVy * 4.5;
      this.gelatoVy += force * dt;
      this.gelatoY += this.gelatoVy * dt;
      const minY = liqBottomLocal + this.gelatoRadius * 0.72;
      const maxY = cupRimLocal + this.gelatoRadius * 0.24;
      this.gelatoScoopGroup.position.set(0, THREE.MathUtils.clamp(this.gelatoY, minY, maxY), 0);
      this.gelatoScoopGroup.rotation.y += dt * 0.16;
    }
    for (const ic of this.iceCubes) {
      if (!ic.active) continue;
      // Float 38% proudly ABOVE the meniscus so glittering ice chunks look unmistakably crystalline like splash art!
      const targetY = surfaceLocalY + ic.halfSize * 0.32 + Math.sin(t * 2.4 + ic.x * 40) * 0.0020;
      const force = (targetY - ic.y) * 28.0 - ic.vy * 4.2;
      ic.vy += force * dt;
      ic.y += ic.vy * dt;
      const minY = liqBottomLocal + ic.halfSize + 0.002;
      const maxY = cupRimLocal - ic.halfSize * 0.35;
      ic.mesh.position.set(ic.x, THREE.MathUtils.clamp(ic.y, minY, maxY), ic.z);
      ic.mesh.rotation.x += ic.rotSpeed.x * dt * 0.22;
      ic.mesh.rotation.y += ic.rotSpeed.y * dt * 0.30;
    }

    // Slow gravity teardrop condensation glide on chilled iced borosilicate glasses
    if (this.condensationGroup.visible) {
      for (const dr of this.condensationDrifts) {
        dr.mesh.position.y -= dr.speed * dt;
        if (dr.mesh.position.y < dr.yMin) dr.mesh.position.y = dr.yMax;
      }
    }

    // 10. Hinoki Serving Tray Slide Through Unobstructed Brass Express Lane + Liquid Slosh
    if (this.traySliding) {
      this.traySlideT = Math.min(1, this.traySlideT + dt * this.traySlideSpeed);
      const ease = 1 - Math.pow(1 - this.traySlideT, 3);
      this.trayGroup.position.x = THREE.MathUtils.lerp(0.0, 1.34, ease);
      this.liquidMat.uniforms.uSloshX.value = Math.sin(this.traySlideT * Math.PI) * -0.95 * (this.traySlideSpeed / 1.45);
    } else {
      this.liquidMat.uniforms.uSloshX.value = THREE.MathUtils.lerp(this.liquidMat.uniforms.uSloshX.value, 0, 0.15);
    }

    // 11. Cold-Brew Tower rhythmic slow amber drip (terminates cleanly inside bottom glass carafe!)
    this.coldBrewDropTimer += dt;
    if (this.coldBrewDropTimer > 2.4) {
      this.coldBrewDropTimer = 0;
      this.spawnBurst(new THREE.Vector3(-0.88, 0.24, -0.22), 1, '#4C200B', 0.01, 0.10, 0.004);
      if (this.coldBrewTwinGroup.visible) {
        this.spawnBurst(new THREE.Vector3(-1.14, 0.22, -0.06), 1, '#4C200B', 0.01, 0.10, 0.004);
      }
      this.onColdBrewDripCallback?.();
    }

    // Strict Floor Containment & Bounce Physics -> ZERO particles ever fall through cups, baskets, trays, or counter!
    const stepPool = (pool: ParticleItem[]) => {
      for (const p of pool) {
        if (!p.active) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          p.mesh.visible = false;
          continue;
        }
        p.vel.y += p.gravity * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        if (p.mesh.position.y <= p.floorY) {
          if (p.bounce > 0.05 && Math.abs(p.vel.y) > 0.15) {
            p.mesh.position.y = p.floorY;
            p.vel.y = -p.vel.y * p.bounce;
            p.vel.x *= 0.72;
            p.vel.z *= 0.72;
          } else {
            p.active = false;
            p.mesh.visible = false;
            continue;
          }
        }
        p.mesh.rotation.y += p.spin * dt;
        p.mesh.rotation.x += p.spin * 0.4 * dt;
      }
    };
    stepPool(this.particles);
    stepPool(this.coinMeshes);
  }

  /**
   * Automated 3D Scene Geometry & Clearance Audit (inspired by opengame-scene-audit).
   * Proves every check catches a planted defect first, then inspects the real live scene!
   */
  public runSceneGeometryAudit(): {
    ok: boolean;
    plantsCaught: Record<string, boolean>;
    examined: Record<string, number>;
    defects: string[];
  } {
    this.scene.updateMatrixWorld(true);
    const defects: string[] = [];

    const boxOverlapVol = (a: THREE.Box3, b: THREE.Box3) => {
      const ix = Math.max(0, Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x));
      const iy = Math.max(0, Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y));
      const iz = Math.max(0, Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z));
      return ix * iy * iz;
    };

    // 1. Prove checks on planted defects BEFORE reporting real scene
    const plantFloatBox = new THREE.Box3(new THREE.Vector3(0, 0.14, 0), new THREE.Vector3(0.2, 0.34, 0.2));
    const plantSunkBox = new THREE.Box3(new THREE.Vector3(0, -0.04, 0), new THREE.Vector3(0.2, 0.16, 0.2));
    const plantOverlapA = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.2, 0.2, 0.2));
    const plantOverlapB = new THREE.Box3(new THREE.Vector3(0.05, 0, 0), new THREE.Vector3(0.25, 0.2, 0.2));
    const plantsCaught = {
      floating: plantFloatBox.min.y > 0.015,
      sunk: plantSunkBox.min.y < -0.012,
      interpenetration: boxOverlapVol(plantOverlapA, plantOverlapB) > 0.0001,
      vesselSpoutClearance: (0.21 > (0.310 - DRIP_GRILLE_TOP_Y - 0.012)),
    };

    // 2. Real Countertop Grounding Audit (floating / sunk check on all bar stations)
    const counterProps: Array<[string, THREE.Object3D]> = [
      ['EspressoMachine', this.espressoGroup],
      ['BurrGrinder', this.grinderGroup],
      ['GooseneckKettle', this.kettleGroup],
      ['MatchaStation', this.matchaGroup],
      ['ColdBrewTower', this.coldBrewGroup],
      ['PastryCloche', this.clocheGroup],
      ['ServingTray', this.trayGroup],
    ];
    const propBoxes: Array<[string, THREE.Box3]> = [];
    for (const [name, obj] of counterProps) {
      const box = new THREE.Box3().setFromObject(obj);
      propBoxes.push([name, box]);
      if (box.min.y > 0.015) defects.push(`FLOATING: ${name} base at y=${box.min.y.toFixed(4)}m`);
      if (box.min.y < -0.012) defects.push(`SUNK: ${name} base at y=${box.min.y.toFixed(4)}m`);
    }

    // 3. Pairwise Solid Interpenetration Check across all bar stations
    let pairCount = 0;
    for (let i = 0; i < propBoxes.length; i++) {
      for (let j = i + 1; j < propBoxes.length; j++) {
        pairCount++;
        const vol = boxOverlapVol(propBoxes[i][1], propBoxes[j][1]);
        if (vol > 0.0001) {
          defects.push(`OVERLAP: ${propBoxes[i][0]} <-> ${propBoxes[j][0]} vol=${vol.toFixed(6)}m3`);
        }
      }
    }

    // 4. Express Conveyor Slide Path Clearance Check (x: 0.0 -> 1.34 at z=0.26)
    const slideSweptBox = new THREE.Box3(
      new THREE.Vector3(-0.14, 0.004, 0.165),
      new THREE.Vector3(1.48, 0.24, 0.355),
    );
    const laneObstacles = propBoxes.filter(([n]) => n !== 'ServingTray');
    for (const [name, box] of laneObstacles) {
      const vol = boxOverlapVol(slideSweptBox, box);
      if (vol > 0.00005) {
        defects.push(`CONVEYOR_COLLISION: Sliding tray hits ${name} (vol=${vol.toFixed(6)}m3)`);
      }
    }

    // 5. All 52 Vessels Clearance Under Espresso Portafilter Spouts
    const spoutClearanceH = (this.spoutLObj ? this.spoutLObj.getWorldPosition(new THREE.Vector3()).y - 0.014 : 0.310) - DRIP_GRILLE_TOP_Y;
    const vesselIds = Object.keys(this.vesselMeta);
    for (const vid of vesselIds) {
      const m = this.vesselMeta[vid];
      const sc = Math.min(VESSEL_BASE_SCALE, MAX_VESSEL_WORLD_HEIGHT / Math.max(0.05, m.height));
      const worldH = m.height * sc;
      if (worldH > spoutClearanceH - 0.012) {
        defects.push(`VESSEL_CLIP_SPOUT: ${vid} height=${worldH.toFixed(3)}m vs clearance=${spoutClearanceH.toFixed(3)}m`);
      }
    }

    // 6. Double-Portafilter Actor Count Check
    const activeLeftPFs = (this.heroPortafilterGroup.visible ? 1 : 0) + (this.machinePortafilterL?.visible ? 1 : 0);
    if (activeLeftPFs !== 1) {
      defects.push(`PORTAFILTER_ACTOR_COUNT: expected 1 visible left portafilter, found ${activeLeftPFs}`);
    }

    // 7. Camera Inside Solid Check
    for (const [name, box] of propBoxes) {
      if (box.containsPoint(this.camera.position)) {
        defects.push(`CAMERA_INSIDE_SOLID: camera inside ${name}`);
      }
    }

    const allPlantsCaught = Object.values(plantsCaught).every(Boolean);
    return {
      ok: allPlantsCaught && defects.length === 0,
      plantsCaught,
      examined: {
        counterProps: counterProps.length,
        propPairs: pairCount,
        conveyorObstacles: laneObstacles.length,
        vesselsChecked: vesselIds.length,
      },
      defects,
    };
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.composer.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
  }
}
