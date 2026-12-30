// Smoke-test the local or deployed Worker API end to end.
// Usage: node scripts/worker-smoke.mjs [http://127.0.0.1:8787]
const BASE = (process.argv[2] || 'http://127.0.0.1:8787').replace(/\/$/, '');
const WS_BASE = BASE.replace(/^http/, 'ws');

function connect(code, token) {
  const query = new URLSearchParams();
  if (token) query.set('token', token);
  const ws = new WebSocket(`${WS_BASE}/api/rooms/${code}/ws?${query}`);
  const inbox = [];
  const waiters = [];
  ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    const index = waiters.findIndex((w) => w.type === message.type && w.predicate(message));
    if (index >= 0) {
      const waiter = waiters.splice(index, 1)[0];
      clearTimeout(waiter.timer);
      waiter.resolve(message);
    } else {
      inbox.push(message);
    }
  });
  /** Wait for a message by type, optionally matching a predicate; skips stale queued states. */
  ws.next = (type, predicate = () => true, timeout = 5000) =>
    new Promise((resolve, reject) => {
      const index = inbox.findIndex((message) => message.type === type && predicate(message));
      if (index >= 0) return resolve(inbox.splice(index, 1)[0]);
      const waiter = { type, predicate, resolve };
      waiter.timer = setTimeout(() => {
        const at = waiters.indexOf(waiter);
        if (at >= 0) waiters.splice(at, 1);
        reject(new Error(`timeout waiting for ${type}`));
      }, timeout);
      waiters.push(waiter);
    });
  ws.open = new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', () => reject(new Error('websocket handshake error')), { once: true });
  });
  return ws;
}

function assert(condition, message) {
  if (!condition) throw new Error(`ASSERT: ${message}`);
  console.log(`  ok  ${message}`);
}

const health = await (await fetch(`${BASE}/api/health`)).json();
assert(health.ok === true, 'health endpoint responds');

const created = await (
  await fetch(`${BASE}/api/rooms`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://skyteam.parsasam.ir' },
    body: JSON.stringify({ seat: 'pilot' }),
  })
).json();
assert(/^[A-Z0-9]{5}$/.test(created.code), `room code created (${created.code})`);
assert(created.seat === 'pilot' && typeof created.token === 'string', 'host seat + token issued');

const info = await (await fetch(`${BASE}/api/rooms/${created.code}`)).json();
assert(info.exists && !info.full && !info.started, 'room info: exists, waiting');

const pilot = connect(created.code, created.token);
await pilot.open;
const pilotWelcome = await pilot.next('welcome');
assert(pilotWelcome.seat === 'pilot', 'host welcome seat is pilot');
assert(pilotWelcome.room.game === null, 'lobby snapshot has no game before co-pilot joins');
await pilot.next('room', (m) => m.room.presence.pilot === true);
assert(true, 'host presence visible in lobby');

const copilot = connect(created.code);
await copilot.open;
const copilotWelcome = await copilot.next('welcome');
assert(copilotWelcome.seat === 'copilot', 'second connection assigned co-pilot');
assert(copilotWelcome.room.game?.phase === 'rolling', 'game starts when both seats are filled');
await pilot.next('room', (m) => m.room.game?.phase === 'rolling');
assert(true, 'host receives game start state');

// A third connection must be rejected as ROOM_FULL.
const intruder = connect(created.code);
await intruder.open;
const fatal = await intruder.next('fatal');
assert(fatal.code === 'ROOM_FULL', 'third connection gets ROOM_FULL');

// Pilot rolls: Co-pilot must not see the values. The action payload tries to
// spoof the co-pilot seat; the server must ignore that and use the socket seat.
pilot.send(JSON.stringify({ type: 'action', action: { type: 'ROLL', seat: 'copilot' } }));
const pilotAfterRoll = await pilot.next('room', (m) => m.room.game?.hands.pilot.rolled === true);
const copilotAfterRoll = await copilot.next('room', (m) => m.room.game?.hands.pilot.rolled === true);
assert(pilotAfterRoll.room.game.hands.pilot.rolled === true, 'pilot rolled');
const pilotDiceOnCopilot = copilotAfterRoll.room.game.hands.pilot.dice;
assert(pilotDiceOnCopilot.every((die) => die === 0), "pilot's secret dice are redacted for co-pilot");
const pilotDice = pilotAfterRoll.room.game.hands.pilot.dice;
assert(pilotDice.every((die) => die >= 1 && die <= 6), 'pilot sees own dice');
assert(pilotAfterRoll.room.game.phase === 'rolling', 'placement waits for co-pilot roll');
assert(pilotAfterRoll.room.game.hands.copilot.rolled === false, 'spoofed seat in payload was ignored');

copilot.send(JSON.stringify({ type: 'action', action: { type: 'ROLL' } }));
const copilotRolled = await copilot.next(
  'room',
  (m) => m.room.game?.phase === 'placing' && m.room.game.hands.copilot.rolled === true,
);
await pilot.next('room', (m) => m.room.game?.phase === 'placing');
assert(copilotRolled.room.game.phase === 'placing', 'both rolled -> placing');
assert(copilotRolled.room.game.turn === 'pilot', 'pilot starts round 1');

// Co-pilot tries to act out of turn.
copilot.send(
  JSON.stringify({
    type: 'action',
    action: { type: 'PLACE_DIE', seat: 'copilot', dieIndex: 0, target: 'concentration-0' },
  }),
);
const outOfTurn = await copilot.next('error');
assert(/not your turn/i.test(outOfTurn.message), 'out-of-turn action rejected');

// Pilot places a real die on a legal station.
const pilotState = pilotAfterRoll.room.game;
const firstDieIndex = pilotState.hands.pilot.dice.findIndex((d) => d !== null);
let target = 'radio-pilot';
if ([1, 2].includes(pilotState.hands.pilot.dice[firstDieIndex])) target = 'gear-0';
pilot.send(
  JSON.stringify({
    type: 'action',
    action: { type: 'PLACE_DIE', seat: 'pilot', dieIndex: firstDieIndex, target },
  }),
);
const afterPlacePilot = await pilot.next('room', (m) => m.room.game?.placementCount === 1);
await copilot.next('room', (m) => m.room.game?.placementCount === 1);
assert(afterPlacePilot.room.game.turn === 'copilot', 'turn passes to co-pilot');
const placedDie = afterPlacePilot.room.game.gear[0] || afterPlacePilot.room.game.radioPilot;
assert(Boolean(placedDie), 'placed die is public on the board');

// Invalid action: Co-pilot tries the Pilot's engine after Co-pilot's turn was consumed above.
// First make a legal Co-pilot focus placement, then check a wrong-colour placement is rejected.
const copilotDieIndex = copilotRolled.room.game.hands.copilot.dice.findIndex((d) => d !== null);
copilot.send(
  JSON.stringify({
    type: 'action',
    action: { type: 'PLACE_DIE', seat: 'copilot', dieIndex: copilotDieIndex, target: 'flap-0', modifier: 99 },
  }),
);
const badAction = await copilot.next('error');
assert(/between 1 and 6|coffee|needs a 1 or 2/i.test(badAction.message), 'invalid modified placement rejected');

copilot.send(
  JSON.stringify({
    type: 'action',
    action: { type: 'PLACE_DIE', seat: 'copilot', dieIndex: copilotDieIndex, target: 'concentration-0' },
  }),
);
await copilot.next('room', (m) => m.room.game?.placementCount === 2);
assert(true, 'legal co-pilot placement accepted');

// Reconnect with token keeps seat and sees the live game.
pilot.close();
const pilotAgain = connect(created.code, created.token);
await pilotAgain.open;
const again = await pilotAgain.next('welcome');
assert(
  again.seat === 'pilot' && again.room.game?.placementCount === 2,
  'token reconnect restores seat + game',
);

// Unknown room gets structured fatal.
const lost = connect('ZZZZZ');
await lost.open;
const lostMsg = await lost.next('fatal');
assert(lostMsg.code === 'ROOM_NOT_FOUND', 'unknown room gets ROOM_NOT_FOUND');

// Bad token gets BAD_SESSION.
const stale = connect(created.code, 'not-a-real-token');
await stale.open;
const staleMsg = await stale.next('fatal');
assert(staleMsg.code === 'BAD_SESSION', 'invalid token gets BAD_SESSION');

for (const socket of [copilot, pilotAgain, intruder, lost, stale]) socket.close();
console.log('\nWorker smoke test passed.');
