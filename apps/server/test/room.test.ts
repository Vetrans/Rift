import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import mongoose from 'mongoose';
import WebSocket from 'ws';
import {
  DEFAULT_MATCH_MODIFIERS,
  MAPS,
  encodeFire,
  encodeInput,
  decodeSnapshot
} from '@deadshot-oss/shared';
import { buildApp } from '../src/app.js';
import { MatchRoom } from '../src/game/Room.js';
import { UserModel } from '../src/models/User.js';
import { attachWebSocketServer } from '../src/ws/wsServer.js';

const TEST_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
const TEST_JWT_SECRET = 'test-secret-key-at-least-32-characters-long';
const TEST_DB_URI = process.env.TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27017/deadshot_oss_test';

describe('authoritative MatchRoom, lag compensation, spawns, grenades, and WS auth gate', () => {
  let privateKey: CryptoKey;
  let localJwks: ReturnType<typeof createLocalJWKSet>;

  beforeAll(async () => {
    const kp = await generateKeyPair('RS256');
    privateKey = kp.privateKey;
    const jwk = await exportJWK(kp.publicKey);
    localJwks = createLocalJWKSet({ keys: [{ ...jwk, kid: 'k1', alg: 'RS256', use: 'sig' }] });
    await mongoose.connect(TEST_DB_URI);
  });

  afterAll(async () => {
    await mongoose.disconnect();
  });

  it('rejects unauthenticated WS connections without a valid single-use ticket', async () => {
    const app = await buildApp({
      googleClientId: TEST_CLIENT_ID,
      jwtSecret: TEST_JWT_SECRET,
      corsOrigin: 'http://localhost:5173',
      jwksOverride: localJwks
    });
    const hub = attachWebSocketServer(app);
    const addr = await app.listen({ port: 0, host: '127.0.0.1' });
    const wsUrl = addr.replace('http://', 'ws://') + '/ws?ticket=invalid-ticket';

    const closeCode = await new Promise<number>((resolve) => {
      const ws = new WebSocket(wsUrl);
      ws.on('close', (code) => resolve(code));
      ws.on('error', () => {});
    });
    expect(closeCode).toBe(4401);

    // Valid user ticket connects cleanly
    const now = Math.floor(Date.now() / 1000);
    const cred = await new SignJWT({ sub: 'g-ws-1', email: 'ws1@gmail.com', email_verified: true })
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setIssuer('https://accounts.google.com')
      .setAudience(TEST_CLIENT_ID)
      .setIssuedAt(now)
      .setExpirationTime(now + 3600)
      .sign(privateKey);
    const authRes = await app.inject({ method: 'POST', url: '/api/auth/google', payload: { credential: cred } });
    const { token } = authRes.json();
    await app.inject({
      method: 'POST',
      url: '/api/auth/username',
      headers: { authorization: `Bearer ${token}` },
      payload: { username: 'WsPlayer' }
    });
    const tRes = await app.inject({
      method: 'POST',
      url: '/api/auth/ws-ticket',
      headers: { authorization: `Bearer ${token}` }
    });
    const { ticket } = tRes.json();

    const welcome = await new Promise<Record<string, unknown>>((resolve, reject) => {
      const ws = new WebSocket(addr.replace('http://', 'ws://') + `/ws?ticket=${ticket}`);
      ws.on('message', (data) => {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'welcome') {
          ws.close();
          resolve(msg);
        }
      });
      ws.on('error', reject);
    });
    expect(welcome.username).toBe('WsPlayer');

    await UserModel.deleteMany({ googleSub: 'g-ws-1' });
    hub.close();
    await app.close();
  });

  it('spawns with 1 selected gun + knife + 2 frag nades, rewinds hitboxes, drops zero items on death, and respawns at fixed safe spawn', () => {
    const room = new MatchRoom({
      id: 'test-room',
      mapId: 'outpost',
      mode: 'tdm',
      isRanked: false,
      isPublic: false,
      modifiers: DEFAULT_MATCH_MODIFIERS
    });

    room.addPlayer({ userId: 'u1', username: 'Shooter', team: 0 });
    room.addPlayer({ userId: 'u2', username: 'Target', team: 1 });

    room.selectWeaponAndSpawn('u1', 'sniper');
    room.selectWeaponAndSpawn('u2', 'ar');

    const p1 = room.getPlayer('u1')!;
    const p2 = room.getPlayer('u2')!;
    expect(p1.weaponId).toBe('sniper');
    expect(p1.nadesLeft).toBe(2);
    expect(p1.ammo).toBe(4);
    expect(MAPS.outpost.spawns.alpha.some((s) => Math.hypot(s.pos.x - p1.pos.x, s.pos.z - p1.pos.z) < 0.1)).toBe(true);

    // Position players in clear open lane for deterministic sniper headshot test
    p1.pos = { x: -10, y: 0, z: 6 };
    p1.yaw = 0;
    p2.pos = { x: -10, y: 0, z: -6 };
    room.recordHistoryFrame(1000);
    // Simulate p2 stepping away 80ms later, while p1 fires at clientTime=1000 (lag comp!)
    p2.pos = { x: -8.5, y: 0, z: -6 };
    room.recordHistoryFrame(1080);

    // Aim straight along -Z (yaw=0, pitch=0) from p1's eye (y=1.62) -> hits p2's head at 1000ms
    const fireBuf = encodeFire({
      seq: 1,
      clientTime: 1000,
      aimYaw: 0,
      aimPitch: 0,
      isAds: true
    });
    const events = room.handleBinaryMessage('u1', new Uint8Array(fireBuf), 1080);
    expect(p1.ammo).toBe(3);
    expect(p2.alive).toBe(false);
    expect(events.some((e) => e.kind === 'kill')).toBe(true);
    expect(room.getDroppedItems()).toHaveLength(0);

    // Throw frag grenades: limit is 2 per life, refreshed on respawn
    room.throwFrag('u1');
    room.throwFrag('u1');
    expect(p1.nadesLeft).toBe(0);
    expect(room.throwFrag('u1')).toBe(false);

    // Target respawns onto a fixed Bravo spawn with fresh 2 frag nades
    room.selectWeaponAndSpawn('u2', 'shotgun', 5000);
    const p2Respawned = room.getPlayer('u2')!;
    expect(p2Respawned.alive).toBe(true);
    expect(p2Respawned.weaponId).toBe('shotgun');
    expect(p2Respawned.nadesLeft).toBe(2);
    expect(MAPS.outpost.spawns.bravo.some((s) => Math.hypot(s.pos.x - p2Respawned.pos.x, s.pos.z - p2Respawned.pos.z) < 0.1)).toBe(true);

    // Input frame updates player physics
    const inBuf = encodeInput({
      seq: 2,
      tick: 2,
      yaw: 0,
      pitch: 0,
      forward: 1,
      strafe: 0,
      jump: false,
      crouch: false,
      slide: false,
      ads: false,
      activeSlot: 0
    });
    room.handleBinaryMessage('u1', new Uint8Array(inBuf), 1100);
    room.stepTick(1 / 60);
    expect(room.getPlayer('u1')!.pos.z).toBeLessThan(6);
  });

  it('auto-reloads on last bullet and syncs live matchRemainingSec in binary snapshot', () => {
    const room = new MatchRoom({
      id: 'auto-reload',
      mapId: 'outpost',
      mode: 'tdm',
      isRanked: false,
      isPublic: false,
      modifiers: DEFAULT_MATCH_MODIFIERS
    });
    room.started = true;
    room.addPlayer({ userId: 'u1', username: 'Rishi', team: 0 });
    room.selectWeaponAndSpawn('u1', 'sniper');
    const p1 = room.getPlayer('u1')!;
    p1.ammo = 1;
    p1.yaw = 0;
    const fireBuf = encodeFire({ seq: 1, clientTime: 5000, aimYaw: 0, aimPitch: 0, isAds: false });
    room.handleBinaryMessage('u1', new Uint8Array(fireBuf), 5000);
    expect(p1.ammo).toBe(0);
    expect(p1.reloadingUntil).toBeGreaterThan(5000);

    room.stepTick(1.0, 5050);
    const snap = decodeSnapshot(room.encodeSnapshotFor('u1', 5050));
    expect(snap.matchRemainingSec).toBe(299);
    expect(Boolean(snap.players[0].flags & 32)).toBe(true);
  });
});
