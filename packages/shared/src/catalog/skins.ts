import type { Rarity, WearTier, WeaponId } from '../types.js';

export interface SkinDef {
  id: string;
  name: string;
  weaponId: WeaponId | 'any';
  rarity: Rarity;
  primaryColor: string;
  accentColor: string;
  emissive?: string;
}

export interface SprayDef {
  id: string;
  name: string;
  color: string;
  symbol: 'crosshair' | 'crown' | 'skull' | 'bolt';
}

export const RARITY_ORDER: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

export const RARITY_COLORS: Record<Rarity, string> = {
  common: '#788292',
  uncommon: '#3b82f6',
  rare: '#a855f7',
  epic: '#ef4444',
  legendary: '#f59e0b'
};

export const WEAR_TIERS: WearTier[] = ['scuffed', 'rugged', 'worn', 'clean', 'flawless'];

export const WEAR_ROUGHNESS: Record<WearTier, number> = {
  scuffed: 0.85,
  rugged: 0.68,
  worn: 0.5,
  clean: 0.32,
  flawless: 0.16
};

export const PRIZE_WHEEL_COST = 500;

export const PRIZE_WHEEL_ODDS: Record<Exclude<Rarity, 'common'>, number> = {
  uncommon: 50,
  rare: 37,
  epic: 10,
  legendary: 3
};

export const SKINS: SkinDef[] = [
  // Common Starter Defaults
  { id: 'default_ar', name: 'Default', weaponId: 'ar', rarity: 'common', primaryColor: '#262b33', accentColor: '#485260' },
  { id: 'default_smg', name: 'Default', weaponId: 'smg', rarity: 'common', primaryColor: '#2b303a', accentColor: '#4f5866' },
  { id: 'default_sniper', name: 'Default', weaponId: 'sniper', rarity: 'common', primaryColor: '#232830', accentColor: '#566273' },
  { id: 'default_shotgun', name: 'Default', weaponId: 'shotgun', rarity: 'common', primaryColor: '#2c2724', accentColor: '#6b5340' },

  // Uncommon (50%)
  { id: 'tigris_ar', name: 'Tigris', weaponId: 'ar', rarity: 'uncommon', primaryColor: '#c26d27', accentColor: '#1e1e22' },
  { id: 'green_camo_smg', name: 'Green Camo', weaponId: 'smg', rarity: 'uncommon', primaryColor: '#3f623c', accentColor: '#243622' },
  { id: 'fresh_linen_sniper', name: 'Fresh Linen', weaponId: 'sniper', rarity: 'uncommon', primaryColor: '#cbd5e1', accentColor: '#475569' },
  { id: 'tigris_shotgun', name: 'Tigris', weaponId: 'shotgun', rarity: 'uncommon', primaryColor: '#b45309', accentColor: '#1f2937' },

  // Rare (37%)
  { id: 'vaporwave_ar', name: 'Vaporwave', weaponId: 'ar', rarity: 'rare', primaryColor: '#9333ea', accentColor: '#06b6d4' },
  { id: 'blossom_smg', name: 'Blossom', weaponId: 'smg', rarity: 'rare', primaryColor: '#f472b6', accentColor: '#f8fafc' },
  { id: 'vaporwave_sniper', name: 'Vaporwave', weaponId: 'sniper', rarity: 'rare', primaryColor: '#7e22ce', accentColor: '#22d3ee' },
  { id: 'marble_shotgun', name: 'Marble', weaponId: 'shotgun', rarity: 'rare', primaryColor: '#e2e8f0', accentColor: '#1e293b' },

  // Epic (10%)
  { id: 'crimson_safari_ar', name: 'Safari', weaponId: 'ar', rarity: 'epic', primaryColor: '#dc2626', accentColor: '#171717' },
  { id: 'crimson_smg', name: 'Bloodline', weaponId: 'smg', rarity: 'epic', primaryColor: '#b91c1c', accentColor: '#fca5a5' },
  { id: 'carbon_ruby_sniper', name: 'Ruby Scope', weaponId: 'sniper', rarity: 'epic', primaryColor: '#991b1b', accentColor: '#111827' },
  { id: 'inferno_shotgun', name: 'Inferno', weaponId: 'shotgun', rarity: 'epic', primaryColor: '#ea580c', accentColor: '#1c1917' },

  // Legendary (3%)
  { id: 'neon_ar', name: 'Neon', weaponId: 'ar', rarity: 'legendary', primaryColor: '#0f172a', accentColor: '#22d3ee', emissive: '#00f5d4' },
  { id: 'neon_smg', name: 'Neon', weaponId: 'smg', rarity: 'legendary', primaryColor: '#0f172a', accentColor: '#f43f5e', emissive: '#ff2a85' },
  { id: 'neon_sniper', name: 'Neon', weaponId: 'sniper', rarity: 'legendary', primaryColor: '#0f172a', accentColor: '#a855f7', emissive: '#c084fc' },
  { id: 'neon_shotgun', name: 'Neon', weaponId: 'shotgun', rarity: 'legendary', primaryColor: '#0f172a', accentColor: '#eab308', emissive: '#facc15' }
];

export const SPRAYS: SprayDef[] = [
  { id: 'spray_ar', name: 'AR Silhouette', color: '#e2e8f0', symbol: 'crosshair' },
  { id: 'spray_crown', name: 'Apex Crown', color: '#facc15', symbol: 'crown' },
  { id: 'spray_skull', name: 'Elim Skull', color: '#f87171', symbol: 'skull' },
  { id: 'spray_bolt', name: 'Volt Strike', color: '#38bdf8', symbol: 'bolt' }
];

export const SHOP_BUNDLE_NEON_COST = 1800;
export const SHOP_SINGLE_NEON_COST = 600;
