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

  const armorMaps = getPbrMaps('hexArmor', team === 0 ? '#1d4ed8' : '#b91c1c', 2, 2);
  const fabricMaps = getPbrMaps('carbon', '#1e293b', 2, 2);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (idleSpin && rootRef.current) {
      rootRef.current.rotation.y = yaw + Math.sin(t * 0.55) * 0.42;
      if (torsoRef.current) {
        torsoRef.current.position.y = Math.sin(t * 2.1) * 0.012;
      }
      return;
    }

    // Animate leg stride when moving across arena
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

  const vestPrimary = team === 0 ? '#1d4ed8' : '#b91c1c';
  const visorGlow = team === 0 ? '#38bdf8' : '#fb7185';
  const bodyScaleY = crouching ? 0.68 : 1.0;

  return (
    <group ref={rootRef} position={position} rotation={[0, yaw, 0]} scale={[1, bodyScaleY, 1]}>
      {/* Left & Right Articulated Legs + Knee Armor + Combat Boots */}
      <group ref={leftLegRef} position={[-0.135, 0.82, 0]}>
        {/* Thigh */}
        <mesh position={[0, -0.2, 0]} castShadow>
          <capsuleGeometry args={[0.088, 0.22, 6, 12]} />
          <meshStandardMaterial color="#1e293b" roughness={0.82} bumpMap={fabricMaps?.bumpMap} bumpScale={0.012} />
        </mesh>
        {/* Thigh Tactical Holster Plate */}
        <mesh position={[-0.075, -0.18, 0.01]} castShadow>
          <boxGeometry args={[0.045, 0.16, 0.1]} />
          <meshStandardMaterial color="#0f172a" roughness={0.55} metalness={0.3} />
        </mesh>
        {/* Armor Knee Guard */}
        <mesh position={[0, -0.39, 0.068]} castShadow>
          <boxGeometry args={[0.115, 0.1, 0.05]} />
          <meshStandardMaterial color="#0f172a" metalness={0.55} roughness={0.35} />
        </mesh>
        {/* Shin */}
        <mesh position={[0, -0.56, 0]} castShadow>
          <capsuleGeometry args={[0.074, 0.2, 6, 12]} />
          <meshStandardMaterial color="#1e293b" roughness={0.8} />
        </mesh>
        {/* Combat Boot */}
        <mesh position={[0, -0.75, 0.035]} castShadow>
          <boxGeometry args={[0.13, 0.12, 0.24]} />
          <meshStandardMaterial color="#090d16" roughness={0.85} metalness={0.18} />
        </mesh>
      </group>

      <group ref={rightLegRef} position={[0.135, 0.82, 0]}>
        <mesh position={[0, -0.2, 0]} castShadow>
          <capsuleGeometry args={[0.088, 0.22, 6, 12]} />
          <meshStandardMaterial color="#1e293b" roughness={0.82} bumpMap={fabricMaps?.bumpMap} bumpScale={0.012} />
        </mesh>
        <mesh position={[0, -0.39, 0.068]} castShadow>
          <boxGeometry args={[0.115, 0.1, 0.05]} />
          <meshStandardMaterial color="#0f172a" metalness={0.55} roughness={0.35} />
        </mesh>
        <mesh position={[0, -0.56, 0]} castShadow>
          <capsuleGeometry args={[0.074, 0.2, 6, 12]} />
          <meshStandardMaterial color="#1e293b" roughness={0.8} />
        </mesh>
        <mesh position={[0, -0.75, 0.035]} castShadow>
          <boxGeometry args={[0.13, 0.12, 0.24]} />
          <meshStandardMaterial color="#090d16" roughness={0.85} metalness={0.18} />
        </mesh>
      </group>

      {/* Upper Body Group (breathing / recoil posture) */}
      <group ref={torsoRef}>
        {/* Tactical Utility Belt & Pouches */}
        <mesh position={[0, 0.86, 0]} castShadow>
          <boxGeometry args={[0.42, 0.1, 0.26]} />
          <meshStandardMaterial color="#0f172a" roughness={0.65} metalness={0.25} />
        </mesh>
        <mesh position={[0.21, 0.86, 0.06]}><boxGeometry args={[0.05, 0.09, 0.08]} /><meshStandardMaterial color="#334155" roughness={0.6} /></mesh>
        <mesh position={[-0.21, 0.86, 0.06]}><boxGeometry args={[0.05, 0.09, 0.08]} /><meshStandardMaterial color="#334155" roughness={0.6} /></mesh>

        {/* Sculpted Torso Base */}
        <mesh position={[0, 1.14, 0]} castShadow>
          <boxGeometry args={[0.44, 0.52, 0.24]} />
          <meshStandardMaterial color="#1e293b" roughness={0.78} bumpMap={fabricMaps?.bumpMap} bumpScale={0.012} />
        </mesh>

        {/* Ballistic Plate Carrier + Front/Rear Armor */}
        <mesh position={[0, 1.16, 0.025]} castShadow>
          <boxGeometry args={[0.4, 0.42, 0.26]} />
          <meshStandardMaterial
            color={vestPrimary}
            roughness={0.55}
            metalness={0.28}
            map={armorMaps?.map}
            bumpMap={armorMaps?.bumpMap}
            bumpScale={0.018}
          />
        </mesh>
        {/* Front Mag Pouches (3x) */}
        {[-0.1, 0, 0.1].map((px, i) => (
          <mesh key={i} position={[px, 1.03, 0.165]} castShadow>
            <boxGeometry args={[0.075, 0.12, 0.055]} />
            <meshStandardMaterial color="#0f172a" roughness={0.6} metalness={0.3} />
          </mesh>
        ))}
        {/* Tactical Back Hydration/Radio Pack + Whip Antenna */}
        <mesh position={[0, 1.18, -0.155]} castShadow>
          <boxGeometry args={[0.28, 0.34, 0.1]} />
          <meshStandardMaterial color="#0f172a" roughness={0.68} metalness={0.25} />
        </mesh>
        <mesh position={[-0.12, 1.46, -0.14]} rotation={[-0.1, 0, 0.08]}>
          <cylinderGeometry args={[0.004, 0.007, 0.24, 6]} />
          <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.25} />
        </mesh>

        {/* Enemy Rim Outline on Carrier */}
        {rimMat && (
          <mesh position={[0, 1.16, 0.01]} material={rimMat} scale={[1.07, 1.06, 1.1]}>
            <boxGeometry args={[0.44, 0.48, 0.28]} />
          </mesh>
        )}

        {/* Shoulder Pauldrons & Articulated Arms */}
        <group position={[-0.27, 1.32, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[0.092, 12, 10]} />
            <meshStandardMaterial color={vestPrimary} roughness={0.52} metalness={0.35} />
          </mesh>
          <mesh position={[-0.02, -0.14, 0.06]} rotation={[-0.55, 0, 0.15]} castShadow>
            <capsuleGeometry args={[0.064, 0.18, 6, 10]} />
            <meshStandardMaterial color="#1e293b" roughness={0.78} />
          </mesh>
          <mesh position={[0.11, -0.22, 0.23]} rotation={[1.22, 0, -0.68]} castShadow>
            <capsuleGeometry args={[0.056, 0.2, 6, 10]} />
            <meshStandardMaterial color="#0f172a" roughness={0.62} />
          </mesh>
        </group>

        <group position={[0.27, 1.32, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[0.092, 12, 10]} />
            <meshStandardMaterial color={vestPrimary} roughness={0.52} metalness={0.35} />
          </mesh>
          <mesh position={[0.02, -0.14, 0.05]} rotation={[-0.45, 0, -0.15]} castShadow>
            <capsuleGeometry args={[0.064, 0.18, 6, 10]} />
            <meshStandardMaterial color="#1e293b" roughness={0.78} />
          </mesh>
          <mesh position={[-0.05, -0.22, 0.21]} rotation={[1.28, 0, 0.32]} castShadow>
            <capsuleGeometry args={[0.056, 0.2, 6, 10]} />
            <meshStandardMaterial color="#0f172a" roughness={0.62} />
          </mesh>
        </group>

        {/* Weapon Held in Ready Stance / Aiming */}
        {idleSpin ? (
          <group position={[0.06, 1.15, 0.28]} rotation={[0.18, -1.22, 0.08]}>
            <WeaponMesh weaponId={weaponId} activeSlot={activeSlot} skinId={skinId} />
          </group>
        ) : (
          <group position={[0.22, 1.24, 0.26]} rotation={[pitch, Math.PI, 0]}>
            <WeaponMesh weaponId={weaponId} activeSlot={activeSlot} skinId={skinId} />
          </group>
        )}

        {/* Head, Tactical Helmet, Comms Headset & Armored Visor */}
        <group position={[0, 1.56, 0]} rotation={[pitch * 0.45, 0, 0]}>
          {/* Neck Collar */}
          <mesh position={[0, -0.11, 0]}>
            <cylinderGeometry args={[0.078, 0.092, 0.1, 12]} />
            <meshStandardMaterial color="#0f172a" roughness={0.85} />
          </mesh>
          {/* Face / Balaclava Lower */}
          <mesh castShadow>
            <sphereGeometry args={[0.145, 16, 14]} />
            <meshStandardMaterial color="#111827" roughness={0.82} bumpMap={fabricMaps?.bumpMap} bumpScale={0.01} />
          </mesh>
          {/* Sculpted Ballistic Helmet Dome */}
          <mesh position={[0, 0.032, -0.012]} castShadow>
            <sphereGeometry args={[0.162, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
            <meshStandardMaterial color="#1e293b" roughness={0.48} metalness={0.42} />
          </mesh>
          {/* NVG Front Helmet Shroud */}
          <mesh position={[0, 0.088, 0.145]}>
            <boxGeometry args={[0.065, 0.055, 0.025]} />
            <meshStandardMaterial color="#090d16" metalness={0.82} roughness={0.28} />
          </mesh>
          {/* Glowing Armored HUD Visor */}
          <mesh position={[0, 0.022, 0.112]}>
            <cylinderGeometry args={[0.146, 0.142, 0.068, 16, 1, false, -0.95, 1.9]} />
            <meshPhysicalMaterial
              color={visorGlow}
              emissive={visorGlow}
              emissiveIntensity={0.65}
              metalness={0.35}
              roughness={0.08}
              clearcoat={1}
            />
          </mesh>
          {/* Left & Right Earpro Headset Cups */}
          <mesh position={[-0.155, 0.008, -0.01]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.048, 0.048, 0.036, 12]} />
            <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.35} />
          </mesh>
          <mesh position={[0.155, 0.008, -0.01]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.048, 0.048, 0.036, 12]} />
            <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.35} />
          </mesh>

          {rimMat && (
            <mesh material={rimMat} scale={[1.12, 1.12, 1.12]}>
              <sphereGeometry args={[0.16, 14, 12]} />
            </mesh>
          )}
        </group>
      </group>

      {/* Nameplate */}
      {username && !idleSpin && (
        <Html position={[0, 2.02, 0]} center distanceFactor={12}>
          <div className="pointer-events-none whitespace-nowrap rounded border border-white/15 bg-black/70 px-2 py-0.5 text-[11px] font-bold text-white backdrop-blur-sm">
            {username}
          </div>
        </Html>
      )}
    </group>
  );
}
