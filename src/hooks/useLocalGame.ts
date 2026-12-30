import { useCallback, useMemo, useState } from 'react';
import { applyAction, altitudeLabel, createGame, firstPlayerForRound, GameRuleError } from '../shared/engine';
import { otherSeat, seatName } from '../shared/spaces';
import type { GameAction, GameState, Seat } from '../shared/types';

export interface HandoffInfo {
  seat: Seat;
  kind: 'briefing' | 'pass';
  round: number;
  title: string;
  detail: string;
  buttonLabel: string;
}

export interface LocalGame {
  state: GameState;
  /** Seat currently allowed to see the cockpit; null behind a handoff curtain or after game over. */
  activeSeat: Seat | null;
  handoff: HandoffInfo | null;
  /** Reveal the cockpit to the player named on the handoff card. */
  acknowledgeHandoff: () => void;
  /** Apply an action on behalf of the active seat. */
  send: (action: GameAction) => { ok: boolean; error?: string };
  /** Start a fresh local flight. */
  restart: () => void;
  /** Leave the flight (handled by parent unmount). */
  leave: () => void;
}

function roundBriefing(state: GameState): HandoffInfo {
  const first = firstPlayerForRound(state.round);
  const final = state.round === 7;
  return {
    seat: first,
    kind: 'briefing',
    round: state.round,
    title: final ? 'Final round briefing' : `Round ${state.round} briefing`,
    detail: final
      ? `0 ft · The airport is ahead. Check the landing checklist together, then pass the controls to ${seatName(first)} to roll.`
      : `${altitudeLabel(state.altitudeIndex)} · ${seatName(first)} starts this round. Agree on a plan before rolling — no dice talk after the roll.`,
    buttonLabel: `Pass to ${seatName(first)}`,
  };
}

function passTo(seat: Seat, round: number, detail: string, kind: HandoffInfo['kind'] = 'pass'): HandoffInfo {
  return {
    seat,
    kind,
    round,
    title: `Pass to ${seatName(seat)}`,
    detail,
    buttonLabel: `I'm ${seatName(seat)}`,
  };
}

function initial(): { state: GameState; activeSeat: Seat | null; handoff: HandoffInfo | null } {
  const state = createGame();
  return { state, activeSeat: null, handoff: roundBriefing(state) };
}

/**
 * Pass-and-play state machine for a shared device. Dice stay private by
 * requiring a handoff screen between every roll and placement turn.
 */
export function useLocalGame(): LocalGame {
  const [state, setState] = useState<GameState>(() => initial().state);
  const [activeSeat, setActiveSeat] = useState<Seat | null>(() => initial().activeSeat);
  const [handoff, setHandoff] = useState<HandoffInfo | null>(() => initial().handoff);

  const restart = useCallback(() => {
    const next = initial();
    setState(next.state);
    setActiveSeat(next.activeSeat);
    setHandoff(next.handoff);
  }, []);

  const leave = useCallback(() => {
    // Parent changes screen; nothing secret needs cleaning beyond resetting next time.
  }, []);

  const acknowledgeHandoff = useCallback(() => {
    if (!handoff) return;
    setActiveSeat(handoff.seat);
    setHandoff(null);
  }, [handoff]);

  const send = useCallback(
    (action: GameAction): { ok: boolean; error?: string } => {
      if (!activeSeat) return { ok: false, error: 'Pass the controls to the right pilot first.' };
      if (action.seat !== activeSeat) return { ok: false, error: 'Only the active pilot can act.' };
      let next: GameState;
      try {
        next = applyAction(state, action);
      } catch (error) {
        return { ok: false, error: error instanceof GameRuleError ? error.message : 'That action is not possible.' };
      }

      setState(next);

      if (next.status !== 'playing' || next.phase === 'gameOver') {
        setActiveSeat(null);
        setHandoff(null);
        return { ok: true };
      }

      if (action.type === 'ROLL') {
        if (next.phase === 'placing' && next.turn) {
          if (next.turn !== activeSeat) {
            setActiveSeat(null);
            setHandoff(
              passTo(next.turn, next.round, 'Both pilots have rolled. Place one die per turn — no table talk about the dice.'),
            );
          }
        } else {
          const nextSeat = otherSeat(activeSeat);
          setActiveSeat(null);
          setHandoff(passTo(nextSeat, next.round, 'Roll your four dice behind the screen. Keep them hidden from the other pilot.'));
        }
        return { ok: true };
      }

      if (action.type === 'PLACE_DIE') {
        if (next.phase === 'rolling') {
          // The eighth die finished the round and a new round has begun.
          setActiveSeat(null);
          setHandoff(roundBriefing(next));
        } else if (next.phase === 'placing' && next.turn && next.turn !== activeSeat) {
          setActiveSeat(null);
          setHandoff(
            passTo(
              next.turn,
              next.round,
              next.round === 7
                ? 'Final approach · 0 ft · Place one die, then pass the controls back.'
                : `${altitudeLabel(next.altitudeIndex)} · Place one die, then pass the controls back.`,
            ),
          );
        }
      }

      return { ok: true };
    },
    [activeSeat, state],
  );

  return useMemo(
    () => ({ state, activeSeat, handoff, acknowledgeHandoff, send, restart, leave }),
    [state, activeSeat, handoff, acknowledgeHandoff, send, restart, leave],
  );
}
