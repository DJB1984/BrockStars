// Run with the local dev build and two independent clients.
import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE,
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const base = process.env.TEST_BASE_URL ?? 'http://localhost:5174';
const errors = [], pages = [];
async function open(query) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  pages.push(page);
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => { errors.push(error.message); console.error(error.message); });
  await page.goto(base + '/?' + query);
  await page.waitForFunction(() => !!window.pixelforgePlay?.player?.combat);
  return page;
}
async function press(page,key) {
  await page.keyboard.down(key);
  await page.waitForTimeout(110);
  await page.keyboard.up(key);
}
try {
  const owner = await open('practice=1&character=davis');
  await owner.evaluate(() => {
    const p = pixelforgePlay;
    p.freeze();
    p.step(120, { smokeBomb: true });
    if (p.player.alpha !== 1 || p.state().combat.attack !== 'smokeBomb') throw Error('Missing windup');
  });
  await owner.screenshot({ path: 'previews/davis-throw.png' });
  await owner.evaluate(() => {
    const p = pixelforgePlay;
    p.step(480, {});
    if (!p.player.smokeCloud?.active) throw Error('Missing smoke');
  });
  await owner.screenshot({ path: 'previews/davis-burst.png' });
  await owner.evaluate(() => {
    const p = pixelforgePlay;
    p.step(650, { left: true });
    if (!p.player.smokeEdge.visible || p.player.alpha !== 0 || p.player.smokeCloud.active) throw Error('Missing outline');
    if (p.player.smokeEdge.x !== p.player.x || p.player.smokeEdge.scaleX >= 0) throw Error('Outline detached');
  });
  await owner.screenshot({ path: 'previews/davis-stealth.png' });
  await owner.evaluate(() => {
    const p = pixelforgePlay;
    p.step(9400, {});
    if (p.player.smokeEdge.visible || p.player.alpha !== 1 || p.state().combat.cooldowns.smokeBomb < 49000) throw Error('Missing return');
    p.release();
  });
  console.log('Practice cast, burst, moving outline and return passed.');
  const level = process.env.DUEL ? 'brock_basement' : 'brock3';
  await owner.goto(base + '/?level=' + level + '&character=davis');
  await owner.waitForFunction(() => window.pixelforgePlay?.player?.texture.key === 'davis');
  const other = await open('level=' + level + '&character=titus');
  const room = await other.evaluate(async level => {
    await brockNet.host({ name: 'Opponent', level });
    return brockNet.room;
  },level);
  await owner.evaluate(room => brockNet.join({ name:'Davis', room }),room);
  const id = await owner.evaluate(() => brockNet.id);
  for (const [i,page] of pages.entries()) {
    await page.waitForFunction(() => brockNet.count === 2);
    await page.evaluate(([i,level]) => {
      const p = pixelforgePlay.player;
      p.body.reset(...(level === 'brock3' ? [1200+i*22,650] : [535+i*80,400]));
      p.controller.facing = i ? 'left' : 'right';
    },[i,level]);
    if (process.env.DUEL) await other.waitForFunction(n => brockNet.combatState.ring.length === n,i+1);
  }
  if (process.env.DUEL) {
    for (const [i,page] of pages.entries()) {
      await page.waitForFunction(() => brockNet.combatState.duel?.elapsed > 120);
      await page.evaluate(x => pixelforgePlay.player.body.reset(x,400),565+i*22);
    }
  }
  await other.waitForFunction(id => pixelforgePlay.scene.remotes.sprite(id)?.visible, id);
  await owner.waitForTimeout(350);
  await press(owner,'s');
  await owner.waitForFunction(() => pixelforgePlay.player.smokeEdge?.visible && !pixelforgePlay.player.smokeCloud?.active);
  const hidden = id => {
    const r = pixelforgePlay.scene.remotes.shown.get(id);
    return brockNet.combatState.fighters[id]?.smokeBomb > 0 && !r.sprite.visible && !r.sprite.smokeEdge
      && !r.bar.g.visible && r.bar.label.hidden && !pixelforgePlay.scene.combat.opponents().includes(r.sprite);
  };
  await other.waitForFunction(hidden,id);
  const prefix = process.env.DUEL ? 'duel' : 'network';
  await owner.screenshot({path:'previews/davis-'+prefix+'-owner.png'});
  await other.screenshot({path:'previews/davis-'+prefix+'-opponent.png'});
  await press(owner,'c');
  await other.waitForFunction(() => pixelforgePlay.state().health === 132);
  await other.waitForTimeout(400);
  await press(other,'c');
  await owner.waitForFunction(() => pixelforgePlay.state().health === 116);
  assert.ok(await other.evaluate(hidden,id));
  assert.ok(await owner.evaluate(() => pixelforgePlay.player.smokeEdge.visible && pixelforgePlay.player.alpha === 0));
  await other.waitForFunction(id => {
    const r = pixelforgePlay.scene.remotes.shown.get(id);
    return r.sprite.visible && r.bar.g.visible && brockNet.combatState.fighters[id].smokeBombCooldown > 48000;
  },id);
  await owner.waitForFunction(() => !pixelforgePlay.player.smokeEdge.visible && pixelforgePlay.player.alpha === 1);
  await press(owner,'s');
  assert.ok(await owner.evaluate(() => !pixelforgePlay.state().combat.attack && pixelforgePlay.state().combat.cooldowns.smokeBomb > 46000));
  assert.deepEqual(errors,[]);
  console.log('Two-player', prefix, 'visibility, hidden melee both ways, return and cooldown passed.');
} finally {
  for (const page of pages) await page.evaluate(() => brockNet.end('left')).catch(() => {});
  await browser.close();
}
