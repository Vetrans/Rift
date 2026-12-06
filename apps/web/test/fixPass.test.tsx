import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_MATCH_MODIFIERS, DEFAULT_USER_SETTINGS, type PublicUserDTO } from '@deadshot-oss/shared';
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

describe('fix-pass web multi-listener netClient, non-host lobby controls, and chat input guard', () => {
  afterEach(() => cleanup());

  it('preserves app-level subscribers when scene-level subscribers mount and unmount', () => {
    const client = new GameNetClient();
    const appKillfeed = vi.fn();
    const sceneSnapshot = vi.fn();

    const unsubApp = client.on('killfeed', appKillfeed);
    const unsubScene = client.on('snapshot', sceneSnapshot);

    // Simulate internal dispatch
    (client as unknown as { handleJson: (m: Record<string, unknown>) => void }).handleJson({
      type: 'killfeed',
      killer: 'A',
      victim: 'B',
      weaponCode: 0,
      isHeadshot: true
    });
    expect(appKillfeed).toHaveBeenCalledTimes(1);

    // Unmounting scene must not remove app-level listener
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

  it('shows Ready button instead of Start for non-host in Private Lobby', () => {
    render(
      <LobbyLayout
        user={MOCK_USER}
        challenges={[]}
        onlineCount={5}
        privateRoom={{
          id: 'r2',
          code: 'PRIV99',
          mapId: 'outpost',
          mode: 'ffa',
          isRanked: false,
          isPublic: false,
          hostUserId: 'host-u1', // different from MOCK_USER.id ('u2')
          started: false,
          ended: false,
          matchRemainingSec: 300,
          teamScores: [0, 0],
          modifiers: DEFAULT_MATCH_MODIFIERS,
          players: []
        }}
        party={null}
        partyChat={[]}
        onSignOut={() => {}}
        onUserUpdated={() => {}}
        onJoinMatch={() => {}}
      />
    );
    expect(screen.queryByText('READY / START')).toBeNull();
    expect(screen.getByRole('button', { name: 'READY' })).toBeTruthy();
  });

  it('submits and closes MatchHud chat on Enter without immediately reopening it', () => {
    render(
      <MatchHud
        room={{
          id: 'r1',
          code: 'ABC',
          mapId: 'outpost',
          mode: 'ffa',
          isRanked: true,
          isPublic: true,
          hostUserId: null,
          started: true,
          ended: false,
          matchRemainingSec: 300,
          teamScores: [0, 0],
          modifiers: DEFAULT_MATCH_MODIFIERS,
          players: []
        }}
        hud={{ hp: 100, maxHp: 100, ammo: 30, maxAmmo: 30, nadesLeft: 2, weaponId: 'ar', activeSlot: 0, alive: true, sliding: false, ads: false }}
        killfeed={[]}
        chatLines={[]}
        paused={false}
        onResume={() => {}}
        onLeave={() => {}}
        onOpenSettings={() => {}}
        onSelectClass={() => {}}
      />
    );
    fireEvent.keyDown(window, { code: 'Enter' });
    const input = screen.getByPlaceholderText('Say something...');
    fireEvent.change(input, { target: { value: 'gg' } });
    fireEvent.keyDown(input, { code: 'Enter' });
    fireEvent.submit(input.closest('form')!);
    expect(screen.queryByPlaceholderText('Say something...')).toBeNull();
  });
});
