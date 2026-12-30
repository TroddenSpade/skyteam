import { brakeStrength2, forecastEngine, formatHalf, isFinalRound } from '../shared/engine';
import type { GameState } from '../shared/types';

interface SpeedGaugeProps {
  state: GameState;
}

/** Domain is doubled speed units: speed 1.0 → 2, speed 12.5 → 25. */
const DOMAIN_MIN2 = 2;
const DOMAIN_MAX2 = 25;

function pct(value2: number): string {
  const clamped = Math.max(DOMAIN_MIN2, Math.min(DOMAIN_MAX2, value2));
  return `${((clamped - DOMAIN_MIN2) / (DOMAIN_MAX2 - DOMAIN_MIN2)) * 100}%`;
}

/**
 * Combined engine speed gauge: blue and orange thresholds from landing gear
 * and flaps, plus the red brake marker used on final approach.
 */
export function SpeedGauge({ state }: SpeedGaugeProps) {
  const pilotDie = state.engineDice.pilot;
  const copilotDie = state.engineDice.copilot;
  const both = Boolean(pilotDie && copilotDie);
  const any = Boolean(pilotDie || copilotDie);
  const speed = (pilotDie?.value ?? 0) + (copilotDie?.value ?? 0);
  const final = isFinalRound(state);
  const brake2 = brakeStrength2(state);
  const forecast = both ? forecastEngine(state, speed) : null;

  const blue2 = state.blueMarker2;
  const orange2 = state.orangeMarker2;

  let forecastLabel = 'Place both engine dice';
  let forecastTone = 'idle';
  if (forecast) {
    if (final) {
      if (forecast.brakeSafe) {
        forecastLabel = `Under brakes ${formatHalf(brake2)} — good to stop`;
        forecastTone = 'good';
      } else {
        forecastLabel = `Too fast for brakes ${formatHalf(brake2)}`;
        forecastTone = 'bad';
      }
    } else if (forecast.advance === 0) {
      forecastLabel = `Hold position (under ${formatHalf(blue2)})`;
      forecastTone = 'cool';
    } else if (forecast.advance === 1) {
      forecastLabel = `Advance 1 space`;
      forecastTone = 'mid';
    } else {
      forecastLabel = `Advance 2 spaces`;
      forecastTone = 'bad';
    }
  } else if (any) {
    forecastLabel = 'Waiting for the other engine die';
    forecastTone = 'idle';
  }

  const ticks = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((value) => ({
    value,
    left: pct(value * 2),
  }));

  const markerLabel = (label: string, value2: number, className: string) => (
    <div className={`gauge-marker ${className}`} style={{ left: pct(value2) }}>
      <span className="gauge-pill">{label}</span>
      <span className="gauge-pointer" />
    </div>
  );

  return (
    <section className={`gauge ${final ? 'gauge--final' : ''}`} aria-label="Engine speed gauge">
      <div className="gauge-readout">
        <span className="gauge-title">SPEED</span>
        <span className={`gauge-speed ${any ? 'has-value' : ''}`}>
          {any ? speed : '—'}
          {both ? <small>/ {final ? `brake ${formatHalf(brake2)}` : `${formatHalf(blue2)}–${formatHalf(orange2)}`}</small> : null}
        </span>
        <span className={`gauge-forecast gauge-forecast--${forecastTone}`} title={forecastLabel}>
          {forecastLabel}
        </span>
      </div>

      <div className="gauge-track-wrap">
        <div className="gauge-scale">
        <div className="gauge-markers">
          {final ? (
            markerLabel(`BRAKE ${formatHalf(brake2)}`, brake2, 'gauge-marker--brake')
          ) : (
            <>
              {markerLabel(`BLUE ${formatHalf(blue2)}`, blue2, 'gauge-marker--blue')}
              {markerLabel(`ORANGE ${formatHalf(orange2)}`, orange2, 'gauge-marker--orange')}
            </>
          )}
        </div>

        <div className="gauge-track">
          {final ? (
            <>
              <span className="gauge-zone gauge-zone--cool" style={{ left: 0, width: pct(brake2 - 1) }} />
              <span className="gauge-zone gauge-zone--bad" style={{ left: pct(brake2), right: 0 }} />
            </>
          ) : (
            <>
              <span className="gauge-zone gauge-zone--cool" style={{ left: 0, width: pct(blue2) }} />
              <span
                className="gauge-zone gauge-zone--mid"
                style={{ left: pct(blue2), width: `calc(${pct(orange2)} - ${pct(blue2)})` }}
              />
              <span className="gauge-zone gauge-zone--bad" style={{ left: pct(orange2), right: 0 }} />
            </>
          )}
          {!final ? (
            <>
              <span className="gauge-notch gauge-notch--blue" style={{ left: pct(blue2) }} />
              <span className="gauge-notch gauge-notch--orange" style={{ left: pct(orange2) }} />
            </>
          ) : (
            <span className="gauge-notch gauge-notch--brake" style={{ left: pct(brake2) }} />
          )}
          {any ? (
            <span
              className={`gauge-speed-chip ${both ? `gauge-speed-chip--${forecastTone}` : ''}`}
              style={{ left: pct(speed * 2) }}
            >
              {speed}
            </span>
          ) : null}
        </div>

        <div className="gauge-ticks" aria-hidden="true">
          {ticks.map((tick) => (
            <span key={tick.value} className="gauge-tick" style={{ left: tick.left }}>
              {tick.value}
            </span>
          ))}
        </div>
        </div>
      </div>
    </section>
  );
}
