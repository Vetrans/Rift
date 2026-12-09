import { RotateCcw, Sliders, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { useSettingsStore } from '../lib/settingsStore.js';

type Tab = 'general' | 'controls' | 'keybinds' | 'audio' | 'video' | 'crosshair' | 'controller';

const TAB_LABELS: Array<[Tab, string]> = [
  ['general', 'GENERAL'],
  ['controls', 'CONTROLS'],
  ['keybinds', 'KEYBINDS'],
  ['audio', 'AUDIO'],
  ['video', 'VIDEO'],
  ['crosshair', 'CROSSHAIR'],
  ['controller', 'CONTROLLER']
];

const KEYBIND_LABELS: Array<[string, string]> = [
  ['forward', 'Move Forward'],
  ['backward', 'Move Backward'],
  ['left', 'Move Left'],
  ['right', 'Move Right'],
  ['jump', 'Jump'],
  ['crouch', 'Crouch'],
  ['slide', 'Slide'],
  ['reload', 'Reload'],
  ['weapon1', 'Primary Gun (Slot 1)'],
  ['pistol', 'Tactical Pistol (Slot 2)'],
  ['knife', 'Combat Knife (Slot 3)'],
  ['frag', 'Frag Grenade (Slot 4)'],
  ['fragAlt', 'Quick Frag Throw'],
  ['scoreboard', 'Scoreboard']
];

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('general');
  const [listeningKey, setListeningKey] = useState<string | null>(null);
  const [gamepadName, setGamepadName] = useState('None connected');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const store = useSettingsStore();
  const s = store.settings;

  const handleClose = () => {
    void api.saveSettings(s).catch(() => {});
    onClose();
  };

  useEffect(() => {
    const syncPad = () => {
      const pads = typeof navigator.getGamepads === 'function' ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
      setGamepadName(pads[0]?.id ?? 'None connected');
    };
    syncPad();
    window.addEventListener('gamepadconnected', syncPad);
    window.addEventListener('gamepaddisconnected', syncPad);
    return () => {
      window.removeEventListener('gamepadconnected', syncPad);
      window.removeEventListener('gamepaddisconnected', syncPad);
    };
  }, []);

  useEffect(() => {
    if (!listeningKey) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setListeningKey(null);
        return;
      }
      store.updateKeybind(listeningKey, e.code);
      setListeningKey(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [listeningKey, store]);

  useEffect(() => {
    if (tab !== 'crosshair' || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const w = canvasRef.current.width;
    const h = canvasRef.current.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#080a0e';
    ctx.fillRect(0, 0, w, h);

    // Subtle calibration grid
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    const ch = s.crosshair;
    const cx = w / 2;
    const cy = h / 2;
    ctx.globalAlpha = ch.alpha / 255;

    const drawArm = (x1: number, y1: number, x2: number, y2: number) => {
      if (ch.outlineThickness > 0) {
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = ch.thickness + ch.outlineThickness * 2;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.strokeStyle = ch.color;
      ctx.lineWidth = ch.thickness;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };

    drawArm(cx - ch.spacing - ch.length, cy, cx - ch.spacing, cy);
    drawArm(cx + ch.spacing, cy, cx + ch.spacing + ch.length, cy);
    drawArm(cx, cy - ch.spacing - ch.length, cx, cy - ch.spacing);
    drawArm(cx, cy + ch.spacing, cx, cy + ch.spacing + ch.length);

    if (ch.centerDot) {
      ctx.fillStyle = ch.color;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(1.5, ch.thickness / 2), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }, [tab, s.crosshair]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="rift-chamfer-lg flex h-[84vh] w-full max-w-[92vw] sm:max-w-3xl lg:max-w-4xl flex-col overflow-hidden border border-[var(--rift-border-strong)] bg-[var(--rift-surface)] text-[var(--rift-text)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--rift-border)] bg-[var(--rift-bg)] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Sliders className="h-4 w-4 text-[var(--rift-accent)]" />
            <h2 className="rift-display text-2xl font-extrabold uppercase tracking-[0.14em]">SETTINGS</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => store.resetAll()}
              className="rift-btn inline-flex items-center gap-1.5 border border-[var(--rift-danger)] bg-[#240d10] px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-[#fecaca] hover:opacity-90"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset All</span>
            </button>
            <button
              onClick={handleClose}
              className="rift-btn inline-flex items-center gap-1 border border-[var(--rift-border)] bg-[var(--rift-surface-2)] px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-[var(--rift-text)] hover:border-[var(--rift-border-strong)]"
            >
              <X className="h-3.5 w-3.5" />
              <span>Close</span>
            </button>
          </div>
        </div>

        <div className="flex flex-1 overflow-hidden">
          {/* Left Rail */}
          <nav className="flex w-48 shrink-0 flex-col border-r border-[var(--rift-border)] bg-[var(--rift-bg)] p-2.5 gap-1">
            {TAB_LABELS.map(([id, label]) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  className={`rift-btn border-l-2 px-3.5 py-2.5 text-left text-xs font-bold uppercase tracking-widest ${
                    active
                      ? 'border-[var(--rift-accent)] bg-[var(--rift-surface-2)] text-[var(--rift-text)]'
                      : 'border-transparent text-[var(--rift-text-muted)] hover:bg-[var(--rift-surface)] hover:text-[var(--rift-text)]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          {/* Settings Content */}
          <div className="flex-1 overflow-y-auto p-6 space-y-2.5 text-sm">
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
                  <div key={action} className="flex items-center justify-between border border-[var(--rift-border)] bg-[var(--rift-bg)] px-4 py-2">
                    <span className="text-xs font-medium text-[var(--rift-text)]">{label}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setListeningKey(action)}
                        className={`rift-mono min-w-32 border px-3 py-1 text-xs font-semibold ${
                          listeningKey === action
                            ? 'border-[var(--rift-accent)] bg-[var(--rift-accent)] text-[var(--rift-accent-ink)]'
                            : 'border-[var(--rift-border)] bg-[var(--rift-surface-2)] text-[var(--rift-text)] hover:border-[var(--rift-border-strong)]'
                        }`}
                      >
                        {listeningKey === action ? 'PRESS KEY...' : s.keybinds[action] || 'Unbound'}
                      </button>
                      <button
                        onClick={() => store.clearKeybind(action)}
                        aria-label={`Clear ${label}`}
                        className="border border-[var(--rift-border)] bg-[var(--rift-surface-2)] p-1.5 text-[var(--rift-text-muted)] hover:border-[var(--rift-danger)] hover:text-[var(--rift-danger)]"
                      >
                        <X className="h-3.5 w-3.5" />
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
              <div className="space-y-2.5">
                <div className="sticky top-0 z-10 flex h-28 items-center justify-center border border-[var(--rift-border-strong)] bg-[var(--rift-bg)]">
                  <canvas ref={canvasRef} width={220} height={96} />
                </div>
                <ToggleRow label="Static Crosshair" value={s.crosshair.staticCrosshair} onChange={(v) => store.updateCrosshair({ staticCrosshair: v })} />
                <ToggleRow label="Center Dot" value={s.crosshair.centerDot} onChange={(v) => store.updateCrosshair({ centerDot: v })} />
                <div className="flex items-center justify-between border border-[var(--rift-border)] bg-[var(--rift-bg)] px-4 py-2.5">
                  <span className="text-xs font-medium text-[var(--rift-text)]">Color</span>
                  <input type="color" value={s.crosshair.color} onChange={(e) => store.updateCrosshair({ color: e.target.value })} className="h-7 w-12 cursor-pointer border border-[var(--rift-border)] bg-transparent" />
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
                <div className="flex items-center justify-between border border-[var(--rift-border)] bg-[var(--rift-bg)] px-4 py-2.5">
                  <span className="text-xs font-medium text-[var(--rift-text-muted)]">Active Controller</span>
                  <span className="rift-mono text-xs font-semibold text-[var(--rift-accent)]">{gamepadName}</span>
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
    <label className="flex cursor-pointer items-center justify-between border border-[var(--rift-border)] bg-[var(--rift-bg)] px-4 py-2.5 hover:border-[var(--rift-border-strong)]">
      <span className="text-xs font-medium text-[var(--rift-text)]">{label}</span>
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} className="rift-check" />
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
    <div className="flex items-center justify-between gap-4 border border-[var(--rift-border)] bg-[var(--rift-bg)] px-4 py-2.5">
      <span className="text-xs font-medium text-[var(--rift-text)]">{label}</span>
      <div className="flex items-center gap-3">
        <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="rift-slider w-36" />
        <span className="rift-mono rift-num w-12 text-right text-xs font-semibold text-[var(--rift-text)]">{value}</span>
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
    <div className="flex items-center justify-between border border-[var(--rift-border)] bg-[var(--rift-bg)] px-4 py-2.5">
      <span className="text-xs font-medium text-[var(--rift-text)]">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="border border-[var(--rift-border)] bg-[var(--rift-surface-2)] px-3 py-1 text-xs font-semibold text-[var(--rift-text)] outline-none focus:border-[var(--rift-accent)]"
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
