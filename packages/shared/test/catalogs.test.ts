import { describe, expect, it } from 'vitest';
import {
  FRAG_SPEC,
  KNIFE_SPEC,
  MAPS,
  PRIZE_WHEEL_ODDS,
  SKINS,
  SPRAYS,
  TradeUpSchema,
  WEAPONS,
  type MapId,
  type WeaponId
} from '../src/index.js';

describe('shared catalogs and schemas', () => {
  it('defines exactly the 4 scoped guns plus knife and frag specs', () => {
    const ids = Object.keys(WEAPONS) as WeaponId[];
    expect(ids).toEqual(['ar', 'smg', 'sniper', 'shotgun']);
    expect(WEAPONS.ar).toMatchObject({ magSize: 30, rpm: 600, baseDamage: 24, reloadSec: 1.7 });
    expect(WEAPONS.smg).toMatchObject({ magSize: 40, rpm: 850, baseDamage: 17, reloadSec: 1.5 });
    expect(WEAPONS.sniper).toMatchObject({ magSize: 4, rpm: 48, baseDamage: 85, headshotMult: 2.0, reloadSec: 2.03 });
    expect(WEAPONS.shotgun).toMatchObject({ magSize: 4, rpm: 85, baseDamage: 14, pellets: 8, reloadSec: 1.6 });
    expect(KNIFE_SPEC.frontDamage).toBe(55);
    expect(KNIFE_SPEC.backstabDamage).toBe(100);
    expect(FRAG_SPEC).toMatchObject({ initialCount: 2, fuseSec: 2.5, maxDamage: 110, radius: 6.5, selfDamageCap: 0.5 });
  });

  it('defines Factory (big) and Vineyard (compact courtyard) with fixed logical spawn pads', () => {
    const mapIds = Object.keys(MAPS) as MapId[];
    expect(mapIds).toEqual(['factory', 'vineyard']);

    expect(MAPS.factory.size).toEqual({ width: 96, depth: 72 });
    expect(MAPS.factory.maxPlayers).toBe(10);
    expect(MAPS.factory.spawns.alpha.length).toBeGreaterThanOrEqual(6);
    expect(MAPS.factory.spawns.bravo.length).toBeGreaterThanOrEqual(6);
    expect(MAPS.factory.spawns.ffa.length).toBeGreaterThanOrEqual(12);
    expect(MAPS.factory.colliders.length).toBeGreaterThan(10);

    expect(MAPS.vineyard.size).toEqual({ width: 48, depth: 40 });
    expect(MAPS.vineyard.maxPlayers).toBe(6);
    expect(MAPS.vineyard.spawns.alpha.length).toBeGreaterThanOrEqual(4);
    expect(MAPS.vineyard.spawns.bravo.length).toBeGreaterThanOrEqual(4);
    expect(MAPS.vineyard.spawns.ffa.length).toBeGreaterThanOrEqual(8);
    expect(MAPS.vineyard.colliders.length).toBeGreaterThan(6);
  });

  it('has valid prize wheel odds summing to 100 and validates 6-item trade-ups', () => {
    const sum = Object.values(PRIZE_WHEEL_ODDS).reduce((a, b) => a + b, 0);
    expect(sum).toBe(100);
    expect(SKINS.length).toBeGreaterThan(10);
    expect(SPRAYS.length).toBeGreaterThan(2);

    expect(TradeUpSchema.safeParse({ itemIds: ['1', '2', '3', '4', '5'] }).success).toBe(false);
    expect(TradeUpSchema.safeParse({ itemIds: ['1', '2', '3', '4', '5', '6'] }).success).toBe(true);
  });
});
