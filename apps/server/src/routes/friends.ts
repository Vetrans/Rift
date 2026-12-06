import { FriendActionSchema } from '@deadshot-oss/shared';
import type { FastifyInstance } from 'fastify';
import mongoose from 'mongoose';
import { UserModel } from '../models/User.js';
import type { AuthService } from '../services/authService.js';
import { getAuthUserId, makeRequireAuth } from './auth.js';

export function registerFriendsRoutes(
  app: FastifyInstance,
  authService: AuthService,
  isUserOnline?: (userId: string) => boolean
): void {
  const requireAuth = makeRequireAuth(authService);

  app.get('/api/friends', { preHandler: requireAuth }, async (req, reply) => {
    const user = await UserModel.findById(getAuthUserId(req))
      .populate('friends', 'username clanTag avatarUrl')
      .populate('friendRequests.from', 'username clanTag avatarUrl');
    if (!user) return reply.code(404).send({ error: 'User not found' });

    const friends = (user.friends as unknown as Array<{ _id: unknown; username: string; clanTag: string; avatarUrl: string | null }>).map((f) => {
      const id = String(f._id);
      return {
        id,
        username: f.username,
        clanTag: f.clanTag,
        avatarUrl: f.avatarUrl,
        online: isUserOnline ? isUserOnline(id) : false
      };
    });

    const requests = user.friendRequests.map((r) => {
      const from = r.from as unknown as { _id: unknown; username: string; clanTag: string };
      return {
        fromId: String(from._id),
        username: from.username,
        clanTag: from.clanTag,
        createdAt: r.createdAt.toISOString()
      };
    });

    return { friends, requests };
  });

  app.post('/api/friends/request', { preHandler: requireAuth }, async (req, reply) => {
    const parsed = FriendActionSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Valid username required' });

    const userId = getAuthUserId(req);
    const target = await UserModel.findOne({ username: parsed.data.username });
    if (!target) return reply.code(404).send({ error: 'Player not found' });
    if (target._id.toString() === userId) return reply.code(400).send({ error: 'Cannot add yourself' });

    const alreadyFriend = target.friends.some((f) => f.toString() === userId);
    if (alreadyFriend) return reply.code(409).send({ error: 'Already friends' });

    const alreadyReq = target.friendRequests.some((r) => r.from.toString() === userId);
    if (!alreadyReq) {
      target.friendRequests.push({ from: userId as unknown as typeof target._id, createdAt: new Date() });
      await target.save();
    }
    return { sent: true };
  });

  app.post('/api/friends/respond', { preHandler: requireAuth }, async (req, reply) => {
    const { fromId, accept } = (req.body ?? {}) as { fromId?: string; accept?: boolean };
    if (!fromId || !mongoose.isValidObjectId(fromId)) {
      return reply.code(400).send({ error: 'Valid fromId required' });
    }

    const userId = getAuthUserId(req);
    const user = await UserModel.findById(userId);
    if (!user) return reply.code(404).send({ error: 'User not found' });

    const hasPendingRequest = user.friendRequests.some((r) => r.from.toString() === fromId);
    if (!hasPendingRequest) {
      return reply.code(404).send({ error: 'Friend request not found' });
    }

    user.friendRequests = user.friendRequests.filter((r) => r.from.toString() !== fromId);
    if (accept) {
      if (!user.friends.some((f) => f.toString() === fromId)) {
        user.friends.push(fromId as unknown as typeof user._id);
      }
      await UserModel.findByIdAndUpdate(fromId, { $addToSet: { friends: user._id } });
    }
    await user.save();
    return { ok: true };
  });

  app.delete('/api/friends/:friendId', { preHandler: requireAuth }, async (req, reply) => {
    const userId = getAuthUserId(req);
    const { friendId } = req.params as { friendId: string };
    if (!mongoose.isValidObjectId(friendId)) {
      return reply.code(400).send({ error: 'Valid friendId required' });
    }
    await Promise.all([
      UserModel.findByIdAndUpdate(userId, { $pull: { friends: friendId } }),
      UserModel.findByIdAndUpdate(friendId, { $pull: { friends: userId } })
    ]);
    return { removed: true };
  });
}
