import { DEFAULT_MATCH_MODIFIERS, type PublicUserDTO, type WeaponId } from '@rift/shared';
import { lazy, Suspense, useEffect, useState } from 'react';
import { FirstPersonScene } from './game/FirstPersonScene.js';
import { netClient, type LobbyRoomSummary, type PartyState } from './game/netClient.js';
import { api, getAuthToken, setAuthToken } from './lib/api.js';
import { useSettingsStore } from './lib/settingsStore.js';
import { AuthGate } from './ui/AuthGate.js';
import { LobbyLayout } from './ui/LobbyLayout.js';
import { MatchHud, type MatchHudState } from './ui/MatchHud.js';
import { SettingsModal } from './ui/SettingsModal.js';

const LAST_WEAPON_STORAGE_KEY = 'rift:last_weapon';

function readStoredWeapon(): WeaponId {
  try {
    const val = localStorage.getItem(LAST_WEAPON_STORAGE_KEY);
    if (val === 'ar' || val === 'smg' || val === 'sniper' || val === 'shotgun') {
      return val;
    }
  } catch {
    // ignore storage failures in private modes
  }
  return 'ar';
}

const LazyPackGallery = import.meta.env.DEV
  ? lazy(() => import('./game/assets/PackGalleryPreview.js').then((m) => ({ default: m.PackGalleryPreview })))
  : null;

const LazyUiPreview = import.meta.env.DEV
  ? lazy(() => import('./ui/UiPreviewScreen.js').then((m) => ({ default: m.UiPreviewScreen })))
  : null;

export function App() {
  if (import.meta.env.DEV && LazyUiPreview && typeof window !== 'undefined' && window.location.search.includes('ui_preview=')) {
    return (
      <Suspense fallback={<div className="flex h-full w-full items-center justify-center bg-[#080a0e] text-white">LOADING UI PREVIEW...</div>}>
        <LazyUiPreview />
      </Suspense>
    );
  }
  if (import.meta.env.DEV && LazyPackGallery && typeof window !== 'undefined' && window.location.search.includes('pack_gallery=1')) {
    return (
      <Suspense fallback={<div className="flex h-full w-full items-center justify-center bg-[#080a0e] text-white">LOADING GALLERY...</div>}>
        <LazyPackGallery />
      </Suspense>
    );
  }
  const [user, setUser] = useState<PublicUserDTO | null>(null);
  const [booting, setBooting] = useState(true);
  const [onlineCount, setOnlineCount] = useState(0);
  const [myIdHash, setMyIdHash] = useState(0);
  const [party, setParty] = useState<PartyState | null>(null);
  const [privateRoom, setPrivateRoom] = useState<LobbyRoomSummary | null>(null);
  const [activeMatch, setActiveMatch] = useState<LobbyRoomSummary | null>(null);
  const [paused, setPaused] = useState(false);
  const [showPauseSettings, setShowPauseSettings] = useState(false);
  const [lastWeapon, setLastWeapon] = useState<WeaponId>(() => readStoredWeapon());
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [killfeed, setKillfeed] = useState<Array<{ id: number; killer: string; victim: string; weaponCode: number; isHeadshot: boolean }>>([]);
  const [hud, setHud] = useState<MatchHudState>({
    hp: 100,
    maxHp: 100,
    ammo: 30,
    maxAmmo: 30,
    pistolAmmo: 12,
    nadesLeft: 2,
    weaponId: readStoredWeapon(),
    activeSlot: 0,
    alive: false,
    sliding: false,
    ads: false,
    reloadProgress: 0,
    nearbyNades: []
  });

  const setSettings = useSettingsStore((s) => s.setSettings);

  // Restore verified Google JWT session on mount
  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      setBooting(false);
      return;
    }
    api
      .getMe()
      .then((res) => {
        setUser(res.user);
        setSettings(res.user.settings);
      })
      .catch(() => setAuthToken(null))
      .finally(() => setBooting(false));
  }, [setSettings]);

  // Connect WebSocket once user has completed mandatory Google Auth + Username
  useEffect(() => {
    if (!user || !user.username) return;
    const unsubs = [
      netClient.on('welcome', (w) => {
        setMyIdHash(w.idHash);
        setParty(w.party);
        setOnlineCount(w.online);
        const lobbyCode = new URLSearchParams(window.location.search).get('lobby');
        if (lobbyCode) {
          netClient.sendJson({ type: 'join_lobby', code: lobbyCode });
        }
      }),
      netClient.on('lobby_state', (room) => {
        if (room.started && !room.ended) {
          setActiveMatch(room);
        } else {
          setPrivateRoom(room);
          setActiveMatch(null);
        }
      }),
      netClient.on('left_room', () => {
        setPrivateRoom(null);
        setActiveMatch(null);
        setPaused(false);
      }),
      netClient.on('match_joined', (room) => {
        setActiveMatch(room);
        setPrivateRoom(null);
        setPaused(false);
        setHud((prev) => ({
          ...prev,
          matchRemainingSec: room.matchRemainingSec,
          teamScores: room.teamScores,
          reloadProgress: 0,
          nearbyNades: []
        }));
      }),
      netClient.on('party_state', (p) => setParty(p)),
      netClient.on('error', ({ message }) => setLobbyError(message)),
      netClient.on('killfeed', (k) => setKillfeed((prev) => [...prev.slice(-10), { id: Date.now() + Math.random(), ...k }]))
    ];
    void netClient.connect().catch(() => {});

    const timer = setInterval(() => {
      void api.getPlayerCount().then((r) => setOnlineCount(r.online)).catch(() => {});
    }, 10000);
    return () => {
      clearInterval(timer);
      unsubs.forEach((u) => u());
    };
  }, [user]);

  // Escape toggles pause menu while in match
  useEffect(() => {
    if (!activeMatch) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        setPaused((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeMatch]);

  const handleSignOut = () => {
    netClient.disconnect();
    setAuthToken(null);
    setUser(null);
    setActiveMatch(null);
    setPrivateRoom(null);
  };

  if (booting) {
    return (
      <div className="rift-display flex h-full w-full items-center justify-center bg-[var(--rift-bg)] text-lg font-bold uppercase tracking-[0.3em] text-[var(--rift-text-muted)]">
        LOADING RIFT...
      </div>
    );
  }

  if (!user || !user.username) {
    return <AuthGate user={user} onAuthenticated={setUser} />;
  }

  if (activeMatch) {
    const matchRoom = {
      ...activeMatch,
      modifiers: activeMatch.modifiers ?? DEFAULT_MATCH_MODIFIERS,
      matchRemainingSec: hud.matchRemainingSec ?? activeMatch.matchRemainingSec,
      teamScores: hud.teamScores ?? activeMatch.teamScores
    };
    return (
      <>
        <FirstPersonScene
          room={matchRoom}
          myUserId={user.id}
          myIdHash={myIdHash}
          myEquippedSkins={user.equippedSkins}
          paused={paused || showPauseSettings}
          onHudUpdate={setHud}
        />
        <MatchHud
          room={matchRoom}
          hud={hud}
          lastWeapon={lastWeapon}
          killfeed={killfeed}
          paused={paused}
          onResume={() => setPaused(false)}
          onOpenSettings={() => setShowPauseSettings(true)}
          onLeave={() => {
            netClient.sendJson({ type: 'leave_room' });
            setActiveMatch(null);
            setPrivateRoom(null);
            setPaused(false);
          }}
          onSelectClass={(weaponId) => {
            setLastWeapon(weaponId);
            try {
              localStorage.setItem(LAST_WEAPON_STORAGE_KEY, weaponId);
            } catch {
              // ignore storage errors
            }
            netClient.sendJson({ type: 'select_class', weaponId });
          }}
        />
        {showPauseSettings && <SettingsModal onClose={() => setShowPauseSettings(false)} />}
      </>
    );
  }

  return (
    <LobbyLayout
      user={user}
      onlineCount={onlineCount}
      privateRoom={privateRoom}
      party={party}
      lastWeapon={lastWeapon}
      lobbyError={lobbyError}
      onDismissError={() => setLobbyError(null)}
      onSignOut={handleSignOut}
      onUserUpdated={setUser}
      onJoinMatch={(room) => setActiveMatch(room)}
      onLeaveRoom={() => {
        setPrivateRoom(null);
        setActiveMatch(null);
      }}
    />
  );
}
