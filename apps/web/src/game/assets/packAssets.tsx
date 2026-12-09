import type { ActiveSlot, WeaponId } from '@rift/shared';
import { useFrame, useLoader } from '@react-three/fiber';
import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

const texLoader = typeof THREE.TextureLoader === 'function' ? new THREE.TextureLoader() : null;
const texCache = new Map<string, THREE.Texture>();

export function loadCachedTex(url: string, isColor = false): THREE.Texture | null {
  if (
    !texLoader ||
    typeof document === 'undefined' ||
    (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent))
  ) {
    return null;
  }
  const key = `${url}|${isColor ? 'srgb' : 'lin'}`;
  const hit = texCache.get(key);
  if (hit) return hit;
  const tex = texLoader.load(url);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  texCache.set(key, tex);
  return tex;
}

export interface PbrBindingRule {
  match: string;
  map?: string;
  normalMap?: string;
  roughnessMap?: string;
  metalnessMap?: string;
  aoMap?: string;
  emissiveMap?: string;
  alphaMap?: string;
  roughness?: number;
  metalness?: number;
  emissive?: string;
  emissiveIntensity?: number;
  transparent?: boolean;
  hide?: boolean;
}

export function applyPbrBindings(root: THREE.Object3D, rules: PbrBindingRule[], castAndReceive = true) {
  root.traverse((obj) => {
    const anyObj = obj as THREE.Mesh;
    if (!anyObj.isMesh) return;
    const meshName = (obj.name || '').toLowerCase();
    const mats = Array.isArray(anyObj.material) ? anyObj.material : [anyObj.material];
    const nextMats = mats.map((srcMat) => {
      if (!srcMat) return srcMat;
      const matName = (srcMat.name || '').toLowerCase();
      const rule = rules.find((r) => matName.includes(r.match) || meshName.includes(r.match));
      if (rule?.hide) {
        obj.visible = false;
        return srcMat;
      }

      const existing = srcMat as THREE.MeshStandardMaterial & THREE.MeshPhongMaterial;
      const map = rule?.map ? loadCachedTex(rule.map, true) : existing.map ?? null;
      const normalMap = rule?.normalMap ? loadCachedTex(rule.normalMap, false) : existing.normalMap ?? null;
      const roughnessMap = rule?.roughnessMap ? loadCachedTex(rule.roughnessMap, false) : existing.roughnessMap ?? null;
      const metalnessMap = rule?.metalnessMap ? loadCachedTex(rule.metalnessMap, false) : existing.metalnessMap ?? null;
      const aoMap = rule?.aoMap ? loadCachedTex(rule.aoMap, false) : existing.aoMap ?? null;
      const emissiveMap = rule?.emissiveMap ? loadCachedTex(rule.emissiveMap, true) : existing.emissiveMap ?? null;
      const alphaMap = rule?.alphaMap ? loadCachedTex(rule.alphaMap, false) : existing.alphaMap ?? null;

      if (aoMap && anyObj.geometry && !anyObj.geometry.attributes.uv1 && anyObj.geometry.attributes.uv) {
        anyObj.geometry.setAttribute('uv1', anyObj.geometry.attributes.uv);
      }

      const std = new THREE.MeshStandardMaterial({
        name: srcMat.name,
        color: map ? '#ffffff' : existing.color ?? '#cbd5e1',
        map,
        normalMap,
        roughnessMap,
        metalnessMap,
        aoMap,
        aoMapIntensity: aoMap ? 0.85 : 0,
        emissiveMap,
        emissive: rule?.emissive ? new THREE.Color(rule.emissive) : existing.emissive ?? new THREE.Color(0x000000),
        emissiveIntensity: rule?.emissiveIntensity ?? 1,
        alphaMap,
        transparent: Boolean(rule?.transparent || alphaMap),
        depthWrite: rule?.transparent ? false : true,
        roughness: rule?.roughness ?? (roughnessMap ? 0.88 : 0.56),
        metalness: rule?.metalness ?? (metalnessMap ? 0.9 : 0.25),
        side: THREE.DoubleSide
      });
      return std;
    });

    anyObj.material = Array.isArray(anyObj.material) ? nextMats : nextMats[0];
    if (castAndReceive) {
      anyObj.castShadow = true;
      anyObj.receiveShadow = true;
    }
  });
}

export interface CharacterModelConfig {
  url: string;
  format: 'glb' | 'fbx';
  /** Computed multiplier normalized dynamically from bounding box height if autoTargetHeight is set */
  targetHeight: number;
  rotY: number;
  rotX?: number;
  rules: PbrBindingRule[];
}

export const PACK_CHARACTERS: Record<WeaponId, CharacterModelConfig> = {
  ar: {
    url: '/assets/packs/characters/ar.glb',
    format: 'glb',
    targetHeight: 1.76,
    rotY: Math.PI / 2,
    rules: []
  },
  smg: {
    url: '/assets/packs/characters/smg.glb',
    format: 'glb',
    targetHeight: 1.74,
    rotY: Math.PI,
    rules: []
  },
  sniper: {
    url: '/assets/packs/characters/sniper.glb',
    format: 'glb',
    targetHeight: 1.76,
    rotY: Math.PI,
    rules: []
  },
  shotgun: {
    url: '/assets/packs/characters/shotgun/shotgun.fbx',
    format: 'fbx',
    targetHeight: 1.78,
    rotY: Math.PI,
    rules: [
      {
        match: 'thug1',
        map: '/assets/packs/characters/shotgun/thug1Color.webp',
        normalMap: '/assets/packs/characters/shotgun/thug1Normal.webp',
        roughness: 0.72,
        metalness: 0.12
      },
      {
        match: 'pistol3rd',
        hide: true
      }
    ]
  }
};

function autoNormalizeCharacter(root: THREE.Object3D, targetHeight: number): { scale: number; liftY: number } {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);
  const rawH = Math.max(0.01, size.y);
  const scale = targetHeight / rawH;
  const liftY = -box.min.y * scale;
  return { scale, liftY };
}

function CharacterGlbInner({ cfg, isMoving }: { cfg: CharacterModelConfig; isMoving: boolean }) {
  const gltf = useLoader(GLTFLoader, cfg.url);
  const groupRef = useRef<THREE.Group>(null);
  const { cloned, scale, liftY } = useMemo(() => {
    const c = cloneSkinned(gltf.scene);
    c.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    const norm = autoNormalizeCharacter(c, cfg.targetHeight);
    return { cloned: c, ...norm };
  }, [gltf, cfg.targetHeight]);

  useFrame((state) => {
    if (!groupRef.current) return;
    const t = state.clock.elapsedTime;
    if (isMoving) {
      groupRef.current.position.y = Math.abs(Math.sin(t * 10)) * 0.04;
      groupRef.current.rotation.z = Math.sin(t * 10) * 0.035;
    } else {
      groupRef.current.position.y = Math.sin(t * 2.2) * 0.008;
      groupRef.current.rotation.z = 0;
    }
  });

  return (
    <group ref={groupRef}>
      <group position={[0, liftY, 0]} rotation={[cfg.rotX ?? 0, cfg.rotY, 0]} scale={[scale, scale, scale]}>
        <primitive object={cloned} />
      </group>
    </group>
  );
}

function CharacterFbxInner({ cfg, isMoving }: { cfg: CharacterModelConfig; isMoving: boolean }) {
  const fbx = useLoader(FBXLoader, cfg.url);
  const groupRef = useRef<THREE.Group>(null);

  const { cloned, scale, liftY, mixer, idleAction } = useMemo(() => {
    const c = cloneSkinned(fbx);
    applyPbrBindings(c, cfg.rules, true);

    // Cinema4D FBX rigs (e.g. thug1.fbx) export default bone transforms out of alignment with
    // boneInverses; calling skeleton.pose() snaps every skinned bone cleanly to its zero-distortion A-pose.
    c.traverse((obj) => {
      const sk = obj as THREE.SkinnedMesh;
      if (sk.isSkinnedMesh && sk.skeleton) {
        sk.skeleton.pose();
      }
    });
    c.updateMatrixWorld(true);

    const mx = new THREE.AnimationMixer(c);
    const anims = (fbx as unknown as { animations?: THREE.AnimationClip[] }).animations ?? [];
    let iAct: THREE.AnimationAction | undefined;
    if (anims[0] && !anims[0].name.toLowerCase().includes('cinema_4d')) {
      iAct = mx.clipAction(anims[0]);
      iAct.play();
      mx.update(0.1);
      c.updateMatrixWorld(true);
    }

    const norm = autoNormalizeCharacter(c, cfg.targetHeight);
    return { cloned: c, ...norm, mixer: mx, idleAction: iAct };
  }, [fbx, cfg]);

  useEffect(() => {
    idleAction?.reset().play();
    return () => {
      mixer.stopAllAction();
    };
  }, [mixer, idleAction]);

  useFrame((state, delta) => {
    mixer.update(Math.min(0.05, delta));
    if (groupRef.current) {
      const t = state.clock.elapsedTime;
      groupRef.current.position.y = isMoving ? Math.abs(Math.sin(t * 10)) * 0.04 : 0;
      groupRef.current.rotation.z = isMoving ? Math.sin(t * 10) * 0.035 : 0;
    }
  });

  return (
    <group ref={groupRef}>
      <group position={[0, liftY, 0]} rotation={[cfg.rotX ?? 0, cfg.rotY, 0]} scale={[scale, scale, scale]}>
        <primitive object={cloned} />
      </group>
    </group>
  );
}

export function PackCharacterModel({ weaponId, isMoving }: { weaponId: WeaponId; isMoving: boolean }) {
  const cfg = PACK_CHARACTERS[weaponId];
  return cfg.format === 'glb' ? <CharacterGlbInner cfg={cfg} isMoving={isMoving} /> : <CharacterFbxInner cfg={cfg} isMoving={isMoving} />;
}

/** First-person rigged/textured weapon + arm asset configs calibrated for crisp viewmodel framing */
export interface PackWeaponConfig {
  id: WeaponId | 'pistol' | 'frag';
  url: string;
  format: 'glb' | 'fbx';
  includesFpsArms: boolean;
  scale: number;
  position: [number, number, number];
  rotation: [number, number, number];
  rules: PbrBindingRule[];
}

export const PACK_WEAPONS: Record<WeaponId | 'pistol' | 'frag', PackWeaponConfig> = {
  ar: {
    id: 'ar',
    url: '/assets/packs/weapons/ar/ar.fbx',
    format: 'fbx',
    includesFpsArms: false,
    scale: 0.0085,
    position: [-0.02, -0.025, -0.11],
    rotation: [0, Math.PI, 0],
    rules: [
      {
        match: 'arm',
        hide: true
      },
      {
        match: 'carbine',
        map: '/assets/packs/weapons/ar/carbineColor.webp',
        normalMap: '/assets/packs/weapons/ar/carbineNormal.webp',
        metalnessMap: '/assets/packs/weapons/ar/carbineMetallic.webp',
        aoMap: '/assets/packs/weapons/ar/carbineAo.webp',
        roughness: 0.4,
        metalness: 0.72
      },
      {
        match: 'lens',
        map: '/assets/packs/weapons/ar/redDot.png',
        emissiveMap: '/assets/packs/weapons/ar/redDot.png',
        emissive: '#ef4444',
        emissiveIntensity: 1.8,
        transparent: true
      }
    ]
  },
  smg: {
    id: 'smg',
    url: '/assets/packs/weapons/smg/smg.fbx',
    format: 'fbx',
    includesFpsArms: false,
    scale: 0.00165,
    position: [0, -0.015, -0.15],
    rotation: [0, Math.PI, 0],
    rules: [
      {
        match: 'body',
        map: '/assets/packs/weapons/smg/Body_Base_color.webp',
        normalMap: '/assets/packs/weapons/smg/Body_Normal_OpenGL.webp',
        roughnessMap: '/assets/packs/weapons/smg/Body_Roughness.webp',
        metalnessMap: '/assets/packs/weapons/smg/Body_Metallic.webp',
        aoMap: '/assets/packs/weapons/smg/Body_Mixed_AO.webp',
        emissiveMap: '/assets/packs/weapons/smg/Body_Emissive.webp',
        emissive: '#22d3ee',
        emissiveIntensity: 0.9
      },
      {
        match: 'clip',
        map: '/assets/packs/weapons/smg/Clip_Base_color.webp',
        normalMap: '/assets/packs/weapons/smg/Clip_Normal_OpenGL.webp',
        roughnessMap: '/assets/packs/weapons/smg/Clip_Roughness.webp',
        metalnessMap: '/assets/packs/weapons/smg/Clip_Metallic.webp',
        aoMap: '/assets/packs/weapons/smg/Clip_Mixed_AO.webp'
      },
      {
        match: 'handle',
        map: '/assets/packs/weapons/smg/Handle_Base_color.webp',
        normalMap: '/assets/packs/weapons/smg/Handle_Normal_OpenGL.webp',
        roughnessMap: '/assets/packs/weapons/smg/Handle_Roughness.webp',
        metalnessMap: '/assets/packs/weapons/smg/Handle_Metallic.webp',
        aoMap: '/assets/packs/weapons/smg/Handle_Mixed_AO.webp'
      },
      {
        match: 'scope',
        map: '/assets/packs/weapons/smg/Scope_Base_color.webp',
        normalMap: '/assets/packs/weapons/smg/Body_Normal_OpenGL.webp',
        roughnessMap: '/assets/packs/weapons/smg/Scope_Roughness.webp',
        metalnessMap: '/assets/packs/weapons/smg/Scope_Metallic.webp',
        aoMap: '/assets/packs/weapons/smg/Scope_Mixed_AO.webp',
        emissiveMap: '/assets/packs/weapons/smg/Scope_Emissive.webp',
        alphaMap: '/assets/packs/weapons/smg/Scope_Opacity.png',
        emissive: '#38bdf8',
        emissiveIntensity: 1.5
      },
      {
        match: 'stock',
        map: '/assets/packs/weapons/smg/Stock_Base_color.webp',
        normalMap: '/assets/packs/weapons/smg/Stock_Normal_OpenGL.webp',
        roughnessMap: '/assets/packs/weapons/smg/Stock_Roughness.webp',
        metalnessMap: '/assets/packs/weapons/smg/Stock_Metallic.webp',
        aoMap: '/assets/packs/weapons/smg/Stock_Mixed_AO.webp'
      }
    ]
  },
  sniper: {
    id: 'sniper',
    url: '/assets/packs/weapons/sniper/sniper.fbx',
    format: 'fbx',
    includesFpsArms: false,
    scale: 0.0085,
    position: [-0.015, -0.02, -0.10],
    rotation: [0, Math.PI, 0],
    rules: [
      {
        match: 'arm',
        hide: true
      },
      {
        match: 'sniper',
        map: '/assets/packs/weapons/sniper/sniperColor.webp',
        normalMap: '/assets/packs/weapons/sniper/sniperNormal.webp',
        roughnessMap: '/assets/packs/weapons/sniper/sniperRoughness.webp',
        metalnessMap: '/assets/packs/weapons/sniper/sniperMetallic.webp',
        aoMap: '/assets/packs/weapons/sniper/sniperAO.webp'
      },
      {
        match: 'glass',
        map: '/assets/packs/weapons/sniper/lens.png',
        emissiveMap: '/assets/packs/weapons/sniper/lens.png',
        emissive: '#38bdf8',
        emissiveIntensity: 0.45,
        transparent: true,
        roughness: 0.12,
        metalness: 0.85
      }
    ]
  },
  shotgun: {
    id: 'shotgun',
    url: '/assets/packs/weapons/shotgun.glb',
    format: 'glb',
    includesFpsArms: true,
    scale: 1.05,
    position: [-0.02, 0.08, 0.04],
    rotation: [0.02, -0.04, 0],
    rules: []
  },
  pistol: {
    id: 'pistol',
    url: '/assets/packs/weapons/pistol/pistol.fbx',
    format: 'fbx',
    includesFpsArms: true,
    scale: 0.00022,
    position: [-0.03, -0.62, 0.19],
    rotation: [0, Math.PI, 0],
    rules: [
      { match: 'shape_', hide: true },
      { match: '__default', hide: true },
      { match: 'crosshair', hide: true },
      {
        match: 'v_l_skin',
        map: '/assets/packs/weapons/pistol/glove_hardknuckle_Base_color.webp',
        roughness: 0.72,
        metalness: 0.05
      },
      {
        match: 'colt',
        map: '/assets/packs/weapons/pistol/Material.007_Base_color.webp',
        normalMap: '/assets/packs/weapons/pistol/Material.007_Normal_OpenGL.webp',
        roughnessMap: '/assets/packs/weapons/pistol/Material.007_Roughness.webp',
        metalnessMap: '/assets/packs/weapons/pistol/Material.007_Metallic.webp',
        aoMap: '/assets/packs/weapons/pistol/Material.007_Mixed_AO.webp'
      },
      {
        match: 'glove_hardknuckle',
        map: '/assets/packs/weapons/pistol/glove_hardknuckle_Base_color.webp',
        normalMap: '/assets/packs/weapons/pistol/glove_hardknuckle_Normal_OpenGL.webp',
        metalnessMap: '/assets/packs/weapons/pistol/glove_hardknuckle_Metallic.webp',
        roughness: 0.62
      },
      {
        match: 'sleeve_st6_generalist',
        map: '/assets/packs/weapons/pistol/sleeve_st6_generalist_Base_color.webp',
        normalMap: '/assets/packs/weapons/pistol/sleeve_st6_generalist_Normal_OpenGL.webp',
        metalnessMap: '/assets/packs/weapons/pistol/sleeve_st6_generalist_Metallic.webp',
        roughness: 0.78
      }
    ]
  },
  frag: {
    id: 'frag',
    url: '/assets/packs/weapons/grenade/grenade.fbx',
    format: 'fbx',
    includesFpsArms: false,
    scale: 0.0082,
    position: [0, -0.02, -0.11],
    rotation: [0, 0, 0],
    rules: [
      {
        match: 'default',
        map: '/assets/packs/weapons/grenade/grenadeColor.webp',
        normalMap: '/assets/packs/weapons/grenade/grenadeNormal.webp',
        aoMap: '/assets/packs/weapons/grenade/grenadeAo.webp',
        roughnessMap: '/assets/packs/weapons/grenade/grenadeSpecular.webp',
        metalness: 0.35,
        roughness: 0.55
      }
    ]
  }
};

function WeaponFbxInner({
  cfg,
  skinColorTint,
  isReloading,
  lastShotAt
}: {
  cfg: PackWeaponConfig;
  skinColorTint?: string;
  isReloading: boolean;
  lastShotAt: number;
}) {
  const fbx = useLoader(FBXLoader, cfg.url);

  const { cloned, mixer, idleAction, shootAction, reloadAction } = useMemo(() => {
    const c = cloneSkinned(fbx);
    applyPbrBindings(c, cfg.rules, true);

    if (skinColorTint) {
      c.traverse((obj) => {
        const m = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (m && !m.name.toLowerCase().includes('arm') && !m.name.toLowerCase().includes('sleeve') && !m.name.toLowerCase().includes('glove') && !m.name.toLowerCase().includes('lens') && !m.name.toLowerCase().includes('glass')) {
          m.color.lerp(new THREE.Color(skinColorTint), 0.38);
        }
      });
    }

    const mx = new THREE.AnimationMixer(c);
    const anims = (fbx as unknown as { animations?: THREE.AnimationClip[] }).animations ?? [];
    let iAct: THREE.AnimationAction | undefined;
    let sAct: THREE.AnimationAction | undefined;
    let rAct: THREE.AnimationAction | undefined;

    if (cfg.id === 'pistol') {
      for (const clip of anims) {
        const lower = clip.name.toLowerCase();
        if (lower.includes('idle')) iAct = mx.clipAction(clip);
        else if (lower.includes('shoot')) sAct = mx.clipAction(clip);
        else if (lower.includes('reload')) rAct = mx.clipAction(clip);
      }
    } else if (anims[0] && (cfg.id === 'ar' || cfg.id === 'sniper')) {
      const clip = anims[0];
      const fps = 30;
      const idleStart = cfg.id === 'ar' ? 178 : 164;
      const idleEnd = cfg.id === 'ar' ? 194 : 178;
      const reloadStart = cfg.id === 'ar' ? 128 : 98;
      const reloadEnd = cfg.id === 'ar' ? 174 : 132;
      iAct = mx.clipAction(THREE.AnimationUtils.subclip(clip, 'IdlePose', idleStart, idleEnd, fps));
      rAct = mx.clipAction(THREE.AnimationUtils.subclip(clip, 'Reload', reloadStart, reloadEnd, fps));
    }

    if (sAct) sAct.setLoop(THREE.LoopOnce, 1);
    if (rAct) rAct.setLoop(THREE.LoopOnce, 1);
    return { cloned: c, mixer: mx, idleAction: iAct, shootAction: sAct, reloadAction: rAct };
  }, [fbx, cfg, skinColorTint]);

  const prevShotRef = useRef(lastShotAt);
  const prevReloadRef = useRef(false);

  useEffect(() => {
    idleAction?.reset().play();
    return () => {
      mixer.stopAllAction();
    };
  }, [mixer, idleAction]);

  useEffect(() => {
    if (isReloading && !prevReloadRef.current && reloadAction) {
      reloadAction.reset().play();
      if (idleAction) idleAction.crossFadeTo(reloadAction, 0.12, true);
    } else if (!isReloading && prevReloadRef.current && idleAction) {
      idleAction.reset().play();
      if (reloadAction) reloadAction.crossFadeTo(idleAction, 0.14, true);
    }
    prevReloadRef.current = isReloading;
  }, [isReloading, idleAction, reloadAction]);

  useEffect(() => {
    if (lastShotAt > prevShotRef.current && shootAction) {
      shootAction.reset().play();
    }
    prevShotRef.current = lastShotAt;
  }, [lastShotAt, shootAction]);

  useFrame((_, delta) => {
    mixer.update(Math.min(0.05, delta));
  });

  return (
    <group position={cfg.position} rotation={cfg.rotation} scale={[cfg.scale, cfg.scale, cfg.scale]}>
      <primitive object={cloned} />
    </group>
  );
}

function WeaponGlbInner({
  cfg,
  skinColorTint,
  isReloading,
  lastShotAt
}: {
  cfg: PackWeaponConfig;
  skinColorTint?: string;
  isReloading: boolean;
  lastShotAt: number;
}) {
  const gltf = useLoader(GLTFLoader, cfg.url);
  const { cloned, mixer, idleAction, shootAction, reloadAction } = useMemo(() => {
    const c = cloneSkinned(gltf.scene);
    c.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        if (skinColorTint && !o.name.toLowerCase().includes('arm')) {
          const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
          if (m) m.color.lerp(new THREE.Color(skinColorTint), 0.35);
        }
      }
    });
    const mx = new THREE.AnimationMixer(c);
    let iAct: THREE.AnimationAction | undefined;
    let sAct: THREE.AnimationAction | undefined;
    let rAct: THREE.AnimationAction | undefined;
    for (const clip of gltf.animations ?? []) {
      const n = clip.name.toLowerCase();
      if (n.includes('2hraim') && !n.includes('is')) iAct = mx.clipAction(clip);
      else if (n.includes('attackleft') && !n.includes('is')) sAct = mx.clipAction(clip);
      else if (n.includes('reload')) rAct = mx.clipAction(clip);
    }
    if (sAct) sAct.setLoop(THREE.LoopOnce, 1);
    if (rAct) rAct.setLoop(THREE.LoopOnce, 1);
    return { cloned: c, mixer: mx, idleAction: iAct, shootAction: sAct, reloadAction: rAct };
  }, [gltf, skinColorTint]);

  const prevShotRef = useRef(lastShotAt);
  const prevReloadRef = useRef(false);

  useEffect(() => {
    idleAction?.reset().play();
    return () => {
      mixer.stopAllAction();
    };
  }, [mixer, idleAction]);

  useEffect(() => {
    if (isReloading && !prevReloadRef.current && reloadAction) {
      reloadAction.reset().play();
      if (idleAction) idleAction.crossFadeTo(reloadAction, 0.1, true);
    } else if (!isReloading && prevReloadRef.current && idleAction) {
      idleAction.reset().play();
      if (reloadAction) reloadAction.crossFadeTo(idleAction, 0.14, true);
    }
    prevReloadRef.current = isReloading;
  }, [isReloading, idleAction, reloadAction]);

  useEffect(() => {
    if (lastShotAt > prevShotRef.current && shootAction) {
      shootAction.reset().play();
    }
    prevShotRef.current = lastShotAt;
  }, [lastShotAt, shootAction]);

  useFrame((_, delta) => {
    mixer.update(Math.min(0.05, delta));
  });

  return (
    <group position={cfg.position} rotation={cfg.rotation} scale={[cfg.scale, cfg.scale, cfg.scale]}>
      <primitive object={cloned} />
    </group>
  );
}

export function PackWeaponModel({
  weaponId,
  activeSlot,
  skinColorTint,
  isReloading = false,
  lastShotAt = 0
}: {
  weaponId: WeaponId;
  activeSlot: ActiveSlot;
  skinColorTint?: string;
  isReloading?: boolean;
  lastShotAt?: number;
}) {
  const key: WeaponId | 'pistol' | 'frag' =
    activeSlot === 3 ? 'pistol' : activeSlot === 2 ? 'frag' : weaponId;
  const cfg = PACK_WEAPONS[key];
  return cfg.format === 'glb' ? (
    <WeaponGlbInner cfg={cfg} skinColorTint={skinColorTint} isReloading={isReloading} lastShotAt={lastShotAt} />
  ) : (
    <WeaponFbxInner cfg={cfg} skinColorTint={skinColorTint} isReloading={isReloading} lastShotAt={lastShotAt} />
  );
}

const HIDE_FPS_ARMS_RULES: PbrBindingRule[] = [
  { match: 'fps_arms', hide: true },
  { match: 'arm', hide: true },
  { match: 'sleeve', hide: true },
  { match: 'hardknuckle', hide: true },
  { match: 'v_l_skin', hide: true },
  { match: 'glove', hide: true },
  { match: 'shape_', hide: true },
  { match: '__default', hide: true },
  { match: 'crosshair', hide: true }
];

const THIRD_PERSON_TARGET_LEN: Record<WeaponId | 'pistol' | 'frag', number> = {
  ar: 0.88,
  smg: 0.56,
  sniper: 1.18,
  shotgun: 0.86,
  pistol: 0.3,
  frag: 0.14
};

const CHARACTER_HAND_MOUNTS: Record<
  WeaponId,
  { pos: [number, number, number]; rot: [number, number, number] }
> = {
  ar: { pos: [0.33, 0.92, -0.1], rot: [-0.38, -0.24, 0.06] },
  smg: { pos: [0.34, 0.87, -0.09], rot: [-0.34, -0.32, 0.08] },
  sniper: { pos: [0.42, 1.4, -0.25], rot: [0.76, -0.18, 0.06] },
  shotgun: { pos: [0.58, 0.94, -0.13], rot: [-0.46, -0.22, 0.14] }
};

function normalizeThirdPersonMesh(root: THREE.Object3D, key: WeaponId | 'pistol' | 'frag', yawFlip: number) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh && m.visible) {
      box.union(new THREE.Box3().setFromObject(m));
    }
  });
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const maxDim = Math.max(0.001, size.z, size.x, size.y);
  const targetLen = THIRD_PERSON_TARGET_LEN[key];
  const scale = targetLen / maxDim;
  const rotSign = yawFlip !== 0 ? -1 : 1;
  // Place rear pistol grip / center near [0,0,0] with barrel extending forward along -Z
  const gripFwdBias = key === 'frag' ? 0 : -targetLen * 0.22;
  return {
    scale,
    offset: [
      -center.x * scale * rotSign,
      -center.y * scale,
      -center.z * scale * rotSign + gripFwdBias
    ] as [number, number, number]
  };
}

function ThirdPersonFbxInner({
  keyId,
  cfg,
  skinColorTint
}: {
  keyId: WeaponId | 'pistol' | 'frag';
  cfg: PackWeaponConfig;
  skinColorTint?: string;
}) {
  const fbx = useLoader(FBXLoader, cfg.url);
  const { cloned, scale, offset } = useMemo(() => {
    const c = cloneSkinned(fbx);
    applyPbrBindings(c, [...HIDE_FPS_ARMS_RULES, ...cfg.rules], true);
    if (skinColorTint) {
      c.traverse((obj) => {
        const m = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (m && !m.name.toLowerCase().includes('lens') && !m.name.toLowerCase().includes('glass')) {
          m.color.lerp(new THREE.Color(skinColorTint), 0.35);
        }
      });
    }
    const norm = normalizeThirdPersonMesh(c, keyId, Math.PI);
    return { cloned: c, ...norm };
  }, [fbx, cfg, keyId, skinColorTint]);

  return (
    <group position={offset} rotation={[0, Math.PI, 0]} scale={[scale, scale, scale]}>
      <primitive object={cloned} />
    </group>
  );
}

function ThirdPersonGlbInner({
  keyId,
  cfg,
  skinColorTint
}: {
  keyId: WeaponId | 'pistol' | 'frag';
  cfg: PackWeaponConfig;
  skinColorTint?: string;
}) {
  const gltf = useLoader(GLTFLoader, cfg.url);
  const { cloned, scale, offset } = useMemo(() => {
    const c = cloneSkinned(gltf.scene);
    c.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        if (o.name.toLowerCase().includes('arm')) {
          o.visible = false;
          return;
        }
        o.castShadow = true;
        o.receiveShadow = true;
        if (skinColorTint) {
          const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
          if (m) m.color.lerp(new THREE.Color(skinColorTint), 0.35);
        }
      }
    });
    const norm = normalizeThirdPersonMesh(c, keyId, 0);
    return { cloned: c, ...norm };
  }, [gltf, keyId, skinColorTint]);

  return (
    <group position={offset} rotation={[0, 0, 0]} scale={[scale, scale, scale]}>
      <primitive object={cloned} />
    </group>
  );
}

export function PackThirdPersonWeapon({
  weaponId,
  activeSlot,
  skinColorTint
}: {
  weaponId: WeaponId;
  activeSlot: ActiveSlot;
  skinColorTint?: string;
}) {
  const mount = CHARACTER_HAND_MOUNTS[weaponId];
  const pos = mount.pos;
  const rot = mount.rot;

  if (activeSlot === 1) {
    return (
      <group position={mount.pos} rotation={mount.rot}>
        <mesh position={[0, 0, -0.02]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.015, 0.017, 0.12, 8]} />
          <meshStandardMaterial color="#141820" roughness={0.68} />
        </mesh>
        <mesh position={[0, 0.008, -0.17]} castShadow>
          <boxGeometry args={[0.006, 0.026, 0.22]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.92} roughness={0.18} />
        </mesh>
      </group>
    );
  }

  const key: WeaponId | 'pistol' | 'frag' =
    activeSlot === 3 ? 'pistol' : activeSlot === 2 ? 'frag' : weaponId;
  const cfg = PACK_WEAPONS[key];

  return (
    <group position={pos} rotation={rot}>
      {cfg.format === 'glb' ? (
        <ThirdPersonGlbInner keyId={key} cfg={cfg} skinColorTint={skinColorTint} />
      ) : (
        <ThirdPersonFbxInner keyId={key} cfg={cfg} skinColorTint={skinColorTint} />
      )}
    </group>
  );
}

export function PackWorldGrenadeModel() {
  const cfg = PACK_WEAPONS.frag;
  const fbx = useLoader(FBXLoader, cfg.url);
  const cloned = useMemo(() => {
    const c = fbx.clone(true);
    applyPbrBindings(c, cfg.rules, true);
    return c;
  }, [fbx, cfg]);
  return (
    <group scale={[0.015, 0.015, 0.015]}>
      <primitive object={cloned} />
    </group>
  );
}

export type MapKitPieceName =
  | 'Building_01'
  | 'Jug_01'
  | 'Jug_02'
  | 'Stairs_01'
  | 'Wall_01'
  | 'Wall_02'
  | 'Wall_03'
  | 'WallPart_01'
  | 'WoodPlank_01'
  | 'WoodPlank_02'
  | 'WoodPlank_03'
  | 'Box_01'
  | 'Brick_01';

const MAP_KIT_RULES: PbrBindingRule[] = [
  {
    match: 'fpslite',
    map: '/assets/packs/map/FPSLite_Texture_01.webp',
    roughness: 0.78,
    metalness: 0.1
  }
];

export function PackMapProp({
  piece,
  position,
  rotation = [0, 0, 0],
  scale = 0.016
}: {
  piece: MapKitPieceName;
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
}) {
  const fbx = useLoader(FBXLoader, `/assets/packs/map/${piece}.fbx`);
  const { cloned, liftY } = useMemo(() => {
    const c = fbx.clone(true);
    applyPbrBindings(c, MAP_KIT_RULES, true);
    c.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(c);
    return { cloned: c, liftY: -box.min.y };
  }, [fbx]);
  const s: [number, number, number] = Array.isArray(scale) ? scale : [scale, scale, scale];
  return (
    <group position={position} rotation={rotation} scale={s}>
      <group position={[0, liftY, 0]}>
        <primitive object={cloned} />
      </group>
    </group>
  );
}
