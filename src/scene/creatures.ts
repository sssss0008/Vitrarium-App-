import * as THREE from 'three';
import { VESSEL_METRICS } from './terrariumVessel';
import { createSeededRandom } from './random';
import type { BiomeConfig } from '../types/terrarium';

const _bfTarget = new THREE.Vector3();

export interface CreaturesHandles {
  root: THREE.Group;
  update: (elapsed: number, dt: number, nightFactor: number, weatherWind: number, isRainOrSnow: boolean) => void;
  setBiomeColors: (colors: [number, number]) => void;
  setKoiPalette: (palette: Array<{ body: number; accent: number }>) => void;
  dispose: () => void;
}

interface ButterflyRig {
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  phase: number;
  speed: number;
  radiusX: number;
  radiusZ: number;
  baseY: number;
  centerX: number;
  centerZ: number;
  flapSpeed: number;
}

interface KoiRig {
  group: THREE.Group;
  tail: THREE.Mesh;
  phase: number;
  speed: number;
  rx: number;
  rz: number;
  depthOffset: number;
  dir: number;
}

export function buildCreatures(biome: BiomeConfig, seed: number): CreaturesHandles {
  const rand = createSeededRandom(seed * 41 + 997);
  const root = new THREE.Group();
  root.name = 'TerrariumCreatures';
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // --- 1. Sculpted Fluttering Butterflies / Moon Moths ---
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.bezierCurveTo(0.03, 0.08, 0.14, 0.1, 0.13, 0.02);
  wingShape.bezierCurveTo(0.12, -0.02, 0.07, -0.02, 0.05, -0.04);
  wingShape.bezierCurveTo(0.09, -0.08, 0.05, -0.14, 0.01, -0.09);
  wingShape.lineTo(0, 0);
  const wingGeo = track(new THREE.ShapeGeometry(wingShape, 8));
  wingGeo.rotateX(-Math.PI / 2);

  const bodyGeo = track(new THREE.CapsuleGeometry(0.009, 0.065, 4, 6));
  bodyGeo.rotateX(Math.PI / 2);
  const bodyMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x26211c,
      roughness: 0.85,
    })
  );

  const wingMatPrimary = track(
    new THREE.MeshStandardMaterial({
      color: biome.butterflyColors[0],
      emissive: biome.butterflyColors[0],
      emissiveIntensity: 0.12,
      roughness: 0.48,
      metalness: 0.05,
      side: THREE.DoubleSide,
    })
  );
  const wingMatSecondary = track(
    new THREE.MeshStandardMaterial({
      color: biome.butterflyColors[1],
      emissive: biome.butterflyColors[1],
      emissiveIntensity: 0.1,
      roughness: 0.5,
      metalness: 0.05,
      side: THREE.DoubleSide,
    })
  );

  const butterflies: ButterflyRig[] = [];
  for (let i = 0; i < 4; i++) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    group.add(body);

    const wm = i % 2 === 0 ? wingMatPrimary : wingMatSecondary;
    const leftWing = new THREE.Mesh(wingGeo, wm);
    leftWing.scale.x = -1;
    group.add(leftWing);

    const rightWing = new THREE.Mesh(wingGeo, wm);
    group.add(rightWing);

    const scale = 0.82 + rand() * 0.42;
    group.scale.setScalar(scale);
    root.add(group);

    butterflies.push({
      group,
      leftWing,
      rightWing,
      phase: rand() * Math.PI * 2,
      speed: 0.34 + rand() * 0.24,
      radiusX: 0.72 + rand() * 0.95,
      radiusZ: 0.65 + rand() * 0.85,
      baseY: 0.95 + rand() * 1.45,
      centerX: (rand() - 0.5) * 0.65,
      centerZ: (rand() - 0.5) * 0.55,
      flapSpeed: 10 + rand() * 4.5,
    });
  }

  // --- 2. Graceful Swimming Koi in the Pond ---
  const koiBodyPoints = [
    new THREE.Vector2(0.002, -0.09),
    new THREE.Vector2(0.018, -0.055),
    new THREE.Vector2(0.026, -0.01),
    new THREE.Vector2(0.024, 0.032),
    new THREE.Vector2(0.014, 0.068),
    new THREE.Vector2(0.002, 0.088),
  ];
  const koiBodyGeo = track(new THREE.LatheGeometry(koiBodyPoints, 12));
  koiBodyGeo.rotateX(Math.PI / 2);

  const tailShape = new THREE.Shape();
  tailShape.moveTo(0, 0);
  tailShape.lineTo(0.032, 0.052);
  tailShape.lineTo(0.008, 0.034);
  tailShape.lineTo(0, 0.058);
  tailShape.lineTo(-0.008, 0.034);
  tailShape.lineTo(-0.032, 0.052);
  tailShape.closePath();
  const tailGeo = track(new THREE.ShapeGeometry(tailShape));
  tailGeo.rotateX(Math.PI / 2);
  tailGeo.rotateZ(Math.PI);

  const finGeo = track(new THREE.PlaneGeometry(0.045, 0.026));
  finGeo.rotateX(-Math.PI / 2);

  const koiPalettes = [
    { body: 0xe36634, accent: 0xfaf6f0 },
    { body: 0xf4f0e8, accent: 0xd94c26 },
    { body: 0xeab03f, accent: 0xfcf7eb },
  ];

  const koiList: KoiRig[] = [];
  const koiMats: Array<{ body: THREE.MeshStandardMaterial; fin: THREE.MeshStandardMaterial }> = [];
  for (let i = 0; i < 3; i++) {
    const pal = koiPalettes[i % koiPalettes.length];
    const bodyMatK = track(
      new THREE.MeshStandardMaterial({
        color: pal.body,
        roughness: 0.35,
        metalness: 0.08,
      })
    );
    const finMatK = track(
      new THREE.MeshStandardMaterial({
        color: pal.accent,
        roughness: 0.45,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
      })
    );
    koiMats.push({ body: bodyMatK, fin: finMatK });

    const group = new THREE.Group();
    const body = new THREE.Mesh(koiBodyGeo, bodyMatK);
    body.scale.set(0.85, 0.72, 1.0);
    group.add(body);

    // Accent dorsal patch
    const patch = new THREE.Mesh(track(new THREE.SphereGeometry(0.019, 8, 6)), finMatK);
    patch.scale.set(0.95, 0.48, 1.45);
    patch.position.set(0, 0.014, 0.012);
    group.add(patch);

    // Oscillating tail fin pivoted at rear
    const tail = new THREE.Mesh(tailGeo, finMatK);
    tail.position.set(0, 0, -0.082);
    group.add(tail);

    // Paired pectoral fins
    for (const side of [-1, 1]) {
      const pf = new THREE.Mesh(finGeo, finMatK);
      pf.position.set(side * 0.025, -0.004, 0.022);
      pf.rotation.y = side * -0.45;
      group.add(pf);
    }

    const scale = 0.88 + i * 0.14;
    group.scale.setScalar(scale);
    root.add(group);

    koiList.push({
      group,
      tail,
      phase: (i / 3) * Math.PI * 2,
      speed: 0.34 + i * 0.09,
      rx: 0.34 + i * 0.14,
      rz: 0.25 + i * 0.11,
      depthOffset: 0.068 + (i % 2) * 0.026,
      dir: i === 1 ? -1 : 1,
    });
  }

  function update(elapsed: number, dt: number, nightFactor: number, weatherWind: number, isRainOrSnow: boolean) {
    // Update butterflies (softly settle down at night or heavy storm, active by day!)
    const activity = isRainOrSnow ? 0.25 : 1.0;
    const hideFactor = nightFactor > 0.72 && !biome.butterflyColors[0] ? 0 : 1;
    const bfGlow = 0.12 + nightFactor * 0.68;
    wingMatPrimary.emissiveIntensity = bfGlow;
    wingMatSecondary.emissiveIntensity = bfGlow * 0.85;

    for (const bf of butterflies) {
      const t = elapsed * bf.speed * activity + bf.phase;
      const x = bf.centerX + Math.sin(t) * bf.radiusX;
      const z = bf.centerZ + Math.sin(t * 2.0 + bf.phase) * bf.radiusZ * 0.55;
      const restY = nightFactor > 0.75 || isRainOrSnow ? bf.baseY * 0.58 : bf.baseY;
      const y = restY + Math.sin(t * 2.7 + bf.phase) * 0.24;

      const nextT = t + 0.06;
      const nx = bf.centerX + Math.sin(nextT) * bf.radiusX;
      const nz = bf.centerZ + Math.sin(nextT * 2.0 + bf.phase) * bf.radiusZ * 0.55;

      _bfTarget.set(x, y, z);
      bf.group.position.lerp(_bfTarget, Math.min(1, dt * 4));
      bf.group.rotation.y = Math.atan2(nx - x, nz - z);
      bf.group.rotation.z = Math.sin(t * 1.4) * (0.14 + weatherWind * 0.18);

      const flapRate = nightFactor > 0.78 || isRainOrSnow ? 2.4 : bf.flapSpeed;
      const flap = Math.sin(elapsed * flapRate + bf.phase) * 0.92;
      bf.leftWing.rotation.z = flap * hideFactor;
      bf.rightWing.rotation.z = -flap * hideFactor;
    }

    // Update swimming koi gracefully inside the recessed pond ellipse
    for (const k of koiList) {
      const t = elapsed * k.speed * k.dir + k.phase;
      const x = VESSEL_METRICS.POND_CENTER_X + Math.cos(t) * k.rx;
      const z = VESSEL_METRICS.POND_CENTER_Z + Math.sin(t) * k.rz;
      const y = VESSEL_METRICS.WATER_LEVEL_Y - k.depthOffset + Math.sin(elapsed * 1.6 + k.phase) * 0.008;

      const nt = t + 0.08 * k.dir;
      const nx = VESSEL_METRICS.POND_CENTER_X + Math.cos(nt) * k.rx;
      const nz = VESSEL_METRICS.POND_CENTER_Z + Math.sin(nt) * k.rz;

      k.group.position.set(x, y, z);
      k.group.rotation.y = Math.atan2(nx - x, nz - z);
      k.tail.rotation.y = Math.sin(elapsed * 8.2 + k.phase) * 0.42;
    }
  }

  function setBiomeColors(colors: [number, number]) {
    wingMatPrimary.color.setHex(colors[0]);
    wingMatPrimary.emissive.setHex(colors[0]);
    wingMatSecondary.color.setHex(colors[1]);
    wingMatSecondary.emissive.setHex(colors[1]);
  }

  function setKoiPalette(palette: Array<{ body: number; accent: number }>) {
    for (let i = 0; i < koiMats.length; i++) {
      const p = palette[i % palette.length];
      koiMats[i].body.color.setHex(p.body);
      koiMats[i].fin.color.setHex(p.accent);
    }
  }

  return {
    root,
    update,
    setBiomeColors,
    setKoiPalette,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
