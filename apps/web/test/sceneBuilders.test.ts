import { describe, expect, it } from 'vitest';
import { MAPS } from '@deadshot-oss/shared';
import { getMapRenderBoxes } from '../src/game/maps/MapRenderer.js';
import { buildWeaponAppearance } from '../src/game/weapons/WeaponModels.js';

describe('3D scene builders and skin/wear appearance', () => {
  it('maps skinId and wear tier to distinct PBR roughness and color values', () => {
    const scuffed = buildWeaponAppearance('vaporwave_ar', 'scuffed');
    const flawless = buildWeaponAppearance('neon_ar', 'flawless');
    expect(scuffed.primaryColor).toBe('#9333ea');
    expect(scuffed.roughness).toBeGreaterThan(flawless.roughness);
    expect(flawless.emissive).toBe('#00f5d4');
  });

  it('builds render descriptors matching every collider in Ironworks and Outpost', () => {
    const iwBoxes = getMapRenderBoxes('ironworks');
    const opBoxes = getMapRenderBoxes('outpost');
    expect(iwBoxes).toHaveLength(MAPS.ironworks.colliders.length);
    expect(opBoxes).toHaveLength(MAPS.outpost.colliders.length);
  });
});
