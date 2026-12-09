import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MATCH_MODIFIERS,
  DEFAULT_KEYBINDS,
  MAPS,
  PISTOL_SPEC,
  decodeInput,
  decodeKillEvent,
  decodeSnapshot,
  encodeInput,
  encodeKillEvent,
  encodeSnapshot,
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

describe('fix-pass shared physics, ramp traversal, grenade ramp bounce, and binary guards', () => {
  it('allows walking smoothly up Vineyard ramp onto central terrace without getting trapped at lip, and blocks sideways clipping into ramp', () => {
    const map = MAPS.vineyard;
    // Walk south (+z) up vy_ramp_n (z: -8.5..-4.5, y: 0..2.2, x: -2.5..2.5) onto vy_center_deck (z: -4.5..4.5, y: 0..2.2)
    let p = makePlayer({ pos: { x: 0, y: 0, z: -9.5 }, yaw: Math.PI }); // yaw=PI faces +Z
    for (let i = 0; i < 80; i++) {
      p = stepPlayerPhysics(p, makeInput({ seq: i, yaw: Math.PI, forward: 1 }), map, DEFAULT_MATCH_MODIFIERS, 1 / 60);
    }
    expect(p.pos.z).toBeGreaterThan(-4.0);
    expect(p.pos.y).toBeCloseTo(2.2, 1);

    // Try walking sideways from x=-3.2, z=-5.5 (below ramp height) into high part of ramp -> should be blocked outside x <= -2.5
    let side = makePlayer({ pos: { x: -3.2, y: 0, z: -5.5 }, yaw: -Math.PI / 2 }); // faces +X
    for (let i = 0; i < 15; i++) {
      side = stepPlayerPhysics(side, makeInput({ seq: i, yaw: -Math.PI / 2, forward: 1 }), map, DEFAULT_MATCH_MODIFIERS, 1 / 60);
    }
    expect(side.pos.x).toBeLessThanOrEqual(-2.5 - 0.35 + 0.02);
  });

  it('bounces grenades off ramp slopes instead of falling through them', () => {
    const map = MAPS.vineyard;
    let nade: GrenadeSimState = {
      id: 1,
      ownerId: 'p1',
      ownerHash: 1,
      team: 0,
      pos: { x: 0, y: 2.0, z: -6.5 },
      vel: { x: 0, y: -8, z: 0 },
      fuseRemaining: 2.5
    };
    let bounced = false;
    for (let i = 0; i < 30; i++) {
      const res = stepGrenade(nade, map, 1 / 60);
      nade = res.nade;
      if (nade.vel.y > 0) {
        bounced = true;
        break;
      }
    }
    expect(bounced).toBe(true);
    expect(nade.pos.y).toBeGreaterThan(0.9);
  });

  it('throws on truncated binary frames and preserves grounded, nadesLeft, and maxHp in S2C_SNAPSHOT', () => {
    expect(() => decodeInput(new Uint8Array([0x01]))).toThrow();

    const buf = encodeSnapshot({
      serverTick: 10,
      ackSeq: 5,
      players: [
        {
          idHash: 99,
          pos: { x: 1, y: 2, z: 3 },
          vel: { x: 0, y: 0, z: 0 },
          yaw: 0.5,
          pitch: -0.2,
          hp: 150,
          maxHp: 200,
          nadesLeft: 1,
          flags: 0b00010001, // alive + grounded
          weaponId: 'ar',
          activeSlot: 0,
          ammo: 25
        }
      ],
      grenades: []
    });
    const decoded = decodeSnapshot(buf);
    expect(decoded.players[0].maxHp).toBe(200);
    expect(decoded.players[0].nadesLeft).toBe(1);
    expect(Boolean(decoded.players[0].flags & 16)).toBe(true);
  });

  it('picks farthest fallback spawn when all fixed spawns are within 3m of alive players', () => {
    const map = MAPS.vineyard;
    // Occupy all 4 alpha spawns: vy_a1 (-20,-5), vy_a2 (-20,5), vy_a3 (-20,-15), vy_a4 (-20,15)
    const players = [
      makePlayer({ id: 'e1', team: 1, pos: { x: -20, y: 0, z: -5 } }),
      makePlayer({ id: 'e2', team: 1, pos: { x: -20, y: 0, z: 5 } }),
      makePlayer({ id: 'e3', team: 1, pos: { x: -20, y: 0, z: -15 } }),
      makePlayer({ id: 'e4', team: 1, pos: { x: -17.5, y: 0, z: 15 } }) // 2.5m away from vy_a4 (farthest)
    ];
    const chosen = selectLogicalSpawn(map, 'tdm', 0, players);
    expect(chosen.id).toBe('vy_a4');
  });

  it('supports Tactical Pistol specs, Digit2 keybind, weapon code 6, and activeSlot=3 binary encoding', () => {
    expect(PISTOL_SPEC).toMatchObject({ magSize: 12, rpm: 380, baseDamage: 24, headshotMult: 1.75 });
    expect(DEFAULT_KEYBINDS.pistol).toBe('Digit2');

    const killEvt = decodeKillEvent(encodeKillEvent({ killerIdHash: 1, victimIdHash: 2, weaponCode: 6, isHeadshot: true }));
    expect(killEvt.weaponCode).toBe(6);

    const frame = makeInput({ seq: 42, tick: 18, activeSlot: 3, ads: true });
    const decoded = decodeInput(encodeInput(frame));
    expect(decoded.activeSlot).toBe(3);
    expect(decoded.ads).toBe(true);
    expect(decoded.seq).toBe(42);
  });
});
