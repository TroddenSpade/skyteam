import { HIDDEN_DIE } from '../shared/protocol';
import type { DieValue, Seat } from '../shared/types';

type Pips = ReadonlyArray<readonly [number, number]>;

const PIPS: Record<number, Pips> = {
  1: [[1, 1]],
  2: [
    [0, 0],
    [2, 2],
  ],
  3: [
    [0, 0],
    [1, 1],
    [2, 2],
  ],
  4: [
    [0, 0],
    [0, 2],
    [2, 0],
    [2, 2],
  ],
  5: [
    [0, 0],
    [0, 2],
    [1, 1],
    [2, 0],
    [2, 2],
  ],
  6: [
    [0, 0],
    [0, 2],
    [1, 0],
    [1, 2],
    [2, 0],
    [2, 2],
  ],
};

export type DiceSize = 'xs' | 'sm' | 'md' | 'lg';

interface DiceProps {
  value: DieValue | number | null;
  tone?: Seat;
  size?: DiceSize;
  /** Hide the value (opponent's unplaced die or an unrolled slot). */
  hidden?: boolean;
  /** Unrolled placeholder: shown as a faint dashed empty socket. */
  empty?: boolean;
  className?: string;
  title?: string;
}

/**
 * A tactile die face. `value === 0` is the redaction marker and always renders
 * as a hidden back, never as pips.
 */
export function Dice({ value, tone = 'pilot', size = 'md', hidden, empty, className, title }: DiceProps) {
  const isRedacted = value === HIDDEN_DIE || value === null || value === undefined;
  const showBack = hidden || isRedacted;
  const classes = [
    'die',
    `die--${tone}`,
    `die--${size}`,
    showBack ? 'die--back' : '',
    empty || (showBack && value === null) ? 'die--empty' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  const label = empty || (showBack && value === null)
    ? 'Empty die slot'
    : showBack
      ? 'Hidden die'
      : `Die showing ${value}`;

  return (
    <div className={classes} role="img" aria-label={title ?? label} title={title}>
      {empty || (showBack && value === null) ? (
        <span className="die-empty-mark" aria-hidden="true" />
      ) : showBack ? (
        <span className="die-back-mark" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      ) : (
        <span className="die-pips" aria-hidden="true">
          {PIPS[value as number]?.map(([row, col], index) => (
            <i key={index} style={{ gridRow: row + 1, gridColumn: col + 1 }} />
          ))}
        </span>
      )}
    </div>
  );
}
