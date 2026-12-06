import { describe, expect, it } from 'vitest';
import { DEFAULT_KEYBINDS, DEFAULT_USER_SETTINGS, MAPS } from '@deadshot-oss/shared';
import { PredictionBuffer } from '../src/game/netClient.js';
import { useSettingsStore } from '../src/lib/settingsStore.js';

describe('settings store and client-side prediction buffer', () => {
  it('initializes with Deadshot defaults including Knife (Digit3) and Frag (Digit4 / KeyG) and updates cleanly', () => {
    const store = useSettingsStore.getState();
    expect(store.settings.video.fov).toBe(DEFAULT_USER_SETTINGS.video.fov);
    expect(store.settings.controls.sensitivity).toBe(1.5);
    expect(store.settings.keybinds.knife).toBe(DEFAULT_KEYBINDS.knife);
    expect(store.settings.keybinds.frag).toBe(DEFAULT_KEYBINDS.frag);
    expect(store.settings.keybinds.fragAlt).toBe(DEFAULT_KEYBINDS.fragAlt);

    store.updateCrosshair({ color: '#00FF88', centerDot: false });
    expect(useSettingsStore.getState().settings.crosshair.color).toBe('#00FF88');
    expect(useSettingsStore.getState().settings.crosshair.centerDot).toBe(false);
  });

  it('reconciles authoritative server snapshot and replays unacknowledged inputs', () => {
    const pred = new PredictionBuffer();
    pred.pushInput({
      seq: 1,
      tick: 1,
      yaw: 0,
      pitch: 0,
      forward: 1,
      strafe: 0,
      jump: false,
      crouch: false,
      slide: false,
      ads: false,
      activeSlot: 0
    });
    pred.pushInput({
      seq: 2,
      tick: 2,
      yaw: 0,
      pitch: 0,
      forward: 1,
      strafe: 0,
      jump: false,
      crouch: false,
      slide: false,
      ads: false,
      activeSlot: 0
    });

    const reconciled = pred.reconcile(
      {
        id: 'u1',
        idHash: 1,
        team: 0,
        pos: { x: -18, y: 0, z: 0 },
        vel: { x: 0, y: 0, z: 0 },
        yaw: 0,
        pitch: 0,
        grounded: true,
        crouching: false,
        sliding: false,
        slideTimer: 0,
        slideCooldown: 0,
        hp: 100,
        maxHp: 100,
        alive: true,
        weaponId: 'ar',
        activeSlot: 0,
        ammo: 30,
        nadesLeft: 2,
        reloadingUntil: 0
      },
      1,
      MAPS.outpost
    );
    // Input seq=1 was acknowledged, so only seq=2 replayed -> moved along -Z
    expect(pred.pendingCount).toBe(1);
    expect(reconciled.pos.z).toBeLessThan(0);
  });
});
