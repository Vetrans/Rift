import type { PublicUserDTO, WeaponId } from '@deadshot-oss/shared';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { SceneEnvironment } from './environments/SceneEnvironment.js';
import { getPbrMaps } from './materials/pbrTextures.js';
import { PlayerRig } from './PlayerRig.js';
import { createSkyMaterial } from './shaders/fxShaders.js';

/** Soft blurred 3D street diorama matching deadshot.io's lobby & pre-auth background */
export function BlurredArenaDiorama() {
  const skyMat = useMemo(() => createSkyMaterial('#141c2c', '#334155'), []);
  const woodMaps = getPbrMaps('woodPlanks', '#7c5838', 3, 2);
  const floorMaps = getPbrMaps('asphalt', '#49525e', 8, 8);
  const roofMaps = getPbrMaps('metalCrate', '#3f4752', 3, 1);

  useFrame((state) => {
    skyMat.uniforms.uTime.value = state.clock.elapsedTime;
    state.camera.position.x = Math.sin(state.clock.elapsedTime * 0.12) * 0.45;
  });

  return (
    <>
      <SceneEnvironment intensity={0.75} />
      <fogExp2 attach="fog" args={['#1d2633', 0.045]} />
      <mesh material={skyMat}>
        <sphereGeometry args={[120, 24, 16]} />
      </mesh>
      <hemisphereLight args={['#64748b', '#0f172a', 0.9]} />
      <directionalLight position={[14, 22, 10]} intensity={1.6} color="#dbeafe" />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1, 0]}>
        <planeGeometry args={[50, 50]} />
        <meshStandardMaterial color="#49525e" map={floorMaps?.map} roughness={0.9} />
      </mesh>

      {/* Left & Right Warm-Lit Wooden Street Facades */}
      <group position={[-6.5, 2.5, -10]}>
        <mesh>
          <boxGeometry args={[4, 7, 14]} />
          <meshStandardMaterial color="#835d3b" map={woodMaps?.map} bumpMap={woodMaps?.bumpMap} roughness={0.85} />
        </mesh>
        <mesh position={[0.4, 3.6, 0]}>
          <boxGeometry args={[4.6, 0.3, 14.5]} />
          <meshStandardMaterial color="#424a54" map={roofMaps?.map} roughness={0.65} />
        </mesh>
        <mesh position={[2.2, 0.5, 2]}>
          <sphereGeometry args={[0.16, 8, 8]} />
          <meshBasicMaterial color="#ffd584" />
        </mesh>
        <pointLight position={[2.8, 0.5, 2]} color="#ff9d3b" intensity={18} distance={14} />
      </group>

      <group position={[6.5, 2.5, -11]}>
        <mesh>
          <boxGeometry args={[4, 7, 14]} />
          <meshStandardMaterial color="#704d31" map={woodMaps?.map} bumpMap={woodMaps?.bumpMap} roughness={0.85} />
        </mesh>
        <mesh position={[-2.2, 0.8, 1]}>
          <sphereGeometry args={[0.16, 8, 8]} />
          <meshBasicMaterial color="#ffd584" />
        </mesh>
        <pointLight position={[-2.8, 0.8, 1]} color="#fb923c" intensity={16} distance={14} />
      </group>

      {/* Far Street Archway + Cyan Beacon Contrast */}
      <group position={[0, 1.2, -17]}>
        <mesh>
          <boxGeometry args={[10, 4.8, 2.5]} />
          <meshStandardMaterial color="#334155" roughness={0.85} />
        </mesh>
        <pointLight position={[0, 1.5, 2.5]} color="#38bdf8" intensity={12} distance={12} />
      </group>
    </>
  );
}

interface LobbyBackdropProps {
  user: PublicUserDTO;
  showcaseWeapon: WeaponId;
}

/** Foreground sharp 3D Hero Operator for Lobby Screen (paired over BlurredArenaDiorama) */
export function LobbyBackdrop({ user, showcaseWeapon }: LobbyBackdropProps) {
  const displayName = user.clanTag ? `[${user.clanTag}] ${user.username}` : user.username ?? undefined;
  const groupRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (groupRef.current) {
      groupRef.current.rotation.y = -0.22 + Math.sin(state.clock.elapsedTime * 0.45) * 0.08;
    }
  });

  return (
    <>
      <SceneEnvironment intensity={0.95} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[2.5, 4.5, 4.5]} intensity={1.85} color="#fff7ed" castShadow />
      <directionalLight position={[-3.2, 2.8, -1.5]} intensity={1.15} color="#38bdf8" />
      <directionalLight position={[3.0, 2.2, -2.0]} intensity={0.9} color="#fb923c" />

      <group ref={groupRef} position={[0.02, -0.02, 0]}>
        <PlayerRig
          position={[0, 0, 0]}
          weaponId={showcaseWeapon}
          skinId={user.equippedSkins[showcaseWeapon]}
          username={displayName}
          idleSpin
        />
      </group>
    </>
  );
}
