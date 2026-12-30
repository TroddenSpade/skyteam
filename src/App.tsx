import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { GameScreen } from './components/GameScreen';
import { HomeScreen } from './components/HomeScreen';
import { OnlineScreen } from './components/OnlineScreen';
import { HandoffCurtain, RulesModal } from './components/Overlays';
import { PwaPrompts } from './components/PwaPrompts';
import { loadSession, normalizeCode, useOnlineGame } from './hooks/useOnlineGame';
import { useLocalGame } from './hooks/useLocalGame';
import { useInstallPrompt } from './hooks/useInstallPrompt';
import { usePortrait } from './hooks/usePortrait';
import { useGameFullscreen } from './hooks/useGameFullscreen';
import type { SessionRecord } from './shared/protocol';
import { isSeat, otherSeat } from './shared/spaces';
import type { GameAction } from './shared/types';

type Screen = 'home' | 'online' | 'local';

const STAGE_WIDTH = 1280;
const STAGE_HEIGHT = 640;

/**
 * Fixed 1280×640 design canvas scaled to fit the available space. Combined
 * with the portrait rotation on #root, the whole app stays landscape on phones
 * and keeps the Pilot dock on the far left and the Co-pilot dock on the far right.
 */
function Stage({ children }: { children: ReactNode }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const update = () => {
      // clientWidth/clientHeight are layout (pre-rotation) dimensions; the
      // bounding rect would already include the portrait rotation.
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (width <= 0 || height <= 0) return;
      setScale(Math.min(width / STAGE_WIDTH, height / STAGE_HEIGHT));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(host);
    window.addEventListener('orientationchange', update);
    window.addEventListener('resize', update);
    return () => {
      observer.disconnect();
      window.removeEventListener('orientationchange', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return (
    <div className="stage-host" ref={hostRef}>
      <div
        className="stage"
        style={{
          width: STAGE_WIDTH,
          height: STAGE_HEIGHT,
          transform: `translate(-50%, -50%) scale(${scale})`,
        }}
      >
        {children}
      </div>
    </div>
  );
}

export default function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [rulesOpen, setRulesOpen] = useState(false);
  const [savedSession, setSavedSession] = useState<SessionRecord | null>(() => loadSession());
  const [initialCode, setInitialCode] = useState('');
  const online = useOnlineGame();
  const local = useLocalGame();
  const install = useInstallPrompt();
  const portrait = usePortrait();
  const { resume: resumeSession, joinRoom: joinRoomByCode } = online;

  const onlineGameView =
    screen === 'online' &&
    (online.status === 'connected' || online.status === 'reconnecting') &&
    Boolean(online.room?.game && online.room && online.seat && online.code);
  const inGame = screen === 'local' || onlineGameView;

  // Only the cockpit rotates in portrait. Menus and lobbies stay upright.
  useLayoutEffect(() => {
    document.getElementById('root')?.classList.toggle('is-game', inGame);
  }, [inGame]);
  useGameFullscreen(inGame);

  // Deep link (?room=CODE): resume this device's saved seat, or join as the open seat.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const room = normalizeCode(params.get('room') ?? '');
    if (room.length < 4) return;
    setInitialCode(room);
    setScreen('online');
    const saved = loadSession();
    if (saved && saved.code === room) {
      resumeSession(saved);
    } else {
      const seatParam = params.get('seat');
      void joinRoomByCode(room, isSeat(seatParam) ? seatParam : undefined);
    }
  }, [resumeSession, joinRoomByCode]);

  // Keep the "Resume flight" shortcut on the home screen in sync with the saved session.
  useEffect(() => {
    if (online.status === 'connected' && online.code && online.seat) {
      setSavedSession({ code: online.code, token: '', seat: online.seat });
      const stored = loadSession();
      if (stored) setSavedSession(stored);
    }
  }, [online.status, online.code, online.seat]);

  const goHome = useCallback(() => {
    setSavedSession(loadSession());
    setScreen('home');
  }, []);

  const playOnline = useCallback(() => {
    setInitialCode('');
    setScreen('online');
  }, []);

  const playLocal = useCallback(() => {
    local.restart();
    setScreen('local');
  }, [local]);

  const leaveLocal = useCallback(() => {
    local.restart();
    setScreen('home');
  }, [local]);

  const leaveOnline = useCallback(() => {
    online.leave();
    setSavedSession(null);
    setScreen('home');
  }, [online]);

  const resumeOnline = useCallback(
    (session: SessionRecord) => {
      setInitialCode(session.code);
      setScreen('online');
      online.resume(session);
    },
    [online],
  );

  const onlineAction = useCallback(
    (action: GameAction) => {
      const ok = online.sendAction(action);
      return { ok };
    },
    [online],
  );

  const onlineRematch = useCallback(() => {
    online.requestRematch();
  }, [online]);

  const onlineRoom = online.room;
  const onlineGame = onlineRoom?.game ?? null;
  let content: ReactNode;

  if (screen === 'local') {
    if (local.state.phase === 'gameOver' || local.state.status !== 'playing') {
      content = (
        <GameScreen
          state={local.state}
          viewer={null}
          interactive={false}
          mode="hotseat"
          onAction={local.send}
          onLeave={leaveLocal}
          onFlyAgain={local.restart}
        />
      );
    } else if (local.handoff) {
      content = (
        <HandoffCurtain
          handoff={local.handoff}
          onAcknowledge={local.acknowledgeHandoff}
          onExit={leaveLocal}
        />
      );
    } else if (local.activeSeat) {
      content = (
        <GameScreen
          state={local.state}
          viewer={local.activeSeat}
          interactive
          mode="hotseat"
          onAction={local.send}
          onLeave={leaveLocal}
          onFlyAgain={local.restart}
        />
      );
    } else {
      content = <div className="blank-screen" />;
    }
  } else if (
    screen === 'online' &&
    (online.status === 'connected' || online.status === 'reconnecting') &&
    onlineRoom &&
    onlineGame &&
    online.seat &&
    online.code
  ) {
    const room = onlineRoom;
    const mySeat = online.seat;
    const other = otherSeat(mySeat);
    content = (
      <GameScreen
        state={onlineGame}
        viewer={mySeat}
        interactive={online.status === 'connected'}
        mode="online"
        roomCode={online.code}
        connections={{
          self: { present: room.presence[mySeat], claimed: room.seats[mySeat] },
          other: { present: room.presence[other], claimed: room.seats[other] },
        }}
        onlineStatus={online.status}
        rematchVotes={room.rematchVotes}
        onAction={onlineAction}
        onRematch={onlineRematch}
        onLeave={leaveOnline}
        externalError={online.error ? { message: online.error, seq: online.errorSeq } : null}
        onRetryConnection={online.retry}
      />
    );
  } else if (screen === 'online') {
    content = (
      <OnlineScreen
        online={online}
        initialCode={initialCode}
        onHome={goHome}
        onOpenRules={() => setRulesOpen(true)}
      />
    );
  } else {
    content = (
      <HomeScreen
        onPlayOnline={playOnline}
        onPlayLocal={playLocal}
        onOpenRules={() => setRulesOpen(true)}
        install={install}
        savedSession={savedSession}
        onResume={resumeOnline}
      />
    );
  }

  const frame = (
    <div className={`app-frame${portrait && !inGame ? ' app-frame--page' : ''}`}>
      {content}
      {rulesOpen ? <RulesModal onClose={() => setRulesOpen(false)} /> : null}
      <PwaPrompts />
    </div>
  );

  // Landscape keeps the scaled 1280×640 stage; portrait menus become an upright
  // scrolling column, while an active flight still uses the rotated stage.
  return portrait && !inGame ? frame : <Stage>{frame}</Stage>;
}
