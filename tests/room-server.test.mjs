import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { RoomCombat } from '../src/net/combat.js';
import { RoomServer } from '../src/net/roomServer.js';
import { ServerLink } from '../src/net/serverLink.js';
import { CLOSE, MAX_ROOM, PROTOCOL, TICK_MS } from '../src/net/wire.js';
import { registerLevelWalls } from '../src/combat/walls.js';
import { levelShowers, registerLevelShowers } from '../src/showers.js';
import { CHARACTERS } from '../src/characters.js';

for (const name of ['brock3', 'brock_basement']) {
  const data = JSON.parse(fs.readFileSync(new URL(`../export/levels/${name}.json`, import.meta.url)));
  registerLevelWalls(name, data); registerLevelShowers(name, data);
}
const chars = Object.keys(CHARACTERS);
const at = (x, y, more) => ({ char: 'titus', level: 'brock3', x, y, anim: 'titus_idle_down', flip: false, ...more });

// A room and players joined by a perfect wire, on a clock the test moves.
function world(random = Math.random, free = true) {
  let ids = 0;
  const w = { now: 1000, room: new RoomServer({ combat: new RoomCombat({ random, cooldownsEnabled: () => free }), newId: () => `p${++ids}` }), players: [] };
  w.add = (name = 'P', hello = { type: 'hello', v: PROTOCOL, name }) => {
    const p = { inbox: [], view: null, closed: null, bytes: 0, up: 0, hears: true };
    const down = { send: (t) => { p.bytes += t.length; p.inbox.push(t); }, close: (code) => { p.closed = code; } };
    p.id = w.room.join(down, w.now);
    p.link = new ServerLink({ readyState: 1, send: (t) => { p.up++; w.room.message(p.id, t, w.now); } });
    w.room.message(p.id, JSON.stringify(hello), w.now);
    w.players.push(p);
    return p;
  };
  w.read = (p) => {
    for (const t of p.inbox.splice(0)) {
      const m = JSON.parse(t);
      if (m.type === 'tick') { p.last = m; p.view = p.link.receive(m, w.now); (p.hits ??= []).push(...p.view.combat.hits); (p.kos ??= []).push(...p.view.combat.kos); }
    }
  };
  w.tick = (times = 1) => { for (let i = 0; i < times; i++) { w.now += TICK_MS; w.room.tick(w.now); for (const p of w.players) if (p.hears) w.read(p); } };
  return w;
}

test('a joiner sees who is there, and everyone sees them move and leave', () => {
  const w = world(), a = w.add('Ann'), b = w.add('Bo<b>');
  a.link.local(at(100, 100), w.now); b.link.local(at(150, 100, { char: 'mason' }), w.now);
  w.tick();
  assert.equal(a.view.players[b.id].x, 150);
  assert.equal(a.view.players[b.id].name, 'Bob', 'names are cleaned by the server');
  assert.equal(a.view.players[a.id], undefined);
  w.now += 200; b.link.local(at(170, 100, { char: 'mason' }), w.now); w.tick();
  assert.equal(a.view.players[b.id].x, 170);
  b.link.local(null, w.now); w.tick();
  assert.equal(a.view.players[b.id], undefined, 'choosing a fighter: hidden');
  w.room.leave(b.id); w.tick();
  assert.equal(a.view.combat.fighters[b.id], undefined);
});

test('what every player decodes is what RoomCombat resolved, through thousands of random moves', () => {
  let seed = 5, n = 0; const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;   // the same fight every run
  const w = world(rand, false), tick = w.room.combat.tick.bind(w.room.combat);
  let truth;
  w.room.combat.tick = (...args) => (truth = structuredClone(tick(...args)));
  const ps = chars.map((char, i) => Object.assign(w.add(char), { char, x: 1200 + i * 12, y: 650 }));
  for (const p of ps) p.link.local(at(p.x, p.y, { char: p.char }), w.now);
  const seen = new Set();
  for (let step = 0; step < 4000; step++) {
    for (const p of ps) {
      if (rand() < 0.3) { p.x = Math.max(1180, Math.min(1300, p.x + rand() * 30 - 15)); p.link.local(at(p.x, p.y, { char: p.char }), w.now); }
      if (rand() < 0.06) {
        const moves = ['punch', 'kick', 'headbutt', 'block', 'release', 'mash', 'bellow', 'grapple', 'takedown', 'enraged', 'sprintSlam', 'randomThrow', 'personalConduct', 'guzzle', 'squisher'];
        p.link.command({ action: moves[Math.floor(rand() * moves.length)], facing: ['left', 'right', 'up', 'down'][Math.floor(rand() * 4)], n: ++n, seen: w.now - 100 }, w.now);
      }
    }
    w.tick();
    for (const p of ps) {
      const { combat } = p.view;
      assert.deepEqual(Object.keys(combat.fighters).sort(), Object.keys(truth.fighters).sort());
      for (const id in truth.fighters) {
        const want = truth.fighters[id], got = combat.fighters[id];
        for (const k in want) {
          if (want[k]) seen.add(k);
          if (typeof want[k] === 'number') assert.ok(Math.abs(want[k] - got[k]) <= 21, `${k}: ${want[k]} vs ${got[k]}`);
          else if (k === 'attack' && want.attack) { assert.equal(got.attack.name, want.attack.name); assert.equal(got.attack.facing, want.attack.facing); assert.ok(Math.abs(got.attack.elapsed - want.attack.elapsed) <= 1); }
          else if (k === 'ko' && want.ko) assert.equal(got.ko.by, want.ko.by);
          else if (k === 'held' && want.held) { assert.equal(got.held.source, want.held.source); assert.ok(Math.abs(got.held.x - want.held.x) < 0.1); }
          else if (!['grapple', 'stunPosition'].includes(k) || !want[k]) assert.deepEqual(got[k], want[k], k);
        }
        assert.equal(got.health > 0, want.health > 0, 'alive');
      }
      assert.deepEqual(combat.hits, JSON.parse(JSON.stringify(truth.hits)));
      assert.deepEqual(combat.kos, truth.kos);
      assert.equal(combat.leader, truth.leader);
      assert.equal(combat.anandThrows.projectiles.length, truth.anandThrows.projectiles.length);
      assert.equal(combat.anandThrows.puddles.length, truth.anandThrows.puddles.length);
    }
  }
  for (const k of ['attack', 'stun', 'held', 'grapple', 'ko', 'safe', 'knockdown', 'bruise', 'enraged', 'guzzle', 'attackLock']) assert.ok(seen.has(k), `the fight never showed ${k}`);
});

test('other levels: name, fighter and score only, and the rest on walking in', () => {
  const w = world(), a = w.add('Ann'), b = w.add('Bo');
  a.link.local(at(100, 100), w.now); b.link.local(at(150, 100, { level: 'brock_basement' }), w.now);
  w.tick();
  assert.deepEqual(a.view.players[b.id], { name: 'Bo', char: 'titus', level: 'brock_basement' });
  assert.ok(a.view.combat.fighters[b.id].score);
  w.now += 100; b.link.local(at(120, 100), w.now); w.tick();
  assert.equal(a.view.players[b.id].x, 120);
  assert.equal(a.view.combat.fighters[b.id].maxHealth, CHARACTERS.titus.health);
  w.now += 100; b.link.local(at(9, 9, { level: 'brock_basement' }), w.now); w.tick();
  assert.equal(a.view.players[b.id].x, undefined);
});

test('showers reach the players on that level, and turning one off does too', () => {
  const w = world(), a = w.add(), stall = levelShowers('brock3').showers.find((s) => s.room >= 0);
  a.link.local(at(stall.x, stall.y), w.now); w.tick();
  a.link.command({ action: 'interact', n: 1 }, w.now); w.tick();
  assert.equal(a.view.combat.here.on.length, 1);
  assert.equal(a.last.showered.length, 1);
  w.tick(10); a.link.command({ action: 'interact', n: 2 }, w.now); w.tick();
  assert.equal(a.view.combat.here.on.length, 0);
});

test('a player who falls behind skips ahead, and misses no KO', () => {
  const w = world(), a = w.add('Ann'), slow = w.add('Slow');
  a.link.local(at(100, 100), w.now); slow.link.local(at(300, 100), w.now); w.tick();
  slow.hears = false;
  let queued = 0;
  for (let i = 0; i < 200; i++) {
    a.link.local(at(100 + i, 100), w.now);
    if (i === 150) w.room.combat.kos.push({ victim: a.id, by: null });
    w.tick(); queued = slow.inbox.length;
  }
  assert.ok(queued <= 62, `stops sending (${queued} waiting)`);
  slow.hears = true; w.read(slow); slow.link.report(w.now); w.tick(2);
  assert.ok(slow.view.players[a.id].x >= 297, 'then one update has everything');
  assert.equal(slow.kos.length, 1);
});

test('standing still costs about a message a second, moving about ten', () => {
  const w = world(), a = w.add(), b = w.add();
  a.link.local(at(100, 100), w.now); b.link.local(at(200, 100), w.now); w.tick();
  a.up = b.up = 0;
  for (let i = 0; i < 600; i++) { w.now += 16; b.link.local(at(200 + i, 100, { anim: 'titus_walk_side' }), w.now); a.link.local(at(100, 100), w.now); if (i % 3 === 0) { w.room.tick(w.now); w.read(a); w.read(b); } }
  assert.ok(a.up <= 12, `still: ${a.up} in 9.6 s`);
  assert.ok(b.up <= 100, `moving: ${b.up} in 9.6 s`);
  assert.ok(a.view.players[b.id], 'both still there');
});

test('the door: a full room, an old game, a flood and a dead connection', () => {
  const w = world();
  for (let i = 0; i < MAX_ROOM; i++) w.add();
  assert.equal(w.add().closed, CLOSE.full);
  const v = world();
  assert.equal(v.add('x', { type: 'hello', v: -1 }).closed, CLOSE.old);
  const f = v.add(); for (let i = 0; i < 200; i++) v.room.message(f.id, '{"type":"ping"}', v.now);
  assert.equal(f.closed, CLOSE.flood);
  const quiet = v.add(); quiet.hears = false; v.tick(31000 / TICK_MS);
  assert.equal(quiet.closed, CLOSE.lost);
  const odd = v.add(); for (const t of ['{', 'null', '[]', '{"type":"me","p":{"x":"1"}}', '{"type":"combat"}', '{"type":"combat","command":{"action":"constructor","n":1,"facing":"up"}}']) v.room.message(odd.id, t, v.now);
  v.tick(); assert.equal(odd.closed, null);
});
