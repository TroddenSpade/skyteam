import { BookOpen, LogOut, ScrollText, Volume2, VolumeX } from 'lucide-react';
import { Logo } from './Brand';
import { altitudeLabel, altitudeFeet, firstPlayerForRound } from '../shared/engine';
import { seatName } from '../shared/spaces';
import type { GameState, Seat } from '../shared/types';

interface TopBarProps {
  state: GameState;
  viewer: Seat | null;
  mode: 'online' | 'hotseat';
  roomCode?: string | null;
  soundOn: boolean;
  onOpenLog: () => void;
  onOpenRules: () => void;
  onToggleSound: () => void;
  onLeave: () => void;
}

const ALTITUDE_STEPS = [0, 1, 2, 3, 4, 5, 6];

export function TopBar({
  state,
  viewer,
  mode,
  roomCode,
  soundOn,
  onOpenLog,
  onOpenRules,
  onToggleSound,
  onLeave,
}: TopBarProps) {
  const gameOver = state.status !== 'playing';
  const won = state.status === 'won';

  let phaseText: string;
  let phaseTone: 'idle' | 'pilot' | 'copilot' | 'good' | 'bad' = 'idle';
  if (gameOver) {
    phaseText = won ? 'Landed safely at YUL' : state.lossTitle ?? 'Flight ended';
    phaseTone = won ? 'good' : 'bad';
  } else if (state.phase === 'rolling') {
    phaseText = `Roll dice · ${seatName(firstPlayerForRound(state.round))} starts the round`;
  } else if (state.turn) {
    phaseText =
      viewer === state.turn
        ? `Your turn · place one die (${8 - state.placementCount} left)`
        : `${seatName(state.turn)}'s turn · ${8 - state.placementCount} dice left`;
    phaseTone = state.turn === 'pilot' ? 'pilot' : 'copilot';
  } else {
    phaseText = 'Place your dice';
  }

  return (
    <header className="topbar">
      <div className="topbar-brand">
        <Logo compact size={34} />
        {mode === 'online' ? (
          <span className="mode-chip mode-chip--online">
            <i className="live-dot" /> Online flight
            {roomCode ? <strong>{roomCode}</strong> : null}
          </span>
        ) : (
          <span className="mode-chip mode-chip--hotseat">Pass &amp; play</span>
        )}
      </div>

      <div className="topbar-flight" aria-label="Flight status">
        <div className="flight-chip flight-chip--round">
          <small>ROUND</small>
          <strong>
            {state.round}
            <span>/7</span>
          </strong>
        </div>
        <div className="flight-chip flight-chip--alt">
          <small>ALTITUDE</small>
          <strong>{altitudeLabel(state.altitudeIndex)}</strong>
          <div className="alt-ladder" aria-hidden="true">
            {ALTITUDE_STEPS.map((step) => (
              <i
                key={step}
                className={step === state.altitudeIndex ? 'is-current' : step < state.altitudeIndex ? 'is-past' : ''}
              />
            ))}
          </div>
          <span className="sr-only">{altitudeFeet(state.altitudeIndex)} feet</span>
        </div>
        <div className="flight-chip flight-chip--pos">
          <small>APPROACH</small>
          <strong>
            {state.position === 6 ? 'At YUL' : `${state.position}/6`}
          </strong>
          <div className="pos-dots" aria-hidden="true">
            {ALTITUDE_STEPS.map((step) => (
              <i key={step} className={step <= state.position ? 'is-on' : ''} />
            ))}
          </div>
        </div>
        <div className={`flight-phase flight-phase--${phaseTone}`}>
          <i aria-hidden="true" />
          <span>{phaseText}</span>
        </div>
      </div>

      <nav className="topbar-actions" aria-label="Game menu">
        <button type="button" className="top-btn" onClick={onOpenLog} title="Flight log">
          <ScrollText size={16} />
          <span>Log</span>
        </button>
        <button type="button" className="top-btn" onClick={onOpenRules} title="How to play">
          <BookOpen size={16} />
          <span>Rules</span>
        </button>
        <button
          type="button"
          className="top-btn top-btn--icon"
          onClick={onToggleSound}
          title={soundOn ? 'Mute sound' : 'Enable sound'}
          aria-label={soundOn ? 'Mute sound' : 'Enable sound'}
          aria-pressed={soundOn}
        >
          {soundOn ? <Volume2 size={17} /> : <VolumeX size={17} />}
        </button>
        <button type="button" className="top-btn top-btn--leave" onClick={onLeave} title="Leave flight">
          <LogOut size={16} />
          <span>Leave</span>
        </button>
      </nav>
    </header>
  );
}
