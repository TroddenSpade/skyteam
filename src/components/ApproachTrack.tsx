import { PlaneGlyph } from './Brand';
import { AIRPORT_POSITION, TRAFFIC } from '../shared/engine';
import type { GameState } from '../shared/types';

interface ApproachTrackProps {
  state: Pick<GameState, 'position' | 'planes'>;
}

const POSITION_NAMES = ['START', '1', '2', '3', '4', '5', 'YUL'];

/** YUL approach track: seven spaces, printed traffic and the aircraft's current position. */
export function ApproachTrack({ state }: ApproachTrackProps) {
  return (
    <section className="approach" aria-label="Approach track to Montreal-Trudeau airport">
      <div className="approach-rail" aria-hidden="true" />
      {TRAFFIC.map((printed, index) => {
        const remaining = state.planes[index] ?? 0;
        const isAirport = index === AIRPORT_POSITION;
        const isHere = state.position === index;
        const cleared = printed - remaining;
        return (
          <div
            key={index}
            className={[
              'approach-cell',
              isAirport ? 'approach-cell--airport' : '',
              isHere ? 'approach-cell--here' : '',
              remaining > 0 && !isHere ? 'approach-cell--traffic' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            aria-label={`Position ${POSITION_NAMES[index]}: ${remaining} of ${printed} aircraft remain${isHere ? ', you are here' : ''}`}
          >
            <span className="approach-index">{POSITION_NAMES[index]}</span>
            <div className="approach-planes" aria-hidden="true">
              {Array.from({ length: printed }, (_, planeIndex) => (
                <PlaneGlyph
                  key={planeIndex}
                  className={`traffic-plane ${planeIndex < remaining ? 'is-active' : 'is-cleared'}`}
                />
              ))}
              {isAirport && printed === 0 ? <span className="runway-mark" /> : null}
            </div>
            {remaining > 0 ? (
              <span className="traffic-count" aria-hidden="true">
                {remaining}
              </span>
            ) : null}
            {isHere ? (
              <span className="approach-you" aria-label="Your aircraft">
                <PlaneGlyph className="approach-you-glyph" />
                <span className="approach-you-dot" />
              </span>
            ) : null}
            {cleared > 0 && printed > 0 ? <span className="approach-cleared" aria-hidden="true" /> : null}
          </div>
        );
      })}
    </section>
  );
}
