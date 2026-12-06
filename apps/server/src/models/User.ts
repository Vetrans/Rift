import { DEFAULT_USER_SETTINGS, type PublicUserDTO, type UserSettings } from '@deadshot-oss/shared';
import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface UserDoc extends Document {
  _id: Types.ObjectId;
  googleSub: string;
  email: string;
  username: string | null;
  clanTag: string;
  avatarUrl: string | null;
  coins: number;
  stats: {
    gamesPlayed: number;
    wins: number;
    kills: number;
    deaths: number;
    headshots: number;
  };
  equippedSkins: {
    ar: string;
    smg: string;
    sniper: string;
    shotgun: string;
    spray: string;
  };
  settings: UserSettings;
  friends: Types.ObjectId[];
  friendRequests: Array<{ from: Types.ObjectId; createdAt: Date }>;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<UserDoc>(
  {
    googleSub: { type: String, required: true, unique: true, index: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    username: { type: String, default: null, unique: true, sparse: true, trim: true },
    clanTag: { type: String, default: '', trim: true },
    avatarUrl: { type: String, default: null },
    coins: { type: Number, default: 500, min: 0 },
    stats: {
      gamesPlayed: { type: Number, default: 0 },
      wins: { type: Number, default: 0 },
      kills: { type: Number, default: 0 },
      deaths: { type: Number, default: 0 },
      headshots: { type: Number, default: 0 }
    },
    equippedSkins: {
      ar: { type: String, default: 'default_ar' },
      smg: { type: String, default: 'default_smg' },
      sniper: { type: String, default: 'default_sniper' },
      shotgun: { type: String, default: 'default_shotgun' },
      spray: { type: String, default: 'spray_ar' }
    },
    settings: { type: Schema.Types.Mixed, default: () => DEFAULT_USER_SETTINGS },
    friends: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    friendRequests: [
      {
        from: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        createdAt: { type: Date, default: Date.now }
      }
    ]
  },
  { timestamps: true }
);

export const UserModel =
  (mongoose.models.User as mongoose.Model<UserDoc> | undefined) ??
  mongoose.model<UserDoc>('User', UserSchema);

export function toPublicUser(u: UserDoc): PublicUserDTO {
  return {
    id: u._id.toString(),
    email: u.email,
    username: u.username,
    clanTag: u.clanTag,
    avatarUrl: u.avatarUrl,
    coins: u.coins,
    stats: { ...u.stats },
    equippedSkins: { ...u.equippedSkins },
    settings: u.settings ?? DEFAULT_USER_SETTINGS,
    createdAt: u.createdAt.toISOString()
  };
}
