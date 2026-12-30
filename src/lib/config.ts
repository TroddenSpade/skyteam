declare global {
  interface Window {
    SKYTEAM_CONFIG?: {
      apiBase?: string;
    };
  }
}

/** Public URL of the Cloudflare Worker API. */
export function getApiBase(): string {
  const host = window.location.hostname;
  const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  if (isLocal) {
    return `${window.location.protocol}//${host}:8787`;
  }
  const configured = window.SKYTEAM_CONFIG?.apiBase?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  const cleanHost = host.replace(/^www\./, '');
  if (cleanHost === 'skyteam.parsasam.ir') return 'https://skyteam-api.parsasam.ir';
  return `${window.location.protocol}//api.${cleanHost}`;
}

export function toWebSocketBase(httpBase: string): string {
  return httpBase.replace(/^http/i, 'ws').replace(/\/+$/, '');
}

export const SITE_ORIGIN = 'https://skyteam.parsasam.ir';
export const REPO_URL = 'https://github.com/TroddenSpade/skyteam';
