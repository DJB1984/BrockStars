import assert from 'node:assert/strict';
import { FIGHTERS } from '../src/fighters.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE });
const base = process.env.TEST_BASE_URL ?? 'http://localhost:5174';
const page = await browser.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const click = name => page.getByRole('button', { name, exact: true }).click();

async function checkHome(id) {
  await page.waitForFunction(id => window.pixelforgePlay?.player?.texture.key === id, id);
  const result = await page.evaluate(() => {
    const { scene, player } = pixelforgePlay;
    const name = 'spawn_' + scene.character;
    const marker = scene.level.spawns[name];
    return {
      position: [player.x, player.y], expected: [marker.x, marker.y],
      home: scene.homeSpawn, expectedHome: { level: scene.levelName, name },
    };
  });
  assert.deepEqual(result.home, result.expectedHome, id);
  assert.deepEqual(result.position, result.expected, id);
}

try {
  let requests = 0;
  await page.route('**/mark.json', route => ++requests === 1 ? route.continue() : route.abort());
  await page.goto(base);
  await page.locator('input').first().fill('Spawn test');
  await click('Play');
  await click('Mark');
  await click('Ready to fight!');
  await checkHome('mark');
  assert.equal(requests, 1);
  await page.unroute('**/mark.json');
  for (const { id, name } of FIGHTERS) {
    if (id === 'tj') continue; // The quest test checks his spawn after unlocking.
    await click('Menu');
    await click('Change fighter');
    await click(name);
    await click('Ready to fight!');
    await checkHome(id);
    await page.evaluate(() => {
      pixelforgePlay.player.body.reset(1000, 450);
      pixelforgePlay.scene.respawn();
    });
    await checkHome(id);
  }
  await page.goto(base + '/?level=brock1&character=mark');
  await checkHome('mark');
  await page.evaluate(() => { pixelforgePlay.scene.scene.restart({ level: 'brock2' }); });
  await page.waitForFunction(() => pixelforgePlay.scene.levelName === 'brock2');
  await page.evaluate(() => pixelforgePlay.scene.knockedOut(null, 'down'));
  await page.waitForFunction(() => pixelforgePlay.scene.levelName === 'brock1');
  await checkHome('mark');
  assert.deepEqual(errors, []);
  console.log('Mark joined, fighter changes and respawns matched room markers, and a cross-floor KO returned Mark home.');
} finally {
  await page.evaluate(() => brockNet.end('left')).catch(() => {});
  await browser.close();
}
