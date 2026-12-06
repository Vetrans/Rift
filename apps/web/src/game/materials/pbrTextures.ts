import * as THREE from 'three';

export type TextureKind =
  | 'concrete'
  | 'metalCrate'
  | 'sandstone'
  | 'carbon'
  | 'hexArmor'
  | 'asphalt'
  | 'woodPlanks'
  | 'cliffRock'
  | 'windowGlass';

const cache = new Map<
  string,
  { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; normalMap: THREE.CanvasTexture }
>();

function makeCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return [canvas, ctx];
}

function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function wrapTex(canvas: HTMLCanvasElement, repeatX: number, repeatY: number, srgb: boolean): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** Generate tangent-space normal map from grayscale height canvas using Sobel filter */
function buildNormalCanvas(heightCanvas: HTMLCanvasElement, strength = 2.6): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, w, h).data;

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d')!;
  const dst = oCtx.createImageData(w, h);

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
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

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst.data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      dst.data[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      dst.data[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      dst.data[idx + 3] = 255;
    }
  }
  oCtx.putImageData(dst, 0, 0);
  return out;
}

function buildTextures(kind: TextureKind, baseHex: string, repeatX = 1, repeatY = 1) {
  const size = 256;
  const albedoPair = makeCanvas(size);
  const bumpPair = makeCanvas(size);
  if (!albedoPair || !bumpPair) return null;

  const [aCanvas, aCtx] = albedoPair;
  const [bCanvas, bCtx] = bumpPair;
  const rng = seededRand(kind.length * 9173 + baseHex.charCodeAt(1) * 131 + repeatX * 17);

  aCtx.fillStyle = baseHex;
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  if (kind === 'woodPlanks') {
    const plankH = 32;
    for (let row = 0; row < size / plankH; row++) {
      const y = row * plankH;
      const tone = (rng() - 0.5) * 22;
      aCtx.fillStyle = tone > 0 ? `rgba(255,220,175,${0.08 + rng() * 0.08})` : `rgba(20,10,4,${0.12 + rng() * 0.1})`;
      aCtx.fillRect(0, y, size, plankH - 3);
      for (let g = 0; g < 12; g++) {
        const gy = y + 2 + rng() * (plankH - 6);
        aCtx.fillStyle = rng() > 0.5 ? 'rgba(35,16,5,0.22)' : 'rgba(255,220,175,0.08)';
        aCtx.fillRect(0, gy, size, 1 + rng() * 1.4);
        bCtx.fillStyle = rng() > 0.5 ? '#646464' : '#9c9c9c';
        bCtx.fillRect(0, gy, size, 1);
      }
      aCtx.fillStyle = 'rgba(14,7,2,0.75)';
      aCtx.fillRect(0, y + plankH - 3, size, 3);
      bCtx.fillStyle = '#181818';
      bCtx.fillRect(0, y + plankH - 3, size, 3);
      const jointX = ((row * 97) % 190) + 24;
      aCtx.fillRect(jointX, y, 2, plankH);
      bCtx.fillRect(jointX, y, 2, plankH);
    }
  } else if (kind === 'metalCrate') {
    for (let x = 0; x < size; x += 16) {
      const grad = aCtx.createLinearGradient(x, 0, x + 16, 0);
      grad.addColorStop(0, 'rgba(255,255,255,0.16)');
      grad.addColorStop(0.5, 'rgba(0,0,0,0.04)');
      grad.addColorStop(0.55, 'rgba(0,0,0,0.36)');
      grad.addColorStop(1, 'rgba(255,255,255,0.08)');
      aCtx.fillStyle = grad;
      aCtx.fillRect(x, 0, 16, size);
      bCtx.fillStyle = '#e0e0e0';
      bCtx.fillRect(x, 0, 7, size);
      bCtx.fillStyle = '#282828';
      bCtx.fillRect(x + 8, 0, 7, size);
    }
    for (let i = 0; i < 240; i++) {
      aCtx.fillStyle = rng() > 0.35 ? 'rgba(120,53,15,0.14)' : 'rgba(255,255,255,0.05)';
      aCtx.fillRect(rng() * size, rng() * size, 2 + rng() * 7, 1 + rng() * 4);
    }
    aCtx.fillStyle = 'rgba(0,0,0,0.42)';
    aCtx.fillRect(0, 0, size, 12);
    aCtx.fillRect(0, size - 12, size, 12);
  } else if (kind === 'cliffRock') {
    for (let i = 0; i < 900; i++) {
      const rx = rng() * size;
      const ry = rng() * size;
      const w = 4 + rng() * 20;
      const h = 3 + rng() * 12;
      const light = rng() > 0.48;
      aCtx.fillStyle = light ? 'rgba(225,220,210,0.1)' : 'rgba(15,12,10,0.22)';
      aCtx.fillRect(rx, ry, w, h);
      bCtx.fillStyle = light ? '#c2c2c2' : '#323232';
      bCtx.fillRect(rx, ry, w, h);
    }
  } else if (kind === 'concrete' || kind === 'asphalt') {
    for (let i = 0; i < 2200; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = 1 + rng() * 2.2;
      const light = rng() > 0.5;
      aCtx.fillStyle = light ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.11)';
      aCtx.fillRect(x, y, r, r);
      bCtx.fillStyle = light ? 'rgba(230,230,230,0.28)' : 'rgba(40,40,40,0.32)';
      bCtx.fillRect(x, y, r, r);
    }
    if (kind === 'concrete') {
      aCtx.strokeStyle = 'rgba(0,0,0,0.42)';
      aCtx.lineWidth = 2;
      bCtx.strokeStyle = '#1f1f1f';
      bCtx.lineWidth = 3;
      for (const px of [0, 128]) {
        for (const py of [0, 128]) {
          aCtx.strokeRect(px + 1, py + 1, 126, 126);
          bCtx.strokeRect(px + 1, py + 1, 126, 126);
        }
      }
    }
  } else if (kind === 'sandstone') {
    const rowH = 32;
    for (let row = 0; row < 8; row++) {
      const y = row * rowH;
      const offset = row % 2 === 0 ? 0 : 32;
      for (let col = -1; col < 5; col++) {
        const x = col * 64 + offset;
        aCtx.fillStyle = rng() > 0.5 ? 'rgba(255,236,200,0.1)' : 'rgba(65,36,12,0.14)';
        aCtx.fillRect(x + 2, y + 2, 60, rowH - 4);
        aCtx.strokeStyle = 'rgba(44,24,8,0.55)';
        aCtx.lineWidth = 2;
        aCtx.strokeRect(x, y, 64, rowH);
        bCtx.fillStyle = '#9a9a9a';
        bCtx.fillRect(x + 2, y + 2, 60, rowH - 4);
        bCtx.strokeStyle = '#181818';
        bCtx.lineWidth = 3;
        bCtx.strokeRect(x, y, 64, rowH);
      }
    }
  } else if (kind === 'windowGlass') {
    aCtx.fillStyle = '#1e293b';
    aCtx.fillRect(0, 0, size, size);
    const gl = aCtx.createLinearGradient(0, 0, size, size);
    gl.addColorStop(0, 'rgba(147,197,253,0.28)');
    gl.addColorStop(0.5, 'rgba(255,190,110,0.18)');
    gl.addColorStop(1, 'rgba(15,23,42,0.65)');
    aCtx.fillStyle = gl;
    aCtx.fillRect(10, 10, size - 20, size - 20);
    aCtx.fillStyle = '#3b2818';
    aCtx.fillRect(0, 0, size, 12);
    aCtx.fillRect(0, size - 12, size, 12);
    aCtx.fillRect(0, 0, 12, size);
    aCtx.fillRect(size - 12, 0, 12, size);
    aCtx.fillRect(size / 2 - 5, 0, 10, size);
    aCtx.fillRect(0, size / 2 - 5, size, 10);
  } else if (kind === 'carbon') {
    for (let y = 0; y < size; y += 8) {
      for (let x = 0; x < size; x += 8) {
        const alt = ((x + y) / 8) % 2 === 0;
        aCtx.fillStyle = alt ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.22)';
        aCtx.fillRect(x, y, 8, 4);
        bCtx.fillStyle = alt ? '#b8b8b8' : '#404040';
        bCtx.fillRect(x, y, 8, 4);
      }
    }
  } else if (kind === 'hexArmor') {
    aCtx.strokeStyle = 'rgba(255,255,255,0.12)';
    aCtx.lineWidth = 1.5;
    bCtx.strokeStyle = '#303030';
    bCtx.lineWidth = 2;
    const step = 14;
    for (let y = 0; y < size + step; y += step) {
      for (let x = 0; x < size + step; x += step) {
        const ox = x + ((Math.floor(y / step) % 2) * step) / 2;
        aCtx.strokeRect(ox, y, step - 3, step - 3);
        bCtx.strokeRect(ox, y, step - 3, step - 3);
      }
    }
  }

  const nCanvas = buildNormalCanvas(bCanvas, kind === 'metalCrate' ? 3.2 : 2.4);

  return {
    map: wrapTex(aCanvas, repeatX, repeatY, true),
    bumpMap: wrapTex(bCanvas, repeatX, repeatY, false),
    normalMap: wrapTex(nCanvas, repeatX, repeatY, false)
  };
}

export function getPbrMaps(
  kind: TextureKind,
  baseHex: string,
  repeatX = 1,
  repeatY = 1
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; normalMap: THREE.CanvasTexture } | null {
  const key = `${kind}:${baseHex}:${repeatX}:${repeatY}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const built = buildTextures(kind, baseHex, repeatX, repeatY);
  if (built) cache.set(key, built);
  return built;
}

let softParticleTex: THREE.CanvasTexture | null = null;
export function getSoftParticleTexture(): THREE.CanvasTexture | null {
  if (softParticleTex) return softParticleTex;
  const pair = makeCanvas(64);
  if (!pair) return null;
  const [canvas, ctx] = pair;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.65)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  softParticleTex = new THREE.CanvasTexture(canvas);
  softParticleTex.needsUpdate = true;
  return softParticleTex;
}
