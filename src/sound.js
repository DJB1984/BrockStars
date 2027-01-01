// The game's sounds: recordings, kept in src/sounds and loaded in Boot (soundFiles.js), all CC0. The hits, footsteps
// and menus are from Kenney's Impact Sounds and Interface Sounds packs (kenney.nl); the swings, voices, water and
// crowd are cut from OpenGameArt and Freesound recordings (tools/cut-sounds.mjs lists each). Everything plays
// through the Web Audio context Phaser unlocks (the first tap or key press) and its master mute and volume
// (scene.sound.destination), so the menu's Volume and Mute reach every one of them.
//   play(scene, cue, { level })         any cue in CUES
//   hitSound(scene, move, level)        the hit itself: a punch, a deeper kick, a hard crack (headbutt); the
//                                       Supers land heavier
//   whoosh(scene, move, level, elapsed) the swing: a swish that peaks as the strike starts. Supers with a voice of
//                                       their own use it: the Bellow's roar, Guzzle's can, TJ's whistle...
//   cryOut(scene, who, move, level, ko) the one hit, in their own pitch. bodyFall(): and hitting the floor
//   landThrow(scene, impact, level)     what Anand threw, landing on someone or something
//   showerWater(scene, level)           the running showers, at the loudness of the nearest
//   uiSound(name)                       the menus: see uiClicks() below
//   music(name)                         the 'lobby' song (heading to Brock, picking) or the 'fight' one (a level)
// `level` (0..1) is how loud the sound is where this player stands: audibility() below. Every sound takes a
// different recording each time and varies its pitch by up to PITCH, so thirty punches don't sound like one
// punch on a loop.
import { ATTACKS } from './combat/rules.js';

export const PITCH = 0.08;

const takes = (name, ids) => ids.map((n) => `${name}_${String(n).padStart(3, '0')}`);
const all = (name) => takes(name, [0, 1, 2, 3, 4]);
const cuts = (name, ids) => ids.map((n) => `${name}_${n}`);

// What plays for each cue: one of `files` (a different one each time) at `gain`, and at `rate` times its speed
// (under 1: lower and longer). Add a sound here, then bring its file in with tools/import-sounds.mjs (a whole
// file from a pack) or tools/cut-sounds.mjs (part of one).
export const CUES = Object.freeze({
  // the fight
  punch: { files: cuts('punch', [1, 2, 3, 4, 5]), gain: 0.5 },
  kick: { files: cuts('punch', [1, 2, 3, 4, 5]), gain: 0.5, rate: 0.76 },
  crack: { files: cuts('crack', [1, 2]), gain: 0.55 },
  body: { files: ['body'], gain: 0.26 },
  thud: { files: all('impactSoft_heavy'), gain: 0.36 },
  slam: { files: all('impactPunch_heavy'), gain: 0.5, rate: 0.7 },
  splat: { files: all('impactSoft_medium'), gain: 0.6 },
  crash: { files: all('impactPlate_medium'), gain: 0.42 },
  block: { files: all('impactMetal_medium'), gain: 0.4 },
  perfect: { files: all('impactMetal_light'), gain: 0.32 },
  bell: { files: takes('impactBell_heavy', [0, 1]), gain: 0.36 },
  dud: { files: ['error_008'], gain: 0.14 },
  swishLight: { files: cuts('swish', [10, 11, 12, 13]), gain: 0.13 },
  swish: { files: cuts('swish', [1, 2, 4, 5, 6]), gain: 0.18 },
  swishHeavy: { files: cuts('swish', [3, 7, 8, 9]), gain: 0.22, rate: 0.85 },
  hurt: { files: cuts('hurt', [1, 2, 3, 4, 5, 6]), gain: 0.24 },
  koCry: { files: cuts('ko', [1, 2, 3]), gain: 0.3 },
  cough: { files: cuts('cough', [1, 2]), gain: 0.25 },
  roar: { files: ['roar'], gain: 0.3, rate: 0.9 },
  rage: { files: ['rage'], gain: 0.34, rate: 0.85 },
  whistle: { files: ['whistle'], gain: 0.2 },
  can: { files: ['can'], gain: 0.4 },
  gulp: { files: ['gulp'], gain: 0.4 },
  splash: { files: cuts('splash', [1, 2]), gain: 0.4 },
  boom: { files: ['boom'], gain: 0.5 },
  sizzle: { files: ['sizzle'], gain: 0.2 },
  crowd: { files: cuts('crowd', [1, 2]), gain: 0.3 },
  ready: { files: ['confirmation_003'], gain: 0.1 },
  respawn: { files: ['maximize_008'], gain: 0.16 },
  // the building
  carpet: { files: takes('footstep_carpet', [0, 1, 3]), gain: 0.13 },
  wood: { files: all('footstep_wood'), gain: 0.14 },
  concrete: { files: all('footstep_concrete'), gain: 0.13 },
  tap: { files: takes('switch', [2, 7]), gain: 0.3 },
  shower: { files: ['shower'], gain: 0.16 },
  door: { files: all('impactWood_medium'), gain: 0.35 },
  // the menus
  join: { files: ['drop_002'], gain: 0.16 },
  tick: { files: ['select_002'], gain: 0.16 },
  click: { files: ['click_001'], gain: 0.35 },
  back: { files: ['back_002'], gain: 0.22 },
  open: { files: ['maximize_009'], gain: 0.12 },
  toggle: { files: takes('toggle', [1, 2]), gain: 0.16 },
  error: { files: ['error_004'], gain: 0.2 },
  confirm: { files: ['confirmation_001'], gain: 0.2 },
  message: { files: ['glass_001'], gain: 0.2 },
  unlock: { files: ['confirmation_002'], gain: 0.22 },
});
export const SOUND_FILES = [...new Set(Object.values(CUES).flatMap((cue) => cue.files))].sort();
export const soundKey = (file) => `sound/${file}`;   // in Phaser's audio cache

// How far a fight is heard (world px from this player): full volume within `near`, fading to nothing at `far`.
export const HEAR = Object.freeze({ near: 80, far: 420 });

// How loud a sound at (x, y) is for a player at (px, py): 1 when it involves them (their own hit, a hit they
// take), else fading with distance, and 0 when `seen` is false: it happened in a room they can't see into,
// behind its walls, so it's muted, as the room's fighters are hidden.
export function audibility({ mine = false, seen = true, distance = 0 } = {}) {
  if (mine) return 1;
  if (!seen) return 0;
  if (distance <= HEAR.near) return 1;
  if (distance >= HEAR.far) return 0;
  const t = 1 - (distance - HEAR.near) / (HEAR.far - HEAR.near);
  return t * t;   // ears hear loudness logarithmically: a squared fade sounds even
}

// The same for a sprite in this scene: the distance from this player (or the camera's centre) and the
// rooms (roomShadows.js) say how loud it is.
export function hearing(scene, sprite, mine = false) {
  if (mine) return 1;
  if (!sprite) return 0;
  const me = scene.level?.player, view = scene.cameras?.main?.worldView;
  const [x, y] = me?.active ? [me.x, me.y] : view ? [view.centerX, view.centerY] : [sprite.x, sprite.y];
  return audibility({ seen: scene.rooms?.canSee(sprite.x, sprite.y) ?? true, distance: Math.hypot(sprite.x - x, sprite.y - y) });
}

// ---- volume and mute: the Esc menu's, remembered on this device ------------------------------------------
const STORE = 'brockstars.sound';
const listeners = new Set();
let settings = (() => {
  try {
    const s = JSON.parse(localStorage.getItem(STORE));
    if (s && typeof s.volume === 'number') return { volume: Math.min(1, Math.max(0, s.volume)), muted: !!s.muted };
  } catch { /* nothing saved, or a private window */ }
  return { volume: 0.8, muted: false };
})();

export const soundSettings = () => settings;
export function setSound(patch) {
  const next = { ...settings, ...patch };
  next.volume = Math.min(1, Math.max(0, Number(next.volume) || 0));
  next.muted = !!next.muted;
  if (next.volume === settings.volume && next.muted === settings.muted) return;
  settings = next;
  try { localStorage.setItem(STORE, JSON.stringify(settings)); } catch { /* private window: this visit only */ }
  for (const fn of listeners) fn();
}
export function onSound(fn) { listeners.add(fn); return () => { listeners.delete(fn); }; }

// The menus have no scene, so their sounds play through the manager itself.
const ui = { sound: null };

// Keeps Phaser's sound manager (game.sound: one for the whole game) on the menu's settings.
export function followSoundSettings(manager) {
  ui.sound = manager;
  const apply = () => { manager.volume = settings.volume; manager.mute = settings.muted; };
  apply();
  return onSound(apply);
}

// ---- the voices -------------------------------------------------------------------------------------------

// The audio context, ready to play, and where to plug in; null when it's locked, muted or there's nothing to hear.
// (Muted by the settings: Phaser's own `mute` still reads the old value for a moment after it changes.)
function out(scene, level = 1) {
  const sound = scene.sound, ctx = sound?.context;
  if (!ctx || ctx.state !== 'running' || settings.muted || level <= 0.01) return null;
  return { ctx, t: ctx.currentTime, dest: sound.destination ?? ctx.destination };
}

const pitch = () => 1 + (Math.random() * 2 - 1) * PITCH;

// Where a recording really starts: some have up to 23 ms of near-silence first, which would land a hit late.
const STARTS = new WeakMap();
function startOf(buffer) {
  let start = STARTS.get(buffer);
  if (start === undefined) {
    const data = buffer.getChannelData(0);
    let peak = 0, i = 0;
    for (const v of data) peak = Math.max(peak, Math.abs(v));
    while (i < data.length && Math.abs(data[i]) < peak * 0.1) i++;
    start = Math.max(0, i / buffer.sampleRate - 0.001);
    STARTS.set(buffer, start);
  }
  return start;
}

// Plays a cue `delay` s from now at loudness `level`, never the same recording twice in a row if it has others.
const lastFile = {};
export function play(scene, name, { level = 1, delay = 0, p = pitch() } = {}) {
  const o = out(scene, level);
  if (!o) return;
  const { files, gain, rate = 1 } = CUES[name];
  const fresh = files.length > 1 ? files.filter((f) => f !== lastFile[name]) : files;
  const file = lastFile[name] = fresh[Math.floor(Math.random() * fresh.length)];
  const buffer = scene.sound.game?.cache.audio.get(soundKey(file));
  if (!buffer) return;   // it didn't load
  const src = o.ctx.createBufferSource(), volume = o.ctx.createGain();
  src.buffer = buffer;
  src.playbackRate.value = rate * p;
  volume.gain.value = gain * level;
  src.connect(volume).connect(o.dest);
  src.start(o.t + delay, startOf(buffer));
}

// Each move's hit: the cues that play together.
const HITS = {
  punch: ['punch'], kick: ['kick', 'body'], headbutt: ['crack', 'body'],   // a throw is heard as it lands: landThrow()
  bellow: ['slam', 'thud'], grapple: ['slam', 'thud'], squisher: ['slam', 'thud'], takedown: ['slam', 'thud'], sprintSlam: ['slam', 'thud'],
};

export function hitSound(scene, move, level = 1) {
  for (const cue of HITS[move] ?? []) play(scene, cue, { level });
}

// What a swing sounds like, and when (ms into the attack). A swish has no time: it's placed to peak just as the
// strike starts, so a miss is heard too and the hit has something to land on.
const HEAVY = [['swishHeavy']], PEAK = 30;
const SWINGS = {
  smokeBomb: [['swishLight', 130], ['swishHeavy', ATTACKS.smokeBomb.frames[0]]],
  punch: [['swishLight']], kick: [['swish']], headbutt: HEAVY, randomThrow: [['swish']],
  grapple: HEAVY, squisher: HEAVY, takedown: HEAVY, sprintSlam: HEAVY,
  bellow: [['roar', 200]], enraged: [['rage', 60]], personalConduct: [['whistle', 200]], guzzle: [['can', 0], ['gulp', 420], ['gulp', 760]],
};

// `elapsed`: how far into the attack it already is (an online player's swing shows up a few frames late), so it
// lines up with what's drawn.
export function whoosh(scene, move, level = 1, elapsed = 0) {
  const spec = ATTACKS[move];
  if (!spec || elapsed >= spec.frames[0] + spec.frames[1]) return;
  for (const [cue, at = spec.frames[0] - PEAK] of SWINGS[move] ?? []) {
    if (at > elapsed - 100) play(scene, cue, { level, delay: Math.max(0, at - elapsed) / 1000 });
  }
}

// Everyone has a voice of their own: the same recordings, higher or lower by up to 12% depending on who it is.
const voice = (who) => 0.88 + ([...who].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 97, 7) / 96) * 0.24;

// A cry from the one hit by a Super or a throw. A punch, kick or headbutt is only the hit itself, even a KO.
const WORDLESS = ['punch', 'kick', 'headbutt'];
export function cryOut(scene, who, move, level = 1, ko = false) {
  if (WORDLESS.includes(move)) return;
  const p = voice(who) * (1 + (pitch() - 1) / 2);
  if (ko) play(scene, 'koCry', { level, p, delay: 0.05 });
  else play(scene, 'hurt', { level, p, delay: 0.04 });
}

// The body hitting the floor, as the knockdown pose lands (a KO's starts after a longer freeze).
export function bodyFall(scene, level = 1, ko = false) { play(scene, 'thud', { level: level * 0.8, delay: ko ? 0.6 : 0.4 }); }

export function landThrow(scene, { kind, explosion }, level = 1) {
  play(scene, { pizza: 'splat', macbook: 'crash', soda: 'splash' }[kind], { level });
  if (explosion) play(scene, 'boom', { level });
}

// The showers running: call it every frame with how loud the nearest one is (0: none, or out of earshot).
const WATER_LOOP = [0.25, 4.25];
let water = null;
export function showerWater(scene, level) {
  const { sound } = scene, ctx = sound?.context;
  if (level > 0.01 && !water) {
    const buffer = sound?.game?.cache.audio.get(soundKey('shower'));
    if (!ctx || !buffer) return;
    const src = ctx.createBufferSource(), volume = ctx.createGain();
    src.buffer = buffer;
    src.loop = true;
    [src.loopStart, src.loopEnd] = seamless(buffer, WATER_LOOP);
    volume.gain.value = 0;
    src.connect(volume).connect(sound.destination);
    src.start(0, WATER_LOOP[0]);
    water = { src, volume };
  }
  if (!water) return;
  water.volume.gain.setTargetAtTime(level > 0.01 ? CUES.shower.gain * level : 0, ctx.currentTime, 0.08);
  if (level <= 0.01) {
    water.src.stop(ctx.currentTime + 0.5);
    water = null;
  }
}

export function clank(scene, level = 1) { play(scene, 'block', { level }); }

export function koSting(scene, level = 1) {
  play(scene, 'bell', { level, p: 1 });   // always the same bell
}

export function parryTing(scene, level = 1) { play(scene, 'perfect', { level }); }

export function dudClick(scene) { play(scene, 'dud'); }

// ---- the menus ---------------------------------------------------------------------------------------------

const lastUi = { name: null, at: 0 };
export function uiSound(name) {
  const ctx = ui.sound?.context, now = performance.now();
  if (!ctx || (name === lastUi.name && now - lastUi.at < 30)) return;   // one press can highlight a fighter twice (key, then focus)
  Object.assign(lastUi, { name, at: now });
  // The visit's very first press is also what unlocks the audio: let it finish, then play.
  if (ctx.state === 'suspended') ctx.resume().then(() => play(ui, name, { p: 1 }), () => {});
  else play(ui, name, { p: 1 });
}

// Every button on the page clicks: `data-sound` on it names another cue, or "none" for one that makes its own
// sound. Switches and choices toggle. The Volume slider ticks at the volume it's moved to. The touch controls
// (.mk) are moves, not buttons: they're heard as swings. Listens on the document, after the button's own handler,
// so unmuting is heard and muting isn't.
export function uiClicks(doc = document) {
  doc.addEventListener('click', (event) => {
    const button = event.target.closest?.('button');
    if (!button || button.classList.contains('mk')) return;
    const cue = button.dataset.sound ?? (button.matches('[aria-pressed], [role=switch], [role=radio]') ? 'toggle' : 'click');
    if (cue !== 'none') uiSound(cue);
  });
  doc.addEventListener('input', (event) => { if (event.target.type === 'range') uiSound('tick'); });
}

// ---- the music ----------------------------------------------------------------------------------------------
// Two songs by Kevin MacLeod (incompetech.com, CC BY 4.0: the menu's Controls page credits him), cut to loop, in
// src/music. Each file is the part that repeats and half a second more, faded into a copy of where the loop goes
// back to. So jumping back exactly `bars` bars from anywhere in that last half second lands on the same sound,
// whatever silence a browser's MP3 decoder adds at the start. `from`: the bar the loop goes back to.
//   lobby: Zap Beat's one 8-bar phrase (the full track repeats it six times), for the trip to Brock and the pick
//   fight: District Four up to where its opening groove comes round again, for the levels
export const SONGS = Object.freeze({
  lobby: { key: 'music/zap-beat', gain: 0.3, bpm: 98, from: 0, bars: 8 },
  fight: { key: 'music/district-four', gain: 0.18, bpm: 176, from: 4, bars: 120 },
});
const SONG_FADE = 0.6;
const barsLong = (song, bars) => bars * 240 / song.bpm;
export const songLoop = (song) => {
  const start = barsLong(song, song.from) + 0.25;
  return [start, start + barsLong(song, song.bars)];
};

// MP3 compression leaves the two ends a little apart, a faint tick each time round: blends the last 20 ms before the
// loop's end into the 20 ms before its start, once per recording. Returns the loop's ends, on whole samples.
const SEAMLESS = new WeakSet();
export function seamless(buffer, loop) {
  const rate = buffer.sampleRate, [start, end] = loop.map((t) => Math.round(t * rate)), n = Math.round(0.02 * rate);
  if (!SEAMLESS.has(buffer)) {
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const data = buffer.getChannelData(c);
      for (let i = 1; i <= n; i++) data[end - n + i - 1] += (data[start - n + i - 1] - data[end - n + i - 1]) * i / n;
    }
    SEAMLESS.add(buffer);
  }
  return [start / rate, end / rate];
}

const asking = { lobby: 0, fight: 0 }, resumeAt = { lobby: 0, fight: 0 };
let playing = null;

// Plays a song until the function it returns is called. Screens that follow each other (the trip to Brock, then
// the fighter pick; one level, then the next) each ask for it, and it carries on between them. When nobody's
// asking, it fades out. The fight's song picks up where it left off, the lobby's starts over.
export function music(name) {
  let asked = true;
  asking[name]++;
  startMusic();
  return () => {
    if (!asked) return;
    asked = false;
    asking[name]--;
    setTimeout(startMusic, 250);
  };
}

// Puts on whatever is asked for now (the lobby opens over a level, so it goes first). Also called once a song
// has loaded.
export function startMusic() {
  const name = asking.lobby ? 'lobby' : asking.fight ? 'fight' : null;
  if (playing?.name === name) return;
  stopMusic();
  const song = SONGS[name], { sound } = ui, ctx = sound?.context, buffer = song && sound?.game?.cache.audio.get(song.key);
  if (!ctx || !buffer) return;
  const src = ctx.createBufferSource(), volume = ctx.createGain(), offset = resumeAt[name];
  src.buffer = buffer;
  src.loop = true;
  [src.loopStart, src.loopEnd] = seamless(buffer, songLoop(song));
  volume.gain.value = song.gain;
  src.connect(volume).connect(sound.destination);
  src.start(0, offset);   // still locked, it waits, and begins with the press that unlocks the audio
  playing = { name, ctx, src, volume, offset, at: ctx.currentTime };
}

function stopMusic() {
  if (!playing) return;
  const { name, ctx, src, volume, offset, at } = playing, now = ctx.currentTime, [start, end] = songLoop(SONGS[name]);
  playing = null;
  if (name === 'fight') {
    const t = offset + now - at;
    resumeAt.fight = t < end ? t : start + (t - start) % (end - start);
  }
  volume.gain.setValueAtTime(SONGS[name].gain, now);
  volume.gain.linearRampToValueAtTime(0, now + SONG_FADE);
  src.stop(now + SONG_FADE);
}

// ---- the fighter pick (src/ui/ChooseFighter.tsx) -----------------------------------------------------------

// Another fighter highlighted.
export function pickTick() { uiSound('tick'); }

// A slam with air rushing past it: a fighter takes over the screen.
export function pickSlam() {
  play(ui, 'swishHeavy', { delay: 0.03 });
  play(ui, 'slam', { delay: 0.07, level: 0.8 });
}

// Ready to fight: a rising chime, then the punch lands.
export function pickReady() {
  uiSound('confirm');
  play(ui, 'slam', { delay: 0.09 });
}
