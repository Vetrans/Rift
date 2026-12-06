import {
  BIN_MSG,
  DEFAULT_MATCH_MODIFIERS,
  decodeExplosion,
  decodeHitEvent,
  decodeKillEvent,
  decodeSnapshot,
  encodeFire,
  encodeInput,
  stepPlayerPhysics,
  type GameMode,
  type MapDef,
  type MapId,
  type MatchModifiers,
  type PlayerInputFrame,
  type PlayerSimState,
  type SnapshotPacket,
  type TeamId,
  type Vec3,
  type WeaponId
} from '@deadshot-oss/shared';
import { WS_URL, api } from '../lib/api.js';

export class PredictionBuffer {
  private pending: PlayerInputFrame[] = [];

  get pendingCount(): number {
    return this.pending.length;
  }

  pushInput(frame: PlayerInputFrame): void {
    this.pending.push(frame);
    if (this.pending.length > 120) this.pending.shift();
  }

  clear(): void {
    this.pending = [];
  }

  reconcile(
    authoritative: PlayerSimState,
    ackSeq: number,
    map: MapDef,
    modifiers: MatchModifiers = DEFAULT_MATCH_MODIFIERS
  ): PlayerSimState {
    this.pending = this.pending.filter((f) => f.seq > ackSeq);
    let state = authoritative;
    for (const f of this.pending) {
      state = stepPlayerPhysics(state, f, map, modifiers, 1 / 60);
    }
    return state;
  }
}

export interface LobbyRoomSummary {
  id: string;
  code: string;
  mapId: MapId;
  mode: GameMode;
  isRanked: boolean;
  isPublic: boolean;
  hostUserId: string | null;
  started: boolean;
  ended: boolean;
  matchRemainingSec: number;
  teamScores: [number, number];
  modifiers: MatchModifiers;
  players: Array<{
    userId: string;
    idHash: number;
    username: string;
    clanTag: string;
    team: TeamId;
    spectating: boolean;
    ready: boolean;
    kills: number;
    deaths: number;
    score: number;
    equippedSkins: Record<WeaponId | 'spray', string>;
  }>;
}

export interface PartyState {
  code: string;
  leaderId: string;
  locked: boolean;
  memberIds: string[];
}

export interface NetCallbacks {
  onWelcome?: (data: { userId: string; idHash: number; username: string; party: PartyState; online: number }) => void;
  onLobbyState?: (room: LobbyRoomSummary) => void;
  onMatchJoined?: (room: LobbyRoomSummary) => void;
  onSpawned?: (data: { weaponId: WeaponId; nadesLeft: number }) => void;
  onSnapshot?: (snap: SnapshotPacket) => void;
  onHit?: (evt: { attackerHash: number; damage: number; isHeadshot: boolean }) => void;
  onKill?: (evt: { killerHash: number; victimHash: number; weaponCode: number; isHeadshot: boolean }) => void;
  onKillfeed?: (evt: { killer: string; victim: string; weaponCode: number; isHeadshot: boolean }) => void;
  onExplosion?: (pos: Vec3) => void;
  onTracer?: (evt: { shooterId: string; from: Vec3; to: Vec3 }) => void;
  onMatchChat?: (evt: { from: string; text: string }) => void;
  onPartyState?: (party: PartyState) => void;
  onPartyChat?: (evt: { from: string; text: string }) => void;
  onDisconnect?: () => void;
}

export class GameNetClient {
  private ws: WebSocket | null = null;
  private callbacks: NetCallbacks = {};

  setCallbacks(cb: NetCallbacks) {
    this.callbacks = cb;
  }

  async connect(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return;
    const { ticket } = await api.getWsTicket();
    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(`${WS_URL}/ws?ticket=${encodeURIComponent(ticket)}`);
      ws.binaryType = 'arraybuffer';
      this.ws = ws;

      ws.onopen = () => resolve();
      ws.onerror = () => reject(new Error('WebSocket connection failed'));
      ws.onclose = () => {
        this.ws = null;
        this.callbacks.onDisconnect?.();
      };
      ws.onmessage = (ev) => {
        if (ev.data instanceof ArrayBuffer) {
          this.handleBinary(new Uint8Array(ev.data));
        } else if (typeof ev.data === 'string') {
          try {
            const msg = JSON.parse(ev.data) as Record<string, unknown>;
            this.handleJson(msg);
          } catch {
            // ignore
          }
        }
      };
    });
  }

  disconnect(): void {
    this.ws?.close();
    this.ws = null;
  }

  sendJson(payload: Record<string, unknown>): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  sendInput(frame: PlayerInputFrame): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(encodeInput(frame));
    }
  }

  sendFire(seq: number, aimYaw: number, aimPitch: number, isAds: boolean): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(encodeFire({ seq, clientTime: Date.now(), aimYaw, aimPitch, isAds }));
    }
  }

  private handleBinary(u8: Uint8Array): void {
    if (u8.byteLength === 0) return;
    const type = u8[0];
    if (type === BIN_MSG.S2C_SNAPSHOT) {
      this.callbacks.onSnapshot?.(decodeSnapshot(u8));
    } else if (type === BIN_MSG.S2C_HIT_EVENT) {
      this.callbacks.onHit?.(decodeHitEvent(u8));
    } else if (type === BIN_MSG.S2C_KILL_EVENT) {
      this.callbacks.onKill?.(decodeKillEvent(u8));
    } else if (type === BIN_MSG.S2C_EXPLOSION) {
      this.callbacks.onExplosion?.(decodeExplosion(u8));
    }
  }

  private handleJson(msg: Record<string, unknown>): void {
    switch (msg.type) {
      case 'welcome':
        this.callbacks.onWelcome?.(msg as Parameters<NonNullable<NetCallbacks['onWelcome']>>[0]);
        break;
      case 'lobby_state':
        this.callbacks.onLobbyState?.(msg.room as LobbyRoomSummary);
        break;
      case 'match_joined':
        this.callbacks.onMatchJoined?.(msg.room as LobbyRoomSummary);
        break;
      case 'spawned':
        this.callbacks.onSpawned?.(msg as { weaponId: WeaponId; nadesLeft: number });
        break;
      case 'killfeed':
        this.callbacks.onKillfeed?.(msg as { killer: string; victim: string; weaponCode: number; isHeadshot: boolean });
        break;
      case 'tracer':
        this.callbacks.onTracer?.(msg as { shooterId: string; from: Vec3; to: Vec3 });
        break;
      case 'match_chat':
        this.callbacks.onMatchChat?.(msg as { from: string; text: string });
        break;
      case 'party_state':
        this.callbacks.onPartyState?.(msg.party as PartyState);
        break;
      case 'party_chat':
        this.callbacks.onPartyChat?.(msg as { from: string; text: string });
        break;
    }
  }
}

export const netClient = new GameNetClient();
