const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
import assert from 'node:assert/strict';
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE,
  args: ['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-features=WebRtcHideLocalIpsWithMdns'] });
try {
  const pages = [], errors = [];
  for (const character of ['mason', 'titus', 'james']) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.setDefaultTimeout(10000);
    page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
    await page.goto((process.env.TEST_BASE_URL ?? 'http://localhost:5174') + '/?level=brock_basement&character=' + character);
    await page.waitForFunction(() => window.pixelforgePlay?.player?.combat);
    pages.push(page);
  }
  const [host, guest, spectator] = pages;
  await host.screenshot({ path: 'previews/basement.png' });
  for (const destination of ['brock1', 'brock_basement']) {
    await host.evaluate(destination => {
      const { scene, player } = pixelforgePlay;
      const stair = scene.stairs.stairs.find(s => s.to === destination);
      scene.stairs.readyAt = 0;
      player.body.reset(stair.x, stair.y);
    },destination);
    await host.keyboard.press('e');
    await host.waitForFunction(name => pixelforgePlay.scene.levelName === name, destination);
    await host.waitForTimeout(350);
  }
  console.log('Basement stair round trip passed');
  const room = await host.evaluate(async () => { await brockNet.host({ name:'WestWing',level:'brock_basement' }); return brockNet.room; });
  for (const page of [guest, spectator]) await page.evaluate(room => brockNet.join({ name:pixelforgePlay.scene.character==='titus' ? 'BlueJay' : 'RingsideFan',room }),room);
  const place = (page,x) => page.evaluate(x => {
    const p = pixelforgePlay.player;
    p.controller.override = {};
    p.body.reset(x+192,396);
  },x);
  for (const page of pages) await page.waitForFunction(() => brockNet.count === 3);
  const seats = await spectator.evaluate(() => pixelforgePlay.scene.benches.seats);
  assert.equal(seats.length,8);
  assert.equal(new Set(seats.map(s => s.id)).size,8);
  const sit = async seat => {
    await spectator.evaluate(s => {
      const p = pixelforgePlay.player;
      p.controller.override = {};
      p.body.reset(s.x + (s.west ? 24 : -24),s.y);
    },seat);
    await spectator.waitForSelector('.bench-prompt:not([hidden])');
    await spectator.keyboard.press('e');
    await spectator.waitForFunction(id => pixelforgePlay.scene.benches.seat?.id === id,seat.id);
  };
  const stand = async () => {
    await spectator.locator('.bench-prompt').click();
    await spectator.waitForFunction(() => !pixelforgePlay.scene.benches.seat);
  };
  for (const seat of seats) {
    await sit(seat);
    await stand();
  }
  await spectator.setViewportSize({width:1536,height:1088});
  await sit(seats[0]);
  await spectator.waitForTimeout(300);
  await spectator.screenshot({path:'previews/bench-seated.png'});
  await spectator.setViewportSize({width:1280,height:720});
  await host.waitForFunction(() => Object.values(brockNet.players).some(p => p.seat));
  await stand();
  console.log('All eight bench seats and remote seat state passed');
  await place(host,350);
  await host.waitForFunction(() => brockNet.combatState.ring.length === 1);
  await place(guest,380);
  for (const page of pages) await page.waitForFunction(() => brockNet.combatState.ring.length === 2);
  for (const page of [host,guest]) await page.waitForSelector('.duel-view');
  assert.equal(await spectator.locator('.duel-view').count(),0);
  await host.screenshot({path:'previews/duel-intro.png'});
  await host.waitForFunction(() => brockNet.combatState.duel.elapsed > 300);
  await host.screenshot({path:'previews/duel-fight.png'});
  // Record the actual canvas positions at the fighters' feet on both screens.
  for (const page of [host,guest]) await page.evaluate(() => {
    const ctx = document.querySelector('.duel-view').getContext('2d');
    const drawImage = ctx.drawImage.bind(ctx);
    window.feet = [];
    ctx.drawImage = (...args) => {
      const {e:x, f:y} = ctx.getTransform();
      // Only sample the fighter frame, not effects positioned at the same feet.
      if (y === 291 && args[3] === 64 && args[4] === 64) {
        window.feet.push(x);
        if (window.feet.length > 2) window.feet.shift();
      }
      drawImage(...args);
    };
  });
  const readFeet = () => Promise.all([host,guest].map(page => page.evaluate(() => window.feet)));
  await host.waitForTimeout(400);
  for (const [mover,side] of [[host,0],[guest,1]]) {
    const before = await readFeet();
    await mover.evaluate(side => {
      pixelforgePlay.player.controller.override = side ? {left:true} : {right:true};
    },side);
    await mover.waitForTimeout(240);
    await mover.evaluate(() => { pixelforgePlay.player.controller.override = {}; });
    await mover.waitForTimeout(550);
    const after = await readFeet();
    for (let screen=0;screen<2;screen++) {
      assert.equal(after[screen][1-side],before[screen][1-side], 'idle opponent moved on screen '+screen);
      assert.ok((after[screen][side]-before[screen][side])*(side ? -1 : 1) > 10);
    }
    console.log('Independent movement',before,after);
  }
  await host.evaluate(() => { pixelforgePlay.player.controller.override = {left:true,up:true}; });
  await host.waitForFunction(() => pixelforgePlay.player.x < 442);
  assert.deepEqual(await host.evaluate(() => [pixelforgePlay.player.y, pixelforgePlay.player.flipX]), [400,false]);
  await sit(seats[5]);
  await spectator.waitForSelector('.duel-view');
  await spectator.waitForTimeout(220);
  await spectator.screenshot({path:'previews/bench-watch.png'});
  assert.deepEqual(await spectator.evaluate(() => [pixelforgePlay.player.x,pixelforgePlay.player.y]),[seats[5].x,seats[5].y]);
  await stand();
  await spectator.waitForSelector('.duel-view',{state:'detached'});
  assert.equal(await host.evaluate(() => brockNet.combatState.ring.length),2);
  console.log('Live spectator view and leaving the bench passed');
  await place(spectator,250);
  await place(guest,650);
  await guest.waitForFunction(() => pixelforgePlay.player.x <= 752);
  await spectator.waitForFunction(() => pixelforgePlay.player.x < 384);
  const id = await guest.evaluate(() => brockNet.id);
  await host.evaluate(id => {
    const h = brockNet.arena.fighters.get(id).rules.health;
    h.take(h.value - 1);
  },id);
  await place(host,350);
  await place(guest,374);
  await guest.waitForFunction(() => pixelforgePlay.scene.combat.rules.health.value === 1);
  await host.waitForTimeout(400);
  await host.evaluate(() => {
    const p = pixelforgePlay.player;
    p.controller.facing = 'right';
    p.controller.override = {punch:true};
  });
  await guest.waitForFunction(() => !!pixelforgePlay.scene.koed);
  for (const page of pages) await page.waitForFunction(() => brockNet.combatState.ring.length < 2);
  // Leave the winner on the mat until the loser's new position reaches the host.
  await guest.waitForFunction(() => !pixelforgePlay.scene.koed);
  await host.waitForTimeout(600);
  for (const page of [host,guest]) assert.equal(await page.locator('.duel-view').count(),0);
  const spawn = await guest.evaluate(() => [pixelforgePlay.player.x, pixelforgePlay.player.y]);
  assert.deepEqual(spawn, [840, 376]);
  for (const page of pages) assert.deepEqual(await page.evaluate(() => brockNet.combatState.ring), [await host.evaluate(() => brockNet.id)]);
  console.log('Loser respawned outside, no automatic rematch');
  for (const page of pages) {
    await page.click('.hud-scores');
    assert.deepEqual(await page.locator('.is-scores .board-name').allTextContents(),['WestWing','RingsideFan','BlueJay']);
    if (page === spectator) await page.screenshot({path:'previews/basement-scoreboard.png'});
    await page.keyboard.press('Escape');
  }
  // The wall where the scoreboard hung is open floor now.
  await spectator.evaluate(() => pixelforgePlay.player.body.reset(205,150));
  await spectator.waitForTimeout(450);
  assert.deepEqual(await spectator.evaluate(() => [pixelforgePlay.player.x, pixelforgePlay.player.y]),[205,150]);
  await spectator.screenshot({path:'previews/basement-old-board-wall.png'});
  console.log('Player names and rankings synchronized on three clients');
  await place(host,650);
  await host.waitForFunction(() => pixelforgePlay.player.x > 792);
  await place(host,350);
  await place(spectator,400);
  await host.waitForFunction(() => brockNet.combatState.ring.length === 2);
  await spectator.close();
  await host.waitForFunction(() => brockNet.combatState.ring.length < 2);
  console.log('Disconnect release passed');
  assert.deepEqual(errors, []);
  console.log('Three players: lock, spectator exclusion, KO and release passed');
} finally { await browser.close(); }
