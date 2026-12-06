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

  it('emits left_room and error events cleanly from WS messages', () => {
    const client = new GameNetClient();
    const onLeftCb = vi.fn();
    const onLeftEvent = vi.fn();
    const onErrCb = vi.fn();
    const onErrEvent = vi.fn();
    client.setCallbacks({ onLeftRoom: onLeftCb, onError: onErrCb });
    const unsubLeft = client.on('left_room', onLeftEvent);
    const unsubErr = client.on('error', onErrEvent);

    const handle = (client as unknown as { handleJson: (m: Record<string, unknown>) => void }).handleJson.bind(client);
    handle({ type: 'left_room' });
    handle({ type: 'error', message: 'Lobby not found' });

    expect(onLeftCb).toHaveBeenCalledTimes(1);
    expect(onLeftEvent).toHaveBeenCalledTimes(1);
    expect(onErrCb).toHaveBeenCalledWith({ message: 'Lobby not found' });
    expect(onErrEvent).toHaveBeenCalledWith({ message: 'Lobby not found' });
    unsubLeft();
    unsubErr();
  });
});
