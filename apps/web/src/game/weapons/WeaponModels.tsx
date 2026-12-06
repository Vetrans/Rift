import { SKINS, WEAR_ROUGHNESS, type ActiveSlot, type WeaponId, type WearTier } from '@deadshot-oss/shared';
import * as THREE from 'three';
import { getPbrMaps, getWeaponSkinTexture } from '../materials/pbrTextures.js';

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

/** Open hollow circular reflex/holo optic matching deadshot.io ADS sight clarity */
function OpenReflexSight({
  y,
  z,
  frameColor,
  sightColor
}: {
  y: number;
  z: number;
  frameColor: string;
  sightColor: string;
}) {
  return (
    <group position={[0, y, z]}>
      {/* Low profile riser base */}
      <mesh position={[0, -0.013, 0]}>
        <boxGeometry args={[0.032, 0.01, 0.042]} />
        <meshStandardMaterial color="#0f172a" metalness={0.85} roughness={0.28} />
      </mesh>
      {/* Crisp hollow circular optic ring — zero opaque glass fill */}
      <mesh position={[0, 0.013, 0]}>
        <torusGeometry args={[0.021, 0.0028, 10, 24]} />
        <meshStandardMaterial color={frameColor} metalness={0.78} roughness={0.26} />
      </mesh>
      {/* Crisp center red-dot reticle */}
      <mesh position={[0, 0.013, 0]}>
        <sphereGeometry args={[0.002, 8, 8]} />
        <meshBasicMaterial color={sightColor} />
      </mesh>
    </group>
  );
}

export function MuzzleFlash({ active, weaponId }: { active: boolean; weaponId: WeaponId }) {
  if (!active) return null;
  const zPos = weaponId === 'sniper' ? -0.82 : weaponId === 'ar' ? -0.6 : weaponId === 'shotgun' ? -0.58 : -0.44;
  return (
    <group position={[0, 0.016, zPos]}>
      <pointLight color="#fbbf24" intensity={4.8} distance={6} decay={2} />
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.042, 0.16, 6]} />
        <meshBasicMaterial color="#fef08a" transparent opacity={0.92} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, Math.PI / 4]} scale={[1.3, 0.7, 1.3]}>
        <coneGeometry args={[0.052, 0.1, 4]} />
        <meshBasicMaterial color="#f97316" transparent opacity={0.78} />
      </mesh>
    </group>
  );
}

function ArmSegment({
  from,
  to,
  radiusA,
  radiusB,
  color,
  bumpMap
}: {
  from: [number, number, number];
  to: [number, number, number];
  radiusA: number;
  radiusB: number;
  color: string;
  bumpMap?: THREE.CanvasTexture;
}) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const dir = b.clone().sub(a);
  const len = dir.length();
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return (
    <mesh position={[mid.x, mid.y, mid.z]} quaternion={q} castShadow>
      <cylinderGeometry args={[radiusB, radiusA, len, 14]} />
      <meshStandardMaterial color={color} roughness={0.84} bumpMap={bumpMap} bumpScale={0.012} />
    </mesh>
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
  const sleeveMaps = getPbrMaps('hexArmor', '#484b34', 2, 2);
  const armSign = leftHanded ? -1 : 1;

  if (activeSlot === 1) {
    return (
      <group>
        <ArmSegment
          from={[0.09 * armSign, -0.24, 0.2]}
          to={[0.01 * armSign, -0.03, -0.06]}
          radiusA={0.056}
          radiusB={0.04}
          color="#484b34"
          bumpMap={sleeveMaps?.bumpMap}
        />
        <mesh position={[0.005 * armSign, -0.022, -0.07]} castShadow>
          <boxGeometry args={[0.052, 0.062, 0.072]} />
          <meshStandardMaterial color="#0f172a" roughness={0.55} metalness={0.25} bumpMap={gripMaps?.bumpMap} bumpScale={0.01} />
        </mesh>
      </group>
    );
  }

  const leftHandPos: [number, number, number] = [-0.018 * armSign, -0.025, -0.24];
  const rightHandPos: [number, number, number] = [0.006 * armSign, -0.062, 0.048];

  return (
    <group>
      {/* Left Olive Tactical Sleeve connected flush into armored hand gripping handguard */}
      <ArmSegment
        from={[-0.22 * armSign, -0.25, 0.06]}
        to={leftHandPos}
        radiusA={0.058}
        radiusB={0.042}
        color="#4a4d34"
        bumpMap={sleeveMaps?.bumpMap}
      />
      <mesh position={leftHandPos} castShadow>
        <boxGeometry args={[0.064, 0.066, 0.088]} />
        <meshStandardMaterial color="#0f172a" roughness={0.55} metalness={0.35} bumpMap={gripMaps?.bumpMap} bumpScale={0.012} />
      </mesh>
      {/* Thumb wrapping upper side rail */}
      <mesh position={[-0.038 * armSign, 0.014, -0.24]}>
        <boxGeometry args={[0.022, 0.024, 0.052]} />
        <meshStandardMaterial color="#111827" roughness={0.6} />
      </mesh>

      {/* Right Trigger Sleeve connected flush into pistol grip glove */}
      <ArmSegment
        from={[0.16 * armSign, -0.26, 0.25]}
        to={rightHandPos}
        radiusA={0.054}
        radiusB={0.039}
        color="#4a4d34"
        bumpMap={sleeveMaps?.bumpMap}
      />
      <mesh position={rightHandPos} castShadow>
        <boxGeometry args={[0.056, 0.076, 0.064]} />
        <meshStandardMaterial color="#0f172a" roughness={0.55} metalness={0.35} />
      </mesh>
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
  const skinTex = getWeaponSkinTexture(skinId, app.primaryColor, app.accentColor);

  if (activeSlot === 1) {
    return (
      <group>
        <mesh position={[0, -0.02, -0.07]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.016, 0.019, 0.125, 10]} />
          <meshStandardMaterial color="#111827" roughness={0.6} bumpMap={gripMaps?.bumpMap} bumpScale={0.015} />
        </mesh>
        <mesh position={[0, -0.022, 0.005]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.018, 0.005, 8, 16]} />
          <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.25} />
        </mesh>
        <mesh position={[0, -0.01, -0.135]}>
          <boxGeometry args={[0.018, 0.055, 0.014]} />
          <meshStandardMaterial color="#334155" metalness={0.85} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0.008, -0.225]} rotation={[0.04, 0, 0]} castShadow>
          <boxGeometry args={[0.007, 0.036, 0.17]} />
          <meshPhysicalMaterial color="#e2e8f0" metalness={0.94} roughness={0.14} clearcoat={0.6} />
        </mesh>
        <mesh position={[0, -0.008, -0.225]} rotation={[0.04, 0, 0]}>
          <boxGeometry args={[0.004, 0.009, 0.165]} />
          <meshStandardMaterial color={app.emissive ?? '#38bdf8'} emissive={app.emissive ?? '#0284c7'} emissiveIntensity={0.65} metalness={0.8} roughness={0.2} />
        </mesh>
      </group>
    );
  }

  if (activeSlot === 2) {
    return (
      <group>
        <mesh position={[0, -0.02, -0.1]} castShadow>
          <sphereGeometry args={[0.056, 18, 16]} />
          <meshStandardMaterial color="#3f6212" roughness={0.55} metalness={0.35} bumpMap={gripMaps?.bumpMap} bumpScale={0.012} />
        </mesh>
        <mesh position={[0, -0.02, -0.1]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.056, 0.005, 8, 20]} />
          <meshStandardMaterial color="#eab308" metalness={0.6} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.045, -0.1]}>
          <cylinderGeometry args={[0.017, 0.021, 0.032, 12]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.24} />
        </mesh>
        <mesh position={[0.026, 0.01, -0.1]} rotation={[0, 0, -0.26]}>
          <boxGeometry args={[0.008, 0.082, 0.022]} />
          <meshStandardMaterial color="#475569" metalness={0.8} roughness={0.3} />
        </mesh>
        <mesh position={[-0.024, 0.052, -0.1]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.014, 0.0028, 6, 16]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.18} />
        </mesh>
      </group>
    );
  }

  const matPrimary = {
    color: app.primaryColor,
    map: skinTex,
    roughness: app.roughness,
    metalness: app.metalness,
    emissive: app.emissive ?? '#000000',
    emissiveIntensity: app.emissive ? 0.45 : 0,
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
        <mesh position={[0, -0.01, -0.08]} castShadow>
          <boxGeometry args={[0.058, 0.076, 0.46]} />
          <meshStandardMaterial {...matPrimary} />
        </mesh>
        <mesh position={[0, 0.036, -0.06]} castShadow>
          <boxGeometry args={[0.046, 0.028, 0.28]} />
          <meshStandardMaterial {...matDarkMetal} />
        </mesh>
        <mesh position={[0.036, 0.026, 0.01]} rotation={[0, 0, Math.PI / 2.6]}>
          <cylinderGeometry args={[0.006, 0.006, 0.042, 8]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh position={[0.055, 0.015, 0.01]}>
          <sphereGeometry args={[0.011, 10, 10]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
        </mesh>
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
        <mesh position={[0, -0.072, 0.07]} rotation={[-0.28, 0, 0]}>
          <boxGeometry args={[0.034, 0.095, 0.044]} />
          <meshStandardMaterial color="#111827" roughness={0.8} bumpMap={gripMaps?.bumpMap} bumpScale={0.01} />
        </mesh>
        <mesh position={[0, 0.02, -0.52]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.015, 0.02, 0.54, 14]} />
          <meshStandardMaterial {...matAccent} />
        </mesh>
        <mesh position={[0, 0.02, -0.8]}>
          <boxGeometry args={[0.042, 0.036, 0.068]} />
          <meshStandardMaterial {...matDarkMetal} />
        </mesh>
        <mesh position={[-0.026, -0.025, -0.36]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.007, 0.007, 0.18, 8]} />
          <meshStandardMaterial {...matDarkMetal} />
        </mesh>
        <mesh position={[0.026, -0.025, -0.36]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.007, 0.007, 0.18, 8]} />
          <meshStandardMaterial {...matDarkMetal} />
        </mesh>
        <PicatinnyRail y={0.052} zStart={0.08} zEnd={-0.22} slots={7} />
        <mesh position={[0, 0.068, -0.02]}><boxGeometry args={[0.032, 0.03, 0.022]} /><meshStandardMaterial {...matDarkMetal} /></mesh>
        <mesh position={[0, 0.068, -0.14]}><boxGeometry args={[0.032, 0.03, 0.022]} /><meshStandardMaterial {...matDarkMetal} /></mesh>
        <mesh position={[0, 0.094, -0.08]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.022, 0.022, 0.24, 16]} />
          <meshStandardMaterial {...matDarkMetal} />
        </mesh>
        <mesh position={[0, 0.094, -0.22]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.031, 0.023, 0.08, 16]} />
          <meshStandardMaterial {...matDarkMetal} />
        </mesh>
        <mesh position={[0, 0.094, -0.261]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.026, 0.026, 0.004, 16]} />
          <meshPhysicalMaterial color="#10b981" emissive="#059669" emissiveIntensity={0.45} metalness={0.3} roughness={0.08} clearcoat={1} />
        </mesh>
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
        <mesh position={[0, -0.004, -0.04]} castShadow>
          <boxGeometry args={[0.068, 0.078, 0.34]} />
          <meshStandardMaterial {...matPrimary} />
        </mesh>
        <mesh position={[0, -0.028, 0.21]} rotation={[0.16, 0, 0]} castShadow>
          <boxGeometry args={[0.046, 0.072, 0.22]} />
          <meshStandardMaterial color="#111827" roughness={0.78} bumpMap={gripMaps?.bumpMap} bumpScale={0.01} />
        </mesh>
        <mesh position={[0, -0.045, 0.32]}>
          <boxGeometry args={[0.048, 0.1, 0.024]} />
          <meshStandardMaterial color="#090d16" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.024, -0.37]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.02, 0.021, 0.4, 14]} />
          <meshStandardMaterial {...matAccent} />
        </mesh>
        <mesh position={[0, -0.014, -0.35]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.016, 0.016, 0.35, 12]} />
          <meshStandardMaterial {...matDarkMetal} />
        </mesh>
        <mesh position={[0, -0.018, -0.3]} castShadow>
          <boxGeometry args={[0.056, 0.046, 0.17]} />
          <meshStandardMaterial color="#1e293b" roughness={0.68} bumpMap={gripMaps?.bumpMap} bumpScale={0.018} />
        </mesh>
        {[-0.08, -0.045, -0.01, 0.025].map((zOff, idx) => (
          <group key={idx} position={[-0.039, 0.002, zOff]}>
            <mesh><cylinderGeometry args={[0.0085, 0.0085, 0.042, 8]} /><meshStandardMaterial color="#dc2626" roughness={0.45} /></mesh>
            <mesh position={[0, -0.022, 0]}><cylinderGeometry args={[0.0088, 0.0088, 0.012, 8]} /><meshStandardMaterial color="#f59e0b" metalness={0.88} roughness={0.2} /></mesh>
          </group>
        ))}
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
        <mesh position={[0, 0.006, -0.08]} castShadow>
          <boxGeometry args={[0.054, 0.072, 0.34]} />
          <meshStandardMaterial {...matPrimary} />
        </mesh>
        <mesh position={[0, 0.02, 0.16]}><boxGeometry args={[0.018, 0.018, 0.16]} /><meshStandardMaterial {...matDarkMetal} /></mesh>
        <mesh position={[0, -0.032, 0.16]} rotation={[0.25, 0, 0]}><boxGeometry args={[0.016, 0.016, 0.16]} /><meshStandardMaterial {...matDarkMetal} /></mesh>
        <mesh position={[0, -0.01, 0.24]}><boxGeometry args={[0.03, 0.088, 0.02]} /><meshStandardMaterial color="#090d16" roughness={0.9} /></mesh>
        <mesh position={[0, 0.012, -0.34]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.021, 0.021, 0.19, 14]} />
          <meshStandardMaterial {...matDarkMetal} />
        </mesh>
        <mesh position={[0, -0.07, 0.02]} rotation={[-0.22, 0, 0]}>
          <boxGeometry args={[0.032, 0.088, 0.04]} />
          <meshStandardMaterial color="#111827" roughness={0.8} bumpMap={gripMaps?.bumpMap} bumpScale={0.01} />
        </mesh>
        <mesh position={[0, -0.108, -0.12]} rotation={[0.16, 0, 0]}>
          <boxGeometry args={[0.028, 0.155, 0.044]} />
          <meshStandardMaterial {...matAccent} />
        </mesh>
        <mesh position={[0, -0.05, -0.2]} rotation={[0.35, 0, 0]}>
          <boxGeometry args={[0.028, 0.055, 0.036]} />
          <meshStandardMaterial {...matDarkMetal} />
        </mesh>
        <PicatinnyRail y={0.046} zStart={0.06} zEnd={-0.21} slots={6} />
        <OpenReflexSight y={0.067} z={-0.06} frameColor={app.accentColor} sightColor={sightColor} />
        <mesh position={[0.032, 0.012, -0.18]}><boxGeometry args={[0.018, 0.02, 0.055]} /><meshStandardMaterial {...matDarkMetal} /></mesh>
        <mesh position={[0.032, 0.012, -0.209]}><sphereGeometry args={[0.004, 8, 8]} /><meshBasicMaterial color={app.emissive ?? '#22c55e'} /></mesh>
      </group>
    );
  }

  // Default: Assault Rifle w/ Open Reflex Sight + Skin Texture
  return (
    <group>
      <MuzzleFlash active={muzzleFlash} weaponId="ar" />
      <mesh position={[0, 0.002, -0.02]} castShadow>
        <boxGeometry args={[0.058, 0.072, 0.28]} />
        <meshStandardMaterial {...matPrimary} />
      </mesh>
      <mesh position={[0, 0.012, -0.25]} castShadow>
        <boxGeometry args={[0.052, 0.058, 0.24]} />
        <meshStandardMaterial {...matPrimary} />
      </mesh>
      <mesh position={[0, 0.012, -0.25]}>
        <boxGeometry args={[0.055, 0.012, 0.19]} />
        <meshStandardMaterial {...matAccent} emissive={app.emissive ?? '#000000'} emissiveIntensity={app.emissive ? 0.9 : 0} />
      </mesh>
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
      <mesh position={[0, -0.072, 0.055]} rotation={[-0.28, 0, 0]}>
        <boxGeometry args={[0.032, 0.095, 0.042]} />
        <meshStandardMaterial color="#111827" roughness={0.8} bumpMap={gripMaps?.bumpMap} bumpScale={0.01} />
      </mesh>
      <mesh position={[0, -0.055, -0.26]} rotation={[0.08, 0, 0]}>
        <cylinderGeometry args={[0.015, 0.017, 0.088, 10]} />
        <meshStandardMaterial {...matDarkMetal} />
      </mesh>
      <mesh position={[0, 0.016, -0.46]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.014, 0.016, 0.22, 12]} />
        <meshStandardMaterial {...matAccent} />
      </mesh>
      <mesh position={[0, 0.016, -0.58]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.019, 0.016, 0.052, 8]} />
        <meshStandardMaterial {...matDarkMetal} />
      </mesh>
      <mesh position={[0, -0.088, -0.085]} rotation={[0.16, 0, 0]}>
        <boxGeometry args={[0.032, 0.105, 0.062]} />
        <meshStandardMaterial {...matAccent} />
      </mesh>
      <mesh position={[0, -0.148, -0.07]} rotation={[0.32, 0, 0]}>
        <boxGeometry args={[0.032, 0.055, 0.06]} />
        <meshStandardMaterial {...matDarkMetal} />
      </mesh>
      <PicatinnyRail y={0.045} zStart={0.09} zEnd={-0.35} slots={10} />
      <OpenReflexSight y={0.066} z={-0.06} frameColor={app.accentColor} sightColor={sightColor} />
      {/* Front Iron Sight Post framing barrel */}
      <mesh position={[0, 0.048, -0.35]}>
        <boxGeometry args={[0.008, 0.018, 0.014]} />
        <meshStandardMaterial {...matDarkMetal} />
      </mesh>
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
