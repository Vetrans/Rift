import type { WeaponId } from '@rift/shared';
import { useSettingsStore } from './settingsStore.js';

export type SoundWeaponKey = WeaponId | 'pistol';

type SfxKey =
  | 'ar'
  | 'smg'
  | 'sniper'
  | 'shotgun'
  | 'pistol'
  | 'ar_reload'
  | 'sniper_reload'
  | 'shotgun_reload'
  | 'pistol_reload'
  | 'explosion'
  | 'throw'
  | 'slide';

const SFX_URLS: Record<SfxKey, string> = {
  ar: '/assets/sfx/ar.ogg',
  smg: '/assets/sfx/smg.ogg',
  sniper: '/assets/sfx/sniper.ogg',
  shotgun: '/assets/sfx/shotgun.wav',
  pistol: '/assets/sfx/pistol.ogg',
  ar_reload: '/assets/sfx/ar_reload.ogg',
  sniper_reload: '/assets/sfx/sniper_reload.ogg',
  shotgun_reload: '/assets/sfx/shotgun_reload.ogg',
  pistol_reload: '/assets/sfx/pistol_reload.ogg',
  explosion: '/assets/sfx/explosion.ogg',
  throw: '/assets/sfx/throw.ogg',
  slide: '/assets/sfx/slide.wav'
};

class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private buffers = new Map<SfxKey, AudioBuffer>();
  private loadingStarted = false;
  private lastSlideAt = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      const len = this.ctx.sampleRate * 1.2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    if (!this.loadingStarted) {
      this.loadingStarted = true;
      void this.preloadAll();
    }
    return this.ctx;
  }

  private async preloadAll(): Promise<void> {
    if (typeof fetch !== 'function') return;
    const ctx = this.ctx;
    if (!ctx) return;
    await Promise.all(
      (Object.entries(SFX_URLS) as Array<[SfxKey, string]>).map(async ([key, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arr);
          this.buffers.set(key, decoded);
        } catch {
          // Graceful fallback to procedural synth if sample fails or offline
        }
      })
    );
  }

  private sfxGain(): number {
    const audio = useSettingsStore.getState().settings.audio;
    return (audio.masterVolume / 100) * (audio.sfxVolume / 100);
  }

  private playBuffer(key: SfxKey, gainScale: number, playbackRate = 1): boolean {
    const ctx = this.ensureContext();
    const vol = this.sfxGain() * gainScale;
    const buf = this.buffers.get(key);
    if (!ctx || !buf || vol <= 0.001) return Boolean(buf);

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = playbackRate;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start();
    return true;
  }

  playShot(weaponId: SoundWeaponKey): void {
    const pitchJitter = 0.97 + Math.random() * 0.06;
    const gainByWeapon: Record<SoundWeaponKey, number> = {
      ar: 0.42,
      smg: 0.36,
      sniper: 0.56,
      shotgun: 0.48,
      pistol: 0.38
    };
    if (this.playBuffer(weaponId, gainByWeapon[weaponId], pitchJitter)) return;

    // Lightweight transient fallback while sample buffer warms up
    const ctx = this.ensureContext();
    const vol = this.sfxGain();
    if (!ctx || !this.noiseBuffer || vol <= 0.001) return;
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(weaponId === 'sniper' ? 950 : weaponId === 'shotgun' ? 820 : 1400, now);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.32 * vol, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    noise.connect(filter);
    filter.connect(ng);
    ng.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.15);
  }

  playKnife(): void {
    const ctx = this.ensureContext();
    const vol = this.sfxGain();
    if (!ctx || !this.noiseBuffer || vol <= 0.001) return;
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(1750, now);
    f.frequency.exponentialRampToValueAtTime(420, now + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.32 * vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    noise.connect(f);
    f.connect(g);
    g.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.16);
  }

  playReload(weaponId: SoundWeaponKey = 'ar'): void {
    const key: SfxKey =
      weaponId === 'sniper'
        ? 'sniper_reload'
        : weaponId === 'shotgun'
          ? 'shotgun_reload'
          : weaponId === 'pistol'
            ? 'pistol_reload'
            : 'ar_reload';
    const rate = weaponId === 'smg' ? 1.15 : 1.0;
    if (this.playBuffer(key, 0.38, rate)) return;

    const ctx = this.ensureContext();
    const vol = this.sfxGain();
    if (!ctx || vol <= 0.001) return;
    const now = ctx.currentTime;
    [0, 0.18].forEach((offset, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(i === 0 ? 480 : 720, now + offset);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.14 * vol, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.06);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.07);
    });
  }

  playThrow(): void {
    if (this.playBuffer('throw', 0.42, 0.98 + Math.random() * 0.05)) return;
    this.playKnife();
  }

  playHitmarker(headshot: boolean): void {
    const ctx = this.ensureContext();
    const vol = this.sfxGain();
    if (!ctx || vol <= 0.001) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(headshot ? 1650 : 1080, now);
    osc.frequency.exponentialRampToValueAtTime(headshot ? 2100 : 880, now + 0.065);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.24 * vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  playExplosion(): void {
    if (this.playBuffer('explosion', 0.58, 0.95 + Math.random() * 0.08)) return;

    const ctx = this.ensureContext();
    const vol = this.sfxGain();
    if (!ctx || !this.noiseBuffer || vol <= 0.001) return;
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, now);
    lp.frequency.exponentialRampToValueAtTime(65, now + 0.65);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.7 * vol, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    noise.connect(lp);
    lp.connect(ng);
    ng.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.72);
  }

  playFootstep(): void {
    const ctx = this.ensureContext();
    const vol = this.sfxGain();
    if (!ctx || !this.noiseBuffer || vol <= 0.001) return;
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.08 * vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    noise.connect(lp);
    lp.connect(g);
    g.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.06);
  }

  playSlide(): void {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastSlideAt < 320) return;
    this.lastSlideAt = nowMs;

    // Deadshot-style concrete/boot skid with slight organic pitch variance (zero oscillator sweep)
    if (this.playBuffer('slide', 0.42, 0.96 + Math.random() * 0.08)) return;

    const ctx = this.ensureContext();
    const vol = this.sfxGain();
    if (!ctx || !this.noiseBuffer || vol <= 0.001) return;
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.85;
    bp.frequency.setValueAtTime(1650, now);
    bp.frequency.exponentialRampToValueAtTime(620, now + 0.36);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.24 * vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    noise.connect(bp);
    bp.connect(g);
    g.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.44);
  }

  playUiClick(): void {
    const ctx = this.ensureContext();
    const vol = this.sfxGain();
    if (!ctx || vol <= 0.001) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(760, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.07 * vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.035);
  }
}

export const soundEngine = new SoundEngine();
