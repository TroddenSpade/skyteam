import {
  SPACE_DEFS,
  isSeat,
  isTargetId,
  otherSeat,
  seatName,
  targetTitle,
} from './spaces';
import type {
  DieValue,
  GameAction,
  GameState,
  Hand,
  LogTone,
  LossCode,
  PlacedDie,
  Rng,
  Seat,
  TargetId,
  WinChecklist,
} from './types';

export class GameRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GameRuleError';
  }
}

/** Printed traffic icons on the YUL approach track, start position → airport. */
export const TRAFFIC: readonly number[] = [0, 0, 1, 2, 1, 3, 2];
export const AIRPORT_POSITION = 6;
export const TOTAL_ROUNDS = 7;
export const AXIS_LIMIT = 2;

/** Altitude track steps, top of play (6,000 ft) → final approach (0 ft). */
export const ALTITUDE_FEET: readonly number[] = [6000, 5000, 4000, 3000, 2000, 1000, 0];
export const ALTITUDE_LABELS: readonly string[] = [
  '6,000 ft',
  '5,000 ft',
  '4,000 ft',
  '3,000 ft',
  '2,000 ft',
  '1,000 ft',
  '0 ft',
];

/** Reroll tokens are printed on the 6,000 ft and 2,000 ft altitude spaces. */
export const REROLL_ALTITUDE_INDICES: readonly number[] = [0, 4];

/** Red brake marker strength, doubled: 1.5 (none), 2.5, 4.5, 6.5. */
export const BRAKE_STRENGTH2: readonly number[] = [3, 5, 9, 13];
export const BRAKE_STRENGTH_LABELS: readonly string[] = ['1.5', '2.5', '4.5', '6.5'];

interface CryptoLike {
  getRandomValues<T extends ArrayBufferView>(array: T): T;
}

export function defaultRng(): Rng {
  return () => {
    const buffer = new Uint32Array(1);
    (globalThis as unknown as { crypto: CryptoLike }).crypto.getRandomValues(buffer);
    return buffer[0] / 4294967296;
  };
}

export function rollDie(rng: Rng): DieValue {
  const value = Math.floor(rng() * 6) + 1;
  return Math.min(6, Math.max(1, value)) as DieValue;
}

export function makeHand(): Hand {
  return { rolled: false, dice: [null, null, null, null] };
}

export function firstPlayerForRound(round: number): Seat {
  return round % 2 === 1 ? 'pilot' : 'copilot';
}

export function altitudeFeet(altitudeIndex: number): number {
  return ALTITUDE_FEET[Math.max(0, Math.min(6, altitudeIndex))] ?? 0;
}

export function altitudeLabel(altitudeIndex: number): string {
  return ALTITUDE_LABELS[Math.max(0, Math.min(6, altitudeIndex))] ?? '0 ft';
}

export function isFinalRound(state: Pick<GameState, 'round' | 'altitudeIndex'>): boolean {
  return state.round >= TOTAL_ROUNDS || state.altitudeIndex >= 6;
}

export function speedThresholds(state: Pick<GameState, 'blueMarker2' | 'orangeMarker2'>): {
  blue2: number;
  orange2: number;
} {
  return { blue2: state.blueMarker2, orange2: state.orangeMarker2 };
}

/** Format a doubled marker value, e.g. 9 → "4.5", 10 → "5". */
export function formatHalf(value2: number): string {
  return value2 % 2 === 0 ? String(value2 / 2) : `${Math.floor(value2 / 2)}.5`;
}

export function brakeStrength2(state: Pick<GameState, 'brakeCount'>): number {
  return BRAKE_STRENGTH2[Math.max(0, Math.min(3, state.brakeCount))] ?? 3;
}

export function brakeStrengthLabel(state: Pick<GameState, 'brakeCount'>): string {
  return formatHalf(brakeStrength2(state));
}

export interface EngineForecast {
  speed: number;
  final: boolean;
  /** Spaces the aircraft will advance (non-final rounds). */
  advance: 0 | 1 | 2;
  /** Whether the speed stops in time for the brakes (final round). */
  brakeSafe: boolean;
  blue2: number;
  orange2: number;
  brake2: number;
}

export function forecastEngine(state: GameState, speed: number): EngineForecast {
  const final = isFinalRound(state);
  const { blue2, orange2 } = speedThresholds(state);
  const brake2 = brakeStrength2(state);
  const doubled = speed * 2;
  const advance: 0 | 1 | 2 = doubled < blue2 ? 0 : doubled > orange2 ? 2 : 1;
  return {
    speed,
    final,
    advance,
    brakeSafe: doubled < brake2,
    blue2,
    orange2,
    brake2,
  };
}

export function getSpaceDie(state: GameState, target: TargetId): PlacedDie | null {
  const space = SPACE_DEFS[target];
  switch (space.kind) {
    case 'axis':
      return state.axisDice[space.owner as Seat];
    case 'engine':
      return state.engineDice[space.owner as Seat];
    case 'radio':
      if (space.owner === 'pilot') return state.radioPilot;
      return state.radioCopilot[space.index] ?? null;
    case 'gear':
      return state.gear[space.index] ?? null;
    case 'flap':
      return state.flaps[space.index] ?? null;
    case 'brake':
      return state.brakes[space.index] ?? null;
    case 'concentration':
      return state.concentration[space.index] ?? null;
  }
}

export function getRemainingDice(state: Pick<GameState, 'hands'>, seat: Seat): DieValue[] {
  return state.hands[seat].dice.filter((d): d is DieValue => d !== null);
}

function addLog(state: GameState, tone: LogTone, text: string): void {
  state.log.push({ id: state.nextLogId, round: state.round, tone, text });
  state.nextLogId += 1;
  if (state.log.length > 80) {
    state.log.splice(0, state.log.length - 80);
  }
}

function toneFor(seat: Seat): LogTone {
  return seat === 'pilot' ? 'pilot' : 'copilot';
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

export function createGame(): GameState {
  const state: GameState = {
    round: 1,
    altitudeIndex: 0,
    position: 0,
    planes: [...TRAFFIC],
    axis: 0,
    blueMarker2: 9,
    orangeMarker2: 17,
    brakeCount: 0,
    coffee: 0,
    rerolls: 1, // the reroll token on the 6,000 ft space is collected at round start
    rerollRights: { pilot: 0, copilot: 0 },
    phase: 'rolling',
    status: 'playing',
    lossCode: null,
    lossTitle: null,
    lossDetail: null,
    winChecklist: null,
    placementCount: 0,
    turn: null,
    hands: { pilot: makeHand(), copilot: makeHand() },
    axisDice: { pilot: null, copilot: null },
    engineDice: { pilot: null, copilot: null },
    radioPilot: null,
    radioCopilot: [null, null],
    gear: [null, null, null],
    flaps: [null, null, null, null],
    brakes: [null, null, null],
    concentration: [null, null, null],
    log: [],
    nextLogId: 1,
  };
  addLog(state, 'info', 'Round 1 · 6,000 ft · Pilot has the controls first.');
  addLog(state, 'info', 'Reroll token collected at 6,000 ft.');
  return state;
}

function lose(state: GameState, code: LossCode, title: string, detail: string): void {
  state.status = 'lost';
  state.phase = 'gameOver';
  state.turn = null;
  state.lossCode = code;
  state.lossTitle = title;
  state.lossDetail = detail;
  addLog(state, 'bad', `${title}. ${detail}`);
}

function win(state: GameState, checklist: WinChecklist): void {
  state.status = 'won';
  state.phase = 'gameOver';
  state.turn = null;
  state.lossCode = null;
  state.lossTitle = null;
  state.lossDetail = null;
  state.winChecklist = checklist;
  addLog(state, 'good', 'Smooth landing at YUL. The passengers burst into applause!');
}

function describeSpace(target: TargetId): string {
  const def = SPACE_DEFS[target];
  if (def.kind === 'concentration') return 'Concentration';
  return def.title;
}

function getSpaceOccupied(state: GameState, target: TargetId): boolean {
  return getSpaceDie(state, target) !== null;
}

function ownerError(space = ''): string {
  return space ? `Only the Pilot can use ${space}.` : 'That station belongs to the other pilot.';
}

function valueRequirement(def: (typeof SPACE_DEFS)[TargetId]): string {
  if (!def.values) return '';
  if (def.values.length === 1) return `needs a ${def.values[0]}`;
  return `needs a ${def.values[0]} or ${def.values[1]}`;
}

/**
 * Validate one die placement. Returns a player-friendly error, or null when legal.
 * This is used by both the authoritative server and the UI preview.
 */
export function getPlacementError(
  state: GameState,
  seat: Seat,
  dieIndex: number,
  target: TargetId,
  modifier = 0,
): string | null {
  if (state.status !== 'playing' || state.phase === 'gameOver') return 'This flight is already over.';
  if (state.phase !== 'placing' || state.turn === null) return 'Roll the dice before placing.';
  if (state.turn !== seat) return "It's not your turn.";
  if (!isTargetId(target)) return 'Unknown station.';
  if (!Number.isInteger(dieIndex) || dieIndex < 0 || dieIndex > 3) return 'Pick one of your dice.';
  const hand = state.hands[seat];
  if (!hand.rolled) return 'Roll your dice first.';
  const raw = hand.dice[dieIndex];
  if (raw === null || raw === undefined) return 'That die has already been placed.';

  const def = SPACE_DEFS[target];
  if (def.owner !== 'shared' && def.owner !== seat) {
    return def.owner === 'pilot'
      ? ownerError(def.kind === 'gear' || def.kind === 'brake' ? def.title.replace(/\s[\d/]+$/, '') : '')
      : 'Only the Co-pilot can use that station.';
  }
  if (getSpaceOccupied(state, target)) return 'That space is already occupied.';

  if (def.kind === 'flap') {
    const next = state.flaps.findIndex((die) => die === null);
    if (next === -1) return 'All flaps are already deployed.';
    if (def.index !== next) return 'Deploy Flaps in order, from top to bottom.';
  }
  if (def.kind === 'brake') {
    const next = state.brakes.findIndex((die) => die === null);
    if (next === -1) return 'All brakes are already deployed.';
    if (def.index !== next) return 'Deploy Brakes in order: 2, then 4, then 6.';
  }

  if (!Number.isInteger(modifier)) return 'Invalid coffee modifier.';
  if (Math.abs(modifier) > state.coffee) return 'Not enough coffee tokens.';
  const value = raw + modifier;
  if (value < 1 || value > 6) return 'A die must stay between 1 and 6.';
  if (def.values && !(def.values as readonly number[]).includes(value)) {
    return `${def.title} ${valueRequirement(def)}.`;
  }
  return null;
}

export interface ModifierRange {
  min: number;
  max: number;
}

/** Coffee modifiers that keep a die inside 1..6 and are affordable right now. */
export function getModifierRange(
  state: Pick<GameState, 'coffee'>,
  die: DieValue,
): ModifierRange {
  return {
    min: Math.max(-state.coffee, 1 - die),
    max: Math.min(state.coffee, 6 - die),
  };
}

/** True when at least one affordable coffee modifier makes this placement legal. */
export function canPlaceTarget(
  state: GameState,
  seat: Seat,
  dieIndex: number,
  target: TargetId,
): boolean {
  if (getPlacementError(state, seat, dieIndex, target, 0) === null) return true;
  const hand = state.hands[seat];
  const die = hand.dice[dieIndex];
  if (!die) return false;
  // Coffee can only bridge a number constraint, so quickly skip stations that
  // are invalid for non-number reasons.
  const { min, max } = getModifierRange(state, die);
  for (let modifier = min; modifier <= max; modifier += 1) {
    if (modifier !== 0 && getPlacementError(state, seat, dieIndex, target, modifier) === null) {
      return true;
    }
  }
  return false;
}

export interface PlacementPreview {
  ok: boolean;
  reason: string | null;
  finalValue: number | null;
  notes: string[];
  willLose: boolean;
}

/**
 * Dry-run a placement for the confirmation panel. Dice are never consumed and
 * the input state is left untouched.
 */
export function previewPlacement(
  state: GameState,
  seat: Seat,
  dieIndex: number,
  target: TargetId,
  modifier = 0,
): PlacementPreview {
  const hand = state.hands[seat];
  const raw = hand.dice[dieIndex];
  const error = getPlacementError(state, seat, dieIndex, target, modifier);
  if (error) {
    return { ok: false, reason: error, finalValue: null, notes: [], willLose: false };
  }
  try {
    const next = applyAction(state, {
      type: 'PLACE_DIE',
      seat,
      dieIndex,
      target,
      modifier,
    });
    const notes = next.log.filter((entry) => entry.id >= state.nextLogId).map((entry) => entry.text);
    return {
      ok: true,
      reason: null,
      finalValue: (raw as number) + modifier,
      notes,
      willLose: next.status === 'lost' && state.status === 'playing',
    };
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : 'Illegal placement.',
      finalValue: null,
      notes: [],
      willLose: false,
    };
  }
}

function resolveRadio(state: GameState, seat: Seat, value: DieValue): void {
  const offset = value - 1;
  const targetPosition = state.position + offset;
  const place = offset === 0 ? 'the current position' : `${plural(offset, 'space')} ahead`;
  if (targetPosition > AIRPORT_POSITION) {
    addLog(state, toneFor(seat), `Radio call at ${place}: nothing on the scope.`);
    return;
  }
  if (state.planes[targetPosition] > 0) {
    state.planes[targetPosition] -= 1;
    addLog(state, 'good', `Radio call cleared 1 aircraft at ${place}.`);
  } else {
    addLog(state, toneFor(seat), `Radio call at ${place}: no aircraft there.`);
  }
}

function resolveAxis(state: GameState): void {
  const pilotDie = state.axisDice.pilot;
  const copilotDie = state.axisDice.copilot;
  if (!pilotDie || !copilotDie) return;
  const diff = pilotDie.value - copilotDie.value;
  if (diff === 0) {
    addLog(state, 'info', `Axis: both dice show ${pilotDie.value}. Wings stay level.`);
    return;
  }
  const toward: Seat = diff > 0 ? 'pilot' : 'copilot';
  const before = state.axis;
  state.axis += diff;
  if (Math.abs(state.axis) > AXIS_LIMIT) {
    state.axis = Math.sign(state.axis) * 3;
    addLog(
      state,
      'bad',
      `Axis swings ${Math.abs(diff)} ${plural(Math.abs(diff), 'mark')} toward ${seatName(toward)}.`,
    );
    lose(
      state,
      'SPIN',
      'The airplane goes into a spin',
      `The axis was ${before > 0 ? `${before} toward Pilot` : before < 0 ? `${-before} toward Co-pilot` : 'level'}, then a ${Math.abs(diff)}-mark swing toward ${seatName(toward)} passed the red X.`,
    );
    return;
  }
  addLog(
    state,
    'info',
    `Axis tilts ${Math.abs(diff)} ${plural(Math.abs(diff), 'mark')} toward ${seatName(toward)} (axis ${state.axis > 0 ? '+' : ''}${state.axis}).`,
  );
}

function resolveEngines(state: GameState): void {
  const pilotDie = state.engineDice.pilot;
  const copilotDie = state.engineDice.copilot;
  if (!pilotDie || !copilotDie) return;
  const speed = pilotDie.value + copilotDie.value;
  const forecast = forecastEngine(state, speed);

  if (forecast.final) {
    if (!forecast.brakeSafe) {
      lose(
        state,
        'TOO_FAST',
        'Too fast for the brakes',
        `Engine total ${speed} is not below the brake strength of ${formatHalf(forecast.brake2)}.`,
      );
      return;
    }
    addLog(
      state,
      'good',
      `Engines total ${speed} vs brake strength ${formatHalf(forecast.brake2)}: within limits.`,
    );
    return;
  }

  if (forecast.advance === 0) {
    addLog(
      state,
      'info',
      `Engines total ${speed}: below the ${formatHalf(forecast.blue2)} marker. Hold position.`,
    );
    return;
  }

  addLog(
    state,
    forecast.advance === 2 ? 'bad' : 'info',
    `Engines total ${speed}: ${
      forecast.advance === 2
        ? `above the ${formatHalf(forecast.orange2)} marker. Advance 2 spaces.`
        : `within the ${formatHalf(forecast.blue2)}–${formatHalf(forecast.orange2)} band. Advance 1 space.`
    }`,
  );

  for (let step = 0; step < forecast.advance; step += 1) {
    if (state.position >= AIRPORT_POSITION) {
      lose(
        state,
        'OVERSHOOT',
        'Overshot the airport',
        'The airport is at the current position and the aircraft had to advance.',
      );
      return;
    }
    if (state.planes[state.position] > 0) {
      lose(
        state,
        'COLLISION',
        'Collision on the approach',
        'There are aircraft at the current position and the aircraft had to advance.',
      );
      return;
    }
    state.position += 1;
  }

  addLog(
    state,
    state.position === AIRPORT_POSITION ? 'good' : 'info',
    state.position === AIRPORT_POSITION
      ? 'Aircraft reaches the airport. Holding pattern if time remains.'
      : `Aircraft advances to ${state.position} of 6 toward YUL.`,
  );
}

function deployGear(state: GameState, seat: Seat, index: number, placed: PlacedDie): void {
  state.gear[index] = placed;
  state.blueMarker2 += 2;
  addLog(
    state,
    'good',
    `${seatName(seat)} deployed ${SPACE_DEFS[`gear-${index}` as TargetId].title}. Blue speed marker → ${formatHalf(state.blueMarker2)}.`,
  );
}

function deployFlap(state: GameState, seat: Seat, index: number, placed: PlacedDie): void {
  state.flaps[index] = placed;
  state.orangeMarker2 += 2;
  addLog(
    state,
    'good',
    `${seatName(seat)} deployed ${SPACE_DEFS[`flap-${index}` as TargetId].title}. Orange speed marker → ${formatHalf(state.orangeMarker2)}.`,
  );
}

function deployBrake(state: GameState, seat: Seat, index: number, placed: PlacedDie): void {
  state.brakes[index] = placed;
  state.brakeCount += 1;
  addLog(
    state,
    'good',
    `${seatName(seat)} deployed ${SPACE_DEFS[`brake-${index}` as TargetId].title}. Brake strength → ${brakeStrengthLabel(state)}.`,
  );
}

function resolveConcentration(
  state: GameState,
  seat: Seat,
  index: number,
  placed: PlacedDie,
): void {
  state.concentration[index] = placed;
  if (state.coffee < 3) {
    state.coffee += 1;
    addLog(state, toneFor(seat), `${seatName(seat)} focused and brewed a coffee. Supply: ${state.coffee}/3.`);
  } else {
    addLog(state, toneFor(seat), `${seatName(seat)} focused, but the coffee supply is full.`);
  }
}

function resetRoundBoard(state: GameState): void {
  state.axisDice = { pilot: null, copilot: null };
  state.engineDice = { pilot: null, copilot: null };
  state.radioPilot = null;
  state.radioCopilot = [null, null];
  state.concentration = [null, null, null];
  // Permanent aircraft systems (gear, flaps, brakes) and the axis stay as they are.
  state.hands = { pilot: makeHand(), copilot: makeHand() };
  state.rerollRights = { pilot: 0, copilot: 0 };
  state.placementCount = 0;
  state.turn = null;
}

function finishRound(state: GameState): void {
  const missing: string[] = [];
  if (!state.axisDice.pilot) missing.push('Pilot die on the Axis');
  if (!state.axisDice.copilot) missing.push('Co-pilot die on the Axis');
  if (!state.engineDice.pilot) missing.push('Pilot die on the Engines');
  if (!state.engineDice.copilot) missing.push('Co-pilot die on the Engines');
  if (missing.length > 0) {
    lose(
      state,
      'MANDATORY',
      'Mandatory stations unstaffed',
      `At the end of the round: missing ${missing.join(', ')}.`,
    );
    return;
  }

  if (!isFinalRound(state)) {
    const previousRound = state.round;
    const nextAltitude = state.altitudeIndex + 1;
    state.round = nextAltitude + 1;
    state.altitudeIndex = nextAltitude;
    resetRoundBoard(state);
    state.phase = 'rolling';

    if (nextAltitude >= 6) {
      if (state.position === AIRPORT_POSITION) {
        addLog(
          state,
          'good',
          `Round ${previousRound} complete. Touchdown altitude reached with the airport in sight — final round begins.`,
        );
        addLog(state, 'info', 'Final round · 0 ft · Pilot has the controls first.');
      } else {
        lose(
          state,
          'MISSED_AIRPORT',
          'Crash landed before reaching the airport',
          `Altitude reached 0 ft while the airport was still ${AIRPORT_POSITION - state.position} ${plural(AIRPORT_POSITION - state.position, 'space')} ahead.`,
        );
      }
      return;
    }

    if (REROLL_ALTITUDE_INDICES.includes(nextAltitude)) {
      state.rerolls += 1;
    }
    addLog(state, 'good', `Round ${previousRound} complete. Descending to ${altitudeLabel(nextAltitude)}.`);
    addLog(
      state,
      'info',
      `Round ${state.round} · ${altitudeLabel(state.altitudeIndex)} · ${seatName(firstPlayerForRound(state.round))} has the controls first.`,
    );
    if (REROLL_ALTITUDE_INDICES.includes(nextAltitude)) {
      addLog(state, 'info', `Reroll token collected at ${altitudeLabel(nextAltitude)}.`);
    }
    return;
  }

  // Final round is over — evaluate the four landing conditions.
  const planesLeft = state.planes.reduce((sum, count) => sum + count, 0);
  const gearLeft = state.gear.filter((die) => die === null).length;
  const flapsLeft = state.flaps.filter((die) => die === null).length;
  const checklist: WinChecklist = {
    planes: planesLeft === 0,
    gearFlaps: gearLeft === 0 && flapsLeft === 0,
    axis: state.axis === 0,
    brakes: true, // engine totals were already checked against the red brake marker
  };
  state.winChecklist = checklist;

  const notes: string[] = [];
  if (!checklist.planes) notes.push(`${plural(planesLeft, 'aircraft')} still on the approach`);
  if (!checklist.gearFlaps) {
    if (gearLeft > 0) notes.push(`${gearLeft} landing gear ${gearLeft === 1 ? 'switch' : 'switches'} still dark`);
    if (flapsLeft > 0) notes.push(`${flapsLeft} flap ${flapsLeft === 1 ? 'switch' : 'switches'} still dark`);
  }
  if (!checklist.axis) {
    notes.push(
      `wings are not level (axis ${Math.abs(state.axis)} toward ${state.axis > 0 ? 'Pilot' : 'Co-pilot'})`,
    );
  }

  if (notes.length > 0) {
    state.status = 'lost';
    state.lossCode = 'LANDING_CHECKLIST';
    state.lossTitle = 'Landing checklist incomplete';
    state.lossDetail = `The aircraft touched down, but ${notes.join('; ')}.`;
    addLog(state, 'bad', `${state.lossTitle}. ${state.lossDetail}`);
    return;
  }

  win(state, checklist);
}

function markPlaced(state: GameState): void {
  state.placementCount += 1;
  if (state.phase === 'gameOver' || state.status !== 'playing') {
    state.turn = null;
    return;
  }
  if (state.placementCount >= 8) {
    finishRound(state);
    return;
  }
  const first = firstPlayerForRound(state.round);
  state.turn = state.placementCount % 2 === 0 ? first : otherSeat(first);
}

function applyRoll(state: GameState, seat: Seat, rng: Rng): void {
  if (state.status !== 'playing' || state.phase !== 'rolling') {
    throw new GameRuleError('Dice can only be rolled at the start of a round.');
  }
  const hand = state.hands[seat];
  if (hand.rolled) throw new GameRuleError('Your dice are already rolled.');
  hand.dice = [rollDie(rng), rollDie(rng), rollDie(rng), rollDie(rng)];
  hand.rolled = true;
  addLog(state, toneFor(seat), `${seatName(seat)} rolled four dice behind the screen.`);
  if (state.hands.pilot.rolled && state.hands.copilot.rolled) {
    state.phase = 'placing';
    state.placementCount = 0;
    state.turn = firstPlayerForRound(state.round);
    addLog(
      state,
      'info',
      `${seatName(state.turn)} takes the controls first. Place one die per turn.`,
    );
  }
}

function applyReroll(
  state: GameState,
  seat: Seat,
  slots: number[],
  spend: boolean,
  rng: Rng,
): void {
  if (state.status !== 'playing' || state.phase !== 'placing') {
    throw new GameRuleError('Rerolls can only be used during dice placement.');
  }
  const hand = state.hands[seat];
  if (!hand.rolled) throw new GameRuleError('Roll your dice first.');
  if (!Array.isArray(slots) || slots.length === 0) {
    throw new GameRuleError('Choose at least one die to reroll.');
  }
  const unique = new Set(slots);
  if (unique.size !== slots.length || slots.some((slot) => !Number.isInteger(slot) || slot < 0 || slot > 3)) {
    throw new GameRuleError('Invalid dice selection.');
  }
  if (slots.some((slot) => hand.dice[slot] === null)) {
    throw new GameRuleError('Placed dice cannot be rerolled.');
  }

  if (spend) {
    if (state.rerolls < 1) throw new GameRuleError('No reroll tokens left in the supply.');
    state.rerolls -= 1;
    state.rerollRights.pilot += 1;
    state.rerollRights.copilot += 1;
    addLog(
      state,
      toneFor(seat),
      `${seatName(seat)} spent a reroll token. Both pilots may reroll remaining dice once.`,
    );
  } else if (state.rerollRights[seat] < 1) {
    throw new GameRuleError('No reroll available. Spend a reroll token first.');
  }

  if (state.rerollRights[seat] < 1) {
    throw new GameRuleError('No reroll available for this player.');
  }
  state.rerollRights[seat] -= 1;

  for (const slot of slots) {
    hand.dice[slot] = rollDie(rng);
  }
  addLog(state, toneFor(seat), `${seatName(seat)} rerolled ${plural(slots.length, 'die')}.`);
}

function applyPlacement(
  state: GameState,
  seat: Seat,
  dieIndex: number,
  target: TargetId,
  modifier: number,
): void {
  const error = getPlacementError(state, seat, dieIndex, target, modifier);
  if (error) throw new GameRuleError(error);

  const def = SPACE_DEFS[target];
  const hand = state.hands[seat];
  const raw = hand.dice[dieIndex] as DieValue;
  const value = (raw + modifier) as DieValue;
  const placed: PlacedDie = { value, seat };

  hand.dice[dieIndex] = null;
  state.coffee -= Math.abs(modifier);

  if (modifier === 0) {
    addLog(
      state,
      toneFor(seat),
      `${seatName(seat)} placed a ${value} on ${describeSpace(target)}.`,
    );
  } else {
    const direction = modifier > 0 ? 'up' : 'down';
    addLog(
      state,
      toneFor(seat),
      `${seatName(seat)} spent ${plural(Math.abs(modifier), 'coffee')} to adjust a ${raw} ${direction} to ${value} on ${describeSpace(target)}.`,
    );
  }

  switch (def.kind) {
    case 'axis':
      state.axisDice[seat] = placed;
      resolveAxis(state);
      break;
    case 'engine':
      state.engineDice[seat] = placed;
      resolveEngines(state);
      break;
    case 'radio':
      if (seat === 'pilot') state.radioPilot = placed;
      else state.radioCopilot[def.index] = placed;
      resolveRadio(state, seat, value);
      break;
    case 'gear':
      deployGear(state, seat, def.index, placed);
      break;
    case 'flap':
      deployFlap(state, seat, def.index, placed);
      break;
    case 'brake':
      deployBrake(state, seat, def.index, placed);
      break;
    case 'concentration':
      resolveConcentration(state, seat, def.index, placed);
      break;
  }

  // Some effects above (spin, collision, overshoot, too fast) may have ended the game.
  markPlaced(state);
}

function validateActionShape(action: unknown): asserts action is GameAction {
  if (typeof action !== 'object' || action === null) throw new GameRuleError('Invalid action.');
  const type = (action as { type?: unknown }).type;
  if (type !== 'ROLL' && type !== 'PLACE_DIE' && type !== 'REROLL') {
    throw new GameRuleError('Unknown action.');
  }
  const seat = (action as { seat?: unknown }).seat;
  if (!isSeat(seat)) throw new GameRuleError('Unknown seat.');
}

/**
 * Pure rules reducer. Always returns a new state; throws GameRuleError for
 * illegal actions, leaving the input state untouched.
 */
export function applyAction(state: GameState, action: GameAction, rng: Rng = defaultRng()): GameState {
  validateActionShape(action);
  const next = structuredClone(state);

  switch (action.type) {
    case 'ROLL':
      applyRoll(next, action.seat, rng);
      break;
    case 'PLACE_DIE': {
      const modifier = action.modifier ?? 0;
      applyPlacement(next, action.seat, action.dieIndex, action.target, modifier);
      break;
    }
    case 'REROLL':
      applyReroll(next, action.seat, action.slots, action.spend === true, rng);
      break;
  }

  return next;
}

/** Convenience for UIs: all targets currently usable by a given die, allowing coffee. */
export function getPlayableTargets(state: GameState, seat: Seat, dieIndex: number): TargetId[] {
  if (state.status !== 'playing' || state.phase !== 'placing' || state.turn !== seat) return [];
  const targets: TargetId[] = [];
  for (const id of Object.keys(SPACE_DEFS) as TargetId[]) {
    if (canPlaceTarget(state, seat, dieIndex, id)) targets.push(id);
  }
  return targets;
}

export { targetTitle };
