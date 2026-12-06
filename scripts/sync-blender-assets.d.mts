export interface GlbBoxDef {
  name: string;
  min: [number, number, number];
  max: [number, number, number];
}

export function buildBoxGlb(boxes: GlbBoxDef[]): Buffer;

export function extractMapDataFromGlb(buf: Buffer): {
  colliders: Array<{
    id: string;
    kind: 'box' | 'ramp';
    min: { x: number; y: number; z: number };
    max: { x: number; y: number; z: number };
    rampDir?: string;
    material: string;
  }>;
  spawns: {
    alpha: Array<{ id: string; pos: { x: number; y: number; z: number }; yaw: number }>;
    bravo: Array<{ id: string; pos: { x: number; y: number; z: number }; yaw: number }>;
    ffa: Array<{ id: string; pos: { x: number; y: number; z: number }; yaw: number }>;
  };
};
