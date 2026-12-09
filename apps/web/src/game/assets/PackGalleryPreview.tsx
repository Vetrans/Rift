import type { ActiveSlot, WeaponId } from '@rift/shared';
import { Canvas } from '@react-three/fiber';
import { Suspense, useState } from 'react';
import * as THREE from 'three';
import { MapRenderer } from '../maps/MapRenderer.js';
import { PlayerRig } from '../PlayerRig.js';
import { FirstPersonArms, WeaponMesh } from '../weapons/WeaponModels.js';
import { SceneEnvironment } from '../environments/SceneEnvironment.js';
import { PACK_WEAPONS, PackWorldGrenadeModel } from './packAssets.js';

type TabId =
  | 'characters'
  | 'all-fpv'
  | 'all-maps'
  | 'fpv-ar'
  | 'fpv-smg'
  | 'fpv-sniper'
  | 'fpv-shotgun'
  | 'fpv-pistol'
  | 'fpv-frag'
  | 'map-factory'
  | 'map-vineyard';

const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'characters', label: 'Characters (4)' },
  { id: 'all-fpv', label: 'All FPV Weapons (6)' },
  { id: 'all-maps', label: 'Both Maps (2)' },
  { id: 'fpv-ar', label: 'AR' },
  { id: 'fpv-smg', label: 'SMG' },
  { id: 'fpv-sniper', label: 'Sniper' },
  { id: 'fpv-shotgun', label: 'Shotgun' },
  { id: 'fpv-pistol', label: 'Pistol [2]' },
  { id: 'fpv-frag', label: 'Frag [4]' },
  { id: 'map-factory', label: 'Factory' },
  { id: 'map-vineyard', label: 'Vineyard' }
];

const CHAR_SLOTS: Array<{ weaponId: WeaponId; label: string; x: number }> = [
  { weaponId: 'ar', label: 'Vanguard (AR)', x: -2.4 },
  { weaponId: 'smg', label: 'Ghost (SMG)', x: -0.8 },
  { weaponId: 'sniper', label: 'Assassin (Sniper)', x: 0.8 },
  { weaponId: 'shotgun', label: 'Breacher (Shotgun)', x: 2.4 }
];

const FPV_TILES: Array<{ tab: TabId; label: string }> = [
  { tab: 'fpv-ar', label: 'AR (M4 Carbine)' },
  { tab: 'fpv-smg', label: 'SMG (Submachine)' },
  { tab: 'fpv-sniper', label: 'Sniper (Longbow)' },
  { tab: 'fpv-shotgun', label: 'Shotgun (Romero)' },
  { tab: 'fpv-pistol', label: 'Pistol [2]' },
  { tab: 'fpv-frag', label: 'Frag [4] + World' }
];

function FpvView({ tab }: { tab: TabId }) {
  let weaponId: WeaponId = 'ar';
  let activeSlot: ActiveSlot = 0;
  if (tab === 'fpv-smg') weaponId = 'smg';
  else if (tab === 'fpv-sniper') weaponId = 'sniper';
  else if (tab === 'fpv-shotgun') weaponId = 'shotgun';
  else if (tab === 'fpv-pistol') activeSlot = 3;
  else if (tab === 'fpv-frag') activeSlot = 2;

  const needsFallbackArms =
    activeSlot === 2 || (activeSlot === 0 && !PACK_WEAPONS[weaponId]?.includesFpsArms);

  return (
    <>
      <SceneEnvironment intensity={0.95} />
      <ambientLight intensity={0.8} />
      <directionalLight position={[4, 8, 5]} intensity={2.2} color="#fff7ed" />
      <directionalLight position={[-4, 4, -2]} intensity={1.1} color="#38bdf8" />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.6, -6]}>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color="#1e293b" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0, -10]}>
        <boxGeometry args={[0.9, 1.8, 0.4]} />
        <meshStandardMaterial color="#475569" roughness={0.6} />
      </mesh>
      <group position={[0.24, -0.21, -0.38]} rotation={[0, 0.055, 0]}>
        <WeaponMesh weaponId={weaponId} activeSlot={activeSlot} skinId="default_matte" sightColor="#22d3ee" reloadProgress={0} />
        {needsFallbackArms && <FirstPersonArms activeSlot={activeSlot} weaponId={weaponId} reloadProgress={0} />}
      </group>
      {tab === 'fpv-frag' && (
        <group position={[-0.35, -0.1, -1.0]}>
          <PackWorldGrenadeModel />
        </group>
      )}
    </>
  );
}

/** Dev-only gallery for calibrating all 11 downloaded Blender asset packs in Chromium WebGL. */
export function PackGalleryPreview() {
  const initialTab = (new URLSearchParams(window.location.search).get('tab') as TabId) || 'characters';
  const [tab, setTab] = useState<TabId>(initialTab);

  const isSingleFpv = tab.startsWith('fpv-');
  const isSingleMap = tab.startsWith('map-');

  const camPos: [number, number, number] = isSingleFpv
    ? [0, 0, 0]
    : isSingleMap
    ? [18, 13, 18]
    : [0, 1.35, 6.2];

  return (
    <div className="flex h-full w-full flex-col bg-[#05070e] text-white">
      <div className="flex flex-wrap items-center gap-1.5 border-b border-white/10 bg-[#0b0f17] px-4 py-2">
        <span className="mr-3 text-xs font-black uppercase tracking-[0.2em] text-cyan-400">RIFT 3D Asset Calibration</span>
        {TABS.map((t) => (
          <button
            key={t.id}
            data-testid={`gallery-tab-${t.id}`}
            onClick={() => setTab(t.id)}
            className={`rounded px-2.5 py-1 text-xs font-bold transition ${
              tab === t.id ? 'bg-cyan-500 text-slate-950' : 'bg-white/10 text-slate-300 hover:bg-white/20'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'all-fpv' ? (
        <div className="grid flex-1 grid-cols-3 grid-rows-2 gap-1 bg-black p-1">
          {FPV_TILES.map((tile) => (
            <div key={tile.tab} className="relative overflow-hidden rounded border border-white/10 bg-[#070b14]">
              <div className="pointer-events-none absolute left-2 top-2 z-10 rounded bg-black/75 px-2 py-0.5 text-[11px] font-bold text-cyan-300">
                {tile.label}
              </div>
              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
                <div className="h-1.5 w-1.5 rounded-full bg-cyan-400 ring-2 ring-black/70" />
              </div>
              <Canvas
                dpr={1}
                gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.15 }}
                camera={{ position: [0, 0, 0], fov: 82, near: 0.05, far: 250 }}
              >
                <Suspense fallback={null}>
                  <FpvView tab={tile.tab} />
                </Suspense>
              </Canvas>
            </div>
          ))}
        </div>
      ) : tab === 'all-maps' ? (
        <div className="grid flex-1 grid-cols-2 gap-1 bg-black p-1">
          {(['factory', 'vineyard'] as const).map((mapId) => (
            <div key={mapId} className="relative overflow-hidden rounded border border-white/10 bg-[#070b14]">
              <div className="pointer-events-none absolute left-2 top-2 z-10 rounded bg-black/75 px-2.5 py-1 text-xs font-black uppercase tracking-wider text-cyan-300">
                {mapId}
              </div>
              <Canvas
                shadows
                dpr={1}
                gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.15 }}
                camera={{ position: [19, 13, 19], fov: 50, near: 0.1, far: 250 }}
              >
                <Suspense fallback={null}>
                  <MapRenderer mapId={mapId} />
                </Suspense>
              </Canvas>
            </div>
          ))}
        </div>
      ) : (
        <div className="relative flex-1">
          {isSingleFpv && (
            <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
              <div className="h-2 w-2 rounded-full bg-cyan-400 ring-2 ring-black/70" />
            </div>
          )}
          <Canvas
            key={tab}
            shadows
            dpr={[1, 1.5]}
            gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.15 }}
            camera={{ position: camPos, fov: isSingleFpv ? 82 : 48, near: 0.05, far: 250 }}
          >
            <Suspense fallback={null}>
              {tab === 'characters' && (
                <>
                  <SceneEnvironment intensity={1.0} />
                  <ambientLight intensity={0.85} />
                  <directionalLight position={[4, 8, 6]} intensity={2.2} color="#fff7ed" castShadow />
                  <directionalLight position={[-4, 4, -4]} intensity={1.2} color="#38bdf8" />
                  <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
                    <planeGeometry args={[18, 12]} />
                    <meshStandardMaterial color="#111827" roughness={0.85} />
                  </mesh>
                  {CHAR_SLOTS.map((c) => (
                    <group key={c.weaponId} position={[c.x, 0, 0]}>
                      <mesh position={[0, 0.02, 0.7]} rotation={[Math.PI / 2, 0, 0]}>
                        <coneGeometry args={[0.1, 0.24, 6]} />
                        <meshBasicMaterial color="#22d3ee" />
                      </mesh>
                      <PlayerRig position={[0, 0, 0]} yaw={Math.PI} weaponId={c.weaponId} />
                    </group>
                  ))}
                </>
              )}

              {isSingleFpv && <FpvView tab={tab} />}
              {tab === 'map-factory' && <MapRenderer mapId="factory" />}
              {tab === 'map-vineyard' && <MapRenderer mapId="vineyard" />}
            </Suspense>
          </Canvas>
        </div>
      )}
    </div>
  );
}
