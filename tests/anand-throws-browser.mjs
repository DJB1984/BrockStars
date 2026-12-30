import assert from 'node:assert/strict';
import { CHARACTERS } from '../src/characters.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({
  headless: true, executablePath: process.env.BROWSER_EXECUTABLE,
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
});
const base = process.env.TEST_BASE_URL ?? 'http://127.0.0.1:5173';
const errors = [], players = [];
async function open(query) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base + '/' + query);
  await page.waitForFunction(() => !!window.pixelforgePlay?.scene?.throwEffects);
  return page;
}

try {
  for (const [roll, kind] of [[0, 'pizza'], [0.5, 'soda'], [0.9, 'macbook']]) {
    const page = await open('?practice=1&character=anand');
    const flight = await page.evaluate(roll => {
      const play = window.pixelforgePlay, scene = play.scene;
      play.freeze();
      const rolls = [roll, 0];
      scene.throwEffects.throws.random = () => rolls.shift();
      scene.player.body.reset(280, 220);
      scene.partner.body.reset(354, 220);
      scene.player.controller.facing = 'right';
      play.step(17, { randomThrow: true });
      play.step(150, {});
      const hidden = scene.throwEffects.state.projectiles.length === 0;
      const windup = scene.player.anims.currentAnim.key;
      play.step(140, {});
      return { hidden, windup, object: [...scene.throwEffects.flight.values()][0]?.frame.name,
        cooldown: scene.combat.snapshot().cooldowns.randomThrow };
    }, roll);
    assert.equal(flight.hidden, true);
    assert.equal(flight.windup, 'anand_randomThrow_side');
    assert.equal(flight.object, kind);
    assert.ok(flight.cooldown > 19500 && flight.cooldown < 20000);
    await page.screenshot({ path: `previews/anand-throw-${kind}.png` });
    await page.evaluate(() => window.pixelforgePlay.step(200, {}));
    if (kind !== 'pizza') await page.screenshot({ path: `previews/anand-impact-${kind}.png` });
    const landed = await page.evaluate(kind => {
      const play = window.pixelforgePlay, scene = play.scene;
      const atImpact = scene.partnerHealth.value;
      const burst = scene.throwEffects.bursts.at(-1);
      if (kind === 'soda') {
        const puddle = scene.throwEffects.state.puddles[0];
        play.step(3000, {});
        const afterThree = scene.partnerHealth.value;
        scene.partner.body.reset(puddle.x + 60, puddle.y);
        play.step(100, {});
        scene.partner.body.reset(puddle.x, puddle.y);
        play.step(1050, {});
        return { atImpact, afterThree, afterReentry: scene.partnerHealth.value };
      }
      if (kind === 'macbook') {
        play.step(5100, {});
        return { atImpact, explosion: burst?.explosion, final: scene.partnerHealth.value };
      }
      return { atImpact };
    }, kind);
    if (kind === 'soda') assert.deepEqual(landed, { atImpact: CHARACTERS.titus.health, afterThree: CHARACTERS.titus.health - 18, afterReentry: CHARACTERS.titus.health - 21 });
    else if (kind === 'macbook') assert.deepEqual(landed, { atImpact: CHARACTERS.titus.health - 15, explosion: true, final: CHARACTERS.titus.health - 40 });
    else assert.deepEqual(landed, { atImpact: CHARACTERS.titus.health - 20 });
    await page.close();
  }

  const host = await open('?solo&character=titus');
  const anand = await open('?solo&character=anand');
  players.push(host, anand);
  const room = await host.evaluate(async () => {
    await brockNet.host({ name: 'Throw test host', level: 'brock3' });
    brockNet.arena.anandThrows.random = () => 0.9;
    return brockNet.room;
  });
  await anand.evaluate(async room => { await brockNet.join({ name: 'Throw test guest', room }); }, room);
  for (const page of players) {
    await page.waitForFunction(() => brockNet.count === 2);
    await page.evaluate(() => {
      window.objects = [];
      brockNet.on('combat', ({ anandThrows }) => {
        window.objects.push(...anandThrows.projectiles.map(item => item.kind), ...anandThrows.impacts.map(item => item.kind));
      });
    });
  }
  await host.evaluate(() => { pixelforgePlay.player.body.reset(1273, 650); });
  await anand.evaluate(() => {
    pixelforgePlay.player.body.reset(1200, 650);
    pixelforgePlay.player.controller.facing = 'right';
    pixelforgePlay.scene.throwEffects.throws.random = () => { throw new Error('Guest rolled its own projectile'); };
  });
  await host.waitForFunction(() => Object.values(brockNet.players).some(peer => peer.char === 'anand' && Math.abs(peer.x - 1200) < 2));
  await anand.keyboard.down('s');
  await anand.waitForFunction(() => pixelforgePlay.scene.combat.snapshot().attack === 'randomThrow');
  await anand.keyboard.up('s');
  await host.waitForFunction(hp => pixelforgePlay.state().health === hp, CHARACTERS.titus.health - 15);
  for (const page of players) {
    assert.equal(await page.evaluate(() => window.objects.length > 0 && window.objects.every(kind => kind === 'macbook')), true);
  }
  assert.equal(await anand.evaluate(() => pixelforgePlay.state().health), 130);
  assert.ok(await anand.evaluate(() => pixelforgePlay.scene.combat.snapshot().cooldowns.randomThrow > 18000));
  assert.deepEqual(errors, []);
  console.log('Anand: three visible projectiles, poison ramp and reset, MacBook burn, and a shared host roll in a two-player room.');
} finally {
  for (const page of players) await page.evaluate(() => brockNet.end('left')).catch(() => {});
  await browser.close();
}
