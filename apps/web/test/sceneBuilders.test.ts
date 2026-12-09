import { describe, expect, it } from 'vitest';
import { MAPS } from '@rift/shared';
import { computeNearbyNadeIndicators } from '../src/game/FirstPersonScene.js';
import {
  resolveCharacterAsset,
  resolveMapAsset,
  resolveMeleeAsset,
  resolveWeaponAsset,
  type BlenderAssetManifest
} from '../src/game/assets/blenderAssets.js';
import { getMapRenderBoxes } from '../src/game/maps/MapRenderer.js';
import { getCharacterForWeapon } from '../src/game/PlayerRig.js';
import { PACK_CHARACTERS, PACK_WEAPONS } from '../src/game/assets/packAssets.js';
import { buildWeaponAppearance } from '../src/game/weapons/WeaponModels.js';
import { buildBoxGlb, extractMapDataFromGlb } from '../../../scripts/sync-blender-assets.mjs';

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

  it('resolves Blender GLB models and skin PNG overrides with exact priority order', () => {
    const mockManifest: BlenderAssetManifest = {
      version: 1,
      generatedAt: '',
      weapons: {
        ar: '/assets/models/weapons/ar.glb',
        ar_neon_ar: '/assets/models/weapons/ar_neon_ar.glb'
      },
      melee: {
        knife: '/assets/models/melee/knife.glb',
        frag: '/assets/models/melee/frag.glb'
      },
      characters: {
        assassin: '/assets/models/characters/assassin.glb'
      },
      maps: {
        factory: '/assets/models/maps/factory.glb'
      },
      skins: {
        neon_ar: '/assets/textures/skins/neon_ar.png'
      }
    };

    expect(resolveWeaponAsset(mockManifest, 'ar', 'neon_ar')).toEqual({
      glbUrl: '/assets/models/weapons/ar_neon_ar.glb',
      skinTextureUrl: '/assets/textures/skins/neon_ar.png'
    });
    expect(resolveWeaponAsset(mockManifest, 'ar', 'default_ar').glbUrl).toBe('/assets/models/weapons/ar.glb');
    expect(resolveMeleeAsset(mockManifest, 'knife')).toBe('/assets/models/melee/knife.glb');
    expect(resolveMeleeAsset(mockManifest, 'frag')).toBe('/assets/models/melee/frag.glb');
    expect(resolveCharacterAsset(mockManifest, 'sniper', 'assassin')).toBe('/assets/models/characters/assassin.glb');
    expect(resolveMapAsset(mockManifest, 'factory')).toBe('/assets/models/maps/factory.glb');
    expect(resolveMapAsset(mockManifest, 'vineyard')).toBeUndefined();
  });

  it('extracts COL_* box and ramp colliders accurately from a Blender binary GLB buffer', () => {
    const glb = buildBoxGlb([
      { name: 'COL_brick_north_wall', min: [-12, 0, -20], max: [12, 6, -18] },
      { name: 'COL_ramp_+x_west', min: [-8, 0, -2], max: [-2, 3, 2] },
      { name: 'Visual_Floor_Mesh', min: [-40, -1, -40], max: [40, 0, 40] }
    ]);

    const { colliders } = extractMapDataFromGlb(glb);
    expect(colliders).toHaveLength(2);
    expect(colliders[0]).toMatchObject({
      id: 'col_brick_north_wall',
      kind: 'box',
      material: 'brick',
      min: { x: -12, y: 0, z: -20 },
      max: { x: 12, y: 6, z: -18 }
    });
    expect(colliders[1]).toMatchObject({
      id: 'col_ramp_+x_west',
      kind: 'ramp',
      rampDir: '+x',
      material: 'concrete',
      min: { x: -8, y: 0, z: -2 },
      max: { x: -2, y: 3, z: 2 }
    });
  });

  it('registers Blender pack configs for all 4 operators and 6 weapon/utility viewmodels', () => {
    expect(Object.keys(PACK_CHARACTERS).sort()).toEqual(['ar', 'shotgun', 'smg', 'sniper']);
    expect(Object.keys(PACK_WEAPONS).sort()).toEqual(['ar', 'frag', 'pistol', 'shotgun', 'smg', 'sniper']);
    expect(PACK_WEAPONS.pistol.rules.some((r) => r.match === 'shape_' && r.hide)).toBe(true);
    expect(PACK_CHARACTERS.shotgun.rules.some((r) => r.match === 'pistol3rd' && r.hide)).toBe(true);
  });
});
