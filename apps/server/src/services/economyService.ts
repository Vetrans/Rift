import {
  PRIZE_WHEEL_COST,
  PRIZE_WHEEL_ODDS,
  RARITY_ORDER,
  SHOP_BUNDLE_NEON_COST,
  SHOP_SINGLE_NEON_COST,
  SKINS,
  WEAR_TIERS,
  type Rarity,
  type WeaponId,
  type WearTier
} from '@deadshot-oss/shared';
import { randomUUID } from 'node:crypto';
import mongoose, { type ClientSession } from 'mongoose';
import { supportsTransactions } from '../db/connection.js';
import { ChallengeProgressModel, type ChallengeTask } from '../models/ChallengeProgress.js';
import { InventoryItemModel, toInventoryDTO } from '../models/InventoryItem.js';
import { LeaderboardModel } from '../models/Leaderboard.js';
import { UserModel } from '../models/User.js';

function randomWear(): WearTier {
  return WEAR_TIERS[Math.floor(Math.random() * WEAR_TIERS.length)];
}

function rollPrizeWheelRarity(): Exclude<Rarity, 'common'> {
  const roll = Math.random() * 100;
  let acc = 0;
  for (const [rarity, weight] of Object.entries(PRIZE_WHEEL_ODDS) as Array<[Exclude<Rarity, 'common'>, number]>) {
    acc += weight;
    if (roll < acc) return rarity;
  }
  return 'uncommon';
}

function pickSkinByRarity(rarity: Rarity) {
  const pool = SKINS.filter((s) => s.rarity === rarity);
  return pool[Math.floor(Math.random() * pool.length)];
}

export async function runWithOptionalTransaction<T>(fn: (session: ClientSession | null) => Promise<T>): Promise<T> {
  if (!(await supportsTransactions())) {
    return fn(null);
  }
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const out = await fn(session);
    await session.commitTransaction();
    return out;
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    session.endSession();
  }
}

export class EconomyError extends Error {
  constructor(public readonly statusCode: number, message: string) {
    super(message);
  }
}

export async function spinPrizeWheel(userId: string) {
  return runWithOptionalTransaction(async (session) => {
    const updatedUser = await UserModel.findOneAndUpdate(
      { _id: userId, coins: { $gte: PRIZE_WHEEL_COST } },
      { $inc: { coins: -PRIZE_WHEEL_COST } },
      { new: true, session }
    );
    if (!updatedUser) {
      throw new EconomyError(400, `Need ${PRIZE_WHEEL_COST} Coins to spin the Prize Wheel`);
    }
    const rarity = rollPrizeWheelRarity();
    const skin = pickSkinByRarity(rarity);
    const [created] = await InventoryItemModel.create(
      [
        {
          userId: updatedUser._id,
          itemType: 'skin',
          weaponId: skin.weaponId,
          skinId: skin.id,
          rarity: skin.rarity,
          wear: randomWear()
        }
      ],
      { session }
    );
    return { coins: updatedUser.coins, item: toInventoryDTO(created) };
  });
}

export async function buyShopItem(userId: string, skinId: string | 'neon_bundle') {
  return runWithOptionalTransaction(async (session) => {
    if (skinId === 'neon_bundle') {
      const updated = await UserModel.findOneAndUpdate(
        { _id: userId, coins: { $gte: SHOP_BUNDLE_NEON_COST } },
        { $inc: { coins: -SHOP_BUNDLE_NEON_COST } },
        { new: true, session }
      );
      if (!updated) throw new EconomyError(400, `Need ${SHOP_BUNDLE_NEON_COST} Coins for Neon Bundle`);
      const neonSkins = SKINS.filter((s) => s.id.startsWith('neon_'));
      const created = await InventoryItemModel.insertMany(
        neonSkins.map((s) => ({
          userId: updated._id,
          itemType: 'skin' as const,
          weaponId: s.weaponId,
          skinId: s.id,
          rarity: s.rarity,
          wear: 'flawless' as const
        })),
        { session }
      );
      return { coins: updated.coins, items: created.map(toInventoryDTO) };
    }

    const skin = SKINS.find((s) => s.id === skinId && s.rarity === 'legendary');
    if (!skin) throw new EconomyError(404, 'Shop item not found');

    const updated = await UserModel.findOneAndUpdate(
      { _id: userId, coins: { $gte: SHOP_SINGLE_NEON_COST } },
      { $inc: { coins: -SHOP_SINGLE_NEON_COST } },
      { new: true, session }
    );
    if (!updated) throw new EconomyError(400, `Need ${SHOP_SINGLE_NEON_COST} Coins`);

    const [created] = await InventoryItemModel.create(
      [
        {
          userId: updated._id,
          itemType: 'skin',
          weaponId: skin.weaponId,
          skinId: skin.id,
          rarity: skin.rarity,
          wear: 'flawless'
        }
      ],
      { session }
    );
    return { coins: updated.coins, items: [toInventoryDTO(created)] };
  });
}

export async function tradeUpSkins(userId: string, itemIds: string[]) {
  const uniqueIds = Array.from(new Set(itemIds));
  if (uniqueIds.length !== 6) {
    throw new EconomyError(400, 'Trade Up requires 6 distinct skin items');
  }

  return runWithOptionalTransaction(async (session) => {
    const lockToken = session ? null : randomUUID();
    if (lockToken) {
      const lockRes = await InventoryItemModel.updateMany(
        { _id: { $in: uniqueIds }, userId, itemType: 'skin', tradeLock: null },
        { $set: { tradeLock: lockToken } }
      );
      if (lockRes.modifiedCount !== 6) {
        await InventoryItemModel.updateMany(
          { _id: { $in: uniqueIds }, tradeLock: lockToken },
          { $set: { tradeLock: null } }
        );
        throw new EconomyError(409, 'Trade Up conflict; please retry');
      }
    }

    try {
      const items = await InventoryItemModel.find({
        _id: { $in: uniqueIds },
        userId,
        itemType: 'skin',
        ...(lockToken ? { tradeLock: lockToken } : {})
      }).session(session);

      if (items.length !== 6) {
        throw new EconomyError(400, 'All 6 selected skins must exist in your locker');
      }

      const baseRarity = items[0].rarity;
      if (!items.every((i) => i.rarity === baseRarity)) {
        throw new EconomyError(400, 'All 6 skins must share the exact same rarity');
      }
      if (baseRarity === 'legendary') {
        throw new EconomyError(400, 'Legendary skins cannot be traded up further');
      }

      const nextRarity = RARITY_ORDER[RARITY_ORDER.indexOf(baseRarity) + 1];
      const delRes = await InventoryItemModel.deleteMany({
        _id: { $in: uniqueIds },
        userId,
        ...(lockToken ? { tradeLock: lockToken } : {})
      }).session(session);
      if (delRes.deletedCount !== 6) {
        throw new EconomyError(409, 'Trade Up conflict; please retry');
      }

      const rewardSkin = pickSkinByRarity(nextRarity);
      const [minted] = await InventoryItemModel.create(
        [
          {
            userId,
            itemType: 'skin',
            weaponId: rewardSkin.weaponId,
            skinId: rewardSkin.id,
            rarity: rewardSkin.rarity,
            wear: randomWear()
          }
        ],
        { session }
      );
      return { item: toInventoryDTO(minted) };
    } catch (err) {
      if (lockToken) {
        await InventoryItemModel.updateMany(
          { _id: { $in: uniqueIds }, tradeLock: lockToken },
          { $set: { tradeLock: null } }
        );
      }
      throw err;
    }
  });
}

export function getBucketKeys(now = new Date()) {
  const day = now.toISOString().slice(0, 10);
  const jan1 = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
  const weekNum = Math.ceil(((now.getTime() - jan1.getTime()) / 86400000 + jan1.getUTCDay() + 1) / 7);
  const week = `${now.getUTCFullYear()}-W${String(weekNum).padStart(2, '0')}`;
  return { daily: day, weekly: week, all: 'all' };
}

export interface MatchParticipantOutcome {
  userId: string;
  kills: number;
  deaths: number;
  headshots: number;
  weaponKills: Partial<Record<WeaponId, number>>;
  won: boolean;
}

export async function recordRankedMatchOutcome(input: {
  isRanked: boolean;
  participants: MatchParticipantOutcome[];
}): Promise<void> {
  if (!input.isRanked || input.participants.length === 0) return;

  const buckets = getBucketKeys();

  for (const p of input.participants) {
    const coinsEarned = p.kills * 10 + (p.won ? 50 : 0) + 25;
    const user = await UserModel.findByIdAndUpdate(
      p.userId,
      {
        $inc: {
          coins: coinsEarned,
          'stats.gamesPlayed': 1,
          'stats.wins': p.won ? 1 : 0,
          'stats.kills': p.kills,
          'stats.deaths': p.deaths,
          'stats.headshots': p.headshots
        }
      },
      { new: true }
    );
    if (!user) continue;

    // Advance daily & weekly challenges
    const docs = await ChallengeProgressModel.find({ userId: user._id });
    for (const doc of docs) {
      let dirty = false;
      for (const task of doc.tasks) {
        let delta = 0;
        if (task.metric === 'games') delta = 1;
        else if (task.metric === 'kills') delta = p.kills;
        else if (task.metric === 'headshots') delta = p.headshots;
        else if (task.metric === 'wins') delta = p.won ? 1 : 0;
        else if (task.metric === 'smg_kills') delta = p.weaponKills.smg ?? 0;
        else if (task.metric === 'shotgun_kills') delta = p.weaponKills.shotgun ?? 0;

        if (delta > 0 && task.progress < task.target) {
          task.progress = Math.min(task.target, task.progress + delta);
          dirty = true;
        }
      }
      if (dirty) await doc.save();
    }

    const displayName = user.username ?? user.email.split('@')[0];
    for (const period of ['daily', 'weekly', 'all'] as const) {
      await LeaderboardModel.findOneAndUpdate(
        { userId: user._id, period, bucketKey: buckets[period] },
        {
          $set: { username: displayName },
          $inc: { kills: p.kills, wins: p.won ? 1 : 0 }
        },
        { upsert: true }
      );
    }
  }
}

export async function claimChallenge(userId: string, period: 'daily' | 'weekly', taskId: string) {
  const doc = await ChallengeProgressModel.findOne({ userId, period });
  if (!doc) throw new EconomyError(404, 'Challenges not found');
  const task: ChallengeTask | undefined = doc.tasks.find((t) => t.id === taskId);
  if (!task) throw new EconomyError(404, 'Challenge task not found');
  if (task.claimed) throw new EconomyError(400, 'Challenge already claimed');
  if (task.progress < task.target) throw new EconomyError(400, 'Challenge not yet completed');

  const updated = await ChallengeProgressModel.findOneAndUpdate(
    {
      userId,
      period,
      tasks: { $elemMatch: { id: taskId, claimed: false, progress: { $gte: task.target } } }
    },
    { $set: { 'tasks.$.claimed': true } },
    { new: true }
  );
  if (!updated) throw new EconomyError(400, 'Challenge already claimed');

  const user = await UserModel.findByIdAndUpdate(
    userId,
    { $inc: { coins: task.rewardCoins } },
    { new: true }
  );
  return { coins: user?.coins ?? 0, tasks: updated.tasks };
}
