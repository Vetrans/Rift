import type { ActiveSlot, WeaponId } from '@rift/shared';
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  GlbCharacterMesh,
  WithBlenderFallback,
  resolveCharacterAsset,
  useAssetManifest,
  type CharacterAnimState
} from './assets/blenderAssets.js';
import { PackCharacterModel, PackThirdPersonWeapon } from './assets/packAssets.js';
import { getPbrMaps } from './materials/pbrTextures.js';
import { buildWeaponAppearance, WeaponMesh } from './weapons/WeaponModels.js';

export type CharacterArchetype = 'vanguard' | 'ghost' | 'assassin' | 'breacher';

export function getCharacterForWeapon(weaponId: WeaponId): CharacterArchetype {
  switch (weaponId) {
    case 'smg':
      return 'ghost';
    case 'sniper':
      return 'assassin';
    case 'shotgun':
      return 'breacher';
    case 'ar':
    default:
      return 'vanguard';
  }
}

export interface RemoteInterpTarget {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  vx: number;
  vz: number;
  crouching: boolean;
  sliding: boolean;
}

interface PlayerRigProps {
  position: [number, number, number];
  yaw?: number;
  pitch?: number;
  vx?: number;
  vz?: number;
  crouching?: boolean;
  sliding?: boolean;
  team?: number;
  weaponId?: WeaponId;
  activeSlot?: ActiveSlot;
  skinId?: string;
  username?: string;
  idleSpin?: boolean;
  isEnemy?: boolean;
  outlineMode?: 'red' | 'orange' | 'purple' | 'off';
  /** Mutable target updated on every binary snapshot for jitter-free 60+fps interpolation */
  interpTargetRef?: React.MutableRefObject<RemoteInterpTarget | undefined>;
}

/** Smoothly wrap angle delta into [-PI, PI] for lag-free yaw interpolation */
function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

export function PlayerRig({
  position,
  yaw = 0,
  pitch = 0,
  vx = 0,
  vz = 0,
  crouching = false,
  sliding = false,
  team,
  weaponId = 'ar',
  activeSlot = 0,
  skinId = 'default_matte',
  username,
  idleSpin = false,
  isEnemy = false,
  outlineMode = 'red',
  interpTargetRef
}: PlayerRigProps) {
  const rootRef = useRef<THREE.Group>(null);
  const bodyRootRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const legLRef = useRef<THREE.Group>(null);
  const legRRef = useRef<THREE.Group>(null);
  const armLRef = useRef<THREE.Group>(null);
  const armRRef = useRef<THREE.Group>(null);
  const packPoseRef = useRef<THREE.Group>(null);

  const smoothState = useRef({
    x: position[0],
    y: position[1],
    z: position[2],
    yaw,
    pitch,
    slideBlend: sliding ? 1 : 0,
    crouchBlend: crouching ? 1 : 0,
    stridePhase: 0
  });

  const archetype = getCharacterForWeapon(weaponId);
  const manifest = useAssetManifest();
  const characterGlbUrl = resolveCharacterAsset(manifest, weaponId, archetype);
  const [glbAnimState, setGlbAnimState] = useState<CharacterAnimState>('idle');
  const satinMaps = getPbrMaps('satinFabric', '#333b44', 1, 1);
  const camoMaps = getPbrMaps('camoCloth', '#5b6647', 1, 1);

  const accentHex =
    isEnemy && outlineMode !== 'off'
      ? outlineMode === 'orange'
        ? '#f97316'
        : outlineMode === 'purple'
          ? '#a855f7'
          : '#fb7185'
      : team === 0
        ? '#22d3ee'
        : team === 1
          ? '#fb7185'
          : '#38bdf8';

  const skinColor = archetype === 'ghost' ? '#e1b194' : archetype === 'assassin' ? '#d8a686' : '#cf9b7a';
  const hairColor = archetype === 'assassin' ? '#4a3525' : archetype === 'ghost' ? '#4e3727' : '#261e19';

  const palette = useMemo(() => {
    if (archetype === 'assassin') {
      return {
        shirt: '#14171f',
        vest: '#181c26',
        pants: '#111319',
        boots: '#0c0e12',
        capColor: '#14171f',
        shoulderScale: 0.98,
        roughness: 0.42
      };
    }
    if (archetype === 'ghost') {
      return {
        shirt: '#565c52',
        vest: '#2b3036',
        pants: '#282d36',
        boots: '#191d24',
        capColor: '#3f453e',
        shoulderScale: 0.92,
        roughness: 0.72
      };
    }
    if (archetype === 'breacher') {
      return {
        shirt: '#191c22',
        vest: '#2d333c',
        pants: '#626c4c',
        boots: '#24201c',
        capColor: '#7a7558',
        shoulderScale: 1.07,
        roughness: 0.74
      };
    }
    // Vanguard (AR)
    return {
      shirt: '#394036',
      vest: '#1a1e24',
      pants: '#232830',
      boots: '#16191f',
      capColor: '#252a32',
      shoulderScale: 1.0,
      roughness: 0.72
    };
  }, [archetype]);

  useFrame((state, delta) => {
    const dt = Math.min(0.05, delta);
    const s = smoothState.current;
    const target = interpTargetRef?.current;

    const tx = target ? target.x : position[0];
    const ty = target ? target.y : position[1];
    const tz = target ? target.z : position[2];
    const tYaw = target ? target.yaw : yaw;
    const tPitch = target ? target.pitch : pitch;
    const tvx = target ? target.vx : vx;
    const tvz = target ? target.vz : vz;
    const tSliding = target ? target.sliding : sliding;
    const tCrouching = target ? target.crouching : crouching;

    if (interpTargetRef) {
      const alphaPos = 1 - Math.exp(-22 * dt);
      const alphaRot = 1 - Math.exp(-26 * dt);
      if (Math.hypot(tx - s.x, ty - s.y, tz - s.z) > 6) {
        // Respawn / teleport snap cleanly
        s.x = tx;
        s.y = ty;
        s.z = tz;
      } else {
        s.x += (tx - s.x) * alphaPos;
        s.y += (ty - s.y) * alphaPos;
        s.z += (tz - s.z) * alphaPos;
      }
      s.yaw = lerpAngle(s.yaw, tYaw, alphaRot);
      s.pitch += (tPitch - s.pitch) * alphaRot;
    } else {
      s.x = tx;
      s.y = ty;
      s.z = tz;
      s.yaw = tYaw;
      s.pitch = tPitch;
    }

    if (rootRef.current) {
      rootRef.current.position.set(s.x, s.y, s.z);
      rootRef.current.rotation.y = idleSpin ? s.yaw + Math.sin(state.clock.elapsedTime * 0.48) * 0.18 : s.yaw;
    }

    const blendAlpha = 1 - Math.exp(-16 * dt);
    s.slideBlend += ((tSliding ? 1 : 0) - s.slideBlend) * blendAlpha;
    s.crouchBlend += ((tCrouching ? 1 : 0) - s.crouchBlend) * blendAlpha;

    const horizSpeed = Math.hypot(tvx, tvz);
    const nextState: CharacterAnimState = tSliding ? 'slide' : tCrouching ? 'crouch' : horizSpeed > 0.35 ? 'walk' : 'idle';
    if (nextState !== glbAnimState) {
      setGlbAnimState(nextState);
    }
    if (horizSpeed > 0.2 && !tSliding) {
      s.stridePhase += dt * (4.5 + horizSpeed * 0.85);
    }

    const walkSin = horizSpeed > 0.25 && !tSliding ? Math.sin(s.stridePhase) : 0;
    const walkAmp = THREE.MathUtils.clamp(horizSpeed / 6.5, 0, 1) * 0.62;
    const sb = s.slideBlend;
    const cb = s.crouchBlend * (1 - sb);

    // Sculpted anatomical pose offsets (NO Y-squash!)
    if (bodyRootRef.current) {
      bodyRootRef.current.position.y = -sb * 0.56 - cb * 0.24;
      bodyRootRef.current.position.z = sb * 0.18;
    }
    if (packPoseRef.current) {
      packPoseRef.current.position.y = -sb * 0.38 - cb * 0.22;
      packPoseRef.current.rotation.x = sb * 0.62 + cb * 0.14;
    }
    if (torsoRef.current) {
      torsoRef.current.rotation.x = sb * 0.54 + cb * 0.22;
      torsoRef.current.rotation.y = sb * -0.18 + walkSin * 0.06;
    }
    if (headRef.current) {
      headRef.current.rotation.x = THREE.MathUtils.clamp(s.pitch * 0.55 - sb * 0.42, -0.5, 0.5);
    }
    if (legLRef.current && legRRef.current) {
      // Front leg (L) shoots forward smoothly on slide; back leg (R) bends backward
      legLRef.current.rotation.x = walkSin * walkAmp * (1 - sb) - sb * 1.42 - cb * 0.52;
      legLRef.current.rotation.z = sb * 0.12;
      legRRef.current.rotation.x = -walkSin * walkAmp * (1 - sb) + sb * 0.96 + cb * 0.58;
      legRRef.current.rotation.z = -sb * 0.14;
    }
    if (armLRef.current && armRRef.current) {
      if (idleSpin) {
        armLRef.current.rotation.x = -0.35;
        armLRef.current.rotation.z = 0.08;
        armRRef.current.rotation.x = -0.82;
      } else {
        armLRef.current.rotation.x = THREE.MathUtils.clamp(-1.02 + s.pitch * 0.5 - sb * 0.35, -1.55, -0.3);
        armLRef.current.rotation.z = 0.08 + sb * 0.28;
        armRRef.current.rotation.x = THREE.MathUtils.clamp(-1.08 + s.pitch * 0.65 - sb * 0.38, -1.6, -0.45);
      }
    }
  });

  const sW = palette.shoulderScale;

  const proceduralBody = (
    <group ref={bodyRootRef}>
        <group ref={torsoRef}>
          {/* Sculpted Hips / Pelvis */}
          <mesh position={[0, 0.86, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.37 * sW, 0.18, 0.23]} />
            <meshStandardMaterial color={palette.pants} map={archetype === 'breacher' ? camoMaps?.map : satinMaps?.map} roughness={0.78} />
          </mesh>

          {/* Tactical Belt + Team IFF Buckle */}
          <mesh position={[0, 0.94, 0]} castShadow>
            <boxGeometry args={[0.39 * sW, 0.075, 0.245]} />
            <meshStandardMaterial color="#15181e" roughness={0.55} metalness={0.35} />
          </mesh>
          <mesh position={[0, 0.94, -0.125]}>
            <boxGeometry args={[0.08, 0.055, 0.02]} />
            <meshStandardMaterial color={accentHex} emissive={accentHex} emissiveIntensity={0.45} metalness={0.6} roughness={0.25} />
          </mesh>

          {/* Breacher Hip Dump Pouch */}
          {archetype === 'breacher' && (
            <mesh position={[0.21 * sW, 0.89, 0]} castShadow>
              <boxGeometry args={[0.09, 0.13, 0.13]} />
              <meshStandardMaterial color="#2c312c" roughness={0.82} />
            </mesh>
          )}

          {/* Tapered Torso Shirt */}
          <mesh position={[0, 1.18, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.205 * sW, 0.175 * sW, 0.48, 12]} />
            <meshStandardMaterial color={palette.shirt} map={satinMaps?.map} roughness={palette.roughness} />
          </mesh>
          {/* Broad Shoulder Collar Yoke */}
          <mesh position={[0, 1.38, 0]} scale={[sW, 1, 0.65]} castShadow>
            <capsuleGeometry args={[0.17, 0.14, 6, 12]} />
            <meshStandardMaterial color={palette.shirt} map={satinMaps?.map} roughness={palette.roughness} />
          </mesh>

          {/* Assassin Tuxedo Lapels, White Dress Shirt, Pocket Square & Bow Tie */}
          {archetype === 'assassin' ? (
            <>
              <mesh position={[0, 1.24, -0.135]} castShadow>
                <boxGeometry args={[0.14, 0.34, 0.05]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.55} />
              </mesh>
              <mesh position={[-0.08, 1.24, -0.15]} rotation={[0, 0, -0.22]}>
                <boxGeometry args={[0.055, 0.32, 0.025]} />
                <meshStandardMaterial color="#0b0d12" roughness={0.32} metalness={0.2} />
              </mesh>
              <mesh position={[0.08, 1.24, -0.15]} rotation={[0, 0, 0.22]}>
                <boxGeometry args={[0.055, 0.32, 0.025]} />
                <meshStandardMaterial color="#0b0d12" roughness={0.32} metalness={0.2} />
              </mesh>
              <mesh position={[0, 1.375, -0.165]}>
                <boxGeometry args={[0.078, 0.032, 0.02]} />
                <meshStandardMaterial color="#090a0e" roughness={0.38} />
              </mesh>
              <mesh position={[0.105, 1.29, -0.152]} rotation={[0, 0, 0.18]}>
                <boxGeometry args={[0.042, 0.024, 0.014]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.5} />
              </mesh>
            </>
          ) : (
            /* Tactical Plate Carrier Vest (Vanguard, Ghost, Breacher) */
            <group>
              <mesh position={[0, 1.19, 0]} castShadow receiveShadow>
                <boxGeometry args={[0.37 * sW, 0.38, 0.265]} />
                <meshStandardMaterial color={palette.vest} roughness={0.68} metalness={0.14} />
              </mesh>
              {/* Armor Shoulder Straps */}
              {[-0.13 * sW, 0.13 * sW].map((sx, idx) => (
                <mesh key={idx} position={[sx, 1.4, 0]}>
                  <boxGeometry args={[0.068, 0.045, 0.24]} />
                  <meshStandardMaterial color="#141820" roughness={0.62} />
                </mesh>
              ))}
              {/* 3 Chest Magazine Pouches (AR / Shotgun) */}
              {archetype !== 'ghost' &&
                [-0.095, 0, 0.095].map((px, i) => (
                  <mesh key={i} position={[px, 1.12, -0.148]} castShadow>
                    <boxGeometry args={[0.072, 0.12, 0.045]} />
                    <meshStandardMaterial color={archetype === 'breacher' ? '#384038' : '#11151b'} roughness={0.75} />
                  </mesh>
                ))}
              {/* Subtle Team Badge Stripe on Chest & Back */}
              <mesh position={[0.11 * sW, 1.29, -0.138]}>
                <boxGeometry args={[0.08, 0.022, 0.012]} />
                <meshStandardMaterial color={accentHex} emissive={accentHex} emissiveIntensity={0.45} />
              </mesh>
            </group>
          )}

          {/* Neck */}
          <mesh position={[0, 1.46, 0]} castShadow>
            <cylinderGeometry args={[0.068, 0.075, 0.11, 10]} />
            <meshStandardMaterial color={skinColor} roughness={0.6} />
          </mesh>

          {/* Sculpted Character Head */}
          <group ref={headRef} position={[0, 1.62, 0]}>
            <mesh scale={[0.92, 1.08, 0.96]} castShadow receiveShadow>
              <sphereGeometry args={[0.138, 16, 16]} />
              <meshStandardMaterial color={skinColor} roughness={0.58} />
            </mesh>
            {/* Subtle Ear Contours */}
            {[-0.13, 0.13].map((ex, ei) => (
              <mesh key={ei} position={[ex, -0.01, 0.01]} scale={[0.45, 0.9, 0.7]}>
                <sphereGeometry args={[0.036, 8, 8]} />
                <meshStandardMaterial color={skinColor} roughness={0.6} />
              </mesh>
            ))}
            {/* Eyes */}
            {[-0.044, 0.044].map((ex, ei) => (
              <mesh key={ei} position={[ex, 0.018, -0.124]}>
                <sphereGeometry args={[0.013, 8, 8]} />
                <meshStandardMaterial color="#1e293b" roughness={0.22} />
              </mesh>
            ))}
            {/* Nose Bridge */}
            <mesh position={[0, -0.01, -0.135]} rotation={[-0.25, 0, 0]}>
              <boxGeometry args={[0.024, 0.044, 0.028]} />
              <meshStandardMaterial color={skinColor} roughness={0.6} />
            </mesh>

            {/* Archetype Hair / Headgear */}
            {archetype === 'ghost' ? (
              /* Ghost: Layered Shoulder-Length Brown Hair */
              <group>
                <mesh position={[0, 0.045, 0.018]} scale={[0.98, 0.95, 1.02]} castShadow>
                  <sphereGeometry args={[0.145, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
                  <meshStandardMaterial color={hairColor} roughness={0.78} />
                </mesh>
                <mesh position={[-0.088, -0.045, 0.052]} rotation={[0.14, 0, -0.14]} castShadow>
                  <capsuleGeometry args={[0.048, 0.14, 6, 10]} />
                  <meshStandardMaterial color={hairColor} roughness={0.78} />
                </mesh>
                <mesh position={[0.088, -0.045, 0.052]} rotation={[0.14, 0, 0.14]} castShadow>
                  <capsuleGeometry args={[0.048, 0.14, 6, 10]} />
                  <meshStandardMaterial color={hairColor} roughness={0.78} />
                </mesh>
                <mesh position={[0, -0.045, 0.098]} rotation={[0.18, 0, 0]} castShadow>
                  <boxGeometry args={[0.2, 0.19, 0.08]} />
                  <meshStandardMaterial color={hairColor} roughness={0.78} />
                </mesh>
              </group>
            ) : archetype === 'assassin' ? (
              /* Assassin: Styled Sweep Hair + Trimmed Beard */
              <group>
                <mesh position={[0, 0.055, 0.01]} scale={[0.98, 0.85, 1.0]} castShadow>
                  <sphereGeometry args={[0.142, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
                  <meshStandardMaterial color={hairColor} roughness={0.74} />
                </mesh>
                <mesh position={[-0.04, 0.125, -0.045]} rotation={[0.18, 0, -0.22]} castShadow>
                  <boxGeometry args={[0.16, 0.045, 0.14]} />
                  <meshStandardMaterial color={hairColor} roughness={0.72} />
                </mesh>
                <mesh position={[0, -0.085, -0.085]} scale={[0.92, 0.72, 0.82]} castShadow>
                  <sphereGeometry args={[0.095, 10, 10]} />
                  <meshStandardMaterial color={hairColor} roughness={0.85} />
                </mesh>
              </group>
            ) : (
              /* Vanguard (AR) & Breacher (Shotgun): Tactical Baseball Cap + Facial Hair */
              <group>
                <mesh position={[0, 0.042, 0.006]} scale={[1.02, 0.88, 1.04]} castShadow>
                  <sphereGeometry args={[0.146, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.54]} />
                  <meshStandardMaterial color={palette.capColor} roughness={0.74} />
                </mesh>
                <mesh position={[0, 0.032, -0.155]} rotation={[0.14, 0, 0]} castShadow>
                  <cylinderGeometry args={[0.125, 0.132, 0.016, 14, 1, false, -Math.PI * 0.42, Math.PI * 0.84]} />
                  <meshStandardMaterial color={palette.capColor} roughness={0.72} />
                </mesh>
                {archetype === 'breacher' ? (
                  <mesh position={[0, -0.048, -0.128]} castShadow>
                    <boxGeometry args={[0.095, 0.026, 0.024]} />
                    <meshStandardMaterial color="#1f1814" roughness={0.86} />
                  </mesh>
                ) : (
                  <mesh position={[0, -0.082, -0.082]} scale={[0.9, 0.7, 0.8]} castShadow>
                    <sphereGeometry args={[0.094, 10, 10]} />
                    <meshStandardMaterial color={hairColor} roughness={0.88} />
                  </mesh>
                )}
              </group>
            )}
          </group>

          {/* Left Arm + Weapon Support */}
          <group ref={armLRef} position={[-0.24 * sW, 1.36, 0]} rotation={[-1.02, 0, 0.08]}>
            <mesh position={[0, -0.14, 0]} castShadow>
              <capsuleGeometry args={[0.056, 0.2, 6, 10]} />
              <meshStandardMaterial color={palette.shirt} roughness={palette.roughness} />
            </mesh>
            <mesh position={[0, -0.35, -0.02]} castShadow>
              <capsuleGeometry args={[0.048, 0.2, 6, 10]} />
              <meshStandardMaterial
                color={archetype === 'ghost' ? skinColor : palette.shirt}
                roughness={archetype === 'ghost' ? 0.58 : palette.roughness}
              />
            </mesh>
            {archetype === 'assassin' && (
              <mesh position={[0, -0.45, -0.025]}>
                <cylinderGeometry args={[0.051, 0.05, 0.038, 10]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.5} />
              </mesh>
            )}
            <mesh position={[0, -0.49, -0.03]}>
              <sphereGeometry args={[0.046, 10, 10]} />
              <meshStandardMaterial color={archetype === 'assassin' ? skinColor : '#141820'} roughness={0.64} />
            </mesh>
          </group>

          {/* Right Firing Arm + Held 3D Weapon */}
          <group ref={armRRef} position={[0.24 * sW, 1.36, 0]} rotation={[-1.08, 0, -0.06]}>
            <mesh position={[0, -0.14, 0]} castShadow>
              <capsuleGeometry args={[0.056, 0.2, 6, 10]} />
              <meshStandardMaterial color={palette.shirt} roughness={palette.roughness} />
            </mesh>
            <mesh position={[0, -0.35, -0.02]} castShadow>
              <capsuleGeometry args={[0.048, 0.2, 6, 10]} />
              <meshStandardMaterial
                color={archetype === 'ghost' ? skinColor : palette.shirt}
                roughness={archetype === 'ghost' ? 0.58 : palette.roughness}
              />
            </mesh>
            {archetype === 'assassin' && (
              <mesh position={[0, -0.45, -0.025]}>
                <cylinderGeometry args={[0.051, 0.05, 0.038, 10]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.5} />
              </mesh>
            )}
            <mesh position={[0, -0.49, -0.03]}>
              <sphereGeometry args={[0.046, 10, 10]} />
              <meshStandardMaterial color={archetype === 'assassin' ? skinColor : '#141820'} roughness={0.64} />
            </mesh>

            <group position={[-0.08, -0.5, -0.14]} rotation={[1.08, 0, 0]} scale={[0.92, 0.92, 0.92]}>
              <WeaponMesh weaponId={weaponId} activeSlot={activeSlot} skinId={skinId} />
            </group>
          </group>
        </group>

        {/* Left Leg */}
        <group ref={legLRef} position={[-0.105 * sW, 0.78, 0]}>
          <mesh position={[0, -0.2, 0]} castShadow receiveShadow>
            <capsuleGeometry args={[0.082, 0.26, 6, 10]} />
            <meshStandardMaterial color={palette.pants} map={archetype === 'breacher' ? camoMaps?.map : satinMaps?.map} roughness={0.78} />
          </mesh>
          <mesh position={[0, -0.49, 0]} castShadow receiveShadow>
            <capsuleGeometry args={[0.068, 0.26, 6, 10]} />
            <meshStandardMaterial color={palette.pants} map={archetype === 'breacher' ? camoMaps?.map : satinMaps?.map} roughness={0.78} />
          </mesh>
          <mesh position={[0, -0.71, -0.035]} castShadow>
            <boxGeometry args={[0.125, 0.12, 0.22]} />
            <meshStandardMaterial color={palette.boots} roughness={archetype === 'assassin' ? 0.26 : 0.65} />
          </mesh>
        </group>

        {/* Right Leg */}
        <group ref={legRRef} position={[0.105 * sW, 0.78, 0]}>
          <mesh position={[0, -0.2, 0]} castShadow receiveShadow>
            <capsuleGeometry args={[0.082, 0.26, 6, 10]} />
            <meshStandardMaterial color={palette.pants} map={archetype === 'breacher' ? camoMaps?.map : satinMaps?.map} roughness={0.78} />
          </mesh>
          <mesh position={[0, -0.49, 0]} castShadow receiveShadow>
            <capsuleGeometry args={[0.068, 0.26, 6, 10]} />
            <meshStandardMaterial color={palette.pants} map={archetype === 'breacher' ? camoMaps?.map : satinMaps?.map} roughness={0.78} />
          </mesh>
          {archetype === 'ghost' && (
            <mesh position={[0.055, -0.2, 0]}>
              <boxGeometry args={[0.045, 0.14, 0.11]} />
              <meshStandardMaterial color="#181c22" roughness={0.62} />
            </mesh>
          )}
          <mesh position={[0, -0.71, -0.035]} castShadow>
            <boxGeometry args={[0.125, 0.12, 0.22]} />
            <meshStandardMaterial color={palette.boots} roughness={archetype === 'assassin' ? 0.26 : 0.65} />
          </mesh>
        </group>
      </group>
  );

  return (
    <group ref={rootRef} position={position} rotation={[0, yaw, 0]}>
      {/* Anchored Ground Contact Shadow + Subtle IFF Halo */}
      {!idleSpin && (
        <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.42, 18]} />
          <meshBasicMaterial color={isEnemy && outlineMode !== 'off' ? accentHex : '#05070e'} transparent opacity={isEnemy && outlineMode !== 'off' ? 0.34 : 0.36} depthWrite={false} />
        </mesh>
      )}
      {characterGlbUrl ? (
        <WithBlenderFallback fallback={proceduralBody}>
          <group ref={packPoseRef}>
            <GlbCharacterMesh url={characterGlbUrl} animState={glbAnimState} />
          </group>
        </WithBlenderFallback>
      ) : (
        <WithBlenderFallback fallback={proceduralBody}>
          <group ref={packPoseRef}>
            <PackCharacterModel weaponId={weaponId} isMoving={glbAnimState === 'walk'} />
            <WithBlenderFallback fallback={null}>
              <PackThirdPersonWeapon
                weaponId={weaponId}
                activeSlot={activeSlot}
                skinColorTint={
                  skinId.startsWith('default_') ? undefined : buildWeaponAppearance(skinId, 'flawless').primaryColor
                }
              />
            </WithBlenderFallback>
          </group>
        </WithBlenderFallback>
      )}

      {username && !idleSpin && (
        <Html position={[0, 2.08, 0]} center distanceFactor={14}>
          <div
            style={{
              padding: '2px 8px',
              borderRadius: '6px',
              background: 'rgba(10, 14, 24, 0.8)',
              border: `1px solid ${accentHex}`,
              color: '#f8fafc',
              fontSize: '11px',
              fontWeight: 700,
              whiteSpace: 'nowrap',
              letterSpacing: '0.04em',
              pointerEvents: 'none'
            }}
          >
            {username}
          </div>
        </Html>
      )}
    </group>
  );
}
