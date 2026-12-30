import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createTerrariumTextures, type TerrariumTexturePack } from './textures';
import { buildTerrariumVessel, VESSEL_METRICS, type TerrariumVesselHandles } from './terrariumVessel';
import { buildTerrariumFlora, type FloraHandles } from './flora';
import { buildAtmosphere, type AtmosphereHandles } from './atmosphere';
import { buildCreatures, type CreaturesHandles } from './creatures';
import { TerrariumAudio } from './audio';
import {
  BIOME_CONFIGS,
  CAMERA_PRESETS,
  SEASON_META,
  WEATHER_META,
  type BiomePreset,
  type CameraPresetId,
  type SeasonMode,
  type TerrariumState,
  type VesselStyle,
} from '../types/terrarium';

// Pre-allocated scratch math helpers (zero GC inside animation loop)
const _sunDir = new THREE.Vector3();
const _horizonCol = new THREE.Color();
const _zenithCol = new THREE.Color();
const _keyCol = new THREE.Color();
const _hemiSky = new THREE.Color();
const _hemiGnd = new THREE.Color();
const _rimCol = new THREE.Color();
const _tmpColA = new THREE.Color();
const _tmpColB = new THREE.Color();
const _warmTint = new THREE.Color(0xffe0b2);
const _coolTint = new THREE.Color(0xcce2f7);
const _ndc = new THREE.Vector2();

interface SkyKeyframe {
  hour: number;
  horizon: number;
  zenith: number;
  key: number;
  keyInt: number;
  hemiSky: number;
  hemiGnd: number;
  hemiInt: number;
  rim: number;
  rimInt: number;
  exposure: number;
}

const SKY_KEYS: SkyKeyframe[] = [
  { hour: 0, horizon: 0x162030, zenith: 0x0a101b, key: 0x9ab8e8, keyInt: 0.72, hemiSky: 0x3b5378, hemiGnd: 0x1b1a1e, hemiInt: 0.58, rim: 0x7090c8, rimInt: 0.55, exposure: 1.05 },
  { hour: 4.5, horizon: 0x1e2b42, zenith: 0x0d1524, key: 0x98b4e0, keyInt: 0.76, hemiSky: 0x455a7e, hemiGnd: 0x1e1d20, hemiInt: 0.62, rim: 0x7996c2, rimInt: 0.58, exposure: 1.05 },
  { hour: 6.2, horizon: 0xe3a87d, zenith: 0x465d85, key: 0xffc288, keyInt: 2.05, hemiSky: 0xdba88a, hemiGnd: 0x3e352d, hemiInt: 0.85, rim: 0xffd0a0, rimInt: 0.75, exposure: 1.08 },
  { hour: 8.5, horizon: 0xcbdbe2, zenith: 0x5c85b5, key: 0xfff0d4, keyInt: 2.55, hemiSky: 0xb7d4ed, hemiGnd: 0x4e463a, hemiInt: 0.95, rim: 0xbfd9f2, rimInt: 0.82, exposure: 1.06 },
  { hour: 12.5, horizon: 0xcddce3, zenith: 0x4e79ad, key: 0xfff7e6, keyInt: 2.85, hemiSky: 0xc6dff5, hemiGnd: 0x52493d, hemiInt: 1.02, rim: 0xcce0f5, rimInt: 0.85, exposure: 1.05 },
  { hour: 16.5, horizon: 0xd9c3ac, zenith: 0x587aa3, key: 0xffe0b2, keyInt: 2.45, hemiSky: 0xd6c3ad, hemiGnd: 0x4b3f32, hemiInt: 0.92, rim: 0xffdab0, rimInt: 0.8, exposure: 1.06 },
  { hour: 18.8, horizon: 0xd98e62, zenith: 0x3b4870, key: 0xffa666, keyInt: 2.1, hemiSky: 0xc48b78, hemiGnd: 0x352b26, hemiInt: 0.78, rim: 0xffb882, rimInt: 0.76, exposure: 1.06 },
  { hour: 20.6, horizon: 0x26314c, zenith: 0x10182b, key: 0x8ea9db, keyInt: 0.92, hemiSky: 0x465d85, hemiGnd: 0x201d22, hemiInt: 0.62, rim: 0x7490bd, rimInt: 0.62, exposure: 1.05 },
  { hour: 24, horizon: 0x162030, zenith: 0x0a101b, key: 0x9ab8e8, keyInt: 0.72, hemiSky: 0x3b5378, hemiGnd: 0x1b1a1e, hemiInt: 0.58, rim: 0x7090c8, rimInt: 0.55, exposure: 1.05 },
];

function sampleSkyPalette(hour: number) {
  const h = ((hour % 24) + 24) % 24;
  let k0 = SKY_KEYS[0];
  let k1 = SKY_KEYS[1];
  for (let i = 0; i < SKY_KEYS.length - 1; i++) {
    if (h >= SKY_KEYS[i].hour && h <= SKY_KEYS[i + 1].hour) {
      k0 = SKY_KEYS[i];
      k1 = SKY_KEYS[i + 1];
      break;
    }
  }
  const span = Math.max(0.001, k1.hour - k0.hour);
  const t = (h - k0.hour) / span;
  const smooth = t * t * (3 - 2 * t);

  _horizonCol.copy(_tmpColA.setHex(k0.horizon)).lerp(_tmpColB.setHex(k1.horizon), smooth);
  _zenithCol.copy(_tmpColA.setHex(k0.zenith)).lerp(_tmpColB.setHex(k1.zenith), smooth);
  _keyCol.copy(_tmpColA.setHex(k0.key)).lerp(_tmpColB.setHex(k1.key), smooth);
  _hemiSky.copy(_tmpColA.setHex(k0.hemiSky)).lerp(_tmpColB.setHex(k1.hemiSky), smooth);
  _hemiGnd.copy(_tmpColA.setHex(k0.hemiGnd)).lerp(_tmpColB.setHex(k1.hemiGnd), smooth);
  _rimCol.copy(_tmpColA.setHex(k0.rim)).lerp(_tmpColB.setHex(k1.rim), smooth);

  return {
    keyInt: THREE.MathUtils.lerp(k0.keyInt, k1.keyInt, smooth),
    hemiInt: THREE.MathUtils.lerp(k0.hemiInt, k1.hemiInt, smooth),
    rimInt: THREE.MathUtils.lerp(k0.rimInt, k1.rimInt, smooth),
    exposure: THREE.MathUtils.lerp(k0.exposure, k1.exposure, smooth),
  };
}

export interface EngineCallbacks {
  onTimeTick: (hour: number) => void;
  onSelectNote: (noteId: string | null) => void;
  onPlaceItem: (x: number, z: number) => void;
}

export class TerrariumEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private textures: TerrariumTexturePack;
  private vessel: TerrariumVesselHandles;
  private flora: FloraHandles;
  private atmosphere: AtmosphereHandles;
  private creatures: CreaturesHandles;
  private audio: TerrariumAudio;
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private fog: THREE.FogExp2;
  private raycaster = new THREE.Raycaster();

  private state: TerrariumState;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private frameId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private disposed = false;
  private currentBiome: BiomePreset;
  private currentSeed: number;
  private currentVessel: VesselStyle;
  private currentSeason: SeasonMode;
  private currentGrowth: number;
  private resizeObserver: ResizeObserver;
  private uiTimeAccum = 0;

  // Smooth camera transition target
  private camTargetPos = new THREE.Vector3(0.0, 2.35, 11.4);
  private camTargetLook = new THREE.Vector3(0.0, 1.35, 0.0);
  private camTargetFov = 36;
  private camTransitionActive = false;

  // Dynamic environmental state
  private domeOffsetY = 0;
  private currentCondensation = 0;
  private sprayHumidityBoost = 0;
  private currentFrost = 0;
  private lightningCooldown = 5.5;
  private lightningFlash = 0;
  private currentFogDensity = 0.022;
  private prevFogColor = new THREE.Color(0xcbdbe2);

  // Pointer click vs orbit drag tracking
  private pointerDownX = 0;
  private pointerDownY = 0;

  constructor(container: HTMLElement, initialState: TerrariumState, callbacks: EngineCallbacks) {
    this.container = container;
    this.state = { ...initialState };
    this.currentBiome = initialState.biome;
    this.currentSeed = initialState.seed;
    this.currentVessel = initialState.vessel;
    this.currentSeason = initialState.season;
    this.currentGrowth = initialState.growth;
    this.callbacks = callbacks;
    this.audio = new TerrariumAudio();

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return false;
      }
    })();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0xcbdbe2, 0.022);
    this.scene.fog = this.fog;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const overview = CAMERA_PRESETS[0];
    this.camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 140);
    this.camera.position.set(...overview.position);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...overview.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.065;
    this.controls.enablePan = false;
    this.controls.minDistance = 3.2;
    this.controls.maxDistance = 17.5;
    this.controls.minPolarAngle = 0.2;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.autoRotate = initialState.autoOrbit && !this.isSoftwareGl;
    this.controls.autoRotateSpeed = 0.55;
    this.controls.addEventListener('start', () => {
      this.camTransitionActive = false;
    });
    this.controls.update();

    this.hemiLight = new THREE.HemisphereLight(0xc6dff5, 0x4e463a, 0.95);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff0d4, 2.55);
    this.keyLight.position.set(6, 9, 5);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 2048;
    this.keyLight.shadow.mapSize.height = 2048;
    this.keyLight.shadow.camera.near = 1.0;
    this.keyLight.shadow.camera.far = 26.0;
    this.keyLight.shadow.camera.left = -5.6;
    this.keyLight.shadow.camera.right = 5.6;
    this.keyLight.shadow.camera.top = 6.2;
    this.keyLight.shadow.camera.bottom = -3.8;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.024;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0xcce0f5, 0.85);
    this.rimLight.position.set(-6, 5.5, -6.5);
    this.scene.add(this.rimLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createTerrariumTextures(maxAniso);

    const biomeCfg = BIOME_CONFIGS[initialState.biome];
    this.vessel = buildTerrariumVessel(this.textures, this.isSoftwareGl, initialState.seed, biomeCfg.soilTint, initialState.vessel);
    this.scene.add(this.vessel.root);

    this.flora = buildTerrariumFlora(this.textures, biomeCfg, initialState.seed);
    this.flora.applySeason(initialState.season);
    this.flora.applyGrowth(initialState.growth);
    this.flora.updatePlacedItems(initialState.placedItems);
    this.scene.add(this.flora.root);

    this.atmosphere = buildAtmosphere(this.textures);
    this.scene.add(this.atmosphere.skyMesh);
    this.scene.add(this.atmosphere.pondMesh);

    this.creatures = buildCreatures(biomeCfg, initialState.seed);
    this.scene.add(this.creatures.root);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.applyLightingAndWeather(0.016);
    this.lastTime = performance.now();
    this.scheduleNextFrame();
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDownX = e.clientX;
    this.pointerDownY = e.clientY;
  };

  private handlePointerUp = (e: PointerEvent) => {
    const dist = Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY);
    if (dist > 6) return; // Ignore orbit drags

    const rect = this.renderer.domElement.getBoundingClientRect();
    _ndc.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(_ndc, this.camera);

    // 1. Place Mode: drop new flora/rock directly onto the terrain surface
    if (this.state.placeMode !== 'none') {
      const soilHits = this.raycaster.intersectObject(this.vessel.soilMesh, false);
      if (soilHits.length > 0) {
        const pt = soilHits[0].point;
        if (Math.hypot(pt.x, pt.z) <= VESSEL_METRICS.SOIL_RADIUS - 0.25) {
          const px = (pt.x - VESSEL_METRICS.POND_CENTER_X) / (VESSEL_METRICS.POND_RADIUS_X * 1.02);
          const pz = (pt.z - VESSEL_METRICS.POND_CENTER_Z) / (VESSEL_METRICS.POND_RADIUS_Z * 1.02);
          if (Math.hypot(px, pz) >= 1.0) {
            this.callbacks.onPlaceItem(pt.x, pt.z);
          }
        }
      }
      return;
    }

    // 2. Pond Click: spawn immediate live water ripple + show Pond field note
    const pondHits = this.raycaster.intersectObject(this.atmosphere.pondMesh, false);
    if (pondHits.length > 0 && pondHits[0].uv) {
      this.atmosphere.triggerRipple(pondHits[0].uv.x, pondHits[0].uv.y);
      this.callbacks.onSelectNote('pond');
      return;
    }

    // 3. Field Note Inspection Proxy Raycast
    const targets = [...this.flora.hitProxies, this.vessel.strataHitMesh];
    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length > 0) {
      const noteId = hits[0].object.userData.fieldNoteId as string | undefined;
      if (noteId) {
        this.callbacks.onSelectNote(noteId);
        return;
      }
    }

    this.callbacks.onSelectNote(null);
  };

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  public syncState(next: TerrariumState): void {
    const needsRebuild = next.biome !== this.currentBiome || next.seed !== this.currentSeed;
    const vesselChanged = next.vessel !== this.currentVessel;
    const seasonChanged = next.season !== this.currentSeason;
    const growthChanged = Math.abs(next.growth - this.currentGrowth) > 0.001;

    this.state = { ...next };
    this.controls.autoRotate = next.autoOrbit && !this.isSoftwareGl;
    this.audio.setEnabled(next.audioEnabled);

    if (vesselChanged) {
      this.currentVessel = next.vessel;
      this.vessel.setVesselStyle(next.vessel);
    }

    if (needsRebuild) {
      this.currentBiome = next.biome;
      this.currentSeed = next.seed;
      const biomeCfg = BIOME_CONFIGS[next.biome];
      this.vessel.rebuildTerrain(next.seed, biomeCfg.soilTint);
      this.scene.remove(this.flora.root);
      this.flora.dispose();
      this.flora = buildTerrariumFlora(this.textures, biomeCfg, next.seed);
      this.flora.applySeason(next.season);
      this.flora.applyGrowth(next.growth);
      this.flora.updatePlacedItems(next.placedItems);
      this.scene.add(this.flora.root);
      this.creatures.setBiomeColors(biomeCfg.butterflyColors);
    } else {
      if (seasonChanged) {
        this.currentSeason = next.season;
        this.flora.applySeason(next.season);
      }
      if (growthChanged) {
        this.currentGrowth = next.growth;
        this.flora.applyGrowth(next.growth);
      }
      this.flora.updatePlacedItems(next.placedItems);
    }

    // Apply live PBR material, optical, water, creature, and camera overrides
    const ov = next.overrides;
    if (ov.glassTint !== undefined) this.vessel.glassRimMat.color.setHex(ov.glassTint);
    if (ov.glassOpacity !== undefined) this.vessel.glassRimMat.opacity = ov.glassOpacity;
    if (ov.metalColor !== undefined) this.vessel.brassMat.color.setHex(ov.metalColor);
    if (ov.metalRoughness !== undefined) this.vessel.brassMat.roughness = ov.metalRoughness;
    if (ov.pedestalColor !== undefined) this.vessel.walnutMat.color.setHex(ov.pedestalColor);
    if (ov.pedestalRoughness !== undefined) this.vessel.walnutMat.roughness = ov.pedestalRoughness;
    if (ov.tableColor !== undefined) this.vessel.tableMat.color.setHex(ov.tableColor);
    if (ov.tableRoughness !== undefined) this.vessel.tableMat.roughness = ov.tableRoughness;
    if (ov.tableMetalness !== undefined) this.vessel.tableMat.metalness = ov.tableMetalness;
    if (ov.waterShallow !== undefined && ov.waterDeep !== undefined) {
      this.atmosphere.setWaterColors(ov.waterShallow, ov.waterDeep);
    }
    if (ov.butterflyColors !== undefined) this.creatures.setBiomeColors(ov.butterflyColors);
    if (ov.koiPalette !== undefined) this.creatures.setKoiPalette(ov.koiPalette);
    if (ov.autoRotateSpeed !== undefined) this.controls.autoRotateSpeed = ov.autoRotateSpeed;
    this.flora.applyOverrides({
      foliageTint: ov.foliageTint,
      flowerTint: ov.flowerTint,
      mushroomCap: ov.mushroomCap,
      mushroomGlow: ov.mushroomGlow,
      rockTint: ov.rockTint,
      waterfallColor: ov.waterfallColor,
    });
  }

  public goToPreset(id: CameraPresetId): void {
    const preset = CAMERA_PRESETS.find((p) => p.id === id) || CAMERA_PRESETS[0];
    this.camTargetPos.set(...preset.position);
    this.camTargetLook.set(...preset.target);
    this.camTargetFov = 36;
    this.camTransitionActive = true;
  }

  public goToCamera(position: [number, number, number], target: [number, number, number], fov = 36): void {
    this.camTargetPos.set(...position);
    this.camTargetLook.set(...target);
    this.camTargetFov = fov;
    this.camTransitionActive = true;
  }

  public mistGlass(): void {
    this.sprayHumidityBoost = Math.min(0.82, this.sprayHumidityBoost + 0.65);
    this.atmosphere.triggerMistBurst();
    this.atmosphere.triggerRipple(0.45 + Math.random() * 0.15, 0.45 + Math.random() * 0.15);
  }

  public capturePhoto(): void {
    this.renderer.render(this.scene, this.camera);
    const dataUrl = this.renderer.domElement.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `vitrarium-${this.state.biome}-${Math.round(this.state.timeOfDay)}h.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  private applyLightingAndWeather(dt: number): void {
    const hour = this.state.timeOfDay;
    const weather = this.state.weather;
    const intensity = this.state.weatherIntensity;
    const weatherMeta = WEATHER_META[weather];
    const seasonMeta = SEASON_META[this.state.season];
    const biomeCfg = BIOME_CONFIGS[this.state.biome];

    const dayAngle = ((hour - 6) / 12) * Math.PI;
    const rawElev = Math.sin(dayAngle);
    const dayFactor = THREE.MathUtils.clamp((rawElev + 0.08) / 0.45, 0, 1);
    const nightFactor = 1 - THREE.MathUtils.clamp((rawElev + 0.25) / 0.35, 0, 1);
    const dawnDuskFactor = Math.max(0, 1 - Math.abs(rawElev) * 3.8);

    const skyParams = sampleSkyPalette(hour);

    // Subtle seasonal light warmth/coolness shift
    if (seasonMeta.lightWarmth > 0) {
      _keyCol.lerp(_warmTint, seasonMeta.lightWarmth);
    } else if (seasonMeta.lightWarmth < 0) {
      _keyCol.lerp(_coolTint, -seasonMeta.lightWarmth * 1.4);
      _horizonCol.lerp(_coolTint, -seasonMeta.lightWarmth * 0.8);
    }

    const overcastAmt = weatherMeta.overcast * intensity;
    const stormDarken = weather === 'storm' ? 0.42 * intensity : weather === 'rain' ? 0.2 * intensity : 0;
    if (overcastAmt > 0.01) {
      const targetCloudTint = weather === 'snow' ? 0xcad6e0 : weather === 'mist' ? 0x9aa9b2 : 0x5c6673;
      _tmpColA.setHex(targetCloudTint).multiplyScalar(1 - nightFactor * 0.72);
      _horizonCol.lerp(_tmpColA, overcastAmt * 0.72);
      _zenithCol.lerp(_tmpColA, overcastAmt * 0.65);
      _hemiSky.lerp(_tmpColA, overcastAmt * 0.55);
    }

    if (weather === 'storm') {
      this.lightningCooldown -= dt;
      if (this.lightningCooldown <= 0) {
        this.lightningCooldown = 5.5 + Math.random() * 8.5;
        this.lightningFlash = 1.0;
        if (this.state.audioEnabled) this.audio.triggerThunder();
      }
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.8);
    } else {
      this.lightningFlash = 0;
    }

    if (nightFactor < 0.75) {
      const arcAngle = ((hour - 6) / 12) * Math.PI;
      _sunDir.set(Math.cos(arcAngle) * -8.5, Math.max(2.4, Math.sin(arcAngle) * 10.5), 5.6);
    } else {
      _sunDir.set(-4.5, 8.2, 6.2);
    }
    this.keyLight.position.copy(_sunDir);
    _sunDir.normalize();

    const ov = this.state.overrides;
    this.keyLight.color.copy(_keyCol);
    this.keyLight.intensity = skyParams.keyInt * (1 - stormDarken) + this.lightningFlash * 2.4;
    this.hemiLight.color.copy(_hemiSky);
    this.hemiLight.groundColor.copy(_hemiGnd);
    this.hemiLight.intensity = skyParams.hemiInt * (1 - stormDarken * 0.45) + this.lightningFlash * 0.65;
    this.rimLight.color.copy(_rimCol);
    this.rimLight.intensity = skyParams.rimInt + this.lightningFlash * 1.4;
    this.renderer.toneMappingExposure = Math.max(0.75, Math.min(1.45, skyParams.exposure + (ov.exposureOffset ?? 0)));

    this.prevFogColor.lerp(_horizonCol, Math.min(1, dt * 4));
    this.fog.color.copy(this.prevFogColor);
    const targetFog = (0.018 + (weatherMeta.fogDensity - 0.018) * intensity) * (ov.fogMultiplier ?? 1.0);
    this.currentFogDensity = THREE.MathUtils.lerp(this.currentFogDensity, targetFog, Math.min(1, dt * 3));
    this.fog.density = this.currentFogDensity;

    // Preserve user custom tabletop tint if chosen from the Stands catalog
    if (ov.tableColor === undefined) {
      const tableShade = THREE.MathUtils.lerp(0.62, 0.96, dayFactor * (1 - stormDarken * 0.45));
      this.vessel.tableMat.color.setRGB(tableShade * 0.92, tableShade * 0.97, tableShade * 1.03);
    }

    // Lantern & bioluminescent mushrooms glow softly at dusk/night
    const glowFactor = THREE.MathUtils.clamp(nightFactor + dawnDuskFactor * 0.65, 0, 1);
    const flicker = 0.92 + Math.sin(this.elapsed * 5.2) * 0.05 + Math.sin(this.elapsed * 13.7) * 0.03;
    this.flora.lanternLight.intensity = glowFactor * 2.35 * flicker;
    this.flora.lanternFilamentMat.emissiveIntensity = 0.14 + glowFactor * 2.4 * flicker;
    const glowBoost = ov.bloomGlowBoost ?? 1.0;
    this.flora.mushroomGlowMat.emissiveIntensity = 0.08 + glowFactor * biomeCfg.biolumStrength * 1.45 * glowBoost;
    this.flora.waterfallMat.uniforms.uTime.value = this.elapsed * (ov.waterfallSpeed ?? 1.0);

    // Lift glass vessel dome smoothly
    const targetDomeY = this.state.domeLifted ? 2.45 : 0.0;
    this.domeOffsetY = THREE.MathUtils.damp(this.domeOffsetY, targetDomeY, 4.5, dt);
    this.vessel.domeGroup.position.y = this.domeOffsetY;

    // Dynamic condensation + sliding droplet streaks + interactive mist spray boost
    this.sprayHumidityBoost = Math.max(0, this.sprayHumidityBoost - dt * 0.09);
    const rawCond = (this.state.domeLifted ? 0.0 : weatherMeta.condensation * intensity + this.sprayHumidityBoost + (ov.condensationBoost ?? 0)) * 0.72;
    this.currentCondensation = THREE.MathUtils.damp(this.currentCondensation, Math.min(0.84, rawCond), 2.4, dt);
    this.vessel.condensationMat.opacity = this.currentCondensation;
    if (weather === 'rain' || weather === 'storm' || this.sprayHumidityBoost > 0.15) {
      const slideRate = weather === 'storm' ? 0.042 : weather === 'rain' ? 0.025 : 0.015;
      this.textures.condensationAlpha.offset.y = (this.textures.condensationAlpha.offset.y + dt * slideRate) % 1;
      this.textures.condensationBump.offset.y = this.textures.condensationAlpha.offset.y;
    }

    // Snow frost dusting (from Snow weather OR Winter season!)
    const targetFrost = Math.min(1.0, (weather === 'snow' ? intensity * 0.7 : 0.0) + seasonMeta.snowBonus);
    this.currentFrost = THREE.MathUtils.damp(this.currentFrost, targetFrost, 1.8, dt);
    this.vessel.frostMat.opacity = this.currentFrost * 0.42;
    for (const cap of this.flora.snowCapMeshes) {
      const m = cap.material as THREE.MeshStandardMaterial;
      m.opacity = this.currentFrost * 0.85;
      cap.visible = m.opacity > 0.02;
    }

    // Wind-driven botanical sway
    const windAmt = weatherMeta.windStrength * (0.45 + intensity * 0.75) * (ov.windMultiplier ?? 1.0);
    const windFreq = weather === 'storm' ? 3.4 : weather === 'rain' ? 2.1 : 1.15;
    for (const fg of this.flora.foliageGroups) {
      fg.group.rotation.x = fg.baseRotX + Math.cos(this.elapsed * windFreq * 0.74 + fg.phase * 1.3) * fg.amp * windAmt * 0.65;
      fg.group.rotation.z = fg.baseRotZ + Math.sin(this.elapsed * windFreq + fg.phase) * fg.amp * windAmt;
    }

    // Living creatures (butterflies / moon moths + swimming koi)
    this.creatures.update(
      this.elapsed,
      dt,
      nightFactor,
      windAmt,
      weather === 'rain' || weather === 'storm' || weather === 'snow'
    );

    // Atmosphere, god rays, pond caustics, rain/snow/mist/fireflies
    this.atmosphere.update(this.elapsed, dt, {
      dayFactor,
      dawnDuskFactor,
      nightFactor,
      weather,
      intensity,
      sunDir: _sunDir,
      lightningFlash: this.lightningFlash,
      horizonColor: _horizonCol,
      zenithColor: _zenithCol,
      domeLifted: this.state.domeLifted,
    });

    this.audio.update(dt, this.elapsed, weather, intensity, nightFactor);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.08, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    if (this.state.syncRealClock) {
      const d = new Date();
      const realHour = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
      this.state.timeOfDay = realHour;
      this.uiTimeAccum += dt;
      if (this.uiTimeAccum >= 1.0) {
        this.uiTimeAccum = 0;
        this.callbacks.onTimeTick(realHour);
      }
    } else if (this.state.autoCycle) {
      this.state.timeOfDay = (this.state.timeOfDay + dt * this.state.cycleSpeed) % 24;
      this.uiTimeAccum += dt;
      if (this.uiTimeAccum >= 0.14) {
        this.uiTimeAccum = 0;
        this.callbacks.onTimeTick(this.state.timeOfDay);
      }
    }

    if (this.camTransitionActive) {
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.camTargetPos.x, 4.8, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.camTargetPos.y, 4.8, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.camTargetPos.z, 4.8, dt);
      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.camTargetLook.x, 4.8, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.camTargetLook.y, 4.8, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.camTargetLook.z, 4.8, dt);
      if (Math.abs(this.camera.fov - this.camTargetFov) > 0.08) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, this.camTargetFov, 4.8, dt);
        this.camera.updateProjectionMatrix();
      }
      if (
        this.camera.position.distanceTo(this.camTargetPos) < 0.03 &&
        this.controls.target.distanceTo(this.camTargetLook) < 0.03 &&
        Math.abs(this.camera.fov - this.camTargetFov) <= 0.08
      ) {
        this.camTransitionActive = false;
      }
    }

    this.controls.update();
    this.applyLightingAndWeather(dt);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.audio.dispose();
    this.vessel.dispose();
    this.flora.dispose();
    this.creatures.dispose();
    this.atmosphere.dispose();
    this.textures.dispose();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
