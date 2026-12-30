import { useId } from 'react';

interface BrandMarkProps {
  size?: number;
  className?: string;
}

/** Original emblem: an airliner over a split sky/ground attitude horizon. */
export function BrandMark({ size = 44, className }: BrandMarkProps) {
  const id = useId().replace(/:/g, '');
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      className={className}
      role="img"
      aria-label="Sky Team emblem"
    >
      <defs>
        <linearGradient id={`bg-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#123a56" />
          <stop offset="0.55" stopColor="#071521" />
          <stop offset="1" stopColor="#040b13" />
        </linearGradient>
        <linearGradient id={`sky-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5cd8ff" />
          <stop offset="0.55" stopColor="#1684ff" />
          <stop offset="1" stopColor="#0b47b8" />
        </linearGradient>
        <linearGradient id={`ground-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffad4d" />
          <stop offset="0.55" stopColor="#e57420" />
          <stop offset="1" stopColor="#a5440e" />
        </linearGradient>
        <linearGradient id={`rim-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#c9f2ff" stopOpacity="0.95" />
          <stop offset="0.5" stopColor="#5eb8ff" stopOpacity="0.35" />
          <stop offset="1" stopColor="#ffb461" stopOpacity="0.85" />
        </linearGradient>
        <clipPath id={`disc-${id}`}>
          <circle cx="256" cy="256" r="164" />
        </clipPath>
      </defs>
      <rect width="512" height="512" rx="116" fill={`url(#bg-${id})`} />
      <circle cx="256" cy="256" r="190" fill="#071521" opacity="0.6" />
      <circle cx="256" cy="256" r="188" fill="none" stroke={`url(#rim-${id})`} strokeWidth="4" opacity="0.8" />
      <g clipPath={`url(#disc-${id})`}>
        <rect x="70" y="70" width="372" height="186" fill={`url(#sky-${id})`} />
        <rect x="70" y="256" width="372" height="210" fill={`url(#ground-${id})`} />
        <rect x="70" y="247" width="372" height="18" fill="#fff" opacity="0.16" />
        <g stroke="#fff" strokeOpacity="0.28" strokeWidth="3" strokeLinecap="round">
          <path d="M112 160 H190" />
          <path d="M322 160 H400" />
          <path d="M128 190 H206" />
          <path d="M306 190 H384" />
          <path d="M128 356 H206" />
          <path d="M306 356 H384" />
          <path d="M112 386 H190" />
          <path d="M322 386 H400" />
        </g>
      </g>
      <path d="M118 168 A188 188 0 0 1 218 73" fill="none" stroke="#45c8ff" strokeWidth="22" strokeLinecap="round" />
      <path d="M394 168 A188 188 0 0 0 294 73" fill="none" stroke="#ff9a3d" strokeWidth="22" strokeLinecap="round" />
      <path
        d="M256 78 C266 78 272 98 274 126 L280 214 L408 282 L408 310 L280 274 L276 356 L328 394 L328 414 L256 398 L184 414 L184 394 L236 356 L232 274 L104 310 L104 282 L232 214 L238 126 C240 98 246 78 256 78 Z"
        fill="#ffffff"
      />
      <circle cx="256" cy="70" r="9" fill="#071521" stroke="#ffffff" strokeWidth="4" />
    </svg>
  );
}

interface LogoProps {
  compact?: boolean;
  size?: number;
}

export function Logo({ compact = false, size = 38 }: LogoProps) {
  return (
    <div className={`logo ${compact ? 'logo--compact' : ''}`}>
      <BrandMark size={size} />
      <div className="logo-type">
        <span className="logo-name">SKY TEAM</span>
        {!compact && <span className="logo-sub">Cockpit co-op</span>}
      </div>
    </div>
  );
}

/** Top-down airliner used for traffic tokens, approach cells and backgrounds. */
export function PlaneGlyph({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 64 64" className={className} style={style} aria-hidden="true">
      <path
        d="M32 3c3.2 0 5 5.4 5.4 13.2l.6 17.6 21.8 11.7v5.2L38 45.2l-.5 10.6 7.6 5.2v3.6L32 61.8l-13.1 2.8V61l7.6-5.2-.5-10.6L4.2 50.7v-5.2L26 33.8l.6-17.6C27 8.4 28.8 3 32 3Z"
        fill="currentColor"
      />
    </svg>
  );
}
