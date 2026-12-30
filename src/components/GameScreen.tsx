import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import { Board } from './Board';
import { PilotDock, type DockConnection } from './PilotDock';
import { TopBar } from './TopBar';
import {
  ConfirmPlacementModal,
  GameOverModal,
  LogModal,
  RerollModal,
  RulesModal,
  type ActionResult,
} from './Overlays';
import { playSound } from '../lib/sound';
import { targetHint } from '../lib/hints';
import {
  getPlacementError,
  getPlayableTargets,
} from '../shared/engine';
import { seatName, targetTitle } from '../shared/spaces';
import type { GameAction, GameState, Seat, TargetId } from '../shared/types';
import type { OnlineStatus } from '../hooks/useOnlineGame';

type SoundKind = Parameters<typeof playSound>[0];

interface ToastState {
  id: number;
  text: string;
  tone: 'info' | 'error' | 'good';
}

export interface GameScreenProps {
  state: GameState;
  viewer: Seat | null;
  interactive: boolean;
  mode: 'online' | 'hotseat';
  roomCode?: string | null;
  connections?: { self: DockConnection; other: DockConnection } | null;
  onlineStatus?: OnlineStatus;
  rematchVotes?: Record<Seat, boolean>;
  onAction: (action: GameAction) => ActionResult;
  onRematch?: () => void;
  onLeave: () => void;
  onFlyAgain?: () => void;
  externalError?: { message: string; seq: number } | null;
  onRetryConnection?: () => void;
}

interface ConfirmState {
  dieIndex: number;
  target: TargetId;
}

export function GameScreen({
  state,
  viewer,
  interactive,
  mode,
  roomCode,
  connections,
  onlineStatus,
  rematchVotes,
  onAction,
  onRematch,
  onLeave,
  onFlyAgain,
  externalError,
  onRetryConnection,
}: GameScreenProps) {
  const [selectedDie, setSelectedDie] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [rerollOpen, setRerollOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [overDismissed, setOverDismissed] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [soundOn, setSoundOn] = useState<boolean>(() => {
    try {
      return localStorage.getItem('skyteam:sound') !== 'off';
    } catch {
      return true;
    }
  });
  const soundRef = useRef(soundOn);
  soundRef.current = soundOn;
  const toastTimer = useRef<number | null>(null);
  const toastSeq = useRef(0);
  const prevStatus = useRef(state.status);

  const sfx = useCallback((kind: SoundKind) => {
    if (soundRef.current) playSound(kind);
  }, []);

  const notify = useCallback((text: string, tone: ToastState['tone'] = 'info', duration = 4200) => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastSeq.current += 1;
    setToast({ id: toastSeq.current, text, tone });
    toastTimer.current = window.setTimeout(() => setToast(null), duration);
  }, []);

  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  // Surface server-side rejections and connection errors as toasts.
  useEffect(() => {
    if (externalError && externalError.message) {
      notify(externalError.message, 'error', 5200);
    }
    // Only react to a new error sequence number.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalError?.seq]);

  // Drop a selected die whenever the turn, round, viewer or hand changes.
  useEffect(() => {
    setSelectedDie((current) => {
      if (current === null) return null;
      if (!viewer) return null;
      if (state.status !== 'playing' || state.phase !== 'placing' || state.turn !== viewer) return null;
      if (state.hands[viewer].dice[current] === null) return null;
      return current;
    });
    if (state.phase === 'gameOver' || state.status !== 'playing') {
      setConfirm(null);
      setRerollOpen(false);
    }
  }, [state.phase, state.status, state.turn, state.round, state.placementCount, viewer, state.hands, state]);

  // A new flight after a rematch should show the cockpit without the old result modal.
  useEffect(() => {
    if (state.status === 'playing' && state.phase !== 'gameOver') setOverDismissed(false);
  }, [state.status, state.phase]);

  // Win / lose stingers.
  useEffect(() => {
    if (prevStatus.current === state.status) return;
    if (state.status === 'won') sfx('win');
    else if (state.status === 'lost') sfx('lose');
    prevStatus.current = state.status;
  }, [state.status, sfx]);

  const legal = useMemo(() => {
    if (!viewer || selectedDie === null) return new Set<TargetId>();
    return new Set(getPlayableTargets(state, viewer, selectedDie));
  }, [state, viewer, selectedDie]);

  const myTurn = Boolean(viewer && state.status === 'playing' && state.phase === 'placing' && state.turn === viewer);

  const selectDie = (index: number) => {
    if (!viewer || !myTurn) return;
    if (selectedDie === index) {
      setSelectedDie(null);
      sfx('click');
      return;
    }
    const targets = getPlayableTargets(state, viewer, index);
    if (targets.length === 0) {
      sfx('bad');
      notify('That die has no legal station right now. Try another die, or reroll it.', 'error');
      return;
    }
    sfx('click');
    setSelectedDie(index);
  };

  const spaceClick = (target: TargetId) => {
    if (!viewer) return;
    if (selectedDie !== null && state.phase === 'placing' && state.turn === viewer && state.status === 'playing') {
      if (legal.has(target)) {
        sfx('click');
        setConfirm({ dieIndex: selectedDie, target });
        return;
      }
      const error = getPlacementError(state, viewer, selectedDie, target, 0);
      sfx('bad');
      notify(error ?? `${targetTitle(target)} is not available.`, 'error');
      return;
    }
    if (state.phase === 'placing' && state.turn !== viewer) {
      notify(`It's ${seatName(state.turn ?? 'pilot')}'s turn to place a die.`, 'info');
      return;
    }
    if (state.phase === 'rolling') {
      notify('Roll the dice first. Both pilots roll before placement begins.', 'info');
      return;
    }
    notify(targetHint(target), 'info', 6500);
  };

  const handleRoll = () => {
    if (!viewer) return;
    const result = onAction({ type: 'ROLL', seat: viewer });
    if (!result.ok) {
      sfx('bad');
      if (result.error) notify(result.error, 'error');
      return;
    }
    sfx('dice');
  };

  const handlePlace = (modifier: number): ActionResult => {
    if (!viewer || !confirm) return { ok: false, error: 'Nothing selected.' };
    const result = onAction({
      type: 'PLACE_DIE',
      seat: viewer,
      dieIndex: confirm.dieIndex,
      target: confirm.target,
      modifier,
    });
    if (result.ok) {
      sfx('place');
      setSelectedDie(null);
    } else {
      sfx('bad');
    }
    return result;
  };

  const handleReroll = (slots: number[], spend: boolean): ActionResult => {
    if (!viewer) return { ok: false, error: 'Nothing selected.' };
    const result = onAction({ type: 'REROLL', seat: viewer, slots, spend });
    if (result.ok) {
      sfx('dice');
      setSelectedDie(null);
    } else {
      sfx('bad');
    }
    return result;
  };

  const toggleSound = () => {
    setSoundOn((current) => {
      const next = !current;
      try {
        localStorage.setItem('skyteam:sound', next ? 'on' : 'off');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleOpenReroll = () => {
    if (!viewer) return;
    const remaining = state.hands[viewer].dice.filter((die) => die !== null).length;
    if (remaining === 0) {
      notify('All your dice are already placed this round.', 'info');
      return;
    }
    sfx('click');
    setRerollOpen(true);
  };

  const connFor = (seat: Seat): DockConnection | undefined => {
    if (!connections) return undefined;
    return seat === viewer ? connections.self : connections.other;
  };

  const gameOver = state.phase === 'gameOver' || state.status !== 'playing';
  const reconnecting = mode === 'online' && onlineStatus === 'reconnecting';

  return (
    <div className={`game-screen game-screen--${mode}`}>
      <TopBar
        state={state}
        viewer={viewer}
        mode={mode}
        roomCode={roomCode}
        soundOn={soundOn}
        onOpenLog={() => setLogOpen(true)}
        onOpenRules={() => setRulesOpen(true)}
        onToggleSound={toggleSound}
        onLeave={onLeave}
      />

      <main className="game-main">
        <PilotDock
          state={state}
          seat="pilot"
          viewer={viewer}
          interactive={interactive}
          selectedDie={selectedDie}
          onSelectDie={selectDie}
          onRoll={handleRoll}
          onOpenReroll={handleOpenReroll}
          connection={connFor('pilot')}
          hotseat={mode === 'hotseat'}
        />
        <Board state={state} legal={legal} legalTone={viewer} onSpaceClick={spaceClick} />
        <PilotDock
          state={state}
          seat="copilot"
          viewer={viewer}
          interactive={interactive}
          selectedDie={selectedDie}
          onSelectDie={selectDie}
          onRoll={handleRoll}
          onOpenReroll={handleOpenReroll}
          connection={connFor('copilot')}
          hotseat={mode === 'hotseat'}
        />
      </main>

      {reconnecting ? (
        <div className="conn-banner" role="status">
          <WifiOff size={16} />
          <span>Connection lost — reconnecting to the cockpit…</span>
          {onRetryConnection ? (
            <button type="button" className="btn btn--tiny" onClick={onRetryConnection}>
              <RefreshCw size={13} /> Retry now
            </button>
          ) : null}
        </div>
      ) : null}

      {selectedDie !== null && myTurn ? (
        <div className="selection-tip">
          <span>
            Die <strong>{viewer ? state.hands[viewer].dice[selectedDie] : ''}</strong> selected — tap a glowing station
          </span>
          <button type="button" onClick={() => setSelectedDie(null)}>
            Clear
          </button>
        </div>
      ) : null}

      {gameOver && overDismissed ? (
        <button type="button" className="result-reopen" onClick={() => setOverDismissed(false)}>
          Show flight result
        </button>
      ) : null}

      {toast ? (
        <div key={toast.id} className={`toast toast--${toast.tone}`} role="status" aria-live="polite">
          {toast.text}
        </div>
      ) : null}

      {confirm && viewer && state.phase === 'placing' ? (
        <ConfirmPlacementModal
          key={`${confirm.dieIndex}-${confirm.target}`}
          state={state}
          seat={viewer}
          dieIndex={confirm.dieIndex}
          target={confirm.target}
          onClose={() => setConfirm(null)}
          onConfirm={handlePlace}
        />
      ) : null}

      {rerollOpen && viewer ? (
        <RerollModal
          state={state}
          seat={viewer}
          onClose={() => setRerollOpen(false)}
          onConfirm={handleReroll}
        />
      ) : null}

      {rulesOpen ? <RulesModal onClose={() => setRulesOpen(false)} /> : null}
      {logOpen ? <LogModal state={state} onClose={() => setLogOpen(false)} /> : null}

      {gameOver && !overDismissed ? (
        <GameOverModal
          state={state}
          mode={mode}
          seat={viewer}
          rematchVotes={rematchVotes}
          onRematch={onRematch}
          onLeave={onLeave}
          onFlyAgain={mode === 'hotseat' ? onFlyAgain : undefined}
          onReview={() => setOverDismissed(true)}
        />
      ) : null}
    </div>
  );
}
