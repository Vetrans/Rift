import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MATCH_MODIFIERS,
  MAPS,
  computeGrenadeDamage,
  raycastMapAndPlayers,
  selectLogicalSpawn,
  stepGrenade,
  stepPlayerPhysics,
  type GrenadeSimState,
  type PlayerInputFrame,
  type PlayerSimState
} from '../src/index.js';

function makePlayer(overrides: Partial<PlayerSimState> = {}): PlayerSimState {
  return {
    id: 'p1',
    idHash: 1,
    team: 0,
    pos: { x: 0, y: 0, z: 0 },
    vel: { x: 0, y: 0, z: 0 },
    yaw: 0,
    pitch: 0,
    grounded: true,
    crouching: false,
    sliding: false,
    slideTimer: 0,
    slideCooldown: 0,
    hp: 100,
    maxHp: 100,
    alive: true,
    weaponId: 'ar',
    activeSlot: 0,
    ammo: 30,
    nadesLeft: 2,
    reloadingUntil: 0,
    ...overrides
  };
}

function makeInput(overrides: Partial<PlayerInputFrame> = {}): PlayerInputFrame {
  return {
    seq: 1,
    tick: 1,
    yaw: 0,
    pitch: 0,
    forward: 0,
    strafe: 0,
    jump: false,
    crouch: false,
    slide: false,
    ads: false,
    activeSlot: 0,
    ...overrides
  };
}

describe('deterministic movement, spawns, raycast, and grenades', () => {
  it('moves forward, jumps with gravity, and applies momentum slide + slide delay cooldown', () => {
    const map = MAPS.vineyard;
    let p = makePlayer({ pos: { x: -18, y: 0, z: 0 } });
    for (let i = 0; i < 10; i++) {
      p = stepPlayerPhysics(p, makeInput({ forward: 1, seq: i }), map, DEFAULT_MATCH_MODIFIERS, 1 / 60);
    }
    expect(p.pos.z).toBeLessThan(-0.3);

    const jumped = stepPlayerPhysics(p, makeInput({ jump: true }), map, DEFAULT_MATCH_MODIFIERS, 1 / 60);
    expect(jumped.vel.y).toBeGreaterThan(5);
    expect(jumped.grounded).toBe(false);

    const sliding = stepPlayerPhysics(
      makePlayer({ pos: { x: -18, y: 0, z: 0 } }),
      makeInput({ forward: 1, slide: true }),
      map,
      DEFAULT_MATCH_MODIFIERS,
      1 / 60
    );
    expect(sliding.sliding).toBe(true);
    expect(Math.hypot(sliding.vel.x, sliding.vel.z)).toBeGreaterThan(9);

    const noSlide = stepPlayerPhysics(
      makePlayer({ pos: { x: -18, y: 0, z: 0 } }),
      makeInput({ forward: 1, slide: true }),
      map,
      { ...DEFAULT_MATCH_MODIFIERS, slideDelay: 'no_slide' },
      1 / 60
    );
    expect(noSlide.sliding).toBe(false);
  });

  it('selects fixed logical spawns avoiding occupied pads and direct enemy LOS', () => {
    const map = MAPS.vineyard;
    const enemy = makePlayer({
      id: 'enemy',
      idHash: 2,
      team: 1,
      pos: { x: -17, y: 0, z: -5 } // Standing near vy_a1 (-20, 0, -5) with LOS to vy_a1
    });

    const chosen = selectLogicalSpawn(map, 'tdm', 0, [enemy]);
    expect(map.spawns.alpha.some((s) => s.id === chosen.id)).toBe(true);
    expect(chosen.id).not.toBe('vy_a1');
    const dist = Math.hypot(chosen.pos.x - enemy.pos.x, chosen.pos.z - enemy.pos.z);
    expect(dist).toBeGreaterThan(3);
  });

  it('detects headshot vs body hit and blocks raycast on walls', () => {
    const map = MAPS.vineyard;
    const target = makePlayer({ id: 't1', idHash: 2, team: 1, pos: { x: -10, y: 0, z: -8 } });

    const headHit = raycastMapAndPlayers(
      { x: -10, y: 1.62, z: 2 },
      { x: 0, y: 0, z: -1 },
      50,
      map,
      [target],
      'p1'
    );
    expect(headHit.playerHit).toMatchObject({ playerId: 't1', isHeadshot: true });

    // Blocked by vineyard central fountain terrace (x: -4.5..4.5, y: 0..2.2, z: -4.5..4.5)
    const blockedTarget = makePlayer({ id: 't2', idHash: 3, team: 1, pos: { x: 0, y: 0, z: -10 } });
    const blocked = raycastMapAndPlayers(
      { x: 0, y: 1.5, z: 6 },
      { x: 0, y: 0, z: -1 },
      50,
      map,
      [blockedTarget],
      'p1'
    );
    expect(blocked.playerHit).toBeNull();
    expect(blocked.mapDist).toBeLessThan(8);
  });

  it('bounces frag grenades off walls, detonates after 2.5s, and caps self-damage at 50%', () => {
    const map = MAPS.vineyard;
    let nade: GrenadeSimState = {
      id: 1,
      ownerId: 'p1',
      ownerHash: 1,
      team: 0,
      pos: { x: 0, y: 1.4, z: 6.0 },
      vel: { x: 0, y: 2, z: -14 }, // Flying toward center deck wall (z=4)
      fuseRemaining: 2.5
    };
    let bounced = false;
    let detonated = false;
    for (let i = 0; i < 160; i++) {
      const res = stepGrenade(nade, map, 1 / 60);
      nade = res.nade;
      if (nade.vel.z > 0) bounced = true;
      if (res.detonated) {
        detonated = true;
        break;
      }
    }
    expect(bounced).toBe(true);
    expect(detonated).toBe(true);

    expect(computeGrenadeDamage(0.5, false)).toBeGreaterThan(95);
    expect(computeGrenadeDamage(0.5, true)).toBeLessThanOrEqual(55);
    expect(computeGrenadeDamage(7.0, false)).toBe(0);
  });
});
