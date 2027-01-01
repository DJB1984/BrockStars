import test from 'node:test';
import assert from 'node:assert/strict';
import { CombatRules, HealthPool, ATTACKS, ENRAGED, GUZZLE, directionTo } from '../src/combat/rules.js';

test('Smoke Bomb cannot stack with cooldowns off or carry over to another fighter or round', () => {
  const health = new HealthPool();
  const davis = new CombatRules(health, 'davis', () => false);
  davis.update(0, { smokeBomb: true }, 'down');
  davis.advanceSelfCast(400);
  davis.finishAttack();
  davis.update(800, {}, 'down');
  davis.update(1000, { smokeBomb: true }, 'down');
  assert.equal(davis.attack, null);
  assert.ok(davis.smokeRemaining(1000) > 0);
  davis.setCharacter('titus');
  davis.setCharacter('davis');
  assert.equal(davis.smokeRemaining(1000), 0);
  davis.update(2000, {}, 'down');
  davis.update(2100, { smokeBomb: true }, 'down');
  davis.advanceSelfCast(2500);
  assert.ok(davis.smokeRemaining(2500) > 0);
  health.reset();
  assert.equal(davis.smokeRemaining(2500), 0);
  assert.equal(davis.cooldownDeadline('smokeBomb'), 0);
});

test('a second Squisher refreshes the bruise without stacking, and a reset clears it', () => {
  const health = new HealthPool();
  const target = new CombatRules(health, 'titus');
  assert.equal(target.receive(ATTACKS.squisher, 'left', 1000, 1000, true).damage, 15);
  assert.equal(target.receive(ATTACKS.squisher, 'left', 5000, 5000, true).damage, 18.75);
  const afterDoor = new CombatRules(health, 'titus');
  assert.equal(afterDoor.bruiseRemaining(11000), 4000);
  assert.equal(afterDoor.receive(ATTACKS.punch, 'left', 11000, 11000, true).damage, 5);
  health.reset();
  assert.equal(afterDoor.bruiseRemaining(11001), 0);
});

test('Enraged starts at the tap, lasts ten seconds through a scene change, then cools for 25 seconds', () => {
  const health = new HealthPool();
  const clayton = new CombatRules(health, 'clayton');
  const tap = ENRAGED.windup, ends = tap + 10000, ready = ends + 25000;
  clayton.update(0, { enraged: true }, 'down');
  clayton.advanceEnraged(tap - 1);
  assert.equal(clayton.enragedRemaining(tap - 1), 0);
  clayton.advanceEnraged(tap);
  clayton.advanceEnraged(tap + 30);
  assert.equal(clayton.enragedRemaining(tap), 10000);
  assert.equal(clayton.cooldownRemaining('enraged', tap), 0);

  const afterDoor = new CombatRules(health, 'clayton');
  assert.equal(afterDoor.attackSpec('punch', ends - 1).damage, 5.75);
  assert.equal(afterDoor.receive({ damage: 10 }, null, ends - 1).damage, 9);
  assert.equal(afterDoor.attackSpec('punch', ends).damage, 5);
  assert.equal(afterDoor.receive({ damage: 10 }, null, ends).damage, 10);
  assert.equal(afterDoor.cooldownRemaining('enraged', ends), 25000);
  afterDoor.update(ends, { enraged: true }, 'down');
  assert.equal(afterDoor.attack, null);
  afterDoor.update(ready - 1, {}, 'down');
  afterDoor.update(ready, { enraged: true }, 'down');
  assert.equal(afterDoor.attack?.name, 'enraged');
});

test('an interrupted headphone tap stops before the buff or its cooldown starts', () => {
  const clayton = new CombatRules(undefined, 'clayton');
  clayton.update(0, { enraged: true }, 'down');
  clayton.receive(ATTACKS.punch, 'up', 100);
  clayton.advanceEnraged(ENRAGED.windup);
  assert.equal(clayton.enragedRemaining(ENRAGED.windup), 0);
  assert.equal(clayton.cooldownRemaining('enraged', ENRAGED.windup), 0);
});

test('Guzzle mitigates player damage from the sip through ten seconds, without stacking with block', () => {
  const health = new HealthPool();
  const ben = new CombatRules(health, 'ben');
  const hit = { damage: 20 };
  const starts = GUZZLE.windup;
  const ends = starts + GUZZLE.duration;
  ben.update(0, { guzzle: true }, 'right');
  assert.equal(ben.receive(hit, 'left', starts - 1, starts - 1, true).damage, 20);
  assert.equal(ben.receive(hit, 'left', starts, starts, true).damage, 10);
  assert.equal(ben.guzzleRemaining(starts), 10000);

  const throughDoor = new CombatRules(health, 'ben');
  const guard = starts + 1000;
  throughDoor.update(guard, { block: true }, 'right');
  assert.equal(throughDoor.receive(hit, 'right', guard + 100, guard + 100, true).perfect, true);
  assert.equal(throughDoor.receive(hit, 'right', guard + 200, guard + 200, true).damage, 5);
  assert.equal(throughDoor.receive(hit, 'left', guard + 220, guard + 220, true).damage, 10);
  assert.equal(throughDoor.receive(hit, null, guard + 240).damage, 20);
  assert.equal(throughDoor.receive(hit, 'up', ends, ends, true).damage, 20);
  assert.equal(throughDoor.cooldownRemaining('guzzle', ends), 30000);
  assert.equal(throughDoor.cooldownRemaining('guzzle', ends + GUZZLE.cooldown), 0);
  health.reset();
  assert.equal(throughDoor.guzzleRemaining(starts), 0);
  assert.equal(throughDoor.cooldownRemaining('guzzle', ends), 0);
});

test('Guzzle cannot refresh during its active window, even with cooldowns disabled', () => {
  const ben = new CombatRules(undefined, 'ben', () => false);
  ben.update(0, { guzzle: true }, 'right');
  ben.advanceGuzzle(GUZZLE.windup);
  ben.finishAttack();
  ben.update(1000, {}, 'right');
  ben.update(1100, { guzzle: true }, 'right');
  assert.equal(ben.attack, null);
  assert.equal(ben.guzzleRemaining(1100), 9500);
});

test('Personal Conduct drops queued combat inputs and requires a fresh press when it expires', () => {
  const health = new HealthPool();
  const fighter = new CombatRules(health, 'mason', () => false);
  fighter.update(0, { punch: true }, 'right');
  fighter.update(1, { kick: true }, 'right');
  assert.equal(fighter.buffered.name, 'kick');
  fighter.lockAttacks(2, 30002);
  assert.equal(fighter.attack, null);
  assert.equal(fighter.buffered, null);

  const afterDoor = new CombatRules(health, 'mason', () => false);
  const held = { left: true, headbutt: true, block: true, grapple: true };
  afterDoor.update(30001, held, 'left');
  assert.equal(afterDoor.attackLockRemaining(30001), 1);
  assert.equal(afterDoor.block, null);
  assert.equal(afterDoor.attack, null);
  assert.equal(afterDoor.buffered, null);
  afterDoor.update(30002, held, 'left');
  assert.equal(afterDoor.attackLockRemaining(30002), 0);
  assert.equal(afterDoor.attack, null);
  assert.equal(afterDoor.block, null);
  afterDoor.update(30003, {}, 'left');
  afterDoor.update(30004, { grapple: true }, 'left');
  assert.equal(afterDoor.attack.name, 'grapple');
  afterDoor.lockAttacks(30005, 60005);
  health.reset();
  assert.equal(afterDoor.attackLockRemaining(30006), 0);
});

test('attacks require a fresh press after the animation ends and respect their own cooldown', () => {
  const c=new CombatRules();
  c.update(0,{punch:true},'right');
  c.update(100,{kick:true,headbutt:true},'left');
  assert.equal(c.attack.name,'punch');
  assert.equal(c.attack.facing,'right');
  c.finishAttack();
  c.update(400,{kick:true},'right');
  assert.equal(c.attack,null); // a held/queued key cannot trigger
  c.update(401,{},'right'); c.update(402,{kick:true},'right');
  assert.equal(c.attack.name,'kick');
  c.finishAttack(); c.update(900,{},'right'); c.update(901,{kick:true},'right');
  assert.equal(c.attack,null);
  c.update(5402,{},'right'); c.update(5403,{kick:true},'right');
  assert.equal(c.attack.name,'kick');
});
test('block direction stays fixed, expires at 3s and needs release plus cooldown', () => {
  const c=new CombatRules(); c.update(0,{block:true},'up');
  c.update(2000,{block:true},'left'); assert.equal(c.block.facing,'up');
  c.update(3000,{block:true},'right'); assert.equal(c.block,null);
  c.update(5000,{block:true},'right'); assert.equal(c.block,null);
  c.update(5001,{},'right'); c.update(5002,{block:true},'right'); assert.equal(c.block.facing,'right');
  c.update(5100,{},'right'); c.update(5101,{block:true},'right'); assert.equal(c.block,null);
});
test('a block guards the front and both sides, not behind; headbutt staggers from behind', () => {
  const behind={up:'down',down:'up',left:'right',right:'left'};
  for (const facing of ['up','down','left','right']) for (const incoming of ['up','down','left','right']) {
    const c=new CombatRules(); c.update(0,{block:true},facing);
    const r=c.receive(ATTACKS.headbutt,incoming,200);
    assert.equal(r.damage,incoming===behind[facing]?10:2.5);
    assert.equal(r.stagger,incoming===behind[facing]?350:0);
  }
  assert.equal(directionTo(-2,10),'down');
  assert.equal(directionTo(10,-2),'right');
});
test('regen waits 45 seconds, heals 2 HP/s, restarts after damage and caps at 100', () => {
  const h=new HealthPool(); h.take(20); h.update(44999); assert.equal(h.value,80);
  h.update(1); assert.equal(h.value,80); h.update(5000); assert.equal(h.value,90);
  h.take(1); h.update(45000); assert.equal(h.value,89); h.update(6000); assert.equal(h.value,100);
  h.take(100); h.update(60000); assert.equal(h.value,0);
});

test('Takedown is Titus-only, requires a fresh press, and consumes 20s cooldown on a miss across scene changes', () => {
  const health=new HealthPool(), c=new CombatRules(health);
  c.update(100,{takedown:true},'left');
  assert.deepEqual(c.attack,{name:'takedown',facing:'left',start:100});
  c.finishAttack();
  const next=new CombatRules(health);
  next.update(1200,{takedown:true},'right'); assert.equal(next.attack,null);
  next.update(20100,{takedown:true},'right'); assert.equal(next.attack,null);
  next.update(20101,{},'right'); next.update(20102,{takedown:true},'right');
  assert.equal(next.attack.name,'takedown');
  const mason=new CombatRules(new HealthPool(),'mason');
  mason.update(0,{takedown:true},'down'); assert.equal(mason.attack,null);
});

test('Takedown knocks down for 1.5s and interrupts attacks; a front block prevents the knockdown', () => {
  const c=new CombatRules(); c.update(0,{kick:true},'right');
  const hit=c.receive(ATTACKS.takedown,'left',500);
  assert.equal(hit.damage,30); assert.equal(hit.knockdown,1500); assert.equal(c.attack,null);
  c.update(1999,{punch:true},'right'); assert.equal(c.attack,null);
  c.update(2000,{},'right'); c.update(2001,{punch:true},'right'); assert.equal(c.attack.name,'punch');
  for(const facing of ['left','right','up','down']) {
    const defender=new CombatRules(); defender.update(0,{block:true},facing);
    const blocked=defender.receive(ATTACKS.takedown,facing,500);
    assert.equal(blocked.damage,7.5); assert.equal(blocked.knockdown,0); assert.equal(blocked.stagger,0);
    assert.ok(defender.block);
  }
});

test('every balance profile supplies health, damage, speed, and basic cooldowns', async () => {
  const { CHARACTER_STATS, CHARACTERS } = await import('../src/characters.js');
  const expected = {
    mason: [105,3,7,9,1.15], titus: [135,4,9,10,1], james: [190,5,8,15,115/140],
    mark: [125,4,7,10,145/140], davis: [120,3,7,10,1],
    ben: [185,6,7,12,0.7], clayton: [115,5,7,9,1.1], anand: [130,3,6,9,1],
    tj: [100,2,4,7,1.15], bigred: [150,5,8,14,0.95],
  };
  for (const [id, [hp,p,k,h,speed]] of Object.entries(expected)) {
    const r = new CombatRules(undefined,id), stats=CHARACTER_STATS[id];
    assert.equal(r.health.value,hp);assert.equal(r.health.max,hp);
    assert.equal(stats.speed,Math.round(140*speed));
    for (const [name,damage,cooldown] of [['punch',p,750],['kick',k,5000],['headbutt',h,10000]]) {
      assert.equal(r.attackSpec(name).damage,damage);
      r.update(0,{[name]:true},'right');r.finishAttack();r.update(1,{},'right');
      r.update(cooldown-1,{[name]:true},'right');assert.equal(r.attack,null);
      r.update(cooldown,{},'right');r.update(cooldown+1,{[name]:true},'right');
      assert.equal(r.attack.name,name);r.finishAttack();r.previous={};
    }
    r.update(20000,{block:true},'right');assert.equal(r.block.until,23000);
  }
  assert.deepEqual(Object.keys(CHARACTERS),['titus','mason','james','clayton','bigred','anand','tj','ben','mark','davis']);
});

test('character switches preserve health percentage, knockout, regen delay, and cooldowns',()=>{
  const health=new HealthPool(), r=new CombatRules(health,'mason');
  health.take(health.max / 2);r.update(0,{kick:true},'right');
  r.setCharacter('james');assert.equal(health.value,95);assert.equal(health.max,190);
  assert.equal(r.readyAt.kick,5000);assert.equal(health.quiet,0);
  const next=new CombatRules(health,'james');assert.equal(next.health.value,95);
  health.update(45000);health.update(100000);assert.equal(health.value,190);
  health.take(health.max);r.setCharacter('titus');assert.equal(health.value,0);
  health.reset();assert.equal(health.value,135);
});


test('Grapple is Mason-only, consumes a 20s cooldown on misses, and survives scene/fighter changes', () => {
  for (const character of ['titus','james']) {
    const r=new CombatRules(undefined,character);r.update(0,{grapple:true},'right');assert.equal(r.attack,null);
  }
  const health=new HealthPool(),r=new CombatRules(health,'mason');
  r.update(100,{grapple:true},'right');assert.equal(r.attack.name,'grapple');r.finishAttack();
  const next=new CombatRules(health,'titus');next.setCharacter('mason');
  next.update(19900,{grapple:true},'right');assert.equal(next.attack,null); // 200 ms early: past the buffer
  next.update(20100,{grapple:true},'right');assert.equal(next.attack,null,'held input never repeats');
  next.update(20101,{},'right');next.update(20102,{grapple:true},'right');assert.equal(next.attack.name,'grapple');
});
