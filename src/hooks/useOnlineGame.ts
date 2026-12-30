import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getApiBase, toWebSocketBase } from '../lib/config';
import type {
  ClientMessage,
  RoomInfo,
  RoomSnapshot,
  ServerMessage,
  SessionRecord,
} from '../shared/protocol';
import { isSeat } from '../shared/spaces';
import type { GameAction, Seat } from '../shared/types';

export const SESSION_KEY = 'skyteam:session:v1';
const MAX_AUTO_RETRIES = 6;

export type OnlineStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'fatal';

interface ConnectionTarget {
  code: string;
  token?: string;
  seat?: Seat;
}

interface CreateRoomResponse {
  code: string;
  seat: Seat;
  token: string;
}

export function normalizeCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

export function loadSession(): SessionRecord | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SessionRecord>;
    if (
      typeof parsed.code === 'string' &&
      /^[A-Z0-9]{4,8}$/.test(parsed.code) &&
      typeof parsed.token === 'string' &&
      parsed.token.length > 8 &&
      isSeat(parsed.seat)
    ) {
      return { code: parsed.code, token: parsed.token, seat: parsed.seat };
    }
  } catch {
    // ignore storage errors (private browsing, corrupt value)
  }
  return null;
}

export function saveSession(session: SessionRecord): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // A session can still live in memory for this tab.
  }
}

export function clearStoredSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

function setRoomInUrl(code: string | null): void {
  try {
    const url = new URL(window.location.href);
    if (code) url.searchParams.set('room', code);
    else url.searchParams.delete('room');
    window.history.replaceState({}, '', url.toString());
  } catch {
    // ignore
  }
}

async function readJson<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export interface OnlineGame {
  status: OnlineStatus;
  room: RoomSnapshot | null;
  seat: Seat | null;
  code: string | null;
  error: string | null;
  errorSeq: number;
  createRoom: (seat: Seat) => Promise<void>;
  joinRoom: (code: string, preferredSeat?: Seat) => Promise<void>;
  resume: (session: SessionRecord) => void;
  retry: () => void;
  leave: () => void;
  sendAction: (action: GameAction) => boolean;
  requestRematch: () => boolean;
  clearError: () => void;
}

/**
 * WebSocket client for the Cloudflare Worker. Reconnects automatically with
 * the stored seat token, keeps the latest redacted room snapshot, and never
 * stores or receives the other pilot's unplaced dice.
 */
export function useOnlineGame(): OnlineGame {
  const [status, setStatus] = useState<OnlineStatus>('idle');
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [seat, setSeat] = useState<Seat | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorSeq, setErrorSeq] = useState(0);

  const socketRef = useRef<WebSocket | null>(null);
  const targetRef = useRef<ConnectionTarget | null>(null);
  const manualCloseRef = useRef(false);
  const fatalRef = useRef(false);
  const retryCountRef = useRef(0);
  const retryTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const pushError = useCallback((message: string | null) => {
    setError(message);
    if (message) setErrorSeq((seq) => seq + 1);
  }, []);

  const clearRetryTimer = useCallback(() => {
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  const openSocket = useCallback(
    (target: ConnectionTarget, reconnecting = false) => {
      clearRetryTimer();
      targetRef.current = target;
      manualCloseRef.current = false;
      fatalRef.current = false;

      const previous = socketRef.current;
      if (previous) {
        previous.onopen = null;
        previous.onmessage = null;
        previous.onclose = null;
        previous.onerror = null;
        try {
          previous.close(1000, 'switch-flight');
        } catch {
          // ignore
        }
      }

      setCode(target.code);
      setStatus(reconnecting ? 'reconnecting' : 'connecting');

      const query = new URLSearchParams();
      if (target.token) query.set('token', target.token);
      else if (target.seat) query.set('seat', target.seat);
      const base = toWebSocketBase(getApiBase());
      const url = `${base}/api/rooms/${encodeURIComponent(target.code)}/ws?${query.toString()}`;

      let ws: WebSocket;
      try {
        ws = new WebSocket(url);
      } catch {
        if (!mountedRef.current) return;
        setStatus('fatal');
        setRoom(null);
        pushError('The online service address is invalid. Check public/config.js.');
        return;
      }
      socketRef.current = ws;

      ws.onmessage = (event) => {
        if (socketRef.current !== ws || !mountedRef.current) return;
        let message: ServerMessage;
        try {
          message = JSON.parse(String(event.data)) as ServerMessage;
        } catch {
          return;
        }
        switch (message.type) {
          case 'welcome': {
            retryCountRef.current = 0;
            targetRef.current = { code: message.room.code, token: message.token, seat: message.seat };
            saveSession({ code: message.room.code, token: message.token, seat: message.seat });
            setRoom(message.room);
            setSeat(message.seat);
            setCode(message.room.code);
            setStatus('connected');
            setError(null);
            setRoomInUrl(message.room.code);
            break;
          }
          case 'room':
            setRoom(message.room);
            break;
          case 'error':
            pushError(message.message);
            break;
          case 'fatal': {
            fatalRef.current = true;
            clearRetryTimer();
            const saved = loadSession();
            if (saved && saved.code === targetRef.current?.code) clearStoredSession();
            setRoom(null);
            setSeat(null);
            setStatus('fatal');
            setRoomInUrl(null);
            pushError(message.message);
            try {
              ws.close(4000, message.code);
            } catch {
              // ignore
            }
            break;
          }
          case 'pong':
            break;
        }
      };

      ws.onclose = () => {
        if (socketRef.current !== ws) return;
        socketRef.current = null;
        if (!mountedRef.current || manualCloseRef.current || fatalRef.current) return;
        const current = targetRef.current;
        if (!current) {
          setStatus('fatal');
          return;
        }
        if (retryCountRef.current < MAX_AUTO_RETRIES) {
          retryCountRef.current += 1;
          setStatus('reconnecting');
          const delay = Math.min(800 * retryCountRef.current, 3500);
          retryTimerRef.current = window.setTimeout(() => {
            if (mountedRef.current && !manualCloseRef.current) openSocket(current, true);
          }, delay);
        } else {
          setStatus('reconnecting');
          pushError('Connection lost. Check your signal, then press Reconnect.');
        }
      };

      ws.onerror = () => {
        // onclose handles retries with backoff.
      };
    },
    [clearRetryTimer, pushError],
  );

  useEffect(() => {
    mountedRef.current = true;
    // StrictMode remounts effects in development; a fresh mount is never a manual close.
    manualCloseRef.current = false;
    return () => {
      mountedRef.current = false;
      manualCloseRef.current = true;
      clearRetryTimer();
      const ws = socketRef.current;
      socketRef.current = null;
      if (ws) {
        ws.onclose = null;
        ws.onmessage = null;
        try {
          ws.close(1000, 'leaving');
        } catch {
          // ignore
        }
      }
    };
  }, [clearRetryTimer]);

  const failFriendly = useCallback(
    (message: string) => {
      if (!mountedRef.current) return;
      setStatus('fatal');
      setRoom(null);
      setSeat(null);
      pushError(message);
    },
    [pushError],
  );

  const createRoom = useCallback(
    async (requestedSeat: Seat) => {
      clearRetryTimer();
      retryCountRef.current = 0;
      setRoom(null);
      setSeat(null);
      setStatus('connecting');
      setError(null);
      try {
        const response = await fetch(`${getApiBase()}/api/rooms`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ seat: requestedSeat }),
        });
        const data = await readJson<CreateRoomResponse & { error?: string }>(response);
        if (!response.ok || !data?.code || !data.token) {
          failFriendly(data?.error ?? 'Could not create a flight right now. Please try again.');
          return;
        }
        if (!mountedRef.current) return;
        const session: SessionRecord = { code: data.code, token: data.token, seat: data.seat };
        saveSession(session);
        setCode(data.code);
        openSocket(session, false);
      } catch {
        failFriendly('Could not reach the online service. Check your connection and try again.');
      }
    },
    [clearRetryTimer, failFriendly, openSocket],
  );

  const joinRoom = useCallback(
    async (rawCode: string, preferredSeat?: Seat) => {
      const normalized = normalizeCode(rawCode);
      if (normalized.length < 4) {
        failFriendly('Enter the 5-character flight code from your co-pilot.');
        return;
      }
      clearRetryTimer();
      retryCountRef.current = 0;
      setRoom(null);
      setSeat(null);
      setCode(normalized);
      setStatus('connecting');
      setError(null);

      const saved = loadSession();
      if (saved && saved.code === normalized) {
        openSocket(saved, false);
        return;
      }

      try {
        const response = await fetch(`${getApiBase()}/api/rooms/${normalized}`);
        const info = await readJson<RoomInfo & { error?: string }>(response);
        if (!response.ok || !info) {
          failFriendly('Could not reach the online service. Check your connection and try again.');
          return;
        }
        if (!info.exists) {
          failFriendly(`No flight found with code ${normalized}. Check the code or ask for a new invite.`);
          return;
        }
        if (info.full) {
          failFriendly(`Flight ${normalized} already has two pilots at the controls.`);
          return;
        }
        if (!mountedRef.current) return;
        openSocket({ code: normalized, seat: preferredSeat }, false);
      } catch {
        failFriendly('Could not reach the online service. Check your connection and try again.');
      }
    },
    [clearRetryTimer, failFriendly, openSocket],
  );

  const resume = useCallback(
    (session: SessionRecord) => {
      clearRetryTimer();
      retryCountRef.current = 0;
      setRoom(null);
      setSeat(null);
      setCode(session.code);
      setStatus('connecting');
      setError(null);
      openSocket(session, false);
    },
    [clearRetryTimer, openSocket],
  );

  const retry = useCallback(() => {
    retryCountRef.current = 0;
    setError(null);
    const target = targetRef.current ?? loadSession() ?? undefined;
    if (target) openSocket(target, true);
    else setStatus('idle');
  }, [openSocket]);

  const leave = useCallback(() => {
    manualCloseRef.current = true;
    clearRetryTimer();
    const ws = socketRef.current;
    socketRef.current = null;
    if (ws) {
      ws.onclose = null;
      ws.onmessage = null;
      ws.onerror = null;
      try {
        ws.close(1000, 'leaving');
      } catch {
        // ignore
      }
    }
    clearStoredSession();
    targetRef.current = null;
    retryCountRef.current = 0;
    setRoom(null);
    setSeat(null);
    setCode(null);
    setStatus('idle');
    setError(null);
    setRoomInUrl(null);
  }, [clearRetryTimer]);

  const sendAction = useCallback(
    (action: GameAction): boolean => {
      const ws = socketRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN || !seat) {
        pushError('Still reconnecting — try that action again in a moment.');
        return false;
      }
      const message: ClientMessage = { type: 'action', action: { ...action, seat } };
      ws.send(JSON.stringify(message));
      return true;
    },
    [pushError, seat],
  );

  const requestRematch = useCallback((): boolean => {
    const ws = socketRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      pushError('Still reconnecting — try the rematch again in a moment.');
      return false;
    }
    const message: ClientMessage = { type: 'rematch' };
    ws.send(JSON.stringify(message));
    return true;
  }, [pushError]);

  const clearError = useCallback(() => setError(null), []);

  return useMemo(
    () => ({
      status,
      room,
      seat,
      code,
      error,
      errorSeq,
      createRoom,
      joinRoom,
      resume,
      retry,
      leave,
      sendAction,
      requestRematch,
      clearError,
    }),
    [
      status,
      room,
      seat,
      code,
      error,
      errorSeq,
      createRoom,
      joinRoom,
      resume,
      retry,
      leave,
      sendAction,
      requestRematch,
      clearError,
    ],
  );
}
