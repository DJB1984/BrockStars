import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AnandThrows, ANAND_THROW } from '../src/combat/anandThrows.js';
import { RoomCombat } from '../src/net/combat.js';

function arena(rolls) {
  const throws = new AnandThrows(() => {
    assert.ok(rolls.length, 'unexpected random roll');
    return rolls.shift();
  });
  const fighters = [{ id: 'b', x: 70, y: 24, life: 0, level: 'hall' }];
  const hits = [];
  let wall = null;
  let block = false;
  return {
    fighters, hits,
    setWall() {
      const cells = new Uint8Array(16);
      cells[6] = 1; // x = 32, y = 16
      wall = { width: 4, height: 4, tileWidth: 16, tileHeight: 16, cells };
    },
    block() { block = true; },
    release(now = 0) { throws.release({ source: 'a', level: 'hall', x: 8, y: 24, facing: 'right' }, now); },
    step(now) {
      throws.update(now, {
        walls: () => wall,
        targets: level => fighters.filter(fighter => fighter.level === level),
        hit({ target, source, kind, spec, from }) {
          hits.push({ id: target.id, source, kind, damage: spec.damage, from });
          return { damage: block ? 0 : spec.damage };
        },
      });
      return throws.snapshot(now);
    },
  };
}

test('the object travels through space, can repeat, and stops at the first fighter', () => {
  const room = arena([0, 0.32]);
  room.fighters.push({ id: 'c', x: 42, y: 24, life: 0, level: 'hall' });
  room.release();
  assert.equal(room.step(50).projectiles[0].kind, 'pizza');
  assert.equal(room.hits.length, 0);
  assert.equal(room.step(350).impacts[0].kind, 'pizza');
  assert.deepEqual(room.hits, [{ id: 'c', source: 'a', kind: 'pizza', damage: 20, from: { x: 33, y: 24 } }]);
  room.release(20000);
  assert.equal(room.step(20020).projectiles[0].kind, 'pizza');
});

test('a soda landing on a fighter only creates a puddle, and exposure ramps and resets', () => {
  const room = arena([0.5]);
  room.release();
  const landing = room.step(340);
  const { x } = landing.puddles[0];
  assert.equal(landing.impacts[0].kind, 'soda');
  assert.equal(room.hits.length, 0);
  for (const now of [1200, 2200, 3200, 4200]) room.step(now);
  assert.deepEqual(room.hits.map(hit => hit.damage), [3, 6, 9, 9]);
  room.fighters[0].x = x + ANAND_THROW.puddleRadius + 1;
  room.step(4210);
  room.fighters[0].x = x;
  room.step(4220);
  room.step(5219);
  assert.equal(room.hits.length, 4);
  room.step(5220);
  assert.deepEqual(room.hits.map(hit => hit.damage), [3, 6, 9, 9, 3]);
  assert.equal(room.step(6300).puddles.length, 0);
});

test('soda bursts at its range limit or at the near face of a wall', () => {
  const empty = arena([0.5]);
  empty.fighters.length = 0;
  empty.release();
  assert.equal(empty.step(400).puddles[0].x, 104);
  const blocked = arena([0.5]);
  blocked.setWall();
  blocked.fighters[0].x = 49;
  blocked.release();
  const landing = blocked.step(400);
  assert.ok(landing.puddles[0].x < 32);
  assert.ok(landing.puddles[0].x + ANAND_THROW.puddleRadius > 49);
  blocked.step(1600);
  assert.deepEqual(blocked.hits, []);
});

test('MacBook has a separate 20% explosion roll and five burn ticks on its target only', () => {
  const room = arena([0.9, 0.199]);
  room.fighters.push({ id: 'c', x: 73, y: 24, life: 0, level: 'hall' });
  room.release();
  assert.equal(room.step(400).impacts[0].explosion, true);
  assert.equal(room.step(6000).burns.length, 0);
  assert.deepEqual(room.hits.map(({ id, damage }) => [id, damage]), [['b', 15], ...Array(5).fill(['b', 5])]);

  const missRoll = arena([0.9, 0.2]);
  missRoll.release();
  assert.equal(missRoll.step(400).impacts[0].explosion, false);
  missRoll.step(6000);
  assert.deepEqual(missRoll.hits.map(hit => hit.damage), [15]);
});

test('a perfect block prevents the MacBook burn, and a new life never inherits it', () => {
  const blocked = arena([0.9]);
  blocked.release();
  blocked.block();
  assert.deepEqual(blocked.step(400).burns, []);

  const respawn = arena([0.9, 0]);
  respawn.release();
  respawn.step(400);
  respawn.fighters[0].life++;
  assert.deepEqual(respawn.step(1600).burns, []);
  assert.equal(respawn.hits.length, 1);
});

test('only Anand can start a throw, and the host rolls once at release on a shared 20s cooldown', () => {
  let rolls = 0;
  const room = new RoomCombat({ walls: () => null, random: () => { rolls++; return 0; } });
  const players = { a: { char: 'anand', level: 'hall', x: 50, y: 100 }, b: { char: 'titus', level: 'hall', x: 120, y: 100 } };
  room.tick(players, 0);
  const cast = (id, t, n) => room.command(id, { action: 'randomThrow', facing: 'right', n }, t);
  cast('b', 0, 1);
  cast('a', 0, 1);
  const windup = room.tick(players, 219);
  assert.equal(rolls, 0);
  assert.equal(windup.fighters.b.attack, null);
  assert.deepEqual(windup.anandThrows.projectiles, []);
  const release = room.tick(players, 221);
  assert.equal(rolls, 1);
  assert.equal(release.anandThrows.projectiles[0].kind, 'pizza');
  assert.equal(release.hits.length, 0);
  const impact = room.tick(players, 510);
  assert.equal(impact.hits[0].damage, 20);
  assert.equal(impact.fighters.a.randomThrowCooldown, 19490);
  cast('a', 19000, 2);
  room.tick(players, 19500);
  assert.equal(rolls, 1);
  cast('a', 20000, 3);
  room.tick(players, 20220);
  assert.equal(rolls, 2);
});

test('an interrupted wind-up consumes cooldown without rolling or releasing an object', () => {
  const room = new RoomCombat({ walls: () => null, random: () => assert.fail('cast was interrupted') });
  const players = { a: { char: 'anand', level: 'hall', x: 50, y: 100 }, b: { char: 'titus', level: 'hall', x: 65, y: 100 } };
  room.tick(players, 0);
  room.command('a', { action: 'randomThrow', facing: 'right', n: 1 }, 0);
  room.command('b', { action: 'punch', facing: 'left', n: 1 }, 50);
  assert.equal(room.tick(players, 130).fighters.a.attack, null);
  const after = room.tick(players, 520);
  assert.deepEqual(after.anandThrows.projectiles, []);
  assert.equal(after.fighters.a.randomThrowCooldown, 19480);
});
