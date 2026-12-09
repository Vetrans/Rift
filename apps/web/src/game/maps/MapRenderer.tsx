import { MAPS, type AABBCollider, type MapId } from '@rift/shared';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { SceneEnvironment } from '../environments/SceneEnvironment.js';
import { GlbMapMesh, WithBlenderFallback, resolveMapAsset, useAssetManifest } from '../assets/blenderAssets.js';
import { PackMapProp } from '../assets/packAssets.js';
import { getPbrMaps, getSoftParticleTexture, type TextureKind } from '../materials/pbrTextures.js';
import { createSkyMaterial } from '../shaders/fxShaders.js';

export interface RenderBoxDescriptor {
  id: string;
  kind: 'box' | 'ramp';
  material: AABBCollider['material'];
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
    material: c.material,
    position: [(c.min.x + c.max.x) / 2, (c.min.y + c.max.y) / 2, (c.min.z + c.max.z) / 2],
    size: [c.max.x - c.min.x, c.max.y - c.min.y, c.max.z - c.min.z],
    color: c.color ?? '#788290',
    rampDir: c.rampDir,
    min: c.min,
    max: c.max
  }));
}

function textureForMaterial(mat: AABBCollider['material']): TextureKind {
  switch (mat) {
    case 'brick':
      return 'brickWall';
    case 'crate':
      return 'woodPlanks';
    case 'metal':
      return 'metalCrate';
    case 'tarp':
      return 'tarpBlue';
    case 'hedge':
      return 'hedgeLeaf';
    case 'limestone':
      return 'limestone';
    case 'terracotta':
      return 'terracotta';
    case 'sandstone':
      return 'sandstone';
    case 'wood':
      return 'woodPlanks';
    case 'concrete':
    default:
      return 'concrete';
  }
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

  const maps = getPbrMaps(mapId === 'vineyard' ? 'limestone' : 'concrete', desc.color, 2, 2);

  return (
    <mesh geometry={geo} receiveShadow castShadow>
      <meshStandardMaterial
        color={desc.color}
        map={maps?.map}
        normalMap={maps?.normalMap}
        roughness={0.78}
        metalness={mapId === 'factory' ? 0.16 : 0.06}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

/** 3D Architectural Dressing around Colliders */
function DetailedBlock({ b, mapId }: { b: RenderBoxDescriptor; mapId: MapId }) {
  const isCont = b.id.includes('cont');
  const isCrate = b.id.includes('crate');
  const isDeck = b.id.includes('deck') || b.id.includes('catwalk');
  const isHedge = b.material === 'hedge';
  const isTarp = b.material === 'tarp';
  const isArchWall = mapId === 'vineyard' && (b.id.includes('arch') || b.id.includes('wall'));

  const texKind = textureForMaterial(b.material);
  const repX = Math.max(1, Math.round(Math.max(b.size[0], b.size[2]) / 3.2));
  const repY = Math.max(1, Math.round(b.size[1] / 2.6));
  const maps = getPbrMaps(texKind, b.color, repX, repY);
  const [sx, sy, sz] = b.size;

  return (
    <group position={b.position}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={b.size} />
        <meshStandardMaterial
          color={b.color}
          map={maps?.map}
          normalMap={maps?.normalMap}
          roughness={isCont ? 0.48 : isHedge ? 0.92 : 0.82}
          metalness={isCont || isDeck ? 0.42 : 0.06}
        />
      </mesh>

      {/* Shipping Container Frame & Blue Tarp Straps */}
      {isCont && (
        <>
          {[
            [-sx / 2 + 0.1, -sz / 2 + 0.1],
            [sx / 2 - 0.1, -sz / 2 + 0.1],
            [-sx / 2 + 0.1, sz / 2 - 0.1],
            [sx / 2 - 0.1, sz / 2 - 0.1]
          ].map(([cx, cz], i) => (
            <mesh key={i} position={[cx, 0, cz]} castShadow>
              <boxGeometry args={[0.26, sy + 0.06, 0.26]} />
              <meshStandardMaterial color="#18202c" metalness={0.76} roughness={0.34} />
            </mesh>
          ))}
          <mesh position={[0, sy / 2 - 0.06, 0]}>
            <boxGeometry args={[sx + 0.1, 0.14, sz + 0.1]} />
            <meshStandardMaterial color={isTarp ? '#1d4ed8' : '#1e293b'} roughness={isTarp ? 0.72 : 0.36} />
          </mesh>
        </>
      )}

      {/* Wooden Pallet Trim */}
      {isCrate && (
        <>
          <mesh position={[0, sy / 2 - 0.05, 0]} castShadow>
            <boxGeometry args={[sx + 0.08, 0.12, sz + 0.08]} />
            <meshStandardMaterial color="#5c3d24" roughness={0.86} />
          </mesh>
          <mesh position={[0, -sy / 2 + 0.06, 0]}>
            <boxGeometry args={[sx + 0.1, 0.12, sz + 0.1]} />
            <meshStandardMaterial color="#422c1a" roughness={0.86} />
          </mesh>
        </>
      )}

      {/* Vineyard Hedge Stone Planter Curb + Organic Leaf Canopy Crown */}
      {isHedge && (
        <>
          <mesh position={[0, -sy / 2 + 0.18, 0]} castShadow receiveShadow>
            <boxGeometry args={[sx + 0.24, 0.36, sz + 0.24]} />
            <meshStandardMaterial color="#c9b496" roughness={0.85} />
          </mesh>
          <mesh position={[0, sy / 2 + 0.05, 0]} castShadow>
            <boxGeometry args={[sx * 0.94, 0.18, sz * 0.94]} />
            <meshStandardMaterial color="#366b2d" roughness={0.94} />
          </mesh>
        </>
      )}

      {/* Limestone Villa Cornice Cap */}
      {isArchWall && (
        <mesh position={[0, sy / 2 + 0.09, 0]} castShadow>
          <boxGeometry args={[sx + 0.16, 0.18, sz + 0.16]} />
          <meshStandardMaterial color="#e5d5bc" roughness={0.78} />
        </mesh>
      )}

      {/* Factory Catwalk Safety Railings */}
      {isDeck && mapId === 'factory' && (
        <group position={[0, sy / 2, 0]}>
          {[-sz / 2 + 0.08, sz / 2 - 0.08].map((rz, ri) => (
            <group key={ri} position={[0, 0, rz]}>
              <mesh position={[0, 0.92, 0]}>
                <boxGeometry args={[sx, 0.055, 0.055]} />
                <meshStandardMaterial color="#eab308" metalness={0.45} roughness={0.38} />
              </mesh>
              <mesh position={[0, 0.48, 0]}>
                <boxGeometry args={[sx, 0.04, 0.04]} />
                <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.35} />
              </mesh>
              {Array.from({ length: Math.max(3, Math.round(sx / 4)) }, (_, pi) => {
                const px = -sx / 2 + (sx * (pi + 0.5)) / Math.max(3, Math.round(sx / 4));
                return (
                  <mesh key={pi} position={[px, 0.46, 0]}>
                    <boxGeometry args={[0.05, 0.92, 0.05]} />
                    <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.3} />
                  </mesh>
                );
              })}
            </group>
          ))}
        </group>
      )}

      {/* Vineyard Fountain Patio Balustrade Corner Posts */}
      {b.id === 'vy_center_deck' && (
        <group position={[0, sy / 2, 0]}>
          {[
            [-sx / 2 + 0.22, -sz / 2 + 0.22],
            [sx / 2 - 0.22, -sz / 2 + 0.22],
            [-sx / 2 + 0.22, sz / 2 - 0.22],
            [sx / 2 - 0.22, sz / 2 - 0.22]
          ].map(([px, pz], i) => (
            <mesh key={i} position={[px, 0.45, pz]} castShadow>
              <cylinderGeometry args={[0.14, 0.18, 0.9, 10]} />
              <meshStandardMaterial color="#e0ceb0" roughness={0.78} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}

/** Factory Bay Roller Shutters, Concrete Pillars, Overhead Windows */
function FactoryWarehouseFacade({
  position,
  rotationY = 0,
  width = 28,
  height = 12
}: {
  position: [number, number, number];
  rotationY?: number;
  width?: number;
  height?: number;
}) {
  const shutterMaps = getPbrMaps('metalCrate', '#55606e', 2, 3);
  const winMaps = getPbrMaps('windowGlass', '#334155', 2, 1);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {[-width * 0.46, 0, width * 0.46].map((px, i) => (
        <mesh key={i} position={[px, height / 2, 0.28]} castShadow receiveShadow>
          <boxGeometry args={[0.75, height, 0.55]} />
          <meshStandardMaterial color="#b49d7d" roughness={0.86} />
        </mesh>
      ))}
      {/* Metallic Roller Loading Bay Door */}
      <group position={[-width * 0.22, 2.75, 0.14]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[5.4, 5.5, 0.18]} />
          <meshStandardMaterial color="#55606e" map={shutterMaps?.map} normalMap={shutterMaps?.normalMap} metalness={0.62} roughness={0.42} />
        </mesh>
        <mesh position={[0, 2.82, 0.08]}>
          <boxGeometry args={[5.8, 0.22, 0.3]} />
          <meshStandardMaterial color="#eab308" roughness={0.45} />
        </mesh>
      </group>
      {/* Clerestory Industrial Windows */}
      {[-width * 0.22, width * 0.22].map((wx, wi) => (
        <mesh key={wi} position={[wx, 8.6, 0.12]}>
          <boxGeometry args={[6.4, 2.1, 0.14]} />
          <meshStandardMaterial color="#64748b" map={winMaps?.map} roughness={0.22} metalness={0.45} emissive="#e0f2fe" emissiveIntensity={0.24} />
        </mesh>
      ))}
    </group>
  );
}

/** Sunlit Orange Industrial Forklift Prop (Factory) */
function ForkliftProp({ position, rotationY = 0 }: { position: [number, number, number]; rotationY?: number }) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Chassis */}
      <mesh position={[0, 0.55, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.25, 0.72, 2.1]} />
        <meshStandardMaterial color="#ea580c" roughness={0.48} metalness={0.22} />
      </mesh>
      {/* Counterweight */}
      <mesh position={[0, 0.72, 0.85]} castShadow>
        <boxGeometry args={[1.2, 0.65, 0.5]} />
        <meshStandardMaterial color="#1f2937" roughness={0.6} metalness={0.4} />
      </mesh>
      {/* Roll Cage Roof */}
      {[
        [-0.52, -0.5],
        [0.52, -0.5],
        [-0.52, 0.55],
        [0.52, 0.55]
      ].map(([px, pz], i) => (
        <mesh key={i} position={[px, 1.45, pz]} castShadow>
          <boxGeometry args={[0.09, 1.15, 0.09]} />
          <meshStandardMaterial color="#111827" metalness={0.7} roughness={0.35} />
        </mesh>
      ))}
      <mesh position={[0, 2.02, 0.02]} castShadow>
        <boxGeometry args={[1.15, 0.08, 1.2]} />
        <meshStandardMaterial color="#1f2937" metalness={0.75} roughness={0.32} />
      </mesh>
      {/* Vertical Mast & Forks */}
      <mesh position={[-0.36, 1.32, -1.12]} castShadow>
        <boxGeometry args={[0.1, 2.4, 0.12]} />
        <meshStandardMaterial color="#111827" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position={[0.36, 1.32, -1.12]} castShadow>
        <boxGeometry args={[0.1, 2.4, 0.12]} />
        <meshStandardMaterial color="#111827" metalness={0.8} roughness={0.3} />
      </mesh>
      {[-0.3, 0.3].map((fx, i) => (
        <mesh key={i} position={[fx, 0.14, -1.72]} castShadow>
          <boxGeometry args={[0.12, 0.06, 1.15]} />
          <meshStandardMaterial color="#64748b" metalness={0.85} roughness={0.28} />
        </mesh>
      ))}
      {/* 4 Solid Tires */}
      {[
        [-0.64, -0.68],
        [0.64, -0.68],
        [-0.62, 0.7],
        [0.62, 0.7]
      ].map(([wx, wz], i) => (
        <mesh key={i} position={[wx, 0.28, wz]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.28, 0.28, 0.2, 14]} />
          <meshStandardMaterial color="#0f172a" roughness={0.88} />
        </mesh>
      ))}
    </group>
  );
}

function SafetyConeAndBollard({ position, kind }: { position: [number, number, number]; kind: 'cone' | 'bollard' }) {
  if (kind === 'cone') {
    return (
      <group position={position}>
        <mesh position={[0, 0.04, 0]} castShadow>
          <boxGeometry args={[0.42, 0.08, 0.42]} />
          <meshStandardMaterial color="#f97316" roughness={0.65} />
        </mesh>
        <mesh position={[0, 0.36, 0]} castShadow>
          <coneGeometry args={[0.16, 0.6, 12]} />
          <meshStandardMaterial color="#f97316" roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.42, 0]}>
          <cylinderGeometry args={[0.095, 0.12, 0.12, 12]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.4} />
        </mesh>
      </group>
    );
  }
  return (
    <group position={position}>
      <mesh position={[0, 0.48, 0]} castShadow>
        <cylinderGeometry args={[0.11, 0.12, 0.96, 12]} />
        <meshStandardMaterial color="#eab308" metalness={0.4} roughness={0.38} />
      </mesh>
      <mesh position={[0, 0.88, 0]}>
        <cylinderGeometry args={[0.115, 0.115, 0.14, 12]} />
        <meshStandardMaterial color="#0f172a" roughness={0.5} />
      </mesh>
    </group>
  );
}

/** 3-Tier Mediterranean Carved Stone Fountain (Vineyard Centerpiece) */
function VineyardFountain({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* Upper Water Basin */}
      <mesh position={[0, 0.18, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.45, 1.15, 0.36, 18]} />
        <meshStandardMaterial color="#e5d7be" roughness={0.72} />
      </mesh>
      <mesh position={[0, 0.38, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.28, 18]} />
        <meshStandardMaterial color="#38bdf8" roughness={0.14} metalness={0.15} opacity={0.86} transparent />
      </mesh>
      <mesh position={[0, 0.72, 0]} castShadow>
        <cylinderGeometry args={[0.32, 0.42, 0.95, 14]} />
        <meshStandardMaterial color="#dccbb0" roughness={0.75} />
      </mesh>
      <mesh position={[0, 1.24, 0]} castShadow>
        <cylinderGeometry args={[0.78, 0.34, 0.24, 16]} />
        <meshStandardMaterial color="#e5d7be" roughness={0.72} />
      </mesh>
      <mesh position={[0, 1.56, 0]} castShadow>
        <cylinderGeometry args={[0.12, 0.22, 0.5, 12]} />
        <meshStandardMaterial color="#d2be9e" roughness={0.76} />
      </mesh>
    </group>
  );
}

/** Cypress Tree Silhouette & Terracotta Manor Wing (Vineyard Perimeter) */
function CypressTree({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  return (
    <group position={position} scale={[scale, scale, scale]}>
      <mesh position={[0, 1.1, 0]} castShadow>
        <cylinderGeometry args={[0.18, 0.26, 2.2, 8]} />
        <meshStandardMaterial color="#5c4028" roughness={0.92} />
      </mesh>
      <mesh position={[0, 4.4, 0]} castShadow>
        <coneGeometry args={[1.05, 5.6, 10]} />
        <meshStandardMaterial color="#2a4c28" roughness={0.92} />
      </mesh>
      <mesh position={[0, 6.2, 0]} castShadow>
        <coneGeometry args={[0.68, 3.0, 10]} />
        <meshStandardMaterial color="#335b30" roughness={0.9} />
      </mesh>
    </group>
  );
}

function WoodBarrel({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.52, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.38, 0.36, 1.04, 14]} />
        <meshStandardMaterial color="#784b2a" roughness={0.82} />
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

function FuelSiloTank({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 5.2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[3.4, 3.4, 10.4, 20]} />
        <meshStandardMaterial color="#64748b" metalness={0.55} roughness={0.44} />
      </mesh>
      <mesh position={[0, 10.4, 0]} castShadow>
        <sphereGeometry args={[3.4, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.4} />
      </mesh>
    </group>
  );
}

function ArenaArchitecturalProps({ mapId }: { mapId: MapId }) {
  const roofMaps = getPbrMaps('metalCrate', '#333b48', 4, 2);

  if (mapId === 'factory') {
    return (
      <group>
        {/* Warehouse Bays along North & South Brick Perimeter Walls */}
        <FactoryWarehouseFacade position={[-28, 0, -35.8]} rotationY={0} width={28} height={12} />
        <FactoryWarehouseFacade position={[0, 0, -35.8]} rotationY={0} width={28} height={12} />
        <FactoryWarehouseFacade position={[28, 0, -35.8]} rotationY={0} width={28} height={12} />
        <FactoryWarehouseFacade position={[-28, 0, 35.8]} rotationY={Math.PI} width={28} height={12} />
        <FactoryWarehouseFacade position={[0, 0, 35.8]} rotationY={Math.PI} width={28} height={12} />
        <FactoryWarehouseFacade position={[28, 0, 35.8]} rotationY={Math.PI} width={28} height={12} />

        {/* Painted Concrete Bay Lane Stripes & Safety Yellow Thresholds */}
        {[-22, 0, 22].map((zOff, i) => (
          <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, zOff]}>
            <planeGeometry args={[76, 0.24]} />
            <meshBasicMaterial color="#e2e8f0" transparent opacity={0.35} />
          </mesh>
        ))}

        {/* Overhead Sunlit Industrial Steel Trusses */}
        {[-24, 0, 24].map((x) => (
          <group key={x} position={[x, 12.6, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.9, 0.65, 72]} />
              <meshStandardMaterial color="#273244" metalness={0.72} roughness={0.36} />
            </mesh>
          </group>
        ))}

        {/* Decorative Red & Green Industrial Fluid Pipes running along outer walls */}
        <mesh position={[0, 4.6, 35.4]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.24, 0.24, 72, 12]} />
          <meshStandardMaterial color="#b91c1c" roughness={0.45} metalness={0.35} />
        </mesh>
        <mesh position={[0, 5.3, 35.4]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.2, 0.2, 72, 12]} />
          <meshStandardMaterial color="#15803d" roughness={0.45} metalness={0.35} />
        </mesh>

        {/* Forklifts, Safety Bollards & Traffic Cones */}
        <ForkliftProp position={[-29, 0, -22]} rotationY={0.45} />
        <ForkliftProp position={[29, 0, 22]} rotationY={-2.65} />
        <SafetyConeAndBollard position={[-32, 0, -4.5]} kind="cone" />
        <SafetyConeAndBollard position={[-32, 0, 4.5]} kind="cone" />
        <SafetyConeAndBollard position={[32, 0, -4.5]} kind="cone" />
        <SafetyConeAndBollard position={[32, 0, 4.5]} kind="cone" />
        <SafetyConeAndBollard position={[-19, 0, -4]} kind="bollard" />
        <SafetyConeAndBollard position={[19, 0, 4]} kind="bollard" />

        {/* Exterior Silos & Smokestacks Framing Skyline */}
        <FuelSiloTank position={[-54, 0, -26]} />
        <FuelSiloTank position={[54, 0, 26]} />
        {[
          [-56, -42],
          [-49, -46],
          [56, 42]
        ].map(([x, z], idx) => (
          <mesh key={idx} position={[x, 16, z]} castShadow>
            <cylinderGeometry args={[1.35, 2.05, 32, 14]} />
            <meshStandardMaterial color="#4b5563" roughness={0.68} metalness={0.48} />
          </mesh>
        ))}

        {/* Blender Modular Map Props (Crates, Bricks, Wood Planks, Perimeter Buildings) */}
        <WithBlenderFallback fallback={null}>
          <PackMapProp piece="Building_01" position={[-54, 0, -6]} rotation={[0, Math.PI / 2, 0]} scale={0.016} />
          <PackMapProp piece="Building_01" position={[54, 0, 6]} rotation={[0, -Math.PI / 2, 0]} scale={0.016} />
          <PackMapProp piece="Box_01" position={[-35, 0.37, 16.5]} scale={0.01} />
          <PackMapProp piece="Box_01" position={[35, 0.37, -16.5]} scale={0.01} />
          <PackMapProp piece="Brick_01" position={[-12, 0.11, -18]} scale={0.012} />
          <PackMapProp piece="Brick_01" position={[12, 0.11, 18]} scale={0.012} />
          <PackMapProp piece="WoodPlank_01" position={[-10.5, 0.02, 5]} rotation={[0, 0.4, 0]} scale={0.014} />
          <PackMapProp piece="WoodPlank_02" position={[10.5, 0.02, -5]} rotation={[0, -0.5, 0]} scale={0.014} />
          <PackMapProp piece="WallPart_01" position={[-42, 0, -32]} scale={0.01} />
          <PackMapProp piece="WallPart_01" position={[42, 0, 32]} scale={0.01} />
        </WithBlenderFallback>
      </group>
    );
  }

  // Vineyard: Mediterranean Villa Porticos, Slate Roofs, Fountain, Cypress Skyline & Oak Barrels
  return (
    <group>
      {/* Surrounding Slate Pitched Manor Roof Overhangs + Copper Dormer Accent */}
      <mesh position={[0, 9.2, -22]} rotation={[0.42, 0, 0]} castShadow>
        <boxGeometry args={[52, 0.45, 5.6]} />
        <meshStandardMaterial color="#2f3744" map={roofMaps?.map} roughness={0.62} />
      </mesh>
      <mesh position={[0, 9.2, 22]} rotation={[-0.42, 0, 0]} castShadow>
        <boxGeometry args={[52, 0.45, 5.6]} />
        <meshStandardMaterial color="#2f3744" map={roofMaps?.map} roughness={0.62} />
      </mesh>
      <mesh position={[-26, 9.2, 0]} rotation={[0, 0, -0.42]} castShadow>
        <boxGeometry args={[5.6, 0.45, 44]} />
        <meshStandardMaterial color="#2f3744" map={roofMaps?.map} roughness={0.62} />
      </mesh>
      <mesh position={[26, 9.2, 0]} rotation={[0, 0, 0.42]} castShadow>
        <boxGeometry args={[5.6, 0.45, 44]} />
        <meshStandardMaterial color="#2f3744" map={roofMaps?.map} roughness={0.62} />
      </mesh>
      {/* Copper Cupola Dormer over North Villa */}
      <mesh position={[0, 10.6, -22.5]} castShadow>
        <cylinderGeometry args={[0.9, 1.35, 1.5, 6]} />
        <meshStandardMaterial color="#4f9b86" roughness={0.42} metalness={0.45} />
      </mesh>

      {/* Recessed Arch Pilasters along Villa Walls */}
      {[-15, -5, 5, 15].map((wx, i) => (
        <group key={i}>
          <mesh position={[wx, 4, -19.8]} castShadow receiveShadow>
            <boxGeometry args={[0.85, 8, 0.45]} />
            <meshStandardMaterial color="#e5d5bc" roughness={0.8} />
          </mesh>
          <mesh position={[wx, 4, 19.8]} castShadow receiveShadow>
            <boxGeometry args={[0.85, 8, 0.45]} />
            <meshStandardMaterial color="#e5d5bc" roughness={0.8} />
          </mesh>
        </group>
      ))}

      {/* Central Carved Stone Fountain */}
      <VineyardFountain position={[0, 4.8, 0]} />

      {/* Courtyard Oak Wine Barrels tucked flush beside Porticos */}
      <WoodBarrel position={[-13.4, 0, -9.2]} />
      <WoodBarrel position={[-13.4, 0, 9.2]} />
      <WoodBarrel position={[13.4, 0, -9.2]} />
      <WoodBarrel position={[13.4, 0, 9.2]} />
      <WoodBarrel position={[-4.9, 0, -10.8]} />
      <WoodBarrel position={[4.9, 0, 10.8]} />

      {/* Blender Villa Amphora Jugs, Perimeter Masonry, & Manor Buildings */}
      <WithBlenderFallback fallback={null}>
        <PackMapProp piece="Building_01" position={[-28, 0, -8]} rotation={[0, Math.PI / 2, 0]} scale={0.014} />
        <PackMapProp piece="Building_01" position={[28, 0, 8]} rotation={[0, -Math.PI / 2, 0]} scale={0.014} />
        <PackMapProp piece="Jug_01" position={[-13.4, 0, -1.5]} scale={0.015} />
        <PackMapProp piece="Jug_02" position={[-13.4, 0, 1.5]} scale={0.015} />
        <PackMapProp piece="Jug_01" position={[13.4, 0, -1.5]} scale={0.015} />
        <PackMapProp piece="Jug_02" position={[13.4, 0, 1.5]} scale={0.015} />
        <PackMapProp piece="Box_01" position={[-19, 0.37, -11]} scale={0.01} />
        <PackMapProp piece="Box_01" position={[19, 0.37, 11]} scale={0.01} />
        <PackMapProp piece="Wall_02" position={[-19, 0, 0]} rotation={[0, Math.PI / 2, 0]} scale={0.01} />
        <PackMapProp piece="Wall_02" position={[19, 0, 0]} rotation={[0, Math.PI / 2, 0]} scale={0.01} />
        <PackMapProp piece="WoodPlank_03" position={[-6, 0.02, -9]} rotation={[0, 0.25, 0]} scale={0.014} />
      </WithBlenderFallback>

      {/* Outer Cypress Trees & Rolling Vineyard Horizon Hills */}
      {[
        [-28, -24, 1.1],
        [-20, -28, 1.3],
        [18, -28, 1.2],
        [28, -24, 1.05],
        [-28, 24, 1.15],
        [28, 24, 1.25],
        [0, 30, 1.35],
        [0, -30, 1.3]
      ].map(([x, z, sc], i) => (
        <CypressTree key={i} position={[x, 0, z]} scale={sc} />
      ))}
    </group>
  );
}

function AmbientParticles({ mapId }: { mapId: MapId }) {
  const ref = useRef<THREE.Points>(null);
  const tex = useMemo(() => getSoftParticleTexture(), []);
  const positions = useMemo(() => {
    const count = 200;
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
    ref.current.rotation.y += delta * 0.012;
    ref.current.position.y = -((state.clock.elapsedTime * 0.4) % 4);
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        color={mapId === 'factory' ? '#e0f2fe' : '#fef3c7'}
        map={tex ?? undefined}
        alphaTest={0.05}
        size={0.12}
        transparent
        opacity={0.55}
        depthWrite={false}
        sizeAttenuation
      />
    </points>
  );
}

export function MapRenderer({ mapId }: { mapId: MapId }) {
  const map = MAPS[mapId];
  const manifest = useAssetManifest();
  const mapGlbUrl = resolveMapAsset(manifest, mapId);
  const boxes = useMemo(() => getMapRenderBoxes(mapId), [mapId]);
  const skyMat = useMemo(() => createSkyMaterial(map.skyTop, map.skyBottom), [map.skyTop, map.skyBottom]);

  useFrame((state) => {
    skyMat.uniforms.uTime.value = state.clock.elapsedTime;
  });

  const floorKind: TextureKind = map.floorMaterial === 'limestone' ? 'limestone' : 'concrete';
  const floorHex = map.floorMaterial === 'limestone' ? '#cbb494' : '#8b95a3';
  const floorMaps = getPbrMaps(floorKind, floorHex, 20, 20);

  const fogColor = mapId === 'factory' ? '#c8daf0' : '#f0dfb4';
  const fogDensity = mapId === 'factory' ? 0.0038 : 0.0052;

  return (
    <group>
      <SceneEnvironment intensity={mapId === 'factory' ? 0.92 : 1.05} />
      <fogExp2 attach="fog" args={[fogColor, fogDensity]} />

      <mesh material={skyMat}>
        <sphereGeometry args={[280, 32, 20]} />
      </mesh>

      <hemisphereLight args={[map.skyBottom, '#3b4252', 1.15]} />
      <directionalLight
        position={[42, 62, 30]}
        intensity={2.4}
        color={mapId === 'vineyard' ? '#fff3d4' : '#ffffff'}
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
        position={[-34, 28, -36]}
        intensity={0.75}
        color={mapId === 'vineyard' ? '#bfdbfe' : '#e0f2fe'}
      />

      {(() => {
        const proceduralArena = (
          <>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
              <planeGeometry args={[map.size.width + 24, map.size.depth + 24]} />
              <meshStandardMaterial
                color={floorHex}
                map={floorMaps?.map}
                normalMap={floorMaps?.normalMap}
                roughness={0.86}
                metalness={0.04}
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
          </>
        );

        return mapGlbUrl ? (
          <WithBlenderFallback fallback={proceduralArena}>
            <GlbMapMesh url={mapGlbUrl} />
          </WithBlenderFallback>
        ) : (
          proceduralArena
        );
      })()}
      <AmbientParticles mapId={mapId} />
    </group>
  );
}
