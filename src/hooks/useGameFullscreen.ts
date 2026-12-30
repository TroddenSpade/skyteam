import { useEffect } from 'react';

function isHandheld(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const small = Math.min(window.innerWidth, window.innerHeight) <= 900;
  return coarse && small;
}

/**
 * While a flight is active on a phone/tablet, ask the browser for fullscreen so
 * the browser's top bar is hidden and the cockpit can use the whole display.
 * If fullscreen is refused or unsupported (e.g. iOS Safari), the CSS portrait
 * rotation stays in charge and the page keeps its normal orientation.
 */
export function useGameFullscreen(active: boolean): void {
  useEffect(() => {
    if (!active) {
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
      }
      return;
    }
    if (!isHandheld()) return;

    let cancelled = false;

    const request = () => {
      if (cancelled || document.fullscreenElement) return;
      const element = document.documentElement;
      if (!document.fullscreenEnabled || typeof element.requestFullscreen !== 'function') return;
      element
        .requestFullscreen({ navigationUI: 'hide' })
        .then(() => {
          // In fullscreen we can use real landscape; the CSS rotation remains
          // the fallback whenever orientation locking is not supported.
          const orientation = screen.orientation as
            | (ScreenOrientation & { lock?: (value: 'landscape') => Promise<void> })
            | undefined;
          void orientation?.lock?.('landscape')?.catch(() => {});
        })
        .catch(() => {
          // Needs a user gesture or is blocked — retried on the next tap.
        });
    };

    // Try immediately (works when entering the flight from a tap), then retry
    // on the first interaction inside the cockpit if the browser demanded one.
    request();
    const onGesture = () => {
      request();
      if (document.fullscreenElement) {
        window.removeEventListener('pointerdown', onGesture, true);
        window.removeEventListener('touchend', onGesture, true);
      }
    };
    window.addEventListener('pointerdown', onGesture, true);
    window.addEventListener('touchend', onGesture, true);

    return () => {
      cancelled = true;
      window.removeEventListener('pointerdown', onGesture, true);
      window.removeEventListener('touchend', onGesture, true);
    };
  }, [active]);
}
