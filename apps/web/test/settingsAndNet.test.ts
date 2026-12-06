import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_KEYBINDS, DEFAULT_USER_SETTINGS, MAPS } from '@rift/shared';
import { GameNetClient, PredictionBuffer } from '../src/game/netClient.js';
import { useSettingsStore } from '../src/lib/settingsStore.js';

describe('settings store, client-side prediction buffer, and left_room handling', () => {
  it('initializes with Rift defaults including Knife (Digit3) and Frag (Digit4 / KeyG) and updates cleanly', () => {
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

  it('reconciles authoritative server snapshot on Vineyard and replays unacknowledged inputs', () => {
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
      MAPS.vineyard
    );
    expect(pred.pendingCount).toBe(1);
    expect(reconciled.pos.z).toBeLessThan(0);
  });

  it('emits left_room event and callback when server acknowledges leave_room', () => {
    const client = new GameNetClient();
    const onLeftCb = vi.fn();
    const onLeftEvent = vi.fn();
    client.setCallbacks({ onLeftRoom: onLeftCb });
    const unsub = client.on('left_room', onLeftEvent);

    (client as unknown as { handleJson: (m: Record<string, unknown>) => void }).handleJson({ type: 'left_room' });
    expect(onLeftCb).toHaveBeenCalledTimes(1);
    expect(onLeftEvent).toHaveBeenCalledTimes(1);
    unsub();
  });
});
