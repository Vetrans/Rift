import { describe, expect, it } from 'vitest';
import { MAPS } from '@rift/shared';
import { computeNearbyNadeIndicators } from '../src/game/FirstPersonScene.js';
import { getMapRenderBoxes } from '../src/game/maps/MapRenderer.js';
import { getCharacterForWeapon } from '../src/game/PlayerRig.js';
import { buildWeaponAppearance } from '../src/game/weapons/WeaponModels.js';

describe('3D scene builders, gun-linked operators, nade radar, and Factory/Vineyard maps', () => {
  it('maps skinId and wear tier to distinct PBR roughness and color values', () => {
    const scuffed = buildWeaponAppearance('vaporwave_ar', 'scuffed');
    const flawless = buildWeaponAppearance('neon_ar', 'flawless');
    expect(scuffed.primaryColor).toBe('#9333ea');
    expect(scuffed.roughness).toBeGreaterThan(flawless.roughness);
    expect(flawless.emissive).toBe('#00f5d4');
  });

  it('builds render descriptors matching every collider and material in Factory and Vineyard', () => {
    const factoryBoxes = getMapRenderBoxes('factory');
    const vineyardBoxes = getMapRenderBoxes('vineyard');
    expect(factoryBoxes).toHaveLength(MAPS.factory.colliders.length);
    expect(vineyardBoxes).toHaveLength(MAPS.vineyard.colliders.length);
    expect(factoryBoxes.some((b) => b.material === 'brick')).toBe(true);
    expect(factoryBoxes.some((b) => b.material === 'tarp')).toBe(true);
    expect(vineyardBoxes.some((b) => b.material === 'limestone')).toBe(true);
    expect(vineyardBoxes.some((b) => b.material === 'hedge')).toBe(true);
    expect(vineyardBoxes.some((b) => b.material === 'terracotta')).toBe(true);
  });

  it('maps each gun uniquely to its distinct 3D operator character', () => {
    const chars = {
      ar: getCharacterForWeapon('ar'),
      smg: getCharacterForWeapon('smg'),
      sniper: getCharacterForWeapon('sniper'),
      shotgun: getCharacterForWeapon('shotgun')
    };
    expect(chars.ar).toBe('vanguard');
    expect(chars.smg).toBe('ghost');
    expect(chars.sniper).toBe('assassin');
    expect(chars.shotgun).toBe('breacher');
    expect(new Set(Object.values(chars)).size).toBe(4);
  });

  it('computes accurate directional warning angles for incoming grenades within 14m', () => {
    // Player facing -Z (yaw = 0) at origin
    const indicators = computeNearbyNadeIndicators(
      { x: 0, y: 0, z: 0 },
      0,
      [
        { id: 1, pos: { x: 0, y: 0.5, z: -5 } }, // straight ahead -> ~0 rad
        { id: 2, pos: { x: 4, y: 0.5, z: 0 } },  // to the right (+X) -> +PI/2
        { id: 3, pos: { x: -4, y: 0.5, z: 0 } }, // to the left (-X) -> -PI/2
        { id: 4, pos: { x: 0, y: 0.5, z: 22 } }  // out of danger radius -> excluded
      ]
    );
    expect(indicators.map((n) => n.id)).toEqual([1, 2, 3]);
    expect(indicators[0].angleRad).toBeCloseTo(0, 2);
    expect(indicators[1].angleRad).toBeCloseTo(Math.PI / 2, 2);
    expect(indicators[2].angleRad).toBeCloseTo(-Math.PI / 2, 2);
  });
});
