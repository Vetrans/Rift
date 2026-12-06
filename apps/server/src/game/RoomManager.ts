import crypto from 'node:crypto';
import {
  DEFAULT_MATCH_MODIFIERS,
  MAPS,
  MatchModifiersSchema,
  type GameMode,
  type MapId,
  type MatchModifiers
} from '@deadshot-oss/shared';
import { recordRankedMatchOutcome } from '../services/economyService.js';
import { MatchRoom } from './Room.js';

export interface PartyState {
  code: string;
  leaderId: string;
  locked: boolean;
  memberIds: string[];
}

export class RoomManager {
  private readonly rooms = new Map<string, MatchRoom>();
  private readonly codeToRoomId = new Map<string, string>();
  private readonly userToRoomId = new Map<string, string>();
  private readonly parties = new Map<string, PartyState>();
  private readonly userToParty = new Map<string, string>();

  createRoom(opts: {
    mapId: MapId;
    mode: GameMode;
    isPublic: boolean;
    isRanked: boolean;
    hostUserId?: string;
    modifiers?: MatchModifiers;
  }): MatchRoom {
    const id = crypto.randomUUID();
    const code = crypto.randomBytes(3).toString('hex').toUpperCase();
    const room = new MatchRoom(
      {
        id,
        code,
        mapId: opts.mapId,
        mode: opts.mode,
        isPublic: opts.isPublic,
        isRanked: opts.isRanked,
        hostUserId: opts.hostUserId,
        modifiers: opts.modifiers ?? { ...DEFAULT_MATCH_MODIFIERS }
      },
      (finishedRoom) => this.handleMatchEnded(finishedRoom)
    );
    this.rooms.set(id, room);
    this.codeToRoomId.set(code, id);
    return room;
  }

  findOrCreatePublicRoom(prefs?: { vetoMaps?: MapId[]; vetoModes?: GameMode[] }): MatchRoom {
    const vetoMaps = new Set(prefs?.vetoMaps ?? []);
    const vetoModes = new Set(prefs?.vetoModes ?? []);

    for (const room of this.rooms.values()) {
      if (!room.isPublic || room.ended) continue;
      if (room.playerCount >= MAPS[room.mapId].maxPlayers) continue;
      if (vetoMaps.has(room.mapId) || vetoModes.has(room.mode)) continue;
      return room;
    }

    const availableMaps = (['ironworks', 'outpost'] as MapId[]).filter((m) => !vetoMaps.has(m));
    const availableModes = (['tdm', 'ffa'] as GameMode[]).filter((m) => !vetoModes.has(m));
    const mapId = availableMaps[0] ?? 'ironworks';
    const mode = availableModes[0] ?? 'tdm';
    const room = this.createRoom({ mapId, mode, isPublic: true, isRanked: true });
    room.started = true;
    return room;
  }

  getRoom(roomId: string): MatchRoom | undefined {
    return this.rooms.get(roomId);
  }

  getRoomByCode(code: string): MatchRoom | undefined {
    const id = this.codeToRoomId.get(code.toUpperCase());
    return id ? this.rooms.get(id) : undefined;
  }

  getUserRoom(userId: string): MatchRoom | undefined {
    const id = this.userToRoomId.get(userId);
    return id ? this.rooms.get(id) : undefined;
  }

  assignUserToRoom(userId: string, roomId: string): void {
    this.leaveCurrentRoom(userId);
    this.userToRoomId.set(userId, roomId);
  }

  leaveCurrentRoom(userId: string): MatchRoom | undefined {
    const prevId = this.userToRoomId.get(userId);
    if (!prevId) return undefined;
    this.userToRoomId.delete(userId);
    const room = this.rooms.get(prevId);
    if (!room) return undefined;
    room.removePlayer(userId);
    if (room.playerCount === 0) {
      this.rooms.delete(room.id);
      this.codeToRoomId.delete(room.code);
    }
    return room;
  }

  updateRoomSettings(room: MatchRoom, patch: { mapId?: MapId; mode?: GameMode; isPublic?: boolean; modifiers?: unknown }) {
    if (patch.mapId && MAPS[patch.mapId]) room.mapId = patch.mapId;
    if (patch.mode === 'ffa' || patch.mode === 'tdm') room.mode = patch.mode;
    if (typeof patch.isPublic === 'boolean') room.isPublic = patch.isPublic;
    if (patch.modifiers) {
      const parsed = MatchModifiersSchema.safeParse(patch.modifiers);
      if (parsed.success) {
        room.modifiers = parsed.data;
        room.matchRemainingSec = parsed.data.timeLimitMin * 60;
      }
    }
  }

  getAllRooms(): MatchRoom[] {
    return Array.from(this.rooms.values());
  }

  // Party management
  getOrCreateParty(leaderId: string): PartyState {
    const existingCode = this.userToParty.get(leaderId);
    if (existingCode && this.parties.has(existingCode)) {
      return this.parties.get(existingCode)!;
    }
    const code = crypto.randomBytes(3).toString('hex').toUpperCase();
    const party: PartyState = { code, leaderId, locked: false, memberIds: [leaderId] };
    this.parties.set(code, party);
    this.userToParty.set(leaderId, code);
    return party;
  }

  joinParty(userId: string, code: string): PartyState | null {
    const party = this.parties.get(code.toUpperCase());
    if (!party || party.locked || party.memberIds.length >= 4) return null;
    this.leaveParty(userId);
    if (!party.memberIds.includes(userId)) party.memberIds.push(userId);
    this.userToParty.set(userId, party.code);
    return party;
  }

  leaveParty(userId: string): void {
    const code = this.userToParty.get(userId);
    if (!code) return;
    this.userToParty.delete(userId);
    const party = this.parties.get(code);
    if (!party) return;
    party.memberIds = party.memberIds.filter((id) => id !== userId);
    if (party.memberIds.length === 0) {
      this.parties.delete(code);
    } else if (party.leaderId === userId) {
      party.leaderId = party.memberIds[0];
    }
  }

  getUserParty(userId: string): PartyState | undefined {
    const code = this.userToParty.get(userId);
    return code ? this.parties.get(code) : undefined;
  }

  private handleMatchEnded(room: MatchRoom): void {
    const all = room.getAllParticipants().filter((p) => !p.spectating);
    if (!room.isRanked || all.length < 2 || !all.some((p) => p.kills > 0)) return;
    let winningTeam: 0 | 1 | null = null;
    let topFfaUserId: string | null = null;
    if (room.mode === 'tdm') {
      winningTeam = room.teamScores[0] >= room.teamScores[1] ? 0 : 1;
    } else {
      const sorted = [...all].sort((a, b) => b.kills - a.kills);
      topFfaUserId = sorted[0]?.userId ?? null;
    }

    void recordRankedMatchOutcome({
      isRanked: room.isRanked,
      participants: all.map((p) => ({
        userId: p.userId,
        kills: p.kills,
        deaths: p.deaths,
        headshots: p.headshots,
        weaponKills: p.weaponKills,
        won: room.mode === 'tdm' ? p.team === winningTeam : p.userId === topFfaUserId
      }))
    });
  }
}
