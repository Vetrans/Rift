import {
  DEFAULT_MATCH_MODIFIERS,
  MAPS,
  WEAPON_LIST,
  type GameMode,
  type InventoryItemDTO,
  type MapId,
  type MatchModifiers,
  type PublicUserDTO,
  type WeaponId
} from '@deadshot-oss/shared';
import { Canvas } from '@react-three/fiber';
import { Coins, Copy, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { BlurredArenaDiorama, LobbyBackdrop } from '../game/LobbyBackdrop.js';
import { netClient, type LobbyRoomSummary, type PartyState } from '../game/netClient.js';
import { api, type ChallengeGroup } from '../lib/api.js';
import { soundEngine } from '../lib/audio.js';
import { AccountModal } from './AccountModal.js';
import { FriendsDrawer } from './FriendsDrawer.js';
import { LeaderboardScreen } from './LeaderboardScreen.js';
import { LockerScreen } from './LockerScreen.js';
import { SettingsModal } from './SettingsModal.js';
import { ShopScreen } from './ShopScreen.js';

interface LobbyLayoutProps {
  user: PublicUserDTO;
  challenges: ChallengeGroup[];
  onlineCount: number;
  privateRoom: LobbyRoomSummary | null;
  party: PartyState | null;
  partyChat: Array<{ from: string; text: string }>;
  onSignOut: () => void;
  onUserUpdated: (user: PublicUserDTO) => void;
  onJoinMatch: (room: LobbyRoomSummary) => void;
}

type NavTab = 'play' | 'shop' | 'locker' | 'leaderboard';

export function LobbyLayout({
  user,
  challenges,
  onlineCount,
  privateRoom,
  party,
  partyChat,
  onSignOut,
  onUserUpdated,
  onJoinMatch
}: LobbyLayoutProps) {
  const [nav, setNav] = useState<NavTab>('play');
  const [challengePeriod, setChallengePeriod] = useState<'daily' | 'weekly'>('daily');
  const [showSettings, setShowSettings] = useState(false);
  const [showAccount, setShowAccount] = useState(false);
  const [showFriends, setShowFriends] = useState(false);
  const [showQueueModal, setShowQueueModal] = useState(false);
  const [showMatchSettings, setShowMatchSettings] = useState(false);
  const [vetoMaps, setVetoMaps] = useState<MapId[]>([]);
  const [vetoModes, setVetoModes] = useState<GameMode[]>([]);
  const [lockerItems, setLockerItems] = useState<InventoryItemDTO[]>([]);
  const [localChallenges, setLocalChallenges] = useState<ChallengeGroup[]>(challenges);
  const [chatInput, setChatInput] = useState('');
  const [copied, setCopied] = useState(false);
  const [showcaseWeapon, setShowcaseWeapon] = useState<WeaponId>('ar');

  useEffect(() => {
    setLocalChallenges(challenges);
  }, [challenges]);

  useEffect(() => {
    void api
      .getLocker()
      .then((res) => setLockerItems(res.items))
      .catch(() => {});
  }, []);

  const activeChallenges = localChallenges.find((c) => c.period === challengePeriod)?.tasks ?? [];

  const sendPartyChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    netClient.sendJson({ type: 'party_chat', text: chatInput.trim() });
    setChatInput('');
  };

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-gradient-to-b from-slate-900 via-slate-950 to-black text-white">
      {/* 3D Blurred Map Diorama + Sharp Hero Tactical Operator Showcase */}
      {nav === 'play' && !privateRoom && (
        <>
          <div className="pointer-events-none absolute inset-0 z-0 blur-[5px] scale-105 opacity-95">
            <Canvas
              dpr={[1, 1.25]}
              gl={{ antialias: false, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.08 }}
              camera={{ position: [0, 1.5, 2], fov: 62 }}
            >
              <BlurredArenaDiorama />
            </Canvas>
          </div>
          <div className="pointer-events-none absolute inset-0 z-0 bg-gradient-to-b from-slate-950/35 via-transparent to-slate-950/65" />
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
              camera={{ position: [0.04, 1.16, 2.35], fov: 38 }}
            >
              <LobbyBackdrop user={user} showcaseWeapon={showcaseWeapon} />
            </Canvas>
          </div>
        </>
      )}

      {/* Top Header */}
      <header className="relative z-10 flex items-center justify-between border-b border-white/10 bg-black/45 px-6 py-3 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowFriends(true)}
            className="flex items-center gap-1.5 rounded bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20"
          >
            <Users className="h-4 w-4 text-sky-400" />
            <span>Friends</span>
          </button>
          <span className="hidden text-[11px] text-slate-400 sm:inline">2 Maps · 4 Guns + Knife + 2 Frags · FFA / TDM</span>
        </div>

        <div className="text-2xl font-black tracking-wider">
          DEADSHOT<span className="text-sky-400">-OSS</span>
        </div>

        <div className="flex items-center gap-2.5 text-xs">
          <div className="flex items-center gap-1.5 rounded bg-amber-500/15 px-3 py-1.5 font-mono font-bold text-amber-300">
            <Coins className="h-3.5 w-3.5" />
            <span>{user.coins}</span>
          </div>
          <span className="hidden font-bold text-white md:inline">{user.username ?? user.email}</span>
          <button onClick={() => setShowAccount(true)} className="rounded bg-white/10 px-3 py-1.5 font-bold hover:bg-white/20">
            Account
          </button>
          <button onClick={onSignOut} className="rounded bg-rose-600/80 px-3 py-1.5 font-bold hover:bg-rose-500">
            Sign Out
          </button>
        </div>
      </header>

      {/* Sub Navigation Tabs */}
      <nav className="relative z-10 flex justify-center gap-2 border-b border-white/10 bg-black/30 py-2 backdrop-blur-sm">
        {(
          [
            ['play', 'PLAY GAME'],
            ['settings', 'SETTINGS'],
            ['shop', 'SHOP'],
            ['locker', 'LOCKER'],
            ['leaderboard', 'LEADERBOARD']
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => {
              soundEngine.playUiClick();
              if (id === 'settings') setShowSettings(true);
              else setNav(id);
            }}
            className={`px-4 py-1.5 text-xs font-black tracking-widest transition ${
              nav === id ? 'border-b-2 border-white text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {/* Main Content */}
      <main className="relative z-10 flex-1 overflow-y-auto p-6">
        {nav === 'play' && !privateRoom && (
          <div className="mx-auto flex h-full max-w-6xl flex-col justify-between">
            <div className="flex flex-wrap items-start justify-between gap-4">
              {/* Left Challenges Panel */}
              <div className="w-64 rounded-xl border border-white/15 bg-black/55 p-4 backdrop-blur-md">
                <div className="mb-3 flex gap-1.5">
                  {(['daily', 'weekly'] as const).map((p) => (
                    <button
                      key={p}
                      onClick={() => setChallengePeriod(p)}
                      className={`flex-1 rounded py-1 text-xs font-bold uppercase ${
                        challengePeriod === p ? 'bg-sky-500 text-white' : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
                <div className="space-y-2 text-xs">
                  {activeChallenges.length === 0 ? (
                    <p className="text-slate-400">Play ranked FFA/TDM matches to earn Coins!</p>
                  ) : (
                    activeChallenges.map((t) => {
                      const done = t.progress >= t.target;
                      return (
                        <div key={t.id} className="rounded bg-white/5 p-2.5">
                          <div className="flex justify-between font-semibold">
                            <span>{t.title}</span>
                            <span className="text-amber-300">+{t.rewardCoins}</span>
                          </div>
                          <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                            <span>
                              {t.progress} / {t.target}
                            </span>
                            {done && !t.claimed && (
                              <button
                                onClick={async () => {
                                  const res = await api.claimChallenge(challengePeriod, t.id);
                                  onUserUpdated({ ...user, coins: res.coins });
                                  setLocalChallenges((prev) =>
                                    prev.map((grp) => (grp.period === challengePeriod ? { ...grp, tasks: res.tasks } : grp))
                                  );
                                }}
                                className="rounded bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-slate-950"
                              >
                                Claim
                              </button>
                            )}
                            {t.claimed && <span className="text-emerald-400">Claimed ✓</span>}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Right Party Indicator */}
              <div className="rounded-xl border border-white/15 bg-black/55 p-4 text-xs backdrop-blur-md">
                <div className="font-bold uppercase text-slate-400">Party ({party?.memberIds.length ?? 1}/4)</div>
                <div className="mt-1 font-mono text-sky-300">Code: {party?.code ?? 'LOCAL'}</div>
              </div>
            </div>

            {/* Bottom Play Controls + Party Chat */}
            <div className="flex items-end justify-between gap-4">
              <form onSubmit={sendPartyChat} className="w-56 rounded-lg border border-white/10 bg-black/55 p-2.5 text-xs backdrop-blur-md">
                <div className="mb-1.5 max-h-20 space-y-0.5 overflow-y-auto text-[11px] text-slate-300">
                  {partyChat.map((m, i) => (
                    <div key={i}>
                      <span className="font-bold text-sky-300">[Party] {m.from}:</span> {m.text}
                    </div>
                  ))}
                </div>
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="[Party] Type message..."
                  className="w-full rounded bg-white/10 px-2.5 py-1.5 text-xs text-white outline-none"
                />
              </form>

              <div className="mx-auto flex flex-col items-center gap-2.5">
                <div className="flex gap-1.5 rounded-lg border border-white/10 bg-black/55 p-1 backdrop-blur-md">
                  {WEAPON_LIST.map((w) => (
                    <button
                      key={w.id}
                      onClick={() => {
                        soundEngine.playUiClick();
                        setShowcaseWeapon(w.id);
                      }}
                      className={`rounded px-2.5 py-1 text-[10px] font-black uppercase tracking-wider transition ${
                        showcaseWeapon === w.id ? 'bg-sky-500 text-white' : 'text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {w.id}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => {
                    soundEngine.playUiClick();
                    netClient.sendJson({ type: 'queue_public', vetoMaps, vetoModes });
                  }}
                  className="w-64 rounded-lg bg-gradient-to-b from-sky-400 to-sky-600 py-3.5 text-xl font-black tracking-widest text-white shadow-lg shadow-sky-500/25 hover:from-sky-300 hover:to-sky-500"
                >
                  PLAY
                </button>
                <div className="flex w-64 gap-2">
                  <button
                    onClick={() => {
                      soundEngine.playUiClick();
                      netClient.sendJson({ type: 'create_private', mapId: 'ironworks', mode: 'tdm' });
                    }}
                    className="flex-1 rounded-md bg-white/15 py-2 text-xs font-bold uppercase hover:bg-white/25"
                  >
                    Private
                  </button>
                  <button
                    onClick={() => {
                      soundEngine.playUiClick();
                      setShowQueueModal(true);
                    }}
                    className="flex-1 rounded-md bg-white/15 py-2 text-xs font-bold uppercase hover:bg-white/25"
                  >
                    Queue
                  </button>
                </div>
                <div className="text-xs font-semibold text-slate-400">{onlineCount} Players Online</div>
              </div>

              <div className="hidden w-56 text-right text-[11px] text-slate-400 md:block">MIT Open Source · Deadshot-OSS</div>
            </div>
          </div>
        )}

        {/* Private / Custom Match Lobby */}
        {nav === 'play' && privateRoom && (
          <div className="mx-auto max-w-5xl rounded-xl border border-white/15 bg-slate-900/90 p-6 backdrop-blur-md">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <div className="text-xl font-black">{MAPS[privateRoom.mapId].name}</div>
                <div className="text-xs text-slate-400">
                  {privateRoom.mode.toUpperCase()} · Code <span className="font-mono text-sky-300">{privateRoom.code}</span> ·{' '}
                  {privateRoom.modifiers.timeLimitMin} min
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    const url = `${window.location.origin}/?lobby=${privateRoom.code}`;
                    void navigator.clipboard?.writeText(url);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                  className="flex items-center gap-1.5 rounded bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>{copied ? 'Copied!' : 'Copy Link'}</span>
                </button>
                <button
                  onClick={() => netClient.sendJson({ type: 'switch_team' })}
                  className="rounded bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20"
                >
                  Switch Teams
                </button>
                <button
                  onClick={() => netClient.sendJson({ type: 'toggle_spectate' })}
                  className="rounded bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20"
                >
                  Spectate
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {/* Teams Roster */}
              <div className="md:col-span-2 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-4">
                  <div className="mb-2 text-xs font-black uppercase text-sky-300">
                    {privateRoom.mode === 'ffa' ? 'Players' : 'Team Alpha'}
                  </div>
                  <div className="space-y-1.5 text-xs">
                    {privateRoom.players
                      .filter((p) => privateRoom.mode === 'ffa' || p.team === 0)
                      .map((p) => (
                        <div key={p.userId} className="flex justify-between rounded bg-black/40 px-3 py-2">
                          <span className="font-bold">{p.username}</span>
                          <span className={p.ready ? 'text-emerald-400' : 'text-slate-400'}>
                            {p.spectating ? 'SPEC' : p.ready ? 'READY' : 'NOT READY'}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>

                {privateRoom.mode === 'tdm' && (
                  <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-4">
                    <div className="mb-2 text-xs font-black uppercase text-rose-300">Team Bravo</div>
                    <div className="space-y-1.5 text-xs">
                      {privateRoom.players
                        .filter((p) => p.team === 1)
                        .map((p) => (
                          <div key={p.userId} className="flex justify-between rounded bg-black/40 px-3 py-2">
                            <span className="font-bold">{p.username}</span>
                            <span className={p.ready ? 'text-emerald-400' : 'text-slate-400'}>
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
                  <div className="mb-1.5 text-xs font-bold uppercase text-slate-400">Map</div>
                  <div className="grid grid-cols-2 gap-2">
                    {(['ironworks', 'outpost'] as MapId[]).map((mId) => (
                      <button
                        key={mId}
                        onClick={() => netClient.sendJson({ type: 'lobby_update', mapId: mId })}
                        className={`rounded border px-3 py-2 text-xs font-bold ${
                          privateRoom.mapId === mId ? 'border-sky-400 bg-sky-500/20 text-white' : 'border-white/10 bg-white/5 text-slate-300'
                        }`}
                      >
                        {MAPS[mId].name}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-xs font-bold uppercase text-slate-400">Mode</div>
                  <div className="grid grid-cols-2 gap-2">
                    {(['ffa', 'tdm'] as GameMode[]).map((mode) => (
                      <button
                        key={mode}
                        onClick={() => netClient.sendJson({ type: 'lobby_update', mode })}
                        className={`rounded border px-3 py-2 text-xs font-bold uppercase ${
                          privateRoom.mode === mode ? 'border-sky-400 bg-sky-500/20 text-white' : 'border-white/10 bg-white/5 text-slate-300'
                        }`}
                      >
                        {mode.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  onClick={() => setShowMatchSettings(true)}
                  className="w-full rounded bg-white/10 py-2 text-xs font-bold uppercase hover:bg-white/20"
                >
                  More Settings
                </button>

                <div className="flex gap-2 pt-2">
                  {privateRoom.hostUserId === user.id ? (
                    <button
                      onClick={() => netClient.sendJson({ type: 'start_match' })}
                      className="flex-1 rounded-lg bg-sky-500 py-2.5 text-sm font-black uppercase text-white hover:bg-sky-400"
                    >
                      START MATCH
                    </button>
                  ) : (
                    <button
                      onClick={() => netClient.sendJson({ type: 'toggle_ready' })}
                      className="flex-1 rounded-lg bg-emerald-600 py-2.5 text-sm font-black uppercase text-white hover:bg-emerald-500"
                    >
                      {privateRoom.players.find((p) => p.userId === user.id)?.ready ? 'UNREADY' : 'READY'}
                    </button>
                  )}
                  <button
                    onClick={() => {
                      netClient.sendJson({ type: 'leave_room' });
                      void onJoinMatch;
                    }}
                    className="rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-bold uppercase text-white hover:bg-rose-500"
                  >
                    Leave
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {nav === 'shop' && (
          <ShopScreen
            user={user}
            onUserCoinsChanged={(coins) => onUserUpdated({ ...user, coins })}
            onItemsWon={(items) => setLockerItems((prev) => [...items, ...prev])}
          />
        )}

        {nav === 'locker' && (
          <LockerScreen user={user} items={lockerItems} onUserUpdated={onUserUpdated} onItemsUpdated={setLockerItems} />
        )}

        {nav === 'leaderboard' && <LeaderboardScreen />}
      </main>

      {/* Queue Preferences Modal */}
      {showQueueModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-xl border border-white/15 bg-slate-900 p-6">
            <h3 className="text-lg font-black">QUEUE PREFERENCES</h3>
            <p className="mb-4 text-xs text-slate-400">Veto maps or modes you prefer not to play in public matches.</p>
            <div className="space-y-3 text-xs">
              <div>
                <div className="mb-1 font-bold uppercase text-slate-400">Veto Map (max 1)</div>
                <div className="flex gap-2">
                  {(['ironworks', 'outpost'] as MapId[]).map((m) => (
                    <button
                      key={m}
                      onClick={() => setVetoMaps((prev) => (prev.includes(m) ? [] : [m]))}
                      className={`flex-1 rounded py-2 font-bold ${vetoMaps.includes(m) ? 'bg-rose-500 text-white' : 'bg-white/10 text-slate-300'}`}
                    >
                      {MAPS[m].name}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-1 font-bold uppercase text-slate-400">Veto Mode (max 1)</div>
                <div className="flex gap-2">
                  {(['ffa', 'tdm'] as GameMode[]).map((m) => (
                    <button
                      key={m}
                      onClick={() => setVetoModes((prev) => (prev.includes(m) ? [] : [m]))}
                      className={`flex-1 rounded py-2 font-bold uppercase ${vetoModes.includes(m) ? 'bg-rose-500 text-white' : 'bg-white/10 text-slate-300'}`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <button onClick={() => setShowQueueModal(false)} className="mt-5 w-full rounded bg-sky-500 py-2 text-xs font-bold uppercase">
              Done
            </button>
          </div>
        </div>
      )}

      {/* 14-Modifier MATCH SETTINGS Modal */}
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="flex max-h-[85vh] w-full max-w-xl flex-col rounded-xl border border-white/15 bg-slate-900 p-6">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-black">MATCH SETTINGS</h3>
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
          <button onClick={() => onSave(draft)} className="flex-1 rounded bg-sky-500 py-2 text-xs font-bold uppercase">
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
