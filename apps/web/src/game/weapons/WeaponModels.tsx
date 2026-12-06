import { SKINS, WEAR_ROUGHNESS, type ActiveSlot, type WeaponId, type WearTier } from '@deadshot-oss/shared';
import { getPbrMaps } from '../materials/pbrTextures.js';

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
    metalness: skin.rarity === 'legendary' ? 0.72 : 0.48
  };
}

function PicatinnyRail({ y, zStart, zEnd, slots = 6 }: { y: number; zStart: number; zEnd: number; slots?: number }) {
  const span = Math.abs(zEnd - zStart);
  const midZ = (zStart + zEnd) / 2;
  return (
    <group>
      <mesh position={[0, y, midZ]} castShadow>
        <boxGeometry args={[0.024, 0.01, span]} />
        <meshStandardMaterial color="#0b1120" metalness={0.85} roughness={0.28} />
      </mesh>
      {Array.from({ length: slots }, (_, i) => {
        const z = zStart + ((zEnd - zStart) * (i + 0.5)) / slots;
        return (
          <mesh key={i} position={[0, y + 0.007, z]}>
            <boxGeometry args={[0.028, 0.005, (span / slots) * 0.55]} />
            <meshStandardMaterial color="#1e293b" metalness={0.9} roughness={0.25} />
          </mesh>
        );
      })}
    </group>
  );
}

export function MuzzleFlash({ active, weaponId }: { active: boolean; weaponId: WeaponId }) {
  if (!active) return null;
  const zPos = weaponId === 'sniper' ? -0.82 : weaponId === 'ar' ? -0.6 : weaponId === 'shotgun' ? -0.58 : -0.44;
  return (
    <group position={[0, 0.016, zPos]}>
      <pointLight color="#fbbf24" intensity={4.5} distance={6} decay={2} />
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.045, 0.16, 6]} />
        <meshBasicMaterial color="#fef08a" transparent opacity={0.92} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, Math.PI / 4]} scale={[1.35, 0.7, 1.35]}>
        <coneGeometry args={[0.055, 0.1, 4]} />
        <meshBasicMaterial color="#f97316" transparent opacity={0.78} />
      </mesh>
    </group>
  );
}

export function FirstPersonArms({
  activeSlot,
  leftHanded = false
}: {
  activeSlot: ActiveSlot;
  leftHanded?: boolean;
}) {
  const gripMaps = getPbrMaps('carbon', '#1a2232', 2, 2);
  const armSign = leftHanded ? -1 : 1;

  if (activeSlot === 1) {
    return (
      <group>
        {/* Right Knife Arm */}
        <group position={[0.04 * armSign, -0.09, 0.12]} rotation={[0.35, -0.18 * armSign, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.036, 0.044, 0.28, 12]} />
            <meshStandardMaterial color="#1e293b" roughness={0.75} bumpMap={gripMaps?.bumpMap} bumpScale={0.015} />
          </mesh>
          <mesh position={[0, 0.14, 0]} castShadow>
            <boxGeometry args={[0.058, 0.075, 0.068]} />
            <meshStandardMaterial color="#0f172a" roughness={0.55} metalness={0.25} />
          </mesh>
        </group>
      </group>
    );
  }

  return (
    <group>
      {/* Right Trigger Hand & Forearm */}
      <group position={[0.055 * armSign, -0.11, 0.14]} rotation={[1.18, -0.18 * armSign, 0.08 * armSign]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.036, 0.044, 0.3, 12]} />
          <meshStandardMaterial color="#1f2937" roughness={0.8} bumpMap={gripMaps?.bumpMap} bumpScale={0.012} />
        </mesh>
        {/* Armored Glove + Knuckle Guard */}
        <mesh position={[0, 0.16, -0.01]}>
          <boxGeometry args={[0.062, 0.082, 0.072]} />
          <meshStandardMaterial color="#0f172a" roughness={0.5} metalness={0.35} />
        </mesh>
        <mesh position={[0, 0.185, 0.025]}>
          <boxGeometry args={[0.064, 0.022, 0.024]} />
          <meshStandardMaterial color="#475569" roughness={0.35} metalness={0.75} />
        </mesh>
      </group>

      {/* Left Support Hand & Forearm reaching to handguard */}
      <group position={[-0.14 * armSign, -0.09, -0.11]} rotation={[1.38, 0.42 * armSign, -0.18 * armSign]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.035, 0.042, 0.34, 12]} />
          <meshStandardMaterial color="#1f2937" roughness={0.8} bumpMap={gripMaps?.bumpMap} bumpScale={0.012} />
        </mesh>
        <mesh position={[0, 0.175, -0.01]}>
          <boxGeometry args={[0.064, 0.078, 0.068]} />
          <meshStandardMaterial color="#0f172a" roughness={0.52} metalness={0.35} />
        </mesh>
      </group>
    </group>
  );
}

interface WeaponMeshProps {
  weaponId: WeaponId;
  activeSlot: ActiveSlot;
  skinId: string;
  wear?: WearTier;
  sightColor?: string;
  muzzleFlash?: boolean;
}

export function WeaponMesh({
  weaponId,
  activeSlot,
  skinId,
  wear = 'flawless',
  sightColor = '#ff3333',
  muzzleFlash = false
}: WeaponMeshProps) {
  const app = buildWeaponAppearance(skinId, wear);
  const gripMaps = getPbrMaps('carbon', '#181c24', 2, 2);

  if (activeSlot === 1) {
    // Detailed Tanto / Karambit Tactical Knife
    return (
      <group>
        {/* Knurled Grip */}
        <mesh position={[0, -0.02, -0.07]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.016, 0.019, 0.125, 10]} />
          <meshStandardMaterial color="#111827" roughness={0.6} bumpMap={gripMaps?.bumpMap} bumpScale={0.015} />
        </mesh>
        {/* Pommel Ring */}
        <mesh position={[0, -0.022, 0.005]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.018, 0.005, 8, 16]} />
          <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.25} />
        </mesh>
        {/* Crossguard */}
        <mesh position={[0, -0.01, -0.135]}>
          <boxGeometry args={[0.018, 0.055, 0.014]} />
          <meshStandardMaterial color="#334155" metalness={0.85} roughness={0.25} />
        </mesh>
        {/* Full-tang Tanto Blade */}
        <mesh position={[0, 0.008, -0.225]} rotation={[0.04, 0, 0]} castShadow>
          <boxGeometry args={[0.007, 0.036, 0.17]} />
          <meshPhysicalMaterial color="#e2e8f0" metalness={0.94} roughness={0.14} clearcoat={0.6} />
        </mesh>
        {/* Sharp Edge Bevel Accent */}
        <mesh position={[0, -0.008, -0.225]} rotation={[0.04, 0, 0]}>
          <boxGeometry args={[0.004, 0.009, 0.165]} />
          <meshStandardMaterial color={app.emissive ?? '#38bdf8'} emissive={app.emissive ?? '#0284c7'} emissiveIntensity={0.65} metalness={0.8} roughness={0.2} />
        </mesh>
      </group>
    );
  }

  if (activeSlot === 2) {
    // Multi-Part M67 Frag Grenade
    return (
      <group>
        {/* Main Sphere Body */}
        <mesh position={[0, -0.02, -0.1]} castShadow>
          <sphereGeometry args={[0.056, 18, 16]} />
          <meshStandardMaterial color="#3f6212" roughness={0.55} metalness={0.35} bumpMap={gripMaps?.bumpMap} bumpScale={0.012} />
        </mesh>
        {/* Equatorial Rib Collar */}
        <mesh position={[0, -0.02, -0.1]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.056, 0.005, 8, 20]} />
          <meshStandardMaterial color="#eab308" metalness={0.6} roughness={0.35} />
        </mesh>
        {/* Fuse Neck & Striker */}
        <mesh position={[0, 0.045, -0.1]}>
          <cylinderGeometry args={[0.017, 0.021, 0.032, 12]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.24} />
        </mesh>
        {/* Safety Spoon Lever */}
        <mesh position={[0.026, 0.01, -0.1]} rotation={[0, 0, -0.26]}>
          <boxGeometry args={[0.008, 0.082, 0.022]} />
          <meshStandardMaterial color="#475569" metalness={0.8} roughness={0.3} />
        </mesh>
        {/* Pull Pin Ring */}
        <mesh position={[-0.024, 0.052, -0.1]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.014, 0.0028, 6, 16]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.18} />
        </mesh>
      </group>
    );
  }

  const matPrimary = {
    color: app.primaryColor,
    roughness: app.roughness,
    metalness: app.metalness,
    emissive: app.emissive ?? '#000000',
    emissiveIntensity: app.emissive ? 0.5 : 0,
    bumpMap: gripMaps?.bumpMap,
    bumpScale: 0.004
  };
  const matAccent = {
    color: app.accentColor,
    roughness: Math.max(0.15, app.roughness * 0.78),
    metalness: 0.78
  };
  const matDarkMetal = { color: '#0f172a', metalness: 0.85, roughness: 0.28 };

  if (weaponId === 'sniper') {
    return (
      <group>
        <MuzzleFlash active={muzzleFlash} weaponId="sniper" />
        {/* Precision Chassis + Lower */}
        <mesh position={[0, -0.01, -0.08]} castShadow>
          <boxGeometry args={[0.058, 0.076, 0.46]} />
          <meshStandardMaterial {...matPrimary} />
        </mesh>
        {/* Upper Bolt Housing */}
        <mesh position={[0, 0.036, -0.06]} castShadow>
          <boxGeometry args={[0.046, 0.028, 0.28]} />
          <meshStandardMaterial {...matDarkMetal} />
        </mesh>
        {/* Bolt Handle */}
        <mesh position={[0.036, 0.026, 0.01]} rotation={[0, 0, Math.PI / 2.6]}>
          <cylinderGeometry args={[0.006, 0.006, 0.042, 8]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh position={[0.055, 0.015, 0.01]}>
          <sphereGeometry args={[0.011, 10, 10]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
        </mesh>
        {/* Adjustable Stock + Cheek Riser */}
        <mesh position={[0, -0.015, 0.23]} castShadow>
          <boxGeometry args={[0.044, 0.064, 0.22]} />
          <meshStandardMaterial {...matPrimary} />
        </mesh>
        <mesh position={[0, 0.025, 0.21]}>
          <boxGeometry args={[0.048, 0.02, 0.12]} />
          <meshStandardMaterial color="#1e293b" roughness={0.75} />
        </mesh>
        <mesh position={[0, -0.025, 0.345]}>
          <boxGeometry args={[0.048, 0.098, 0.022]} />
          <meshStandardMaterial color="#090d16" roughness={0.9} />
        </mesh>
        {/* Ergonomic Pistol Grip */}
        <mesh position={[0, -0.072, 0.07]} rotation={[-0.28, 0, 0]}>
          <boxGeometry args={[0.034, 0.095, 0.044]} />
          <meshStandardMaterial color="#111827" roughness={0.8} bumpMap={gripMaps?.bumpMap} bumpScale={0.01} />
        </mesh>
        {/* Heavy Fluted Barrel & Muzzle Brake */}
        <mesh position={[0, 0.02, -0.52]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.015, 0.02, 0.54, 14]} />
          <meshStandardMaterial {...matAccent} />
        </mesh>
        <mesh position={[0, 0.02, -0.8]}>
          <boxGeometry args={[0.042, 0.036, 0.068]} />
          <meshStandardMaterial {...matDarkMetal} />
        </mesh>
        {/* Folded Bipod Legs */}
        <mesh position={[-0.026, -0.025, -0.36]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.007, 0.007, 0.18, 8]} />
          <meshStandardMaterial {...matDarkMetal} />
        </mesh>
        <mesh position={[0.026, -0.025, -0.36]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.007, 0.007, 0.18, 8]} />
          <meshStandardMaterial {...matDarkMetal} />
        </mesh>
        {/* Top Rail + Scope Rings + Long-Range Ballistic Scope */}
        <PicatinnyRail y={0.052} zStart={0.08} zEnd={-0.22} slots={7} />
        <mesh position={[0, 0.068, -0.02]}><boxGeometry args={[0.032, 0.03, 0.022]} /><meshStandardMaterial {...matDarkMetal} /></mesh>
        <mesh position={[0, 0.068, -0.14]}><boxGeometry args={[0.032, 0.03, 0.022]} /><meshStandardMaterial {...matDarkMetal} /></mesh>
        <mesh position={[0, 0.094, -0.08]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.022, 0.022, 0.24, 16]} />
          <meshStandardMaterial {...matDarkMetal} />
        </mesh>
        {/* Scope Objective Bell + Multicoated Emerald Glass */}
        <mesh position={[0, 0.094, -0.22]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.031, 0.023, 0.08, 16]} />
          <meshStandardMaterial {...matDarkMetal} />
        </mesh>
        <mesh position={[0, 0.094, -0.261]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.026, 0.026, 0.004, 16]} />
          <meshPhysicalMaterial color="#10b981" emissive="#059669" emissiveIntensity={0.45} metalness={0.3} roughness={0.08} clearcoat={1} />
        </mesh>
        {/* Box Magazine */}
        <mesh position={[0, -0.085, -0.09]} rotation={[0.06, 0, 0]}>
          <boxGeometry args={[0.034, 0.088, 0.095]} />
          <meshStandardMaterial {...matAccent} />
        </mesh>
      </group>
    );
  }

  if (weaponId === 'shotgun') {
    return (
      <group>
        <MuzzleFlash active={muzzleFlash} weaponId="shotgun" />
        {/* Heavy Receiver */}
        <mesh position={[0, -0.004, -0.04]} castShadow>
          <boxGeometry args={[0.068, 0.078, 0.34]} />
          <meshStandardMaterial {...matPrimary} />
        </mesh>
        {/* Stock + Textured Grip */}
        <mesh position={[0, -0.028, 0.21]} rotation={[0.16, 0, 0]} castShadow>
          <boxGeometry args={[0.046, 0.072, 0.22]} />
          <meshStandardMaterial color="#111827" roughness={0.78} bumpMap={gripMaps?.bumpMap} bumpScale={0.01} />
        </mesh>
        <mesh position={[0, -0.045, 0.32]}>
          <boxGeometry args={[0.048, 0.1, 0.024]} />
          <meshStandardMaterial color="#090d16" roughness={0.9} />
        </mesh>
        {/* Twin Barrel + Tube Magazine */}
        <mesh position={[0, 0.024, -0.37]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.02, 0.021, 0.4, 14]} />
          <meshStandardMaterial {...matAccent} />
        </mesh>
        <mesh position={[0, -0.014, -0.35]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.016, 0.016, 0.35, 12]} />
          <meshStandardMaterial {...matDarkMetal} />
        </mesh>
        {/* Ribbed Pump Forend */}
        <mesh position={[0, -0.018, -0.3]} castShadow>
          <boxGeometry args={[0.056, 0.046, 0.17]} />
          <meshStandardMaterial color="#1e293b" roughness={0.68} bumpMap={gripMaps?.bumpMap} bumpScale={0.018} />
        </mesh>
        {/* Side Shell Saddle (4 12ga Shells) */}
        {[-0.08, -0.045, -0.01, 0.025].map((zOff, idx) => (
          <group key={idx} position={[-0.039, 0.002, zOff]}>
            <mesh><cylinderGeometry args={[0.0085, 0.0085, 0.042, 8]} /><meshStandardMaterial color="#dc2626" roughness={0.45} /></mesh>
            <mesh position={[0, -0.022, 0]}><cylinderGeometry args={[0.0088, 0.0088, 0.012, 8]} /><meshStandardMaterial color="#f59e0b" metalness={0.88} roughness={0.2} /></mesh>
          </group>
        ))}
        {/* Top Ghost Ring + Front Fiber Optic */}
        <PicatinnyRail y={0.04} zStart={0.08} zEnd={-0.15} slots={5} />
        <mesh position={[0, 0.054, 0.04]}>
          <torusGeometry args={[0.012, 0.003, 8, 16]} />
          <meshStandardMaterial {...matDarkMetal} />
        </mesh>
        <mesh position={[0, 0.052, -0.54]}>
          <boxGeometry args={[0.008, 0.016, 0.016]} />
          <meshBasicMaterial color={sightColor} />
        </mesh>
      </group>
    );
  }

  if (weaponId === 'smg') {
    return (
      <group>
        <MuzzleFlash active={muzzleFlash} weaponId="smg" />
        {/* Monolithic Compact Upper & Lower */}
        <mesh position={[0, 0.006, -0.08]} castShadow>
          <boxGeometry args={[0.054, 0.072, 0.34]} />
          <meshStandardMaterial {...matPrimary} />
        </mesh>
        {/* Skeleton Folding Stock */}
        <mesh position={[0, 0.02, 0.16]}><boxGeometry args={[0.018, 0.018, 0.16]} /><meshStandardMaterial {...matDarkMetal} /></mesh>
        <mesh position={[0, -0.032, 0.16]} rotation={[0.25, 0, 0]}><boxGeometry args={[0.016, 0.016, 0.16]} /><meshStandardMaterial {...matDarkMetal} /></mesh>
        <mesh position={[0, -0.01, 0.24]}><boxGeometry args={[0.03, 0.088, 0.02]} /><meshStandardMaterial color="#090d16" roughness={0.9} /></mesh>
        {/* Suppressor + Barrel Collar */}
        <mesh position={[0, 0.012, -0.34]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.021, 0.021, 0.19, 14]} />
          <meshStandardMaterial {...matDarkMetal} />
        </mesh>
        {/* Grip & Extended Stick Mag */}
        <mesh position={[0, -0.07, 0.02]} rotation={[-0.22, 0, 0]}>
          <boxGeometry args={[0.032, 0.088, 0.04]} />
          <meshStandardMaterial color="#111827" roughness={0.8} bumpMap={gripMaps?.bumpMap} bumpScale={0.01} />
        </mesh>
        <mesh position={[0, -0.108, -0.12]} rotation={[0.16, 0, 0]}>
          <boxGeometry args={[0.028, 0.155, 0.044]} />
          <meshStandardMaterial {...matAccent} />
        </mesh>
        {/* Angled Foregrip */}
        <mesh position={[0, -0.05, -0.2]} rotation={[0.35, 0, 0]}>
          <boxGeometry args={[0.028, 0.055, 0.036]} />
          <meshStandardMaterial {...matDarkMetal} />
        </mesh>
        {/* Top Rail & Reflex Holo Sight */}
        <PicatinnyRail y={0.046} zStart={0.06} zEnd={-0.21} slots={6} />
        <mesh position={[0, 0.068, -0.05]}><boxGeometry args={[0.034, 0.034, 0.052]} /><meshStandardMaterial {...matDarkMetal} /></mesh>
        <mesh position={[0, 0.068, -0.05]}><sphereGeometry args={[0.0045, 8, 8]} /><meshBasicMaterial color={sightColor} /></mesh>
        {/* Side Laser Module */}
        <mesh position={[0.032, 0.012, -0.18]}><boxGeometry args={[0.018, 0.02, 0.055]} /><meshStandardMaterial {...matDarkMetal} /></mesh>
        <mesh position={[0.032, 0.012, -0.209]}><sphereGeometry args={[0.004, 8, 8]} /><meshBasicMaterial color={app.emissive ?? '#22c55e'} /></mesh>
      </group>
    );
  }

  // Default: Tactical Assault Rifle (M4 / SCAR modular style)
  return (
    <group>
      <MuzzleFlash active={muzzleFlash} weaponId="ar" />
      {/* Forged Lower & Upper Receiver */}
      <mesh position={[0, 0.002, -0.02]} castShadow>
        <boxGeometry args={[0.058, 0.072, 0.28]} />
        <meshStandardMaterial {...matPrimary} />
      </mesh>
      {/* M-LOK Vented Handguard */}
      <mesh position={[0, 0.012, -0.25]} castShadow>
        <boxGeometry args={[0.052, 0.058, 0.24]} />
        <meshStandardMaterial {...matPrimary} />
      </mesh>
      {/* Glowing Barrel Cooling Accent Strip (shows skins cleanly!) */}
      <mesh position={[0, 0.012, -0.25]}>
        <boxGeometry args={[0.055, 0.012, 0.19]} />
        <meshStandardMaterial {...matAccent} emissive={app.emissive ?? '#000000'} emissiveIntensity={app.emissive ? 0.9 : 0} />
      </mesh>
      {/* Collapsible Crane Stock + Buffer Tube */}
      <mesh position={[0, 0.01, 0.17]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.016, 0.016, 0.14, 10]} />
        <meshStandardMaterial {...matDarkMetal} />
      </mesh>
      <mesh position={[0, -0.01, 0.22]} castShadow>
        <boxGeometry args={[0.044, 0.078, 0.16]} />
        <meshStandardMaterial {...matPrimary} />
      </mesh>
      <mesh position={[0, -0.015, 0.305]}>
        <boxGeometry args={[0.046, 0.095, 0.018]} />
        <meshStandardMaterial color="#090d16" roughness={0.9} />
      </mesh>
      {/* Pistol Grip */}
      <mesh position={[0, -0.072, 0.055]} rotation={[-0.28, 0, 0]}>
        <boxGeometry args={[0.032, 0.095, 0.042]} />
        <meshStandardMaterial color="#111827" roughness={0.8} bumpMap={gripMaps?.bumpMap} bumpScale={0.01} />
      </mesh>
      {/* Vertical Tactical Foregrip */}
      <mesh position={[0, -0.055, -0.26]} rotation={[0.08, 0, 0]}>
        <cylinderGeometry args={[0.015, 0.017, 0.088, 10]} />
        <meshStandardMaterial {...matDarkMetal} />
      </mesh>
      {/* Fluted Barrel + Compensator */}
      <mesh position={[0, 0.016, -0.46]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.014, 0.016, 0.22, 12]} />
        <meshStandardMaterial {...matAccent} />
      </mesh>
      <mesh position={[0, 0.016, -0.58]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.019, 0.016, 0.052, 8]} />
        <meshStandardMaterial {...matDarkMetal} />
      </mesh>
      {/* Curved 30-rd Mag */}
      <mesh position={[0, -0.088, -0.085]} rotation={[0.16, 0, 0]}>
        <boxGeometry args={[0.032, 0.105, 0.062]} />
        <meshStandardMaterial {...matAccent} />
      </mesh>
      <mesh position={[0, -0.148, -0.07]} rotation={[0.32, 0, 0]}>
        <boxGeometry args={[0.032, 0.055, 0.06]} />
        <meshStandardMaterial {...matDarkMetal} />
      </mesh>
      {/* Full Top Rail + EOTech Holographic Optic */}
      <PicatinnyRail y={0.045} zStart={0.09} zEnd={-0.35} slots={10} />
      <mesh position={[0, 0.068, -0.06]}>
        <boxGeometry args={[0.038, 0.036, 0.068]} />
        <meshStandardMaterial {...matDarkMetal} />
      </mesh>
      <mesh position={[0, 0.068, -0.06]}>
        <boxGeometry args={[0.03, 0.026, 0.054]} />
        <meshPhysicalMaterial color="#38bdf8" transparent opacity={0.22} metalness={0.1} roughness={0.05} clearcoat={1} />
      </mesh>
      <mesh position={[0, 0.068, -0.06]}>
        <sphereGeometry args={[0.0045, 8, 8]} />
        <meshBasicMaterial color={sightColor} />
      </mesh>
      {/* Side PEQ Tac-Laser Box */}
      <mesh position={[-0.032, 0.018, -0.28]}>
        <boxGeometry args={[0.018, 0.022, 0.065]} />
        <meshStandardMaterial {...matDarkMetal} />
      </mesh>
      <mesh position={[-0.032, 0.018, -0.314]}>
        <sphereGeometry args={[0.004, 8, 8]} />
        <meshBasicMaterial color="#ef4444" />
      </mesh>
    </group>
  );
}
