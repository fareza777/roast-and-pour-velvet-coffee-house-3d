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

export type BaristaStage = 'grind' | 'extract' | 'pour' | 'garnish' | 'sliding';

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

  // Lighting & Environment
  private pmrem: THREE.PMREMGenerator;
  private envLightTex: THREE.Texture | null = null;
  private envDarkTex: THREE.Texture | null = null;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fillLight: THREE.DirectionalLight;
  private pendantLights: THREE.PointLight[] = [];
  private pendantBulbMats: THREE.MeshStandardMaterial[] = [];
  private counterSlabMats: THREE.MeshStandardMaterial[] = [];
  private backWallMats: THREE.MeshStandardMaterial[] = [];
  private sunbeamMat: THREE.ShaderMaterial;
  private sunbeamMesh: THREE.Mesh;
  private rainWindowMat: THREE.ShaderMaterial;

  // Loaded Blender GLB Groups
  private espressoGroup = new THREE.Group();
  private grinderGroup = new THREE.Group();
  private matchaGroup = new THREE.Group();
  private kettleGroup = new THREE.Group();
  private coldBrewGroup = new THREE.Group();
  private clocheGroup = new THREE.Group();
  private trayGroup = new THREE.Group();
  private counterGroup = new THREE.Group();
  private vesselPrototypes = new Map<string, THREE.Object3D>();
  private vesselMeta: Record<string, VesselMeta> = {};

  // Articulated Rig References
  private leverPivot: THREE.Object3D | null = null;
  private leverAngle = 0;
  private activeVesselWrapper = new THREE.Group();
  private liquidMesh: THREE.Mesh;
  private liquidMat: THREE.ShaderMaterial;
  private condensationGroup = new THREE.Group();
  private steamPlanes: THREE.Mesh[] = [];
  private steamMat: THREE.ShaderMaterial;
  private wandSteamMesh: THREE.Mesh;
  private wandSteamMat: THREE.ShaderMaterial;

  // Pouring Pitcher & Streams
  private pourPitcherGroup = new THREE.Group();
  private espressoStreamL: THREE.Mesh;
  private espressoStreamR: THREE.Mesh;
  private milkPourStream: THREE.Mesh;
  private milkStreamMat: THREE.MeshStandardMaterial;

  // Ice Cube Physics & Particle VFX Pool
  private iceCubes: IceCubeState[] = [];
  private particles: ParticleItem[] = [];
  private coinMeshes: ParticleItem[] = [];

  // Camera Choreography
  private camPosTarget = new THREE.Vector3(0.02, 0.56, 1.38);
  private camLookCurrent = new THREE.Vector3(0.0, 0.24, -0.05);
  private camLookTarget = new THREE.Vector3(0.0, 0.24, -0.05);

  // Gameplay Visual State
  private currentDrink: DrinkRecipe | null = null;
  private currentStage: BaristaStage = 'grind';
  private isActionHeld = false;
  private grindProgress = 0;
  private extractPressure = 0;
  private fillLevel = 0;
  private swirlProgress = 0;
  private garnishAmount = 0;
  private goldenFlowActive = false;
  private isDarkMode = false;
  private traySlideT = 0;
  private traySliding = false;
  private coldBrewDropTimer = 0;
  private ready = false;

  constructor(container: HTMLElement) {
    this.container = container;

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
    this.scene.fog = new THREE.Fog('#F3E8D8', 3.4, 7.5);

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

    // 3 Warm Amber Pendant Point Lights (illuminate cozily in Dark Mode)
    for (const px of [-0.78, 0.0, 0.78]) {
      const pl = new THREE.PointLight('#FFB35C', 0.35, 3.2, 1.6);
      pl.position.set(px, 1.10, 0.05);
      this.scene.add(pl);
      this.pendantLights.push(pl);
    }

    // Window backdrop plane behind slatted hinoki blinds (Sunlit Sky / Rainy Evening Glass)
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

    // Liquid mesh & custom GLSL layering shader
    this.liquidMat = createLiquidShaderMaterial();
    const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 32, 6, false);
    unitCyl.translate(0, 0.5, 0); // Base rests at y=0, top at y=1
    this.liquidMesh = new THREE.Mesh(unitCyl, this.liquidMat);
    this.liquidMesh.visible = false;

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

    // Milk / Matcha silky pouring stream & hovering brushed-brass milk pitcher
    this.milkStreamMat = new THREE.MeshStandardMaterial({
      color: '#FBF4E8',
      roughness: 0.18,
      metalness: 0.05,
    });
    this.milkPourStream = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.0038, 0.24, 12), this.milkStreamMat);
    this.milkPourStream.visible = false;
    this.scene.add(this.milkPourStream);

    this.buildPourPitcher();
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
      this.clocheGroup,
      this.trayGroup,
      this.pourPitcherGroup,
    );

    window.addEventListener('resize', this.handleResize);
  }

  private buildStudioEnvironments(): void {
    const createRoomEnv = (isDark: boolean) => {
      const envScene = new THREE.Scene();
      const bgHex = isDark ? '#1A130E' : '#F8EFE2';
      envScene.background = new THREE.Color(bgHex);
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
      const rt = this.pmrem.fromScene(envScene, 0.04);
      return rt.texture;
    };
    this.envLightTex = createRoomEnv(false);
    this.envDarkTex = createRoomEnv(true);
  }

  private buildPourPitcher(): void {
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#F5EFE6', roughness: 0.22, metalness: 0.1 });
    const brassMat = new THREE.MeshStandardMaterial({ color: '#DFB054', roughness: 0.22, metalness: 0.9 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.11, 24), bodyMat);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.008, 24), brassMat);
    rim.position.y = 0.053;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.0045, 10, 20, Math.PI), brassMat);
    handle.position.set(0.042, 0.0, 0);
    handle.rotation.z = -Math.PI * 0.5;
    this.pourPitcherGroup.add(body, rim, handle);
    this.pourPitcherGroup.visible = false;
  }

  private buildIceCubes(): void {
    const iceGeo = new THREE.BoxGeometry(0.017, 0.017, 0.017);
    const iceMat = new THREE.MeshPhysicalMaterial({
      color: '#EEF8FF',
      roughness: 0.08,
      metalness: 0.0,
      transmission: 0.72,
      transparent: true,
      opacity: 0.74,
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
    for (let i = 0; i < 72; i++) {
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

    // 3D Brushed-Brass Artisanal Coin Medallion burst pool
    const coinGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.005, 20);
    coinGeo.rotateX(Math.PI * 0.5);
    const coinMat = new THREE.MeshStandardMaterial({
      color: '#EBC05A',
      emissive: '#8A5D12',
      emissiveIntensity: 0.35,
      metalness: 0.92,
      roughness: 0.18,
    });
    for (let i = 0; i < 16; i++) {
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
        this.enhanceMaterials(g);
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

  private enhanceMaterials(root: THREE.Object3D, trackCounter = false): void {
    // Rich Japanese-Nordic PBR Material Palette preserving Cycles-baked AO textures!
    // (Blender glTF exports Mix-multiplied AO onto map; restoring vibrant albedo + PBR roughness/metalness
    // multiplies seamlessly over the baked Cycles AO map for true studio-lit GI!)
    const PBR_PRESETS: Array<[string, string, number, number, number?]> = [
      ['BrushedBrass',      '#E0B04E', 0.90, 0.24, 1.45],
      ['AntiqueBrass',      '#C68D34', 0.86, 0.30, 1.35],
      ['PolishedCopper',    '#DC7E52', 0.92, 0.20, 1.50],
      ['ChromeSteel',       '#EDF0F4', 0.96, 0.10, 1.55],
      ['DarkAnodizedSteel', '#2A2725', 0.72, 0.36, 1.05],
      ['HinokiWood',        '#E4C69B', 0.00, 0.48, 0.68],
      ['HinokiDark',        '#A67B52', 0.00, 0.50, 0.65],
      ['WalnutWood',        '#5A351E', 0.04, 0.36, 0.82],
      ['BambooNatural',     '#D7BC78', 0.00, 0.44, 0.70],
      ['MatteCeramicWhite', '#F8F4EC', 0.00, 0.24, 0.92],
      ['CeramicCream',      '#F3E8D4', 0.00, 0.28, 0.88],
      ['CeramicSage',       '#A8BC9F', 0.00, 0.26, 0.88],
      ['CeramicMatchaDark', '#2E5838', 0.00, 0.28, 0.88],
      ['StonewareSpeckle',  '#7B6D5D', 0.00, 0.54, 0.72],
      ['TerracottaGlaze',   '#C67352', 0.00, 0.36, 0.84],
      ['CeramicBlush',      '#E8CFC7', 0.00, 0.26, 0.88],
      ['CeramicObsidian',   '#242120', 0.08, 0.20, 1.05],
      ['CeramicCobalt',     '#35527A', 0.00, 0.22, 0.92],
      ['RoastedBean',       '#3E200F', 0.05, 0.32, 0.85],
      ['MatchaPowder',      '#439434', 0.00, 0.82, 0.55],
      ['LinenFabric',       '#F2E9D8', 0.00, 0.86, 0.52],
      ['JapanesePlaster',   '#F4ECE0', 0.00, 0.80, 0.55],
      ['PastryCroissant',   '#CE8339', 0.00, 0.46, 0.75],
      ['PastryPistachio',   '#92B257', 0.00, 0.58, 0.70],
      ['DialEnamel',        '#FAF4E6', 0.00, 0.18, 0.95],
      ['BotanicalLeaf',     '#3A7A42', 0.00, 0.46, 0.70],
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
        for (const [prefix, hex, metal, rough, envInt] of PBR_PRESETS) {
          if (mName.startsWith(prefix)) {
            // Preserve genuine Cycles-baked AO in aoMap channel 0 while restoring spotless studio PBR albedo
            if (m.map) {
              m.aoMap = m.map;
              m.aoMap.channel = 0;
              m.aoMapIntensity = 0.42;
              m.map = null;
            }
            m.color.set(hex);
            m.metalness = metal;
            m.roughness = rough;
            m.envMapIntensity = envInt ?? 0.9;
            m.needsUpdate = true;
            break;
          }
        }
        if (trackCounter) {
          if (obj.name.startsWith('Counter_Slab') || obj.name.startsWith('Counter_Slat')) {
            this.counterSlabMats.push(m);
          } else if (obj.name.startsWith('BackWall_')) {
            this.backWallMats.push(m);
          }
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
      // Cozy rainy evening coffee bar glowing with warm amber pendant bulbs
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
      // Sunlit Japanese-Nordic Morning Specialty Coffee & Matcha Bar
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
    // Scale decorative cold brew / cloche presence slightly across venues
    this.coldBrewGroup.visible = true;
    this.clocheGroup.visible = true;
  }

  public loadDrinkOrder(drink: DrinkRecipe): void {
    this.currentDrink = drink;
    this.fillLevel = 0.001;
    this.swirlProgress = 0;
    this.garnishAmount = 0;
    this.grindProgress = 0;
    this.extractPressure = 0;
    this.traySliding = false;
    this.traySlideT = 0;
    this.trayGroup.position.set(0.02, 0.0, 0.22);

    // Swap active Blender bespoke vessel mesh (vessel_01 .. vessel_52)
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
      // Scale vessel slightly larger for luscious portrait hypercasual hero readability!
      clone.scale.setScalar(1.38);
      this.activeVesselWrapper.add(clone);
    }

    // Fit Dynamic Liquid Layering Shader geometry precisely inside the selected bespoke vessel
    const S = 1.38;
    const liqH = Math.max(0.04, (meta.liquidTop - meta.liquidBottom) * S);
    const rBot = meta.radiusBottom * S * 0.96;
    const rTop = meta.radiusTop * S * 0.96;
    const newGeo = new THREE.CylinderGeometry(rTop, rBot, liqH, 32, 8, false);
    // Normalize Y to [0, 1] for our vertex shader's uFill scaling, then apply scale.y = 1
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

    // Configure shader palette for this exact specialty drink
    this.liquidMat.uniforms.uBaseColor.value.set(drink.baseColor);
    this.liquidMat.uniforms.uMidColor.value.set(drink.midColor);
    this.liquidMat.uniforms.uFoamColor.value.set(drink.foamColor);
    this.liquidMat.uniforms.uSwirlIntensity.value = drink.swirlIntensity;
    this.liquidMat.uniforms.uGarnishColor.value.set(GARNISH_HEX[drink.garnish] || '#432010');
    this.liquidMat.uniforms.uGarnishAmount.value = 0;
    this.liquidMat.uniforms.uFill.value = 0.001;
    this.liquidMat.uniforms.uSwirl.value = 0;
    this.milkStreamMat.color.set(drink.category === 'matcha_tea' ? drink.midColor : drink.foamColor);

    // Position volumetric steam right above rim
    const topRimY = meta.height * S;
    for (const sp of this.steamPlanes) {
      sp.position.set(0, topRimY + 0.095, 0);
      sp.visible = false;
    }

    // Reset ice cubes & condensation droplets (only shown on iced drinks!)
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
      opacity: 0.65,
    });
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      const h = yBot + Math.random() * (yTop - yBot) * 0.86;
      const d = new THREE.Mesh(dropGeo, dropMat);
      d.position.set(Math.cos(a) * (radius + 0.003), h, Math.sin(a) * (radius + 0.003));
      d.scale.set(1, 1.35, 0.7);
      this.condensationGroup.add(d);
    }
    this.condensationGroup.visible = false; // Appears as iced drink pours!
  }

  public setStage(stage: BaristaStage): void {
    this.currentStage = stage;
    this.isActionHeld = false;
    this.espressoStreamL.visible = false;
    this.espressoStreamR.visible = false;
    this.milkPourStream.visible = false;
    this.pourPitcherGroup.visible = false;

    const isPortrait = this.camera.aspect < 0.75;
    if (stage === 'grind') {
      // Portrait hero framing: showcases grinder, gleaming dual-group brass espresso machine,
      // matcha station & serving tray together without horizontal clipping!
      this.camPosTarget.set(isPortrait ? -0.14 : -0.26, 0.54, isPortrait ? 1.62 : 1.26);
      this.camLookTarget.set(isPortrait ? -0.12 : -0.28, 0.21, -0.06);
      this.trayGroup.position.set(0.0, 0.0, 0.26);
    } else if (stage === 'extract') {
      this.camPosTarget.set(isPortrait ? -0.04 : -0.08, 0.48, isPortrait ? 1.34 : 1.06);
      this.camLookTarget.set(-0.08, 0.22, -0.08);
      this.trayGroup.position.set(-0.15, 0.0, 0.0);
    } else if (stage === 'pour') {
      this.camPosTarget.set(0.0, 0.36, isPortrait ? 1.02 : 0.88);
      this.camLookTarget.set(0.0, 0.12, 0.26);
      this.trayGroup.position.set(0.0, 0.0, 0.26);
    } else if (stage === 'garnish') {
      this.camPosTarget.set(0.02, 0.38, isPortrait ? 1.06 : 0.90);
      this.camLookTarget.set(0.0, 0.13, 0.26);
    } else if (stage === 'sliding') {
      this.camPosTarget.set(0.24, 0.56, isPortrait ? 1.62 : 1.34);
      this.camLookTarget.set(0.38, 0.18, 0.18);
      this.traySliding = true;
      this.traySlideT = 0;
    }
  }

  public updateBaristaAction(params: {
    held: boolean;
    grindProgress?: number;
    pressure?: number;
    fillLevel?: number;
    swirlProgress?: number;
    garnishAmount?: number;
    goldenFlow?: boolean;
  }): void {
    this.isActionHeld = params.held;
    if (params.grindProgress !== undefined) this.grindProgress = params.grindProgress;
    if (params.pressure !== undefined) this.extractPressure = params.pressure;
    if (params.fillLevel !== undefined) this.fillLevel = params.fillLevel;
    if (params.swirlProgress !== undefined) this.swirlProgress = params.swirlProgress;
    if (params.garnishAmount !== undefined) this.garnishAmount = params.garnishAmount;
    if (params.goldenFlow !== undefined) {
      this.goldenFlowActive = params.goldenFlow;
      this.liquidMat.uniforms.uGoldenFlow.value = params.goldenFlow ? 1.0 : 0.0;
    }
  }

  public dropIceCubes(): void {
    if (!this.currentDrink?.isIced) return;
    this.condensationGroup.visible = true;
    const meta = this.vesselMeta[this.currentDrink.vesselId];
    const topY = (meta?.height ?? 0.12) * 1.38;
    this.iceCubes.forEach((ic, idx) => {
      ic.active = true;
      ic.mesh.visible = true;
      ic.y = topY + 0.11 + idx * 0.036;
      ic.vy = -0.35;
      ic.mesh.position.set(ic.x, ic.y, ic.z);
    });
    // Splash droplets burst
    const wp = new THREE.Vector3();
    this.activeVesselWrapper.getWorldPosition(wp);
    this.spawnBurst(new THREE.Vector3(wp.x, wp.y + topY * 0.72, wp.z), 12, '#EAF7FF', 0.45);
  }

  public triggerGarnishSparkle(): void {
    const col = GARNISH_HEX[this.currentDrink?.garnish ?? 'cocoa'] ?? '#432010';
    const wp = new THREE.Vector3();
    this.activeVesselWrapper.getWorldPosition(wp);
    this.spawnBurst(new THREE.Vector3(wp.x, wp.y + 0.24, wp.z), 26, col, 0.25);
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
      p.maxLife = 0.42;
      p.gravity = -2.4;
      p.mesh.visible = true;
      (p.mesh.material as THREE.MeshStandardMaterial).color.set('#3A1B0A');
      p.mesh.position.set(-0.58 + (Math.random() - 0.5) * 0.025, 0.21, -0.07 + (Math.random() - 0.5) * 0.025);
      p.vel.set((Math.random() - 0.5) * 0.08, -0.25, 0.04 + (Math.random() - 0.5) * 0.05);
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

    // 1. Smooth studio camera choreography
    const camLerp = 1 - Math.exp(-5.2 * dt);
    this.camera.position.lerp(this.camPosTarget, camLerp);
    this.camLookCurrent.lerp(this.camLookTarget, camLerp);
    // Subtle living hand-held breathing
    this.camera.position.y += Math.sin(t * 0.85) * 0.00025;
    this.camera.lookAt(this.camLookCurrent);

    // 2. Shader clocks
    this.liquidMat.uniforms.uTime.value = t;
    this.steamMat.uniforms.uTime.value = t;
    this.wandSteamMat.uniforms.uTime.value = t * 1.4;
    this.sunbeamMat.uniforms.uTime.value = t;
    this.rainWindowMat.uniforms.uTime.value = t;

    // 3. Stage-specific tactile 3D animations
    // Burr Grinder subtle vibration + cascading coffee grounds
    if (this.currentStage === 'grind' && this.isActionHeld) {
      this.grinderGroup.position.x = -0.54 + Math.sin(t * 72) * 0.003;
      this.spawnCoffeeGroundDrop();
      if (Math.random() < 0.7) this.spawnCoffeeGroundDrop();
    } else {
      this.grinderGroup.position.x = THREE.MathUtils.lerp(this.grinderGroup.position.x, -0.54, 0.2);
    }

    // Dual-Group Espresso Machine Brass Lever & Twin Tiger-Striped Crema Streams
    const targetLever = this.currentStage === 'extract' && this.isActionHeld ? 0.85 : 0.0;
    this.leverAngle = THREE.MathUtils.lerp(this.leverAngle, targetLever, 1 - Math.exp(-9 * dt));
    if (this.leverPivot) {
      this.leverPivot.rotation.x = this.leverAngle;
    }

    const extractingNow = this.currentStage === 'extract' && this.isActionHeld;
    this.espressoStreamL.visible = extractingNow;
    this.espressoStreamR.visible = extractingNow;
    if (extractingNow) {
      const wob = Math.sin(t * 28) * 0.0015;
      this.espressoStreamL.position.set(-0.186 + wob, 0.16, -0.06);
      this.espressoStreamR.position.set(-0.154 - wob, 0.16, -0.06);
      this.wandSteamMat.uniforms.uOpacity.value = THREE.MathUtils.lerp(this.wandSteamMat.uniforms.uOpacity.value, 0.42, 0.15);
    } else {
      this.wandSteamMat.uniforms.uOpacity.value = THREE.MathUtils.lerp(this.wandSteamMat.uniforms.uOpacity.value, 0.08 + 0.04 * Math.sin(t * 1.4), 0.08);
    }

    // Milk / Matcha Silky Pour Pitcher & Arc Stream
    const pouringNow = this.currentStage === 'pour' && this.isActionHeld;
    this.pourPitcherGroup.visible = this.currentStage === 'pour';
    this.milkPourStream.visible = pouringNow;
    if (this.currentStage === 'pour') {
      const pitchTilt = pouringNow ? 0.68 : 0.18;
      this.pourPitcherGroup.position.set(0.11, 0.27, 0.26);
      this.pourPitcherGroup.rotation.z = THREE.MathUtils.lerp(this.pourPitcherGroup.rotation.z, pitchTilt, 1 - Math.exp(-10 * dt));
      this.milkPourStream.position.set(0.0, 0.16, 0.26);
      this.milkPourStream.scale.set(0.85 + Math.sin(t * 24) * 0.12, 1, 0.85 + Math.cos(t * 20) * 0.12);
    }

    // Update Liquid Layering & Milk-Swirl Uniforms
    this.liquidMesh.visible = this.fillLevel > 0.01;
    this.liquidMat.uniforms.uFill.value = THREE.MathUtils.lerp(this.liquidMat.uniforms.uFill.value, Math.max(0.001, this.fillLevel), 1 - Math.exp(-12 * dt));
    this.liquidMat.uniforms.uSwirl.value = THREE.MathUtils.lerp(this.liquidMat.uniforms.uSwirl.value, this.swirlProgress, 1 - Math.exp(-8 * dt));
    this.liquidMat.uniforms.uPouring.value = (extractingNow || pouringNow) ? 1.0 : 0.0;
    this.liquidMat.uniforms.uGarnishAmount.value = THREE.MathUtils.lerp(this.liquidMat.uniforms.uGarnishAmount.value, this.garnishAmount, 1 - Math.exp(-10 * dt));

    // Volumetric steam visible on hot beverages once extracted/filled
    const showHotSteam = !this.currentDrink?.isIced && this.fillLevel > 0.22;
    this.steamMat.uniforms.uOpacity.value = THREE.MathUtils.lerp(
      this.steamMat.uniforms.uOpacity.value,
      showHotSteam ? (this.goldenFlowActive ? 0.56 : 0.36) : 0.0,
      0.08,
    );
    for (const sp of this.steamPlanes) {
      sp.visible = this.steamMat.uniforms.uOpacity.value > 0.02;
    }

    // Translucent 3D Ice Cube Buoyancy Spring Physics inside Iced Drinks
    const meta = this.currentDrink ? this.vesselMeta[this.currentDrink.vesselId] : null;
    const S = 1.38;
    const liqBottom = (meta?.liquidBottom ?? 0.012) * S;
    const liqTop = (meta?.liquidTop ?? 0.11) * S;
    const surfaceY = liqBottom + (liqTop - liqBottom) * Math.max(0.18, this.fillLevel) - 0.008;
    for (const ic of this.iceCubes) {
      if (!ic.active) continue;
      // Spring-buoyancy force around live liquid surface
      const targetY = surfaceY + Math.sin(t * 2.6 + ic.x * 40) * 0.0025;
      const force = (targetY - ic.y) * 28.0 - ic.vy * 4.2;
      ic.vy += force * dt;
      ic.y += ic.vy * dt;
      ic.mesh.position.set(ic.x, Math.max(liqBottom + 0.01, ic.y), ic.z);
      ic.mesh.rotation.x += ic.rotSpeed.x * dt * 0.25;
      ic.mesh.rotation.y += ic.rotSpeed.y * dt * 0.35;
    }

    // Handcrafted Hinoki Serving Tray Slide along Brass Pickup Conveyor with Liquid Slosh!
    if (this.traySliding) {
      this.traySlideT = Math.min(1, this.traySlideT + dt * 1.45);
      const ease = 1 - Math.pow(1 - this.traySlideT, 3);
      this.trayGroup.position.x = THREE.MathUtils.lerp(0.02, 1.18, ease);
      this.liquidMat.uniforms.uSloshX.value = Math.sin(this.traySlideT * Math.PI) * -0.9;
    } else {
      this.liquidMat.uniforms.uSloshX.value = THREE.MathUtils.lerp(this.liquidMat.uniforms.uSloshX.value, 0, 0.15);
    }

    // Subtle Cold-Brew Tower background amber drip
    this.coldBrewDropTimer += dt;
    if (this.coldBrewDropTimer > 1.8) {
      this.coldBrewDropTimer = 0;
      this.spawnBurst(new THREE.Vector3(-0.98, 0.32, -0.22), 1, '#4C200B', 0.02);
    }

    // Update particle & 3D coin bursts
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
