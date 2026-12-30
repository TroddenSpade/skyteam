import {
  ArrowRight,
  BookOpen,
  Check,
  Coffee,
  Dices,
  Download,
  Globe,
  Play,
  Smartphone,
  Users,
  WifiOff,
} from 'lucide-react';
import { Attitude } from './Attitude';
import { BrandMark, Logo, PlaneGlyph } from './Brand';
import { Dice } from './Dice';
import type { InstallState } from '../hooks/useInstallPrompt';
import type { SessionRecord } from '../shared/protocol';
import { seatName } from '../shared/spaces';
import { REPO_URL } from '../lib/config';

interface HomeScreenProps {
  onPlayOnline: () => void;
  onPlayLocal: () => void;
  onOpenRules: () => void;
  install: InstallState;
  savedSession: SessionRecord | null;
  onResume: (session: SessionRecord) => void;
}

export function HomeScreen({
  onPlayOnline,
  onPlayLocal,
  onOpenRules,
  install,
  savedSession,
  onResume,
}: HomeScreenProps) {
  const handleInstall = () => {
    void install.install();
  };

  return (
    <div className="home-screen">
      <div className="home-topline">
        <Logo size={36} />
        <div className="home-topline-right">
          <span className="home-badge">
            <Globe size={13} /> Online rooms
          </span>
          <span className="home-badge">
            <WifiOff size={13} /> Offline pass &amp; play
          </span>
          <button type="button" className="home-link" onClick={onOpenRules}>
            <BookOpen size={15} /> How to play
          </button>
        </div>
      </div>

      <div className="home-grid">
        <section className="home-copy">
          <span className="home-kicker">
            <span className="home-kicker-line" /> Fan-made cockpit co-op
          </span>
          <h1>
            Two pilots.
            <br />
            One cockpit.
            <br />
            <em>Seven rounds.</em>
          </h1>
          <p className="home-lead">
            Bring the airliner down from 6,000 ft to a smooth landing at Montreal-Trudeau. Plan every move
            together — but never talk about the numbers on your dice.
          </p>

          <div className="home-ctas">
            <button type="button" className="btn btn--hero btn--online" onClick={onPlayOnline}>
              <Users size={20} />
              <span>
                <strong>Play online</strong>
                <small>Invite a co-pilot with a flight code</small>
              </span>
              <ArrowRight size={18} className="btn-arrow" />
            </button>
            <button type="button" className="btn btn--hero btn--local" onClick={onPlayLocal}>
              <Dices size={20} />
              <span>
                <strong>Pass &amp; play</strong>
                <small>Share one device behind a privacy curtain</small>
              </span>
              <ArrowRight size={18} className="btn-arrow" />
            </button>
          </div>

          {savedSession ? (
            <button type="button" className="home-resume" onClick={() => onResume(savedSession)}>
              <span className="home-resume-dot" />
              <span>
                <small>Flight in progress</small>
                <strong>
                  Resume {savedSession.code} as {seatName(savedSession.seat)}
                </strong>
              </span>
              <ArrowRight size={16} />
            </button>
          ) : null}

          <div className="home-secondary">
            {install.canInstall ? (
              <button type="button" className="btn btn--soft" onClick={handleInstall}>
                <Download size={16} /> Install app
              </button>
            ) : install.installed ? (
              <span className="home-installed">
                <Check size={14} /> Installed — ready for takeoff
              </span>
            ) : install.isIOS ? (
              <span className="home-ios-hint">
                <Smartphone size={14} /> On iPhone or iPad: Share → <strong>Add to Home Screen</strong>
              </span>
            ) : null}
            <span className="home-note">Free · No account · Works offline in pass &amp; play</span>
          </div>
        </section>

        <section className="home-visual" aria-label="Cockpit preview">
          <div className="hero-glow" aria-hidden="true" />
          <div className="hero-ticket">
            <div className="hero-ticket-top">
              <div className="hero-ticket-id">
                <BrandMark size={34} />
                <div>
                  <strong>SKY TEAM · ST 737</strong>
                  <small>YUL approach briefing</small>
                </div>
              </div>
              <span className="hero-cleared">
                <i /> Cleared to land
              </span>
            </div>

            <div className="hero-route">
              <div className="hero-point">
                <small>FROM</small>
                <strong>6,000 ft</strong>
                <span>Round 1 · 4 dice each</span>
              </div>
              <div className="hero-path" aria-hidden="true">
                <i />
                <PlaneGlyph className="hero-path-plane" />
                <i />
              </div>
              <div className="hero-point hero-point--right">
                <small>TO</small>
                <strong>YUL</strong>
                <span>Montréal-Trudeau</span>
              </div>
            </div>

            <div className="hero-instruments">
              <div className="hero-adi-frame">
                <Attitude axis={1} />
              </div>
              <div className="hero-example">
                <span className="hero-example-label">A round in one glance</span>
                <div className="hero-axis">
                  <div className="hero-axis-dice">
                    <Dice value={5} tone="pilot" size="md" />
                    <span>−</span>
                    <Dice value={3} tone="copilot" size="md" />
                  </div>
                  <div className="hero-axis-copy">
                    <strong>Axis tilts 2 toward Pilot</strong>
                    <small>Both Axis dice are mandatory every round.</small>
                  </div>
                </div>
                <div className="hero-axis hero-axis--second">
                  <div className="hero-axis-dice">
                    <Dice value={4} tone="pilot" size="md" />
                    <span>+</span>
                    <Dice value={5} tone="copilot" size="md" />
                  </div>
                  <div className="hero-axis-copy">
                    <strong>Engines total 9 → advance 2</strong>
                    <small>Gear and flaps move the blue and orange markers.</small>
                  </div>
                </div>
                <div className="hero-coffee">
                  <Coffee size={15} /> Coffee nudges a die by ±1 — focus spaces brew it.
                </div>
              </div>
            </div>

            <div className="hero-ticket-foot">
              <span>
                <Play size={13} /> 7 rounds
              </span>
              <span>
                <Check size={13} /> 4 landing checks
              </span>
              <span>
                <Users size={13} /> 2 pilots, 1 crew
              </span>
            </div>
          </div>
        </section>
      </div>

      <div className="home-features">
        <div className="home-feature">
          <span className="home-feature-icon home-feature-icon--online">
            <Users size={18} />
          </span>
          <div>
            <strong>Online rooms</strong>
            <p>Create a flight, share the 5-letter code, and fly from two devices. Your dice stay private.</p>
          </div>
        </div>
        <div className="home-feature">
          <span className="home-feature-icon home-feature-icon--local">
            <Dices size={18} />
          </span>
          <div>
            <strong>Hotseat privacy curtain</strong>
            <p>One device, two pilots. A handoff screen hides the cockpit between every roll and placement.</p>
          </div>
        </div>
        <div className="home-feature">
          <span className="home-feature-icon home-feature-icon--pwa">
            <Download size={18} />
          </span>
          <div>
            <strong>Install it like an app</strong>
            <p>Add Sky Team to your home screen. It opens in landscape and pass &amp; play keeps working offline.</p>
          </div>
        </div>
      </div>

      <footer className="home-footer">
        <span>Fan-made adaptation for personal play. Not affiliated with Scorpion Masqué.</span>
        <a href={REPO_URL} target="_blank" rel="noreferrer">
          Source on GitHub
        </a>
      </footer>
    </div>
  );
}
