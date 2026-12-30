import Phaser from 'phaser';
import { call, beacon, pack, unpack, SignalError } from './signal.js';
import { isCharacter } from '../characters.js';
import { RoomCombat } from './combat.js';
import { DEV_BUILD } from '../devBuild.js';
import { tjUnlock } from '../tjUnlock.js';
import { openRoom } from './serverLink.js';
import { DELAY_MS } from './timing.js';

// One multiplayer game, kept across level restarts (doors, character switches). The host's browser is the
// hub: every joiner opens a WebRTC data channel to it, sends where it is ~15 times a second, and gets back
// everyone's latest state. net.php is only used to find the host and swap the connection handshake.
//   await net.host({ name, level })         opens a room; net.room is the code to share
//   await net.join({ name, room })          joins one (throws a SignalError with a readable message)
//   await net.quick({ name, level, room })  joins `room`, or opens it if nobody has
//   await net.stay({ name, level, room })   quick, and stays in `room`: when the hub's tab closes, everyone
//                                           left reconnects and one of them becomes the hub (WORLD_ROOM, LOCAL)
// With a game server (GAME_SERVER, below), quick() and stay() connect to it instead: nobody's browser is the hub,
// everyone is a 'client', and serverLink.js does the talking. Private games (host, join) are always hosted.
//   net.setLocal({ name, char, level, x, y, anim, flip })   this player, every frame
//   net.players                             everyone else: { id: that same state }
//   events: 'players' (someone came, went, or the game started/ended), 'ended' (reason)

const SEND_MS = 66;          // state updates, ~15 a second
const HOST_POLL_MS = 1000;   // how often the host checks for new joiners (and keeps its room open)
const JOIN_POLL_MS = 400;
const CONNECT_MS = 15000;
const GATHER_MS = 3000;      // longest wait for ICE candidates before sending a handshake
const QUIET_MS = 4000;       // a player not heard from in this long is hidden (a backgrounded tab)
const LOST_MS = 6000;        // a connection 'disconnected' this long is given up

const REJOIN_MS = [500, 1500, 3000, 6000, 10000];   // stay(): waits between reconnect attempts, then the last one
const DEV_COOLDOWNS_KEY = 'brockstars.devCooldowns';

// The one game everyone plays in (the lobby's Play button). Its cap is WORLD_MAX in server/net.php.
export const WORLD_ROOM = 'BROCK';

// The game server's address (server/worker), set at build time by VITE_GAME_SERVER in an .env file, e.g.
// https://brockstars.example.workers.dev. Empty: a player's browser is the hub, as described above.
export const GAME_SERVER = (import.meta.env?.VITE_GAME_SERVER ?? '').replace(/\/+$/, '');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// One handshake message carries every ICE candidate, so the server only relays one offer and one answer.
function gathered(pc) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    const check = () => { if (pc.iceGatheringState === 'complete') resolve(); };
    pc.addEventListener('icegatheringstatechange', check);
    setTimeout(resolve, GATHER_MS);
  });
}

function opened(channel, pc, ms, message) {
  if (channel.readyState === 'open') return Promise.resolve();
  return new Promise((resolve, reject) => {
    const fail = () => reject(new SignalError(message, 'unreachable'));
    const timer = setTimeout(fail, ms);
    channel.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
    pc.addEventListener('connectionstatechange', () => {
      if (pc.connectionState === 'failed') { clearTimeout(timer); fail(); }
    });
  });
}

class NetSession extends Phaser.Events.EventEmitter {
  constructor() {
    super();
    this.devCooldownsEnabled = true;
    if (DEV_BUILD) {
      try { this.devCooldownsEnabled = sessionStorage.getItem(DEV_COOLDOWNS_KEY) !== 'off'; } catch { /* storage unavailable */ }
    }
    this.clear();
    addEventListener('pagehide', () => this.leave());
  }

  clear() {
    this.role = null;        // 'host' | 'client' | null (solo)
    this.room = this.id = this.key = null;
    this.name = '';
    this.ice = [];
    this.peers = new Map();  // host: joiner id → { pc, channel }; client: 'h' → the host
    this.players = {};
    this.local = null;
    this.timers = [];
    this.sent = 0;           // sequence numbers: unreliable channels can deliver out of order
    this.heard = 0;
    this.commandNumber = 0;
    this.arena = new RoomCombat({ cooldownsEnabled: () => this.cooldownsEnabled });
    this.combatState = { fighters: {}, hits: [], kos: [], leader: null };
    this.link = null;        // the game server's connection (serverLink.js), when there is one
    this.snapTime = null;    // client: the host's clock at the latest snapshot
    this.rosterKey = '';
  }

  get active() { return this.role !== null; }
  get count() { return 1 + Object.keys(this.players).length; }
  get cooldownsEnabled() {
    if (!DEV_BUILD) return true;
    return this.role === 'client' ? this.combatState.cooldownsEnabled !== false : this.devCooldownsEnabled;
  }

  setDevCooldowns(enabled) {
    if (!DEV_BUILD || this.role === 'client') return;
    this.devCooldownsEnabled = enabled;
    try { sessionStorage.setItem(DEV_COOLDOWNS_KEY, enabled ? 'on' : 'off'); } catch { /* storage unavailable */ }
  }

  setLocal(state) {
    this.local = state;
    this.link?.local(state, performance.now());
  }

  // Which moment to draw the others at, on the clock their positions are stamped with (remotes.js).
  timeline(now) { return this.link ? this.link.timeline(now) : now - DELAY_MS; }

  every(ms, fn) { this.timers.push(setInterval(fn, ms)); }

  begin(role, reply, name) {
    Object.assign(this, { role, room: reply.room, id: reply.peer, key: reply.key, ice: reply.ice, name });
    this.roster(true);
  }

  // ---- host ----------------------------------------------------------------------------------------

  async host({ name, level, room }) {
    const reply = await call('host', { name, level, room });
    this.begin('host', reply, name);
    this.every(HOST_POLL_MS, () => this.hostPoll());
    this.every(SEND_MS, () => this.hostSend());
    this.hostPoll();
    return this;
  }

  async hostPoll() {
    if (this.polling) return;
    this.polling = true;
    try {
      // Everyone connected, including joiners still choosing a fighter: the room's cap and "players online".
      const players = 1 + this.peers.size;
      const { messages } = await call('poll', { room: this.room, peer: this.id, key: this.key, players });
      for (const m of messages) {
        const msg = unpack(m.data);
        if (msg.type === 'offer' && this.role === 'host') this.accept(m.from, msg.sdp).catch((e) => console.warn('[net] accept', e));
      }
    } catch (e) {
      if (e.code === 'no-room') this.end('The game server closed this room.');
      else console.warn('[net]', e.message);
    } finally {
      this.polling = false;
    }
  }

  async accept(from, sdp) {
    this.peers.get(from)?.pc.close();
    const pc = new RTCPeerConnection({ iceServers: this.ice });
    const peer = { pc, channel: null };
    this.peers.set(from, peer);
    pc.ondatachannel = ({ channel }) => {
      peer.channel = channel;
      channel.onmessage = (e) => this.fromClient(from, e.data);
    };
    this.watch(pc, () => this.drop(from));
    await pc.setRemoteDescription({ type: 'offer', sdp });
    await pc.setLocalDescription(await pc.createAnswer());
    await gathered(pc);
    await call('send', { room: this.room, peer: this.id, key: this.key, to: from,
                         data: pack({ type: 'answer', sdp: pc.localDescription.sdp }) });
  }

  fromClient(from, text) {
    let msg;
    try { msg = JSON.parse(text); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'combat' && this.peers.get(from)?.channel?.readyState === 'open') {
      this.arena.sync(this.roomPlayers(), performance.now(), [this.id,...this.peers.keys()]);
      this.arena.command(from, msg.command, performance.now());
      return;
    }
    if (msg.type !== 'me' || !this.peers.has(from)) return;
    if (!msg.p || !Number.isSafeInteger(msg.p.n) || !Number.isFinite(msg.p.x) || !Number.isFinite(msg.p.y)
        || !isCharacter(msg.p.char) || typeof msg.p.level !== 'string') return;
    const last = this.players[from];
    if (last && msg.p.n <= last.n) return;
    this.players[from] = { ...msg.p, heard: performance.now() };
  }

  drop(id) {
    this.peers.get(id)?.pc.close();
    this.peers.delete(id);
    delete this.players[id];
    this.roster();
  }

  hostSend() {
    const now = performance.now(), players = {};
    for (const [id, p] of Object.entries(this.players)) {
      if (now - p.heard <= QUIET_MS) players[id] = { ...p, heard: undefined };
    }
    // Numbered even while the host is still in the lobby (no local state yet), or joiners drop them as stale.
    const n = ++this.sent;
    if (this.local) players[this.id] = { ...this.local, n };
    const combat = this.arena.tick(players, now, [this.id,...this.peers.keys()]);
    this.acceptCombat(combat);
    // `t` is the host's clock at this snapshot: clients send it back with an attack (combat.js lag compensation).
    const text = JSON.stringify({ type: 'snap', n, t: now, players, combat });
    for (const { channel } of this.peers.values()) {
      if (channel?.readyState === 'open') try { channel.send(text); } catch { /* closing */ }
    }
    this.roster();
  }

  // ---- client --------------------------------------------------------------------------------------

  async join({ name, room }) {
    const reply = await call('join', { room, name });
    const auth = { room: reply.room, peer: reply.peer, key: reply.key };
    const pc = new RTCPeerConnection({ iceServers: reply.ice });
    // Combat commands and results must arrive once and in order, including during packet loss.
    const channel = pc.createDataChannel('game', { ordered: true });
    try {
      await pc.setLocalDescription(await pc.createOffer());
      await gathered(pc);
      await call('send', { ...auth, to: 'h', data: pack({ type: 'offer', sdp: pc.localDescription.sdp }) });
      const deadline = performance.now() + CONNECT_MS;
      for (let answered = false; !answered;) {
        if (performance.now() > deadline) throw new SignalError(`${reply.host} didn't answer. Their game may have just closed.`, 'timeout');
        await sleep(JOIN_POLL_MS);
        for (const m of (await call('poll', auth)).messages) {
          const msg = unpack(m.data);
          if (msg.type === 'answer' && !answered) {
            await pc.setRemoteDescription({ type: 'answer', sdp: msg.sdp });
            answered = true;
          }
        }
      }
      await opened(channel, pc, Math.max(2000, deadline - performance.now()),
                   `Couldn't connect to ${reply.host}'s game. This network may block direct connections between devices.`);
    } catch (e) {
      pc.close();
      call('leave', auth).catch(() => {});
      throw e;
    }
    this.begin('client', reply, name);
    this.peers.set('h', { pc, channel });
    channel.onmessage = (e) => this.fromHost(e.data);
    channel.onclose = () => this.end('The host left the game.');
    this.watch(pc, () => this.end('Lost the connection to the host.'));
    this.every(SEND_MS, () => this.clientSend());
    return this;
  }

  fromHost(text) {
    const msg = JSON.parse(text);
    if (msg.type !== 'snap' || msg.n <= this.heard) return;
    this.heard = msg.n;
    this.snapTime = msg.t;
    delete msg.players[this.id];
    this.players = msg.players;
    if (msg.combat) this.acceptCombat(msg.combat);
    this.roster();
  }

  clientSend() {
    const { channel } = this.peers.get('h') ?? {};
    if (this.local && channel?.readyState === 'open') {
      try { channel.send(JSON.stringify({ type: 'me', p: { ...this.local, n: ++this.sent } })); } catch { /* closing */ }
    }
  }

  // ---- game server ---------------------------------------------------------------------------------

  async connect({ name, room }) {
    const url = `${GAME_SERVER.replace(/^http/, 'ws')}/room/${encodeURIComponent(room)}`;
    const { link, id } = await openRoom(url, name, CONNECT_MS, (message, code) => new SignalError(message, code));
    this.begin('client', { room, peer: id, key: null, ice: [] }, name);
    this.link = link;
    link.socket.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.type !== 'tick') return;
      const { players, combat } = link.receive(msg, performance.now());
      this.snapTime = msg.t;
      this.players = players;
      combat.showers = combat.here && this.local ? { [this.local.level]: combat.here } : {};
      this.acceptCombat(combat);
      this.roster();
    };
    link.socket.onclose = (e) => this.end(e.reason || 'Lost the connection to the game server.');
    return this;
  }

  // ---- both ----------------------------------------------------------------------------------------

  acceptCombat(combat) {
    this.combatState = combat;
    for (const hit of combat.hits ?? []) {
      if (hit.source === this.id && hit.target !== this.id) tjUnlock.recordDamage(hit.damage);
    }
    for (const { player, level, shower } of combat.showerActivations ?? []) {
      if (player === this.id) tjUnlock.recordShower(level, shower);
    }
    this.emit('combat', combat);
  }

  roomPlayers() {
    const players = Object.fromEntries(Object.entries(this.players).filter(([,p]) => performance.now()-p.heard <= QUIET_MS));
    return { ...players, ...(this.local ? { [this.id]: this.local } : {}) };
  }

  // `seen`: the host time this player's screen shows the others at (RemotePlayers.seenTime), for attacks.
  combatCommand(action, facing, seen, limb) {
    if (!this.active) return;
    const command = { action, facing, limb, n: ++this.commandNumber, ...(Number.isFinite(seen) ? { seen } : {}) };
    if (this.link) this.link.command(command, performance.now());
    else if (this.role === 'host') {
      this.arena.sync(this.roomPlayers(), performance.now(), [this.id,...this.peers.keys()]);
      this.arena.command(this.id, command, performance.now());
    } else {
      const channel = this.peers.get('h')?.channel;
      if (channel?.readyState === 'open') channel.send(JSON.stringify({type:'combat',command}));
    }
  }

  async quick({ name, level, room }) {
    if (GAME_SERVER) return this.connect({ name, room });
    for (let attempt = 0; attempt < 8; attempt++) {
      try { return await this.join({ name, room }); } catch (e) { if (!['no-room', 'timeout', 'unreachable'].includes(e.code)) throw e; }
      try { return await this.host({ name, level, room }); } catch (e) { if (e.code !== 'taken') throw e; }
      await sleep(500 + Math.random() * 1500);   // two tabs raced for the room; one of them has it now
    }
    throw new SignalError(`Couldn't join or open room ${room}.`, 'busy');
  }

  // Resolves once in the room, like quick(). After that, losing the game (the hub left, the network
  // dropped) reconnects in the background instead of ending it; only end('left') leaves for good.
  async stay({ name, level, room }) {
    this.staying = { name, level, room };
    try { await this.quick({ name, level, room }); } catch (e) { this.staying = null; throw e; }
  }

  async rejoin() {
    const staying = this.staying;
    for (let attempt = 0; this.staying === staying && !this.active; attempt++) {
      await sleep(REJOIN_MS[Math.min(attempt, REJOIN_MS.length - 1)] * (0.5 + Math.random()));
      if (this.staying !== staying || this.active) return;
      try { await this.quick(staying); } catch (e) { console.warn(`[net] reconnecting to ${staying.room}: ${e.message}`); }
    }
    if (!this.staying && this.active) this.end('left');   // left (Back) while this attempt was connecting
  }

  // Calls `lost` when the connection fails, or stays 'disconnected' (a dropped network) for LOST_MS.
  watch(pc, lost) {
    let timer = null;
    pc.addEventListener('connectionstatechange', () => {
      clearTimeout(timer);
      if (pc.connectionState === 'failed') lost();
      else if (pc.connectionState === 'disconnected') timer = setTimeout(lost, LOST_MS);
    });
  }

  roster(force = false) {
    const key = Object.entries(this.players).map(([id, p]) => `${id}:${p.name}:${p.char}:${p.level}`).sort().join('|');
    if (force || key !== this.rosterKey) {
      this.rosterKey = key;
      this.emit('players', this);
    }
  }

  end(reason) {
    if (reason === 'left') this.staying = null;
    if (!this.active) return;
    const auth = { room: this.room, peer: this.id, key: this.key };
    for (const t of this.timers) clearInterval(t);
    for (const { pc } of this.peers.values()) pc.close();
    this.closeLink();
    if (this.role === 'host') call('leave', auth).catch(() => {});
    this.clear();
    this.roster(true);
    if (this.staying) this.rejoin();
    else this.emit('ended', reason);
  }

  closeLink() {
    if (!this.link) return;
    this.link.socket.onclose = this.link.socket.onmessage = null;
    this.link.socket.close();
  }

  // The page is closing: tell the server (a host's room closes) and the other players.
  leave() {
    if (!this.active) return;
    if (this.link) { this.closeLink(); return; }
    beacon('leave', { room: this.room, peer: this.id, key: this.key });
    for (const { pc } of this.peers.values()) pc.close();
  }
}

export const net = new NetSession();
window.brockNet = net;   // for the console (and the multiplayer tests), on the live site too
