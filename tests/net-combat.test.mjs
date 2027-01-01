import { CHARACTERS } from '../src/characters.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomCombat } from '../src/net/combat.js';
import { KO } from '../src/combat/match.js';
import { ATTACKS, GUZZLE } from '../src/combat/rules.js';
import { encodeFighter, decodeFighter } from '../src/net/wire.js';

const TITUS_HP = CHARACTERS.titus.health;

const positions = () => ({a:{x:100,y:100,level:'brock3'}, b:{x:120,y:100,level:'brock3'}});
function setup() { const room=new RoomCombat(), p=positions(); room.tick(p,0); return {room,p}; }
const cmd=(room,id,action,facing,n,time)=>room.command(id,{action,facing,n},time);

test('Smoke Bomb lasts ten seconds through combat and doors, then cools for fifty seconds', () => {
  const room = new RoomCombat(), p = positions();
  p.a.char = 'davis';
  room.tick(p,0);
  cmd(room,'a','smokeBomb','right',1,0);
  cmd(room,'b','smokeBomb','left',1,0);
  const start = ATTACKS.smokeBomb.frames[0];
  assert.equal(room.tick(p,start-1).fighters.a.smokeBomb,0);
  const cast = room.tick(p,start);
  assert.equal(cast.fighters.b.attack,null);
  assert.equal(cast.fighters.a.smokeBomb,10000);
  assert.equal(cast.fighters.a.smokeBombCooldown,0);
  assert.deepEqual(cast.hits,[]);
  assert.equal(decodeFighter(encodeFighter(cast.fighters.a,start),start+90).smokeBomb,9910);
  cmd(room,'b','punch','left',2,1000);
  const hit = room.tick(p,1070).fighters.a;
  assert.equal(hit.health,116);
  assert.equal(hit.smokeBomb,start+10000-1070);
  cmd(room,'a','kick','right',2,1600);
  const counter = room.tick(p,1710);
  assert.equal(counter.fighters.b.health,TITUS_HP-7);
  assert.equal(counter.fighters.a.smokeBomb,start+10000-1710);
  p.a.level = 'brock2';
  assert.equal(room.tick(p,start+9999).fighters.a.smokeBomb,1);
  const end = room.tick(p,start+10000).fighters.a;
  assert.equal(end.smokeBomb,0);
  assert.equal(end.smokeBombCooldown,50000);
  assert.equal(decodeFighter(encodeFighter(end,start+10000),start+11000).smokeBombCooldown,49000);
  cmd(room,'a','smokeBomb','right',3,start+59000);
  assert.equal(room.tick(p,start+59000).fighters.a.attack,null);
  cmd(room,'a','smokeBomb','right',4,start+60000);
  assert.equal(room.tick(p,start+60000).fighters.a.attack.name,'smokeBomb');
});

test('a blow before the bomb lands interrupts the throw without spending the cooldown', () => {
  const room = new RoomCombat(), p = positions();
  p.a.char = 'davis';
  const start = ATTACKS.smokeBomb.frames[0];
  room.tick(p,0);
  cmd(room,'a','smokeBomb','right',1,0);
  cmd(room,'b','punch','left',1,start-ATTACKS.punch.frames[0]-1);
  const { fighters: { a } } = room.tick(p,start+20);
  assert.equal(a.health,116);
  assert.equal(a.attack,null);
  assert.equal(a.smokeBomb,0);
  assert.equal(a.smokeBombCooldown,0);
});

test('the host applies Guzzle to player hits only and expires it through a door', () => {
  const room = new RoomCombat();
  const p = positions();
  p.a.char = 'ben';
  room.tick(p, 0);
  cmd(room, 'b', 'guzzle', 'left', 1, 0);
  cmd(room, 'a', 'guzzle', 'right', 1, 0);
  const starts = GUZZLE.windup;
  assert.equal(room.tick(p, starts - 1).fighters.a.guzzle, 0);
  const active = room.tick(p, starts);
  assert.equal(active.fighters.a.guzzle, 10000);
  assert.equal(active.fighters.b.attack, null);
  assert.deepEqual(active.hits, []);

  cmd(room, 'b', 'punch', 'left', 2, 1000);
  const hit = room.tick(p, 1070);
  assert.equal(hit.fighters.a.health, 183);
  assert.equal(hit.hits[0].damage, 2);
  assert.equal(hit.hits[0].stagger, ATTACKS.punch.stagger);
  cmd(room, 'a', 'hazard', 'right', 2, 1200);
  assert.equal(room.tick(p, 1200).fighters.a.health, 179);
  p.a.level = 'brock2';
  assert.equal(room.tick(p, 1300).fighters.a.guzzle, 9300);
  const expired = room.tick(p, starts + GUZZLE.duration).fighters.a;
  assert.equal(expired.guzzle, 0);
  assert.equal(expired.guzzleCooldown, 30000);
});

test('a player hit just before the sip interrupts Guzzle across a host tick', () => {
  const room = new RoomCombat();
  const p = positions();
  p.a.char = 'ben';
  const starts = GUZZLE.windup;
  room.tick(p, 0);
  cmd(room, 'a', 'guzzle', 'right', 1, 0);
  cmd(room, 'b', 'punch', 'left', 1, starts - ATTACKS.punch.frames[0] - 1);
  const state = room.tick(p, starts + 20);
  assert.equal(state.hits[0].damage, 4);
  assert.equal(state.fighters.a.attack, null);
  assert.equal(state.fighters.a.guzzle, 0);
  assert.equal(state.fighters.a.guzzleCooldown, 0);
});

test('Personal Conduct pulses once, interrupts nearby combat, and allows movement through its full lockout', () => {
  const p = {
    a: {x:100, y:100, level:'brock3', char:'tj'},
    edge: {x:132, y:100, level:'brock3', char:'mason'},
    diagonal: {x:80, y:80, level:'brock3', char:'james'},
    outside: {x:123, y:123, level:'brock3', char:'titus'},
    otherFloor: {x:100, y:101, level:'brock2', char:'clayton'},
  };
  const room = new RoomCombat({ cooldownsEnabled: () => false });
  room.tick(p, 0);
  cmd(room, 'a', 'personalConduct', 'right', 1, 0);
  cmd(room, 'edge', 'block', 'left', 1, 100);
  cmd(room, 'diagonal', 'bellow', 'down', 1, 180);
  assert.deepEqual(room.tick(p, 259).conductPulses, []);
  const impact = room.tick(p, 260);
  assert.deepEqual(impact.conductPulses, [{x:100, y:100, level:'brock3', elapsed:0}]);
  assert.deepEqual(impact.hits, []);
  assert.equal(impact.fighters.edge.attackLock, 30000);
  assert.equal(impact.fighters.edge.block, null);
  assert.equal(impact.fighters.edge.health, 105);
  assert.equal(impact.fighters.diagonal.attackLock, 30000);
  assert.equal(impact.fighters.diagonal.attack, null);
  assert.equal(impact.fighters.diagonal.stun, 0);
  assert.equal(impact.fighters.a.attackLock, 0);
  assert.equal(impact.fighters.a.personalConductCooldown, 44740);
  assert.equal(impact.fighters.outside.attackLock, 0);
  assert.equal(impact.fighters.otherFloor.attackLock, 0);

  p.edge.x = 180;
  p.outside.x = 104;
  p.outside.y = 104;
  const next = room.tick(p, 320);
  assert.deepEqual(next.conductPulses, []);
  assert.equal(next.fighters.outside.attackLock, 0);
  assert.equal(next.fighters.edge.attackLock, 29940);
  assert.equal(room.fighters.get('edge').position.x, 180);

  for (const [i, move] of ['punch', 'kick', 'headbutt', 'grapple', 'block'].entries()) {
    cmd(room, 'edge', move, 'left', i + 2, 400 + i);
  }
  p.edge.level = 'brock2';
  const remaining = room.tick(p, 30259).fighters.edge;
  assert.equal(remaining.attackLock, 1);
  assert.equal(remaining.attack, null);
  assert.equal(remaining.block, null);
  assert.equal(room.tick(p, 30260).fighters.edge.attackLock, 0);
  cmd(room, 'edge', 'kick', 'right', 7, 30261);
  assert.equal(room.tick(p, 30261).fighters.edge.attack?.name, 'kick');
});

test('Personal Conduct respects walls and fizzles when TJ is interrupted before the pulse', () => {
  const cells = new Uint8Array(16 * 16);
  cells[6 * 16 + 7] = 1;
  const wall = { width: 16, height: 16, tileWidth: 16, tileHeight: 16, cells };
  const p = positions();
  p.a.char = 'tj';
  p.b.x = 132;
  const blocked = new RoomCombat({ walls: () => wall });
  blocked.tick(p, 0);
  cmd(blocked, 'a', 'personalConduct', 'up', 1, 0);
  assert.equal(blocked.tick(p, 260).fighters.b.attackLock, 0);

  const interrupted = new RoomCombat({ walls: () => null });
  interrupted.tick(p, 0);
  cmd(interrupted, 'a', 'personalConduct', 'up', 1, 0);
  cmd(interrupted, 'b', 'punch', 'left', 1, 10);
  assert.equal(interrupted.tick(p, 80).fighters.a.attack, null);
  const missed = interrupted.tick(p, 260);
  assert.deepEqual(missed.conductPulses, []);
  assert.equal(missed.fighters.b.attackLock, 0);
});

test('Sprint Slam charges through a bounded lane, hits the first fighter once, and stuns for two seconds', () => {
  const p = positions(), room = new RoomCombat();
  p.a.char = 'bigred';
  p.b.x = 128;
  p.c = { ...p.b, x: 146 };
  p.behind = { ...p.b, x: 94 };
  room.tick(p, 0);
  cmd(room, 'b', 'sprintSlam', 'left', 1, 0);
  cmd(room, 'a', 'sprintSlam', 'right', 1, 0);
  assert.equal(room.tick(p, 99).hits.length, 0);
  p.a.x = 150;
  const impact = room.tick(p, 260);
  assert.deepEqual(impact.hits.map(({ target, move, damage, stun }) => ({ target, move, damage, stun })),
    [{ target: 'b', move: 'sprintSlam', damage: 15, stun: 2000 }]);
  assert.equal(impact.fighters.b.stunFacing, 'left');
  assert.equal(impact.fighters.b.attack, null);
  assert.equal(impact.fighters.a.sprintSlamCooldown, 19740);
  assert.equal(room.tick(p, 500).hits.length, 0);
  assert.equal(room.tick(p, 2259).fighters.b.stun, 1);
  assert.equal(room.tick(p, 2260).fighters.b.stun, 0);
  cmd(room, 'a', 'sprintSlam', 'right', 2, 19999);
  assert.equal(room.tick(p, 19999).fighters.a.attack, null);
  cmd(room, 'a', 'sprintSlam', 'right', 3, 20000);
  assert.equal(room.tick(p, 20000).fighters.a.attack?.name, 'sprintSlam');
});

test('Sprint Slam cannot land beyond its lane or through a wall', () => {
  const cells = new Uint8Array(16 * 16);
  cells[6 * 16 + 8] = 1;
  const wall = { width: 16, height: 16, tileWidth: 16, tileHeight: 16, cells };
  for (const [x, y, walls] of [[166, 100, null], [148, 114, null], [148, 100, wall]]) {
    const p = positions(), room = new RoomCombat({ walls: () => walls });
    p.a.char = 'bigred';
    Object.assign(p.b, { x, y });
    room.tick(p, 0);
    cmd(room, 'a', 'sprintSlam', 'right', 1, 0);
    p.a.x = 180;
    assert.equal(room.tick(p, 260).hits.length, 0);
  }
});

test('the host applies Enraged to Clayton only and starts cooldown after the buff', () => {
  const p = positions(), room = new RoomCombat();
  p.a.char = 'clayton';
  room.tick(p, 0);
  cmd(room, 'a', 'enraged', 'right', 1, 0);
  cmd(room, 'b', 'enraged', 'left', 1, 0);
  const started = room.tick(p, 220);
  assert.equal(started.fighters.a.enraged, 10000);
  assert.equal(started.fighters.a.enragedCooldown, 0);
  assert.equal(started.fighters.b.enraged, 0);
  assert.equal(started.hits.length, 0);
  room.tick(p, 510);
  cmd(room, 'a', 'punch', 'right', 2, 600);
  assert.equal(room.tick(p, 720).fighters.b.health, TITUS_HP - 5.75);
  cmd(room, 'b', 'punch', 'left', 2, 1000);
  const defense = room.tick(p, 1100);
  assert.ok(Math.abs(defense.fighters.a.health - 111.4) < 1e-9);
  const expired = room.tick(p, 10220).fighters.a;
  assert.equal(expired.enraged, 0);
  assert.equal(expired.enragedCooldown, 25000);
  cmd(room, 'a', 'enraged', 'right', 3, 35219);
  assert.equal(room.tick(p, 35219).fighters.a.attack, null);
  cmd(room, 'a', 'enraged', 'right', 4, 35220);
  assert.equal(room.tick(p, 35220).fighters.a.attack?.name, 'enraged');
});

test('host resolves a short active frame between ticks once; duplicate commands cannot double-hit',()=>{
  const {room,p}=setup();
  cmd(room,'a','punch','right',1,0);
  room.tick(p,60);
  const first=room.tick(p,180);
  assert.equal(first.fighters.b.health,TITUS_HP - 4); assert.equal(first.hits.length,1);
  cmd(room,'a','punch','right',1,170);
  assert.equal(room.tick(p,190).hits.length,0);
  assert.equal(room.tick(p,500).fighters.b.health,TITUS_HP - 4);
});

test('range, facing, and level isolate hits',()=>{
  // Zones credit the defender's body (BODY=9): punch covers forward -9..43, across 29.
  for(const [x,y,level] of [[144,100,'brock3'],[90,100,'brock3'],[120,131,'brock3'],[120,100,'elsewhere']]) {
    const {room,p}=setup(); Object.assign(p.b,{x,y,level}); room.tick(p,1);
    cmd(room,'a','punch','right',1,1);
    assert.equal(room.tick(p,120).fighters.b.health,TITUS_HP);
  }
});

test('host holds a buffered second punch until exactly 750 ms after the first', () => {
  const { room, p } = setup();
  cmd(room, 'a', 'punch', 'right', 1, 0);
  room.tick(p, 120);
  room.tick(p, 320);
  cmd(room, 'a', 'punch', 'right', 2, 500);
  assert.equal(room.tick(p, 500).fighters.a.attack, null);
  assert.equal(room.tick(p, 651).fighters.a.attack, null);
  cmd(room, 'a', 'punch', 'right', 3, 680);
  assert.equal(room.tick(p, 749).fighters.a.attack, null);
  assert.equal(room.tick(p, 750).fighters.a.attack.name, 'punch');
  assert.equal(room.tick(p, 830).fighters.b.health, TITUS_HP - 8);
});

test('directional block reduces damage and release restores full damage',()=>{
  const {room,p}=setup();
  cmd(room,'b','block','left',1,0);cmd(room,'a','punch','right',1,200);   // after the perfect-block window
  assert.equal(room.tick(p,320).fighters.b.health,TITUS_HP - 1);
  cmd(room,'b','release',undefined,2,951);cmd(room,'a','punch','right',2,951);
  assert.equal(room.tick(p,1070).fighters.b.health,TITUS_HP - 5);
});

test('host enforces cooldowns, block timeout, and stagger interruption',()=>{
  const {room,p}=setup();
  cmd(room,'a','headbutt','right',1,0);
  cmd(room,'b','headbutt','left',1,100);
  const s=room.tick(p,240);assert.equal(s.fighters.b.health,TITUS_HP - 10);assert.equal(s.fighters.b.attack,null);
  cmd(room,'b','punch','left',2,241);assert.equal(room.fighters.get('b').action,null);
  room.tick(p,701);cmd(room,'a','headbutt','right',2,701);assert.equal(room.fighters.get('a').action,null);
  cmd(room,'b','block','left',3,1600);assert.equal(room.tick(p,4601).fighters.b.block,null);
});

test('health regenerates on host and knockout respawns exactly once',()=>{
  const {room,p}=setup(),R=KO.respawn,S=R+KO.safe;
  room.damage('b','a',{damage:TITUS_HP,knockback:0,stagger:0},null,0);
  assert.equal(room.tick(p,R-1).fighters.b.health,0);
  const respawn=room.tick(p,R).fighters.b;
  assert.equal(respawn.life,1);assert.equal(respawn.health,TITUS_HP);
  assert.equal(room.tick(p,R+100).fighters.b.life,1);
  cmd(room,'a','punch','right',1,S+1);room.tick(p,S+120);
  assert.equal(room.tick(p,S+45120).fighters.b.health,TITUS_HP - 4);
  assert.equal(room.tick(p,S+46120).fighters.b.health,TITUS_HP - 2);
  delete p.b;assert.equal(room.tick(p,S+47000).fighters.b,undefined);
});

test('a connected player becoming temporarily quiet cannot reset their health',()=>{
  const {room,p}=setup();cmd(room,'a','punch','right',1,0);room.tick(p,120);
  const quiet={a:p.a};
  room.tick(quiet,5000,['a','b']);
  assert.equal(room.fighters.get('b').rules.health.value,TITUS_HP - 4);
  assert.equal(room.tick(p,5001,['a','b']).fighters.b.health,TITUS_HP - 4);
  room.tick(quiet,5002,['a']);assert.equal(room.fighters.has('b'),false);
});

test('Takedown has a 500ms wind-up, narrow reach, and hits only the nearest opponent once',()=>{
  const {room,p}=setup(); p.c={x:123,y:100,level:'brock3'};
  room.tick(p,0); cmd(room,'a','takedown','right',1,0);
  assert.equal(room.tick(p,499).fighters.b.health,TITUS_HP);
  const hit=room.tick(p,510);
  assert.equal(hit.fighters.b.health,TITUS_HP - 30); assert.equal(hit.fighters.b.knockdown,1500);
  assert.equal(hit.fighters.b.knockdownFacing,'left');
  assert.equal(hit.hits[0].knockdownFacing,'left');
  assert.equal(hit.fighters.c.health,TITUS_HP); assert.equal(hit.hits.length,1);
  p.b.x=200;
  assert.equal(room.tick(p,550).fighters.c.health,TITUS_HP);
  for(const [x,y] of [[134,100],[120,120],[90,100]]) {
    const {room:r,p:pos}=setup(); Object.assign(pos.b,{x,y});r.tick(pos,0);
    cmd(r,'a','takedown','right',1,0); assert.equal(r.tick(pos,520).fighters.b.health,TITUS_HP);
  }
});

test('host blocks Takedown, consumes its cooldown on misses, and rejects Mason using it',()=>{
  const {room,p}=setup(); cmd(room,'b','block','left',1,0);cmd(room,'a','takedown','right',1,0);
  const hit=room.tick(p,520); assert.equal(hit.fighters.b.health,TITUS_HP - 7.5); assert.equal(hit.fighters.b.knockdown,0);
  room.tick(p,1100);cmd(room,'a','takedown','right',2,1101);assert.equal(room.fighters.get('a').action,null);
  p.b.x=200;room.tick(p,20000);cmd(room,'a','takedown','right',3,20000);room.tick(p,21100);
  cmd(room,'a','takedown','right',4,22000);assert.equal(room.fighters.get('a').action,null);
  p.a.char='mason';room.tick(p,40000);cmd(room,'a','takedown','right',5,40000);
  assert.equal(room.fighters.get('a').action,null);
});

test('host uses attacker stats and defender health for each playable fighter',()=>{
  for (const [char,hp,punch,kick,headbutt] of [['mason',105,3,7,9],['titus',135,4,9,10],['james',190,5,8,15]]) {
    for (const [name,damage,active] of [['punch',punch,120],['kick',kick,200],['headbutt',headbutt,240]]) {
      const room=new RoomCombat(), p={a:{x:100,y:100,level:'brock3',char},b:{x:120,y:100,level:'brock3',char}};
      room.tick(p,0);cmd(room,'a',name,'right',1,0);
      const result=room.tick(p,active);
      assert.equal(result.fighters.a.health,hp);assert.equal(result.fighters.b.maxHealth,hp);
      assert.equal(result.fighters.b.health,hp-damage);
    }
  }
});

test('host switching characters and respawning retain the correct health ceiling',()=>{
  const room=new RoomCombat(),p={a:{x:100,y:100,level:'brock3',char:'james'}};
  room.tick(p,0);room.damage('a',null,{damage:95,knockback:0,stagger:0},null,0);
  p.a.char='mason';assert.equal(room.tick(p,1).fighters.a.health,52.5);
  room.damage('a',null,{damage:52.5,knockback:0,stagger:0},null,2);
  assert.equal(room.tick(p,KO.respawn+2).fighters.a.health,105);
  p.a.level='other';assert.equal(room.tick(p,KO.respawn+3).fighters.a.health,105);
});


function squisherSetup() {
  const room = new RoomCombat(), p = positions();
  p.a.char = 'mark';
  room.tick(p, 0);
  cmd(room, 'a', 'squisher', 'right', 1, 0);
  return {room, p};
}

test('Squisher holds one fighter for a full second, then amplifies all fighters for ten seconds', () => {
  const {room, p} = squisherSetup();
  p.c = {...p.b, x:144};
  assert.equal(room.tick(p, 319).fighters.b.held, null);
  const caught = room.tick(p, 320).fighters;
  assert.equal(caught.b.held.move, 'squisher');
  assert.equal(caught.a.grapple.target, 'b');
  assert.equal(caught.b.bruise, 0);
  for (let t=400; t<1200; t+=100) room.mash(room.fighters.get('b'), t);
  assert.equal(room.tick(p, 1319).fighters.b.health, TITUS_HP);
  const release = room.tick(p, 1320);
  assert.equal(release.fighters.b.held, null);
  assert.equal(release.fighters.b.health, TITUS_HP - 15);
  assert.equal(release.fighters.b.bruise, 10000);
  assert.equal(release.fighters.a.squisherCooldown, 25000-1320);
  assert.equal(release.hits.length, 1);
  cmd(room,'c','punch','left',1,1500);
  assert.equal(room.tick(p,1570).hits[0].damage, 5);
  cmd(room,'a','punch','right',2,1800);
  assert.equal(room.tick(p,1870).hits[0].damage, 5);
  cmd(room,'b','hazard','left',1,2000);
  assert.equal(room.tick(p,2000).hits[0].damage, 4);
  assert.equal(room.tick(p,11319).fighters.b.bruise, 1);
  assert.equal(room.tick(p,11320).fighters.b.bruise, 0);
  cmd(room,'a','punch','right',3,11400);
  assert.equal(room.tick(p,11470).hits[0].damage, 4);
});

test('normal and perfect blocks stop Squisher without chip damage, a hold or a bruise', () => {
  for (const start of [1,300]) {
    const {room,p} = squisherSetup();
    cmd(room,'b','block','left',1,start);
    const contact = room.tick(p,320);
    assert.ok(contact.hits[0].blocked);
    assert.equal(!!contact.hits[0].perfect, start === 300);
    assert.equal(contact.fighters.b.held, null);
    const b = room.tick(p,1500).fighters.b;
    assert.equal(b.bruise, 0);
    assert.equal(b.health, TITUS_HP);
  }
});

test('a block at the rewound point of contact stops Squisher even if the target has crossed behind Mark', () => {
  const room = new RoomCombat(), p = positions();
  p.a.char = 'mark';
  room.tick(p, 0);
  cmd(room,'b','block','left',1,0);
  room.command('a',{action:'squisher',facing:'right',n:1,seen:100},400);
  room.tick(p,450);
  p.b.x = 90;
  const contact = room.tick(p,720);
  assert.equal(contact.hits[0].blocked, true);
  assert.equal(contact.fighters.b.held, null);
  assert.equal(contact.fighters.b.bruise, 0);
  assert.equal(contact.fighters.b.health, TITUS_HP);
});

test('a missed or interrupted Squisher spends its cooldown without applying a bruise', () => {
  for (const miss of [true,false]) {
    const {room,p} = squisherSetup();
    if (miss) p.b.x = 200;
    const contact = room.tick(p,320).fighters;
    assert.equal(!!contact.b.held, !miss);
    if (!miss) room.damage('a', 'c', ATTACKS.punch, {x:80,y:100}, 650, 'punch');
    const result = room.tick(p,1500).fighters;
    assert.equal(result.b.held, null);
    assert.equal(result.b.bruise, 0);
    assert.equal(result.b.health, TITUS_HP);
    assert.equal(result.a.squisherCooldown, 23500);
    assert.equal(room.tick(p,25000).fighters.a.squisherCooldown, 0);
  }
});

function grappleSetup(facing='right') {
  const room=new RoomCombat(),d={right:[20,0],left:[-20,0],up:[0,-20],down:[0,20]}[facing];
  const p={a:{x:100,y:100,char:'mason',level:'brock3'},b:{x:100+d[0],y:100+d[1],char:'titus',level:'brock3'}};
  room.tick(p,0);cmd(room,'a','grapple',facing,1,0);return {room,p};
}

test('host Grapple holds one opponent in all directions, rejects captive inputs/movement, and deals 25 damage once at release',()=>{
  for(const facing of ['right','left','up','down']) {
    const {room,p}=grappleSetup(facing);p.c={...p.b,x:100+(p.b.x-100)*1.2,y:100+(p.b.y-100)*1.2};
    assert.equal(room.tick(p,449).fighters.b.held,null);
    const grab=room.tick(p,460);assert.equal(grab.fighters.b.health,TITUS_HP);assert.equal(grab.fighters.b.held.source,'a');
    assert.equal(grab.fighters.c.held,null);assert.equal(grab.hits.length,0);
    p.a.x=600;p.b.x=800;room.tick(p,1000);cmd(room,'b','punch','left',1,1001);
    const captive=room.tick(p,2000);assert.equal(captive.fighters.b.attack,null);
    assert.equal(captive.fighters.a.grapple.x,100);assert.ok(captive.fighters.b.held.x<120);
    assert.equal(captive.fighters.b.health,TITUS_HP);
    const done=room.tick(p,2571);assert.equal(done.fighters.b.held,null);assert.equal(done.fighters.b.health,TITUS_HP - 25);
    assert.equal(done.hits.length,1);assert.equal(done.fighters.c.health,TITUS_HP);
    assert.equal(room.tick(p,3000).hits.length,0);
    cmd(room,'a','grapple',facing,2,3001);assert.equal(room.fighters.get('a').action,null);
  }
});

test('host: front block prevents a headlock and reduces Grapple to 6.25 damage; misses still cost 20s',()=>{
  const {room,p}=grappleSetup();cmd(room,'b','block','left',1,1);
  const s=room.tick(p,460);assert.equal(s.fighters.b.health,TITUS_HP - 6.25);assert.equal(s.fighters.b.held,null);
  const miss=grappleSetup();miss.p.b.x=200;assert.equal(miss.room.tick(miss.p,460).fighters.b.health,TITUS_HP);
  assert.equal(miss.room.tick(miss.p,3000).fighters.a.grappleCooldown,17000);
});

test('host: interruption, knockout, doors, character changes, and disconnects release Grapple without choke damage',()=>{
  for(const change of ['interrupt','victim-interrupt','death','door','victim-door','switch','victim-switch','disconnect','victim-disconnect','quiet']) {
    const {room,p}=grappleSetup();room.tick(p,460);
    if(change==='interrupt')room.damage('a',null,{damage:1,stagger:350,knockback:0},null,500);
    if(change==='victim-interrupt')room.damage('b',null,{damage:1,stagger:350,knockback:0},null,500);
    if(change==='death')room.damage('a',null,{damage:105,stagger:350,knockback:0},null,500);
    if(change==='door')p.a.level='other';if(change==='victim-door')p.b.level='other';
    if(change==='switch')p.a.char='james';if(change==='victim-switch')p.b.char='james';
    if(change==='disconnect'||change==='quiet')delete p.a;
    if(change==='victim-disconnect')delete p.b;
    const s=room.tick(p,600,change==='quiet'?['a','b']:undefined);
    if(s.fighters.b)assert.equal(s.fighters.b.held,null,change);
    assert.equal(room.fighters.get('a')?.hold??null,null,change);
    room.tick(p,3000,change==='quiet'?['a','b']:undefined);
    if(p.b)assert.ok(room.fighters.get('b').rules.health.value>=TITUS_HP - 1,change);
  }
});
