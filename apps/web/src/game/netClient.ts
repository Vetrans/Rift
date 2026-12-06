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
} from '@rift/shared';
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

export interface NetEventMap {
  welcome: { userId: string; idHash: number; username: string; serverTime?: number; party: PartyState; online: number };
  lobby_state: LobbyRoomSummary;
  left_room: undefined;
  match_joined: LobbyRoomSummary;
  error: { message: string };
  spawned: { weaponId: WeaponId; nadesLeft: number };
  snapshot: SnapshotPacket;
  hit: { attackerHash: number; damage: number; isHeadshot: boolean };
  kill: { killerHash: number; victimHash: number; weaponCode: number; isHeadshot: boolean };
  killfeed: { killer: string; victim: string; weaponCode: number; isHeadshot: boolean };
  explosion: Vec3;
  tracer: { shooterId: string; from: Vec3; to: Vec3 };
  match_chat: { from: string; text: string };
  party_state: PartyState;
  party_chat: { from: string; text: string };
  disconnect: undefined;
}

export interface NetCallbacks {
  onWelcome?: (data: NetEventMap['welcome']) => void;
  onLobbyState?: (room: LobbyRoomSummary) => void;
  onLeftRoom?: () => void;
  onMatchJoined?: (room: LobbyRoomSummary) => void;
  onError?: (err: NetEventMap['error']) => void;
  onSpawned?: (data: NetEventMap['spawned']) => void;
  onSnapshot?: (snap: SnapshotPacket) => void;
  onHit?: (evt: NetEventMap['hit']) => void;
  onKill?: (evt: NetEventMap['kill']) => void;
  onKillfeed?: (evt: NetEventMap['killfeed']) => void;
  onExplosion?: (pos: Vec3) => void;
  onTracer?: (evt: NetEventMap['tracer']) => void;
  onMatchChat?: (evt: NetEventMap['match_chat']) => void;
  onPartyState?: (party: PartyState) => void;
  onPartyChat?: (evt: NetEventMap['party_chat']) => void;
  onDisconnect?: () => void;
}

export class GameNetClient {
  private ws: WebSocket | null = null;
  private callbacks: NetCallbacks = {};
  private listeners = new Map<keyof NetEventMap, Set<(payload: never) => void>>();
  private clockOffsetMs = 0;

  setCallbacks(cb: NetCallbacks) {
    this.callbacks = cb;
  }

  on<K extends keyof NetEventMap>(event: K, fn: (payload: NetEventMap[K]) => void): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    const wrapped = fn as (payload: never) => void;
    set.add(wrapped);
    return () => {
      set?.delete(wrapped);
    };
  }

  private emit<K extends keyof NetEventMap>(event: K, payload: NetEventMap[K]): void {
    const set = this.listeners.get(event);
    if (set) {
      for (const fn of Array.from(set)) {
        (fn as (arg: NetEventMap[K]) => void)(payload);
      }
    }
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
        this.emit('disconnect', undefined);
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
      this.ws.send(encodeFire({ seq, clientTime: Date.now() + this.clockOffsetMs, aimYaw, aimPitch, isAds }));
    }
  }

  private handleBinary(u8: Uint8Array): void {
    if (u8.byteLength === 0) return;
    const type = u8[0];
    if (type === BIN_MSG.S2C_SNAPSHOT) {
      const snap = decodeSnapshot(u8);
      this.callbacks.onSnapshot?.(snap);
      this.emit('snapshot', snap);
    } else if (type === BIN_MSG.S2C_HIT_EVENT) {
      const evt = decodeHitEvent(u8);
      this.callbacks.onHit?.(evt);
      this.emit('hit', evt);
    } else if (type === BIN_MSG.S2C_KILL_EVENT) {
      const evt = decodeKillEvent(u8);
      this.callbacks.onKill?.(evt);
      this.emit('kill', evt);
    } else if (type === BIN_MSG.S2C_EXPLOSION) {
      const pos = decodeExplosion(u8);
      this.callbacks.onExplosion?.(pos);
      this.emit('explosion', pos);
    }
  }

  private handleJson(msg: Record<string, unknown>): void {
    switch (msg.type) {
      case 'welcome': {
        const w = msg as NetEventMap['welcome'];
        if (typeof w.serverTime === 'number') {
          this.clockOffsetMs = w.serverTime - Date.now();
        }
        this.callbacks.onWelcome?.(w);
        this.emit('welcome', w);
        break;
      }
      case 'lobby_state': {
        const room = msg.room as LobbyRoomSummary;
        this.callbacks.onLobbyState?.(room);
        this.emit('lobby_state', room);
        break;
      }
      case 'left_room': {
        this.callbacks.onLeftRoom?.();
        this.emit('left_room', undefined);
        break;
      }
      case 'error': {
        const err = { message: String(msg.message ?? 'Server error') };
        this.callbacks.onError?.(err);
        this.emit('error', err);
        break;
      }
      case 'match_joined': {
        const room = msg.room as LobbyRoomSummary;
        this.callbacks.onMatchJoined?.(room);
        this.emit('match_joined', room);
        break;
      }
      case 'spawned': {
        const data = msg as NetEventMap['spawned'];
        this.callbacks.onSpawned?.(data);
        this.emit('spawned', data);
        break;
      }
      case 'killfeed': {
        const evt = msg as NetEventMap['killfeed'];
        this.callbacks.onKillfeed?.(evt);
        this.emit('killfeed', evt);
        break;
      }
      case 'tracer': {
        const evt = msg as NetEventMap['tracer'];
        this.callbacks.onTracer?.(evt);
        this.emit('tracer', evt);
        break;
      }
      case 'match_chat': {
        const evt = msg as NetEventMap['match_chat'];
        this.callbacks.onMatchChat?.(evt);
        this.emit('match_chat', evt);
        break;
      }
      case 'party_state': {
        const party = msg.party as PartyState;
        this.callbacks.onPartyState?.(party);
        this.emit('party_state', party);
        break;
      }
      case 'party_chat': {
        const evt = msg as NetEventMap['party_chat'];
        this.callbacks.onPartyChat?.(evt);
        this.emit('party_chat', evt);
        break;
      }
    }
  }
}

export const netClient = new GameNetClient();
