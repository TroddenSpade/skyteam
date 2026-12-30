import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  Copy,
  Headset,
  Link2,
  LoaderCircle,
  LogOut,
  Radio,
  Share2,
  Users,
  WifiOff,
} from 'lucide-react';
import { BrandMark, Logo } from './Brand';
import { normalizeCode, type OnlineGame } from '../hooks/useOnlineGame';
import { otherSeat, seatName } from '../shared/spaces';
import type { Seat } from '../shared/types';

interface OnlineScreenProps {
  online: OnlineGame;
  initialCode: string;
  onHome: () => void;
  onOpenRules: () => void;
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the legacy path
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

function inviteUrl(code: string, hostSeat: Seat): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('room', code);
  if (hostSeat === 'copilot') url.searchParams.set('seat', 'pilot');
  return url.toString();
}

function SeatRow({
  seat,
  you,
  waiting,
}: {
  seat: Seat;
  you: boolean;
  waiting: boolean;
}) {
  const Icon = seat === 'pilot' ? Compass : Headset;
  return (
    <div className={`lobby-seat lobby-seat--${seat} ${waiting ? 'is-waiting' : 'is-ready'}`}>
      <div className="lobby-seat-icon">
        <Icon size={22} />
      </div>
      <div className="lobby-seat-copy">
        <strong>{seatName(seat)} seat</strong>
        <small>
          {seat === 'pilot'
            ? 'Landing gear · Brakes · Axis · Engine · Radio'
            : 'Flaps · Radios ×2 · Axis · Engine · Focus'}
        </small>
      </div>
      <span className="lobby-seat-tag">
        {you ? (
          <>
            <Check size={13} /> You
          </>
        ) : waiting ? (
          'Waiting…'
        ) : (
          'Joined'
        )}
      </span>
    </div>
  );
}

function LobbyView({
  code,
  seat,
  onHome,
}: {
  code: string;
  seat: Seat;
  onHome: () => void;
}) {
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const link = useMemo(() => inviteUrl(code, seat), [code, seat]);
  const other = otherSeat(seat);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(null), 2200);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copy = async (kind: 'code' | 'link') => {
    const ok = await copyText(kind === 'code' ? code : link);
    if (ok) setCopied(kind);
  };

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Sky Team — fly with me',
          text: `Join my Sky Team flight ${code}. I'm in the ${seatName(seat)} seat.`,
          url: link,
        });
        return;
      } catch {
        // user cancelled or sharing unavailable: fall through to copy
      }
    }
    await copy('link');
  };

  return (
    <div className="lobby-screen">
      <header className="lobby-head">
        <Logo size={36} />
        <div className="lobby-head-right">
          <span className="mode-chip mode-chip--online">
            <i className="live-dot" /> Online flight <strong>{code}</strong>
          </span>
          <button type="button" className="top-btn top-btn--leave" onClick={onHome}>
            <LogOut size={16} /> <span>Leave</span>
          </button>
        </div>
      </header>

      <main className="lobby-main">
        <section className="lobby-code-card">
          <span className="modal-kicker modal-kicker--pilot">Waiting for your co-pilot</span>
          <h1>Share this flight code</h1>
          <p>
            Your co-pilot opens Sky Team, chooses <strong>Join a flight</strong>, and enters this code — or simply
            opens your invite link. The flight starts automatically the moment both seats are filled.
          </p>

          <div className="lobby-code" aria-label={`Flight code ${code}`}>
            {code.split('').map((letter, index) => (
              <span key={index} className="lobby-code-tile">
                {letter}
              </span>
            ))}
          </div>

          <div className="lobby-actions">
            <button type="button" className="btn btn--primary" onClick={() => void copy('link')}>
              {copied === 'link' ? <Check size={17} /> : <Link2 size={17} />}
              {copied === 'link' ? 'Invite link copied!' : 'Copy invite link'}
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => void copy('code')}>
              {copied === 'code' ? <Check size={16} /> : <Copy size={16} />}
              {copied === 'code' ? 'Code copied' : 'Copy code'}
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => void share()}>
              <Share2 size={16} /> Share
            </button>
          </div>

          <div className="lobby-link-preview">
            <span>{link}</span>
          </div>
        </section>

        <aside className="lobby-side">
          <div className="lobby-panel">
            <h2>Cockpit seats</h2>
            <SeatRow seat="pilot" you={seat === 'pilot'} waiting={seat !== 'pilot'} />
            <SeatRow seat="copilot" you={seat === 'copilot'} waiting={seat !== 'copilot'} />
            <p className="lobby-side-note">
              {seat === 'pilot'
                ? `You hold the Pilot seat. Your co-pilot will take the ${seatName(other)} seat.`
                : `You hold the Co-pilot seat. Your co-pilot takes the Pilot seat.`}
            </p>
          </div>

          <div className="lobby-panel lobby-panel--steps">
            <h2>Before takeoff</h2>
            <ol className="lobby-steps">
              <li>
                <span>1</span>
                <p>
                  <strong>Agree on a callsign.</strong> You may talk freely about the plan — never about the numbers
                  on your dice.
                </p>
              </li>
              <li>
                <span>2</span>
                <p>
                  <strong>Round 1 starts at 6,000 ft.</strong> Pilot rolls and places first; the first player
                  alternates every round.
                </p>
              </li>
              <li>
                <span>3</span>
                <p>
                  <strong>Land at YUL after seven rounds.</strong> Both Axis and Engine stations must be staffed
                  every single round.
                </p>
              </li>
            </ol>
            <p className="lobby-note">
              <Radio size={14} /> Flights expire after 24 hours without activity.
            </p>
          </div>

          <div className="lobby-waiting" role="status">
            <span className="waiting-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            Listening for the {seatName(other).toLowerCase()} to join…
          </div>
        </aside>
      </main>
    </div>
  );
}

export function OnlineScreen({ online, initialCode, onHome, onOpenRules }: OnlineScreenProps) {
  const [seat, setSeat] = useState<Seat>('pilot');
  const [codeInput, setCodeInput] = useState(() => normalizeCode(initialCode));
  const [pending, setPending] = useState<'create' | 'join' | null>(null);

  useEffect(() => {
    if (initialCode) setCodeInput(normalizeCode(initialCode));
  }, [initialCode]);

  useEffect(() => {
    if (online.status !== 'connecting') setPending(null);
  }, [online.status]);

  const connecting = online.status === 'connecting';

  const create = () => {
    if (connecting) return;
    setPending('create');
    void online.createRoom(seat);
  };

  const join = () => {
    if (connecting) return;
    if (normalizeCode(codeInput).length < 4) {
      setPending('join');
      void online.joinRoom(codeInput);
      return;
    }
    setPending('join');
    void online.joinRoom(codeInput);
  };

  if (online.status === 'connected' && online.room && online.seat && online.code && !online.room.game) {
    return (
      <LobbyView
        code={online.code}
        seat={online.seat}
        onHome={() => {
          online.leave();
          onHome();
        }}
      />
    );
  }

  const fatal = online.status === 'fatal';
  const reconnecting = online.status === 'reconnecting' && !online.room;

  return (
    <div className="online-screen">
      <header className="online-head">
        <Logo size={36} />
        <div className="online-head-right">
          <button type="button" className="top-btn" onClick={onOpenRules}>
            How to play
          </button>
          <button
            type="button"
            className="top-btn top-btn--leave"
            onClick={() => {
              online.leave();
              onHome();
            }}
          >
            <ArrowLeft size={16} /> <span>Home</span>
          </button>
        </div>
      </header>

      <main className="online-main">
        <section className="online-intro">
          <span className="home-kicker">
            <span className="home-kicker-line" /> Online flights
          </span>
          <h1>
            Share a code.
            <br />
            <em>Fly together.</em>
          </h1>
          <p>
            You and your co-pilot each open Sky Team on your own device. Create a room, share the five-letter code,
            and the flight begins as soon as the second seat is claimed.
          </p>

          <ul className="online-points">
            <li>
              <span>
                <Compass size={17} />
              </span>
              <div>
                <strong>Each pilot sees only their own dice</strong>
                <small>Unplaced dice are hidden from the other seat — no peeking, no screenshots.</small>
              </div>
            </li>
            <li>
              <span>
                <Users size={17} />
              </span>
              <div>
                <strong>Reconnect right where you left off</strong>
                <small>Your seat is saved on this device for the flight, even after a refresh or a tunnel.</small>
              </div>
            </li>
            <li>
              <span>
                <Link2 size={17} />
              </span>
              <div>
                <strong>One tap to invite</strong>
                <small>The invite link opens Sky Team with the flight code already filled in.</small>
              </div>
            </li>
          </ul>
        </section>

        <section className="online-forms">
          {fatal ? (
            <div className="online-card online-card--fatal" role="alert">
              <div className="online-fatal-icon">
                <WifiOff size={24} />
              </div>
              <h2>We couldn&apos;t get you into the cockpit</h2>
              <p>{online.error ?? 'Something went wrong while contacting the online service.'}</p>
              <div className="online-fatal-actions">
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => {
                    online.leave();
                  }}
                >
                  Start over
                </button>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => {
                    online.leave();
                    onHome();
                  }}
                >
                  Back to home
                </button>
              </div>
              <small>Local pass &amp; play works without any connection.</small>
            </div>
          ) : reconnecting ? (
            <div className="online-card online-card--fatal">
              <div className="online-fatal-icon online-fatal-icon--spin">
                <LoaderCircle size={24} />
              </div>
              <h2>Still trying to reach your flight…</h2>
              <p>{online.error ?? 'The connection dropped. We are trying to reconnect with your saved seat.'}</p>
              <div className="online-fatal-actions">
                <button type="button" className="btn btn--primary" onClick={online.retry}>
                  Try again
                </button>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => {
                    online.leave();
                  }}
                >
                  Back
                </button>
              </div>
            </div>
          ) : (
            <>
              {online.error ? (
                <div className="online-error" role="alert">
                  {online.error}
                </div>
              ) : null}

              <div className="online-card">
                <div className="online-card-head">
                  <span className="online-step">01</span>
                  <div>
                    <h2>Create a flight</h2>
                    <p>Pick your seat. You&apos;ll get a code and an invite link to share.</p>
                  </div>
                </div>

                <div className="seat-picker" role="group" aria-label="Choose your seat">
                  <button
                    type="button"
                    className={`seat-option seat-option--pilot ${seat === 'pilot' ? 'is-active' : ''}`}
                    onClick={() => setSeat('pilot')}
                    aria-pressed={seat === 'pilot'}
                  >
                    <Compass size={20} />
                    <span>
                      <strong>Pilot</strong>
                      <small>Gear · Brakes · Radio</small>
                    </span>
                  </button>
                  <button
                    type="button"
                    className={`seat-option seat-option--copilot ${seat === 'copilot' ? 'is-active' : ''}`}
                    onClick={() => setSeat('copilot')}
                    aria-pressed={seat === 'copilot'}
                  >
                    <Headset size={20} />
                    <span>
                      <strong>Co-pilot</strong>
                      <small>Flaps · 2 Radios</small>
                    </span>
                  </button>
                </div>

                <button
                  type="button"
                  className="btn btn--primary btn--block"
                  onClick={create}
                  disabled={connecting}
                >
                  {connecting && pending === 'create' ? (
                    <>
                      <LoaderCircle size={18} className="spin" /> Creating your flight…
                    </>
                  ) : (
                    <>
                      <Users size={18} /> Create flight as {seatName(seat)} <ArrowRight size={16} />
                    </>
                  )}
                </button>
              </div>

              <div className="online-divider">
                <span>or</span>
              </div>

              <div className="online-card">
                <div className="online-card-head">
                  <span className="online-step online-step--copilot">02</span>
                  <div>
                    <h2>Join a flight</h2>
                    <p>Enter the 5-character code from your co-pilot. You&apos;ll take the open seat.</p>
                  </div>
                </div>
                <form
                  className="join-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    join();
                  }}
                >
                  <input
                    className="join-input"
                    value={codeInput}
                    onChange={(event) => setCodeInput(normalizeCode(event.target.value).slice(0, 5))}
                    placeholder="ABC12"
                    aria-label="Flight code"
                    autoCapitalize="characters"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={5}
                    disabled={connecting}
                  />
                  <button type="submit" className="btn btn--copilot" disabled={connecting || codeInput.length < 4}>
                    {connecting && pending === 'join' ? (
                      <>
                        <LoaderCircle size={17} className="spin" /> Joining…
                      </>
                    ) : (
                      <>
                        Join flight <ArrowRight size={16} />
                      </>
                    )}
                  </button>
                </form>
                <p className="join-note">
                  <BrandMark size={14} /> No code? Ask your co-pilot to send the invite link instead.
                </p>
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
