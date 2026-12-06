import type { MapId, WeaponId } from '@rift/shared';
import { useFrame, useLoader } from '@react-three/fiber';
import React, { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

export interface BlenderAssetManifest {
  version: number;
  generatedAt: string;
  weapons: Record<string, string>;
  melee: Record<string, string>;
  characters: Record<string, string>;
  maps: Record<string, string>;
  skins: Record<string, string>;
}

const EMPTY_MANIFEST: BlenderAssetManifest = {
  version: 1,
  generatedAt: '',
  weapons: {},
  melee: {},
  characters: {},
  maps: {},
  skins: {}
};

let cachedManifest: BlenderAssetManifest | null = null;
let manifestPromise: Promise<BlenderAssetManifest> | null = null;

export function resolveWeaponAsset(manifest: BlenderAssetManifest, weaponId: WeaponId, skinId: string) {
  const w = weaponId.toLowerCase();
  const s = skinId.toLowerCase();
  const glbUrl = manifest.weapons[`${w}_${s}`] ?? manifest.weapons[w];
  const skinTextureUrl = manifest.skins[s];
  return { glbUrl, skinTextureUrl };
}

export function resolveMeleeAsset(manifest: BlenderAssetManifest, meleeId: string) {
  return manifest.melee[meleeId.toLowerCase()];
}

export function resolveCharacterAsset(manifest: BlenderAssetManifest, weaponId: WeaponId, archetype: string) {
  return manifest.characters[weaponId.toLowerCase()] ?? manifest.characters[archetype.toLowerCase()];
}

export function resolveMapAsset(manifest: BlenderAssetManifest, mapId: MapId) {
  return manifest.maps[mapId.toLowerCase()];
}

export function loadManifestOnce(): Promise<BlenderAssetManifest> {
  if (cachedManifest) return Promise.resolve(cachedManifest);
  if (typeof window === 'undefined' || typeof fetch !== 'function' || import.meta.env?.MODE === 'test') {
    cachedManifest = EMPTY_MANIFEST;
    return Promise.resolve(EMPTY_MANIFEST);
  }
  if (!manifestPromise) {
    manifestPromise = fetch('/assets/manifest.json', { cache: 'no-cache' })
      .then((r) => (r.ok ? (r.json() as Promise<BlenderAssetManifest>) : EMPTY_MANIFEST))
      .catch(() => EMPTY_MANIFEST)
      .then((m) => {
        cachedManifest = m;
        return m;
      });
  }
  return manifestPromise;
}

export function useAssetManifest(): BlenderAssetManifest {
  const [manifest, setManifest] = useState<BlenderAssetManifest>(cachedManifest ?? EMPTY_MANIFEST);
  useEffect(() => {
    let active = true;
    void loadManifestOnce().then((m) => {
      if (active) setManifest(m);
    });
    return () => {
      active = false;
    };
  }, []);
  return manifest;
}

interface BoundaryProps {
  fallback: React.ReactNode;
  children: React.ReactNode;
}

class AssetErrorBoundary extends Component<BoundaryProps, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

export function WithBlenderFallback({
  fallback,
  children
}: {
  fallback: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <AssetErrorBoundary fallback={fallback}>
      <Suspense fallback={fallback}>{children}</Suspense>
    </AssetErrorBoundary>
  );
}

/** Applies a custom Blender UV skin PNG onto non-optic weapon materials */
function applySkinTexture(root: THREE.Object3D, skinTextureUrl?: string) {
  if (!skinTextureUrl) return;
  const texLoader = new THREE.TextureLoader();
  const tex = texLoader.load(skinTextureUrl);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false; // Standard glTF UV convention
  tex.anisotropy = 4;

  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((m) => {
      if (m && (m as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
        const name = m.name.toLowerCase();
        if (name.includes('glass') || name.includes('optic') || name.includes('reticle')) return;
        const std = m as THREE.MeshStandardMaterial;
        std.map = tex;
        std.needsUpdate = true;
      }
    });
  });
}

export function GlbWeaponMesh({
  url,
  skinTextureUrl,
  magDrop = 0,
  boltKick = 0
}: {
  url: string;
  skinTextureUrl?: string;
  magDrop?: number;
  boltKick?: number;
}) {
  const gltf = useLoader(GLTFLoader, url);

  const { scene, magNode, boltNode, magBaseY, boltBaseZ } = useMemo(() => {
    const cloned = gltf.scene.clone(true);
    let mNode: THREE.Object3D | undefined;
    let bNode: THREE.Object3D | undefined;
    cloned.traverse((obj) => {
      const upper = obj.name.toUpperCase();
      if (upper === 'MAG' || upper.startsWith('MAG_')) mNode = obj;
      if (upper === 'BOLT' || upper.startsWith('BOLT_')) bNode = obj;
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    applySkinTexture(cloned, skinTextureUrl);
    return {
      scene: cloned,
      magNode: mNode,
      boltNode: bNode,
      magBaseY: mNode ? mNode.position.y : 0,
      boltBaseZ: bNode ? bNode.position.z : 0
    };
  }, [gltf, skinTextureUrl]);

  useFrame(() => {
    if (magNode) magNode.position.y = magBaseY - magDrop;
    if (boltNode) boltNode.position.z = boltBaseZ + boltKick;
  });

  return <primitive object={scene} />;
}

export type CharacterAnimState = 'idle' | 'walk' | 'slide' | 'crouch';

export function GlbCharacterMesh({
  url,
  animState = 'idle'
}: {
  url: string;
  animState?: CharacterAnimState;
}) {
  const gltf = useLoader(GLTFLoader, url);

  const { scene, mixer, actions } = useMemo(() => {
    const cloned = cloneSkinned(gltf.scene);
    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    const mx = new THREE.AnimationMixer(cloned);
    const clipMap: Partial<Record<CharacterAnimState, THREE.AnimationAction>> = {};
    for (const clip of gltf.animations ?? []) {
      const n = clip.name.toLowerCase();
      const action = mx.clipAction(clip);
      if (n.includes('slide')) clipMap.slide = action;
      else if (n.includes('crouch')) clipMap.crouch = action;
      else if (n.includes('walk') || n.includes('run')) clipMap.walk = action;
      else if (n.includes('idle')) clipMap.idle = action;
    }
    if (!clipMap.idle && gltf.animations?.[0]) {
      clipMap.idle = mx.clipAction(gltf.animations[0]);
    }
    return { scene: cloned, mixer: mx, actions: clipMap };
  }, [gltf]);

  const activeActionRef = useRef<THREE.AnimationAction | undefined>(undefined);

  useEffect(() => {
    const next = actions[animState] ?? actions.walk ?? actions.idle;
    if (!next) return;
    if (activeActionRef.current && activeActionRef.current !== next) {
      next.reset().play();
      activeActionRef.current.crossFadeTo(next, 0.14, true);
    } else if (!activeActionRef.current) {
      next.reset().play();
    }
    activeActionRef.current = next;
  }, [animState, actions]);

  useEffect(() => () => {
    mixer.stopAllAction();
  }, [mixer]);

  useFrame((_, delta) => {
    mixer.update(Math.min(0.05, delta));
  });

  return <primitive object={scene} />;
}

export function GlbMapMesh({ url }: { url: string }) {
  const gltf = useLoader(GLTFLoader, url);

  const scene = useMemo(() => {
    const cloned = gltf.scene.clone(true);
    cloned.traverse((obj) => {
      const upper = obj.name.toUpperCase();
      if (upper.startsWith('COL_') || upper.startsWith('SPAWN_')) {
        obj.visible = false;
        return;
      }
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    return cloned;
  }, [gltf]);

  return <primitive object={scene} />;
}
