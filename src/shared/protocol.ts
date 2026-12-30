import type { GameAction, GameState, Seat } from './types';

/** Value received in place of another player's unplaced die. */
export const HIDDEN_DIE = 0;

export interface RoomSnapshot {
  code: string;
  /** Seat tokens are claimed. A claimed seat may be temporarily offline. */
  seats: Record<Seat, boolean>;
  /** Seats with a live WebSocket right now. */
  presence: Record<Seat, boolean>;
  /** Post-game rematch requests. */
  rematchVotes: Record<Seat, boolean>;
  /** Redacted for the receiving seat; null while waiting in the lobby. */
  game: GameState | null;
}

export type FatalCode =
  | 'ROOM_NOT_FOUND'
  | 'ROOM_FULL'
  | 'BAD_SESSION'
  | 'BAD_ORIGIN'
  | 'SERVER_ERROR';

export type ServerMessage =
  | { type: 'welcome'; seat: Seat; token: string; room: RoomSnapshot }
  | { type: 'room'; room: RoomSnapshot }
  | { type: 'error'; message: string }
  | { type: 'fatal'; code: FatalCode; message: string }
  | { type: 'pong' };

export type ClientMessage =
  | { type: 'action'; action: GameAction }
  | { type: 'rematch' }
  | { type: 'ping' };

export interface RoomInfo {
  exists: boolean;
  full: boolean;
  started: boolean;
}

export interface SessionRecord {
  code: string;
  token: string;
  seat: Seat;
}
