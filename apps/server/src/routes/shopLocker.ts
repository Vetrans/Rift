import { TradeUpSchema } from '@deadshot-oss/shared';
import type { FastifyInstance } from 'fastify';
import mongoose from 'mongoose';
import { InventoryItemModel, toInventoryDTO } from '../models/InventoryItem.js';
import { toPublicUser, UserModel } from '../models/User.js';
import type { AuthService } from '../services/authService.js';
import { buyShopItem, EconomyError, spinPrizeWheel, tradeUpSkins } from '../services/economyService.js';
import { getAuthUserId, makeRequireAuth } from './auth.js';

export function registerShopLockerRoutes(app: FastifyInstance, authService: AuthService): void {
  const requireAuth = makeRequireAuth(authService);

  app.get('/api/locker', { preHandler: requireAuth }, async (req) => {
    const items = await InventoryItemModel.find({ userId: getAuthUserId(req) }).sort({ acquiredAt: -1 });
    return { items: items.map(toInventoryDTO) };
  });

  app.post('/api/locker/equip', { preHandler: requireAuth }, async (req, reply) => {
    const { itemId } = (req.body ?? {}) as { itemId?: string };
    if (!itemId || !mongoose.isValidObjectId(itemId)) {
      return reply.code(400).send({ error: 'Valid itemId is required' });
    }

    const userId = getAuthUserId(req);
    const item = await InventoryItemModel.findOne({ _id: itemId, userId });
    if (!item) return reply.code(404).send({ error: 'Item not found in locker' });

    const field = item.itemType === 'spray' ? 'equippedSkins.spray' : `equippedSkins.${item.weaponId}`;
    const user = await UserModel.findByIdAndUpdate(
      userId,
      { $set: { [field]: item.skinId } },
      { new: true }
    );
    if (!user) return reply.code(404).send({ error: 'User not found' });
    return { user: toPublicUser(user) };
  });

  app.post('/api/locker/trade-up', { preHandler: requireAuth }, async (req, reply) => {
    const parsed = TradeUpSchema.safeParse(req.body);
    if (!parsed.success || !parsed.data.itemIds.every((id) => mongoose.isValidObjectId(id))) {
      return reply.code(400).send({ error: 'Exactly 6 valid itemIds are required' });
    }
    try {
      const result = await tradeUpSkins(getAuthUserId(req), parsed.data.itemIds);
      return reply.send(result);
    } catch (err) {
      if (err instanceof EconomyError) return reply.code(err.statusCode).send({ error: err.message });
      throw err;
    }
  });

  app.post('/api/shop/prize-wheel', { preHandler: requireAuth }, async (req, reply) => {
    try {
      const result = await spinPrizeWheel(getAuthUserId(req));
      return reply.send(result);
    } catch (err) {
      if (err instanceof EconomyError) return reply.code(err.statusCode).send({ error: err.message });
      throw err;
    }
  });

  app.post('/api/shop/buy', { preHandler: requireAuth }, async (req, reply) => {
    const { skinId } = (req.body ?? {}) as { skinId?: string };
    if (!skinId) return reply.code(400).send({ error: 'skinId is required' });
    try {
      const result = await buyShopItem(getAuthUserId(req), skinId);
      return reply.send(result);
    } catch (err) {
      if (err instanceof EconomyError) return reply.code(err.statusCode).send({ error: err.message });
      throw err;
    }
  });
}
