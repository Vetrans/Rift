import crypto from 'node:crypto';
import { createRemoteJWKSet, jwtVerify, SignJWT, type JWTVerifyGetKey } from 'jose';
import { SKINS, SPRAYS } from '@deadshot-oss/shared';
import { ChallengeProgressModel, type ChallengeTask } from '../models/ChallengeProgress.js';
import { InventoryItemModel } from '../models/InventoryItem.js';
import { UserModel, type UserDoc } from '../models/User.js';

const GOOGLE_JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

export interface VerifiedGoogleClaims {
  sub: string;
  email: string;
  emailVerified: boolean;
  picture: string | null;
}

export interface SessionPayload {
  userId: string;
  email: string;
}

interface TicketEntry {
  userId: string;
  expiresAt: number;
}

export class AuthService {
  private readonly secretKey: Uint8Array;
  private readonly wsTickets = new Map<string, TicketEntry>();

  constructor(
    private readonly googleClientId: string,
    jwtSecret: string,
    private readonly jwksOverride?: JWTVerifyGetKey
  ) {
    this.secretKey = new TextEncoder().encode(jwtSecret);
  }

  async verifyGoogleIdToken(idToken: string): Promise<VerifiedGoogleClaims> {
    if (!this.googleClientId) {
      throw new Error('GOOGLE_CLIENT_ID is not configured on the server');
    }
    const jwks = this.jwksOverride ?? GOOGLE_JWKS;
    const { payload } = await jwtVerify(idToken, jwks, {
      audience: this.googleClientId,
      issuer: ['https://accounts.google.com', 'accounts.google.com']
    });

    const email = typeof payload.email === 'string' ? payload.email.toLowerCase().trim() : '';
    const sub = typeof payload.sub === 'string' ? payload.sub : '';
    const emailVerified = payload.email_verified === true;
    const picture = typeof payload.picture === 'string' ? payload.picture : null;

    if (!sub || !email || !emailVerified) {
      throw new Error('Verified Google email address is required');
    }

    return { sub, email, emailVerified, picture };
  }

  async signSessionToken(user: UserDoc): Promise<string> {
    return new SignJWT({ email: user.email })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(user._id.toString())
      .setIssuedAt()
      .setExpirationTime('7d')
      .sign(this.secretKey);
  }

  async verifySessionToken(token: string): Promise<SessionPayload> {
    const { payload } = await jwtVerify(token, this.secretKey);
    if (!payload.sub || typeof payload.email !== 'string') {
      throw new Error('Invalid session token');
    }
    return { userId: payload.sub, email: payload.email };
  }

  issueWsTicket(userId: string): string {
    const now = Date.now();
    for (const [k, v] of this.wsTickets) {
      if (v.expiresAt < now) this.wsTickets.delete(k);
    }
    const ticket = crypto.randomBytes(24).toString('base64url');
    this.wsTickets.set(ticket, { userId, expiresAt: now + 60_000 });
    return ticket;
  }

  consumeWsTicket(ticket: string): string | null {
    const entry = this.wsTickets.get(ticket);
    if (!entry) return null;
    this.wsTickets.delete(ticket);
    if (entry.expiresAt < Date.now()) return null;
    return entry.userId;
  }

  async upsertGoogleUser(claims: VerifiedGoogleClaims): Promise<UserDoc> {
    let user = await UserModel.findOne({ googleSub: claims.sub });
    if (!user) {
      user = await UserModel.create({
        googleSub: claims.sub,
        email: claims.email,
        avatarUrl: claims.picture,
        coins: 500
      });
      await this.seedStarterAccount(user);
    } else if (claims.picture && user.avatarUrl !== claims.picture) {
      user.avatarUrl = claims.picture;
      await user.save();
    }
    return user;
  }

  private async seedStarterAccount(user: UserDoc): Promise<void> {
    const starterSkins = SKINS.filter((s) => s.rarity === 'common').map((s) => ({
      userId: user._id,
      itemType: 'skin' as const,
      weaponId: s.weaponId,
      skinId: s.id,
      rarity: s.rarity,
      wear: 'flawless' as const
    }));
    const starterSpray = {
      userId: user._id,
      itemType: 'spray' as const,
      weaponId: 'any' as const,
      skinId: SPRAYS[0].id,
      rarity: 'common' as const,
      wear: 'flawless' as const
    };
    await InventoryItemModel.insertMany([...starterSkins, starterSpray]);

    const now = new Date();
    const dailyReset = new Date(now.getTime() + 24 * 3600_000);
    const weeklyReset = new Date(now.getTime() + 7 * 24 * 3600_000);

    const dailyTasks: ChallengeTask[] = [
      { id: 'd_games', title: 'Play 2 Games', metric: 'games', target: 2, progress: 0, rewardCoins: 100, claimed: false },
      { id: 'd_kills', title: 'Get 15 Eliminations', metric: 'kills', target: 15, progress: 0, rewardCoins: 100, claimed: false },
      { id: 'd_shotgun', title: 'Get 5 Shotgun Elims', metric: 'shotgun_kills', target: 5, progress: 0, rewardCoins: 100, claimed: false }
    ];
    const weeklyTasks: ChallengeTask[] = [
      { id: 'w_games', title: 'Play 12 Games', metric: 'games', target: 12, progress: 0, rewardCoins: 250, claimed: false },
      { id: 'w_hs', title: 'Get 25 Headshots', metric: 'headshots', target: 25, progress: 0, rewardCoins: 250, claimed: false },
      { id: 'w_smg', title: 'Get 30 SMG Elims', metric: 'smg_kills', target: 30, progress: 0, rewardCoins: 250, claimed: false }
    ];

    await ChallengeProgressModel.insertMany([
      { userId: user._id, period: 'daily', resetAt: dailyReset, tasks: dailyTasks },
      { userId: user._id, period: 'weekly', resetAt: weeklyReset, tasks: weeklyTasks }
    ]);
  }
}
