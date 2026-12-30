import { isSeat } from '../src/shared/spaces';
import type { Seat } from '../src/shared/types';
import { isOriginAllowed, type Env } from './env';
import { GameRoom } from './room';

export { GameRoom };

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 5;

function makeCode(): string {
  const bytes = new Uint8Array(CODE_LENGTH);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => CODE_ALPHABET[byte & 31]).join('');
}

function corsHeaders(origin: string | null): Headers {
  const headers = new Headers();
  headers.set('Vary', 'Origin');
  headers.set('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'content-type');
  headers.set('Access-Control-Max-Age', '86400');
  if (origin) headers.set('Access-Control-Allow-Origin', origin);
  return headers;
}

function jsonResponse(data: unknown, status: number, extraHeaders?: HeadersInit): Response {
  const headers = new Headers(extraHeaders);
  headers.set('content-type', 'application/json; charset=utf-8');
  headers.set('cache-control', 'no-store');
  return new Response(JSON.stringify(data), { status, headers });
}

async function createRoom(request: Request, env: Env): Promise<Response> {
  let seat: Seat = 'pilot';
  try {
    const body = (await request.json()) as { seat?: unknown };
    if (isSeat(body?.seat)) seat = body.seat;
  } catch {
    // Empty or non-JSON body uses the Pilot seat.
  }

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = makeCode();
    const id = env.ROOMS.idFromName(code);
    const stub = env.ROOMS.get(id);
    const createUrl = new URL('https://room.internal/create');
    createUrl.searchParams.set('code', code);
    const response = await stub.fetch(
      new Request(createUrl.toString(), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ seat }),
      }),
    );
    if (response.status === 409) continue;
    if (!response.ok) {
      return jsonResponse({ error: 'Could not create a flight. Try again.' }, 500);
    }
    const result = (await response.json()) as { seat: Seat; token: string };
    return jsonResponse({ code, seat: result.seat, token: result.token }, 201);
  }
  return jsonResponse({ error: 'Could not allocate a room code. Try again.' }, 503);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const origin = request.headers.get('Origin');
    const cors = corsHeaders(origin && isOriginAllowed(origin, env) ? origin : null);

    if (request.method === 'OPTIONS') {
      if (origin && !isOriginAllowed(origin, env)) {
        return new Response(null, { status: 403, headers: cors });
      }
      return new Response(null, { status: 204, headers: cors });
    }

    if (path === '/' || path === '/api/health') {
      return jsonResponse({ ok: true, service: 'skyteam-online', rooms: 'durable-objects' }, 200, cors);
    }

    // Browser origins must be allowlisted for state-changing HTTP requests.
    if (request.method !== 'GET' && origin && !isOriginAllowed(origin, env)) {
      return jsonResponse({ error: 'Origin not allowed.' }, 403, cors);
    }

    if (path === '/api/rooms' && request.method === 'POST') {
      try {
        const response = await createRoom(request, env);
        const headers = new Headers(response.headers);
        cors.forEach((value, key) => headers.set(key, value));
        return new Response(response.body, { status: response.status, headers });
      } catch {
        return jsonResponse({ error: 'Could not create a flight. Try again.' }, 500, cors);
      }
    }

    const match = /^\/api\/rooms\/([A-Za-z0-9]{4,8})(\/ws)?$/.exec(path);
    if (!match) {
      return jsonResponse({ error: 'Not found.' }, 404, cors);
    }
    const code = match[1].toUpperCase();
    const isSocket = Boolean(match[2]);
    const stub = env.ROOMS.get(env.ROOMS.idFromName(code));

    if (isSocket) {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        return jsonResponse({ error: 'Expected a WebSocket upgrade.' }, 426, cors);
      }
      try {
        return await stub.fetch(request);
      } catch {
        return jsonResponse({ error: 'Could not reach the flight room.' }, 502, cors);
      }
    }

    if (request.method === 'GET') {
      try {
        const infoUrl = new URL('https://room.internal/info');
        const response = await stub.fetch(new Request(infoUrl.toString()));
        const headers = new Headers(response.headers);
        cors.forEach((value, key) => headers.set(key, value));
        headers.set('cache-control', 'no-store');
        return new Response(response.body, { status: response.status, headers });
      } catch {
        return jsonResponse({ error: 'Could not reach the flight room.' }, 502, cors);
      }
    }

    return jsonResponse({ error: 'Method not allowed.' }, 405, cors);
  },
} satisfies ExportedHandler<Env>;
