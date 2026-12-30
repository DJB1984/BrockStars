import { isCharacter } from '../characters.js';
import { RoomCombat } from './combat.js';
import { CLOSE, MAX_ROOM, PROTOCOL, diff, encodeFighter } from './wire.js';

// One shared game, run on a server instead of in a player's browser. It knows nothing about where it runs:
// the host (server/worker/index.js on Cloudflare, or a test) gives it sockets and calls tick() every TICK_MS.
//   const id = room.join(socket, now)        socket: { send(text), close(code, reason) }
//   room.message(id, text, now)              room.leave(id)              room.tick(now)
// It says who connected (`hello` → `welcome`), keeps everyone's latest state, runs RoomCombat (the same rules a
// hosted game uses), and sends each player what changed since the last update they got:
//   players on their own level in full; everyone else's name, fighter, level and score only.
// A player whose connection falls behind gets no updates until it catches up, and then one with everything that
// changed meanwhile: they skip ahead instead of watching an ever older game.

const QUIET_MS = 4000;       // nothing heard in this long: hidden from the others (as in session.js)
const DEAD_MS = 30000;       // ...and in this long: gone
const HELLO_MS = 10000;      // a connection that never says hello
const BEHIND = 60;           // updates sent but not yet acknowledged before a player gets no more (3 s)
const MAX_TEXT = 2048;       // the longest message a player may send
const RATE = 40, BURST = 120;   // messages a second, and saved up; a real player sends ~10
const MAX_EVENTS = 200;      // hits kept for a player who's behind
const DRIFT = 0.002;         // how fast a clock estimate may loosen (ms per ms)

const clean = (name) => String(name ?? '').replace(/[^\p{L}\p{N} _.'!-]/gu, '').trim().slice(0, 16) || 'Player';
const word = (s) => (typeof s === 'string' && s.length <= 48 ? s : undefined);

export class RoomServer {
  constructor({ combat = new RoomCombat(), newId } = {}) {
    this.combat = combat;
    this.newId = newId ?? (() => Math.random().toString(36).slice(2, 8).padEnd(6, '0'));
    this.members = new Map();
    this.players = { full: new Records(), brief: new Records() };
    this.fighters = { full: new Records(), brief: new Records() };
    this.n = 0;
  }

  get count() { let n = 0; for (const m of this.members.values()) if (m.ready) n++; return n; }
  get size() { return this.members.size; }

  join(socket, now) {
    let id;
    do id = this.newId(); while (this.members.has(id));
    this.members.set(id, { id, socket, ready: false, since: now, heard: now, stateAt: -Infinity, state: null, name: 'Player',
      offset: null, offsetAt: now, tokens: BURST, tokensAt: now, acked: 0, told: 0,
      sent: { players: new Map(), fighters: new Map(), world: {} }, events: emptyEvents() });
    return id;
  }

  leave(id) { this.members.delete(id); }

  drop(m, code, reason) {
    this.members.delete(m.id);
    try { m.socket.close(code, reason); } catch { /* already gone */ }
  }

  message(id, text, now) {
    const m = this.members.get(id);
    if (!m) return;
    m.tokens = Math.min(BURST, m.tokens + (now - m.tokensAt) * RATE / 1000) - 1;
    m.tokensAt = now;
    if (m.tokens < 0 || typeof text !== 'string' || text.length > MAX_TEXT) return this.drop(m, CLOSE.flood, 'Too many messages.');
    let msg;
    try { msg = JSON.parse(text); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    m.heard = now;
    if (msg.type === 'hello') return this.hello(m, msg, now);
    if (!m.ready) return;
    if (Number.isSafeInteger(msg.a) && msg.a <= this.n) m.acked = Math.max(m.acked, msg.a);
    if (msg.p) this.state(m, msg, now);                    // a move carries where it was made from
    if (msg.type === 'me') return;
    if (msg.type === 'away') m.state = null;          // choosing a fighter: the others stop seeing you
    else if (msg.type === 'combat') {
      this.combat.sync(this.present(now), now, this.ready());
      this.combat.command(id, msg.command, now);
    }
  }

  hello(m, msg, now) {
    if (m.ready) return;
    if (msg.v !== PROTOCOL) return this.drop(m, CLOSE.old, 'The game was updated. Refresh the page to play.');
    if (this.count >= MAX_ROOM) return this.drop(m, CLOSE.full, 'That game is full.');
    m.name = clean(msg.name);
    m.ready = true;
    m.acked = m.told = this.n;
    m.socket.send(JSON.stringify({ type: 'welcome', id: m.id, t: now }));
  }

  // Where a player says they are. `ct` is their own clock when they were there: the quickest message seen so far
  // says how that clock lines up with this one, so a message held up on the way still lands at the right moment.
  state(m, { p, ct }, now) {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || !isCharacter(p.char) || !word(p.level)) return;
    let at = now;
    if (Number.isFinite(ct)) {
      const offset = now - ct, loosened = m.offset === null ? offset : m.offset + (now - m.offsetAt) * DRIFT;
      m.offset = Math.min(offset, loosened);
      if (now - (ct + m.offset) > 1000) m.offset = offset;   // their clock stopped (a sleeping laptop): start over
      m.offsetAt = now;
      at = Math.min(now, ct + m.offset);
    }
    at = Math.max(Math.round(at), (m.state?.at ?? -Infinity) + 1);
    const state = { name: m.name, char: p.char, level: p.level, x: p.x, y: p.y, at };
    if (word(p.anim)) state.anim = p.anim;
    if (p.flip) state.flip = true;
    if (word(p.seat)) state.seat = p.seat;
    if (Number.isFinite(p.dodge)) state.dodge = p.dodge;
    m.state = state;
    m.stateAt = now;
  }

  ready() { return [...this.members.values()].filter((m) => m.ready).map((m) => m.id); }

  present(now) {
    const players = {};
    for (const m of this.members.values()) if (m.ready && m.state && now - m.stateAt <= QUIET_MS) players[m.id] = m.state;
    return players;
  }

  tick(now) {
    for (const m of [...this.members.values()]) {
      if (now - m.heard > DEAD_MS || (!m.ready && now - m.since > HELLO_MS)) this.drop(m, CLOSE.lost, 'Lost the connection.');
    }
    const n = ++this.n, players = this.present(now);
    const combat = this.combat.tick(players, now, this.ready());
    const encoded = Object.entries(combat.fighters).map(([id, f]) => [id, encodeFighter(f, now)]);
    this.players.full.update(Object.entries(players));
    this.players.brief.update(Object.entries(players).map(([id, { name, char, level }]) => [id, { name, char, level }]));
    this.fighters.full.update(encoded);
    this.fighters.brief.update(encoded.map(([id, { score }]) => [id, { score }]));
    const levelOf = (id) => players[id]?.level ?? this.combat.fighters.get(id)?.level;
    for (const m of this.members.values()) {
      if (!m.ready) continue;
      const level = players[m.id]?.level ?? null;
      collect(m, combat, level, levelOf);
      if (m.told - m.acked > BEHIND) continue;   // against what was sent: it can't acknowledge what it never got
      const current = m.told === n - 1;
      m.told = n;
      try { m.socket.send(JSON.stringify(this.update(m, n, now, players, combat, level, levelOf, current))); } catch { /* closing */ }
    }
  }

  // Everything that changed for this player since the last update they were sent.
  update(m, n, now, players, combat, level, levelOf, current) {
    const out = { type: 'tick', n, t: Math.round(now) }, { sent } = m;
    const p = changes(this.players, sent.players, current, (id) => (id === m.id ? null : players[id].level === level ? 'full' : 'brief'));
    const f = changes(this.fighters, sent.fighters, current, (id) => (id === m.id || (level !== null && levelOf(id) === level) ? 'full' : 'brief'));
    const { duel, anandThrows: { projectiles, puddles, burns } } = combat, here = (o) => o.level === level;
    const world = diff(sent.world, {
      leader: combat.leader ?? '', ring: combat.ring,
      ...(combat.showers[level] ? { showers: { on: [...combat.showers[level].on], fog: combat.showers[level].fog.map((v) => Math.round(v * 50) / 50) } } : {}),
      ...(duel ? { duel: { ids: duel.ids, start: Math.round(now - duel.elapsed), x: duel.x.map((x) => Math.round(x * 10) / 10) } } : {}),
      ...(projectiles.some(here) ? { projectiles: projectiles.filter(here) } : {}),
      ...(puddles.some(here) ? { puddles: puddles.filter(here).map(({ left, ...o }) => ({ ...o, until: Math.round(now + left) })) } : {}),
      ...(burns.some(here) ? { burns: burns.filter(here) } : {}),
    });
    if (p) out.p = p;
    if (f) out.f = f;
    if (world) out.w = world;
    for (const [k, list] of Object.entries(m.events)) if (list.length) out[k] = list;
    m.events = emptyEvents();
    return out;
  }
}

const emptyEvents = () => ({ hits: [], kos: [], pulses: [], showered: [], impacts: [] });

// Things that happen once wait here until the player's next update: hits they're in or can see, and every KO.
function collect(m, combat, level, levelOf) {
  const e = m.events, add = (list, items) => { list.push(...items); if (list.length > MAX_EVENTS) list.splice(0, list.length - MAX_EVENTS); };
  add(e.hits, combat.hits.filter((h) => h.target === m.id || h.source === m.id || (level !== null && levelOf(h.target) === level)));
  add(e.kos, combat.kos);
  add(e.pulses, combat.conductPulses.filter((o) => o.level === level));
  add(e.showered, combat.showerActivations.filter((o) => o.player === m.id));
  add(e.impacts, combat.anandThrows.impacts.filter((o) => o.level === level));
}

// Records by id, and what changed in each since the last tick, worked out once for everyone who sees them.
class Records {
  constructor() { this.now = new Map(); this.changed = new Map(); }

  update(entries) {
    this.changed.clear();
    const gone = new Set(this.now.keys());
    for (const [id, record] of entries) {
      gone.delete(id);
      const before = this.now.get(id);
      if (before) this.changed.set(id, diff(before, record));
      else this.now.set(id, { ...record });
    }
    for (const id of gone) this.now.delete(id);
  }
}

// One player's update of a { full, brief } pair of Records: { id: what changed, everything ($: 1), or null for
// someone gone }, or null when there's nothing to say. `seen` (id → which of the two they were last sent) is kept
// up to date. `current`: they got the last tick's update, so what changed since then is all they need.
function changes(records, seen, current, which) {
  let out = null;
  for (const id of records.full.now.keys()) {
    const kind = which(id);
    if (!kind) continue;
    const changed = current && seen.get(id) === kind ? records[kind].changed.get(id) : { $: 1, ...records[kind].now.get(id) };
    seen.set(id, kind);
    if (changed) (out ??= {})[id] = changed;
  }
  for (const id of seen.keys()) if (!records.full.now.has(id)) { seen.delete(id); (out ??= {})[id] = null; }
  return out;
}
