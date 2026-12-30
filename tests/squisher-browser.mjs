import assert from 'node:assert/strict';
import { BRUISE_TINT } from '../src/combat/enragedVisuals.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE });
const base = process.env.TEST_BASE_URL ?? 'http://localhost:5174';
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  for (const facing of ['right', 'left', 'up', 'down', 'blocked']) {
    await page.goto(base + '/?practice=1&character=mark');
    await page.waitForFunction(() => !!window.pixelforgePlay?.scene?.partnerCombat);
    await page.evaluate(({ facing, tint }) => {
      const play = window.pixelforgePlay, s = play.scene;
      play.freeze();
      const check = (value, label) => { if (!value) throw Error(facing + ' ' + label); };
      const [dx,dy] = { right:[20,0], left:[-20,0], up:[0,-20], down:[0,20], blocked:[20,0] }[facing];
      const resetPositions = () => {
        s.player.body.reset(300,220);
        s.partner.body.reset(300+dx,220+dy);
        s.player.controller.facing = facing === 'blocked' ? 'right' : facing;
      };
      resetPositions();
      s.partnerKeys = { block: facing === 'blocked' };
      play.step(50, {});
      play.step(250, { squisher:true });
      const r = s.partnerCombat.rules;
      check(!r.heldBy, 'windup');
      play.step(400, {});
      if (facing === 'blocked') {
        check(!r.heldBy && !s.player.grappleOverlay?.visible, 'blocked grab');
        play.step(1300, {});
        check(r.health.value === 135 && !r.bruiseRemaining(s.time.now), 'blocked release');
        return;
      }
      check(r.heldBy && !r.canMashHold && s.player.grappleOverlay.visible, 'squeeze');
      check(s.partner.anims.currentAnim.key === 'titus_grappled_down', 'captive pose');
      check(r.health.value === 135 && !r.bruiseRemaining(s.time.now), 'no early damage');
      play.step(1300, {});
      check(!r.heldBy && !s.player.grappleOverlay.visible, 'release');
      check(r.health.value === 120 && s.partner.tintTopLeft === tint, 'damage and bruise');
      resetPositions();
      play.step(400, { punch:true });
      check(r.health.value === 115 && s.partner.tintTopLeft === tint, 'bonus and tint after hit flash');
      play.step(9200, {});
      check(!r.bruiseRemaining(s.time.now) && !s.partner.isTinted, 'tint expiry');
      check(s.combat.snapshot().cooldowns.squisher > 13000, 'special cooldown');
    }, { facing, tint: BRUISE_TINT });
    console.log('Squisher passed', facing);
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
