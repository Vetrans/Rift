import type { FastifyInstance } from 'fastify';
import type { AuthService } from '../services/authService.js';
import { makeRequireAuth } from './auth.js';

export function registerMatchmakingRoutes(
  app: FastifyInstance,
  authService: AuthService,
  getOnlineCount: () => number = () => 0
): void {
  const requireAuth = makeRequireAuth(authService);

  app.addContentTypeParser('text/plain', { parseAs: 'string' }, (_req, body, done) => {
    done(null, body);
  });

  // Raw RTT ping target matching Deadshot's /rp pattern
  app.post('/rp', async (_req, reply) => {
    return reply.type('text/plain').send('pong');
  });

  app.get('/api/public/playercount', async () => ({
    online: getOnlineCount()
  }));

  app.get('/api/matchmaking/pingtargets', { preHandler: requireAuth }, async () => ({
    regions: [
      { id: 'global', name: 'Global (Primary)', path: '/rp' }
    ]
  }));
}
