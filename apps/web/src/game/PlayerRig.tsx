import type { ActiveSlot, TeamId, WeaponId } from '@deadshot-oss/shared';
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { getPbrMaps } from './materials/pbrTextures.js';
import { createRimOutlineMaterial } from './shaders/fxShaders.js';
import { WeaponMesh } from './weapons/WeaponModels.js';

interface PlayerRigProps {
  position?: [number, number, number];
  yaw?: number;
  pitch?: number;
  team?: TeamId;
  weaponId?: WeaponId;
  activeSlot?: ActiveSlot;
  skinId?: string;
  username?: string;
  isEnemy?: boolean;
  outlineMode?: 'red' | 'orange' | 'purple' | 'off';
  crouching?: boolean;
  sliding?: boolean;
  idleSpin?: boolean;
}

const OUTLINE_HEX: Record<'red' | 'orange' | 'purple', string> = {
  red: '#ef4444',
  orange: '#f97316',
  purple: '#a855f7'
};

function LimbSpan({
  from,
  to,
  rA,
  rB,
  color,
  normalMap
}: {
  from: [number, number, number];
  to: [number, number, number];
  rA: number;
  rB: number;
  color: string;
  normalMap?: THREE.CanvasTexture;
}) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const dir = b.clone().sub(a);
  const len = dir.length();
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return (
    <group>
      <mesh position={[mid.x, mid.y, mid.z]} quaternion={q} castShadow>
        <cylinderGeometry args={[rB, rA, len, 12]} />
        <meshStandardMaterial color={color} roughness={0.82} normalMap={normalMap} />
      </mesh>
      <mesh position={from}>
        <sphereGeometry args={[rA * 1.02, 10, 10]} />
        <meshStandardMaterial color={color} roughness={0.82} normalMap={normalMap} />
      </mesh>
      <mesh position={to}>
        <sphereGeometry args={[rB * 1.02, 10, 10]} />
        <meshStandardMaterial color={color} roughness={0.82} normalMap={normalMap} />
      </mesh>
    </group>
  );
}

/** Tapered sculpted ballistic torso geometry using ExtrudeGeometry */
function makeChestPlateGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.14, -0.2);
  s.lineTo(0.14, -0.2);
  s.lineTo(0.19, 0.08);
  s.lineTo(0.15, 0.21);
  s.lineTo(0.07, 0.21);
  s.lineTo(0.05, 0.16);
  s.lineTo(-0.05, 0.16);
  s.lineTo(-0.07, 0.21);
  s.lineTo(-0.15, 0.21);
  s.lineTo(-0.19, 0.08);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.024,
    bevelSize: 0.018,
    bevelSegments: 3
  });
  geo.translate(0, 0, -0.12);
  geo.computeVertexNormals();
  return geo;
}

let sharedChestGeo: THREE.ExtrudeGeometry | null = null;

export function PlayerRig({
  position = [0, 0, 0],
  yaw = 0,
  pitch = 0,
  team = 0,
  weaponId = 'ar',
  activeSlot = 0,
  skinId = 'default_ar',
  username,
  isEnemy = false,
  outlineMode = 'red',
  crouching = false,
  sliding = false,
  idleSpin = false
}: PlayerRigProps) {
  const rootRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const prevPosRef = useRef<[number, number, number]>(position);
  const stridePhaseRef = useRef(0);

  const chestGeo = useMemo(() => {
    if (!sharedChestGeo) sharedChestGeo = makeChestPlateGeo();
    return sharedChestGeo;
  }, []);

  const rimMat = useMemo(() => {
    if (!isEnemy || outlineMode === 'off') return null;
    return createRimOutlineMaterial(OUTLINE_HEX[outlineMode]);
  }, [isEnemy, outlineMode]);

  const armorMaps = getPbrMaps('hexArmor', '#1c222b', 2, 2);
  const fabricMaps = getPbrMaps('carbon', '#2f3640', 2, 2);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (idleSpin && rootRef.current) {
      rootRef.current.rotation.y = yaw + Math.sin(t * 0.45) * 0.14;
      if (torsoRef.current) {
        torsoRef.current.position.y = Math.sin(t * 1.9) * 0.012;
      }
      return;
    }

    if (sliding) {
      if (leftLegRef.current) leftLegRef.current.rotation.x = THREE.MathUtils.lerp(leftLegRef.current.rotation.x, -1.25, 0.25);
      if (rightLegRef.current) rightLegRef.current.rotation.x = THREE.MathUtils.lerp(rightLegRef.current.rotation.x, 0.55, 0.25);
      if (torsoRef.current) torsoRef.current.rotation.x = THREE.MathUtils.lerp(torsoRef.current.rotation.x, -0.52, 0.25);
      return;
    }

    if (torsoRef.current) torsoRef.current.rotation.x = THREE.MathUtils.lerp(torsoRef.current.rotation.x, 0, 0.2);

    const dx = position[0] - prevPosRef.current[0];
    const dz = position[2] - prevPosRef.current[2];
    const speed = Math.hypot(dx, dz) / Math.max(0.008, delta);
    prevPosRef.current = position;
    if (speed > 0.35) {
      stridePhaseRef.current += delta * Math.min(16, speed * 1.45);
      const swing = Math.sin(stridePhaseRef.current) * 0.5;
      if (leftLegRef.current) leftLegRef.current.rotation.x = swing;
      if (rightLegRef.current) rightLegRef.current.rotation.x = -swing;
    } else {
      if (leftLegRef.current) leftLegRef.current.rotation.x *= 0.82;
      if (rightLegRef.current) rightLegRef.current.rotation.x *= 0.82;
    }
  });

  const teamAccent = team === 0 ? '#2563eb' : '#dc2626';
  const bodyScaleY = sliding ? 0.58 : crouching ? 0.72 : 1.0;

  return (
    <group ref={rootRef} position={position} rotation={[0, yaw, 0]} scale={[1, bodyScaleY, 1]}>
      {/* Pelvis Block joining legs seamlessly */}
      <mesh position={[0, 0.82, 0]} castShadow>
        <boxGeometry args={[0.34, 0.14, 0.22]} />
        <meshStandardMaterial color="#232830" roughness={0.85} normalMap={fabricMaps?.normalMap} />
      </mesh>

      {/* Left & Right Sculpted Legs + Armor Knee Guards + Contoured Combat Boots */}
      <group ref={leftLegRef} position={[-0.12, 0.8, 0]}>
        <LimbSpan from={[0, 0, 0]} to={[0, -0.37, 0.01]} rA={0.088} rB={0.074} color="#2b313a" normalMap={fabricMaps?.normalMap} />
        <mesh position={[-0.075, -0.17, 0.01]} castShadow>
          <boxGeometry args={[0.04, 0.15, 0.1]} />
          <meshStandardMaterial color="#12161c" roughness={0.6} metalness={0.3} />
        </mesh>
        <mesh position={[0, -0.37, 0.068]} castShadow>
          <boxGeometry args={[0.11, 0.095, 0.045]} />
          <meshStandardMaterial color="#141820" metalness={0.55} roughness={0.38} />
        </mesh>
        <LimbSpan from={[0, -0.37, 0.01]} to={[0, -0.71, -0.01]} rA={0.072} rB={0.058} color="#242932" normalMap={fabricMaps?.normalMap} />
        {/* Molded Combat Boot + Toe Cap */}
        <mesh position={[0, -0.74, 0.03]} castShadow>
          <boxGeometry args={[0.118, 0.11, 0.22]} />
          <meshStandardMaterial color="#0b0e14" roughness={0.86} metalness={0.2} />
        </mesh>
        <mesh position={[0, -0.76, 0.13]} castShadow>
          <sphereGeometry args={[0.062, 10, 8]} />
          <meshStandardMaterial color="#0b0e14" roughness={0.86} />
        </mesh>
      </group>

      <group ref={rightLegRef} position={[0.12, 0.8, 0]}>
        <LimbSpan from={[0, 0, 0]} to={[0, -0.37, 0.01]} rA={0.088} rB={0.074} color="#2b313a" normalMap={fabricMaps?.normalMap} />
        <mesh position={[0, -0.37, 0.068]} castShadow>
          <boxGeometry args={[0.11, 0.095, 0.045]} />
          <meshStandardMaterial color="#141820" metalness={0.55} roughness={0.38} />
        </mesh>
        <LimbSpan from={[0, -0.37, 0.01]} to={[0, -0.71, -0.01]} rA={0.072} rB={0.058} color="#242932" normalMap={fabricMaps?.normalMap} />
        <mesh position={[0, -0.74, 0.03]} castShadow>
          <boxGeometry args={[0.118, 0.11, 0.22]} />
          <meshStandardMaterial color="#0b0e14" roughness={0.86} metalness={0.2} />
        </mesh>
        <mesh position={[0, -0.76, 0.13]} castShadow>
          <sphereGeometry args={[0.062, 10, 8]} />
          <meshStandardMaterial color="#0b0e14" roughness={0.86} />
        </mesh>
      </group>

      {/* Upper Body */}
      <group ref={torsoRef}>
        {/* Utility Belt + Side Pouches */}
        <mesh position={[0, 0.86, 0]} castShadow>
          <boxGeometry args={[0.37, 0.085, 0.24]} />
          <meshStandardMaterial color="#10141b" roughness={0.7} metalness={0.28} />
        </mesh>

        {/* Contoured Olive Combat Shirt Torso */}
        <mesh position={[0, 1.14, 0]} castShadow>
          <cylinderGeometry args={[0.21, 0.175, 0.52, 14]} />
          <meshStandardMaterial color="#3c4338" roughness={0.82} normalMap={fabricMaps?.normalMap} />
        </mesh>

        {/* Beveled Extruded Ballistic Plate Carrier */}
        <mesh geometry={chestGeo} position={[0, 1.16, 0]} castShadow>
          <meshStandardMaterial
            color="#171b22"
            roughness={0.58}
            metalness={0.3}
            map={armorMaps?.map}
            normalMap={armorMaps?.normalMap}
          />
        </mesh>
        {/* Front 3x Magazine Pouches + Admin Chest Patch */}
        {[-0.085, 0, 0.085].map((px, i) => (
          <mesh key={i} position={[px, 1.04, 0.155]} castShadow>
            <boxGeometry args={[0.068, 0.12, 0.048]} />
            <meshStandardMaterial color="#0f131a" roughness={0.72} metalness={0.22} />
          </mesh>
        ))}
        <mesh position={[0, 1.24, 0.158]}>
          <boxGeometry args={[0.14, 0.055, 0.022]} />
          <meshStandardMaterial color={teamAccent} roughness={0.48} />
        </mesh>

        {/* Back Tactical Assault Pack + Comms Antenna */}
        <mesh position={[0, 1.17, -0.17]} castShadow>
          <boxGeometry args={[0.26, 0.34, 0.11]} />
          <meshStandardMaterial color="#11151d" roughness={0.72} normalMap={armorMaps?.normalMap} />
        </mesh>
        <mesh position={[-0.1, 1.46, -0.16]} rotation={[-0.1, 0, 0.08]}>
          <cylinderGeometry args={[0.004, 0.007, 0.24, 6]} />
          <meshStandardMaterial color="#64748b" metalness={0.9} roughness={0.22} />
        </mesh>

        {rimMat && (
          <mesh geometry={chestGeo} position={[0, 1.16, 0]} material={rimMat} scale={[1.08, 1.07, 1.12]} />
        )}

        {/* Seamless Multi-Joint Arms */}
        {idleSpin ? (
          <>
            <LimbSpan from={[-0.22, 1.32, 0]} to={[-0.27, 1.06, 0.02]} rA={0.076} rB={0.062} color="#3c4338" normalMap={fabricMaps?.normalMap} />
            <LimbSpan from={[-0.27, 1.06, 0.02]} to={[-0.25, 0.83, 0.09]} rA={0.06} rB={0.048} color="#353c32" normalMap={fabricMaps?.normalMap} />
            <mesh position={[-0.25, 0.8, 0.11]} castShadow><boxGeometry args={[0.068, 0.082, 0.078]} /><meshStandardMaterial color="#12161c" roughness={0.55} /></mesh>

            <LimbSpan from={[0.22, 1.32, 0]} to={[0.31, 1.18, 0.06]} rA={0.076} rB={0.062} color="#3c4338" normalMap={fabricMaps?.normalMap} />
            <LimbSpan from={[0.31, 1.18, 0.06]} to={[0.26, 1.38, 0.14]} rA={0.06} rB={0.048} color="#353c32" normalMap={fabricMaps?.normalMap} />
            <mesh position={[0.24, 1.4, 0.15]} castShadow><boxGeometry args={[0.068, 0.078, 0.075]} /><meshStandardMaterial color="#12161c" roughness={0.55} /></mesh>

            <group position={[0.25, 1.45, 0.03]} rotation={[-0.78, 0.18, -0.15]} scale={[0.92, 0.92, 0.92]}>
              <WeaponMesh weaponId={weaponId} activeSlot={activeSlot} skinId={skinId} />
            </group>
          </>
        ) : (
          <>
            <LimbSpan from={[-0.22, 1.32, 0]} to={[-0.25, 1.14, 0.14]} rA={0.074} rB={0.06} color="#3c4338" normalMap={fabricMaps?.normalMap} />
            <LimbSpan from={[-0.25, 1.14, 0.14]} to={[0.04, 1.22, 0.34]} rA={0.058} rB={0.046} color="#353c32" normalMap={fabricMaps?.normalMap} />
            <LimbSpan from={[0.22, 1.32, 0]} to={[0.28, 1.15, 0.12]} rA={0.074} rB={0.06} color="#3c4338" normalMap={fabricMaps?.normalMap} />
            <LimbSpan from={[0.28, 1.15, 0.12]} to={[0.18, 1.23, 0.25]} rA={0.058} rB={0.046} color="#353c32" normalMap={fabricMaps?.normalMap} />
            <group position={[0.18, 1.24, 0.26]} rotation={[pitch, Math.PI, 0]}>
              <WeaponMesh weaponId={weaponId} activeSlot={activeSlot} skinId={skinId} />
            </group>
          </>
        )}

        {/* Sculpted Ballistic FAST Helmet, Dual-Tube NVGs, Tactical Goggles & Balaclava */}
        <group position={[0, 1.56, 0]} rotation={[pitch * 0.45, 0, 0]}>
          <mesh position={[0, -0.11, 0]}>
            <cylinderGeometry args={[0.072, 0.088, 0.13, 12]} />
            <meshStandardMaterial color="#141820" roughness={0.85} />
          </mesh>
          {/* Face / Balaclava */}
          <mesh castShadow scale={[0.92, 1.04, 0.96]}>
            <sphereGeometry args={[0.136, 18, 16]} />
            <meshStandardMaterial color="#deb08c" roughness={0.68} />
          </mesh>
          <mesh position={[0, -0.052, 0.015]} scale={[0.95, 0.85, 0.98]}>
            <sphereGeometry args={[0.135, 16, 12, 0, Math.PI * 2, Math.PI * 0.36, Math.PI * 0.64]} />
            <meshStandardMaterial color="#181d25" roughness={0.86} normalMap={fabricMaps?.normalMap} />
          </mesh>
          {/* Ballistic FAST Helmet Dome */}
          <mesh position={[0, 0.026, -0.01]} castShadow>
            <sphereGeometry args={[0.155, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
            <meshStandardMaterial color="#2c333b" roughness={0.48} metalness={0.35} normalMap={armorMaps?.normalMap} />
          </mesh>
          {/* Front NVG Bracket + Flipped Dual-Tube Night Vision Goggles */}
          <mesh position={[0, 0.088, 0.145]}>
            <boxGeometry args={[0.055, 0.045, 0.026]} />
            <meshStandardMaterial color="#0b0e14" metalness={0.88} roughness={0.24} />
          </mesh>
          {[-0.036, 0.036].map((gx, i) => (
            <group key={i} position={[gx, 0.125, 0.16]} rotation={[-0.45, 0, 0]}>
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.022, 0.024, 0.075, 12]} />
                <meshStandardMaterial color="#11161d" metalness={0.82} roughness={0.28} />
              </mesh>
              <mesh position={[0, 0, 0.039]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.018, 0.018, 0.005, 12]} />
                <meshPhysicalMaterial color="#10b981" emissive="#059669" emissiveIntensity={0.7} clearcoat={1} roughness={0.08} />
              </mesh>
            </group>
          ))}
          {/* Tactical Armored Visor Goggles */}
          <mesh position={[0, 0.018, 0.112]}>
            <cylinderGeometry args={[0.138, 0.135, 0.056, 16, 1, false, -0.88, 1.76]} />
            <meshPhysicalMaterial color="#1e293b" metalness={0.6} roughness={0.12} clearcoat={1} />
          </mesh>
          {/* Earpro Comms Cups */}
          <mesh position={[-0.152, 0.006, -0.01]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.046, 0.046, 0.036, 12]} />
            <meshStandardMaterial color="#11161d" metalness={0.65} roughness={0.34} />
          </mesh>
          <mesh position={[0.152, 0.006, -0.01]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.046, 0.046, 0.036, 12]} />
            <meshStandardMaterial color="#11161d" metalness={0.65} roughness={0.34} />
          </mesh>

          {rimMat && (
            <mesh material={rimMat} scale={[1.14, 1.14, 1.14]}>
              <sphereGeometry args={[0.15, 14, 12]} />
            </mesh>
          )}
        </group>
      </group>

      {username && !idleSpin && (
        <Html position={[0, 2.02, 0]} center distanceFactor={12}>
          <div className="pointer-events-none whitespace-nowrap rounded border border-white/15 bg-black/75 px-2 py-0.5 text-[11px] font-bold text-white backdrop-blur-sm">
            {username}
          </div>
        </Html>
      )}
    </group>
  );
}
