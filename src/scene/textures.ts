import * as THREE from 'three';
import { fbm2D, createSeededRandom } from './random';

export interface TerrariumTexturePack {
  woodMap: THREE.CanvasTexture;
  woodRoughness: THREE.CanvasTexture;
  brassRoughness: THREE.CanvasTexture;
  soilMap: THREE.CanvasTexture;
  soilBump: THREE.CanvasTexture;
  mossMap: THREE.CanvasTexture;
  mossBump: THREE.CanvasTexture;
  rockMap: THREE.CanvasTexture;
  rockBump: THREE.CanvasTexture;
  slateTableMap: THREE.CanvasTexture;
  slateTableRoughness: THREE.CanvasTexture;
  leafClusterMap: THREE.CanvasTexture;
  fernFrondMap: THREE.CanvasTexture;
  barkMap: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  condensationAlpha: THREE.CanvasTexture;
  condensationBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  mistSprite: THREE.CanvasTexture;
  glowSprite: THREE.CanvasTexture;
  charcoalMap: THREE.CanvasTexture;
  sphagnumMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  wrap: THREE.Wrapping = THREE.RepeatWrapping
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createTerrariumTextures(maxAnisotropy: number): TerrariumTexturePack {
  const all: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    all.push(t);
    return t;
  };
  const aniso = Math.max(1, Math.min(8, maxAnisotropy));

  // 1. Dark walnut wood grain albedo + roughness
  const [woodC, wCtx] = makeCanvas(512, 512);
  const [woodRC, wrCtx] = makeCanvas(512, 512);
  const wImg = wCtx.createImageData(512, 512);
  const wrImg = wrCtx.createImageData(512, 512);
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const n = fbm2D(x * 0.015, y * 0.09, 4, 17);
      const rings = Math.sin((y * 0.16 + n * 14.0) * Math.PI * 0.5) * 0.5 + 0.5;
      const pore = fbm2D(x * 0.25, y * 0.04, 2, 91);
      const v = rings * 0.65 + n * 0.22 + pore * 0.13;
      const idx = (y * 512 + x) * 4;
      wImg.data[idx] = Math.round(48 + v * 58);
      wImg.data[idx + 1] = Math.round(30 + v * 36);
      wImg.data[idx + 2] = Math.round(20 + v * 22);
      wImg.data[idx + 3] = 255;

      const r = Math.round(135 + (1 - v) * 80);
      wrImg.data[idx] = r;
      wrImg.data[idx + 1] = r;
      wrImg.data[idx + 2] = r;
      wrImg.data[idx + 3] = 255;
    }
  }
  wCtx.putImageData(wImg, 0, 0);
  wrCtx.putImageData(wrImg, 0, 0);
  const woodMap = track(finalizeTexture(woodC, true, aniso, 2, 1));
  const woodRoughness = track(finalizeTexture(woodRC, false, aniso, 2, 1));

  // 2. Brushed antique brass fine horizontal streaks roughness
  const [brassC, bCtx] = makeCanvas(256, 256);
  const bRand = createSeededRandom(204);
  bCtx.fillStyle = '#484848';
  bCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const shade = 52 + Math.floor(bRand() * 58);
    bCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    bCtx.fillRect(0, y, 256, 1);
  }
  for (let i = 0; i < 420; i++) {
    const x = bRand() * 256;
    const y = bRand() * 256;
    const w = 18 + bRand() * 70;
    const shade = 40 + Math.floor(bRand() * 82);
    bCtx.fillStyle = `rgba(${shade},${shade},${shade},0.35)`;
    bCtx.fillRect(x, y, w, 1);
  }
  const brassRoughness = track(finalizeTexture(brassC, false, aniso, 3, 1));

  // 3. Potting soil albedo + bump
  const [soilC, sCtx] = makeCanvas(256, 256);
  const [soilBC, sbCtx] = makeCanvas(256, 256);
  const sImg = sCtx.createImageData(256, 256);
  const sbImg = sbCtx.createImageData(256, 256);
  const sRand = createSeededRandom(311);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const n = fbm2D(x * 0.08, y * 0.08, 4, 42);
      const speck = sRand();
      const grit = speck > 0.96 ? 0.35 : speck < 0.08 ? -0.18 : 0;
      const v = Math.max(0, Math.min(1, n + grit));
      const idx = (y * 256 + x) * 4;
      sImg.data[idx] = Math.round(46 + v * 60);
      sImg.data[idx + 1] = Math.round(35 + v * 46);
      sImg.data[idx + 2] = Math.round(25 + v * 32);
      sImg.data[idx + 3] = 255;

      const bv = Math.round(v * 255);
      sbImg.data[idx] = bv;
      sbImg.data[idx + 1] = bv;
      sbImg.data[idx + 2] = bv;
      sbImg.data[idx + 3] = 255;
    }
  }
  sCtx.putImageData(sImg, 0, 0);
  sbCtx.putImageData(sbImg, 0, 0);
  const soilMap = track(finalizeTexture(soilC, true, aniso, 2.5, 2.5));
  const soilBump = track(finalizeTexture(soilBC, false, aniso, 2.5, 2.5));

  // 4. Activated charcoal layer texture
  const [charC, cCtx] = makeCanvas(256, 128);
  const cRand = createSeededRandom(409);
  cCtx.fillStyle = '#1b1d1e';
  cCtx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 1600; i++) {
    const x = cRand() * 256;
    const y = cRand() * 128;
    const r = 1.2 + cRand() * 3.8;
    const tone = 16 + Math.floor(cRand() * 38);
    cCtx.fillStyle = `rgb(${tone},${tone + 2},${tone + 3})`;
    cCtx.beginPath();
    cCtx.ellipse(x, y, r, r * 0.72, cRand() * Math.PI, 0, Math.PI * 2);
    cCtx.fill();
  }
  const charcoalMap = track(finalizeTexture(charC, true, aniso, 4, 1));

  // 5. Sphagnum moss cross-section texture
  const [sphC, spCtx] = makeCanvas(256, 128);
  const spRand = createSeededRandom(512);
  spCtx.fillStyle = '#5d5938';
  spCtx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 900; i++) {
    const x = spRand() * 256;
    const y = spRand() * 128;
    const angle = (spRand() - 0.5) * 1.4;
    const len = 6 + spRand() * 14;
    const r = 78 + Math.floor(spRand() * 48);
    const g = 82 + Math.floor(spRand() * 44);
    const b = 46 + Math.floor(spRand() * 28);
    spCtx.strokeStyle = `rgba(${r},${g},${b},0.85)`;
    spCtx.lineWidth = 1.5 + spRand() * 1.8;
    spCtx.beginPath();
    spCtx.moveTo(x, y);
    spCtx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    spCtx.stroke();
  }
  const sphagnumMap = track(finalizeTexture(sphC, true, aniso, 4, 1));

  // 6. Fuzzy velvet moss albedo + bump
  const [mossC, mCtx] = makeCanvas(256, 256);
  const [mossBC, mbCtx] = makeCanvas(256, 256);
  const mImg = mCtx.createImageData(256, 256);
  const mbImg = mbCtx.createImageData(256, 256);
  const mRand = createSeededRandom(619);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const n = fbm2D(x * 0.06, y * 0.06, 4, 77);
      const tuft = mRand() * 0.25;
      const v = Math.min(1, n * 0.8 + tuft);
      const idx = (y * 256 + x) * 4;
      mImg.data[idx] = Math.round(58 + v * 74);
      mImg.data[idx + 1] = Math.round(92 + v * 92);
      mImg.data[idx + 2] = Math.round(42 + v * 46);
      mImg.data[idx + 3] = 255;
      const bv = Math.round(v * 255);
      mbImg.data[idx] = bv;
      mbImg.data[idx + 1] = bv;
      mbImg.data[idx + 2] = bv;
      mbImg.data[idx + 3] = 255;
    }
  }
  mCtx.putImageData(mImg, 0, 0);
  mbCtx.putImageData(mbImg, 0, 0);
  const mossMap = track(finalizeTexture(mossC, true, aniso, 2, 2));
  const mossBump = track(finalizeTexture(mossBC, false, aniso, 2, 2));

  // 7. Moss-flecked basalt / slate stone
  const [rockC, rCtx] = makeCanvas(256, 256);
  const [rockBC, rbCtx] = makeCanvas(256, 256);
  const rImg = rCtx.createImageData(256, 256);
  const rbImg = rbCtx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const base = fbm2D(x * 0.05, y * 0.08, 4, 123);
      const strata = Math.sin(y * 0.14 + base * 5.0) * 0.5 + 0.5;
      const lichen = fbm2D(x * 0.12, y * 0.12, 3, 211);
      const v = base * 0.65 + strata * 0.35;
      const mossAmt = lichen > 0.67 ? (lichen - 0.67) * 2.2 : 0;
      const idx = (y * 256 + x) * 4;
      const sr = 66 + v * 72;
      const sg = 70 + v * 72;
      const sb = 68 + v * 70;
      rImg.data[idx] = Math.round(sr * (1 - mossAmt) + 64 * mossAmt);
      rImg.data[idx + 1] = Math.round(sg * (1 - mossAmt) + 98 * mossAmt);
      rImg.data[idx + 2] = Math.round(sb * (1 - mossAmt) + 52 * mossAmt);
      rImg.data[idx + 3] = 255;

      const bv = Math.round(v * 255);
      rbImg.data[idx] = bv;
      rbImg.data[idx + 1] = bv;
      rbImg.data[idx + 2] = bv;
      rbImg.data[idx + 3] = 255;
    }
  }
  rCtx.putImageData(rImg, 0, 0);
  rbCtx.putImageData(rbImg, 0, 0);
  const rockMap = track(finalizeTexture(rockC, true, aniso, 1.5, 1.5));
  const rockBump = track(finalizeTexture(rockBC, false, aniso, 1.5, 1.5));

  // 8. Exhibition stone/slate tabletop texture
  const [tabC, tCtx] = makeCanvas(512, 512);
  const [tabRC, trCtx] = makeCanvas(512, 512);
  const tImg = tCtx.createImageData(512, 512);
  const trImg = trCtx.createImageData(512, 512);
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const n = fbm2D(x * 0.012, y * 0.012, 4, 88);
      const grain = fbm2D(x * 0.09, y * 0.09, 2, 19);
      const v = n * 0.72 + grain * 0.28;
      const idx = (y * 512 + x) * 4;
      const c = 42 + v * 28;
      tImg.data[idx] = Math.round(c);
      tImg.data[idx + 1] = Math.round(c + 3);
      tImg.data[idx + 2] = Math.round(c + 6);
      tImg.data[idx + 3] = 255;

      const r = Math.round(145 + v * 68);
      trImg.data[idx] = r;
      trImg.data[idx + 1] = r;
      trImg.data[idx + 2] = r;
      trImg.data[idx + 3] = 255;
    }
  }
  tCtx.putImageData(tImg, 0, 0);
  trCtx.putImageData(trImg, 0, 0);
  const slateTableMap = track(finalizeTexture(tabC, true, aniso, 4, 4));
  const slateTableRoughness = track(finalizeTexture(tabRC, false, aniso, 4, 4));

  // 9. Twisted bonsai bark albedo + bump
  const [barkC, bkCtx] = makeCanvas(256, 256);
  const [barkBC, bkbCtx] = makeCanvas(256, 256);
  const bkImg = bkCtx.createImageData(256, 256);
  const bkbImg = bkbCtx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const furrow = fbm2D(x * 0.16, y * 0.04, 4, 305);
      const v = furrow;
      const idx = (y * 256 + x) * 4;
      bkImg.data[idx] = Math.round(62 + v * 70);
      bkImg.data[idx + 1] = Math.round(48 + v * 52);
      bkImg.data[idx + 2] = Math.round(38 + v * 36);
      bkImg.data[idx + 3] = 255;

      const bv = Math.round(v * 255);
      bkbImg.data[idx] = bv;
      bkbImg.data[idx + 1] = bv;
      bkbImg.data[idx + 2] = bv;
      bkbImg.data[idx + 3] = 255;
    }
  }
  bkCtx.putImageData(bkImg, 0, 0);
  bkbCtx.putImageData(bkbImg, 0, 0);
  const barkMap = track(finalizeTexture(barkC, true, aniso, 2, 3));
  const barkBump = track(finalizeTexture(barkBC, false, aniso, 2, 3));

  // 10. Alpha-tested botanical leaf cluster sprite for bonsai canopy
  const [leafC, lCtx] = makeCanvas(256, 256);
  const lRand = createSeededRandom(733);
  lCtx.clearRect(0, 0, 256, 256);
  const drawLeaf = (cx: number, cy: number, rx: number, ry: number, angle: number, shade: number) => {
    lCtx.save();
    lCtx.translate(cx, cy);
    lCtx.rotate(angle);
    const g = Math.min(255, Math.round(165 + shade * 75));
    const r = Math.min(255, Math.round(125 + shade * 65));
    const b = Math.min(255, Math.round(115 + shade * 55));
    const grad = lCtx.createLinearGradient(-rx, 0, rx, 0);
    grad.addColorStop(0, `rgb(${Math.round(r * 0.72)},${Math.round(g * 0.76)},${Math.round(b * 0.7)})`);
    grad.addColorStop(0.5, `rgb(${r},${g},${b})`);
    grad.addColorStop(1, `rgb(${Math.round(r * 0.85)},${Math.round(g * 0.92)},${Math.round(b * 0.8)})`);
    lCtx.fillStyle = grad;
    lCtx.beginPath();
    lCtx.moveTo(-rx, 0);
    lCtx.quadraticCurveTo(-rx * 0.1, -ry * 1.15, rx, 0);
    lCtx.quadraticCurveTo(-rx * 0.1, ry * 1.15, -rx, 0);
    lCtx.closePath();
    lCtx.fill();
    // Subtle center vein
    lCtx.strokeStyle = `rgba(220,240,210,0.45)`;
    lCtx.lineWidth = 1.6;
    lCtx.beginPath();
    lCtx.moveTo(-rx * 0.85, 0);
    lCtx.lineTo(rx * 0.85, 0);
    lCtx.stroke();
    lCtx.restore();
  };
  // Draw overlapping twig cluster
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2 + (lRand() - 0.5) * 0.4;
    const dist = 16 + lRand() * 68;
    const cx = 128 + Math.cos(a) * dist;
    const cy = 128 + Math.sin(a) * dist;
    drawLeaf(cx, cy, 24 + lRand() * 14, 11 + lRand() * 7, a + (lRand() - 0.5) * 0.7, 0.25 + lRand() * 0.75);
  }
  for (let i = 0; i < 8; i++) {
    const a = lRand() * Math.PI * 2;
    const dist = lRand() * 28;
    drawLeaf(128 + Math.cos(a) * dist, 128 + Math.sin(a) * dist, 26 + lRand() * 10, 12 + lRand() * 5, a, 0.55 + lRand() * 0.45);
  }
  const leafClusterMap = track(finalizeTexture(leafC, true, aniso, 1, 1, THREE.ClampToEdgeWrapping));

  // 11. Fern pinnae frond alpha-tested texture
  const [fernC, fCtx] = makeCanvas(256, 512);
  fCtx.clearRect(0, 0, 256, 512);
  // Central rachis stem
  fCtx.strokeStyle = 'rgb(112, 148, 86)';
  fCtx.lineWidth = 5;
  fCtx.beginPath();
  fCtx.moveTo(128, 508);
  fCtx.lineTo(128, 26);
  fCtx.stroke();

  const pairs = 15;
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1);
    const y = 480 - t * 435;
    const taper = Math.sin(Math.pow(t, 0.75) * Math.PI) * 0.92 + 0.14;
    const len = 108 * taper * (1 - t * 0.2);
    const width = 15 * (1 - t * 0.35);
    const shade = 0.65 + t * 0.35;
    for (const side of [-1, 1]) {
      fCtx.save();
      fCtx.translate(128, y);
      fCtx.rotate(side * (0.28 + t * 0.22));
      const g = Math.min(255, Math.round(180 + shade * 60));
      const r = Math.min(255, Math.round(120 + shade * 55));
      const b = Math.min(255, Math.round(98 + shade * 45));
      fCtx.fillStyle = `rgb(${r},${g},${b})`;
      fCtx.beginPath();
      fCtx.moveTo(0, 0);
      fCtx.quadraticCurveTo(side * len * 0.45, -width * 1.1, side * len, -width * 0.15);
      fCtx.quadraticCurveTo(side * len * 0.45, width * 0.85, 0, width * 0.15);
      fCtx.closePath();
      fCtx.fill();
      fCtx.restore();
    }
  }
  const fernFrondMap = track(finalizeTexture(fernC, true, aniso, 1, 1, THREE.ClampToEdgeWrapping));

  // 12. Glass condensation droplet alpha + bump maps
  const [condC, cdCtx] = makeCanvas(512, 512);
  const [condBC, cdbCtx] = makeCanvas(512, 512);
  const cdRand = createSeededRandom(857);
  // Subtle misty fog base on alpha
  cdCtx.fillStyle = 'rgba(255,255,255,0.28)';
  cdCtx.fillRect(0, 0, 512, 512);
  cdbCtx.fillStyle = 'rgb(120,120,120)';
  cdbCtx.fillRect(0, 0, 512, 512);

  // Soft patches of fog
  for (let i = 0; i < 42; i++) {
    const x = cdRand() * 512;
    const y = cdRand() * 512;
    const r = 45 + cdRand() * 110;
    const g = cdCtx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.38)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    cdCtx.fillStyle = g;
    cdCtx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Droplets & tiny downward drip streaks
  for (let i = 0; i < 360; i++) {
    const x = cdRand() * 512;
    const y = cdRand() * 512;
    const r = 1.6 + cdRand() * 5.2;
    const stretch = cdRand() > 0.72 ? 1.8 + cdRand() * 2.2 : 1.0 + cdRand() * 0.35;
    cdCtx.fillStyle = `rgba(255,255,255,${0.5 + cdRand() * 0.45})`;
    cdCtx.beginPath();
    cdCtx.ellipse(x, y, r * 0.75, r * stretch, 0, 0, Math.PI * 2);
    cdCtx.fill();

    // Drip trail behind long droplets
    if (stretch > 1.7) {
      cdCtx.fillStyle = 'rgba(255,255,255,0.12)';
      cdCtx.fillRect(x - r * 0.35, y - r * 9, r * 0.7, r * 8);
    }

    const bg = cdbCtx.createRadialGradient(x, y - r * 0.2, 0, x, y, r * 1.4);
    bg.addColorStop(0, 'rgb(255,255,255)');
    bg.addColorStop(0.6, 'rgb(190,190,190)');
    bg.addColorStop(1, 'rgb(120,120,120)');
    cdbCtx.fillStyle = bg;
    cdbCtx.beginPath();
    cdbCtx.ellipse(x, y, r, r * stretch, 0, 0, Math.PI * 2);
    cdbCtx.fill();
  }
  const condensationAlpha = track(finalizeTexture(condC, false, aniso, 2, 1));
  const condensationBump = track(finalizeTexture(condBC, false, aniso, 2, 1));

  // 13. Soft radial contact shadow
  const [shC, shCtx] = makeCanvas(256, 256);
  const shGrad = shCtx.createRadialGradient(128, 128, 22, 128, 128, 124);
  shGrad.addColorStop(0, 'rgba(0,0,0,0.68)');
  shGrad.addColorStop(0.55, 'rgba(0,0,0,0.34)');
  shGrad.addColorStop(0.82, 'rgba(0,0,0,0.09)');
  shGrad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 256, 256);
  const contactShadow = track(finalizeTexture(shC, false, aniso, 1, 1, THREE.ClampToEdgeWrapping));

  // 14. Mist puff sprite
  const [mistC, msCtx] = makeCanvas(256, 256);
  const msGrad = msCtx.createRadialGradient(128, 128, 10, 128, 128, 124);
  msGrad.addColorStop(0, 'rgba(255,255,255,0.42)');
  msGrad.addColorStop(0.45, 'rgba(240,248,255,0.2)');
  msGrad.addColorStop(1, 'rgba(230,242,250,0)');
  msCtx.fillStyle = msGrad;
  msCtx.fillRect(0, 0, 256, 256);
  const mistSprite = track(finalizeTexture(mistC, false, 1, 1, 1, THREE.ClampToEdgeWrapping));

  // 15. Soft glow sprite for fireflies / pollen
  const [glowC, glCtx] = makeCanvas(128, 128);
  const glGrad = glCtx.createRadialGradient(64, 64, 0, 64, 64, 62);
  glGrad.addColorStop(0, 'rgba(255,255,240,1)');
  glGrad.addColorStop(0.22, 'rgba(255,235,165,0.72)');
  glGrad.addColorStop(0.55, 'rgba(255,210,120,0.18)');
  glGrad.addColorStop(1, 'rgba(255,200,90,0)');
  glCtx.fillStyle = glGrad;
  glCtx.fillRect(0, 0, 128, 128);
  const glowSprite = track(finalizeTexture(glowC, false, 1, 1, 1, THREE.ClampToEdgeWrapping));

  return {
    woodMap,
    woodRoughness,
    brassRoughness,
    soilMap,
    soilBump,
    mossMap,
    mossBump,
    rockMap,
    rockBump,
    slateTableMap,
    slateTableRoughness,
    leafClusterMap,
    fernFrondMap,
    barkMap,
    barkBump,
    condensationAlpha,
    condensationBump,
    contactShadow,
    mistSprite,
    glowSprite,
    charcoalMap,
    sphagnumMap,
    dispose: () => {
      for (const tex of all) tex.dispose();
    },
  };
}
