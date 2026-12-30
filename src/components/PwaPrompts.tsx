import { useEffect } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { RefreshCw, WifiOff, X } from 'lucide-react';

/**
 * Small in-app notices for the service worker: "ready to fly offline" and
 * "a new version is ready" (with an explicit reload, since updates are prompt-based).
 */
export function PwaPrompts() {
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  useEffect(() => {
    if (!offlineReady) return;
    const timer = window.setTimeout(() => setOfflineReady(false), 6500);
    return () => window.clearTimeout(timer);
  }, [offlineReady, setOfflineReady]);

  if (!offlineReady && !needRefresh) return null;

  return (
    <div className="pwa-toasts" aria-live="polite">
      {needRefresh ? (
        <div className="pwa-toast pwa-toast--update" role="status">
          <RefreshCw size={16} />
          <div>
            <strong>A new version is ready</strong>
            <small>Reload to get the latest cockpit.</small>
          </div>
          <button
            type="button"
            className="btn btn--tiny btn--primary"
            onClick={() => void updateServiceWorker(true)}
          >
            Reload
          </button>
          <button
            type="button"
            className="pwa-dismiss"
            onClick={() => setNeedRefresh(false)}
            aria-label="Dismiss update notice"
          >
            <X size={14} />
          </button>
        </div>
      ) : null}
      {offlineReady ? (
        <div className="pwa-toast" role="status">
          <WifiOff size={16} />
          <div>
            <strong>Ready to fly offline</strong>
            <small>Sky Team is saved for pass &amp; play without a signal.</small>
          </div>
          <button
            type="button"
            className="pwa-dismiss"
            onClick={() => setOfflineReady(false)}
            aria-label="Dismiss offline notice"
          >
            <X size={14} />
          </button>
        </div>
      ) : null}
    </div>
  );
}
