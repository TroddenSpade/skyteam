import { Coffee, Plane, Radio } from 'lucide-react';
import { ApproachTrack } from './ApproachTrack';
import { Attitude } from './Attitude';
import { Dice } from './Dice';
import { SpeedGauge } from './SpeedGauge';
import { brakeStrengthLabel } from '../shared/engine';
import { SPACE_DEFS, targetTitle } from '../shared/spaces';
import type { GameState, Seat, TargetId } from '../shared/types';

type SpaceVariant = 'rail' | 'radio' | 'axis' | 'engine' | 'brake' | 'focus';

interface SpaceSlotProps {
  target: TargetId;
  state: GameState;
  legal: ReadonlySet<TargetId>;
  legalTone: Seat | null;
  onSpaceClick: (target: TargetId) => void;
  variant: SpaceVariant;
}

function slotLabel(target: TargetId): string {
  switch (target) {
    case 'axis-pilot':
      return 'PILOT AXIS';
    case 'axis-copilot':
      return 'CO-PILOT AXIS';
    case 'engine-pilot':
      return 'PILOT ENGINE';
    case 'engine-copilot':
      return 'CO-PILOT ENGINE';
    case 'radio-pilot':
      return 'PILOT RADIO';
    case 'radio-copilot-1':
      return 'RADIO 1';
    case 'radio-copilot-2':
      return 'RADIO 2';
    case 'gear-0':
      return 'GEAR 1/2';
    case 'gear-1':
      return 'GEAR 3/4';
    case 'gear-2':
      return 'GEAR 5/6';
    case 'flap-0':
      return 'FLAPS 1/2';
    case 'flap-1':
      return 'FLAPS 2/3';
    case 'flap-2':
      return 'FLAPS 4/5';
    case 'flap-3':
      return 'FLAPS 5/6';
    case 'brake-0':
      return 'BRAKE 2';
    case 'brake-1':
      return 'BRAKE 4';
    case 'brake-2':
      return 'BRAKE 6';
    default:
      return 'FOCUS';
  }
}

/** One station on the board: shows its owner, requirement/effect and placed die. */
function SpaceSlot({ target, state, legal, legalTone, onSpaceClick, variant }: SpaceSlotProps) {
  const def = SPACE_DEFS[target];
  const die = getDieFor(state, target);
  const ownerTone = def.owner === 'shared' ? 'shared' : def.owner;
  const isLegal = legal.has(target);
  const occupied = die !== null;
  const diceSize = variant === 'axis' || variant === 'engine' ? 'md' : variant === 'rail' || variant === 'brake' ? 'sm' : variant === 'focus' ? 'md' : 'sm';
  const values = def.values;
  const rangeText = values ? values.join(' / ') : null;

  return (
    <button
      type="button"
      className={[
        'space',
        `space--${variant}`,
        `space--${ownerTone}`,
        occupied ? 'is-occupied' : 'is-open',
        isLegal ? 'is-legal' : '',
        isLegal && legalTone ? `is-legal--${legalTone}` : '',
      ]
        .filter(Boolean)
        .join(' ')}
      onClick={() => onSpaceClick(target)}
      title={targetTitle(target)}
      aria-label={`${targetTitle(target)}${die ? `, holds a ${die.value} placed by ${die.seat === 'pilot' ? 'Pilot' : 'Co-pilot'}` : ', empty'}${isLegal ? ', available for your selected die' : ''}`}
    >
      {variant === 'focus' ? (
        <>
          <Dice value={die?.value ?? null} tone={ownerTone === 'shared' ? 'pilot' : ownerTone} size={diceSize} empty={!die} />
          <span className="space-tag">{slotLabel(target)}</span>
        </>
      ) : variant === 'axis' || variant === 'engine' ? (
        <>
          <span className="space-tag">{slotLabel(target)}</span>
          <div className="space-core">
            <Dice
              value={die?.value ?? null}
              tone={def.owner === 'shared' ? 'pilot' : def.owner}
              size={diceSize}
              empty={!die}
            />
          </div>
          <span className="space-foot">
            {variant === 'axis' ? 'both dice set the tilt' : 'both dice add to speed'}
          </span>
          {isLegal ? <span className="space-legal-dot" aria-hidden="true" /> : null}
        </>
      ) : (
        (() => {
          const railText = (
            <div className="space-rail-text">
              <span className="space-tag">
                {target === 'radio-pilot' ? (
                  <>
                    PILOT
                    <br />
                    RADIO
                  </>
                ) : (
                  slotLabel(target)
                )}
              </span>
              {variant === 'brake' ? (
                <span className="space-req">{rangeText}</span>
              ) : variant === 'radio' ? (
                <span className="space-req">clear plane</span>
              ) : (
                <span className="space-req">
                  {def.kind === 'gear'
                    ? `needs ${values?.[0]}–${values?.[1]}`
                    : def.kind === 'flap'
                      ? `${values?.[0]}–${values?.[1]} · down`
                      : `${values?.join(' / ')}`}
                </span>
              )}
            </div>
          );
          const railDie = (
            <div className="space-rail-die">
              <Dice
                value={die?.value ?? null}
                tone={def.owner === 'shared' ? 'pilot' : def.owner}
                size={diceSize}
                empty={!die}
              />
            </div>
          );
          const vertical = variant === 'rail';
          return (
            <>
              {vertical ? railDie : railText}
              {vertical ? railText : railDie}
              {isLegal ? <span className="space-legal-dot" aria-hidden="true" /> : null}
            </>
          );
        })()
      )}
    </button>
  );
}

function getDieFor(state: GameState, target: TargetId) {
  const def = SPACE_DEFS[target];
  switch (def.kind) {
    case 'axis':
      return state.axisDice[def.owner as Seat];
    case 'engine':
      return state.engineDice[def.owner as Seat];
    case 'radio':
      return def.owner === 'pilot' ? state.radioPilot : (state.radioCopilot[def.index] ?? null);
    case 'gear':
      return state.gear[def.index] ?? null;
    case 'flap':
      return state.flaps[def.index] ?? null;
    case 'brake':
      return state.brakes[def.index] ?? null;
    case 'concentration':
      return state.concentration[def.index] ?? null;
  }
}

const GEAR_TARGETS: TargetId[] = ['gear-0', 'gear-1', 'gear-2'];
const FLAP_TARGETS: TargetId[] = ['flap-0', 'flap-1', 'flap-2', 'flap-3'];
const BRAKE_TARGETS: TargetId[] = ['brake-0', 'brake-1', 'brake-2'];
const FOCUS_TARGETS: TargetId[] = ['concentration-0', 'concentration-1', 'concentration-2'];

interface BoardProps {
  state: GameState;
  legal: ReadonlySet<TargetId>;
  legalTone: Seat | null;
  onSpaceClick: (target: TargetId) => void;
}

/** The shared cockpit instrument panel: approach, attitude, engines, systems and focus. */
export function Board({ state, legal, legalTone, onSpaceClick }: BoardProps) {
  const gearCount = state.gear.filter(Boolean).length;
  const flapCount = state.flaps.filter(Boolean).length;
  const slot = (target: TargetId, variant: SpaceVariant) => (
    <SpaceSlot
      key={target}
      target={target}
      state={state}
      legal={legal}
      legalTone={legalTone}
      onSpaceClick={onSpaceClick}
      variant={variant}
    />
  );

  return (
    <div className="board">
      <ApproachTrack state={state} />

      <div className="cockpit-main">
        <aside className="rail rail--pilot" aria-label="Pilot systems">
          <div className="rail-head rail-head--pilot">
            <span className="rail-dot" />
            <span>PILOT</span>
            <small>systems</small>
          </div>
          {slot('radio-pilot', 'radio')}
          <div className="rail-divider">
            <span>LANDING GEAR</span>
            <em>
              {gearCount}/3 · blue +{gearCount}
            </em>
          </div>
          <div className="rail-stack rail-stack--gear">
            {GEAR_TARGETS.map((target) => slot(target, 'rail'))}
          </div>
          <p className="rail-note">Any order. Match the printed numbers.</p>
        </aside>

        <div className="stack-center">
          <div className="attitude-row">
            {slot('axis-pilot', 'axis')}
            <Attitude axis={state.axis} />
            {slot('axis-copilot', 'axis')}
          </div>

          <div className="engines-row">
            {slot('engine-pilot', 'engine')}
            <span className="engine-plus" aria-hidden="true">
              +
            </span>
            {slot('engine-copilot', 'engine')}
          </div>

          <SpeedGauge state={state} />

          <div className="brakes-row" aria-label="Brakes">
            <div className="brakes-caption">
              <span>BRAKES</span>
              <strong>strength {brakeStrengthLabel(state)}</strong>
              <em>{state.brakeCount}/3 deployed</em>
            </div>
            {BRAKE_TARGETS.map((target) => slot(target, 'brake'))}
          </div>

          <div className="focus-row" aria-label="Concentration and coffee">
            <div className="focus-caption">
              <span>FOCUS</span>
              <em>any die · brews coffee</em>
            </div>
            <div className="coffee-counter" aria-label={`${state.coffee} coffee tokens available`}>
              <div className="coffee-cups" aria-hidden="true">
                {[0, 1, 2].map((index) => (
                  <Coffee key={index} size={14} strokeWidth={2.4} className={index < state.coffee ? 'is-full' : 'is-empty'} />
                ))}
              </div>
              <span>
                <strong>{state.coffee}</strong> / 3 coffee
              </span>
            </div>
            <div className="focus-slots">{FOCUS_TARGETS.map((target) => slot(target, 'focus'))}</div>
          </div>
        </div>

        <aside className="rail rail--copilot" aria-label="Co-pilot systems">
          <div className="rail-head rail-head--copilot">
            <span className="rail-dot" />
            <span>CO-PILOT</span>
            <small>systems</small>
          </div>
          <div className="radio-pair">
            {slot('radio-copilot-1', 'radio')}
            {slot('radio-copilot-2', 'radio')}
          </div>
          <div className="rail-divider">
            <span>FLAPS</span>
            <em>
              {flapCount}/4 · orange +{flapCount}
            </em>
          </div>
          <div className="rail-stack rail-stack--flaps">
            {FLAP_TARGETS.map((target) => slot(target, 'rail'))}
          </div>
          <p className="rail-note">Top to bottom. Match the printed numbers.</p>
        </aside>
      </div>
    </div>
  );
}

/** Small decorative radio icon helper reused by the onboarding cards. */
export function RadioGlyph() {
  return (
    <span className="radio-glyph" aria-hidden="true">
      <Radio size={16} />
      <Plane size={13} />
    </span>
  );
}
