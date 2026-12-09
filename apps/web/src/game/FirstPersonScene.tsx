import {
  DEFAULT_MATCH_MODIFIERS,
  MAPS,
  PISTOL_SPEC,
  WEAPONS,
  getPlayerEyeHeight,
  stepPlayerPhysics,
  type ActiveSlot,
  type PlayerInputFrame,
  type PlayerSimState,
  type SnapshotPacket,
  type Vec3,
  type WeaponId
} from '@rift/shared';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { soundEngine } from '../lib/audio.js';
import { useSettingsStore } from '../lib/settingsStore.js';
import type { MatchHudState, NearbyNadeIndicator } from '../ui/MatchHud.js';
import { MapRenderer } from './maps/MapRenderer.js';
import { PredictionBuffer, netClient, type LobbyRoomSummary } from './netClient.js';
import { PlayerRig, type RemoteInterpTarget } from './PlayerRig.js';
import { FirstPersonArms, MuzzleFlash, WeaponMesh } from './weapons/WeaponModels.js';
import { GlbWeaponMesh, WithBlenderFallback, resolveMeleeAsset, useAssetManifest } from './assets/blenderAssets.js';
import { PACK_WEAPONS, PackWorldGrenadeModel } from './assets/packAssets.js';

interface TracerLine {
  id: number;
  from: Vec3;
  to: Vec3;
  createdAt: number;
  expiresAt: number;
}

interface BulletImpact {
  id: number;
  pos: Vec3;
  createdAt: number;
  expiresAt: number;
}

interface ExplosionEventFx {
  id: number;
  pos: Vec3;
  createdAt: number;
  expiresAt: number;
}

interface RemoteRosterEntry {
  idHash: number;
  team: number;
  weaponId: WeaponId;
  activeSlot: ActiveSlot;
}

interface CasingSlot {
  active: boolean;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  expiresAt: number;
}

export function computeNearbyNadeIndicators(
  playerPos: Vec3,
  yaw: number,
  grenades: Array<{ id: number; pos: Vec3 }>,
  maxRadius = 14
): NearbyNadeIndicator[] {
  const fwdX = -Math.sin(yaw);
  const fwdZ = -Math.cos(yaw);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);
  const out: NearbyNadeIndicator[] = [];

  for (const g of grenades) {
    const dx = g.pos.x - playerPos.x;
    const dy = g.pos.y - playerPos.y;
    const dz = g.pos.z - playerPos.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist <= maxRadius) {
      const localFwd = dx * fwdX + dz * fwdZ;
      const localRight = dx * rightX + dz * rightZ;
      const angleRad = Math.atan2(localRight, localFwd);
      out.push({ id: g.id, distance: dist, angleRad });
    }
  }
  return out;
}

/** Zero-re-render pool of 12 brass shell casings updated imperatively inside useFrame */
function ShellCasingPool({ poolRef }: { poolRef: React.MutableRefObject<CasingSlot[]> }) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    const dt = Math.min(0.05, delta);
    const now = performance.now();
    const g = groupRef.current;
    if (!g) return;
    const slots = poolRef.current;
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      const child = g.children[i] as THREE.Mesh | undefined;
      if (!child) continue;
      if (!s.active || s.expiresAt <= now) {
        s.active = false;
        child.visible = false;
        continue;
      }
      s.px += s.vx * dt;
      s.py += s.vy * dt;
      s.pz += s.vz * dt;
      s.vy -= 9.8 * dt;
      s.rx += dt * 18;
      s.ry += dt * 14;
      s.rz += dt * 22;
      child.visible = true;
      child.position.set(s.px, s.py, s.pz);
      child.rotation.set(s.rx, s.ry, s.rz);
    }
  });

  return (
    <group ref={groupRef}>
      {Array.from({ length: 12 }, (_, i) => (
        <mesh key={i} visible={false}>
          <cylinderGeometry args={[0.009, 0.009, 0.036, 8]} />
          <meshStandardMaterial color="#f59e0b" metalness={0.92} roughness={0.22} />
        </mesh>
      ))}
    </group>
  );
}

function RemotePlayerInterp({
  entry,
  targetsMapRef,
  skinId,
  username,
  isEnemy,
  outlineMode
}: {
  entry: RemoteRosterEntry;
  targetsMapRef: React.MutableRefObject<Map<number, RemoteInterpTarget>>;
  skinId: string;
  username?: string;
  isEnemy: boolean;
  outlineMode: 'red' | 'orange' | 'purple' | 'off';
}) {
  const targetRef = useRef<RemoteInterpTarget | undefined>(targetsMapRef.current.get(entry.idHash));
  useFrame(() => {
    targetRef.current = targetsMapRef.current.get(entry.idHash);
  });
  const init = targetsMapRef.current.get(entry.idHash);
  return (
    <PlayerRig
      position={[init?.x ?? 0, init?.y ?? 0, init?.z ?? 0]}
      yaw={init?.yaw ?? 0}
      pitch={init?.pitch ?? 0}
      vx={init?.vx ?? 0}
      vz={init?.vz ?? 0}
      crouching={init?.crouching ?? false}
      sliding={init?.sliding ?? false}
      team={entry.team}
      weaponId={entry.weaponId}
      activeSlot={entry.activeSlot}
      skinId={skinId}
      username={username}
      isEnemy={isEnemy}
      outlineMode={outlineMode}
      interpTargetRef={targetRef}
    />
  );
}

/** Sculpted M67 Frag Grenade w/ spinning fragmentation shell & pulsing red fuse beacon */
function SculptedFragGrenade({
  id,
  targetsRef,
  initialPos
}: {
  id: number;
  targetsRef: React.MutableRefObject<Map<number, Vec3>>;
  initialPos: Vec3;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const beaconMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const manifest = useAssetManifest();
  const fragGlb = resolveMeleeAsset(manifest, 'frag');

  useFrame((state, delta) => {
    const dt = Math.min(0.05, delta);
    const target = targetsRef.current.get(id);
    if (groupRef.current) {
      if (target) {
        const a = 1 - Math.exp(-24 * dt);
        groupRef.current.position.x += (target.x - groupRef.current.position.x) * a;
        groupRef.current.position.y += (target.y - groupRef.current.position.y) * a;
        groupRef.current.position.z += (target.z - groupRef.current.position.z) * a;
      }
      groupRef.current.rotation.x += dt * 7;
      groupRef.current.rotation.z += dt * 5;
    }
    if (beaconMatRef.current) {
      const blink = Math.sin(state.clock.elapsedTime * 22) * 0.5 + 0.5;
      beaconMatRef.current.emissiveIntensity = 1.1 + blink * 2.2;
    }
  });

  const proceduralBody = (
    <>
      <mesh castShadow>
        <sphereGeometry args={[0.14, 14, 14]} />
        <meshStandardMaterial color="#3f4d36" roughness={0.62} metalness={0.22} />
      </mesh>
      <mesh position={[0, 0.14, 0]}>
        <cylinderGeometry args={[0.045, 0.055, 0.07, 10]} />
        <meshStandardMaterial color="#1f2937" metalness={0.85} roughness={0.3} />
      </mesh>
      <mesh position={[0.06, 0.12, 0]} rotation={[0, 0, -0.35]}>
        <boxGeometry args={[0.025, 0.12, 0.04]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.25} />
      </mesh>
    </>
  );

  return (
    <group ref={groupRef} position={[initialPos.x, initialPos.y, initialPos.z]}>
      {fragGlb ? (
        <WithBlenderFallback fallback={proceduralBody}>
          <GlbWeaponMesh url={fragGlb} />
        </WithBlenderFallback>
      ) : (
        <WithBlenderFallback fallback={proceduralBody}>
          <PackWorldGrenadeModel />
        </WithBlenderFallback>
      )}
      <mesh position={[0, 0.21, 0]}>
        <sphereGeometry args={[0.055, 10, 10]} />
        <meshStandardMaterial ref={beaconMatRef} color="#ef4444" emissive="#ff2a2a" emissiveIntensity={2.4} />
      </mesh>
      <pointLight color="#ef4444" intensity={2.4} distance={5} decay={2} />
    </group>
  );
}

/** Multi-layer 3D Frag Blast: fireball + shockwave ring + flying spark debris + rising smoke + flash */
function ExplosionEffect({ evt }: { evt: ExplosionEventFx }) {
  const coreRef = useRef<THREE.Mesh>(null);
  const coreMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const lightRef = useRef<THREE.PointLight>(null);
  const sparksRef = useRef<THREE.Group>(null);
  const smokeRef = useRef<THREE.Group>(null);

  const sparkDirs = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const a = (i / 14) * Math.PI * 2 + (i % 3) * 0.25;
        const up = 0.45 + ((i * 37) % 10) * 0.07;
        return new THREE.Vector3(Math.cos(a), up, Math.sin(a)).normalize();
      }),
    []
  );
  const smokeDirs = useMemo(
    () =>
      Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return new THREE.Vector3(Math.cos(a) * 0.65, 0.55 + (i % 2) * 0.35, Math.sin(a) * 0.65);
      }),
    []
  );

  useFrame(() => {
    const t = Math.min(1, Math.max(0, (performance.now() - evt.createdAt) / 850));
    const easeOut = 1 - Math.pow(1 - t, 3);

    if (coreRef.current && coreMatRef.current) {
      const s = 0.5 + easeOut * 3.2;
      coreRef.current.scale.setScalar(s);
      coreMatRef.current.opacity = Math.max(0, (1 - t * 1.45) * 0.95);
    }
    if (ringRef.current && ringMatRef.current) {
      const rs = 0.6 + easeOut * 7.8;
      ringRef.current.scale.set(rs, rs, 1);
      ringMatRef.current.opacity = Math.max(0, (1 - t) * 0.8);
    }
    if (lightRef.current) {
      lightRef.current.intensity = Math.max(0, (1 - t * 2.2) * 42);
    }
    if (sparksRef.current) {
      sparksRef.current.children.forEach((child, idx) => {
        const dir = sparkDirs[idx];
        const dist = easeOut * (4.2 + (idx % 3) * 1.5);
        child.position.set(dir.x * dist, dir.y * dist - t * t * 1.6, dir.z * dist);
        const sc = Math.max(0.05, 1 - t * 0.95);
        child.scale.setScalar(sc);
      });
    }
    if (smokeRef.current) {
      smokeRef.current.children.forEach((child, idx) => {
        const dir = smokeDirs[idx];
        child.position.set(dir.x * easeOut * 2.6, dir.y * (0.4 + easeOut * 3.1), dir.z * easeOut * 2.6);
        const sc = 0.55 + easeOut * 1.45;
        child.scale.setScalar(sc);
        const mat = (child as THREE.Mesh).material as THREE.MeshStandardMaterial;
        mat.opacity = Math.max(0, (1 - t) * 0.62);
      });
    }
  });

  return (
    <group position={[evt.pos.x, evt.pos.y, evt.pos.z]}>
      <pointLight ref={lightRef} color="#fb923c" intensity={42} distance={24} decay={1.6} />
      <mesh ref={coreRef}>
        <sphereGeometry args={[1, 16, 16]} />
        <meshBasicMaterial ref={coreMatRef} color="#ffedd5" transparent opacity={0.95} />
      </mesh>
      <mesh ref={ringRef} position={[0, 0.12, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.72, 1.0, 28]} />
        <meshBasicMaterial ref={ringMatRef} color="#fbbf24" transparent opacity={0.8} side={THREE.DoubleSide} />
      </mesh>
      <group ref={sparksRef}>
        {sparkDirs.map((_, i) => (
          <mesh key={i}>
            <boxGeometry args={[0.14, 0.14, 0.36]} />
            <meshBasicMaterial color={i % 2 === 0 ? '#fef08a' : '#f97316'} />
          </mesh>
        ))}
      </group>
      <group ref={smokeRef}>
        {smokeDirs.map((_, i) => (
          <mesh key={i}>
            <sphereGeometry args={[0.85, 10, 10]} />
            <meshStandardMaterial color="#27272a" roughness={0.95} transparent opacity={0.6} depthWrite={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** Smooth high-velocity tapered bullet tracer w/ bright warm-white core & gold halo */
function BulletTracerMesh({ tracer }: { tracer: TracerLine }) {
  const matInnerRef = useRef<THREE.MeshBasicMaterial>(null);
  const matOuterRef = useRef<THREE.MeshBasicMaterial>(null);

  const { mid, len, quat } = useMemo(() => {
    const vFrom = new THREE.Vector3(tracer.from.x, tracer.from.y, tracer.from.z);
    const vTo = new THREE.Vector3(tracer.to.x, tracer.to.y, tracer.to.z);
    const dir = vTo.clone().sub(vFrom);
    const length = Math.max(0.2, dir.length());
    const midpoint: [number, number, number] = [
      (tracer.from.x + tracer.to.x) / 2,
      (tracer.from.y + tracer.to.y) / 2,
      (tracer.from.z + tracer.to.z) / 2
    ];
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return { mid: midpoint, len: length, quat: q };
  }, [tracer]);

  useFrame(() => {
    const life = Math.max(0, Math.min(1, (tracer.expiresAt - performance.now()) / 150));
    if (matInnerRef.current) matInnerRef.current.opacity = life * 0.95;
    if (matOuterRef.current) matOuterRef.current.opacity = life * 0.42;
  });

  return (
    <group position={mid} quaternion={quat}>
      <mesh>
        <cylinderGeometry args={[0.011, 0.005, len, 6]} />
        <meshBasicMaterial ref={matInnerRef} color="#fffbeb" transparent opacity={0.95} />
      </mesh>
      <mesh>
        <cylinderGeometry args={[0.028, 0.012, len, 6]} />
        <meshBasicMaterial ref={matOuterRef} color="#facc15" transparent opacity={0.42} depthWrite={false} />
      </mesh>
    </group>
  );
}

function BulletImpactBurst({ impact }: { impact: BulletImpact }) {
  const sparkRef = useRef<THREE.Mesh>(null);
  const sparkMatRef = useRef<THREE.MeshBasicMaterial>(null);

  useFrame(() => {
    const age = performance.now() - impact.createdAt;
    const t = Math.min(1, age / 220);
    if (sparkRef.current && sparkMatRef.current) {
      sparkRef.current.visible = t < 1;
      sparkRef.current.scale.setScalar(0.4 + t * 1.9);
      sparkMatRef.current.opacity = Math.max(0, 1 - t);
    }
  });

  return (
    <group position={[impact.pos.x, impact.pos.y, impact.pos.z]}>
      <mesh>
        <sphereGeometry args={[0.042, 6, 6]} />
        <meshBasicMaterial color="#1e293b" />
      </mesh>
      <mesh ref={sparkRef}>
        <sphereGeometry args={[0.08, 8, 8]} />
        <meshBasicMaterial ref={sparkMatRef} color="#fde047" transparent opacity={0.95} />
      </mesh>
    </group>
  );
}

interface FirstPersonSceneProps {
  room: LobbyRoomSummary;
  myUserId: string;
  myIdHash: number;
  myEquippedSkins: Record<WeaponId | 'spray', string>;
  paused: boolean;
  onHudUpdate: (hud: MatchHudState) => void;
}

function MatchWorld({
  room,
  myIdHash,
  myEquippedSkins,
  paused,
  onHudUpdate
}: Omit<FirstPersonSceneProps, 'myUserId'>) {
  const { camera, gl } = useThree();
  const settings = useSettingsStore((s) => s.settings);

  const [remoteRoster, setRemoteRoster] = useState<RemoteRosterEntry[]>([]);
  const [nadeList, setNadeList] = useState<Array<{ id: number; pos: Vec3 }>>([]);
  const [tracers, setTracers] = useState<TracerLine[]>([]);
  const [impacts, setImpacts] = useState<BulletImpact[]>([]);
  const [explosions, setExplosions] = useState<ExplosionEventFx[]>([]);
  const [hudReloadStep, setHudReloadStep] = useState(0);
  const [vmWeaponKey, setVmWeaponKey] = useState<string>('ar:0:true:false');

  const remoteTargetsRef = useRef<Map<number, RemoteInterpTarget>>(new Map());
  const nadeTargetsRef = useRef<Map<number, Vec3>>(new Map());
  const remoteRosterKeyRef = useRef('');
  const nadeIdsKeyRef = useRef('');
  const shakeRef = useRef(0);
  const muzzleGroupRef = useRef<THREE.Group>(null);
  const muzzleFlashUntilRef = useRef(0);
  const casingsPoolRef = useRef<CasingSlot[]>(
    Array.from({ length: 12 }, () => ({
      active: false,
      px: 0,
      py: 0,
      pz: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      expiresAt: 0
    }))
  );
  const casingCursorRef = useRef(0);

  const keysRef = useRef<Set<string>>(new Set());
  const yawRef = useRef(0);
  const pitchRef = useRef(0);
  const adsRef = useRef(false);
  const adsBlendRef = useRef(0);
  const activeSlotRef = useRef<ActiveSlot>(0);
  const seqRef = useRef(0);
  const recoilRef = useRef(0);
  const mouseDownRef = useRef(false);
  const lastShotAtRef = useRef(0);
  const predRef = useRef(new PredictionBuffer());
  const localStateRef = useRef<PlayerSimState>({
    id: 'local',
    idHash: myIdHash,
    team: 0,
    pos: { x: 0, y: 0, z: 0 },
    vel: { x: 0, y: 0, z: 0 },
    yaw: 0,
    pitch: 0,
    grounded: true,
    crouching: false,
    sliding: false,
    slideTimer: 0,
    slideCooldown: 0,
    hp: 100,
    maxHp: 100,
    alive: false,
    weaponId: 'ar',
    activeSlot: 0,
    ammo: 30,
    pistolAmmo: PISTOL_SPEC.magSize,
    nadesLeft: 2,
    reloadingUntil: 0
  });
  const pistolReloadUntilRef = useRef(0);
  const viewmodelRef = useRef<THREE.Group>(null);
  const lastHudSyncRef = useRef(0);
  const reloadStartRef = useRef(0);
  const reloadDurationRef = useRef(0);
  const reloadProgRef = useRef(0);
  const prevServerReloadingRef = useRef(false);
  const prevHpRef = useRef(100);
  const lastDamagedAtRef = useRef(0);
  const lastHitRef = useRef<{ headshot: boolean; at: number } | undefined>(undefined);
  const eliminatedByRef = useRef<{ killer: string; headshot: boolean; weaponCode: number } | undefined>(undefined);
  const pointerLockedRef = useRef(false);
  const fpsFramesRef = useRef(0);
  const fpsWindowStartRef = useRef(performance.now());
  const measuredFpsRef = useRef(60);

  const smoothEyeYRef = useRef(1.62);
  const smoothSlideRollRef = useRef(0);
  const camErrRef = useRef({ x: 0, y: 0, z: 0 });
  const matchRemainingSecRef = useRef(room.matchRemainingSec);
  const teamScoresRef = useRef<[number, number]>(room.teamScores);

  const startReloadAnim = (weaponId: WeaponId, isPistol = false) => {
    const reloadSec = isPistol ? PISTOL_SPEC.reloadSec : WEAPONS[weaponId].reloadSec;
    const mult =
      room.modifiers.reloadSpeed === 'instant' ? 0.05 : room.modifiers.reloadSpeed === 'fast' ? 0.6 : 1.0;
    reloadStartRef.current = performance.now();
    reloadDurationRef.current = Math.max(120, reloadSec * mult * 1000);
    if (isPistol) {
      pistolReloadUntilRef.current = reloadStartRef.current + reloadDurationRef.current;
    }
    adsRef.current = false;
    soundEngine.playReload(isPistol ? 'pistol' : weaponId);
  };

  const tryShootGun = () => {
    const p = localStateRef.current;
    const isPistol = activeSlotRef.current === 3;
    if (!p.alive || (activeSlotRef.current !== 0 && !isPistol)) return;
    const spec = isPistol ? PISTOL_SPEC : WEAPONS[p.weaponId];
    const fireRateMult = room.modifiers.fireRateMult === 'very_fast' ? 1.8 : room.modifiers.fireRateMult === 'fast' ? 1.35 : 1.0;
    const intervalMs = 60_000 / (spec.rpm * fireRateMult);
    const now = performance.now();
    if (reloadDurationRef.current > 0 && now < reloadStartRef.current + reloadDurationRef.current) return;
    if (now - lastShotAtRef.current < intervalMs) return;
    const curAmmo = isPistol ? (p.pistolAmmo ?? PISTOL_SPEC.magSize) : p.ammo;
    if (!room.modifiers.infiniteAmmo && curAmmo <= 0) return;
    lastShotAtRef.current = now;
    muzzleFlashUntilRef.current = now + 55;

    if (viewmodelRef.current && spec.id !== 'shotgun') {
      const right = new THREE.Vector3(1, 0, 0).applyEuler(camera.rotation);
      const up = new THREE.Vector3(0, 1, 0).applyEuler(camera.rotation);
      const fwd = new THREE.Vector3(0, 0, -1).applyEuler(camera.rotation);
      const spawnPos = camera.position
        .clone()
        .addScaledVector(fwd, 0.35)
        .addScaledVector(right, settings.general.leftHanded ? -0.18 : 0.18)
        .addScaledVector(up, -0.1);
      const sign = settings.general.leftHanded ? -1 : 1;
      const idx = casingCursorRef.current % casingsPoolRef.current.length;
      casingCursorRef.current++;
      casingsPoolRef.current[idx] = {
        active: true,
        px: spawnPos.x,
        py: spawnPos.y,
        pz: spawnPos.z,
        vx: right.x * 2.1 * sign + (Math.random() - 0.5) * 0.4,
        vy: 1.6 + Math.random() * 0.6,
        vz: right.z * 2.1 * sign + (Math.random() - 0.5) * 0.4,
        rx: Math.random() * 3,
        ry: Math.random() * 3,
        rz: Math.random() * 3,
        expiresAt: now + 680
      };
    }

    netClient.sendFire(seqRef.current, yawRef.current, pitchRef.current, adsRef.current);
    soundEngine.playShot(isPistol ? 'pistol' : (spec.id as WeaponId));
    recoilRef.current = Math.min(0.18, recoilRef.current + spec.recoilPitchRad);
    pitchRef.current = Math.min(1.48, pitchRef.current + spec.recoilPitchRad * 0.5);
    if (!room.modifiers.infiniteAmmo) {
      if (isPistol) {
        const nxt = Math.max(0, curAmmo - 1);
        p.pistolAmmo = nxt;
        if (nxt === 0) startReloadAnim(p.weaponId, true);
      } else {
        p.ammo = Math.max(0, p.ammo - 1);
        if (p.ammo === 0) startReloadAnim(p.weaponId, false);
      }
    }
  };

  // Track pointer lock changes cleanly
  useEffect(() => {
    const dom = gl.domElement;
    const onLockChange = () => {
      pointerLockedRef.current = document.pointerLockElement === dom;
    };
    document.addEventListener('pointerlockchange', onLockChange);
    return () => document.removeEventListener('pointerlockchange', onLockChange);
  }, [gl.domElement]);

  // Pointer lock & mouse/keyboard listeners
  useEffect(() => {
    const dom = gl.domElement;
    const isTyping = () => {
      const tag = document.activeElement?.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    };

    const onMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== dom || paused) return;
      const wSpec = WEAPONS[localStateRef.current.weaponId];
      const sens =
        0.0022 *
        settings.controls.sensitivity *
        (adsRef.current ? settings.controls.zoomSensMultiplier * (wSpec.id === 'sniper' ? 0.55 : 1) : 1);
      const ySign = settings.controls.invertMouseY ? 1 : -1;
      yawRef.current -= e.movementX * sens;
      pitchRef.current = Math.max(-1.48, Math.min(1.48, pitchRef.current + e.movementY * sens * ySign));
    };

    const onMouseDown = (e: MouseEvent) => {
      if (paused) return;
      if (document.pointerLockElement !== dom) {
        if (localStateRef.current.alive) {
          Promise.resolve(dom.requestPointerLock?.()).catch(() => {});
        }
        return;
      }
      if (!localStateRef.current.alive) return;

      if (e.button === 2) {
        adsRef.current = settings.controls.toggleAds ? !adsRef.current : true;
        return;
      }
      if (e.button === 0) {
        mouseDownRef.current = true;
        if (activeSlotRef.current === 2) {
          if (localStateRef.current.nadesLeft > 0) {
            netClient.sendJson({ type: 'throw_nade' });
          }
          return;
        }
        if (activeSlotRef.current === 1) {
          soundEngine.playKnife();
          netClient.sendFire(seqRef.current, yawRef.current, pitchRef.current, false);
          return;
        }
        tryShootGun();
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) mouseDownRef.current = false;
      if (e.button === 2 && !settings.controls.toggleAds) adsRef.current = false;
    };

    const onBlur = () => {
      mouseDownRef.current = false;
      keysRef.current.clear();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTyping()) return;
      keysRef.current.add(e.code);
      if (paused) return;
      const kb = settings.keybinds;
      if (e.code === kb.weapon1) {
        activeSlotRef.current = 0;
        adsRef.current = false;
      } else if (e.code === (kb.pistol ?? 'Digit2')) {
        activeSlotRef.current = 3;
        adsRef.current = false;
      } else if (e.code === kb.knife) {
        activeSlotRef.current = 1;
        adsRef.current = false;
      } else if (e.code === kb.frag || e.code === kb.fragAlt) {
        if (activeSlotRef.current !== 2) activeSlotRef.current = 2;
        else if (localStateRef.current.nadesLeft > 0) {
          soundEngine.playThrow();
          netClient.sendJson({ type: 'throw_nade' });
        }
      } else if (e.code === kb.reload && localStateRef.current.alive) {
        const p = localStateRef.current;
        if (activeSlotRef.current === 3) {
          if ((p.pistolAmmo ?? PISTOL_SPEC.magSize) < PISTOL_SPEC.magSize && reloadDurationRef.current === 0) {
            startReloadAnim(p.weaponId, true);
            netClient.sendJson({ type: 'reload' });
          }
        } else if (activeSlotRef.current === 0 && p.ammo < WEAPONS[p.weaponId].magSize && reloadDurationRef.current === 0) {
          startReloadAnim(p.weaponId, false);
          netClient.sendJson({ type: 'reload' });
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const onCtx = (e: MouseEvent) => e.preventDefault();

    window.addEventListener('mousemove', onMouseMove);
    dom.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    dom.addEventListener('contextmenu', onCtx);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      dom.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      dom.removeEventListener('contextmenu', onCtx);
    };
  }, [gl.domElement, paused, settings, room.modifiers.fireRateMult, room.modifiers.infiniteAmmo, room.modifiers.reloadSpeed]);

  // Network snapshot & match event subscriptions
  useEffect(() => {
    const unsubs = [
      netClient.on('spawned', () => {
        activeSlotRef.current = 0;
        localStateRef.current.pistolAmmo = PISTOL_SPEC.magSize;
        pistolReloadUntilRef.current = 0;
        adsRef.current = false;
        recoilRef.current = 0;
        reloadStartRef.current = 0;
        reloadDurationRef.current = 0;
        reloadProgRef.current = 0;
        prevServerReloadingRef.current = false;
        eliminatedByRef.current = undefined;
        prevHpRef.current = 100;
        smoothEyeYRef.current = 1.62;
        smoothSlideRollRef.current = 0;
        camErrRef.current = { x: 0, y: 0, z: 0 };
        predRef.current.clear();
      }),
      netClient.on('snapshot', (snap) => {
        if (snap.matchRemainingSec !== undefined) matchRemainingSecRef.current = snap.matchRemainingSec;
        if (snap.teamScores !== undefined) teamScoresRef.current = snap.teamScores;
        const mine = snap.players.find((p) => p.idHash === myIdHash);
        if (mine) {
          if (mine.hp < prevHpRef.current) {
            lastDamagedAtRef.current = performance.now();
          }
          prevHpRef.current = mine.hp;

          const isReloading = Boolean(mine.flags & 32);
          if (isReloading && !prevServerReloadingRef.current && reloadDurationRef.current === 0) {
            startReloadAnim(mine.weaponId);
          } else if (!isReloading && prevServerReloadingRef.current) {
            reloadDurationRef.current = 0;
            reloadStartRef.current = 0;
            reloadProgRef.current = 0;
          }
          prevServerReloadingRef.current = isReloading;

          const serverSliding = Boolean(mine.flags & 4);
          const prevPos = localStateRef.current.pos;
          const authState: PlayerSimState = {
            ...localStateRef.current,
            pos: mine.pos,
            vel: mine.vel,
            hp: mine.hp,
            maxHp: mine.maxHp ?? localStateRef.current.maxHp,
            alive: Boolean(mine.flags & 1),
            crouching: Boolean(mine.flags & 2),
            sliding: serverSliding,
            slideTimer: serverSliding ? Math.max(0.24, localStateRef.current.slideTimer) : 0,
            slideCooldown: serverSliding ? 0 : Math.min(localStateRef.current.slideCooldown, 0.25),
            team: mine.flags & 8 ? 1 : 0,
            grounded: Boolean(mine.flags & 16),
            weaponId: mine.weaponId,
            activeSlot: mine.activeSlot,
            ammo: mine.ammo,
            nadesLeft: mine.nadesLeft ?? localStateRef.current.nadesLeft
          };
          const nextState = predRef.current.reconcile(
            authState,
            snap.ackSeq,
            MAPS[room.mapId],
            room.modifiers ?? DEFAULT_MATCH_MODIFIERS
          );
          const dx = prevPos.x - nextState.pos.x;
          const dy = prevPos.y - nextState.pos.y;
          const dz = prevPos.z - nextState.pos.z;
          // Smoothly absorb minor server reconciliation deltas so slides never visibly shiver
          if (Math.hypot(dx, dz) < 2.8 && Math.abs(dy) < 1.5) {
            camErrRef.current.x += dx;
            camErrRef.current.y += dy;
            camErrRef.current.z += dz;
          } else {
            camErrRef.current = { x: 0, y: 0, z: 0 };
          }
          localStateRef.current = nextState;
        }

        const nextMap = remoteTargetsRef.current;
        const nextIds = new Set<number>();
        const aliveRemotes: RemoteRosterEntry[] = [];
        for (const p of snap.players) {
          if (p.idHash === myIdHash || !Boolean(p.flags & 1)) continue;
          nextIds.add(p.idHash);
          nextMap.set(p.idHash, {
            x: p.pos.x,
            y: p.pos.y,
            z: p.pos.z,
            yaw: p.yaw,
            pitch: p.pitch,
            vx: p.vel.x,
            vz: p.vel.z,
            crouching: Boolean(p.flags & 2),
            sliding: Boolean(p.flags & 4)
          });
          aliveRemotes.push({
            idHash: p.idHash,
            team: p.flags & 8 ? 1 : 0,
            weaponId: p.weaponId,
            activeSlot: p.activeSlot
          });
        }
        for (const k of nextMap.keys()) {
          if (!nextIds.has(k)) nextMap.delete(k);
        }
        const rosterKey = aliveRemotes.map((r) => `${r.idHash}:${r.team}:${r.weaponId}:${r.activeSlot}`).join('|');
        if (rosterKey !== remoteRosterKeyRef.current) {
          remoteRosterKeyRef.current = rosterKey;
          setRemoteRoster(aliveRemotes);
        }

        const nMap = nadeTargetsRef.current;
        const seenNades = new Set<number>();
        for (const g of snap.grenades) {
          seenNades.add(g.id);
          nMap.set(g.id, g.pos);
        }
        for (const k of nMap.keys()) {
          if (!seenNades.has(k)) nMap.delete(k);
        }
        const nKey = snap.grenades.map((g) => g.id).join(',');
        if (nKey !== nadeIdsKeyRef.current) {
          nadeIdsKeyRef.current = nKey;
          setNadeList(snap.grenades);
        }
      }),
      netClient.on('hit', (evt) => {
        if (evt.attackerHash === myIdHash) {
          soundEngine.playHitmarker(evt.isHeadshot);
          lastHitRef.current = { headshot: evt.isHeadshot, at: performance.now() };
        }
      }),
      netClient.on('kill', (evt) => {
        if (evt.victimHash === myIdHash) {
          const killerMeta = room.players.find((pl) => pl.idHash === evt.killerHash);
          eliminatedByRef.current = {
            killer: killerMeta?.username ?? 'Enemy Operator',
            headshot: evt.isHeadshot,
            weaponCode: evt.weaponCode
          };
        }
      }),
      netClient.on('explosion', (pos) => {
        soundEngine.playExplosion();
        const nowPerf = performance.now();
        setExplosions((prev) => [...prev.slice(-8), { id: Math.random(), pos, createdAt: nowPerf, expiresAt: nowPerf + 880 }]);
        const pPos = localStateRef.current.pos;
        const dist = Math.hypot(pos.x - pPos.x, pos.y - pPos.y, pos.z - pPos.z);
        if (dist < 18) {
          shakeRef.current = Math.max(shakeRef.current, Math.max(0.05, (1 - dist / 18) * 0.28));
        }
      }),
      netClient.on('tracer', (t) => {
        if (!settings.video.fpBulletTracers) return;
        const nowPerf = performance.now();
        setTracers((prev) => [...prev.slice(-24), { id: Math.random(), ...t, createdAt: nowPerf, expiresAt: nowPerf + 150 }]);
        setImpacts((prev) => [...prev.slice(-18), { id: Math.random(), pos: t.to, createdAt: nowPerf, expiresAt: nowPerf + 3000 }]);
      })
    ];
    return () => unsubs.forEach((u) => u());
  }, [myIdHash, room.mapId, room.modifiers, room.players, settings.video.fpBulletTracers]);

  const accumRef = useRef(0);
  useFrame((state, delta) => {
    const dt = Math.min(0.05, delta);
    const nowPerf = performance.now();

    // Rolling FPS meter
    fpsFramesRef.current++;
    if (nowPerf - fpsWindowStartRef.current >= 500) {
      measuredFpsRef.current = Math.round((fpsFramesRef.current * 1000) / (nowPerf - fpsWindowStartRef.current));
      fpsFramesRef.current = 0;
      fpsWindowStartRef.current = nowPerf;
    }

    if (
      mouseDownRef.current &&
      !paused &&
      localStateRef.current.alive &&
      activeSlotRef.current === 0 &&
      (localStateRef.current.weaponId === 'ar' || localStateRef.current.weaponId === 'smg') &&
      document.pointerLockElement === gl.domElement
    ) {
      tryShootGun();
    }
    accumRef.current += dt;
    const map = MAPS[room.mapId];
    const kb = settings.keybinds;

    const wasSliding = localStateRef.current.sliding;
    while (accumRef.current >= 1 / 60) {
      accumRef.current -= 1 / 60;
      if (localStateRef.current.alive && !paused) {
        const keys = keysRef.current;
        const frame: PlayerInputFrame = {
          seq: ++seqRef.current,
          tick: seqRef.current,
          yaw: yawRef.current,
          pitch: pitchRef.current,
          forward: (keys.has(kb.forward) ? 1 : 0) - (keys.has(kb.backward) ? 1 : 0),
          strafe: (keys.has(kb.right) ? 1 : 0) - (keys.has(kb.left) ? 1 : 0),
          jump: keys.has(kb.jump),
          crouch: keys.has(kb.crouch),
          slide: keys.has(kb.slide),
          ads: adsRef.current,
          activeSlot: activeSlotRef.current
        };
        localStateRef.current = stepPlayerPhysics(localStateRef.current, frame, map, room.modifiers, 1 / 60);
        predRef.current.pushInput(frame);
        netClient.sendInput(frame);
      }
    }
    if (!wasSliding && localStateRef.current.sliding) {
      soundEngine.playSlide();
    }

    const p = localStateRef.current;
    const targetEyeY = p.sliding ? 0.90 : getPlayerEyeHeight(p);
    const eyeRate = p.sliding ? 20 : 13;
    smoothEyeYRef.current += (targetEyeY - smoothEyeYRef.current) * (1 - Math.exp(-eyeRate * dt));
    smoothSlideRollRef.current += ((p.sliding ? 1 : 0) - smoothSlideRollRef.current) * (1 - Math.exp(-16 * dt));
    const slideAmt = smoothSlideRollRef.current;

    const errDecay = Math.exp(-18 * dt);
    camErrRef.current.x *= errDecay;
    camErrRef.current.y *= errDecay;
    camErrRef.current.z *= errDecay;

    shakeRef.current = Math.max(0, shakeRef.current - dt * 0.72);
    const shakeX = shakeRef.current > 0 ? Math.sin(state.clock.elapsedTime * 55) * shakeRef.current * 0.14 : 0;
    const shakeY = shakeRef.current > 0 ? Math.cos(state.clock.elapsedTime * 68) * shakeRef.current * 0.16 : 0;

    let currentReloadProg = 0;
    if (reloadDurationRef.current > 0) {
      const elapsed = nowPerf - reloadStartRef.current;
      if (elapsed >= reloadDurationRef.current) {
        reloadDurationRef.current = 0;
        currentReloadProg = 0;
      } else {
        currentReloadProg = Math.max(0, Math.min(1, elapsed / reloadDurationRef.current));
      }
    }
    reloadProgRef.current = currentReloadProg;

    camera.position.set(
      p.pos.x + camErrRef.current.x + shakeX,
      p.pos.y + camErrRef.current.y + smoothEyeYRef.current + shakeY,
      p.pos.z + camErrRef.current.z
    );
    camera.rotation.order = 'YXZ';
    camera.rotation.y = yawRef.current;
    camera.rotation.x = pitchRef.current;
    camera.rotation.z = -0.012 * slideAmt;

    const persp = camera as THREE.PerspectiveCamera;
    const isScopedAds = adsRef.current && activeSlotRef.current === 0 && currentReloadProg === 0;
    const targetFov = isScopedAds ? WEAPONS[p.weaponId].adsFov : settings.video.fov + slideAmt * 9.5;
    if (Math.abs(persp.fov - targetFov) > 0.05) {
      persp.fov += (targetFov - persp.fov) * (1 - Math.exp(-16 * dt));
      persp.updateProjectionMatrix();
    }

    recoilRef.current = Math.max(0, recoilRef.current - dt * 0.65);
    const targetAds = isScopedAds ? 1 : 0;
    adsBlendRef.current += (targetAds - adsBlendRef.current) * (1 - Math.exp(-16 * dt));
    const adsBlend = adsBlendRef.current;

    if (muzzleGroupRef.current) {
      muzzleGroupRef.current.visible = nowPerf <= muzzleFlashUntilRef.current;
    }

    if (viewmodelRef.current) {
      const handSign = settings.general.leftHanded ? -1 : 1;
      const moveSpeed = Math.hypot(p.vel.x, p.vel.z);
      const swayAmp = (1 - adsBlend * 0.85) * (moveSpeed > 1 ? 0.0085 : 0.0012);
      const swayX = Math.sin(state.clock.elapsedTime * 6.5) * swayAmp;
      const swayY = Math.abs(Math.cos(state.clock.elapsedTime * 6.5)) * swayAmp;
      const reloadCurve = Math.sin(currentReloadProg * Math.PI);

      viewmodelRef.current.position.copy(camera.position);
      viewmodelRef.current.rotation.copy(camera.rotation);
      viewmodelRef.current.translateX(handSign * (0.24 * (1 - adsBlend)) + swayX - handSign * 0.032 * slideAmt);
      viewmodelRef.current.translateY(-0.21 * (1 - adsBlend) - 0.077 * adsBlend - swayY - 0.036 * slideAmt - 0.065 * reloadCurve);
      viewmodelRef.current.translateZ(-0.38 * (1 - adsBlend) - 0.22 * adsBlend + recoilRef.current * 0.45);
      viewmodelRef.current.rotateY(handSign * 0.055 * (1 - adsBlend));
      viewmodelRef.current.rotateZ(-0.20 * slideAmt * (1 - adsBlend) + handSign * 0.42 * reloadCurve);
      viewmodelRef.current.rotateX(recoilRef.current - 0.22 * reloadCurve);
    }

    // Only trigger light React sync when weapon/slot/alive changes or at 20 Hz for HUD
    const hideScope = adsRef.current && p.weaponId === 'sniper' && activeSlotRef.current === 0;
    const nextVmKey = `${p.weaponId}:${activeSlotRef.current}:${p.alive}:${hideScope}`;
    if (nextVmKey !== vmWeaponKey) {
      setVmWeaponKey(nextVmKey);
    }

    if (tracers.some((t) => t.expiresAt <= nowPerf)) {
      setTracers((prev) => prev.filter((t) => t.expiresAt > nowPerf));
    }
    if (explosions.some((ex) => ex.expiresAt <= nowPerf)) {
      setExplosions((prev) => prev.filter((ex) => ex.expiresAt > nowPerf));
    }
    if (impacts.some((im) => im.expiresAt <= nowPerf)) {
      setImpacts((prev) => prev.filter((im) => im.expiresAt > nowPerf));
    }

    if (nowPerf - lastHudSyncRef.current > 50) {
      lastHudSyncRef.current = nowPerf;
      setHudReloadStep(currentReloadProg > 0 ? Math.round(currentReloadProg * 20) / 20 : 0);

      const moveSpeed = Math.hypot(p.vel.x, p.vel.z);
      const crosshairSpreadPx =
        settings.crosshair.staticCrosshair
          ? 0
          : Math.min(18, moveSpeed * 1.1 + (!p.grounded ? 6 : 0) + recoilRef.current * 90);

      const activeNades = Array.from(nadeTargetsRef.current.entries()).map(([id, pos]) => ({ id, pos }));
      const nearbyNades = computeNearbyNadeIndicators(p.pos, yawRef.current, activeNades);
      if (pistolReloadUntilRef.current > 0 && nowPerf >= pistolReloadUntilRef.current) {
        localStateRef.current.pistolAmmo = PISTOL_SPEC.magSize;
        pistolReloadUntilRef.current = 0;
      }

      onHudUpdate({
        hp: p.hp,
        maxHp: p.maxHp,
        ammo: activeSlotRef.current === 3 ? (p.pistolAmmo ?? PISTOL_SPEC.magSize) : p.ammo,
        maxAmmo: activeSlotRef.current === 3 ? PISTOL_SPEC.magSize : WEAPONS[p.weaponId].magSize,
        pistolAmmo: p.pistolAmmo ?? PISTOL_SPEC.magSize,
        nadesLeft: p.nadesLeft,
        weaponId: p.weaponId,
        activeSlot: activeSlotRef.current,
        alive: p.alive,
        sliding: p.sliding,
        ads: adsRef.current,
        matchRemainingSec: matchRemainingSecRef.current,
        teamScores: teamScoresRef.current,
        reloadProgress: currentReloadProg,
        nearbyNades,
        fps: measuredFpsRef.current,
        pointerLocked: pointerLockedRef.current,
        crosshairSpreadPx,
        lastHit: lastHitRef.current && nowPerf - lastHitRef.current.at < 260 ? lastHitRef.current : undefined,
        recentlyDamaged: nowPerf - lastDamagedAtRef.current < 320,
        eliminatedBy: eliminatedByRef.current
      });
    }
  });

  const participantByHash = useMemo(() => {
    const m = new Map<number, LobbyRoomSummary['players'][number]>();
    for (const pl of room.players) m.set(pl.idHash, pl);
    return m;
  }, [room.players]);

  const localTeam = localStateRef.current.team;
  const hideViewmodelForSniperScope = adsRef.current && localStateRef.current.weaponId === 'sniper' && activeSlotRef.current === 0;

  return (
    <>
      <MapRenderer mapId={room.mapId} />

      {/* First-person weapon viewmodel + non-redundant procedural arms for weapons without embedded arms */}
      {localStateRef.current.alive && !hideViewmodelForSniperScope && (
        <group ref={viewmodelRef}>
          <WeaponMesh
            weaponId={localStateRef.current.weaponId}
            activeSlot={activeSlotRef.current}
            skinId={myEquippedSkins[localStateRef.current.weaponId]}
            sightColor={settings.video.sightColor}
            reloadProgress={hudReloadStep}
            lastShotAt={lastShotAtRef.current}
          />
          <group ref={muzzleGroupRef} visible={false}>
            <MuzzleFlash active weaponId={localStateRef.current.weaponId} />
          </group>
          {(activeSlotRef.current === 1 ||
            activeSlotRef.current === 2 ||
            (activeSlotRef.current === 0 && !PACK_WEAPONS[localStateRef.current.weaponId]?.includesFpsArms)) && (
            <FirstPersonArms
              activeSlot={activeSlotRef.current}
              weaponId={localStateRef.current.weaponId}
              leftHanded={settings.general.leftHanded}
              reloadProgress={hudReloadStep}
            />
          )}
        </group>
      )}

      {/* Smooth 60+fps Interpolated Remote Players with Enemy Rim Halo */}
      {remoteRoster.map((entry) => {
        const meta = participantByHash.get(entry.idHash);
        const isEnemy = room.mode === 'ffa' || entry.team !== localTeam;
        return (
          <RemotePlayerInterp
            key={entry.idHash}
            entry={entry}
            targetsMapRef={remoteTargetsRef}
            skinId={meta?.equippedSkins[entry.weaponId] ?? 'default_matte'}
            username={meta?.username}
            isEnemy={isEnemy}
            outlineMode={settings.video.enemyOutline}
          />
        );
      })}

      {/* Live Sculpted Frag Grenades w/ Pulsing Red Fuse Beacon */}
      {nadeList.map((g) => (
        <SculptedFragGrenade key={g.id} id={g.id} targetsRef={nadeTargetsRef} initialPos={g.pos} />
      ))}

      {/* Multi-Layered Frag Grenade Explosions */}
      {explosions.map((evt) => (
        <ExplosionEffect key={evt.id} evt={evt} />
      ))}

      {/* Fast Tapered Warm-White/Gold Bullet Tracers */}
      {tracers.map((t) => (
        <BulletTracerMesh key={t.id} tracer={t} />
      ))}

      {/* Zero-allocation Pooled 3D Brass Shell Casings */}
      <ShellCasingPool poolRef={casingsPoolRef} />

      {/* Bullet Impact Scorches + Sparks */}
      {impacts.map((im) => (
        <BulletImpactBurst key={im.id} impact={im} />
      ))}

      <EffectComposer>
        <Bloom intensity={0.38} luminanceThreshold={0.86} mipmapBlur />
      </EffectComposer>
    </>
  );
}

export function FirstPersonScene(props: FirstPersonSceneProps) {
  const settings = useSettingsStore((s) => s.settings);
  return (
    <div className="fixed inset-0 z-0">
      <Canvas
        shadows
        dpr={[1, Math.min(1.5, settings.video.resolutionScale)]}
        gl={{
          antialias: settings.video.antiAliasing,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.12
        }}
        camera={{ fov: settings.video.fov, near: 0.08, far: 400 }}
      >
        <MatchWorld {...props} />
      </Canvas>
    </div>
  );
}
