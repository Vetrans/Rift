import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { soundEngine } from '../lib/audio.js';
import { useSettingsStore } from '../lib/settingsStore.js';

type TabId = 'general' | 'controls' | 'keybinds' | 'audio' | 'video' | 'crosshair' | 'controller';

const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'general', label: 'GENERAL' },
  { id: 'controls', label: 'CONTROLS' },
  { id: 'keybinds', label: 'KEYBINDS' },
  { id: 'audio', label: 'AUDIO' },
  { id: 'video', label: 'VIDEO' },
  { id: 'crosshair', label: 'CROSSHAIR' },
  { id: 'controller', label: 'CONTROLLER' }
];

const KEYBIND_LABELS: Array<[string, string]> = [
  ['forward', 'Forward'],
  ['backward', 'Backward'],
  ['left', 'Left'],
  ['right', 'Right'],
  ['jump', 'Jump'],
  ['slide', 'Slide'],
  ['crouch', 'Crouch'],
  ['reload', 'Reload'],
  ['weapon1', 'Primary Gun'],
  ['pistol', 'Pistol (Slot 2)'],
  ['knife', 'Knife (Slot 3)'],
  ['frag', 'Frag Nade (Slot 4)'],
  ['fragAlt', 'Quick Frag Nade'],
  ['scoreboard', 'Scoreboard']
];

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<TabId>('general');
  const [listeningKey, setListeningKey] = useState<string | null>(null);
  const [gamepadName, setGamepadName] = useState('No controller connected');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const store = useSettingsStore();
  const s = store.settings;

  // Poll Gamepad status when on Controller tab
  useEffect(() => {
    if (tab !== 'controller') return;
    const poll = () => {
      const pads = navigator.getGamepads?.() ?? [];
      const active = pads.find((p) => p !== null);
      setGamepadName(active ? active.id : 'No controller connected');
    };
    poll();
    const id = setInterval(poll, 500);
    return () => clearInterval(id);
  }, [tab]);

  // Listen for key rebinding
  useEffect(() => {
    if (!listeningKey) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code !== 'Escape') {
        store.updateKeybind(listeningKey, e.code);
      }
      setListeningKey(null);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [listeningKey, store]);

  // Sticky live crosshair preview canvas
  useEffect(() => {
    if (tab !== 'crosshair' || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h / 2;
    const c = s.crosshair;
    const alpha = c.alpha / 255;
    const outAlpha = c.outlineAlpha / 255;

    const drawArm = (x: number, y: number, rw: number, rh: number) => {
      if (c.outlineThickness > 0) {
        ctx.fillStyle = `rgba(0, 0, 0, ${outAlpha})`;
        ctx.fillRect(x - c.outlineThickness, y - c.outlineThickness, rw + c.outlineThickness * 2, rh + c.outlineThickness * 2);
      }
      ctx.globalAlpha = alpha;
      ctx.fillStyle = c.color;
      ctx.fillRect(x, y, rw, rh);
      ctx.globalAlpha = 1;
    };

    // 4 crosshair bars
    drawArm(cx - c.spacing - c.length, cy - c.thickness / 2, c.length, c.thickness);
    drawArm(cx + c.spacing, cy - c.thickness / 2, c.length, c.thickness);
    drawArm(cx - c.thickness / 2, cy - c.spacing - c.length, c.thickness, c.length);
    drawArm(cx - c.thickness / 2, cy + c.spacing, c.thickness, c.length);

    if (c.centerDot) {
      drawArm(cx - c.thickness / 2, cy - c.thickness / 2, c.thickness, c.thickness);
    }
  }, [tab, s.crosshair]);

  const handleClose = () => {
    soundEngine.playUiClick();
    void api.saveSettings(useSettingsStore.getState().settings).catch(() => {});
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex h-[620px] w-full max-w-4xl overflow-hidden rounded-xl border border-white/10 bg-[#080b14] shadow-2xl">
        {/* Sidebar */}
        <div className="flex w-48 shrink-0 flex-col border-r border-white/10 bg-[#05070e]/90 p-3">
          <h2 className="mb-3 px-2 text-xs font-bold tracking-[0.22em] text-cyan-400">SETTINGS</h2>
          <div className="flex flex-1 flex-col gap-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  soundEngine.playUiClick();
                  setTab(t.id);
                }}
                className={`rounded-md px-3 py-2 text-left text-xs font-black tracking-wider transition ${
                  tab === t.id
                    ? 'bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button
            onClick={() => {
              soundEngine.playUiClick();
              store.resetAll();
            }}
            className="mt-2 rounded-md border border-rose-500/40 bg-rose-500/10 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/20"
          >
            Reset All
          </button>
        </div>

        {/* Content */}
        <div className="flex flex-1 flex-col">
          <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
            <h3 className="text-sm font-black uppercase tracking-widest text-white">{tab}</h3>
            <button aria-label="Close" onClick={handleClose} className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white">
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-4 text-sm">
            {tab === 'general' && (
              <>
                <SelectRow
                  label="Region"
                  value={s.general.region}
                  options={[['global', 'Global (Primary)']]}
                  onChange={(v) => store.updateGeneral({ region: v })}
                />
                <SelectRow
                  label="Language"
                  value={s.general.language}
                  options={[
                    ['en', 'English'],
                    ['es', 'Español'],
                    ['hi', 'हिन्दी'],
                    ['zh', '中文']
                  ]}
                  onChange={(v) => store.updateGeneral({ language: v as 'en' | 'es' | 'hi' | 'zh' })}
                />
                <ToggleRow label="Show FPS / Ping" value={s.general.showFpsPing} onChange={(v) => store.updateGeneral({ showFpsPing: v })} />
                <ToggleRow label="Left-Handed Viewmodel" value={s.general.leftHanded} onChange={(v) => store.updateGeneral({ leftHanded: v })} />
              </>
            )}

            {tab === 'controls' && (
              <>
                <ToggleRow label="Raw Mouse Input" value={s.controls.rawMouseInput} onChange={(v) => store.updateControls({ rawMouseInput: v })} />
                <ToggleRow label="Invert Mouse Y" value={s.controls.invertMouseY} onChange={(v) => store.updateControls({ invertMouseY: v })} />
                <SliderRow label="Sensitivity" min={0.1} max={10} step={0.1} value={s.controls.sensitivity} onChange={(v) => store.updateControls({ sensitivity: v })} />
                <SliderRow label="Zoom Sens Multiplier" min={0.1} max={2} step={0.05} value={s.controls.zoomSensMultiplier} onChange={(v) => store.updateControls({ zoomSensMultiplier: v })} />
                <ToggleRow label="Toggle ADS" value={s.controls.toggleAds} onChange={(v) => store.updateControls({ toggleAds: v })} />
              </>
            )}

            {tab === 'keybinds' && (
              <div className="space-y-2">
                {KEYBIND_LABELS.map(([action, label]) => (
                  <div key={action} className="flex items-center justify-between rounded bg-white/5 px-4 py-2">
                    <span className="text-slate-200">{label}</span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setListeningKey(action)}
                        className={`min-w-32 rounded px-3 py-1.5 text-xs font-bold ${
                          listeningKey === action ? 'bg-cyan-400 text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/20'
                        }`}
                      >
                        {listeningKey === action ? 'Press Key...' : s.keybinds[action] || 'Unbound'}
                      </button>
                      <button
                        onClick={() => store.clearKeybind(action)}
                        className="rounded bg-rose-500/20 px-2.5 py-1.5 text-xs font-bold text-rose-300 hover:bg-rose-500/40"
                      >
                        X
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {tab === 'audio' && (
              <>
                <SliderRow label="Master Volume" min={0} max={100} step={1} value={s.audio.masterVolume} onChange={(v) => store.updateAudio({ masterVolume: v })} />
                <SliderRow label="Sound Effects" min={0} max={100} step={1} value={s.audio.sfxVolume} onChange={(v) => store.updateAudio({ sfxVolume: v })} />
                <SliderRow label="Ambient Noise" min={0} max={100} step={1} value={s.audio.ambientVolume} onChange={(v) => store.updateAudio({ ambientVolume: v })} />
              </>
            )}

            {tab === 'video' && (
              <>
                <ToggleRow label="Anti-Aliasing" value={s.video.antiAliasing} onChange={(v) => store.updateVideo({ antiAliasing: v })} />
                <ToggleRow label="Low Latency Rendering" value={s.video.lowLatencyRendering} onChange={(v) => store.updateVideo({ lowLatencyRendering: v })} />
                <SliderRow label="Field of View (FOV)" min={60} max={120} step={1} value={s.video.fov} onChange={(v) => store.updateVideo({ fov: v })} />
                <SliderRow label="Resolution Scale" min={0.5} max={1.5} step={0.05} value={s.video.resolutionScale} onChange={(v) => store.updateVideo({ resolutionScale: v })} />
                <ToggleRow label="First-Person Bullet Tracers" value={s.video.fpBulletTracers} onChange={(v) => store.updateVideo({ fpBulletTracers: v })} />
                <SelectRow
                  label="Enemy Outline"
                  value={s.video.enemyOutline}
                  options={[
                    ['red', 'Red'],
                    ['orange', 'Orange'],
                    ['purple', 'Purple'],
                    ['off', 'Off']
                  ]}
                  onChange={(v) => store.updateVideo({ enemyOutline: v as 'red' | 'orange' | 'purple' | 'off' })}
                />
              </>
            )}

            {tab === 'crosshair' && (
              <div className="space-y-4">
                <div className="sticky top-0 z-10 flex h-28 items-center justify-center rounded-lg border border-white/10 bg-[#05070e]/90 backdrop-blur-md">
                  <canvas ref={canvasRef} width={220} height={96} />
                </div>
                <ToggleRow label="Static Crosshair" value={s.crosshair.staticCrosshair} onChange={(v) => store.updateCrosshair({ staticCrosshair: v })} />
                <ToggleRow label="Center Dot" value={s.crosshair.centerDot} onChange={(v) => store.updateCrosshair({ centerDot: v })} />
                <div className="flex items-center justify-between rounded bg-white/5 px-4 py-2.5">
                  <span>Color</span>
                  <input type="color" value={s.crosshair.color} onChange={(e) => store.updateCrosshair({ color: e.target.value })} className="h-8 w-14 cursor-pointer bg-transparent" />
                </div>
                <SliderRow label="Alpha" min={0} max={255} step={1} value={s.crosshair.alpha} onChange={(v) => store.updateCrosshair({ alpha: v })} />
                <SliderRow label="Thickness" min={1} max={10} step={1} value={s.crosshair.thickness} onChange={(v) => store.updateCrosshair({ thickness: v })} />
                <SliderRow label="Length" min={2} max={30} step={1} value={s.crosshair.length} onChange={(v) => store.updateCrosshair({ length: v })} />
                <SliderRow label="Spacing" min={0} max={20} step={1} value={s.crosshair.spacing} onChange={(v) => store.updateCrosshair({ spacing: v })} />
                <SliderRow label="Outline Thickness" min={0} max={5} step={1} value={s.crosshair.outlineThickness} onChange={(v) => store.updateCrosshair({ outlineThickness: v })} />
              </div>
            )}

            {tab === 'controller' && (
              <>
                <div className="flex items-center justify-between rounded bg-white/5 px-4 py-2.5">
                  <span className="text-slate-300">Active Controller</span>
                  <span className="text-xs font-mono text-cyan-300">{gamepadName}</span>
                </div>
                <ToggleRow label="Enable Gamepad" value={s.controller.enableGamepad} onChange={(v) => store.updateController({ enableGamepad: v })} />
                <SliderRow label="Horizontal Sensitivity" min={0.2} max={5} step={0.1} value={s.controller.horizontalSens} onChange={(v) => store.updateController({ horizontalSens: v })} />
                <SliderRow label="Vertical Sensitivity" min={0.2} max={5} step={0.1} value={s.controller.verticalSens} onChange={(v) => store.updateController({ verticalSens: v })} />
                <SliderRow label="ADS Multiplier" min={0.2} max={2} step={0.05} value={s.controller.adsMultiplier} onChange={(v) => store.updateController({ adsMultiplier: v })} />
                <SliderRow label="Aim Assist Strength" min={0} max={1} step={0.05} value={s.controller.aimAssistStrength} onChange={(v) => store.updateController({ aimAssistStrength: v })} />
                <SliderRow label="Move Inner Deadzone" min={0.02} max={0.5} step={0.02} value={s.controller.moveDeadzone} onChange={(v) => store.updateController({ moveDeadzone: v })} />
                <SliderRow label="Look Inner Deadzone" min={0.02} max={0.5} step={0.02} value={s.controller.lookDeadzone} onChange={(v) => store.updateController({ lookDeadzone: v })} />
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ToggleRow({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between rounded bg-white/5 px-4 py-2.5">
      <span className="text-slate-200">{label}</span>
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-cyan-400" />
    </label>
  );
}

function SliderRow({
  label,
  min,
  max,
  step,
  value,
  onChange
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded bg-white/5 px-4 py-2.5">
      <span className="text-slate-200">{label}</span>
      <div className="flex items-center gap-3">
        <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-36 accent-cyan-400" />
        <span className="w-12 text-right font-mono text-xs text-slate-300">{value}</span>
      </div>
    </div>
  );
}

function SelectRow({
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
    <div className="flex items-center justify-between rounded bg-white/5 px-4 py-2.5">
      <span className="text-slate-200">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded border border-white/15 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white outline-none"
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
