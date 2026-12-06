import { MAPS, WEAPONS, type GameMode, type MapId, type WeaponId } from '@rift/shared';
import type { FastifyInstance } from 'fastify';
import { WebSocket, WebSocketServer } from 'ws';
import { z } from 'zod';
import { hashUserId, type MatchRoom } from '../game/Room.js';
import { RoomManager } from '../game/RoomManager.js';
import { UserModel } from '../models/User.js';
import type { AuthService } from '../services/authService.js';

const QueuePublicSchema = z.object({
  vetoMaps: z.array(z.enum(['factory', 'vineyard'])).optional(),
  vetoModes: z.array(z.enum(['ffa', 'tdm'])).optional()
});

const CreatePrivateSchema = z.object({
  mapId: z.enum(['factory', 'vineyard']).default('factory'),
  mode: z.enum(['ffa', 'tdm']).default('tdm')
});

const SelectClassSchema = z.object({
  weaponId: z.enum(['ar', 'smg', 'sniper', 'shotgun'])
});

interface ConnectedClient {
  ws: WebSocket;
  userId: string;
  idHash: number;
  username: string;
  clanTag: string;
  equippedSkins: Record<WeaponId | 'spray', string>;
}

export function attachWebSocketServer(app: FastifyInstance) {
  const authService = (app as FastifyInstance & { authService: AuthService }).authService;
  const roomManager = new RoomManager();
  const clients = new Map<string, ConnectedClient>();

  const wss = new WebSocketServer({ noServer: true });

  const server = app.server;
  server.on('upgrade', async (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname !== '/ws') {
      socket.destroy();
      return;
    }

    const ticket = url.searchParams.get('ticket') ?? '';
    const userId = authService.consumeWsTicket(ticket);
    if (!userId) {
      wss.handleUpgrade(req, socket, head, (ws) => {
        ws.close(4401, 'Valid Google login ticket required');
      });
      return;
    }

    let user;
    try {
      user = await UserModel.findById(userId);
    } catch {
      wss.handleUpgrade(req, socket, head, (ws) => {
        ws.close(4500, 'Authentication lookup failed');
      });
      return;
    }
    if (!user) {
      wss.handleUpgrade(req, socket, head, (ws) => {
        ws.close(4401, 'User not found');
      });
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      const uid = user._id.toString();
      const prevClient = clients.get(uid);
      if (prevClient) {
        prevClient.ws.close(4000, 'Replaced by newer connection');
      }
      const client: ConnectedClient = {
        ws,
        userId: uid,
        idHash: hashUserId(uid),
        username: user.username ?? user.email.split('@')[0],
        clanTag: user.clanTag,
        equippedSkins: user.equippedSkins
      };
      clients.set(client.userId, client);

      const party = roomManager.getOrCreateParty(client.userId);
      sendJson(ws, {
        type: 'welcome',
        userId: client.userId,
        idHash: client.idHash,
        username: client.username,
        serverTime: Date.now(),
        party,
        online: clients.size
      });

      ws.on('message', (raw, isBinary) => {
        if (isBinary) {
          const room = roomManager.getUserRoom(client.userId);
          if (!room) return;
          try {
            const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw as ArrayBuffer);
            const events = room.handleBinaryMessage(client.userId, bytes);
            broadcastRoomEvents(room, events);
          } catch {
            // Ignore malformed binary packets
          }
          return;
        }
        try {
          const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
          handleControlMessage(client, msg);
        } catch {
          // Ignore malformed control messages
        }
      });

      ws.on('close', () => {
        if (clients.get(client.userId) === client) {
          clients.delete(client.userId);
          const leftRoom = roomManager.leaveCurrentRoom(client.userId);
          if (leftRoom) broadcastRoomLobby(leftRoom);
          roomManager.leaveParty(client.userId);
        }
      });
    });
  });

  function sendJson(ws: WebSocket, payload: Record<string, unknown>) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function broadcastRoomLobby(room: MatchRoom) {
    const summary = room.toLobbySummary();
    for (const p of room.getAllParticipants()) {
      const c = clients.get(p.userId);
      if (c) sendJson(c.ws, { type: 'lobby_state', room: summary });
    }
  }

  function broadcastRoomEvents(room: MatchRoom, events: ReturnType<MatchRoom['stepTick']>) {
    if (events.length === 0) return;
    for (const p of room.getAllParticipants()) {
      const c = clients.get(p.userId);
      if (!c || c.ws.readyState !== WebSocket.OPEN) continue;
      for (const ev of events) {
        if (ev.binary) c.ws.send(ev.binary);
        if (ev.json) sendJson(c.ws, ev.json);
      }
    }
  }

  function handleControlMessage(client: ConnectedClient, msg: Record<string, unknown>) {
    switch (msg.type) {
      case 'queue_public': {
        const parsed = QueuePublicSchema.safeParse(msg);
        if (!parsed.success) {
          sendJson(client.ws, { type: 'error', message: 'Invalid queue preferences' });
          return;
        }
        const room = roomManager.findOrCreatePublicRoom({
          vetoMaps: parsed.data.vetoMaps as MapId[] | undefined,
          vetoModes: parsed.data.vetoModes as GameMode[] | undefined
        });
        let partyTeam: 0 | 1 | undefined;
        const party = roomManager.getUserParty(client.userId);
        if (party && room.mode === 'tdm') {
          const partyMate = room.getAllParticipants().find((p) => party.memberIds.includes(p.userId));
          if (partyMate) partyTeam = partyMate.team;
        }
        roomManager.assignUserToRoom(client.userId, room.id);
        room.addPlayer({
          userId: client.userId,
          username: client.username,
          clanTag: client.clanTag,
          team: partyTeam,
          equippedSkins: client.equippedSkins
        });
        broadcastRoomLobby(room);
        sendJson(client.ws, { type: 'match_joined', room: room.toLobbySummary() });
        break;
      }
      case 'create_private': {
        const parsed = CreatePrivateSchema.safeParse(msg);
        if (!parsed.success) {
          sendJson(client.ws, { type: 'error', message: 'Invalid lobby parameters' });
          return;
        }
        const room = roomManager.createRoom({
          mapId: parsed.data.mapId,
          mode: parsed.data.mode,
          isPublic: false,
          isRanked: false,
          hostUserId: client.userId
        });
        roomManager.assignUserToRoom(client.userId, room.id);
        room.addPlayer({
          userId: client.userId,
          username: client.username,
          clanTag: client.clanTag,
          equippedSkins: client.equippedSkins
        });
        broadcastRoomLobby(room);
        break;
      }
      case 'join_lobby': {
        const code = String(msg.code ?? '');
        const room = roomManager.getRoomByCode(code);
        if (!room) {
          sendJson(client.ws, { type: 'error', message: 'Lobby not found' });
          return;
        }
        if (room.playerCount >= MAPS[room.mapId].maxPlayers) {
          sendJson(client.ws, { type: 'error', message: 'Lobby is full' });
          return;
        }
        roomManager.assignUserToRoom(client.userId, room.id);
        room.addPlayer({
          userId: client.userId,
          username: client.username,
          clanTag: client.clanTag,
          equippedSkins: client.equippedSkins
        });
        broadcastRoomLobby(room);
        break;
      }
      case 'leave_room': {
        const prev = roomManager.leaveCurrentRoom(client.userId);
        sendJson(client.ws, { type: 'left_room' });
        if (prev) broadcastRoomLobby(prev);
        break;
      }
      case 'lobby_update': {
        const room = roomManager.getUserRoom(client.userId);
        if (!room || room.isPublic || room.isRanked || room.hostUserId !== client.userId) return;
        roomManager.updateRoomSettings(room, msg as Record<string, never>);
        broadcastRoomLobby(room);
        break;
      }
      case 'switch_team': {
        const room = roomManager.getUserRoom(client.userId);
        const p = room?.getParticipant(client.userId);
        if (!room || !p || room.isPublic || room.isRanked || room.started) return;
        p.spectating = false;
        p.team = p.team === 0 ? 1 : 0;
        p.state.team = p.team;
        broadcastRoomLobby(room);
        break;
      }
      case 'toggle_spectate': {
        const room = roomManager.getUserRoom(client.userId);
        const p = room?.getParticipant(client.userId);
        if (!room || !p || room.isPublic || room.isRanked) return;
        p.spectating = !p.spectating;
        broadcastRoomLobby(room);
        break;
      }
      case 'toggle_ready': {
        const room = roomManager.getUserRoom(client.userId);
        const p = room?.getParticipant(client.userId);
        if (!room || !p) return;
        p.ready = !p.ready;
        broadcastRoomLobby(room);
        break;
      }
      case 'start_match': {
        const room = roomManager.getUserRoom(client.userId);
        if (!room || room.isPublic || room.isRanked || room.hostUserId !== client.userId) return;
        room.resetForMatchStart();
        broadcastRoomLobby(room);
        for (const p of room.getAllParticipants()) {
          const c = clients.get(p.userId);
          if (c) sendJson(c.ws, { type: 'match_joined', room: room.toLobbySummary() });
        }
        break;
      }
      case 'select_class': {
        const room = roomManager.getUserRoom(client.userId);
        if (!room) return;
        const parsed = SelectClassSchema.safeParse(msg);
        if (!parsed.success || !(parsed.data.weaponId in WEAPONS)) return;
        const w = parsed.data.weaponId;
        if (room.selectWeaponAndSpawn(client.userId, w)) {
          sendJson(client.ws, { type: 'spawned', weaponId: w, nadesLeft: 2 });
        }
        break;
      }
      case 'reload': {
        const room = roomManager.getUserRoom(client.userId);
        room?.startReload(client.userId);
        break;
      }
      case 'throw_nade': {
        const room = roomManager.getUserRoom(client.userId);
        room?.throwFrag(client.userId);
        break;
      }
      case 'match_chat':
      case 'quick_chat': {
        const room = roomManager.getUserRoom(client.userId);
        if (!room) return;
        const text = String(msg.text ?? '').slice(0, 100);
        for (const p of room.getAllParticipants()) {
          const c = clients.get(p.userId);
          if (c) sendJson(c.ws, { type: 'match_chat', from: client.username, text });
        }
        break;
      }
      case 'party_join': {
        const party = roomManager.joinParty(client.userId, String(msg.code ?? ''));
        if (party) {
          for (const mId of party.memberIds) {
            const c = clients.get(mId);
            if (c) sendJson(c.ws, { type: 'party_state', party });
          }
        }
        break;
      }
      case 'party_chat': {
        const party = roomManager.getUserParty(client.userId);
        if (!party) return;
        const text = String(msg.text ?? '').slice(0, 100);
        for (const mId of party.memberIds) {
          const c = clients.get(mId);
          if (c) sendJson(c.ws, { type: 'party_chat', from: client.username, text });
        }
        break;
      }
    }
  }

  // 60 Hz physics simulation loop + 30 Hz binary snapshot broadcast
  let tickCount = 0;
  const simInterval = setInterval(() => {
    tickCount++;
    const now = Date.now();
    for (const room of roomManager.getAllRooms()) {
      if (!room.started || room.ended) continue;
      const events = room.stepTick(1 / 60, now);
      broadcastRoomEvents(room, events);

      if (tickCount % 2 === 0) {
        for (const p of room.getAllParticipants()) {
          const c = clients.get(p.userId);
          if (c && c.ws.readyState === WebSocket.OPEN) {
            c.ws.send(room.encodeSnapshotFor(p.userId, now));
          }
        }
      }
      if (room.ended) {
        broadcastRoomLobby(room);
      }
    }
  }, 1000 / 60);

  return {
    getOnlineCount: () => clients.size,
    isUserOnline: (userId: string) => clients.has(userId),
    close: () => {
      clearInterval(simInterval);
      wss.close();
    }
  };
}
