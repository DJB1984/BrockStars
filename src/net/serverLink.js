import { CLOSE, PROTOCOL, decodeFighter, patch } from './wire.js';

// A player's side of the game server (roomServer.js): one WebSocket, used by session.js in place of a host.
//   const link = new ServerLink(socket);  link.receive(msg, now) → { players, combat }
//   link.local(state, now)                  this player, every frame: sent only when there's something to say
//   link.timeline(now)                      the moment on the server's clock to draw the others at (remotes.js)
//
// Sending: 10 times a second while moving, at once when the pose changes (a turn, a stop, a swing: the moments
// that matter), and once a second standing still. The server's free plan counts what players send, not what
// they get, so this is what decides how long a day everyone can play.

const MOVE_MS = 100;         // between updates while moving
const TURN_MS = 40;          // ...and the soonest one can follow another when the pose changes
const REST_TICKS = 20;       // standing still, answer every 20th update (~once a second)
const MARGIN_MS = 45;        // drawn this much later than the updates usually arrive
const MIN_DELAY = 80, MAX_DELAY = 260;
const DRIFT = 0.002;

const EMPTY = Object.freeze([]);

// A record brought up to date: with what changed, or ($) with all of it afresh.
function renew(before, { $: whole, ...changes }) { return patch(whole ? {} : { ...before }, changes); }

export class ServerLink {
  constructor(socket) {
    this.socket = socket;
    this.players = {};
    this.fighters = {};
    this.world = {};
    this.heard = 0;          // the latest update's number, sent back so the server knows we keep up
    this.answered = 0;
    this.offset = null;      // server clock − this clock, by the quickest update so far
    this.offsetAt = 0;
    this.delay = 120;        // how far behind the server's clock the others are drawn; follows the connection
    this.state = null;
    this.key = this.pose = '';
    this.sentAt = -Infinity;
  }

  send(msg) {
    if (this.socket.readyState !== 1) return;
    try { this.socket.send(JSON.stringify({ ...msg, a: this.heard })); } catch { return; }
    this.answered = this.heard;
  }

  // ---- this player -----------------------------------------------------------------------------------

  local(state, now) {
    if (!state) {
      if (this.state) this.send({ type: 'away' });
      this.state = null;
      this.key = this.pose = '';
      return;
    }
    this.state = state;
    const pose = `${state.anim}|${state.flip}|${state.level}|${state.char}|${state.seat}|${state.dodge}`;
    const key = `${pose}|${state.x}|${state.y}`;
    if (key === this.key) return;
    if (now - this.sentAt < (pose === this.pose ? MOVE_MS : TURN_MS)) return;
    this.key = key;
    this.pose = pose;
    this.report(now);
  }

  report(now, msg = { type: 'me' }) {
    const { name, ...p } = this.state;   // the server has the name, from hello
    this.sentAt = now;
    this.send({ ...msg, ct: Math.round(now), p });
  }

  // A move goes with where it was made from, so it isn't judged from the last update's position.
  command(command, now) {
    if (this.state) this.report(now, { type: 'combat', command });
    else this.send({ type: 'combat', command });
  }

  // ---- the server ------------------------------------------------------------------------------------

  receive(msg, now) {
    const offset = msg.t - now;
    this.offset = this.offset === null ? offset : Math.max(offset, this.offset - (now - this.offsetAt) * DRIFT);
    this.offsetAt = now;
    this.heard = msg.n;
    for (const id in msg.p) {
      if (msg.p[id] === null) { delete this.players[id]; continue; }
      const p = renew(this.players[id], msg.p[id]);
      // `n` tells remotes.js there's something new; `h` is the server's clock when it took this position in,
      // which is what it judges attacks against.
      if (msg.p[id].at !== undefined) { p.n = p.at; p.h = msg.t; if (!msg.p[id].$) this.late(now + this.offset - p.at); }
      this.players[id] = p;
    }
    for (const id in msg.f) {
      if (msg.f[id] === null) delete this.fighters[id];
      else this.fighters[id] = renew(this.fighters[id], msg.f[id]);
    }
    if (msg.w) this.world = patch({ ...this.world }, msg.w);
    if (this.heard - this.answered >= REST_TICKS) {
      if (this.state) this.report(now);
      else this.send({ type: 'ping' });
    }
    return { players: { ...this.players }, combat: this.combat(msg) };
  }

  // The same shape RoomCombat.tick() gives a hosted game.
  combat(msg) {
    const { world } = this, fighters = {};
    for (const id in this.fighters) fighters[id] = decodeFighter(this.fighters[id], msg.t);
    return {
      fighters, ring: world.ring ?? [], leader: world.leader || null,
      duel: world.duel ? { ids: world.duel.ids, x: world.duel.x, elapsed: msg.t - world.duel.start } : null,
      hits: msg.hits ?? EMPTY, kos: msg.kos ?? EMPTY, conductPulses: msg.pulses ?? EMPTY, showerActivations: msg.showered ?? EMPTY,
      here: world.showers ?? null,   // session.js files it under this player's level
      anandThrows: { projectiles: world.projectiles ?? EMPTY, burns: world.burns ?? EMPTY, impacts: msg.impacts ?? EMPTY,
        puddles: (world.puddles ?? EMPTY).map(({ until, ...o }) => ({ ...o, left: Math.max(0, until - msg.t) })) },
      cooldownsEnabled: true,
    };
  }

  // ---- smoothing -------------------------------------------------------------------------------------

  // A position reached us `ms` after it was true. Draw far enough behind that the next ones make it in time: up
  // quickly when they come later, back down slowly once the connection settles.
  late(ms) {
    const want = Math.max(MIN_DELAY, Math.min(MAX_DELAY, ms + MARGIN_MS));
    this.delay += (want - this.delay) * (want > this.delay ? 0.25 : 0.004);
  }

  timeline(now) { return now + (this.offset ?? 0) - this.delay; }
}

// Opens a room: resolves with { link, id } once the server says welcome. Rejects with fail(message, code).
export function openRoom(url, name, ms, fail) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url), link = new ServerLink(socket);
    const done = (fn, value) => { clearTimeout(timer); socket.onopen = socket.onclose = socket.onmessage = null; fn(value); };
    const timer = setTimeout(() => { done(reject, fail("The game server didn't answer. Try again in a moment.", 'timeout')); socket.close(); }, ms);
    socket.onopen = () => socket.send(JSON.stringify({ type: 'hello', v: PROTOCOL, name }));
    socket.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.type === 'welcome') done(resolve, { link, id: msg.id });
    };
    // A browser never says why a connection was refused. Over the free plan's daily limit looks like this too.
    socket.onclose = (e) => done(reject, e.code === CLOSE.full || e.code === CLOSE.old
      ? fail(e.reason, e.code === CLOSE.full ? 'full' : 'old')
      : fail("Can't reach the game server. Try again in a moment. If it stays down, today's free play time may be used up; it's back at midnight UTC.", 'offline'));
  });
}
