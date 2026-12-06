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
  idleSpin?: boolean;
}

const OUTLINE_HEX: Record<'red' | 'orange' | 'purple', string> = {
  red: '#ef4444',
  orange: '#f97316',
  purple: '#a855f7'
};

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
  idleSpin = false
}: PlayerRigProps) {
  const rootRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const prevPosRef = useRef<[number, number, number]>(position);
  const stridePhaseRef = useRef(0);

  const rimMat = useMemo(() => {
    if (!isEnemy || outlineMode === 'off') return null;
    return createRimOutlineMaterial(OUTLINE_HEX[outlineMode]);
  }, [isEnemy, outlineMode]);

  const armorMaps = getPbrMaps('hexArmor', '#181c22', 2, 2);
  const fabricMaps = getPbrMaps('carbon', '#2c3138', 2, 2);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (idleSpin && rootRef.current) {
      rootRef.current.rotation.y = yaw + Math.sin(t * 0.45) * 0.14;
      if (torsoRef.current) {
        torsoRef.current.position.y = Math.sin(t * 1.9) * 0.01;
      }
      return;
    }

    const dx = position[0] - prevPosRef.current[0];
    const dz = position[2] - prevPosRef.current[2];
    const speed = Math.hypot(dx, dz) / Math.max(0.008, delta);
    prevPosRef.current = position;
    if (speed > 0.35) {
      stridePhaseRef.current += delta * Math.min(16, speed * 1.45);
      const swing = Math.sin(stridePhaseRef.current) * 0.48;
      if (leftLegRef.current) leftLegRef.current.rotation.x = swing;
      if (rightLegRef.current) rightLegRef.current.rotation.x = -swing;
    } else {
      if (leftLegRef.current) leftLegRef.current.rotation.x *= 0.82;
      if (rightLegRef.current) rightLegRef.current.rotation.x *= 0.82;
    }
  });

  const teamAccent = team === 0 ? '#2563eb' : '#dc2626';
  const bodyScaleY = crouching ? 0.68 : 1.0;

  return (
    <group ref={rootRef} position={position} rotation={[0, yaw, 0]} scale={[1, bodyScaleY, 1]}>
      {/* Articulated Tactical Trousers + Holster + Boots */}
      <group ref={leftLegRef} position={[-0.135, 0.82, 0]}>
        <mesh position={[0, -0.2, 0]} castShadow>
          <capsuleGeometry args={[0.088, 0.22, 6, 12]} />
          <meshStandardMaterial color="#2a2f36" roughness={0.85} bumpMap={fabricMaps?.bumpMap} bumpScale={0.012} />
        </mesh>
        <mesh position={[-0.075, -0.18, 0.01]} castShadow>
          <boxGeometry args={[0.045, 0.16, 0.1]} />
          <meshStandardMaterial color="#111827" roughness={0.6} metalness={0.25} />
        </mesh>
        <mesh position={[0, -0.39, 0.068]} castShadow>
          <boxGeometry args={[0.115, 0.1, 0.05]} />
          <meshStandardMaterial color="#111827" metalness={0.45} roughness={0.45} />
        </mesh>
        <mesh position={[0, -0.56, 0]} castShadow>
          <capsuleGeometry args={[0.074, 0.2, 6, 12]} />
          <meshStandardMaterial color="#242930" roughness={0.82} />
        </mesh>
        <mesh position={[0, -0.75, 0.035]} castShadow>
          <boxGeometry args={[0.13, 0.12, 0.24]} />
          <meshStandardMaterial color="#090d14" roughness={0.88} metalness={0.18} />
        </mesh>
      </group>

      <group ref={rightLegRef} position={[0.135, 0.82, 0]}>
        <mesh position={[0, -0.2, 0]} castShadow>
          <capsuleGeometry args={[0.088, 0.22, 6, 12]} />
          <meshStandardMaterial color="#2a2f36" roughness={0.85} bumpMap={fabricMaps?.bumpMap} bumpScale={0.012} />
        </mesh>
        <mesh position={[0, -0.39, 0.068]} castShadow>
          <boxGeometry args={[0.115, 0.1, 0.05]} />
          <meshStandardMaterial color="#111827" metalness={0.45} roughness={0.45} />
        </mesh>
        <mesh position={[0, -0.56, 0]} castShadow>
          <capsuleGeometry args={[0.074, 0.2, 6, 12]} />
          <meshStandardMaterial color="#242930" roughness={0.82} />
        </mesh>
        <mesh position={[0, -0.75, 0.035]} castShadow>
          <boxGeometry args={[0.13, 0.12, 0.24]} />
          <meshStandardMaterial color="#090d14" roughness={0.88} metalness={0.18} />
        </mesh>
      </group>

      {/* Upper Body */}
      <group ref={torsoRef}>
        {/* Utility Belt */}
        <mesh position={[0, 0.86, 0]} castShadow>
          <boxGeometry args={[0.42, 0.1, 0.26]} />
          <meshStandardMaterial color="#0f141c" roughness={0.7} metalness={0.25} />
        </mesh>

        {/* Olive/Charcoal Combat Shirt Torso */}
        <mesh position={[0, 1.14, 0]} castShadow>
          <boxGeometry args={[0.44, 0.52, 0.24]} />
          <meshStandardMaterial color="#32373e" roughness={0.82} bumpMap={fabricMaps?.bumpMap} bumpScale={0.012} />
        </mesh>

        {/* Matte Black Tactical Plate Carrier Vest (like deadshot.io!) */}
        <mesh position={[0, 1.16, 0.022]} castShadow>
          <boxGeometry args={[0.39, 0.43, 0.27]} />
          <meshStandardMaterial
            color="#171a20"
            roughness={0.68}
            metalness={0.22}
            map={armorMaps?.map}
            bumpMap={armorMaps?.bumpMap}
            bumpScale={0.016}
          />
        </mesh>
        {/* Front MOLLE Mag Pouches */}
        {[-0.1, 0, 0.1].map((px, i) => (
          <mesh key={i} position={[px, 1.03, 0.17]} castShadow>
            <boxGeometry args={[0.078, 0.13, 0.058]} />
            <meshStandardMaterial color="#0f1218" roughness={0.72} metalness={0.2} />
          </mesh>
        ))}
        {/* Team Chest Patch (cleanly mounted inside carrier, no protruding bar) */}
        <mesh position={[0.11, 1.29, 0.165]}>
          <boxGeometry args={[0.095, 0.055, 0.018]} />
          <meshStandardMaterial color={teamAccent} roughness={0.5} />
        </mesh>
        <mesh position={[-0.11, 1.29, 0.165]}>
          <boxGeometry args={[0.095, 0.055, 0.018]} />
          <meshStandardMaterial color={teamAccent} roughness={0.5} />
        </mesh>
        {/* Back Hydration Pack + Radio Antenna */}
        <mesh position={[0, 1.18, -0.155]} castShadow>
          <boxGeometry args={[0.28, 0.34, 0.1]} />
          <meshStandardMaterial color="#0f1218" roughness={0.7} />
        </mesh>
        <mesh position={[-0.12, 1.46, -0.14]} rotation={[-0.1, 0, 0.08]}>
          <cylinderGeometry args={[0.004, 0.007, 0.24, 6]} />
          <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.25} />
        </mesh>

        {rimMat && (
          <mesh position={[0, 1.16, 0.01]} material={rimMat} scale={[1.07, 1.06, 1.1]}>
            <boxGeometry args={[0.44, 0.48, 0.28]} />
          </mesh>
        )}

        {/* Arms: Seamless overlapping shoulder -> elbow -> forearm -> glove */}
        {idleSpin ? (
          <>
            <group position={[-0.25, 1.32, 0]}>
              <mesh castShadow><sphereGeometry args={[0.088, 12, 10]} /><meshStandardMaterial color="#32373e" roughness={0.8} /></mesh>
              <mesh position={[-0.03, -0.14, 0.02]} rotation={[0.06, 0, -0.14]} castShadow>
                <capsuleGeometry args={[0.066, 0.22, 6, 10]} />
                <meshStandardMaterial color="#2a2e34" roughness={0.82} />
              </mesh>
              <mesh position={[-0.055, -0.26, 0.035]}><sphereGeometry args={[0.064, 10, 10]} /><meshStandardMaterial color="#262a30" roughness={0.82} /></mesh>
              <mesh position={[-0.065, -0.37, 0.065]} rotation={[-0.22, 0, -0.05]} castShadow>
                <capsuleGeometry args={[0.058, 0.2, 6, 10]} />
                <meshStandardMaterial color="#262a30" roughness={0.8} />
              </mesh>
              <mesh position={[-0.075, -0.49, 0.095]}><boxGeometry args={[0.076, 0.095, 0.088]} /><meshStandardMaterial color="#0b0e14" roughness={0.55} /></mesh>
            </group>
            <group position={[0.25, 1.32, 0]}>
              <mesh castShadow><sphereGeometry args={[0.088, 12, 10]} /><meshStandardMaterial color="#32373e" roughness={0.8} /></mesh>
              <mesh position={[0.07, -0.04, 0.04]} rotation={[0.25, 0, 0.85]} castShadow>
                <capsuleGeometry args={[0.066, 0.22, 6, 10]} />
                <meshStandardMaterial color="#2a2e34" roughness={0.82} />
              </mesh>
              <mesh position={[0.15, -0.06, 0.07]}><sphereGeometry args={[0.062, 10, 10]} /><meshStandardMaterial color="#262a30" roughness={0.82} /></mesh>
              <mesh position={[0.13, 0.06, 0.12]} rotation={[-0.45, 0, 0.24]} castShadow>
                <capsuleGeometry args={[0.056, 0.22, 6, 10]} />
                <meshStandardMaterial color="#262a30" roughness={0.8} />
              </mesh>
              <mesh position={[0.09, 0.17, 0.14]}><boxGeometry args={[0.076, 0.088, 0.082]} /><meshStandardMaterial color="#0b0e14" roughness={0.55} /></mesh>
            </group>
            <group position={[0.28, 1.48, 0.04]} rotation={[-0.78, 0.2, -0.15]} scale={[0.92, 0.92, 0.92]}>
              <WeaponMesh weaponId={weaponId} activeSlot={activeSlot} skinId={skinId} />
            </group>
          </>
        ) : (
          <>
            <group position={[-0.27, 1.32, 0]}>
              <mesh castShadow><sphereGeometry args={[0.088, 12, 10]} /><meshStandardMaterial color="#32373e" roughness={0.8} /></mesh>
              <mesh position={[-0.02, -0.14, 0.06]} rotation={[-0.55, 0, 0.15]} castShadow>
                <capsuleGeometry args={[0.064, 0.18, 6, 10]} />
                <meshStandardMaterial color="#2a2e34" roughness={0.8} />
              </mesh>
              <mesh position={[0.11, -0.22, 0.23]} rotation={[1.22, 0, -0.68]} castShadow>
                <capsuleGeometry args={[0.056, 0.2, 6, 10]} />
                <meshStandardMaterial color="#0f172a" roughness={0.62} />
              </mesh>
            </group>
            <group position={[0.27, 1.32, 0]}>
              <mesh castShadow><sphereGeometry args={[0.088, 12, 10]} /><meshStandardMaterial color="#32373e" roughness={0.8} /></mesh>
              <mesh position={[0.02, -0.14, 0.05]} rotation={[-0.45, 0, -0.15]} castShadow>
                <capsuleGeometry args={[0.064, 0.18, 6, 10]} />
                <meshStandardMaterial color="#2a2e34" roughness={0.8} />
              </mesh>
              <mesh position={[-0.05, -0.22, 0.21]} rotation={[1.28, 0, 0.32]} castShadow>
                <capsuleGeometry args={[0.056, 0.2, 6, 10]} />
                <meshStandardMaterial color="#0f172a" roughness={0.62} />
              </mesh>
            </group>
            <group position={[0.22, 1.24, 0.26]} rotation={[pitch, Math.PI, 0]}>
              <WeaponMesh weaponId={weaponId} activeSlot={activeSlot} skinId={skinId} />
            </group>
          </>
        )}

        {/* Stylized Human Soldier Head, Eyes, Beard & Tactical Cap (matches deadshot.io!) */}
        <group position={[0, 1.56, 0]} rotation={[pitch * 0.45, 0, 0]}>
          {/* Neck */}
          <mesh position={[0, -0.11, 0]}>
            <cylinderGeometry args={[0.072, 0.088, 0.12, 12]} />
            <meshStandardMaterial color="#d2a07a" roughness={0.72} />
          </mesh>
          {/* Face Cranium */}
          <mesh castShadow scale={[0.92, 1.06, 0.96]}>
            <sphereGeometry args={[0.138, 18, 16]} />
            <meshStandardMaterial color="#deb08c" roughness={0.68} />
          </mesh>
          {/* Left & Right Eyes */}
          <mesh position={[-0.045, 0.018, 0.122]}>
            <sphereGeometry args={[0.016, 10, 8]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.35} />
          </mesh>
          <mesh position={[-0.045, 0.018, 0.135]}>
            <sphereGeometry args={[0.0085, 8, 8]} />
            <meshStandardMaterial color="#1e1b18" roughness={0.2} />
          </mesh>
          <mesh position={[0.045, 0.018, 0.122]}>
            <sphereGeometry args={[0.016, 10, 8]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.35} />
          </mesh>
          <mesh position={[0.045, 0.018, 0.135]}>
            <sphereGeometry args={[0.0085, 8, 8]} />
            <meshStandardMaterial color="#1e1b18" roughness={0.2} />
          </mesh>
          {/* Eyebrows & Nose */}
          <mesh position={[-0.045, 0.042, 0.124]} rotation={[0, 0, 0.12]}>
            <boxGeometry args={[0.036, 0.011, 0.014]} />
            <meshStandardMaterial color="#2d1e16" roughness={0.85} />
          </mesh>
          <mesh position={[0.045, 0.042, 0.124]} rotation={[0, 0, -0.12]}>
            <boxGeometry args={[0.036, 0.011, 0.014]} />
            <meshStandardMaterial color="#2d1e16" roughness={0.85} />
          </mesh>
          <mesh position={[0, -0.008, 0.136]} rotation={[-0.2, 0, 0]}>
            <boxGeometry args={[0.022, 0.042, 0.028]} />
            <meshStandardMaterial color="#d4a07a" roughness={0.7} />
          </mesh>
          {/* Trimmed Beard / Jaw Stubble */}
          <mesh position={[0, -0.068, 0.04]} scale={[0.94, 0.72, 0.96]}>
            <sphereGeometry args={[0.132, 16, 12, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.58]} />
            <meshStandardMaterial color="#3b261b" roughness={0.92} />
          </mesh>
          {/* Tactical Cap Crown + Visor Brim */}
          <mesh position={[0, 0.054, -0.008]} castShadow>
            <sphereGeometry args={[0.144, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
            <meshStandardMaterial color="#16191f" roughness={0.78} />
          </mesh>
          <mesh position={[0, 0.056, 0.13]} rotation={[0.14, 0, 0]} castShadow>
            <cylinderGeometry args={[0.12, 0.135, 0.018, 16, 1, false, -0.95, 1.9]} />
            <meshStandardMaterial color="#111419" roughness={0.72} />
          </mesh>

          {rimMat && (
            <mesh material={rimMat} scale={[1.12, 1.12, 1.12]}>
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
