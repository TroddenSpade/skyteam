import { Compass, Dices, Headset, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { Dice } from './Dice';
import { HIDDEN_DIE } from '../shared/protocol';
import { seatName, otherSeat } from '../shared/spaces';
import type { GameState, Seat } from '../shared/types';

export interface DockConnection {
  present: boolean;
  claimed: boolean;
}

interface PilotDockProps {
  state: GameState;
  seat: Seat;
  /** Seat looking at the screen. `null` hides every hand (game over in hotseat mode). */
  viewer: Seat | null;
  interactive: boolean;
  selectedDie: number | null;
  onSelectDie: (index: number) => void;
  onRoll: () => void;
  onOpenReroll: () => void;
  connection?: DockConnection | null;
  /** True when the app is in shared-device hotseat mode. */
  hotseat?: boolean;
}

function roleSummary(seat: Seat): string {
  return seat === 'pilot'
    ? 'Landing gear · Brakes · Axis · Engine · Radio'
    : 'Flaps · Radios ×2 · Axis · Engine · Focus';
}

/**
 * One pilot's side console. The Pilot dock sits at the far left, the Co-pilot
 * dock at the far right; all dice stay on the outer edges of the screen.
 */
export function PilotDock({
  state,
  seat,
  viewer,
  interactive,
  selectedDie,
  onSelectDie,
  onRoll,
  onOpenReroll,
  connection,
  hotseat = false,
}: PilotDockProps) {
  const hand = state.hands[seat];
  const isSelf = viewer === seat;
  const isOpponent = viewer !== null && viewer !== seat;
  const roleLabel = seatName(seat);
  const other = otherSeat(seat);
  const RoleIcon = seat === 'pilot' ? Compass : Headset;

  const remaining = hand.dice.filter((die) => die !== null).length;
  const gameOver = state.status !== 'playing';
  const myTurn = state.phase === 'placing' && state.turn === seat;
  const canSelectBase =
    isSelf &&
    interactive &&
    state.status === 'playing' &&
    state.phase === 'placing' &&
    state.turn === seat;

  const canRoll =
    isSelf && interactive && state.status === 'playing' && state.phase === 'rolling' && !hand.rolled;
  const canReroll =
    isSelf &&
    interactive &&
    state.status === 'playing' &&
    state.phase === 'placing' &&
    hand.rolled &&
    remaining > 0 &&
    (state.rerollRights[seat] > 0 || state.rerolls > 0);

  let badgeLabel = 'STANDING BY';
  let badgeTone = 'idle';
  if (gameOver) {
    badgeLabel = 'FLIGHT OVER';
  } else if (state.phase === 'rolling') {
    if (hand.rolled) {
      badgeLabel = 'ROLLED';
      badgeTone = 'ready';
    } else if (isSelf && interactive) {
      badgeLabel = 'ROLL NOW';
      badgeTone = 'active';
    } else {
      badgeLabel = 'ROLLING…';
    }
  } else if (myTurn) {
    badgeLabel = isSelf ? 'YOUR TURN' : 'ON CONTROLS';
    badgeTone = 'active';
  } else if (state.phase === 'placing') {
    badgeLabel = 'WAITING';
  }

  let hint: string;
  if (gameOver) {
    hint = hotseat ? 'Flight complete — check the result.' : 'Flight complete. Review the result together.';
  } else if (isOpponent) {
    hint = hotseat
      ? 'Controls are with the other pilot. Dice stay hidden on their turn.'
      : `Waiting for ${roleLabel.toLowerCase() === 'pilot' ? 'the Pilot' : 'the Co-pilot'} to roll or place. No dice talk!`;
  } else if (state.phase === 'rolling') {
    hint = hand.rolled
      ? 'Dice locked in. Wait for the other pilot, then placement begins.'
      : interactive
        ? 'Roll your four dice. Keep them on your side of the screen.'
        : 'Reconnecting — your dice are safe.';
  } else if (myTurn) {
    hint =
      selectedDie === null
        ? 'Pick one of your dice, then tap a glowing station on the board.'
        : 'Tap a glowing station to confirm. Coffee can adjust the die.';
  } else {
    hint = `${seatName(other)} has the controls. Plan together — but never say your numbers.`;
  }

  const badgeClass = `dock-badge dock-badge--${badgeTone}`;

  return (
    <aside className={`dock dock--${seat} ${isSelf ? 'is-self' : ''}`} aria-label={`${roleLabel} console`}>
      <header className="dock-head">
        <div className="dock-avatar">
          <RoleIcon size={22} strokeWidth={2.2} />
        </div>
        <div className="dock-id">
          <span className="dock-role">{roleLabel.toUpperCase()}</span>
          <span className="dock-who">
            {isSelf ? 'You' : hotseat ? 'Other pilot' : roleLabel}
            {seat === 'pilot' ? ' · left seat' : ' · right seat'}
          </span>
        </div>
        <span className={badgeClass}>{badgeLabel}</span>
      </header>

      <div className="dock-systems">{roleSummary(seat)}</div>

      <div className={`dice-tray ${myTurn && isSelf ? 'dice-tray--active' : ''}`}>
        <div className="dice-grid">
          {hand.dice.map((die, index) => {
            const placed = die === null && hand.rolled;
            const unrolled = !hand.rolled;
            const faceValue = isSelf ? die : die === null ? null : HIDDEN_DIE;
            const selectable = canSelectBase && die !== null;
            const selected = selectable && selectedDie === index;
            return (
              <button
                key={index}
                type="button"
                className={[
                  'dice-slot',
                  selectable ? 'is-selectable' : '',
                  selected ? 'is-selected' : '',
                  placed ? 'is-placed' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => selectable && onSelectDie(index)}
                disabled={!selectable}
                aria-pressed={selected}
                aria-label={
                  unrolled
                    ? `${roleLabel} die ${index + 1}: not rolled yet`
                    : placed
                      ? `${roleLabel} die ${index + 1}: placed`
                      : isSelf
                        ? `${roleLabel} die ${index + 1}: shows ${die}${selectable ? ', select' : ''}`
                        : `${roleLabel} die ${index + 1}: hidden`
                }
              >
                <Dice
                  value={faceValue}
                  tone={seat}
                  size="lg"
                  hidden={!isSelf && !unrolled && !placed}
                  empty={unrolled || placed}
                />
                {selected ? <span className="dice-slot-flag">SELECTED</span> : null}
              </button>
            );
          })}
        </div>
        {myTurn && isSelf && state.phase === 'placing' ? (
          <span className="dice-tray-pulse" aria-hidden="true" />
        ) : null}
      </div>

      <div className="dock-actions">
        {state.phase === 'rolling' && !hand.rolled && isSelf ? (
          <button
            type="button"
            className="btn btn--roll"
            onClick={onRoll}
            disabled={!canRoll}
          >
            <Dices size={18} /> Roll four dice
          </button>
        ) : null}
        {canReroll ? (
          <button type="button" className="btn btn--reroll" onClick={onOpenReroll}>
            <RefreshCw size={16} /> Reroll dice
            <span className="btn-chip">
              {state.rerollRights[seat] > 0 ? `${state.rerollRights[seat]} free` : `spend token`}
            </span>
          </button>
        ) : null}
        {!canRoll && !canReroll && state.phase === 'rolling' && hand.rolled && isSelf ? (
          <div className="dock-waiting-pill">
            <span className="waiting-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            Waiting for the other pilot to roll
          </div>
        ) : null}
      </div>

      <div className="dock-chips">
        <span className={`dock-chip ${hand.rolled ? 'is-on' : ''}`}>
          <i className="chip-dot chip-dot--dice" /> {remaining}/4 dice left
        </span>
        <span className={`dock-chip ${state.rerolls > 0 || state.rerollRights[seat] > 0 ? 'is-on' : ''}`}>
          <i className="chip-dot chip-dot--reroll" /> Rerolls: {state.rerollRights[seat]} · tokens {state.rerolls}
        </span>
      </div>

      <p className="dock-hint">{hint}</p>

      <footer className="dock-foot">
        {hotseat ? (
          <span className="dock-conn dock-conn--hotseat">
            <i /> Shared screen · pass &amp; play
          </span>
        ) : connection ? (
          <span className={`dock-conn ${connection.present ? 'is-online' : 'is-offline'}`}>
            {connection.present ? <Wifi size={13} /> : <WifiOff size={13} />}
            {connection.claimed
              ? connection.present
                ? 'In cockpit'
                : 'Reconnecting…'
              : 'Seat open'}
          </span>
        ) : (
          <span className="dock-conn dock-conn--local">
            <i /> Local flight
          </span>
        )}
        <span className="dock-seat-mark" aria-hidden="true">
          {seat === 'pilot' ? 'PIC' : 'SIC'}
        </span>
      </footer>
    </aside>
  );
}
