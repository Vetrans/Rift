import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PUBLIC_ASSETS = path.join(ROOT, 'apps', 'web', 'public', 'assets');
const OVERRIDES_TS = path.join(ROOT, 'packages', 'shared', 'src', 'catalog', 'blenderOverrides.ts');

const KNOWN_MATERIALS = new Set([
  'concrete',
  'metal',
  'wood',
  'crate',
  'sandstone',
  'brick',
  'hedge',
  'limestone',
  'tarp',
  'terracotta'
]);

/** Pure Node.js binary .glb parser: extracts JSON + BIN chunks */
export function parseGlbBuffer(buf) {
  if (buf.byteLength < 12) throw new Error('GLB too short');
  const magic = buf.readUInt32LE(0);
  if (magic !== 0x46546c67) throw new Error('Invalid GLB magic header');
  const version = buf.readUInt32LE(4);
  if (version !== 2) throw new Error(`Unsupported glTF version ${version}`);

  let offset = 12;
  let gltf = null;
  let bin = Buffer.alloc(0);

  while (offset + 8 <= buf.byteLength) {
    const chunkLen = buf.readUInt32LE(offset);
    const chunkType = buf.readUInt32LE(offset + 4);
    const start = offset + 8;
    const end = start + chunkLen;
    if (end > buf.byteLength) break;
    if (chunkType === 0x4e4f534a) {
      gltf = JSON.parse(buf.subarray(start, end).toString('utf8'));
    } else if (chunkType === 0x004e4942) {
      bin = buf.subarray(start, end);
    }
    offset = end;
  }

  if (!gltf) throw new Error('Missing JSON chunk in GLB');
  return { gltf, bin };
}

function mulMat4(a, b) {
  const out = new Float64Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[0 * 4 + r] * b[c * 4 + 0] +
        a[1 * 4 + r] * b[c * 4 + 1] +
        a[2 * 4 + r] * b[c * 4 + 2] +
        a[3 * 4 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

function nodeLocalMat4(node) {
  if (Array.isArray(node.matrix) && node.matrix.length === 16) {
    return Float64Array.from(node.matrix);
  }
  const [tx, ty, tz] = node.translation ?? [0, 0, 0];
  const [qx, qy, qz, qw] = node.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];

  const x2 = qx + qx;
  const y2 = qy + qy;
  const z2 = qz + qz;
  const xx = qx * x2;
  const xy = qx * y2;
  const xz = qx * z2;
  const yy = qy * y2;
  const yz = qy * z2;
  const zz = qz * z2;
  const wx = qw * x2;
  const wy = qw * y2;
  const wz = qw * z2;

  return Float64Array.from([
    (1 - (yy + zz)) * sx,
    (xy + wz) * sx,
    (xz - wy) * sx,
    0,
    (xy - wz) * sy,
    (1 - (xx + zz)) * sy,
    (yz + wx) * sy,
    0,
    (xz + wy) * sz,
    (yz - wx) * sz,
    (1 - (xx + yy)) * sz,
    0,
    tx,
    ty,
    tz,
    1
  ]);
}

function transformPoint(m, x, y, z) {
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14]
  ];
}

function readPositionVertices(gltf, bin, accessorIndex) {
  const acc = gltf.accessors?.[accessorIndex];
  if (!acc || acc.type !== 'VEC3' || acc.componentType !== 5126) return null;
  if (acc.bufferView === undefined) {
    if (Array.isArray(acc.min) && Array.isArray(acc.max)) {
      const [x0, y0, z0] = acc.min;
      const [x1, y1, z1] = acc.max;
      return [
        [x0, y0, z0],
        [x1, y0, z0],
        [x0, y1, z0],
        [x1, y1, z0],
        [x0, y0, z1],
        [x1, y0, z1],
        [x0, y1, z1],
        [x1, y1, z1]
      ];
    }
    return null;
  }
  const bv = gltf.bufferViews[acc.bufferView];
  if (!bv || (bv.buffer ?? 0) !== 0) return null;
  const stride = bv.byteStride && bv.byteStride >= 12 ? bv.byteStride : 12;
  const baseOffset = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  const verts = [];
  for (let i = 0; i < acc.count; i++) {
    const off = baseOffset + i * stride;
    if (off + 12 > bin.byteLength) break;
    verts.push([bin.readFloatLE(off), bin.readFloatLE(off + 4), bin.readFloatLE(off + 8)]);
  }
  return verts;
}

/** Extract `COL_*` AABB colliders + `SPAWN_*` spawn points from a map GLB buffer */
export function extractMapDataFromGlb(buf) {
  const { gltf, bin } = parseGlbBuffer(buf);
  const nodes = gltf.nodes ?? [];
  const colliders = [];
  const spawns = { alpha: [], bravo: [], ffa: [] };

  const parentWorld = Float64Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const roots = gltf.scenes?.[gltf.scene ?? 0]?.nodes ?? nodes.map((_, i) => i);

  function walk(nodeIdx, parentMat) {
    const node = nodes[nodeIdx];
    if (!node) return;
    const world = mulMat4(parentMat, nodeLocalMat4(node));
    const name = String(node.name ?? '');

    if (name.startsWith('COL_') && node.mesh !== undefined) {
      const mesh = gltf.meshes?.[node.mesh];
      let minX = Infinity;
      let minY = Infinity;
      let minZ = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      let maxZ = -Infinity;
      let hasVerts = false;

      for (const prim of mesh?.primitives ?? []) {
        const posAcc = prim.attributes?.POSITION;
        if (posAcc === undefined) continue;
        const pts = readPositionVertices(gltf, bin, posAcc);
        if (!pts) continue;
        for (const [vx, vy, vz] of pts) {
          const [wx, wy, wz] = transformPoint(world, vx, vy, vz);
          minX = Math.min(minX, wx);
          minY = Math.min(minY, wy);
          minZ = Math.min(minZ, wz);
          maxX = Math.max(maxX, wx);
          maxY = Math.max(maxY, wy);
          maxZ = Math.max(maxZ, wz);
          hasVerts = true;
        }
      }

      if (hasVerts) {
        const tokens = name.slice(4).toLowerCase().split('_');
        const matToken = tokens.find((t) => KNOWN_MATERIALS.has(t)) ?? 'concrete';
        const isRamp = tokens.includes('ramp');
        const rampDir = tokens.find((t) => t === '+x' || t === '-x' || t === '+z' || t === '-z') ?? '+x';
        const round3 = (n) => Math.round(n * 1000) / 1000;
        colliders.push({
          id: name.toLowerCase(),
          kind: isRamp ? 'ramp' : 'box',
          min: { x: round3(minX), y: round3(minY), z: round3(minZ) },
          max: { x: round3(maxX), y: round3(maxY), z: round3(maxZ) },
          ...(isRamp ? { rampDir } : {}),
          material: matToken
        });
      }
    } else if (name.startsWith('SPAWN_')) {
      const upper = name.toUpperCase();
      const bucket = upper.startsWith('SPAWN_ALPHA')
        ? 'alpha'
        : upper.startsWith('SPAWN_BRAVO')
          ? 'bravo'
          : upper.startsWith('SPAWN_FFA')
            ? 'ffa'
            : null;
      if (bucket) {
        // World forward direction of local -Z axis
        const fx = -world[8];
        const fz = -world[10];
        const yaw = Math.atan2(-fx, -fz);
        spawns[bucket].push({
          id: name.toLowerCase(),
          pos: {
            x: Math.round(world[12] * 1000) / 1000,
            y: Math.round(world[13] * 1000) / 1000,
            z: Math.round(world[14] * 1000) / 1000
          },
          yaw: Math.round(yaw * 10000) / 10000
        });
      }
    }

    for (const c of node.children ?? []) walk(c, world);
  }

  for (const r of roots) walk(r, parentWorld);
  return { colliders, spawns };
}

function scanAssetFiles(dir, exts) {
  if (!fs.existsSync(dir)) return {};
  const map = {};
  for (const entry of fs.readdirSync(dir)) {
    const ext = path.extname(entry).toLowerCase();
    if (!exts.includes(ext)) continue;
    const base = path.basename(entry, ext).toLowerCase();
    map[base] = entry;
  }
  return map;
}

export function syncAssets({ writeFiles = true } = {}) {
  const weapons = {};
  for (const [k, file] of Object.entries(scanAssetFiles(path.join(PUBLIC_ASSETS, 'models', 'weapons'), ['.glb', '.gltf']))) {
    weapons[k] = `/assets/models/weapons/${file}`;
  }
  const melee = {};
  for (const [k, file] of Object.entries(scanAssetFiles(path.join(PUBLIC_ASSETS, 'models', 'melee'), ['.glb', '.gltf']))) {
    melee[k] = `/assets/models/melee/${file}`;
  }
  const characters = {};
  for (const [k, file] of Object.entries(scanAssetFiles(path.join(PUBLIC_ASSETS, 'models', 'characters'), ['.glb', '.gltf']))) {
    characters[k] = `/assets/models/characters/${file}`;
  }
  const maps = {};
  const mapOverrides = {};
  for (const [k, file] of Object.entries(scanAssetFiles(path.join(PUBLIC_ASSETS, 'models', 'maps'), ['.glb', '.gltf']))) {
    maps[k] = `/assets/models/maps/${file}`;
    if (file.toLowerCase().endsWith('.glb')) {
      try {
        const extracted = extractMapDataFromGlb(fs.readFileSync(path.join(PUBLIC_ASSETS, 'models', 'maps', file)));
        const hasCols = extracted.colliders.length > 0;
        const hasSpawns =
          extracted.spawns.alpha.length > 0 || extracted.spawns.bravo.length > 0 || extracted.spawns.ffa.length > 0;
        if (hasCols || hasSpawns) {
          mapOverrides[k] = {
            ...(hasCols ? { colliders: extracted.colliders } : {}),
            ...(hasSpawns ? { spawns: extracted.spawns } : {})
          };
        }
      } catch (err) {
        console.warn(`[sync:assets] Skipping map collider extraction for ${file}:`, err.message);
      }
    }
  }
  const skins = {};
  for (const [k, file] of Object.entries(scanAssetFiles(path.join(PUBLIC_ASSETS, 'textures', 'skins'), ['.png', '.jpg', '.jpeg', '.webp']))) {
    skins[k] = `/assets/textures/skins/${file}`;
  }

  const manifest = {
    version: 1,
    generatedAt: new Date().toISOString(),
    weapons,
    melee,
    characters,
    maps,
    skins
  };

  if (writeFiles) {
    fs.mkdirSync(PUBLIC_ASSETS, { recursive: true });
    fs.writeFileSync(path.join(PUBLIC_ASSETS, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
    const tsContent = `import type { AABBCollider, MapId, SpawnPoint } from '../types.js';

export interface BlenderMapOverride {
  colliders?: AABBCollider[];
  spawns?: {
    alpha?: SpawnPoint[];
    bravo?: SpawnPoint[];
    ffa?: SpawnPoint[];
  };
}

/**
 * Populated automatically by \`npm run sync:assets\` whenever \`.glb\` map files
 * in \`apps/web/public/assets/models/maps/\` contain \`COL_*\` collision volumes
 * or \`SPAWN_ALPHA_*\` / \`SPAWN_BRAVO_*\` / \`SPAWN_FFA_*\` Empty markers.
 */
export const BLENDER_MAP_OVERRIDES: Partial<Record<MapId, BlenderMapOverride>> = ${JSON.stringify(mapOverrides, null, 2)};
`;
    fs.writeFileSync(OVERRIDES_TS, tsContent, 'utf8');
  }

  return { manifest, mapOverrides };
}

/** Build a valid minimal binary .glb containing unit box geometry for starter templates or tests */
export function buildBoxGlb(boxes) {
  const positions = [];
  const indices = [];
  let vertOffset = 0;

  for (const b of boxes) {
    const [x0, y0, z0] = b.min;
    const [x1, y1, z1] = b.max;
    const corners = [
      [x0, y0, z0],
      [x1, y0, z0],
      [x1, y1, z0],
      [x0, y1, z0],
      [x0, y0, z1],
      [x1, y0, z1],
      [x1, y1, z1],
      [x0, y1, z1]
    ];
    for (const c of corners) positions.push(...c);
    const tris = [
      0, 1, 2, 0, 2, 3,
      4, 6, 5, 4, 7, 6,
      0, 4, 5, 0, 5, 1,
      3, 2, 6, 3, 6, 7,
      0, 3, 7, 0, 7, 4,
      1, 5, 6, 1, 6, 2
    ];
    for (const t of tris) indices.push(vertOffset + t);
    vertOffset += 8;
  }

  const posBuf = Buffer.alloc(positions.length * 4);
  positions.forEach((v, i) => posBuf.writeFloatLE(v, i * 4));
  const idxBuf = Buffer.alloc(indices.length * 2);
  indices.forEach((v, i) => idxBuf.writeUInt16LE(v, i * 2));
  const idxPad = (4 - (idxBuf.byteLength % 4)) % 4;
  const binRaw = Buffer.concat([posBuf, idxBuf, Buffer.alloc(idxPad)]);

  const accessors = [];
  const bufferViews = [];
  const meshes = [];
  const nodes = [];

  boxes.forEach((b, i) => {
    const pOffset = i * 8 * 12;
    const iOffset = posBuf.byteLength + i * 36 * 2;
    bufferViews.push(
      { buffer: 0, byteOffset: pOffset, byteLength: 8 * 12 },
      { buffer: 0, byteOffset: iOffset, byteLength: 36 * 2 }
    );
    accessors.push(
      {
        bufferView: i * 2,
        componentType: 5126,
        count: 8,
        type: 'VEC3',
        min: b.min,
        max: b.max
      },
      {
        bufferView: i * 2 + 1,
        componentType: 5123,
        count: 36,
        type: 'SCALAR'
      }
    );
    meshes.push({ primitives: [{ attributes: { POSITION: i * 2 }, indices: i * 2 + 1 }] });
    nodes.push({ name: b.name, mesh: i });
  });

  const jsonObj = {
    asset: { version: '2.0', generator: 'RIFT Blender Starter Generator' },
    scene: 0,
    scenes: [{ nodes: nodes.map((_, i) => i) }],
    nodes,
    meshes,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binRaw.byteLength }]
  };

  const jsonStr = JSON.stringify(jsonObj);
  const jsonPad = (4 - (Buffer.byteLength(jsonStr, 'utf8') % 4)) % 4;
  const jsonChunk = Buffer.concat([Buffer.from(jsonStr, 'utf8'), Buffer.alloc(jsonPad, 0x20)]);

  const totalLen = 12 + 8 + jsonChunk.byteLength + 8 + binRaw.byteLength;
  const out = Buffer.alloc(totalLen);
  out.writeUInt32LE(0x46546c67, 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(totalLen, 8);
  out.writeUInt32LE(jsonChunk.byteLength, 12);
  out.writeUInt32LE(0x4e4f534a, 16);
  jsonChunk.copy(out, 20);
  const binHdrOff = 20 + jsonChunk.byteLength;
  out.writeUInt32LE(binRaw.byteLength, binHdrOff);
  out.writeUInt32LE(0x004e4942, binHdrOff + 4);
  binRaw.copy(out, binHdrOff + 8);
  return out;
}

/** Export reference starter .glb files from @rift/shared MAPS so Blender artists can import exact 1:1 scale layouts */
export async function exportStarterGlbs() {
  const distMapsPath = path.join(ROOT, 'packages', 'shared', 'dist', 'catalog', 'maps.js');
  if (!fs.existsSync(distMapsPath)) return [];
  const { MAPS } = await import(new URL(`file://${distMapsPath.replace(/\\/g, '/')}`).href);
  const starterDir = path.join(PUBLIC_ASSETS, 'blender_starters');
  fs.mkdirSync(starterDir, { recursive: true });
  const written = [];
  for (const [mapId, mapDef] of Object.entries(MAPS)) {
    const boxes = mapDef.colliders
      .filter((c) => c.kind === 'box')
      .map((c) => ({
        name: `COL_${c.material}_${c.id.replace(/^COL_/i, '')}`,
        min: [c.min.x, c.min.y, c.min.z],
        max: [c.max.x, c.max.y, c.max.z]
      }));
    const glb = buildBoxGlb(boxes);
    const outPath = path.join(starterDir, `${mapId}_starter.glb`);
    fs.writeFileSync(outPath, glb);
    written.push(outPath);
  }
  return written;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { manifest, mapOverrides } = syncAssets({ writeFiles: true });
  await exportStarterGlbs();
  console.log('[sync:assets] Updated manifest:', {
    weapons: Object.keys(manifest.weapons).length,
    melee: Object.keys(manifest.melee).length,
    characters: Object.keys(manifest.characters).length,
    maps: Object.keys(manifest.maps).length,
    skins: Object.keys(manifest.skins).length,
    mapColliderOverrides: Object.keys(mapOverrides)
  });
}
