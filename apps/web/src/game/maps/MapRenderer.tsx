import { MAPS, type AABBCollider, type MapId } from '@deadshot-oss/shared';
import { useMemo } from 'react';
import * as THREE from 'three';
import { createSkyMaterial } from '../shaders/fxShaders.js';

export interface RenderBoxDescriptor {
  id: string;
  kind: 'box' | 'ramp';
  position: [number, number, number];
  size: [number, number, number];
  color: string;
  rampDir?: AABBCollider['rampDir'];
  min: AABBCollider['min'];
  max: AABBCollider['max'];
}

export function getMapRenderBoxes(mapId: MapId): RenderBoxDescriptor[] {
  const map = MAPS[mapId];
  return map.colliders.map((c) => ({
    id: c.id,
    kind: c.kind,
    position: [(c.min.x + c.max.x) / 2, (c.min.y + c.max.y) / 2, (c.min.z + c.max.z) / 2],
    size: [c.max.x - c.min.x, c.max.y - c.min.y, c.max.z - c.min.z],
    color: c.color ?? '#5a6675',
    rampDir: c.rampDir,
    min: c.min,
    max: c.max
  }));
}

function RampMesh({ desc }: { desc: RenderBoxDescriptor }) {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const { min, max, rampDir } = desc;
    // Build a 6-vertex triangular prism (wedge) matching the exact ramp slope
    const x0 = min.x;
    const x1 = max.x;
    const y0 = min.y;
    const y1 = max.y;
    const z0 = min.z;
    const z1 = max.z;

    let verts: number[] = [];
    if (rampDir === '+x') {
      verts = [
        // Slope top
        x0, y0, z0, x1, y1, z0, x1, y1, z1,
        x0, y0, z0, x1, y1, z1, x0, y0, z1,
        // High end face
        x1, y0, z0, x1, y1, z1, x1, y1, z0,
        x1, y0, z0, x1, y0, z1, x1, y1, z1,
        // Sides
        x0, y0, z0, x1, y0, z0, x1, y1, z0,
        x0, y0, z1, x1, y1, z1, x1, y0, z1
      ];
    } else if (rampDir === '-x') {
      verts = [
        x0, y1, z0, x1, y0, z1, x1, y0, z0,
        x0, y1, z0, x0, y1, z1, x1, y0, z1,
        x0, y0, z0, x0, y1, z0, x0, y1, z1,
        x0, y0, z0, x0, y1, z1, x0, y0, z1,
        x0, y0, z0, x1, y0, z0, x0, y1, z0,
        x0, y0, z1, x0, y1, z1, x1, y0, z1
      ];
    } else if (rampDir === '+z') {
      verts = [
        x0, y0, z0, x1, y1, z1, x1, y0, z0,
        x0, y0, z0, x0, y1, z1, x1, y1, z1,
        x0, y0, z1, x1, y1, z1, x0, y1, z1,
        x0, y0, z1, x1, y0, z1, x1, y1, z1,
        x0, y0, z0, x0, y1, z1, x0, y0, z1,
        x1, y0, z0, x1, y0, z1, x1, y1, z1
      ];
    } else {
      verts = [
        x0, y1, z0, x1, y0, z1, x1, y1, z0,
        x0, y1, z0, x0, y0, z1, x1, y0, z1,
        x0, y0, z0, x0, y1, z0, x1, y1, z0,
        x0, y0, z0, x1, y1, z0, x1, y0, z0,
        x0, y0, z0, x0, y0, z1, x0, y1, z0,
        x1, y0, z0, x1, y1, z0, x1, y0, z1
      ];
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.computeVertexNormals();
    return g;
  }, [desc]);

  return (
    <mesh geometry={geo} receiveShadow castShadow>
      <meshStandardMaterial color={desc.color} roughness={0.75} metalness={0.2} side={THREE.DoubleSide} />
    </mesh>
  );
}

export function MapRenderer({ mapId }: { mapId: MapId }) {
  const map = MAPS[mapId];
  const boxes = useMemo(() => getMapRenderBoxes(mapId), [mapId]);
  const skyMat = useMemo(() => createSkyMaterial(map.skyTop, map.skyBottom), [map.skyTop, map.skyBottom]);

  return (
    <group>
      {/* Atmospheric GLSL Skybox */}
      <mesh material={skyMat}>
        <sphereGeometry args={[280, 24, 16]} />
      </mesh>

      {/* Directional Sunlight + Hemisphere Fill */}
      <hemisphereLight args={[map.skyBottom, '#1f2937', 0.85]} />
      <directionalLight
        position={[35, 55, 25]}
        intensity={1.35}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-55}
        shadow-camera-right={55}
        shadow-camera-top={55}
        shadow-camera-bottom={-55}
      />

      {/* Arena Floor + Grid Accent */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[map.size.width + 4, map.size.depth + 4]} />
        <meshStandardMaterial
          color={map.floorMaterial === 'sandstone' ? '#b89468' : '#2a3038'}
          roughness={0.88}
          metalness={0.08}
        />
      </mesh>
      <gridHelper args={[Math.max(map.size.width, map.size.depth), 24, '#38bdf8', '#1e293b']} position={[0, 0.01, 0]} />

      {/* Map Geometry */}
      {boxes.map((b) =>
        b.kind === 'ramp' ? (
          <RampMesh key={b.id} desc={b} />
        ) : (
          <mesh key={b.id} position={b.position} castShadow receiveShadow>
            <boxGeometry args={b.size} />
            <meshStandardMaterial color={b.color} roughness={0.78} metalness={0.18} />
          </mesh>
        )
      )}
    </group>
  );
}
