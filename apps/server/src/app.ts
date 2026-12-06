import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';
import type { JWTVerifyGetKey } from 'jose';
import { toPublicUser, UserModel } from './models/User.js';
import { getAuthUserId, makeRequireAuth, registerAuthRoutes } from './routes/auth.js';
import { AuthService } from './services/authService.js';

export interface BuildAppOptions {
  googleClientId: string;
  jwtSecret: string;
  corsOrigin: string;
  jwksOverride?: JWTVerifyGetKey;
}

export async function buildApp(opts: BuildAppOptions): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });

  await app.register(helmet, { contentSecurityPolicy: false });
  await app.register(cors, {
    origin: opts.corsOrigin.split(',').map((s) => s.trim()),
    credentials: false
  });
  await app.register(rateLimit, { max: 180, timeWindow: '1 minute' });

  const authService = new AuthService(opts.googleClientId, opts.jwtSecret, opts.jwksOverride);
  app.decorate('authService', authService);

  app.get('/api/health', async () => ({ ok: true, service: 'deadshot-oss-server' }));

  registerAuthRoutes(app, authService);

  const requireAuth = makeRequireAuth(authService);
  app.get('/api/profile/me', { preHandler: requireAuth }, async (req, reply) => {
    const user = await UserModel.findById(getAuthUserId(req));
    if (!user) return reply.code(404).send({ error: 'User not found' });
    return { user: toPublicUser(user) };
  });

  return app;
}
