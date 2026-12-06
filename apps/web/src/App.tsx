import { DEFAULT_MATCH_MODIFIERS, type ActiveSlot, type PublicUserDTO, type WeaponId } from '@deadshot-oss/shared';
import { useEffect, useState } from 'react';
import { FirstPersonScene } from './game/FirstPersonScene.js';
import { netClient, type LobbyRoomSummary, type PartyState } from './game/netClient.js';
import { api, getAuthToken, setAuthToken, type ChallengeGroup } from './lib/api.js';
import { useSettingsStore } from './lib/settingsStore.js';
import { AuthGate } from './ui/AuthGate.js';
import { LobbyLayout } from './ui/LobbyLayout.js';
import { MatchHud } from './ui/MatchHud.js';
import { SettingsModal } from './ui/SettingsModal.js';

export function App() {
  const [user, setUser] = useState<PublicUserDTO | null>(null);
  const [booting, setBooting] = useState(true);
  const [challenges, setChallenges] = useState<ChallengeGroup[]>([]);
  const [onlineCount, setOnlineCount] = useState(0);
  const [myIdHash, setMyIdHash] = useState(0);
  const [party, setParty] = useState<PartyState | null>(null);
  const [partyChat, setPartyChat] = useState<Array<{ from: string; text: string }>>([]);
  const [privateRoom, setPrivateRoom] = useState<LobbyRoomSummary | null>(null);
  const [activeMatch, setActiveMatch] = useState<LobbyRoomSummary | null>(null);
  const [paused, setPaused] = useState(false);
  const [showPauseSettings, setShowPauseSettings] = useState(false);
  const [killfeed, setKillfeed] = useState<Array<{ id: number; killer: string; victim: string; weaponCode: number; isHeadshot: boolean }>>([]);
  const [chatLines, setChatLines] = useState<Array<{ from: string; text: string }>>([]);
  const [hud, setHud] = useState<{
    hp: number;
    maxHp: number;
    ammo: number;
    maxAmmo: number;
    nadesLeft: number;
    weaponId: WeaponId;
    activeSlot: ActiveSlot;
    alive: boolean;
    sliding: boolean;
    ads: boolean;
  }>({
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
        setChallenges(res.challenges);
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
      netClient.on('match_joined', (room) => {
        setActiveMatch(room);
        setPrivateRoom(null);
        setPaused(false);
      }),
      netClient.on('party_state', (p) => setParty(p)),
      netClient.on('party_chat', (m) => setPartyChat((prev) => [...prev.slice(-20), m])),
      netClient.on('match_chat', (m) => setChatLines((prev) => [...prev.slice(-20), m])),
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
    return <div className="flex h-full w-full items-center justify-center bg-[#0c0e12] text-sm font-bold text-slate-400">Loading Deadshot-OSS...</div>;
  }

  if (!user || !user.username) {
    return <AuthGate user={user} onAuthenticated={setUser} />;
  }

  if (activeMatch) {
    const matchRoom = { ...activeMatch, modifiers: activeMatch.modifiers ?? DEFAULT_MATCH_MODIFIERS };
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
          killfeed={killfeed}
          chatLines={chatLines}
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
      challenges={challenges}
      onlineCount={onlineCount}
      privateRoom={privateRoom}
      party={party}
      partyChat={partyChat}
      onSignOut={handleSignOut}
      onUserUpdated={setUser}
      onJoinMatch={(room) => setActiveMatch(room)}
    />
  );
}
