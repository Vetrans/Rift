import type { AABBCollider, MapDef, MapId } from '../types.js';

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
  ironworks: {
    id: 'ironworks',
    name: 'Ironworks',
    description: 'Big multi-lane industrial warehouse with reactor catwalks, sniper lane, and flank crates.',
    size: { width: 96, depth: 72 },
    maxPlayers: 10,
    skyTop: '#1b2b44',
    skyBottom: '#6a829d',
    floorMaterial: 'concrete',
    colliders: [
      // Perimeter walls (x: -48..48, z: -36..36)
      box('iw_wall_n', -48, 0, -37, 48, 12, -36, 'concrete', '#38414d'),
      box('iw_wall_s', -48, 0, 36, 48, 12, 37, 'concrete', '#38414d'),
      box('iw_wall_w', -49, 0, -36, -48, 12, 36, 'concrete', '#38414d'),
      box('iw_wall_e', 48, 0, -36, 49, 12, 36, 'concrete', '#38414d'),

      // Team Alpha (West) Spawn Cover Baffles
      box('iw_alpha_baffle_1', -38, 0, -14, -34, 4.2, -4, 'metal', '#2f5a87'),
      box('iw_alpha_baffle_2', -38, 0, 4, -34, 4.2, 14, 'metal', '#2f5a87'),
      box('iw_alpha_crate_s', -41, 0, 18, -36, 2.5, 24, 'crate', '#7a5a3a'),

      // Team Bravo (East) Spawn Cover Baffles
      box('iw_bravo_baffle_1', 34, 0, -14, 38, 4.2, -4, 'metal', '#87332f'),
      box('iw_bravo_baffle_2', 34, 0, 4, 38, 4.2, 14, 'metal', '#87332f'),
      box('iw_bravo_crate_n', 36, 0, -24, 41, 2.5, -18, 'crate', '#7a5a3a'),

      // Central Two-Story Reactor Platform + Pillars + Ramps
      box('iw_center_deck', -10, 3.6, -10, 10, 4.2, 10, 'metal', '#4e5b6e'),
      box('iw_center_pillar_nw', -9, 0, -9, -6, 3.6, -6, 'metal', '#343c47'),
      box('iw_center_pillar_ne', 6, 0, -9, 9, 3.6, -6, 'metal', '#343c47'),
      box('iw_center_pillar_sw', -9, 0, 6, -6, 3.6, 9, 'metal', '#343c47'),
      box('iw_center_pillar_se', 6, 0, 6, 9, 3.6, 9, 'metal', '#343c47'),
      box('iw_center_headglitch_w', -10, 4.2, -3, -9, 5.2, 3, 'metal', '#607085'),
      box('iw_center_headglitch_e', 9, 4.2, -3, 10, 5.2, 3, 'metal', '#607085'),
      ramp('iw_ramp_w', -18, 0, -3, -10, 4.2, 3, '+x', 'metal', '#5d6a7a'),
      ramp('iw_ramp_e', 10, 0, -3, 18, 4.2, 3, '-x', 'metal', '#5d6a7a'),

      // Mid-Lane Shipping Containers
      box('iw_cont_nw', -24, 0, -22, -16, 3.2, -14, 'metal', '#3a6e7c'),
      box('iw_cont_sw', -24, 0, 14, -16, 3.2, 22, 'metal', '#99582a'),
      box('iw_cont_ne', 16, 0, -22, 24, 3.2, -14, 'metal', '#99582a'),
      box('iw_cont_se', 16, 0, 14, 24, 3.2, 22, 'metal', '#3a6e7c'),

      // North Sniper Catwalk + Ramps
      box('iw_north_catwalk', -24, 3.4, -34, 24, 4.0, -28, 'metal', '#434d5b'),
      ramp('iw_north_ramp_w', -32, 0, -34, -24, 4.0, -28, '+x', 'metal', '#525f70'),
      ramp('iw_north_ramp_e', 24, 0, -34, 32, 4.0, -28, '-x', 'metal', '#525f70'),

      // South Flank Warehouse Partition & Crates
      box('iw_south_wall_1', -14, 0, 26, -2, 4.5, 28, 'concrete', '#4a525d'),
      box('iw_south_wall_2', 2, 0, 26, 14, 4.5, 28, 'concrete', '#4a525d'),
      box('iw_mid_crate_n', -3, 0, -19, 3, 2.0, -15, 'crate', '#8a6946'),
      box('iw_mid_crate_s', -3, 0, 15, 3, 2.0, 19, 'crate', '#8a6946')
    ],
    spawns: {
      alpha: [
        { id: 'iw_a1', pos: { x: -43, y: 0, z: -9 }, yaw: -Math.PI / 2 },
        { id: 'iw_a2', pos: { x: -43, y: 0, z: 9 }, yaw: -Math.PI / 2 },
        { id: 'iw_a3', pos: { x: -44, y: 0, z: -24 }, yaw: -Math.PI / 2 },
        { id: 'iw_a4', pos: { x: -44, y: 0, z: 24 }, yaw: -Math.PI / 2 },
        { id: 'iw_a5', pos: { x: -40, y: 0, z: 0 }, yaw: -Math.PI / 2 },
        { id: 'iw_a6', pos: { x: -32, y: 0, z: -28 }, yaw: -Math.PI / 2 }
      ],
      bravo: [
        { id: 'iw_b1', pos: { x: 43, y: 0, z: -9 }, yaw: Math.PI / 2 },
        { id: 'iw_b2', pos: { x: 43, y: 0, z: 9 }, yaw: Math.PI / 2 },
        { id: 'iw_b3', pos: { x: 44, y: 0, z: -24 }, yaw: Math.PI / 2 },
        { id: 'iw_b4', pos: { x: 44, y: 0, z: 24 }, yaw: Math.PI / 2 },
        { id: 'iw_b5', pos: { x: 40, y: 0, z: 0 }, yaw: Math.PI / 2 },
        { id: 'iw_b6', pos: { x: 32, y: 0, z: 28 }, yaw: Math.PI / 2 }
      ],
      ffa: [
        { id: 'iw_f1', pos: { x: -43, y: 0, z: -9 }, yaw: -Math.PI / 2 },
        { id: 'iw_f2', pos: { x: -43, y: 0, z: 9 }, yaw: -Math.PI / 2 },
        { id: 'iw_f3', pos: { x: 43, y: 0, z: -9 }, yaw: Math.PI / 2 },
        { id: 'iw_f4', pos: { x: 43, y: 0, z: 9 }, yaw: Math.PI / 2 },
        { id: 'iw_f5', pos: { x: -44, y: 0, z: -28 }, yaw: -Math.PI / 4 },
        { id: 'iw_f6', pos: { x: 44, y: 0, z: -28 }, yaw: Math.PI / 4 },
        { id: 'iw_f7', pos: { x: -44, y: 0, z: 28 }, yaw: (-3 * Math.PI) / 4 },
        { id: 'iw_f8', pos: { x: 44, y: 0, z: 28 }, yaw: (3 * Math.PI) / 4 },
        { id: 'iw_f9', pos: { x: 0, y: 0, z: -24 }, yaw: Math.PI },
        { id: 'iw_f10', pos: { x: 0, y: 0, z: 32 }, yaw: 0 },
        { id: 'iw_f11', pos: { x: -20, y: 0, z: 0 }, yaw: -Math.PI / 2 },
        { id: 'iw_f12', pos: { x: 20, y: 0, z: 0 }, yaw: Math.PI / 2 }
      ]
    }
  },

  outpost: {
    id: 'outpost',
    name: 'Outpost',
    description: 'Small symmetric close-quarters courtyard for rapid gunfights and 2v2/3v3 action.',
    size: { width: 44, depth: 36 },
    maxPlayers: 6,
    skyTop: '#24405c',
    skyBottom: '#d9a473',
    floorMaterial: 'sandstone',
    colliders: [
      // Perimeter walls (x: -22..22, z: -18..18)
      box('op_wall_n', -22, 0, -19, 22, 8, -18, 'sandstone', '#b38d65'),
      box('op_wall_s', -22, 0, 18, 22, 8, 19, 'sandstone', '#b38d65'),
      box('op_wall_w', -23, 0, -18, -22, 8, 18, 'sandstone', '#b38d65'),
      box('op_wall_e', 22, 0, -18, 23, 8, 18, 'sandstone', '#b38d65'),

      // Team Alpha (West) & Bravo (East) Archway Cover
      box('op_arch_w1', -15, 0, -8, -13, 3.6, -2, 'sandstone', '#a37b54'),
      box('op_arch_w2', -15, 0, 2, -13, 3.6, 8, 'sandstone', '#a37b54'),
      box('op_arch_e1', 13, 0, -8, 15, 3.6, -2, 'sandstone', '#a37b54'),
      box('op_arch_e2', 13, 0, 2, 15, 3.6, 8, 'sandstone', '#a37b54'),

      // Central Raised Platform + Ramps + Monolith Cover
      box('op_center_deck', -4, 1.8, -4, 4, 2.2, 4, 'sandstone', '#c9a67a'),
      box('op_center_pillar', -1.5, 2.2, -1.5, 1.5, 4.8, 1.5, 'sandstone', '#946f49'),
      ramp('op_ramp_n', -2.5, 0, -8, 2.5, 2.2, -4, '+z', 'sandstone', '#b8946b'),
      ramp('op_ramp_s', -2.5, 0, 4, 2.5, 2.2, 8, '-z', 'sandstone', '#b8946b'),

      // Flank Crate Cover Blocks
      box('op_cover_nw', -9, 0, -14, -5, 2.0, -11, 'crate', '#7a5a3a'),
      box('op_cover_ne', 5, 0, -14, 9, 2.0, -11, 'crate', '#7a5a3a'),
      box('op_cover_sw', -9, 0, 11, -5, 2.0, 14, 'crate', '#7a5a3a'),
      box('op_cover_se', 5, 0, 11, 9, 2.0, 14, 'crate', '#7a5a3a')
    ],
    spawns: {
      alpha: [
        { id: 'op_a1', pos: { x: -19, y: 0, z: -5 }, yaw: -Math.PI / 2 },
        { id: 'op_a2', pos: { x: -19, y: 0, z: 5 }, yaw: -Math.PI / 2 },
        { id: 'op_a3', pos: { x: -19, y: 0, z: -14 }, yaw: -Math.PI / 3 },
        { id: 'op_a4', pos: { x: -19, y: 0, z: 14 }, yaw: (-2 * Math.PI) / 3 }
      ],
      bravo: [
        { id: 'op_b1', pos: { x: 19, y: 0, z: -5 }, yaw: Math.PI / 2 },
        { id: 'op_b2', pos: { x: 19, y: 0, z: 5 }, yaw: Math.PI / 2 },
        { id: 'op_b3', pos: { x: 19, y: 0, z: -14 }, yaw: Math.PI / 3 },
        { id: 'op_b4', pos: { x: 19, y: 0, z: 14 }, yaw: (2 * Math.PI) / 3 }
      ],
      ffa: [
        { id: 'op_f1', pos: { x: -19, y: 0, z: -5 }, yaw: -Math.PI / 2 },
        { id: 'op_f2', pos: { x: -19, y: 0, z: 5 }, yaw: -Math.PI / 2 },
        { id: 'op_f3', pos: { x: 19, y: 0, z: -5 }, yaw: Math.PI / 2 },
        { id: 'op_f4', pos: { x: 19, y: 0, z: 5 }, yaw: Math.PI / 2 },
        { id: 'op_f5', pos: { x: -19, y: 0, z: -15 }, yaw: -Math.PI / 4 },
        { id: 'op_f6', pos: { x: 19, y: 0, z: -15 }, yaw: Math.PI / 4 },
        { id: 'op_f7', pos: { x: -19, y: 0, z: 15 }, yaw: (-3 * Math.PI) / 4 },
        { id: 'op_f8', pos: { x: 19, y: 0, z: 15 }, yaw: (3 * Math.PI) / 4 }
      ]
    }
  }
};
