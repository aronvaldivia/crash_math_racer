export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type GameMode = 'race' | 'derby';

export type TrackId = 'coastal' | 'machu_picchu' | 'volcano' | 'tron_grid';

export type PowerType =
  | 'nitro'
  | 'shield'
  | 'repair'
  | 'torpedo'
  | 'fire'
  | 'blink'
  | 'meteor'
  | 'thunder';

export interface MathCard {
  powerType: PowerType;
  title: string;
  subtitle: string;
  accentColor: string;
  question: string;
  answer: number;
  choices: number[];
  opSymbol: '+' | '-' | '×' | '÷';
}

export interface MathChallengeState {
  active: boolean;
  card: MathCard | null;
  timeRemaining: number;
  maxTime: number;
  feedback: { ok: boolean; message: string; grantedPowers?: PowerType[] } | null;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  speedKmh: number;
  kills: number;
  score: number;
  lap: number;
  totalLaps: number;
  position: number;
  totalCars: number;
  activePower: PowerType | null;
  powerTimer: number;
  powerMaxTimer: number;
  slowTimer: number;
  isAirborne: boolean;
  inventory: PowerType[];
  targetingSlot: number | null;
  targetingPower: PowerType | null;
  isDrifting: boolean;
  isRespawning: boolean;
  respawnTimer: number;
  bannerText: string | null;
  bannerColor: string;
  damageFlash: number;
  raceElapsed: number;
  mathSolved: number;
  mathAttempts: number;
  winnerName: string | null;
  countdownStep: number; // 3, 2, 1, 0 (GO!), or -1 (hidden)
}
