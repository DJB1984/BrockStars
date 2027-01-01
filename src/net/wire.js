// What travels between the game server (roomServer.js) and a player (serverLink.js). Plain data, no DOM.
//
// The server sends everything about someone once, and from then on only what changed.
// So nothing that merely counts down may be sent as "time left": every timer is a moment on the server's clock
// (`until`), which stays the same from one update to the next, and the player turns it back into time left.
// decodeFighter() returns exactly the shape RoomCombat.tick() gives a hosted game, so the rest of the game
// can't tell which one it's in.

export const PROTOCOL = 1;       // bump when old tabs can no longer play with the new server
export const TICK_MS = 50;       // the server's clock: updates out, 20 a second (outgoing messages are free)
export const MAX_ROOM = 50;

// Why the server closed a connection (WebSocket close codes 4000-4999 are ours).
export const CLOSE = Object.freeze({ full: 4003, old: 4009, flood: 4008, lost: 4010 });

// Time left (ms) in RoomCombat's snapshot. 0 (not running) isn't sent at all.
const TIMERS = ['stun', 'attackLock', 'healingBlockedFor', 'bellowCooldown', 'sprintSlamCooldown', 'randomThrowCooldown',
  'personalConductCooldown', 'guzzle', 'guzzleCooldown', 'stagger', 'knockdown', 'bruise', 'squisherCooldown', 'grappleCooldown',
  'takedownCooldown', 'enraged', 'enragedCooldown', 'smokeBomb', 'smokeBombCooldown', 'safe'];
const FACTS = ['maxHealth', 'life', 'block', 'stunFacing', 'knockdownFacing', 'hurtFacing'];
const JITTER_MS = 20;            // a timer that moved less than this is the same timer

const round = (n) => Math.round(n * 10) / 10;
const at = ({ x, y }) => ({ x: round(x), y: round(y) });

// One fighter's combat state as { key: value }, timers as moments; anything null, 0 or absent is left out.
export function encodeFighter(f, now) {
  const out = {};
  for (const k of TIMERS) if (f[k] > 0) out[k] = Math.round(now + f[k]);
  for (const k of FACTS) if (f[k] !== null && f[k] !== undefined) out[k] = f[k];
  out.health = Math.ceil(f.health * 10) / 10;   // up, so the last sliver of health never reads as a KO
  if (f.attack) out.attack = [f.attack.name, f.attack.facing, Math.round(now - f.attack.elapsed), f.attack.limb ?? null];
  if (f.stunPosition) out.stunPosition = at(f.stunPosition);
  if (f.grapple) out.grapple = { target: f.grapple.target, ...at(f.grapple), facing: f.grapple.facing };
  if (f.held) out.held = { move: f.held.move, source: f.held.source, ...at(f.held), facing: f.held.facing };
  if (f.ko) out.ko = { by: f.ko.by, facing: f.ko.facing, until: Math.round(now + f.ko.left) };
  out.score = [f.score.kos, f.score.falls, f.score.streak];
  return out;
}

export function decodeFighter(e, now) {
  const f = {};
  for (const k of TIMERS) f[k] = e[k] ? Math.max(0, e[k] - now) : 0;
  for (const k of FACTS) f[k] = e[k] ?? null;
  f.health = e.health ?? 0;
  f.attack = e.attack ? { name: e.attack[0], facing: e.attack[1], elapsed: Math.max(0, now - e.attack[2]), limb: e.attack[3] ?? undefined } : null;
  f.stunPosition = e.stunPosition ?? null;
  f.grapple = e.grapple ?? null;
  f.held = e.held ?? null;
  f.ko = e.ko ? { by: e.ko.by, facing: e.ko.facing, left: Math.max(0, e.ko.until - now) } : null;
  const [kos, falls, streak] = e.score ?? [0, 0, 0];
  f.score = { kos, falls, streak };
  return f;
}

function same(key, a, b) {
  if (a === b) return true;
  if (typeof a === 'number' && typeof b === 'number') return TIMERS.includes(key) && Math.abs(a - b) <= JITTER_MS;
  return typeof a === 'object' && typeof b === 'object' && a !== null && b !== null && JSON.stringify(a) === JSON.stringify(b);
}

// What changed from `before` to `after` (flat records): new values, and null for keys that are gone. Returns null
// when nothing did. `before` is brought up to date.
export function diff(before, after) {
  let out = null;
  for (const k in after) if (!same(k, before[k], after[k])) (out ??= {})[k] = before[k] = after[k];
  for (const k in before) if (!(k in after)) { (out ??= {})[k] = null; delete before[k]; }
  return out;
}

export function patch(record, changes) {
  for (const k in changes) {
    if (changes[k] === null) delete record[k];
    else record[k] = changes[k];
  }
  return record;
}
