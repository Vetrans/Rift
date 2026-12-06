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

const cache = new Map<string, { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture }>();
const skinCache = new Map<string, THREE.CanvasTexture>();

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

function buildTextures(kind: TextureKind, baseHex: string, repeatX = 1, repeatY = 1) {
  const size = 512;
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
    const plankH = 64;
    for (let row = 0; row < size / plankH; row++) {
      const y = row * plankH;
      const tone = (rng() - 0.5) * 24;
      aCtx.fillStyle = tone > 0 ? `rgba(255,215,170,${0.08 + rng() * 0.08})` : `rgba(25,12,4,${0.12 + rng() * 0.1})`;
      aCtx.fillRect(0, y, size, plankH - 4);
      // Organic grain lines
      for (let g = 0; g < 26; g++) {
        const gy = y + 4 + rng() * (plankH - 10);
        aCtx.fillStyle = rng() > 0.5 ? 'rgba(35,16,5,0.22)' : 'rgba(255,220,175,0.08)';
        aCtx.fillRect(0, gy, size, 1 + rng() * 2.2);
        bCtx.fillStyle = rng() > 0.5 ? '#666666' : '#9c9c9c';
        bCtx.fillRect(0, gy, size, 1.5);
      }
      // Deep plank gap seam
      aCtx.fillStyle = 'rgba(18,8,2,0.72)';
      aCtx.fillRect(0, y + plankH - 5, size, 5);
      bCtx.fillStyle = '#181818';
      bCtx.fillRect(0, y + plankH - 5, size, 5);
      // Vertical joint & nail heads
      const jointX = ((row * 193) % 380) + 48;
      aCtx.fillRect(jointX, y, 4, plankH);
      bCtx.fillRect(jointX, y, 4, plankH);
      for (const nx of [jointX - 10, jointX + 12, 20, size - 20]) {
        aCtx.fillStyle = '#1e140c';
        aCtx.beginPath();
        aCtx.arc(nx, y + 16, 2.5, 0, Math.PI * 2);
        aCtx.arc(nx, y + plankH - 16, 2.5, 0, Math.PI * 2);
        aCtx.fill();
      }
    }
  } else if (kind === 'metalCrate') {
    for (let x = 0; x < size; x += 32) {
      const grad = aCtx.createLinearGradient(x, 0, x + 32, 0);
      grad.addColorStop(0, 'rgba(255,255,255,0.14)');
      grad.addColorStop(0.45, 'rgba(0,0,0,0.04)');
      grad.addColorStop(0.55, 'rgba(0,0,0,0.34)');
      grad.addColorStop(1, 'rgba(255,255,255,0.08)');
      aCtx.fillStyle = grad;
      aCtx.fillRect(x, 0, 32, size);

      bCtx.fillStyle = '#dcdcdc';
      bCtx.fillRect(x, 0, 14, size);
      bCtx.fillStyle = '#2c2c2c';
      bCtx.fillRect(x + 16, 0, 14, size);
    }
    // Weathered rust & edge grime
    for (let i = 0; i < 420; i++) {
      const rx = rng() * size;
      const ry = rng() * size;
      aCtx.fillStyle = rng() > 0.35 ? 'rgba(120,53,15,0.16)' : 'rgba(255,255,255,0.06)';
      aCtx.fillRect(rx, ry, 2 + rng() * 12, 2 + rng() * 6);
    }
    // Heavy perimeter structural steel frame + bottom AO
    aCtx.fillStyle = 'rgba(0,0,0,0.42)';
    aCtx.fillRect(0, 0, size, 24);
    aCtx.fillRect(0, size - 24, size, 24);
  } else if (kind === 'cliffRock') {
    for (let i = 0; i < 1600; i++) {
      const rx = rng() * size;
      const ry = rng() * size;
      const w = 6 + rng() * 34;
      const h = 4 + rng() * 20;
      const light = rng() > 0.48;
      aCtx.fillStyle = light ? 'rgba(220,215,205,0.1)' : 'rgba(15,12,10,0.22)';
      aCtx.fillRect(rx, ry, w, h);
      bCtx.fillStyle = light ? '#c0c0c0' : '#353535';
      bCtx.fillRect(rx, ry, w, h);
    }
    // Strata cracks
    aCtx.strokeStyle = 'rgba(10,10,12,0.5)';
    bCtx.strokeStyle = '#141414';
    for (let c = 0; c < 18; c++) {
      aCtx.lineWidth = 2 + rng() * 3;
      bCtx.lineWidth = 4;
      const y = rng() * size;
      aCtx.beginPath();
      bCtx.beginPath();
      aCtx.moveTo(0, y);
      bCtx.moveTo(0, y);
      for (let x = 32; x <= size; x += 32) {
        const dy = y + (rng() - 0.5) * 28;
        aCtx.lineTo(x, dy);
        bCtx.lineTo(x, dy);
      }
      aCtx.stroke();
      bCtx.stroke();
    }
  } else if (kind === 'concrete' || kind === 'asphalt') {
    for (let i = 0; i < 3600; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = 1 + rng() * 3.5;
      const light = rng() > 0.5;
      aCtx.fillStyle = light ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.11)';
      aCtx.fillRect(x, y, r, r);
      bCtx.fillStyle = light ? 'rgba(235,235,235,0.28)' : 'rgba(40,40,40,0.32)';
      bCtx.fillRect(x, y, r, r);
    }
    if (kind === 'concrete') {
      aCtx.strokeStyle = 'rgba(0,0,0,0.45)';
      aCtx.lineWidth = 3;
      bCtx.strokeStyle = '#1f1f1f';
      bCtx.lineWidth = 4;
      for (const px of [0, 256]) {
        for (const py of [0, 256]) {
          aCtx.strokeRect(px + 2, py + 2, 252, 252);
          bCtx.strokeRect(px + 2, py + 2, 252, 252);
        }
      }
      // Subtle ambient occlusion near ground
      const ao = aCtx.createLinearGradient(0, size - 80, 0, size);
      ao.addColorStop(0, 'rgba(0,0,0,0)');
      ao.addColorStop(1, 'rgba(0,0,0,0.28)');
      aCtx.fillStyle = ao;
      aCtx.fillRect(0, size - 80, size, 80);
    }
  } else if (kind === 'sandstone') {
    const rowH = 64;
    for (let row = 0; row < 8; row++) {
      const y = row * rowH;
      const offset = row % 2 === 0 ? 0 : 64;
      for (let col = -1; col < 5; col++) {
        const x = col * 128 + offset;
        aCtx.fillStyle = rng() > 0.5 ? 'rgba(255,236,200,0.1)' : 'rgba(65,36,12,0.14)';
        aCtx.fillRect(x + 4, y + 4, 120, rowH - 8);
        aCtx.strokeStyle = 'rgba(44,24,8,0.55)';
        aCtx.lineWidth = 4;
        aCtx.strokeRect(x, y, 128, rowH);
        bCtx.fillStyle = '#9a9a9a';
        bCtx.fillRect(x + 4, y + 4, 120, rowH - 8);
        bCtx.strokeStyle = '#181818';
        bCtx.lineWidth = 5;
        bCtx.strokeRect(x, y, 128, rowH);
      }
    }
    for (let i = 0; i < 2200; i++) {
      aCtx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(38,20,6,0.09)';
      aCtx.fillRect(rng() * size, rng() * size, 2.5, 2.5);
    }
  } else if (kind === 'windowGlass') {
    aCtx.fillStyle = '#243447';
    aCtx.fillRect(0, 0, size, size);
    const gl = aCtx.createLinearGradient(0, 0, size, size);
    gl.addColorStop(0, 'rgba(147,197,253,0.28)');
    gl.addColorStop(0.5, 'rgba(255,190,110,0.16)');
    gl.addColorStop(1, 'rgba(15,23,42,0.55)');
    aCtx.fillStyle = gl;
    aCtx.fillRect(16, 16, size - 32, size - 32);
    // Wooden window mullions
    aCtx.fillStyle = '#3b2818';
    aCtx.fillRect(0, 0, size, 22);
    aCtx.fillRect(0, size - 22, size, 22);
    aCtx.fillRect(0, 0, 22, size);
    aCtx.fillRect(size - 22, 0, 22, size);
    aCtx.fillRect(size / 2 - 10, 0, 20, size);
    aCtx.fillRect(0, size / 2 - 10, size, 20);
  } else if (kind === 'carbon') {
    for (let y = 0; y < size; y += 16) {
      for (let x = 0; x < size; x += 16) {
        const alt = ((x + y) / 16) % 2 === 0;
        aCtx.fillStyle = alt ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.22)';
        aCtx.fillRect(x, y, 16, 8);
        bCtx.fillStyle = alt ? '#b8b8b8' : '#404040';
        bCtx.fillRect(x, y, 16, 8);
      }
    }
  } else if (kind === 'hexArmor') {
    aCtx.strokeStyle = 'rgba(255,255,255,0.12)';
    aCtx.lineWidth = 2;
    bCtx.strokeStyle = '#303030';
    bCtx.lineWidth = 3;
    const step = 24;
    for (let y = 0; y < size + step; y += step) {
      for (let x = 0; x < size + step; x += step) {
        const ox = x + ((Math.floor(y / step) % 2) * step) / 2;
        aCtx.strokeRect(ox, y, step - 5, step - 5);
        bCtx.strokeRect(ox, y, step - 5, step - 5);
      }
    }
  }

  return {
    map: wrapTex(aCanvas, repeatX, repeatY, true),
    bumpMap: wrapTex(bCanvas, repeatX, repeatY, false)
  };
}

export function getPbrMaps(
  kind: TextureKind,
  baseHex: string,
  repeatX = 1,
  repeatY = 1
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null {
  const key = `${kind}:${baseHex}:${repeatX}:${repeatY}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const built = buildTextures(kind, baseHex, repeatX, repeatY);
  if (built) cache.set(key, built);
  return built;
}

export function getWeaponSkinTexture(skinId: string, primaryHex: string, accentHex: string): THREE.CanvasTexture | null {
  const key = `${skinId}:${primaryHex}:${accentHex}`;
  const cached = skinCache.get(key);
  if (cached) return cached;
  const pair = makeCanvas(256);
  if (!pair) return null;
  const [canvas, ctx] = pair;

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, primaryHex);
  grad.addColorStop(1, accentHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  if (skinId.includes('vaporwave') || skinId.includes('neon') || skinId.includes('cyber')) {
    // Cyber grid / diagonal tech pattern matching Deadshot's magenta/purple grid skins
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 256; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
  } else {
    // Tactical brushed anodized finish + subtle tiger stripes
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let i = -128; i < 384; i += 28) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 12, 0);
      ctx.lineTo(i + 96, 256);
      ctx.lineTo(i + 84, 256);
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = wrapTex(canvas, 1, 1, true);
  skinCache.set(key, tex);
  return tex;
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
