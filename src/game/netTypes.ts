import type { GameMode, MathCard, PowerType, TrackId } from './types.ts';

export interface CarColorOption {
  id: string;
  label: string;
  colorHex: number;
  colorCss: string;
}

export const CAR_COLOR_PALETTE: CarColorOption[] = [
  { id: 'papaya', label: 'Papaya', colorHex: 0xf97316, colorCss: '#fb923c' },
  { id: 'emerald', label: 'Esmeralda', colorHex: 0x15803d, colorCss: '#22c55e' },
  { id: 'cobalt', label: 'Cobalto', colorHex: 0x1d4ed8, colorCss: '#3b82f6' },
  { id: 'crimson', label: 'Carmesí', colorHex: 0xb91c1c, colorCss: '#ef4444' },
  { id: 'violet', label: 'Violeta', colorHex: 0x9333ea, colorCss: '#c084fc' },
  { id: 'cyan', label: 'Cian', colorHex: 0x0284c7, colorCss: '#38bdf8' },
  { id: 'gold', label: 'Oro', colorHex: 0xca8a04, colorCss: '#facc15' },
  { id: 'silver', label: 'Titanio', colorHex: 0x64748b, colorCss: '#cbd5e1' },
];

export interface LobbyMember {
  id: string;
  name: string;
  colorHex: number;
  colorCss: string;
  ready: boolean;
  isHost: boolean;
  connected: boolean;
}

export interface RoomState {
  code: string;
  hostId: string;
  mode: GameMode;
  trackId: TrackId;
  fillWithBots: boolean;
  isPublic: boolean;
  status: 'lobby' | 'racing' | 'gameover';
  maxPlayers: number;
  members: LobbyMember[];
}

export interface PublicRoomListing {
  code: string;
  hostName: string;
  hostColorCss: string;
  mode: GameMode;
  trackId: TrackId;
  fillWithBots: boolean;
  status: 'lobby' | 'racing' | 'gameover';
  playerCount: number;
  maxPlayers: number;
  memberColors: string[];
}

export interface NetCarDef {
  id: number;
  memberId: string | null;
  name: string;
  isBot: boolean;
  colorHex: number;
  colorCss: string;
}

export interface NetCarSnapshot {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  speed: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  invulnTimer: number;
  hitFlash: number;
  steerInput: number;
  isDrifting: boolean;
  driftCharge: number;
  activePower: PowerType | null;
  powerTimer: number;
  powerMaxTimer: number;
  slowTimer: number;
  lap: number;
  totalProgress: number;
  kills: number;
  score: number;
}

export interface NetTorpedoSnapshot {
  id: number;
  ownerId: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
}

export interface NetHazardSnapshot {
  id: number;
  kind: 'meteor' | 'thunder';
  ownerId: number;
  x: number;
  z: number;
  radius: number;
  timer: number;
  duration: number;
  detonated: boolean;
  aftermathTimer: number;
  aftermathDuration: number;
}

export interface NetGolemSnapshot {
  phase: 'idle' | 'roar' | 'windup' | 'slam' | 'recover';
  phaseProgress: number;
  strikeX: number;
  strikeY: number;
  strikeZ: number;
  aimYaw: number;
}

export type NetEventItem =
  | { kind: 'crash'; x: number; z: number; intensity: number; carA: number; carB: number }
  | { kind: 'explosion'; x: number; z: number; colorHex: number; targetId: number }
  | { kind: 'crate_pickup'; crateId: number; x: number; z: number; carId: number }
  | { kind: 'power_activate'; carId: number; power: PowerType; x: number; y: number; z: number }
  | { kind: 'hazard_spawn'; hazardKind: 'meteor' | 'thunder'; ownerId: number; x: number; z: number }
  | { kind: 'hazard_impact'; hazardKind: 'meteor' | 'thunder'; ownerId: number; x: number; z: number; hitCarIds: number[]; hitNames: string[] }
  | { kind: 'torpedo_hit'; targetId: number; ownerId: number; x: number; z: number }
  | { kind: 'kill'; killerId: number; victimId: number; victimName: string }
  | { kind: 'lap'; carId: number; lap: number; totalLaps: number }
  | { kind: 'banner'; targetCarId: number | null; text: string; color: string; duration: number }
  | { kind: 'boost_pad'; carId: number; x: number; y: number; z: number }
  | { kind: 'ramp_launch'; carId: number; x: number; y: number; z: number }
  | { kind: 'gate_smash'; carId: number; x: number; y: number; z: number }
  | { kind: 'rock_hit'; carId: number; x: number; y: number; z: number; dmg: number }
  | { kind: 'geyser_hit'; carId: number; x: number; y: number; z: number; dmg: number }
  | { kind: 'golem_roar'; x: number; y: number; z: number }
  | { kind: 'golem_slam'; x: number; y: number; z: number }
  | { kind: 'golem_crush'; carId: number; x: number; y: number; z: number; shielded: boolean };

export interface NetRaceSnapshot {
  tick: number;
  raceElapsed: number;
  countdownStep: number; // 3, 2, 1, 0 (GO), -1
  totalLaps: number;
  mode: GameMode;
  trackId: TrackId;
  gateBrokenTimer: number;
  golem?: NetGolemSnapshot | null;
  cars: NetCarSnapshot[];
  activeCratesMask: number[]; // list of active crate IDs
  torpedoes: NetTorpedoSnapshot[];
  hazards: NetHazardSnapshot[];
  events: NetEventItem[];
  winnerName: string | null;
  winnerCarId: number | null;
}

// Client -> Server messages
export type ClientWsMessage =
  | { type: 'create_room'; name: string; colorHex: number; mode: GameMode; trackId?: TrackId; fillWithBots: boolean; isPublic?: boolean }
  | { type: 'join_room'; code: string; name: string; colorHex: number; sessionToken?: string }
  | { type: 'leave_room' }
  | { type: 'list_rooms' }
  | { type: 'update_profile'; name: string; colorHex: number }
  | { type: 'set_ready'; ready: boolean }
  | { type: 'update_settings'; mode: GameMode; fillWithBots: boolean; isPublic?: boolean; trackId?: TrackId }
  | { type: 'start_race' }
  | { type: 'return_to_lobby' }
  | { type: 'driver_input'; throttle: number; steer: number; handbrake: boolean }
  | { type: 'math_answer'; choiceIndex: number }
  | { type: 'activate_slot'; slotIndex: number }
  | { type: 'cast_targeted'; slotIndex: number; worldX: number; worldZ: number };

// Server -> Client messages
export type ServerWsMessage =
  | { type: 'public_rooms'; rooms: PublicRoomListing[] }
  | { type: 'room_joined'; playerId: string; sessionToken: string; room: RoomState }
  | { type: 'room_state'; room: RoomState }
  | { type: 'room_left' }
  | { type: 'room_error'; message: string }
  | {
      type: 'race_started';
      mode: GameMode;
      trackId: TrackId;
      totalLaps: number;
      myCarId: number;
      carDefs: NetCarDef[];
      snapshot: NetRaceSnapshot;
    }
  | {
      type: 'race_snapshot';
      snapshot: NetRaceSnapshot;
      myInventory: PowerType[];
      myMathSolved: number;
      myMathAttempts: number;
    }
  | {
      type: 'math_prompt';
      card: Omit<MathCard, 'answer'>;
      timeRemaining: number;
      maxTime: number;
    }
  | {
      type: 'math_result';
      ok: boolean;
      message: string;
      grantedPowers?: PowerType[];
      inventory: PowerType[];
      mathSolved: number;
      mathAttempts: number;
    }
  | {
      type: 'inventory_sync';
      inventory: PowerType[];
    }
  | {
      type: 'returned_to_lobby';
      room: RoomState;
    };
