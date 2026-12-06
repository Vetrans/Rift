import type { InventoryItemDTO, Rarity, WeaponId, WearTier } from '@deadshot-oss/shared';
import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface InventoryItemDoc extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  itemType: 'skin' | 'spray';
  weaponId: WeaponId | 'any';
  skinId: string;
  rarity: Rarity;
  wear: WearTier;
  acquiredAt: Date;
  tradeLock?: string | null;
}

const InventoryItemSchema = new Schema<InventoryItemDoc>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  itemType: { type: String, enum: ['skin', 'spray'], required: true },
  weaponId: { type: String, enum: ['ar', 'smg', 'sniper', 'shotgun', 'any'], required: true },
  skinId: { type: String, required: true },
  rarity: { type: String, enum: ['common', 'uncommon', 'rare', 'epic', 'legendary'], required: true },
  wear: { type: String, enum: ['scuffed', 'rugged', 'worn', 'clean', 'flawless'], required: true },
  acquiredAt: { type: Date, default: Date.now },
  tradeLock: { type: String, default: null }
});

InventoryItemSchema.index({ userId: 1, rarity: 1, acquiredAt: -1 });

export const InventoryItemModel =
  (mongoose.models.InventoryItem as mongoose.Model<InventoryItemDoc> | undefined) ??
  mongoose.model<InventoryItemDoc>('InventoryItem', InventoryItemSchema);

export function toInventoryDTO(doc: InventoryItemDoc): InventoryItemDTO {
  return {
    id: doc._id.toString(),
    itemType: doc.itemType,
    weaponId: doc.weaponId,
    skinId: doc.skinId,
    rarity: doc.rarity,
    wear: doc.wear,
    acquiredAt: doc.acquiredAt.toISOString()
  };
}
