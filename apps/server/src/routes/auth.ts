import { GoogleAuthSchema, UsernameSchema } from '@deadshot-oss/shared';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { toPublicUser, UserModel } from '../models/User.js';
import type { AuthService } from '../services/authService.js';

export function makeRequireAuth(authService: AuthService) {
  return async function requireAuth(req: FastifyRequest, reply: FastifyReply) {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      return reply.code(401).send({ error: 'Google login required' });
    }
    try {
      const session = await authService.verifySessionToken(header.slice(7));
      (req as FastifyRequest & { userId: string }).userId = session.userId;
    } catch {
      return reply.code(401).send({ error: 'Invalid or expired session' });
    }
  };
}

export function getAuthUserId(req: FastifyRequest): string {
  return (req as FastifyRequest & { userId: string }).userId;
}

export function registerAuthRoutes(app: FastifyInstance, authService: AuthService): void {
  const requireAuth = makeRequireAuth(authService);

  app.post('/api/auth/google', async (req, reply) => {
    const parsed = GoogleAuthSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid credential payload' });
    }
    try {
      const claims = await authService.verifyGoogleIdToken(parsed.data.credential);
      const user = await authService.upsertGoogleUser(claims);
      const token = await authService.signSessionToken(user);
      return reply.send({ token, user: toPublicUser(user) });
    } catch (err) {
      req.log.warn({ err }, 'Google auth rejected');
      return reply.code(401).send({ error: 'Verified Google account required' });
    }
  });

  app.post('/api/auth/username', { preHandler: requireAuth }, async (req, reply) => {
    const parsed = UsernameSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? 'Invalid username' });
    }
    const existing = await UserModel.findOne({ username: parsed.data.username });
    const userId = getAuthUserId(req);
    if (existing && existing._id.toString() !== userId) {
      return reply.code(409).send({ error: 'Username already taken' });
    }
    const user = await UserModel.findByIdAndUpdate(
      userId,
      { $set: { username: parsed.data.username } },
      { new: true }
    );
    if (!user) return reply.code(404).send({ error: 'User not found' });
    return reply.send({ user: toPublicUser(user) });
  });

  app.post('/api/auth/ws-ticket', { preHandler: requireAuth }, async (req, reply) => {
    const ticket = authService.issueWsTicket(getAuthUserId(req));
    return reply.send({ ticket });
  });
}
