import type { WeaponId } from '@deadshot-oss/shared';
import { useSettingsStore } from './settingsStore.js';

class SoundEngine {
  private ctx: AudioContext | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) this.ctx = new AudioCtx();
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  private getGain(): number {
    const { audio } = useSettingsStore.getState().settings;
    return (audio.masterVolume / 100) * (audio.sfxVolume / 100);
  }

  private noiseBurst(duration: number, freq: number, q: number, gainAmt: number, filterType: BiquadFilterType = 'bandpass') {
    const ctx = this.ensureContext();
    const vol = this.getGain() * gainAmt;
    if (!ctx || vol <= 0.001) return;

    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freq;
    filter.Q.value = q;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
  }

  private tone(freqStart: number, freqEnd: number, duration: number, type: OscillatorType, gainAmt: number) {
    const ctx = this.ensureContext();
    const vol = this.getGain() * gainAmt;
    if (!ctx || vol <= 0.001) return;

    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), ctx.currentTime + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  playShot(weaponId: WeaponId) {
    if (weaponId === 'sniper') {
      this.noiseBurst(0.28, 700, 0.8, 0.5, 'lowpass');
      this.tone(180, 38, 0.22, 'sawtooth', 0.35);
    } else if (weaponId === 'shotgun') {
      this.noiseBurst(0.22, 950, 0.7, 0.45, 'lowpass');
      this.tone(140, 42, 0.16, 'triangle', 0.3);
    } else if (weaponId === 'smg') {
      this.noiseBurst(0.075, 1900, 1.4, 0.25, 'bandpass');
      this.tone(240, 95, 0.06, 'square', 0.14);
    } else {
      this.noiseBurst(0.11, 1450, 1.0, 0.32, 'bandpass');
      this.tone(210, 65, 0.09, 'sawtooth', 0.22);
    }
  }

  playKnife() {
    this.noiseBurst(0.09, 2600, 2.2, 0.22, 'highpass');
  }

  playReload() {
    this.tone(420, 640, 0.08, 'triangle', 0.14);
  }

  playHitmarker(isHeadshot: boolean) {
    if (isHeadshot) {
      this.tone(1600, 2200, 0.09, 'sine', 0.28);
    } else {
      this.tone(920, 620, 0.06, 'triangle', 0.22);
    }
  }

  playExplosion() {
    this.noiseBurst(0.55, 320, 0.6, 0.65, 'lowpass');
    this.tone(95, 22, 0.45, 'sawtooth', 0.45);
  }

  playFootstep() {
    this.noiseBurst(0.045, 500, 1.5, 0.1, 'lowpass');
  }

  playSlide() {
    this.noiseBurst(0.22, 1100, 1.1, 0.16, 'bandpass');
  }

  playUiClick() {
    this.tone(680, 440, 0.04, 'sine', 0.12);
  }
}

export const soundEngine = new SoundEngine();
