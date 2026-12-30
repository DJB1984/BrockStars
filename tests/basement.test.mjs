import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomCombat } from '../src/net/combat.js';
import { KO } from '../src/combat/match.js';

test('delayed KO positions cannot lock the basement ring again before a fresh entry', () => {
  const arena = new RoomCombat();
  const player = x => ({level:'brock_basement', x:x+192, y:396, char:'titus'});
  const players = {a:player(300), b:player(400)};
  assert.deepEqual(arena.tick(players, -2000).ring, ['a','b']);
  arena.damage('b','a',{damage:999,knockback:0,unblockable:true},players.a,10);
  assert.deepEqual(arena.tick(players,20).ring, ['a']);
  for (const ms of [30,100,500,2000]) {
    assert.deepEqual(arena.tick(players,KO.respawn+ms).ring, ['a']);
  }
  players.b = player(648);
  assert.deepEqual(arena.tick(players,KO.respawn+2100).ring, ['a']);
  players.b = player(450);
  assert.deepEqual(arena.tick(players,KO.respawn+2400).ring, ['a','b']);
});

test('duel starts with full health, a protected intro and one horizontal lane', () => {
  const arena = new RoomCombat();
  const players = {
    left: {level:'brock_basement', x:492, y:336, char:'mason'},
    right: {level:'brock_basement', x:592, y:446, char:'titus'},
  };
  arena.tick({left:players.left},0);
  arena.fighters.get('left').rules.health.take(10);
  const intro = arena.tick(players,100);
  assert.equal(intro.fighters.left.health, intro.fighters.left.maxHealth);
  assert.ok(intro.duel.elapsed < 0);
  arena.command('left',{n:1,action:'punch',facing:'up'},150);
  assert.equal(arena.fighters.get('left').action,null);
  players.left.x = 672;
  players.right.x = 502;
  const live = arena.tick(players,2000);
  assert.ok(live.duel.x[1]-live.duel.x[0] >= 18);
  assert.equal(arena.fighters.get('left').position.y,arena.fighters.get('right').position.y);
  arena.command('left',{n:2,action:'punch',facing:'up'},2010);
  assert.equal(arena.fighters.get('left').action.facing,'right');
});
test('room scores stay with each player across character changes', () => {
  const arena = new RoomCombat();
  const players = {
    a:{level:'brock1',x:150,y:150,char:'mason'},
    b:{level:'brock1',x:174,y:150,char:'james'},
  };
  arena.tick(players,0);
  arena.fighters.get('b').score.streak = KO.streak;
  arena.damage('b','a',{damage:999,knockback:0,unblockable:true},players.a,10);
  players.a.char = 'titus';
  const snap = arena.tick(players,20);
  assert.equal(snap.fighters.a.score.kos,2);
  assert.equal(snap.fighters.b.score.falls,1);
  players.b.char = 'titus';
  const shared = arena.tick(players,30);
  assert.equal(shared.fighters.a.score.kos,2);
  assert.equal(shared.fighters.b.score.kos,0);
});
for (const side of ['left','right']) {
  test('ring Sprint Slam reaches contact through a skipped charge frame from the '+side, () => {
    const arena = new RoomCombat();
    const players = {
      left:{level:'brock_basement',x:552,y:400,char:side==='left'?'bigred':'mason'},
      right:{level:'brock_basement',x:600,y:400,char:side==='right'?'bigred':'titus'},
    };
    arena.tick(players,0);
    arena.tick(players,2000);
    arena.command(side,{n:1,action:'sprintSlam',facing:'up'},2010);
    assert.equal(arena.tick(players,2060).hits.length,0);
    const result = arena.tick(players,2327);
    const target = side==='left'?'right':'left';
    assert.equal(result.hits.length,1);
    assert.equal(result.hits[0].target,target);
    assert.equal(result.hits[0].damage,15);
    assert.ok(result.fighters[target].stun>0);
    assert.equal(result.duel.x[1]-result.duel.x[0],18);
    assert.equal(arena.tick(players,2400).hits.length,0);
  });
}
