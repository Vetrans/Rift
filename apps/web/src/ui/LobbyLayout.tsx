import {
  DEFAULT_MATCH_MODIFIERS,
  MAPS,
  WEAPONS,
  type ActiveSlot,
  type GameMode,
  type MapId,
  type MatchModifiers,
  type PublicUserDTO,
  type WeaponId
} from '@rift/shared';
import { Canvas } from '@react-three/fiber';
import { Copy, Settings, Shield, Users } from 'lucide-react';
import { useState } from 'react';
import * as THREE from 'three';
import { BlurredArenaDiorama, LobbyBackdrop } from '../game/LobbyBackdrop.js';
import { netClient, type LobbyRoomSummary, type PartyState } from '../game/netClient.js';
import { soundEngine } from '../lib/audio.js';
import { AccountModal } from './AccountModal.js';
import { FriendsDrawer } from './FriendsDrawer.js';
import { RiftWordmark } from './RiftLogo.js';
import { SettingsModal } from './SettingsModal.js';

interface LobbyLayoutProps {
  user: PublicUserDTO;
  onlineCount: number;
  privateRoom: LobbyRoomSummary | null;
  party: PartyState | null;
  onSignOut: () => void;
  onUserUpdated: (user: PublicUserDTO) => void;
  onJoinMatch: (room: LobbyRoomSummary) => void;
}

type ShowcaseOption = WeaponId | 'knife' | 'frag';

const SHOWCASE_ITEMS: Array<{ id: ShowcaseOption; label: string; weaponId: WeaponId; slot: ActiveSlot }> = [
  { id: 'ar', label: 'AR', weaponId: 'ar', slot: 0 },
  { id: 'smg', label: 'SMG', weaponId: 'smg', slot: 0 },
  { id: 'sniper', label: 'SNIPER', weaponId: 'sniper', slot: 0 },
  { id: 'shotgun', label: 'SHOTGUN', weaponId: 'shotgun', slot: 0 },
  { id: 'knife', label: 'KNIFE', weaponId: 'ar', slot: 1 },
  { id: 'frag', label: 'FRAG', weaponId: 'ar', slot: 2 }
];

export function LobbyLayout({
  user,
  onlineCount,
  privateRoom,
  party,
  onSignOut,
  onUserUpdated,
  onJoinMatch
}: LobbyLayoutProps) {
  const [showSettings, setShowSettings] = useState(false);
  const [showAccount, setShowAccount] = useState(false);
  const [showFriends, setShowFriends] = useState(false);
  const [showMatchSettings, setShowMatchSettings] = useState(false);
  const [copied, setCopied] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [showcase, setShowcase] = useState<ShowcaseOption>('ar');

  const activeShowcase = SHOWCASE_ITEMS.find((i) => i.id === showcase) ?? SHOWCASE_ITEMS[0];
  const showcaseSpec = activeShowcase.slot === 0 ? WEAPONS[activeShowcase.weaponId] : null;

  const handleJoinCode = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = joinCode.trim().toUpperCase();
    if (!clean) return;
    soundEngine.playUiClick();
    netClient.sendJson({ type: 'join_lobby', code: clean });
    setJoinCode('');
  };

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#05070e] text-slate-100">
      {/* Fullscreen 3D Rift Diorama + Illuminated Operator Stage */}
      {!privateRoom && (
        <>
          <div className="pointer-events-none absolute inset-0 z-0 scale-105 opacity-95 blur-[4px]">
            <Canvas
              dpr={[1, 1.25]}
              gl={{ antialias: false, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.08 }}
              camera={{ position: [0, 1.5, 2], fov: 62 }}
            >
              <BlurredArenaDiorama />
            </Canvas>
          </div>
          <div className="pointer-events-none absolute inset-0 z-0 bg-[radial-gradient(ellipse_at_center,transparent_22%,rgba(5,7,14,0.9)_100%)]" />
          <div className="pointer-events-none absolute inset-0 z-0">
            <Canvas
              shadows
              dpr={[1, 1.5]}
              gl={{
                alpha: true,
                antialias: true,
                toneMapping: THREE.ACESFilmicToneMapping,
                toneMappingExposure: 1.15
              }}
              camera={{ position: [0.04, 1.12, 2.78], fov: 40 }}
            >
              <LobbyBackdrop user={user} showcaseWeapon={activeShowcase.weaponId} showcaseSlot={activeShowcase.slot} />
            </Canvas>
          </div>
        </>
      )}

      {/* Precision Rift Top Navigation */}
      <header className="relative z-10 flex items-center justify-between border-b border-white/10 bg-[#060914]/75 px-6 py-3 backdrop-blur-xl">
        <div className="flex items-center gap-4">
          <RiftWordmark size="md" />
          <div className="hidden items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-medium text-slate-300 sm:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            <span className="font-mono tabular-nums">{onlineCount}</span>
            <span className="text-slate-400">Online</span>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <button
            onClick={() => {
              soundEngine.playUiClick();
              setShowFriends(true);
            }}
            className="flex items-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-3 py-1.5 font-semibold text-slate-200 transition hover:border-cyan-400/40 hover:bg-white/10"
          >
            <Users className="h-3.5 w-3.5 text-cyan-400" />
            <span>Squad</span>
            <span className="font-mono text-[11px] text-slate-400">({party?.memberIds.length ?? 1}/4)</span>
          </button>

          <button
            onClick={() => {
              soundEngine.playUiClick();
              setShowSettings(true);
            }}
            className="flex items-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-3 py-1.5 font-semibold text-slate-200 transition hover:border-violet-400/40 hover:bg-white/10"
          >
            <Settings className="h-3.5 w-3.5 text-violet-300" />
            <span className="hidden sm:inline">Settings</span>
          </button>

          <button
            onClick={() => {
              soundEngine.playUiClick();
              setShowAccount(true);
            }}
            className="flex items-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-3 py-1.5 font-semibold text-slate-200 transition hover:border-cyan-400/40 hover:bg-white/10"
          >
            <Shield className="h-3.5 w-3.5 text-cyan-400" />
            <span>{user.username ?? 'Account'}</span>
          </button>

          <button
            onClick={onSignOut}
            className="rounded-md border border-rose-500/30 bg-rose-500/15 px-3 py-1.5 font-bold text-rose-200 transition hover:bg-rose-500/30"
          >
            Sign Out
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 overflow-y-auto p-6">
        {!privateRoom ? (
          <div className="mx-auto flex h-full max-w-6xl flex-col justify-between">
            {/* Top Operator Tag */}
            <div className="flex items-start justify-between">
              <div className="relative overflow-hidden rounded-lg border border-white/10 bg-[#060914]/75 px-4 py-3 backdrop-blur-xl">
                <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-cyan-400/70 to-violet-500/70" />
                <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-cyan-400">Rift Operator</div>
                <div className="mt-0.5 text-base font-black tracking-wide text-white">
                  {user.clanTag ? `[${user.clanTag}] ` : ''}
                  {user.username}
                </div>
                <div className="mt-1 flex items-center gap-3 font-mono text-[11px] text-slate-400">
                  <span>KILLS {user.stats.kills}</span>
                  <span>WINS {user.stats.wins}</span>
                </div>
              </div>

              {party?.code && (
                <div className="rounded-lg border border-white/10 bg-[#060914]/75 px-3.5 py-2.5 text-right backdrop-blur-xl">
                  <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">Squad Code</div>
                  <div className="font-mono text-sm font-bold tracking-widest text-violet-300">{party.code}</div>
                </div>
              )}
            </div>

            {/* Bottom Weapon Inspector & Deployment Bar */}
            <div className="flex flex-col items-center justify-between gap-4 pb-2 md:flex-row md:items-end">
              {/* Weapon Loadout Previewer */}
              <div className="flex flex-col gap-2 rounded-lg border border-white/10 bg-[#060914]/80 p-2.5 backdrop-blur-xl">
                <div className="flex flex-wrap gap-1">
                  {SHOWCASE_ITEMS.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => {
                        soundEngine.playUiClick();
                        setShowcase(item.id);
                      }}
                      className={`rounded px-2.5 py-1 text-[10px] font-black tracking-widest transition ${
                        showcase === item.id
                          ? 'bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950'
                          : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between px-1 text-[11px] text-slate-400">
                  <span className="font-semibold text-slate-200">
                    {activeShowcase.slot === 1
                      ? 'Tactical Combat Knife'
                      : activeShowcase.slot === 2
                        ? 'M67 Frag Grenade'
                        : showcaseSpec?.name}
                  </span>
                  {showcaseSpec && (
                    <span className="font-mono text-[10px] text-cyan-300">
                      DMG {showcaseSpec.baseDamage} · MAG {showcaseSpec.magSize} · {showcaseSpec.reloadSec}s RLD
                    </span>
                  )}
                </div>
              </div>

              {/* Match Host & Join Code Dock */}
              <div className="flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-center">
                <form
                  onSubmit={handleJoinCode}
                  className="flex items-center overflow-hidden rounded-lg border border-white/15 bg-[#060914]/85 backdrop-blur-xl"
                >
                  <input
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value)}
                    placeholder="ROOM CODE"
                    maxLength={8}
                    className="w-28 bg-transparent px-3 py-3 text-center font-mono text-xs font-bold uppercase tracking-widest text-white placeholder-slate-500 outline-none"
                  />
                  <button
                    type="submit"
                    className="border-l border-white/10 bg-white/10 px-4 py-3 text-xs font-black uppercase tracking-wider text-slate-200 transition hover:bg-white/20"
                  >
                    Join
                  </button>
                </form>

                <button
                  onClick={() => {
                    soundEngine.playUiClick();
                    netClient.sendJson({ type: 'create_private', mapId: 'ironworks', mode: 'tdm' });
                  }}
                  className="rounded-lg bg-gradient-to-r from-cyan-400 via-sky-400 to-violet-500 px-10 py-3 text-sm font-black uppercase tracking-[0.22em] text-slate-950 shadow-lg shadow-violet-500/20 transition hover:brightness-110"
                >
                  Host Match
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Rift Match Briefing Room */
          <div className="relative mx-auto max-w-5xl overflow-hidden rounded-xl border border-white/10 bg-[#080b14]/95 p-6 shadow-2xl backdrop-blur-xl">
            <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cyan-400 via-violet-500 to-cyan-400" />
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-violet-400">Rift Briefing</div>
                <div className="text-2xl font-black tracking-wide text-white">{MAPS[privateRoom.mapId].name}</div>
                <div className="mt-0.5 text-xs text-slate-400">
                  {privateRoom.mode.toUpperCase()} · Room Code{' '}
                  <span className="font-mono font-bold tracking-widest text-cyan-300">{privateRoom.code}</span> ·{' '}
                  {privateRoom.modifiers.timeLimitMin} min
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => {
                    const url = `${window.location.origin}/?lobby=${privateRoom.code}`;
                    void navigator.clipboard?.writeText(url);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                  className="flex items-center gap-1.5 rounded border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-bold hover:bg-white/15"
                >
                  <Copy className="h-3.5 w-3.5 text-cyan-400" />
                  <span>{copied ? 'Copied!' : 'Copy Invite'}</span>
                </button>
                <button
                  onClick={() => netClient.sendJson({ type: 'switch_team' })}
                  className="rounded border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-bold hover:bg-white/15"
                >
                  Switch Teams
                </button>
                <button
                  onClick={() => netClient.sendJson({ type: 'toggle_spectate' })}
                  className="rounded border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-bold hover:bg-white/15"
                >
                  Spectate
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {/* Teams Roster */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:col-span-2">
                <div className="rounded-lg border border-cyan-500/25 bg-cyan-500/5 p-4">
                  <div className="mb-2.5 text-xs font-black uppercase tracking-widest text-cyan-300">
                    {privateRoom.mode === 'ffa' ? 'Operators' : 'Team Alpha'}
                  </div>
                  <div className="space-y-1.5 text-xs">
                    {privateRoom.players
                      .filter((p) => privateRoom.mode === 'ffa' || p.team === 0)
                      .map((p) => (
                        <div key={p.userId} className="flex justify-between rounded border border-white/5 bg-black/45 px-3 py-2">
                          <span className="font-bold text-white">{p.username}</span>
                          <span className={p.ready ? 'font-mono text-emerald-400' : 'font-mono text-slate-400'}>
                            {p.spectating ? 'SPEC' : p.ready ? 'READY' : 'NOT READY'}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>

                {privateRoom.mode === 'tdm' && (
                  <div className="rounded-lg border border-violet-500/25 bg-violet-500/5 p-4">
                    <div className="mb-2.5 text-xs font-black uppercase tracking-widest text-violet-300">Team Bravo</div>
                    <div className="space-y-1.5 text-xs">
                      {privateRoom.players
                        .filter((p) => p.team === 1)
                        .map((p) => (
                          <div key={p.userId} className="flex justify-between rounded border border-white/5 bg-black/45 px-3 py-2">
                            <span className="font-bold text-white">{p.username}</span>
                            <span className={p.ready ? 'font-mono text-emerald-400' : 'font-mono text-slate-400'}>
                              {p.spectating ? 'SPEC' : p.ready ? 'READY' : 'NOT READY'}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Map, Mode & Settings Controls */}
              <div className="space-y-4">
                <div>
                  <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">Arena Map</div>
                  <div className="grid grid-cols-2 gap-2">
                    {(['ironworks', 'outpost'] as MapId[]).map((mId) => (
                      <button
                        key={mId}
                        onClick={() => netClient.sendJson({ type: 'lobby_update', mapId: mId })}
                        className={`rounded border px-3 py-2 text-xs font-bold transition ${
                          privateRoom.mapId === mId
                            ? 'border-cyan-400 bg-cyan-500/15 text-white'
                            : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {MAPS[mId].name}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">Game Mode</div>
                  <div className="grid grid-cols-2 gap-2">
                    {(['ffa', 'tdm'] as GameMode[]).map((mode) => (
                      <button
                        key={mode}
                        onClick={() => netClient.sendJson({ type: 'lobby_update', mode })}
                        className={`rounded border px-3 py-2 text-xs font-bold uppercase transition ${
                          privateRoom.mode === mode
                            ? 'border-violet-400 bg-violet-500/15 text-white'
                            : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {mode.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  onClick={() => setShowMatchSettings(true)}
                  className="w-full rounded border border-white/10 bg-white/5 py-2 text-xs font-bold uppercase tracking-wider hover:bg-white/15"
                >
                  Match Rules & Modifiers
                </button>

                <div className="flex gap-2 pt-2">
                  {privateRoom.hostUserId === user.id ? (
                    <button
                      onClick={() => netClient.sendJson({ type: 'start_match' })}
                      className="flex-1 rounded-lg bg-gradient-to-r from-cyan-400 to-violet-500 py-2.5 text-sm font-black uppercase tracking-widest text-slate-950 transition hover:brightness-110"
                    >
                      START MATCH
                    </button>
                  ) : (
                    <button
                      onClick={() => netClient.sendJson({ type: 'toggle_ready' })}
                      className="flex-1 rounded-lg bg-emerald-500 py-2.5 text-sm font-black uppercase tracking-widest text-slate-950 transition hover:bg-emerald-400"
                    >
                      {privateRoom.players.find((p) => p.userId === user.id)?.ready ? 'UNREADY' : 'READY'}
                    </button>
                  )}
                  <button
                    onClick={() => {
                      netClient.sendJson({ type: 'leave_room' });
                      void onJoinMatch;
                    }}
                    className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-sm font-bold uppercase text-rose-200 transition hover:bg-rose-500/30"
                  >
                    Leave
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Match Rules / Modifiers Modal */}
      {showMatchSettings && privateRoom && (
        <MatchSettingsModal
          modifiers={privateRoom.modifiers}
          onClose={() => setShowMatchSettings(false)}
          onSave={(modifiers) => {
            netClient.sendJson({ type: 'lobby_update', modifiers });
            setShowMatchSettings(false);
          }}
        />
      )}

      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
      {showAccount && (
        <AccountModal user={user} onClose={() => setShowAccount(false)} onUserUpdated={onUserUpdated} onDeleted={onSignOut} />
      )}
      <FriendsDrawer open={showFriends} party={party} onClose={() => setShowFriends(false)} />
    </div>
  );
}

function MatchSettingsModal({
  modifiers,
  onClose,
  onSave
}: {
  modifiers: MatchModifiers;
  onClose: () => void;
  onSave: (m: MatchModifiers) => void;
}) {
  const [draft, setDraft] = useState<MatchModifiers>(modifiers);
  const update = <K extends keyof MatchModifiers>(k: K, v: MatchModifiers[K]) => setDraft((d) => ({ ...d, [k]: v }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[85vh] w-full max-w-xl flex-col rounded-xl border border-white/10 bg-[#080b14] p-6">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-black tracking-wider">MATCH RULES</h3>
          <button onClick={() => setDraft({ ...DEFAULT_MATCH_MODIFIERS })} className="text-xs font-bold text-rose-400">
            Reset All
          </button>
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto pr-1 text-xs">
          <ModRow label="Time Limit" value={String(draft.timeLimitMin)} options={[['5', '5 min'], ['10', '10 min'], ['20', '20 min']]} onChange={(v) => update('timeLimitMin', Number(v) as 5 | 10 | 20)} />
          <ModRow label="Damage" value={draft.damageMult} options={[['low', 'Low'], ['normal', 'Normal'], ['high', 'High'], ['oneshot', 'One-Shot']]} onChange={(v) => update('damageMult', v as MatchModifiers['damageMult'])} />
          <ModRow label="Fire Rate" value={draft.fireRateMult} options={[['normal', 'Normal'], ['fast', 'Fast'], ['very_fast', 'Very Fast']]} onChange={(v) => update('fireRateMult', v as MatchModifiers['fireRateMult'])} />
          <ModRow label="Headshots Only" value={String(draft.headshotsOnly)} options={[['false', 'Off'], ['true', 'On']]} onChange={(v) => update('headshotsOnly', v === 'true')} />
          <ModRow label="Jump Accuracy" value={draft.jumpAccuracy} options={[['poor', 'Poor'], ['normal', 'Normal'], ['perfect', 'Perfect']]} onChange={(v) => update('jumpAccuracy', v as MatchModifiers['jumpAccuracy'])} />
          <ModRow label="Max Health" value={draft.maxHealth} options={[['half', 'Half'], ['normal', 'Normal'], ['double', 'Double']]} onChange={(v) => update('maxHealth', v as MatchModifiers['maxHealth'])} />
          <ModRow label="Health Regen" value={draft.healthRegen} options={[['none', 'None'], ['normal', 'Normal'], ['fast', 'Fast']]} onChange={(v) => update('healthRegen', v as MatchModifiers['healthRegen'])} />
          <ModRow label="Heal On Kill" value={draft.healOnKill} options={[['off', 'Off'], ['half', 'Half'], ['full', 'Full']]} onChange={(v) => update('healOnKill', v as MatchModifiers['healOnKill'])} />
          <ModRow label="Respawn Time" value={draft.respawnTime} options={[['instant', 'Instant'], ['normal', 'Normal'], ['long', 'Long']]} onChange={(v) => update('respawnTime', v as MatchModifiers['respawnTime'])} />
          <ModRow label="Jump Height" value={draft.jumpHeight} options={[['normal', 'Normal'], ['high', 'High'], ['moon', 'Moon']]} onChange={(v) => update('jumpHeight', v as MatchModifiers['jumpHeight'])} />
          <ModRow label="Gravity" value={draft.gravity} options={[['very_low', 'Very Low'], ['low', 'Low'], ['normal', 'Normal'], ['high', 'High']]} onChange={(v) => update('gravity', v as MatchModifiers['gravity'])} />
          <ModRow label="Move Speed" value={draft.moveSpeed} options={[['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast'], ['turbo', 'Turbo']]} onChange={(v) => update('moveSpeed', v as MatchModifiers['moveSpeed'])} />
          <ModRow label="Slide Delay" value={draft.slideDelay} options={[['none', 'None'], ['normal', 'Normal'], ['long', 'Long'], ['no_slide', 'No Slide']]} onChange={(v) => update('slideDelay', v as MatchModifiers['slideDelay'])} />
          <ModRow label="Infinite Ammo" value={String(draft.infiniteAmmo)} options={[['false', 'Off'], ['true', 'On']]} onChange={(v) => update('infiniteAmmo', v === 'true')} />
          <ModRow label="Reload Speed" value={draft.reloadSpeed} options={[['normal', 'Normal'], ['fast', 'Fast'], ['instant', 'Instant']]} onChange={(v) => update('reloadSpeed', v as MatchModifiers['reloadSpeed'])} />
        </div>

        <div className="mt-4 flex gap-2">
          <button onClick={() => onSave(draft)} className="flex-1 rounded bg-gradient-to-r from-cyan-400 to-violet-500 py-2 text-xs font-black uppercase text-slate-950">
            Save
          </button>
          <button onClick={onClose} className="rounded bg-white/10 px-4 py-2 text-xs font-bold uppercase">
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

function ModRow({
  label,
  value,
  options,
  onChange
}: {
  label: string;
  value: string;
  options: Array<[string, string]>;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex items-center justify-between rounded bg-white/5 px-3 py-2">
      <span className="font-semibold text-slate-200">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="rounded bg-slate-800 px-2.5 py-1 text-white">
        {options.map(([k, text]) => (
          <option key={k} value={k}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}
