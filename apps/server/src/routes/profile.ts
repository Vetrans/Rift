import { ClanTagSchema, SettingsSchema } from '@deadshot-oss/shared';
import type { FastifyInstance } from 'fastify';
import { ChallengeProgressModel } from '../models/ChallengeProgress.js';
import { InventoryItemModel } from '../models/InventoryItem.js';
import { LeaderboardModel } from '../models/Leaderboard.js';
import { toPublicUser, UserModel } from '../models/User.js';
import { claimChallenge, EconomyError } from '../services/economyService.js';
import type { AuthService } from '../services/authService.js';
import { getAuthUserId, makeRequireAuth } from './auth.js';

export function registerProfileRoutes(app: FastifyInstance, authService: AuthService): void {
  const requireAuth = makeRequireAuth(authService);

  app.get('/api/profile/me', { preHandler: requireAuth }, async (req, reply) => {
    const userId = getAuthUserId(req);
    const [user, challenges] = await Promise.all([
      UserModel.findById(userId),
      ChallengeProgressModel.find({ userId })
    ]);
    if (!user) return reply.code(404).send({ error: 'User not found' });
    return {
      user: toPublicUser(user),
      challenges: challenges.map((c) => ({
        period: c.period,
        resetAt: c.resetAt.toISOString(),
        tasks: c.tasks
      }))
    };
  });

  app.patch('/api/profile/settings', { preHandler: requireAuth }, async (req, reply) => {
    const parsed = SettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid settings payload' });
    }
    const user = await UserModel.findByIdAndUpdate(
      getAuthUserId(req),
      { $set: { settings: parsed.data } },
      { new: true }
    );
    if (!user) return reply.code(404).send({ error: 'User not found' });
    return { user: toPublicUser(user) };
  });

  app.patch('/api/profile/clantag', { preHandler: requireAuth }, async (req, reply) => {
    const parsed = ClanTagSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid clan tag' });
    }
    const user = await UserModel.findByIdAndUpdate(
      getAuthUserId(req),
      { $set: { clanTag: parsed.data.clanTag } },
      { new: true }
    );
    if (!user) return reply.code(404).send({ error: 'User not found' });
    return { user: toPublicUser(user) };
  });

  app.post('/api/profile/challenges/claim', { preHandler: requireAuth }, async (req, reply) => {
    const body = req.body as { period?: 'daily' | 'weekly'; taskId?: string };
    if (!body?.period || !body?.taskId) {
      return reply.code(400).send({ error: 'period and taskId required' });
    }
    try {
      const res = await claimChallenge(getAuthUserId(req), body.period, body.taskId);
      return reply.send(res);
    } catch (err) {
      if (err instanceof EconomyError) return reply.code(err.statusCode).send({ error: err.message });
      throw err;
    }
  });

  app.delete('/api/profile/account', { preHandler: requireAuth }, async (req, reply) => {
    const userId = getAuthUserId(req);
    await Promise.all([
      InventoryItemModel.deleteMany({ userId }),
      ChallengeProgressModel.deleteMany({ userId }),
      LeaderboardModel.deleteMany({ userId }),
      UserModel.updateMany({}, { $pull: { friends: userId, friendRequests: { from: userId } } }),
      UserModel.findByIdAndDelete(userId)
    ]);
    return reply.send({ deleted: true });
  });
}
