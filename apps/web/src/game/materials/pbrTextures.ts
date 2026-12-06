import * as THREE from 'three';

export type TextureKind =
  | 'woodPlanks'
  | 'metalCrate'
  | 'concrete'
  | 'sandstone'
  | 'asphalt'
  | 'brickWall'
  | 'limestone'
  | 'hedgeLeaf'
  | 'tarpBlue'
  | 'terracotta'
  | 'camoCloth'
  | 'satinFabric'
  | 'carbon'
  | 'hexArmor'
  | 'windowGlass'
  | 'cliffRock';

interface MapPair {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

const cache = new Map<string, MapPair>();
let softParticleTex: THREE.CanvasTexture | null = null;

function createCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined' || (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent))) {
    return null;
  }
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  return [c, ctx];
}

function hash2(x: number, y: number, seed = 17): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

/** Generate tangent-space normal map via Sobel filter over a heightmap canvas */
function buildNormalCanvas(heightCanvas: HTMLCanvasElement, strength = 2.1): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d')!;
  const hData = hCtx.getImageData(0, 0, w, h).data;

  const nCanvas = document.createElement('canvas');
  nCanvas.width = w;
  nCanvas.height = h;
  const nCtx = nCanvas.getContext('2d')!;
  const out = nCtx.createImageData(w, h);

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return hData[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dZ = 1.0;
      const invLen = 1 / Math.hypot(dX, dY, dZ);

      const idx = (y * w + x) * 4;
      out.data[idx] = Math.round((-dX * invLen * 0.5 + 0.5) * 255);
      out.data[idx + 1] = Math.round((-dY * invLen * 0.5 + 0.5) * 255);
      out.data[idx + 2] = Math.round((dZ * invLen * 0.5 + 0.5) * 255);
      out.data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(out, 0, 0);
  return nCanvas;
}

function buildTextures(kind: TextureKind, baseHex: string): MapPair | null {
  const size = 256;
  const albedoSetup = createCanvas(size);
  const heightSetup = createCanvas(size);
  if (!albedoSetup || !heightSetup) return null;

  const [aCanvas, aCtx] = albedoSetup;
  const [hCanvas, hCtx] = heightSetup;

  aCtx.fillStyle = baseHex;
  aCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  if (kind === 'woodPlanks') {
    const planks = 6;
    const ph = size / planks;
    for (let p = 0; p < planks; p++) {
      const y = p * ph;
      const shade = (hash2(p, 1) - 0.5) * 18;
      aCtx.fillStyle = shade >= 0 ? `rgba(255,220,175,${shade / 255})` : `rgba(25,12,4,${-shade / 255})`;
      aCtx.fillRect(0, y, size, ph);
      for (let g = 0; g < 18; g++) {
        const gy = y + hash2(p, g + 10) * (ph - 4) + 2;
        aCtx.fillStyle = 'rgba(40,22,8,0.08)';
        aCtx.fillRect(0, gy, size, 1.5);
        hCtx.fillStyle = 'rgba(110,110,110,0.45)';
        hCtx.fillRect(0, gy, size, 1.5);
      }
      aCtx.fillStyle = 'rgba(15,8,2,0.45)';
      aCtx.fillRect(0, y, size, 2.5);
      hCtx.fillStyle = '#242424';
      hCtx.fillRect(0, y, size, 3);
    }
  } else if (kind === 'brickWall') {
    const rows = 8;
    const cols = 4;
    const bh = size / rows;
    const bw = size / cols;
    // Light mortar joints
    aCtx.fillStyle = 'rgba(205,196,184,0.34)';
    aCtx.fillRect(0, 0, size, size);
    for (let r = 0; r < rows; r++) {
      const offset = r % 2 === 0 ? 0 : bw * 0.5;
      for (let c = -1; c <= cols; c++) {
        const bx = c * bw + offset;
        const by = r * bh;
        const tint = hash2(r, c + 4);
        aCtx.fillStyle = tint > 0.6 ? 'rgba(255,140,105,0.22)' : tint < 0.3 ? 'rgba(65,18,12,0.28)' : 'rgba(165,58,42,0.16)';
        aCtx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
        hCtx.fillStyle = '#d4d4d4';
        hCtx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
      }
      hCtx.fillStyle = '#383838';
      hCtx.fillRect(0, r * bh, size, 3);
    }
  } else if (kind === 'limestone' || kind === 'terracotta') {
    const tile = size / 4;
    for (let ry = 0; ry < 4; ry++) {
      for (let cx = 0; cx < 4; cx++) {
        const x = cx * tile + (ry % 2 === 1 ? tile * 0.5 : 0);
        const y = ry * tile;
        const v = hash2(cx + 9, ry + 3);
        aCtx.fillStyle = v > 0.55 ? 'rgba(255,248,232,0.14)' : 'rgba(92,70,48,0.12)';
        aCtx.fillRect((x % size) + 2, y + 2, tile - 4, tile - 4);
        hCtx.fillStyle = '#b4b4b4';
        hCtx.fillRect((x % size) + 2, y + 2, tile - 4, tile - 4);
      }
    }
    aCtx.strokeStyle = 'rgba(70,58,44,0.24)';
    aCtx.lineWidth = 2;
    for (let i = 0; i <= 4; i++) {
      aCtx.beginPath();
      aCtx.moveTo(0, i * tile);
      aCtx.lineTo(size, i * tile);
      aCtx.stroke();
    }
  } else if (kind === 'hedgeLeaf') {
    for (let i = 0; i < 420; i++) {
      const lx = hash2(i, 1) * size;
      const ly = hash2(i, 2) * size;
      const lr = 4 + hash2(i, 3) * 8;
      aCtx.fillStyle = hash2(i, 4) > 0.5 ? 'rgba(130,195,90,0.28)' : 'rgba(22,55,18,0.3)';
      aCtx.beginPath();
      aCtx.arc(lx, ly, lr, 0, Math.PI * 2);
      aCtx.fill();
      hCtx.fillStyle = hash2(i, 4) > 0.5 ? '#c8c8c8' : '#585858';
      hCtx.beginPath();
      hCtx.arc(lx, ly, lr * 0.85, 0, Math.PI * 2);
      hCtx.fill();
    }
  } else if (kind === 'tarpBlue') {
    for (let y = 0; y < size; y += 16) {
      aCtx.fillStyle = y % 32 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(8,24,48,0.1)';
      aCtx.fillRect(0, y, size, 12);
      hCtx.fillStyle = y % 32 === 0 ? '#a8a8a8' : '#707070';
      hCtx.fillRect(0, y, size, 12);
    }
  } else if (kind === 'camoCloth') {
    // Stylized woodland camo blobs for Breacher trousers
    const colors = ['rgba(48,66,42,0.55)', 'rgba(88,104,68,0.45)', 'rgba(38,34,26,0.55)', 'rgba(116,102,76,0.35)'];
    for (let i = 0; i < 46; i++) {
      const cx = hash2(i, 5) * size;
      const cy = hash2(i, 6) * size;
      const rx = 14 + hash2(i, 7) * 26;
      const ry = 10 + hash2(i, 8) * 18;
      aCtx.fillStyle = colors[i % colors.length];
      aCtx.beginPath();
      aCtx.ellipse(cx, cy, rx, ry, hash2(i, 9) * Math.PI, 0, Math.PI * 2);
      aCtx.fill();
    }
  } else if (kind === 'metalCrate') {
    aCtx.strokeStyle = 'rgba(255,255,255,0.08)';
    aCtx.lineWidth = 4;
    aCtx.strokeRect(10, 10, size - 20, size - 20);
    for (let y = 24; y < size - 24; y += 22) {
      aCtx.fillStyle = 'rgba(0,0,0,0.18)';
      aCtx.fillRect(24, y, size - 48, 8);
      hCtx.fillStyle = '#a8a8a8';
      hCtx.fillRect(24, y, size - 48, 8);
    }
  } else if (kind === 'concrete' || kind === 'sandstone' || kind === 'cliffRock' || kind === 'asphalt') {
    const speckleCount = kind === 'asphalt' ? 520 : 380;
    for (let i = 0; i < speckleCount; i++) {
      const px = hash2(i, 1) * size;
      const py = hash2(i, 2) * size;
      const r = 1.5 + hash2(i, 3) * (kind === 'cliffRock' ? 9 : 4);
      const light = hash2(i, 4) > 0.5;
      aCtx.fillStyle = light ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
      aCtx.fillRect(px, py, r, r);
      hCtx.fillStyle = light ? '#9a9a9a' : '#6a6a6a';
      hCtx.fillRect(px, py, r, r);
    }
    if (kind === 'concrete') {
      // Crisp industrial expansion seams on factory floor/walls
      aCtx.strokeStyle = 'rgba(15,23,42,0.16)';
      aCtx.lineWidth = 2;
      aCtx.strokeRect(1, 1, size - 2, size - 2);
    }
  } else if (kind === 'satinFabric' || kind === 'hexArmor' || kind === 'carbon') {
    // Smooth low-frequency tactical weave/satin grain (zero harsh checkerboard pixelation!)
    for (let i = 0; i < 160; i++) {
      const px = hash2(i, 1) * size;
      const py = hash2(i, 2) * size;
      aCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.026)';
      aCtx.fillRect(px, py, 6, 3);
      hCtx.fillStyle = i % 2 === 0 ? '#868686' : '#7a7a7a';
      hCtx.fillRect(px, py, 6, 3);
    }
  } else if (kind === 'windowGlass') {
    const g = aCtx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, '#1e293b');
    g.addColorStop(0.5, '#334155');
    g.addColorStop(1, '#0f172a');
    aCtx.fillStyle = g;
    aCtx.fillRect(0, 0, size, size);
    aCtx.strokeStyle = '#111827';
    aCtx.lineWidth = 10;
    aCtx.strokeRect(5, 5, size - 10, size - 10);
    aCtx.beginPath();
    aCtx.moveTo(size / 2, 0);
    aCtx.lineTo(size / 2, size);
    aCtx.moveTo(0, size / 2);
    aCtx.lineTo(size, size / 2);
    aCtx.stroke();
  }

  const nCanvas = buildNormalCanvas(hCanvas, kind === 'satinFabric' || kind === 'hexArmor' || kind === 'carbon' ? 0.55 : 2.1);

  const map = new THREE.CanvasTexture(aCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const normalMap = new THREE.CanvasTexture(nCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(hCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, normalMap, bumpMap };
}

export function getPbrMaps(kind: TextureKind, baseHex: string, repeatX = 1, repeatY = 1): MapPair | null {
  const key = `${kind}:${baseHex}`;
  let base = cache.get(key);
  if (!base) {
    const created = buildTextures(kind, baseHex);
    if (!created) return null;
    base = created;
    cache.set(key, base);
  }
  if (repeatX === 1 && repeatY === 1) return base;

  const rKey = `${key}:${repeatX}x${repeatY}`;
  const hit = cache.get(rKey);
  if (hit) return hit;

  const cloneWithRepeat = (src: THREE.CanvasTexture, isColor = false) => {
    const t = src.clone();
    t.needsUpdate = true;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  const pair: MapPair = {
    map: cloneWithRepeat(base.map, true),
    normalMap: cloneWithRepeat(base.normalMap),
    bumpMap: cloneWithRepeat(base.bumpMap)
  };
  cache.set(rKey, pair);
  return pair;
}

/** Soft circular alpha sprite for muzzle/blast dust & ambient particles */
export function getSoftParticleTexture(): THREE.CanvasTexture | null {
  if (softParticleTex) return softParticleTex;
  const setup = createCanvas(64);
  if (!setup) return null;
  const [canvas, ctx] = setup;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.62)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  softParticleTex = new THREE.CanvasTexture(canvas);
  return softParticleTex;
}
