import {
  DEFAULT_MATCH_MODIFIERS,
  WEAPONS,
  getPlayerEyeHeight,
  stepPlayerPhysics,
  type ActiveSlot,
  type PlayerInputFrame,
  type PlayerSimState,
  type SnapshotPacket,
  type Vec3,
  type WeaponId
} from '@deadshot-oss/shared';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { MAPS } from '@deadshot-oss/shared';
import { soundEngine } from '../lib/audio.js';
import { useSettingsStore } from '../lib/settingsStore.js';
import { MapRenderer } from './maps/MapRenderer.js';
import { PredictionBuffer, netClient, type LobbyRoomSummary } from './netClient.js';
import { PlayerRig } from './PlayerRig.js';
import { FirstPersonArms, WeaponMesh } from './weapons/WeaponModels.js';

interface TracerLine {
  id: number;
  from: Vec3;
  to: Vec3;
  expiresAt: number;
}

interface ShellCasing {
  id: number;
  pos: [number, number, number];
  vel: [number, number, number];
  rot: [number, number, number];
  expiresAt: number;
}

interface BulletImpact {
  id: number;
  pos: Vec3;
  expiresAt: number;
}

interface FirstPersonSceneProps {
  room: LobbyRoomSummary;
  myUserId: string;
  myIdHash: number;
  myEquippedSkins: Record<WeaponId | 'spray', string>;
  paused: boolean;
  onHudUpdate: (hud: {
    hp: number;
    maxHp: number;
    ammo: number;
    maxAmmo: number;
    nadesLeft: number;
    weaponId: WeaponId;
    activeSlot: ActiveSlot;
    alive: boolean;
    sliding: boolean;
    ads: boolean;
    matchRemainingSec?: number;
    teamScores?: [number, number];
    reloadProgress?: number;
  }) => void;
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

  const [remotePlayers, setRemotePlayers] = useState<SnapshotPacket['players']>([]);
  const [grenades, setGrenades] = useState<SnapshotPacket['grenades']>([]);
  const [tracers, setTracers] = useState<TracerLine[]>([]);
  const [muzzleFlash, setMuzzleFlash] = useState(false);
  const [casings, setCasings] = useState<ShellCasing[]>([]);
  const [impacts, setImpacts] = useState<BulletImpact[]>([]);
  const [reloadProgress, setReloadProgress] = useState(0);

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
    nadesLeft: 2,
    reloadingUntil: 0
  });
  const viewmodelRef = useRef<THREE.Group>(null);
  const lastHudSyncRef = useRef(0);
  const muzzleFlashUntilRef = useRef(0);
  const reloadStartRef = useRef(0);
  const reloadDurationRef = useRef(0);
  const prevServerReloadingRef = useRef(false);
  const smoothEyeYRef = useRef(1.62);
  const smoothSlideRollRef = useRef(0);
  const matchRemainingSecRef = useRef(room.matchRemainingSec);
  const teamScoresRef = useRef<[number, number]>(room.teamScores);

  const startReloadAnim = (weaponId: WeaponId) => {
    const spec = WEAPONS[weaponId];
    const mult =
      room.modifiers.reloadSpeed === 'instant' ? 0.05 : room.modifiers.reloadSpeed === 'fast' ? 0.6 : 1.0;
    reloadStartRef.current = performance.now();
    reloadDurationRef.current = Math.max(120, spec.reloadSec * mult * 1000);
    adsRef.current = false;
    soundEngine.playReload();
  };

  const tryShootGun = () => {
    const p = localStateRef.current;
    if (!p.alive || activeSlotRef.current !== 0) return;
    const spec = WEAPONS[p.weaponId];
    const fireRateMult = room.modifiers.fireRateMult === 'very_fast' ? 1.8 : room.modifiers.fireRateMult === 'fast' ? 1.35 : 1.0;
    const intervalMs = 60_000 / (spec.rpm * fireRateMult);
    const now = performance.now();
    if (reloadDurationRef.current > 0 && now < reloadStartRef.current + reloadDurationRef.current) return;
    if (now - lastShotAtRef.current < intervalMs) return;
    if (!room.modifiers.infiniteAmmo && p.ammo <= 0) return;
    lastShotAtRef.current = now;
    muzzleFlashUntilRef.current = now + 55;
    setMuzzleFlash(true);
    // Eject tumbling 3D brass shell casing from right ejection port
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
      setCasings((prev) => [
        ...prev.slice(-10),
        {
          id: Math.random(),
          pos: [spawnPos.x, spawnPos.y, spawnPos.z],
          vel: [
            right.x * 2.1 * sign + (Math.random() - 0.5) * 0.4,
            1.6 + Math.random() * 0.6,
            right.z * 2.1 * sign + (Math.random() - 0.5) * 0.4
          ],
          rot: [Math.random() * 3, Math.random() * 3, Math.random() * 3],
          expiresAt: now + 700
        }
      ]);
    }
    netClient.sendFire(seqRef.current, yawRef.current, pitchRef.current, adsRef.current);
    soundEngine.playShot(spec.id);
    recoilRef.current = Math.min(0.18, recoilRef.current + spec.recoilPitchRad);
    pitchRef.current = Math.min(1.48, pitchRef.current + spec.recoilPitchRad * 0.5);
    if (!room.modifiers.infiniteAmmo) {
      p.ammo = Math.max(0, p.ammo - 1);
      if (p.ammo === 0) {
        startReloadAnim(spec.id);
      }
    }
  };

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
      if (e.button === 0) {
        mouseDownRef.current = false;
      }
      if (e.button === 2 && !settings.controls.toggleAds) {
        adsRef.current = false;
      }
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
      if (e.code === kb.weapon1) activeSlotRef.current = 0;
      else if (e.code === kb.knife) activeSlotRef.current = 1;
      else if (e.code === kb.frag || e.code === kb.fragAlt) {
        if (activeSlotRef.current !== 2) activeSlotRef.current = 2;
        else if (localStateRef.current.nadesLeft > 0) netClient.sendJson({ type: 'throw_nade' });
      } else if (e.code === kb.reload && localStateRef.current.alive) {
        const p = localStateRef.current;
        if (p.ammo < WEAPONS[p.weaponId].magSize && reloadDurationRef.current === 0) {
          startReloadAnim(p.weaponId);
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
        adsRef.current = false;
        recoilRef.current = 0;
        reloadStartRef.current = 0;
        reloadDurationRef.current = 0;
        prevServerReloadingRef.current = false;
        smoothEyeYRef.current = 1.62;
        smoothSlideRollRef.current = 0;
        setReloadProgress(0);
        predRef.current.clear();
      }),
      netClient.on('snapshot', (snap) => {
        if (snap.matchRemainingSec !== undefined) matchRemainingSecRef.current = snap.matchRemainingSec;
        if (snap.teamScores !== undefined) teamScoresRef.current = snap.teamScores;
        const mine = snap.players.find((p) => p.idHash === myIdHash);
        if (mine) {
          const isReloading = Boolean(mine.flags & 32);
          if (isReloading && !prevServerReloadingRef.current && reloadDurationRef.current === 0) {
            startReloadAnim(mine.weaponId);
          } else if (!isReloading && prevServerReloadingRef.current) {
            reloadDurationRef.current = 0;
            reloadStartRef.current = 0;
            setReloadProgress(0);
          }
          prevServerReloadingRef.current = isReloading;

          const authState: PlayerSimState = {
            ...localStateRef.current,
            pos: mine.pos,
            vel: mine.vel,
            hp: mine.hp,
            maxHp: mine.maxHp ?? localStateRef.current.maxHp,
            alive: Boolean(mine.flags & 1),
            crouching: Boolean(mine.flags & 2),
            sliding: Boolean(mine.flags & 4),
            team: mine.flags & 8 ? 1 : 0,
            grounded: Boolean(mine.flags & 16),
            weaponId: mine.weaponId,
            activeSlot: mine.activeSlot,
            ammo: mine.ammo,
            nadesLeft: mine.nadesLeft ?? localStateRef.current.nadesLeft
          };
          localStateRef.current = predRef.current.reconcile(
            authState,
            snap.ackSeq,
            MAPS[room.mapId],
            room.modifiers ?? DEFAULT_MATCH_MODIFIERS
          );
        }
        setRemotePlayers(snap.players.filter((p) => p.idHash !== myIdHash && Boolean(p.flags & 1)));
        setGrenades(snap.grenades);
      }),
      netClient.on('hit', (evt) => {
        if (evt.attackerHash === myIdHash) {
          soundEngine.playHitmarker(evt.isHeadshot);
        }
      }),
      netClient.on('explosion', () => {
        soundEngine.playExplosion();
      }),
      netClient.on('tracer', (t) => {
        if (!settings.video.fpBulletTracers) return;
        const nowPerf = performance.now();
        setTracers((prev) => [...prev.slice(-24), { id: Math.random(), ...t, expiresAt: nowPerf + 140 }]);
        setImpacts((prev) => [...prev.slice(-18), { id: Math.random(), pos: t.to, expiresAt: nowPerf + 3500 }]);
      })
    ];
    return () => unsubs.forEach((u) => u());
  }, [myIdHash, room.mapId, room.modifiers, settings.video.fpBulletTracers]);

  // Fixed 60 Hz client step + auto-fire + camera/viewmodel update
  const accumRef = useRef(0);
  useFrame((state, delta) => {
    const dt = Math.min(0.05, delta);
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
        if (frame.slide && !localStateRef.current.sliding && localStateRef.current.grounded) {
          soundEngine.playSlide();
        }
        localStateRef.current = stepPlayerPhysics(localStateRef.current, frame, map, room.modifiers, 1 / 60);
        predRef.current.pushInput(frame);
        netClient.sendInput(frame);
      }
    }

    // Camera sync, smooth crouch/slide transition, camera roll & FOV rush
    const p = localStateRef.current;
    const nowPerf = performance.now();
    const targetEyeY = getPlayerEyeHeight(p);
    smoothEyeYRef.current += (targetEyeY - smoothEyeYRef.current) * Math.min(1, dt * 15);
    smoothSlideRollRef.current += ((p.sliding ? 1 : 0) - smoothSlideRollRef.current) * Math.min(1, dt * 14);
    const slideAmt = smoothSlideRollRef.current;

    let currentReloadProg = 0;
    if (reloadDurationRef.current > 0) {
      const elapsed = nowPerf - reloadStartRef.current;
      if (elapsed >= reloadDurationRef.current) {
        reloadDurationRef.current = 0;
        currentReloadProg = 0;
      } else {
        currentReloadProg = Math.max(0, Math.min(1, elapsed / reloadDurationRef.current));
      }
      setReloadProgress(currentReloadProg);
    } else if (reloadProgress > 0) {
      setReloadProgress(0);
    }

    camera.position.set(p.pos.x, p.pos.y + smoothEyeYRef.current, p.pos.z);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = yawRef.current;
    camera.rotation.x = pitchRef.current;
    camera.rotation.z = -0.105 * slideAmt;

    const persp = camera as THREE.PerspectiveCamera;
    const isScopedAds = adsRef.current && activeSlotRef.current === 0 && currentReloadProg === 0;
    const targetFov = isScopedAds ? WEAPONS[p.weaponId].adsFov : settings.video.fov + slideAmt * 6.5;
    if (Math.abs(persp.fov - targetFov) > 0.05) {
      persp.fov += (targetFov - persp.fov) * Math.min(1, dt * 14);
      persp.updateProjectionMatrix();
    }

    // Viewmodel positioning attached to camera w/ smooth ADS, slide cant & reload animation
    recoilRef.current = Math.max(0, recoilRef.current - dt * 0.65);
    const targetAds = isScopedAds ? 1 : 0;
    adsBlendRef.current += (targetAds - adsBlendRef.current) * Math.min(1, dt * 16);
    const adsBlend = adsBlendRef.current;

    if (viewmodelRef.current) {
      const handSign = settings.general.leftHanded ? -1 : 1;
      const moveSpeed = Math.hypot(p.vel.x, p.vel.z);
      const swayAmp = (1 - adsBlend * 0.85) * (moveSpeed > 1 ? 0.009 : 0.0012);
      const swayX = Math.sin(state.clock.elapsedTime * 6.5) * swayAmp;
      const swayY = Math.abs(Math.cos(state.clock.elapsedTime * 6.5)) * swayAmp;
      const reloadCurve = Math.sin(currentReloadProg * Math.PI);

      viewmodelRef.current.position.copy(camera.position);
      viewmodelRef.current.rotation.copy(camera.rotation);
      viewmodelRef.current.translateX(handSign * (0.24 * (1 - adsBlend)) + swayX - handSign * 0.04 * slideAmt);
      viewmodelRef.current.translateY(-0.21 * (1 - adsBlend) - 0.077 * adsBlend - swayY - 0.04 * slideAmt - 0.065 * reloadCurve);
      viewmodelRef.current.translateZ(-0.38 * (1 - adsBlend) - 0.22 * adsBlend + recoilRef.current * 0.45);
      viewmodelRef.current.rotateY(handSign * 0.055 * (1 - adsBlend));
      viewmodelRef.current.rotateZ(-0.28 * slideAmt * (1 - adsBlend) + handSign * 0.42 * reloadCurve);
      viewmodelRef.current.rotateX(recoilRef.current - 0.22 * reloadCurve);
    }

    // Expire tracers, muzzle flash, tumbling brass casings & wall impacts
    if (muzzleFlash && nowPerf > muzzleFlashUntilRef.current) {
      setMuzzleFlash(false);
    }
    if (tracers.some((t) => t.expiresAt <= nowPerf)) {
      setTracers((prev) => prev.filter((t) => t.expiresAt > nowPerf));
    }
    if (casings.length > 0) {
      setCasings((prev) =>
        prev
          .filter((c) => c.expiresAt > nowPerf)
          .map((c) => ({
            ...c,
            pos: [c.pos[0] + c.vel[0] * dt, c.pos[1] + c.vel[1] * dt, c.pos[2] + c.vel[2] * dt],
            vel: [c.vel[0], c.vel[1] - 9.8 * dt, c.vel[2]],
            rot: [c.rot[0] + dt * 18, c.rot[1] + dt * 14, c.rot[2] + dt * 22]
          }))
      );
    }
    if (impacts.some((im) => im.expiresAt <= nowPerf)) {
      setImpacts((prev) => prev.filter((im) => im.expiresAt > nowPerf));
    }

    // Throttle HUD React updates (~20 Hz)
    if (nowPerf - lastHudSyncRef.current > 50) {
      lastHudSyncRef.current = nowPerf;
      onHudUpdate({
        hp: p.hp,
        maxHp: p.maxHp,
        ammo: p.ammo,
        maxAmmo: WEAPONS[p.weaponId].magSize,
        nadesLeft: p.nadesLeft,
        weaponId: p.weaponId,
        activeSlot: activeSlotRef.current,
        alive: p.alive,
        sliding: p.sliding,
        ads: adsRef.current,
        matchRemainingSec: matchRemainingSecRef.current,
        teamScores: teamScoresRef.current,
        reloadProgress: currentReloadProg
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

      {/* First-person weapon viewmodel + tactical operator arms */}
      {localStateRef.current.alive && !hideViewmodelForSniperScope && (
        <group ref={viewmodelRef}>
          <WeaponMesh
            weaponId={localStateRef.current.weaponId}
            activeSlot={activeSlotRef.current}
            skinId={myEquippedSkins[localStateRef.current.weaponId]}
            sightColor={settings.video.sightColor}
            muzzleFlash={muzzleFlash}
            reloadProgress={reloadProgress}
          />
          <FirstPersonArms
            activeSlot={activeSlotRef.current}
            leftHanded={settings.general.leftHanded}
            reloadProgress={reloadProgress}
          />
        </group>
      )}

      {/* Remote Players */}
      {remotePlayers.map((rp) => {
        const meta = participantByHash.get(rp.idHash);
        const rpTeam = rp.flags & 8 ? 1 : 0;
        const isEnemy = room.mode === 'ffa' || rpTeam !== localTeam;
        return (
          <PlayerRig
            key={rp.idHash}
            position={[rp.pos.x, rp.pos.y, rp.pos.z]}
            yaw={rp.yaw}
            pitch={rp.pitch}
            team={rpTeam}
            weaponId={rp.weaponId}
            activeSlot={rp.activeSlot}
            skinId={meta?.equippedSkins[rp.weaponId] ?? `default_${rp.weaponId}`}
            username={meta?.username}
            isEnemy={isEnemy}
            outlineMode={settings.video.enemyOutline}
            crouching={Boolean(rp.flags & 2)}
            sliding={Boolean(rp.flags & 4)}
          />
        );
      })}

      {/* Live Frag Grenades */}
      {grenades.map((g) => (
        <mesh key={g.id} position={[g.pos.x, g.pos.y, g.pos.z]} castShadow>
          <sphereGeometry args={[0.14, 10, 10]} />
          <meshStandardMaterial color="#84cc16" emissive="#4d7c0f" emissiveIntensity={0.6} />
        </mesh>
      ))}

      {/* Bullet Tracers */}
      {tracers.map((t) => {
        const mid: [number, number, number] = [(t.from.x + t.to.x) / 2, (t.from.y + t.to.y) / 2, (t.from.z + t.to.z) / 2];
        const len = Math.hypot(t.to.x - t.from.x, t.to.y - t.from.y, t.to.z - t.from.z);
        const q = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(t.to.x - t.from.x, t.to.y - t.from.y, t.to.z - t.from.z).normalize()
        );
        return (
          <mesh key={t.id} position={mid} quaternion={q}>
            <cylinderGeometry args={[0.015, 0.015, len, 6]} />
            <meshBasicMaterial color="#fde047" transparent opacity={0.85} />
          </mesh>
        );
      })}

      {/* Tumbling 3D Brass Shell Casings */}
      {casings.map((c) => (
        <mesh key={c.id} position={c.pos} rotation={c.rot}>
          <cylinderGeometry args={[0.009, 0.009, 0.036, 8]} />
          <meshStandardMaterial color="#f59e0b" metalness={0.92} roughness={0.22} />
        </mesh>
      ))}

      {/* Bullet Impact Marks */}
      {impacts.map((im) => (
        <mesh key={im.id} position={[im.pos.x, im.pos.y, im.pos.z]}>
          <sphereGeometry args={[0.045, 6, 6]} />
          <meshBasicMaterial color="#1f2937" />
        </mesh>
      ))}

      <EffectComposer>
        <Bloom intensity={0.45} luminanceThreshold={0.85} mipmapBlur />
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
