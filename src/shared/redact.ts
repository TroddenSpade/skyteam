import { HIDDEN_DIE } from './protocol';
import { otherSeat } from './spaces';
import type { DieValue, GameState, Seat } from './types';

/**
 * Return a copy of the game state that is safe to send to `viewer`.
 * The other pilot's unplaced dice are replaced by HIDDEN_DIE (0); placed dice
 * and all public board information remain visible.
 */
export function redactGameForSeat(state: GameState, viewer: Seat): GameState {
  const copy = structuredClone(state);
  const other = otherSeat(viewer);
  copy.hands[other].dice = copy.hands[other].dice.map((die) =>
    die === null ? null : (HIDDEN_DIE as unknown as DieValue),
  );
  return copy;
}

export function isHiddenDie(die: DieValue | null): boolean {
  return die === null || (die as number) === HIDDEN_DIE;
}
