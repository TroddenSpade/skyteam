import { describe, expect, it } from 'vitest';
import {
  applyAction,
  brakeStrength2,
  canPlaceTarget,
  createGame,
  firstPlayerForRound,
  forecastEngine,
  getPlacementError,
  getPlayableTargets,
  previewPlacement,
} from '../shared/engine';
import type { DieValue, GameState, Rng, Seat, TargetId } from '../shared/types';

function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fixedRng = (values: DieValue[]): Rng => {
  let i = 0;
  return () => ((values[i++ % values.length] ?? 1) - 0.5) / 6;
};

/** A state parked in the placement phase with chosen hands, for isolated rule checks. */
function placing(
  options: {
    pilot?: Array<DieValue | null>;
    copilot?: Array<DieValue | null>;
    turn?: Seat;
    round?: number;
    altitudeIndex?: number;
    position?: number;
    coffee?: number;
    rerolls?: number;
  } = {},
): GameState {
  const state = createGame();
  state.round = options.round ?? 1;
  state.altitudeIndex = options.altitudeIndex ?? state.round - 1;
  state.phase = 'placing';
  state.turn = options.turn ?? firstPlayerForRound(state.round);
  state.hands.pilot = { rolled: true, dice: [...(options.pilot ?? [1, 2, 3, 4])] };
  state.hands.copilot = { rolled: true, dice: [...(options.copilot ?? [6, 5, 4, 3])] };
  if (options.position !== undefined) state.position = options.position;
  if (options.coffee !== undefined) state.coffee = options.coffee;
  if (options.rerolls !== undefined) state.rerolls = options.rerolls;
  return state;
}

function place(
  state: GameState,
  seat: Seat,
  dieIndex: number,
  target: TargetId,
  modifier = 0,
): GameState {
  return applyAction(state, { type: 'PLACE_DIE', seat, dieIndex, target, modifier });
}

/** Place the first remaining die in a seat's hand. */
function placeFirst(state: GameState, seat: Seat, target: TargetId, modifier = 0): GameState {
  const dieIndex = state.hands[seat].dice.findIndex((die) => die !== null);
  if (dieIndex < 0) throw new Error(`No dice left for ${seat}`);
  return place(state, seat, dieIndex, target, modifier);
}

function firstDieIndex(state: GameState, seat: Seat): number {
  return state.hands[seat].dice.findIndex((die) => die !== null);
}

describe('setup', () => {
  it('starts at 6,000 ft, level, with one reroll token and printed traffic', () => {
    const state = createGame();
    expect(state.round).toBe(1);
    expect(state.altitudeIndex).toBe(0);
    expect(state.position).toBe(0);
    expect(state.planes).toEqual([0, 0, 1, 2, 1, 3, 2]);
    expect(state.axis).toBe(0);
    expect(state.blueMarker2).toBe(9); // between 4 and 5
    expect(state.orangeMarker2).toBe(17); // between 8 and 9
    expect(state.brakeCount).toBe(0);
    expect(brakeStrength2(state)).toBe(3); // 1.5
    expect(state.rerolls).toBe(1); // collected from the 6,000 ft space
    expect(state.phase).toBe('rolling');
    expect(state.log[0]?.text).toContain('6,000 ft');
  });

  it('alternates the first player: Pilot in odd rounds, Co-pilot in even rounds', () => {
    expect(firstPlayerForRound(1)).toBe('pilot');
    expect(firstPlayerForRound(2)).toBe('copilot');
    expect(firstPlayerForRound(7)).toBe('pilot');
  });
});

describe('rolling and turns', () => {
  it('rolls four private dice per player and starts placement with the Pilot', () => {
    let state = createGame();
    state = applyAction(state, { type: 'ROLL', seat: 'copilot' }, fixedRng([6, 5, 4, 3]));
    expect(state.hands.copilot.dice).toEqual([6, 5, 4, 3]);
    expect(state.phase).toBe('rolling');
    state = applyAction(state, { type: 'ROLL', seat: 'pilot' }, fixedRng([1, 2, 3, 4]));
    expect(state.hands.pilot.dice).toEqual([1, 2, 3, 4]);
    expect(state.phase).toBe('placing');
    expect(state.turn).toBe('pilot');
  });

  it('rejects rolling twice or placing before both players have rolled', () => {
    let state = createGame();
    state = applyAction(state, { type: 'ROLL', seat: 'pilot' }, seeded(1));
    expect(() => applyAction(state, { type: 'ROLL', seat: 'pilot' }, seeded(2))).toThrow(/already rolled/);
    expect(() =>
      applyAction(state, { type: 'PLACE_DIE', seat: 'pilot', dieIndex: 0, target: 'engine-pilot' }),
    ).toThrow(/Roll the dice/);
  });

  it('enforces alternating turns', () => {
    let state = placing({ pilot: [1, 2, 3, 4], copilot: [6, 5, 4, 3] });
    expect(getPlacementError(state, 'copilot', 0, 'radio-copilot-1')).toBe("It's not your turn.");
    state = place(state, 'pilot', 0, 'radio-pilot');
    expect(state.turn).toBe('copilot');
    expect(() => place(state, 'pilot', 1, 'radio-pilot')).toThrow(/not your turn/);
  });
});

describe('color and number constraints', () => {
  it('restricts stations by seat colour', () => {
    const state = placing();
    expect(getPlacementError(state, 'pilot', 0, 'flap-0')).toMatch(/Co-pilot/);
    expect(getPlacementError(state, 'pilot', 0, 'engine-copilot')).toMatch(/Co-pilot/);
    const copilotTurn = placing({ turn: 'copilot' });
    expect(getPlacementError(copilotTurn, 'copilot', 0, 'gear-0')).toMatch(/Pilot/);
    expect(getPlacementError(copilotTurn, 'copilot', 0, 'brake-0')).toMatch(/Pilot/);
  });

  it('enforces number ranges on gear, flaps and brakes', () => {
    const state = placing({
      pilot: [4, 3, 2, 5],
      copilot: [4, 3, 2, 1],
      turn: 'copilot',
    });
    expect(getPlacementError(state, 'copilot', 0, 'flap-0')).toMatch(/needs a 1 or 2/);
    expect(getPlacementError(state, 'copilot', 3, 'flap-0')).toBeNull();
    state.turn = 'pilot';
    expect(getPlacementError(state, 'pilot', 0, 'gear-0')).toMatch(/needs a 1 or 2/);
    expect(getPlacementError(state, 'pilot', 1, 'gear-1')).toBeNull();
    expect(getPlacementError(state, 'pilot', 2, 'brake-0')).toBeNull();
    expect(getPlacementError(state, 'pilot', 3, 'brake-1')).toMatch(/in order/);
    state.brakes[0] = { value: 2, seat: 'pilot' };
    state.brakeCount = 1;
    expect(getPlacementError(state, 'pilot', 3, 'brake-1')).toMatch(/Brakes 4 needs a 4/);
  });

  it('lets the Pilot deploy landing gear in any order and advances the blue marker', () => {
    let state = placing({ pilot: [4, 2, 6, 3] });
    expect(getPlacementError(state, 'pilot', 0, 'gear-1')).toBeNull();
    state = placeFirst(state, 'pilot', 'gear-1'); // 4 on 3/4 first
    expect(state.blueMarker2).toBe(11); // 5.5
    expect(state.gear[1]?.value).toBe(4);
    state.turn = 'pilot';
    expect(getPlacementError(state, 'pilot', firstDieIndex(state, 'pilot'), 'gear-0')).toBeNull(); // 2 on 1/2
    state = placeFirst(state, 'pilot', 'gear-0');
    expect(state.blueMarker2).toBe(13); // 6.5
    state.turn = 'pilot';
    expect(getPlacementError(state, 'pilot', firstDieIndex(state, 'pilot'), 'gear-2')).toBeNull(); // 6 on 5/6
    state = placeFirst(state, 'pilot', 'gear-2');
    expect(state.blueMarker2).toBe(15); // 7.5 after all three
  });

  it('requires flaps to be deployed from top to bottom and advances the orange marker', () => {
    const state = placing({ copilot: [4, 2, 1, 5], turn: 'copilot' });
    expect(getPlacementError(state, 'copilot', 0, 'flap-1')).toMatch(/top to bottom/);
    expect(getPlacementError(state, 'copilot', 3, 'flap-0')).toMatch(/needs a 1 or 2/);
    expect(getPlacementError(state, 'copilot', 2, 'flap-0')).toBeNull();
    const next = place(state, 'copilot', 2, 'flap-0');
    expect(next.orangeMarker2).toBe(19); // 9.5
    expect(next.flaps[0]?.value).toBe(1);
  });

  it('requires brakes to be deployed in order 2 → 4 → 6', () => {
    let state = placing({ pilot: [4, 2, 6, 3] });
    expect(getPlacementError(state, 'pilot', 0, 'brake-1')).toMatch(/in order/);
    expect(getPlacementError(state, 'pilot', 1, 'brake-0')).toBeNull();
    state = place(state, 'pilot', 1, 'brake-0'); // 2
    expect(state.brakeCount).toBe(1);
    expect(brakeStrength2(state)).toBe(5); // 2.5
    state.turn = 'pilot';
    expect(getPlacementError(state, 'pilot', 0, 'brake-1')).toBeNull(); // 4
    state = place(state, 'pilot', 0, 'brake-1');
    expect(brakeStrength2(state)).toBe(9); // 4.5
    state.turn = 'pilot';
    expect(getPlacementError(state, 'pilot', 0, 'brake-2')).toMatch(/already been placed/);
    expect(getPlacementError(state, 'pilot', 3, 'brake-2')).toMatch(/needs a 6/);
    state.turn = 'pilot';
    const withThird = placing({ pilot: [2, 4, 6, 3] });
    let s = placeFirst(withThird, 'pilot', 'brake-0');
    s.turn = 'pilot';
    s = placeFirst(s, 'pilot', 'brake-1');
    s.turn = 'pilot';
    s = placeFirst(s, 'pilot', 'brake-2');
    expect(s.brakeCount).toBe(3);
    expect(brakeStrength2(s)).toBe(13); // 6.5
  });
});

describe('axis', () => {
  it('tilts by the difference toward the higher die', () => {
    let state = placing({ pilot: [5, 1, 2, 3], copilot: [3, 6, 5, 4] });
    state = place(state, 'pilot', 0, 'axis-pilot');
    expect(state.axis).toBe(0);
    state = place(state, 'copilot', 0, 'axis-copilot');
    expect(state.axis).toBe(2); // 5 - 3 = 2 toward Pilot
    expect(state.status).toBe('playing');
  });

  it('does not tilt when both dice are equal', () => {
    let state = placing({ pilot: [4, 1, 2, 3], copilot: [4, 6, 5, 3] });
    state = place(state, 'pilot', 0, 'axis-pilot');
    state = place(state, 'copilot', 0, 'axis-copilot');
    expect(state.axis).toBe(0);
  });

  it('loses immediately on reaching or passing the red X', () => {
    let state = placing({ pilot: [6, 1, 2, 3], copilot: [3, 6, 5, 4] });
    state = place(state, 'pilot', 0, 'axis-pilot');
    state = place(state, 'copilot', 0, 'axis-copilot'); // diff 3
    expect(state.status).toBe('lost');
    expect(state.lossCode).toBe('SPIN');
    expect(state.phase).toBe('gameOver');
    expect(state.axis).toBe(3);
  });

  it('keeps the previous tilt and spins if a later round pushes past the limit', () => {
    let state = placing({ pilot: [5, 1, 2, 3], copilot: [3, 6, 5, 4] });
    state = place(state, 'pilot', 0, 'axis-pilot');
    state = place(state, 'copilot', 0, 'axis-copilot'); // axis +2
    state.turn = 'pilot';
    state.axisDice = { pilot: null, copilot: null };
    state.hands.pilot = { rolled: true, dice: [4, 2, 3, 1] };
    state.hands.copilot = { rolled: true, dice: [3, 5, 6, 2] };
    state = place(state, 'pilot', 0, 'axis-pilot');
    state = place(state, 'copilot', 0, 'axis-copilot'); // +1 → 3 → spin
    expect(state.lossCode).toBe('SPIN');
  });
});

describe('engines and the approach track', () => {
  it('forecasts hold / advance 1 / advance 2 from the two speed markers', () => {
    expect(forecastEngine(createGame(), 4).advance).toBe(0);
    expect(forecastEngine(createGame(), 5).advance).toBe(1);
    expect(forecastEngine(createGame(), 8).advance).toBe(1);
    expect(forecastEngine(createGame(), 9).advance).toBe(2);
  });

  it('holds, advances one, or advances two according to the two markers', () => {
    let state = placing({ pilot: [1, 3, 5, 2], copilot: [3, 4, 6, 5], position: 0 });
    state = place(state, 'pilot', 0, 'engine-pilot'); // 1
    state = place(state, 'copilot', 0, 'engine-copilot'); // 3 → speed 4: hold
    expect(state.position).toBe(0);

    state.turn = 'pilot';
    state.engineDice = { pilot: null, copilot: null };
    state.hands.pilot = { rolled: true, dice: [3, 1, 2, 4] };
    state.hands.copilot = { rolled: true, dice: [4, 1, 2, 3] };
    state = place(state, 'pilot', 0, 'engine-pilot');
    state = place(state, 'copilot', 0, 'engine-copilot'); // 7 → +1 from empty pos 0 to pos 1
    expect(state.position).toBe(1);

    state.turn = 'pilot';
    state.engineDice = { pilot: null, copilot: null };
    state.hands.pilot = { rolled: true, dice: [5, 1, 2, 4] };
    state.hands.copilot = { rolled: true, dice: [6, 1, 2, 3] };
    state.planes[2] = 0; // clear the intermediate space; pos 3 still has two aircraft
    state = place(state, 'pilot', 0, 'engine-pilot');
    state = place(state, 'copilot', 0, 'engine-copilot'); // 11 → +2 from pos 1 → pos 3
    expect(state.position).toBe(3);
    expect(state.status).toBe('playing');
  });

  it('survives moving into occupied airspace but collides when it next has to move', () => {
    let state = placing({ pilot: [3, 2, 1, 4], copilot: [5, 2, 1, 3], position: 1 });
    state = place(state, 'pilot', 0, 'engine-pilot');
    state = place(state, 'copilot', 0, 'engine-copilot'); // 8 → +1 to pos 2 (1 plane): alive
    expect(state.status).toBe('playing');
    expect(state.position).toBe(2);
    expect(state.planes[2]).toBe(1);

    state.turn = 'pilot';
    state.engineDice = { pilot: null, copilot: null };
    state.hands.pilot = { rolled: true, dice: [3, 2, 1, 4] };
    state.hands.copilot = { rolled: true, dice: [5, 2, 1, 3] };
    state = place(state, 'pilot', 0, 'engine-pilot');
    state = place(state, 'copilot', 0, 'engine-copilot'); // +1 while a plane sits at pos 2
    expect(state.status).toBe('lost');
    expect(state.lossCode).toBe('COLLISION');
  });

  it('overshoots if forced to advance from the airport or past it', () => {
    let state = placing({ pilot: [6, 1, 2, 3], copilot: [6, 2, 3, 4], position: 6 });
    state = place(state, 'pilot', 0, 'engine-pilot');
    state = place(state, 'copilot', 0, 'engine-copilot');
    expect(state.lossCode).toBe('OVERSHOOT');

    let state2 = placing({ pilot: [6, 1, 2, 3], copilot: [6, 2, 3, 4], position: 5 });
    state2.planes[5] = 0; // clear the current space so only the overshoot matters
    state2 = place(state2, 'pilot', 0, 'engine-pilot');
    state2 = place(state2, 'copilot', 0, 'engine-copilot'); // +2 from 5: reaches airport then overshoots
    expect(state2.lossCode).toBe('OVERSHOOT');
  });

  it('allows a holding pattern at the airport when the result is hold', () => {
    let state = placing({ pilot: [1, 2, 3, 4], copilot: [3, 4, 5, 6], position: 6 });
    state = place(state, 'pilot', 0, 'engine-pilot');
    state = place(state, 'copilot', 0, 'engine-copilot'); // speed 4, blue 4.5 → hold
    expect(state.status).toBe('playing');
    expect(state.position).toBe(6);
  });
});

describe('radio', () => {
  it('removes one aircraft at the position indicated by the die value', () => {
    let state = placing({ pilot: [2, 1, 3, 4], copilot: [1, 5, 6, 3], position: 2 });
    state = place(state, 'pilot', 0, 'radio-pilot'); // 2 → one space ahead (pos 3, two planes)
    expect(state.planes[3]).toBe(1);

    state.turn = 'copilot';
    state = place(state, 'copilot', 0, 'radio-copilot-1'); // 1 → current position (pos 2, one plane)
    expect(state.planes[2]).toBe(0);
  });

  it('has no effect when the target space is empty or beyond the airport', () => {
    let state = placing({ pilot: [1, 6, 3, 4], copilot: [6, 5, 4, 3], position: 2 });
    state = place(state, 'pilot', 0, 'radio-pilot'); // 1 → current pos 2 (1 plane)
    expect(state.planes[2]).toBe(0);
    state.planes[2] = 1; // put it back to test an empty/beyond target separately
    state.planes[4] = 0;
    state.turn = 'copilot';
    state = place(state, 'copilot', 1, 'radio-copilot-1'); // 5 → pos 6 airport (2 planes)
    expect(state.planes[6]).toBe(1);
    state.turn = 'copilot';
    state = place(state, 'copilot', 2, 'radio-copilot-2'); // 4 → pos 5 (3 planes)
    expect(state.planes[5]).toBe(2);
  });

  it('can clear aircraft at the airport when in range', () => {
    let state = placing({ pilot: [1, 6, 3, 4], copilot: [6, 5, 4, 3], position: 1 });
    state = place(state, 'pilot', 1, 'radio-pilot'); // 6 from pos 1 → airport pos 6
    expect(state.planes[6]).toBe(1);
    expect(state.planes[5]).toBe(3);
  });
});

describe('coffee, concentration and modifiers', () => {
  it('adds coffee on concentration up to a maximum of three', () => {
    let state = placing({ pilot: [1, 2, 3, 4], copilot: [5, 4, 3, 2], coffee: 2 });
    state = place(state, 'pilot', 0, 'concentration-0');
    expect(state.coffee).toBe(3);
    state.turn = 'copilot';
    state = place(state, 'copilot', 0, 'concentration-1');
    expect(state.coffee).toBe(3);
    expect(state.concentration[1]?.value).toBe(5);
  });

  it('spends coffee to adjust a die and applies the adjusted value to the action', () => {
    let state = placing({ pilot: [1, 3, 4, 5], copilot: [5, 4, 3, 2], coffee: 2, position: 2 });
    expect(canPlaceTarget(state, 'pilot', 1, 'radio-pilot')).toBe(true);
    // Modify a 3 into a 1 to clear the current position's aircraft via Radio.
    state = place(state, 'pilot', 1, 'radio-pilot', -2);
    expect(state.coffee).toBe(0);
    expect(state.radioPilot?.value).toBe(1);
    expect(state.planes[2]).toBe(0);
  });

  it('rejects overspending, out-of-range results, and wrong adjusted values', () => {
    const state = placing({ pilot: [6, 1, 2, 3], coffee: 1 });
    expect(getPlacementError(state, 'pilot', 0, 'gear-2', 1)).toMatch(/between 1 and 6/);
    expect(getPlacementError(state, 'pilot', 0, 'gear-0', 0)).toMatch(/needs a 1 or 2/);
    state.coffee = 0;
    expect(getPlacementError(state, 'pilot', 1, 'gear-0', 1)).toMatch(/Not enough coffee/);
    const withCoffee = placing({ pilot: [1, 2, 3, 4], coffee: 1 });
    expect(getPlacementError(withCoffee, 'pilot', 0, 'brake-0', 1)).toBeNull();
    expect(getPlacementError(withCoffee, 'pilot', 0, 'brake-0', -1)).toMatch(/between 1 and 6/);
  });

  it('previews modified placements without mutating state', () => {
    const state = placing({ pilot: [1, 2, 3, 4], coffee: 1, position: 2 });
    const preview = previewPlacement(state, 'pilot', 0, 'brake-0', 1);
    expect(preview.ok).toBe(true);
    expect(preview.finalValue).toBe(2);
    expect(preview.notes.join(' ')).toMatch(/Brake strength/);
    expect(state.hands.pilot.dice[0]).toBe(1);
    expect(state.coffee).toBe(1);
  });
});

describe('rerolls', () => {
  it('spends a token to let both players reroll remaining dice once', () => {
    let state = placing({ pilot: [1, 2, 3, 4], copilot: [6, 5, 4, 3], rerolls: 1 });
    state = applyAction(
      state,
      { type: 'REROLL', seat: 'pilot', slots: [0, 1], spend: true },
      fixedRng([6, 6]),
    );
    expect(state.rerolls).toBe(0);
    expect(state.hands.pilot.dice).toEqual([6, 6, 3, 4]);
    expect(state.rerollRights).toEqual({ pilot: 0, copilot: 1 });
    // The Co-pilot can use the granted reroll without spending another token.
    state = applyAction(state, { type: 'REROLL', seat: 'copilot', slots: [3] }, fixedRng([1]));
    expect(state.hands.copilot.dice).toEqual([6, 5, 4, 1]);
    expect(state.rerollRights).toEqual({ pilot: 0, copilot: 0 });
    expect(() =>
      applyAction(state, { type: 'REROLL', seat: 'copilot', slots: [0] }, fixedRng([2])),
    ).toThrow(/No reroll available/);
  });

  it('cannot reroll placed dice or use a token when none remain', () => {
    const state = placing({ pilot: [1, null, 3, 4], copilot: [6, 5, 4, 3], rerolls: 0 });
    expect(() =>
      applyAction(state, { type: 'REROLL', seat: 'pilot', slots: [0], spend: true }, fixedRng([2])),
    ).toThrow(/No reroll tokens/);
    state.rerollRights.pilot = 1;
    expect(() =>
      applyAction(state, { type: 'REROLL', seat: 'pilot', slots: [1] }, fixedRng([2])),
    ).toThrow(/Placed dice/);
    expect(() =>
      applyAction(state, { type: 'REROLL', seat: 'pilot', slots: [] }, fixedRng([2])),
    ).toThrow(/at least one die/);
  });
});

describe('round flow', () => {
  /**
   * Play one complete round with the first two dice of each hand on axis and
   * engines, then radios and focus spaces. Plan arrays are in placement order.
   */
  function playRound(state: GameState, plan: { pilot: DieValue[]; copilot: DieValue[] }): GameState {
    let s = structuredClone(state);
    s.phase = 'placing';
    s.turn = firstPlayerForRound(s.round);
    s.hands.pilot = { rolled: true, dice: [...plan.pilot] };
    s.hands.copilot = { rolled: true, dice: [...plan.copilot] };
    s.axisDice = { pilot: null, copilot: null };
    s.engineDice = { pilot: null, copilot: null };
    s.radioPilot = null;
    s.radioCopilot = [null, null];
    s.concentration = [null, null, null];
    s.placementCount = 0;
    s.rerollRights = { pilot: 0, copilot: 0 };

    const targets: Record<Seat, TargetId[]> = {
      pilot: ['axis-pilot', 'engine-pilot', 'radio-pilot', 'concentration-0'],
      copilot: ['axis-copilot', 'engine-copilot', 'radio-copilot-1', 'concentration-1'],
    };
    const first = firstPlayerForRound(s.round);
    const second: Seat = first === 'pilot' ? 'copilot' : 'pilot';
    for (let turn = 0; turn < 4; turn += 1) {
      for (const seat of [first, second]) {
        s = placeFirst(s, seat, targets[seat][turn]);
        if (s.status !== 'playing') return s;
      }
    }
    return s;
  }

  it('ends a round, descends 1,000 ft, clears round stations and keeps permanent systems', () => {
    let base = createGame();
    base.gear[0] = { value: 1, seat: 'pilot' };
    base.blueMarker2 = 11;
    const state = playRound(base, {
      // Pilot starts: axis 1/1, engines 1+5=6 → advance 1, radio 2, focus 3.
      pilot: [1, 1, 2, 3],
      copilot: [1, 5, 4, 5],
    });
    expect(state.status).toBe('playing');
    expect(state.round).toBe(2);
    expect(state.altitudeIndex).toBe(1);
    expect(state.position).toBe(1);
    expect(state.axis).toBe(0);
    expect(state.phase).toBe('rolling');
    expect(state.turn).toBeNull();
    expect(state.hands.pilot.rolled).toBe(false);
    expect(state.axisDice.pilot).toBeNull();
    expect(state.engineDice.copilot).toBeNull();
    expect(state.radioPilot).toBeNull();
    expect(state.concentration.every((die) => die === null)).toBe(true);
    expect(state.gear[0]?.value).toBe(1); // permanent systems survive
    expect(state.blueMarker2).toBe(11);
    expect(state.rerollRights).toEqual({ pilot: 0, copilot: 0 });
    expect(state.log.some((entry) => entry.text.includes('5,000 ft'))).toBe(true);
  });

  it('collects the second reroll token when reaching 2,000 ft', () => {
    let state = createGame();
    state.round = 4;
    state.altitudeIndex = 3;
    state.rerolls = 0;
    const next = playRound(state, { pilot: [1, 1, 2, 3], copilot: [1, 3, 1, 5] });
    expect(next.status).toBe('playing');
    expect(next.round).toBe(5);
    expect(next.altitudeIndex).toBe(4);
    expect(next.position).toBe(0);
    expect(next.rerolls).toBe(1);
    expect(next.log.some((entry) => entry.text.includes('Reroll token collected at 2,000 ft'))).toBe(true);
  });

  it('loses when mandatory axis or engine stations are missing after eight dice', () => {
    const s0 = placing({ pilot: [1, 1, 1, 1], copilot: [1, 1, 1, 1] });
    let s = s0;
    const pilotTargets: TargetId[] = ['axis-pilot', 'radio-pilot', 'concentration-0', 'concentration-2'];
    const copilotTargets: TargetId[] = [
      'axis-copilot',
      'radio-copilot-1',
      'radio-copilot-2',
      'concentration-1',
    ];
    for (let i = 0; i < 4; i += 1) {
      s = placeFirst(s, 'pilot', pilotTargets[i]);
      s = placeFirst(s, 'copilot', copilotTargets[i]);
    }
    expect(s.status).toBe('lost');
    expect(s.lossCode).toBe('MANDATORY');
    expect(s.lossDetail).toContain('Engines');
    expect(s.log.at(-1)?.text).toMatch(/Mandatory stations unstaffed/);
  });

  it('loses by crash landing if 0 ft is reached before the airport', () => {
    const state = createGame();
    state.round = 6;
    state.altitudeIndex = 5;
    state.position = 3;
    const next = playRound(state, { pilot: [1, 1, 2, 3], copilot: [1, 3, 1, 2] });
    expect(next.status).toBe('lost');
    expect(next.lossCode).toBe('MISSED_AIRPORT');
    expect(next.phase).toBe('gameOver');
  });
});

describe('final round and landing checklist', () => {
  function finalRound(
    options: {
      planes?: number[];
      gearDone?: boolean;
      flapsDone?: boolean;
      axis?: number;
      brakeCount?: number;
    } = {},
  ): GameState {
    const s = placing({
      round: 7,
      altitudeIndex: 6,
      position: 6,
      // Axis, engine, radio, focus values in placement order.
      pilot: [1, 1, 2, 3],
      copilot: [1, 3, 5, 6],
    });
    s.planes = [...(options.planes ?? [0, 0, 0, 0, 0, 0, 0])];
    const gearValues: DieValue[] = [1, 3, 5];
    s.gear = s.gear.map((_, i) =>
      (options.gearDone ?? true) ? { value: gearValues[i] as DieValue, seat: 'pilot' } : null,
    );
    const flapValues: DieValue[] = [1, 2, 4, 5];
    s.flaps = s.flaps.map((_, i) =>
      (options.flapsDone ?? true) ? { value: flapValues[i] as DieValue, seat: 'copilot' } : null,
    );
    const brakeValues: DieValue[] = [2, 4, 6];
    s.brakes = s.brakes.map((_, i) =>
      i < (options.brakeCount ?? 2) ? { value: brakeValues[i] as DieValue, seat: 'pilot' } : null,
    );
    s.brakeCount = options.brakeCount ?? 2;
    s.blueMarker2 = 9 + 2 * s.gear.filter(Boolean).length;
    s.orangeMarker2 = 17 + 2 * s.flaps.filter(Boolean).length;
    s.axis = options.axis ?? 0;
    return s;
  }

  /** Finish round 7: Pilot starts; axis, engine, radio, focus in that order. */
  function finish(state: GameState, pilotDice: DieValue[], copilotDice: DieValue[]): GameState {
    let s = structuredClone(state);
    s.phase = 'placing';
    s.placementCount = 0;
    s.turn = firstPlayerForRound(s.round);
    s.hands.pilot = { rolled: true, dice: [...pilotDice] };
    s.hands.copilot = { rolled: true, dice: [...copilotDice] };
    s.axisDice = { pilot: null, copilot: null };
    s.engineDice = { pilot: null, copilot: null };
    s.radioPilot = null;
    s.radioCopilot = [null, null];
    s.concentration = [null, null, null];

    const targets: Record<Seat, TargetId[]> = {
      pilot: ['axis-pilot', 'engine-pilot', 'radio-pilot', 'concentration-0'],
      copilot: ['axis-copilot', 'engine-copilot', 'radio-copilot-1', 'concentration-1'],
    };
    for (let i = 0; i < 4; i += 1) {
      s = placeFirst(s, 'pilot', targets.pilot[i]);
      if (s.status !== 'playing') return s;
      s = placeFirst(s, 'copilot', targets.copilot[i]);
      if (s.status !== 'playing') return s;
    }
    return s;
  }

  it('wins with no traffic, all gear and flaps deployed, wings level and speed below brakes', () => {
    const s = finish(finalRound({ brakeCount: 2 }), [1, 1, 2, 3], [1, 3, 5, 6]);
    // speed 4 < brake 4.5, axis 1-1 = level, all switches green, no traffic
    expect(s.status).toBe('won');
    expect(s.phase).toBe('gameOver');
    expect(s.winChecklist).toEqual({ planes: true, gearFlaps: true, axis: true, brakes: true });
    expect(s.log.at(-1)?.text).toMatch(/Smooth landing at YUL/);
  });

  it('loses immediately when speed is not below the brake strength', () => {
    const s = finish(finalRound({ brakeCount: 2 }), [1, 6, 2, 3], [1, 6, 5, 6]);
    // axis 1-1 = level; engines 6+6=12 vs brake 4.5 → too fast
    expect(s.status).toBe('lost');
    expect(s.lossCode).toBe('TOO_FAST');
    expect(s.phase).toBe('gameOver');
  });

  it('fails the checklist for leftover traffic, dark gear or flaps, or tilted wings', () => {
    const traffic = finish(
      finalRound({ planes: [0, 0, 0, 0, 0, 1, 0] }),
      [1, 1, 2, 3],
      [1, 3, 5, 6],
    );
    expect(traffic.status).toBe('lost');
    expect(traffic.lossCode).toBe('LANDING_CHECKLIST');
    expect(traffic.winChecklist?.planes).toBe(false);
    expect(traffic.winChecklist?.gearFlaps).toBe(true);
    expect(traffic.lossDetail).toMatch(/aircraft/);

    const gear = finish(finalRound({ gearDone: false }), [1, 1, 2, 3], [1, 3, 5, 6]);
    expect(gear.lossCode).toBe('LANDING_CHECKLIST');
    expect(gear.winChecklist?.gearFlaps).toBe(false);
    expect(gear.lossDetail).toMatch(/landing gear/);

    const flaps = finish(finalRound({ flapsDone: false }), [1, 1, 2, 3], [1, 3, 5, 6]);
    expect(flaps.winChecklist?.gearFlaps).toBe(false);
    expect(flaps.lossDetail).toMatch(/flap/);

    // Axis starts +1; dice 2 vs 1 add +1 → axis +2, no spin but not level.
    const tilted = finish(finalRound({ axis: 1 }), [2, 1, 2, 3], [1, 3, 5, 6]);
    expect(tilted.lossCode).toBe('LANDING_CHECKLIST');
    expect(tilted.winChecklist?.axis).toBe(false);
    expect(tilted.lossDetail).toMatch(/wings/);
  });

  it('allows one brake (strength 2.5) to stop speed 2, but no brakes fail even speed 2', () => {
    const oneBrake = finish(finalRound({ brakeCount: 1 }), [1, 1, 2, 3], [1, 1, 5, 6]);
    expect(oneBrake.status).toBe('won');

    const noBrakes = finish(finalRound({ brakeCount: 0 }), [1, 1, 2, 3], [1, 1, 5, 6]);
    expect(noBrakes.status).toBe('lost');
    expect(noBrakes.lossCode).toBe('TOO_FAST');
  });
});

describe('available target helpers', () => {
  it('offers only legal stations for the selected die and highlights coffee-enabled ones', () => {
    let state = placing({ pilot: [1, 2, 3, 4], coffee: 1 });
    const options = getPlayableTargets(state, 'pilot', 0);
    expect(options).toContain('radio-pilot');
    expect(options).toContain('concentration-0');
    expect(options).toContain('brake-0'); // 1 + 1 coffee = 2
    expect(options).not.toContain('gear-1');

    state = place(state, 'pilot', 0, 'concentration-0');
    expect(state.coffee).toBe(2);
    expect(getPlayableTargets(state, 'pilot', 1)).toEqual([]);
  });
});
