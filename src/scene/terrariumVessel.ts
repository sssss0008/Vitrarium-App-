import * as THREE from 'three';
import { fbm2D, smoothstep, createSeededRandom } from './random';
import type { TerrariumTexturePack } from './textures';
import type { VesselStyle } from '../types/terrarium';

export const VESSEL_METRICS = {
  TABLE_Y: -1.62,
  GLASS_BASE_Y: -0.82,
  GLASS_RADIUS: 2.74,
  SOIL_RADIUS: 2.66,
  DOME_TOP_Y: 4.46,
  WATER_LEVEL_Y: -0.04,
  POND_CENTER_X: 0.92,
  POND_CENTER_Z: 0.88,
  POND_RADIUS_X: 1.05,
  POND_RADIUS_Z: 0.82,
};

/**
 * Deterministic terrain elevation helper shared across soil geometry,
 * rocks, trees, ferns, moss mounds, mushrooms, flowers, waterfall, and lantern
 * so every prop rests flush on the sculpted hillside.
 */
export function groundHeightAt(x: number, z: number, seed: number): number {
  const r = Math.hypot(x, z);
  const rn = Math.min(1, r / VESSEL_METRICS.SOIL_RADIUS);

  // Amphitheater rise toward back-left & back-right cliff terrace
  const hillBias = Math.max(0, (-x * 0.34 - z * 0.62) * 0.44 + 0.25);
  const hill = Math.pow(hillBias, 1.25) * 0.92 * (1 - smoothstep(0.76, 1.0, rn) * 0.5);

  // Organic micro-undulation
  const noise = fbm2D(x * 0.72 + 12, z * 0.72 - 7, 3, seed % 997) - 0.5;
  const micro = noise * 0.26 * (1 - rn * 0.35);

  // Recessed pond basin at front-right
  const px = (x - VESSEL_METRICS.POND_CENTER_X) / VESSEL_METRICS.POND_RADIUS_X;
  const pz = (z - VESSEL_METRICS.POND_CENTER_Z) / VESSEL_METRICS.POND_RADIUS_Z;
  const pondDist = Math.hypot(px, pz);
  const basin = (1 - smoothstep(0.32, 1.12, pondDist)) * -0.44;

  const base = -0.14 + (1 - rn * rn) * 0.22;
  let y = base + hill + micro + basin;

  if (rn > 0.92) {
    const rimT = smoothstep(0.92, 1.0, rn);
    y = THREE.MathUtils.lerp(y, Math.max(-0.22, Math.min(0.45, y)), rimT);
  }

  return y;
}

export interface TerrariumVesselHandles {
  root: THREE.Group;
  domeGroup: THREE.Group;
  tableMesh: THREE.Mesh;
  soilMesh: THREE.Mesh;
  soilMaterial: THREE.MeshStandardMaterial;
  condensationMat: THREE.MeshStandardMaterial;
  frostMat: THREE.MeshStandardMaterial;
  glassRimMat: THREE.MeshPhysicalMaterial;
  brassMat: THREE.MeshPhysicalMaterial;
  walnutMat: THREE.MeshStandardMaterial;
  tableMat: THREE.MeshStandardMaterial;
  strataHitMesh: THREE.Mesh;
  rebuildTerrain: (seed: number, soilTint: number) => void;
  setVesselStyle: (style: VesselStyle) => void;
  dispose: () => void;
}

export function buildTerrariumVessel(
  textures: TerrariumTexturePack,
  isSoftwareGl: boolean,
  initialSeed: number,
  initialSoilTint: number,
  initialStyle: VesselStyle = 'cloche'
): TerrariumVesselHandles {
  const root = new THREE.Group();
  root.name = 'TerrariumVessel';
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // --- 1. Slate exhibition surface fading into horizon fog ---
  const tableGeo = track(new THREE.CircleGeometry(48, 72));
  tableGeo.rotateX(-Math.PI / 2);
  const tableMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xaab4bc,
      map: textures.slateTableMap,
      roughnessMap: textures.slateTableRoughness,
      roughness: 0.78,
      metalness: 0.08,
    })
  );
  const tableMesh = new THREE.Mesh(tableGeo, tableMat);
  tableMesh.position.y = VESSEL_METRICS.TABLE_Y;
  tableMesh.receiveShadow = true;
  root.add(tableMesh);

  // Soft radial contact shadow beneath pedestal
  const contactGeo = track(new THREE.PlaneGeometry(8.8, 8.8));
  contactGeo.rotateX(-Math.PI / 2);
  const contactMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    })
  );
  const contactMesh = new THREE.Mesh(contactGeo, contactMat);
  contactMesh.position.y = VESSEL_METRICS.TABLE_Y + 0.008;
  contactMesh.renderOrder = 0;
  root.add(contactMesh);

  // Shared materials
  const walnutMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdec4aa,
      map: textures.woodMap,
      roughnessMap: textures.woodRoughness,
      roughness: 0.6,
      metalness: 0.0,
    })
  );
  const brassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xc9a35d,
      roughnessMap: textures.brassRoughness,
      roughness: 0.28,
      metalness: 0.92,
      anisotropy: isSoftwareGl ? 0 : 0.65,
      clearcoat: 0.2,
      clearcoatRoughness: 0.35,
    })
  );
  const darkBrassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x6f5732,
      roughness: 0.48,
      metalness: 0.88,
    })
  );
  const corkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x9b7a54,
      map: textures.soilMap,
      bumpMap: textures.soilBump,
      bumpScale: 0.03,
      roughness: 0.92,
    })
  );

  // Optical glass materials shared across vessel shapes
  const glassRimMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xe6f2f5,
      roughness: 0.05,
      metalness: 0.08,
      ior: 1.5,
      reflectivity: 0.92,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.FrontSide,
      envMapIntensity: 1.55,
    })
  );

  const fresnelMat = track(
    new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xdcf0f7) },
        uOpacity: { value: 0.44 },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mvPos.xyz;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          vec3 viewDir = normalize(vViewPos);
          float ndv = abs(dot(viewDir, vNormal));
          float fresnel = pow(1.0 - ndv, 2.8);
          float specBand = smoothstep(0.91, 0.99, dot(reflect(-normalize(vec3(0.45, 0.85, 0.55)), vNormal), viewDir));
          float alpha = fresnel * uOpacity + specBand * 0.24;
          gl_FragColor = vec4(uColor + vec3(specBand * 0.42), alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    })
  );

  const condensationMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xeaf4f7,
      alphaMap: textures.condensationAlpha,
      bumpMap: textures.condensationBump,
      bumpScale: 0.03,
      roughness: 0.36,
      metalness: 0.04,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.FrontSide,
    })
  );

  const frostMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xeef6ff,
      alphaMap: textures.condensationAlpha,
      roughness: 0.82,
      metalness: 0.0,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.FrontSide,
    })
  );

  const lipMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xd0e4e8,
      roughness: 0.14,
      metalness: 0.1,
      transparent: true,
      opacity: 0.45,
      clearcoat: 1.0,
    })
  );

  const finialMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xe6f3f6,
      roughness: 0.06,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      transparent: true,
      opacity: 0.65,
      envMapIntensity: 1.8,
    })
  );

  // --- 2. Base Pedestal Plinth (Turned Walnut + Brass Bezel) ---
  const plinthPoints = [
    new THREE.Vector2(0.01, -1.48),
    new THREE.Vector2(3.16, -1.48),
    new THREE.Vector2(3.32, -1.41),
    new THREE.Vector2(3.34, -1.32),
    new THREE.Vector2(3.22, -1.24),
    new THREE.Vector2(3.04, -1.16),
    new THREE.Vector2(2.98, -1.07),
    new THREE.Vector2(3.08, -1.0),
    new THREE.Vector2(2.94, -0.95),
    new THREE.Vector2(0.01, -0.95),
  ];
  const plinthGeo = track(new THREE.LatheGeometry(plinthPoints, 64));
  const plinthMesh = new THREE.Mesh(plinthGeo, walnutMat);
  plinthMesh.castShadow = true;
  plinthMesh.receiveShadow = true;
  root.add(plinthMesh);

  // 8 instanced knurled brass bun feet resting flush on TABLE_Y
  const footGeo = track(new THREE.CylinderGeometry(0.22, 0.26, 0.16, 18));
  const footInst = new THREE.InstancedMesh(footGeo, darkBrassMat, 8);
  const footDummy = new THREE.Object3D();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    footDummy.position.set(Math.cos(a) * 2.86, VESSEL_METRICS.TABLE_Y + 0.08, Math.sin(a) * 2.86);
    footDummy.rotation.set(0, a, 0);
    footDummy.updateMatrix();
    footInst.setMatrixAt(i, footDummy.matrix);
  }
  footInst.instanceMatrix.needsUpdate = true;
  footInst.castShadow = true;
  footInst.receiveShadow = true;
  footInst.computeBoundingSphere();
  root.add(footInst);

  // Brass cradle bezel ring holding the glass base
  const bezelPoints = [
    new THREE.Vector2(2.62, -0.98),
    new THREE.Vector2(2.96, -0.98),
    new THREE.Vector2(3.02, -0.9),
    new THREE.Vector2(2.91, -0.78),
    new THREE.Vector2(2.85, -0.68),
    new THREE.Vector2(2.77, -0.68),
    new THREE.Vector2(2.76, -0.82),
    new THREE.Vector2(2.64, -0.82),
    new THREE.Vector2(2.62, -0.98),
  ];
  const bezelGeo = track(new THREE.LatheGeometry(bezelPoints, 72));
  const bezelMesh = new THREE.Mesh(bezelGeo, brassMat);
  bezelMesh.castShadow = true;
  bezelMesh.receiveShadow = true;
  root.add(bezelMesh);

  // Front brass nameplate plaque
  const plaqueGroup = new THREE.Group();
  const plaqueMesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.84, 0.2, 0.04)), brassMat);
  plaqueGroup.add(plaqueMesh);
  const rivetGeo = track(new THREE.SphereGeometry(0.022, 8, 8));
  for (const sx of [-0.35, 0.35]) {
    const rivet = new THREE.Mesh(rivetGeo, darkBrassMat);
    rivet.position.set(sx, 0, 0.024);
    plaqueGroup.add(rivet);
  }
  plaqueGroup.position.set(0, -1.32, 3.31);
  plaqueGroup.rotation.x = -0.09;
  root.add(plaqueGroup);

  // 16 subtle brass rivets around bezel collar
  const colRivetGeo = track(new THREE.SphereGeometry(0.032, 8, 8));
  const colRivetInst = new THREE.InstancedMesh(colRivetGeo, brassMat, 16);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    footDummy.position.set(Math.cos(a) * 2.97, -0.87, Math.sin(a) * 2.97);
    footDummy.rotation.set(0, 0, 0);
    footDummy.scale.setScalar(1);
    footDummy.updateMatrix();
    colRivetInst.setMatrixAt(i, footDummy.matrix);
  }
  colRivetInst.instanceMatrix.needsUpdate = true;
  colRivetInst.computeBoundingSphere();
  root.add(colRivetInst);

  // Inner tray floor disc under drainage pebbles
  const trayFloor = new THREE.Mesh(
    track(new THREE.CylinderGeometry(2.68, 2.68, 0.14, 48)),
    track(new THREE.MeshStandardMaterial({ color: 0x222526, roughness: 0.9 }))
  );
  trayFloor.position.y = -0.89;
  root.add(trayFloor);

  // --- 3. Stratified Soil Cross-Section (clickable for field note!) ---
  const pebbleBand = new THREE.Mesh(
    track(new THREE.CylinderGeometry(2.64, 2.64, 0.34, 48, 1, true)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x7c766c,
        map: textures.rockMap,
        bumpMap: textures.rockBump,
        bumpScale: 0.04,
        roughness: 0.88,
        side: THREE.DoubleSide,
      })
    )
  );
  pebbleBand.position.y = -0.65;
  root.add(pebbleBand);

  const pebbleGeo = track(new THREE.IcosahedronGeometry(0.11, 1));
  const pebbleInst = new THREE.InstancedMesh(
    pebbleGeo,
    track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.04 })),
    135
  );
  const pRand = createSeededRandom(901);
  const pColor = new THREE.Color();
  const pebblePalette = [0x7c766d, 0x999084, 0x5c6064, 0xa89885, 0x6b6156, 0x868c88];
  for (let i = 0; i < 135; i++) {
    const row = i % 3;
    const angle = (i / 135) * Math.PI * 2 * 3.0 + pRand() * 0.22;
    const rad = 2.52 + (pRand() - 0.5) * 0.07;
    const py = -0.75 + row * 0.105 + (pRand() - 0.5) * 0.03;
    footDummy.position.set(Math.cos(angle) * rad, py, Math.sin(angle) * rad);
    footDummy.rotation.set(pRand() * Math.PI, pRand() * Math.PI, pRand() * Math.PI);
    footDummy.scale.set(0.95 + pRand() * 0.55, 0.55 + pRand() * 0.35, 0.85 + pRand() * 0.45);
    footDummy.updateMatrix();
    pebbleInst.setMatrixAt(i, footDummy.matrix);
    pColor.setHex(pebblePalette[Math.floor(pRand() * pebblePalette.length)]);
    pebbleInst.setColorAt(i, pColor);
  }
  pebbleInst.instanceMatrix.needsUpdate = true;
  if (pebbleInst.instanceColor) pebbleInst.instanceColor.needsUpdate = true;
  pebbleInst.computeBoundingSphere();
  root.add(pebbleInst);

  const charMesh = new THREE.Mesh(
    track(new THREE.CylinderGeometry(2.65, 2.65, 0.13, 60, 1, true)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.charcoalMap,
        roughness: 0.96,
        metalness: 0.02,
        side: THREE.DoubleSide,
      })
    )
  );
  charMesh.position.y = -0.43;
  root.add(charMesh);

  const sphMesh = new THREE.Mesh(
    track(new THREE.CylinderGeometry(2.655, 2.655, 0.15, 60, 1, true)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.sphagnumMap,
        roughness: 0.95,
        side: THREE.DoubleSide,
      })
    )
  );
  sphMesh.position.y = -0.295;
  root.add(sphMesh);

  // Invisible hit cylinder for clicking strata cross-section field note
  const strataHitMesh = new THREE.Mesh(
    track(new THREE.CylinderGeometry(2.71, 2.71, 0.62, 24, 1, true)),
    track(new THREE.MeshBasicMaterial({ visible: false }))
  );
  strataHitMesh.position.y = -0.5;
  strataHitMesh.userData.fieldNoteId = 'strata';
  root.add(strataHitMesh);

  const soilSkirtGeo = track(new THREE.CylinderGeometry(2.66, 2.66, 1.15, 72, 1, true));
  const soilMaterial = track(
    new THREE.MeshStandardMaterial({
      color: initialSoilTint,
      map: textures.soilMap,
      bumpMap: textures.soilBump,
      bumpScale: 0.045,
      roughness: 0.93,
      metalness: 0.0,
      side: THREE.DoubleSide,
    })
  );
  const soilSkirt = new THREE.Mesh(soilSkirtGeo, soilMaterial);
  root.add(soilSkirt);

  const radialSegs = 40;
  const angularSegs = 72;
  const soilGeo = track(new THREE.BufferGeometry());
  const soilMesh = new THREE.Mesh(soilGeo, soilMaterial);
  soilMesh.receiveShadow = true;
  root.add(soilMesh);

  function rebuildTerrain(seed: number, soilTint: number) {
    soilMaterial.color.setHex(soilTint);
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let rIdx = 0; rIdx <= radialSegs; rIdx++) {
      const rt = rIdx / radialSegs;
      const rad = rt * VESSEL_METRICS.SOIL_RADIUS;
      for (let aIdx = 0; aIdx <= angularSegs; aIdx++) {
        const at = aIdx / angularSegs;
        const theta = at * Math.PI * 2;
        const x = Math.cos(theta) * rad;
        const z = Math.sin(theta) * rad;
        const y = groundHeightAt(x, z, seed);
        positions.push(x, y, z);
        uvs.push(x * 0.25 + 0.5, z * 0.25 + 0.5);
      }
    }
    const stride = angularSegs + 1;
    for (let rIdx = 0; rIdx < radialSegs; rIdx++) {
      for (let aIdx = 0; aIdx < angularSegs; aIdx++) {
        const a = rIdx * stride + aIdx;
        const b = a + 1;
        const c = (rIdx + 1) * stride + aIdx;
        const d = c + 1;
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }
    soilGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    soilGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    soilGeo.setIndex(indices);
    soilGeo.computeVertexNormals();
    soilGeo.computeBoundingSphere();

    const skPos = soilSkirtGeo.attributes.position;
    for (let i = 0; i < skPos.count; i++) {
      const vx = skPos.getX(i);
      const vy = skPos.getY(i);
      const vz = skPos.getZ(i);
      if (vy > 0) {
        skPos.setY(i, groundHeightAt(vx * 0.99, vz * 0.99, seed));
      } else {
        skPos.setY(i, -0.23);
      }
    }
    skPos.needsUpdate = true;
    soilSkirtGeo.computeVertexNormals();
    soilSkirtGeo.computeBoundingSphere();
  }

  rebuildTerrain(initialSeed, initialSoilTint);

  // --- 4. Three Selectable Liftable Glass Vessel Styles ---
  const domeGroup = new THREE.Group();
  domeGroup.name = 'GlassVesselDome';
  root.add(domeGroup);

  // Helper to wrap any glass geometry with optical shell + Fresnel + condensation + frost
  const buildGlassLayers = (geo: THREE.BufferGeometry, target: THREE.Group) => {
    const baseGlass = new THREE.Mesh(geo, glassRimMat);
    baseGlass.renderOrder = 22;
    target.add(baseGlass);

    const fresnel = new THREE.Mesh(geo, fresnelMat);
    fresnel.scale.setScalar(1.002);
    fresnel.renderOrder = 23;
    target.add(fresnel);

    const cond = new THREE.Mesh(geo, condensationMat);
    cond.scale.setScalar(0.993);
    cond.renderOrder = 20;
    target.add(cond);

    const frost = new THREE.Mesh(geo, frostMat);
    frost.scale.setScalar(1.005);
    frost.renderOrder = 21;
    target.add(frost);
  };

  // Style A: Classic Bell Cloche
  const clocheGroup = new THREE.Group();
  const clochePoints: THREE.Vector2[] = [
    new THREE.Vector2(2.74, VESSEL_METRICS.GLASS_BASE_Y),
    new THREE.Vector2(2.76, -0.78),
    new THREE.Vector2(2.74, -0.68),
    new THREE.Vector2(2.74, 1.98),
  ];
  for (let i = 1; i <= 22; i++) {
    const phi = (i / 22) * Math.PI * 0.5;
    clochePoints.push(new THREE.Vector2(Math.max(0.18, Math.cos(phi) * 2.74), 1.98 + Math.sin(phi) * 2.48));
  }
  clochePoints.push(new THREE.Vector2(0.01, 4.46));
  const clocheGeo = track(new THREE.LatheGeometry(clochePoints, 72));
  buildGlassLayers(clocheGeo, clocheGroup);

  const lipMesh = new THREE.Mesh(track(new THREE.TorusGeometry(2.74, 0.036, 12, 72)), lipMat);
  lipMesh.rotation.x = Math.PI / 2;
  lipMesh.position.y = VESSEL_METRICS.GLASS_BASE_Y + 0.06;
  lipMesh.renderOrder = 24;
  clocheGroup.add(lipMesh);

  const collarMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(0.22, 0.28, 0.14, 24)), brassMat);
  collarMesh.position.y = 4.49;
  collarMesh.castShadow = true;
  clocheGroup.add(collarMesh);

  const finialPoints = [
    new THREE.Vector2(0.01, 4.54),
    new THREE.Vector2(0.18, 4.54),
    new THREE.Vector2(0.13, 4.66),
    new THREE.Vector2(0.27, 4.82),
    new THREE.Vector2(0.28, 4.94),
    new THREE.Vector2(0.18, 5.04),
    new THREE.Vector2(0.01, 5.08),
  ];
  const finialMesh = new THREE.Mesh(track(new THREE.LatheGeometry(finialPoints, 32)), finialMat);
  finialMesh.renderOrder = 25;
  clocheGroup.add(finialMesh);
  domeGroup.add(clocheGroup);

  // Style B: Curved Teardrop Apothecary Jar with Cork & Brass Stopper
  const apothGroup = new THREE.Group();
  const apothPoints: THREE.Vector2[] = [
    new THREE.Vector2(2.74, VESSEL_METRICS.GLASS_BASE_Y),
    new THREE.Vector2(2.88, -0.35),
    new THREE.Vector2(3.04, 0.65),
    new THREE.Vector2(2.96, 1.85),
    new THREE.Vector2(2.62, 2.75),
    new THREE.Vector2(1.96, 3.45),
    new THREE.Vector2(1.12, 3.92),
    new THREE.Vector2(0.76, 4.18),
    new THREE.Vector2(0.76, 4.52),
    new THREE.Vector2(0.92, 4.62),
    new THREE.Vector2(0.78, 4.66),
  ];
  const apothGeo = track(new THREE.LatheGeometry(apothPoints, 72));
  buildGlassLayers(apothGeo, apothGroup);

  // Turned tapered cork stopper + brass lid disc
  const corkMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(0.78, 0.68, 0.56, 32)), corkMat);
  corkMesh.position.y = 4.62;
  corkMesh.castShadow = true;
  apothGroup.add(corkMesh);

  const lidBrass = new THREE.Mesh(track(new THREE.CylinderGeometry(0.84, 0.84, 0.08, 32)), brassMat);
  lidBrass.position.y = 4.92;
  lidBrass.castShadow = true;
  apothGroup.add(lidBrass);

  const lidRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.18, 0.032, 10, 24)), brassMat);
  lidRing.position.y = 5.1;
  apothGroup.add(lidRing);
  domeGroup.add(apothGroup);

  // Style C: Octagonal Victorian Wardian Glass Conservatory with Brass Mullions
  const wardGroup = new THREE.Group();
  const wardSides = 8;
  const wardR = 2.86;
  const wardWallH = 2.82;
  const wardRoofH = 2.02;

  const wardWallGeo = track(new THREE.CylinderGeometry(wardR, wardR, wardWallH, wardSides, 1, true));
  wardWallGeo.translate(0, VESSEL_METRICS.GLASS_BASE_Y + wardWallH * 0.5, 0);
  buildGlassLayers(wardWallGeo, wardGroup);

  const wardRoofGeo = track(new THREE.ConeGeometry(wardR, wardRoofH, wardSides, 1, true));
  wardRoofGeo.translate(0, VESSEL_METRICS.GLASS_BASE_Y + wardWallH + wardRoofH * 0.5, 0);
  buildGlassLayers(wardRoofGeo, wardGroup);

  // Brass corner vertical mullions + roof rafters + cornice ring
  const eaveY = VESSEL_METRICS.GLASS_BASE_Y + wardWallH;
  const apexY = eaveY + wardRoofH;
  const mullionGeo = track(new THREE.CylinderGeometry(0.032, 0.032, wardWallH + 0.06, 8));
  const rafterLen = Math.hypot(wardR, wardRoofH);
  const rafterGeo = track(new THREE.CylinderGeometry(0.028, 0.032, rafterLen, 8));

  for (let i = 0; i < wardSides; i++) {
    const a = (i / wardSides) * Math.PI * 2 + Math.PI / wardSides;
    const vx = Math.cos(a) * (wardR + 0.01);
    const vz = Math.sin(a) * (wardR + 0.01);

    const post = new THREE.Mesh(mullionGeo, brassMat);
    post.position.set(vx, VESSEL_METRICS.GLASS_BASE_Y + wardWallH * 0.5, vz);
    post.castShadow = true;
    wardGroup.add(post);

    // Roof rafter angled cleanly from eave corner to apex
    const rafter = new THREE.Mesh(rafterGeo, brassMat);
    rafter.position.set(vx * 0.5, (eaveY + apexY) * 0.5, vz * 0.5);
    const dir = new THREE.Vector3(-vx, wardRoofH, -vz).normalize();
    rafter.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    wardGroup.add(rafter);
  }

  // Horizontal cornice octagonal ring
  const corniceGeo = track(new THREE.TorusGeometry(wardR + 0.01, 0.042, 8, wardSides));
  corniceGeo.rotateX(Math.PI / 2);
  corniceGeo.rotateY(Math.PI / wardSides);
  const corniceMesh = new THREE.Mesh(corniceGeo, brassMat);
  corniceMesh.position.y = eaveY;
  wardGroup.add(corniceMesh);

  // Lower base octagonal brass band
  const baseBand = new THREE.Mesh(corniceGeo, brassMat);
  baseBand.position.y = VESSEL_METRICS.GLASS_BASE_Y + 0.06;
  wardGroup.add(baseBand);

  // Apex brass spire finial
  const spire = new THREE.Mesh(track(new THREE.SphereGeometry(0.14, 14, 14)), brassMat);
  spire.position.y = apexY + 0.06;
  wardGroup.add(spire);
  const spireTip = new THREE.Mesh(track(new THREE.ConeGeometry(0.055, 0.36, 12)), brassMat);
  spireTip.position.y = apexY + 0.32;
  wardGroup.add(spireTip);
  domeGroup.add(wardGroup);

  function setVesselStyle(style: VesselStyle) {
    clocheGroup.visible = style === 'cloche';
    apothGroup.visible = style === 'apothecary';
    wardGroup.visible = style === 'wardian';
  }
  setVesselStyle(initialStyle);

  return {
    root,
    domeGroup,
    tableMesh,
    soilMesh,
    soilMaterial,
    condensationMat,
    frostMat,
    glassRimMat,
    brassMat,
    walnutMat,
    tableMat,
    strataHitMesh,
    rebuildTerrain,
    setVesselStyle,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
