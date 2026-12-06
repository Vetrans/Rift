import type { GameMode, MapDef, PlayerSimState, SpawnPoint, TeamId, Vec3 } from '../types.js';
import { getPlayerEyeHeight } from './movement.js';

export interface RaycastPlayerHit {
  playerId: string;
  dist: number;
  isHeadshot: boolean;
  hitPos: Vec3;
}

export interface RaycastResult {
  mapDist: number;
  mapHitPos: Vec3 | null;
  playerHit: RaycastPlayerHit | null;
}

export function raycastAABB(origin: Vec3, dir: Vec3, maxDist: number, min: Vec3, max: Vec3): number | null {
  let tmin = 0;
  let tmax = maxDist;

  const axes: Array<['x' | 'y' | 'z']> = [['x'], ['y'], ['z']];
  for (const [axis] of axes) {
    const o = origin[axis];
    const d = dir[axis];
    const bmin = min[axis];
    const bmax = max[axis];
    if (Math.abs(d) < 1e-8) {
      if (o < bmin || o > bmax) return null;
    } else {
      let t1 = (bmin - o) / d;
      let t2 = (bmax - o) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
  }
  return tmin >= 0 && tmin <= maxDist ? tmin : null;
}

function raycastSphere(origin: Vec3, dir: Vec3, maxDist: number, center: Vec3, radius: number): number | null {
  const ocx = origin.x - center.x;
  const ocy = origin.y - center.y;
  const ocz = origin.z - center.z;
  const b = ocx * dir.x + ocy * dir.y + ocz * dir.z;
  const c = ocx * ocx + ocy * ocy + ocz * ocz - radius * radius;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  if (t >= 0 && t <= maxDist) return t;
  const t2 = -b + Math.sqrt(disc);
  if (t2 >= 0 && t2 <= maxDist && c <= 0) return 0;
  return null;
}

function raycastVerticalCylinder(
  origin: Vec3,
  dir: Vec3,
  maxDist: number,
  baseCenter: Vec3,
  height: number,
  radius: number
): number | null {
  const ox = origin.x - baseCenter.x;
  const oz = origin.z - baseCenter.z;
  const a = dir.x * dir.x + dir.z * dir.z;
  if (a < 1e-8) {
    if (ox * ox + oz * oz <= radius * radius && origin.y >= baseCenter.y && origin.y <= baseCenter.y + height) {
      return 0;
    }
    return null;
  }
  const b = ox * dir.x + oz * dir.z;
  const c = ox * ox + oz * oz - radius * radius;
  const disc = b * b - a * c;
  if (disc < 0) return null;
  const sqrtD = Math.sqrt(disc);
  for (const t of [(-b - sqrtD) / a, (-b + sqrtD) / a]) {
    if (t >= 0 && t <= maxDist) {
      const hy = origin.y + dir.y * t;
      if (hy >= baseCenter.y && hy <= baseCenter.y + height) {
        return t;
      }
    }
  }
  return null;
}

export function raycastMap(origin: Vec3, rawDir: Vec3, maxDist: number, map: MapDef): number {
  const len = Math.hypot(rawDir.x, rawDir.y, rawDir.z) || 1;
  const dir = { x: rawDir.x / len, y: rawDir.y / len, z: rawDir.z / len };
  let closest = maxDist;

  // Floor plane y = 0
  if (dir.y < -1e-6 && origin.y > 0) {
    const tFloor = -origin.y / dir.y;
    if (tFloor >= 0 && tFloor < closest) closest = tFloor;
  }

  for (const c of map.colliders) {
    if (c.kind === 'box') {
      const t = raycastAABB(origin, dir, closest, c.min, c.max);
      if (t !== null && t < closest) {
        closest = t;
      }
    } else {
      // Ramp wedge: sample along the AABB entry..exit span against the sloped surface height
      const tEnter = raycastAABB(origin, dir, closest, c.min, c.max);
      if (tEnter !== null) {
        const span = Math.min(closest - tEnter, Math.hypot(c.max.x - c.min.x, c.max.y - c.min.y, c.max.z - c.min.z));
        const steps = 12;
        for (let s = 0; s <= steps; s++) {
          const ts = tEnter + (span * s) / steps;
          if (ts >= closest) break;
          const px = origin.x + dir.x * ts;
          const py = origin.y + dir.y * ts;
          const pz = origin.z + dir.z * ts;
          if (px < c.min.x - 1e-4 || px > c.max.x + 1e-4 || pz < c.min.z - 1e-4 || pz > c.max.z + 1e-4) continue;
          let frac = 0;
          if (c.rampDir === '+x') frac = (px - c.min.x) / Math.max(0.001, c.max.x - c.min.x);
          else if (c.rampDir === '-x') frac = (c.max.x - px) / Math.max(0.001, c.max.x - c.min.x);
          else if (c.rampDir === '+z') frac = (pz - c.min.z) / Math.max(0.001, c.max.z - c.min.z);
          else if (c.rampDir === '-z') frac = (c.max.z - pz) / Math.max(0.001, c.max.z - c.min.z);
          const surfY = c.min.y + Math.max(0, Math.min(1, frac)) * (c.max.y - c.min.y);
          if (py >= c.min.y && py <= surfY) {
            closest = ts;
            break;
          }
        }
      }
    }
  }
  return closest;
}

export function raycastMapAndPlayers(
  origin: Vec3,
  rawDir: Vec3,
  maxDist: number,
  map: MapDef,
  targets: PlayerSimState[],
  ignoreId: string
): RaycastResult {
  const len = Math.hypot(rawDir.x, rawDir.y, rawDir.z) || 1;
  const dir = { x: rawDir.x / len, y: rawDir.y / len, z: rawDir.z / len };
  const mapDist = raycastMap(origin, dir, maxDist, map);

  let bestPlayer: RaycastPlayerHit | null = null;
  let bestDist = mapDist;

  for (const p of targets) {
    if (!p.alive || p.id === ignoreId) continue;
    const eyeY = getPlayerEyeHeight(p);
    const headCenter = { x: p.pos.x, y: p.pos.y + eyeY, z: p.pos.z };
    const tHead = raycastSphere(origin, dir, bestDist, headCenter, 0.24);
    if (tHead !== null && tHead < bestDist) {
      bestDist = tHead;
      bestPlayer = {
        playerId: p.id,
        dist: tHead,
        isHeadshot: true,
        hitPos: { x: origin.x + dir.x * tHead, y: origin.y + dir.y * tHead, z: origin.z + dir.z * tHead }
      };
      continue;
    }

    const bodyHeight = p.crouching || p.sliding ? 1.0 : 1.5;
    const tBody = raycastVerticalCylinder(origin, dir, bestDist, p.pos, bodyHeight, 0.4);
    if (tBody !== null && tBody < bestDist) {
      bestDist = tBody;
      bestPlayer = {
        playerId: p.id,
        dist: tBody,
        isHeadshot: false,
        hitPos: { x: origin.x + dir.x * tBody, y: origin.y + dir.y * tBody, z: origin.z + dir.z * tBody }
      };
    }
  }

  return {
    mapDist,
    mapHitPos: mapDist < maxDist ? { x: origin.x + dir.x * mapDist, y: origin.y + dir.y * mapDist, z: origin.z + dir.z * mapDist } : null,
    playerHit: bestPlayer
  };
}

export function selectLogicalSpawn(
  map: MapDef,
  mode: GameMode,
  team: TeamId,
  players: PlayerSimState[],
  lastSpawnId?: string
): SpawnPoint {
  const candidates =
    mode === 'tdm'
      ? team === 0
        ? map.spawns.alpha
        : map.spawns.bravo
      : map.spawns.ffa;

  const aliveAll = players.filter((p) => p.alive);
  const aliveEnemies = mode === 'tdm' ? aliveAll.filter((p) => p.team !== team) : aliveAll;

  let best = candidates[0];
  let bestScore = -Infinity;
  let fallback = candidates[0];
  let bestFallbackDist = -Infinity;

  for (const sp of candidates) {
    let minAnyDist = Infinity;
    for (const p of aliveAll) {
      const d = Math.hypot(p.pos.x - sp.pos.x, p.pos.z - sp.pos.z);
      if (d < minAnyDist) minAnyDist = d;
    }
    if (minAnyDist > bestFallbackDist) {
      bestFallbackDist = minAnyDist;
      fallback = sp;
    }

    // Hard guard against telefragging / spawning right next to someone
    if (minAnyDist < 3.0) continue;

    let minEnemyDist = 999;
    let visibleToEnemy = false;
    const spawnChest = { x: sp.pos.x, y: sp.pos.y + 1.35, z: sp.pos.z };

    for (const enemy of aliveEnemies) {
      const dx = spawnChest.x - enemy.pos.x;
      const dy = spawnChest.y - (enemy.pos.y + getPlayerEyeHeight(enemy));
      const dz = spawnChest.z - enemy.pos.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < minEnemyDist) minEnemyDist = dist;

      if (!visibleToEnemy && dist > 0.1) {
        const hitDist = raycastMap(
          { x: enemy.pos.x, y: enemy.pos.y + getPlayerEyeHeight(enemy), z: enemy.pos.z },
          { x: dx / dist, y: dy / dist, z: dz / dist },
          dist,
          map
        );
        if (hitDist >= dist - 0.35) {
          visibleToEnemy = true;
        }
      }
    }

    let score = Math.min(minEnemyDist, 55);
    if (visibleToEnemy) score -= 1000;
    if (sp.id === lastSpawnId) score -= 8;

    if (score > bestScore) {
      bestScore = score;
      best = sp;
    }
  }

  return bestScore === -Infinity ? fallback : best;
}
