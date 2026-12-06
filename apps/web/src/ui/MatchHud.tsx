import { WEAPON_LIST, WEAPONS, type ActiveSlot, type WeaponId } from '@rift/shared';
import { useEffect, useState } from 'react';
import { type LobbyRoomSummary } from '../game/netClient.js';
import { useSettingsStore } from '../lib/settingsStore.js';

export interface NearbyNadeIndicator {
  id: number;
  distance: number;
  /** Radians clockwise from top of screen (0 = in front, PI/2 = right, -PI/2 = left, PI = behind) */
  angleRad: number;
}

export interface MatchHudState {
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
  nearbyNades?: NearbyNadeIndicator[];
}

interface MatchHudProps {
  room: LobbyRoomSummary;
  hud: MatchHudState;
  killfeed: Array<{ id: number; killer: string; victim: string; weaponCode: number; isHeadshot: boolean }>;
  paused: boolean;
  onResume: () => void;
  onLeave: () => void;
  onOpenSettings: () => void;
  onSelectClass: (weaponId: WeaponId) => void;
}

const WEAPON_LABELS = ['AR', 'SMG', 'Sniper', 'Shotgun', 'Knife', 'Frag'];

const SLIDE_STREAK_ANGLES = [0, 15, 32, 50, 68, 86, 104, 122, 140, 158, 176, 195, 214, 232, 250, 268, 286, 304, 322, 342];

export function MatchHud({
  room,
  hud,
  killfeed,
  paused,
  onResume,
  onLeave,
  onOpenSettings,
  onSelectClass
}: MatchHudProps) {
  const settings = useSettingsStore((s) => s.settings);
  const [showScoreboard, setShowScoreboard] = useState(false);

  useEffect(() => {
    const kb = settings.keybinds;
    const onDown = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;
      if (e.code === kb.scoreboard) {
        e.preventDefault();
        setShowScoreboard(true);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code === kb.scoreboard) setShowScoreboard(false);
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [settings.keybinds]);

  const remainingSec = Math.max(0, Math.floor(hud.matchRemainingSec ?? room.matchRemainingSec));
  const scores = hud.teamScores ?? room.teamScores;
  const mins = Math.floor(remainingSec / 60);
  const secs = String(remainingSec % 60).padStart(2, '0');
  const ch = settings.crosshair;
  const reloading = (hud.reloadProgress ?? 0) > 0 && hud.activeSlot === 0;
  const sniperScoped = hud.alive && hud.ads && hud.weaponId === 'sniper' && hud.activeSlot === 0 && !reloading;
  const nearbyNades = hud.nearbyNades ?? [];
  const closestNadeDist = nearbyNades.reduce((min, n) => Math.min(min, n.distance), 99);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none text-white">
      {/* Smooth Radial Slide Speed Streaks along Screen Edges */}
      {hud.alive && hud.sliding && !paused && (
        <div
          data-testid="slide-speed-lines"
          className="fixed inset-0 overflow-hidden"
          style={{
            background: 'radial-gradient(circle, transparent 52%, rgba(255,255,255,0.12) 100%)'
          }}
        >
          {SLIDE_STREAK_ANGLES.map((deg) => (
            <div
              key={deg}
              className="absolute left-1/2 top-1/2 h-[2px] w-[58vw] origin-left"
              style={{
                transform: `rotate(${deg}deg) translateX(26vw)`,
                background: 'linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,0.34) 55%, rgba(255,255,255,0.06) 100%)'
              }}
            />
          ))}
        </div>
      )}

      {/* Incoming Frag Grenade Red Danger Vignette & Directional Warning Indicators */}
      {hud.alive && nearbyNades.length > 0 && (
        <>
          <div
            data-testid="nade-danger-vignette"
            className="fixed inset-0 transition-opacity duration-150"
            style={{
              background: `radial-gradient(circle, transparent 48%, rgba(239,68,68,${Math.max(
                0.18,
                Math.min(0.55, (14 - closestNadeDist) * 0.045)
              )}) 100%)`
            }}
          />
          <div className="fixed inset-0 flex items-center justify-center">
            {nearbyNades.map((n) => (
              <div
                key={n.id}
                data-testid="nade-warning-indicator"
                className="absolute"
                style={{
                  transform: `rotate(${n.angleRad}rad) translateY(-108px)`
                }}
              >
                <div
                  className="flex flex-col items-center gap-0.5"
                  style={{ transform: `rotate(${-n.angleRad}rad)` }}
                >
                  <div className="flex h-8 w-8 animate-pulse items-center justify-center rounded-full border-2 border-rose-400 bg-rose-600/85 shadow-lg shadow-rose-600/60">
                    <span className="text-[11px] font-black text-white">!</span>
                  </div>
                  <span className="rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-black text-rose-300">
                    FRAG {n.distance.toFixed(0)}m
                  </span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Sniper Scope Overlay */}
      {sniperScoped && (
        <div
          className="fixed inset-0 z-10 flex items-center justify-center"
          style={{
            background: 'radial-gradient(circle, transparent 28%, rgba(0,0,0,0.96) 38%)'
          }}
        >
          <div className="h-[1px] w-screen bg-black/80" />
          <div className="absolute h-screen w-[1px] bg-black/80" />
          <div className="absolute h-2 w-2 rounded-full bg-rose-500" />
        </div>
      )}

      {/* Dynamic Crosshair */}
      {hud.alive && !paused && !sniperScoped && (
        <div className="fixed inset-0 flex items-center justify-center">
          <div className="relative">
            {ch.centerDot && (
              <div
                style={{
                  width: ch.thickness,
                  height: ch.thickness,
                  backgroundColor: ch.color,
                  opacity: ch.alpha / 255
                }}
              />
            )}
            {[
              { left: -(ch.spacing + ch.length), top: -ch.thickness / 2, width: ch.length, height: ch.thickness },
              { left: ch.spacing, top: -ch.thickness / 2, width: ch.length, height: ch.thickness },
              { left: -ch.thickness / 2, top: -(ch.spacing + ch.length), width: ch.thickness, height: ch.length },
              { left: -ch.thickness / 2, top: ch.spacing, width: ch.thickness, height: ch.length }
            ].map((bar, idx) => (
              <div
                key={idx}
                className="absolute"
                style={{
                  ...bar,
                  backgroundColor: ch.color,
                  opacity: ch.alpha / 255,
                  boxShadow: ch.outlineThickness > 0 ? `0 0 0 ${ch.outlineThickness}px rgba(0,0,0,${ch.outlineAlpha / 255})` : undefined
                }}
              />
            ))}
          </div>
        </div>
      )}

      {/* Top-Center Live Match Timer & Scoreboard Pill */}
      <div className="fixed left-1/2 top-3 flex -translate-x-1/2 items-center gap-5 rounded-lg border border-white/10 bg-[#060914]/80 px-5 py-2 backdrop-blur-xl">
        {room.mode === 'tdm' && <span className="font-mono text-xl font-black text-cyan-400">{scores[0]}</span>}
        <div className="text-center">
          <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-slate-400">{room.mode}</div>
          <div data-testid="match-timer" className="font-mono text-lg font-black tabular-nums text-white">
            {mins}:{secs}
          </div>
        </div>
        {room.mode === 'tdm' && <span className="font-mono text-xl font-black text-violet-400">{scores[1]}</span>}
      </div>

      {/* Top-Right Killfeed */}
      <div className="fixed right-4 top-4 space-y-1 text-xs">
        {killfeed.slice(-5).map((k) => (
          <div key={k.id} className="flex items-center gap-1.5 rounded border border-white/10 bg-[#070a0f]/75 px-3 py-1 backdrop-blur-md">
            <span className="font-bold text-cyan-300">{k.killer}</span>
            <span className="text-slate-400">[{WEAPON_LABELS[k.weaponCode] ?? 'Gun'}]</span>
            {k.isHeadshot && <span className="font-black text-amber-400">HS</span>}
            <span className="font-bold text-rose-300">{k.victim}</span>
          </div>
        ))}
      </div>

      {/* Bottom-Left Keybind Hint & Tactical Armor/HP Module */}
      <div className="fixed bottom-4 left-4 space-y-2">
        <div className="text-[11px] font-medium text-slate-300/80">[1] Primary · [3] Knife · [4/G] Frag · [R] Reload · [Shift] Slide</div>
        <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-[#070a0f]/75 px-4 py-2.5 backdrop-blur-xl">
          <span className="font-mono text-lg font-black text-emerald-400">+ {hud.hp}</span>
          <div className="h-2.5 w-36 overflow-hidden rounded-sm bg-white/15">
            <div className="h-full bg-emerald-400 transition-all" style={{ width: `${Math.min(100, (hud.hp / hud.maxHp) * 100)}%` }} />
          </div>
        </div>
      </div>

      {/* Slide Indicator */}
      {hud.sliding && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 rounded border border-violet-400/50 bg-violet-500/20 px-3.5 py-1 text-[11px] font-black tracking-[0.22em] text-violet-200 backdrop-blur-md">
          SLIDE
        </div>
      )}

      {/* Bottom-Right Weapon, Ammo & Live Reload Module */}
      <div className="fixed bottom-4 right-4 min-w-[168px] rounded-lg border border-white/10 bg-[#070a0f]/75 px-5 py-3 text-right backdrop-blur-xl">
        <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-cyan-300">
          {hud.activeSlot === 1 ? 'Combat Knife' : hud.activeSlot === 2 ? 'Frag Grenade' : WEAPONS[hud.weaponId].name}
        </div>
        <div className="font-mono text-2xl font-black tabular-nums">
          {hud.activeSlot === 0 ? `${hud.ammo} / ${hud.maxAmmo}` : hud.activeSlot === 1 ? 'MELEE' : `${hud.nadesLeft} LEFT`}
        </div>
        {reloading ? (
          <div className="mt-1">
            <div className="mb-0.5 text-[10px] font-black uppercase tracking-widest text-amber-300">RELOADING</div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-white/15">
              <div className="h-full bg-amber-400" style={{ width: `${Math.min(100, Math.round((hud.reloadProgress ?? 0) * 100))}%` }} />
            </div>
          </div>
        ) : (
          <div className="mt-0.5 text-xs font-semibold text-amber-300">Frag Nades: {hud.nadesLeft}</div>
        )}
      </div>

      {/* Scoreboard [Tab] */}
      {showScoreboard && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/65 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-xl border border-white/10 bg-[#0b0f17]/95 p-5">
            <h3 className="mb-3 text-center text-sm font-black uppercase tracking-[0.22em]">Scoreboard</h3>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-slate-400">
                <tr>
                  <th className="py-2">Operator</th>
                  <th>Team</th>
                  <th>Score</th>
                  <th>K</th>
                  <th>D</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {room.players.map((p) => (
                  <tr key={p.userId}>
                    <td className="py-2 font-bold">{p.username}</td>
                    <td>{room.mode === 'ffa' ? 'FFA' : p.team === 0 ? 'Alpha' : 'Bravo'}</td>
                    <td className="font-mono">{p.score}</td>
                    <td className="font-mono">{p.kills}</td>
                    <td className="font-mono">{p.deaths}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Spawn / Respawn Class Selector */}
      {!hud.alive && !paused && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex flex-col items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <h2 className="mb-1 text-2xl font-black tracking-[0.2em]">DEPLOY LOADOUT</h2>
          <p className="mb-6 text-xs font-semibold uppercase tracking-widest text-cyan-300">Standard Issue: Combat Knife + 2 Frag Nades</p>
          <div className="grid w-full max-w-3xl grid-cols-2 gap-3 sm:grid-cols-4">
            {WEAPON_LIST.map((w) => (
              <button
                key={w.id}
                onClick={() => onSelectClass(w.id)}
                className="flex flex-col items-start rounded-lg border border-white/10 bg-[#0b0f17]/95 p-4 text-left transition hover:border-cyan-400 hover:bg-cyan-500/15"
              >
                <div className="text-base font-black text-white">{w.name}</div>
                <div className="mt-2 space-y-0.5 font-mono text-[11px] text-slate-300">
                  <div>RNG: {w.rangeLabel}</div>
                  <div>MAG: {w.magSize}</div>
                  <div>DMG: {w.baseDamage}</div>
                  <div>RLD: {w.reloadSec}s</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Pause Menu [Esc] */}
      {paused && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/80 backdrop-blur-sm">
          <div className="flex w-72 flex-col gap-3 rounded-xl border border-white/10 bg-[#080b14] p-6 text-center">
            <h2 className="mb-2 text-xl font-black tracking-[0.22em]">PAUSED</h2>
            <button onClick={onResume} className="rounded-lg bg-gradient-to-r from-cyan-400 to-violet-500 py-2.5 text-sm font-black uppercase text-slate-950 hover:brightness-110">
              Resume Game
            </button>
            <button onClick={onOpenSettings} className="rounded-lg bg-white/10 py-2.5 text-sm font-bold uppercase hover:bg-white/20">
              Settings
            </button>
            <button onClick={onLeave} className="rounded-lg bg-rose-600 py-2.5 text-sm font-bold uppercase hover:bg-rose-500">
              Leave Match
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
