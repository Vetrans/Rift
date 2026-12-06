import type { ActiveSlot, PlayerInputFrame, Vec3, WeaponId } from '../types.js';

export const BIN_MSG = {
  C2S_INPUT: 0x01,
  C2S_FIRE: 0x02,
  S2C_SNAPSHOT: 0x10,
  S2C_HIT_EVENT: 0x11,
  S2C_KILL_EVENT: 0x12,
  S2C_EXPLOSION: 0x13
} as const;

const WEAPON_TO_CODE: Record<WeaponId, number> = { ar: 0, smg: 1, sniper: 2, shotgun: 3 };
const CODE_TO_WEAPON: WeaponId[] = ['ar', 'smg', 'sniper', 'shotgun'];

export function weaponToCode(w: WeaponId): number {
  return WEAPON_TO_CODE[w];
}

export function codeToWeapon(code: number): WeaponId {
  return CODE_TO_WEAPON[code] ?? 'ar';
}

function assertMinLength(u8: Uint8Array, minBytes: number, label: string): DataView {
  if (u8.byteLength < minBytes) {
    throw new RangeError(`${label}: truncated buffer (${u8.byteLength} < ${minBytes})`);
  }
  return new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
}

export function encodeInput(frame: PlayerInputFrame): ArrayBuffer {
  const buf = new ArrayBuffer(20);
  const v = new DataView(buf);
  v.setUint8(0, BIN_MSG.C2S_INPUT);
  v.setUint8(1, frame.activeSlot);
  let bits = 0;
  if (frame.forward > 0) bits |= 1 << 0;
  if (frame.forward < 0) bits |= 1 << 1;
  if (frame.strafe > 0) bits |= 1 << 2;
  if (frame.strafe < 0) bits |= 1 << 3;
  if (frame.jump) bits |= 1 << 4;
  if (frame.crouch) bits |= 1 << 5;
  if (frame.slide) bits |= 1 << 6;
  if (frame.ads) bits |= 1 << 7;
  v.setUint16(2, bits, true);
  v.setUint32(4, frame.seq >>> 0, true);
  v.setUint32(8, frame.tick >>> 0, true);
  v.setFloat32(12, frame.yaw, true);
  v.setFloat32(16, frame.pitch, true);
  return buf;
}

export function decodeInput(buf: ArrayBuffer | Uint8Array): PlayerInputFrame {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const v = assertMinLength(u8, 20, 'decodeInput');
  const slotRaw = v.getUint8(1) & 0x03;
  const activeSlot = (slotRaw > 2 ? 0 : slotRaw) as ActiveSlot;
  const bits = v.getUint16(2, true);
  const yaw = v.getFloat32(12, true);
  const pitch = v.getFloat32(16, true);
  if (!Number.isFinite(yaw) || !Number.isFinite(pitch)) {
    throw new RangeError('decodeInput: non-finite yaw/pitch');
  }
  return {
    activeSlot,
    forward: (bits & 1 ? 1 : 0) - (bits & 2 ? 1 : 0),
    strafe: (bits & 4 ? 1 : 0) - (bits & 8 ? 1 : 0),
    jump: Boolean(bits & 16),
    crouch: Boolean(bits & 32),
    slide: Boolean(bits & 64),
    ads: Boolean(bits & 128),
    seq: v.getUint32(4, true),
    tick: v.getUint32(8, true),
    yaw,
    pitch
  };
}

export interface FirePacket {
  seq: number;
  clientTime: number;
  aimYaw: number;
  aimPitch: number;
  isAds: boolean;
}

export function encodeFire(pkt: FirePacket): ArrayBuffer {
  const buf = new ArrayBuffer(22);
  const v = new DataView(buf);
  v.setUint8(0, BIN_MSG.C2S_FIRE);
  v.setUint8(1, pkt.isAds ? 1 : 0);
  v.setUint32(2, pkt.seq >>> 0, true);
  v.setFloat64(6, pkt.clientTime, true);
  v.setFloat32(14, pkt.aimYaw, true);
  v.setFloat32(18, pkt.aimPitch, true);
  return buf;
}

export function decodeFire(buf: ArrayBuffer | Uint8Array): FirePacket {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const v = assertMinLength(u8, 22, 'decodeFire');
  const clientTime = v.getFloat64(6, true);
  const aimYaw = v.getFloat32(14, true);
  const aimPitch = v.getFloat32(18, true);
  if (!Number.isFinite(clientTime) || !Number.isFinite(aimYaw) || !Number.isFinite(aimPitch)) {
    throw new RangeError('decodeFire: non-finite aim/timestamp');
  }
  return {
    isAds: v.getUint8(1) === 1,
    seq: v.getUint32(2, true),
    clientTime,
    aimYaw,
    aimPitch
  };
}

export interface SnapshotPlayerEntry {
  idHash: number;
  pos: Vec3;
  vel: Vec3;
  yaw: number;
  pitch: number;
  hp: number;
  maxHp?: number;
  nadesLeft?: number;
  flags: number; // bit0=alive, bit1=crouching, bit2=sliding, bit3=team1, bit4=grounded, bit5=reloading
  weaponId: WeaponId;
  activeSlot: ActiveSlot;
  ammo: number;
}

export interface SnapshotGrenadeEntry {
  id: number;
  pos: Vec3;
  vel: Vec3;
}

export interface SnapshotPacket {
  serverTick: number;
  ackSeq: number;
  matchRemainingSec?: number;
  teamScores?: [number, number];
  players: SnapshotPlayerEntry[];
  grenades: SnapshotGrenadeEntry[];
}

const SNAPSHOT_HEADER_BYTES = 17;
const PLAYER_STRIDE = 43;
const GRENADE_STRIDE = 28;

export function encodeSnapshot(snap: SnapshotPacket): ArrayBuffer {
  const totalBytes = SNAPSHOT_HEADER_BYTES + snap.players.length * PLAYER_STRIDE + snap.grenades.length * GRENADE_STRIDE;
  const buf = new ArrayBuffer(totalBytes);
  const v = new DataView(buf);
  v.setUint8(0, BIN_MSG.S2C_SNAPSHOT);
  v.setUint8(1, snap.players.length);
  v.setUint8(2, snap.grenades.length);
  v.setUint32(3, snap.serverTick >>> 0, true);
  v.setUint32(7, snap.ackSeq >>> 0, true);
  v.setUint16(11, Math.max(0, Math.min(65535, Math.ceil(snap.matchRemainingSec ?? 0))), true);
  v.setUint16(13, Math.max(0, Math.min(65535, snap.teamScores?.[0] ?? 0)), true);
  v.setUint16(15, Math.max(0, Math.min(65535, snap.teamScores?.[1] ?? 0)), true);

  let off = SNAPSHOT_HEADER_BYTES;
  for (const p of snap.players) {
    v.setUint32(off, p.idHash >>> 0, true);
    v.setFloat32(off + 4, p.pos.x, true);
    v.setFloat32(off + 8, p.pos.y, true);
    v.setFloat32(off + 12, p.pos.z, true);
    v.setFloat32(off + 16, p.vel.x, true);
    v.setFloat32(off + 20, p.vel.y, true);
    v.setFloat32(off + 24, p.vel.z, true);
    v.setFloat32(off + 28, p.yaw, true);
    v.setFloat32(off + 32, p.pitch, true);
    v.setUint8(off + 36, Math.max(0, Math.min(255, p.hp)));
    v.setUint8(off + 37, p.flags);
    v.setUint8(off + 38, WEAPON_TO_CODE[p.weaponId]);
    v.setUint8(off + 39, p.activeSlot);
    v.setUint8(off + 40, Math.max(0, Math.min(255, p.ammo)));
    v.setUint8(off + 41, Math.max(1, Math.min(255, p.maxHp ?? 100)));
    v.setUint8(off + 42, Math.max(0, Math.min(255, p.nadesLeft ?? 2)));
    off += PLAYER_STRIDE;
  }

  for (const g of snap.grenades) {
    v.setUint32(off, g.id >>> 0, true);
    v.setFloat32(off + 4, g.pos.x, true);
    v.setFloat32(off + 8, g.pos.y, true);
    v.setFloat32(off + 12, g.pos.z, true);
    v.setFloat32(off + 16, g.vel.x, true);
    v.setFloat32(off + 20, g.vel.y, true);
    v.setFloat32(off + 24, g.vel.z, true);
    off += GRENADE_STRIDE;
  }
  return buf;
}

export function decodeSnapshot(buf: ArrayBuffer | Uint8Array): SnapshotPacket {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const v = assertMinLength(u8, SNAPSHOT_HEADER_BYTES, 'decodeSnapshot');
  const playerCount = v.getUint8(1);
  const grenadeCount = v.getUint8(2);
  const expected = SNAPSHOT_HEADER_BYTES + playerCount * PLAYER_STRIDE + grenadeCount * GRENADE_STRIDE;
  assertMinLength(u8, expected, 'decodeSnapshot:body');

  const serverTick = v.getUint32(3, true);
  const ackSeq = v.getUint32(7, true);
  const matchRemainingSec = v.getUint16(11, true);
  const teamScores: [number, number] = [v.getUint16(13, true), v.getUint16(15, true)];

  let off = SNAPSHOT_HEADER_BYTES;
  const players: SnapshotPlayerEntry[] = [];
  for (let i = 0; i < playerCount; i++) {
    players.push({
      idHash: v.getUint32(off, true),
      pos: { x: v.getFloat32(off + 4, true), y: v.getFloat32(off + 8, true), z: v.getFloat32(off + 12, true) },
      vel: { x: v.getFloat32(off + 16, true), y: v.getFloat32(off + 20, true), z: v.getFloat32(off + 24, true) },
      yaw: v.getFloat32(off + 28, true),
      pitch: v.getFloat32(off + 32, true),
      hp: v.getUint8(off + 36),
      flags: v.getUint8(off + 37),
      weaponId: codeToWeapon(v.getUint8(off + 38)),
      activeSlot: (v.getUint8(off + 39) & 0x03) as ActiveSlot,
      ammo: v.getUint8(off + 40),
      maxHp: v.getUint8(off + 41),
      nadesLeft: v.getUint8(off + 42)
    });
    off += PLAYER_STRIDE;
  }

  const grenades: SnapshotGrenadeEntry[] = [];
  for (let i = 0; i < grenadeCount; i++) {
    grenades.push({
      id: v.getUint32(off, true),
      pos: { x: v.getFloat32(off + 4, true), y: v.getFloat32(off + 8, true), z: v.getFloat32(off + 12, true) },
      vel: { x: v.getFloat32(off + 16, true), y: v.getFloat32(off + 20, true), z: v.getFloat32(off + 24, true) }
    });
    off += GRENADE_STRIDE;
  }

  return { serverTick, ackSeq, matchRemainingSec, teamScores, players, grenades };
}

export interface KillEventPacket {
  killerHash: number;
  victimHash: number;
  weaponCode: number; // 0-3 gun, 4 knife, 5 frag
  isHeadshot: boolean;
}

export function encodeKillEvent(pkt: KillEventPacket): ArrayBuffer {
  const buf = new ArrayBuffer(11);
  const v = new DataView(buf);
  v.setUint8(0, BIN_MSG.S2C_KILL_EVENT);
  v.setUint8(1, pkt.weaponCode);
  v.setUint8(2, pkt.isHeadshot ? 1 : 0);
  v.setUint32(3, pkt.killerHash >>> 0, true);
  v.setUint32(7, pkt.victimHash >>> 0, true);
  return buf;
}

export function decodeKillEvent(buf: ArrayBuffer | Uint8Array): KillEventPacket {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const v = assertMinLength(u8, 11, 'decodeKillEvent');
  return {
    weaponCode: v.getUint8(1),
    isHeadshot: v.getUint8(2) === 1,
    killerHash: v.getUint32(3, true),
    victimHash: v.getUint32(7, true)
  };
}

export function encodeHitEvent(attackerHash: number, damage: number, isHeadshot: boolean): ArrayBuffer {
  const buf = new ArrayBuffer(7);
  const v = new DataView(buf);
  v.setUint8(0, BIN_MSG.S2C_HIT_EVENT);
  v.setUint32(1, attackerHash >>> 0, true);
  v.setUint8(5, Math.min(255, damage));
  v.setUint8(6, isHeadshot ? 1 : 0);
  return buf;
}

export function decodeHitEvent(buf: ArrayBuffer | Uint8Array): { attackerHash: number; damage: number; isHeadshot: boolean } {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const v = assertMinLength(u8, 7, 'decodeHitEvent');
  return {
    attackerHash: v.getUint32(1, true),
    damage: v.getUint8(5),
    isHeadshot: v.getUint8(6) === 1
  };
}

export function encodeExplosion(pos: Vec3): ArrayBuffer {
  const buf = new ArrayBuffer(13);
  const v = new DataView(buf);
  v.setUint8(0, BIN_MSG.S2C_EXPLOSION);
  v.setFloat32(1, pos.x, true);
  v.setFloat32(5, pos.y, true);
  v.setFloat32(9, pos.z, true);
  return buf;
}

export function decodeExplosion(buf: ArrayBuffer | Uint8Array): Vec3 {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const v = assertMinLength(u8, 13, 'decodeExplosion');
  return { x: v.getFloat32(1, true), y: v.getFloat32(5, true), z: v.getFloat32(9, true) };
}
