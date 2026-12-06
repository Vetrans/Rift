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

  return { nade: next, detonated: next.fuseRemaining <= 0 };
}

export function computeGrenadeDamage(distance: number, isSelf: boolean): number {
  if (distance >= FRAG_SPEC.radius) return 0;
  const falloff = 1 - distance / FRAG_SPEC.radius;
  const raw = Math.round(FRAG_SPEC.maxDamage * falloff);
  return isSelf ? Math.round(raw * FRAG_SPEC.selfDamageCap) : raw;
}
