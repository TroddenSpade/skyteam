/** Shared domain types for the Sky Team rules engine (browser + Cloudflare Worker). */

export type Seat = 'pilot' | 'copilot';
export type DieValue = 1 | 2 | 3 | 4 | 5 | 6;

export const SEATS: readonly Seat[] = ['pilot', 'copilot'] as const;

export const TARGET_IDS = [
  'axis-pilot',
  'axis-copilot',
  'engine-pilot',
  'engine-copilot',
  'radio-pilot',
  'radio-copilot-1',
  'radio-copilot-2',
  'gear-0',
  'gear-1',
  'gear-2',
  'flap-0',
  'flap-1',
  'flap-2',
  'flap-3',
  'brake-0',
  'brake-1',
  'brake-2',
  'concentration-0',
  'concentration-1',
  'concentration-2',
] as const;

export type TargetId = (typeof TARGET_IDS)[number];

export type SpaceKind =
  | 'axis'
  | 'engine'
  | 'radio'
  | 'gear'
  | 'flap'
  | 'brake'
  | 'concentration';

export type SpaceOwner = Seat | 'shared';

export type Phase = 'rolling' | 'placing' | 'gameOver';

export type GameStatus = 'playing' | 'won' | 'lost';

export type LossCode =
  | 'SPIN'
  | 'COLLISION'
  | 'OVERSHOOT'
  | 'MANDATORY'
  | 'TOO_FAST'
  | 'MISSED_AIRPORT'
  | 'LANDING_CHECKLIST';

export type LogTone = 'info' | 'pilot' | 'copilot' | 'good' | 'bad';

export interface PlacedDie {
  value: DieValue;
  seat: Seat;
}

export interface Hand {
  rolled: boolean;
  /** Four slots. `null` means the die has already been placed this round. */
  dice: Array<DieValue | null>;
}

export interface LogEntry {
  id: number;
  round: number;
  tone: LogTone;
  text: string;
}

export interface WinChecklist {
  planes: boolean;
  gearFlaps: boolean;
  axis: boolean;
  brakes: boolean;
}

export interface GameState {
  /** 1..7 */
  round: number;
  /** 0 = 6,000 ft, 1 = 5,000 ft, ... 5 = 1,000 ft, 6 = 0 ft / landing */
  altitudeIndex: number;
  /** 0 = start position, 6 = airport */
  position: number;
  /** Remaining aircraft tokens on each approach position (index 6 = airport). */
  planes: number[];
  /** Airplane axis: positive = toward Pilot (left), negative = toward Co-pilot (right). ±3 = spin. */
  axis: number;
  /** Doubled marker positions so half-steps stay integers: 9 = between 4 and 5. */
  blueMarker2: number;
  orangeMarker2: number;
  /** Number of deployed brakes (0..3). */
  brakeCount: number;
  /** Coffee tokens currently on the board (0..3). */
  coffee: number;
  /** Unspent reroll tokens in the shared supply. */
  rerolls: number;
  /** Reroll rights earned from spent tokens this round, per player. */
  rerollRights: Record<Seat, number>;
  phase: Phase;
  status: GameStatus;
  lossCode: LossCode | null;
  lossTitle: string | null;
  lossDetail: string | null;
  winChecklist: WinChecklist | null;
  /** Number of dice placed this round (0..8). */
  placementCount: number;
  turn: Seat | null;
  hands: Record<Seat, Hand>;
  axisDice: Record<Seat, PlacedDie | null>;
  engineDice: Record<Seat, PlacedDie | null>;
  radioPilot: PlacedDie | null;
  radioCopilot: [PlacedDie | null, PlacedDie | null];
  gear: Array<PlacedDie | null>;
  flaps: Array<PlacedDie | null>;
  brakes: Array<PlacedDie | null>;
  concentration: Array<PlacedDie | null>;
  log: LogEntry[];
  nextLogId: number;
}

export type GameAction =
  | { type: 'ROLL'; seat: Seat }
  | {
      type: 'PLACE_DIE';
      seat: Seat;
      dieIndex: number;
      target: TargetId;
      /** Signed coffee modifier applied to the die before placing (-n..+n). */
      modifier?: number;
    }
  | {
      type: 'REROLL';
      seat: Seat;
      /** Hand slots (0..3) to reroll. */
      slots: number[];
      /** Spend a shared reroll token (grants one reroll to both players). */
      spend?: boolean;
    };

/** Deterministic source of floats in [0, 1). */
export type Rng = () => number;
