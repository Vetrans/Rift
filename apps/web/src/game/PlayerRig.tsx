import type { ActiveSlot, TeamId, WeaponId } from '@deadshot-oss/shared';
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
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
  const rimMat = useMemo(() => {
    if (!isEnemy || outlineMode === 'off') return null;
    return createRimOutlineMaterial(OUTLINE_HEX[outlineMode]);
  }, [isEnemy, outlineMode]);

  useFrame((state) => {
    if (idleSpin && rootRef.current) {
      rootRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.6) * 0.35 + yaw;
    }
  });

  const vestColor = team === 0 ? '#2563eb' : '#dc2626';
  const bodyScaleY = crouching ? 0.68 : 1.0;

  return (
    <group ref={rootRef} position={position} rotation={[0, yaw, 0]} scale={[1, bodyScaleY, 1]}>
      {/* Legs */}
      <mesh position={[-0.14, 0.42, 0]} castShadow>
        <boxGeometry args={[0.18, 0.84, 0.2]} />
        <meshStandardMaterial color="#1e293b" roughness={0.8} />
      </mesh>
      <mesh position={[0.14, 0.42, 0]} castShadow>
        <boxGeometry args={[0.18, 0.84, 0.2]} />
        <meshStandardMaterial color="#1e293b" roughness={0.8} />
      </mesh>

      {/* Torso / Tactical Vest */}
      <mesh position={[0, 1.12, 0]} castShadow>
        <boxGeometry args={[0.5, 0.62, 0.28]} />
        <meshStandardMaterial color={vestColor} roughness={0.7} />
      </mesh>
      {rimMat && (
        <mesh position={[0, 1.12, 0]} material={rimMat} scale={[1.06, 1.05, 1.08]}>
          <boxGeometry args={[0.5, 0.62, 0.28]} />
        </mesh>
      )}

      {/* Head & Tactical Cap */}
      <group position={[0, 1.62, 0]} rotation={[pitch * 0.5, 0, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.3, 0.32, 0.3]} />
          <meshStandardMaterial color="#e2b494" roughness={0.65} />
        </mesh>
        <mesh position={[0, 0.14, -0.02]}>
          <boxGeometry args={[0.32, 0.1, 0.34]} />
          <meshStandardMaterial color="#111827" roughness={0.7} />
        </mesh>
        {rimMat && (
          <mesh material={rimMat} scale={[1.08, 1.08, 1.08]}>
            <boxGeometry args={[0.3, 0.32, 0.3]} />
          </mesh>
        )}
      </group>

      {/* Weapon Held in Right Hand */}
      <group position={[0.26, 1.24, -0.18]} rotation={[pitch, 0, 0]}>
        <WeaponMesh weaponId={weaponId} activeSlot={activeSlot} skinId={skinId} />
      </group>

      {/* Nameplate */}
      {username && (
        <Html position={[0, 2.08, 0]} center distanceFactor={12}>
          <div className="pointer-events-none whitespace-nowrap rounded bg-black/60 px-2 py-0.5 text-[11px] font-bold text-white">
            {username}
          </div>
        </Html>
      )}
    </group>
  );
}
