import { FRAG_SPEC } from '../catalog/weapons.js';
import type { GrenadeSimState, MapDef } from '../types.js';

const GRENADE_RADIUS = 0.12;

export function stepGrenade(
  prev: GrenadeSimState,
  map: MapDef,
  dt: number
): { nade: GrenadeSimState; detonated: boolean } {
  const next: GrenadeSimState = {
    ...prev,
    pos: { ...prev.pos },
    vel: { ...prev.vel },
    fuseRemaining: prev.fuseRemaining - dt
  };

  next.vel.y -= FRAG_SPEC.gravity * dt;

  // Axis-separated integration with bounce restitution
  const boxes = map.colliders.filter((c) => c.kind === 'box');
  const ramps = map.colliders.filter((c) => c.kind === 'ramp');

  next.pos.x += next.vel.x * dt;
  for (const b of boxes) {
    if (
      next.pos.x + GRENADE_RADIUS > b.min.x &&
      next.pos.x - GRENADE_RADIUS < b.max.x &&
      next.pos.y + GRENADE_RADIUS > b.min.y &&
      next.pos.y - GRENADE_RADIUS < b.max.y &&
      next.pos.z + GRENADE_RADIUS > b.min.z &&
      next.pos.z - GRENADE_RADIUS < b.max.z
    ) {
      next.pos.x = next.vel.x > 0 ? b.min.x - GRENADE_RADIUS : b.max.x + GRENADE_RADIUS;
      next.vel.x = -next.vel.x * FRAG_SPEC.restitution;
    }
  }

  next.pos.z += next.vel.z * dt;
  for (const b of boxes) {
    if (
      next.pos.x + GRENADE_RADIUS > b.min.x &&
      next.pos.x - GRENADE_RADIUS < b.max.x &&
      next.pos.y + GRENADE_RADIUS > b.min.y &&
      next.pos.y - GRENADE_RADIUS < b.max.y &&
      next.pos.z + GRENADE_RADIUS > b.min.z &&
      next.pos.z - GRENADE_RADIUS < b.max.z
    ) {
      next.pos.z = next.vel.z > 0 ? b.min.z - GRENADE_RADIUS : b.max.z + GRENADE_RADIUS;
      next.vel.z = -next.vel.z * FRAG_SPEC.restitution;
    }
  }

  next.pos.y += next.vel.y * dt;
  if (next.pos.y <= GRENADE_RADIUS) {
    next.pos.y = GRENADE_RADIUS;
    next.vel.y = Math.abs(next.vel.y) > 0.6 ? -next.vel.y * FRAG_SPEC.restitution : 0;
    next.vel.x *= 0.85;
    next.vel.z *= 0.85;
  } else {
    for (const b of boxes) {
      if (
        next.pos.x + GRENADE_RADIUS > b.min.x &&
        next.pos.x - GRENADE_RADIUS < b.max.x &&
        next.pos.y + GRENADE_RADIUS > b.min.y &&
        next.pos.y - GRENADE_RADIUS < b.max.y &&
        next.pos.z + GRENADE_RADIUS > b.min.z &&
        next.pos.z - GRENADE_RADIUS < b.max.z
      ) {
        next.pos.y = next.vel.y > 0 ? b.min.y - GRENADE_RADIUS : b.max.y + GRENADE_RADIUS;
        next.vel.y = -next.vel.y * FRAG_SPEC.restitution;
      }
    }
  }

  for (const r of ramps) {
    if (
      next.pos.x + GRENADE_RADIUS > r.min.x &&
      next.pos.x - GRENADE_RADIUS < r.max.x &&
      next.pos.z + GRENADE_RADIUS > r.min.z &&
      next.pos.z - GRENADE_RADIUS < r.max.z
    ) {
      let frac = 0;
      if (r.rampDir === '+x') frac = (next.pos.x - r.min.x) / Math.max(0.001, r.max.x - r.min.x);
      else if (r.rampDir === '-x') frac = (r.max.x - next.pos.x) / Math.max(0.001, r.max.x - r.min.x);
      else if (r.rampDir === '+z') frac = (next.pos.z - r.min.z) / Math.max(0.001, r.max.z - r.min.z);
      else if (r.rampDir === '-z') frac = (r.max.z - next.pos.z) / Math.max(0.001, r.max.z - r.min.z);
      const surfY = r.min.y + Math.max(0, Math.min(1, frac)) * (r.max.y - r.min.y);
      if (next.pos.y <= surfY + GRENADE_RADIUS && next.pos.y >= r.min.y - GRENADE_RADIUS) {
        next.pos.y = surfY + GRENADE_RADIUS;
        if (next.vel.y < 0) next.vel.y = -next.vel.y * FRAG_SPEC.restitution;
        next.vel.x *= 0.88;
        next.vel.z *= 0.88;
      }
    }
  }

  return { nade: next, detonated: next.fuseRemaining <= 0 };
}

export function computeGrenadeDamage(distance: number, isSelf: boolean): number {
  if (distance >= FRAG_SPEC.radius) return 0;
  const falloff = 1 - distance / FRAG_SPEC.radius;
  const raw = Math.round(FRAG_SPEC.maxDamage * falloff);
  return isSelf ? Math.round(raw * FRAG_SPEC.selfDamageCap) : raw;
}
