import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';
import type { JWTVerifyGetKey } from 'jose';
import { registerAuthRoutes } from './routes/auth.js';
import { registerFriendsRoutes } from './routes/friends.js';
import { registerLeaderboardRoutes } from './routes/leaderboard.js';
import { registerMatchmakingRoutes } from './routes/matchmaking.js';
import { registerProfileRoutes } from './routes/profile.js';
import { registerShopLockerRoutes } from './routes/shopLocker.js';
import { AuthService } from './services/authService.js';

export interface BuildAppOptions {
  googleClientId: string;
  jwtSecret: string;
  corsOrigin: string;
  jwksOverride?: JWTVerifyGetKey;
  getOnlineCount?: () => number;
  isUserOnline?: (userId: string) => boolean;
}

export async function buildApp(opts: BuildAppOptions): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });

  await app.register(helmet, { contentSecurityPolicy: false });
  await app.register(cors, {
    origin: opts.corsOrigin.split(',').map((s) => s.trim()),
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: false
  });
  await app.register(rateLimit, { max: 240, timeWindow: '1 minute' });

  const authService = new AuthService(opts.googleClientId, opts.jwtSecret, opts.jwksOverride);
  app.decorate('authService', authService);

  app.get('/api/health', async () => ({ ok: true, service: 'rift-server' }));

  registerAuthRoutes(app, authService);
  registerProfileRoutes(app, authService);
  registerShopLockerRoutes(app, authService);
  registerFriendsRoutes(app, authService, opts.isUserOnline);
  registerLeaderboardRoutes(app, authService);
  registerMatchmakingRoutes(app, authService, opts.getOnlineCount);

  return app;
}
