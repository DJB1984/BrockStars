// The fighter pick's slices: any roster size fits, every slice can be hit, and highlighting one never moves it
// out from under the finger.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pickLayout, sliceAt, lean } from '../src/ui/pickLayout.ts';

const box = (width, height, head = 90) => ({ width, height, head, pad: { left: 16, right: 16, bottom: 0 } });
const SCREENS = [box(390, 844), box(360, 640), box(844, 390, 48), box(667, 375, 48), box(1280, 760), box(1920, 1080)];
const middle = (l, s) => {
  const c = (s.top + s.bottom) / 2, m = (s.from + s.to) / 2 + lean(l, c);
  return l.tall ? [c, m] : [m, c];
};

test('eight fighters fit in one row on every screen, and a bigger roster splits into more', () => {
  for (const b of SCREENS) assert.equal(pickLayout(b, 8, 0).lanes, 1, `${b.width}x${b.height}`);
  for (const b of SCREENS) assert.ok(pickLayout(b, 24, 0).lanes > 1, `${b.width}x${b.height}`);
});

test('every slice of every roster size is where a tap finds it', () => {
  for (const b of SCREENS) for (let count = 1; count <= 30; count++) for (const active of [0, count >> 1, count - 1]) {
    const l = pickLayout(b, count, active);
    l.slices.forEach((s, i) => assert.equal(sliceAt(l, ...middle(l, s)), i, `${b.width}x${b.height}, ${count} fighters, slice ${i}`));
  }
});

test('highlighting a slice keeps it under the finger that touched it', () => {
  for (const b of SCREENS) for (const count of [8, 13, 20]) {
    const before = pickLayout(b, count, 3);
    for (let x = 2; x < b.width; x += 7) for (let y = 2; y < b.height; y += 7) {
      const i = sliceAt(before, x, y);
      if (i >= 0) assert.equal(sliceAt(pickLayout(b, count, i), x, y), i);
    }
  }
});
