import type { AABBCollider, MapId, SpawnPoint } from '../types.js';

export interface BlenderMapOverride {
  colliders?: AABBCollider[];
  spawns?: {
    alpha?: SpawnPoint[];
    bravo?: SpawnPoint[];
    ffa?: SpawnPoint[];
  };
}

/**
 * Populated automatically by `npm run sync:assets` whenever `.glb` map files
 * in `apps/web/public/assets/models/maps/` contain `COL_*` collision volumes
 * or `SPAWN_ALPHA_*` / `SPAWN_BRAVO_*` / `SPAWN_FFA_*` Empty markers.
 */
export const BLENDER_MAP_OVERRIDES: Partial<Record<MapId, BlenderMapOverride>> = {};
