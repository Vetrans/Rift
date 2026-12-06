import { MAPS, type AABBCollider, type MapId } from '@deadshot-oss/shared';
import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { SceneEnvironment } from '../environments/SceneEnvironment.js';
import { getPbrMaps } from '../materials/pbrTextures.js';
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

function RampMesh({ desc, mapId }: { desc: RenderBoxDescriptor; mapId: MapId }) {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const { min, max, rampDir } = desc;
    const x0 = min.x;
    const x1 = max.x;
    const y0 = min.y;
    const y1 = max.y;
    const z0 = min.z;
    const z1 = max.z;

    let verts: number[] = [];
    if (rampDir === '+x') {
      verts = [
        x0, y0, z0, x1, y1, z0, x1, y1, z1,
        x0, y0, z0, x1, y1, z1, x0, y0, z1,
        x1, y0, z0, x1, y1, z1, x1, y1, z0,
        x1, y0, z0, x1, y0, z1, x1, y1, z1,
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

  const maps = getPbrMaps(mapId === 'outpost' ? 'sandstone' : 'concrete', desc.color, 2, 2);

  return (
    <mesh geometry={geo} receiveShadow castShadow>
      <meshStandardMaterial
        color={desc.color}
        map={maps?.map}
        bumpMap={maps?.bumpMap}
        bumpScale={0.04}
        roughness={0.72}
        metalness={0.22}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

function DetailedBlock({ b, mapId }: { b: RenderBoxDescriptor; mapId: MapId }) {
  const isCrate = b.id.includes('crate') || b.id.includes('cont');
  const texKind = isCrate ? 'metalCrate' : mapId === 'outpost' ? 'sandstone' : 'concrete';
  const repX = Math.max(1, Math.round(Math.max(b.size[0], b.size[2]) / 4));
  const repY = Math.max(1, Math.round(b.size[1] / 3));
  const maps = getPbrMaps(texKind, b.color, repX, repY);
  const showCapTrim = b.size[1] >= 1.4 && b.size[1] < 8 && !b.id.includes('wall');

  return (
    <group position={b.position}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={b.size} />
        <meshStandardMaterial
          color={b.color}
          map={maps?.map}
          bumpMap={maps?.bumpMap}
          bumpScale={isCrate ? 0.055 : 0.04}
          roughness={isCrate ? 0.52 : 0.78}
          metalness={isCrate ? 0.48 : 0.16}
        />
      </mesh>
      {showCapTrim && (
        <mesh position={[0, b.size[1] / 2 + 0.03, 0]} castShadow receiveShadow>
          <boxGeometry args={[b.size[0] + 0.08, 0.06, b.size[2] + 0.08]} />
          <meshStandardMaterial
            color={isCrate ? '#0f172a' : mapId === 'outpost' ? '#927355' : '#334155'}
            roughness={0.5}
            metalness={isCrate ? 0.65 : 0.25}
          />
        </mesh>
      )}
    </group>
  );
}

function ArenaArchitecturalProps({ mapId }: { mapId: MapId }) {
  if (mapId === 'ironworks') {
    return (
      <group>
        {/* Overhead Steel Gantry Trusses + Emissive Highbay Fixtures */}
        {[-24, 0, 24].map((x) => (
          <group key={x} position={[x, 12.2, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.9, 0.65, 68]} />
              <meshStandardMaterial color="#1e293b" metalness={0.78} roughness={0.34} />
            </mesh>
            {[-18, 0, 18].map((z) => (
              <group key={z} position={[0, -0.5, z]}>
                <mesh>
                  <boxGeometry args={[1.4, 0.22, 2.2]} />
                  <meshStandardMaterial color="#0f172a" metalness={0.85} roughness={0.25} />
                </mesh>
                <mesh position={[0, -0.13, 0]}>
                  <boxGeometry args={[1.1, 0.06, 1.8]} />
                  <meshBasicMaterial color={z === 0 ? '#7dd3fc' : '#fde68a'} />
                </mesh>
              </group>
            ))}
          </group>
        ))}
        {/* Industrial Corner Bollards & Accent Beacons */}
        {[
          [-34, -22, '#38bdf8'],
          [-34, 22, '#38bdf8'],
          [34, -22, '#f97316'],
          [34, 22, '#f97316']
        ].map(([x, z, glow], idx) => (
          <group key={idx} position={[x as number, 0, z as number]}>
            <mesh position={[0, 0.65, 0]} castShadow>
              <cylinderGeometry args={[0.24, 0.28, 1.3, 12]} />
              <meshStandardMaterial color="#1f2937" metalness={0.75} roughness={0.32} />
            </mesh>
            <mesh position={[0, 1.24, 0]}>
              <cylinderGeometry args={[0.21, 0.21, 0.14, 12]} />
              <meshStandardMaterial color={glow as string} emissive={glow as string} emissiveIntensity={1.6} />
            </mesh>
          </group>
        ))}
      </group>
    );
  }

  // Outpost architectural details: sunlit column finials & courtyard lanterns
  return (
    <group>
      {[
        [-14, -7],
        [14, -7],
        [-14, 7],
        [14, 7]
      ].map(([x, z], idx) => (
        <group key={idx} position={[x, 0, z]}>
          <mesh position={[0, 1.5, 0]} castShadow>
            <cylinderGeometry args={[0.28, 0.34, 3.0, 10]} />
            <meshStandardMaterial color="#8f7256" roughness={0.75} metalness={0.12} />
          </mesh>
          <mesh position={[0, 3.15, 0]}>
            <boxGeometry args={[0.78, 0.25, 0.78]} />
            <meshStandardMaterial color="#6e543e" roughness={0.7} />
          </mesh>
          <mesh position={[0, 2.35, 0]}>
            <sphereGeometry args={[0.14, 10, 10]} />
            <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={1.5} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function MapRenderer({ mapId }: { mapId: MapId }) {
  const map = MAPS[mapId];
  const boxes = useMemo(() => getMapRenderBoxes(mapId), [mapId]);
  const skyMat = useMemo(() => createSkyMaterial(map.skyTop, map.skyBottom), [map.skyTop, map.skyBottom]);

  useFrame((state) => {
    skyMat.uniforms.uTime.value = state.clock.elapsedTime;
  });

  const floorMaps = getPbrMaps(
    map.floorMaterial === 'sandstone' ? 'sandstone' : 'asphalt',
    map.floorMaterial === 'sandstone' ? '#b89468' : '#242a34',
    16,
    16
  );

  const fogColor = mapId === 'ironworks' ? '#1c2432' : '#584738';
  const fogDensity = mapId === 'ironworks' ? 0.0085 : 0.011;

  return (
    <group>
      <SceneEnvironment intensity={mapId === 'ironworks' ? 0.75 : 0.9} />
      <fogExp2 attach="fog" args={[fogColor, fogDensity]} />

      {/* Atmospheric GLSL Skybox w/ Solar Disc & Drifting Clouds */}
      <mesh material={skyMat}>
        <sphereGeometry args={[280, 32, 20]} />
      </mesh>

      {/* Rich Key Sunlight + Hemisphere Bounce + Cool Rim Fill */}
      <hemisphereLight args={[map.skyBottom, '#111827', 0.95]} />
      <directionalLight
        position={[38, 60, 28]}
        intensity={1.75}
        color={mapId === 'outpost' ? '#fff3d6' : '#e0f2fe'}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-bias={-0.0004}
        shadow-camera-left={-58}
        shadow-camera-right={58}
        shadow-camera-top={58}
        shadow-camera-bottom={-58}
      />
      <directionalLight
        position={[-30, 24, -35]}
        intensity={0.45}
        color={mapId === 'outpost' ? '#93c5fd' : '#38bdf8'}
      />

      {/* PBR Textured Arena Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[map.size.width + 6, map.size.depth + 6]} />
        <meshStandardMaterial
          color={map.floorMaterial === 'sandstone' ? '#b89468' : '#262d38'}
          map={floorMaps?.map}
          bumpMap={floorMaps?.bumpMap}
          bumpScale={0.045}
          roughness={0.82}
          metalness={mapId === 'ironworks' ? 0.2 : 0.06}
        />
      </mesh>

      {/* Subtle Tactical Sector Lines */}
      <gridHelper args={[Math.max(map.size.width, map.size.depth), 16, '#0ea5e9', '#1e293b']} position={[0, 0.012, 0]} />

      {/* Textured Map Geometry */}
      {boxes.map((b) =>
        b.kind === 'ramp' ? (
          <RampMesh key={b.id} desc={b} mapId={mapId} />
        ) : (
          <DetailedBlock key={b.id} b={b} mapId={mapId} />
        )
      )}

      {/* Architectural Dressing */}
      <ArenaArchitecturalProps mapId={mapId} />
    </group>
  );
}
