import * as THREE from 'three';

type TextureKind = 'concrete' | 'metalCrate' | 'sandstone' | 'carbon' | 'hexArmor' | 'asphalt';

const cache = new Map<string, { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture }>();

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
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

function buildTextures(kind: TextureKind, baseHex: string, repeatX = 1, repeatY = 1) {
  const size = 256;
  const albedoPair = makeCanvas(size);
  const bumpPair = makeCanvas(size);
  if (!albedoPair || !bumpPair) return null;

  const [aCanvas, aCtx] = albedoPair;
  const [bCanvas, bCtx] = bumpPair;
  const rng = seededRand(kind.length * 9173 + baseHex.charCodeAt(1) * 131);

  aCtx.fillStyle = baseHex;
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  if (kind === 'concrete' || kind === 'asphalt') {
    for (let i = 0; i < 1800; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = 1 + rng() * 2.4;
      const light = rng() > 0.5;
      aCtx.fillStyle = light ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.07)';
      aCtx.fillRect(x, y, r, r);
      bCtx.fillStyle = light ? 'rgba(220,220,220,0.22)' : 'rgba(55,55,55,0.24)';
      bCtx.fillRect(x, y, r, r);
    }
    if (kind === 'concrete') {
      // Architectural panel seams
      aCtx.strokeStyle = 'rgba(0,0,0,0.28)';
      aCtx.lineWidth = 2;
      bCtx.strokeStyle = '#262626';
      bCtx.lineWidth = 3;
      for (const pos of [0, 128]) {
        aCtx.strokeRect(pos + 2, 2, 124, 124);
        aCtx.strokeRect(pos + 2, 130, 124, 124);
        bCtx.strokeRect(pos + 2, 2, 124, 124);
        bCtx.strokeRect(pos + 2, 130, 124, 124);
      }
      // Corner rivets
      aCtx.fillStyle = 'rgba(255,255,255,0.16)';
      for (const rx of [10, 118, 138, 246]) {
        for (const ry of [10, 118, 138, 246]) {
          aCtx.fillRect(rx - 2, ry - 2, 4, 4);
        }
      }
    }
  } else if (kind === 'metalCrate') {
    // Corrugated steel shipping container ribs + subtle brushed grain
    for (let x = 0; x < size; x += 24) {
      aCtx.fillStyle = 'rgba(255,255,255,0.08)';
      aCtx.fillRect(x, 0, 10, size);
      aCtx.fillStyle = 'rgba(0,0,0,0.22)';
      aCtx.fillRect(x + 12, 0, 10, size);
      bCtx.fillStyle = '#c8c8c8';
      bCtx.fillRect(x, 0, 10, size);
      bCtx.fillStyle = '#383838';
      bCtx.fillRect(x + 12, 0, 10, size);
    }
    // Top & bottom frame borders
    aCtx.fillStyle = 'rgba(0,0,0,0.32)';
    aCtx.fillRect(0, 0, size, 16);
    aCtx.fillRect(0, size - 16, size, 16);
  } else if (kind === 'sandstone') {
    const rowH = 64;
    for (let row = 0; row < 4; row++) {
      const y = row * rowH;
      const offset = row % 2 === 0 ? 0 : 64;
      for (let col = -1; col < 3; col++) {
        const x = col * 128 + offset;
        const shade = rng() > 0.5 ? 'rgba(255,244,214,0.06)' : 'rgba(60,34,14,0.08)';
        aCtx.fillStyle = shade;
        aCtx.fillRect(x + 3, y + 3, 122, rowH - 6);
        aCtx.strokeStyle = 'rgba(42,24,10,0.32)';
        aCtx.lineWidth = 3;
        aCtx.strokeRect(x, y, 128, rowH);
        bCtx.strokeStyle = '#222222';
        bCtx.lineWidth = 4;
        bCtx.strokeRect(x, y, 128, rowH);
      }
    }
    for (let i = 0; i < 1200; i++) {
      const x = rng() * size;
      const y = rng() * size;
      aCtx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(40,20,5,0.06)';
      aCtx.fillRect(x, y, 2, 2);
    }
  } else if (kind === 'carbon') {
    for (let y = 0; y < size; y += 16) {
      for (let x = 0; x < size; x += 16) {
        const alt = ((x + y) / 16) % 2 === 0;
        aCtx.fillStyle = alt ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.18)';
        aCtx.fillRect(x, y, 16, 8);
        bCtx.fillStyle = alt ? '#b0b0b0' : '#4a4a4a';
        bCtx.fillRect(x, y, 16, 8);
      }
    }
  } else if (kind === 'hexArmor') {
    aCtx.strokeStyle = 'rgba(255,255,255,0.09)';
    aCtx.lineWidth = 1.5;
    bCtx.strokeStyle = '#3c3c3c';
    bCtx.lineWidth = 2;
    const step = 20;
    for (let y = 0; y < size + step; y += step) {
      for (let x = 0; x < size + step; x += step) {
        const ox = x + ((Math.floor(y / step) % 2) * step) / 2;
        aCtx.strokeRect(ox, y, step - 4, step - 4);
        bCtx.strokeRect(ox, y, step - 4, step - 4);
      }
    }
  }

  const wrap = (canvas: HTMLCanvasElement, srgb: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: wrap(aCanvas, true),
    bumpMap: wrap(bCanvas, false)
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
