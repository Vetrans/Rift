import { SKINS, WEAR_ROUGHNESS, type ActiveSlot, type WeaponId, type WearTier } from '@deadshot-oss/shared';

export interface WeaponAppearance {
  primaryColor: string;
  accentColor: string;
  emissive?: string;
  roughness: number;
  metalness: number;
}

export function buildWeaponAppearance(skinId: string, wear: WearTier = 'flawless'): WeaponAppearance {
  const skin = SKINS.find((s) => s.id === skinId) ?? SKINS[0];
  return {
    primaryColor: skin.primaryColor,
    accentColor: skin.accentColor,
    emissive: skin.emissive,
    roughness: WEAR_ROUGHNESS[wear],
    metalness: skin.rarity === 'legendary' ? 0.65 : 0.4
  };
}

interface WeaponMeshProps {
  weaponId: WeaponId;
  activeSlot: ActiveSlot;
  skinId: string;
  wear?: WearTier;
  sightColor?: string;
}

export function WeaponMesh({ weaponId, activeSlot, skinId, wear = 'flawless', sightColor = '#ff3333' }: WeaponMeshProps) {
  const app = buildWeaponAppearance(skinId, wear);

  if (activeSlot === 1) {
    // Combat Knife
    return (
      <group>
        <mesh position={[0, -0.02, -0.08]} castShadow>
          <boxGeometry args={[0.024, 0.032, 0.12]} />
          <meshStandardMaterial color="#1e293b" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.01, -0.22]} rotation={[0.08, 0, 0]} castShadow>
          <boxGeometry args={[0.01, 0.038, 0.18]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.2} />
        </mesh>
      </group>
    );
  }

  if (activeSlot === 2) {
    // Frag Grenade
    return (
      <group>
        <mesh position={[0, -0.02, -0.1]} castShadow>
          <sphereGeometry args={[0.065, 14, 12]} />
          <meshStandardMaterial color="#3f6212" roughness={0.65} metalness={0.25} />
        </mesh>
        <mesh position={[0, 0.055, -0.1]}>
          <cylinderGeometry args={[0.018, 0.022, 0.035, 10]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.3} />
        </mesh>
      </group>
    );
  }

  const matPrimary = {
    color: app.primaryColor,
    roughness: app.roughness,
    metalness: app.metalness,
    emissive: app.emissive ?? '#000000',
    emissiveIntensity: app.emissive ? 0.55 : 0
  };
  const matAccent = {
    color: app.accentColor,
    roughness: app.roughness * 0.9,
    metalness: 0.6
  };

  if (weaponId === 'sniper') {
    return (
      <group>
        {/* Receiver & Stock */}
        <mesh position={[0, -0.01, -0.08]} castShadow>
          <boxGeometry args={[0.065, 0.09, 0.56]} />
          <meshStandardMaterial {...matPrimary} />
        </mesh>
        {/* Long Barrel */}
        <mesh position={[0, 0.02, -0.52]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.016, 0.02, 0.48, 12]} />
          <meshStandardMaterial {...matAccent} />
        </mesh>
        {/* Scope Mount & Tube */}
        <mesh position={[0, 0.075, -0.1]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.024, 0.028, 0.26, 12]} />
          <meshStandardMaterial color="#0f172a" metalness={0.75} roughness={0.25} />
        </mesh>
        {/* Mag */}
        <mesh position={[0, -0.09, -0.12]}>
          <boxGeometry args={[0.04, 0.09, 0.09]} />
          <meshStandardMaterial {...matAccent} />
        </mesh>
      </group>
    );
  }

  if (weaponId === 'shotgun') {
    return (
      <group>
        <mesh position={[0, -0.01, -0.04]} castShadow>
          <boxGeometry args={[0.075, 0.085, 0.42]} />
          <meshStandardMaterial {...matPrimary} />
        </mesh>
        <mesh position={[0, 0.022, -0.35]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.022, 0.022, 0.36, 12]} />
          <meshStandardMaterial {...matAccent} />
        </mesh>
        <mesh position={[0, -0.015, -0.32]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.017, 0.017, 0.28, 10]} />
          <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.3} />
        </mesh>
      </group>
    );
  }

  if (weaponId === 'smg') {
    return (
      <group>
        <mesh position={[0, 0, -0.08]} castShadow>
          <boxGeometry args={[0.06, 0.09, 0.34]} />
          <meshStandardMaterial {...matPrimary} />
        </mesh>
        <mesh position={[0, 0.01, -0.3]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.015, 0.016, 0.14, 10]} />
          <meshStandardMaterial {...matAccent} />
        </mesh>
        <mesh position={[0, -0.11, -0.12]} rotation={[0.18, 0, 0]}>
          <boxGeometry args={[0.032, 0.15, 0.048]} />
          <meshStandardMaterial {...matAccent} />
        </mesh>
        {/* Holo Sight */}
        <mesh position={[0, 0.065, -0.06]}>
          <boxGeometry args={[0.038, 0.038, 0.055]} />
          <meshStandardMaterial color="#111827" />
        </mesh>
        <mesh position={[0, 0.065, -0.06]}>
          <sphereGeometry args={[0.005, 8, 8]} />
          <meshBasicMaterial color={sightColor} />
        </mesh>
      </group>
    );
  }

  // Default: Assault Rifle (ar)
  return (
    <group>
      <mesh position={[0, 0, -0.08]} castShadow>
        <boxGeometry args={[0.065, 0.088, 0.44]} />
        <meshStandardMaterial {...matPrimary} />
      </mesh>
      <mesh position={[0, 0.015, -0.4]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.016, 0.018, 0.28, 12]} />
        <meshStandardMaterial {...matAccent} />
      </mesh>
      <mesh position={[0, -0.105, -0.12]} rotation={[0.2, 0, 0]}>
        <boxGeometry args={[0.038, 0.14, 0.065]} />
        <meshStandardMaterial {...matAccent} />
      </mesh>
      <mesh position={[0, 0.062, -0.06]}>
        <boxGeometry args={[0.036, 0.036, 0.065]} />
        <meshStandardMaterial color="#111827" />
      </mesh>
      <mesh position={[0, 0.064, -0.06]}>
        <sphereGeometry args={[0.005, 8, 8]} />
        <meshBasicMaterial color={sightColor} />
      </mesh>
    </group>
  );
}
