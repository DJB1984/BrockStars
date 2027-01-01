import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { smoothCamera } from '../src/smoothCamera.js';

const STEP = 1 / 60;

// A camera and player that only do what smoothCamera needs; run(vx, vy, seconds) returns the offset after each step.
function setup() {
  const world = new EventEmitter(), offset = { x: 0, y: 0 };
  const player = { active: true, body: { velocity: { x: 0, y: 0 } } };
  const camera = { setFollowOffset: (x, y) => Object.assign(offset, { x, y }) };
  smoothCamera({ cameras: { main: camera }, physics: { world } }, player);
  const run = (x, y, seconds) => {
    player.body.velocity = { x, y };
    return Array.from({ length: Math.round(seconds / STEP) }, () => { world.emit('worldstep', STEP); return { ...offset }; });
  };
  return { run, player };
}

test('the camera eases behind a walking player, holds steady, then settles exactly back on them', () => {
  const { run } = setup();
  const walk = run(120, 0, 1.5).map((o) => o.x), stop = run(0, 0, 1.5).map((o) => o.x);
  assert.ok(walk[0] > 0 && walk[0] <= 2, 'it starts gently');
  assert.ok(walk.every((x, i) => !i || x >= walk[i - 1]), 'never hops back while speeding up');
  assert.equal(new Set(walk.slice(-30)).size, 1, 'steady at walking speed: no pixel shimmer');
  assert.ok(walk.at(-1) >= 10 && walk.at(-1) <= 24, `trails a little (${walk.at(-1)}px)`);
  assert.ok(stop.every((x, i) => !i || x <= stop[i - 1]), 'never hops while slowing down');
  assert.equal(stop.at(-1), 0);
});

test('it trails the same in every direction, always by whole pixels', () => {
  const right = setup().run(115, 0, 1), left = setup().run(-115, 0, 1), down = setup().run(0, 115, 1);
  right.forEach((o, i) => {
    assert.ok(Number.isInteger(o.x));
    assert.equal(o.x + left[i].x, 0);
    assert.equal(o.x, down[i].y);
  });
});

test('a player who is gone leaves the camera alone', () => {
  const { run, player } = setup();
  player.active = false;
  assert.equal(run(120, 0, 0.5).at(-1).x, 0);
});
