// Run against npm run dev. Uses installed Playwright, or PLAYWRIGHT_MODULE from a bundled runtime.
// Walks the player each way in brock3 and checks, every frame, that the health bar over their head and the
// ring at their feet hold still against the sprite, measured where Phaser really draws it: the renderer snaps
// sprites to whole pixels its own way, so the test reads the position from the renderer instead of assuming one.
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
import assert from 'node:assert/strict';
const character = process.env.CHARACTER ?? 'mason';
const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_EXECUTABLE });
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } }), errors = [];
page.on('pageerror', (e) => errors.push(e.message));
try {
  await page.goto(`${process.env.TEST_BASE_URL ?? 'http://127.0.0.1:5173'}/?level=brock3&character=${character}`);
  await page.waitForFunction(() => window.pixelforgePlay?.state().level === 'brock3');
  const result = await page.evaluate(() => {
    const play = window.pixelforgePlay; play.freeze();
    const scene = play.scene, player = scene.level.player, bar = scene.selfBar.g;
    const cam = scene.cameras.main, floor = scene.marks.floor;
    let drawn = null, ring = null;
    const pipeline = player.pipeline, batch = pipeline.batchSprite;
    pipeline.batchSprite = function (sprite, ...rest) {
      batch.call(this, sprite, ...rest);
      if (sprite === player) drawn = { x: this._tempMatrix3.e, y: this._tempMatrix3.f };   // its origin on the canvas
    };
    const clear = floor.clear, fillRect = floor.fillRect;
    floor.clear = function () { ring = null; return clear.call(this); };
    floor.fillRect = function (x, y, w, h) {   // the player's ring is drawn first, starting at its right end
      ring ??= { x: x - 13, y };
      return fillRect.call(this, x, y, w, h);
    };
    const offsets = () => ({ barX: bar.x + 11 - cam.scrollX - drawn.x, barY: bar.y - cam.scrollY - drawn.y,
      ringX: ring.x - cam.scrollX - drawn.x, ringY: ring.y - cam.scrollY - drawn.y });
    const misses = [];
    let frames = 0;
    play.step(17, {});
    const still = offsets();
    if (still.barX || still.ringX) misses.push({ dir: 'still', ...still });
    for (const dir of ['right', 'down', 'left', 'up']) {
      for (let i = 0; i < 30; i++) {
        drawn = null;
        play.step(17, { [dir]: true });
        frames++;
        const now = offsets();
        if (Object.keys(still).some((k) => now[k] !== still[k])) misses.push({ dir, frame: i, ...now, x: player.x, y: player.y });
      }
    }
    return { frames, misses: misses.slice(0, 5), missCount: misses.length, moved: player.body.speed };
  });
  assert.equal(result.missCount, 0, `bar or ring off the sprite on ${result.missCount}/${result.frames} frames: ${JSON.stringify(result.misses)}`);
  assert.deepEqual(errors, []);
  console.log(`ok: head bar and ring steady on ${character} for all ${result.frames} walking frames`);
} finally {
  await browser.close();
}
