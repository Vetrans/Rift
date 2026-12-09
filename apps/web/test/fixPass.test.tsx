import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_MATCH_MODIFIERS, DEFAULT_USER_SETTINGS, type PublicUserDTO } from '@rift/shared';
import { GameNetClient } from '../src/game/netClient.js';
import { LobbyLayout } from '../src/ui/LobbyLayout.js';
import { MatchHud } from '../src/ui/MatchHud.js';

vi.mock('@react-three/fiber', () => ({
  Canvas: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  useFrame: () => {},
  useThree: () => ({ camera: {}, gl: { domElement: document.createElement('canvas') } })
}));

const MOCK_USER: PublicUserDTO = {
  id: 'u2',
  email: 'nonhost@gmail.com',
  username: 'GuestNotAllowed',
  clanTag: '',
  avatarUrl: null,
  coins: 500,
  stats: { gamesPlayed: 0, wins: 0, kills: 0, deaths: 0, headshots: 0 },
  equippedSkins: { ar: 'default_ar', smg: 'default_smg', sniper: 'default_sniper', shotgun: 'default_shotgun', spray: 'spray_ar' },
  settings: DEFAULT_USER_SETTINGS,
  createdAt: new Date().toISOString()
};

describe('RIFT web netClient listeners, non-host controls, and live HUD timer/reload', () => {
  afterEach(() => cleanup());

  it('preserves app-level subscribers when scene-level subscribers mount and unmount', () => {
    const client = new GameNetClient();
    const appKillfeed = vi.fn();
    const sceneSnapshot = vi.fn();

    const unsubApp = client.on('killfeed', appKillfeed);
    const unsubScene = client.on('snapshot', sceneSnapshot);

    (client as unknown as { handleJson: (m: Record<string, unknown>) => void }).handleJson({
      type: 'killfeed',
      killer: 'A',
      victim: 'B',
      weaponCode: 0,
      isHeadshot: true
    });
    expect(appKillfeed).toHaveBeenCalledTimes(1);

    unsubScene();
    (client as unknown as { handleJson: (m: Record<string, unknown>) => void }).handleJson({
      type: 'killfeed',
      killer: 'C',
      victim: 'D',
      weaponCode: 1,
      isHeadshot: false
    });
    expect(appKillfeed).toHaveBeenCalledTimes(2);
    unsubApp();
  });

  it('shows Ready button instead of Start for non-host on Vineyard in Match Briefing Lobby', () => {
    render(
      <LobbyLayout
        user={MOCK_USER}
        onlineCount={5}
        privateRoom={{
          id: 'r2',
          code: 'PRIV99',
          mapId: 'vineyard',
          mode: 'ffa',
          isRanked: false,
          isPublic: false,
          hostUserId: 'host-u1',
          started: false,
          ended: false,
          matchRemainingSec: 300,
          teamScores: [0, 0],
          modifiers: DEFAULT_MATCH_MODIFIERS,
          players: []
        }}
        party={null}
        onSignOut={() => {}}
        onUserUpdated={() => {}}
        onJoinMatch={() => {}}
      />
    );
    expect(screen.queryByRole('button', { name: 'START MATCH' })).toBeNull();
    expect(screen.getByRole('button', { name: 'READY' })).toBeTruthy();
  });

  it('displays live snapshot timer + reload progress bar and omits chat/spray UI in MatchHud', () => {
    render(
      <MatchHud
        room={{
          id: 'r1',
          code: 'ABC',
          mapId: 'vineyard',
          mode: 'tdm',
          isRanked: false,
          isPublic: false,
          hostUserId: null,
          started: true,
          ended: false,
          matchRemainingSec: 300,
          teamScores: [0, 0],
          modifiers: DEFAULT_MATCH_MODIFIERS,
          players: []
        }}
        hud={{
          hp: 100,
          maxHp: 100,
          ammo: 0,
          maxAmmo: 30,
          nadesLeft: 2,
          weaponId: 'ar',
          activeSlot: 0,
          alive: true,
          sliding: false,
          ads: false,
          matchRemainingSec: 252,
          teamScores: [9, 4],
          reloadProgress: 0.45
        }}
        killfeed={[]}
        paused={false}
        onResume={() => {}}
        onLeave={() => {}}
        onOpenSettings={() => {}}
        onSelectClass={() => {}}
      />
    );

    expect(screen.getByTestId('match-timer').textContent).toBe('4:12');
    expect(screen.getByText('RELOADING')).toBeTruthy();
    expect(screen.queryByText(/Spray/i)).toBeNull();
    expect(screen.queryByPlaceholderText('Say something...')).toBeNull();
  });

  it('displays 4-slot hotbar and Tactical Pistol ammo readout when activeSlot === 3', () => {
    render(
      <MatchHud
        room={{
          id: 'r2',
          code: 'DEF',
          mapId: 'factory',
          mode: 'tdm',
          isRanked: false,
          isPublic: false,
          hostUserId: null,
          started: true,
          ended: false,
          matchRemainingSec: 300,
          teamScores: [2, 1],
          modifiers: DEFAULT_MATCH_MODIFIERS,
          players: []
        }}
        hud={{
          hp: 100,
          maxHp: 100,
          ammo: 11,
          maxAmmo: 12,
          pistolAmmo: 11,
          nadesLeft: 2,
          weaponId: 'ar',
          activeSlot: 3,
          alive: true,
          sliding: false,
          ads: false
        }}
        killfeed={[]}
        paused={false}
        onResume={() => {}}
        onLeave={() => {}}
        onOpenSettings={() => {}}
        onSelectClass={() => {}}
      />
    );

    expect(screen.getByText('Tactical Pistol')).toBeTruthy();
    expect(screen.getByText('11 / 12')).toBeTruthy();
    const hotbar = screen.getByTestId('weapon-hotbar');
    expect(hotbar.textContent).toContain('[2]Pistol');
    expect(hotbar.querySelectorAll('[data-active="true"]').length).toBe(1);
  });
});
