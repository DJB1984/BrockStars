import { CHARACTERS } from '../src/characters.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerLevelShowers, levelShowers, ShowerWorld, nearestShower } from '../src/showers.js';
import { RoomCombat } from '../src/net/combat.js';
registerLevelShowers('brock3', JSON.parse(readFileSync(new URL('../export/levels/brock3.json', import.meta.url))));
registerLevelShowers('brock1', JSON.parse(readFileSync(new URL('../export/levels/brock1.json', import.meta.url))));
const def = levelShowers('brock3'), shower = def.showers[0];

const TITUS_HP = CHARACTERS.titus.health;

test('map has 12 individually toggled showers in two isolated bathrooms', () => {
  assert.equal(def.showers.length, 12); assert.equal(def.rooms.length, 2);
  const w = new ShowerWorld();
  assert.deepEqual(w.state('brock3').on, []);
  assert.equal(w.toggle('brock3', {x:0,y:0}), false);
  assert.equal(nearestShower(def, {x:shower.x,y:shower.y-60}), null);
  w.toggle('brock3', shower);
  assert.deepEqual(w.state('brock3').on, [shower.id]);
  assert.equal(w.burning('brock3', shower), true);
  assert.equal(w.burning('brock3', {x:shower.x,y:shower.y+32}), false);
  assert.equal(w.burning('other', shower), false);
  w.update(20000);
  assert.equal(w.state('brock3').fog[shower.room], 1);
  assert.equal(w.state('brock3').fog[1-shower.room], 0);
  w.toggle('brock3', def.showers[1]); w.toggle('brock3', shower); w.update(5000);
  assert.equal(w.state('brock3').fog[shower.room], 1, 'other running shower keeps steam building');
  w.toggle('brock3', def.showers[1]); w.update(7500);
  assert.equal(w.state('brock3').fog[shower.room], 0.5);
  w.update(7500); assert.equal(w.state('brock3').fog[shower.room], 0);
});

test('host resolves 5 damage each second through block; exit and off stop burns', () => {
  const arena = new RoomCombat();
  const players = {a:{...shower,level:'brock3',char:'titus'}, b:{...shower,level:'brock3',char:'mason'}};
  arena.tick(players, 0);
  arena.command('a', {action:'interact',n:1}, 0);
  arena.command('b', {action:'block',facing:'down',n:1}, 0);
  let snap = arena.tick(players, 999);
  assert.equal(snap.fighters.a.health, TITUS_HP);
  snap = arena.tick(players, 1000);
  assert.equal(snap.fighters.a.health, TITUS_HP - 5); assert.equal(snap.fighters.b.health, 100);
  snap = arena.tick(players, 2000); assert.equal(snap.fighters.a.health, TITUS_HP - 10);
  players.a.y += 32;
  snap = arena.tick(players, 3000); assert.equal(snap.fighters.a.health, TITUS_HP - 10);
  arena.command('b', {action:'interact',n:2}, 3000);
  snap = arena.tick(players, 4000); assert.equal(snap.fighters.b.health, 90);
  assert.deepEqual(snap.showers.brock3.on, []);
  players.a = {...shower,level:'other',char:'titus'};
  arena.tick(players, 5000); arena.command('a', {action:'interact',n:2}, 5000);
  assert.deepEqual(arena.showers.state('other').on, []);
});

test('the host credits only the player who actually turns a shower on', () => {
  const arena = new RoomCombat();
  const players = { a: { ...shower, level: 'brock3' }, b: { ...shower, level: 'brock3' } };
  arena.tick(players, 0);
  arena.command('a', { action: 'interact', n: 1 }, 0);
  assert.deepEqual(arena.tick(players, 1).showerActivations, [{ player: 'a', level: 'brock3', shower: shower.id }]);
  assert.deepEqual(arena.tick(players, 2).showerActivations, []);
  arena.command('b', { action: 'interact', n: 1 }, 3);
  assert.deepEqual(arena.tick(players, 4).showerActivations, []);
  arena.command('b', { action: 'interact', n: 2 }, 253);
  assert.deepEqual(arena.tick(players, 254).showerActivations, [{ player: 'b', level: 'brock3', shower: shower.id }]);
});

test('dead, stunned, held and distant players cannot toggle; duplicate commands do not retoggle', () => {
  const a = new RoomCombat(), p = {a:{...shower,level:'brock3',char:'titus'}};
  a.tick(p, 0);
  const f = a.fighters.get('a');
  f.rules.health.stunUntil = 1000;
  a.command('a', {action:'interact',n:1}, 0); assert.deepEqual(a.showers.state('brock3').on, []);
  f.rules.health.stunUntil = 0; f.rules.heldBy = {};
  a.command('a', {action:'interact',n:2}, 0); assert.deepEqual(a.showers.state('brock3').on, []);
  f.rules.heldBy = null; f.rules.health.value = 0;
  a.command('a', {action:'interact',n:3}, 0); assert.deepEqual(a.showers.state('brock3').on, []);
  f.rules.health.value = f.rules.health.max;
  a.command('a', {action:'interact',n:4}, 0);
  a.command('a', {action:'interact',n:4}, 1000); assert.deepEqual(a.showers.state('brock3').on, [shower.id]);
  p.a.x = 0; p.a.y = 0; a.sync(p, 1000);
  a.command('a', {action:'interact',n:5}, 1000); assert.deepEqual(a.showers.state('brock3').on, [shower.id]);
});


test('all six bottom showers toggle and burn at the back wall, without reaching beyond it', () => {
  const bottoms = def.showers.filter(s => s.zone.y === 512);
  assert.equal(bottoms.length, 6);
  for (const s of bottoms) {
    const feet = {x:s.x, y:544};
    const w = new ShowerWorld();
    assert.equal(nearestShower(def, feet)?.id, s.id);
    assert.equal(w.toggle('brock3', feet), true);
    assert.equal(w.burning('brock3', feet), true);
    assert.equal(w.burning('brock3', {x:s.x,y:545}), false);
    const arena = new RoomCombat(), players = {a:{...feet,level:'brock3',char:'titus'}};
    arena.tick(players,0); arena.command('a',{action:'interact',n:1},0);
    assert.equal(arena.tick(players,1000).fighters.a.health,TITUS_HP - 5);
    assert.equal(arena.tick(players,2000).fighters.a.health,TITUS_HP - 10);
  }
});

test('each Brock 1 dorm bathroom has six working showers including a wider stall', () => {
  const level = levelShowers('brock1');
  const widest = Math.max(...level.showers.map(s => s.zone.width));
  const accessibleStalls = level.showers.filter(s => s.zone.width === widest);
  assert.equal(accessibleStalls.length, 2);
  assert.equal(new Set(accessibleStalls.map(s => s.room)).size, 2);
  for (const accessible of accessibleStalls) {
    assert.ok(level.rooms[accessible.room]);
    const stalls = level.showers.filter(s => s.room === accessible.room);
    assert.equal(stalls.length, 6);
    assert.equal(stalls.filter(s => s.zone.width < accessible.zone.width).length, 5);
    for (const stall of stalls) {
      assert.ok(stall.zone.height > shower.zone.height);
      assert.equal(nearestShower(level, stall)?.id, stall.id);
    }
    const world = new ShowerWorld();
    const corner = { x: accessible.zone.x + 1, y: accessible.zone.y + accessible.zone.height };
    assert.equal(world.toggle('brock1', corner), true);
    assert.equal(world.burning('brock1', corner), true);
    assert.equal(world.burning('brock1', { x: accessible.zone.x + accessible.zone.width - 1, y: accessible.y }), true);
    assert.equal(world.burning('brock1', { x: accessible.zone.x + accessible.zone.width, y: accessible.y }), false);
  }
});

test('the apartment shower works over carpet and steams only its own bathroom', () => {
  const level = levelShowers('brock1');
  const apartment = level.showers.find(s => s.y < 256);
  assert.ok(apartment && level.rooms[apartment.room]);
  assert.equal(level.showers.filter(s => s.room === apartment.room).length, 1);
  const world = new ShowerWorld();
  assert.equal(world.toggle('brock1', apartment), true);
  assert.equal(world.burning('brock1', apartment), true);
  world.update(20000);
  assert.deepEqual(world.state('brock1').fog, level.rooms.map((_, room) => Number(room === apartment.room)));
});
