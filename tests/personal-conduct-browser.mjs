import assert from 'node:assert/strict';
import { CHARACTERS } from '../src/characters.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({
  headless: true, executablePath: process.env.BROWSER_EXECUTABLE,
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
});
const base = process.env.TEST_BASE_URL ?? 'http://127.0.0.1:5173';
const peers = [], errors = [];
async function open(query) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base + '/' + query);
  await page.waitForFunction(() => !!window.pixelforgePlay?.player?.combat);
  if (new URLSearchParams(query).get('character') === 'tj') {
    await page.evaluate(async () => {
      const moduleUrl = path => performance.getEntriesByType('resource')
        .find(entry => new URL(entry.name).pathname === path)?.name ?? path;
      const { tjUnlock, TJ_FLOORS } = await import(moduleUrl('/src/tjUnlock.js'));
      const { levelShowers } = await import(moduleUrl('/src/showers.js'));
      for (const level of TJ_FLOORS) tjUnlock.visitFloor(level);
      tjUnlock.recordDamage(50);
      const { showers } = levelShowers('brock3');
      for (const shower of showers.filter(s => s.room === showers[0].room)) tjUnlock.recordShower('brock3', shower.id);
      if (!tjUnlock.finishMeeting()) throw new Error('TJ fixture could not complete the unlock');
      const { scene } = pixelforgePlay;
      scene.scene.restart(scene.levelName ? { level: scene.levelName, character: 'tj' } : {});
    });
    await page.waitForFunction(() => pixelforgePlay.player.texture.key === 'tj');
  }
  return page;
}

try {
  const practice = await open('?practice=1&character=tj');
  const cast = await practice.evaluate(() => {
    const play = pixelforgePlay, { scene } = play;
    play.freeze();
    scene.partnerKeys = { block: true };
    play.step(50, {});
    play.step(210, { personalConduct: true });
    const windup = { pose: scene.player.anims.currentAnim.key, target: scene.partnerCombat.snapshot() };
    play.step(110, {});
    return {
      windup, after: scene.partnerCombat.snapshot(), health: scene.partnerHealth.value,
      pulses: scene.marks.conductPulses.length, halo: scene.marks.halos.commandBuffer.length > 0,
    };
  });
  assert.equal(cast.windup.pose, 'tj_personalConduct_down');
  assert.equal(cast.windup.target.attackLockRemaining, 0);
  assert.ok(cast.windup.target.blocking);
  assert.ok(cast.after.attackLockRemaining > 29500 && cast.after.attackLockRemaining <= 30000);
  assert.equal(cast.after.blocking, false);
  assert.equal(cast.health, CHARACTERS.titus.health);
  assert.equal(cast.pulses, 1);
  assert.ok(cast.halo);
  await practice.screenshot({ path: 'previews/tj-personal-conduct-practice.png' });
  const local = await practice.evaluate(() => {
    const play = pixelforgePlay, { scene } = play;
    const x = scene.partner.x;
    scene.partnerKeys = { right: true, punch: true, block: true, takedown: true };
    play.step(220, {});
    const moved = scene.partner.x > x + 20;
    const locked = scene.partnerCombat.snapshot();
    scene.partnerKeys = { punch: true, block: true, takedown: true };
    play.step(locked.attackLockRemaining + 60, {});
    const expired = scene.partnerCombat.snapshot();
    const haloCleared = scene.marks.halos.commandBuffer.length === 0;
    scene.partnerKeys = {};
    play.step(50, {});
    scene.partnerKeys = { punch: true };
    play.step(50, {});
    return { moved, locked, expired, haloCleared, nextAttack: scene.partnerCombat.snapshot().attack };
  });
  assert.ok(local.moved && local.haloCleared);
  assert.equal(local.locked.attack, null);
  assert.equal(local.locked.blocking, false);
  assert.equal(local.expired.attackLockRemaining, 0);
  assert.equal(local.expired.attack, null);
  assert.equal(local.expired.blocking, false);
  assert.equal(local.nextAttack, 'punch');
  await practice.close();

  const [host, caster, victim] = await Promise.all(['titus', 'tj', 'mason'].map(char => open('?solo&character=' + char)));
  peers.push(host, caster, victim);
  const room = await host.evaluate(async () => {
    await brockNet.host({ name: 'PC Test Host', level: 'brock3' });
    return brockNet.room;
  });
  for (const [page, name] of [[caster, 'TJ'], [victim, 'PC Test Victim']]) {
    await page.evaluate(async ({ name, room }) => brockNet.join({ name, room }).then(() => {}), { name, room });
  }
  const victimId = await victim.evaluate(() => brockNet.id);
  for (const [i, page] of peers.entries()) {
    await page.waitForFunction(() => brockNet.count === 3);
    await page.evaluate(x => {
      pixelforgePlay.player.body.reset(x, 650);
      pixelforgePlay.player.controller.override = {};
    }, [1255, 1200, 1230][i]);
  }
  await host.waitForFunction(id => brockNet.players[id]?.x === 1230
    && Object.values(brockNet.players).some(peer => peer.char === 'tj' && peer.x === 1200), victimId);
  await victim.evaluate(() => {
    pixelforgePlay.player.controller.facing = 'left';
    pixelforgePlay.player.controller.override = { block: true };
  });
  await host.waitForFunction(id => !!brockNet.combatState.fighters[id]?.block, victimId);
  await caster.evaluate(() => { pixelforgePlay.player.controller.override = null; });
  await caster.keyboard.press('s', { delay: 100 });
  await victim.waitForFunction(() => pixelforgePlay.scene.combat.snapshot().attackLockRemaining > 28000);
  await victim.locator('.hud-conduct').waitFor({ state: 'visible' });
  await host.waitForFunction(id => pixelforgePlay.scene.remotes.sprite(id)?.attackLocked, victimId);
  assert.equal(await caster.evaluate(() => pixelforgePlay.scene.combat.snapshot().attackLockRemaining), 0);
  assert.equal(await host.evaluate(() => pixelforgePlay.scene.combat.snapshot().attackLockRemaining), 0);
  assert.equal(await victim.evaluate(() => pixelforgePlay.state().health), 105);
  assert.equal(await victim.evaluate(() => pixelforgePlay.scene.combat.snapshot().blocking), false);
  await victim.screenshot({ path: 'previews/tj-personal-conduct-victim.png' });
  await victim.evaluate(() => {
    pixelforgePlay.player.controller.override = { right: true, punch: true, grapple: true, block: true };
  });
  await victim.waitForFunction(() => pixelforgePlay.player.x > 1260);
  assert.equal(await victim.evaluate(() => pixelforgePlay.scene.combat.snapshot().attack), null);
  await victim.evaluate(() => {
    pixelforgePlay.player.controller.override = {};
    brockNet.combatCommand('kick', 'left');
    brockNet.combatCommand('block', 'left');
  });
  await victim.locator('.hud-conduct').waitFor({ state: 'hidden', timeout: 35000 });
  await host.waitForFunction(id => !brockNet.combatState.fighters[id]?.attackLock, victimId);
  assert.equal(await host.evaluate(id => brockNet.combatState.fighters[id].block, victimId), null);
  assert.equal(await host.evaluate(id => brockNet.combatState.fighters[id].attack, victimId), null);
  await victim.evaluate(() => { pixelforgePlay.player.controller.override = { punch: true }; });
  await host.waitForFunction(id => brockNet.combatState.fighters[id]?.attack?.name === 'punch', victimId);
  assert.deepEqual(errors, []);
  console.log('Personal Conduct passed in practice and a three-player room, including live HUD, movement, and expiry.');
} finally {
  for (const page of peers) await page.evaluate(() => brockNet.end('left')).catch(() => {});
  await browser.close();
}
