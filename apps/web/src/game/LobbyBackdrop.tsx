import type { ActiveSlot, PublicUserDTO, WeaponId } from '@rift/shared';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { SceneEnvironment } from './environments/SceneEnvironment.js';
import { getPbrMaps } from './materials/pbrTextures.js';
import { PlayerRig } from './PlayerRig.js';
import { createSkyMaterial } from './shaders/fxShaders.js';

/** Soft blurred 3D street diorama for the Rift lobby and pre-auth stage */
export function BlurredArenaDiorama() {
  const { camera } = useThree();
  const skyMat = useMemo(() => createSkyMaterial('#0c1022', '#2b2a58'), []);
  const woodMaps = getPbrMaps('woodPlanks', '#8f623d', 3, 2);
  const floorMaps = getPbrMaps('asphalt', '#49525e', 8, 8);
  const roofMaps = getPbrMaps('metalCrate', '#47505c', 3, 1);

  useEffect(() => {
    if (camera && typeof camera.lookAt === 'function') {
      camera.lookAt(0, 2.1, -12);
    }
  }, [camera]);

  useFrame((state) => {
    skyMat.uniforms.uTime.value = state.clock.elapsedTime;
    if (camera && typeof camera.lookAt === 'function') {
      camera.position.x = Math.sin(state.clock.elapsedTime * 0.14) * 0.5;
      camera.lookAt(0, 2.1, -12);
    }
  });

  return (
    <>
      <SceneEnvironment intensity={0.85} />
      <fogExp2 attach="fog" args={['#181c34', 0.034]} />
      <mesh material={skyMat}>
        <sphereGeometry args={[120, 24, 16]} />
      </mesh>
      <hemisphereLight args={['#7dd3fc', '#1e293b', 1.1]} />
      <directionalLight position={[14, 22, 10]} intensity={1.8} color="#fde68a" />

      {/* Volumetric Hangar Floor Pedestal */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.5, 0]} receiveShadow>
        <planeGeometry args={[50, 50]} />
        <meshStandardMaterial color="#3c4450" map={floorMaps?.map} normalMap={floorMaps?.normalMap} roughness={0.88} />
      </mesh>
      <mesh position={[0, -0.44, -2]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.15, 2.35, 36]} />
        <meshBasicMaterial color="#a855f7" transparent opacity={0.42} />
      </mesh>
      <mesh position={[0, -0.44, -2]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.65, 1.76, 36]} />
        <meshBasicMaterial color="#22d3ee" transparent opacity={0.35} />
      </mesh>

      {/* Left & Right Warm-Lit Wooden Street Facades */}
      <group position={[-5.2, 3.0, -9]}>
        <mesh>
          <boxGeometry args={[4, 7.5, 14]} />
          <meshStandardMaterial color="#91633d" map={woodMaps?.map} bumpMap={woodMaps?.bumpMap} roughness={0.85} />
        </mesh>
        <mesh position={[0.4, 3.85, 0]}>
          <boxGeometry args={[4.8, 0.35, 14.5]} />
          <meshStandardMaterial color="#424a54" map={roofMaps?.map} roughness={0.65} />
        </mesh>
        <mesh position={[2.1, -0.2, 1]}>
          <boxGeometry args={[0.15, 2.2, 2.8]} />
          <meshStandardMaterial color="#f59e0b" emissive="#fb923c" emissiveIntensity={1.4} />
        </mesh>
        <pointLight position={[2.8, 0.4, 2]} color="#ff9d3b" intensity={24} distance={16} />
      </group>

      <group position={[5.2, 3.0, -9.5]}>
        <mesh>
          <boxGeometry args={[4, 7.5, 14]} />
          <meshStandardMaterial color="#7d5434" map={woodMaps?.map} bumpMap={woodMaps?.bumpMap} roughness={0.85} />
        </mesh>
        <mesh position={[-2.1, -0.1, 1.5]}>
          <boxGeometry args={[0.15, 2.0, 2.5]} />
          <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={1.3} />
        </mesh>
        <pointLight position={[-2.8, 0.6, 1]} color="#fb923c" intensity={22} distance={16} />
      </group>

      {/* Far Street Archway + Cyan Beacon Contrast */}
      <group position={[0, 1.8, -16]}>
        <mesh>
          <boxGeometry args={[10, 5.2, 2.5]} />
          <meshStandardMaterial color="#334155" roughness={0.85} />
        </mesh>
        <pointLight position={[0, 1.5, 3]} color="#38bdf8" intensity={18} distance={14} />
      </group>
    </>
  );
}

interface LobbyBackdropProps {
  user: PublicUserDTO;
  showcaseWeapon: WeaponId;
  showcaseSlot?: ActiveSlot;
}

/** Foreground sharp 3D Hero Operator for Lobby Screen (paired over BlurredArenaDiorama) */
export function LobbyBackdrop({ user, showcaseWeapon, showcaseSlot = 0 }: LobbyBackdropProps) {
  const { camera } = useThree();
  const displayName = user.clanTag ? `[${user.clanTag}] ${user.username}` : user.username ?? undefined;
  const groupRef = useRef<THREE.Group>(null);

  useEffect(() => {
    if (camera && typeof camera.lookAt === 'function') {
      camera.lookAt(0, 1.02, 0);
    }
  }, [camera]);

  useFrame((state) => {
    if (camera && typeof camera.lookAt === 'function') {
      camera.lookAt(0, 1.02, 0);
    }
    if (groupRef.current) {
      groupRef.current.rotation.y = -0.22 + Math.sin(state.clock.elapsedTime * 0.45) * 0.08;
    }
  });

  return (
    <>
      <SceneEnvironment intensity={1.0} />
      <ambientLight intensity={0.65} />
      <directionalLight position={[2.5, 4.5, 4.5]} intensity={1.95} color="#fff7ed" castShadow />
      <directionalLight position={[-3.2, 2.8, -1.5]} intensity={1.35} color="#22d3ee" />
      <directionalLight position={[3.0, 2.4, -2.0]} intensity={1.15} color="#a855f7" />

      <group ref={groupRef} position={[0, 0, 0]}>
        <mesh position={[0, -0.035, 0]} receiveShadow>
          <cylinderGeometry args={[0.74, 0.88, 0.07, 32]} />
          <meshStandardMaterial color="#101524" metalness={0.88} roughness={0.24} />
        </mesh>
        <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.69, 0.73, 36]} />
          <meshBasicMaterial color="#22d3ee" transparent opacity={0.75} />
        </mesh>
        <mesh position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.84, 0.87, 36]} />
          <meshBasicMaterial color="#a855f7" transparent opacity={0.55} />
        </mesh>
        <PlayerRig
          position={[0, 0, 0]}
          weaponId={showcaseWeapon}
          activeSlot={showcaseSlot}
          skinId={user.equippedSkins[showcaseWeapon]}
          username={displayName}
          idleSpin
        />
      </group>
    </>
  );
}
