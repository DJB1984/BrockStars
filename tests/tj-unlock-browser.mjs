import assert from 'node:assert/strict';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({
  headless: true, executablePath: process.env.BROWSER_EXECUTABLE,
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-features=WebRtcHideLocalIpsWithMdns'],
});
const base = process.env.TEST_BASE_URL ?? 'http://127.0.0.1:5173';
const errors = [], peers = [];

async function open(char) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  peers.push(page);
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${base}/?solo&character=${char}`);
  await page.waitForFunction(() => !!window.pixelforgePlay?.player?.combat);
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').find(entry => new URL(entry.name).pathname === '/src/tjUnlock.js')?.name;
    window.quest = (await import(url ?? '/src/tjUnlock.js')).tjUnlock;
  });
  return page;
}

async function position(page, x, y) {
  await page.evaluate(([x, y]) => pixelforgePlay.player.body.reset(x, y), [x, y]);
  await page.waitForFunction(([x, y]) => Math.abs(brockNet.local.x - x) < 1 && Math.abs(brockNet.local.y - y) < 1, [x, y]);
}

async function useStairs(page, destination, skipCooldown = false) {
  const route = await page.evaluate(({ destination, skipCooldown }) => {
    const { scene, player } = pixelforgePlay;
    const stair = scene.stairs.stairs.find(stair => stair.to === destination || stair.props?.down === destination);
    if (!stair) throw new Error(`Missing stairs from ${scene.levelName} to ${destination}`);
    if (skipCooldown) scene.stairs.readyAt = 0;
    player.body.reset(stair.x, stair.y);
    const routes = scene.stairs.routes(stair);
    return routes.length > 1 ? routes.find(route => route.to === destination).direction : null;
  }, { destination, skipCooldown });
  await page.keyboard.press('e');
  if (route) await page.keyboard.press(route === 'up' ? 'ArrowUp' : 'ArrowDown');
  await page.waitForFunction(level => pixelforgePlay.scene.levelName === level, destination);
}

const apartment = page => page.evaluate(() => {
  const { tjApartment, rooms } = pixelforgePlay.scene;
  const { tj, door } = tjApartment;
  const room = rooms.roomAt(tj.x, tj.y - 1);
  return { doorBlocked: door.body.enable, opaque: rooms.shadows[room].alpha, tjVisible: tj.visible };
});

try {
  const [player, bystander] = await Promise.all([open('titus'), open('tj')]);
  assert.notEqual(await bystander.evaluate(() => pixelforgePlay.player.texture.key), 'tj');
  const room = await player.evaluate(async () => {
    await brockNet.host({ name: 'Quest player', level: 'brock3' });
    return brockNet.room;
  });
  await bystander.evaluate(async room => { await brockNet.join({ name: 'Quest bystander', room }); }, room);
  const bystanderId = await bystander.evaluate(() => brockNet.id);
  for (const peer of peers) await peer.waitForFunction(() => brockNet.count === 2);

  for (let hit = 1; hit <= 13; hit++) {
    await player.waitForFunction(() => !pixelforgePlay.scene.combat.snapshot().attack
      && !pixelforgePlay.scene.combat.snapshot().cooldowns.punch);
    await Promise.all([position(player, 1200, 650), position(bystander, 1224, 650)]);
    await player.waitForFunction(id => Math.abs(brockNet.players[id].x - 1224) < 1, bystanderId);
    await player.keyboard.press('c', { delay: 45 });
    await player.waitForFunction(damage => Number(quest.checklist()[1].value.split('/')[0]) >= damage, Math.min(50, hit * 4));
  }
  assert.equal(await bystander.evaluate(() => quest.checklist()[1].value), '0/50');

  const stalls = await player.evaluate(() => {
    const { showers } = pixelforgePlay.scene.showers.def;
    return showers.filter(s => s.room === showers[0].room);
  });
  for (const [i, stall] of stalls.entries()) {
    await position(player, stall.x, stall.y);
    await player.keyboard.press('e');
    await player.waitForFunction(id => brockNet.combatState.showers.brock3.on.includes(id), stall.id);
    if (i === 0) {
      await bystander.waitForFunction(() => !pixelforgePlay.scene.combat.snapshot().staggerRemaining);
      await position(bystander, stall.x, stall.y);
      await player.waitForFunction(({ id, x, y }) => {
        const peer = brockNet.players[id];
        return peer && Math.hypot(peer.x - x, peer.y - y) < 1;
      }, { id: bystanderId, x: stall.x, y: stall.y });
      await bystander.keyboard.press('e');
      await player.waitForFunction(id => !brockNet.combatState.showers.brock3.on.includes(id), stall.id);
    }
    // Interactions are debounced by the room host.
    await player.waitForTimeout(250);
  }
  assert.equal(await player.evaluate(() => quest.checklist()[2].done), true);
  assert.equal(await bystander.evaluate(() => quest.checklist()[2].done), false);

  await useStairs(player, 'brock2');
  await player.waitForFunction(() => pixelforgePlay.scene.stairs.prompt.text.startsWith('Stairs ready in'));
  await player.keyboard.press('e');
  assert.equal(await player.evaluate(() => pixelforgePlay.scene.stairs.active), false);
  const devBuild = await player.evaluate(async () => (await import('/src/devBuild.js')).DEV_BUILD);
  if (devBuild) {
    await player.getByRole('button', { name: 'Menu', exact: true }).click();
    const cooldowns = player.getByRole('switch', { name: 'Cooldowns' });
    assert.equal(await cooldowns.getAttribute('aria-checked'), 'true');
    await cooldowns.click();
    assert.equal(await cooldowns.getAttribute('aria-checked'), 'false');
    await player.getByRole('button', { name: 'Resume', exact: true }).click();
    await player.waitForFunction(() => {
      const stairs = pixelforgePlay.scene.stairs;
      return stairs.readyAt > performance.now() && stairs.cooldownRemaining() === 0
        && stairs.prompt.text === '[E] Choose floor';
    });
    await bystander.waitForFunction(() => !brockNet.cooldownsEnabled);
  }
  await useStairs(player, 'brock1', !devBuild);
  await position(player, 1488, 233);
  assert.deepEqual(await apartment(player), { doorBlocked: true, opaque: 1, tjVisible: false });
  await player.keyboard.press('e');
  const hint = player.getByRole('dialog', { name: 'TJ’s apartment' });
  await hint.waitFor();
  assert.match(await hint.innerText(), /3\/4/);
  await hint.getByRole('button', { name: 'Close' }).click();
  await useStairs(player, 'brock_basement', !devBuild);
  await player.getByRole('status').filter({ hasText: 'Private message from TJ' }).waitFor();
  assert.equal(await bystander.getByText('Private message from TJ', { exact: false }).count(), 0);
  assert.equal(await player.evaluate(() => quest.unlocked), false);

  await useStairs(player, 'brock1', !devBuild);
  await bystander.evaluate(() => pixelforgePlay.scene.scene.restart({ level: 'brock1' }));
  await bystander.waitForFunction(() => pixelforgePlay.scene.levelName === 'brock1');
  await Promise.all([position(player, 1488, 233), position(bystander, 1488, 233)]);
  await player.keyboard.press('e');
  await player.waitForFunction(() => !pixelforgePlay.scene.tjApartment.door.body.enable);
  assert.deepEqual(await apartment(player), { doorBlocked: false, opaque: 1, tjVisible: false });
  assert.deepEqual(await apartment(bystander), { doorBlocked: true, opaque: 1, tjVisible: false });
  await bystander.screenshot({ path: 'previews/tj-apartment-opaque.png', animations: 'disabled' });

  await player.keyboard.down('ArrowRight');
  try {
    await player.waitForFunction(() => pixelforgePlay.player.x >= 1550);
  } finally { await player.keyboard.up('ArrowRight'); }
  await player.waitForFunction(() => pixelforgePlay.scene.tjApartment.tj.visible);
  assert.deepEqual(await apartment(player), { doorBlocked: false, opaque: 0, tjVisible: true });
  assert.deepEqual(await apartment(bystander), { doorBlocked: true, opaque: 1, tjVisible: false });

  await position(player, 1555, 233);
  await player.keyboard.press('e');
  const meeting = player.getByRole('dialog', { name: 'TJ', exact: true });
  await meeting.waitFor();
  await meeting.getByRole('button', { name: 'Continue' }).click();
  assert.equal(await player.evaluate(() => quest.unlocked), false);
  await player.screenshot({ path: 'previews/tj-private-meeting.png', animations: 'disabled' });
  await meeting.getByRole('button', { name: 'Finish' }).click();
  assert.equal(await player.evaluate(() => quest.unlocked), true);
  assert.equal(await bystander.evaluate(() => quest.unlocked), false);

  await player.getByRole('button', { name: 'Menu', exact: true }).click();
  await player.getByRole('button', { name: 'Change fighter', exact: true }).click();
  await player.getByRole('button', { name: 'TJ', exact: true }).click();
  assert.equal(await player.locator('.take-special h2').innerText().then(text => text.trim().toLowerCase()), 'personal conduct');
  assert.deepEqual(await player.locator('.take-meters dd').allTextContents(), ['100', '161']);
  assert.equal(await player.locator('.take-stats').textContent().then(text => text.includes('?')), false);
  await player.getByRole('button', { name: 'Ready to fight!', exact: true }).click();
  await player.waitForFunction(() => pixelforgePlay.player.texture.key === 'tj');
  assert.deepEqual(await player.evaluate(() => [pixelforgePlay.scene.levelName, pixelforgePlay.player.x, pixelforgePlay.player.y]), ['brock1', 1704, 148]);
  await bystander.getByRole('button', { name: 'Menu', exact: true }).click();
  await bystander.getByRole('button', { name: 'Change fighter', exact: true }).click();
  await bystander.getByRole('button', { name: 'TJ (locked)', exact: true }).click();
  assert.ok(await bystander.getByRole('button', { name: 'Locked', exact: true }).isDisabled());
  assert.equal((await bystander.locator('.take-special h2').textContent()).trim(), '???');
  assert.deepEqual(await bystander.locator('.take-stats dd').allTextContents(), ['???', '???', '??', '??', '??', '??']);
  assert.equal(await bystander.locator('.take-bar.mystery:not([style])').count(), 2);
  await player.goto(`${base}/?solo&character=tj`);
  await player.waitForFunction(() => !!window.pixelforgePlay?.player?.combat);
  assert.notEqual(await player.evaluate(() => pixelforgePlay.player.texture.key), 'tj');
  assert.deepEqual(errors, []);
  console.log('TJ quest passed with personal damage and shower credit, four floors, a private opaque apartment, a finished meeting, and page-reset behavior.');
  if (devBuild) console.log('The dev Cooldowns switch allowed immediate stair travel and synced to the other player.');
} finally {
  for (const page of peers) await page.evaluate(() => brockNet.end('left')).catch(() => {});
  await browser.close();
}
