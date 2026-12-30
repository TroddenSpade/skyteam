interface AttitudeProps {
  axis: number;
}

/**
 * Artificial horizon. The sky/ground disc banks with the aircraft axis while
 * the airliner silhouette stays fixed to the panel.
 */
export function Attitude({ axis }: AttitudeProps) {
  const clamped = Math.max(-3, Math.min(3, axis));
  const roll = clamped * 15;
  const tone = Math.abs(clamped) >= 3 ? 'spin' : Math.abs(clamped) === 2 ? 'warn' : clamped === 0 ? 'level' : 'drift';
  const direction = clamped > 0 ? 'toward Pilot' : 'toward Co-pilot';

  const ticks = Array.from({ length: 36 }, (_, index) => {
    const angle = index * 10;
    const major = index % 3 === 0;
    const inner = major ? 84 : 89;
    const outer = 95;
    const rad = ((angle - 90) * Math.PI) / 180;
    const x1 = 110 + Math.cos(rad) * inner;
    const y1 = 110 + Math.sin(rad) * inner;
    const x2 = 110 + Math.cos(rad) * outer;
    const y2 = 110 + Math.sin(rad) * outer;
    return (
      <line
        key={index}
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke={major ? 'rgba(206,236,255,0.65)' : 'rgba(206,236,255,0.22)'}
        strokeWidth={major ? 1.8 : 1}
        strokeLinecap="round"
      />
    );
  });

  return (
    <div className={`adi-wrap adi-wrap--${tone}`}>
      <div className="adi">
        <svg viewBox="0 0 220 220" className="adi-svg" role="img" aria-label={`Attitude indicator, wings ${clamped === 0 ? 'level' : `${Math.abs(clamped)} ${Math.abs(clamped) === 1 ? 'mark' : 'marks'} ${direction}`}`}>
          <defs>
            <clipPath id="adi-clip">
              <circle cx="110" cy="110" r="82" />
            </clipPath>
            <linearGradient id="adi-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#5fd6ff" />
              <stop offset="0.55" stopColor="#1d8dff" />
              <stop offset="1" stopColor="#0c56c9" />
            </linearGradient>
            <linearGradient id="adi-ground" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#f0a450" />
              <stop offset="0.5" stopColor="#c9762e" />
              <stop offset="1" stopColor="#8a4a1b" />
            </linearGradient>
            <radialGradient id="adi-glass" cx="0.35" cy="0.25" r="0.8">
              <stop offset="0" stopColor="#ffffff" stopOpacity="0.28" />
              <stop offset="0.45" stopColor="#ffffff" stopOpacity="0.03" />
              <stop offset="1" stopColor="#021120" stopOpacity="0.38" />
            </radialGradient>
            <filter id="adi-shadow" x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#00101f" floodOpacity="0.65" />
            </filter>
          </defs>

          <circle cx="110" cy="110" r="106" fill="#081b2b" stroke="#1d3c55" strokeWidth="1.5" />
          <circle cx="110" cy="110" r="98" fill="none" stroke="rgba(123, 190, 235, 0.16)" strokeWidth="1" />
          {ticks}

          {/* Red X spin markers at the ±3 positions */}
          <g stroke="#ff5d67" strokeWidth="4" strokeLinecap="round" filter="url(#adi-shadow)">
            <path d="M30 152 L42 164 M42 152 L30 164" />
            <path d="M178 56 L190 68 M190 56 L178 68" />
          </g>

          <g clipPath="url(#adi-clip)">
            <rect x="20" y="20" width="180" height="180" fill="#0a2f55" />
            <g transform={`rotate(${roll} 110 110)`}>
              <rect x="10" y="-40" width="200" height="150" fill="url(#adi-sky)" />
              <rect x="10" y="110" width="200" height="150" fill="url(#adi-ground)" />
              <rect x="10" y="105" width="200" height="10" fill="#f4fbff" opacity="0.92" />
              {/* pitch ladder */}
              <g stroke="#ffffff" strokeOpacity="0.62" strokeWidth="2" strokeLinecap="round">
                <path d="M92 90 H128" />
                <path d="M98 70 H122" />
                <path d="M70 130 H96 M124 130 H150" />
                <path d="M84 151 H108 M112 151 H136" />
              </g>
            </g>
            <rect x="20" y="20" width="180" height="180" fill="url(#adi-glass)" />
          </g>

          {/* Fixed bank pointer at the top */}
          <path d="M110 15 L118 28 L102 28 Z" fill="#e9f7ff" filter="url(#adi-shadow)" />
          <circle cx="110" cy="110" r="82" fill="none" stroke="rgba(9, 26, 40, 0.9)" strokeWidth="5" />
          <circle cx="110" cy="110" r="84" fill="none" stroke="rgba(190, 232, 255, 0.44)" strokeWidth="1.5" />

          {/* Fixed aircraft reference symbol: front view, wings parallel to the horizon bar */}
          <g filter="url(#adi-shadow)" fill="#ffffff">
            {/* vertical fin + tailplane */}
            <path d="M110 72 L112.5 93 L107.5 93 Z" />
            <path d="M110 89 L129 93 L129 97 L112 96 L108 96 L91 97 L91 93 Z" />
            {/* main wings */}
            <path d="M110 104 L131 108 L176 111 Q183 112 183 114.5 Q183 117 176 118 L131 120 L117 123 L103 123 L89 120 L44 118 Q37 117 37 114.5 Q37 112 44 111 L89 108 Z" />
            {/* nose / fuselage seen head-on */}
            <ellipse cx="110" cy="113" rx="13.5" ry="14.5" />
            <path d="M103 98 Q110 94 117 98 L114 103 L106 103 Z" />
          </g>
        </svg>
        <span className="adi-bank adi-bank--left" aria-hidden="true" />
        <span className="adi-bank adi-bank--right" aria-hidden="true" />
      </div>
      <div className="adi-caption">
        <span className={`adi-status adi-status--${tone}`}>
          {clamped === 0
            ? 'WINGS LEVEL'
            : Math.abs(clamped) >= 3
              ? 'SPIN'
              : `${Math.abs(clamped)} ${Math.abs(clamped) === 1 ? 'MARK' : 'MARKS'} ${clamped > 0 ? 'LEFT' : 'RIGHT'}`}
        </span>
        <span className="adi-sub">
          {clamped === 0 ? 'axis 0' : `axis ${clamped > 0 ? '+' : ''}${clamped} · ${direction}`}
        </span>
      </div>
    </div>
  );
}
