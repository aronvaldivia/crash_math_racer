import type {
  ClientWsMessage,
  NetCarDef,
  NetRaceSnapshot,
  PublicRoomListing,
  RoomState,
  ServerWsMessage,
} from './netTypes';
import type { GameMode, MathCard, PowerType, TrackId } from './types';

export type NetConnectionStatus = 'disconnected' | 'connecting' | 'connected';

export interface NetClientHandlers {
  onConnectionChange?: (status: NetConnectionStatus) => void;
  onPublicRooms?: (rooms: PublicRoomListing[]) => void;
  onRoomJoined?: (playerId: string, room: RoomState) => void;
  onRoomState?: (room: RoomState) => void;
  onRoomLeft?: () => void;
  onRoomError?: (message: string) => void;
  onRaceStarted?: (payload: {
    mode: GameMode;
    trackId: TrackId;
    totalLaps: number;
    myCarId: number;
    carDefs: NetCarDef[];
    snapshot: NetRaceSnapshot;
  }) => void;
  onRaceSnapshot?: (payload: {
    snapshot: NetRaceSnapshot;
    myInventory: PowerType[];
    myMathSolved: number;
    myMathAttempts: number;
  }) => void;
  onMathPrompt?: (payload: {
    card: Omit<MathCard, 'answer'>;
    timeRemaining: number;
    maxTime: number;
  }) => void;
  onMathResult?: (payload: {
    ok: boolean;
    message: string;
    grantedPowers?: PowerType[];
    inventory: PowerType[];
    mathSolved: number;
    mathAttempts: number;
  }) => void;
  onInventorySync?: (inventory: PowerType[]) => void;
  onReturnedToLobby?: (room: RoomState) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private status: NetConnectionStatus = 'disconnected';
  private handlers: NetClientHandlers = {};
  private pendingMessages: ClientWsMessage[] = [];
  private reconnectTimer: number | null = null;
  private manualClose = false;

  // In-memory session state for automatic reconnects
  private activeRoomCode: string | null = null;
  private sessionToken: string | null = null;
  private playerId: string | null = null;
  private lastProfile: { name: string; colorHex: number } = {
    name: 'Piloto',
    colorHex: 0xf97316,
  };

  public setHandlers(handlers: NetClientHandlers): void {
    this.handlers = handlers;
  }

  public getPlayerId(): string | null {
    return this.playerId;
  }

  public getStatus(): NetConnectionStatus {
    return this.status;
  }

  private setStatus(next: NetConnectionStatus): void {
    if (this.status === next) return;
    this.status = next;
    this.handlers.onConnectionChange?.(next);
  }

  private getWsUrl(): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  public connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.manualClose = false;
    this.setStatus('connecting');

    const socket = new WebSocket(this.getWsUrl());
    this.ws = socket;

    socket.onopen = () => {
      this.setStatus('connected');

      // Rejoin room if socket dropped mid-session
      if (this.activeRoomCode && this.sessionToken) {
        this.sendImmediate({
          type: 'join_room',
          code: this.activeRoomCode,
          name: this.lastProfile.name,
          colorHex: this.lastProfile.colorHex,
          sessionToken: this.sessionToken,
        });
      }

      while (this.pendingMessages.length > 0) {
        const msg = this.pendingMessages.shift();
        if (msg) this.sendImmediate(msg);
      }
    };

    socket.onmessage = (ev) => {
      if (typeof ev.data !== 'string') return;
      let msg: ServerWsMessage;
      try {
        msg = JSON.parse(ev.data) as ServerWsMessage;
      } catch {
        return;
      }
      this.dispatch(msg);
    };

    socket.onclose = () => {
      if (this.ws === socket) {
        this.ws = null;
      }
      this.setStatus('disconnected');

      if (!this.manualClose && this.activeRoomCode && this.sessionToken) {
        if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = window.setTimeout(() => {
          this.reconnectTimer = null;
          this.connect();
        }, 1400);
      }
    };

    socket.onerror = () => {
      // onclose handles reconnect
    };
  }

  public disconnect(): void {
    this.manualClose = true;
    this.activeRoomCode = null;
    this.sessionToken = null;
    this.playerId = null;
    this.pendingMessages = [];
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.setStatus('disconnected');
  }

  private dispatch(msg: ServerWsMessage): void {
    switch (msg.type) {
      case 'public_rooms':
        this.handlers.onPublicRooms?.(msg.rooms);
        break;
      case 'room_joined':
        this.playerId = msg.playerId;
        this.sessionToken = msg.sessionToken;
        this.activeRoomCode = msg.room.code;
        this.handlers.onRoomJoined?.(msg.playerId, msg.room);
        break;
      case 'room_state':
        this.activeRoomCode = msg.room.code;
        this.handlers.onRoomState?.(msg.room);
        break;
      case 'room_left':
        this.activeRoomCode = null;
        this.sessionToken = null;
        this.playerId = null;
        this.handlers.onRoomLeft?.();
        break;
      case 'room_error':
        this.handlers.onRoomError?.(msg.message);
        break;
      case 'race_started':
        this.handlers.onRaceStarted?.({
          mode: msg.mode,
          trackId: msg.trackId,
          totalLaps: msg.totalLaps,
          myCarId: msg.myCarId,
          carDefs: msg.carDefs,
          snapshot: msg.snapshot,
        });
        break;
      case 'race_snapshot':
        this.handlers.onRaceSnapshot?.({
          snapshot: msg.snapshot,
          myInventory: msg.myInventory,
          myMathSolved: msg.myMathSolved,
          myMathAttempts: msg.myMathAttempts,
        });
        break;
      case 'math_prompt':
        this.handlers.onMathPrompt?.({
          card: msg.card,
          timeRemaining: msg.timeRemaining,
          maxTime: msg.maxTime,
        });
        break;
      case 'math_result':
        this.handlers.onMathResult?.({
          ok: msg.ok,
          message: msg.message,
          grantedPowers: msg.grantedPowers,
          inventory: msg.inventory,
          mathSolved: msg.mathSolved,
          mathAttempts: msg.mathAttempts,
        });
        break;
      case 'inventory_sync':
        this.handlers.onInventorySync?.(msg.inventory);
        break;
      case 'returned_to_lobby':
        this.handlers.onReturnedToLobby?.(msg.room);
        break;
    }
  }

  private sendImmediate(msg: ClientWsMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public send(msg: ClientWsMessage): void {
    if (!this.ws || this.ws.readyState === WebSocket.CLOSED || this.ws.readyState === WebSocket.CLOSING) {
      this.pendingMessages.push(msg);
      this.connect();
      return;
    }
    if (this.ws.readyState === WebSocket.CONNECTING) {
      this.pendingMessages.push(msg);
      return;
    }
    this.sendImmediate(msg);
  }

  public listRooms(): void {
    this.send({ type: 'list_rooms' });
  }

  public createRoom(
    name: string,
    colorHex: number,
    mode: GameMode,
    fillWithBots: boolean,
    isPublic = true,
    trackId: TrackId = 'coastal'
  ): void {
    this.activeRoomCode = null;
    this.sessionToken = null;
    this.lastProfile = { name, colorHex };
    this.send({ type: 'create_room', name, colorHex, mode, trackId, fillWithBots, isPublic });
  }

  public joinRoom(code: string, name: string, colorHex: number): void {
    this.activeRoomCode = null;
    this.sessionToken = null;
    this.lastProfile = { name, colorHex };
    this.send({ type: 'join_room', code: code.trim().toUpperCase(), name, colorHex });
  }

  public leaveRoom(): void {
    this.activeRoomCode = null;
    this.sessionToken = null;
    this.playerId = null;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.sendImmediate({ type: 'leave_room' });
    }
    this.handlers.onRoomLeft?.();
  }

  public updateProfile(name: string, colorHex: number): void {
    this.lastProfile = { name, colorHex };
    this.send({ type: 'update_profile', name, colorHex });
  }

  public setReady(ready: boolean): void {
    this.send({ type: 'set_ready', ready });
  }

  public updateSettings(
    mode: GameMode,
    fillWithBots: boolean,
    isPublic?: boolean,
    trackId?: TrackId
  ): void {
    this.send({ type: 'update_settings', mode, fillWithBots, isPublic, trackId });
  }

  public startRace(): void {
    this.send({ type: 'start_race' });
  }

  public returnToLobby(): void {
    this.send({ type: 'return_to_lobby' });
  }

  public sendInput(throttle: number, steer: number, handbrake: boolean): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.sendImmediate({ type: 'driver_input', throttle, steer, handbrake });
    }
  }

  public sendMathAnswer(choiceIndex: number): void {
    this.send({ type: 'math_answer', choiceIndex });
  }

  public sendActivateSlot(slotIndex: number): void {
    this.send({ type: 'activate_slot', slotIndex });
  }

  public sendCastTargeted(slotIndex: number, worldX: number, worldZ: number): void {
    this.send({ type: 'cast_targeted', slotIndex, worldX, worldZ });
  }
}

export const multiplayerClient = new MultiplayerClient();
