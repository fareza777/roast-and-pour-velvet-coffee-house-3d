import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { DrinkRecipe, VenueDef } from '../data/gameCatalog';
import type { ThemeMode } from '../state/SaveManager';
import { createLiquidShaderMaterial } from '../shaders/liquidShader';
import {
  createRainWindowMaterial,
  createSunbeamMaterial,
  createVolumetricSteamMaterial,
} from '../shaders/steamShader';
import { createProceduralPBRTextures, type ProceduralPBRSet } from './ProceduralTextures';

export type BaristaStage = 'grind' | 'extract' | 'ice' | 'pour' | 'garnish' | 'sliding';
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
  cocoa: '#432010',
  cardamom: '#738C45',
  pistachio: '#7AA843',
  saffron: '#D43B1C',
  cinnamon: '#9C5525',
  rose: '#D96B84',
  matcha_dust: '#3D8C34',
  sesame: '#2B2927',
};

export class CafeScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private rafId = 0;
  private pbrSet: ProceduralPBRSet;

  // Lighting & Environment
  private pmrem: THREE.PMREMGenerator;
  private envLightTex: THREE.Texture | null = null;
  private envDarkTex: THREE.Texture | null = null;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fillLight: THREE.DirectionalLight;
  private surgeLight: THREE.PointLight;
  private pendantLights: THREE.PointLight[] = [];
  private pendantBulbMats: THREE.MeshStandardMaterial[] = [];
  private counterSlabMats: THREE.MeshStandardMaterial[] = [];
  private backWallMats: THREE.MeshStandardMaterial[] = [];
  private conveyorRailMats: THREE.MeshStandardMaterial[] = [];
  private espressoGaugeMats: THREE.MeshStandardMaterial[] = [];
  private sunbeamMat: THREE.ShaderMaterial;
  private sunbeamMesh: THREE.Mesh;
  private rainWindowMat: THREE.ShaderMaterial;

  // Loaded Blender GLB Groups
  private espressoGroup = new THREE.Group();
  private grinderGroup = new THREE.Group();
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

  // Mobile Hero Portafilter + Grounds Mound + Brushed-Brass Tamper (Stage 1)
  private heroPortafilterGroup = new THREE.Group();
  private groundsMoundMesh!: THREE.Mesh;
  private tamperGroup = new THREE.Group();
  private tamperAnimT = -1; // -1 inactive, 0..1 active press cycle

  // 4 Category-Specific Pouring / Whisking Tools (Stage 3)
  private activePourTool: PourToolType = 'pitcher';
  private pourPitcherGroup = new THREE.Group();
  private bambooWhiskGroup = new THREE.Group();
  private brassDallahGroup = new THREE.Group();
  private pourKettleGroup = new THREE.Group();
  private espressoStreamL: THREE.Mesh;
  private espressoStreamR: THREE.Mesh;
  private milkPourStream: THREE.Mesh;
  private milkStreamMat: THREE.MeshStandardMaterial;

  // Ice Cube Physics & Particle VFX Pool
  private iceCubes: IceCubeState[] = [];
  private particles: ParticleItem[] = [];
  private coinMeshes: ParticleItem[] = [];

  // Camera Choreography
  private camPosTarget = new THREE.Vector3(-0.14, 0.54, 1.62);
  private camLookCurrent = new THREE.Vector3(-0.12, 0.21, -0.06);
  private camLookTarget = new THREE.Vector3(-0.12, 0.21, -0.06);
  private cameraKickY = 0;

  // Gameplay Visual State
  private currentDrink: DrinkRecipe | null = null;
  private currentStage: BaristaStage = 'grind';
  private isActionHeld = false;
  private grindProgress = 0;
  private extractPressure = 0;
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

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#F3E8D8');
    this.scene.fog = new THREE.Fog('#F3E8D8', 3.6, 8.0);

    this.camera = new THREE.PerspectiveCamera(
      52,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.08,
      20,
    );
    this.updateResponsiveFov();
    this.camera.position.copy(this.camPosTarget);
    this.camera.lookAt(this.camLookCurrent);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.buildStudioEnvironments();
    this.scene.environment = this.envLightTex;

    // Studio Sunlit Lighting Rig
    this.hemiLight = new THREE.HemisphereLight('#FFF8EC', '#CBB596', 1.15);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#FFEAD0', 2.4);
    this.sunLight.position.set(1.4, 2.3, 1.5);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 0.5;
    this.sunLight.shadow.camera.far = 7.0;
    this.sunLight.shadow.camera.left = -1.6;
    this.sunLight.shadow.camera.right = 1.6;
    this.sunLight.shadow.camera.top = 1.6;
    this.sunLight.shadow.camera.bottom = -1.2;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight('#DCEBFF', 0.85);
    this.fillLight.position.set(-1.8, 1.2, 1.6);
    this.scene.add(this.fillLight);

    // Golden Aroma Surge 5x Fever warm accent light
    this.surgeLight = new THREE.PointLight('#FFC95E', 0.0, 2.4, 1.8);
    this.surgeLight.position.set(0.0, 0.52, 0.28);
    this.scene.add(this.surgeLight);

    // 3 Warm Amber Pendant Point Lights (glow cozily in Dark Mode)
    for (const px of [-0.78, 0.0, 0.78]) {
      const pl = new THREE.PointLight('#FFB35C', 0.35, 3.2, 1.6);
      pl.position.set(px, 1.10, 0.05);
      this.scene.add(pl);
      this.pendantLights.push(pl);
    }

    // Window backdrop plane behind slatted hinoki blinds
    this.rainWindowMat = createRainWindowMaterial();
    const winPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 1.82), this.rainWindowMat);
    winPlane.position.set(0, 0.92, -1.33);
    this.scene.add(winPlane);

    // Dappled golden sunbeams streaming through blinds
    this.sunbeamMat = createSunbeamMaterial();
    this.sunbeamMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 1.55), this.sunbeamMat);
    this.sunbeamMesh.position.set(0.02, 0.72, -0.52);
    this.sunbeamMesh.rotation.set(Math.PI * 0.27, 0, -0.06);
    this.scene.add(this.sunbeamMesh);

    // Liquid mesh & upgraded Botanical Latte Art GLSL shader
    this.liquidMat = createLiquidShaderMaterial();
    const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 32, 6, false);
    unitCyl.translate(0, 0.5, 0);
    this.liquidMesh = new THREE.Mesh(unitCyl, this.liquidMat);
    this.liquidMesh.visible = false;

    // Soft sunlit glass caustics halo projected onto serving tray for glass/iced vessels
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

    // Volumetric Steam Plumes above active cup + espresso wand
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
    this.wandSteamMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.19, 4, 8), this.wandSteamMat);
    this.wandSteamMesh.position.set(-0.30, 0.14, 0.02);
    this.scene.add(this.wandSteamMesh);

    // Twin silky tiger-striped espresso extraction streams
    const esGeo = new THREE.CylinderGeometry(0.0042, 0.0028, 0.22, 12);
    const esMat = new THREE.MeshStandardMaterial({
      color: '#6E3212',
      emissive: '#3D1906',
      emissiveIntensity: 0.4,
      roughness: 0.12,
      metalness: 0.1,
    });
    this.espressoStreamL = new THREE.Mesh(esGeo, esMat);
    this.espressoStreamR = new THREE.Mesh(esGeo, esMat);
    this.espressoStreamL.visible = false;
    this.espressoStreamR.visible = false;
    this.scene.add(this.espressoStreamL, this.espressoStreamR);

    // Silky pouring stream
    this.milkStreamMat = new THREE.MeshStandardMaterial({
      color: '#FBF4E8',
      roughness: 0.16,
      metalness: 0.05,
    });
    this.milkPourStream = new THREE.Mesh(new THREE.CylinderGeometry(0.0052, 0.0038, 0.24, 12), this.milkStreamMat);
    this.milkPourStream.visible = false;
    this.scene.add(this.milkPourStream);

    // Build Choreography Props, 4 Category Tools, 5 Venue Architectural Prop Groups & Gear Evolution
    this.buildHeroPortafilterAndTamper();
    this.buildCategoryPourTools();
    this.buildVenueArchitecturalProps();
    this.buildEquipmentEvolutionAccents();
    this.buildIceCubes();
    this.buildParticlePools();

    // Attach vessel wrapper onto wooden serving tray
    this.activeVesselWrapper.position.set(-0.02, 0.015, 0.0);
    this.activeVesselWrapper.add(this.liquidMesh);
    this.activeVesselWrapper.add(this.condensationGroup);
    this.trayGroup.add(this.activeVesselWrapper);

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
      this.heroPortafilterGroup,
      this.tamperGroup,
      this.pourPitcherGroup,
      this.bambooWhiskGroup,
      this.brassDallahGroup,
      this.pourKettleGroup,
    );

    window.addEventListener('resize', this.handleResize);
  }

  public setOnColdBrewDrip(fn: () => void): void {
    this.onColdBrewDripCallback = fn;
  }

  private buildStudioEnvironments(): void {
    const createRoomEnv = (isDark: boolean) => {
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(isDark ? '#1A130E' : '#F8EFE2');
      const panels: Array<[THREE.Vector3, THREE.Vector3, string, number]> = isDark
        ? [
            [new THREE.Vector3(0, 3.0, 0), new THREE.Vector3(4, 0.1, 4), '#FFB660', 3.2],
            [new THREE.Vector3(-2.5, 1.5, 2.0), new THREE.Vector3(0.1, 2.5, 3), '#E89B4C', 2.2],
            [new THREE.Vector3(2.5, 1.5, 2.0), new THREE.Vector3(0.1, 2.5, 3), '#6A83A8', 1.4],
          ]
        : [
            [new THREE.Vector3(0, 3.5, 0), new THREE.Vector3(5, 0.1, 5), '#FFF8EC', 2.6],
            [new THREE.Vector3(2.8, 1.8, 2.0), new THREE.Vector3(0.1, 3, 3.5), '#FFE2AD', 3.4],
            [new THREE.Vector3(-2.8, 1.5, 2.0), new THREE.Vector3(0.1, 3, 3.5), '#EAF3FF', 2.4],
            [new THREE.Vector3(0, 1.6, -3.0), new THREE.Vector3(4, 2.8, 0.1), '#FFF0CE', 3.0],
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
      return this.pmrem.fromScene(envScene, 0.04).texture;
    };
    this.envLightTex = createRoomEnv(false);
    this.envDarkTex = createRoomEnv(true);
  }

  private buildHeroPortafilterAndTamper(): void {
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#E0B04E',
      metalness: 0.9,
      roughness: 0.24,
      normalMap: this.pbrSet.brassNormal,
      normalScale: new THREE.Vector2(0.25, 0.25),
      roughnessMap: this.pbrSet.brassRoughness,
    });
    const walnutMat = new THREE.MeshStandardMaterial({
      color: '#5A351E',
      roughness: 0.36,
      normalMap: this.pbrSet.hinokiNormal,
      normalScale: new THREE.Vector2(0.3, 0.3),
    });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#E8ECF2', metalness: 0.96, roughness: 0.12 });
    const groundsMat = new THREE.MeshStandardMaterial({ color: '#3A1D0D', roughness: 0.88 });

    // Brushed-brass portafilter basket resting on burr grinder cradle during GRIND
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.042, 24), brassMat);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.004, 10, 24), steelMat);
    rim.rotation.x = Math.PI * 0.5;
    rim.position.y = 0.021;
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.015, 0.13, 18), walnutMat);
    handle.rotation.x = Math.PI * 0.5;
    handle.position.set(0, 0.004, 0.095);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.032, 14), steelMat);
    neck.rotation.x = Math.PI * 0.5;
    neck.position.set(0, 0.004, 0.046);

    // Rising conical mound of freshly ground coffee inside basket
    this.groundsMoundMesh = new THREE.Mesh(new THREE.ConeGeometry(0.037, 0.034, 20), groundsMat);
    this.groundsMoundMesh.position.y = 0.014;
    this.groundsMoundMesh.scale.set(1, 0.05, 1);

    this.heroPortafilterGroup.add(basket, rim, handle, neck, this.groundsMoundMesh);
    this.heroPortafilterGroup.position.set(-0.50, 0.128, -0.02);
    this.heroPortafilterGroup.rotation.y = 0.28;

    // Gleaming Brushed-Brass & Walnut Calibrated Espresso Tamper
    const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.037, 0.014, 24), steelMat);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.030, 0.018, 24), brassMat);
    collar.position.y = 0.016;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.015, 0.068, 20), walnutMat);
    grip.position.y = 0.058;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.022, 18, 12), brassMat);
    cap.scale.set(1, 0.45, 1);
    cap.position.y = 0.092;
    this.tamperGroup.add(baseDisc, collar, grip, cap);
    this.tamperGroup.visible = false;
  }

  private buildCategoryPourTools(): void {
    const ceramicMat = new THREE.MeshStandardMaterial({
      color: '#F7F2E9',
      roughness: 0.24,
      normalMap: this.pbrSet.stonewareNormal,
      normalScale: new THREE.Vector2(0.25, 0.25),
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#E2B252',
      roughness: 0.22,
      metalness: 0.92,
      normalMap: this.pbrSet.brassNormal,
      normalScale: new THREE.Vector2(0.25, 0.25),
    });
    const bambooMat = new THREE.MeshStandardMaterial({
      color: '#D8BE78',
      roughness: 0.44,
      normalMap: this.pbrSet.hinokiNormal,
      normalScale: new THREE.Vector2(0.3, 0.3),
    });
    const walnutMat = new THREE.MeshStandardMaterial({ color: '#5A351E', roughness: 0.36 });

    // 1. Ceramic & Brass Milk Pitcher (Espresso Lattes / Cappuccinos)
    const pBody = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.11, 24), ceramicMat);
    const pRim = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.008, 24), brassMat);
    pRim.position.y = 0.053;
    const pHandle = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.0045, 10, 20, Math.PI), brassMat);
    pHandle.position.set(0.042, 0.0, 0);
    pHandle.rotation.z = -Math.PI * 0.5;
    this.pourPitcherGroup.add(pBody, pRim, pHandle);
    this.pourPitcherGroup.visible = false;

    // 2. Handmade Bamboo Chasen Matcha Whisk (Ceremonial Matcha)
    const wHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.055, 20), bambooMat);
    wHandle.position.y = 0.068;
    const wThread = new THREE.Mesh(new THREE.TorusGeometry(0.015, 0.0025, 8, 20), walnutMat);
    wThread.rotation.x = Math.PI * 0.5;
    wThread.position.y = 0.042;
    this.bambooWhiskGroup.add(wHandle, wThread);
    // 16 curved delicate bamboo tines fanning into whisk dome
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const tine = new THREE.Mesh(new THREE.CylinderGeometry(0.0014, 0.0020, 0.068, 6), bambooMat);
      tine.position.set(Math.cos(ang) * 0.022, 0.008, Math.sin(ang) * 0.022);
      tine.rotation.z = -Math.cos(ang) * 0.28;
      tine.rotation.x = Math.sin(ang) * 0.28;
      this.bambooWhiskGroup.add(tine);
    }
    this.bambooWhiskGroup.visible = false;

    // 3. Hammered Brushed-Brass Arabic Dallah (Cardamom & Saffron Qahwa / Spiced Teas)
    const dBelly = new THREE.Mesh(new THREE.SphereGeometry(0.046, 24, 18), brassMat);
    dBelly.scale.set(1.0, 1.12, 1.0);
    const dNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.055, 24), brassMat);
    dNeck.position.y = 0.062;
    const dLid = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.055, 24), brassMat);
    dLid.position.y = 0.115;
    const dFinial = new THREE.Mesh(new THREE.SphereGeometry(0.008, 12, 10), brassMat);
    dFinial.position.y = 0.146;
    const dSpout = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.088, 14), brassMat);
    dSpout.position.set(-0.058, 0.042, 0);
    dSpout.rotation.z = 1.05;
    const dHandle = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.0045, 10, 20, Math.PI * 1.15), brassMat);
    dHandle.position.set(0.044, 0.032, 0);
    dHandle.rotation.z = -Math.PI * 0.55;
    this.brassDallahGroup.add(dBelly, dNeck, dLid, dFinial, dSpout, dHandle);
    this.brassDallahGroup.visible = false;

    // 4. Matte-White & Brass Gooseneck Pour-Over Kettle (V60 / Chemex / Cold Brew Bloom)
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
    this.pourKettleGroup.visible = false;
  }

  private buildVenueArchitecturalProps(): void {
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#E2B250',
      metalness: 0.90,
      roughness: 0.24,
      normalMap: this.pbrSet.brassNormal,
    });
    const bambooMat = new THREE.MeshStandardMaterial({
      color: '#D5BA74',
      roughness: 0.44,
      normalMap: this.pbrSet.hinokiNormal,
    });
    const washiMat = new THREE.MeshStandardMaterial({
      color: '#FFF5DF',
      emissive: '#FFB95C',
      emissiveIntensity: 0.85,
      roughness: 0.85,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#EEF9F4',
      roughness: 0.06,
      transparent: true,
      opacity: 0.24,
      clearcoat: 1.0,
    });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#397B40', roughness: 0.48 });
    const terraMat = new THREE.MeshStandardMaterial({ color: '#C47552', roughness: 0.42 });
    const travertineMat = new THREE.MeshStandardMaterial({ color: '#EFE7D8', roughness: 0.52 });
    const marbleMat = new THREE.MeshStandardMaterial({ color: '#F7F3EA', roughness: 0.16, metalness: 0.04 });

    for (let i = 0; i < 5; i++) {
      const grp = new THREE.Group();
      grp.visible = i === 0;
      this.venuePropGroups.push(grp);
      this.scene.add(grp);
    }

    // Venue 0: Minimalist Corner Kiosk (clean sunlit baseline + brass corner tray plaque)
    const v0Plaque = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.012, 0.04), brassMat);
    v0Plaque.position.set(-0.34, 0.006, 0.46);
    this.venuePropGroups[0].add(v0Plaque);

    // Venue 1: Sunlit Hinoki Tea House (Kyoto shoji bamboo screens + glowing washi paper lanterns)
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

    // Venue 2: Botanical Glasshouse Roastery (Conservatory brass skylight arches + lush planters)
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
        this.venuePropGroups[2].add(frond);
      }
    }

    // Venue 3: Coastal Terrace Bar (Travertine bar trim + breezy white pergola beams)
    const stoneTrim = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.018, 0.08), travertineMat);
    stoneTrim.position.set(0, 0.008, 0.49);
    this.venuePropGroups[3].add(stoneTrim);
    for (let b = 0; b < 7; b++) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.028, 0.055), travertineMat);
      beam.position.set(0, 1.38, -0.95 + b * 0.26);
      this.venuePropGroups[3].add(beam);
    }

    // Venue 4: Grand 3-Floor Flagship Roastery (Monumental Brass Chandelier Halo + Marble Inlay + Brass Columns)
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
      color: '#F4C95D',
      emissive: '#8A5D12',
      emissiveIntensity: 0.25,
      metalness: 0.96,
      roughness: 0.14,
      normalMap: this.pbrSet.brassNormal,
    });

    // Espresso Machine Lv.7+ Artisan Brushed-Gold Crown Halo atop Copper Dome
    const crownRing = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.009, 10, 32), goldMat);
    crownRing.rotation.x = Math.PI * 0.5;
    crownRing.scale.set(1.45, 0.92, 1.0);
    crownRing.position.set(0, 0.555, -0.06);
    this.espressoCrownUpgrade.add(crownRing);
    this.espressoCrownUpgrade.visible = false;
    this.espressoGroup.add(this.espressoCrownUpgrade);

    // Burr Grinder Lv.3+ Gleaming Gold Dosing Collar Accent
    const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.007, 10, 28), goldMat);
    collarRing.rotation.x = Math.PI * 0.5;
    collarRing.position.set(0, 0.312, -0.03);
    this.grinderCollarUpgrade.add(collarRing);
    this.grinderCollarUpgrade.visible = false;
    this.grinderGroup.add(this.grinderCollarUpgrade);
  }

  private buildIceCubes(): void {
    const iceGeo = new THREE.BoxGeometry(0.018, 0.018, 0.018);
    const iceMat = new THREE.MeshPhysicalMaterial({
      color: '#EEF8FF',
      roughness: 0.06,
      metalness: 0.0,
      transmission: 0.74,
      transparent: true,
      opacity: 0.78,
      clearcoat: 1.0,
      ior: 1.31,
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
    const speckGeo = new THREE.DodecahedronGeometry(0.0042, 0);
    for (let i = 0; i < 84; i++) {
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

    const coinGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.005, 20);
    coinGeo.rotateX(Math.PI * 0.5);
    const coinMat = new THREE.MeshStandardMaterial({
      color: '#EBC05A',
      emissive: '#8A5D12',
      emissiveIntensity: 0.35,
      metalness: 0.92,
      roughness: 0.18,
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
    const loadGlb = (file: string) =>
      new Promise<THREE.Group>((resolve, reject) => {
        loader.load(`./assets/models/${file}`, (gltf) => resolve(gltf.scene), undefined, reject);
      });

    const metaRes = await fetch('./assets/models/vessels_meta.json');
    this.vesselMeta = (await metaRes.json()) as Record<string, VesselMeta>;

    const queue: Array<[string, (g: THREE.Group) => void]> = [
      ['cafe_counter.glb', (g) => {
        this.enhanceMaterials(g, true);
        this.counterGroup.add(g);
      }],
      ['espresso_machine.glb', (g) => {
        this.enhanceMaterials(g, false, true);
        this.espressoGroup.add(g);
        this.espressoGroup.position.set(0.0, 0.0, -0.22);
        this.leverPivot = g.getObjectByName('EspressoLeverPivot') ?? null;
      }],
      ['burr_grinder.glb', (g) => {
        this.enhanceMaterials(g);
        this.grinderGroup.add(g);
        this.grinderGroup.position.set(-0.54, 0.0, -0.10);
        this.grinderGroup.rotation.y = 0.28;
      }],
      ['matcha_station.glb', (g) => {
        this.enhanceMaterials(g);
        this.matchaGroup.add(g);
        this.matchaGroup.position.set(0.54, 0.0, -0.12);
        this.matchaGroup.rotation.y = -0.26;
      }],
      ['gooseneck_kettle.glb', (g) => {
        this.enhanceMaterials(g);
        this.kettleGroup.add(g);
        this.kettleGroup.position.set(0.46, 0.0, 0.24);
        this.kettleGroup.rotation.y = -0.62;
      }],
      ['cold_brew_tower.glb', (g) => {
        this.enhanceMaterials(g);
        this.coldBrewGroup.add(g);
        this.coldBrewGroup.position.set(-0.86, 0.0, -0.20);
        this.coldBrewGroup.rotation.y = 0.34;
        // Clone a twin tower unlocked at Cold Brew Tower Lv.5+!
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
    type TexGroup = 'wood' | 'metal' | 'ceramic' | 'none';
    const PBR_PRESETS: Array<[string, string, number, number, number, TexGroup]> = [
      ['BrushedBrass',      '#E0B04E', 0.90, 0.24, 1.45, 'metal'],
      ['AntiqueBrass',      '#C68D34', 0.86, 0.30, 1.35, 'metal'],
      ['PolishedCopper',    '#DC7E52', 0.92, 0.20, 1.50, 'metal'],
      ['ChromeSteel',       '#EDF0F4', 0.96, 0.10, 1.55, 'none'],
      ['DarkAnodizedSteel', '#2A2725', 0.72, 0.36, 1.05, 'metal'],
      ['HinokiWood',        '#E4C69B', 0.00, 0.48, 0.68, 'wood'],
      ['HinokiDark',        '#A67B52', 0.00, 0.50, 0.65, 'wood'],
      ['WalnutWood',        '#5A351E', 0.04, 0.36, 0.82, 'wood'],
      ['BambooNatural',     '#D7BC78', 0.00, 0.44, 0.70, 'wood'],
      ['MatteCeramicWhite', '#F8F4EC', 0.00, 0.24, 0.92, 'ceramic'],
      ['CeramicCream',      '#F3E8D4', 0.00, 0.28, 0.88, 'ceramic'],
      ['CeramicSage',       '#A8BC9F', 0.00, 0.26, 0.88, 'ceramic'],
      ['CeramicMatchaDark', '#2E5838', 0.00, 0.28, 0.88, 'ceramic'],
      ['StonewareSpeckle',  '#7B6D5D', 0.00, 0.54, 0.72, 'ceramic'],
      ['TerracottaGlaze',   '#C67352', 0.00, 0.36, 0.84, 'ceramic'],
      ['CeramicBlush',      '#E8CFC7', 0.00, 0.26, 0.88, 'ceramic'],
      ['CeramicObsidian',   '#242120', 0.08, 0.20, 1.05, 'ceramic'],
      ['CeramicCobalt',     '#35527A', 0.00, 0.22, 0.92, 'ceramic'],
      ['RoastedBean',       '#3E200F', 0.05, 0.32, 0.85, 'none'],
      ['MatchaPowder',      '#439434', 0.00, 0.82, 0.55, 'none'],
      ['LinenFabric',       '#F2E9D8', 0.00, 0.86, 0.52, 'none'],
      ['JapanesePlaster',   '#F4ECE0', 0.00, 0.80, 0.55, 'ceramic'],
      ['PastryCroissant',   '#CE8339', 0.00, 0.46, 0.75, 'none'],
      ['PastryPistachio',   '#92B257', 0.00, 0.58, 0.70, 'none'],
      ['DialEnamel',        '#FAF4E6', 0.00, 0.18, 0.95, 'none'],
      ['BotanicalLeaf',     '#3A7A42', 0.00, 0.46, 0.70, 'none'],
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
            color: mName.includes('Smoked') ? '#8B725A' : '#FFFFFF',
            roughness: 0.05,
            metalness: 0.04,
            clearcoat: 1.0,
            clearcoatRoughness: 0.04,
            transparent: true,
            opacity: mName.includes('Smoked') ? 0.46 : 0.30,
            depthWrite: false,
            side: THREE.DoubleSide,
          });
        }
        if (mName.includes('AmberBulbGlow')) {
          m.color.set('#FFE3A8');
          m.emissive = new THREE.Color('#FFB858');
          m.emissiveIntensity = 1.3;
          this.pendantBulbMats.push(m);
          return m;
        }
        for (const [prefix, hex, metal, rough, envInt, texGrp] of PBR_PRESETS) {
          if (mName.startsWith(prefix)) {
            if (m.map) {
              m.aoMap = m.map;
              m.aoMap.channel = 0;
              m.aoMapIntensity = 0.42;
              m.map = null;
            }
            m.color.set(hex);
            m.metalness = metal;
            m.roughness = rough;
            m.envMapIntensity = envInt;
            if (texGrp === 'wood') {
              m.normalMap = this.pbrSet.hinokiNormal;
              m.normalScale = new THREE.Vector2(0.32, 0.32);
              m.roughnessMap = this.pbrSet.hinokiRoughness;
            } else if (texGrp === 'metal') {
              m.normalMap = this.pbrSet.brassNormal;
              m.normalScale = new THREE.Vector2(0.24, 0.24);
              m.roughnessMap = this.pbrSet.brassRoughness;
            } else if (texGrp === 'ceramic') {
              m.normalMap = this.pbrSet.stonewareNormal;
              m.normalScale = new THREE.Vector2(0.22, 0.22);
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

    if (this.isDarkMode) {
      this.scene.background = new THREE.Color('#181310');
      this.scene.fog = new THREE.Fog('#181310', 3.2, 7.2);
      this.scene.environment = this.envDarkTex;
      this.hemiLight.color.set('#5C4C42');
      this.hemiLight.groundColor.set('#231A14');
      this.hemiLight.intensity = 0.72;
      this.sunLight.color.set('#FFBA6B');
      this.sunLight.intensity = 0.85;
      this.fillLight.color.set('#7A92B8');
      this.fillLight.intensity = 0.48;
      this.sunbeamMesh.visible = false;
      for (const pl of this.pendantLights) pl.intensity = 2.65;
      for (const bm of this.pendantBulbMats) bm.emissiveIntensity = 4.6;
      this.renderer.toneMappingExposure = 1.08;
    } else {
      this.scene.background = new THREE.Color('#F3E8D8');
      this.scene.fog = new THREE.Fog('#F3E8D8', 3.6, 7.8);
      this.scene.environment = this.envLightTex;
      this.hemiLight.color.set('#FFF9EE');
      this.hemiLight.groundColor.set('#CEB99A');
      this.hemiLight.intensity = 1.2;
      this.sunLight.color.set('#FFEAD0');
      this.sunLight.intensity = 2.45;
      this.fillLight.color.set('#E2F0FF');
      this.fillLight.intensity = 0.88;
      this.sunbeamMesh.visible = true;
      for (const pl of this.pendantLights) pl.intensity = 0.3;
      for (const bm of this.pendantBulbMats) bm.emissiveIntensity = 1.1;
      this.renderer.toneMappingExposure = 1.14;
    }
  }

  public applyVenueStyle(venue: VenueDef): void {
    const cTint = new THREE.Color(venue.counterTint);
    const wTint = new THREE.Color(venue.wallTint);
    for (const m of this.counterSlabMats) m.color.copy(cTint);
    for (const m of this.backWallMats) m.color.copy(wTint);
    this.sunbeamMat.uniforms.uIntensity.value = 0.19 * venue.sunWarmth;
    // Toggle genuine 3D architectural prop group for the active venue!
    this.venuePropGroups.forEach((grp, idx) => {
      grp.visible = idx === venue.index;
    });
  }

  /** Live 3D Equipment Visual Evolution tied directly to player upgrade levels! */
  public syncEquipmentVisuals(levels: Record<string, number>): void {
    const emLv = levels['espresso_machine'] ?? 0;
    const grLv = levels['burr_grinder'] ?? 0;
    const cbLv = levels['cold_brew_tower'] ?? 0;
    const cvLv = levels['ice_conveyor'] ?? 0;

    // Espresso machine backlit warm pressure gauges at Lv.3+ & Artisan Gold Crown Halo at Lv.7+
    for (const gm of this.espressoGaugeMats) {
      gm.emissive = new THREE.Color('#FFE09E');
      gm.emissiveIntensity = emLv >= 3 ? 0.65 : 0.0;
    }
    this.espressoCrownUpgrade.visible = emLv >= 7;

    // Burr grinder gleaming gold dosing collar at Lv.3+
    this.grinderCollarUpgrade.visible = grLv >= 3;

    // Multi-Drip Cold Brew Twin Reserve Tower unlocks visibly at Lv.5+
    this.coldBrewTwinGroup.visible = cbLv >= 5;

    // Express Conveyor illuminated golden rail glow at Lv.3+
    for (const cm of this.conveyorRailMats) {
      cm.emissive = new THREE.Color('#B57B1E');
      cm.emissiveIntensity = cvLv >= 3 ? 0.35 : 0.0;
    }
  }

  public setAromaSurge(active: boolean): void {
    this.aromaSurgeActive = active;
  }

  public loadDrinkOrder(drink: DrinkRecipe): void {
    this.currentDrink = drink;
    this.fillLevel = 0.001;
    this.swirlProgress = 0;
    this.latteArtProgress = 0;
    this.garnishAmount = 0;
    this.grindProgress = 0;
    this.extractPressure = 0;
    this.traySliding = false;
    this.traySlideT = 0;
    this.tamperAnimT = -1;
    this.tamperGroup.visible = false;
    this.groundsMoundMesh.scale.set(1, 0.05, 1);
    this.trayGroup.position.set(0.0, 0.0, 0.26);

    // Choose authentic category pouring/whisking tool + Botanical Latte Art style!
    if (drink.category === 'matcha_tea') {
      this.activePourTool = 'chasen';
      this.liquidMat.uniforms.uArtStyle.value = 2.0; // Jade Matcha Vortex
    } else if (drink.category === 'arabic_spiced') {
      this.activePourTool = 'dallah';
      this.liquidMat.uniforms.uArtStyle.value = 3.0; // Golden Qahwa Crema Halo
    } else if (drink.category === 'cold_brew') {
      this.activePourTool = 'kettle';
      this.liquidMat.uniforms.uArtStyle.value = 3.0;
    } else {
      this.activePourTool = 'pitcher';
      // Alternate Rosetta Leaf (0) and Layered Tulip (1) across espresso & signature drinks
      this.liquidMat.uniforms.uArtStyle.value = drink.index % 2 === 0 ? 1.0 : 0.0;
    }

    for (let i = this.activeVesselWrapper.children.length - 1; i >= 0; i--) {
      const ch = this.activeVesselWrapper.children[i];
      if (ch.userData.isVesselClone) {
        this.activeVesselWrapper.remove(ch);
      }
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
    this.liquidMat.uniforms.uSwirlIntensity.value = drink.swirlIntensity;
    this.liquidMat.uniforms.uGarnishColor.value.set(GARNISH_HEX[drink.garnish] || '#432010');
    this.liquidMat.uniforms.uGarnishAmount.value = 0;
    this.liquidMat.uniforms.uFill.value = 0.001;
    this.liquidMat.uniforms.uSwirl.value = 0;
    this.liquidMat.uniforms.uLatteArtProgress.value = 0;
    this.milkStreamMat.color.set(
      drink.category === 'matcha_tea'
        ? drink.midColor
        : drink.category === 'arabic_spiced' || drink.category === 'cold_brew'
          ? drink.midColor
          : drink.foamColor,
    );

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
    const dropGeo = new THREE.SphereGeometry(0.0022, 6, 6);
    const dropMat = new THREE.MeshPhysicalMaterial({
      color: '#FFFFFF',
      roughness: 0.05,
      metalness: 0.05,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.68,
    });
    for (let i = 0; i < 28; i++) {
      const a = Math.random() * Math.PI * 2;
      const h = yBot + Math.random() * (yTop - yBot) * 0.86;
      const d = new THREE.Mesh(dropGeo, dropMat);
      d.position.set(Math.cos(a) * (radius + 0.003), h, Math.sin(a) * (radius + 0.003));
      d.scale.set(1, 1.35, 0.7);
      this.condensationGroup.add(d);
    }
    this.condensationGroup.visible = false;
  }

  public triggerTamperPress(): void {
    this.tamperAnimT = 0;
    this.tamperGroup.visible = true;
    this.cameraKickY = -0.012;
  }

  public setStage(stage: BaristaStage): void {
    this.currentStage = stage;
    this.isActionHeld = false;
    this.espressoStreamL.visible = false;
    this.espressoStreamR.visible = false;
    this.milkPourStream.visible = false;
    this.pourPitcherGroup.visible = false;
    this.bambooWhiskGroup.visible = false;
    this.brassDallahGroup.visible = false;
    this.pourKettleGroup.visible = false;

    const isPortrait = this.camera.aspect < 0.75;
    this.heroPortafilterGroup.visible = stage === 'grind';

    if (stage === 'grind') {
      this.camPosTarget.set(isPortrait ? -0.14 : -0.26, 0.54, isPortrait ? 1.62 : 1.26);
      this.camLookTarget.set(isPortrait ? -0.12 : -0.28, 0.21, -0.06);
      this.trayGroup.position.set(0.0, 0.0, 0.26);
    } else if (stage === 'extract') {
      if (this.currentDrink?.category === 'matcha_tea') {
        // Close-up on vessel for Ceremonial Bamboo Chasen Whisking!
        this.camPosTarget.set(0.0, 0.42, isPortrait ? 1.04 : 0.88);
        this.camLookTarget.set(0.0, 0.14, 0.26);
        this.trayGroup.position.set(0.0, 0.0, 0.26);
      } else if (this.currentDrink?.category === 'arabic_spiced' || this.currentDrink?.category === 'cold_brew') {
        // Frame vessel & brass dallah / gooseneck kettle for Spiral Bloom Pour!
        this.camPosTarget.set(0.02, 0.44, isPortrait ? 1.08 : 0.92);
        this.camLookTarget.set(0.0, 0.16, 0.26);
        this.trayGroup.position.set(0.0, 0.0, 0.26);
      } else {
        // Classic Espresso dual-group brass lever pull!
        this.camPosTarget.set(isPortrait ? -0.04 : -0.08, 0.48, isPortrait ? 1.34 : 1.06);
        this.camLookTarget.set(-0.08, 0.22, -0.08);
        this.trayGroup.position.set(-0.15, 0.0, 0.0);
      }
    } else if (stage === 'ice') {
      this.camPosTarget.set(0.0, 0.39, isPortrait ? 1.04 : 0.88);
      this.camLookTarget.set(0.0, 0.15, 0.26);
      this.trayGroup.position.set(0.0, 0.0, 0.26);
    } else if (stage === 'pour') {
      this.camPosTarget.set(0.0, 0.37, isPortrait ? 1.02 : 0.88);
      this.camLookTarget.set(0.0, 0.13, 0.26);
      this.trayGroup.position.set(0.0, 0.0, 0.26);
    } else if (stage === 'garnish') {
      this.camPosTarget.set(0.02, 0.39, isPortrait ? 1.08 : 0.92);
      this.camLookTarget.set(0.0, 0.13, 0.26);
    } else if (stage === 'sliding') {
      this.camPosTarget.set(0.24, 0.56, isPortrait ? 1.62 : 1.34);
      this.camLookTarget.set(0.38, 0.18, 0.18);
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
    fillLevel?: number;
    swirlProgress?: number;
    latteArtProgress?: number;
    garnishAmount?: number;
    goldenFlow?: boolean;
  }): void {
    this.isActionHeld = params.held;
    if (params.grindProgress !== undefined) {
      this.grindProgress = params.grindProgress;
      // Visually grow the dark coffee grounds mound inside the hero portafilter!
      this.groundsMoundMesh.scale.set(1, 0.08 + this.grindProgress * 0.96, 1);
    }
    if (params.pressure !== undefined) this.extractPressure = params.pressure;
    if (params.fillLevel !== undefined) this.fillLevel = params.fillLevel;
    if (params.swirlProgress !== undefined) this.swirlProgress = params.swirlProgress;
    if (params.latteArtProgress !== undefined) this.latteArtProgress = params.latteArtProgress;
    if (params.garnishAmount !== undefined) this.garnishAmount = params.garnishAmount;
    if (params.goldenFlow !== undefined) {
      this.goldenFlowActive = params.goldenFlow;
      this.liquidMat.uniforms.uGoldenFlow.value = params.goldenFlow ? 1.0 : 0.0;
    }
  }

  /** Drops one physical translucent 3D ice cube at a time (Tap-to-Drop Ice interaction!). */
  public dropSingleIceCube(index: number): void {
    if (!this.currentDrink?.isIced) return;
    this.condensationGroup.visible = true;
    const ic = this.iceCubes[index];
    if (!ic || ic.active) return;
    const meta = this.vesselMeta[this.currentDrink.vesselId];
    const topY = (meta?.height ?? 0.12) * 1.38;
    ic.active = true;
    ic.mesh.visible = true;
    ic.y = topY + 0.13;
    ic.vy = -0.45;
    ic.mesh.position.set(ic.x, ic.y, ic.z);

    const wp = new THREE.Vector3();
    this.activeVesselWrapper.getWorldPosition(wp);
    this.spawnBurst(new THREE.Vector3(wp.x, wp.y + topY * 0.72, wp.z), 8, '#EAF7FF', 0.42);
  }

  public dropAllRemainingIceCubes(): void {
    for (let i = 0; i < this.iceCubes.length; i++) {
      if (!this.iceCubes[i].active) {
        this.dropSingleIceCube(i);
      }
    }
  }

  public triggerGarnishSparkle(): void {
    const col = GARNISH_HEX[this.currentDrink?.garnish ?? 'cocoa'] ?? '#432010';
    const wp = new THREE.Vector3();
    this.activeVesselWrapper.getWorldPosition(wp);
    this.spawnBurst(new THREE.Vector3(wp.x, wp.y + 0.24, wp.z), 28, col, 0.26);
  }

  public triggerCoinBurst(count = 10): void {
    const wp = new THREE.Vector3();
    this.trayGroup.getWorldPosition(wp);
    let spawned = 0;
    for (const c of this.coinMeshes) {
      if (c.active) continue;
      c.active = true;
      c.life = 0;
      c.maxLife = 0.9 + Math.random() * 0.4;
      c.mesh.visible = true;
      c.mesh.position.set(wp.x + (Math.random() - 0.5) * 0.14, wp.y + 0.14, wp.z + (Math.random() - 0.5) * 0.1);
      c.vel.set((Math.random() - 0.5) * 0.7, 1.25 + Math.random() * 0.65, (Math.random() - 0.5) * 0.4);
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
      p.gravity = -1.65;
      p.mesh.visible = true;
      (p.mesh.material as THREE.MeshStandardMaterial).color.set(colorHex);
      p.mesh.position.copy(origin).add(new THREE.Vector3((Math.random() - 0.5) * 0.04, 0, (Math.random() - 0.5) * 0.04));
      p.vel.set((Math.random() - 0.5) * speed, 0.15 + Math.random() * speed * 0.6, (Math.random() - 0.5) * speed);
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  private spawnCoffeeGroundDrop(): void {
    for (const p of this.particles) {
      if (p.active) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.38;
      p.gravity = -2.4;
      p.mesh.visible = true;
      (p.mesh.material as THREE.MeshStandardMaterial).color.set(
        this.currentDrink?.category === 'matcha_tea' ? '#3E8E35' : '#3A1B0A',
      );
      p.mesh.position.set(-0.50 + (Math.random() - 0.5) * 0.022, 0.22, -0.02 + (Math.random() - 0.5) * 0.022);
      p.vel.set((Math.random() - 0.5) * 0.06, -0.26, (Math.random() - 0.5) * 0.04);
      break;
    }
  }

  private updateResponsiveFov(): void {
    const aspect = this.camera.aspect;
    this.camera.fov = aspect < 0.72 ? 56 : 42;
    this.camera.updateProjectionMatrix();
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.updateResponsiveFov();
    this.renderer.setSize(w, h);
  };

  private startLoop(): void {
    const tick = () => {
      this.rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, this.clock.getDelta());
      const t = this.clock.elapsedTime;
      this.update(dt, t);
      this.renderer.render(this.scene, this.camera);
    };
    tick();
  }

  private update(dt: number, t: number): void {
    if (!this.ready) return;

    // 1. Studio Camera Choreography + Micro-Kick Decay
    const camLerp = 1 - Math.exp(-5.4 * dt);
    this.camera.position.lerp(this.camPosTarget, camLerp);
    this.camLookCurrent.lerp(this.camLookTarget, camLerp);
    this.cameraKickY = THREE.MathUtils.lerp(this.cameraKickY, 0, 1 - Math.exp(-14 * dt));
    this.camera.position.y += Math.sin(t * 0.85) * 0.00025 + this.cameraKickY;
    this.camera.lookAt(this.camLookCurrent);

    // 2. Shader Clocks & Golden Aroma Surge Fever Glow
    this.liquidMat.uniforms.uTime.value = t;
    this.steamMat.uniforms.uTime.value = t;
    this.wandSteamMat.uniforms.uTime.value = t * 1.4;
    this.sunbeamMat.uniforms.uTime.value = t;
    this.rainWindowMat.uniforms.uTime.value = t;
    this.surgeLight.intensity = THREE.MathUtils.lerp(
      this.surgeLight.intensity,
      this.aromaSurgeActive ? 2.2 + Math.sin(t * 6) * 0.35 : 0.0,
      0.08,
    );

    // 3. Stage 1: Burr Grinder Vibration + Hero Portafilter + Brass Tamper Compression!
    if (this.currentStage === 'grind' && this.isActionHeld) {
      this.grinderGroup.position.x = -0.54 + Math.sin(t * 72) * 0.003;
      this.spawnCoffeeGroundDrop();
      if (Math.random() < 0.72) this.spawnCoffeeGroundDrop();
    } else {
      this.grinderGroup.position.x = THREE.MathUtils.lerp(this.grinderGroup.position.x, -0.54, 0.2);
    }

    if (this.tamperAnimT >= 0) {
      this.tamperAnimT += dt * 3.2;
      const press = Math.sin(Math.min(1, this.tamperAnimT) * Math.PI);
      this.tamperGroup.position.set(-0.50, 0.24 - press * 0.095, -0.02);
      this.groundsMoundMesh.scale.y = THREE.MathUtils.lerp(this.groundsMoundMesh.scale.y, 0.32, press * 0.5);
      if (this.tamperAnimT >= 1.0) {
        this.tamperAnimT = -1;
        this.tamperGroup.visible = false;
      }
    }

    // 4. Stage 2 (EXTRACT): Espresso Lever OR Ceremonial Bamboo Whisk OR Dallah/Kettle Spiral Bloom!
    const isEspressoExtract = this.currentStage === 'extract' && this.activePourTool === 'pitcher';
    const isMatchaWhisk = this.currentStage === 'extract' && this.activePourTool === 'chasen';
    const isBloomExtract = this.currentStage === 'extract' && (this.activePourTool === 'dallah' || this.activePourTool === 'kettle');

    const targetLever = isEspressoExtract && this.isActionHeld ? 0.88 : 0.0;
    this.leverAngle = THREE.MathUtils.lerp(this.leverAngle, targetLever, 1 - Math.exp(-9 * dt));
    if (this.leverPivot) {
      this.leverPivot.rotation.x = this.leverAngle;
    }

    const extractingStreams = isEspressoExtract && this.isActionHeld;
    this.espressoStreamL.visible = extractingStreams;
    this.espressoStreamR.visible = extractingStreams;
    if (extractingStreams) {
      const wob = Math.sin(t * 28) * 0.0015;
      this.espressoStreamL.position.set(-0.186 + wob, 0.16, -0.04);
      this.espressoStreamR.position.set(-0.154 - wob, 0.16, -0.04);
      this.wandSteamMat.uniforms.uOpacity.value = THREE.MathUtils.lerp(this.wandSteamMat.uniforms.uOpacity.value, 0.45, 0.15);
    } else {
      this.wandSteamMat.uniforms.uOpacity.value = THREE.MathUtils.lerp(
        this.wandSteamMat.uniforms.uOpacity.value,
        (this.aromaSurgeActive ? 0.24 : 0.08) + 0.04 * Math.sin(t * 1.4),
        0.08,
      );
    }

    // Bamboo Chasen rapid figure-8 whisking inside the cup!
    this.bambooWhiskGroup.visible = isMatchaWhisk;
    if (isMatchaWhisk) {
      const whiskAmp = this.isActionHeld ? 0.018 : 0.002;
      const whiskFreq = this.isActionHeld ? 26.0 : 2.0;
      this.bambooWhiskGroup.position.set(
        -0.02 + Math.sin(t * whiskFreq) * whiskAmp,
        this.isActionHeld ? 0.14 : 0.22,
        0.26 + Math.sin(t * whiskFreq * 2) * whiskAmp * 0.5,
      );
      this.bambooWhiskGroup.rotation.y += dt * (this.isActionHeld ? 16 : 1.5);
      if (this.isActionHeld && Math.random() < 0.25) {
        this.spawnBurst(new THREE.Vector3(-0.02, 0.13, 0.26), 1, '#58A846', 0.16);
      }
    }

    // Stage 3 (POUR) & Spiral Bloom Pour Tools (Pitcher / Dallah / Gooseneck Kettle)
    const activePouring = (this.currentStage === 'pour' || isBloomExtract) && this.isActionHeld;
    this.pourPitcherGroup.visible = this.currentStage === 'pour' && (this.activePourTool === 'pitcher' || this.activePourTool === 'chasen');
    this.brassDallahGroup.visible = (this.currentStage === 'pour' || isBloomExtract) && this.activePourTool === 'dallah';
    this.pourKettleGroup.visible = (this.currentStage === 'pour' || isBloomExtract) && this.activePourTool === 'kettle';
    this.milkPourStream.visible = activePouring;

    const spiralX = activePouring && this.activePourTool === 'kettle' ? Math.cos(t * 5.2) * 0.018 : 0;
    const spiralZ = activePouring && this.activePourTool === 'kettle' ? Math.sin(t * 5.2) * 0.018 : 0;

    if (this.pourPitcherGroup.visible) {
      this.pourPitcherGroup.position.set(0.10, 0.27, 0.26);
      this.pourPitcherGroup.rotation.z = THREE.MathUtils.lerp(this.pourPitcherGroup.rotation.z, activePouring ? 0.68 : 0.16, 1 - Math.exp(-10 * dt));
    }
    if (this.brassDallahGroup.visible) {
      this.brassDallahGroup.position.set(0.12, 0.28, 0.26);
      this.brassDallahGroup.rotation.z = THREE.MathUtils.lerp(this.brassDallahGroup.rotation.z, activePouring ? 0.52 : 0.10, 1 - Math.exp(-10 * dt));
    }
    if (this.pourKettleGroup.visible) {
      this.pourKettleGroup.position.set(0.11 + spiralX, 0.28, 0.26 + spiralZ);
      this.pourKettleGroup.rotation.z = THREE.MathUtils.lerp(this.pourKettleGroup.rotation.z, activePouring ? 0.45 : 0.08, 1 - Math.exp(-10 * dt));
    }
    if (activePouring) {
      this.milkPourStream.position.set(-0.01 + spiralX, 0.16, 0.26 + spiralZ);
      this.milkPourStream.scale.set(0.85 + Math.sin(t * 24) * 0.12, 1, 0.85 + Math.cos(t * 20) * 0.12);
    }

    // 5. Update Liquid Layering, Botanical Latte Art & Soft Glass Caustics
    this.liquidMesh.visible = this.fillLevel > 0.01;
    this.liquidMat.uniforms.uFill.value = THREE.MathUtils.lerp(this.liquidMat.uniforms.uFill.value, Math.max(0.001, this.fillLevel), 1 - Math.exp(-12 * dt));
    this.liquidMat.uniforms.uSwirl.value = THREE.MathUtils.lerp(this.liquidMat.uniforms.uSwirl.value, this.swirlProgress, 1 - Math.exp(-8 * dt));
    this.liquidMat.uniforms.uLatteArtProgress.value = THREE.MathUtils.lerp(this.liquidMat.uniforms.uLatteArtProgress.value, this.latteArtProgress, 1 - Math.exp(-6 * dt));
    this.liquidMat.uniforms.uPouring.value = (extractingStreams || activePouring || (isMatchaWhisk && this.isActionHeld)) ? 1.0 : 0.0;
    this.liquidMat.uniforms.uGarnishAmount.value = THREE.MathUtils.lerp(this.liquidMat.uniforms.uGarnishAmount.value, this.garnishAmount, 1 - Math.exp(-10 * dt));

    const meta = this.currentDrink ? this.vesselMeta[this.currentDrink.vesselId] : null;
    const showCaustics = Boolean(meta?.isGlass && this.fillLevel > 0.15);
    const causticsMat = this.causticsMesh.material as THREE.MeshBasicMaterial;
    const targetCaustic = showCaustics ? (this.isDarkMode ? 0.22 : 0.48) : 0.0;
    causticsMat.opacity = THREE.MathUtils.lerp(causticsMat.opacity, targetCaustic, 0.08);
    this.causticsMesh.rotation.z = t * 0.18;

    // Volumetric steam visible on hot beverages
    const showHotSteam = !this.currentDrink?.isIced && this.fillLevel > 0.22;
    this.steamMat.uniforms.uOpacity.value = THREE.MathUtils.lerp(
      this.steamMat.uniforms.uOpacity.value,
      showHotSteam ? (this.aromaSurgeActive ? 0.68 : this.goldenFlowActive ? 0.54 : 0.36) : 0.0,
      0.08,
    );
    for (const sp of this.steamPlanes) {
      sp.visible = this.steamMat.uniforms.uOpacity.value > 0.02;
    }

    // 6. Translucent 3D Ice Cube Buoyancy Physics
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

    // 7. Hinoki Serving Tray Swipe Slide + Inertial Liquid Slosh
    if (this.traySliding) {
      this.traySlideT = Math.min(1, this.traySlideT + dt * this.traySlideSpeed);
      const ease = 1 - Math.pow(1 - this.traySlideT, 3);
      this.trayGroup.position.x = THREE.MathUtils.lerp(0.0, 1.18, ease);
      this.liquidMat.uniforms.uSloshX.value = Math.sin(this.traySlideT * Math.PI) * -0.95 * (this.traySlideSpeed / 1.45);
    } else {
      this.liquidMat.uniforms.uSloshX.value = THREE.MathUtils.lerp(this.liquidMat.uniforms.uSloshX.value, 0, 0.15);
    }

    // 8. Cold-Brew Tower rhythmic slow amber drip (with gentle optional foley plink)
    this.coldBrewDropTimer += dt;
    if (this.coldBrewDropTimer > 2.4) {
      this.coldBrewDropTimer = 0;
      this.spawnBurst(new THREE.Vector3(-0.86, 0.32, -0.20), 1, '#4C200B', 0.02);
      if (this.coldBrewTwinGroup.visible) {
        this.spawnBurst(new THREE.Vector3(-1.12, 0.30, -0.05), 1, '#4C200B', 0.02);
      }
      this.onColdBrewDripCallback?.();
    }

    // 9. Update Particle & 3D Coin Pools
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
    this.pmrem.dispose();
    this.renderer.dispose();
  }
}
