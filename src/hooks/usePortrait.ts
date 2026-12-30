import { useEffect, useState } from 'react';

function isPortraitViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerHeight > window.innerWidth;
}

/** Tracks whether the viewport is taller than it is wide. */
export function usePortrait(): boolean {
  const [portrait, setPortrait] = useState(isPortraitViewport);

  useEffect(() => {
    const update = () => setPortrait(isPortraitViewport());
    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  return portrait;
}
