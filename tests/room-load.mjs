// A crowd of bots on bad connections, against `npm run server` (and, for what a player sees, `npm run dev:server`).
//   node tests/room-load.mjs [bots=20, 49 at most with a browser] [seconds=20]     LOSS=0.02 LAG=40 JITTER=30     TEST_BASE_URL=http://localhost:5173 adds a real browser
// The bots walk up and down Brock's third floor and fight. Every connection has 40 ms each way, up to 30 ms of
// jitter, and now and then (2% of messages) a 250 ms stall that holds up everything behind it, as a lost packet does.
// Prints what it costs (messages a second count against the free plan's day) and how smoothly the others walk.
import assert from 'node:assert/strict';
import { ServerLink } from '../src/net/serverLink.js';
import { PROTOCOL } from '../src/net/wire.js';
import { CHARACTERS, characterStats } from '../src/characters.js';

const bots = Number(process.argv[2] ?? 20), seconds = Number(process.argv[3] ?? 20);
const server = process.env.GAME_SERVER ?? 'ws://127.0.0.1:8787', chars = Object.keys(CHARACTERS).filter((c) => c !== 'tj');
const net = { loss: Number(process.env.LOSS ?? 0.02), lag: Number(process.env.LAG ?? 40), jitter: Number(process.env.JITTER ?? 30) };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// In order, each no sooner than the one before.
const slowly = (deliver) => { let last = 0; return (m) => {
  last = Math.max(last, performance.now() + net.lag + Math.random() * net.jitter + (Math.random() < net.loss ? 250 : 0));
  setTimeout(() => deliver(m), last - performance.now()); }; };

// Only the first few bots decode what they hear; the rest just keep the connection alive, as 49 full players
// in one process would measure this computer instead of the server.
function listen(link, m) {
  link.offset ??= m.t - performance.now();
  link.heard = m.n;
  if (link.heard - link.answered >= 20 && link.state) link.report(performance.now());
}

const all = [];
async function bot(i) {
  const ws = new WebSocket(`${server}/room/BROCK`), b = { ws, up: 0, down: 0, ticks: 0, hits: 0, delay: [], closed: null };
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('no server')); });
  const up = slowly((t) => ws.readyState === 1 && ws.send(t));
  const link = new ServerLink({ get readyState() { return ws.readyState; }, send: (t) => { b.up++; up(t); } });
  up(JSON.stringify({ type: 'hello', v: PROTOCOL, name: `Bot ${i}` }));
  ws.onclose = (e) => { b.closed = e.code; if (!b.id) { console.error(`Bot ${i} was turned away: ${e.reason}`); process.exit(1); } };
  await new Promise((ok) => { ws.onmessage = slowly((e) => {
    const m = JSON.parse(e.data);
    if (m.type === 'welcome') { b.id = m.id; ok(); } else { b.down += e.data.length; b.ticks++; b.hits += m.hits?.length ?? 0; if (i < 4) { link.receive(m, performance.now()); b.delay.push(link.delay); } else listen(link, m); }
  }); });
  const char = chars[i % chars.length], speed = characterStats(char).speed, y = 640 + (i % 5) * 6, from = 1000 + (i * 37) % 300;
  let x = from, dir = 1, n = 0, last = performance.now(), rest = 0;
  b.timer = setInterval(() => {
    const now = performance.now(), dt = (now - last) / 1000; last = now;
    if (now > rest) x += dir * speed * dt;
    if (x > from + 160) dir = -1; if (x < from) dir = 1;
    const still = now <= rest;
    if (i > 0 && !still && Math.random() < 0.004) rest = now + 1500;
    link.local({ name: 'x', char, level: 'brock3', x: Math.round(x * 10) / 10, y, anim: `${char}_${still ? 'idle' : 'walk'}_side`, flip: dir < 0 }, now);
    if (i > 0 && Math.random() < 0.012) link.command({ action: ['punch', 'kick', 'headbutt'][Math.floor(Math.random() * 3)], facing: dir > 0 ? 'right' : 'left', n: ++n, seen: link.timeline(now) }, now);
  }, 16);
  all.push(b);
}
let browser, page; const errors = [];
if (process.env.TEST_BASE_URL) {
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
  browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_EXECUTABLE });
  page = await (await browser.newContext({ viewport: { width: 1280, height: 760 } })).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  // The same bad connection for what the browser hears.
  await page.addInitScript((net) => {
    const Real = window.WebSocket;
    window.WebSocket = class extends Real {
      set onmessage(fn) { this.held ??= 0; super.onmessage = fn && ((e) => { this.held = Math.max(this.held, performance.now() + net.lag + Math.random() * net.jitter + (Math.random() < net.loss ? 250 : 0)); setTimeout(() => this.latest?.(e), this.held - performance.now()); }); this.latest = fn; }
    };
  }, net);
  await page.goto(`${process.env.TEST_BASE_URL}/?solo&character=mason`);
  await page.waitForFunction(() => window.pixelforgePlay?.player?.combat, null, { timeout: 60000 });
  await page.evaluate(() => brockNet.quick({ name: 'Watcher', level: 'brock3', room: 'BROCK' }));
  await page.evaluate(() => window.pixelforgePlay.player.body.reset(1150, 690));
}
await Promise.all(Array.from({ length: bots }, (_, i) => bot(i)));
await wait(4000);
for (const b of all) { b.up = b.down = b.ticks = 0; }
const began = performance.now();
if (page) await page.evaluate(() => {
  window.seen = {}; window.frames = []; let last = performance.now();
  const look = () => { const now = performance.now(); window.frames.push(now - last); last = now;
    for (const [id, r] of brockNet && window.pixelforgePlay.scene.remotes.shown) (window.seen[id] ??= []).push([now, r.sprite.x, !!r.sprite.hitFreeze || !brockNet.players[id]?.anim?.includes('_walk_') || !!brockNet.combatState.fighters[id]?.stagger || !!brockNet.combatState.fighters[id]?.ko]);
    window.watching = requestAnimationFrame(look); };
  look();
});
await wait(seconds * 1000);
const s = (performance.now() - began) / 1000, sum = (k) => all.reduce((n, b) => n + b[k], 0);
const upRate = sum('up') / s;
const report = { bots, stillConnected: all.filter((b) => b.closed === null).length, updatesPerSecond: +(sum('ticks') / bots / s).toFixed(1),
  messagesInPerSecond: Math.round(upRate), freeHoursPerDay: +(100000 * 20 / upRate / 3600).toFixed(1),
  downMbpsEach: +(sum('down') / bots * 8 / s / 1e6).toFixed(3), hits: sum('hits') > 0, drawnBehindMs: Math.round(all.reduce((n, b) => n + (b.delay.at(-1) ?? 0), 0) / all.filter((b) => b.delay.length).length) };
if (page) {
  const { seen, frames, shown } = await page.evaluate(() => ({ seen: window.seen, frames: window.frames, shown: window.pixelforgePlay.scene.remotes.shown.size }));
  let walking = 0, frozen = 0, jumps = 0;
  for (const list of Object.values(seen)) for (let i = 1; i < list.length; i++) {
    const [t, x, busy] = list[i], [t0, x0, busy0] = list[i - 1];
    if (busy || busy0 || t - t0 < 8) continue;
    const v = Math.abs(x - x0) / (t - t0) * 1000;
    walking++; if (v < 15) frozen++; if (Math.abs(x - x0) > 12 && v > 450) jumps++;
  }
  frames.sort((a, b) => a - b);
  Object.assign(report, { shown, frozenPct: +(frozen / walking * 100).toFixed(2), jumpPct: +(jumps / walking * 100).toFixed(2),
    frameMs: { median: +frames[frames.length >> 1].toFixed(1), p95: +frames[Math.floor(frames.length * 0.95)].toFixed(1) }, errors });
  await page.screenshot({ path: `previews/room-load-${bots}.png` });
}
console.log(JSON.stringify(report, null, 2));
for (const b of all) { clearInterval(b.timer); b.ws.close(); }
await browser?.close();
assert.equal(report.stillConnected, bots);
assert.ok(report.updatesPerSecond > 15, 'updates keep coming');
assert.deepEqual(errors, []);
process.exit(0);
