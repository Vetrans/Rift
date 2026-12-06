import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface ChallengeTask {
  id: string;
  title: string;
  metric: 'games' | 'kills' | 'headshots' | 'smg_kills' | 'shotgun_kills' | 'wins';
  target: number;
  progress: number;
  rewardCoins: number;
  claimed: boolean;
}

export interface ChallengeProgressDoc extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  period: 'daily' | 'weekly';
  resetAt: Date;
  tasks: ChallengeTask[];
}

const ChallengeSchema = new Schema<ChallengeProgressDoc>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  period: { type: String, enum: ['daily', 'weekly'], required: true },
  resetAt: { type: Date, required: true },
  tasks: [
    {
      id: { type: String, required: true },
      title: { type: String, required: true },
      metric: { type: String, required: true },
      target: { type: Number, required: true },
      progress: { type: Number, default: 0 },
      rewardCoins: { type: Number, required: true },
      claimed: { type: Boolean, default: false }
    }
  ]
});

ChallengeSchema.index({ userId: 1, period: 1 }, { unique: true });

export const ChallengeProgressModel =
  (mongoose.models.ChallengeProgress as mongoose.Model<ChallengeProgressDoc> | undefined) ??
  mongoose.model<ChallengeProgressDoc>('ChallengeProgress', ChallengeSchema);
