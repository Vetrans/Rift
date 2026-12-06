import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface LeaderboardDoc extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  username: string;
  period: 'daily' | 'weekly' | 'all';
  bucketKey: string; // e.g. '2026-12-06', '2026-W49', 'all'
  kills: number;
  wins: number;
}

const LeaderboardSchema = new Schema<LeaderboardDoc>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  username: { type: String, required: true },
  period: { type: String, enum: ['daily', 'weekly', 'all'], required: true },
  bucketKey: { type: String, required: true },
  kills: { type: Number, default: 0 },
  wins: { type: Number, default: 0 }
});

LeaderboardSchema.index({ period: 1, bucketKey: 1, kills: -1 });
LeaderboardSchema.index({ period: 1, bucketKey: 1, wins: -1 });
LeaderboardSchema.index({ userId: 1, period: 1, bucketKey: 1 }, { unique: true });

export const LeaderboardModel =
  (mongoose.models.Leaderboard as mongoose.Model<LeaderboardDoc> | undefined) ??
  mongoose.model<LeaderboardDoc>('Leaderboard', LeaderboardSchema);
