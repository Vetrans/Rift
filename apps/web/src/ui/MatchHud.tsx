import { WEAPONS, type WeaponId } from '@rift/shared';
import { Bomb, Crosshair, Heart, LogOut, Play, Settings, Skull } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { LobbyRoomSummary } from '../game/netClient.js';
import { useSettingsStore } from '../lib/settingsStore.js';

export interface NearbyNadeIndicator {
  id: number;
  distance: number;
  angleRad: number;
}

export interface MatchHudState {
  hp: number;
  maxHp: number;
  ammo: number;
  maxAmmo: number;
  pistolAmmo?: number;
  nadesLeft: number;
  weaponId: WeaponId;
  activeSlot: number;
  alive: boolean;
  sliding: boolean;
  ads: boolean;
  fps?: number;
  pointerLocked?: boolean;
  matchRemainingSec?: number;
  teamScores?: [number, number];
  reloadProgress?: number;
  crosshairSpreadPx?: number;
  lastHit?: { headshot: boolean; at: number };
  recentlyDamaged?: boolean;
  nearbyNades?: NearbyNadeIndicator[];
  eliminatedBy?: { killer: string; headshot: boolean; weaponCode: number };
}

const CLASSES: Array<{ id: WeaponId; name: string; role: string }> = [
  { id: 'ar', name: 'Assault Rifle', role: 'Auto · Mid Range' },
  { id: 'smg', name: 'SMG', role: 'Rapid · Rush' },
  { id: 'sniper', name: 'Sniper Rifle', role: 'Precision · 1-Shot' },
  { id: 'shotgun', name: 'Shotgun', role: 'Pellets · CQC' }
];

const WEAPON_CODE_NAMES: Record<number, string> = {
  0: 'AR',
  1: 'SMG',
  2: 'AWP',
  3: 'SG',
  4: 'KNIFE',
  5: 'FRAG',
  6: 'PISTOL'
};

export function MatchHud({
  room,
  hud,
  lastWeapon = 'ar',
  killfeed,
  paused,
  initialShowScoreboard = false,
  onResume,
  onLeave,
  onOpenSettings,
  onSelectClass
}: {
  room: LobbyRoomSummary;
  hud: MatchHudState;
  lastWeapon?: WeaponId;
  killfeed: Array<{ id: number; killer: string; victim: string; weaponCode: number; isHeadshot: boolean }>;
  paused: boolean;
  initialShowScoreboard?: boolean;
  onResume: () => void;
  onLeave: () => void;
  onOpenSettings: () => void;
  onSelectClass: (w: WeaponId) => void;
}) {
  const [showScoreboard, setShowScoreboard] = useState(initialShowScoreboard);
  const settings = useSettingsStore((s) => s.settings);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.code === settings.keybinds.scoreboard) {
        e.preventDefault();
        setShowScoreboard(true);
      } else if (e.code === 'Space' && !hud.alive && !paused) {
        e.preventDefault();
        onSelectClass(lastWeapon);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code === settings.keybinds.scoreboard) setShowScoreboard(false);
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [hud.alive, lastWeapon, onSelectClass, paused, settings.keybinds.scoreboard]);

  const ch = settings.crosshair;
  const spec = WEAPONS[hud.weaponId];
  const spread = hud.crosshairSpreadPx ?? (hud.sliding ? 12 : hud.ads ? 0 : 4);
  const gap = ch.spacing + spread;
  const chAlpha = ch.alpha / 255;

  const remaining = Math.max(0, Math.floor(hud.matchRemainingSec ?? room.matchRemainingSec ?? 0));
  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  const timerText = `${mins}:${String(secs).padStart(2, '0')}`;
  const reloadPct = Math.max(0, Math.min(1, hud.reloadProgress ?? 0));
  const scores = hud.teamScores ?? room.teamScores;

  const hpPct = Math.max(0, Math.min(100, Math.round((hud.hp / Math.max(1, hud.maxHp)) * 100)));
  const lowHp = hud.alive && hpPct <= 30;
  const hitActive = Boolean(hud.lastHit && performance.now() - hud.lastHit.at < 220);

  const activeWeaponName =
    hud.activeSlot === 1
      ? 'Combat Knife'
      : hud.activeSlot === 2
        ? 'Frag Grenade'
        : hud.activeSlot === 3
          ? 'Tactical Pistol'
          : spec.name;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none text-[var(--rift-text)]">
      {/* Crisp Perimeter Slide Speed Lines — never obscures center */}
      {hud.alive && hud.sliding && !paused && (
        <svg
          data-testid="slide-speed-lines"
          viewBox="0 0 1000 562"
          preserveAspectRatio="none"
          className="fixed inset-0 h-full w-full opacity-55"
        >
          {[
            [18, 36, 125, 110],
            [18, 180, 110, 215],
            [18, 382, 110, 347],
            [18, 526, 125, 452],
            [982, 36, 875, 110],
            [982, 180, 890, 215],
            [982, 382, 890, 347],
            [982, 526, 875, 452]
          ].map(([x1, y1, x2, y2], idx) => (
            <line key={idx} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#f1f4f8" strokeWidth="1.5" strokeOpacity="0.6" />
          ))}
        </svg>
      )}

      {/* Subtle Low-HP / Damage Edge Vignette */}
      {hud.alive && (hud.recentlyDamaged || lowHp) && (
        <div
          data-testid="damage-vignette"
          className="fixed inset-0 transition-opacity duration-150"
          style={{
            boxShadow: hud.recentlyDamaged
              ? 'inset 0 0 72px rgba(239, 68, 68, 0.38)'
              : 'inset 0 0 56px rgba(239, 68, 68, 0.22)'
          }}
        />
      )}

      {/* Frag Grenade Proximity Warning Border + Directional Tag */}
      {hud.alive && (hud.nearbyNades?.length ?? 0) > 0 && (
        <>
          <div
            data-testid="nade-danger-vignette"
            className="fixed inset-0"
            style={{ boxShadow: 'inset 0 0 52px rgba(239, 68, 68, 0.3)' }}
          />
          {hud.nearbyNades!.map((nade) => {
            const radiusPx = 116;
            const dx = Math.sin(nade.angleRad) * radiusPx;
            const dy = -Math.cos(nade.angleRad) * radiusPx;
            return (
              <div
                key={nade.id}
                data-testid="nade-warning-indicator"
                className="fixed left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
                style={{ transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))` }}
              >
                <div className="rift-mono flex items-center gap-1 border border-[var(--rift-danger)] bg-[#240d10] px-2 py-0.5 text-[10px] font-bold text-[#fecaca]">
                  <Bomb className="h-3 w-3 text-[var(--rift-danger)]" />
                  <span>FRAG {Math.round(nade.distance)}m</span>
                </div>
              </div>
            );
          })}
        </>
      )}

      {/* Sniper Optics Reticle when Scoped */}
      {hud.alive && hud.ads && hud.weaponId === 'sniper' && hud.activeSlot === 0 && (
        <div className="fixed inset-0 flex items-center justify-center bg-[radial-gradient(circle,transparent_25%,rgba(4,6,10,0.96)_48%)]">
          <div className="relative h-64 w-64 rounded-full border border-white/30">
            <div className="absolute inset-x-0 top-1/2 h-[1px] bg-white/55" />
            <div className="absolute inset-y-0 left-1/2 w-[1px] bg-white/55" />
            <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 bg-[var(--rift-danger)]" />
          </div>
        </div>
      )}

      {/* Configurable Crosshair + Crisp Hitmarker */}
      {hud.alive && !paused && !(hud.ads && hud.weaponId === 'sniper' && hud.activeSlot === 0) && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <div className="relative" style={{ opacity: chAlpha }}>
            <div style={{ position: 'absolute', left: -gap - ch.length, top: -ch.thickness / 2, width: ch.length, height: ch.thickness, background: ch.color, border: ch.outlineThickness ? `${ch.outlineThickness}px solid #000` : undefined }} />
            <div style={{ position: 'absolute', left: gap, top: -ch.thickness / 2, width: ch.length, height: ch.thickness, background: ch.color, border: ch.outlineThickness ? `${ch.outlineThickness}px solid #000` : undefined }} />
            <div style={{ position: 'absolute', top: -gap - ch.length, left: -ch.thickness / 2, width: ch.thickness, height: ch.length, background: ch.color, border: ch.outlineThickness ? `${ch.outlineThickness}px solid #000` : undefined }} />
            <div style={{ position: 'absolute', top: gap, left: -ch.thickness / 2, width: ch.thickness, height: ch.length, background: ch.color, border: ch.outlineThickness ? `${ch.outlineThickness}px solid #000` : undefined }} />
            {ch.centerDot && (
              <div style={{ position: 'absolute', left: -Math.max(1.5, ch.thickness / 2), top: -Math.max(1.5, ch.thickness / 2), width: Math.max(3, ch.thickness), height: Math.max(3, ch.thickness), background: ch.color }} />
            )}
          </div>

          {hitActive && (
            <svg data-testid="hitmarker" viewBox="-12 -12 24 24" className="fixed left-1/2 top-1/2 h-7 w-7 -translate-x-1/2 -translate-y-1/2">
              {[
                [-9, -9, -4, -4],
                [9, -9, 4, -4],
                [-9, 9, -4, 4],
                [9, 9, 4, 4]
              ].map(([x1, y1, x2, y2], idx) => (
                <line
                  key={idx}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={hud.lastHit?.headshot ? '#ef4444' : '#f1f4f8'}
                  strokeWidth="2"
                />
              ))}
            </svg>
          )}
        </div>
      )}

      {/* Top-Left Compact FPS / Room Telemetry */}
      {settings.general.showFpsPing && (
        <div
          data-testid="fps-counter"
          className="rift-mono fixed left-4 top-3 border border-[var(--rift-border)] bg-[var(--rift-bg-overlay)] px-2.5 py-1 text-[10px] font-semibold tracking-wider text-[var(--rift-text-muted)]"
        >
          {hud.fps ?? 60} FPS // {room.mapId.toUpperCase()}
        </div>
      )}

      {/* Compact Top Round Timer + Team Scores */}
      <div className="fixed left-1/2 top-3 -translate-x-1/2 flex flex-col items-center gap-1.5">
        <div className="rift-chamfer-sm flex items-center gap-4 border border-[var(--rift-border)] bg-[var(--rift-bg-overlay)] px-4 py-1.5 text-xs font-bold">
          {room.mode === 'tdm' && (
            <span className="rift-display rift-num text-xl font-extrabold text-[var(--rift-ally)]">{scores[0]}</span>
          )}
          <div className="text-center leading-none">
            <div data-testid="match-timer" className="rift-display rift-num text-2xl font-extrabold tracking-widest text-[var(--rift-text)]">
              {timerText}
            </div>
          </div>
          {room.mode === 'tdm' && (
            <span className="rift-display rift-num text-xl font-extrabold text-[var(--rift-enemy)]">{scores[1]}</span>
          )}
        </div>

        {/* Non-obstructive Aim Lock Prompt anchored beneath Timer */}
        {hud.alive && !paused && hud.pointerLocked === false && (
          <div className="flex items-center gap-1.5 border border-[var(--rift-border-strong)] bg-[var(--rift-bg-overlay)] px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-[var(--rift-accent)]">
            <Crosshair className="h-3 w-3" />
            <span>Click anywhere to lock aim · [ESC] Menu</span>
          </div>
        )}
      </div>

      {/* Top-Right Compact Fading Killfeed */}
      <div className="fixed right-4 top-3 flex w-64 flex-col gap-1 text-[11px]">
        {killfeed.slice(-5).map((k) => (
          <div key={k.id} className="flex items-center justify-between border-r-2 border-[var(--rift-accent)] bg-[var(--rift-bg-overlay)] px-2.5 py-1 font-medium">
            <span className="truncate text-[var(--rift-ally)]">{k.killer}</span>
            <span className="rift-mono mx-1.5 text-[9px] text-[var(--rift-text-muted)]">
              [{WEAPON_CODE_NAMES[k.weaponCode] ?? 'GUN'}
              {k.isHeadshot ? ' HS' : ''}]
            </span>
            <span className="truncate text-[var(--rift-enemy)]">{k.victim}</span>
          </div>
        ))}
      </div>

      {/* Bottom-Left Tactical Health Bar */}
      {hud.alive && (
        <div className="fixed bottom-4 left-4 w-56 border border-[var(--rift-border)] bg-[var(--rift-bg-overlay)] px-3.5 py-2.5">
          <div className="flex items-baseline justify-between">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-[var(--rift-text-muted)]">
              <Heart className={`h-3 w-3 ${lowHp ? 'text-[var(--rift-danger)]' : 'text-[var(--rift-ally)]'}`} />
              <span>HP</span>
            </div>
            <div className={`rift-display rift-num text-3xl font-extrabold leading-none ${lowHp ? 'text-[var(--rift-danger)]' : 'text-[var(--rift-text)]'}`}>
              {hud.hp}
            </div>
          </div>
          <div className="mt-2 h-1.5 w-full bg-[var(--rift-surface-2)]">
            <div
              className={`h-full transition-all duration-100 ${lowHp ? 'bg-[var(--rift-danger)]' : 'bg-[var(--rift-ally)]'}`}
              style={{ width: `${hpPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Bottom-Right Weapon Readout + 4-Slot Strip */}
      {hud.alive && (
        <div className="fixed bottom-4 right-4 flex flex-col items-end gap-1.5">
          {reloadPct > 0 && (
            <div className="w-52 border border-[var(--rift-accent)] bg-[var(--rift-bg-overlay)] px-3 py-1.5">
              <div className="mb-1 flex justify-between text-[10px] font-bold uppercase tracking-widest text-[var(--rift-accent)]">
                <span>RELOADING</span>
                <span className="rift-mono">{Math.round(reloadPct * 100)}%</span>
              </div>
              <div className="h-1 w-full bg-[var(--rift-surface-2)]">
                <div className="h-full bg-[var(--rift-accent)] transition-all duration-75" style={{ width: `${Math.round(reloadPct * 100)}%` }} />
              </div>
            </div>
          )}

          <div className="border border-[var(--rift-border)] bg-[var(--rift-bg-overlay)] px-4 py-2 text-right">
            <div className="text-[10px] font-bold uppercase tracking-widest text-[var(--rift-accent)]">{activeWeaponName}</div>
            <div className="rift-display rift-num text-3xl font-extrabold leading-none text-[var(--rift-text)]">
              {hud.activeSlot === 1 ? 'MELEE' : hud.activeSlot === 2 ? `x${hud.nadesLeft}` : `${hud.ammo} / ${hud.maxAmmo}`}
            </div>
          </div>

          <div data-testid="weapon-hotbar" className="rift-mono flex gap-1 text-[10px] font-bold">
            {[
              { slot: 0, label: `[1]${spec.name.split(' ')[0]}` },
              { slot: 3, label: '[2]Pistol' },
              { slot: 1, label: '[3]Knife' },
              { slot: 2, label: `[4]Frag x${hud.nadesLeft}` }
            ].map((item) => {
              const active = hud.activeSlot === item.slot;
              return (
                <div
                  key={item.slot}
                  data-active={String(active)}
                  className={`border px-2 py-1 ${
                    active
                      ? 'border-[var(--rift-accent)] bg-[var(--rift-surface-2)] text-[var(--rift-accent)]'
                      : 'border-[var(--rift-border)] bg-[var(--rift-bg-overlay)] text-[var(--rift-text-muted)]'
                  }`}
                >
                  {item.label}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Scoreboard Overlay (TAB) */}
      {showScoreboard && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
          <div className="rift-chamfer-lg w-full max-w-2xl border border-[var(--rift-border-strong)] bg-[var(--rift-surface)] p-5">
            <div className="mb-3 flex items-center justify-between border-b border-[var(--rift-border)] pb-2">
              <span className="rift-display text-xl font-extrabold uppercase tracking-wider">Scoreboard</span>
              <span className="rift-mono text-[11px] uppercase text-[var(--rift-text-muted)]">
                {room.mapId} // {room.mode} // {room.code}
              </span>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="rift-mono border-b border-[var(--rift-border)] text-[10px] uppercase text-[var(--rift-text-muted)]">
                <tr>
                  <th className="py-2">Operator</th>
                  <th className="py-2">Team</th>
                  <th className="py-2 text-right">K</th>
                  <th className="py-2 text-right">D</th>
                  <th className="py-2 text-right">PTS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rift-border)]">
                {[...room.players]
                  .sort((a, b) => b.score - a.score)
                  .map((p) => (
                    <tr key={p.userId}>
                      <td className="py-2 font-bold text-[var(--rift-text)]">{p.username}</td>
                      <td className={`rift-mono py-2 font-semibold ${p.team === 0 ? 'text-[var(--rift-ally)]' : 'text-[var(--rift-enemy)]'}`}>
                        {room.mode === 'ffa' ? 'FFA' : p.team === 0 ? 'ALPHA' : 'BRAVO'}
                      </td>
                      <td className="rift-mono rift-num py-2 text-right">{p.kills}</td>
                      <td className="rift-mono rift-num py-2 text-right text-[var(--rift-text-muted)]">{p.deaths}</td>
                      <td className="rift-mono rift-num py-2 text-right font-bold text-[var(--rift-accent)]">{p.score}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Spawn / Respawn Class Selector */}
      {!hud.alive && !paused && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
          <div className="rift-chamfer-lg w-full max-w-2xl border border-[var(--rift-border-strong)] bg-[var(--rift-surface)] p-6">
            {hud.eliminatedBy && (
              <div
                data-testid="eliminated-banner"
                className="mb-4 flex items-center justify-center gap-2 border border-[var(--rift-danger)] bg-[#240d10] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#fecaca]"
              >
                <Skull className="h-4 w-4 text-[var(--rift-danger)]" />
                <span>
                  Eliminated by <strong className="text-white">{hud.eliminatedBy.killer}</strong> ({WEAPON_CODE_NAMES[hud.eliminatedBy.weaponCode] ?? 'Rifle'}
                  {hud.eliminatedBy.headshot ? ' · HEADSHOT' : ''})
                </span>
              </div>
            )}

            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rift-border)] pb-3">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-[var(--rift-accent)]">Deployment</div>
                <div className="rift-display text-2xl font-extrabold uppercase tracking-wider">SELECT OPERATOR CLASS</div>
              </div>
              <button
                onClick={() => onSelectClass(lastWeapon)}
                className="rift-chamfer-sm rift-btn rift-display inline-flex items-center gap-2 bg-[var(--rift-accent)] px-5 py-2 text-sm font-extrabold uppercase tracking-widest text-[var(--rift-accent-ink)] hover:bg-[var(--rift-accent-hover)]"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>[SPACE] Deploy ({WEAPONS[lastWeapon].name.split(' ')[0]})</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {CLASSES.map((c) => {
                const isLast = c.id === lastWeapon;
                return (
                  <button
                    key={c.id}
                    onClick={() => onSelectClass(c.id)}
                    className={`rift-chamfer-sm rift-btn border p-4 text-left ${
                      isLast
                        ? 'border-[var(--rift-accent)] bg-[var(--rift-surface-2)]'
                        : 'border-[var(--rift-border)] bg-[var(--rift-bg)] hover:border-[var(--rift-border-strong)] hover:bg-[var(--rift-surface-2)]'
                    }`}
                  >
                    <div className="rift-display text-base font-extrabold uppercase text-[var(--rift-text)]">{c.name}</div>
                    <div className="mt-1 text-[11px] font-medium text-[var(--rift-text-muted)]">{c.role}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Escape Pause Overlay */}
      {paused && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
          <div className="rift-chamfer-lg flex w-72 flex-col gap-2.5 border border-[var(--rift-border-strong)] bg-[var(--rift-surface)] p-6">
            <h2 className="rift-display mb-2 border-b border-[var(--rift-border)] pb-2 text-center text-2xl font-extrabold uppercase tracking-[0.22em]">
              PAUSED
            </h2>
            <button
              onClick={onResume}
              className="rift-chamfer-sm rift-btn rift-display bg-[var(--rift-accent)] py-2.5 text-sm font-extrabold uppercase tracking-widest text-[var(--rift-accent-ink)] hover:bg-[var(--rift-accent-hover)]"
            >
              Resume Game
            </button>
            <button
              onClick={onOpenSettings}
              className="rift-btn inline-flex items-center justify-center gap-2 border border-[var(--rift-border)] bg-[var(--rift-bg)] py-2.5 text-xs font-bold uppercase tracking-wider hover:border-[var(--rift-border-strong)]"
            >
              <Settings className="h-3.5 w-3.5 text-[var(--rift-text-muted)]" />
              <span>Settings</span>
            </button>
            <button
              onClick={onLeave}
              className="rift-btn inline-flex items-center justify-center gap-2 border border-[var(--rift-danger)] bg-[#240d10] py-2.5 text-xs font-bold uppercase tracking-wider text-[#fecaca] hover:bg-[var(--rift-danger)] hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Leave Match</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
