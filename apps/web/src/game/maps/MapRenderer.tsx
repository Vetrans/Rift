import { MAPS, type AABBCollider, type MapId } from '@deadshot-oss/shared';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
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

  const maps = getPbrMaps(mapId === 'outpost' ? 'woodPlanks' : 'concrete', desc.color, 2, 2);

  return (
    <mesh geometry={geo} receiveShadow castShadow>
      <meshStandardMaterial
        color={desc.color}
        map={maps?.map}
        bumpMap={maps?.bumpMap}
        bumpScale={0.05}
        roughness={0.78}
        metalness={0.18}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

function DetailedBlock({ b, mapId }: { b: RenderBoxDescriptor; mapId: MapId }) {
  const isCrate = b.id.includes('crate') || b.id.includes('cont');
  const isWall = b.id.includes('wall') || b.id.includes('bldg') || b.id.includes('arch');
  const texKind = isCrate
    ? 'metalCrate'
    : mapId === 'outpost'
      ? isWall
        ? 'sandstone'
        : 'woodPlanks'
      : isWall
        ? 'concrete'
        : 'concrete';
  const repX = Math.max(1, Math.round(Math.max(b.size[0], b.size[2]) / 3.5));
  const repY = Math.max(1, Math.round(b.size[1] / 2.6));
  const maps = getPbrMaps(texKind, b.color, repX, repY);
  const showCapTrim = b.size[1] >= 1.3 && b.size[1] < 8 && !b.id.includes('wall');

  return (
    <group position={b.position}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={b.size} />
        <meshStandardMaterial
          color={b.color}
          map={maps?.map}
          bumpMap={maps?.bumpMap}
          bumpScale={isCrate ? 0.065 : 0.055}
          roughness={isCrate ? 0.56 : 0.82}
          metalness={isCrate ? 0.44 : 0.12}
        />
      </mesh>
      {showCapTrim && (
        <mesh position={[0, b.size[1] / 2 + 0.035, 0]} castShadow receiveShadow>
          <boxGeometry args={[b.size[0] + 0.1, 0.07, b.size[2] + 0.1]} />
          <meshStandardMaterial
            color={isCrate ? '#1e293b' : mapId === 'outpost' ? '#6d4c32' : '#334155'}
            roughness={0.62}
            metalness={isCrate ? 0.6 : 0.2}
          />
        </mesh>
      )}
    </group>
  );
}

/** Multi-story Deadshot-style perimeter building facade (visual depth outside arena bounds) */
function ScenicBuilding({
  position,
  rotationY = 0,
  width = 12,
  height = 8.5,
  depth = 5,
  siding = 'woodPlanks',
  color = '#8a6242',
  lanternSide = 1
}: {
  position: [number, number, number];
  rotationY?: number;
  width?: number;
  height?: number;
  depth?: number;
  siding?: 'woodPlanks' | 'sandstone' | 'metalCrate' | 'concrete';
  color?: string;
  lanternSide?: number;
}) {
  const wallMaps = getPbrMaps(siding, color, Math.max(2, Math.round(width / 3)), Math.max(2, Math.round(height / 3)));
  const roofMaps = getPbrMaps('metalCrate', '#3f4752', 3, 2);
  const winMaps = getPbrMaps('windowGlass', '#243447', 1, 1);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Main Building Body */}
      <mesh position={[0, height / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial
          color={color}
          map={wallMaps?.map}
          bumpMap={wallMaps?.bumpMap}
          bumpScale={0.07}
          roughness={0.85}
          metalness={siding === 'metalCrate' ? 0.45 : 0.08}
        />
      </mesh>
      {/* Sloped Overhanging Roof Eave */}
      <mesh position={[0, height + 0.45, 0]} rotation={[0.08 * lanternSide, 0, 0]} castShadow receiveShadow>
        <boxGeometry args={[width + 0.9, 0.35, depth + 1.1]} />
        <meshStandardMaterial
          color="#464d56"
          map={roofMaps?.map}
          bumpMap={roofMaps?.bumpMap}
          bumpScale={0.05}
          roughness={0.68}
          metalness={0.42}
        />
      </mesh>
      {/* Vertical Structural Timber / Steel Corner Posts */}
      {[-width / 2 + 0.25, 0, width / 2 - 0.25].map((px, i) => (
        <mesh key={i} position={[px, height / 2, (depth / 2 + 0.04) * lanternSide]} castShadow>
          <boxGeometry args={[0.32, height, 0.2]} />
          <meshStandardMaterial color="#3b291a" roughness={0.88} />
        </mesh>
      ))}
      {/* Second-Floor & First-Floor Paned Windows */}
      {[-width * 0.28, width * 0.28].map((wx, wi) =>
        [2.2, 5.4].map((wy, fi) =>
          wy + 1.2 < height ? (
            <mesh key={`${wi}-${fi}`} position={[wx, wy, (depth / 2 + 0.06) * lanternSide]}>
              <boxGeometry args={[1.45, 1.85, 0.1]} />
              <meshStandardMaterial
                color="#334155"
                map={winMaps?.map}
                roughness={0.25}
                metalness={0.35}
                emissive="#f59e0b"
                emissiveIntensity={fi === 1 ? 0.18 : 0.08}
              />
            </mesh>
          ) : null
        )
      )}
      {/* Hanging Warm Amber Bracket Lantern casting light onto street */}
      <group position={[0, 4.1, (depth / 2 + 0.55) * lanternSide]}>
        <mesh position={[0, 0.24, -0.25 * lanternSide]}>
          <boxGeometry args={[0.14, 0.14, 0.7]} />
          <meshStandardMaterial color="#2c1e14" roughness={0.8} />
        </mesh>
        <mesh>
          <coneGeometry args={[0.34, 0.22, 8]} />
          <meshStandardMaterial color="#1f2937" metalness={0.8} roughness={0.35} />
        </mesh>
        <mesh position={[0, -0.14, 0]}>
          <sphereGeometry args={[0.13, 10, 10]} />
          <meshBasicMaterial color="#ffd584" />
        </mesh>
        <pointLight color="#ffaa4c" intensity={12} distance={15} decay={2} />
      </group>
    </group>
  );
}

function WoodBarrel({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.52, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.38, 0.36, 1.04, 14]} />
        <meshStandardMaterial color="#6e4a2e" roughness={0.86} />
      </mesh>
      {[-0.32, 0.32].map((y, idx) => (
        <mesh key={idx} position={[0, 0.52 + y, 0]}>
          <cylinderGeometry args={[0.39, 0.39, 0.08, 14]} />
          <meshStandardMaterial color="#1f2937" metalness={0.75} roughness={0.35} />
        </mesh>
      ))}
    </group>
  );
}

function ArenaArchitecturalProps({ mapId }: { mapId: MapId }) {
  const cliffMaps = getPbrMaps('cliffRock', '#4f4c49', 4, 2);
  const smokestackMaps = getPbrMaps('metalCrate', '#473c36', 2, 4);

  if (mapId === 'ironworks') {
    return (
      <group>
        {/* Multi-story Industrial Buildings framing Arena Perimeter */}
        <ScenicBuilding position={[-36, 0, -40]} width={22} height={11} depth={6} siding="metalCrate" color="#5c4638" lanternSide={1} />
        <ScenicBuilding position={[0, 0, -41]} width={24} height={10} depth={6} siding="woodPlanks" color="#78563c" lanternSide={1} />
        <ScenicBuilding position={[36, 0, -40]} width={22} height={11} depth={6} siding="concrete" color="#475569" lanternSide={1} />
        <ScenicBuilding position={[-36, 0, 40]} width={22} height={11} depth={6} siding="woodPlanks" color="#74543a" lanternSide={-1} />
        <ScenicBuilding position={[0, 0, 41]} width={24} height={10} depth={6} siding="metalCrate" color="#4d5764" lanternSide={-1} />
        <ScenicBuilding position={[36, 0, 40]} width={22} height={11} depth={6} siding="concrete" color="#475569" lanternSide={-1} />

        {/* Overhead Steel Gantry Trusses + Warm Highbay Floodlights */}
        {[-24, 0, 24].map((x) => (
          <group key={x} position={[x, 12.2, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.9, 0.65, 72]} />
              <meshStandardMaterial color="#1e293b" metalness={0.78} roughness={0.34} />
            </mesh>
            {[-20, 0, 20].map((z) => (
              <group key={z} position={[0, -0.5, z]}>
                <mesh>
                  <boxGeometry args={[1.4, 0.22, 2.2]} />
                  <meshStandardMaterial color="#0f172a" metalness={0.85} roughness={0.25} />
                </mesh>
                <mesh position={[0, -0.13, 0]}>
                  <boxGeometry args={[1.1, 0.06, 1.8]} />
                  <meshBasicMaterial color={z === 0 ? '#93c5fd' : '#fde68a'} />
                </mesh>
              </group>
            ))}
          </group>
        ))}

        {/* Distant Industrial Smokestacks + Rock Ridges */}
        {[
          [-56, -48],
          [-48, -52],
          [56, 48]
        ].map(([x, z], idx) => (
          <mesh key={idx} position={[x, 14, z]} castShadow>
            <cylinderGeometry args={[1.4, 2.1, 28, 14]} />
            <meshStandardMaterial color="#4b423c" map={smokestackMaps?.map} bumpMap={smokestackMaps?.bumpMap} roughness={0.75} metalness={0.45} />
          </mesh>
        ))}
        <mesh position={[-55, 7, 0]} receiveShadow>
          <boxGeometry args={[12, 16, 86]} />
          <meshStandardMaterial color="#4b4846" map={cliffMaps?.map} bumpMap={cliffMaps?.bumpMap} bumpScale={0.08} roughness={0.95} />
        </mesh>
        <mesh position={[55, 7, 0]} receiveShadow>
          <boxGeometry args={[12, 16, 86]} />
          <meshStandardMaterial color="#4b4846" map={cliffMaps?.map} bumpMap={cliffMaps?.bumpMap} bumpScale={0.08} roughness={0.95} />
        </mesh>

        {/* Corner Supply Barrels */}
        <WoodBarrel position={[-12, 0, -14]} />
        <WoodBarrel position={[12, 0, 14]} />
      </group>
    );
  }

  // Outpost: Multi-story compounds + wood barrels + cliff walls + warm lanterns
  return (
    <group>
      <ScenicBuilding position={[-14, 0, -22]} width={14} height={8.5} depth={5} siding="woodPlanks" color="#8c623f" lanternSide={1} />
      <ScenicBuilding position={[14, 0, -22]} width={14} height={8.5} depth={5} siding="sandstone" color="#9c7a56" lanternSide={1} />
      <ScenicBuilding position={[-14, 0, 22]} width={14} height={8.5} depth={5} siding="sandstone" color="#9c7a56" lanternSide={-1} />
      <ScenicBuilding position={[14, 0, 22]} width={14} height={8.5} depth={5} siding="woodPlanks" color="#8c623f" lanternSide={-1} />

      <mesh position={[-26, 6, 0]} receiveShadow>
        <boxGeometry args={[8, 14, 52]} />
        <meshStandardMaterial color="#6e5a4a" map={cliffMaps?.map} bumpMap={cliffMaps?.bumpMap} bumpScale={0.08} roughness={0.94} />
      </mesh>
      <mesh position={[26, 6, 0]} receiveShadow>
        <boxGeometry args={[8, 14, 52]} />
        <meshStandardMaterial color="#6e5a4a" map={cliffMaps?.map} bumpMap={cliffMaps?.bumpMap} bumpScale={0.08} roughness={0.94} />
      </mesh>

      <WoodBarrel position={[-8.5, 0, -9.5]} />
      <WoodBarrel position={[8.5, 0, 9.5]} />
    </group>
  );
}

function AmbientParticles({ mapId }: { mapId: MapId }) {
  const ref = useRef<THREE.Points>(null);
  const positions = useMemo(() => {
    const count = 260;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (((Math.sin(i * 12.9898) * 43758.5453) % 1) + 1) * 40 - 40;
      arr[i * 3 + 1] = (((Math.sin(i * 78.233) * 19283.123) % 1) + 1) * 8;
      arr[i * 3 + 2] = (((Math.sin(i * 39.425) * 28471.77) % 1) + 1) * 40 - 40;
    }
    return arr;
  }, []);

  useFrame((state, delta) => {
    if (!ref.current) return;
    ref.current.rotation.y += delta * 0.015;
    ref.current.position.y = -((state.clock.elapsedTime * 0.65) % 4);
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        color={mapId === 'ironworks' ? '#cbd5e1' : '#fde68a'}
        size={0.08}
        transparent
        opacity={0.5}
        sizeAttenuation
      />
    </points>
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
    map.floorMaterial === 'sandstone' ? '#b89872' : '#4a525e',
    18,
    18
  );

  const fogColor = mapId === 'ironworks' ? '#242c38' : '#584738';
  const fogDensity = mapId === 'ironworks' ? 0.0075 : 0.0095;

  return (
    <group>
      <SceneEnvironment intensity={mapId === 'ironworks' ? 0.68 : 0.85} />
      <fogExp2 attach="fog" args={[fogColor, fogDensity]} />

      <mesh material={skyMat}>
        <sphereGeometry args={[280, 32, 20]} />
      </mesh>

      <hemisphereLight args={[map.skyBottom, '#1f2937', 0.88]} />
      <directionalLight
        position={[38, 56, 28]}
        intensity={1.95}
        color={mapId === 'outpost' ? '#fff0d0' : '#dbeafe'}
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
        position={[-32, 24, -36]}
        intensity={0.45}
        color={mapId === 'outpost' ? '#93c5fd' : '#f59e0b'}
      />

      {/* Textured Natural Ground Floor (No Sci-Fi Neon Wireframe Grid) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[map.size.width + 16, map.size.depth + 16]} />
        <meshStandardMaterial
          color={map.floorMaterial === 'sandstone' ? '#b89872' : '#525b68'}
          map={floorMaps?.map}
          bumpMap={floorMaps?.bumpMap}
          bumpScale={0.055}
          roughness={0.88}
          metalness={0.06}
        />
      </mesh>

      {boxes.map((b) =>
        b.kind === 'ramp' ? (
          <RampMesh key={b.id} desc={b} mapId={mapId} />
        ) : (
          <DetailedBlock key={b.id} b={b} mapId={mapId} />
        )
      )}

      <ArenaArchitecturalProps mapId={mapId} />
      <AmbientParticles mapId={mapId} />
    </group>
  );
}
