import { WEAPON_LIST, WEAPONS, type ActiveSlot, type WeaponId } from '@deadshot-oss/shared';
import { useEffect, useState } from 'react';
import { netClient, type LobbyRoomSummary } from '../game/netClient.js';
import { useSettingsStore } from '../lib/settingsStore.js';

interface MatchHudProps {
  room: LobbyRoomSummary;
  hud: {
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
  };
  killfeed: Array<{ id: number; killer: string; victim: string; weaponCode: number; isHeadshot: boolean }>;
  chatLines: Array<{ from: string; text: string }>;
  paused: boolean;
  onResume: () => void;
  onLeave: () => void;
  onOpenSettings: () => void;
  onSelectClass: (weaponId: WeaponId) => void;
}

const WEAPON_LABELS = ['AR', 'SMG', 'Sniper', 'Shotgun', 'Knife', 'Frag'];

export function MatchHud({
  room,
  hud,
  killfeed,
  chatLines,
  paused,
  onResume,
  onLeave,
  onOpenSettings,
  onSelectClass
}: MatchHudProps) {
  const settings = useSettingsStore((s) => s.settings);
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [showQuickChat, setShowQuickChat] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatText, setChatText] = useState('');

  useEffect(() => {
    const kb = settings.keybinds;
    const onDown = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;
      if (e.code === kb.scoreboard) {
        e.preventDefault();
        setShowScoreboard(true);
      } else if (e.code === kb.quickChat && hud.alive && !paused) {
        setShowQuickChat((v) => !v);
      } else if (e.code === kb.chat && !paused) {
        setChatOpen((v) => !v);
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
  }, [settings.keybinds, hud.alive, paused]);

  const mins = Math.floor(room.matchRemainingSec / 60);
  const secs = String(room.matchRemainingSec % 60).padStart(2, '0');
  const ch = settings.crosshair;
  const sniperScoped = hud.alive && hud.ads && hud.weaponId === 'sniper' && hud.activeSlot === 0;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none text-white">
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

      {/* Top-Center Score & Timer */}
      <div className="fixed left-1/2 top-3 -translate-x-1/2 flex items-center gap-4 rounded-lg bg-black/55 px-5 py-2 backdrop-blur-md">
        {room.mode === 'tdm' && <span className="text-xl font-black text-sky-400">{room.teamScores[0]}</span>}
        <div className="text-center">
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{room.mode}</div>
          <div className="font-mono text-lg font-black">
            {mins}:{secs}
          </div>
        </div>
        {room.mode === 'tdm' && <span className="text-xl font-black text-rose-400">{room.teamScores[1]}</span>}
      </div>

      {/* Top-Right Killfeed */}
      <div className="fixed right-4 top-4 space-y-1 text-xs">
        {killfeed.slice(-5).map((k) => (
          <div key={k.id} className="flex items-center gap-1.5 rounded bg-black/60 px-3 py-1 backdrop-blur-sm">
            <span className="font-bold text-sky-300">{k.killer}</span>
            <span className="text-slate-400">[{WEAPON_LABELS[k.weaponCode] ?? 'Gun'}]</span>
            {k.isHeadshot && <span className="font-black text-amber-400">HS</span>}
            <span className="font-bold text-rose-300">{k.victim}</span>
          </div>
        ))}
      </div>

      {/* Bottom-Left Chat & Health */}
      <div className="fixed bottom-4 left-4 space-y-2">
        <div className="w-72 space-y-0.5 text-xs">
          {chatLines.slice(-5).map((c, idx) => (
            <div key={idx} className="rounded bg-black/45 px-2 py-0.5">
              <span className="font-bold text-sky-300">{c.from}:</span> {c.text}
            </div>
          ))}
        </div>
        {chatOpen && (
          <form
            className="pointer-events-auto"
            onSubmit={(e) => {
              e.preventDefault();
              if (chatText.trim()) netClient.sendJson({ type: 'match_chat', text: chatText.trim() });
              setChatText('');
              setChatOpen(false);
            }}
          >
            <input
              autoFocus
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.code === 'Escape') setChatOpen(false);
              }}
              placeholder="Say something..."
              className="w-72 rounded bg-black/75 px-3 py-1.5 text-xs text-white outline-none"
            />
          </form>
        )}
        <div className="text-[11px] text-slate-300">[1] Gun · [3] Knife · [4/G] Frag Nade · [R] Reload · [T] Spray</div>
        <div className="flex items-center gap-2 rounded-lg bg-black/60 px-4 py-2 backdrop-blur-md">
          <span className="text-lg font-black text-emerald-400">+ {hud.hp}</span>
          <div className="h-2.5 w-36 overflow-hidden rounded bg-white/15">
            <div className="h-full bg-emerald-400 transition-all" style={{ width: `${Math.min(100, (hud.hp / hud.maxHp) * 100)}%` }} />
          </div>
        </div>
      </div>

      {/* Slide Indicator */}
      {hud.sliding && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 rounded bg-sky-500/80 px-3 py-1 text-xs font-black tracking-widest">
          SLIDING &gt;&gt;&gt;
        </div>
      )}

      {/* Bottom-Right Weapon, Ammo & Frag Nades */}
      <div className="fixed bottom-4 right-4 rounded-lg bg-black/60 px-5 py-3 text-right backdrop-blur-md">
        <div className="text-xs font-bold uppercase tracking-wider text-sky-300">
          {hud.activeSlot === 1 ? 'Combat Knife' : hud.activeSlot === 2 ? 'Frag Grenade' : WEAPONS[hud.weaponId].name}
        </div>
        <div className="font-mono text-2xl font-black">
          {hud.activeSlot === 0 ? `${hud.ammo} / ${hud.maxAmmo}` : hud.activeSlot === 1 ? 'MELEE' : `${hud.nadesLeft} LEFT`}
        </div>
        <div className="mt-0.5 text-xs font-semibold text-amber-300">Frag Nades: {hud.nadesLeft}</div>
      </div>

      {/* Quick Chat Popup */}
      {showQuickChat && (
        <div className="pointer-events-auto fixed bottom-32 left-1/2 -translate-x-1/2 rounded-lg border border-white/15 bg-slate-900/95 p-3 text-xs">
          {[
            ['1', 'Good shot!'],
            ['2', 'Thanks!'],
            ['3', "Let's go!"],
            ['4', 'Sorry!']
          ].map(([k, txt]) => (
            <button
              key={k}
              onClick={() => {
                netClient.sendJson({ type: 'quick_chat', text: txt });
                setShowQuickChat(false);
              }}
              className="mx-1 rounded bg-white/10 px-3 py-1.5 font-bold hover:bg-sky-500"
            >
              [{k}] {txt}
            </button>
          ))}
        </div>
      )}

      {/* Scoreboard [Tab] */}
      {showScoreboard && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/65">
          <div className="w-full max-w-2xl rounded-xl border border-white/15 bg-slate-900/95 p-5">
            <h3 className="mb-3 text-center text-sm font-black uppercase tracking-widest">Scoreboard</h3>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-slate-400">
                <tr>
                  <th className="py-2">Player</th>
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
          <h2 className="mb-1 text-2xl font-black tracking-widest">SELECT CLASS TO SPAWN</h2>
          <p className="mb-6 text-xs font-semibold text-emerald-300">Auto-Equipped: Knife + 2 Frag Nades</p>
          <div className="grid w-full max-w-3xl grid-cols-2 gap-3 sm:grid-cols-4">
            {WEAPON_LIST.map((w) => (
              <button
                key={w.id}
                onClick={() => onSelectClass(w.id)}
                className="flex flex-col items-start rounded-xl border border-white/15 bg-slate-900/95 p-4 text-left transition hover:border-sky-400 hover:bg-sky-500/20"
              >
                <div className="text-base font-black text-white">{w.name}</div>
                <div className="mt-2 space-y-0.5 text-[11px] text-slate-300">
                  <div>Range: {w.rangeLabel}</div>
                  <div>Ammo: {w.magSize}</div>
                  <div>Damage: {w.baseDamage}</div>
                  <div>Reload: {w.reloadSec}s</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Pause Menu [Esc] */}
      {paused && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/80 backdrop-blur-sm">
          <div className="flex w-72 flex-col gap-3 rounded-xl border border-white/15 bg-slate-900 p-6 text-center">
            <h2 className="mb-2 text-xl font-black tracking-widest">PAUSED</h2>
            <button onClick={onResume} className="rounded-lg bg-sky-500 py-2.5 text-sm font-bold uppercase hover:bg-sky-400">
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
