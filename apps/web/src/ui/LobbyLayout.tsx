import {
  DEFAULT_MATCH_MODIFIERS,
  MAPS,
  WEAPONS,
  type GameMode,
  type MapId,
  type MatchModifiers,
  type PublicUserDTO,
  type WeaponId
} from '@rift/shared';
import { Canvas } from '@react-three/fiber';
import { AlertTriangle, Check, Copy, Eye, LogOut, Play, RotateCcw, Settings, Shield, Sliders, Users, X } from 'lucide-react';
import { useState } from 'react';
import * as THREE from 'three';
import { LobbyBackdrop } from '../game/LobbyBackdrop.js';
import { netClient, type LobbyRoomSummary, type PartyState } from '../game/netClient.js';
import { soundEngine } from '../lib/audio.js';
import { AccountModal } from './AccountModal.js';
import { FriendsDrawer } from './FriendsDrawer.js';
import { RiftWordmark } from './RiftLogo.js';
import { SettingsModal } from './SettingsModal.js';

const OPERATOR_CLASS_TITLES: Record<WeaponId, string> = {
  ar: 'Vanguard',
  smg: 'Ghost',
  sniper: 'Assassin',
  shotgun: 'Breacher'
};

interface LobbyLayoutProps {
  user: PublicUserDTO;
  onlineCount: number;
  privateRoom: LobbyRoomSummary | null;
  party: PartyState | null;
  lastWeapon?: WeaponId;
  lobbyError?: string | null;
  onDismissError?: () => void;
  onSignOut: () => void;
  onUserUpdated: (user: PublicUserDTO) => void;
  onJoinMatch: (room: LobbyRoomSummary) => void;
  onLeaveRoom?: () => void;
}

export function LobbyLayout({
  user,
  onlineCount,
  privateRoom,
  party,
  lastWeapon = 'ar',
  lobbyError,
  onDismissError,
  onSignOut,
  onUserUpdated,
  onJoinMatch: _onJoinMatch,
  onLeaveRoom
}: LobbyLayoutProps) {
  const [showSettings, setShowSettings] = useState(false);
  const [showAccount, setShowAccount] = useState(false);
  const [showFriends, setShowFriends] = useState(false);
  const [showMatchSettings, setShowMatchSettings] = useState(false);
  const [copied, setCopied] = useState(false);
  const [joinCode, setJoinCode] = useState('');

  const lastWeaponSpec = WEAPONS[lastWeapon];

  const handleJoinCode = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = joinCode.trim().toUpperCase();
    if (!clean) return;
    soundEngine.playUiClick();
    netClient.sendJson({ type: 'join_lobby', code: clean });
    setJoinCode('');
  };

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[var(--rift-bg)] text-[var(--rift-text)]">
      {/* Full-Bleed 3D Operator Hangar */}
      {!privateRoom && (
        <>
          <div className="pointer-events-none absolute inset-0 z-0">
            <Canvas
              shadows
              dpr={[1, 1.5]}
              gl={{
                antialias: true,
                toneMapping: THREE.ACESFilmicToneMapping,
                toneMappingExposure: 1.12
              }}
              camera={{ position: [-0.72, 1.14, 3.3], fov: 42 }}
            >
              <LobbyBackdrop user={user} showcaseWeapon={lastWeapon} showcaseSlot={0} />
            </Canvas>
          </div>
          <div
            className="pointer-events-none absolute inset-0 z-0"
            style={{
              background: 'linear-gradient(90deg, rgba(8,10,14,0.92) 0%, rgba(8,10,14,0.52) 40%, rgba(8,10,14,0.18) 100%)'
            }}
          />
        </>
      )}

      {/* Top Navigation Rail */}
      <header className="relative z-10 flex h-14 shrink-0 items-center justify-between border-b border-[var(--rift-border)] bg-[var(--rift-bg)] px-6">
        <div className="flex items-center gap-5">
          <RiftWordmark size="md" />
          <div className="hidden items-center gap-2 border-l border-[var(--rift-border)] pl-5 text-[11px] font-semibold uppercase tracking-widest text-[var(--rift-text-muted)] sm:flex">
            <span className="h-2 w-2 bg-[var(--rift-ally)]" />
            <span className="rift-mono text-[var(--rift-text)]">{onlineCount}</span>
            <span>Online</span>
          </div>
        </div>

        <nav className="flex items-center gap-2 text-xs">
          <button
            onClick={() => {
              soundEngine.playUiClick();
              setShowFriends(true);
            }}
            className="rift-btn inline-flex items-center gap-1.5 border border-[var(--rift-border)] bg-[var(--rift-surface)] px-3 py-1.5 font-bold uppercase tracking-wider text-[var(--rift-text)] hover:border-[var(--rift-border-strong)] hover:bg-[var(--rift-surface-2)]"
          >
            <Users className="h-3.5 w-3.5 text-[var(--rift-accent)]" />
            <span>Squad</span>
            <span className="rift-mono text-[11px] text-[var(--rift-text-muted)]">({party?.memberIds.length ?? 1}/4)</span>
          </button>

          <button
            onClick={() => {
              soundEngine.playUiClick();
              setShowSettings(true);
            }}
            className="rift-btn inline-flex items-center gap-1.5 border border-[var(--rift-border)] bg-[var(--rift-surface)] px-3 py-1.5 font-bold uppercase tracking-wider text-[var(--rift-text)] hover:border-[var(--rift-border-strong)] hover:bg-[var(--rift-surface-2)]"
          >
            <Settings className="h-3.5 w-3.5 text-[var(--rift-text-muted)]" />
            <span className="hidden sm:inline">Settings</span>
          </button>

          <button
            onClick={() => {
              soundEngine.playUiClick();
              setShowAccount(true);
            }}
            className="rift-btn inline-flex items-center gap-1.5 border border-[var(--rift-border)] bg-[var(--rift-surface)] px-3 py-1.5 font-bold uppercase tracking-wider text-[var(--rift-text)] hover:border-[var(--rift-border-strong)] hover:bg-[var(--rift-surface-2)]"
          >
            <Shield className="h-3.5 w-3.5 text-[var(--rift-ally)]" />
            <span>{user.username ?? 'Account'}</span>
          </button>

          <button
            onClick={onSignOut}
            className="rift-btn inline-flex items-center gap-1.5 border border-[var(--rift-border)] bg-[var(--rift-surface)] px-3 py-1.5 font-bold uppercase tracking-wider text-[var(--rift-danger)] hover:border-[var(--rift-danger)] hover:bg-[#240d10]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </nav>
      </header>

      {/* Dismissible Lobby / Server Alert */}
      {lobbyError && (
        <div
          role="alert"
          className="relative z-20 mx-6 mt-3 flex max-w-md items-center justify-between gap-3 border border-[var(--rift-danger)] bg-[#240d10] px-4 py-2 text-xs font-semibold text-[#fecaca]"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[var(--rift-danger)]" />
            <span>{lobbyError}</span>
          </span>
          {onDismissError && (
            <button onClick={onDismissError} className="border border-[var(--rift-danger)] px-2 py-0.5 text-[10px] font-bold uppercase hover:bg-[var(--rift-danger)] hover:text-white">
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* Main View */}
      <main className="relative z-10 flex-1 overflow-y-auto px-6 py-6">
        {!privateRoom ? (
          /* Left-Aligned Tactical Menu over Full-Bleed 3D Stage */
          <div className="flex h-full max-w-sm flex-col justify-between">
            {/* Top Operator Summary + Primary Play Block */}
            <div className="space-y-5">
              <div className="rift-chamfer border-l-2 border-[var(--rift-accent)] border-y border-r border-y-[var(--rift-border)] border-r-[var(--rift-border)] bg-[var(--rift-bg-overlay)] px-4 py-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-[var(--rift-accent)]">Rift Operator</span>
                  {party?.code && (
                    <span className="rift-mono text-[10px] uppercase tracking-widest text-[var(--rift-text-muted)]">
                      SQUAD <strong className="text-[var(--rift-text)]">{party.code}</strong>
                    </span>
                  )}
                </div>
                <div className="rift-display mt-0.5 text-2xl font-extrabold uppercase tracking-wider text-[var(--rift-text)]">
                  {user.clanTag ? `[${user.clanTag}] ` : ''}
                  {user.username}
                </div>
                <div className="rift-mono mt-1.5 flex items-center gap-4 text-[11px] text-[var(--rift-text-muted)]">
                  <span>
                    KILLS <strong className="text-[var(--rift-text)]">{user.stats.kills}</strong>
                  </span>
                  <span>
                    WINS <strong className="text-[var(--rift-text)]">{user.stats.wins}</strong>
                  </span>
                  <span>
                    K/D <strong className="text-[var(--rift-text)]">{(user.stats.kills / Math.max(1, user.stats.deaths)).toFixed(2)}</strong>
                  </span>
                </div>
              </div>

              {/* Primary Deployment CTA */}
              <div className="space-y-2.5">
                <button
                  onClick={() => {
                    soundEngine.playUiClick();
                    netClient.sendJson({ type: 'create_private', mapId: 'factory', mode: 'tdm' });
                  }}
                  className="rift-chamfer rift-btn rift-display flex w-full items-center justify-between bg-[var(--rift-accent)] px-6 py-4 text-xl font-extrabold uppercase tracking-[0.2em] text-[var(--rift-accent-ink)] hover:bg-[var(--rift-accent-hover)]"
                >
                  <span>Host Match</span>
                  <Play className="h-5 w-5 fill-current" />
                </button>

                <form onSubmit={handleJoinCode} className="flex border border-[var(--rift-border)] bg-[var(--rift-bg-overlay)]">
                  <input
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value)}
                    placeholder="ROOM CODE"
                    maxLength={8}
                    className="rift-mono flex-1 bg-transparent px-3.5 py-2.5 text-xs font-bold uppercase tracking-[0.22em] text-[var(--rift-text)] placeholder-[#4d586b] outline-none"
                  />
                  <button
                    type="submit"
                    className="rift-btn border-l border-[var(--rift-border)] bg-[var(--rift-surface-2)] px-5 py-2.5 text-xs font-extrabold uppercase tracking-widest text-[var(--rift-text)] hover:border-[var(--rift-accent)] hover:bg-[var(--rift-surface-3)]"
                  >
                    Join
                  </button>
                </form>
              </div>
            </div>

            {/* Bottom Active Loadout Readout */}
            <div className="rift-chamfer-sm border border-[var(--rift-border)] bg-[var(--rift-bg-overlay)] px-4 py-3">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--rift-text-muted)]">
                <span>Active Loadout</span>
                <span className="text-[var(--rift-accent)]">{OPERATOR_CLASS_TITLES[lastWeapon]}</span>
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="rift-display text-lg font-bold uppercase tracking-wider text-[var(--rift-text)]">
                  {lastWeaponSpec.name}
                </span>
                <span className="rift-mono text-[11px] text-[var(--rift-text-muted)]">Sidearm: Pistol</span>
              </div>
            </div>
          </div>
        ) : (
          /* Match Briefing Room */
          <div className="rift-chamfer-lg mx-auto max-w-5xl border border-[var(--rift-border-strong)] bg-[var(--rift-surface)] p-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rift-border)] pb-4">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-[var(--rift-accent)]">Rift Briefing</div>
                <div className="rift-display text-3xl font-extrabold uppercase tracking-wider text-[var(--rift-text)]">
                  {MAPS[privateRoom.mapId].name}
                </div>
                <div className="rift-mono mt-0.5 text-xs text-[var(--rift-text-muted)]">
                  {privateRoom.mode.toUpperCase()} // ROOM{' '}
                  <strong className="tracking-widest text-[var(--rift-text)]">{privateRoom.code}</strong> //{' '}
                  {privateRoom.modifiers.timeLimitMin} MIN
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
                  className="rift-btn inline-flex items-center gap-1.5 border border-[var(--rift-border)] bg-[var(--rift-bg)] px-3 py-1.5 text-xs font-bold uppercase tracking-wider hover:border-[var(--rift-border-strong)]"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-[var(--rift-ally)]" /> : <Copy className="h-3.5 w-3.5 text-[var(--rift-accent)]" />}
                  <span>{copied ? 'Copied!' : 'Copy Invite'}</span>
                </button>
                <button
                  onClick={() => netClient.sendJson({ type: 'switch_team' })}
                  className="rift-btn border border-[var(--rift-border)] bg-[var(--rift-bg)] px-3 py-1.5 text-xs font-bold uppercase tracking-wider hover:border-[var(--rift-border-strong)]"
                >
                  Switch Teams
                </button>
                <button
                  onClick={() => netClient.sendJson({ type: 'toggle_spectate' })}
                  className="rift-btn inline-flex items-center gap-1.5 border border-[var(--rift-border)] bg-[var(--rift-bg)] px-3 py-1.5 text-xs font-bold uppercase tracking-wider hover:border-[var(--rift-border-strong)]"
                >
                  <Eye className="h-3.5 w-3.5 text-[var(--rift-text-muted)]" />
                  <span>Spectate</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {/* Teams Roster */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:col-span-2">
                <div className="border-t-2 border-[var(--rift-ally)] border-x border-b border-x-[var(--rift-border)] border-b-[var(--rift-border)] bg-[var(--rift-bg)] p-4">
                  <div className="mb-3 flex items-center justify-between text-xs font-extrabold uppercase tracking-[0.2em] text-[var(--rift-ally)]">
                    <span>{privateRoom.mode === 'ffa' ? 'Operators' : 'Team Alpha'}</span>
                    <span className="rift-mono text-[10px] text-[var(--rift-text-muted)]">
                      {privateRoom.players.filter((p) => privateRoom.mode === 'ffa' || p.team === 0).length}
                    </span>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    {privateRoom.players
                      .filter((p) => privateRoom.mode === 'ffa' || p.team === 0)
                      .map((p) => (
                        <div key={p.userId} className="flex items-center justify-between border border-[var(--rift-border)] bg-[var(--rift-surface)] px-3 py-2">
                          <span className="font-bold text-[var(--rift-text)]">{p.username}</span>
                          <span className={`rift-mono text-[11px] font-semibold ${p.ready ? 'text-[var(--rift-ally)]' : 'text-[var(--rift-text-muted)]'}`}>
                            {p.spectating ? 'SPEC' : p.ready ? 'READY' : 'NOT READY'}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>

                {privateRoom.mode === 'tdm' && (
                  <div className="border-t-2 border-[var(--rift-enemy)] border-x border-b border-x-[var(--rift-border)] border-b-[var(--rift-border)] bg-[var(--rift-bg)] p-4">
                    <div className="mb-3 flex items-center justify-between text-xs font-extrabold uppercase tracking-[0.2em] text-[var(--rift-enemy)]">
                      <span>Team Bravo</span>
                      <span className="rift-mono text-[10px] text-[var(--rift-text-muted)]">
                        {privateRoom.players.filter((p) => p.team === 1).length}
                      </span>
                    </div>
                    <div className="space-y-1.5 text-xs">
                      {privateRoom.players
                        .filter((p) => p.team === 1)
                        .map((p) => (
                          <div key={p.userId} className="flex items-center justify-between border border-[var(--rift-border)] bg-[var(--rift-surface)] px-3 py-2">
                            <span className="font-bold text-[var(--rift-text)]">{p.username}</span>
                            <span className={`rift-mono text-[11px] font-semibold ${p.ready ? 'text-[var(--rift-ally)]' : 'text-[var(--rift-text-muted)]'}`}>
                              {p.spectating ? 'SPEC' : p.ready ? 'READY' : 'NOT READY'}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Match Controls */}
              <div className="space-y-4">
                <div>
                  <div className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-[var(--rift-text-muted)]">Arena Map</div>
                  <div className="grid grid-cols-2 gap-2">
                    {(['factory', 'vineyard'] as MapId[]).map((mId) => (
                      <button
                        key={mId}
                        onClick={() => netClient.sendJson({ type: 'lobby_update', mapId: mId })}
                        className={`rift-btn border px-3 py-2 text-xs font-bold uppercase tracking-wider ${
                          privateRoom.mapId === mId
                            ? 'border-[var(--rift-accent)] bg-[var(--rift-surface-2)] text-[var(--rift-accent)]'
                            : 'border-[var(--rift-border)] bg-[var(--rift-bg)] text-[var(--rift-text-muted)] hover:border-[var(--rift-border-strong)] hover:text-[var(--rift-text)]'
                        }`}
                      >
                        {MAPS[mId].name}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-[var(--rift-text-muted)]">Game Mode</div>
                  <div className="grid grid-cols-2 gap-2">
                    {(['ffa', 'tdm'] as GameMode[]).map((mode) => (
                      <button
                        key={mode}
                        onClick={() => netClient.sendJson({ type: 'lobby_update', mode })}
                        className={`rift-btn border px-3 py-2 text-xs font-bold uppercase tracking-wider ${
                          privateRoom.mode === mode
                            ? 'border-[var(--rift-accent)] bg-[var(--rift-surface-2)] text-[var(--rift-accent)]'
                            : 'border-[var(--rift-border)] bg-[var(--rift-bg)] text-[var(--rift-text-muted)] hover:border-[var(--rift-border-strong)] hover:text-[var(--rift-text)]'
                        }`}
                      >
                        {mode.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  onClick={() => setShowMatchSettings(true)}
                  className="rift-btn flex w-full items-center justify-center gap-2 border border-[var(--rift-border)] bg-[var(--rift-bg)] py-2.5 text-xs font-bold uppercase tracking-wider text-[var(--rift-text)] hover:border-[var(--rift-border-strong)]"
                >
                  <Sliders className="h-3.5 w-3.5 text-[var(--rift-accent)]" />
                  <span>Match Rules & Modifiers</span>
                </button>

                <div className="flex gap-2 pt-2">
                  {privateRoom.hostUserId === user.id ? (
                    <button
                      onClick={() => netClient.sendJson({ type: 'start_match' })}
                      className="rift-chamfer-sm rift-btn rift-display flex-1 bg-[var(--rift-accent)] py-3 text-base font-extrabold uppercase tracking-[0.2em] text-[var(--rift-accent-ink)] hover:bg-[var(--rift-accent-hover)]"
                    >
                      START MATCH
                    </button>
                  ) : (
                    <button
                      onClick={() => netClient.sendJson({ type: 'toggle_ready' })}
                      className="rift-chamfer-sm rift-btn rift-display flex-1 bg-[var(--rift-ally)] py-3 text-base font-extrabold uppercase tracking-[0.2em] text-[#080a0e] hover:brightness-110"
                    >
                      {privateRoom.players.find((p) => p.userId === user.id)?.ready ? 'UNREADY' : 'READY'}
                    </button>
                  )}
                  <button
                    onClick={() => {
                      soundEngine.playUiClick();
                      netClient.sendJson({ type: 'leave_room' });
                      onLeaveRoom?.();
                    }}
                    className="rift-btn border border-[var(--rift-danger)] bg-[#240d10] px-4 py-3 text-xs font-extrabold uppercase tracking-widest text-[#fecaca] hover:bg-[var(--rift-danger)] hover:text-white"
                  >
                    Leave
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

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

export function MatchSettingsModal({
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="rift-chamfer-lg flex max-h-[85vh] w-full max-w-xl flex-col border border-[var(--rift-border-strong)] bg-[var(--rift-surface)] p-6 text-[var(--rift-text)]">
        <div className="mb-4 flex items-center justify-between border-b border-[var(--rift-border)] pb-3">
          <h3 className="rift-display text-xl font-extrabold uppercase tracking-wider">MATCH RULES</h3>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setDraft({ ...DEFAULT_MATCH_MODIFIERS })}
              className="rift-btn inline-flex items-center gap-1 border border-[var(--rift-danger)] bg-[#240d10] px-2.5 py-1 text-xs font-bold uppercase text-[#fecaca]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset All</span>
            </button>
            <button
              onClick={onClose}
              aria-label="Close"
              className="border border-[var(--rift-border)] bg-[var(--rift-surface-2)] p-1 text-[var(--rift-text-muted)] hover:text-[var(--rift-text)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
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

        <div className="mt-4 flex gap-2 border-t border-[var(--rift-border)] pt-4">
          <button
            onClick={() => onSave(draft)}
            className="rift-chamfer-sm rift-btn rift-display flex-1 bg-[var(--rift-accent)] py-2.5 text-sm font-extrabold uppercase tracking-[0.18em] text-[var(--rift-accent-ink)] hover:bg-[var(--rift-accent-hover)]"
          >
            Save
          </button>
          <button
            onClick={onClose}
            className="rift-btn border border-[var(--rift-border)] bg-[var(--rift-surface-2)] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[var(--rift-text)]"
          >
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
    <div className="flex items-center justify-between border border-[var(--rift-border)] bg-[var(--rift-bg)] px-3 py-2">
      <span className="font-medium text-[var(--rift-text)]">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="border border-[var(--rift-border)] bg-[var(--rift-surface-2)] px-2.5 py-1 text-xs font-semibold text-[var(--rift-text)] outline-none focus:border-[var(--rift-accent)]"
      >
        {options.map(([k, text]) => (
          <option key={k} value={k}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}
