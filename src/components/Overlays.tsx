import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Coffee,
  Dices,
  LogOut,
  Minus,
  Plus,
  RefreshCw,
  Sparkles,
  Trophy,
  TriangleAlert,
  X,
} from 'lucide-react';
import { Dice } from './Dice';
import { BrandMark } from './Brand';
import {
  altitudeLabel,
  brakeStrengthLabel,
  getModifierRange,
  previewPlacement,
  type PlacementPreview,
} from '../shared/engine';
import { RULE_SECTIONS, targetHint } from '../lib/hints';
import { HIDDEN_DIE } from '../shared/protocol';
import { SPACE_DEFS, seatName, targetTitle } from '../shared/spaces';
import type { DieValue, GameState, LogEntry, Seat, TargetId } from '../shared/types';
import type { HandoffInfo } from '../hooks/useLocalGame';

/* ------------------------------------------------------------------ */
/* Base modal                                                          */
/* ------------------------------------------------------------------ */

interface ModalProps {
  children: ReactNode;
  onClose?: () => void;
  className?: string;
  labelledBy?: string;
}

function Modal({ children, onClose, className = '', labelledBy }: ModalProps) {
  useEffect(() => {
    if (!onClose) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div className={`modal ${className}`} role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
        {children}
      </div>
    </div>
  );
}

function ModalClose({ onClick, label = 'Close' }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" className="icon-btn modal-close" onClick={onClick} aria-label={label}>
      <X size={18} />
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Placement confirmation                                              */
/* ------------------------------------------------------------------ */

export type ActionResult = { ok: boolean; error?: string };

interface ConfirmPlacementProps {
  state: GameState;
  seat: Seat;
  dieIndex: number;
  target: TargetId;
  onClose: () => void;
  onConfirm: (modifier: number) => ActionResult;
}

function pickInitialModifier(state: GameState, seat: Seat, dieIndex: number, target: TargetId): number {
  const raw = state.hands[seat].dice[dieIndex];
  if (raw === null || raw === undefined) return 0;
  const range = getModifierRange(state, raw);
  const candidates = [0];
  for (let delta = 1; delta <= state.coffee; delta += 1) {
    candidates.push(delta, -delta);
  }
  for (const modifier of candidates) {
    if (modifier < range.min || modifier > range.max) continue;
    if (previewPlacement(state, seat, dieIndex, target, modifier).ok) return modifier;
  }
  return 0;
}

export function ConfirmPlacementModal({
  state,
  seat,
  dieIndex,
  target,
  onClose,
  onConfirm,
}: ConfirmPlacementProps) {
  const raw = state.hands[seat].dice[dieIndex];
  const def = SPACE_DEFS[target];
  const [modifier, setModifier] = useState(() => pickInitialModifier(state, seat, dieIndex, target));
  const [error, setError] = useState<string | null>(null);

  const preview: PlacementPreview = useMemo(
    () => previewPlacement(state, seat, dieIndex, target, modifier),
    [state, seat, dieIndex, target, modifier],
  );

  if (raw === null || raw === undefined) return null;

  const range = getModifierRange(state, raw);
  const finalValue = Math.max(1, Math.min(6, raw + modifier));
  const tone = def.owner === 'shared' ? seat : def.owner;
  const canDecrease = modifier - 1 >= range.min;
  const canIncrease = modifier + 1 <= range.max;
  const spent = Math.abs(modifier);

  const confirm = () => {
    const result = onConfirm(modifier);
    if (!result.ok) {
      setError(result.error ?? 'That placement could not be made.');
      return;
    }
    onClose();
  };

  return (
    <Modal onClose={onClose} className="modal--confirm" labelledBy="confirm-title">
      <ModalClose onClick={onClose} />
      <header className="modal-head">
        <span className={`modal-kicker modal-kicker--${tone}`}>
          {seatName(seat)} · place a die
        </span>
        <h2 id="confirm-title">{targetTitle(target)}</h2>
        <p>{targetHint(target)}</p>
      </header>

      <div className="confirm-equation">
        <div className="confirm-die">
          <Dice value={raw} tone={seat} size="lg" />
          <span>your die</span>
        </div>

        <div className="confirm-op" aria-hidden="true">
          {modifier === 0 ? '=' : modifier > 0 ? `+ ${modifier}` : `− ${Math.abs(modifier)}`}
        </div>

        <div className="confirm-die">
          <Dice value={finalValue as DieValue} tone={tone} size="lg" />
          <span>on the board</span>
        </div>

        <div className="confirm-coffee">
          <div className="confirm-coffee-head">
            <Coffee size={15} /> Coffee adjustment
          </div>
          <div className="stepper">
            <button
              type="button"
              className="stepper-btn"
              onClick={() => {
                setModifier((value) => Math.max(range.min, value - 1));
                setError(null);
              }}
              disabled={!canDecrease}
              aria-label="Decrease die by one using coffee"
            >
              <Minus size={16} />
            </button>
            <span className="stepper-value">
              {modifier > 0 ? `+${modifier}` : modifier}
            </span>
            <button
              type="button"
              className="stepper-btn"
              onClick={() => {
                setModifier((value) => Math.min(range.max, value + 1));
                setError(null);
              }}
              disabled={!canIncrease}
              aria-label="Increase die by one using coffee"
            >
              <Plus size={16} />
            </button>
          </div>
          <span className="confirm-coffee-note">
            {state.coffee === 0
              ? 'No coffee brewed yet'
              : spent === 0
                ? `${state.coffee} coffee available · costs 1 per step`
                : `Spends ${spent} coffee · ${state.coffee - spent} left`}
          </span>
        </div>
      </div>

      {error ? (
        <div className="confirm-warning">
          <TriangleAlert size={16} /> {error}
        </div>
      ) : !preview.ok ? (
        <div className="confirm-warning">
          <TriangleAlert size={16} /> {preview.reason}
        </div>
      ) : (
        <>
          {preview.willLose ? (
            <div className="confirm-warning confirm-warning--danger">
              <TriangleAlert size={16} /> Careful — this placement ends the flight.
            </div>
          ) : null}
          <ul className="confirm-notes">
            {preview.notes.map((note, index) => (
              <li key={index}>{note}</li>
            ))}
          </ul>
        </>
      )}

      <footer className="modal-actions">
        <button type="button" className="btn btn--ghost" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn--primary" onClick={confirm} disabled={!preview.ok}>
          <Check size={18} /> Confirm placement
        </button>
      </footer>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Reroll dialog                                                       */
/* ------------------------------------------------------------------ */

interface RerollModalProps {
  state: GameState;
  seat: Seat;
  onClose: () => void;
  onConfirm: (slots: number[], spend: boolean) => ActionResult;
}

export function RerollModal({ state, seat, onClose, onConfirm }: RerollModalProps) {
  const hand = state.hands[seat];
  const [picked, setPicked] = useState<boolean[]>([false, false, false, false]);
  const hasRight = state.rerollRights[seat] > 0;
  const [spendToken, setSpendToken] = useState(() => !hasRight);
  const [error, setError] = useState<string | null>(null);

  const remaining = hand.dice
    .map((die, index) => ({ die, index }))
    .filter((entry): entry is { die: DieValue; index: number } => entry.die !== null);
  const slots = remaining.filter((entry) => picked[entry.index]).map((entry) => entry.index);
  const spending = hasRight ? spendToken : true;
  const canSubmit = slots.length > 0 && (!spending || state.rerolls > 0);

  const toggle = (index: number) => {
    setPicked((value) => value.map((flag, i) => (i === index ? !flag : flag)));
    setError(null);
  };

  const submit = () => {
    const result = onConfirm(slots, spending);
    if (!result.ok) {
      setError(result.error ?? 'Reroll failed.');
      return;
    }
    onClose();
  };

  return (
    <Modal onClose={onClose} className="modal--reroll" labelledBy="reroll-title">
      <ModalClose onClick={onClose} />
      <header className="modal-head">
        <span className={`modal-kicker modal-kicker--${seat}`}>{seatName(seat)} · reroll</span>
        <h2 id="reroll-title">Choose dice to reroll</h2>
        <p>
          Pick any of your remaining dice. Rolled dice land in your private tray — the other pilot only sees the
          backs.
        </p>
      </header>

      <div className="reroll-dice">
        {remaining.length === 0 ? (
          <p className="reroll-empty">All your dice are already on the board this round.</p>
        ) : (
          remaining.map(({ die, index }) => {
            const active = picked[index];
            return (
              <button
                key={index}
                type="button"
                className={`reroll-die ${active ? 'is-picked' : ''}`}
                onClick={() => toggle(index)}
                aria-pressed={active}
              >
                <Dice value={die} tone={seat} size="lg" />
                <span>{active ? 'Rerolling' : 'Keep'}</span>
              </button>
            );
          })
        )}
      </div>

      <div className="reroll-options">
        {hasRight ? (
          <>
            <div className="reroll-rule">
              <Check size={15} /> You have <strong>{state.rerollRights[seat]}</strong> reroll
              {state.rerollRights[seat] === 1 ? '' : 's'} this round. This use is free.
            </div>
            {state.rerolls > 0 ? (
              <label className="reroll-check">
                <input
                  type="checkbox"
                  checked={spendToken}
                  onChange={(event) => setSpendToken(event.target.checked)}
                />
                <span>
                  Also spend 1 shared reroll token ({state.rerolls} left) — your co-pilot gains a reroll too.
                </span>
              </label>
            ) : null}
          </>
        ) : (
          <div className="reroll-rule">
            <RefreshCw size={15} /> You have no reroll saved up. Spend 1 shared token ({state.rerolls} left):{' '}
            <strong>both pilots</strong> gain one reroll and this use consumes yours.
          </div>
        )}
      </div>

      {error ? (
        <div className="confirm-warning">
          <TriangleAlert size={16} /> {error}
        </div>
      ) : null}

      <footer className="modal-actions">
        <button type="button" className="btn btn--ghost" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn--primary" onClick={submit} disabled={!canSubmit}>
          <RefreshCw size={16} />
          {hasRight && !spending
            ? `Reroll ${slots.length || ''} ${slots.length === 1 ? 'die' : 'dice'}`
            : `Spend token & reroll ${slots.length || ''}`}
        </button>
      </footer>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Rules                                                               */
/* ------------------------------------------------------------------ */

export function RulesModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal onClose={onClose} className="modal--rules" labelledBy="rules-title">
      <ModalClose onClick={onClose} />
      <header className="rules-head">
        <BrandMark size={46} />
        <div>
          <span className="modal-kicker">Flight manual</span>
          <h2 id="rules-title">How to fly Sky Team</h2>
        </div>
        <div className="rules-quick">
          <span>
            <Dices size={14} /> Tap your die, then a glowing station
          </span>
          <span>
            <Coffee size={14} /> Adjust by ±1 per coffee in the confirm panel
          </span>
        </div>
      </header>
      <div className="rules-grid">
        {RULE_SECTIONS.map((section, index) => (
          <section key={section.title} className="rules-card">
            <h3>
              <span>{String(index + 1).padStart(2, '0')}</span>
              {section.title}
            </h3>
            {section.body.map((paragraph, pIndex) => (
              <p key={pIndex}>{paragraph}</p>
            ))}
          </section>
        ))}
      </div>
      <footer className="rules-foot">
        Fan-made adaptation for personal play. Sky Team was designed by Luc Rémond and published by Scorpion Masqué.
      </footer>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Flight log                                                          */
/* ------------------------------------------------------------------ */

export function LogModal({
  state,
  onClose,
}: {
  state: GameState;
  onClose: () => void;
}) {
  const entries: LogEntry[] = [...state.log].reverse();
  return (
    <Modal onClose={onClose} className="modal--log" labelledBy="log-title">
      <ModalClose onClick={onClose} />
      <header className="modal-head modal-head--row">
        <div>
          <span className="modal-kicker">Black box</span>
          <h2 id="log-title">Flight log</h2>
        </div>
        <div className="log-summary">
          <span>Round {state.round}/7</span>
          <span>{altitudeLabel(state.altitudeIndex)}</span>
          <span>{state.position}/6 toward YUL</span>
        </div>
      </header>
      <div className="log-list">
        {entries.map((entry) => (
          <div key={entry.id} className={`log-entry log-entry--${entry.tone}`}>
            <span className="log-round">R{entry.round}</span>
            <span className="log-dot" />
            <p>{entry.text}</p>
          </div>
        ))}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Game over                                                           */
/* ------------------------------------------------------------------ */

interface GameOverModalProps {
  state: GameState;
  mode: 'online' | 'hotseat';
  seat: Seat | null;
  rematchVotes?: Record<Seat, boolean>;
  onRematch?: () => void;
  onLeave: () => void;
  onFlyAgain?: () => void;
  onReview?: () => void;
}

const CHECKLIST_ITEMS: ReadonlyArray<{ key: 'planes' | 'gearFlaps' | 'axis' | 'brakes'; label: string; pass: string; fail: string }> = [
  { key: 'planes', label: 'Approach clear', pass: 'No aircraft left on the approach', fail: 'Aircraft remain on the approach' },
  { key: 'gearFlaps', label: 'Gear & flaps', pass: 'All three gear and four flaps deployed', fail: 'Landing gear or flaps are still dark' },
  { key: 'axis', label: 'Wings level', pass: 'Axis is level at 0', fail: 'Wings are not level' },
  { key: 'brakes', label: 'Speed', pass: 'Speed is below the brake strength', fail: 'Speed was not below the brakes' },
];

export function GameOverModal({
  state,
  mode,
  seat,
  rematchVotes,
  onRematch,
  onLeave,
  onFlyAgain,
  onReview,
}: GameOverModalProps) {
  const won = state.status === 'won';
  const checklist = state.winChecklist;
  const voted = seat && rematchVotes ? rematchVotes[seat] : false;
  const bothVoted = rematchVotes ? rematchVotes.pilot && rematchVotes.copilot : false;

  return (
    <Modal className={`modal--over ${won ? 'is-won' : 'is-lost'}`} labelledBy="over-title">
      <div className="over-burst" aria-hidden="true">
        <Sparkles size={22} />
      </div>
      <div className="over-icon">{won ? <Trophy size={38} /> : <TriangleAlert size={38} />}</div>
      <span className="modal-kicker">{won ? 'Landing complete · YUL' : 'Flight ended'}</span>
      <h2 id="over-title">{won ? 'Welcome to Montreal!' : state.lossTitle ?? 'The flight is over'}</h2>
      <p className="over-detail">
        {won
          ? `Seven rounds, 6,000 ft down to the runway. The passengers burst into applause — a smooth landing at Montreal-Trudeau.`
          : state.lossDetail ?? 'The aircraft could not complete the approach.'}
      </p>

      <div className={`over-checklist ${won ? 'is-pass' : 'is-fail'}`}>
        {checklist
          ? CHECKLIST_ITEMS.map((item) => {
              const passed = checklist[item.key];
              return (
                <div key={item.key} className={`over-check ${passed ? 'is-good' : 'is-bad'}`}>
                  <span className="over-check-icon">{passed ? <Check size={15} /> : <X size={15} />}</span>
                  <div>
                    <strong>{item.label}</strong>
                    <small>{passed ? item.pass : item.fail}</small>
                  </div>
                </div>
              );
            })
          : CHECKLIST_ITEMS.map((item) => (
              <div key={item.key} className="over-check over-check--muted">
                <span className="over-check-icon">
                  <X size={15} />
                </span>
                <div>
                  <strong>{item.label}</strong>
                  <small>
                    {item.key === 'brakes'
                      ? `Speed ${(state.engineDice.pilot?.value ?? 0) + (state.engineDice.copilot?.value ?? 0)} vs brakes ${brakeStrengthLabel(state)}`
                      : 'Not evaluated — the flight ended earlier'}
                  </small>
                </div>
              </div>
            ))}
      </div>

      <div className="over-stats">
        <span>
          Round <strong>{state.round}</strong>/7
        </span>
        <span>
          Altitude <strong>{altitudeLabel(state.altitudeIndex)}</strong>
        </span>
        <span>
          Position <strong>{state.position}</strong>/6
        </span>
        <span>
          Traffic left <strong>{state.planes.reduce((sum, count) => sum + count, 0)}</strong>
        </span>
        <span>
          Brakes <strong>{brakeStrengthLabel(state)}</strong>
        </span>
      </div>

      <footer className="modal-actions over-actions">
        {mode === 'online' ? (
          <>
            <button type="button" className="btn btn--ghost" onClick={onLeave}>
              <LogOut size={16} /> Leave flight
            </button>
            <button type="button" className="btn btn--primary" onClick={onRematch} disabled={voted || !onRematch}>
              {voted ? (
                bothVoted ? (
                  'Starting rematch…'
                ) : (
                  'Waiting for co-pilot…'
                )
              ) : (
                <>
                  <RefreshCw size={16} /> Rematch — fly again
                </>
              )}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn--ghost" onClick={onLeave}>
              Back to home
            </button>
            {onFlyAgain ? (
              <button type="button" className="btn btn--primary" onClick={onFlyAgain}>
                <RefreshCw size={16} /> Fly again
              </button>
            ) : null}
          </>
        )}
      </footer>
      {mode === 'online' ? (
        <p className="over-note">
          Rematch needs both pilots.{' '}
          {rematchVotes?.pilot ? 'Pilot is ready.' : 'Pilot has not voted yet.'}{' '}
          {rematchVotes?.copilot ? 'Co-pilot is ready.' : 'Co-pilot has not voted yet.'}
        </p>
      ) : null}
      {onReview ? (
        <button type="button" className="over-review" onClick={onReview}>
          Review the cockpit <ArrowRight size={14} />
        </button>
      ) : null}
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Hotseat handoff curtain                                             */
/* ------------------------------------------------------------------ */

interface HandoffCurtainProps {
  handoff: HandoffInfo;
  onAcknowledge: () => void;
  onExit: () => void;
}

/**
 * Full-screen privacy curtain for pass-and-play. The cockpit is not rendered
 * while this is mounted, so the next pilot cannot peek at the previous hand.
 */
export function HandoffCurtain({ handoff, onAcknowledge, onExit }: HandoffCurtainProps) {
  const tone = handoff.seat;
  return (
    <div className={`curtain curtain--${tone}`} role="dialog" aria-modal="true" aria-label={handoff.title}>
      <div className="curtain-sky" aria-hidden="true">
        <span className="curtain-cloud curtain-cloud--1" />
        <span className="curtain-cloud curtain-cloud--2" />
        <BrandMark size={120} className="curtain-mark" />
      </div>
      <div className="curtain-card">
        <span className={`modal-kicker modal-kicker--${tone}`}>
          {handoff.kind === 'briefing' ? 'Round briefing' : 'Pass the device'}
        </span>
        <h2>{handoff.title}</h2>
        <p>{handoff.detail}</p>
        <div className="curtain-reminder">
          <BookOpen size={15} /> Dice are private. No talking about numbers — point, shrug, and trust your
          co-pilot.
        </div>
        <div className="curtain-actions">
          <button type="button" className="btn btn--ghost" onClick={onExit}>
            <LogOut size={16} /> Leave flight
          </button>
          <button type="button" className={`btn btn--primary btn--seat-${tone}`} onClick={onAcknowledge} autoFocus>
            {handoff.buttonLabel} <ArrowRight size={17} />
          </button>
        </div>
      </div>
    </div>
  );
}

/** Renders the hidden die marker when needed outside of the Dice component. */
export const HIDDEN_FACE = HIDDEN_DIE;
