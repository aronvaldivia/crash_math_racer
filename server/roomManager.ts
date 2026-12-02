import crypto from 'node:crypto';
import type { WebSocket } from 'ws';
import {
  CAR_COLOR_PALETTE,
  type ClientWsMessage,
  type LobbyMember,
  type PublicRoomListing,
  type RoomState,
  type ServerWsMessage,
} from '../src/game/netTypes.ts';
import type { GameMode, TrackId } from '../src/game/types.ts';
import { ServerRaceSim } from './raceSim.ts';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_PLAYERS = 6;
const ALLOWED_COLORS = new Map(CAR_COLOR_PALETTE.map((c) => [c.colorHex, c.colorCss]));

interface InternalMember extends LobbyMember {
  sessionToken: string;
  ws: WebSocket | null;
}

interface InternalRoom {
  code: string;
  hostId: string;
  mode: GameMode;
  trackId: TrackId;
  fillWithBots: boolean;
  isPublic: boolean;
  status: 'lobby' | 'racing' | 'gameover';
  members: InternalMember[];
  sim: ServerRaceSim | null;
  cleanupTimer: ReturnType<typeof setTimeout> | null;
}

interface ClientBinding {
  roomCode: string;
  memberId: string;
}

function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Piloto';
  const cleaned = raw.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, 16);
  return cleaned.length > 0 ? cleaned : 'Piloto';
}

function sanitizeColor(raw: unknown): { colorHex: number; colorCss: string } {
  if (typeof raw === 'number' && ALLOWED_COLORS.has(raw)) {
    return { colorHex: raw, colorCss: ALLOWED_COLORS.get(raw)! };
  }
  return { colorHex: CAR_COLOR_PALETTE[0].colorHex, colorCss: CAR_COLOR_PALETTE[0].colorCss };
}

function sanitizeCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

function sanitizeMode(raw: unknown): GameMode {
  return raw === 'derby' ? 'derby' : 'race';
}

function sanitizeTrackId(raw: unknown): TrackId {
  if (raw === 'machu_picchu') return 'machu_picchu';
  if (raw === 'volcano') return 'volcano';
  return 'coastal';
}

export class RoomManager {
  private rooms = new Map<string, InternalRoom>();
  private socketBindings = new Map<WebSocket, ClientBinding>();
  private connectedSockets = new Set<WebSocket>();

  public handleConnect(ws: WebSocket): void {
    this.connectedSockets.add(ws);
    this.send(ws, { type: 'public_rooms', rooms: this.getPublicRooms() });
  }

  public getPublicRooms(): PublicRoomListing[] {
    const list: PublicRoomListing[] = [];
    for (const room of this.rooms.values()) {
      if (!room.isPublic) continue;
      if (!room.members.some((m) => m.connected)) continue;
      const host = room.members.find((m) => m.id === room.hostId) ?? room.members[0];
      list.push({
        code: room.code,
        hostName: host?.name ?? 'Piloto',
        hostColorCss: host?.colorCss ?? '#fb923c',
        mode: room.mode,
        trackId: room.trackId,
        fillWithBots: room.fillWithBots,
        status: room.status,
        playerCount: room.members.length,
        maxPlayers: MAX_PLAYERS,
        memberColors: room.members.map((m) => m.colorCss),
      });
    }
    list.sort((a, b) => {
      const aJoinable = a.status === 'lobby' && a.playerCount < a.maxPlayers ? 0 : 1;
      const bJoinable = b.status === 'lobby' && b.playerCount < b.maxPlayers ? 0 : 1;
      if (aJoinable !== bJoinable) return aJoinable - bJoinable;
      if (a.playerCount !== b.playerCount) return b.playerCount - a.playerCount;
      return a.code.localeCompare(b.code);
    });
    return list;
  }

  public getRoomSummary(rawCode: string): { exists: boolean; status?: string; players?: number; maxPlayers?: number } {
    const code = sanitizeCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) return { exists: false };
    return {
      exists: true,
      status: room.status,
      players: room.members.length,
      maxPlayers: MAX_PLAYERS,
    };
  }

  public handleDisconnect(ws: WebSocket): void {
    this.connectedSockets.delete(ws);
    const binding = this.socketBindings.get(ws);
    if (!binding) return;
    this.socketBindings.delete(ws);

    const room = this.rooms.get(binding.roomCode);
    if (!room) return;
    const member = room.members.find((m) => m.id === binding.memberId);
    if (!member || member.ws !== ws) return;

    member.ws = null;
    member.connected = false;

    if (room.status === 'racing' && room.sim) {
      room.sim.setMemberDisconnected(member.id, true);
    } else if (room.status === 'lobby') {
      setTimeout(() => {
        const currentRoom = this.rooms.get(room.code);
        if (!currentRoom || currentRoom.status !== 'lobby') return;
        const m = currentRoom.members.find((x) => x.id === member.id);
        if (m && !m.connected) {
          this.removeMemberFromRoom(currentRoom, m.id);
        }
      }, 12000);
    }

    if (room.hostId === member.id) {
      const nextConnected = room.members.find((m) => m.connected && m.id !== member.id);
      if (nextConnected) {
        this.transferHost(room, nextConnected.id);
      }
    }

    this.broadcastRoomState(room);
    this.broadcastPublicRooms();
    this.scheduleCleanupIfEmpty(room);
  }

  public handleMessage(ws: WebSocket, rawText: string): void {
    let parsed: ClientWsMessage;
    try {
      parsed = JSON.parse(rawText) as ClientWsMessage;
    } catch {
      this.send(ws, { type: 'room_error', message: 'Mensaje inválido' });
      return;
    }
    if (!parsed || typeof parsed !== 'object' || typeof parsed.type !== 'string') {
      return;
    }

    switch (parsed.type) {
      case 'create_room':
        this.onCreateRoom(ws, parsed);
        return;
      case 'join_room':
        this.onJoinRoom(ws, parsed);
        return;
      case 'leave_room':
        this.onLeaveRoom(ws);
        return;
      case 'list_rooms':
        this.send(ws, { type: 'public_rooms', rooms: this.getPublicRooms() });
        return;
      case 'update_profile':
        this.onUpdateProfile(ws, parsed);
        return;
      case 'set_ready':
        this.onSetReady(ws, parsed.ready);
        return;
      case 'update_settings':
        this.onUpdateSettings(ws, parsed.mode, parsed.fillWithBots, parsed.isPublic, parsed.trackId);
        return;
      case 'start_race':
        this.onStartRace(ws);
        return;
      case 'return_to_lobby':
        this.onReturnToLobby(ws);
        return;
      case 'driver_input': {
        const ctx = this.getMemberContext(ws);
        if (!ctx || ctx.room.status !== 'racing' || !ctx.room.sim) return;
        ctx.room.sim.handleDriverInput(ctx.member.id, parsed.throttle, parsed.steer, parsed.handbrake);
        return;
      }
      case 'math_answer': {
        const ctx = this.getMemberContext(ws);
        if (!ctx || ctx.room.status !== 'racing' || !ctx.room.sim) return;
        ctx.room.sim.handleMathAnswer(ctx.member.id, parsed.choiceIndex);
        return;
      }
      case 'activate_slot': {
        const ctx = this.getMemberContext(ws);
        if (!ctx || ctx.room.status !== 'racing' || !ctx.room.sim) return;
        ctx.room.sim.handleActivateSlot(ctx.member.id, parsed.slotIndex);
        return;
      }
      case 'cast_targeted': {
        const ctx = this.getMemberContext(ws);
        if (!ctx || ctx.room.status !== 'racing' || !ctx.room.sim) return;
        ctx.room.sim.handleCastTargeted(ctx.member.id, parsed.slotIndex, parsed.worldX, parsed.worldZ);
        return;
      }
      default:
        return;
    }
  }

  private generateCode(): string {
    for (let attempt = 0; attempt < 25; attempt++) {
      let code = '';
      for (let i = 0; i < 5; i++) {
        code += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return crypto.randomBytes(3).toString('hex').toUpperCase();
  }

  private onCreateRoom(
    ws: WebSocket,
    msg: Extract<ClientWsMessage, { type: 'create_room' }>
  ): void {
    this.detachSocketFromCurrentRoom(ws);

    const code = this.generateCode();
    const memberId = crypto.randomUUID();
    const sessionToken = crypto.randomBytes(16).toString('hex');
    const color = sanitizeColor(msg.colorHex);

    const host: InternalMember = {
      id: memberId,
      name: sanitizeName(msg.name),
      colorHex: color.colorHex,
      colorCss: color.colorCss,
      ready: true,
      isHost: true,
      connected: true,
      sessionToken,
      ws,
    };

    const room: InternalRoom = {
      code,
      hostId: memberId,
      mode: sanitizeMode(msg.mode),
      trackId: sanitizeTrackId(msg.trackId),
      fillWithBots: msg.fillWithBots !== false,
      isPublic: msg.isPublic !== false,
      status: 'lobby',
      members: [host],
      sim: null,
      cleanupTimer: null,
    };

    this.rooms.set(code, room);
    this.socketBindings.set(ws, { roomCode: code, memberId });

    this.send(ws, {
      type: 'room_joined',
      playerId: memberId,
      sessionToken,
      room: this.toPublicRoom(room),
    });
    this.broadcastPublicRooms();
  }

  private onJoinRoom(
    ws: WebSocket,
    msg: Extract<ClientWsMessage, { type: 'join_room' }>
  ): void {
    const code = sanitizeCode(msg.code);
    const room = this.rooms.get(code);
    if (!room) {
      this.send(ws, { type: 'room_error', message: `No existe ninguna sala con código "${code || '---'}"` });
      return;
    }

    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = null;
    }

    const token = typeof msg.sessionToken === 'string' ? msg.sessionToken : '';
    const reconnecting = token
      ? room.members.find((m) => m.sessionToken === token)
      : undefined;

    if (reconnecting) {
      this.detachSocketFromCurrentRoom(ws);
      reconnecting.ws = ws;
      reconnecting.connected = true;
      reconnecting.name = sanitizeName(msg.name);
      const color = sanitizeColor(msg.colorHex);
      reconnecting.colorHex = color.colorHex;
      reconnecting.colorCss = color.colorCss;
      this.socketBindings.set(ws, { roomCode: code, memberId: reconnecting.id });

      if (room.status === 'racing' && room.sim) {
        room.sim.setMemberDisconnected(reconnecting.id, false);
        this.send(ws, {
          type: 'room_joined',
          playerId: reconnecting.id,
          sessionToken: reconnecting.sessionToken,
          room: this.toPublicRoom(room),
        });
        this.send(ws, {
          type: 'race_started',
          mode: room.mode,
          trackId: room.trackId,
          totalLaps: room.mode === 'race' ? 3 : 99,
          myCarId: room.sim.getCarIdForMember(reconnecting.id),
          carDefs: room.sim.getCarDefs(),
          snapshot: room.sim.buildSnapshot(),
        });
      } else {
        this.send(ws, {
          type: 'room_joined',
          playerId: reconnecting.id,
          sessionToken: reconnecting.sessionToken,
          room: this.toPublicRoom(room),
        });
      }
      this.broadcastRoomState(room);
      return;
    }

    if (room.status === 'racing') {
      this.send(ws, {
        type: 'room_error',
        message: 'La carrera ya comenzó en esta sala. Espera a que terminen.',
      });
      return;
    }

    if (room.members.length >= MAX_PLAYERS) {
      this.send(ws, { type: 'room_error', message: 'La sala ya está llena (6/6 jugadores).' });
      return;
    }

    this.detachSocketFromCurrentRoom(ws);

    const memberId = crypto.randomUUID();
    const sessionToken = crypto.randomBytes(16).toString('hex');
    const color = sanitizeColor(msg.colorHex);

    const newMember: InternalMember = {
      id: memberId,
      name: sanitizeName(msg.name),
      colorHex: color.colorHex,
      colorCss: color.colorCss,
      ready: false,
      isHost: false,
      connected: true,
      sessionToken,
      ws,
    };

    room.members.push(newMember);
    this.socketBindings.set(ws, { roomCode: code, memberId });

    this.send(ws, {
      type: 'room_joined',
      playerId: memberId,
      sessionToken,
      room: this.toPublicRoom(room),
    });
    this.broadcastRoomState(room);
    this.broadcastPublicRooms();
  }

  private onLeaveRoom(ws: WebSocket): void {
    this.detachSocketFromCurrentRoom(ws);
    this.send(ws, { type: 'room_left' });
  }

  private onUpdateProfile(
    ws: WebSocket,
    msg: Extract<ClientWsMessage, { type: 'update_profile' }>
  ): void {
    const ctx = this.getMemberContext(ws);
    if (!ctx || ctx.room.status !== 'lobby') return;
    const color = sanitizeColor(msg.colorHex);
    ctx.member.name = sanitizeName(msg.name);
    ctx.member.colorHex = color.colorHex;
    ctx.member.colorCss = color.colorCss;
    this.broadcastRoomState(ctx.room);
    if (ctx.room.hostId === ctx.member.id) {
      this.broadcastPublicRooms();
    }
  }

  private onSetReady(ws: WebSocket, ready: boolean): void {
    const ctx = this.getMemberContext(ws);
    if (!ctx || ctx.room.status !== 'lobby') return;
    ctx.member.ready = Boolean(ready);
    this.broadcastRoomState(ctx.room);
  }

  private onUpdateSettings(
    ws: WebSocket,
    mode: GameMode,
    fillWithBots: boolean,
    isPublic?: boolean,
    trackId?: TrackId
  ): void {
    const ctx = this.getMemberContext(ws);
    if (!ctx || ctx.room.status !== 'lobby') return;
    if (ctx.room.hostId !== ctx.member.id) return;
    ctx.room.mode = sanitizeMode(mode);
    ctx.room.fillWithBots = Boolean(fillWithBots);
    if (typeof isPublic === 'boolean') {
      ctx.room.isPublic = isPublic;
    }
    if (trackId !== undefined) {
      ctx.room.trackId = sanitizeTrackId(trackId);
    }
    this.broadcastRoomState(ctx.room);
    this.broadcastPublicRooms();
  }

  private onStartRace(ws: WebSocket): void {
    const ctx = this.getMemberContext(ws);
    if (!ctx) return;
    const { room, member } = ctx;
    if (room.hostId !== member.id) {
      this.send(ws, { type: 'room_error', message: 'Solo el anfitrión puede iniciar la carrera.' });
      return;
    }
    if (room.status === 'racing') return;

    const connectedMembers = room.members.filter((m) => m.connected);
    if (connectedMembers.length < 2 && !room.fillWithBots) {
      this.send(ws, {
        type: 'room_error',
        message: 'Se necesitan al menos 2 jugadores o activar bots para iniciar.',
      });
      return;
    }

    const notReady = connectedMembers.filter((m) => m.id !== room.hostId && !m.ready);
    if (notReady.length > 0) {
      this.send(ws, {
        type: 'room_error',
        message: `Faltan jugadores por marcar Listo (${notReady.map((m) => m.name).join(', ')}).`,
      });
      return;
    }

    room.sim?.stop();
    room.status = 'racing';

    const publicMembers = connectedMembers.map((m) => this.toPublicMember(m));
    const sim = new ServerRaceSim(publicMembers, room.mode, room.trackId, room.fillWithBots, {
      onSnapshot: (snapshot, humans) => {
        for (const m of room.members) {
          if (!m.ws || m.ws.readyState !== 1) continue;
          const hState = humans.get(m.id) ?? { inventory: [], mathSolved: 0, mathAttempts: 0 };
          this.send(m.ws, {
            type: 'race_snapshot',
            snapshot,
            myInventory: hState.inventory,
            myMathSolved: hState.mathSolved,
            myMathAttempts: hState.mathAttempts,
          });
        }
      },
      onMathPrompt: (memberId, card, timeRemaining, maxTime) => {
        const target = room.members.find((m) => m.id === memberId);
        if (target?.ws && target.ws.readyState === 1) {
          this.send(target.ws, {
            type: 'math_prompt',
            card,
            timeRemaining,
            maxTime,
          });
        }
      },
      onMathResult: (memberId, payload) => {
        const target = room.members.find((m) => m.id === memberId);
        if (target?.ws && target.ws.readyState === 1) {
          this.send(target.ws, {
            type: 'math_result',
            ...payload,
          });
        }
      },
      onInventorySync: (memberId, inventory) => {
        const target = room.members.find((m) => m.id === memberId);
        if (target?.ws && target.ws.readyState === 1) {
          this.send(target.ws, {
            type: 'inventory_sync',
            inventory,
          });
        }
      },
      onGameOver: () => {
        room.status = 'gameover';
        this.broadcastRoomState(room);
        this.broadcastPublicRooms();
      },
    });

    room.sim = sim;
    const initialSnapshot = sim.buildSnapshot();
    const carDefs = sim.getCarDefs();

    for (const m of connectedMembers) {
      if (m.ws && m.ws.readyState === 1) {
        this.send(m.ws, {
          type: 'race_started',
          mode: room.mode,
          trackId: room.trackId,
          totalLaps: room.mode === 'race' ? 3 : 99,
          myCarId: sim.getCarIdForMember(m.id),
          carDefs,
          snapshot: initialSnapshot,
        });
      }
    }

    this.broadcastRoomState(room);
    this.broadcastPublicRooms();
    sim.start();
  }

  private onReturnToLobby(ws: WebSocket): void {
    const ctx = this.getMemberContext(ws);
    if (!ctx) return;
    const { room, member } = ctx;
    if (room.hostId !== member.id) return;

    room.sim?.stop();
    room.sim = null;
    room.status = 'lobby';
    for (const m of room.members) {
      m.ready = m.id === room.hostId;
    }
    const pub = this.toPublicRoom(room);
    for (const m of room.members) {
      if (m.ws && m.ws.readyState === 1) {
        this.send(m.ws, { type: 'returned_to_lobby', room: pub });
      }
    }
    this.broadcastPublicRooms();
  }

  private detachSocketFromCurrentRoom(ws: WebSocket): void {
    const binding = this.socketBindings.get(ws);
    if (!binding) return;
    this.socketBindings.delete(ws);

    const room = this.rooms.get(binding.roomCode);
    if (!room) return;
    this.removeMemberFromRoom(room, binding.memberId);
  }

  private removeMemberFromRoom(room: InternalRoom, memberId: string): void {
    const idx = room.members.findIndex((m) => m.id === memberId);
    if (idx === -1) return;
    room.members.splice(idx, 1);

    if (room.sim && room.status === 'racing') {
      room.sim.setMemberDisconnected(memberId, true);
    }

    if (room.members.length === 0) {
      this.scheduleCleanupIfEmpty(room);
      this.broadcastPublicRooms();
      return;
    }

    if (room.hostId === memberId) {
      const next = room.members.find((m) => m.connected) ?? room.members[0];
      if (next) this.transferHost(room, next.id);
    }
    this.broadcastRoomState(room);
    this.broadcastPublicRooms();
  }

  private transferHost(room: InternalRoom, nextHostId: string): void {
    room.hostId = nextHostId;
    for (const m of room.members) {
      m.isHost = m.id === nextHostId;
      if (m.isHost) m.ready = true;
    }
  }

  private scheduleCleanupIfEmpty(room: InternalRoom): void {
    const anyConnected = room.members.some((m) => m.connected);
    if (anyConnected) return;
    if (room.cleanupTimer) clearTimeout(room.cleanupTimer);
    room.cleanupTimer = setTimeout(() => {
      const r = this.rooms.get(room.code);
      if (!r) return;
      if (!r.members.some((m) => m.connected)) {
        r.sim?.stop();
        this.rooms.delete(r.code);
        this.broadcastPublicRooms();
      }
    }, 60000);
  }

  private getMemberContext(ws: WebSocket): { room: InternalRoom; member: InternalMember } | null {
    const binding = this.socketBindings.get(ws);
    if (!binding) return null;
    const room = this.rooms.get(binding.roomCode);
    if (!room) return null;
    const member = room.members.find((m) => m.id === binding.memberId);
    if (!member) return null;
    return { room, member };
  }

  private toPublicMember(m: InternalMember): LobbyMember {
    return {
      id: m.id,
      name: m.name,
      colorHex: m.colorHex,
      colorCss: m.colorCss,
      ready: m.ready,
      isHost: m.isHost,
      connected: m.connected,
    };
  }

  private toPublicRoom(room: InternalRoom): RoomState {
    return {
      code: room.code,
      hostId: room.hostId,
      mode: room.mode,
      trackId: room.trackId,
      fillWithBots: room.fillWithBots,
      isPublic: room.isPublic,
      status: room.status,
      maxPlayers: MAX_PLAYERS,
      members: room.members.map((m) => this.toPublicMember(m)),
    };
  }

  private broadcastRoomState(room: InternalRoom): void {
    const pub = this.toPublicRoom(room);
    for (const m of room.members) {
      if (m.ws && m.ws.readyState === 1) {
        this.send(m.ws, { type: 'room_state', room: pub });
      }
    }
  }

  private broadcastPublicRooms(): void {
    const rooms = this.getPublicRooms();
    for (const ws of this.connectedSockets) {
      if (ws.readyState !== 1) continue;
      const binding = this.socketBindings.get(ws);
      if (binding) {
        const boundRoom = this.rooms.get(binding.roomCode);
        if (boundRoom && boundRoom.status === 'racing') continue;
      }
      this.send(ws, { type: 'public_rooms', rooms });
    }
  }

  private send(ws: WebSocket, msg: ServerWsMessage): void {
    if (ws.readyState === 1) {
      ws.send(JSON.stringify(msg));
    }
  }
}
