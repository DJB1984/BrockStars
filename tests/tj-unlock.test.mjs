import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { levelShowers, registerLevelShowers } from '../src/showers.js';
import { TjUnlock } from '../src/tjUnlock.js';

registerLevelShowers('brock3', JSON.parse(readFileSync(new URL('../export/levels/brock3.json', import.meta.url))));
const { showers } = levelShowers('brock3');
const bathroom = number => showers.filter(shower => shower.room === number);

test('TJ requires four different floors, 50 actual damage, and one personally completed bathroom before the meeting', () => {
  const player = new TjUnlock();
  const otherPlayer = new TjUnlock();
  for (const level of ['practice', 'brock1', 'brock1', 'brock2', 'brock3']) player.visitFloor(level);
  assert.equal(player.checklist()[0].value, '3/4');

  player.recordDamage(30);
  player.recordDamage(19.5);
  player.recordDamage(0);
  player.recordDamage(-100);
  assert.equal(player.checklist()[1].value, '49/50');
  player.recordDamage(0.5);

  for (const shower of [...bathroom(0).slice(1), ...bathroom(1).slice(1)]) player.recordShower('brock3', shower.id);
  player.recordShower('brock3', -1);
  assert.equal(player.checklist()[2].done, false, 'partial progress from different bathrooms cannot be combined');
  player.recordShower('brock3', bathroom(0)[0].id);
  assert.equal(player.checklist()[2].done, true);
  assert.equal(player.canEnter, false);
  assert.equal(player.takeInvitation(), false);
  assert.equal(player.finishMeeting(), false);

  player.visitFloor('brock_basement');
  assert.equal(player.canEnter, true);
  assert.equal(player.unlocked, false);
  assert.equal(player.takeInvitation(), true);
  assert.equal(player.takeInvitation(), false);
  assert.equal(player.finishMeeting(), true);
  assert.equal(player.unlocked, true);
  assert.equal(player.finishMeeting(), false);
  assert.equal(otherPlayer.canEnter, false);
  assert.equal(otherPlayer.unlocked, false);
  assert.deepEqual(new TjUnlock().checklist().map(task => task.done), [false, false, false]);
});
