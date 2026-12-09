import { KNIFE_SPEC, PISTOL_SPEC, WEAPONS } from '../catalog/weapons.js';
import type { AABBCollider, MapDef, MatchModifiers, PlayerInputFrame, PlayerSimState } from '../types.js';

export const PLAYER_RADIUS = 0.35;
export const PLAYER_HEIGHT_STAND = 1.8;
export const PLAYER_HEIGHT_CROUCH = 1.15;
export const PLAYER_EYE_STAND = 1.62;
export const PLAYER_EYE_CROUCH = 1.0;

const GRAVITY_MULT: Record<MatchModifiers['gravity'], number> = {
  very_low: 0.4,
  low: 0.7,
  normal: 1.0,
  high: 1.4
};

const JUMP_MULT: Record<MatchModifiers['jumpHeight'], number> = {
  normal: 1.0,
  high: 1.35,
  moon: 1.85
};

const SPEED_MULT: Record<MatchModifiers['moveSpeed'], number> = {
  slow: 0.75,
  normal: 1.0,
  fast: 1.25,
  turbo: 1.55
};

const SLIDE_COOLDOWN_SEC: Record<MatchModifiers['slideDelay'], number> = {
  none: 0.15,
  normal: 0.85,
  long: 1.8,
  no_slide: 999
};

export function getPlayerEyeHeight(p: Pick<PlayerSimState, 'crouching' | 'sliding'>): number {
  return p.crouching || p.sliding ? PLAYER_EYE_CROUCH : PLAYER_EYE_STAND;
}

function getRampHeightAt(c: AABBCollider, x: number, z: number): number | null {
  if (x < c.min.x - PLAYER_RADIUS || x > c.max.x + PLAYER_RADIUS || z < c.min.z - PLAYER_RADIUS || z > c.max.z + PLAYER_RADIUS) {
    return null;
  }
  const cx = Math.max(c.min.x, Math.min(c.max.x, x));
  const cz = Math.max(c.min.z, Math.min(c.max.z, z));
  let t = 0;
  if (c.rampDir === '+x') t = (cx - c.min.x) / Math.max(0.001, c.max.x - c.min.x);
  else if (c.rampDir === '-x') t = (c.max.x - cx) / Math.max(0.001, c.max.x - c.min.x);
  else if (c.rampDir === '+z') t = (cz - c.min.z) / Math.max(0.001, c.max.z - c.min.z);
  else if (c.rampDir === '-z') t = (c.max.z - cz) / Math.max(0.001, c.max.z - c.min.z);
  return c.min.y + Math.max(0, Math.min(1, t)) * (c.max.y - c.min.y);
}

function overlapsXZ(x: number, z: number, c: AABBCollider, r: number): boolean {
  return x + r > c.min.x && x - r < c.max.x && z + r > c.min.z && z - r < c.max.z;
}

export function stepPlayerPhysics(
  prev: PlayerSimState,
  input: PlayerInputFrame,
  map: MapDef,
  modifiers: MatchModifiers,
  dt: number
): PlayerSimState {
  if (!prev.alive) return { ...prev };

  const state: PlayerSimState = {
    ...prev,
    pos: { ...prev.pos },
    vel: { ...prev.vel },
    yaw: input.yaw,
    pitch: Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, input.pitch)),
    activeSlot: input.activeSlot
  };

  const speedMult =
    SPEED_MULT[modifiers.moveSpeed] *
    (state.activeSlot === 1
      ? KNIFE_SPEC.moveSpeedMult
      : state.activeSlot === 3
        ? PISTOL_SPEC.moveSpeedMult
        : WEAPONS[state.weaponId].moveSpeedMult) *
    (input.ads && (state.activeSlot === 0 || state.activeSlot === 3) ? 0.72 : 1.0);

  const gravity = 22.0 * GRAVITY_MULT[modifiers.gravity];
  const jumpVel = 8.4 * JUMP_MULT[modifiers.jumpHeight];
  const baseMaxSpeed = 7.4 * speedMult;

  state.slideCooldown = Math.max(0, state.slideCooldown - dt);

  // Forward vector in XZ (yaw=0 looks along -Z)
  const sinY = Math.sin(state.yaw);
  const cosY = Math.cos(state.yaw);
  const fwdX = -sinY;
  const fwdZ = -cosY;
  const rightX = cosY;
  const rightZ = -sinY;

  let wishX = fwdX * input.forward + rightX * input.strafe;
  let wishZ = fwdZ * input.forward + rightZ * input.strafe;
  const wishLen = Math.hypot(wishX, wishZ);
  if (wishLen > 1e-5) {
    wishX /= wishLen;
    wishZ /= wishLen;
  }

  // Slide initiation
  if (
    input.slide &&
    modifiers.slideDelay !== 'no_slide' &&
    state.grounded &&
    !state.sliding &&
    state.slideCooldown <= 0 &&
    wishLen > 0.1
  ) {
    state.sliding = true;
    state.slideTimer = 0.52;
    state.slideCooldown = SLIDE_COOLDOWN_SEC[modifiers.slideDelay];
    const burst = 12.8 * speedMult;
    state.vel.x = wishX * burst;
    state.vel.z = wishZ * burst;
  }

  if (state.sliding) {
    state.slideTimer -= dt;
    const drag = Math.exp(-2.4 * dt);
    state.vel.x *= drag;
    state.vel.z *= drag;
    if (state.slideTimer <= 0 || input.jump) {
      state.sliding = false;
    }
  } else {
    state.crouching = input.crouch;
    const targetSpeed = state.crouching ? baseMaxSpeed * 0.58 : baseMaxSpeed;
    const accel = state.grounded ? 55.0 : 16.0;
    const targetVx = wishX * targetSpeed;
    const targetVz = wishZ * targetSpeed;

    if (state.grounded || wishLen > 0.05) {
      const blend = Math.min(1, accel * dt);
      state.vel.x += (targetVx - state.vel.x) * blend;
      state.vel.z += (targetVz - state.vel.z) * blend;
    }
  }

  // Jump
  if (input.jump && state.grounded) {
    state.vel.y = jumpVel;
    state.grounded = false;
    state.sliding = false;
  }

  // Gravity
  state.vel.y -= gravity * dt;

  const playerHeight = state.crouching || state.sliding ? PLAYER_HEIGHT_CROUCH : PLAYER_HEIGHT_STAND;
  const boxes = map.colliders.filter((c) => c.kind === 'box');
  const ramps = map.colliders.filter((c) => c.kind === 'ramp');

  // Move X and resolve boxes + ramp sides
  state.pos.x += state.vel.x * dt;
  for (const b of boxes) {
    if (state.pos.y < b.max.y - 0.45 && state.pos.y + playerHeight > b.min.y && overlapsXZ(state.pos.x, state.pos.z, b, PLAYER_RADIUS)) {
      if (state.vel.x > 0) state.pos.x = b.min.x - PLAYER_RADIUS;
      else if (state.vel.x < 0) state.pos.x = b.max.x + PLAYER_RADIUS;
      state.vel.x = 0;
    }
  }
  for (const r of ramps) {
    const ry = getRampHeightAt(r, state.pos.x, state.pos.z);
    if (ry !== null && state.pos.y < ry - 0.38 && state.pos.y + playerHeight > r.min.y && overlapsXZ(state.pos.x, state.pos.z, r, PLAYER_RADIUS)) {
      if (state.vel.x > 0) state.pos.x = r.min.x - PLAYER_RADIUS;
      else if (state.vel.x < 0) state.pos.x = r.max.x + PLAYER_RADIUS;
      state.vel.x = 0;
    }
  }

  // Move Z and resolve boxes + ramp sides
  state.pos.z += state.vel.z * dt;
  for (const b of boxes) {
    if (state.pos.y < b.max.y - 0.45 && state.pos.y + playerHeight > b.min.y && overlapsXZ(state.pos.x, state.pos.z, b, PLAYER_RADIUS)) {
      if (state.vel.z > 0) state.pos.z = b.min.z - PLAYER_RADIUS;
      else if (state.vel.z < 0) state.pos.z = b.max.z + PLAYER_RADIUS;
      state.vel.z = 0;
    }
  }
  for (const r of ramps) {
    const ry = getRampHeightAt(r, state.pos.x, state.pos.z);
    if (ry !== null && state.pos.y < ry - 0.38 && state.pos.y + playerHeight > r.min.y && overlapsXZ(state.pos.x, state.pos.z, r, PLAYER_RADIUS)) {
      if (state.vel.z > 0) state.pos.z = r.min.z - PLAYER_RADIUS;
      else if (state.vel.z < 0) state.pos.z = r.max.z + PLAYER_RADIUS;
      state.vel.z = 0;
    }
  }

  // Move Y and resolve floor/boxes/ramps
  const prevY = state.pos.y;
  state.pos.y += state.vel.y * dt;
  state.grounded = false;

  // Floor
  if (state.pos.y <= 0) {
    state.pos.y = 0;
    state.vel.y = 0;
    state.grounded = true;
  }

  // Boxes vertical
  for (const b of boxes) {
    if (!overlapsXZ(state.pos.x, state.pos.z, b, PLAYER_RADIUS - 0.02)) continue;
    // Landing on top or stepping up small ledge (<= 0.45m)
    if (prevY >= b.max.y - 0.45 && state.pos.y <= b.max.y && state.vel.y <= 0.5) {
      state.pos.y = b.max.y;
      state.vel.y = 0;
      state.grounded = true;
    } else if (prevY + playerHeight <= b.min.y + 0.05 && state.pos.y + playerHeight > b.min.y && state.vel.y > 0) {
      state.pos.y = b.min.y - playerHeight;
      state.vel.y = 0;
    }
  }

  // Ramps vertical
  for (const r of ramps) {
    const ry = getRampHeightAt(r, state.pos.x, state.pos.z);
    if (ry !== null && state.pos.y <= ry + 0.08 && prevY >= ry - 0.65 && state.vel.y <= 1.0) {
      state.pos.y = ry;
      state.vel.y = 0;
      state.grounded = true;
    }
  }

  // Clamp inside arena bounds
  const halfW = map.size.width / 2 - PLAYER_RADIUS;
  const halfD = map.size.depth / 2 - PLAYER_RADIUS;
  state.pos.x = Math.max(-halfW, Math.min(halfW, state.pos.x));
  state.pos.z = Math.max(-halfD, Math.min(halfD, state.pos.z));

  return state;
}
