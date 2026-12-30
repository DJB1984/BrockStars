// Two players on the game server, from the lobby on: `npm run server` and `npm run dev:server`, then this.
//   Play → pick a fighter → both in Brock; walking is seen on the other screen; Titus fights Mason until a KO, with
//   the damage, the KO screen, the kill feed, the respawn and the crown the same on both; a door hides them from
//   each other and back; a dropped connection reconnects by itself.
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
import assert from 'node:assert/strict';
import fs from 'node:fs';
const baseUrl = process.env.TEST_BASE_URL ?? 'http://localhost:5173', errors = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_EXECUTABLE,
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
fs.mkdirSync('previews', { recursive: true });
async function play(name, character) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 760 } })).newPage();
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  await page.addInitScript((c) => { try { localStorage.setItem('brockstars.char', c); } catch { /* no storage */ } }, character);
  await page.goto(baseUrl);
  await page.getByPlaceholder('Your name').fill(name);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.waitForFunction(() => brockNet.active, null, { timeout: 20000 });
  assert.equal(await page.evaluate(() => brockNet.role), 'client');
  await wait(2500);
  await page.screenshot({ path: `previews/server-pick-${character}.png` });
  await page.getByRole('button', { name: name, exact: true }).click();
  await page.locator('.take-fight').click();
  await page.waitForFunction(() => window.pixelforgePlay?.player?.combat && brockNet.combatState.fighters[brockNet.id]?.maxHealth, null, { timeout: 30000 });
  return page;
}
try {
  const titus = await play('Titus', 'titus'), mason = await play('Mason', 'mason'), pages = [titus, mason];
  for (const p of pages) await p.waitForFunction(() => brockNet.count === 2);
  const [tid, mid] = await Promise.all(pages.map((p) => p.evaluate(() => brockNet.id)));
  const put = (page, x, y, facing) => page.evaluate(([x, y, facing]) => { const p = window.pixelforgePlay.player; p.body.reset(x, y); p.controller.facing = facing; p.controller.override = {}; }, [x, y, facing]);
  await put(titus, 1200, 650, 'right'); await put(mason, 1300, 650, 'left'); await wait(600);
  const drawn = (page, id) => page.evaluate((id) => { const s = window.pixelforgePlay.scene.remotes.sprite(id); return s && { x: s.x, y: s.y }; }, id);
  await mason.evaluate(() => { window.pixelforgePlay.player.controller.override = { left: true }; }); await wait(400);
  await mason.evaluate(() => { window.pixelforgePlay.player.controller.override = {}; }); await wait(600);
  const real = await mason.evaluate(() => window.pixelforgePlay.player.x), there = await drawn(titus, mid);
  assert.ok(real < 1280 && Math.abs(there.x - real) < 1, `Mason stopped at ${real}, drawn at ${there.x}`);
  console.log('Lobby, Play, and walking seen on the other screen');

  await put(titus, 1200, 650, 'right'); await put(mason, 1222, 650, 'left'); await wait(500);
  for (const p of pages) await p.evaluate(() => { window.kos = 0; window.koScreen = ''; brockNet.on('combat', (c) => { window.kos += c.kos.length; });
    setInterval(() => { const t = document.querySelector('.hud-ko')?.textContent; if (t) window.koScreen = t; }, 50); });
  const until = Date.now() + 60000; let healthSeen = [];
  while (Date.now() < until && !(await mason.evaluate(() => window.kos))) {
    await titus.evaluate(async () => { const c = window.pixelforgePlay.player.controller; for (const k of ['headbutt', 'kick', 'punch']) { c.override = { [k]: true }; await new Promise((r) => setTimeout(r, 60)); c.override = {}; await new Promise((r) => setTimeout(r, 260)); } });
    healthSeen.push(await mason.evaluate(() => window.pixelforgePlay.scene.combat.rules.health.value));
    if (!(await mason.evaluate(() => window.kos))) { await put(titus, 1200, 650, 'right'); await put(mason, 1222, 650, 'left'); }
  }
  assert.ok(healthSeen.some((h) => h < 100 && h > 0), `damage arrives a bit at a time (${healthSeen})`);
  await wait(400);
  await mason.screenshot({ path: 'previews/server-ko.png' });
  await wait(2600);
  const after = await Promise.all(pages.map((p) => p.evaluate(([t, m]) => ({ kos: window.kos, score: brockNet.combatState.fighters[t].score, mason: brockNet.combatState.fighters[m].health, leader: brockNet.combatState.leader }), [tid, mid])));
  for (const a of after) { assert.equal(a.kos, 1); assert.equal(a.score.kos, 1); assert.equal(a.mason, 105); assert.equal(a.leader, tid); }
  assert.match(await mason.evaluate(() => window.koScreen), /Titus/);
  assert.equal(await mason.evaluate(() => !!window.pixelforgePlay.scene.koed), false);
  console.log('Fight to a KO: same damage, score and crown on both screens, and back up');

  await mason.evaluate(() => window.pixelforgePlay.scene.scene.restart({ level: 'brock_basement' }));
  await titus.waitForFunction((id) => !window.pixelforgePlay.scene.remotes.sprite(id) && brockNet.players[id]?.level === 'brock_basement', mid);
  assert.equal(await titus.evaluate((id) => brockNet.players[id].x, mid), undefined);
  await mason.evaluate(() => window.pixelforgePlay.scene.scene.restart({ level: 'brock3' }));
  await titus.waitForFunction((id) => !!window.pixelforgePlay.scene.remotes.sprite(id), mid);
  console.log('Another floor and back');

  await mason.evaluate(() => brockNet.link.socket.close());
  await mason.waitForFunction((id) => brockNet.active && brockNet.id !== id, mid, { timeout: 15000 });
  for (const p of pages) await p.waitForFunction(() => brockNet.count === 2 && window.pixelforgePlay.scene.remotes.shown.size === 1, null, { timeout: 10000 });
  console.log('A dropped connection came back by itself');
  assert.deepEqual(errors, []);
  console.log('passed');
} finally { await browser.close(); }
