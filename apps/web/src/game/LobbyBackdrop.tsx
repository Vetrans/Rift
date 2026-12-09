import type { ActiveSlot, PublicUserDTO, WeaponId } from '@rift/shared';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { WithBlenderFallback } from './assets/blenderAssets.js';
import { PackMapProp } from './assets/packAssets.js';
import { SceneEnvironment } from './environments/SceneEnvironment.js';
import { getPbrMaps } from './materials/pbrTextures.js';
import { PlayerRig } from './PlayerRig.js';
import { createSkyMaterial } from './shaders/fxShaders.js';

/** Crisp atmospheric 3D Hangar Diorama (Factory-inspired industrial bay for AuthGate & unified Lobby) */
export function BlurredArenaDiorama({ lookY = 1.9, lookZ = -10 }: { lookY?: number; lookZ?: number }) {
  const { camera } = useThree();
  const skyMat = useMemo(() => createSkyMaterial('#0f172a', '#334155'), []);
  const brickMaps = getPbrMaps('brickWall', '#7c3f32', 4, 2);
  const floorMaps = getPbrMaps('concrete', '#55606e', 10, 10);
  const metalMaps = getPbrMaps('metalCrate', '#384152', 3, 2);

  useEffect(() => {
    if (camera && typeof camera.lookAt === 'function') {
      camera.lookAt(0, lookY, lookZ);
    }
  }, [camera, lookY, lookZ]);

  useFrame((state) => {
    skyMat.uniforms.uTime.value = state.clock.elapsedTime;
  });

  return (
    <>
      <SceneEnvironment intensity={0.95} />
      <fogExp2 attach="fog" args={['#141b2d', 0.032]} />
      <mesh material={skyMat}>
        <sphereGeometry args={[120, 24, 16]} />
      </mesh>
      <hemisphereLight args={['#93c5fd', '#1e293b', 1.1]} />
      <directionalLight position={[12, 20, 12]} intensity={1.9} color="#fff7ed" />

      {/* Industrial Concrete Hangar Deck */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -4]} receiveShadow>
        <planeGeometry args={[56, 56]} />
        <meshStandardMaterial color="#475569" map={floorMaps?.map} normalMap={floorMaps?.normalMap} roughness={0.86} />
      </mesh>

      {/* Left & Right Brick Industrial Warehouse Bays */}
      <group position={[-6.2, 3.8, -9]}>
        <mesh receiveShadow>
          <boxGeometry args={[4, 9, 18]} />
          <meshStandardMaterial color="#804032" map={brickMaps?.map} normalMap={brickMaps?.normalMap} roughness={0.85} />
        </mesh>
        <mesh position={[2.08, -0.4, 1]}>
          <boxGeometry args={[0.16, 4.4, 5.2]} />
          <meshStandardMaterial color="#475569" map={metalMaps?.map} metalness={0.62} roughness={0.42} />
        </mesh>
        <mesh position={[2.1, 2.6, 1]}>
          <boxGeometry args={[0.14, 1.3, 4.8]} />
          <meshStandardMaterial color="#38bdf8" emissive="#22d3ee" emissiveIntensity={1.1} />
        </mesh>
        <pointLight position={[3.2, 1.4, 1]} color="#22d3ee" intensity={18} distance={15} />
      </group>

      <group position={[6.2, 3.8, -9]}>
        <mesh receiveShadow>
          <boxGeometry args={[4, 9, 18]} />
          <meshStandardMaterial color="#73392d" map={brickMaps?.map} normalMap={brickMaps?.normalMap} roughness={0.85} />
        </mesh>
        <mesh position={[-2.08, -0.4, 1]}>
          <boxGeometry args={[0.16, 4.4, 5.2]} />
          <meshStandardMaterial color="#475569" map={metalMaps?.map} metalness={0.62} roughness={0.42} />
        </mesh>
        <mesh position={[-2.1, 2.6, 1]}>
          <boxGeometry args={[0.14, 1.3, 4.8]} />
          <meshStandardMaterial color="#a855f7" emissive="#a855f7" emissiveIntensity={1.0} />
        </mesh>
        <pointLight position={[-3.2, 1.4, 1]} color="#a855f7" intensity={16} distance={15} />
      </group>

      {/* Background Overhead Steel Gantry + Horizon Beacon + Modular Blender Hangar Props */}
      <group position={[0, 4.8, -14]}>
        <mesh>
          <boxGeometry args={[16, 0.75, 1.2]} />
          <meshStandardMaterial color="#1e293b" metalness={0.78} roughness={0.34} />
        </mesh>
        <mesh position={[0, -3.2, -3]}>
          <boxGeometry args={[12, 5.6, 2.2]} />
          <meshStandardMaterial color="#273244" map={metalMaps?.map} roughness={0.7} />
        </mesh>
        <pointLight position={[0, 1.2, 2]} color="#38bdf8" intensity={16} distance={16} />
      </group>
      <WithBlenderFallback fallback={null}>
        <PackMapProp piece="Box_01" position={[-2.9, 0.0, -3.4]} rotation={[0, 0.45, 0]} scale={0.011} />
        <PackMapProp piece="Jug_01" position={[-2.1, 0.0, -2.6]} rotation={[0, 0.2, 0]} scale={0.01} />
        <PackMapProp piece="Box_01" position={[2.8, 0.0, -3.6]} rotation={[0, -0.5, 0]} scale={0.011} />
        <PackMapProp piece="Jug_02" position={[2.1, 0.0, -2.8]} rotation={[0, -0.3, 0]} scale={0.01} />
        <PackMapProp piece="Building_01" position={[0, 0.0, -11.5]} rotation={[0, 0, 0]} scale={0.012} />
      </WithBlenderFallback>
    </>
  );
}

interface LobbyBackdropProps {
  user: PublicUserDTO;
  showcaseWeapon: WeaponId;
  showcaseSlot?: ActiveSlot;
}

/** Single-Canvas Unified RIFT Lobby Scene: Industrial Background Diorama + Sharp Operator Pedestal */
export function LobbyBackdrop({ user, showcaseWeapon, showcaseSlot = 0 }: LobbyBackdropProps) {
  const { camera } = useThree();
  const displayName = user.clanTag ? `[${user.clanTag}] ${user.username}` : user.username ?? undefined;
  const groupRef = useRef<THREE.Group>(null);

  useEffect(() => {
    if (camera && typeof camera.lookAt === 'function') {
      camera.lookAt(0, 1.04, 0);
    }
  }, [camera]);

  useFrame((state) => {
    if (camera && typeof camera.lookAt === 'function') {
      camera.lookAt(0, 1.04, 0);
    }
    if (groupRef.current) {
      groupRef.current.rotation.y = -0.22 + Math.sin(state.clock.elapsedTime * 0.45) * 0.08;
    }
  });

  return (
    <>
      <BlurredArenaDiorama lookY={1.04} lookZ={0} />
      <directionalLight position={[2.8, 4.8, 4.6]} intensity={2.2} color="#fff7ed" castShadow />
      <directionalLight position={[-3.2, 2.8, -1.5]} intensity={1.45} color="#22d3ee" />
      <directionalLight position={[3.0, 2.4, -2.0]} intensity={1.25} color="#a855f7" />

      <group ref={groupRef} position={[0, 0, 0]}>
        <mesh position={[0, -0.035, 0]} receiveShadow>
          <cylinderGeometry args={[0.74, 0.88, 0.07, 32]} />
          <meshStandardMaterial color="#101524" metalness={0.88} roughness={0.24} />
        </mesh>
        <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.69, 0.73, 36]} />
          <meshBasicMaterial color="#22d3ee" transparent opacity={0.78} />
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
