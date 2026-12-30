import * as THREE from 'three';
import { VESSEL_METRICS } from './terrariumVessel';
import { createSeededRandom } from './random';
import type { TerrariumTexturePack } from './textures';
import type { WeatherMode } from '../types/terrarium';

const _whiteCol = new THREE.Color(0xffffff);

export interface AtmosphereHandles {
  skyMesh: THREE.Mesh;
  pondMesh: THREE.Mesh;
  triggerRipple: (uvX: number, uvY: number) => void;
  triggerMistBurst: () => void;
  setWaterColors: (shallow: number, deep: number) => void;
  update: (
    elapsed: number,
    dt: number,
    opts: {
      dayFactor: number;
      dawnDuskFactor: number;
      nightFactor: number;
      weather: WeatherMode;
      intensity: number;
      sunDir: THREE.Vector3;
      lightningFlash: number;
      horizonColor: THREE.Color;
      zenithColor: THREE.Color;
      domeLifted: boolean;
    }
  ) => void;
  dispose: () => void;
}

export function buildAtmosphere(textures: TerrariumTexturePack): AtmosphereHandles {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // --- 1. Dynamic Procedural Sky Dome Shader ---
  const skyGeo = track(new THREE.SphereGeometry(58, 36, 24));
  const skyMat = track(
    new THREE.ShaderMaterial({
      uniforms: {
        uHorizonColor: { value: new THREE.Color(0xcbd9de) },
        uZenithColor: { value: new THREE.Color(0x527aa3) },
        uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.5).normalize() },
        uSunColor: { value: new THREE.Color(0xfff1cf) },
        uNightFactor: { value: 0.0 },
        uOvercast: { value: 0.0 },
        uTime: { value: 0.0 },
        uLightning: { value: 0.0 },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uHorizonColor;
        uniform vec3 uZenithColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uNightFactor;
        uniform float uOvercast;
        uniform float uTime;
        uniform float uLightning;
        varying vec3 vWorldDir;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash(i);
          float b = hash(i + vec2(1.0, 0.0));
          float c = hash(i + vec2(0.0, 1.0));
          float d = hash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        void main() {
          float h = clamp(vWorldDir.y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uZenithColor, pow(h, 0.68));

          if (vWorldDir.y > 0.02) {
            vec2 cloudUv = vWorldDir.xz / (vWorldDir.y + 0.28) * 1.4 + vec2(uTime * 0.015, uTime * 0.008);
            float c1 = noise(cloudUv);
            float c2 = noise(cloudUv * 2.3 - vec2(uTime * 0.01, 0.0));
            float cloud = smoothstep(0.45 - uOvercast * 0.22, 0.85, c1 * 0.65 + c2 * 0.35);
            vec3 cloudCol = mix(vec3(0.95, 0.96, 0.98), vec3(0.42, 0.46, 0.52), uOvercast);
            cloudCol = mix(cloudCol, vec3(0.14, 0.17, 0.24), uNightFactor * 0.85);
            col = mix(col, cloudCol, cloud * (0.18 + uOvercast * 0.52) * smoothstep(0.02, 0.32, vWorldDir.y));
          }

          float sunDot = max(dot(normalize(vWorldDir), normalize(uSunDir)), 0.0);
          float discVis = (1.0 - uOvercast * 0.85);
          col += uSunColor * (pow(sunDot, 20.0) * 0.35 + smoothstep(0.9965, 0.999, sunDot) * 1.15) * discVis;

          if (uNightFactor > 0.05 && vWorldDir.y > 0.06) {
            vec2 starUv = vWorldDir.xz / (vWorldDir.y + 0.15) * 42.0;
            vec2 cell = floor(starUv);
            float rnd = hash(cell);
            if (rnd > 0.988) {
              vec2 local = fract(starUv) - 0.5;
              float twinkle = 0.6 + 0.4 * sin(uTime * 2.2 + rnd * 90.0);
              col += vec3(0.86, 0.92, 1.0) * smoothstep(0.24, 0.0, length(local)) * twinkle * uNightFactor * (1.0 - uOvercast * 0.9);
            }
          }

          col += vec3(0.68, 0.78, 0.95) * uLightning * 0.55;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
    })
  );
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.renderOrder = -10;

  // --- 2. Animated Pond Water Surface with Caustics, Waterfall Splash & Click Ripples ---
  const pondGeo = track(new THREE.CircleGeometry(1.06, 48));
  pondGeo.rotateX(-Math.PI / 2);
  const pondMat = track(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uRainStrength: { value: 0 },
        uShallowColor: { value: new THREE.Color(0x3a8584) },
        uDeepColor: { value: new THREE.Color(0x13383d) },
        uSkyReflect: { value: new THREE.Color(0xbdd7e2) },
        uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.5).normalize() },
        uClickRipplePos: { value: new THREE.Vector2(0.0, 0.0) },
        uClickRippleAge: { value: 10.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uRainStrength;
        uniform vec3 uShallowColor;
        uniform vec3 uDeepColor;
        uniform vec3 uSkyReflect;
        uniform vec3 uSunDir;
        uniform vec2 uClickRipplePos;
        uniform float uClickRippleAge;
        varying vec2 vUv;
        varying vec3 vWorldPos;

        float ring(vec2 p, vec2 center, float t, float freq) {
          float d = length(p - center);
          float r = fract(t);
          float ringMask = smoothstep(0.055, 0.0, abs(d - r * 0.36));
          return ringMask * (1.0 - r) * sin((d - r * 0.36) * freq);
        }

        void main() {
          vec2 p = vUv - 0.5;
          float edge = length(p) * 2.0;

          float wave = sin(p.x * 16.0 + uTime * 1.6) * cos(p.y * 14.0 - uTime * 1.2) * 0.04;

          // Subtle shimmer caustics
          float c1 = sin(p.x * 28.0 + uTime * 1.4) * cos(p.y * 24.0 - uTime * 1.1);
          float c2 = sin((p.x + p.y) * 22.0 - uTime * 1.8);
          float caustic = smoothstep(0.55, 1.0, (c1 + c2) * 0.5 + 0.5) * 0.14;

          // Continuous waterfall splash ring at rear edge of pond
          float wfRing = ring(p, vec2(0.05, 0.34), uTime * 0.72, 72.0) * 0.85;

          // Interactive user click ripple ring
          float cd = length(p - uClickRipplePos);
          float cr = uClickRippleAge * 0.42;
          float clickWave = 0.0;
          if (uClickRippleAge < 2.2) {
            float fade = 1.0 - uClickRippleAge / 2.2;
            clickWave = smoothstep(0.07, 0.0, abs(cd - cr)) * fade * sin((cd - cr) * 85.0) * 1.35;
          }

          float ripples = wfRing + clickWave;
          if (uRainStrength > 0.02) {
            ripples += ring(p, vec2(-0.14, 0.08), uTime * 0.95 + 0.12, 85.0) * uRainStrength;
            ripples += ring(p, vec2(0.18, -0.11), uTime * 1.1 + 0.48, 82.0) * uRainStrength;
            ripples += ring(p, vec2(-0.04, -0.2), uTime * 0.85 + 0.77, 90.0) * uRainStrength;
          }

          vec3 baseCol = mix(uDeepColor, uShallowColor, smoothstep(0.32, 0.96, edge)) + vec3(caustic * 0.65, caustic * 0.95, caustic);
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          vec3 nrm = normalize(vec3(wave * 1.2 + ripples * 0.36, 1.0, wave * 0.9 + ripples * 0.3));
          float fresnel = pow(1.0 - max(dot(viewDir, nrm), 0.0), 2.5);
          vec3 col = mix(baseCol, uSkyReflect, 0.28 + fresnel * 0.45);

          vec3 halfV = normalize(normalize(uSunDir) + viewDir);
          float spec = pow(max(dot(nrm, halfV), 0.0), 64.0) * 0.85;
          col += vec3(spec) + vec3(0.28) * abs(ripples);

          float alpha = smoothstep(1.0, 0.76, edge) * 0.82;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
    })
  );
  const pondMesh = new THREE.Mesh(pondGeo, pondMat);
  pondMesh.scale.set(VESSEL_METRICS.POND_RADIUS_X, 1, VESSEL_METRICS.POND_RADIUS_Z);
  pondMesh.position.set(VESSEL_METRICS.POND_CENTER_X, VESSEL_METRICS.WATER_LEVEL_Y, VESSEL_METRICS.POND_CENTER_Z);
  pondMesh.renderOrder = 5;
  pondMesh.userData.fieldNoteId = 'pond';

  // --- 3. Volumetric Sunbeam God Rays ---
  const rayGeo = track(new THREE.ConeGeometry(2.6, 8.2, 24, 1, true));
  const rayMat = track(
    new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xfff0c8) },
        uOpacity: { value: 0.08 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vNormal = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          float edgeSoft = pow(abs(dot(normalize(vViewPos), vNormal)), 1.6);
          float vertFade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.45, vUv.y);
          float alpha = edgeSoft * vertFade * uOpacity;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const sunBeam = new THREE.Mesh(rayGeo, rayMat);
  sunBeam.position.set(0.2, 2.2, 0.1);
  sunBeam.renderOrder = 18;

  // --- 4. Rain Streaks ---
  const rainCount = 560;
  const rainPositions = new Float32Array(rainCount * 2 * 3);
  const rainSpeeds = new Float32Array(rainCount);
  const rainRadius = new Float32Array(rainCount);
  const rainIsInside = new Uint8Array(rainCount);
  const rRand = createSeededRandom(444);
  for (let i = 0; i < rainCount; i++) {
    const inside = i < 240 ? 1 : 0;
    rainIsInside[i] = inside;
    const rad = inside ? Math.sqrt(rRand()) * 2.42 : 3.4 + rRand() * 9.5;
    const angle = rRand() * Math.PI * 2;
    const x = Math.cos(angle) * rad;
    const z = Math.sin(angle) * rad;
    const y = inside ? rRand() * 4.1 : -1.4 + rRand() * 10.0;
    rainRadius[i] = rad;
    rainSpeeds[i] = inside ? 3.8 + rRand() * 2.0 : 6.5 + rRand() * 3.5;
    const idx = i * 6;
    rainPositions[idx] = x;
    rainPositions[idx + 1] = y;
    rainPositions[idx + 2] = z;
    rainPositions[idx + 3] = x;
    rainPositions[idx + 4] = y - 0.34;
    rainPositions[idx + 5] = z;
  }
  const rainGeo = track(new THREE.BufferGeometry());
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = track(new THREE.LineBasicMaterial({ color: 0xd0e4f2, transparent: true, opacity: 0.0, depthWrite: false }));
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  rainLines.renderOrder = 14;

  // --- 5. Swirling Snowflakes ---
  const snowCount = 460;
  const snowPos = new Float32Array(snowCount * 3);
  const snowData = new Float32Array(snowCount * 3);
  const sRand = createSeededRandom(555);
  for (let i = 0; i < snowCount; i++) {
    const inside = i < 190 ? 1 : 0;
    const rad = inside ? Math.sqrt(sRand()) * 2.42 : 3.3 + sRand() * 8.8;
    const a = sRand() * Math.PI * 2;
    snowPos[i * 3] = Math.cos(a) * rad;
    snowPos[i * 3 + 1] = inside ? sRand() * 4.0 : -1.4 + sRand() * 9.5;
    snowPos[i * 3 + 2] = Math.sin(a) * rad;
    snowData[i * 3] = 0.48 + sRand() * 0.55;
    snowData[i * 3 + 1] = sRand() * Math.PI * 2;
    snowData[i * 3 + 2] = inside;
  }
  const snowGeo = track(new THREE.BufferGeometry());
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowMat = track(new THREE.PointsMaterial({ color: 0xf4f8fc, map: textures.glowSprite, size: 0.11, transparent: true, opacity: 0.0, depthWrite: false }));
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.frustumCulled = false;
  snowPoints.renderOrder = 15;

  // --- 6. Fireflies / Golden Pollen Motes ---
  const moteCount = 65;
  const motePos = new Float32Array(moteCount * 3);
  const moteBase = new Float32Array(moteCount * 4);
  const mRand = createSeededRandom(777);
  for (let i = 0; i < moteCount; i++) {
    const rad = Math.sqrt(mRand()) * 2.18;
    const a = mRand() * Math.PI * 2;
    const bx = Math.cos(a) * rad;
    const bz = Math.sin(a) * rad;
    const by = 0.25 + mRand() * 2.85;
    moteBase[i * 4] = bx;
    moteBase[i * 4 + 1] = by;
    moteBase[i * 4 + 2] = bz;
    moteBase[i * 4 + 3] = mRand() * Math.PI * 2;
    motePos[i * 3] = bx;
    motePos[i * 3 + 1] = by;
    motePos[i * 3 + 2] = bz;
  }
  const moteGeo = track(new THREE.BufferGeometry());
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = track(new THREE.PointsMaterial({ color: 0xffe494, map: textures.glowSprite, size: 0.14, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  const motePoints = new THREE.Points(moteGeo, moteMat);
  motePoints.frustumCulled = false;
  motePoints.renderOrder = 16;

  // --- 7. Interactive Mist Spray Burst Particles ---
  const sprayCount = 110;
  const sprayPos = new Float32Array(sprayCount * 3);
  const sprayVel = new Float32Array(sprayCount * 3);
  const sprayGeo = track(new THREE.BufferGeometry());
  sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
  const sprayMat = track(new THREE.PointsMaterial({ color: 0xedf8fc, map: textures.mistSprite, size: 0.22, transparent: true, opacity: 0.0, depthWrite: false }));
  const sprayPoints = new THREE.Points(sprayGeo, sprayMat);
  sprayPoints.frustumCulled = false;
  sprayPoints.renderOrder = 17;
  let sprayLife = 0;

  // --- 8. Drifting Mist Clouds ---
  const mistGroup = new THREE.Group();
  const mistSprites: Array<{ sprite: THREE.Sprite; baseAngle: number; radius: number; speed: number; baseY: number }> = [];
  const mistRand = createSeededRandom(888);
  const mistMat = track(new THREE.SpriteMaterial({ map: textures.mistSprite, color: 0xe6f0f4, transparent: true, opacity: 0.0, depthWrite: false }));
  for (let i = 0; i < 16; i++) {
    const inside = i < 9;
    const sprite = new THREE.Sprite(mistMat);
    const radius = inside ? 0.5 + mistRand() * 1.4 : 3.2 + mistRand() * 2.2;
    const baseAngle = mistRand() * Math.PI * 2;
    const baseY = inside ? 0.25 + mistRand() * 1.65 : -1.05 + mistRand() * 1.4;
    const scale = inside ? 1.8 + mistRand() * 1.3 : 3.8 + mistRand() * 2.2;
    sprite.scale.set(scale * 1.35, scale * 0.68, 1);
    sprite.position.set(Math.cos(baseAngle) * radius, baseY, Math.sin(baseAngle) * radius);
    sprite.renderOrder = 12;
    mistGroup.add(sprite);
    mistSprites.push({ sprite, baseAngle, radius, speed: (inside ? 0.08 : 0.04) * (mistRand() > 0.5 ? 1 : -1) * (0.7 + mistRand() * 0.6), baseY });
  }

  const fxRoot = new THREE.Group();
  fxRoot.add(sunBeam, rainLines, snowPoints, motePoints, sprayPoints, mistGroup);
  skyMesh.add(fxRoot);

  const tmpSunCol = new THREE.Color();
  const tmpUp = new THREE.Vector3(0, 1, 0);

  function triggerRipple(uvX: number, uvY: number) {
    pondMat.uniforms.uClickRipplePos.value.set(uvX - 0.5, uvY - 0.5);
    pondMat.uniforms.uClickRippleAge.value = 0.0;
  }

  function triggerMistBurst() {
    sprayLife = 1.6;
    const p = sprayGeo.attributes.position.array as Float32Array;
    for (let i = 0; i < sprayCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spread = 0.2 + Math.random() * 1.4;
      p[i * 3] = (Math.random() - 0.5) * 0.4;
      p[i * 3 + 1] = 2.8 + Math.random() * 0.9;
      p[i * 3 + 2] = (Math.random() - 0.5) * 0.4;
      sprayVel[i * 3] = Math.cos(a) * spread;
      sprayVel[i * 3 + 1] = -0.8 - Math.random() * 0.9;
      sprayVel[i * 3 + 2] = Math.sin(a) * spread;
    }
    sprayGeo.attributes.position.needsUpdate = true;
  }

  function update(
    elapsed: number,
    dt: number,
    opts: {
      dayFactor: number;
      dawnDuskFactor: number;
      nightFactor: number;
      weather: WeatherMode;
      intensity: number;
      sunDir: THREE.Vector3;
      lightningFlash: number;
      horizonColor: THREE.Color;
      zenithColor: THREE.Color;
      domeLifted: boolean;
    }
  ) {
    const { dayFactor, dawnDuskFactor, nightFactor, weather, intensity, sunDir, lightningFlash, horizonColor, zenithColor } = opts;

    skyMat.uniforms.uTime.value = elapsed;
    skyMat.uniforms.uHorizonColor.value.copy(horizonColor);
    skyMat.uniforms.uZenithColor.value.copy(zenithColor);
    skyMat.uniforms.uSunDir.value.copy(sunDir);
    skyMat.uniforms.uNightFactor.value = nightFactor;
    skyMat.uniforms.uLightning.value = lightningFlash;
    const overcast = weather === 'storm' ? 0.92 * intensity : weather === 'rain' ? 0.68 * intensity : weather === 'mist' ? 0.45 * intensity : weather === 'snow' ? 0.55 * intensity : 0.0;
    skyMat.uniforms.uOvercast.value = THREE.MathUtils.lerp(skyMat.uniforms.uOvercast.value, overcast, Math.min(1, dt * 3));
    if (nightFactor > 0.6) tmpSunCol.setHex(0xb8d0ff);
    else if (dawnDuskFactor > 0.3) tmpSunCol.setHex(0xffb475);
    else tmpSunCol.setHex(0xfff1cf);
    skyMat.uniforms.uSunColor.value.copy(tmpSunCol);

    // Volumetric Sunbeam God Rays aligned to sun direction during Clear/Mist morning & golden hour
    const beamTarget = (weather === 'clear' || weather === 'mist') ? (dayFactor * 0.095 + dawnDuskFactor * 0.13) * (1 - nightFactor) : 0.0;
    const nextBeamOp = THREE.MathUtils.lerp(rayMat.uniforms.uOpacity.value, beamTarget, Math.min(1, dt * 2.5));
    rayMat.uniforms.uOpacity.value = nextBeamOp;
    rayMat.uniforms.uColor.value.copy(tmpSunCol);
    sunBeam.visible = nextBeamOp > 0.005;
    if (sunBeam.visible) {
      sunBeam.quaternion.setFromUnitVectors(tmpUp, sunDir);
      sunBeam.position.set(sunDir.x * 1.4, 2.35 + sunDir.y * 0.4, sunDir.z * 1.4);
    }

    // Pond Water update & click ripple decay
    pondMat.uniforms.uTime.value = elapsed;
    pondMat.uniforms.uClickRippleAge.value += dt;
    const targetRain = weather === 'rain' ? intensity * 0.85 : weather === 'storm' ? intensity * 1.15 : 0.0;
    pondMat.uniforms.uRainStrength.value = THREE.MathUtils.lerp(pondMat.uniforms.uRainStrength.value, targetRain, Math.min(1, dt * 4));
    pondMat.uniforms.uSkyReflect.value.copy(horizonColor).lerp(zenithColor, 0.35);
    pondMat.uniforms.uSunDir.value.copy(sunDir);

    // Rain streaks
    const rainOpacity = weather === 'rain' ? 0.44 * intensity : weather === 'storm' ? 0.64 * intensity : 0.0;
    rainMat.opacity = THREE.MathUtils.lerp(rainMat.opacity, rainOpacity, Math.min(1, dt * 4));
    rainLines.visible = rainMat.opacity > 0.02;
    if (rainLines.visible) {
      const slantX = weather === 'storm' ? -0.95 * intensity : -0.18 * intensity;
      const streakLen = weather === 'storm' ? 0.48 : 0.32;
      const arr = rainGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < rainCount; i++) {
        const idx = i * 6;
        arr[idx] += slantX * dt * 2.2;
        arr[idx + 1] -= rainSpeeds[i] * (0.65 + intensity * 0.75) * dt;
        const inside = rainIsInside[i] === 1;
        if (arr[idx + 1] < (inside ? -0.02 : -1.55)) {
          const rad = rainRadius[i];
          const a = ((i * 1.61803 + elapsed * 0.37) % 1) * Math.PI * 2;
          arr[idx] = Math.cos(a) * rad + (weather === 'storm' ? 0.6 : 0);
          arr[idx + 2] = Math.sin(a) * rad;
          arr[idx + 1] = inside ? 3.9 + (i % 5) * 0.08 : 7.8 + (i % 7) * 0.35;
        }
        arr[idx + 3] = arr[idx] + slantX * 0.14;
        arr[idx + 4] = arr[idx + 1] - streakLen;
        arr[idx + 5] = arr[idx + 2];
      }
      rainGeo.attributes.position.needsUpdate = true;
    }

    // Snowflakes
    const snowOpacity = weather === 'snow' ? 0.85 * intensity : 0.0;
    snowMat.opacity = THREE.MathUtils.lerp(snowMat.opacity, snowOpacity, Math.min(1, dt * 3));
    snowPoints.visible = snowMat.opacity > 0.02;
    if (snowPoints.visible) {
      const arr = snowGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < snowCount; i++) {
        const speed = snowData[i * 3] * (0.6 + intensity * 0.65);
        const phase = snowData[i * 3 + 1];
        const inside = snowData[i * 3 + 2] > 0.5;
        arr[i * 3] += Math.sin(elapsed * 0.85 + phase) * dt * 0.28;
        arr[i * 3 + 2] += Math.cos(elapsed * 0.72 + phase) * dt * 0.22;
        arr[i * 3 + 1] -= speed * dt;
        if (arr[i * 3 + 1] < (inside ? -0.02 : -1.55)) arr[i * 3 + 1] = inside ? 3.85 : 7.2;
      }
      snowGeo.attributes.position.needsUpdate = true;
    }

    // Fireflies / Golden Pollen
    moteMat.opacity = THREE.MathUtils.lerp(moteMat.opacity, Math.max(nightFactor * 0.92 + dawnDuskFactor * 0.55, weather === 'clear' ? dayFactor * 0.36 : 0.0), Math.min(1, dt * 3));
    moteMat.color.setHex(nightFactor > 0.38 ? 0xffdc73 : 0xfff5d4);
    moteMat.size = nightFactor > 0.38 ? 0.17 : 0.095;
    const mArr = moteGeo.attributes.position.array as Float32Array;
    for (let i = 0; i < moteCount; i++) {
      const bx = moteBase[i * 4];
      const by = moteBase[i * 4 + 1];
      const bz = moteBase[i * 4 + 2];
      const ph = moteBase[i * 4 + 3];
      mArr[i * 3] = bx + Math.sin(elapsed * 0.55 + ph) * 0.28;
      mArr[i * 3 + 1] = by + Math.sin(elapsed * 0.82 + ph * 1.4) * 0.2;
      mArr[i * 3 + 2] = bz + Math.cos(elapsed * 0.48 + ph * 0.7) * 0.28;
    }
    moteGeo.attributes.position.needsUpdate = true;

    // Interactive Mist Spray Burst decay
    if (sprayLife > 0) {
      sprayLife = Math.max(0, sprayLife - dt);
      sprayMat.opacity = Math.min(0.65, sprayLife * 0.48);
      sprayPoints.visible = true;
      const arr = sprayGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < sprayCount; i++) {
        arr[i * 3] += sprayVel[i * 3] * dt;
        arr[i * 3 + 1] += sprayVel[i * 3 + 1] * dt;
        arr[i * 3 + 2] += sprayVel[i * 3 + 2] * dt;
        sprayVel[i * 3] *= 0.96;
        sprayVel[i * 3 + 2] *= 0.96;
      }
      sprayGeo.attributes.position.needsUpdate = true;
    } else {
      sprayPoints.visible = false;
    }

    // Drifting Mist Clouds
    const targetMist = weather === 'mist' ? 0.32 * intensity : weather === 'rain' ? 0.11 * intensity : weather === 'storm' ? 0.14 * intensity : weather === 'snow' ? 0.08 * intensity : 0.0;
    mistMat.opacity = THREE.MathUtils.lerp(mistMat.opacity, targetMist + (sprayLife > 0 ? 0.14 : 0), Math.min(1, dt * 2.5));
    mistMat.color.copy(horizonColor).lerp(_whiteCol, 0.38);
    mistGroup.visible = mistMat.opacity > 0.01;
    if (mistGroup.visible) {
      for (const m of mistSprites) {
        const a = m.baseAngle + elapsed * m.speed;
        m.sprite.position.set(Math.cos(a) * m.radius, m.baseY + Math.sin(elapsed * 0.4 + m.baseAngle) * 0.12, Math.sin(a) * m.radius);
      }
    }
  }

  function setWaterColors(shallow: number, deep: number) {
    pondMat.uniforms.uShallowColor.value.setHex(shallow);
    pondMat.uniforms.uDeepColor.value.setHex(deep);
  }

  return {
    skyMesh,
    pondMesh,
    triggerRipple,
    triggerMistBurst,
    setWaterColors,
    update,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
