import type { WeaponId, WeaponSpec } from '../types.js';

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  ar: {
    id: 'ar',
    name: 'Assault Rifle',
    shortLabel: 'AR',
    rangeLabel: 'Medium',
    magSize: 30,
    rpm: 600,
    baseDamage: 24,
    headshotMult: 1.6,
    reloadSec: 1.7,
    adsFov: 65,
    moveSpeedMult: 1.0,
    pellets: 1,
    hipSpreadRad: 0.024,
    adsSpreadRad: 0.004,
    recoilPitchRad: 0.016,
    recoilYawRad: 0.006,
    maxRange: 140
  },
  smg: {
    id: 'smg',
    name: 'SMG',
    shortLabel: 'SMG',
    rangeLabel: 'Close',
    magSize: 40,
    rpm: 850,
    baseDamage: 17,
    headshotMult: 1.5,
    reloadSec: 1.5,
    adsFov: 72,
    moveSpeedMult: 1.08,
    pellets: 1,
    hipSpreadRad: 0.032,
    adsSpreadRad: 0.009,
    recoilPitchRad: 0.012,
    recoilYawRad: 0.009,
    maxRange: 95
  },
  sniper: {
    id: 'sniper',
    name: 'Sniper Rifle',
    shortLabel: 'Sniper',
    rangeLabel: 'Long',
    magSize: 4,
    rpm: 48,
    baseDamage: 85,
    headshotMult: 2.0,
    reloadSec: 2.03,
    adsFov: 28,
    moveSpeedMult: 0.92,
    pellets: 1,
    hipSpreadRad: 0.075,
    adsSpreadRad: 0.0005,
    recoilPitchRad: 0.055,
    recoilYawRad: 0.012,
    maxRange: 220
  },
  shotgun: {
    id: 'shotgun',
    name: 'Shotgun',
    shortLabel: 'Shotgun',
    rangeLabel: 'Close',
    magSize: 4,
    rpm: 85,
    baseDamage: 14,
    headshotMult: 1.4,
    reloadSec: 1.6,
    adsFov: 75,
    moveSpeedMult: 1.03,
    pellets: 8,
    hipSpreadRad: 0.068,
    adsSpreadRad: 0.048,
    recoilPitchRad: 0.042,
    recoilYawRad: 0.014,
    maxRange: 38
  }
};

export const WEAPON_LIST: WeaponSpec[] = Object.values(WEAPONS);

export const PISTOL_SPEC = {
  id: 'pistol' as const,
  name: 'Tactical Pistol',
  shortLabel: 'Pistol',
  rangeLabel: 'Medium' as const,
  magSize: 12,
  rpm: 380,
  baseDamage: 24,
  headshotMult: 1.75,
  reloadSec: 1.25,
  adsFov: 74,
  moveSpeedMult: 1.08,
  pellets: 1,
  hipSpreadRad: 0.018,
  adsSpreadRad: 0.003,
  recoilPitchRad: 0.018,
  recoilYawRad: 0.006,
  maxRange: 85
};

export const KNIFE_SPEC = {
  id: 'knife' as const,
  name: 'Combat Knife',
  frontDamage: 55,
  backstabDamage: 100,
  range: 2.1,
  cooldownSec: 0.45,
  moveSpeedMult: 1.15
};

export const FRAG_SPEC = {
  id: 'frag' as const,
  name: 'Frag Grenade',
  initialCount: 2,
  fuseSec: 2.5,
  throwSpeed: 21,
  upwardBoost: 4.5,
  gravity: 19,
  restitution: 0.42,
  maxDamage: 110,
  radius: 6.5,
  selfDamageCap: 0.5
};
