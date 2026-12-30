import { applyAction, createGame, defaultRng, GameRuleError } from '../src/shared/engine';
import type {
  ClientMessage,
  RoomInfo,
  RoomSnapshot,
  ServerMessage,
} from '../src/shared/protocol';
import { redactGameForSeat } from '../src/shared/redact';
import { isSeat } from '../src/shared/spaces';
import { SEATS, type GameAction, type GameState, type Seat } from '../src/shared/types';
import { isOriginAllowed, type Env } from './env';

export const ROOM_TTL_MS = 24 * 60 * 60 * 1000;

interface PlayerRecord {
  seat: Seat;
  token: string;
  joinedAt: number;
}

interface RoomRecord {
  code: string;
  players: Partial<Record<Seat, PlayerRecord>>;
  game: GameState | null;
  rematchVotes: Record<Seat, boolean>;
  createdAt: number;
  updatedAt: number;
}

interface SocketAttachment {
  seat: Seat;
  token: string;
}

function emptyVotes(): Record<Seat, boolean> {
  return { pilot: false, copilot: false };
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

/**
 * One Durable Object per room code. All game authority lives here:
 * tokens, private dice, rules validation, presence and rematch voting.
 */
export class GameRoom implements DurableObject {
  private readonly ctx: DurableObjectState;
  private readonly env: Env;
  private room: RoomRecord | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    this.ctx = ctx;
    this.env = env;
    this.ctx.blockConcurrencyWhile(async () => {
      this.room = (await this.ctx.storage.get<RoomRecord>('room')) ?? null;
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/create' && request.method === 'POST') {
      return this.handleCreate(request);
    }
    if (path === '/info') {
      return this.handleInfo();
    }
    if (path === '/ws' || path.endsWith('/ws')) {
      const upgrade = request.headers.get('Upgrade');
      if (!upgrade || upgrade.toLowerCase() !== 'websocket') {
        return json({ error: 'Expected a WebSocket upgrade.' }, 426);
      }
      return this.handleWebSocket(request);
    }
    return json({ error: 'Not found.' }, 404);
  }

  private async handleCreate(request: Request): Promise<Response> {
    if (this.room) {
      return json({ error: 'Room code already exists.' }, 409);
    }
    let requestedSeat: Seat = 'pilot';
    try {
      const body = (await request.json()) as { seat?: unknown };
      if (isSeat(body.seat)) requestedSeat = body.seat;
    } catch {
      // default seat
    }
    const code = new URL(request.url).searchParams.get('code')?.toUpperCase() ?? '';
    const now = Date.now();
    const token = crypto.randomUUID();
    this.room = {
      code,
      players: { [requestedSeat]: { seat: requestedSeat, token, joinedAt: now } },
      game: null,
      rematchVotes: emptyVotes(),
      createdAt: now,
      updatedAt: now,
    };
    await this.persist();
    return json({ ok: true, seat: requestedSeat, token }, 201);
  }

  private handleInfo(): Response {
    if (!this.room) {
      const info: RoomInfo = { exists: false, full: false, started: false };
      return json(info);
    }
    const info: RoomInfo = {
      exists: true,
      full: SEATS.every((seat) => Boolean(this.room?.players[seat])),
      started: this.room.game !== null,
    };
    return json(info);
  }

  private async handleWebSocket(request: Request): Promise<Response> {
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    // Accept first so the browser receives a structured fatal message instead
    // of an opaque network error when a room is missing or full.
    const tags: string[] = [];
    this.ctx.acceptWebSocket(server, tags);

    if (!isOriginAllowed(request.headers.get('Origin'), this.env)) {
      this.sendAndClose(server, {
        type: 'fatal',
        code: 'BAD_ORIGIN',
        message: 'This origin is not allowed to join flights.',
      }, 4003, 'bad-origin');
      return new Response(null, { status: 101, webSocket: client });
    }

    if (!this.room) {
      this.sendAndClose(server, {
        type: 'fatal',
        code: 'ROOM_NOT_FOUND',
        message: 'No flight found with that code. It may have expired.',
      }, 4004, 'not-found');
      return new Response(null, { status: 101, webSocket: client });
    }

    const url = new URL(request.url);
    const requestedToken = url.searchParams.get('token') ?? '';
    const requestedSeat = url.searchParams.get('seat');
    const room = this.room;
    const now = Date.now();

    let seat: Seat | null = null;
    let token = '';

    if (requestedToken) {
      seat = SEATS.find((candidate) => room.players[candidate]?.token === requestedToken) ?? null;
      if (seat) token = requestedToken;
    }

    if (!seat) {
      const openSeats = SEATS.filter((candidate) => !room.players[candidate]);
      if (openSeats.length === 0) {
        const hasSession = Boolean(requestedToken);
        this.sendAndClose(
          server,
          {
            type: 'fatal',
            code: hasSession ? 'BAD_SESSION' : 'ROOM_FULL',
            message: hasSession
              ? 'That seat session is no longer valid. Ask for a new invite or create a room.'
              : 'Both seats in this cockpit are already taken.',
          },
          hasSession ? 4003 : 4009,
          hasSession ? 'bad-session' : 'full',
        );
        return new Response(null, { status: 101, webSocket: client });
      }
      seat =
        isSeat(requestedSeat) && openSeats.includes(requestedSeat) ? requestedSeat : openSeats[0];
      token = crypto.randomUUID();
      room.players[seat] = { seat, token, joinedAt: now };
      if (SEATS.every((candidate) => Boolean(room.players[candidate])) && !room.game) {
        room.game = createGame();
        room.rematchVotes = emptyVotes();
      }
      room.updatedAt = now;
      await this.persist();
    } else {
      room.updatedAt = now;
      await this.persist();
    }

    const attachment: SocketAttachment = { seat, token };
    server.serializeAttachment(attachment);

    this.safeSend(server, {
      type: 'welcome',
      seat,
      token,
      room: this.snapshotFor(seat),
    });
    this.broadcastRoom();
    return new Response(null, { status: 101, webSocket: client });
  }

  private async persist(): Promise<void> {
    if (!this.room) return;
    this.room.updatedAt = Date.now();
    await this.ctx.storage.put('room', this.room);
    await this.ctx.storage.setAlarm(Date.now() + ROOM_TTL_MS);
  }

  private socketsWithAttachment(): Array<{ ws: WebSocket; attachment: SocketAttachment }> {
    const result: Array<{ ws: WebSocket; attachment: SocketAttachment }> = [];
    for (const ws of this.ctx.getWebSockets()) {
      const attachment = ws.deserializeAttachment() as SocketAttachment | null;
      if (attachment?.seat && attachment.token) result.push({ ws, attachment });
    }
    return result;
  }

  private validSockets(): Array<{ ws: WebSocket; attachment: SocketAttachment }> {
    if (!this.room) return [];
    const room = this.room;
    return this.socketsWithAttachment().filter(
      ({ attachment }) => room.players[attachment.seat]?.token === attachment.token,
    );
  }

  private snapshotFor(viewer: Seat): RoomSnapshot {
    const room = this.room;
    const live = new Set(this.validSockets().map(({ attachment }) => attachment.seat));
    return {
      code: room?.code ?? '',
      seats: {
        pilot: Boolean(room?.players.pilot),
        copilot: Boolean(room?.players.copilot),
      },
      presence: {
        pilot: live.has('pilot'),
        copilot: live.has('copilot'),
      },
      rematchVotes: {
        pilot: room?.rematchVotes.pilot ?? false,
        copilot: room?.rematchVotes.copilot ?? false,
      },
      game: room?.game ? redactGameForSeat(room.game, viewer) : null,
    };
  }

  private safeSend(ws: WebSocket, message: ServerMessage): void {
    try {
      ws.send(JSON.stringify(message));
    } catch {
      // The socket is already closing; close handlers refresh presence.
    }
  }

  private sendAndClose(ws: WebSocket, message: ServerMessage, code: number, reason: string): void {
    this.safeSend(ws, message);
    try {
      ws.close(code, reason);
    } catch {
      // already closed
    }
  }

  private broadcastRoom(): void {
    for (const { ws, attachment } of this.validSockets()) {
      this.safeSend(ws, { type: 'room', room: this.snapshotFor(attachment.seat) });
    }
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    if (typeof raw !== 'string') return;
    const attachment = ws.deserializeAttachment() as SocketAttachment | null;
    if (!attachment || !this.room) return;
    const player = this.room.players[attachment.seat];
    if (!player || player.token !== attachment.token) {
      this.sendAndClose(
        ws,
        { type: 'fatal', code: 'BAD_SESSION', message: 'Your seat session is no longer valid.' },
        4003,
        'bad-session',
      );
      return;
    }

    let message: ClientMessage;
    try {
      message = JSON.parse(raw) as ClientMessage;
    } catch {
      this.safeSend(ws, { type: 'error', message: 'Malformed message.' });
      return;
    }
    if (!message || typeof message !== 'object') return;

    switch (message.type) {
      case 'ping':
        this.safeSend(ws, { type: 'pong' });
        return;
      case 'action':
        await this.handleAction(ws, attachment, message.action);
        return;
      case 'rematch':
        await this.handleRematch(ws, attachment);
        return;
      default:
        this.safeSend(ws, { type: 'error', message: 'Unknown message type.' });
    }
  }

  private async handleAction(ws: WebSocket, attachment: SocketAttachment, action: GameAction): Promise<void> {
    const room = this.room;
    if (!room?.game) {
      this.safeSend(ws, { type: 'error', message: 'The flight has not started yet.' });
      return;
    }
    if (!action || typeof action !== 'object') {
      this.safeSend(ws, { type: 'error', message: 'Malformed action.' });
      return;
    }
    // The seat always comes from the authenticated socket, never from the payload.
    const safeAction = { ...action, seat: attachment.seat } as GameAction;
    try {
      const next = applyAction(room.game, safeAction, defaultRng());
      room.game = next;
      await this.persist();
      this.broadcastRoom();
    } catch (error) {
      const message =
        error instanceof GameRuleError ? error.message : 'The action could not be applied.';
      this.safeSend(ws, { type: 'error', message });
    }
  }

  private async handleRematch(ws: WebSocket, attachment: SocketAttachment): Promise<void> {
    const room = this.room;
    if (!room?.game) {
      this.safeSend(ws, { type: 'error', message: 'No finished flight to rematch.' });
      return;
    }
    if (room.game.status === 'playing') {
      this.safeSend(ws, { type: 'error', message: 'Finish the current flight first.' });
      return;
    }
    room.rematchVotes[attachment.seat] = true;
    if (room.rematchVotes.pilot && room.rematchVotes.copilot) {
      room.game = createGame();
      room.rematchVotes = emptyVotes();
    }
    await this.persist();
    this.broadcastRoom();
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    try {
      ws.close(code === 1005 ? 1000 : code, reason);
    } catch {
      // already closed
    }
    // Presence changed for the remaining sockets.
    this.broadcastRoom();
  }

  async webSocketError(_ws: WebSocket): Promise<void> {
    this.broadcastRoom();
  }

  async alarm(): Promise<void> {
    for (const ws of this.ctx.getWebSockets()) {
      this.sendAndClose(
        ws,
        { type: 'fatal', code: 'ROOM_NOT_FOUND', message: 'This flight expired after 24 hours of inactivity.' },
        4004,
        'expired',
      );
    }
    this.room = null;
    await this.ctx.storage.deleteAll();
  }
}
