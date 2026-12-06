import type { AABBCollider, MapDef, MapId } from '../types.js';
import { BLENDER_MAP_OVERRIDES } from './blenderOverrides.js';

function box(
  id: string,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
  material: AABBCollider['material'],
  color?: string
): AABBCollider {
  return {
    id,
    kind: 'box',
    min: { x: minX, y: minY, z: minZ },
    max: { x: maxX, y: maxY, z: maxZ },
    material,
    color
  };
}

function ramp(
  id: string,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
  rampDir: NonNullable<AABBCollider['rampDir']>,
  material: AABBCollider['material'],
  color?: string
): AABBCollider {
  return {
    id,
    kind: 'ramp',
    min: { x: minX, y: minY, z: minZ },
    max: { x: maxX, y: maxY, z: maxZ },
    rampDir,
    material,
    color
  };
}

export const MAPS: Record<MapId, MapDef> = {
  factory: {
    id: 'factory',
    name: 'Factory',
    description: 'Sunlit industrial shipping yard with brick bays, overhead steel catwalks, pipe silos, forklifts, and tarp crates.',
    size: { width: 96, depth: 72 },
    maxPlayers: 10,
    skyTop: '#2563eb',
    skyBottom: '#dbeafe',
    floorMaterial: 'concrete',
    colliders: [
      // Perimeter Factory Brick & Concrete Walls (x: -48..48, z: -36..36)
      box('fc_wall_n', -48, 0, -37, 48, 12, -36, 'brick', '#8c4435'),
      box('fc_wall_s', -48, 0, 36, 48, 12, 37, 'brick', '#8c4435'),
      box('fc_wall_w', -49, 0, -36, -48, 12, 36, 'concrete', '#b9a68b'),
      box('fc_wall_e', 48, 0, -36, 49, 12, 36, 'concrete', '#b9a68b'),

      // Team Alpha (West) Loading Bay Baffles & Pallets
      box('fc_alpha_baffle_1', -38, 0, -14, -34, 4.2, -4, 'brick', '#9a4f3d'),
      box('fc_alpha_baffle_2', -38, 0, 4, -34, 4.2, 14, 'brick', '#9a4f3d'),
      box('fc_alpha_crate_s', -41, 0, 18, -36, 2.5, 24, 'crate', '#b47b48'),

      // Team Bravo (East) Loading Bay Baffles & Pallets
      box('fc_bravo_baffle_1', 34, 0, -14, 38, 4.2, -4, 'brick', '#9a4f3d'),
      box('fc_bravo_baffle_2', 34, 0, 4, 38, 4.2, 14, 'brick', '#9a4f3d'),
      box('fc_bravo_crate_n', 36, 0, -24, 41, 2.5, -18, 'crate', '#b47b48'),

      // Central Elevated Reactor Catwalk Bridge + Pillars + Ramps
      box('fc_center_deck', -10, 3.6, -10, 10, 4.2, 10, 'metal', '#4b5563'),
      box('fc_center_pillar_nw', -9, 0, -9, -6, 3.6, -6, 'concrete', '#6b7280'),
      box('fc_center_pillar_ne', 6, 0, -9, 9, 3.6, -6, 'concrete', '#6b7280'),
      box('fc_center_pillar_sw', -9, 0, 6, -6, 3.6, 9, 'concrete', '#6b7280'),
      box('fc_center_pillar_se', 6, 0, 6, 9, 3.6, 9, 'concrete', '#6b7280'),
      box('fc_center_headglitch_w', -10, 4.2, -3, -9, 5.2, 3, 'metal', '#64748b'),
      box('fc_center_headglitch_e', 9, 4.2, -3, 10, 5.2, 3, 'metal', '#64748b'),
      ramp('fc_ramp_w', -18, 0, -3, -10, 4.2, 3, '+x', 'concrete', '#788290'),
      ramp('fc_ramp_e', 10, 0, -3, 18, 4.2, 3, '-x', 'concrete', '#788290'),

      // Mid-Lane Containers & Blue-Tarp Cargo Stacks
      box('fc_cont_nw', -24, 0, -22, -16, 3.2, -14, 'tarp', '#2563eb'),
      box('fc_cont_sw', -24, 0, 14, -16, 3.2, 22, 'metal', '#b45309'),
      box('fc_cont_ne', 16, 0, -22, 24, 3.2, -14, 'metal', '#b45309'),
      box('fc_cont_se', 16, 0, 14, 24, 3.2, 22, 'tarp', '#2563eb'),

      // North Sniper Overhead Catwalk + Ramps
      box('fc_north_catwalk', -24, 3.4, -34, 24, 4.0, -28, 'metal', '#475569'),
      ramp('fc_north_ramp_w', -32, 0, -34, -24, 4.0, -28, '+x', 'concrete', '#64748b'),
      ramp('fc_north_ramp_e', 24, 0, -34, 32, 4.0, -28, '-x', 'concrete', '#64748b'),

      // South Pipe Bay Partition & Wooden Pallet Crates
      box('fc_south_wall_1', -14, 0, 26, -2, 4.5, 28, 'brick', '#7f4537'),
      box('fc_south_wall_2', 2, 0, 26, 14, 4.5, 28, 'brick', '#7f4537'),
      box('fc_mid_crate_n', -3, 0, -19, 3, 2.0, -15, 'crate', '#a16b3b'),
      box('fc_mid_crate_s', -3, 0, 15, 3, 2.0, 19, 'crate', '#a16b3b')
    ],
    spawns: {
      alpha: [
        { id: 'fc_a1', pos: { x: -43, y: 0, z: -9 }, yaw: -Math.PI / 2 },
        { id: 'fc_a2', pos: { x: -43, y: 0, z: 9 }, yaw: -Math.PI / 2 },
        { id: 'fc_a3', pos: { x: -44, y: 0, z: -24 }, yaw: -Math.PI / 2 },
        { id: 'fc_a4', pos: { x: -44, y: 0, z: 24 }, yaw: -Math.PI / 2 },
        { id: 'fc_a5', pos: { x: -40, y: 0, z: 0 }, yaw: -Math.PI / 2 },
        { id: 'fc_a6', pos: { x: -32, y: 0, z: -28 }, yaw: -Math.PI / 2 }
      ],
      bravo: [
        { id: 'fc_b1', pos: { x: 43, y: 0, z: -9 }, yaw: Math.PI / 2 },
        { id: 'fc_b2', pos: { x: 43, y: 0, z: 9 }, yaw: Math.PI / 2 },
        { id: 'fc_b3', pos: { x: 44, y: 0, z: -24 }, yaw: Math.PI / 2 },
        { id: 'fc_b4', pos: { x: 44, y: 0, z: 24 }, yaw: Math.PI / 2 },
        { id: 'fc_b5', pos: { x: 40, y: 0, z: 0 }, yaw: Math.PI / 2 },
        { id: 'fc_b6', pos: { x: 32, y: 0, z: 28 }, yaw: Math.PI / 2 }
      ],
      ffa: [
        { id: 'fc_f1', pos: { x: -43, y: 0, z: -9 }, yaw: -Math.PI / 2 },
        { id: 'fc_f2', pos: { x: -43, y: 0, z: 9 }, yaw: -Math.PI / 2 },
        { id: 'fc_f3', pos: { x: 43, y: 0, z: -9 }, yaw: Math.PI / 2 },
        { id: 'fc_f4', pos: { x: 43, y: 0, z: 9 }, yaw: Math.PI / 2 },
        { id: 'fc_f5', pos: { x: -44, y: 0, z: -28 }, yaw: -Math.PI / 4 },
        { id: 'fc_f6', pos: { x: 44, y: 0, z: -28 }, yaw: Math.PI / 4 },
        { id: 'fc_f7', pos: { x: -44, y: 0, z: 28 }, yaw: (-3 * Math.PI) / 4 },
        { id: 'fc_f8', pos: { x: 44, y: 0, z: 28 }, yaw: (3 * Math.PI) / 4 },
        { id: 'fc_f9', pos: { x: 0, y: 0, z: -24 }, yaw: Math.PI },
        { id: 'fc_f10', pos: { x: 0, y: 0, z: 32 }, yaw: 0 },
        { id: 'fc_f11', pos: { x: -20, y: 0, z: 0 }, yaw: -Math.PI / 2 },
        { id: 'fc_f12', pos: { x: 20, y: 0, z: 0 }, yaw: Math.PI / 2 }
      ]
    }
  },

  vineyard: {
    id: 'vineyard',
    name: 'Vineyard',
    description: 'Sun-drenched Mediterranean villa estate with limestone porticos, central stone fountain, trimmed hedges, and wine barrels.',
    size: { width: 48, depth: 40 },
    maxPlayers: 6,
    skyTop: '#2563eb',
    skyBottom: '#fde68a',
    floorMaterial: 'limestone',
    colliders: [
      // Perimeter Limestone Manor Walls (x: -24..24, z: -20..20)
      box('vy_wall_n', -24, 0, -21, 24, 8, -20, 'limestone', '#d8c5a8'),
      box('vy_wall_s', -24, 0, 20, 24, 8, 21, 'limestone', '#d8c5a8'),
      box('vy_wall_w', -25, 0, -20, -24, 8, 20, 'limestone', '#ccb696'),
      box('vy_wall_e', 24, 0, -20, 25, 8, 20, 'limestone', '#ccb696'),

      // Team Alpha (West) & Bravo (East) Arched Villa Portico Cover
      box('vy_arch_w1', -16, 0, -9, -14, 3.8, -2, 'limestone', '#d6be9c'),
      box('vy_arch_w2', -16, 0, 2, -14, 3.8, 9, 'limestone', '#d6be9c'),
      box('vy_arch_e1', 14, 0, -9, 16, 3.8, -2, 'limestone', '#d6be9c'),
      box('vy_arch_e2', 14, 0, 2, 16, 3.8, 9, 'limestone', '#d6be9c'),

      // Central Terracotta Fountain Patio + Ramps + Stone Fountain Feature
      box('vy_center_deck', -4.5, 0, -4.5, 4.5, 2.2, 4.5, 'terracotta', '#c88a65'),
      box('vy_center_pillar', -1.5, 2.2, -1.5, 1.5, 4.8, 1.5, 'limestone', '#e2d2b8'),
      ramp('vy_ramp_n', -2.5, 0, -8.5, 2.5, 2.2, -4.5, '+z', 'limestone', '#cbb494'),
      ramp('vy_ramp_s', -2.5, 0, 4.5, 2.5, 2.2, 8.5, '-z', 'limestone', '#cbb494'),

      // Trimmed Garden Hedges & Wine Crate Clusters
      box('vy_hedge_nw', -10, 0, -15, -5, 2.1, -12, 'hedge', '#2d5a27'),
      box('vy_hedge_ne', 5, 0, -15, 10, 2.1, -12, 'hedge', '#2d5a27'),
      box('vy_hedge_sw', -10, 0, 12, -5, 2.1, 15, 'hedge', '#2d5a27'),
      box('vy_hedge_se', 5, 0, 12, 10, 2.1, 15, 'hedge', '#2d5a27')
    ],
    spawns: {
      alpha: [
        { id: 'vy_a1', pos: { x: -20, y: 0, z: -5 }, yaw: -Math.PI / 2 },
        { id: 'vy_a2', pos: { x: -20, y: 0, z: 5 }, yaw: -Math.PI / 2 },
        { id: 'vy_a3', pos: { x: -20, y: 0, z: -15 }, yaw: -Math.PI / 3 },
        { id: 'vy_a4', pos: { x: -20, y: 0, z: 15 }, yaw: (-2 * Math.PI) / 3 }
      ],
      bravo: [
        { id: 'vy_b1', pos: { x: 20, y: 0, z: -5 }, yaw: Math.PI / 2 },
        { id: 'vy_b2', pos: { x: 20, y: 0, z: 5 }, yaw: Math.PI / 2 },
        { id: 'vy_b3', pos: { x: 20, y: 0, z: -15 }, yaw: Math.PI / 3 },
        { id: 'vy_b4', pos: { x: 20, y: 0, z: 15 }, yaw: (2 * Math.PI) / 3 }
      ],
      ffa: [
        { id: 'vy_f1', pos: { x: -20, y: 0, z: -5 }, yaw: -Math.PI / 2 },
        { id: 'vy_f2', pos: { x: -20, y: 0, z: 5 }, yaw: -Math.PI / 2 },
        { id: 'vy_f3', pos: { x: 20, y: 0, z: -5 }, yaw: Math.PI / 2 },
        { id: 'vy_f4', pos: { x: 20, y: 0, z: 5 }, yaw: Math.PI / 2 },
        { id: 'vy_f5', pos: { x: -20, y: 0, z: -16 }, yaw: -Math.PI / 4 },
        { id: 'vy_f6', pos: { x: 20, y: 0, z: -16 }, yaw: Math.PI / 4 },
        { id: 'vy_f7', pos: { x: -20, y: 0, z: 16 }, yaw: (-3 * Math.PI) / 4 },
        { id: 'vy_f8', pos: { x: 20, y: 0, z: 16 }, yaw: (3 * Math.PI) / 4 }
      ]
    }
  }
};

for (const id of Object.keys(MAPS) as MapId[]) {
  const ov = BLENDER_MAP_OVERRIDES[id];
  if (!ov) continue;
  if (ov.colliders && ov.colliders.length > 0) {
    MAPS[id].colliders = ov.colliders;
  }
  if (ov.spawns) {
    if (ov.spawns.alpha?.length) MAPS[id].spawns.alpha = ov.spawns.alpha;
    if (ov.spawns.bravo?.length) MAPS[id].spawns.bravo = ov.spawns.bravo;
    if (ov.spawns.ffa?.length) MAPS[id].spawns.ffa = ov.spawns.ffa;
  }
}
