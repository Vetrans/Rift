import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_MATCH_MODIFIERS, DEFAULT_USER_SETTINGS, type PublicUserDTO } from '@deadshot-oss/shared';
import { AuthGate } from '../src/ui/AuthGate.js';
import { LobbyLayout } from '../src/ui/LobbyLayout.js';
import { MatchHud } from '../src/ui/MatchHud.js';

vi.mock('@react-three/fiber', () => ({
  Canvas: ({ children }: { children?: React.ReactNode }) => <div data-testid="r3f-canvas">{children}</div>,
  useFrame: () => {},
  useThree: () => ({ camera: {}, gl: { domElement: document.createElement('canvas') } })
}));

const MOCK_USER: PublicUserDTO = {
  id: 'u1',
  email: 'rishi@gmail.com',
  username: 'Rishi00100',
  clanTag: 'BLK',
  avatarUrl: null,
  coins: 500,
  stats: { gamesPlayed: 10, wins: 5, kills: 80, deaths: 40, headshots: 25 },
  equippedSkins: { ar: 'default_ar', smg: 'default_smg', sniper: 'default_sniper', shotgun: 'default_shotgun', spray: 'spray_ar' },
  settings: DEFAULT_USER_SETTINGS,
  createdAt: new Date().toISOString()
};

describe('BLACKSITE UI flows', () => {
  afterEach(() => {
    cleanup();
  });

  it('blocks guest play on AuthGate and renders BLACKSITE branding', () => {
    render(<AuthGate user={null} onAuthenticated={() => {}} />);
    expect(screen.getByText(/BLACK/i)).toBeTruthy();
    expect(screen.getByText(/Verified Google Email required/i)).toBeTruthy();
    expect(screen.queryByText(/play as guest/i)).toBeNull();
  });

  it('renders streamlined BLACKSITE lobby without shop, locker, leaderboard, coins, challenges, or party chat', () => {
    render(
      <LobbyLayout
        user={MOCK_USER}
        onlineCount={12}
        privateRoom={null}
        party={{ code: 'PRT1', leaderId: 'u1', locked: false, memberIds: ['u1'] }}
        onSignOut={() => {}}
        onUserUpdated={() => {}}
        onJoinMatch={() => {}}
      />
    );

    expect(screen.getByRole('button', { name: 'Host Match' })).toBeTruthy();
    expect(screen.getByPlaceholderText('ROOM CODE')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'KNIFE' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'FRAG' })).toBeTruthy();

    expect(screen.queryByText('SHOP')).toBeNull();
    expect(screen.queryByText('LOCKER')).toBeNull();
    expect(screen.queryByText('LEADERBOARD')).toBeNull();
    expect(screen.queryByText('DAILY')).toBeNull();
    expect(screen.queryByText('WEEKLY')).toBeNull();
    expect(screen.queryByText('500')).toBeNull();
    expect(screen.queryByPlaceholderText(/Type message/i)).toBeNull();
    expect(screen.queryByText(/2 Maps/i)).toBeNull();
  });

  it('renders Spawn/Respawn Class Selector with all 4 guns plus Combat Knife and 2 Frag Nades', () => {
    const onSelect = vi.fn();
    render(
      <MatchHud
        room={{
          id: 'r1',
          code: 'ABC123',
          mapId: 'ironworks',
          mode: 'tdm',
          isRanked: true,
          isPublic: true,
          hostUserId: 'u1',
          started: true,
          ended: false,
          matchRemainingSec: 300,
          teamScores: [12, 8],
          modifiers: DEFAULT_MATCH_MODIFIERS,
          players: []
        }}
        hud={{
          hp: 100,
          maxHp: 100,
          ammo: 30,
          maxAmmo: 30,
          nadesLeft: 2,
          weaponId: 'ar',
          activeSlot: 0,
          alive: false,
          sliding: false,
          ads: false
        }}
        killfeed={[]}
        paused={false}
        onResume={() => {}}
        onLeave={() => {}}
        onOpenSettings={() => {}}
        onSelectClass={onSelect}
      />
    );

    expect(screen.getAllByText('Assault Rifle').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('SMG')).toBeTruthy();
    expect(screen.getByText('Sniper Rifle')).toBeTruthy();
    expect(screen.getByText('Shotgun')).toBeTruthy();
    expect(screen.getByText(/Combat Knife \+ 2 Frag Nades/i)).toBeTruthy();

    fireEvent.click(screen.getByText('Sniper Rifle'));
    expect(onSelect).toHaveBeenCalledWith('sniper');
  });

  it('renders Match Briefing lobby with Ironworks & Outpost, FFA & TDM, and Match Rules modifiers', () => {
    render(
      <LobbyLayout
        user={MOCK_USER}
        onlineCount={12}
        privateRoom={{
          id: 'r2',
          code: 'PRIV99',
          mapId: 'outpost',
          mode: 'ffa',
          isRanked: false,
          isPublic: false,
          hostUserId: 'u1',
          started: false,
          ended: false,
          matchRemainingSec: 300,
          teamScores: [0, 0],
          modifiers: DEFAULT_MATCH_MODIFIERS,
          players: [
            {
              userId: 'u1',
              idHash: 1,
              username: 'Rishi00100',
              clanTag: 'BLK',
              team: 0,
              spectating: false,
              ready: false,
              kills: 0,
              deaths: 0,
              score: 0,
              equippedSkins: MOCK_USER.equippedSkins
            }
          ]
        }}
        party={{ code: 'PRT1', leaderId: 'u1', locked: false, memberIds: ['u1'] }}
        onSignOut={() => {}}
        onUserUpdated={() => {}}
        onJoinMatch={() => {}}
      />
    );

    expect(screen.getByRole('button', { name: 'Ironworks' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Outpost' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'FFA' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'TDM' })).toBeTruthy();

    fireEvent.click(screen.getByText('Match Rules & Modifiers'));
    expect(screen.getByText('MATCH RULES')).toBeTruthy();
    expect(screen.getByText('Slide Delay')).toBeTruthy();
    expect(screen.getByText('Infinite Ammo')).toBeTruthy();
  });
});
