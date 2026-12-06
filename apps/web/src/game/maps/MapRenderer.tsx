import { MAPS, type AABBCollider, type MapId } from '@deadshot-oss/shared';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { SceneEnvironment } from '../environments/SceneEnvironment.js';
import { getPbrMaps, getSoftParticleTexture } from '../materials/pbrTextures.js';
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
        bumpScale={0.055}
        roughness={0.78}
        metalness={0.18}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

function DetailedBlock({ b, mapId }: { b: RenderBoxDescriptor; mapId: MapId }) {
  const isCrate = b.id.includes('crate') || b.id.includes('cont');
  const isPerimeter = b.id.includes('wall_n') || b.id.includes('wall_s') || b.id.includes('wall_w') || b.id.includes('wall_e');
  const texKind = isCrate
    ? 'metalCrate'
    : isPerimeter
      ? mapId === 'outpost'
        ? 'sandstone'
        : 'woodPlanks'
      : mapId === 'outpost'
        ? 'woodPlanks'
        : b.id.includes('south_wall')
          ? 'woodPlanks'
          : 'metalCrate';
  const surfaceColor = isPerimeter && mapId === 'ironworks' ? '#7a5638' : b.color;
  const repX = Math.max(1, Math.round(Math.max(b.size[0], b.size[2]) / 4));
  const repY = Math.max(1, Math.round(b.size[1] / 3));
  const maps = getPbrMaps(texKind, surfaceColor, repX, repY);
  const showCapTrim = b.size[1] >= 1.3 && b.size[1] < 8 && !isPerimeter;

  return (
    <group position={b.position}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={b.size} />
        <meshStandardMaterial
          color={surfaceColor}
          map={maps?.map}
          bumpMap={maps?.bumpMap}
          bumpScale={isCrate ? 0.065 : 0.06}
          roughness={isCrate ? 0.56 : 0.84}
          metalness={isCrate ? 0.42 : 0.1}
        />
      </mesh>
      {showCapTrim && (
        <mesh position={[0, b.size[1] / 2 + 0.035, 0]} castShadow receiveShadow>
          <boxGeometry args={[b.size[0] + 0.1, 0.07, b.size[2] + 0.1]} />
          <meshStandardMaterial
            color={isCrate ? '#1e293b' : '#4a3524'}
            roughness={0.62}
            metalness={isCrate ? 0.55 : 0.15}
          />
        </mesh>
      )}
    </group>
  );
}

/** Flush interior architectural building bays mounted inside arena walls (windows, timber beams, roof eaves, amber lanterns) */
function InnerWallBuildingBay({
  position,
  rotationY = 0,
  width = 18,
  height = 10,
  withLantern = true
}: {
  position: [number, number, number];
  rotationY?: number;
  width?: number;
  height?: number;
  withLantern?: boolean;
}) {
  const winMaps = getPbrMaps('windowGlass', '#243447', 1, 1);
  const roofMaps = getPbrMaps('metalCrate', '#3f4752', 3, 1);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Vertical Structural Timber Columns */}
      {[-width * 0.46, 0, width * 0.46].map((px, i) => (
        <mesh key={i} position={[px, height / 2, 0.12]} castShadow>
          <boxGeometry args={[0.36, height, 0.24]} />
          <meshStandardMaterial color="#3b2818" roughness={0.88} />
        </mesh>
      ))}
      {/* Overhanging Corrugated Roof Eave */}
      <mesh position={[0, height - 0.3, 0.55]} rotation={[0.14, 0, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, 0.28, 1.35]} />
        <meshStandardMaterial
          color="#464d56"
          map={roofMaps?.map}
          bumpMap={roofMaps?.bumpMap}
          bumpScale={0.04}
          roughness={0.68}
          metalness={0.42}
        />
      </mesh>
      {/* Mid-level Timber Stringer Beam */}
      <mesh position={[0, 4.1, 0.08]} castShadow>
        <boxGeometry args={[width, 0.28, 0.18]} />
        <meshStandardMaterial color="#4a3320" roughness={0.88} />
      </mesh>
      {/* Framed Paned Windows on 1st & 2nd Stories */}
      {[-width * 0.25, width * 0.25].map((wx, wi) =>
        [2.2, 6.2].map((wy, fi) =>
          wy + 1.1 < height ? (
            <mesh key={`${wi}-${fi}`} position={[wx, wy, 0.06]}>
              <boxGeometry args={[1.55, 1.95, 0.08]} />
              <meshStandardMaterial
                color="#334155"
                map={winMaps?.map}
                roughness={0.25}
                metalness={0.35}
                emissive="#f59e0b"
                emissiveIntensity={fi === 1 ? 0.24 : 0.1}
              />
            </mesh>
          ) : null
        )
      )}
      {/* Hanging Warm Amber Bracket Lantern illuminating walls & ground */}
      {withLantern && (
        <group position={[0, 4.35, 0.65]}>
          <mesh position={[0, 0.22, -0.3]}>
            <boxGeometry args={[0.14, 0.14, 0.7]} />
            <meshStandardMaterial color="#2c1e14" roughness={0.8} />
          </mesh>
          <mesh>
            <coneGeometry args={[0.34, 0.22, 8]} />
            <meshStandardMaterial color="#1f2937" metalness={0.8} roughness={0.35} />
          </mesh>
          <mesh position={[0, -0.14, 0]}>
            <sphereGeometry args={[0.14, 10, 10]} />
            <meshBasicMaterial color="#ffd584" />
          </mesh>
          <pointLight color="#ffaa4c" intensity={18} distance={22} decay={1.8} />
        </group>
      )}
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
        {/* Interior Multi-Story Building Bays visible from every lane & spawn */}
        <InnerWallBuildingBay position={[-28, 0, -35.9]} rotationY={0} width={28} height={11.5} />
        <InnerWallBuildingBay position={[0, 0, -35.9]} rotationY={0} width={28} height={11.5} withLantern={false} />
        <InnerWallBuildingBay position={[28, 0, -35.9]} rotationY={0} width={28} height={11.5} />

        <InnerWallBuildingBay position={[-28, 0, 35.9]} rotationY={Math.PI} width={28} height={11.5} />
        <InnerWallBuildingBay position={[0, 0, 35.9]} rotationY={Math.PI} width={28} height={11.5} withLantern={false} />
        <InnerWallBuildingBay position={[28, 0, 35.9]} rotationY={Math.PI} width={28} height={11.5} />

        <InnerWallBuildingBay position={[-47.9, 0, -18]} rotationY={Math.PI / 2} width={32} height={11.5} />
        <InnerWallBuildingBay position={[-47.9, 0, 18]} rotationY={Math.PI / 2} width={32} height={11.5} />
        <InnerWallBuildingBay position={[47.9, 0, -18]} rotationY={-Math.PI / 2} width={32} height={11.5} />
        <InnerWallBuildingBay position={[47.9, 0, 18]} rotationY={-Math.PI / 2} width={32} height={11.5} />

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

        {/* Distant Smokestacks + Outer Rock Cliffs above roofline */}
        {[
          [-56, -46],
          [-48, -50],
          [56, 46]
        ].map(([x, z], idx) => (
          <mesh key={idx} position={[x, 16, z]} castShadow>
            <cylinderGeometry args={[1.4, 2.1, 32, 14]} />
            <meshStandardMaterial color="#4b423c" map={smokestackMaps?.map} bumpMap={smokestackMaps?.bumpMap} roughness={0.75} metalness={0.45} />
          </mesh>
        ))}
        <mesh position={[-55, 8, 0]}>
          <boxGeometry args={[10, 18, 86]} />
          <meshStandardMaterial color="#4b4846" map={cliffMaps?.map} bumpMap={cliffMaps?.bumpMap} bumpScale={0.08} roughness={0.95} />
        </mesh>
        <mesh position={[55, 8, 0]}>
          <boxGeometry args={[10, 18, 86]} />
          <meshStandardMaterial color="#4b4846" map={cliffMaps?.map} bumpMap={cliffMaps?.bumpMap} bumpScale={0.08} roughness={0.95} />
        </mesh>

        <WoodBarrel position={[-33.5, 0, -14.8]} />
        <WoodBarrel position={[-12, 0, -14]} />
        <WoodBarrel position={[12, 0, 14]} />
      </group>
    );
  }

  // Outpost inner facades & lanterns
  return (
    <group>
      <InnerWallBuildingBay position={[-10, 0, -17.9]} rotationY={0} width={20} height={8.5} />
      <InnerWallBuildingBay position={[10, 0, -17.9]} rotationY={0} width={20} height={8.5} withLantern={false} />
      <InnerWallBuildingBay position={[-10, 0, 17.9]} rotationY={Math.PI} width={20} height={8.5} withLantern={false} />
      <InnerWallBuildingBay position={[10, 0, 17.9]} rotationY={Math.PI} width={20} height={8.5} />
      <InnerWallBuildingBay position={[-21.9, 0, 0]} rotationY={Math.PI / 2} width={32} height={8.5} />
      <InnerWallBuildingBay position={[21.9, 0, 0]} rotationY={-Math.PI / 2} width={32} height={8.5} />

      <WoodBarrel position={[-8.5, 0, -9.5]} />
      <WoodBarrel position={[8.5, 0, 9.5]} />
    </group>
  );
}

function AmbientParticles({ mapId }: { mapId: MapId }) {
  const ref = useRef<THREE.Points>(null);
  const tex = useMemo(() => getSoftParticleTexture(), []);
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
        color={mapId === 'ironworks' ? '#f8fafc' : '#fde68a'}
        map={tex ?? undefined}
        alphaTest={0.05}
        size={0.14}
        transparent
        opacity={0.7}
        depthWrite={false}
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
    map.floorMaterial === 'sandstone' ? '#b89872' : '#7b8594',
    18,
    18
  );

  const fogColor = mapId === 'ironworks' ? '#2c3646' : '#5c4b3c';
  const fogDensity = mapId === 'ironworks' ? 0.0072 : 0.009;

  return (
    <group>
      <SceneEnvironment intensity={mapId === 'ironworks' ? 0.72 : 0.88} />
      <fogExp2 attach="fog" args={[fogColor, fogDensity]} />

      <mesh material={skyMat}>
        <sphereGeometry args={[280, 32, 20]} />
      </mesh>

      <hemisphereLight args={[map.skyBottom, '#262d38', 0.95]} />
      <directionalLight
        position={[38, 56, 28]}
        intensity={2.15}
        color={mapId === 'outpost' ? '#fff0d0' : '#e0f2fe'}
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
        intensity={0.55}
        color={mapId === 'outpost' ? '#93c5fd' : '#f59e0b'}
      />

      {/* Textured Natural Ground Floor (Snow-Dusted Concrete / Sandstone) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[map.size.width + 16, map.size.depth + 16]} />
        <meshStandardMaterial
          color={map.floorMaterial === 'sandstone' ? '#b89872' : '#808a98'}
          map={floorMaps?.map}
          bumpMap={floorMaps?.bumpMap}
          bumpScale={0.055}
          roughness={0.86}
          metalness={0.05}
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
