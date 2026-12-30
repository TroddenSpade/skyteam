import { SPACE_DEFS } from '../shared/spaces';
import type { TargetId } from '../shared/types';

/** Short contextual explanation shown when a station is tapped without a selected die. */
export function targetHint(target: TargetId): string {
  const def = SPACE_DEFS[target];
  switch (def.kind) {
    case 'axis':
      return 'Axis — both pilots place one die here each round. The difference tilts the aircraft toward the higher die. A tilt of 3 spins it; land with the wings level.';
    case 'engine':
      return 'Engines — both pilots place one die here each round. The two dice add up to your speed on the gauge.';
    case 'radio':
      return def.owner === 'pilot'
        ? 'Pilot Radio — removes 1 aircraft at the position equal to this die minus 1 (1 = here, 6 = five spaces ahead).'
        : 'Co-pilot Radio — removes 1 aircraft at the position equal to this die minus 1 (1 = here, 6 = five spaces ahead).';
    case 'gear':
      return `Landing gear ${def.short.replace('Gear ', '')} — Pilot only. Use a die showing ${def.values?.join(' or ')}; deploy the three gear in any order. Each gear adds 1 to the blue speed marker.`;
    case 'flap':
      return `Flaps ${def.short.replace('Flaps ', '')} — Co-pilot only. Use a die showing ${def.values?.join(' or ')}; deploy top to bottom. Each flap adds 1 to the orange speed marker.`;
    case 'brake':
      return `Brakes ${def.values?.[0]} — Pilot only. Deploy in order 2, then 4, then 6. Brake strength rises 1.5 → 2.5 → 4.5 → 6.5.`;
    case 'concentration':
      return 'Concentration — either pilot, any die. Brews 1 coffee token (maximum 3). Coffee can shift a die by 1 per token when you place it.';
  }
}

export const RULE_SECTIONS: ReadonlyArray<{ title: string; body: string[] }> = [
  {
    title: 'Mission',
    body: [
      'Land at Montreal-Trudeau (YUL) after seven rounds. Each round drops the altitude by 1,000 ft: from 6,000 ft down to 0 ft.',
      'You lose immediately if you spin, collide, overshoot the airport, miss a mandatory station, reach 0 ft before the airport, or fail the landing checklist.',
    ],
  },
  {
    title: 'Each round',
    body: [
      'Both pilots secretly roll four dice. The first player alternates: Pilot on odd rounds, Co-pilot on even rounds. You then alternate placing one die until all eight dice are on the board.',
      'Both Axis spaces and both Engine spaces are mandatory every round. If any is still empty after the eighth die, the flight is lost.',
      'Dice may only go on spaces of your own colour, plus the three shared Concentration spaces. You may not discuss the numbers on your dice.',
    ],
  },
  {
    title: 'Axis (attitude)',
    body: [
      'Once both Axis dice are placed, subtract them. The aircraft tilts that many marks toward the pilot with the higher die, and the tilt carries over between rounds.',
      'A tilt of 3 (or more) is a spin and loses at once. For the landing checklist the wings must be level: Axis 0.',
    ],
  },
  {
    title: 'Engines, speed and traffic',
    body: [
      'Once both Engine dice are placed, add them for your speed. Below the blue marker: hold. Between blue and orange: advance 1 space. Above orange: advance 2 spaces.',
      'Any aircraft at your current position when the aircraft advances is a collision. Leaving an occupied space is fine only if the engines do not move the aircraft. Reaching the airport is safe; having to advance while there is an overshoot.',
      'Pilot Radio (1 space) and Co-pilot Radios (2 spaces) each remove one aircraft at position = die value − 1. 1 hits your current position, 6 hits five spaces ahead.',
    ],
  },
  {
    title: 'Gear, flaps and brakes',
    body: [
      'Landing gear (Pilot): three spaces 1/2, 3/4 and 5/6 in any order. Each gear adds 1 to the blue marker (start 4.5, max 7.5).',
      'Flaps (Co-pilot): four spaces 1/2, 2/3, 4/5 and 5/6, deployed top to bottom. Each flap adds 1 to the orange marker (start 8.5, max 12.5).',
      'Brakes (Pilot): in order 2, then 4, then 6. Brake strength starts at 1.5 and rises to 2.5, 4.5, then 6.5. On the final round your speed must be strictly below the brake strength.',
    ],
  },
  {
    title: 'Coffee and rerolls',
    body: [
      'Concentration: any die on any of the three shared spaces brews 1 coffee token, up to 3. When placing a die, spend coffee to add or subtract 1 per token; the die must stay between 1 and 6.',
      'Reroll tokens: one is collected at 6,000 ft and another at 2,000 ft. Spending a token from the shared supply gives both pilots one reroll. Each pilot may reroll any number of their remaining dice once.',
    ],
  },
  {
    title: 'Final round checklist',
    body: [
      'At 0 ft the airport must be under you. Both Axis and both Engine spaces are placed as usual, but the engines do not move the aircraft: their total must be below the brake strength.',
      'Then check all four: (1) no aircraft left anywhere on the approach, (2) all three landing gear and all four flaps deployed, (3) wings level (Axis 0), (4) speed below brakes.',
    ],
  },
];
