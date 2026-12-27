import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { DrinkRecipe, VenueDef } from '../data/gameCatalog';
import type { ThemeMode } from '../state/SaveManager';
import {
  createAnimatedStreamMaterial,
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

interface VesselMeta {
  height: number;
  liquidBottom: number;
  liquidTop: number;
  radiusBottom: number;
  radiusTop: number;
  isGlass: boolean;
  archetype: string;
}

interface IceCubeState {
  mesh: THREE.Mesh;
  y: number;
  vy: number;
  x: number;
  z: number;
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

/**
 * Flagship v1.3.0 Three.js WebGL2 Studio Cafe Engine
 * - High-Poly Sculpted Blender 5.3 Hero Tools (`hero_tools.glb`): Flared Milk Pitcher,
 *   Hammered Arabic Dallah, 32-Tine Bamboo Chasen, Walnut-Brass Tamper, Faceted Spice Shaker & Wall Clock.
 * - Real Analog Pressure Dial Texture (`gauge_brass.png`) mapped onto 3D espresso machine gauges.
 * - Mobile-Safe Selective Warm Bloom (`EffectComposer` + high-threshold `UnrealBloomPass` + `OutputPass`).
 * - Living Cafe Atmosphere: Real-time ticking Brass Analog Wall Clock, Sunlit Golden Dust Motes,
 *   and gentle morning breeze botanical foliage sway.
 * - Steam Wand Microfoam Frothing (60–65°C), Interactive Pitcher Wiggle for Botanical Latte Art,
 *   9.0 Bar Bullseye Micro-Zoom, and 360° Barista Photo Showcase Turntable Mode!
 */
export class CafeScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private rafId = 0;
  private pbrSet: ProceduralPBRSet;

  // Lighting & High-Contrast Studio Environment
  private pmrem: THREE.PMREMGenerator;
  private envLightTex: THREE.Texture | null = null;
  private envDarkTex: THREE.Texture | null = null;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fillLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private surgeLight: THREE.PointLight;
  private pendantLights: THREE.PointLight[] = [];
  private pendantBulbMats: THREE.MeshStandardMaterial[] = [];
  private counterSlabMats: THREE.MeshStandardMaterial[] = [];
  private backWallMats: THREE.MeshStandardMaterial[] = [];
  private conveyorRailMats: THREE.MeshStandardMaterial[] = [];
  private espressoGaugeMats: THREE.MeshStandardMaterial[] = [];
  private gaugeNeedleLeft: THREE.Object3D | null = null;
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
  private matchaGroup = new THREE.Group();
  private kettleGroup = new THREE.Group();
  private coldBrewGroup = new THREE.Group();
  private coldBrewTwinGroup = new THREE.Group();
  private clocheGroup = new THREE.Group();
  private trayGroup = new THREE.Group();
  private counterGroup = new THREE.Group();
  private vesselPrototypes = new Map<string, THREE.Object3D>();
  private vesselMeta: Record<string, VesselMeta> = {};

  // 5 Unique Architectural Venue Prop Groups + Equipment Evolution Accents
  private venuePropGroups: THREE.Group[] = [];
  private espressoCrownUpgrade = new THREE.Group();
  private grinderCollarUpgrade = new THREE.Group();

  // Articulated Rig References
  private leverPivot: THREE.Object3D | null = null;
  private leverAngle = 0;
  private activeVesselWrapper = new THREE.Group();
  private liquidMesh: THREE.Mesh;
  private liquidMat: THREE.ShaderMaterial;
  private causticsMesh: THREE.Mesh;
  private condensationGroup = new THREE.Group();
  private steamPlanes: THREE.Mesh[] = [];
  private steamMat: THREE.ShaderMaterial;
  private wandSteamMesh: THREE.Mesh;
  private wandSteamMat: THREE.ShaderMaterial;
  private pitcherMilkSwirlMesh!: THREE.Mesh;

  // Stage 1: Hero Portafilter + Rising Grounds Cone + Grounds Stream + Sculpted Blender Tamper
  private heroPortafilterGroup = new THREE.Group();
  private groundsMoundMesh!: THREE.Mesh;
  private groundsStreamMesh!: THREE.Mesh;
  private tamperGroup = new THREE.Group();
  private tampSequenceT = -1;

  // Stage 2, 2.5 (Steam), 3 & 4: Sculpted Blender Hero Tools + Animated Streams
  private activePourTool: PourToolType = 'pitcher';
  private pourPitcherGroup = new THREE.Group();
  private bambooWhiskGroup = new THREE.Group();
  private brassDallahGroup = new THREE.Group();
  private pourKettleGroup = new THREE.Group();
  private spiceShakerGroup = new THREE.Group();
  private shakerAnimT = -1;

  private espressoStreamMat: THREE.ShaderMaterial;
  private espressoStreamL: THREE.Mesh;
  private espressoStreamR: THREE.Mesh;
  private pourStreamMat: THREE.ShaderMaterial;
  private milkPourStream: THREE.Mesh;
  private splashRingMesh: THREE.Mesh;
  private splashRingT = -1;

  // Ice Cube Physics & Particle VFX Pool
  private iceCubes: IceCubeState[] = [];
  private particles: ParticleItem[] = [];
  private coinMeshes: ParticleItem[] = [];

  // Camera Choreography + Bullseye Micro-Zoom + 360 Showcase Turntable
  private camPosTarget = new THREE.Vector3(-0.34, 0.44, 1.18);
  private camLookCurrent = new THREE.Vector3(-0.36, 0.20, -0.06);
  private camLookTarget = new THREE.Vector3(-0.36, 0.20, -0.06);
  private cameraKickY = 0;
  private bullseyeZoomActive = false;
  private showcaseMode = false;
  private showcaseAngle = 0;
  private hitStopTimer = 0;

  // Interactive Pitcher Wiggle State (Stage 3 Pour)
  private pourWiggleX = 0; // -1..+1 horizontal finger sway
  private pourWiggleRichness = 0; // 0..1 accumulated rosette wiggle craft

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

  constructor(container: HTMLElement) {
    this.container = container;
    this.pbrSet = createProceduralPBRTextures();

    const initW = container.clientWidth || window.innerWidth;
    const initH = Math.max(1, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(initW, initH);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#D5C2A8');
    this.scene.fog = new THREE.Fog('#D5C2A8', 4.4, 9.5);

    this.camera = new THREE.PerspectiveCamera(52, initW / initH, 0.06, 20);
    this.updateResponsiveFov();
    this.camera.position.copy(this.camPosTarget);
    this.camera.lookAt(this.camLookCurrent);

    // Mobile-Safe Selective Warm Bloom Post-Processing Pipeline
    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.composer.setSize(initW, initH);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(initW, initH),
      0.09, // Crisp subtle glint — zero white haze!
      0.26, // Tight cinematic radius
      1.55, // High HDR threshold so white ceramic & hinoki stay 100% razor-sharp
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.buildHighContrastStudioEnvironments();
    this.scene.environment = this.envLightTex;

    // Grounded High-Contrast Sunlit Japanese-Nordic Lighting Rig
    this.hemiLight = new THREE.HemisphereLight('#F7E8D2', '#5C4028', 0.48);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#FFE0AE', 2.15);
    this.sunLight.position.set(1.8, 2.55, 1.35);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 0.4;
    this.sunLight.shadow.camera.far = 7.5;
    this.sunLight.shadow.camera.left = -1.6;
    this.sunLight.shadow.camera.right = 1.6;
    this.sunLight.shadow.camera.top = 1.6;
    this.sunLight.shadow.camera.bottom = -1.2;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.015;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight('#BCD4EC', 0.38);
    this.fillLight.position.set(-2.0, 1.1, 1.4);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight('#FFD18A', 0.72);
    this.rimLight.position.set(-0.6, 1.8, -1.8);
    this.scene.add(this.rimLight);

    this.surgeLight = new THREE.PointLight('#FFC04C', 0.0, 2.4, 1.8);
    this.surgeLight.position.set(0.0, 0.52, 0.28);
    this.scene.add(this.surgeLight);

    // Barista Under-Group Warm Work Light illuminating drip tray & twin golden crema streams
    const groupWorkLight = new THREE.PointLight('#FFD799', 1.05, 0.90, 1.6);
    groupWorkLight.position.set(-0.15, 0.28, 0.06);
    this.scene.add(groupWorkLight);

    for (const px of [-0.78, 0.0, 0.78]) {
      const pl = new THREE.PointLight('#FFA94A', 0.22, 3.2, 1.6);
      pl.position.set(px, 1.08, 0.05);
      this.scene.add(pl);
      this.pendantLights.push(pl);
    }

    // Window backdrop & sunbeam shafts
    this.rainWindowMat = createRainWindowMaterial();
    const winPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 1.82), this.rainWindowMat);
    winPlane.position.set(0, 0.92, -1.33);
    this.scene.add(winPlane);

    this.sunbeamMat = createSunbeamMaterial();
    this.sunbeamMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 1.55), this.sunbeamMat);
    this.sunbeamMesh.position.set(0.02, 0.72, -0.52);
    this.sunbeamMesh.rotation.set(Math.PI * 0.27, 0, -0.06);
    this.scene.add(this.sunbeamMesh);

    this.buildSunlitDustMotes();

    // High-contrast 3D Meniscus & Botanical Latte Art Liquid Shader
    this.liquidMat = createLiquidShaderMaterial();
    const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 32, 6, false);
    unitCyl.translate(0, 0.5, 0);
    this.liquidMesh = new THREE.Mesh(unitCyl, this.liquidMat);
    this.liquidMesh.visible = false;

    // Soft sunlit glass caustics halo on tray
    this.causticsMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.18, 0.18),
      new THREE.MeshBasicMaterial({
        map: this.pbrSet.causticsTex,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.causticsMesh.rotation.x = -Math.PI * 0.5;
    this.causticsMesh.position.set(-0.02, 0.017, 0.0);
    this.trayGroup.add(this.causticsMesh);

    // Volumetric Steam Plumes above cup + left chrome steam wand
    this.steamMat = createVolumetricSteamMaterial();
    for (let i = 0; i < 2; i++) {
      const sp = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.22, 4, 8), this.steamMat);
      sp.rotation.y = i * (Math.PI * 0.5);
      sp.visible = false;
      this.steamPlanes.push(sp);
      this.activeVesselWrapper.add(sp);
    }
    this.wandSteamMat = createVolumetricSteamMaterial();
    this.wandSteamMat.uniforms.uOpacity.value = 0.0;
    this.wandSteamMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.22, 4, 8), this.wandSteamMat);
    this.wandSteamMesh.position.set(-0.30, 0.17, 0.02);
    this.scene.add(this.wandSteamMesh);

    // Luminous Molten Golden Tiger-Striped Twin Espresso Extraction Streams
    this.espressoStreamMat = createAnimatedStreamMaterial('#78300A', '#F6BF5E');
    const esCurveL = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.165, 0),
      new THREE.Vector3(-0.005, 0.095, 0.004),
      new THREE.Vector3(-0.001, 0.0, 0.002),
    ]);
    const esCurveR = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.165, 0),
      new THREE.Vector3(0.005, 0.095, 0.004),
      new THREE.Vector3(0.001, 0.0, 0.002),
    ]);
    this.espressoStreamL = new THREE.Mesh(new THREE.TubeGeometry(esCurveL, 14, 0.0074, 10, false), this.espressoStreamMat);
    this.espressoStreamR = new THREE.Mesh(new THREE.TubeGeometry(esCurveR, 14, 0.0074, 10, false), this.espressoStreamMat);
    this.espressoStreamL.visible = false;
    this.espressoStreamR.visible = false;
    this.scene.add(this.espressoStreamL, this.espressoStreamR);

    // Animated Curved Parabolic Pouring Ribbon
    this.pourStreamMat = createAnimatedStreamMaterial('#FFF9F0', '#E8D6BC');
    const pourCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.056, 0.215, 0),
      new THREE.Vector3(0.022, 0.175, 0),
      new THREE.Vector3(0.004, 0.095, 0),
      new THREE.Vector3(0.0, 0.0, 0),
    ]);
    this.milkPourStream = new THREE.Mesh(new THREE.TubeGeometry(pourCurve, 18, 0.0052, 12, false), this.pourStreamMat);
    this.milkPourStream.visible = false;
    this.scene.add(this.milkPourStream);

    // Crisp Circular Splash Crown Ring
    this.splashRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.012, 0.028, 24),
      new THREE.MeshBasicMaterial({ color: '#FFFDF8', transparent: true, opacity: 0.0, side: THREE.DoubleSide }),
    );
    this.splashRingMesh.rotation.x = -Math.PI * 0.5;
    this.splashRingMesh.visible = false;
    this.activeVesselWrapper.add(this.splashRingMesh);

    // Swirling white milk disc inside sculpted Blender milk pitcher (visible during Steam Wand frothing!)
    this.pitcherMilkSwirlMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.033, 24),
      new THREE.MeshStandardMaterial({ color: '#FFFBF2', roughness: 0.16 }),
    );
    this.pitcherMilkSwirlMesh.rotation.x = -Math.PI * 0.5;
    this.pitcherMilkSwirlMesh.position.set(0, 0.032, 0);
    this.pourPitcherGroup.add(this.pitcherMilkSwirlMesh);

    this.buildHeroPortafilter();
    this.buildPourKettleFallback();
    this.buildVenueArchitecturalProps();
    this.buildEquipmentEvolutionAccents();
    this.buildIceCubes();
    this.buildParticlePools();

    // Grounding shadows on wooden serving tray & cup
    const cupShadow = this.makeContactShadow(0.14, 0.14, 0.55);
    cupShadow.position.set(-0.02, 0.0155, 0.0);
    this.trayGroup.add(cupShadow);
    const trayShadow = this.makeContactShadow(0.36, 0.27, 0.65);
    trayShadow.position.set(0, 0.002, 0);
    this.trayGroup.add(trayShadow);

    this.activeVesselWrapper.position.set(-0.02, 0.016, 0.0);
    this.activeVesselWrapper.add(this.liquidMesh);
    this.activeVesselWrapper.add(this.condensationGroup);
    this.trayGroup.add(this.activeVesselWrapper);

    // Initially hide dynamic action tools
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
  }

  private buildSunlitDustMotes(): void {
    const count = 64;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 1.9;
      pos[i * 3 + 1] = 0.14 + Math.random() * 1.15;
      pos[i * 3 + 2] = -0.8 + Math.random() * 1.3;
    }
    this.dustBasePos = new Float32Array(pos);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: '#FFE7B5',
      size: 0.014,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustMotesPoints = new THREE.Points(geo, mat);
    this.scene.add(this.dustMotesPoints);
  }

  private makeContactShadow(w: number, d: number, opacity = 0.6): THREE.Mesh {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshBasicMaterial({
        map: this.pbrSet.contactShadowTex,
        transparent: true,
        opacity,
        depthWrite: false,
      }),
    );
    m.rotation.x = -Math.PI * 0.5;
    return m;
  }

  public setOnColdBrewDrip(fn: () => void): void {
    this.onColdBrewDripCallback = fn;
  }

  private buildHighContrastStudioEnvironments(): void {
    const createStudioEnv = (isDark: boolean) => {
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(isDark ? '#0B0806' : '#4E3A2A');
      const panels: Array<[THREE.Vector3, THREE.Vector3, string, number]> = isDark
        ? [
            [new THREE.Vector3(0, 3.0, 0), new THREE.Vector3(3.2, 0.1, 1.2), '#FFAE52', 4.5],
            [new THREE.Vector3(-2.6, 1.6, 2.0), new THREE.Vector3(0.1, 1.6, 2.2), '#E8923C', 2.8],
            [new THREE.Vector3(2.6, 1.4, 2.0), new THREE.Vector3(0.1, 1.8, 2.0), '#4B6994', 1.4],
          ]
        : [
            [new THREE.Vector3(0, 3.6, 0.6), new THREE.Vector3(4.2, 0.1, 1.4), '#FFF4DE', 3.2],
            [new THREE.Vector3(3.2, 1.8, 1.8), new THREE.Vector3(0.1, 2.2, 2.6), '#FFE0A4', 4.2],
            [new THREE.Vector3(-3.2, 1.6, 1.6), new THREE.Vector3(0.1, 2.0, 2.2), '#DCEBFF', 2.2],
            [new THREE.Vector3(0, 1.8, -3.2), new THREE.Vector3(2.6, 2.0, 0.1), '#FFE7BE', 2.8],
            [new THREE.Vector3(0, -2.5, 0), new THREE.Vector3(7, 0.1, 7), '#2B1B10', 1.0],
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
      return this.pmrem.fromScene(envScene, 0.035).texture;
    };
    this.envLightTex = createStudioEnv(false);
    this.envDarkTex = createStudioEnv(true);
  }

  private buildHeroPortafilter(): void {
    const brassMat = new THREE.MeshStandardMaterial({
      map: this.pbrSet.brassMap,
      normalMap: this.pbrSet.brassNormal,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: this.pbrSet.brassRoughness,
      metalness: 0.92,
      roughness: 0.24,
      envMapIntensity: 1.5,
    });
    const walnutMat = new THREE.MeshStandardMaterial({
      map: this.pbrSet.walnutMap,
      normalMap: this.pbrSet.walnutNormal,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.36,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#E5EAF0',
      metalness: 0.96,
      roughness: 0.10,
      envMapIntensity: 1.6,
    });
    const groundsMat = new THREE.MeshStandardMaterial({ color: '#2F1508', roughness: 0.92 });

    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.039, 0.044, 28), brassMat);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.0045, 10, 28), steelMat);
    rim.rotation.x = Math.PI * 0.5;
    rim.position.y = 0.022;
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.016, 0.135, 18), walnutMat);
    handle.rotation.x = Math.PI * 0.5;
    handle.position.set(0, 0.004, 0.098);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.034, 14), steelMat);
    neck.rotation.x = Math.PI * 0.5;
    neck.position.set(0, 0.004, 0.048);

    this.groundsMoundMesh = new THREE.Mesh(new THREE.ConeGeometry(0.039, 0.038, 22), groundsMat);
    this.groundsMoundMesh.position.y = 0.015;
    this.groundsMoundMesh.scale.set(1, 0.05, 1);

    this.heroPortafilterGroup.add(basket, rim, handle, neck, this.groundsMoundMesh);
    this.heroPortafilterGroup.position.set(-0.50, 0.128, -0.02);
    this.heroPortafilterGroup.rotation.y = 0.28;

    const groundsStreamMat = createAnimatedStreamMaterial('#281105', '#4D2612');
    this.groundsStreamMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.013, 0.10, 12), groundsStreamMat);
    this.groundsStreamMesh.position.set(-0.50, 0.185, -0.02);
    this.groundsStreamMesh.visible = false;
  }

  private buildPourKettleFallback(): void {
    const ceramicMat = new THREE.MeshStandardMaterial({
      map: this.pbrSet.ceramicMap,
      normalMap: this.pbrSet.stonewareNormal,
      roughness: 0.24,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      map: this.pbrSet.brassMap,
      normalMap: this.pbrSet.brassNormal,
      normalScale: new THREE.Vector2(0.16, 0.16),
      metalness: 0.92,
      roughness: 0.22,
      envMapIntensity: 1.5,
    });
    const walnutMat = new THREE.MeshStandardMaterial({ map: this.pbrSet.walnutMap, roughness: 0.34 });
    const kBody = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 0.105, 24), ceramicMat);
    const kLid = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.039, 0.009, 24), brassMat);
    kLid.position.y = 0.056;
    const kKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.012, 0.016, 16), walnutMat);
    kKnob.position.y = 0.068;
    const kSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.007, 0.11, 12), brassMat);
    kSpout.position.set(-0.068, 0.012, 0);
    kSpout.rotation.z = 0.72;
    const kHandle = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.0055, 10, 20, Math.PI), walnutMat);
    kHandle.position.set(0.048, 0.0, 0);
    kHandle.rotation.z = -Math.PI * 0.5;
    this.pourKettleGroup.add(kBody, kLid, kKnob, kSpout, kHandle);
  }

  private buildVenueArchitecturalProps(): void {
    const brassMat = new THREE.MeshStandardMaterial({
      map: this.pbrSet.brassMap,
      normalMap: this.pbrSet.brassNormal,
      normalScale: new THREE.Vector2(0.18, 0.18),
      metalness: 0.90,
      roughness: 0.24,
      envMapIntensity: 1.45,
    });
    const bambooMat = new THREE.MeshStandardMaterial({
      map: this.pbrSet.hinokiMap,
      normalMap: this.pbrSet.hinokiNormal,
      roughness: 0.44,
    });
    const washiMat = new THREE.MeshStandardMaterial({
      color: '#FFECC2',
      emissive: '#FFAA44',
      emissiveIntensity: 1.15,
      roughness: 0.85,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#DCF2E8',
      roughness: 0.06,
      transparent: true,
      opacity: 0.26,
      clearcoat: 1.0,
    });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#2F6C36', roughness: 0.48 });
    const terraMat = new THREE.MeshStandardMaterial({ color: '#B46442', roughness: 0.44 });
    const travertineMat = new THREE.MeshStandardMaterial({ color: '#E2D6C2', roughness: 0.54 });
    const marbleMat = new THREE.MeshStandardMaterial({ color: '#EDE6D8', roughness: 0.16, metalness: 0.04 });

    for (let i = 0; i < 5; i++) {
      const grp = new THREE.Group();
      grp.visible = i === 0;
      this.venuePropGroups.push(grp);
      this.scene.add(grp);
    }

    const v0Plaque = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.012, 0.04), brassMat);
    v0Plaque.position.set(-0.34, 0.006, 0.46);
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
    for (const px of [-0.92, 0.92]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.068, 0.14, 18), terraMat);
      pot.position.set(px, 0.07, 0.18);
      this.venuePropGroups[2].add(pot);
      for (let f = 0; f < 6; f++) {
        const ang = (f / 6) * Math.PI * 2;
        const frond = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), leafMat);
        frond.scale.set(0.55, 1.45, 0.25);
        frond.position.set(px + Math.cos(ang) * 0.06, 0.20 + (f % 2) * 0.04, 0.18 + Math.sin(ang) * 0.06);
        frond.rotation.set(Math.sin(ang) * 0.5, ang, Math.cos(ang) * 0.4);
        this.botanicalNodes.push(frond);
        this.venuePropGroups[2].add(frond);
      }
    }

    const stoneTrim = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.018, 0.08), travertineMat);
    stoneTrim.position.set(0, 0.008, 0.49);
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
      col.position.set(cx, 0.92, -0.68);
      this.venuePropGroups[4].add(col);
    }
    const marbleRunner = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.006, 0.34), marbleMat);
    marbleRunner.position.set(0, 0.003, 0.28);
    this.venuePropGroups[4].add(marbleRunner);
  }

  private buildEquipmentEvolutionAccents(): void {
    const goldMat = new THREE.MeshStandardMaterial({
      map: this.pbrSet.brassMap,
      normalMap: this.pbrSet.brassNormal,
      normalScale: new THREE.Vector2(0.16, 0.16),
      emissive: '#7E520E',
      emissiveIntensity: 0.32,
      metalness: 0.96,
      roughness: 0.14,
      envMapIntensity: 1.65,
    });
    const crownRing = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.009, 10, 32), goldMat);
    crownRing.rotation.x = Math.PI * 0.5;
    crownRing.scale.set(1.45, 0.92, 1.0);
    crownRing.position.set(0, 0.555, -0.06);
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
    const iceGeo = new THREE.BoxGeometry(0.019, 0.019, 0.019);
    const iceMat = new THREE.MeshPhysicalMaterial({
      color: '#E6F5FF',
      roughness: 0.05,
      metalness: 0.02,
      transmission: 0.78,
      transparent: true,
      opacity: 0.82,
      clearcoat: 1.0,
      ior: 1.31,
      envMapIntensity: 1.6,
    });
    const offsets = [
      [-0.011, 0.008],
      [0.012, -0.006],
      [-0.003, -0.012],
      [0.007, 0.011],
    ];
    for (const [ox, oz] of offsets) {
      const m = new THREE.Mesh(iceGeo, iceMat);
      m.visible = false;
      this.activeVesselWrapper.add(m);
      this.iceCubes.push({
        mesh: m,
        y: 0.22,
        vy: 0,
        x: ox,
        z: oz,
        rotSpeed: new THREE.Vector3((Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.6),
        active: false,
      });
    }
  }

  private buildParticlePools(): void {
    const speckGeo = new THREE.DodecahedronGeometry(0.0048, 0);
    for (let i = 0; i < 90; i++) {
      const mat = new THREE.MeshStandardMaterial({ color: '#3B1E0D', roughness: 0.55 });
      const mesh = new THREE.Mesh(speckGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.8,
        gravity: -2.2,
        spin: 3.0,
        active: false,
      });
    }

    const coinGeo = new THREE.CylinderGeometry(0.023, 0.023, 0.005, 20);
    coinGeo.rotateX(Math.PI * 0.5);
    const coinMat = new THREE.MeshStandardMaterial({
      map: this.pbrSet.brassMap,
      emissive: '#7E500A',
      emissiveIntensity: 0.35,
      metalness: 0.95,
      roughness: 0.16,
      envMapIntensity: 1.6,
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

    // Load Nano Banana 0-12 bar pressure dial texture for real 3D espresso machine gauges!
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
        // Apply crisp real analog 0-12 bar dial decals directly on 3D machine gauges!
        if (gaugeDialTex) {
          for (const gx of [-0.26, 0.26]) {
            const decal = new THREE.Mesh(
              new THREE.CircleGeometry(0.0365, 32),
              new THREE.MeshStandardMaterial({
                map: gaugeDialTex,
                transparent: true,
                roughness: 0.38,
                metalness: 0.05,
                envMapIntensity: 0.5,
              }),
            );
            decal.position.set(gx, 0.415, 0.2048);
            g.add(decal);
          }
        }
        this.espressoGroup.add(g);
        this.espressoGroup.position.set(0.0, 0.0, -0.22);
        const s = this.makeContactShadow(0.84, 0.68, 0.72);
        s.position.set(0, 0.002, 0.02);
        this.espressoGroup.add(s);
        this.leverPivot = g.getObjectByName('EspressoLeverPivot') ?? null;
        this.gaugeNeedleLeft = g.getObjectByName('GaugeNeedle_0') ?? null;
      }],
      ['burr_grinder.glb', (g) => {
        this.enhanceMaterials(g);
        this.grinderGroup.add(g);
        this.grinderGroup.position.set(-0.54, 0.0, -0.10);
        this.grinderGroup.rotation.y = 0.28;
        const s = this.makeContactShadow(0.28, 0.34, 0.65);
        s.position.set(0, 0.002, 0);
        this.grinderGroup.add(s);
        this.grinderBeansMesh = g.getObjectByName('BG_BeanMass') ?? null;
      }],
      ['matcha_station.glb', (g) => {
        this.enhanceMaterials(g);
        this.matchaGroup.add(g);
        this.matchaGroup.position.set(0.54, 0.0, -0.12);
        this.matchaGroup.rotation.y = -0.26;
        const s = this.makeContactShadow(0.42, 0.32, 0.58);
        s.position.set(0, 0.002, 0);
        this.matchaGroup.add(s);
      }],
      ['gooseneck_kettle.glb', (g) => {
        this.enhanceMaterials(g);
        this.kettleGroup.add(g);
        this.kettleGroup.position.set(0.46, 0.0, 0.24);
        this.kettleGroup.rotation.y = -0.62;
        const s = this.makeContactShadow(0.42, 0.26, 0.55);
        s.position.set(0.08, 0.002, 0);
        this.kettleGroup.add(s);
      }],
      ['cold_brew_tower.glb', (g) => {
        this.enhanceMaterials(g);
        this.coldBrewGroup.add(g);
        this.coldBrewGroup.position.set(-0.86, 0.0, -0.20);
        this.coldBrewGroup.rotation.y = 0.34;
        const twin = g.clone(true);
        this.coldBrewTwinGroup.add(twin);
        this.coldBrewTwinGroup.position.set(-1.12, 0.0, -0.05);
        this.coldBrewTwinGroup.rotation.y = 0.42;
        this.coldBrewTwinGroup.scale.setScalar(0.92);
        this.coldBrewTwinGroup.visible = false;
      }],
      ['pastry_cloche.glb', (g) => {
        this.enhanceMaterials(g);
        this.clocheGroup.add(g);
        this.clocheGroup.position.set(0.88, 0.0, -0.18);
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

    this.ready = true;
    this.startLoop();
  }

  private enhanceMaterials(root: THREE.Object3D, trackCounter = false, trackEspresso = false): void {
    type MatKind = 'hinoki' | 'hinoki_dark' | 'walnut' | 'brass' | 'copper' | 'ceramic' | 'solid';
    const PBR_PRESETS: Array<[string, string, number, number, number, MatKind]> = [
      ['BrushedBrass',      '#FFFFFF', 0.92, 0.24, 1.55, 'brass'],
      ['AntiqueBrass',      '#DEC48E', 0.88, 0.30, 1.40, 'brass'],
      ['PolishedCopper',    '#FFFFFF', 0.94, 0.20, 1.60, 'copper'],
      ['ChromeSteel',       '#EEF2F6', 0.98, 0.08, 1.65, 'solid'],
      ['DarkAnodizedSteel', '#7A614C', 0.48, 0.36, 1.25, 'brass'],
      ['HinokiWood',        '#FFFFFF', 0.00, 0.48, 0.78, 'hinoki'],
      ['HinokiDark',        '#C49664', 0.00, 0.50, 0.72, 'hinoki_dark'],
      ['WalnutWood',        '#FFFFFF', 0.04, 0.36, 0.90, 'walnut'],
      ['BambooNatural',     '#E8D08E', 0.00, 0.44, 0.78, 'hinoki'],
      ['MatteCeramicWhite', '#FFFFFF', 0.00, 0.24, 1.00, 'ceramic'],
      ['CeramicCream',      '#F2E5CE', 0.00, 0.28, 0.95, 'ceramic'],
      ['CeramicSage',       '#98B08E', 0.00, 0.26, 0.95, 'ceramic'],
      ['CeramicMatchaDark', '#244A2D', 0.00, 0.28, 0.95, 'ceramic'],
      ['StonewareSpeckle',  '#6E5F4E', 0.00, 0.54, 0.80, 'ceramic'],
      ['TerracottaGlaze',   '#BC6644', 0.00, 0.36, 0.88, 'ceramic'],
      ['CeramicBlush',      '#DEC0B6', 0.00, 0.26, 0.92, 'ceramic'],
      ['CeramicObsidian',   '#1E1B1A', 0.08, 0.20, 1.10, 'solid'],
      ['CeramicCobalt',     '#2C476D', 0.00, 0.22, 0.98, 'ceramic'],
      ['RoastedBean',       '#2E1508', 0.08, 0.26, 0.95, 'solid'],
      ['MatchaPowder',      '#368028', 0.00, 0.84, 0.55, 'solid'],
      ['LinenFabric',       '#E6DAC4', 0.00, 0.88, 0.55, 'solid'],
      ['JapanesePlaster',   '#D8C8B2', 0.00, 0.82, 0.55, 'ceramic'],
      ['PastryCroissant',   '#BE7128', 0.00, 0.44, 0.78, 'solid'],
      ['PastryPistachio',   '#7FA242', 0.00, 0.56, 0.72, 'solid'],
      ['DialEnamel',        '#EFE4CE', 0.00, 0.42, 0.45, 'solid'],
      ['BotanicalLeaf',     '#2D6935', 0.00, 0.46, 0.72, 'solid'],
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
          obj.renderOrder = 3;
          return new THREE.MeshPhysicalMaterial({
            color: mName.includes('Smoked') ? '#705842' : '#FFFFFF',
            roughness: 0.04,
            metalness: 0.04,
            clearcoat: 1.0,
            clearcoatRoughness: 0.04,
            transparent: true,
            opacity: mName.includes('Smoked') ? 0.50 : 0.30,
            depthWrite: false,
            side: THREE.DoubleSide,
            envMapIntensity: 1.7,
          });
        }
        if (mName.includes('AmberBulbGlow')) {
          m.color.set('#FFE0A0');
          m.emissive = new THREE.Color('#FFAE48');
          m.emissiveIntensity = 1.4;
          this.pendantBulbMats.push(m);
          return m;
        }
        for (const [prefix, hex, metal, rough, envInt, kind] of PBR_PRESETS) {
          if (mName.startsWith(prefix)) {
            if (m.map) {
              m.aoMap = m.map;
              m.aoMap.channel = 0;
              m.aoMapIntensity = 0.55;
              m.map = null;
            }
            m.color.set(hex);
            m.metalness = metal;
            m.roughness = rough;
            m.envMapIntensity = envInt;

            if (kind === 'hinoki' || kind === 'hinoki_dark') {
              m.map = this.pbrSet.hinokiMap;
              m.normalMap = this.pbrSet.hinokiNormal;
              m.normalScale = new THREE.Vector2(0.48, 0.48);
              m.roughnessMap = this.pbrSet.hinokiRoughness;
            } else if (kind === 'walnut') {
              m.map = this.pbrSet.walnutMap;
              m.normalMap = this.pbrSet.walnutNormal;
              m.normalScale = new THREE.Vector2(0.55, 0.55);
            } else if (kind === 'brass') {
              m.map = this.pbrSet.brassMap;
              m.normalMap = this.pbrSet.brassNormal;
              m.normalScale = new THREE.Vector2(0.16, 0.16);
              m.roughnessMap = this.pbrSet.brassRoughness;
            } else if (kind === 'copper') {
              m.map = this.pbrSet.copperMap;
              m.normalMap = this.pbrSet.brassNormal;
              m.normalScale = new THREE.Vector2(0.14, 0.14);
              m.roughnessMap = this.pbrSet.brassRoughness;
            } else if (kind === 'ceramic') {
              m.map = this.pbrSet.ceramicMap;
              m.normalMap = this.pbrSet.stonewareNormal;
              m.normalScale = new THREE.Vector2(0.34, 0.34);
              m.roughnessMap = this.pbrSet.stonewareRoughness;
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
          }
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
    this.dustMotesPoints.visible = !this.isDarkMode;

    if (this.isDarkMode) {
      this.scene.background = new THREE.Color('#130E0B');
      this.scene.fog = new THREE.Fog('#130E0B', 3.4, 7.6);
      this.scene.environment = this.envDarkTex;
      this.hemiLight.color.set('#5C4636');
      this.hemiLight.groundColor.set('#1C140F');
      this.hemiLight.intensity = 0.45;
      this.sunLight.color.set('#FFAE58');
      this.sunLight.intensity = 0.82;
      this.fillLight.color.set('#6A84AD');
      this.fillLight.intensity = 0.35;
      this.rimLight.intensity = 0.45;
      this.sunbeamMesh.visible = false;
      this.bloomPass.strength = 0.22;
      this.bloomPass.threshold = 1.18;
      this.bloomPass.radius = 0.34;
      for (const pl of this.pendantLights) pl.intensity = 2.65;
      for (const bm of this.pendantBulbMats) bm.emissiveIntensity = 4.6;
      this.renderer.toneMappingExposure = 1.00;
    } else {
      this.scene.background = new THREE.Color('#D5C2A8');
      this.scene.fog = new THREE.Fog('#D5C2A8', 4.4, 9.5);
      this.scene.environment = this.envLightTex;
      this.hemiLight.color.set('#F7E8D2');
      this.hemiLight.groundColor.set('#5C4028');
      this.hemiLight.intensity = 0.48;
      this.sunLight.color.set('#FFE0AE');
      this.sunLight.intensity = 2.15;
      this.fillLight.color.set('#BCD4EC');
      this.fillLight.intensity = 0.35;
      this.rimLight.intensity = 0.58;
      this.sunbeamMesh.visible = true;
      this.bloomPass.strength = 0.09;
      this.bloomPass.threshold = 1.55;
      this.bloomPass.radius = 0.26;
      for (const pl of this.pendantLights) pl.intensity = 0.16;
      for (const bm of this.pendantBulbMats) bm.emissiveIntensity = 1.1;
      this.renderer.toneMappingExposure = 0.90;
    }
  }

  public applyVenueStyle(venue: VenueDef): void {
    const cTint = new THREE.Color(venue.counterTint);
    const wTint = new THREE.Color(venue.wallTint).multiplyScalar(0.92);
    for (const m of this.counterSlabMats) m.color.copy(cTint);
    for (const m of this.backWallMats) m.color.copy(wTint);
    this.sunbeamMat.uniforms.uIntensity.value = 0.10 * venue.sunWarmth;
    this.venuePropGroups.forEach((grp, idx) => {
      grp.visible = idx === venue.index;
    });
  }

  public syncEquipmentVisuals(levels: Record<string, number>): void {
    const emLv = levels['espresso_machine'] ?? 0;
    const grLv = levels['burr_grinder'] ?? 0;
    const cbLv = levels['cold_brew_tower'] ?? 0;
    const cvLv = levels['ice_conveyor'] ?? 0;
    for (const gm of this.espressoGaugeMats) {
      gm.emissive = new THREE.Color('#FFDB8A');
      gm.emissiveIntensity = emLv >= 3 ? 0.7 : 0.0;
    }
    this.espressoCrownUpgrade.visible = emLv >= 7;
    this.grinderCollarUpgrade.visible = grLv >= 3;
    this.coldBrewTwinGroup.visible = cbLv >= 5;
    for (const cm of this.conveyorRailMats) {
      cm.emissive = new THREE.Color('#B57B1E');
      cm.emissiveIntensity = cvLv >= 3 ? 0.4 : 0.0;
    }
  }

  public setAromaSurge(active: boolean): void {
    this.aromaSurgeActive = active;
  }

  public setBullseyeZoom(active: boolean): void {
    this.bullseyeZoomActive = active;
  }

  public triggerMicroHitStop(durationSec = 0.075): void {
    this.hitStopTimer = Math.max(this.hitStopTimer, durationSec);
    this.cameraKickY = -0.010;
  }

  public setPourWiggle(normX: number, richness: number): void {
    this.pourWiggleX = THREE.MathUtils.clamp(normX, -1, 1);
    this.pourWiggleRichness = THREE.MathUtils.clamp(richness, 0, 1);
  }

  public isCurrentVesselGlass(): boolean {
    if (!this.currentDrink) return false;
    return Boolean(this.vesselMeta[this.currentDrink.vesselId]?.isGlass);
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
      this.showcaseAngle = 0.28;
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
    this.groundsMoundMesh.scale.set(1, 0.05, 1);
    this.heroPortafilterGroup.position.set(-0.50, 0.128, -0.02);
    this.heroPortafilterGroup.rotation.set(0, 0.28, 0);
    this.trayGroup.position.set(0.0, 0.0, 0.26);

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
      this.liquidMat.uniforms.uArtStyle.value = drink.index % 2 === 0 ? 1.0 : 0.0;
    }

    for (let i = this.activeVesselWrapper.children.length - 1; i >= 0; i--) {
      const ch = this.activeVesselWrapper.children[i];
      if (ch.userData.isVesselClone) this.activeVesselWrapper.remove(ch);
    }
    const proto = this.vesselPrototypes.get(drink.vesselId) ?? this.vesselPrototypes.get('vessel_01');
    const meta = this.vesselMeta[drink.vesselId] ?? {
      height: 0.11,
      liquidBottom: 0.012,
      liquidTop: 0.098,
      radiusBottom: 0.032,
      radiusTop: 0.038,
      isGlass: true,
      archetype: 'tumbler',
    };

    if (proto) {
      const clone = proto.clone(true);
      clone.userData.isVesselClone = true;
      clone.position.set(0, 0, 0);
      clone.scale.setScalar(1.38);
      this.activeVesselWrapper.add(clone);
    }

    const S = 1.38;
    const liqH = Math.max(0.04, (meta.liquidTop - meta.liquidBottom) * S);
    const rBot = meta.radiusBottom * S * 0.96;
    const rTop = meta.radiusTop * S * 0.96;
    const newGeo = new THREE.CylinderGeometry(rTop, rBot, liqH, 32, 8, false);
    const posAttr = newGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      posAttr.setY(i, (posAttr.getY(i) + liqH * 0.5) / liqH);
    }
    posAttr.needsUpdate = true;
    this.liquidMesh.geometry.dispose();
    this.liquidMesh.geometry = newGeo;
    this.liquidMesh.scale.set(1, liqH, 1);
    this.liquidMesh.position.set(0, meta.liquidBottom * S, 0);
    this.liquidMesh.visible = false;

    this.liquidMat.uniforms.uBaseColor.value.set(drink.baseColor);
    this.liquidMat.uniforms.uMidColor.value.set(drink.midColor);
    this.liquidMat.uniforms.uFoamColor.value.set(drink.foamColor);
    this.liquidMat.uniforms.uTopRadius.value = rTop;
    this.liquidMat.uniforms.uSwirlIntensity.value = drink.swirlIntensity;
    this.liquidMat.uniforms.uGarnishColor.value.set(GARNISH_HEX[drink.garnish] || '#3B1A0A');
    this.liquidMat.uniforms.uGarnishAmount.value = 0;
    this.liquidMat.uniforms.uFill.value = 0.001;
    this.liquidMat.uniforms.uSwirl.value = 0;
    this.liquidMat.uniforms.uLatteArtProgress.value = 0;
    this.liquidMat.uniforms.uWiggleAmount.value = 0;

    const primStream = drink.category === 'matcha_tea'
      ? drink.midColor
      : drink.category === 'arabic_spiced' || drink.category === 'cold_brew'
        ? drink.midColor
        : drink.foamColor;
    const stripeStream = drink.category === 'matcha_tea'
      ? drink.baseColor
      : drink.category === 'arabic_spiced' || drink.category === 'cold_brew'
        ? drink.baseColor
        : '#E8D2B5';
    this.pourStreamMat.uniforms.uPrimaryColor.value.set(primStream);
    this.pourStreamMat.uniforms.uStripeColor.value.set(stripeStream);

    const topRimY = meta.height * S;
    for (const sp of this.steamPlanes) {
      sp.position.set(0, topRimY + 0.095, 0);
      sp.visible = false;
    }
    for (const ic of this.iceCubes) {
      ic.active = false;
      ic.mesh.visible = false;
      ic.y = topRimY + 0.14;
      ic.vy = 0;
    }
    this.rebuildCondensationDroplets(drink.isIced, meta.radiusTop * S, meta.liquidBottom * S, topRimY);
  }

  private rebuildCondensationDroplets(show: boolean, radius: number, yBot: number, yTop: number): void {
    while (this.condensationGroup.children.length > 0) {
      this.condensationGroup.remove(this.condensationGroup.children[0]);
    }
    if (!show) return;
    const dropGeo = new THREE.SphereGeometry(0.0024, 6, 6);
    const dropMat = new THREE.MeshPhysicalMaterial({
      color: '#FFFFFF',
      roughness: 0.04,
      metalness: 0.05,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.72,
    });
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * Math.PI * 2;
      const h = yBot + Math.random() * (yTop - yBot) * 0.86;
      const d = new THREE.Mesh(dropGeo, dropMat);
      d.position.set(Math.cos(a) * (radius + 0.003), h, Math.sin(a) * (radius + 0.003));
      d.scale.set(1, 1.38, 0.7);
      this.condensationGroup.add(d);
    }
    this.condensationGroup.visible = false;
  }

  public triggerTamperPress(): void {
    this.tampSequenceT = 0;
    this.tamperGroup.visible = true;
    this.groundsStreamMesh.visible = false;
    this.cameraKickY = -0.014;
    this.spawnBurst(new THREE.Vector3(-0.50, 0.15, -0.02), 18, '#3B1B0A', 0.24);
  }

  public setStage(stage: BaristaStage): void {
    this.currentStage = stage;
    this.isActionHeld = false;
    this.bullseyeZoomActive = false;
    this.espressoStreamL.visible = false;
    this.espressoStreamR.visible = false;
    this.milkPourStream.visible = false;
    this.groundsStreamMesh.visible = false;
    this.pourPitcherGroup.visible = false;
    this.bambooWhiskGroup.visible = false;
    this.brassDallahGroup.visible = false;
    this.pourKettleGroup.visible = false;

    const isPortrait = this.camera.aspect < 0.75;
    if (stage === 'grind') {
      this.heroPortafilterGroup.visible = true;
      this.heroPortafilterGroup.position.set(-0.50, 0.128, -0.02);
      this.heroPortafilterGroup.rotation.set(0, 0.28, 0);
      this.camPosTarget.set(isPortrait ? -0.34 : -0.36, 0.44, isPortrait ? 1.18 : 1.05);
      this.camLookTarget.set(isPortrait ? -0.36 : -0.38, 0.20, -0.06);
      this.trayGroup.position.set(0.06, 0.0, 0.26);
    } else if (stage === 'extract') {
      this.heroPortafilterGroup.visible = false;
      if (this.currentDrink?.category === 'matcha_tea') {
        this.camPosTarget.set(0.0, 0.34, isPortrait ? 0.74 : 0.68);
        this.camLookTarget.set(-0.02, 0.12, 0.26);
        this.trayGroup.position.set(0.0, 0.0, 0.26);
      } else if (this.currentDrink?.category === 'arabic_spiced' || this.currentDrink?.category === 'cold_brew') {
        this.camPosTarget.set(0.04, 0.38, isPortrait ? 0.82 : 0.74);
        this.camLookTarget.set(0.0, 0.14, 0.26);
        this.trayGroup.position.set(0.0, 0.0, 0.26);
      } else {
        this.camPosTarget.set(isPortrait ? -0.10 : -0.12, 0.42, isPortrait ? 0.96 : 0.86);
        this.camLookTarget.set(-0.16, 0.25, -0.04);
        this.trayGroup.position.set(-0.15, 0.098, -0.04);
      }
    } else if (stage === 'steam') {
      // Micro-Stage: Sculpted Blender Milk Pitcher steaming under Left Chrome Steam Wand!
      this.heroPortafilterGroup.visible = false;
      this.camPosTarget.set(-0.24, 0.34, isPortrait ? 0.76 : 0.68);
      this.camLookTarget.set(-0.30, 0.16, 0.02);
      this.trayGroup.position.set(0.02, 0.0, 0.26);
    } else if (stage === 'ice') {
      this.camPosTarget.set(0.0, 0.31, isPortrait ? 0.72 : 0.66);
      this.camLookTarget.set(-0.02, 0.13, 0.26);
      this.trayGroup.position.set(0.0, 0.0, 0.26);
    } else if (stage === 'pour') {
      this.camPosTarget.set(0.0, 0.34, isPortrait ? 0.68 : 0.64);
      this.camLookTarget.set(-0.02, 0.12, 0.26);
      this.trayGroup.position.set(0.0, 0.0, 0.26);
    } else if (stage === 'garnish') {
      this.camPosTarget.set(0.04, 0.37, isPortrait ? 0.84 : 0.76);
      this.camLookTarget.set(0.0, 0.12, 0.26);
    } else if (stage === 'sliding') {
      this.camPosTarget.set(0.28, 0.50, isPortrait ? 1.48 : 1.24);
      this.camLookTarget.set(0.42, 0.16, 0.20);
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
      this.groundsMoundMesh.scale.set(1, 0.08 + this.grindProgress * 1.05, 1);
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
    const ic = this.iceCubes[index];
    if (!ic || ic.active) return;
    const meta = this.vesselMeta[this.currentDrink.vesselId];
    const topY = (meta?.height ?? 0.12) * 1.38;
    ic.active = true;
    ic.mesh.visible = true;
    ic.y = topY + 0.14;
    ic.vy = -0.52;
    ic.mesh.position.set(ic.x, ic.y, ic.z);

    this.splashRingT = 0;
    this.splashRingMesh.visible = true;
    const liqSurfY = ((meta?.liquidBottom ?? 0.012) + ((meta?.liquidTop ?? 0.11) - (meta?.liquidBottom ?? 0.012)) * Math.max(0.25, this.fillLevel)) * 1.38;
    this.splashRingMesh.position.set(0, liqSurfY + 0.004, 0);

    const wp = new THREE.Vector3();
    this.activeVesselWrapper.getWorldPosition(wp);
    this.spawnBurst(new THREE.Vector3(wp.x, wp.y + liqSurfY, wp.z), 12, '#F2FAFF', 0.46);
  }

  public dropAllRemainingIceCubes(): void {
    for (let i = 0; i < this.iceCubes.length; i++) {
      if (!this.iceCubes[i].active) this.dropSingleIceCube(i);
    }
  }

  public triggerGarnishSparkle(): void {
    this.shakerAnimT = 0;
    this.spiceShakerGroup.visible = true;
    const col = GARNISH_HEX[this.currentDrink?.garnish ?? 'cocoa'] ?? '#3B1A0A';
    const wp = new THREE.Vector3();
    this.activeVesselWrapper.getWorldPosition(wp);
    this.spawnBurst(new THREE.Vector3(wp.x, wp.y + 0.25, wp.z), 34, col, 0.28);
  }

  public triggerCoinBurst(count = 10): void {
    const wp = new THREE.Vector3();
    this.trayGroup.getWorldPosition(wp);
    let spawned = 0;
    for (const c of this.coinMeshes) {
      if (c.active) continue;
      c.active = true;
      c.life = 0;
      c.maxLife = 0.95 + Math.random() * 0.4;
      c.mesh.visible = true;
      c.mesh.position.set(wp.x + (Math.random() - 0.5) * 0.14, wp.y + 0.15, wp.z + (Math.random() - 0.5) * 0.1);
      c.vel.set((Math.random() - 0.5) * 0.72, 1.3 + Math.random() * 0.65, (Math.random() - 0.5) * 0.4);
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  private spawnBurst(origin: THREE.Vector3, count: number, colorHex: string, speed: number): void {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.active) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.45 + Math.random() * 0.38;
      p.gravity = -1.7;
      p.mesh.visible = true;
      (p.mesh.material as THREE.MeshStandardMaterial).color.set(colorHex);
      p.mesh.position.copy(origin).add(new THREE.Vector3((Math.random() - 0.5) * 0.04, 0, (Math.random() - 0.5) * 0.04));
      p.vel.set((Math.random() - 0.5) * speed, 0.18 + Math.random() * speed * 0.65, (Math.random() - 0.5) * speed);
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  private spawnCoffeeGroundDrop(): void {
    for (const p of this.particles) {
      if (p.active) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.36;
      p.gravity = -2.4;
      p.mesh.visible = true;
      (p.mesh.material as THREE.MeshStandardMaterial).color.set(
        this.currentDrink?.category === 'matcha_tea' ? '#368028' : '#2C1306',
      );
      p.mesh.position.set(-0.50 + (Math.random() - 0.5) * 0.025, 0.22, -0.02 + (Math.random() - 0.5) * 0.025);
      p.vel.set((Math.random() - 0.5) * 0.08, -0.28, (Math.random() - 0.5) * 0.05);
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
    this.camera.aspect = w / h;
    this.updateResponsiveFov();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
  };

  private startLoop(): void {
    const tick = () => {
      this.rafId = requestAnimationFrame(tick);
      const rawDt = Math.min(0.05, this.clock.getDelta());
      // Subtle 75ms micro hit-stop freeze pulse on 9.0 Bar Bullseye!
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
          bx + Math.sin(t * 0.45 + i * 1.3) * 0.045,
          by + Math.cos(t * 0.32 + i * 0.9) * 0.035,
          bz + Math.sin(t * 0.28 + i * 2.1) * 0.03,
        );
      }
      attr.needsUpdate = true;
    }

    for (let i = 0; i < this.botanicalNodes.length; i++) {
      this.botanicalNodes[i].rotation.z = Math.sin(t * 1.15 + i * 0.9) * 0.038;
    }

    // 2. Camera Choreography (360° Barista Showcase Orbit OR Stage Choreography + Bullseye Micro-Zoom)
    const camLerp = 1 - Math.exp(-6.2 * dt);
    if (this.showcaseMode) {
      this.showcaseAngle += dt * 0.52;
      const r = 0.56;
      const desiredPos = new THREE.Vector3(
        -0.02 + Math.sin(this.showcaseAngle) * r,
        0.31,
        0.26 + Math.cos(this.showcaseAngle) * r,
      );
      this.camera.position.lerp(desiredPos, camLerp);
      this.camLookCurrent.lerp(new THREE.Vector3(-0.02, 0.13, 0.26), camLerp);
      this.camera.lookAt(this.camLookCurrent);
    } else {
      const targetPos = this.camPosTarget.clone();
      if (this.bullseyeZoomActive) targetPos.z -= 0.075;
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
      this.aromaSurgeActive ? 2.4 + Math.sin(t * 6) * 0.35 : 0.0,
      0.08,
    );

    // 4. Stage 1: Grind -> Tamp -> Portafilter Fly & Lock-In
    const grindingNow = this.currentStage === 'grind' && this.isActionHeld && this.tampSequenceT < 0;
    this.groundsStreamMesh.visible = grindingNow;
    if (grindingNow) {
      this.grinderGroup.position.x = -0.54 + Math.sin(t * 78) * 0.0028;
      if (this.grinderBeansMesh) this.grinderBeansMesh.rotation.y += dt * 7.5;
      this.spawnCoffeeGroundDrop();
      this.spawnCoffeeGroundDrop();
    } else {
      this.grinderGroup.position.x = THREE.MathUtils.lerp(this.grinderGroup.position.x, -0.54, 0.2);
    }

    if (this.tampSequenceT >= 0) {
      this.tampSequenceT += dt * 1.35;
      if (this.tampSequenceT <= 0.45) {
        const p = this.tampSequenceT / 0.45;
        const press = Math.sin(p * Math.PI);
        this.tamperGroup.visible = true;
        this.tamperGroup.position.set(-0.50, 0.26 - press * 0.115, -0.02);
        this.groundsMoundMesh.scale.y = THREE.MathUtils.lerp(this.groundsMoundMesh.scale.y, 0.30, press * 0.6);
      } else if (this.tampSequenceT <= 1.0) {
        this.tamperGroup.visible = false;
        const f = (this.tampSequenceT - 0.45) / 0.55;
        const ease = f * f * (3 - 2 * f);
        this.heroPortafilterGroup.position.set(
          THREE.MathUtils.lerp(-0.50, -0.17, ease),
          THREE.MathUtils.lerp(0.128, 0.295, ease) + Math.sin(f * Math.PI) * 0.04,
          THREE.MathUtils.lerp(-0.02, -0.04, ease),
        );
        this.heroPortafilterGroup.rotation.y = THREE.MathUtils.lerp(0.28, -0.68, ease);
      } else {
        this.tampSequenceT = -1;
        this.tamperGroup.visible = false;
        this.heroPortafilterGroup.visible = false;
      }
    }

    // 5. Stage 2 (Extract/Whisk/Bloom) & Stage 2.5 (Steam Wand Microfoam Frothing)
    const isEspressoExtract = this.currentStage === 'extract' && this.activePourTool === 'pitcher';
    const isMatchaWhisk = this.currentStage === 'extract' && this.activePourTool === 'chasen';
    const isBloomExtract = this.currentStage === 'extract' && (this.activePourTool === 'dallah' || this.activePourTool === 'kettle');
    const isSteamStage = this.currentStage === 'steam';

    const targetLever = isEspressoExtract && this.isActionHeld ? 0.96 : 0.0;
    this.leverAngle = THREE.MathUtils.lerp(this.leverAngle, targetLever, 1 - Math.exp(-10 * dt));
    if (this.leverPivot) this.leverPivot.rotation.x = this.leverAngle;
    if (this.gaugeNeedleLeft) {
      this.gaugeNeedleLeft.rotation.z = THREE.MathUtils.lerp(
        this.gaugeNeedleLeft.rotation.z,
        2.0 - (this.extractPressure / 12) * 4.0,
        0.2,
      );
    }

    const extractingStreams = isEspressoExtract && this.isActionHeld;
    this.espressoStreamL.visible = extractingStreams;
    this.espressoStreamR.visible = extractingStreams;
    if (extractingStreams) {
      this.espressoStreamL.position.set(-0.188, 0.11, -0.028);
      this.espressoStreamR.position.set(-0.152, 0.11, -0.028);
    }

    // Steam Wand volumetric plume intensifies dramatically during Steam Wand Microfoam stage!
    const steamingNow = isSteamStage && this.isActionHeld;
    const targetWandSteam = steamingNow
      ? 0.72
      : extractingStreams
        ? 0.45
        : (this.aromaSurgeActive ? 0.26 : 0.08) + 0.04 * Math.sin(t * 1.4);
    this.wandSteamMat.uniforms.uOpacity.value = THREE.MathUtils.lerp(this.wandSteamMat.uniforms.uOpacity.value, targetWandSteam, 0.14);

    // Bamboo Chasen 32-tine W-whisking
    this.bambooWhiskGroup.visible = isMatchaWhisk;
    if (isMatchaWhisk) {
      const whiskAmp = this.isActionHeld ? 0.022 : 0.002;
      const whiskFreq = this.isActionHeld ? 28.0 : 2.0;
      this.bambooWhiskGroup.position.set(
        -0.02 + Math.sin(t * whiskFreq) * whiskAmp,
        this.isActionHeld ? 0.145 : 0.22,
        0.26 + Math.sin(t * whiskFreq * 2) * whiskAmp * 0.55,
      );
      this.bambooWhiskGroup.rotation.y += dt * (this.isActionHeld ? 18 : 1.5);
      if (this.isActionHeld && Math.random() < 0.35) {
        this.spawnBurst(new THREE.Vector3(-0.02, 0.13, 0.26), 1, '#4C9B3A', 0.18);
      }
    }

    // Sculpted Blender Milk Pitcher (Steam Wand Frothing OR Interactive Wiggle Pour!)
    const activePouring = (this.currentStage === 'pour' || isBloomExtract) && this.isActionHeld;
    this.pourPitcherGroup.visible = isSteamStage || (this.currentStage === 'pour' && (this.activePourTool === 'pitcher' || this.activePourTool === 'chasen'));
    this.pitcherMilkSwirlMesh.visible = isSteamStage;
    this.brassDallahGroup.visible = (this.currentStage === 'pour' || isBloomExtract) && this.activePourTool === 'dallah';
    this.pourKettleGroup.visible = (this.currentStage === 'pour' || isBloomExtract) && this.activePourTool === 'kettle';
    this.milkPourStream.visible = activePouring;

    const spiralX = activePouring && this.activePourTool === 'kettle' ? Math.cos(t * 5.2) * 0.018 : 0;
    const spiralZ = activePouring && this.activePourTool === 'kettle' ? Math.sin(t * 5.2) * 0.018 : 0;
    const wiggleOffset = activePouring && this.activePourTool === 'pitcher' ? this.pourWiggleX * 0.024 : 0;

    if (isSteamStage) {
      // Positioned cleanly beneath left chrome steam wand tip (-0.295, 0.135, 0.02)
      const vortexJiggle = steamingNow ? Math.sin(t * 36) * 0.0022 : 0;
      this.pourPitcherGroup.position.set(-0.295 + vortexJiggle, 0.102, 0.025);
      this.pourPitcherGroup.rotation.z = THREE.MathUtils.lerp(this.pourPitcherGroup.rotation.z, steamingNow ? -0.18 : -0.06, 0.14);
      this.pitcherMilkSwirlMesh.position.y = 0.022 + this.steamTempNorm * 0.022;
      if (steamingNow && Math.random() < 0.3) {
        this.spawnBurst(new THREE.Vector3(-0.295, 0.155, 0.025), 1, '#FFFDF6', 0.16);
      }
    } else if (this.pourPitcherGroup.visible) {
      this.pourPitcherGroup.position.set(0.082 + wiggleOffset, 0.248, 0.26);
      this.pourPitcherGroup.rotation.z = THREE.MathUtils.lerp(this.pourPitcherGroup.rotation.z, activePouring ? 0.70 : 0.14, 1 - Math.exp(-11 * dt));
    }
    if (this.brassDallahGroup.visible) {
      this.brassDallahGroup.position.set(0.112, 0.258, 0.26);
      this.brassDallahGroup.rotation.z = THREE.MathUtils.lerp(this.brassDallahGroup.rotation.z, activePouring ? 0.54 : 0.10, 1 - Math.exp(-11 * dt));
    }
    if (this.pourKettleGroup.visible) {
      this.pourKettleGroup.position.set(0.105 + spiralX, 0.255, 0.26 + spiralZ);
      this.pourKettleGroup.rotation.z = THREE.MathUtils.lerp(this.pourKettleGroup.rotation.z, activePouring ? 0.48 : 0.08, 1 - Math.exp(-11 * dt));
    }
    if (activePouring) {
      this.milkPourStream.position.set(-0.02 + spiralX + wiggleOffset, 0.055, 0.26 + spiralZ);
    }

    // 6. Stage 4 Animated Blender Spice Shaker
    if (this.shakerAnimT >= 0) {
      this.shakerAnimT += dt * 2.1;
      const shake = Math.sin(this.shakerAnimT * Math.PI * 4) * 0.020;
      this.spiceShakerGroup.scale.setScalar(1.25);
      this.spiceShakerGroup.position.set(0.035, 0.215 + shake, 0.26);
      this.spiceShakerGroup.rotation.z = 2.45 + shake * 5;
      if (this.shakerAnimT >= 1.0) {
        this.shakerAnimT = -1;
        this.spiceShakerGroup.visible = false;
      }
    }

    // 7. Expanding Splash Ring Animation on Ice Impact
    if (this.splashRingT >= 0) {
      this.splashRingT += dt * 3.4;
      const s = 0.7 + this.splashRingT * 1.45;
      this.splashRingMesh.scale.set(s, s, 1);
      (this.splashRingMesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - this.splashRingT) * 0.85;
      if (this.splashRingT >= 1.0) {
        this.splashRingT = -1;
        this.splashRingMesh.visible = false;
      }
    }

    // 8. Update Liquid Shader, Interactive Rosetta Wiggle & Soft Glass Caustics
    this.liquidMesh.visible = this.fillLevel > 0.01;
    this.liquidMat.uniforms.uFill.value = THREE.MathUtils.lerp(this.liquidMat.uniforms.uFill.value, Math.max(0.001, this.fillLevel), 1 - Math.exp(-12 * dt));
    this.liquidMat.uniforms.uSwirl.value = THREE.MathUtils.lerp(this.liquidMat.uniforms.uSwirl.value, this.swirlProgress, 1 - Math.exp(-8 * dt));
    this.liquidMat.uniforms.uLatteArtProgress.value = THREE.MathUtils.lerp(this.liquidMat.uniforms.uLatteArtProgress.value, this.latteArtProgress, 1 - Math.exp(-7 * dt));
    this.liquidMat.uniforms.uWiggleAmount.value = THREE.MathUtils.lerp(this.liquidMat.uniforms.uWiggleAmount.value, this.pourWiggleRichness, 0.12);
    this.liquidMat.uniforms.uWigglePhase.value += dt * (1.2 + Math.abs(this.pourWiggleX) * 6.0);
    this.liquidMat.uniforms.uPouring.value = (extractingStreams || activePouring || (isMatchaWhisk && this.isActionHeld)) ? 1.0 : 0.0;
    this.liquidMat.uniforms.uGarnishAmount.value = THREE.MathUtils.lerp(this.liquidMat.uniforms.uGarnishAmount.value, this.garnishAmount, 1 - Math.exp(-10 * dt));

    const meta = this.currentDrink ? this.vesselMeta[this.currentDrink.vesselId] : null;
    const showCaustics = Boolean(meta?.isGlass && this.fillLevel > 0.15);
    const causticsMat = this.causticsMesh.material as THREE.MeshBasicMaterial;
    causticsMat.opacity = THREE.MathUtils.lerp(causticsMat.opacity, showCaustics ? (this.isDarkMode ? 0.25 : 0.52) : 0.0, 0.08);
    this.causticsMesh.rotation.z = t * 0.18;

    const showHotSteam = !this.currentDrink?.isIced && this.fillLevel > 0.22;
    this.steamMat.uniforms.uOpacity.value = THREE.MathUtils.lerp(
      this.steamMat.uniforms.uOpacity.value,
      showHotSteam ? (this.aromaSurgeActive ? 0.68 : this.goldenFlowActive ? 0.54 : 0.38) : 0.0,
      0.08,
    );
    for (const sp of this.steamPlanes) sp.visible = this.steamMat.uniforms.uOpacity.value > 0.02;

    // 9. Translucent 3D Ice Cube Buoyancy Physics
    const S = 1.38;
    const liqBottom = (meta?.liquidBottom ?? 0.012) * S;
    const liqTop = (meta?.liquidTop ?? 0.11) * S;
    const surfaceY = liqBottom + (liqTop - liqBottom) * Math.max(0.18, this.fillLevel) - 0.008;
    for (const ic of this.iceCubes) {
      if (!ic.active) continue;
      const targetY = surfaceY + Math.sin(t * 2.6 + ic.x * 40) * 0.0025;
      const force = (targetY - ic.y) * 28.0 - ic.vy * 4.2;
      ic.vy += force * dt;
      ic.y += ic.vy * dt;
      ic.mesh.position.set(ic.x, Math.max(liqBottom + 0.01, ic.y), ic.z);
      ic.mesh.rotation.x += ic.rotSpeed.x * dt * 0.25;
      ic.mesh.rotation.y += ic.rotSpeed.y * dt * 0.35;
    }

    // 10. Hinoki Serving Tray Slide + Liquid Slosh
    if (this.traySliding) {
      this.traySlideT = Math.min(1, this.traySlideT + dt * this.traySlideSpeed);
      const ease = 1 - Math.pow(1 - this.traySlideT, 3);
      this.trayGroup.position.x = THREE.MathUtils.lerp(0.0, 1.18, ease);
      this.liquidMat.uniforms.uSloshX.value = Math.sin(this.traySlideT * Math.PI) * -1.05 * (this.traySlideSpeed / 1.45);
    } else {
      this.liquidMat.uniforms.uSloshX.value = THREE.MathUtils.lerp(this.liquidMat.uniforms.uSloshX.value, 0, 0.15);
    }

    // 11. Cold-Brew Tower rhythmic slow amber drip
    this.coldBrewDropTimer += dt;
    if (this.coldBrewDropTimer > 2.4) {
      this.coldBrewDropTimer = 0;
      this.spawnBurst(new THREE.Vector3(-0.86, 0.32, -0.20), 1, '#4C200B', 0.02);
      if (this.coldBrewTwinGroup.visible) {
        this.spawnBurst(new THREE.Vector3(-1.12, 0.30, -0.05), 1, '#4C200B', 0.02);
      }
      this.onColdBrewDripCallback?.();
    }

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
        p.mesh.rotation.y += p.spin * dt;
        p.mesh.rotation.x += p.spin * 0.4 * dt;
      }
    };
    stepPool(this.particles);
    stepPool(this.coinMeshes);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.composer.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
  }
}
