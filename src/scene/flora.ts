import * as THREE from 'three';
import { createSeededRandom, fbm2D } from './random';
import { groundHeightAt, VESSEL_METRICS } from './terrariumVessel';
import type { TerrariumTexturePack } from './textures';
import { SEASON_META, type BiomeConfig, type PlacedItem, type SeasonMode } from '../types/terrarium';

export interface FloraHandles {
  root: THREE.Group;
  lanternLight: THREE.PointLight;
  lanternFilamentMat: THREE.MeshStandardMaterial;
  mushroomGlowMat: THREE.MeshStandardMaterial;
  waterfallMat: THREE.ShaderMaterial;
  foliageGroups: Array<{ group: THREE.Object3D; phase: number; amp: number; baseRotX: number; baseRotZ: number }>;
  growthTargets: Array<{ obj: THREE.Object3D; baseScale: THREE.Vector3 }>;
  snowCapMeshes: THREE.Mesh[];
  hitProxies: THREE.Object3D[];
  pondBedMesh: THREE.Mesh;
  applySeason: (season: SeasonMode) => void;
  applyGrowth: (growth: number) => void;
  applyOverrides: (opts: { foliageTint?: number; flowerTint?: number; mushroomCap?: number; mushroomGlow?: number; rockTint?: number; waterfallColor?: number }) => void;
  updatePlacedItems: (items: PlacedItem[]) => void;
  dispose: () => void;
}

function createTaperedBranchGeometry(
  curve: THREE.CatmullRomCurve3,
  tubularSegs: number,
  radialSegs: number,
  radiusStart: number,
  radiusEnd: number
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, p);
    const radius = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(t, 0.85));
    const N = frames.normals[i];
    const B = frames.binormals[i];

    for (let j = 0; j <= radialSegs; j++) {
      const s = j / radialSegs;
      const theta = s * Math.PI * 2;
      const sin = Math.sin(theta);
      const cos = -Math.cos(theta);
      const flute = 1 + (1 - t) * 0.14 * Math.sin(theta * 3 + t * 5.0);
      const r = radius * flute;

      v.x = p.x + r * (cos * N.x + sin * B.x);
      v.y = p.y + r * (cos * N.y + sin * B.y);
      v.z = p.z + r * (cos * N.z + sin * B.z);
      positions.push(v.x, v.y, v.z);
      uvs.push(s * 1.5, t * 2.5);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createFernFrondGeometry(length: number, width: number, archHeight: number, droop: number): THREE.BufferGeometry {
  const segsY = 10;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segsY; i++) {
    const t = i / segsY;
    const z = t * length;
    const y = Math.sin(t * Math.PI * 0.78) * archHeight - Math.pow(t, 2.2) * droop;
    const w = width * (0.42 + Math.sin(Math.pow(t, 0.7) * Math.PI) * 0.58);
    positions.push(-w * 0.5, y + w * 0.08, z);
    positions.push(0, y, z);
    positions.push(w * 0.5, y + w * 0.08, z);
    uvs.push(0, t);
    uvs.push(0.5, t);
    uvs.push(1, t);
  }

  for (let i = 0; i < segsY; i++) {
    const row = i * 3;
    const next = (i + 1) * 3;
    indices.push(row, next, row + 1);
    indices.push(row + 1, next, next + 1);
    indices.push(row + 1, next + 1, row + 2);
    indices.push(row + 2, next + 1, next + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createSculptedRockGeometry(radius: number, seed: number, flattenY = 0.65): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = fbm2D(x * 1.6 + seed * 0.13, z * 1.6 - seed * 0.07 + y * 0.9, 3, seed);
    const strata = Math.sin(y * 7.5 + n * 2.0) * 0.06;
    const s = 0.72 + n * 0.52 + strata;
    pos.setXYZ(i, x * s, Math.max(-radius * 0.45, y * s * flattenY), z * s);
  }
  geo.computeVertexNormals();
  return geo;
}

function isInsidePond(x: number, z: number, margin = 0.92): boolean {
  const px = (x - VESSEL_METRICS.POND_CENTER_X) / (VESSEL_METRICS.POND_RADIUS_X * margin);
  const pz = (z - VESSEL_METRICS.POND_CENTER_Z) / (VESSEL_METRICS.POND_RADIUS_Z * margin);
  return Math.hypot(px, pz) < 1.0;
}

export function buildTerrariumFlora(
  textures: TerrariumTexturePack,
  biome: BiomeConfig,
  seed: number
): FloraHandles {
  const rand = createSeededRandom(seed * 73 + 19);
  const root = new THREE.Group();
  root.name = 'TerrariumFlora';
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const foliageGroups: FloraHandles['foliageGroups'] = [];
  const growthTargets: FloraHandles['growthTargets'] = [];
  const snowCapMeshes: THREE.Mesh[] = [];
  const hitProxies: THREE.Object3D[] = [];
  const tmpColor = new THREE.Color();
  const dummy = new THREE.Object3D();

  const registerGrowth = (obj: THREE.Object3D) => {
    growthTargets.push({ obj, baseScale: obj.scale.clone() });
  };

  const rockMat = track(
    new THREE.MeshStandardMaterial({
      color: biome.rockTint,
      map: textures.rockMap,
      bumpMap: textures.rockBump,
      bumpScale: 0.055,
      roughness: 0.86,
      metalness: 0.04,
    })
  );

  const mossMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.mossMap,
      bumpMap: textures.mossBump,
      bumpScale: 0.04,
      roughness: 0.94,
      metalness: 0.0,
    })
  );

  const barkMat = track(
    new THREE.MeshStandardMaterial({
      color: biome.treeBark,
      map: textures.barkMap,
      bumpMap: textures.barkBump,
      bumpScale: 0.06,
      roughness: 0.9,
      metalness: 0.0,
    })
  );

  const snowDustMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf1f6fb,
      roughness: 0.88,
      metalness: 0.0,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    })
  );

  // --- 1. Submerged Pond Bed & Animated Caustics ---
  const pondBedGeo = track(new THREE.CircleGeometry(1.12, 36));
  pondBedGeo.rotateX(-Math.PI / 2);
  const pondBedMat = track(
    new THREE.MeshStandardMaterial({
      color: biome.waterTint,
      map: textures.soilMap,
      roughness: 0.72,
      metalness: 0.05,
    })
  );
  const pondBedMesh = new THREE.Mesh(pondBedGeo, pondBedMat);
  pondBedMesh.scale.set(VESSEL_METRICS.POND_RADIUS_X * 0.96, 1, VESSEL_METRICS.POND_RADIUS_Z * 0.96);
  pondBedMesh.position.set(VESSEL_METRICS.POND_CENTER_X, VESSEL_METRICS.WATER_LEVEL_Y - 0.16, VESSEL_METRICS.POND_CENTER_Z);
  pondBedMesh.receiveShadow = true;
  root.add(pondBedMesh);

  // Scattered river stones around & inside pond
  const stoneGeo = track(new THREE.IcosahedronGeometry(0.12, 1));
  const stoneMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.08 }));
  const pondStoneInst = new THREE.InstancedMesh(stoneGeo, stoneMat, 28);
  const stoneColors = [0x4a5354, 0x6b706d, 0x7c756b, 0x3b4244, 0x5d645e];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2 + (rand() - 0.5) * 0.28;
    const radScale = i < 18 ? 0.86 + rand() * 0.28 : 0.2 + rand() * 0.52;
    const sx = VESSEL_METRICS.POND_CENTER_X + Math.cos(a) * VESSEL_METRICS.POND_RADIUS_X * radScale;
    const sz = VESSEL_METRICS.POND_CENTER_Z + Math.sin(a) * VESSEL_METRICS.POND_RADIUS_Z * radScale;
    const sy = Math.max(VESSEL_METRICS.WATER_LEVEL_Y - 0.15, groundHeightAt(sx, sz, seed));
    dummy.position.set(sx, sy + 0.01, sz);
    dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
    const sc = 0.75 + rand() * 0.95;
    dummy.scale.set(sc * 1.1, sc * 0.46, sc);
    dummy.updateMatrix();
    pondStoneInst.setMatrixAt(i, dummy.matrix);
    tmpColor.setHex(stoneColors[Math.floor(rand() * stoneColors.length)]);
    pondStoneInst.setColorAt(i, tmpColor);
  }
  pondStoneInst.instanceMatrix.needsUpdate = true;
  if (pondStoneInst.instanceColor) pondStoneInst.instanceColor.needsUpdate = true;
  pondStoneInst.receiveShadow = true;
  pondStoneInst.computeBoundingSphere();
  root.add(pondStoneInst);

  // --- 2. Geological Cliff Outcrops + Miniature Animated Waterfall ---
  const rockClusters = [
    { x: -1.15, z: -1.1, r: 0.62, fy: 0.72 },
    { x: -1.55, z: -0.45, r: 0.48, fy: 0.66 },
    { x: -0.25, z: -1.48, r: 0.56, fy: 0.8 },
    { x: 0.62, z: -0.78, r: 0.54, fy: 0.92 }, // Waterfall cliff left shoulder
    { x: 1.48, z: -0.58, r: 0.5, fy: 0.88 }, // Waterfall cliff right shoulder
    { x: 1.05, z: -1.05, r: 0.66, fy: 0.95 }, // Waterfall back headwall
    { x: -1.32, z: 0.85, r: 0.36, fy: 0.5 },
    { x: 0.05, z: 0.05, r: 0.28, fy: 0.45 },
  ];

  for (let i = 0; i < rockClusters.length; i++) {
    const rc = rockClusters[i];
    const rx = rc.x + (i >= 3 && i <= 5 ? 0 : (rand() - 0.5) * 0.16);
    const rz = rc.z + (i >= 3 && i <= 5 ? 0 : (rand() - 0.5) * 0.16);
    if (Math.hypot(rx, rz) > VESSEL_METRICS.SOIL_RADIUS - 0.48) continue;
    const ry = groundHeightAt(rx, rz, seed);
    const radius = rc.r * biome.rockScale * (i >= 3 && i <= 5 ? 1.0 : 0.88 + rand() * 0.22);
    const rGeo = track(createSculptedRockGeometry(radius, seed + i * 37, rc.fy));
    const rMesh = new THREE.Mesh(rGeo, rockMat);
    rMesh.position.set(rx, ry + radius * rc.fy * 0.22, rz);
    rMesh.rotation.y = rand() * Math.PI * 2;
    rMesh.castShadow = true;
    rMesh.receiveShadow = true;
    root.add(rMesh);

    const capGeo = track(new THREE.SphereGeometry(radius * 0.72, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45));
    const capMesh = new THREE.Mesh(capGeo, snowDustMat);
    capMesh.scale.set(1.05, 0.38, 1.0);
    capMesh.position.set(rx, ry + radius * rc.fy * 0.56, rz);
    root.add(capMesh);
    snowCapMeshes.push(capMesh);

    if (rand() > 0.22) {
      const mGeo = track(new THREE.SphereGeometry(radius * 0.52, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.48));
      const mMesh = new THREE.Mesh(mGeo, mossMat);
      mMesh.scale.set(0.95 + rand() * 0.35, 0.32, 0.85 + rand() * 0.35);
      mMesh.position.set(rx + (rand() - 0.5) * radius * 0.26, ry + radius * rc.fy * 0.46, rz + (rand() - 0.5) * radius * 0.26);
      mMesh.receiveShadow = true;
      root.add(mMesh);
    }
  }

  // Waterfall cascading ribbon curving smoothly from mossy slate ledge into the pond
  const wfBaseY = groundHeightAt(1.02, -0.5, seed) + 0.68;
  const wfSegs = 16;
  const wfPos: number[] = [];
  const wfUv: number[] = [];
  const wfIdx: number[] = [];
  for (let i = 0; i <= wfSegs; i++) {
    const t = i / wfSegs;
    const z = -0.52 + t * 0.78;
    const y = THREE.MathUtils.lerp(wfBaseY, VESSEL_METRICS.WATER_LEVEL_Y - 0.02, Math.pow(t, 1.65));
    const w = 0.22 + t * 0.14;
    wfPos.push(1.02 - w * 0.5, y, z);
    wfPos.push(1.02 + w * 0.5, y, z);
    wfUv.push(0, t * 2.2);
    wfUv.push(1, t * 2.2);
  }
  for (let i = 0; i < wfSegs; i++) {
    const r = i * 2;
    wfIdx.push(r, r + 2, r + 1);
    wfIdx.push(r + 1, r + 2, r + 3);
  }
  const wfGeo = track(new THREE.BufferGeometry());
  wfGeo.setAttribute('position', new THREE.Float32BufferAttribute(wfPos, 3));
  wfGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wfUv, 2));
  wfGeo.setIndex(wfIdx);
  wfGeo.computeVertexNormals();

  const waterfallMat = track(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uWaterColor: { value: new THREE.Color(0x9bd7de) },
        uFoamColor: { value: new THREE.Color(0xf0fbff) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uWaterColor;
        uniform vec3 uFoamColor;
        varying vec2 vUv;
        void main() {
          float edge = smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x);
          float streak1 = sin(vUv.x * 26.0 + sin(vUv.y * 5.0 - uTime * 4.5)) * 0.5 + 0.5;
          float streak2 = sin(vUv.y * 14.0 - uTime * 7.2 + vUv.x * 12.0) * 0.5 + 0.5;
          float foam = smoothstep(0.55, 0.92, streak1 * 0.55 + streak2 * 0.45);
          float splashFoam = smoothstep(1.65, 2.2, vUv.y) * 0.72;
          vec3 col = mix(uWaterColor, uFoamColor, clamp(foam * 0.68 + splashFoam, 0.0, 1.0));
          float alpha = edge * (0.58 + foam * 0.34 + splashFoam * 0.28);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const waterfallMesh = new THREE.Mesh(wfGeo, waterfallMat);
  waterfallMesh.renderOrder = 7;
  root.add(waterfallMesh);

  // Subtle splash mist puff where waterfall meets pond
  const splashMat = track(
    new THREE.SpriteMaterial({
      map: textures.mistSprite,
      color: 0xe6f6fa,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    })
  );
  const splashSprite = new THREE.Sprite(splashMat);
  splashSprite.position.set(1.02, VESSEL_METRICS.WATER_LEVEL_Y + 0.14, 0.26);
  splashSprite.scale.set(0.68, 0.36, 1);
  splashSprite.renderOrder = 8;
  root.add(splashSprite);

  // Waterfall field-note proxy
  const wfHit = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.95, 1.15, 0.95)),
    track(new THREE.MeshBasicMaterial({ visible: false }))
  );
  wfHit.position.set(1.02, wfBaseY * 0.55, -0.15);
  wfHit.userData.fieldNoteId = 'waterfall';
  root.add(wfHit);
  hitProxies.push(wfHit);

  // Mossy stepping stones
  const stepPositions = [
    [-0.78, 1.35],
    [-0.38, 1.12],
    [-0.08, 0.82],
    [-0.02, 0.44],
  ];
  const stepGeo = track(new THREE.CylinderGeometry(0.19, 0.23, 0.06, 9));
  for (let i = 0; i < stepPositions.length; i++) {
    const [sx, sz] = stepPositions[i];
    const sy = groundHeightAt(sx, sz, seed);
    const step = new THREE.Mesh(stepGeo, rockMat);
    step.position.set(sx + (rand() - 0.5) * 0.05, sy + 0.015, sz + (rand() - 0.5) * 0.05);
    step.scale.set(1.0 + rand() * 0.25, 1, 0.85 + rand() * 0.25);
    step.rotation.y = rand() * Math.PI;
    step.receiveShadow = true;
    root.add(step);
  }

  // --- 3. Sculpted Velvet Moss Mounds (season-tintable!) ---
  const moundGeo = track(new THREE.SphereGeometry(0.45, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55));
  const moundInst = new THREE.InstancedMesh(moundGeo, mossMat, 26);
  const moundBaseColors: THREE.Color[] = [];
  let placedMounds = 0;
  for (let attempt = 0; attempt < 90 && placedMounds < 26; attempt++) {
    const a = rand() * Math.PI * 2;
    const rad = 0.25 + Math.pow(rand(), 0.72) * (VESSEL_METRICS.SOIL_RADIUS - 0.42);
    const mx = Math.cos(a) * rad;
    const mz = Math.sin(a) * rad;
    if (isInsidePond(mx, mz, 1.04)) continue;
    const my = groundHeightAt(mx, mz, seed);
    dummy.position.set(mx, my - 0.04, mz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(0.7 + rand() * 1.1, 0.24 + rand() * 0.26, 0.7 + rand() * 1.0);
    dummy.updateMatrix();
    moundInst.setMatrixAt(placedMounds, dummy.matrix);
    const c = new THREE.Color(biome.mossBase[Math.floor(rand() * biome.mossBase.length)]);
    moundBaseColors.push(c);
    moundInst.setColorAt(placedMounds, c);
    placedMounds++;
  }
  moundInst.count = placedMounds;
  moundInst.instanceMatrix.needsUpdate = true;
  if (moundInst.instanceColor) moundInst.instanceColor.needsUpdate = true;
  moundInst.receiveShadow = true;
  moundInst.computeBoundingSphere();
  root.add(moundInst);

  // --- 4. Hero Ancient Twisted Bonsai + Trailing Hanging Vines ---
  const treeBaseX = -0.68 + (rand() - 0.5) * 0.24;
  const treeBaseZ = -0.58 + (rand() - 0.5) * 0.22;
  const treeBaseY = groundHeightAt(treeBaseX, treeBaseZ, seed);
  const treeScale = biome.treeScale;

  const treeGroup = new THREE.Group();
  treeGroup.name = 'BonsaiTree';
  treeGroup.position.set(treeBaseX, treeBaseY - 0.08, treeBaseZ);
  root.add(treeGroup);
  registerGrowth(treeGroup);

  const canopyCenters: Array<{ pos: THREE.Vector3; radius: number }> = [];
  const leanX = 0.65 + (rand() - 0.35) * 0.3;
  const leanZ = 0.38 + (rand() - 0.4) * 0.28;
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.08 * treeScale, 0.55 * treeScale, 0.06 * treeScale),
    new THREE.Vector3(-0.22 * treeScale, 1.12 * treeScale, -0.1 * treeScale),
    new THREE.Vector3(0.32 * leanX * treeScale, 1.72 * treeScale, 0.28 * leanZ * treeScale),
    new THREE.Vector3(0.72 * leanX * treeScale, 2.28 * treeScale, 0.52 * leanZ * treeScale),
    new THREE.Vector3(0.95 * leanX * treeScale, 2.66 * treeScale, 0.65 * leanZ * treeScale),
  ]);
  const trunkMesh = new THREE.Mesh(
    track(createTaperedBranchGeometry(trunkCurve, 26, 12, 0.24 * treeScale, 0.065 * treeScale)),
    barkMat
  );
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  treeGroup.add(trunkMesh);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + rand() * 0.45;
    const reach = 0.62 + rand() * 0.38;
    const endX = Math.cos(a) * reach;
    const endZ = Math.sin(a) * reach;
    const endWorldY = groundHeightAt(treeBaseX + endX, treeBaseZ + endZ, seed) - treeBaseY + 0.02;
    const rootCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.08, 0.24, Math.sin(a) * 0.08),
      new THREE.Vector3(Math.cos(a) * reach * 0.5, 0.14 + endWorldY * 0.3, Math.sin(a) * reach * 0.5),
      new THREE.Vector3(endX, endWorldY - 0.08, endZ),
    ]);
    const rMesh = new THREE.Mesh(
      track(createTaperedBranchGeometry(rootCurve, 12, 8, 0.1 * treeScale, 0.028 * treeScale)),
      barkMat
    );
    rMesh.castShadow = true;
    rMesh.receiveShadow = true;
    treeGroup.add(rMesh);
  }

  const branchConfigs = [
    { tStart: 0.44, dir: new THREE.Vector3(-0.98, 0.44, 0.42), len: 1.05, r0: 0.1, r1: 0.026, pad: 0.64 },
    { tStart: 0.56, dir: new THREE.Vector3(0.45, 0.58, -0.88), len: 1.02, r0: 0.095, r1: 0.025, pad: 0.6 },
    { tStart: 0.72, dir: new THREE.Vector3(0.95, 0.4, 0.38), len: 1.12, r0: 0.085, r1: 0.024, pad: 0.72 },
    { tStart: 0.84, dir: new THREE.Vector3(-0.36, 0.64, 0.72), len: 0.78, r0: 0.068, r1: 0.02, pad: 0.58 },
    { tStart: 0.96, dir: new THREE.Vector3(0.32, 0.72, -0.18), len: 0.64, r0: 0.055, r1: 0.018, pad: 0.66 },
  ];

  const vineGroup = new THREE.Group();
  const vineStemMat = track(new THREE.MeshStandardMaterial({ color: 0x3b5c34, roughness: 0.82 }));
  const vineLeafGeo = track(new THREE.PlaneGeometry(0.08, 0.11));
  const vineLeafMat = track(
    new THREE.MeshStandardMaterial({
      color: biome.foliageBase[2],
      roughness: 0.7,
      side: THREE.DoubleSide,
    })
  );

  for (const bc of branchConfigs) {
    const start = trunkCurve.getPointAt(bc.tStart);
    const dirN = bc.dir.clone().normalize();
    const mid = start.clone().addScaledVector(dirN, bc.len * 0.48 * treeScale);
    mid.y -= 0.08 * treeScale;
    const tip = start.clone().addScaledVector(dirN, bc.len * treeScale);
    const distFromOrigin = Math.hypot(treeBaseX + tip.x, treeBaseZ + tip.z);
    if (distFromOrigin > 1.72) {
      const pull = 1.72 / distFromOrigin;
      tip.x = (treeBaseX + tip.x) * pull - treeBaseX;
      tip.z = (treeBaseZ + tip.z) * pull - treeBaseZ;
    }
    const bCurve = new THREE.CatmullRomCurve3([start, mid, tip]);
    const bMesh = new THREE.Mesh(
      track(createTaperedBranchGeometry(bCurve, 14, 8, bc.r0 * treeScale, bc.r1 * treeScale)),
      barkMat
    );
    bMesh.castShadow = true;
    bMesh.receiveShadow = true;
    treeGroup.add(bMesh);
    canopyCenters.push({ pos: tip, radius: bc.pad * treeScale });

    // Draping hanging ivy vine from branch underside
    for (let v = 0; v < 2; v++) {
      const vt = 0.45 + v * 0.42;
      const anchor = bCurve.getPointAt(vt);
      const dropLen = 0.52 + rand() * 0.55;
      const vCurve = new THREE.CatmullRomCurve3([
        anchor.clone(),
        anchor.clone().add(new THREE.Vector3((rand() - 0.5) * 0.1, -dropLen * 0.38, (rand() - 0.5) * 0.1)),
        anchor.clone().add(new THREE.Vector3((rand() - 0.5) * 0.14, -dropLen * 0.72, (rand() - 0.5) * 0.14)),
        anchor.clone().add(new THREE.Vector3((rand() - 0.5) * 0.18, -dropLen, (rand() - 0.5) * 0.18)),
      ]);
      const vMesh = new THREE.Mesh(track(createTaperedBranchGeometry(vCurve, 10, 4, 0.01, 0.004)), vineStemMat);
      vineGroup.add(vMesh);

      const leafSteps = 7;
      for (let li = 1; li <= leafSteps; li++) {
        const pt = vCurve.getPointAt(li / leafSteps);
        const lm = new THREE.Mesh(vineLeafGeo, vineLeafMat);
        lm.position.copy(pt);
        lm.rotation.set(0.6 + (rand() - 0.5) * 0.4, (li % 2 === 0 ? 1 : -1) * 1.1 + rand() * 0.5, 0.35);
        lm.scale.setScalar(0.8 + rand() * 0.45);
        vineGroup.add(lm);
      }
    }

    const forkStart = bCurve.getPointAt(0.55);
    const forkTip = forkStart.clone().add(new THREE.Vector3((rand() - 0.5) * 0.58, 0.25 + rand() * 0.22, (rand() - 0.5) * 0.58));
    const fMesh = new THREE.Mesh(
      track(createTaperedBranchGeometry(new THREE.CatmullRomCurve3([forkStart, forkTip]), 8, 6, bc.r0 * 0.55 * treeScale, 0.015 * treeScale)),
      barkMat
    );
    fMesh.castShadow = true;
    treeGroup.add(fMesh);
    canopyCenters.push({ pos: forkTip, radius: bc.pad * 0.65 * treeScale });
  }
  treeGroup.add(vineGroup);
  foliageGroups.push({ group: vineGroup, phase: 1.1, amp: 0.032, baseRotX: 0, baseRotZ: 0 });

  // Canopy leaf cards
  const leafCardGeo = track(new THREE.PlaneGeometry(0.42, 0.42));
  const leafMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.leafClusterMap,
      alphaTest: 0.36,
      roughness: 0.72,
      side: THREE.DoubleSide,
    })
  );
  const cardsPerPad = 24;
  const leafInst = new THREE.InstancedMesh(leafCardGeo, leafMat, canopyCenters.length * cardsPerPad);
  const leafBaseColors: THREE.Color[] = [];
  let leafIdx = 0;
  for (const pad of canopyCenters) {
    for (let i = 0; i < cardsPerPad; i++) {
      const u = rand() * Math.PI * 2;
      const r = Math.pow(rand(), 0.55) * pad.radius;
      const h = (rand() - 0.32) * pad.radius * 0.46;
      dummy.position.set(pad.pos.x + Math.cos(u) * r, pad.pos.y + h, pad.pos.z + Math.sin(u) * r);
      dummy.rotation.set((rand() - 0.5) * 1.15 - 0.3, rand() * Math.PI * 2, (rand() - 0.5) * 0.85);
      dummy.scale.setScalar(0.78 + rand() * 0.75);
      dummy.updateMatrix();
      leafInst.setMatrixAt(leafIdx, dummy.matrix);

      const c = new THREE.Color(biome.foliageBase[Math.floor(rand() * biome.foliageBase.length)]);
      if (h > 0.04) c.offsetHSL(0.012, 0.04, 0.07);
      else c.offsetHSL(-0.008, 0.0, -0.05);
      leafBaseColors.push(c);
      leafInst.setColorAt(leafIdx, c);
      leafIdx++;
    }
    const padSnow = new THREE.Mesh(
      track(new THREE.SphereGeometry(pad.radius * 0.78, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42)),
      snowDustMat
    );
    padSnow.scale.set(1.05, 0.3, 1.0);
    padSnow.position.set(pad.pos.x, pad.pos.y + pad.radius * 0.14, pad.pos.z);
    treeGroup.add(padSnow);
    snowCapMeshes.push(padSnow);
  }
  leafInst.count = leafIdx;
  leafInst.instanceMatrix.needsUpdate = true;
  if (leafInst.instanceColor) leafInst.instanceColor.needsUpdate = true;
  leafInst.castShadow = true;
  leafInst.receiveShadow = true;
  leafInst.computeBoundingSphere();

  const canopyPivot = new THREE.Group();
  canopyPivot.add(leafInst);
  treeGroup.add(canopyPivot);
  foliageGroups.push({ group: canopyPivot, phase: 0.4, amp: 0.024, baseRotX: 0, baseRotZ: 0 });

  // Bonsai field-note hit proxy
  const bonsaiHit = new THREE.Mesh(
    track(new THREE.SphereGeometry(1.15, 10, 8)),
    track(new THREE.MeshBasicMaterial({ visible: false }))
  );
  bonsaiHit.position.set(treeBaseX + 0.35, treeBaseY + 1.85, treeBaseZ + 0.2);
  bonsaiHit.userData.fieldNoteId = 'bonsai';
  root.add(bonsaiHit);
  hitProxies.push(bonsaiHit);

  // --- 5. Sculptural Fern Rosettes & Succulent Rosettes ---
  const fernGeoSmall = track(createFernFrondGeometry(0.68, 0.25, 0.34, 0.22));
  const fernGeoLarge = track(createFernFrondGeometry(1.02, 0.34, 0.54, 0.36));
  const fernMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.fernFrondMap,
      alphaTest: 0.3,
      roughness: 0.68,
      side: THREE.DoubleSide,
    })
  );
  const fernMaterials: Array<{ mat: THREE.MeshStandardMaterial; base: THREE.Color }> = [];

  const createFernRosette = (fx: number, fz: number, scale = 1.0, large = true) => {
    const fy = groundHeightAt(fx, fz, seed);
    const rosette = new THREE.Group();
    rosette.position.set(fx, fy - 0.02, fz);
    rosette.scale.setScalar(scale);

    const frondCount = 5 + Math.floor(rand() * 4);
    const baseCol = new THREE.Color(biome.foliageBase[Math.floor(rand() * biome.foliageBase.length)]).offsetHSL(0.01, 0.05, 0.14);
    const rMat = track(fernMat.clone());
    rMat.color.copy(baseCol);
    fernMaterials.push({ mat: rMat, base: baseCol });

    for (let f = 0; f < frondCount; f++) {
      const fMesh = new THREE.Mesh(large ? fernGeoLarge : fernGeoSmall, rMat);
      fMesh.rotation.set(-0.22 - rand() * 0.25, (f / frondCount) * Math.PI * 2 + (rand() - 0.5) * 0.42, (rand() - 0.5) * 0.12);
      fMesh.scale.setScalar(0.72 + rand() * 0.48);
      fMesh.castShadow = true;
      fMesh.receiveShadow = true;
      rosette.add(fMesh);
    }
    return rosette;
  };

  let placedFerns = 0;
  for (let attempt = 0; attempt < 110 && placedFerns < biome.fernCount; attempt++) {
    const a = rand() * Math.PI * 2;
    const rad = 0.45 + Math.pow(rand(), 0.72) * (VESSEL_METRICS.SOIL_RADIUS - 0.62);
    const fx = Math.cos(a) * rad;
    const fz = Math.sin(a) * rad;
    if (isInsidePond(fx, fz, 1.0)) continue;
    if (Math.hypot(fx - treeBaseX, fz - treeBaseZ) < 0.38) continue;
    const r = createFernRosette(fx, fz, 1.0, rand() > 0.42);
    root.add(r);
    registerGrowth(r);
    foliageGroups.push({ group: r, phase: rand() * Math.PI * 2, amp: 0.055 + rand() * 0.035, baseRotX: 0, baseRotZ: 0 });
    placedFerns++;
  }

  // Sculptural mini succulent rosettes tucked beside rocks
  const succPetalGeo = track(new THREE.ConeGeometry(0.06, 0.16, 5));
  succPetalGeo.rotateX(Math.PI * 0.5);
  succPetalGeo.translate(0, 0, 0.08);
  const succMat = track(new THREE.MeshStandardMaterial({ color: 0x6f997a, roughness: 0.58, metalness: 0.04 }));
  const succSpots = [
    [-0.95, 0.92],
    [0.42, 1.48],
    [-1.48, 0.25],
    [1.45, -0.15],
  ];
  for (const [sx, sz] of succSpots) {
    if (isInsidePond(sx, sz, 1.05)) continue;
    const sg = new THREE.Group();
    sg.position.set(sx, groundHeightAt(sx, sz, seed) + 0.015, sz);
    for (let ring = 0; ring < 2; ring++) {
      const count = ring === 0 ? 6 : 8;
      for (let k = 0; k < count; k++) {
        const pm = new THREE.Mesh(succPetalGeo, succMat);
        pm.rotation.order = 'YXZ';
        pm.rotation.y = (k / count) * Math.PI * 2 + ring * 0.35;
        pm.rotation.x = ring === 0 ? -0.68 : -0.25;
        pm.scale.setScalar(ring === 0 ? 0.72 : 1.0);
        sg.add(pm);
      }
    }
    root.add(sg);
    registerGrowth(sg);
  }

  // --- 6. Instanced Micro-Clover / Grass Tufts ---
  const tuftGeo = track(new THREE.BufferGeometry());
  const bladeVerts: number[] = [];
  const bladeIdx: number[] = [];
  for (let b = 0; b < 3; b++) {
    const ba = (b / 3) * Math.PI;
    const dx = Math.cos(ba) * 0.024;
    const dz = Math.sin(ba) * 0.024;
    const base = b * 3;
    bladeVerts.push(-dx, 0, -dz, dx, 0, dz, Math.sin(ba) * 0.04, 0.14 + b * 0.03, -Math.cos(ba) * 0.04);
    bladeIdx.push(base, base + 1, base + 2);
  }
  tuftGeo.setAttribute('position', new THREE.Float32BufferAttribute(bladeVerts, 3));
  tuftGeo.setIndex(bladeIdx);
  tuftGeo.computeVertexNormals();
  const tuftInst = new THREE.InstancedMesh(tuftGeo, track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide })), biome.cloverCount);
  const tuftBaseColors: THREE.Color[] = [];
  let placedTufts = 0;
  for (let attempt = 0; attempt < biome.cloverCount * 3 && placedTufts < biome.cloverCount; attempt++) {
    const a = rand() * Math.PI * 2;
    const rad = Math.sqrt(rand()) * (VESSEL_METRICS.SOIL_RADIUS - 0.18);
    const gx = Math.cos(a) * rad;
    const gz = Math.sin(a) * rad;
    if (isInsidePond(gx, gz, 0.96)) continue;
    dummy.position.set(gx, groundHeightAt(gx, gz, seed) - 0.015, gz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    const sc = 0.72 + rand() * 0.9;
    dummy.scale.set(sc, sc * (0.85 + rand() * 0.65), sc);
    dummy.updateMatrix();
    tuftInst.setMatrixAt(placedTufts, dummy.matrix);
    const c = new THREE.Color(biome.mossBase[Math.floor(rand() * biome.mossBase.length)]);
    c.offsetHSL((rand() - 0.5) * 0.04, 0.06, (rand() - 0.4) * 0.12);
    tuftBaseColors.push(c);
    tuftInst.setColorAt(placedTufts, c);
    placedTufts++;
  }
  tuftInst.count = placedTufts;
  tuftInst.instanceMatrix.needsUpdate = true;
  if (tuftInst.instanceColor) tuftInst.instanceColor.needsUpdate = true;
  tuftInst.receiveShadow = true;
  tuftInst.computeBoundingSphere();
  root.add(tuftInst);

  // --- 7. Composite Wildflower Blooms ---
  const petalMat = track(new THREE.MeshStandardMaterial({ color: biome.flowerColor, roughness: 0.65, side: THREE.DoubleSide }));
  const stamenMat = track(new THREE.MeshStandardMaterial({ color: biome.flowerAccent, emissive: biome.flowerAccent, emissiveIntensity: 0.18, roughness: 0.55 }));
  const stemMat = track(new THREE.MeshStandardMaterial({ color: 0x3b6137, roughness: 0.78 }));
  const petalGeo = track(new THREE.PlaneGeometry(0.065, 0.095));
  petalGeo.translate(0, 0.045, 0);
  const stamenGeo = track(new THREE.SphereGeometry(0.025, 8, 8));

  const createFlowerBloom = (fx: number, fz: number, scale = 1.0) => {
    const fy = groundHeightAt(fx, fz, seed);
    const flowerGroup = new THREE.Group();
    flowerGroup.position.set(fx, fy - 0.01, fz);
    flowerGroup.scale.setScalar(scale);
    const h = 0.22 + rand() * 0.22;
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3((rand() - 0.5) * 0.08, h * 0.55, (rand() - 0.5) * 0.08),
      new THREE.Vector3((rand() - 0.5) * 0.12, h, (rand() - 0.5) * 0.12),
    ]);
    flowerGroup.add(new THREE.Mesh(track(createTaperedBranchGeometry(stemCurve, 6, 5, 0.012, 0.008)), stemMat));
    const head = new THREE.Group();
    head.position.copy(stemCurve.getPointAt(1));
    head.rotation.set(0.18 + (rand() - 0.5) * 0.4, rand() * Math.PI * 2, (rand() - 0.5) * 0.3);
    for (let p = 0; p < 5; p++) {
      const pm = new THREE.Mesh(petalGeo, petalMat);
      pm.rotation.order = 'YXZ';
      pm.rotation.y = (p / 5) * Math.PI * 2;
      pm.rotation.x = 1.05;
      head.add(pm);
    }
    const core = new THREE.Mesh(stamenGeo, stamenMat);
    core.position.y = 0.015;
    head.add(core);
    flowerGroup.add(head);
    return flowerGroup;
  };

  let placedFlowers = 0;
  for (let attempt = 0; attempt < 90 && placedFlowers < biome.flowerCount; attempt++) {
    const a = rand() * Math.PI * 2;
    const rad = 0.42 + rand() * (VESSEL_METRICS.SOIL_RADIUS - 0.72);
    const fx = Math.cos(a) * rad;
    const fz = Math.sin(a) * rad;
    if (isInsidePond(fx, fz, 1.05)) continue;
    const fg = createFlowerBloom(fx, fz, 1.0);
    root.add(fg);
    registerGrowth(fg);
    foliageGroups.push({ group: fg, phase: rand() * Math.PI * 2, amp: 0.048, baseRotX: 0, baseRotZ: 0 });
    placedFlowers++;
  }

  // --- 8. Forest Toadstools & Bioluminescent Mushrooms ---
  const mushCapGeo = track(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.005, 0.08),
        new THREE.Vector2(0.042, 0.072),
        new THREE.Vector2(0.078, 0.042),
        new THREE.Vector2(0.095, 0.004),
        new THREE.Vector2(0.082, 0.0),
        new THREE.Vector2(0.018, 0.018),
      ],
      16
    )
  );
  const mushStemGeo = track(new THREE.CylinderGeometry(0.014, 0.022, 0.14, 8));
  const mushCapMat = track(new THREE.MeshStandardMaterial({ color: biome.mushroomCap, roughness: 0.58 }));
  const mushStemMat = track(new THREE.MeshStandardMaterial({ color: 0xe3dac9, roughness: 0.78 }));
  const mushroomGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: biome.mushroomGlow,
      emissive: biome.mushroomGlow,
      emissiveIntensity: 0.12,
      roughness: 0.45,
      side: THREE.DoubleSide,
    })
  );
  const gillGeo = track(new THREE.CircleGeometry(0.078, 12));
  gillGeo.rotateX(Math.PI / 2);

  const createMushroom = (mx: number, mz: number, scale = 1.0) => {
    const my = groundHeightAt(mx, mz, seed);
    const g = new THREE.Group();
    g.position.set(mx, my - 0.01, mz);
    g.scale.setScalar(scale);
    g.rotation.set((rand() - 0.5) * 0.25, rand() * Math.PI * 2, (rand() - 0.5) * 0.25);
    const stem = new THREE.Mesh(mushStemGeo, mushStemMat);
    stem.position.y = 0.07;
    stem.castShadow = true;
    g.add(stem);
    const cap = new THREE.Mesh(mushCapGeo, mushCapMat);
    cap.position.y = 0.11;
    cap.castShadow = true;
    g.add(cap);
    const gill = new THREE.Mesh(gillGeo, mushroomGlowMat);
    gill.position.y = 0.115;
    g.add(gill);
    return g;
  };

  let placedMush = 0;
  let mushHitAdded = false;
  for (let attempt = 0; attempt < 90 && placedMush < biome.mushroomCount; attempt++) {
    const nearTree = rand() > 0.38;
    const mx = nearTree ? treeBaseX + (rand() - 0.5) * 1.45 : (rand() - 0.5) * 3.8;
    const mz = nearTree ? treeBaseZ + (rand() - 0.5) * 1.45 : (rand() - 0.5) * 3.8;
    if (Math.hypot(mx, mz) > VESSEL_METRICS.SOIL_RADIUS - 0.38) continue;
    if (isInsidePond(mx, mz, 1.02)) continue;
    const m = createMushroom(mx, mz, 0.75 + rand() * 0.95);
    root.add(m);
    registerGrowth(m);
    if (!mushHitAdded) {
      const mh = new THREE.Mesh(track(new THREE.SphereGeometry(0.45, 8, 6)), track(new THREE.MeshBasicMaterial({ visible: false })));
      mh.position.copy(m.position).add(new THREE.Vector3(0, 0.12, 0));
      mh.userData.fieldNoteId = 'mushrooms';
      root.add(mh);
      hitProxies.push(mh);
      mushHitAdded = true;
    }
    placedMush++;
  }

  // --- 9. Miniature Antique Brass Garden Lantern ---
  const lanternX = 0.14;
  const lanternZ = 1.42;
  const lanternY = groundHeightAt(lanternX, lanternZ, seed);
  const lanternGroup = new THREE.Group();
  lanternGroup.name = 'GardenLantern';
  lanternGroup.position.set(lanternX, lanternY - 0.01, lanternZ);
  lanternGroup.rotation.y = -0.45;
  root.add(lanternGroup);

  const lBrassMat = track(new THREE.MeshStandardMaterial({ color: 0x8f703a, roughness: 0.34, metalness: 0.88 }));
  const lanternFilamentMat = track(new THREE.MeshStandardMaterial({ color: 0xffd28a, emissive: 0xffae42, emissiveIntensity: 0.15, roughness: 0.2 }));
  const lBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.135, 0.05, 6)), lBrassMat);
  lBase.position.y = 0.025;
  lBase.castShadow = true;
  lanternGroup.add(lBase);
  const lCore = new THREE.Mesh(track(new THREE.CylinderGeometry(0.068, 0.068, 0.18, 6)), lanternFilamentMat);
  lCore.position.y = 0.14;
  lanternGroup.add(lCore);
  const postGeo = track(new THREE.CylinderGeometry(0.009, 0.009, 0.2, 6));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const post = new THREE.Mesh(postGeo, lBrassMat);
    post.position.set(Math.cos(a) * 0.088, 0.14, Math.sin(a) * 0.088);
    lanternGroup.add(post);
  }
  const lRoof = new THREE.Mesh(track(new THREE.ConeGeometry(0.15, 0.12, 6)), lBrassMat);
  lRoof.position.y = 0.295;
  lRoof.castShadow = true;
  lanternGroup.add(lRoof);
  const lFinial = new THREE.Mesh(track(new THREE.SphereGeometry(0.026, 8, 8)), lBrassMat);
  lFinial.position.y = 0.36;
  lanternGroup.add(lFinial);

  const lanternLight = new THREE.PointLight(0xffb55a, 0.0, 5.5, 2.0);
  lanternLight.position.set(lanternX, lanternY + 0.19, lanternZ);
  root.add(lanternLight);

  const lanternHit = new THREE.Mesh(track(new THREE.SphereGeometry(0.32, 8, 6)), track(new THREE.MeshBasicMaterial({ visible: false })));
  lanternHit.position.set(lanternX, lanternY + 0.18, lanternZ);
  lanternHit.userData.fieldNoteId = 'lantern';
  root.add(lanternHit);
  hitProxies.push(lanternHit);

  // --- 10. Dynamic User-Placed Flora Container ---
  const placedGroup = new THREE.Group();
  placedGroup.name = 'UserPlacedItems';
  root.add(placedGroup);
  const placedMap = new Map<number, THREE.Object3D>();
  const customRockGeo = track(createSculptedRockGeometry(0.24, 913, 0.6));

  function updatePlacedItems(items: PlacedItem[]) {
    const activeIds = new Set(items.map((it) => it.id));
    for (const [id, obj] of placedMap.entries()) {
      if (!activeIds.has(id)) {
        placedGroup.remove(obj);
        placedMap.delete(id);
      }
    }
    for (const item of items) {
      if (placedMap.has(item.id)) continue;
      let obj: THREE.Object3D;
      if (item.kind === 'fern') obj = createFernRosette(item.x, item.z, item.scale * 0.85, false);
      else if (item.kind === 'flower') obj = createFlowerBloom(item.x, item.z, item.scale * 1.15);
      else if (item.kind === 'mushroom') obj = createMushroom(item.x, item.z, item.scale * 1.25);
      else {
        const rm = new THREE.Mesh(customRockGeo, rockMat);
        rm.position.set(item.x, groundHeightAt(item.x, item.z, seed) + 0.05, item.z);
        rm.scale.setScalar(item.scale);
        rm.rotation.y = item.rotationY;
        rm.castShadow = true;
        rm.receiveShadow = true;
        obj = rm;
      }
      placedGroup.add(obj);
      placedMap.set(item.id, obj);
    }
  }

  function applySeason(season: SeasonMode) {
    const sm = SEASON_META[season];
    const targetF = new THREE.Color(sm.foliageTint);
    const targetM = new THREE.Color(sm.mossTint);

    for (let i = 0; i < leafBaseColors.length; i++) {
      tmpColor.copy(leafBaseColors[i]).lerp(targetF, sm.foliageBlend);
      leafInst.setColorAt(i, tmpColor);
    }
    if (leafInst.instanceColor) leafInst.instanceColor.needsUpdate = true;

    for (let i = 0; i < moundBaseColors.length; i++) {
      tmpColor.copy(moundBaseColors[i]).lerp(targetM, sm.mossBlend);
      moundInst.setColorAt(i, tmpColor);
    }
    if (moundInst.instanceColor) moundInst.instanceColor.needsUpdate = true;

    for (let i = 0; i < tuftBaseColors.length; i++) {
      tmpColor.copy(tuftBaseColors[i]).lerp(targetM, sm.mossBlend);
      tuftInst.setColorAt(i, tmpColor);
    }
    if (tuftInst.instanceColor) tuftInst.instanceColor.needsUpdate = true;

    for (const fm of fernMaterials) {
      fm.mat.color.copy(fm.base).lerp(targetF, sm.foliageBlend * 0.6);
    }
    vineLeafMat.color.setHex(biome.foliageBase[2]).lerp(targetF, sm.foliageBlend * 0.72);
    petalMat.color.setHex(biome.flowerColor).lerp(new THREE.Color(sm.flowerTint), sm.foliageBlend > 0 ? 0.65 : 0.0);
  }

  function applyGrowth(growth: number) {
    for (const gt of growthTargets) {
      gt.obj.scale.set(
        gt.baseScale.x * growth,
        gt.baseScale.y * growth,
        gt.baseScale.z * growth
      );
    }
  }

  function applyOverrides(opts: {
    foliageTint?: number;
    flowerTint?: number;
    mushroomCap?: number;
    mushroomGlow?: number;
    rockTint?: number;
    waterfallColor?: number;
  }) {
    if (opts.foliageTint !== undefined) {
      const fCol = new THREE.Color(opts.foliageTint);
      for (let i = 0; i < leafBaseColors.length; i++) {
        tmpColor.copy(leafBaseColors[i]).lerp(fCol, 0.72);
        leafInst.setColorAt(i, tmpColor);
      }
      if (leafInst.instanceColor) leafInst.instanceColor.needsUpdate = true;
      for (const fm of fernMaterials) {
        fm.mat.color.copy(fm.base).lerp(fCol, 0.72);
      }
      vineLeafMat.color.copy(fCol);
    }
    if (opts.flowerTint !== undefined) {
      petalMat.color.setHex(opts.flowerTint);
    }
    if (opts.mushroomCap !== undefined) {
      mushCapMat.color.setHex(opts.mushroomCap);
    }
    if (opts.mushroomGlow !== undefined) {
      mushroomGlowMat.color.setHex(opts.mushroomGlow);
      mushroomGlowMat.emissive.setHex(opts.mushroomGlow);
    }
    if (opts.rockTint !== undefined) {
      rockMat.color.setHex(opts.rockTint);
    }
    if (opts.waterfallColor !== undefined) {
      waterfallMat.uniforms.uWaterColor.value.setHex(opts.waterfallColor);
    }
  }

  return {
    root,
    lanternLight,
    lanternFilamentMat,
    mushroomGlowMat,
    waterfallMat,
    foliageGroups,
    growthTargets,
    snowCapMeshes,
    hitProxies,
    pondBedMesh,
    applySeason,
    applyGrowth,
    applyOverrides,
    updatePlacedItems,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
