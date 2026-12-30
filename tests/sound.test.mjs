import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { CUES, HEAR, PITCH, SOUND_FILES, audibility, soundKey, uiSound, music, SONGS, songLoop, cryOut, landThrow, showerWater, hearing, hitSound, whoosh, clank, koSting, setSound, soundSettings, onSound, followSoundSettings } from '../src/sound.js';
import { ATTACKS } from '../src/combat/rules.js';
import { HitFeel } from '../src/combat/hitFeel.js';
import { Footsteps, surfaceAt } from '../src/footsteps.js';

// A Web Audio context that only records what was asked of it: every oscillator (type, first frequency), every
// noise burst, every gain's peak, and every recording (its file, speed, loudness and where in it playback starts).
const LEAD = 0.02;   // s of silence at the start of each fake recording
function fakeAudio() {
  const made = { tones: [], noises: [], peaks: [], samples: [] };
  const param = (log) => ({ value: 0, setValueAtTime(v) { log?.(v); }, exponentialRampToValueAtTime(v) { log?.(v, true); } });
  const node = (extra = {}) => ({ connect(n) { return n; }, start() {}, stop() {}, ...extra });
  const ctx = {
    state: 'running', currentTime: 0, sampleRate: 8000, destination: node(),
    createOscillator() { const o = node({ type: 'sine' }); o.frequency = param((v) => { if (!o.logged) { o.logged = true; made.tones.push([o.type, v]); } }); return o; },
    createGain() { let peak = 0; const g = node({ isGain: true }); g.gain = param((v, ramp) => { if (ramp && v > peak) { peak = v; made.peaks.push(v); } }); return g; },
    createBiquadFilter() { return node({ type: '', Q: { value: 0 }, frequency: param() }); },
    createBufferSource() {
      const src = node({ playbackRate: { value: 1 } });
      let volume = null;
      src.connect = (n) => { if (n.isGain) volume = n.gain; return n; };
      src.start = (at, offset) => {
        if (src.buffer.file) made.samples.push({ file: src.buffer.file, rate: src.playbackRate.value, gain: volume.value, at, offset });
        else made.noises.push(1);
      };
      return src;
    },
    createBuffer(_, n) { const data = new Float32Array(n); return { getChannelData: () => data }; },
  };
  const recordings = new Map(SOUND_FILES.map((file) => {
    const data = new Float32Array(800).fill(0.9, LEAD * 8000);
    return [soundKey(file), { file, sampleRate: 8000, getChannelData: () => data }];
  }));
  return { ctx, made, sound: { context: ctx, destination: node(), mute: false, volume: 1, game: { cache: { audio: recordings } } } };
}

test('a fight you are in is always at full volume; others fade with distance and stop at walls', () => {
  assert.equal(audibility({ mine: true, distance: 9999, seen: false }), 1, 'your own hit, wherever it is');
  assert.equal(audibility({ distance: HEAR.near }), 1, 'close by: full');
  assert.equal(audibility({ distance: HEAR.far }), 0, 'far away: silent');
  const mid = audibility({ distance: (HEAR.near + HEAR.far) / 2 });
  assert.ok(mid > 0.15 && mid < 0.5, `halfway is quieter than half (${mid})`);
  assert.ok(audibility({ distance: 150 }) > audibility({ distance: 250 }), 'fades steadily');
  assert.equal(audibility({ distance: 10, seen: false }), 0, 'in a room you can\'t see into: muted');
});

test('hearing() measures from this player and asks the rooms', () => {
  const scene = { level: { player: { active: true, x: 0, y: 0 } }, rooms: { canSee: (x) => x < 500 } };
  assert.equal(hearing(scene, { x: 40, y: 0 }), 1);
  assert.equal(hearing(scene, { x: HEAR.far + 10, y: 0 }), 0);
  assert.equal(hearing(scene, { x: 600, y: 0 }, true), 1);
  assert.equal(hearing({ ...scene, rooms: { canSee: () => false } }, { x: 10, y: 0 }), 0, 'a dark room');
});

const cueOf = (file) => Object.keys(CUES).find((name) => CUES[name].files.includes(file));

test('every cue has its recordings in src/sounds, for every browser, and nothing unused ships', () => {
  const files = readdirSync(new URL('../src/sounds/', import.meta.url)).sort();
  assert.deepEqual(files, SOUND_FILES.flatMap((f) => (files.includes(`${f}.mp3`) ? [`${f}.mp3`] : [`${f}.ogg`, `${f}.wav`])).sort());
});

test('each move has its own hit sound, never the same take twice running, with the pitch varied', () => {
  const sigs = ['punch', 'kick', 'headbutt', 'takedown'].map((move) => {
    const a = fakeAudio(); hitSound(a, move, 1);
    assert.ok(a.made.samples.length > 0, `${move} makes a sound`);
    return a.made.samples.map((s) => `${cueOf(s.file)}@${CUES[cueOf(s.file)].rate ?? 1}`).join('+');
  });
  assert.equal(new Set(sigs).size, 4, sigs.join(', '));
  const a = fakeAudio();
  for (let i = 0; i < 30; i++) hitSound(a, 'punch', 1);
  const { samples } = a.made;
  assert.ok(samples.every((s, i) => s.file !== samples[i - 1]?.file), 'a different take each time');
  assert.ok(samples.every((s) => Math.abs(s.rate - 1) <= PITCH + 1e-9), 'within ±8%');
  assert.ok(new Set(samples.map((s) => s.rate)).size > 20, '30 punches don\'t sound like one on a loop');
});

test('a hit lands on time: the silence a recording starts with is skipped', () => {
  const a = fakeAudio(); hitSound(a, 'punch', 1);
  assert.equal(a.made.samples[0].at, 0);
  assert.ok(Math.abs(a.made.samples[0].offset - LEAD) <= 0.0011);
});

test('quiet sounds are quieter, silent ones are skipped, and a locked or muted context, or a recording that didn\'t load, plays nothing', () => {
  const loud = fakeAudio(), soft = fakeAudio(), none = fakeAudio(), muted = fakeAudio(), locked = fakeAudio(), empty = fakeAudio();
  hitSound(loud, 'kick', 1); hitSound(soft, 'kick', 0.25); hitSound(none, 'kick', 0);
  assert.ok(Math.abs(soft.made.samples[0].gain / loud.made.samples[0].gain - 0.25) < 1e-9);
  setSound({ muted: true }); hitSound(muted, 'punch'); clank(muted); koSting(muted); whoosh(muted, 'punch'); setSound({ muted: false });
  locked.ctx.state = 'suspended'; hitSound(locked, 'punch');
  empty.sound.game.cache.audio.clear(); hitSound(empty, 'punch');
  for (const a of [none, muted, locked, empty]) assert.equal(a.made.samples.length + a.made.noises.length, 0);
});

test('feet land on every other walk frame, as the floor under them, and not while standing', () => {
  const a = fakeAudio(), me = { ...sprite(0), anims: { isPlaying: true, currentAnim: { key: 'titus_walk_down' }, currentFrame: { index: 1 } } };
  const tile = (name) => ({ getTileAtWorldXY: () => name && { properties: { name } } });
  const scene = { sound: a.sound, time: { now: 0 }, level: { player: me, layers: { ground: tile('rug'), decor: tile(null) } } };
  const steps = new Footsteps(scene);
  for (let i = 0; i < 48; i++) {   // three walk cycles at 8 fps, seen at 32 fps
    scene.time.now = i * 31.25; me.anims.currentFrame.index = 1 + Math.floor(i / 4) % 4;
    steps.track(me, true);
  }
  assert.equal(a.made.samples.length, 6);
  assert.ok(a.made.samples.every((s) => cueOf(s.file) === 'carpet'));
  me.anims.currentAnim.key = 'titus_idle_down';
  for (let i = 0; i < 8; i++) { scene.time.now += 200; me.anims.currentFrame.index = 1 + i % 2; steps.track(me, true); }
  assert.equal(a.made.samples.length, 6, 'standing still is silent');
  assert.equal(surfaceAt({ ground: tile('rug'), decor: tile('wood') }, 0, 0), 'wood', 'the top floor counts');
  assert.equal(surfaceAt({ ground: tile('stairs') }, 0, 0), 'concrete');
});

test('the menus play through Phaser\'s manager, and the press that unlocks the audio is heard once it has', async () => {
  const a = fakeAudio(), stop = followSoundSettings(a.sound);
  uiSound('click'); uiSound('click');
  assert.deepEqual(a.made.samples.map((s) => cueOf(s.file)), ['click'], 'the same press twice is heard once');
  a.ctx.state = 'suspended';
  a.ctx.resume = async () => { a.ctx.state = 'running'; };
  uiSound('back');
  await null; await null;
  assert.equal(a.made.samples.length, 2);
  stop();
});

test('a swish peaks as the strike starts, also for a late swing, and is skipped once the strike is over', () => {
  const heard = (move, elapsed) => { const a = fakeAudio(); whoosh(a, move, 1, elapsed); return a.made.samples.map((s) => [cueOf(s.file), Math.round(s.at * 1000)]); };
  const [windup] = ATTACKS.kick.frames;
  assert.deepEqual(heard('kick'), [['swish', windup - 30]]);
  assert.deepEqual(heard('kick', 50), [['swish', windup - 80]], 'an online swing, 50 ms late');
  assert.deepEqual(heard('kick', 10000), []);
  assert.deepEqual(heard('guzzle').map(([cue]) => cue), ['can', 'gulp', 'gulp']);
  assert.deepEqual(heard('guzzle', 300).map(([cue]) => cue), ['gulp', 'gulp'], 'the can is already open');
  for (const move of Object.keys(ATTACKS)) assert.ok(heard(move).length, `${move} is heard`);
});

test('voices: only Supers and throws get a cry, each fighter in their own pitch', () => {
  const a = fakeAudio(), rates = (who) => { a.made.samples.length = 0; for (let i = 0; i < 60; i++) cryOut(a, who, 'takedown'); return a.made.samples.reduce((n, s) => n + s.rate, 0) / 60; };
  assert.ok(Math.abs(rates('titus') - rates('mason')) > 0.02);
  a.made.samples.length = 0;
  for (const move of ['punch', 'kick', 'headbutt']) { cryOut(a, 'titus', move); cryOut(a, 'titus', move, 1, true); }
  assert.equal(a.made.samples.length, 0);
  cryOut(a, 'titus', 'takedown', 1, true);
  assert.equal(cueOf(a.made.samples[0].file), 'koCry');
});

test('a throw is heard as it lands, and booms if it explodes', () => {
  const heard = (impact) => { const a = fakeAudio(); landThrow(a, impact); return a.made.samples.map((s) => cueOf(s.file)); };
  assert.deepEqual(heard({ kind: 'soda' }), ['splash']);
  assert.deepEqual(heard({ kind: 'pizza' }), ['splat']);
  assert.deepEqual(heard({ kind: 'macbook', explosion: true }), ['crash', 'boom']);
});

test('the showers run while one is in earshot, once, and stop', () => {
  const a = fakeAudio(), made = [];
  a.ctx.createGain = () => ({ gain: { value: 0, setTargetAtTime(v) { this.target = v; } }, connect: (n) => n });
  a.ctx.createBufferSource = () => { const s = { connect: (n) => n, start() {}, stop() { this.stopped = true; } }; made.push(s); return s; };
  a.sound.game.cache.audio.set(soundKey('shower'), { sampleRate: 8000, numberOfChannels: 0 });
  showerWater(a, 0); assert.equal(made.length, 0);
  showerWater(a, 1); showerWater(a, 0.5);
  assert.equal(made.length, 1); assert.ok(made[0].loop && !made[0].stopped);
  showerWater(a, 0); assert.ok(made[0].stopped);
});

test('HitFeel: a hit is heard as the freeze starts, a block clanks, a KO rings the bell, a far fight is quiet', () => {
  const a = fakeAudio(), me = sprite(0), them = sprite(30), far1 = sprite(2000), far2 = sprite(2010);
  const scene = { sound: a.sound, level: { player: me }, time: { now: 0 }, events: { on() {}, once() {} },
    feel: { flash() {}, shake() {} }, cache: { json: { get: () => null } }, marks: { pop() {} } };
  const feel = new HitFeel(scene, { me: () => me });
  feel.land(me, them, 'punch', { damage: 4 });
  assert.ok(a.made.samples.length > 0 && them.hitFreeze, 'heard, and frozen, in the same call');
  a.made.samples.length = 0;
  feel.land(them, me, 'punch', { damage: 1, blocked: true });
  assert.deepEqual(a.made.samples.map((s) => cueOf(s.file)), ['block'], 'a metallic clank');
  a.made.samples.length = 0;
  feel.land(far1, far2, 'headbutt', { damage: 10 });
  assert.equal(a.made.samples.length, 0, 'a fight across the map is out of earshot');
  feel.land(far1, me, 'kick', { damage: 9, ko: true });
  assert.ok(a.made.samples.some((s) => cueOf(s.file) === 'bell'), 'the KO rings the bell');
  assert.ok(!a.made.samples.some((s) => cueOf(s.file) === 'koCry') && a.made.samples.some((s) => cueOf(s.file) === 'thud' && s.at > 0.5), 'no cry from a kick, but the fall');
  a.made.samples.length = 0;
  feel.swing(me, 'punch');
  assert.equal(a.made.samples.length, 1, 'your own swing whooshes');
});

test('volume and mute: remembered, and applied to Phaser\'s sound manager', () => {
  const manager = { volume: 1, mute: false };
  const stop = followSoundSettings(manager);
  let calls = 0; const off = onSound(() => calls++);
  setSound({ volume: 0.35 });
  assert.equal(manager.volume, 0.35);
  setSound({ muted: true });
  assert.equal(manager.mute, true);
  setSound({ muted: true });
  assert.equal(calls, 2, 'no change, no update');
  setSound({ volume: 7, muted: false });
  assert.deepEqual(soundSettings(), { volume: 1, muted: false }, 'clamped');
  stop(); off();
});

test('the music loops whole bars, carries on between screens, and the fight\'s song resumes after the lobby\'s', async () => {
  const a = fakeAudio(), stop = followSoundSettings(a.sound), made = [], settle = () => new Promise((r) => setTimeout(r, 300));
  for (const song of Object.values(SONGS)) a.sound.game.cache.audio.set(song.key, { key: song.key, sampleRate: 44100, numberOfChannels: 0 });
  a.ctx.createGain = () => ({ gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {} }, connect: (n) => n });
  a.ctx.createBufferSource = () => { const s = { connect: (n) => n, start(_, at) { this.from = at; }, stop() { this.stopped = true; } }; made.push(s); return s; };
  const trip = music('lobby');
  trip(); const pick = music('lobby');
  await settle();
  assert.equal(made.length, 1, 'one song, not restarted');
  assert.ok(made[0].loop && !made[0].stopped);
  assert.ok(Math.abs((made[0].loopEnd - made[0].loopStart) * 98 / 240 - 8) < 1e-4, '8 bars');
  pick(); pick(); const level = music('fight');
  await settle();
  assert.ok(made[0].stopped);
  assert.equal(made[1].buffer.key, SONGS.fight.key);
  const [start, end] = songLoop(SONGS.fight);
  a.ctx.currentTime = end + 10;   // ten seconds into its second time round
  const change = music('lobby');
  assert.ok(made[1].stopped && made[2].buffer.key === SONGS.lobby.key, 'Change fighter: the lobby\'s song takes over');
  change(); await settle();
  assert.ok(Math.abs(made[3].from - (start + 10)) < 1e-3, 'back in the fight, where it was');
  level(); await settle();
  assert.ok(made[3].stopped);
  stop();
});

function sprite(x) {
  return { active: true, x, y: 0, depth: 0, texture: { key: 'titus' }, anims: { pause() {}, resume() {} }, setPosition() {} };
}
