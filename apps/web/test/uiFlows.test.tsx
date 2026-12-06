import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_MATCH_MODIFIERS, DEFAULT_USER_SETTINGS, type PublicUserDTO } from '@rift/shared';
import { netClient } from '../src/game/netClient.js';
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
  clanTag: 'RFT',
  avatarUrl: null,
  coins: 500,
  stats: { gamesPlayed: 10, wins: 5, kills: 80, deaths: 40, headshots: 25 },
  equippedSkins: { ar: 'default_ar', smg: 'default_smg', sniper: 'default_sniper', shotgun: 'default_shotgun', spray: 'spray_ar' },
  settings: DEFAULT_USER_SETTINGS,
  createdAt: new Date().toISOString()
};

describe('RIFT full UI flows & interactive button tests', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  it('blocks guest play on AuthGate and renders RIFT branding', () => {
    render(<AuthGate user={null} onAuthenticated={() => {}} />);
    expect(screen.getByText(/3D Tactical Arena FPS/i)).toBeTruthy();
    expect(screen.getByText(/Verified Google Email required/i)).toBeTruthy();
    expect(screen.queryByText(/play as guest/i)).toBeNull();
  });

  it('displays last-used character loadout without lobby weapon switcher buttons and tests all lobby header/dock/error buttons', () => {
    const sendSpy = vi.spyOn(netClient, 'sendJson').mockImplementation(() => {});
    const onSignOut = vi.fn();
    const onDismissError = vi.fn();

    render(
      <LobbyLayout
        user={MOCK_USER}
        onlineCount={12}
        privateRoom={null}
        party={{ code: 'PRT1', leaderId: 'u1', locked: false, memberIds: ['u1'] }}
        lastWeapon="sniper"
        lobbyError="Lobby not found"
        onDismissError={onDismissError}
        onSignOut={onSignOut}
        onUserUpdated={() => {}}
        onJoinMatch={() => {}}
      />
    );

    // Dismissible lobby error alert
    expect(screen.getByRole('alert').textContent).toContain('Lobby not found');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onDismissError).toHaveBeenCalledTimes(1);

    // No weapon/tool showcase bar in Lobby!
    expect(screen.queryByRole('button', { name: 'AR' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'SMG' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'SNIPER' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'SHOTGUN' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'KNIFE' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'FRAG' })).toBeNull();
    expect(screen.getByText('Sniper Rifle')).toBeTruthy();

    // Test Squad, Settings, Account, Sign Out, Join Code, and Host Match buttons
    fireEvent.click(screen.getByRole('button', { name: /Squad/i }));
    expect(screen.getByText(/Friends & Party/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    fireEvent.click(screen.getByRole('button', { name: /Settings/i }));
    fireEvent.click(screen.getByRole('button', { name: 'GENERAL' }));
    fireEvent.click(screen.getByRole('button', { name: 'CONTROLS' }));
    fireEvent.click(screen.getByRole('button', { name: 'KEYBINDS' }));
    fireEvent.click(screen.getByRole('button', { name: 'AUDIO' }));
    fireEvent.click(screen.getByRole('button', { name: 'VIDEO' }));
    fireEvent.click(screen.getByRole('button', { name: 'CROSSHAIR' }));
    fireEvent.click(screen.getByRole('button', { name: 'CONTROLLER' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset All' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    fireEvent.click(screen.getByRole('button', { name: /Rishi00100/i }));
    expect(screen.getByText(/Stats for Rishi00100/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Account' }));
    expect(screen.getByRole('button', { name: 'Confirm Permanent Delete' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    const codeInput = screen.getByPlaceholderText('ROOM CODE');
    fireEvent.change(codeInput, { target: { value: ' abc99 ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(sendSpy).toHaveBeenCalledWith({ type: 'join_lobby', code: 'ABC99' });

    fireEvent.click(screen.getByRole('button', { name: 'Host Match' }));
    expect(sendSpy).toHaveBeenCalledWith({ type: 'create_private', mapId: 'factory', mode: 'tdm' });

    fireEvent.click(screen.getByRole('button', { name: 'Sign Out' }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
  }, 15000);

  it('exercises every Briefing Room button including Factory, Vineyard, FFA, TDM, Modifiers, Start, and Leave', () => {
    const sendSpy = vi.spyOn(netClient, 'sendJson').mockImplementation(() => {});
    const onLeaveRoom = vi.fn();

    render(
      <LobbyLayout
        user={MOCK_USER}
        onlineCount={12}
        privateRoom={{
          id: 'r2',
          code: 'PRIV99',
          mapId: 'factory',
          mode: 'tdm',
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
              clanTag: 'RFT',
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
        onLeaveRoom={onLeaveRoom}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Vineyard' }));
    expect(sendSpy).toHaveBeenCalledWith({ type: 'lobby_update', mapId: 'vineyard' });
    fireEvent.click(screen.getByRole('button', { name: 'Factory' }));
    expect(sendSpy).toHaveBeenCalledWith({ type: 'lobby_update', mapId: 'factory' });

    fireEvent.click(screen.getByRole('button', { name: 'FFA' }));
    expect(sendSpy).toHaveBeenCalledWith({ type: 'lobby_update', mode: 'ffa' });
    fireEvent.click(screen.getByRole('button', { name: 'TDM' }));
    expect(sendSpy).toHaveBeenCalledWith({ type: 'lobby_update', mode: 'tdm' });

    fireEvent.click(screen.getByRole('button', { name: 'Switch Teams' }));
    expect(sendSpy).toHaveBeenCalledWith({ type: 'switch_team' });
    fireEvent.click(screen.getByRole('button', { name: 'Spectate' }));
    expect(sendSpy).toHaveBeenCalledWith({ type: 'toggle_spectate' });

    // Match Rules & Modifiers modal Save & Reset
    fireEvent.click(screen.getByRole('button', { name: 'Match Rules & Modifiers' }));
    expect(screen.getByText('MATCH RULES')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reset All' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(sendSpy).toHaveBeenCalledWith({ type: 'lobby_update', modifiers: DEFAULT_MATCH_MODIFIERS });

    fireEvent.click(screen.getByRole('button', { name: 'START MATCH' }));
    expect(sendSpy).toHaveBeenCalledWith({ type: 'start_match' });

    // Crucial bug fix verification: Leave button triggers WS leave_room + local onLeaveRoom!
    fireEvent.click(screen.getByRole('button', { name: 'Leave' }));
    expect(sendSpy).toHaveBeenCalledWith({ type: 'leave_room' });
    expect(onLeaveRoom).toHaveBeenCalledTimes(1);
  });

  it('renders MatchHud spawn selector, [Space] deploy, eliminated banner, hitmarker, damage vignette, FPS counter, slide lines, nade warnings, scoreboard, and pause menu', () => {
    const onSelect = vi.fn();
    const onResume = vi.fn();
    const onOpenSettings = vi.fn();
    const onLeave = vi.fn();

    const baseRoom = {
      id: 'r1',
      code: 'ABC123',
      mapId: 'factory' as const,
      mode: 'tdm' as const,
      isRanked: false,
      isPublic: false,
      hostUserId: 'u1',
      started: true,
      ended: false,
      matchRemainingSec: 280,
      teamScores: [7, 5] as [number, number],
      modifiers: DEFAULT_MATCH_MODIFIERS,
      players: [
        {
          userId: 'u1',
          idHash: 1,
          username: 'Rishi00100',
          clanTag: 'RFT',
          team: 0 as const,
          spectating: false,
          ready: true,
          kills: 4,
          deaths: 1,
          score: 400,
          equippedSkins: MOCK_USER.equippedSkins
        }
      ]
    };

    const { rerender } = render(
      <MatchHud
        room={baseRoom}
        lastWeapon="shotgun"
        hud={{
          hp: 0,
          maxHp: 100,
          ammo: 0,
          maxAmmo: 30,
          nadesLeft: 2,
          weaponId: 'ar',
          activeSlot: 0,
          alive: false,
          sliding: false,
          ads: false,
          eliminatedBy: { killer: 'ShadowSniper', headshot: true, weaponCode: 2 }
        }}
        killfeed={[]}
        paused={false}
        onResume={onResume}
        onLeave={onLeave}
        onOpenSettings={onOpenSettings}
        onSelectClass={onSelect}
      />
    );

    expect(screen.getByTestId('eliminated-banner').textContent).toContain('ShadowSniper');
    fireEvent.keyDown(window, { code: 'Space' });
    expect(onSelect).toHaveBeenCalledWith('shotgun');

    fireEvent.click(screen.getAllByText('Assault Rifle').at(-1)!);
    fireEvent.click(screen.getByText('SMG'));
    fireEvent.click(screen.getByText('Sniper Rifle'));
    fireEvent.click(screen.getByText('Shotgun'));
    expect(onSelect).toHaveBeenCalledWith('ar');
    expect(onSelect).toHaveBeenCalledWith('smg');
    expect(onSelect).toHaveBeenCalledWith('sniper');
    expect(onSelect).toHaveBeenCalledWith('shotgun');

    // Active gameplay with slide speed lines + incoming frag nade warning + hitmarker + damage vignette + FPS counter
    rerender(
      <MatchHud
        room={baseRoom}
        lastWeapon="shotgun"
        hud={{
          hp: 82,
          maxHp: 100,
          ammo: 18,
          maxAmmo: 30,
          nadesLeft: 1,
          weaponId: 'sniper',
          activeSlot: 0,
          alive: true,
          sliding: true,
          ads: false,
          fps: 118,
          pointerLocked: false,
          recentlyDamaged: true,
          lastHit: { headshot: true, at: performance.now() },
          nearbyNades: [{ id: 9, distance: 4.2, angleRad: 0.5 }]
        }}
        killfeed={[]}
        paused={false}
        onResume={onResume}
        onLeave={onLeave}
        onOpenSettings={onOpenSettings}
        onSelectClass={onSelect}
      />
    );

    expect(screen.getByTestId('fps-counter').textContent).toContain('118 FPS');
    expect(screen.getByTestId('hitmarker')).toBeTruthy();
    expect(screen.getByTestId('damage-vignette')).toBeTruthy();
    expect(screen.getByTestId('slide-speed-lines')).toBeTruthy();
    expect(screen.getByTestId('nade-danger-vignette')).toBeTruthy();
    expect(screen.getByTestId('nade-warning-indicator')).toBeTruthy();
    expect(screen.getByText('FRAG 4m')).toBeTruthy();
    expect(screen.getByText(/Click anywhere to lock aim/i)).toBeTruthy();

    // Tab opens & closes scoreboard
    fireEvent.keyDown(window, { code: 'Tab' });
    expect(screen.getByText('Scoreboard')).toBeTruthy();
    fireEvent.keyUp(window, { code: 'Tab' });
    expect(screen.queryByText('Scoreboard')).toBeNull();

    // Pause menu buttons
    rerender(
      <MatchHud
        room={baseRoom}
        hud={{ hp: 82, maxHp: 100, ammo: 18, maxAmmo: 30, nadesLeft: 1, weaponId: 'sniper', activeSlot: 0, alive: true, sliding: false, ads: false }}
        killfeed={[]}
        paused={true}
        onResume={onResume}
        onLeave={onLeave}
        onOpenSettings={onOpenSettings}
        onSelectClass={onSelect}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Resume Game' }));
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    fireEvent.click(screen.getByRole('button', { name: 'Leave Match' }));
    expect(onResume).toHaveBeenCalledTimes(1);
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
    expect(onLeave).toHaveBeenCalledTimes(1);
  });
});
