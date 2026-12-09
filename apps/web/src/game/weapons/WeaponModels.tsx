import { SKINS, WEAR_ROUGHNESS, type ActiveSlot, type WeaponId, type WearTier } from '@rift/shared';
import { useMemo } from 'react';
import * as THREE from 'three';
import { getPbrMaps } from '../materials/pbrTextures.js';
import { GlbWeaponMesh, WithBlenderFallback, resolveMeleeAsset, resolveWeaponAsset, useAssetManifest } from '../assets/blenderAssets.js';
import { PACK_WEAPONS, PackWeaponModel } from '../assets/packAssets.js';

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

/** Build a centered chamfered ExtrudeGeometry silhouette from 2D profile points in (z, y) plane */
function makeExtrudedProfile(points: Array<[number, number]>, width: number, bevel = 0.004): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2
  });
  // Rotate so X is thickness (centered), Y is vertical, -Z is barrel direction
  geo.translate(0, 0, -width / 2);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

const geoCache = new Map<string, THREE.BufferGeometry>();
function cachedProfile(key: string, points: Array<[number, number]>, width: number, bevel = 0.004) {
  const hit = geoCache.get(key);
  if (hit) return hit;
  const g = makeExtrudedProfile(points, width, bevel);
  geoCache.set(key, g);
  return g;
}

function PicatinnyRail({ y, zStart, zEnd, slots = 8 }: { y: number; zStart: number; zEnd: number; slots?: number }) {
  const span = Math.abs(zEnd - zStart);
  const midZ = (zStart + zEnd) / 2;
  return (
    <group>
      <mesh position={[0, y, midZ]} castShadow>
        <boxGeometry args={[0.022, 0.008, span]} />
        <meshStandardMaterial color="#11161d" metalness={0.88} roughness={0.28} />
      </mesh>
      {Array.from({ length: slots }, (_, i) => {
        const z = zStart + ((zEnd - zStart) * (i + 0.5)) / slots;
        return (
          <mesh key={i} position={[0, y + 0.006, z]}>
            <boxGeometry args={[0.026, 0.0045, (span / slots) * 0.55]} />
            <meshStandardMaterial color="#1f2937" metalness={0.92} roughness={0.24} />
          </mesh>
        );
      })}
    </group>
  );
}

/** Open hollow circular reflex sight matching clean FPS sight picture */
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
      <mesh position={[0, -0.013, 0]}>
        <boxGeometry args={[0.03, 0.01, 0.04]} />
        <meshStandardMaterial color="#11161d" metalness={0.88} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0.013, 0]}>
        <torusGeometry args={[0.021, 0.0028, 12, 28]} />
        <meshStandardMaterial color={frameColor} metalness={0.82} roughness={0.24} />
      </mesh>
      <mesh position={[0, 0.013, 0]}>
        <sphereGeometry args={[0.002, 8, 8]} />
        <meshBasicMaterial color={sightColor} />
      </mesh>
    </group>
  );
}

export function MuzzleFlash({ active, weaponId }: { active: boolean; weaponId: WeaponId }) {
  if (!active) return null;
  const zPos = weaponId === 'sniper' ? -0.84 : weaponId === 'ar' ? -0.62 : weaponId === 'shotgun' ? -0.6 : -0.45;
  return (
    <group position={[0, 0.016, zPos]}>
      <pointLight color="#fbbf24" intensity={5.2} distance={6.5} decay={2} />
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.044, 0.17, 6]} />
        <meshBasicMaterial color="#fef08a" transparent opacity={0.94} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, Math.PI / 4]} scale={[1.35, 0.7, 1.35]}>
        <coneGeometry args={[0.056, 0.11, 4]} />
        <meshBasicMaterial color="#f97316" transparent opacity={0.8} />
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
  normalMap
}: {
  from: [number, number, number];
  to: [number, number, number];
  radiusA: number;
  radiusB: number;
  color: string;
  normalMap?: THREE.CanvasTexture;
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
      <meshStandardMaterial color={color} roughness={0.82} normalMap={normalMap} />
    </mesh>
  );
}

/** Sculpted tactical hand with optional bare-skin fingers for SMG operative */
function TacticalGlovedHand({
  position,
  armSign,
  kind,
  fingerless = false
}: {
  position: [number, number, number];
  armSign: number;
  kind: 'grip' | 'support';
  fingerless?: boolean;
}) {
  const fingerColor = fingerless ? '#cfa082' : '#11151b';
  const fingerRoughness = fingerless ? 0.54 : 0.62;
  return (
    <group position={position}>
      {/* Palm / Metacarpal Shell */}
      <mesh castShadow>
        <boxGeometry args={[0.052, 0.052, 0.072]} />
        <meshStandardMaterial color="#181d25" roughness={0.58} metalness={0.28} />
      </mesh>
      {/* Armor Knuckle Guard Plate */}
      <mesh position={[0, 0.028, -0.008]}>
        <boxGeometry args={[0.054, 0.012, 0.026]} />
        <meshStandardMaterial color="#38414e" roughness={0.38} metalness={0.65} />
      </mesh>
      {/* Articulated Fingers curving neatly around receiver / foregrip */}
      {kind === 'support' ? (
        <>
          {[-0.022, -0.007, 0.008, 0.022].map((zOff, i) => (
            <mesh key={i} position={[0.022 * armSign, 0.006, zOff]} rotation={[0, 0, -0.45 * armSign]}>
              <capsuleGeometry args={[0.0085, 0.032, 4, 8]} />
              <meshStandardMaterial color={fingerColor} roughness={fingerRoughness} />
            </mesh>
          ))}
          <mesh position={[-0.024 * armSign, 0.03, -0.008]} rotation={[0.4, 0, 0.55 * armSign]}>
            <capsuleGeometry args={[0.0095, 0.028, 4, 8]} />
            <meshStandardMaterial color={fingerColor} roughness={fingerRoughness} />
          </mesh>
        </>
      ) : (
        <>
          <mesh position={[0, -0.02, -0.03]} rotation={[0.6, 0, 0]}>
            <capsuleGeometry args={[0.009, 0.03, 4, 8]} />
            <meshStandardMaterial color={fingerColor} roughness={fingerRoughness} />
          </mesh>
          <mesh position={[-0.022 * armSign, 0.018, -0.022]} rotation={[0.5, 0, 0]}>
            <capsuleGeometry args={[0.009, 0.028, 4, 8]} />
            <meshStandardMaterial color={fingerColor} roughness={fingerRoughness} />
          </mesh>
        </>
      )}
    </group>
  );
}

export function FirstPersonArms({
  activeSlot,
  weaponId = 'ar',
  leftHanded = false,
  reloadProgress = 0
}: {
  activeSlot: ActiveSlot;
  weaponId?: WeaponId;
  leftHanded?: boolean;
  reloadProgress?: number;
}) {
  const sleeveColor =
    weaponId === 'sniper'
      ? '#14161c'
      : weaponId === 'smg'
        ? '#26303d'
        : weaponId === 'shotgun'
          ? '#1e222a'
          : '#2d3730';
  const armSign = leftHanded ? -1 : 1;
  const isTux = weaponId === 'sniper';
  const isBareForearm = false;

  // Dynamic support-hand animation during magazine swap reload
  const reloadDip = reloadProgress > 0 ? Math.sin(Math.min(1, reloadProgress) * Math.PI) : 0;

  if (activeSlot === 1 || activeSlot === 2) {
    const handTarget: [number, number, number] =
      activeSlot === 2 ? [0.005 * armSign, -0.025, -0.105] : [0.005 * armSign, -0.022, -0.07];
    return (
      <group>
        <ArmSegment
          from={[0.09 * armSign, -0.24, 0.2]}
          to={[0.01 * armSign, -0.03, activeSlot === 2 ? -0.09 : -0.06]}
          radiusA={0.052}
          radiusB={0.036}
          color={sleeveColor}
        />
        {isTux && (
          <ArmSegment
            from={[0.026 * armSign, -0.065, -0.01]}
            to={[0.012 * armSign, -0.035, -0.045]}
            radiusA={0.039}
            radiusB={0.038}
            color="#f8fafc"
          />
        )}
        <TacticalGlovedHand position={handTarget} armSign={armSign} kind="grip" fingerless={isBareForearm} />
      </group>
    );
  }

  const leftHandPos: [number, number, number] = [
    -0.016 * armSign,
    -0.052 - reloadDip * 0.14,
    -0.25 + reloadDip * 0.12
  ];
  const rightHandPos: [number, number, number] = [0.005 * armSign, -0.062, 0.052];

  return (
    <group>
      <ArmSegment
        from={[-0.22 * armSign, -0.26, 0.05]}
        to={leftHandPos}
        radiusA={0.054}
        radiusB={0.037}
        color={sleeveColor}
      />
      {isTux && (
        <ArmSegment
          from={[-0.048 * armSign, -0.075 - reloadDip * 0.11, -0.185 + reloadDip * 0.1]}
          to={[-0.018 * armSign, -0.042 - reloadDip * 0.13, -0.22 + reloadDip * 0.115]}
          radiusA={0.041}
          radiusB={0.039}
          color="#f8fafc"
        />
      )}
      <TacticalGlovedHand position={leftHandPos} armSign={armSign} kind="support" fingerless={isBareForearm} />

      <ArmSegment
        from={[0.16 * armSign, -0.26, 0.25]}
        to={rightHandPos}
        radiusA={0.052}
        radiusB={0.036}
        color={sleeveColor}
      />
      {isTux && (
        <ArmSegment
          from={[0.032 * armSign, -0.095, 0.088]}
          to={[0.01 * armSign, -0.068, 0.058]}
          radiusA={0.039}
          radiusB={0.038}
          color="#f8fafc"
        />
      )}
      <TacticalGlovedHand position={rightHandPos} armSign={armSign} kind="grip" fingerless={isBareForearm} />
    </group>
  );
}

interface WeaponMeshProps {
  weaponId: WeaponId;
  activeSlot: ActiveSlot;
  skinId?: string;
  meleeId?: string;
  wear?: WearTier;
  sightColor?: string;
  muzzleFlash?: boolean;
  reloadProgress?: number;
  lastShotAt?: number;
}

export function WeaponMesh({
  weaponId,
  activeSlot,
  skinId = 'default_matte',
  meleeId = 'knife',
  wear = 'flawless',
  sightColor = '#ff3333',
  muzzleFlash = false,
  reloadProgress = 0,
  lastShotAt = 0
}: WeaponMeshProps) {
  const safeSkinId = skinId || 'default_matte';
  const manifest = useAssetManifest();
  const gripMaps = getPbrMaps('carbon', '#161a21', 2, 2);
  const appearance = buildWeaponAppearance(safeSkinId, wear);
  const receiverTint = safeSkinId.startsWith('default_') ? '#252b34' : appearance.primaryColor;

  // Magazine & bolt animations during reload (0..1)
  const magDrop =
    reloadProgress <= 0
      ? 0
      : reloadProgress < 0.38
        ? (reloadProgress / 0.38) * 0.16
        : reloadProgress < 0.72
          ? (1 - (reloadProgress - 0.38) / 0.34) * 0.16
          : 0;
  const boltKick =
    reloadProgress > 0.76 && reloadProgress < 0.96
      ? Math.sin(((reloadProgress - 0.76) / 0.2) * Math.PI) * 0.048
      : 0;

  const arReceiverGeo = useMemo(
    () =>
      cachedProfile(
        'ar_rec',
        [
          [-0.14, 0.038],
          [0.14, 0.038],
          [0.15, -0.025],
          [0.06, -0.038],
          [-0.12, -0.038]
        ],
        0.046,
        0.005
      ),
    []
  );
  const arHandguardGeo = useMemo(
    () =>
      cachedProfile(
        'ar_hg',
        [
          [0.13, 0.036],
          [0.39, 0.032],
          [0.41, 0.0],
          [0.39, -0.024],
          [0.13, -0.028]
        ],
        0.044,
        0.005
      ),
    []
  );
  const arStockGeo = useMemo(
    () =>
      cachedProfile(
        'ar_stock',
        [
          [-0.31, 0.026],
          [-0.14, 0.026],
          [-0.16, -0.035],
          [-0.31, -0.082]
        ],
        0.036,
        0.004
      ),
    []
  );
  const curvedMagGeo = useMemo(
    () =>
      cachedProfile(
        'curved_mag',
        [
          [0.055, -0.025],
          [0.115, -0.025],
          [0.13, -0.115],
          [0.155, -0.165],
          [0.095, -0.175],
          [0.068, -0.11]
        ],
        0.026,
        0.003
      ),
    []
  );
  const pistolGripGeo = useMemo(
    () =>
      cachedProfile(
        'pistol_grip',
        [
          [-0.08, -0.028],
          [-0.035, -0.028],
          [-0.055, -0.122],
          [-0.098, -0.114]
        ],
        0.028,
        0.004
      ),
    []
  );
  const knifeBladeGeo = useMemo(
    () =>
      cachedProfile(
        'knife_blade',
        [
          [0.13, 0.024],
          [0.27, 0.022],
          [0.32, 0.0],
          [0.28, -0.015],
          [0.13, -0.014]
        ],
        0.005,
        0.0015
      ),
    []
  );

  if (activeSlot === 1) {
    const meleeGlb = resolveMeleeAsset(manifest, meleeId);
    const proceduralKnife = (
      <group>
        {/* Sculpted Tactical Handle */}
        <mesh position={[0, -0.014, -0.07]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.016, 0.019, 0.13, 12]} />
          <meshStandardMaterial color="#141820" roughness={0.68} normalMap={gripMaps?.normalMap} />
        </mesh>
        <mesh position={[0, -0.016, 0.008]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.018, 0.005, 8, 18]} />
          <meshStandardMaterial color="#64748b" metalness={0.9} roughness={0.22} />
        </mesh>
        <mesh position={[0, -0.005, -0.135]}>
          <boxGeometry args={[0.018, 0.055, 0.014]} />
          <meshStandardMaterial color="#334155" metalness={0.88} roughness={0.24} />
        </mesh>
        {/* Chamfered Full-Tang Tanto Blade */}
        <mesh geometry={knifeBladeGeo} castShadow>
          <meshPhysicalMaterial color="#e2e8f0" metalness={0.95} roughness={0.14} clearcoat={0.7} />
        </mesh>
      </group>
    );
    return meleeGlb ? (
      <WithBlenderFallback fallback={proceduralKnife}>
        <GlbWeaponMesh url={meleeGlb} />
      </WithBlenderFallback>
    ) : (
      proceduralKnife
    );
  }

  if (activeSlot === 3) {
    const proceduralPistol = (
      <group>
        <MuzzleFlash active={muzzleFlash} weaponId="smg" />
        <mesh position={[0, 0.012, -0.09]} castShadow>
          <boxGeometry args={[0.028, 0.036, 0.19]} />
          <meshStandardMaterial color="#1f2937" metalness={0.85} roughness={0.28} />
        </mesh>
        <mesh position={[0, -0.04, -0.02]} rotation={[-0.25, 0, 0]} castShadow>
          <boxGeometry args={[0.024, 0.088, 0.036]} />
          <meshStandardMaterial color="#111827" roughness={0.75} />
        </mesh>
      </group>
    );
    return (
      <WithBlenderFallback fallback={proceduralPistol}>
        <group>
          <MuzzleFlash active={muzzleFlash} weaponId="smg" />
          <PackWeaponModel
            weaponId={weaponId}
            activeSlot={3}
            isReloading={reloadProgress > 0}
            lastShotAt={lastShotAt}
          />
        </group>
      </WithBlenderFallback>
    );
  }

  if (activeSlot === 2) {
    const fragGlb = resolveMeleeAsset(manifest, 'frag');
    const proceduralFrag = (
      <group>
        <mesh position={[0, -0.02, -0.1]} castShadow>
          <sphereGeometry args={[0.056, 20, 18]} />
          <meshStandardMaterial color="#3f6212" roughness={0.55} metalness={0.35} normalMap={gripMaps?.normalMap} />
        </mesh>
        <mesh position={[0, -0.02, -0.1]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.056, 0.005, 8, 22]} />
          <meshStandardMaterial color="#eab308" metalness={0.7} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.045, -0.1]}>
          <cylinderGeometry args={[0.017, 0.021, 0.032, 12]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.88} roughness={0.22} />
        </mesh>
        <mesh position={[0.026, 0.01, -0.1]} rotation={[0, 0, -0.26]}>
          <boxGeometry args={[0.008, 0.082, 0.022]} />
          <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.28} />
        </mesh>
        <mesh position={[-0.024, 0.052, -0.1]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.014, 0.0028, 6, 16]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.18} />
        </mesh>
      </group>
    );
    return (
      <WithBlenderFallback fallback={proceduralFrag}>
        {fragGlb ? (
          <GlbWeaponMesh url={fragGlb} />
        ) : (
          <PackWeaponModel weaponId={weaponId} activeSlot={2} />
        )}
      </WithBlenderFallback>
    );
  }

  const weaponAsset = resolveWeaponAsset(manifest, weaponId, safeSkinId);
  if (weaponAsset.glbUrl) {
    return (
      <WithBlenderFallback
        fallback={
          <group>
            <MuzzleFlash active={muzzleFlash} weaponId={weaponId} />
            <mesh geometry={arReceiverGeo}>
              <meshStandardMaterial color={receiverTint} roughness={0.34} metalness={0.78} />
            </mesh>
          </group>
        }
      >
        <group>
          <MuzzleFlash active={muzzleFlash} weaponId={weaponId} />
          <GlbWeaponMesh
            url={weaponAsset.glbUrl}
            skinTextureUrl={weaponAsset.skinTextureUrl}
            magDrop={magDrop}
            boltKick={boltKick}
          />
        </group>
      </WithBlenderFallback>
    );
  }

  const skinTintHex = safeSkinId.startsWith('default_') ? undefined : appearance.primaryColor;
  const packCfg = PACK_WEAPONS[weaponId];
  const proceduralWeapon = (() => {
    const matReceiver = {
      color: receiverTint,
      roughness: appearance.roughness,
      metalness: appearance.metalness
    };
    const matDarkPolymer = {
      color: '#13171d',
      roughness: 0.76,
      metalness: 0.16
    };
    const matBarrelSteel = { color: '#475569', metalness: 0.9, roughness: 0.22 };

    if (weaponId === 'sniper') {
      return (
        <group>
          <MuzzleFlash active={muzzleFlash} weaponId="sniper" />
          <mesh geometry={arReceiverGeo} position={[0, 0, -0.03]} scale={[1.05, 1.08, 1.35]} castShadow>
            <meshStandardMaterial color="#2c353d" metalness={0.72} roughness={0.36} />
          </mesh>
          <mesh geometry={arStockGeo} position={[0, 0, -0.02]} scale={[1.1, 1.08, 1.15]} castShadow>
            <meshStandardMaterial {...matDarkPolymer} />
          </mesh>
          <mesh geometry={pistolGripGeo} castShadow>
            <meshStandardMaterial {...matDarkPolymer} />
          </mesh>
          <mesh position={[0, 0.02, -0.5]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.014, 0.02, 0.58, 16]} />
            <meshStandardMaterial {...matBarrelSteel} />
          </mesh>
        </group>
      );
    }

    if (weaponId === 'shotgun') {
      return (
        <group>
          <MuzzleFlash active={muzzleFlash} weaponId="shotgun" />
          <mesh geometry={arReceiverGeo} scale={[1.08, 1.04, 1.0]} castShadow>
            <meshStandardMaterial {...matReceiver} />
          </mesh>
          <mesh position={[0, 0.018, -0.37]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.017, 0.018, 0.48, 16]} />
            <meshStandardMaterial {...matBarrelSteel} />
          </mesh>
        </group>
      );
    }

    if (weaponId === 'smg') {
      return (
        <group>
          <MuzzleFlash active={muzzleFlash} weaponId="smg" />
          <mesh geometry={arReceiverGeo} scale={[0.92, 0.96, 0.85]} castShadow>
            <meshStandardMaterial {...matReceiver} />
          </mesh>
          <mesh geometry={curvedMagGeo} position={[0, -magDrop, -0.02]} scale={[0.9, 1.15, 0.85]} castShadow>
            <meshStandardMaterial {...matBarrelSteel} />
          </mesh>
        </group>
      );
    }

    return (
      <group>
        <MuzzleFlash active={muzzleFlash} weaponId="ar" />
        <mesh geometry={arReceiverGeo} castShadow>
          <meshStandardMaterial {...matReceiver} />
        </mesh>
        <mesh geometry={arHandguardGeo} castShadow>
          <meshStandardMaterial {...matDarkPolymer} />
        </mesh>
        <mesh geometry={curvedMagGeo} position={[0, -magDrop, 0]} castShadow>
          <meshStandardMaterial {...matBarrelSteel} />
        </mesh>
      </group>
    );
  })();

  if (packCfg) {
    return (
      <WithBlenderFallback fallback={proceduralWeapon}>
        <group>
          <MuzzleFlash active={muzzleFlash} weaponId={weaponId} />
          <PackWeaponModel
            weaponId={weaponId}
            activeSlot={0}
            skinColorTint={skinTintHex}
            isReloading={reloadProgress > 0}
            lastShotAt={lastShotAt}
          />
        </group>
      </WithBlenderFallback>
    );
  }

  return proceduralWeapon;
}
