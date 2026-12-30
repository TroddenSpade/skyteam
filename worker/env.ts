export interface Env {
  ROOMS: DurableObjectNamespace;
  /** Comma-separated extra browser origins allowed to call the API. */
  ALLOWED_ORIGINS?: string;
}

export const DEFAULT_ALLOWED_ORIGINS: readonly string[] = [
  'https://skyteam.parsasam.ir',
  'https://troddenspade.github.io',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
];

export function allowedOrigins(env: Env): string[] {
  const extras = (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return [...new Set([...DEFAULT_ALLOWED_ORIGINS, ...extras])];
}

export function isOriginAllowed(origin: string | null, env: Env): boolean {
  // Non-browser clients (curl, integration tests) send no Origin header.
  if (!origin) return true;
  return allowedOrigins(env).includes(origin);
}
