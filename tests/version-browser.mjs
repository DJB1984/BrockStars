// After a deploy, every player ends up on the new build. Run `npm run build` first: this serves a copy of
// dist/ with PHP and "deploys" by changing the build id in its index.html.
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = process.env.TEST_PORT ?? 8133, base = `http://127.0.0.1:${PORT}/`;
const root = mkdtempSync(join(tmpdir(), 'brockstars-version-')), site = join(root, 'site');
cpSync('dist', site, { recursive: true, filter: (from) => !from.includes('net-data') });
const page0 = readFileSync(join(site, 'index.html'), 'utf8');
const deploy = (id) => writeFileSync(join(site, 'index.html'), page0.replace(/(brockstars-build" content=")[0-9a-f]+/, `$1${id}`));
// The worst host: it tells browsers to keep index.html for an hour.
writeFileSync(join(root, 'router.php'), `<?php
if ($_SERVER['SCRIPT_NAME'] === '/net.php') return false;
if (in_array($_SERVER['REQUEST_URI'], ['/', '/index.html'])) {
  header('Cache-Control: max-age=3600'); readfile(__DIR__ . '/site/index.html'); return true;
}
return false;`);
const php = spawn(process.env.PHP_BIN ?? 'php', ['-S', `127.0.0.1:${PORT}`, '-t', site, join(root, 'router.php')], { stdio: 'ignore' });
const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_EXECUTABLE,
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
const errors = [], art = new Set();
const build = (page) => page.evaluate(() => document.querySelector('meta[name="brockstars-build"]')?.content).catch(() => null);
async function until(what, fn, ms = 40000) {
  for (const end = Date.now() + ms; Date.now() < end;) { if (await fn()) return; await new Promise((r) => setTimeout(r, 200)); }
  throw new Error(`Timed out: ${what}`);
}
async function player() {
  const page = await (await browser.newContext({ viewport: { width: 1000, height: 640 } })).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => { if (/\.(png|json|xml)$/.test(new URL(r.url()).pathname)) art.add(`${r.status()} ${new URL(r.url()).pathname}`); });
  await page.goto(base);
  return page;
}
const play = async (page, name) => {
  await page.getByLabel('Player name').fill(name);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
};
const together = (pages) => until('both players in one game', async () =>
  (await Promise.all(pages.map((p) => p.evaluate(() => window.brockNet?.active && window.brockNet.peers.size === 1).catch(() => false)))).every(Boolean));
const post = (action, id, body) => fetch(`${base}net.php?action=${action}${id ? `&build=${id}` : ''}`, { method: 'POST', body: JSON.stringify(body) }).then((r) => r.json());

try {
  deploy('aaaa');
  await until('the server', () => fetch(base).then((r) => r.ok, () => false));
  const pages = [await player(), await player()];
  await play(pages[0], 'One');
  await until('One hosting', () => pages[0].evaluate(() => window.brockNet?.role === 'host'));
  await play(pages[1], 'Two');
  await together(pages);
  assert.ok(art.size > 50);
  assert.deepEqual([...art].filter((a) => !/^200 \/art-[0-9a-f]{12}\//.test(a)), [], 'all art comes from the versioned folder');
  console.log('Two players together on the old build');

  const away = await player();   // saves the old page in its browser, then leaves
  await away.goto('about:blank');

  await pages[0].waitForFunction(() => performance.now() > 10500);   // past version.js's BOOT_MS: it says why first
  deploy('bbbb');
  assert.equal((await post('host', 'aaaa', { name: 'Old', level: 'x', room: 'BROCK' })).code, 'outdated');
  assert.equal((await post('join', null, { name: 'Older', room: 'BROCK' })).code, 'outdated');
  assert.equal((await post('join', 'bbbb', { name: 'New', room: 'BROCK' })).code, 'no-room', "an old build's room is closed");
  console.log('The server refuses old builds, and closes their room');

  await pages[0].getByRole('alert').waitFor();
  if (process.env.SHOT) await pages[0].screenshot({ path: process.env.SHOT });
  for (const page of pages) await until('an open game updating', async () => (await build(page)) === 'bbbb');
  console.log('Both open games updated themselves');
  await play(pages[0], 'One');
  await until('One hosting', () => pages[0].evaluate(() => window.brockNet?.role === 'host').catch(() => false));
  await play(pages[1], 'Two');
  await together(pages);
  console.log('Two players together on the new build');

  await away.goto(base);
  await until('a saved old page updating', async () => (await build(away)) === 'bbbb');
  console.log('A returning player with the old page saved got the new build');

  // Something in between that always serves the old page: ask, don't reload forever.
  const stuck = await (await browser.newContext()).newPage();
  let loads = 0;
  await stuck.route(base, (route) => { loads++; return route.fulfill({ contentType: 'text/html', body: page0.replace(/(brockstars-build" content=")[0-9a-f]+/, '$1aaaa') }); });
  await stuck.goto(base);
  await stuck.getByRole('button', { name: 'Update now' }).waitFor();
  const before = loads;
  await new Promise((r) => setTimeout(r, 4000));
  assert.equal(loads, before);
  console.log('A page that cannot update asks instead of looping');
  assert.deepEqual(errors, []);
  console.log('PASS');
} finally {
  await browser.close();
  php.kill();
  await new Promise((r) => setTimeout(r, 500));
  rmSync(root, { recursive: true, force: true });
}
