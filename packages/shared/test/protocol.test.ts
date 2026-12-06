import { describe, expect, it } from 'vitest';
import {
  decodeFire,
  decodeInput,
  decodeKillEvent,
  decodeSnapshot,
  encodeFire,
  encodeInput,
  encodeKillEvent,
  encodeSnapshot,
  type PlayerInputFrame
} from '../src/index.js';

describe('binary DataView protocol codecs', () => {
  it('round-trips C2S_INPUT with exact bitfields and float32 precision', () => {
    const input: PlayerInputFrame = {
      seq: 42,
      tick: 1200,
      yaw: 1.25,
      pitch: -0.35,
      forward: 1,
      strafe: -1,
      jump: true,
      crouch: false,
      slide: true,
      ads: true,
      activeSlot: 2
    };
    const buf = encodeInput(input);
    const decoded = decodeInput(buf);
    expect(decoded.seq).toBe(42);
    expect(decoded.tick).toBe(1200);
    expect(decoded.yaw).toBeCloseTo(1.25, 5);
    expect(decoded.pitch).toBeCloseTo(-0.35, 5);
    expect(decoded.forward).toBe(1);
    expect(decoded.strafe).toBe(-1);
    expect(decoded.jump).toBe(true);
    expect(decoded.crouch).toBe(false);
    expect(decoded.slide).toBe(true);
    expect(decoded.ads).toBe(true);
    expect(decoded.activeSlot).toBe(2);
  });

  it('round-trips C2S_FIRE, S2C_SNAPSHOT, and S2C_KILL_EVENT', () => {
    const fireBuf = encodeFire({ seq: 7, clientTime: 1733480000123, aimYaw: -2.1, aimPitch: 0.12, isAds: true });
    const fire = decodeFire(fireBuf);
    expect(fire.seq).toBe(7);
    expect(fire.clientTime).toBe(1733480000123);
    expect(fire.aimYaw).toBeCloseTo(-2.1, 5);
    expect(fire.aimPitch).toBeCloseTo(0.12, 5);
    expect(fire.isAds).toBe(true);

    const snapBuf = encodeSnapshot({
      serverTick: 999,
      ackSeq: 42,
      players: [
        {
          idHash: 123456,
          pos: { x: 10.5, y: 2.2, z: -14.75 },
          vel: { x: -3.1, y: 0, z: 5.4 },
          yaw: 0.8,
          pitch: -0.1,
          hp: 84,
          flags: 0b00000111,
          weaponId: 'sniper',
          activeSlot: 0,
          ammo: 3
        }
      ],
      grenades: [{ id: 9, pos: { x: 1, y: 2, z: 3 }, vel: { x: 4, y: 5, z: 6 } }]
    });
    const snap = decodeSnapshot(snapBuf);
    expect(snap.serverTick).toBe(999);
    expect(snap.ackSeq).toBe(42);
    expect(snap.players).toHaveLength(1);
    expect(snap.players[0]).toMatchObject({ idHash: 123456, hp: 84, weaponId: 'sniper', activeSlot: 0, ammo: 3 });
    expect(snap.players[0].pos.x).toBeCloseTo(10.5, 4);
    expect(snap.grenades).toHaveLength(1);
    expect(snap.grenades[0].id).toBe(9);

    const killBuf = encodeKillEvent({ killerHash: 111, victimHash: 222, weaponCode: 2, isHeadshot: true });
    expect(decodeKillEvent(killBuf)).toEqual({ killerHash: 111, victimHash: 222, weaponCode: 2, isHeadshot: true });
  });
});
