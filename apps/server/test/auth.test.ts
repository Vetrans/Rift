import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { exportJWK, generateKeyPair, SignJWT, createLocalJWKSet } from 'jose';
import mongoose from 'mongoose';
import { buildApp } from '../src/app.js';
import { InventoryItemModel } from '../src/models/InventoryItem.js';
import { UserModel } from '../src/models/User.js';

const TEST_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
const TEST_JWT_SECRET = 'test-secret-key-at-least-32-characters-long';
const TEST_DB_URI = process.env.TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27017/deadshot_oss_test';

let privateKey: CryptoKey;
let localJwks: ReturnType<typeof createLocalJWKSet>;

async function mintGoogleToken(claims: Record<string, unknown>, expOffsetSec = 3600): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT(claims)
    .setProtectedHeader({ alg: 'RS256', kid: 'test-kid-1' })
    .setIssuer('https://accounts.google.com')
    .setAudience(TEST_CLIENT_ID)
    .setIssuedAt(now)
    .setExpirationTime(now + expOffsetSec)
    .sign(privateKey);
}

describe('mandatory Google email auth and MongoDB onboarding', () => {
  beforeAll(async () => {
    const kp = await generateKeyPair('RS256');
    privateKey = kp.privateKey;
    const jwk = await exportJWK(kp.publicKey);
    localJwks = createLocalJWKSet({ keys: [{ ...jwk, kid: 'test-kid-1', alg: 'RS256', use: 'sig' }] });
    await mongoose.connect(TEST_DB_URI);
  });

  beforeEach(async () => {
    await Promise.all([
      UserModel.deleteMany({}),
      InventoryItemModel.deleteMany({})
    ]);
  });

  afterAll(async () => {
    await mongoose.disconnect();
  });

  it('authenticates verified Google email, seeds starter skins + 500 coins, and enforces no-guest on protected routes', async () => {
    const app = await buildApp({
      googleClientId: TEST_CLIENT_ID,
      jwtSecret: TEST_JWT_SECRET,
      corsOrigin: 'http://localhost:5173',
      jwksOverride: localJwks
    });

    // Unauthenticated guest access to protected endpoints must fail 401
    const guestProfile = await app.inject({ method: 'GET', url: '/api/profile/me' });
    expect(guestProfile.statusCode).toBe(401);

    const guestTicket = await app.inject({ method: 'POST', url: '/api/auth/ws-ticket' });
    expect(guestTicket.statusCode).toBe(401);

    // Unverified Google email must fail 401
    const unverifiedToken = await mintGoogleToken({
      sub: 'g-unverified',
      email: 'unverified@gmail.com',
      email_verified: false
    });
    const badRes = await app.inject({
      method: 'POST',
      url: '/api/auth/google',
      payload: { credential: unverifiedToken }
    });
    expect(badRes.statusCode).toBe(401);

    // Valid verified Google token succeeds and seeds starter items
    const validToken = await mintGoogleToken({
      sub: 'g-1001',
      email: 'player.one@gmail.com',
      email_verified: true,
      picture: 'https://example.com/avatar.png'
    });
    const okRes = await app.inject({
      method: 'POST',
      url: '/api/auth/google',
      payload: { credential: validToken }
    });
    expect(okRes.statusCode).toBe(200);
    const body = okRes.json();
    expect(body.token).toBeTruthy();
    expect(body.user.email).toBe('player.one@gmail.com');
    expect(body.user.coins).toBe(500);

    const starterItems = await InventoryItemModel.find({ userId: body.user.id });
    expect(starterItems).toHaveLength(5); // 4 default weapon skins + 1 default spray

    // Set unique username
    const unameRes = await app.inject({
      method: 'POST',
      url: '/api/auth/username',
      headers: { authorization: `Bearer ${body.token}` },
      payload: { username: 'RishiAce' }
    });
    expect(unameRes.statusCode).toBe(200);
    expect(unameRes.json().user.username).toBe('RishiAce');

    // Issue single-use WS ticket
    const ticketRes = await app.inject({
      method: 'POST',
      url: '/api/auth/ws-ticket',
      headers: { authorization: `Bearer ${body.token}` }
    });
    expect(ticketRes.statusCode).toBe(200);
    expect(typeof ticketRes.json().ticket).toBe('string');

    await app.close();
  });
});
