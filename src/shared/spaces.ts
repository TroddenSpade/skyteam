import type { DieValue, Seat, SpaceKind, SpaceOwner, TargetId } from './types';
import { TARGET_IDS } from './types';

export interface SpaceDef {
  id: TargetId;
  kind: SpaceKind;
  owner: SpaceOwner;
  /** Human readable name, e.g. "Landing Gear 3/4". */
  title: string;
  /** Very short label for compact UI. */
  short: string;
  /** Allowed final die values. `undefined` means any value 1..6. */
  values?: readonly DieValue[];
  /** Index inside its kind stack (for gear / flaps / brakes / radio / concentration). */
  index: number;
}

const values = (...v: DieValue[]) => v;

function def(
  id: TargetId,
  kind: SpaceKind,
  owner: SpaceOwner,
  title: string,
  short: string,
  index: number,
  allowed?: readonly DieValue[],
): SpaceDef {
  return { id, kind, owner, title, short, index, ...(allowed ? { values: allowed } : {}) };
}

export const SPACE_LIST: readonly SpaceDef[] = [
  def('axis-pilot', 'axis', 'pilot', "Pilot's Axis", 'Axis', 0),
  def('axis-copilot', 'axis', 'copilot', "Co-pilot's Axis", 'Axis', 0),
  def('engine-pilot', 'engine', 'pilot', "Pilot's Engine", 'Engine', 0),
  def('engine-copilot', 'engine', 'copilot', "Co-pilot's Engine", 'Engine', 0),
  def('radio-pilot', 'radio', 'pilot', 'Pilot Radio', 'Radio', 0),
  def('radio-copilot-1', 'radio', 'copilot', 'Co-pilot Radio 1', 'Radio', 0),
  def('radio-copilot-2', 'radio', 'copilot', 'Co-pilot Radio 2', 'Radio', 1),
  def('gear-0', 'gear', 'pilot', 'Landing Gear 1/2', 'Gear 1/2', 0, values(1, 2)),
  def('gear-1', 'gear', 'pilot', 'Landing Gear 3/4', 'Gear 3/4', 1, values(3, 4)),
  def('gear-2', 'gear', 'pilot', 'Landing Gear 5/6', 'Gear 5/6', 2, values(5, 6)),
  def('flap-0', 'flap', 'copilot', 'Flaps 1/2', 'Flaps 1/2', 0, values(1, 2)),
  def('flap-1', 'flap', 'copilot', 'Flaps 2/3', 'Flaps 2/3', 1, values(2, 3)),
  def('flap-2', 'flap', 'copilot', 'Flaps 4/5', 'Flaps 4/5', 2, values(4, 5)),
  def('flap-3', 'flap', 'copilot', 'Flaps 5/6', 'Flaps 5/6', 3, values(5, 6)),
  def('brake-0', 'brake', 'pilot', 'Brakes 2', 'Brake 2', 0, values(2)),
  def('brake-1', 'brake', 'pilot', 'Brakes 4', 'Brake 4', 1, values(4)),
  def('brake-2', 'brake', 'pilot', 'Brakes 6', 'Brake 6', 2, values(6)),
  def('concentration-0', 'concentration', 'shared', 'Concentration', 'Focus', 0),
  def('concentration-1', 'concentration', 'shared', 'Concentration', 'Focus', 1),
  def('concentration-2', 'concentration', 'shared', 'Concentration', 'Focus', 2),
];

export const SPACE_DEFS: Record<TargetId, SpaceDef> = Object.fromEntries(
  SPACE_LIST.map((space) => [space.id, space]),
) as Record<TargetId, SpaceDef>;

export const TARGET_SET: ReadonlySet<string> = new Set(TARGET_IDS);

export function isTargetId(value: unknown): value is TargetId {
  return typeof value === 'string' && TARGET_SET.has(value);
}

export function isSeat(value: unknown): value is Seat {
  return value === 'pilot' || value === 'copilot';
}

export function seatName(seat: Seat): string {
  return seat === 'pilot' ? 'Pilot' : 'Co-pilot';
}

export function otherSeat(seat: Seat): Seat {
  return seat === 'pilot' ? 'copilot' : 'pilot';
}

export function targetTitle(target: TargetId): string {
  return SPACE_DEFS[target].title;
}
