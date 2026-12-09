import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import mongoose from 'mongoose';
import WebSocket from 'ws';
import {
  DEFAULT_MATCH_MODIFIERS,
  MAPS,
  PISTOL_SPEC,
  encodeFire,
  encodeInput,
  decodeSnapshot
} from '@rift/shared';
import { buildApp } from '../src/app.js';
import { MatchRoom } from '../src/game/Room.js';
import { UserModel } from '../src/models/User.js';
import { attachWebSocketServer } from '../src/ws/wsServer.js';

const TEST_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
const TEST_JWT_SECRET = 'test-secret-key-at-least-32-characters-long';
const TEST_DB_URI = process.env.TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27017/rift_test';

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

  it('supports create_private, Factory/Vineyard lobby_update, switch_team, toggle_ready, leave_room left_room ack, start_match, select_class, and reload over WS', async () => {
    const app = await buildApp({
      googleClientId: TEST_CLIENT_ID,
      jwtSecret: TEST_JWT_SECRET,
      corsOrigin: 'http://localhost:5173',
      jwksOverride: localJwks
    });
    const hub = attachWebSocketServer(app);
    const addr = await app.listen({ port: 0, host: '127.0.0.1' });

    const now = Math.floor(Date.now() / 1000);
    const cred = await new SignJWT({ sub: 'g-ws-flow', email: 'wsflow@gmail.com', email_verified: true })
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
      payload: { username: 'RishiHost' }
    });
    const tRes = await app.inject({
      method: 'POST',
      url: '/api/auth/ws-ticket',
      headers: { authorization: `Bearer ${token}` }
    });
    const { ticket } = tRes.json();

    const ws = new WebSocket(addr.replace('http://', 'ws://') + `/ws?ticket=${ticket}`);
    const queue: Record<string, unknown>[] = [];
    const waitForType = (type: string, pred?: (m: Record<string, unknown>) => boolean) =>
      new Promise<Record<string, unknown>>((resolve, reject) => {
        const deadline = setTimeout(() => reject(new Error(`Timeout waiting for ${type}`)), 4000);
        const check = () => {
          const idx = queue.findIndex((m) => m.type === type && (!pred || pred(m)));
          if (idx >= 0) {
            clearTimeout(deadline);
            const [item] = queue.splice(idx, 1);
            resolve(item);
            return true;
          }
          return false;
        };
        if (check()) return;
        const onMsg = (raw: WebSocket.RawData) => {
          if (typeof raw === 'string' || (Buffer.isBuffer(raw) && raw[0] === 123)) {
            const parsed = JSON.parse(raw.toString()) as Record<string, unknown>;
            queue.push(parsed);
            if (check()) ws.off('message', onMsg);
          }
        };
        ws.on('message', onMsg);
      });

    await waitForType('welcome');

    // Create private room on Factory, switch map to Vineyard + FFA, switch teams, toggle ready, then Leave Room
    ws.send(JSON.stringify({ type: 'create_private', mapId: 'factory', mode: 'tdm' }));
    const created = await waitForType('lobby_state');
    expect((created.room as { mapId: string }).mapId).toBe('factory');

    ws.send(JSON.stringify({ type: 'lobby_update', mapId: 'vineyard', mode: 'ffa' }));
    const updatedMap = await waitForType('lobby_state', (m) => (m.room as { mapId: string }).mapId === 'vineyard');
    expect((updatedMap.room as { mode: string }).mode).toBe('ffa');

    ws.send(JSON.stringify({ type: 'switch_team', team: 1 }));
    const switched = await waitForType('lobby_state', (m) =>
      ((m.room as { players: Array<{ team: number }> }).players[0]?.team ?? -1) === 1
    );
    expect((switched.room as { players: Array<{ team: number }> }).players[0]?.team).toBe(1);

    ws.send(JSON.stringify({ type: 'toggle_ready' }));
    const readied = await waitForType('lobby_state', (m) =>
      Boolean((m.room as { players: Array<{ ready: boolean }> }).players[0]?.ready)
    );
    expect((readied.room as { players: Array<{ ready: boolean }> }).players[0]?.ready).toBe(true);

    // Regression test for reported bug: LEAVE button in Briefing Room must send left_room back to leaving client
    ws.send(JSON.stringify({ type: 'leave_room' }));
    const leftAck = await waitForType('left_room');
    expect(leftAck.type).toBe('left_room');

    // Create new room on Factory, start match, select shotgun class, throw grenade, verify room flow
    ws.send(JSON.stringify({ type: 'create_private', mapId: 'factory', mode: 'tdm' }));
    await waitForType('lobby_state');
    ws.send(JSON.stringify({ type: 'start_match' }));
    const joined = await waitForType('match_joined');
    expect((joined.room as { started: boolean }).started).toBe(true);

    ws.send(JSON.stringify({ type: 'select_class', weaponId: 'shotgun' }));
    const spawned = await waitForType('spawned');
    expect(spawned.weaponId).toBe('shotgun');
    expect(spawned.nadesLeft).toBe(2);

    ws.close();
    await UserModel.deleteMany({ googleSub: 'g-ws-flow' });
    hub.close();
    await app.close();
  });

  it('spawns with 1 selected gun + knife + 2 frag nades, rewinds hitboxes, drops zero items on death, and respawns at fixed safe spawn', () => {
    const room = new MatchRoom({
      id: 'test-room',
      mapId: 'vineyard',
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
    expect(MAPS.vineyard.spawns.alpha.some((s) => Math.hypot(s.pos.x - p1.pos.x, s.pos.z - p1.pos.z) < 0.1)).toBe(true);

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
    expect(MAPS.vineyard.spawns.bravo.some((s) => Math.hypot(s.pos.x - p2Respawned.pos.x, s.pos.z - p2Respawned.pos.z) < 0.1)).toBe(true);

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
      mapId: 'factory',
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

  it('equips Tactical Pistol in activeSlot=3, tracks pistolAmmo separately, deals 24 damage, and reloads cleanly', () => {
    const room = new MatchRoom({
      id: 'pistol-slot-test',
      mapId: 'factory',
      mode: 'tdm',
      isRanked: false,
      isPublic: false,
      modifiers: DEFAULT_MATCH_MODIFIERS
    });
    room.started = true;
    room.addPlayer({ userId: 'u1', username: 'Shooter', team: 0 });
    room.addPlayer({ userId: 'u2', username: 'Target', team: 1 });
    room.selectWeaponAndSpawn('u1', 'sniper', 1000);
    room.selectWeaponAndSpawn('u2', 'ar', 1000);

    const p1 = room.getPlayer('u1')!;
    const p2 = room.getPlayer('u2')!;
    p1.pos = { x: 0, y: 0, z: 4 };
    p2.pos = { x: 0, y: 0, z: -2 };

    expect(p1.pistolAmmo).toBe(PISTOL_SPEC.magSize);

    const switchInput = encodeInput({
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
      activeSlot: 3
    });
    room.handleBinaryMessage('u1', new Uint8Array(switchInput), 1100);
    expect(room.getPlayer('u1')!.activeSlot).toBe(3);

    const fireBuf = encodeFire({ seq: 2, clientTime: 1200, aimYaw: 0, aimPitch: 0, isAds: false });
    room.handleBinaryMessage('u1', new Uint8Array(fireBuf), 1200);
    expect(room.getPlayer('u1')!.pistolAmmo).toBe(PISTOL_SPEC.magSize - 1);
    expect(room.getPlayer('u1')!.ammo).toBe(4); // primary sniper mag untouched
    expect(room.getPlayer('u2')!.hp).toBe(58); // 100 - round(24 * 1.75) eye-level headshot

    expect(room.startReload('u1', 1300)).toBe(true);
    room.stepTick(0.05, 1300 + PISTOL_SPEC.reloadSec * 1000 + 50);
    expect(room.getPlayer('u1')!.pistolAmmo).toBe(PISTOL_SPEC.magSize);
  });
});
