import { DEFAULT_MATCH_MODIFIERS, DEFAULT_USER_SETTINGS, type PublicUserDTO } from '@rift/shared';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { MapRenderer } from '../game/maps/MapRenderer.js';
import type { LobbyRoomSummary, PartyState } from '../game/netClient.js';
import { AccountModal } from './AccountModal.js';
import { AuthGate } from './AuthGate.js';
import { FriendsDrawer } from './FriendsDrawer.js';
import { LobbyLayout, MatchSettingsModal } from './LobbyLayout.js';
import { MatchHud, type MatchHudState } from './MatchHud.js';
import { SettingsModal } from './SettingsModal.js';

const PREVIEW_USER: PublicUserDTO = {
  id: 'preview-u1',
  email: 'operator@rift.gg',
  username: 'Rishi',
  clanTag: 'RFT',
  avatarUrl: null,
  coins: 1250,
  stats: { gamesPlayed: 42, wins: 27, kills: 418, deaths: 196, headshots: 138 },
  equippedSkins: { ar: 'default_ar', smg: 'default_smg', sniper: 'default_sniper', shotgun: 'default_shotgun', spray: 'spray_ar' },
  settings: DEFAULT_USER_SETTINGS,
  createdAt: new Date().toISOString()
};

const PREVIEW_PARTY: PartyState = {
  code: 'X9K2',
  leaderId: 'preview-u1',
  locked: false,
  memberIds: ['preview-u1', 'preview-u2']
};

const PREVIEW_ROOM: LobbyRoomSummary = {
  id: 'room-preview',
  code: '67CFCD',
  mapId: 'factory',
  mode: 'tdm',
  isRanked: false,
  isPublic: false,
  hostUserId: 'preview-u1',
  started: true,
  ended: false,
  matchRemainingSec: 254,
  teamScores: [14, 11],
  modifiers: DEFAULT_MATCH_MODIFIERS,
  players: [
    {
      userId: 'preview-u1',
      idHash: 1,
      username: 'Rishi',
      clanTag: 'RFT',
      team: 0,
      spectating: false,
      ready: true,
      kills: 9,
      deaths: 2,
      score: 950,
      equippedSkins: PREVIEW_USER.equippedSkins
    },
    {
      userId: 'preview-u2',
      idHash: 2,
      username: 'Kestrel',
      clanTag: 'RFT',
      team: 0,
      spectating: false,
      ready: true,
      kills: 5,
      deaths: 4,
      score: 520,
      equippedSkins: PREVIEW_USER.equippedSkins
    },
    {
      userId: 'preview-u3',
      idHash: 3,
      username: 'Valkyrie',
      clanTag: 'ARC',
      team: 1,
      spectating: false,
      ready: false,
      kills: 7,
      deaths: 5,
      score: 710,
      equippedSkins: PREVIEW_USER.equippedSkins
    }
  ]
};

const PREVIEW_KILLFEED = [
  { id: 1, killer: 'Rishi', victim: 'Valkyrie', weaponCode: 2, isHeadshot: true },
  { id: 2, killer: 'Kestrel', victim: 'Nyx', weaponCode: 0, isHeadshot: false },
  { id: 3, killer: 'Rishi', victim: 'Rook', weaponCode: 5, isHeadshot: false }
];

const PREVIEW_HUD_ALIVE: MatchHudState = {
  hp: 84,
  maxHp: 100,
  ammo: 7,
  maxAmmo: 10,
  pistolAmmo: 12,
  nadesLeft: 2,
  weaponId: 'sniper',
  activeSlot: 0,
  alive: true,
  sliding: true,
  ads: false,
  fps: 144,
  pointerLocked: true,
  matchRemainingSec: 254,
  teamScores: [14, 11],
  reloadProgress: 0,
  crosshairSpreadPx: 6,
  lastHit: { headshot: true, at: 1e12 },
  recentlyDamaged: false,
  nearbyNades: [{ id: 1, distance: 6, angleRad: 0.65 }]
};

function ArenaStageBackdrop({ mapId }: { mapId: 'factory' | 'vineyard' }) {
  return (
    <div className="pointer-events-none fixed inset-0 z-0">
      <Canvas
        shadows
        dpr={[1, 1.5]}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
        camera={{ position: [-14, 3.6, 12], rotation: [-0.08, -0.78, 0], fov: 78 }}
      >
        <MapRenderer mapId={mapId} />
      </Canvas>
    </div>
  );
}

export function UiPreviewScreen() {
  const screen = new URLSearchParams(window.location.search).get('ui_preview') ?? 'lobby';
  const noop = () => {};

  if (screen === 'auth') {
    return <AuthGate user={null} onAuthenticated={noop} />;
  }

  if (screen === 'username') {
    return <AuthGate user={{ ...PREVIEW_USER, username: null }} onAuthenticated={noop} />;
  }

  if (screen === 'lobby') {
    return (
      <LobbyLayout
        user={PREVIEW_USER}
        onlineCount={18}
        privateRoom={null}
        party={PREVIEW_PARTY}
        lastWeapon="sniper"
        onSignOut={noop}
        onUserUpdated={noop}
        onJoinMatch={noop}
      />
    );
  }

  if (screen === 'briefing') {
    return (
      <LobbyLayout
        user={PREVIEW_USER}
        onlineCount={18}
        privateRoom={{ ...PREVIEW_ROOM, started: false }}
        party={PREVIEW_PARTY}
        lastWeapon="sniper"
        onSignOut={noop}
        onUserUpdated={noop}
        onJoinMatch={noop}
      />
    );
  }

  if (screen === 'modifiers') {
    return (
      <>
        <LobbyLayout
          user={PREVIEW_USER}
          onlineCount={18}
          privateRoom={{ ...PREVIEW_ROOM, started: false }}
          party={PREVIEW_PARTY}
          onSignOut={noop}
          onUserUpdated={noop}
          onJoinMatch={noop}
        />
        <MatchSettingsModal modifiers={DEFAULT_MATCH_MODIFIERS} onClose={noop} onSave={noop} />
      </>
    );
  }

  if (screen === 'settings') {
    return (
      <>
        <LobbyLayout
          user={PREVIEW_USER}
          onlineCount={18}
          privateRoom={null}
          party={PREVIEW_PARTY}
          onSignOut={noop}
          onUserUpdated={noop}
          onJoinMatch={noop}
        />
        <SettingsModal onClose={noop} />
      </>
    );
  }

  if (screen === 'account') {
    return (
      <>
        <LobbyLayout
          user={PREVIEW_USER}
          onlineCount={18}
          privateRoom={null}
          party={PREVIEW_PARTY}
          onSignOut={noop}
          onUserUpdated={noop}
          onJoinMatch={noop}
        />
        <AccountModal user={PREVIEW_USER} onClose={noop} onUserUpdated={noop} onDeleted={noop} />
      </>
    );
  }

  if (screen === 'squad') {
    return (
      <>
        <LobbyLayout
          user={PREVIEW_USER}
          onlineCount={18}
          privateRoom={null}
          party={PREVIEW_PARTY}
          onSignOut={noop}
          onUserUpdated={noop}
          onJoinMatch={noop}
        />
        <FriendsDrawer open={true} party={PREVIEW_PARTY} onClose={noop} />
      </>
    );
  }

  if (screen === 'deploy') {
    return (
      <>
        <ArenaStageBackdrop mapId="factory" />
        <MatchHud
          room={PREVIEW_ROOM}
          hud={{
            ...PREVIEW_HUD_ALIVE,
            alive: false,
            hp: 0,
            sliding: false,
            nearbyNades: [],
            eliminatedBy: { killer: 'Valkyrie', headshot: true, weaponCode: 2 }
          }}
          lastWeapon="sniper"
          killfeed={PREVIEW_KILLFEED}
          paused={false}
          onResume={noop}
          onLeave={noop}
          onOpenSettings={noop}
          onSelectClass={noop}
        />
      </>
    );
  }

  if (screen === 'pause') {
    return (
      <>
        <ArenaStageBackdrop mapId="factory" />
        <MatchHud
          room={PREVIEW_ROOM}
          hud={{ ...PREVIEW_HUD_ALIVE, sliding: false, nearbyNades: [] }}
          lastWeapon="sniper"
          killfeed={PREVIEW_KILLFEED}
          paused={true}
          onResume={noop}
          onLeave={noop}
          onOpenSettings={noop}
          onSelectClass={noop}
        />
      </>
    );
  }

  if (screen === 'scoreboard') {
    return (
      <>
        <ArenaStageBackdrop mapId="vineyard" />
        <MatchHud
          room={{ ...PREVIEW_ROOM, mapId: 'vineyard' }}
          hud={{ ...PREVIEW_HUD_ALIVE, sliding: false, nearbyNades: [] }}
          lastWeapon="sniper"
          killfeed={PREVIEW_KILLFEED}
          paused={false}
          initialShowScoreboard={true}
          onResume={noop}
          onLeave={noop}
          onOpenSettings={noop}
          onSelectClass={noop}
        />
      </>
    );
  }

  return (
    <>
      <ArenaStageBackdrop mapId={screen === 'hud_vineyard' ? 'vineyard' : 'factory'} />
      <MatchHud
        room={{ ...PREVIEW_ROOM, mapId: screen === 'hud_vineyard' ? 'vineyard' : 'factory' }}
        hud={{ ...PREVIEW_HUD_ALIVE, reloadProgress: screen === 'hud_vineyard' ? 0.6 : 0 }}
        lastWeapon="sniper"
        killfeed={PREVIEW_KILLFEED}
        paused={false}
        onResume={noop}
        onLeave={noop}
        onOpenSettings={noop}
        onSelectClass={noop}
      />
    </>
  );
}
