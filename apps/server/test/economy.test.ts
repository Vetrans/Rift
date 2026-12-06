import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import mongoose from 'mongoose';
import { buildApp } from '../src/app.js';
import { ChallengeProgressModel } from '../src/models/ChallengeProgress.js';
import { InventoryItemModel } from '../src/models/InventoryItem.js';
import { LeaderboardModel } from '../src/models/Leaderboard.js';
import { UserModel } from '../src/models/User.js';
import { recordRankedMatchOutcome } from '../src/services/economyService.js';

const TEST_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
const TEST_JWT_SECRET = 'test-secret-key-at-least-32-characters-long';
const TEST_DB_URI = process.env.TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27017/deadshot_oss_test';

let privateKey: CryptoKey;
let localJwks: ReturnType<typeof createLocalJWKSet>;

async function signInTestUser(app: Awaited<ReturnType<typeof buildApp>>, sub: string, email: string, username: string) {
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

describe('economy, trade-up, challenges, friends, and leaderboard', () => {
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

  it('spins Prize Wheel at 500 coins, rejects insufficient balance, and enforces 6-item same-rarity Trade-Up', async () => {
    const app = await buildApp({
      googleClientId: TEST_CLIENT_ID,
      jwtSecret: TEST_JWT_SECRET,
      corsOrigin: 'http://localhost:5173',
      jwksOverride: localJwks
    });
    const { token, userId } = await signInTestUser(app, 'g-econ-1', 'econ1@gmail.com', 'EconTester');

    // First spin costs 500 starter coins -> succeeds
    const spin1 = await app.inject({
      method: 'POST',
      url: '/api/shop/prize-wheel',
      headers: { authorization: `Bearer ${token}` }
    });
    expect(spin1.statusCode).toBe(200);
    expect(spin1.json().coins).toBe(0);
    expect(spin1.json().item.skinId).toBeTruthy();

    // Second spin with 0 coins fails 400 without negative balance
    const spin2 = await app.inject({
      method: 'POST',
      url: '/api/shop/prize-wheel',
      headers: { authorization: `Bearer ${token}` }
    });
    expect(spin2.statusCode).toBe(400);

    // Seed 6 uncommon skins for Trade-Up -> produces 1 rare skin
    const uncommons = await InventoryItemModel.insertMany(
      Array.from({ length: 6 }, () => ({
        userId,
        itemType: 'skin',
        weaponId: 'ar',
        skinId: 'tigris_ar',
        rarity: 'uncommon',
        wear: 'clean'
      }))
    );
    const ids = uncommons.map((d) => d._id.toString());

    // Mixed/duplicate check fails 400
    const dupRes = await app.inject({
      method: 'POST',
      url: '/api/locker/trade-up',
      headers: { authorization: `Bearer ${token}` },
      payload: { itemIds: [ids[0], ids[0], ids[1], ids[2], ids[3], ids[4]] }
    });
    expect(dupRes.statusCode).toBe(400);

    // Valid 6 uncommon -> 1 rare
    const tradeRes = await app.inject({
      method: 'POST',
      url: '/api/locker/trade-up',
      headers: { authorization: `Bearer ${token}` },
      payload: { itemIds: ids }
    });
    expect(tradeRes.statusCode).toBe(200);
    expect(tradeRes.json().item.rarity).toBe('rare');
    const remainingUncommons = await InventoryItemModel.countDocuments({ _id: { $in: ids } });
    expect(remainingUncommons).toBe(0);

    await app.close();
  });

  it('updates stats, coins, challenges, and leaderboards ONLY for ranked public matches', async () => {
    const app = await buildApp({
      googleClientId: TEST_CLIENT_ID,
      jwtSecret: TEST_JWT_SECRET,
      corsOrigin: 'http://localhost:5173',
      jwksOverride: localJwks
    });
    const { token, userId } = await signInTestUser(app, 'g-rank-1', 'rank1@gmail.com', 'RankHero');

    // Unranked private match does not mutate stats, coins, or leaderboard
    await recordRankedMatchOutcome({
      isRanked: false,
      participants: [{ userId, kills: 12, deaths: 2, headshots: 4, weaponKills: { shotgun: 5 }, won: true }]
    });
    const afterUnranked = await UserModel.findById(userId);
    expect(afterUnranked?.stats.kills).toBe(0);
    expect(afterUnranked?.coins).toBe(500);

    // Ranked public match updates stats, coins, challenges, and leaderboard
    await recordRankedMatchOutcome({
      isRanked: true,
      participants: [{ userId, kills: 10, deaths: 3, headshots: 4, weaponKills: { shotgun: 5 }, won: true }]
    });
    const afterRanked = await UserModel.findById(userId);
    expect(afterRanked?.stats).toMatchObject({ gamesPlayed: 1, wins: 1, kills: 10, deaths: 3, headshots: 4 });
    // 500 + 10*10 (kills) + 50 (win) + 25 (completion) = 675
    expect(afterRanked?.coins).toBe(675);

    const lbRes = await app.inject({
      method: 'GET',
      url: '/api/leaderboard?period=all&metric=kills',
      headers: { authorization: `Bearer ${token}` }
    });
    expect(lbRes.statusCode).toBe(200);
    expect(lbRes.json().entries[0]).toMatchObject({ username: 'RankHero', kills: 10, wins: 1 });

    // Ping endpoints
    const rp = await app.inject({
      method: 'POST',
      url: '/rp',
      headers: { 'content-type': 'text/plain' },
      payload: 'hi'
    });
    expect(rp.statusCode).toBe(200);
    expect(rp.body).toBe('pong');

    await app.close();
  });
});
