import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import mongoose from 'mongoose';
import WebSocket from 'ws';
import {
  DEFAULT_MATCH_MODIFIERS,
  encodeFire,
  encodeInput
} from '@rift/shared';
import { buildApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import { MatchRoom } from '../src/game/Room.js';
import { ChallengeProgressModel } from '../src/models/ChallengeProgress.js';
import { InventoryItemModel } from '../src/models/InventoryItem.js';
import { LeaderboardModel } from '../src/models/Leaderboard.js';
import { UserModel } from '../src/models/User.js';
import { attachWebSocketServer } from '../src/ws/wsServer.js';

const TEST_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
const TEST_JWT_SECRET = 'test-secret-key-at-least-32-characters-long';
const TEST_DB_URI = process.env.TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27017/rift_test';

let privateKey: CryptoKey;
let localJwks: ReturnType<typeof createLocalJWKSet>;

async function signIn(app: Awaited<ReturnType<typeof buildApp>>, sub: string, email: string, username: string) {
  const now = Math.floor(Date.now() / 1000);
  const cred = await new SignJWT({ sub, email, email_verified: true })
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setIssuer('https://accounts.google.com')
    .setAudience(TEST_CLIENT_ID)
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(privateKey);
  const auth = await app.inject({ method: 'POST', url: '/api/auth/google', payload: { credential: cred } });
  const { token, user } = auth.json();
  await app.inject({
    method: 'POST',
    url: '/api/auth/username',
    headers: { authorization: `Bearer ${token}` },
    payload: { username }
  });
  return { token: token as string, userId: user.id as string };
}

describe('fix-pass server security, occlusion, concurrency, and validation', () => {
  beforeAll(async () => {
    const kp = await generateKeyPair('RS256');
    privateKey = kp.privateKey;
    const jwk = await exportJWK(kp.publicKey);
    localJwks = createLocalJWKSet({ keys: [{ ...jwk, kid: 'k1', alg: 'RS256', use: 'sig' }] });
    await mongoose.connect(TEST_DB_URI);
  });

  beforeEach(async () => {
    await Promise.all([
      UserModel.deleteMany({}),
      InventoryItemModel.deleteMany({}),
      ChallengeProgressModel.deleteMany({}),
      LeaderboardModel.deleteMany({})
    ]);
  });

  afterAll(async () => {
    await mongoose.disconnect();
  });

  it('rejects default JWT_SECRET in production and rejects unsolicited friend accept + malformed ObjectIds', async () => {
    const prevEnv = { ...process.env };
    process.env.NODE_ENV = 'production';
    process.env.GOOGLE_CLIENT_ID = TEST_CLIENT_ID;
    delete process.env.JWT_SECRET;
    expect(() => loadEnv()).toThrow();
    process.env = prevEnv;

    const app = await buildApp({
      googleClientId: TEST_CLIENT_ID,
      jwtSecret: TEST_JWT_SECRET,
      corsOrigin: 'http://localhost:5173',
      jwksOverride: localJwks
    });

    const u1 = await signIn(app, 'g-f1', 'f1@gmail.com', 'FriendOne');
    const u2 = await signIn(app, 'g-f2', 'f2@gmail.com', 'FriendTwo');

    // Accepting without an existing friend request must fail 404
    const unsol = await app.inject({
      method: 'POST',
      url: '/api/friends/respond',
      headers: { authorization: `Bearer ${u1.token}` },
      payload: { fromId: u2.userId, accept: true }
    });
    expect(unsol.statusCode).toBe(404);

    // Invalid ObjectId must return 400 instead of 500 CastError
    const badEquip = await app.inject({
      method: 'POST',
      url: '/api/locker/equip',
      headers: { authorization: `Bearer ${u1.token}` },
      payload: { itemId: 'not-an-object-id' }
    });
    expect(badEquip.statusCode).toBe(400);

    await app.close();
  });

  it('prevents concurrent challenge double-claims and overlapping Trade-Up skin destruction', async () => {
    const app = await buildApp({
      googleClientId: TEST_CLIENT_ID,
      jwtSecret: TEST_JWT_SECRET,
      corsOrigin: 'http://localhost:5173',
      jwksOverride: localJwks
    });
    const { token, userId } = await signIn(app, 'g-conc', 'conc@gmail.com', 'ConcUser');

    // Mark d_games completed
    await ChallengeProgressModel.updateOne(
      { userId, period: 'daily', 'tasks.id': 'd_games' },
      { $set: { 'tasks.$.progress': 2 } }
    );

    const [c1, c2] = await Promise.all([
      app.inject({
        method: 'POST',
        url: '/api/profile/challenges/claim',
        headers: { authorization: `Bearer ${token}` },
        payload: { period: 'daily', taskId: 'd_games' }
      }),
      app.inject({
        method: 'POST',
        url: '/api/profile/challenges/claim',
        headers: { authorization: `Bearer ${token}` },
        payload: { period: 'daily', taskId: 'd_games' }
      })
    ]);
    const codes = [c1.statusCode, c2.statusCode].sort();
    expect(codes).toEqual([200, 400]);
    const userAfterClaim = await UserModel.findById(userId);
    expect(userAfterClaim?.coins).toBe(600); // 500 + 100 once, never 700

    // Seed 7 uncommon skins; run two overlapping 6-item Trade-Ups concurrently
    const skins = await InventoryItemModel.insertMany(
      Array.from({ length: 7 }, () => ({
        userId,
        itemType: 'skin',
        weaponId: 'ar',
        skinId: 'tigris_ar',
        rarity: 'uncommon',
        wear: 'clean'
      }))
    );
    const ids = skins.map((s) => s._id.toString());
    const [t1, t2] = await Promise.all([
      app.inject({
        method: 'POST',
        url: '/api/locker/trade-up',
        headers: { authorization: `Bearer ${token}` },
        payload: { itemIds: ids.slice(0, 6) }
      }),
      app.inject({
        method: 'POST',
        url: '/api/locker/trade-up',
        headers: { authorization: `Bearer ${token}` },
        payload: { itemIds: ids.slice(1, 7) }
      })
    ]);
    expect([t1.statusCode, t2.statusCode].sort()).toEqual([200, 409]);
    // 1 unconsumed uncommon + 1 minted rare + 5 starter items = 7 total (never lost 1 skin!)
    const totalLeft = await InventoryItemModel.countDocuments({ userId });
    expect(totalLeft).toBe(7);

    await app.close();
  });

  it('blocks grenade splash through walls, enforces speedhack & aim checks, and protects public rooms from hijacking', async () => {
    const room = new MatchRoom({
      id: 'pub1',
      mapId: 'vineyard',
      mode: 'tdm',
      isRanked: true,
      isPublic: true,
      modifiers: DEFAULT_MATCH_MODIFIERS
    });
    room.started = true;
    room.addPlayer({ userId: 'u1', username: 'P1', team: 0 });
    room.addPlayer({ userId: 'u2', username: 'P2', team: 1 });
    // Public room must not assign a player as host
    expect(room.hostUserId).toBeNull();

    room.selectWeaponAndSpawn('u1', 'ar');
    room.selectWeaponAndSpawn('u2', 'ar');
    const p1 = room.getPlayer('u1')!;
    const p2 = room.getPlayer('u2')!;

    // Place p2 behind vy_arch_w1 (x:-16..-14, z:-9..-2)
    p2.pos = { x: -17.0, y: 0, z: -5.0 };
    p1.pos = { x: -12.0, y: 0, z: -5.0 };
    p1.yaw = Math.PI / 2; // facing -X toward wall
    // Force a grenade directly at x=-12.2, y=0.5, z=-5.0 (only 4.8m from p2 through vy_arch_w1!)
    room.injectTestGrenade({
      id: 99,
      ownerId: 'u1',
      ownerHash: p1.idHash,
      team: 0,
      pos: { x: -12.2, y: 0.5, z: -5.0 },
      vel: { x: 0, y: 0, z: 0 },
      fuseRemaining: 0.01
    });
    room.stepTick(1 / 60);
    // Wall vy_arch_w1 (-16..-14) blocks explosion -> p2 takes 0 damage!
    expect(room.getPlayer('u2')!.hp).toBe(100);

    // Speedhack check: sending 50 C2S_INPUT packets in same ms must cap movement step budget
    const startZ = room.getPlayer('u1')!.pos.z;
    for (let i = 0; i < 50; i++) {
      room.handleBinaryMessage(
        'u1',
        new Uint8Array(
          encodeInput({
            seq: i + 1,
            tick: i + 1,
            yaw: 0,
            pitch: 0,
            forward: 1,
            strafe: 0,
            jump: false,
            crouch: false,
            slide: false,
            ads: false,
            activeSlot: 0
          })
        ),
        2000
      );
    }
    const movedDist = Math.abs(room.getPlayer('u1')!.pos.z - startZ);
    expect(movedDist).toBeLessThan(1.0); // Capped to small burst budget, not 50 steps

    // Aim spoofing check: firing 180 deg opposite from player yaw must be rejected
    room.getPlayer('u1')!.yaw = 0;
    const spoofFire = encodeFire({ seq: 100, clientTime: 2000, aimYaw: Math.PI, aimPitch: 0, isAds: false });
    const spoofEvents = room.handleBinaryMessage('u1', new Uint8Array(spoofFire), 2000);
    expect(spoofEvents).toHaveLength(0);

    // Truncated WS binary & invalid JSON must not crash live WS server
    const app = await buildApp({
      googleClientId: TEST_CLIENT_ID,
      jwtSecret: TEST_JWT_SECRET,
      corsOrigin: 'http://localhost:5173',
      jwksOverride: localJwks
    });
    const hub = attachWebSocketServer(app);
    const addr = await app.listen({ port: 0, host: '127.0.0.1' });
    const u = await signIn(app, 'g-ws-bad', 'wsbad@gmail.com', 'SafeUser');
    const tRes = await app.inject({
      method: 'POST',
      url: '/api/auth/ws-ticket',
      headers: { authorization: `Bearer ${u.token}` }
    });
    const ws = new WebSocket(addr.replace('http://', 'ws://') + `/ws?ticket=${tRes.json().ticket}`);
    await new Promise<void>((res) => ws.on('open', () => res()));
    ws.send(new Uint8Array([0x01])); // truncated 1-byte binary frame
    ws.send(JSON.stringify({ type: 'queue_public', vetoMaps: 12345 }));
    ws.send(JSON.stringify({ type: 'select_class', weaponId: 'bazooka' }));
    await new Promise((r) => setTimeout(r, 100));
    expect(ws.readyState).toBe(WebSocket.OPEN);
    ws.close();
    hub.close();
    await app.close();
  });

  it('allows CORS preflight PATCH for settings and profile routes', async () => {
    const app = await buildApp({
      googleClientId: TEST_CLIENT_ID,
      jwtSecret: TEST_JWT_SECRET,
      corsOrigin: 'https://rift-fps.vercel.app',
      jwksOverride: localJwks
    });
    const preflight = await app.inject({
      method: 'OPTIONS',
      url: '/api/profile/settings',
      headers: {
        origin: 'https://rift-fps.vercel.app',
        'access-control-request-method': 'PATCH',
        'access-control-request-headers': 'content-type,authorization'
      }
    });
    expect(preflight.statusCode).toBe(204);
    expect(String(preflight.headers['access-control-allow-methods'] ?? '')).toContain('PATCH');
    await app.close();
  });
});
