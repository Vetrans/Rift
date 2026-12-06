import type { FastifyInstance } from 'fastify';
import { LeaderboardModel } from '../models/Leaderboard.js';
import type { AuthService } from '../services/authService.js';
import { getBucketKeys } from '../services/economyService.js';
import { makeRequireAuth } from './auth.js';

export function registerLeaderboardRoutes(app: FastifyInstance, authService: AuthService): void {
  const requireAuth = makeRequireAuth(authService);

  app.get('/api/leaderboard', { preHandler: requireAuth }, async (req) => {
    const query = req.query as { period?: string; metric?: string; page?: string };
    const period = query.period === 'daily' || query.period === 'weekly' ? query.period : 'all';
    const metric = query.metric === 'wins' ? 'wins' : 'kills';
    const page = Math.max(0, Number.parseInt(query.page ?? '0', 10) || 0);
    const limit = 20;

    const bucketKey = getBucketKeys()[period];
    const rows = await LeaderboardModel.find({ period, bucketKey })
      .sort({ [metric]: -1, kills: -1 })
      .skip(page * limit)
      .limit(limit)
      .lean();

    return {
      period,
      metric,
      page,
      entries: rows.map((r, idx) => ({
        rank: page * limit + idx + 1,
        username: r.username,
        kills: r.kills,
        wins: r.wins
      }))
    };
  });
}
