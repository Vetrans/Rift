import type { PublicUserDTO, WeaponId } from '@deadshot-oss/shared';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { SceneEnvironment } from './environments/SceneEnvironment.js';
import { getPbrMaps } from './materials/pbrTextures.js';
import { PlayerRig } from './PlayerRig.js';
import { WeaponMesh } from './weapons/WeaponModels.js';

interface LobbyBackdropProps {
  user: PublicUserDTO;
  showcaseWeapon: WeaponId;
}

export function LobbyBackdrop({ user, showcaseWeapon }: LobbyBackdropProps) {
  const ringRef = useRef<THREE.Mesh>(null);
  const particlesRef = useRef<THREE.Points>(null);

  const floorMaps = getPbrMaps('concrete', '#18202c', 6, 6);
  const pedestalMaps = getPbrMaps('carbon', '#0f172a', 3, 3);

  const particlePositions = useMemo(() => {
    const count = 90;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (Math.sin(i * 12.9898) * 43758.5453 % 1) * 9 - 4.5;
      arr[i * 3 + 1] = ((Math.sin(i * 78.233) * 19283.123) % 1) * 4 - 0.5;
      arr[i * 3 + 2] = (Math.sin(i * 39.425) * 28471.77 % 1) * 6 - 3;
    }
    return arr;
  }, []);

  useFrame((state, delta) => {
    if (ringRef.current) {
      ringRef.current.rotation.z += delta * 0.45;
    }
    if (particlesRef.current) {
      particlesRef.current.rotation.y = state.clock.elapsedTime * 0.04;
    }
  });

  const displayName = user.clanTag ? `[${user.clanTag}] ${user.username}` : user.username ?? undefined;

  return (
    <>
      <SceneEnvironment intensity={1.0} />
      <color attach="background" args={['#090d16']} />
      <fogExp2 attach="fog" args={['#090d16', 0.085]} />

      {/* Hero Rim + Key Studio Three-Point Lighting */}
      <ambientLight intensity={0.35} />
      <directionalLight
        position={[3.5, 5.5, 4]}
        intensity={1.9}
        color="#f0f9ff"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />
      <spotLight position={[-3.2, 4.2, -2.5]} intensity={14} angle={0.6} penumbra={0.8} color="#38bdf8" />
      <spotLight position={[3.2, 3.5, -2.8]} intensity={10} angle={0.6} penumbra={0.8} color="#f97316" />

      {/* Armory Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.88, 0]} receiveShadow>
        <planeGeometry args={[26, 26]} />
        <meshStandardMaterial
          color="#131924"
          map={floorMaps?.map}
          bumpMap={floorMaps?.bumpMap}
          bumpScale={0.03}
          roughness={0.48}
          metalness={0.52}
        />
      </mesh>

      {/* Sculpted Octagonal Turntable Pedestal */}
      <group position={[0, -0.82, 0]}>
        <mesh receiveShadow castShadow>
          <cylinderGeometry args={[1.15, 1.32, 0.14, 8]} />
          <meshStandardMaterial
            color="#1e293b"
            map={pedestalMaps?.map}
            bumpMap={pedestalMaps?.bumpMap}
            bumpScale={0.015}
            metalness={0.78}
            roughness={0.3}
          />
        </mesh>
        {/* Glowing Cyan Holographic Perimeter Ring */}
        <mesh ref={ringRef} position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.05, 1.12, 32]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.9} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, 0.075, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.72, 0.74, 32]} />
          <meshBasicMaterial color="#0284c7" transparent opacity={0.45} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* Background Illuminated Gun Wall Rack (3D Props!) */}
      <group position={[-2.6, 0.35, -3.2]} rotation={[0, 0.38, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[2.2, 2.6, 0.14]} />
          <meshStandardMaterial color="#0f172a" metalness={0.75} roughness={0.35} />
        </mesh>
        <mesh position={[0, 1.15, 0.08]}>
          <boxGeometry args={[2.0, 0.05, 0.04]} />
          <meshBasicMaterial color="#38bdf8" />
        </mesh>
        <group position={[0, 0.55, 0.16]} rotation={[0, Math.PI / 2, 0]} scale={[1.45, 1.45, 1.45]}>
          <WeaponMesh weaponId="sniper" activeSlot={0} skinId={user.equippedSkins.sniper} />
        </group>
        <group position={[0, -0.05, 0.16]} rotation={[0, Math.PI / 2, 0]} scale={[1.45, 1.45, 1.45]}>
          <WeaponMesh weaponId="shotgun" activeSlot={0} skinId={user.equippedSkins.shotgun} />
        </group>
        <group position={[0, -0.65, 0.16]} rotation={[0, Math.PI / 2, 0]} scale={[1.45, 1.45, 1.45]}>
          <WeaponMesh weaponId="smg" activeSlot={0} skinId={user.equippedSkins.smg} />
        </group>
      </group>

      {/* Right Tactical Armory Pillar */}
      <group position={[2.8, 0.5, -3.0]} rotation={[0, -0.35, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.9, 3.2, 0.9]} />
          <meshStandardMaterial color="#111827" metalness={0.72} roughness={0.38} />
        </mesh>
        <mesh position={[-0.46, 0.3, 0.1]}>
          <boxGeometry args={[0.04, 1.8, 0.08]} />
          <meshBasicMaterial color="#f97316" />
        </mesh>
      </group>

      {/* Floating Ambient Armory Embers */}
      <points ref={particlesRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[particlePositions, 3]} />
        </bufferGeometry>
        <pointsMaterial color="#7dd3fc" size={0.032} transparent opacity={0.65} sizeAttenuation />
      </points>

      {/* Sculpted Tactical Operator Showcase */}
      <PlayerRig
        position={[0, -0.75, 0]}
        weaponId={showcaseWeapon}
        skinId={user.equippedSkins[showcaseWeapon]}
        username={displayName}
        idleSpin
      />
    </>
  );
}
