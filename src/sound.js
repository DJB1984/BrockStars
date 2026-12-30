// The game's sounds. The hits, blocks, KOs, footsteps and menus are recordings by Kenney (kenney.nl, CC0) from his
// Impact Sounds and Interface Sounds packs, kept in src/sounds and loaded in Boot (soundFiles.js). The swings are
// air, which neither pack has, so they're synthesized here. Everything plays through the Web Audio context Phaser
// unlocks (the first tap or key press) and its master mute and volume (scene.sound.destination), so the menu's
// Volume and Mute reach every one of them.
//   hitSound(scene, move, level)        the hit itself: a punch, a deeper kick, a hollow knock (headbutt), a
//                                       splat (pizza), a crash (laptop); the Supers land heavier
//   whoosh(scene, move, level, elapsed) the swing, from the start of the wind-up to the end of the strike
//   clank(scene, level)                 a blocked hit: metal on metal
//   koSting(scene, level)               a KO: the ring's bell over a boom
//   parryTing(scene, level)             a bright ting: a perfect block
//   dudClick(scene)                     a soft, low blip: a move pressed while it's still cooling down
//   footstep(scene, surface, level)     a foot landing on 'carpet', 'wood' or 'concrete' (footsteps.js)
//   uiSound(name)                       the menus: see uiClicks() below
//   music(name)                         the 'lobby' song (heading to Brock, picking) or the 'fight' one (a level)
// `level` (0..1) is how loud the sound is where this player stands: audibility() below. Every sound takes a
// different recording each time and varies its pitch by up to PITCH, so thirty punches don't sound like one
// punch on a loop.
import { ATTACKS } from './combat/rules.js';

export const PITCH = 0.08;

const takes = (name, ids) => ids.map((n) => `${name}_${String(n).padStart(3, '0')}`);
const all = (name) => takes(name, [0, 1, 2, 3, 4]);

// What plays for each cue: one of `files` (a different one each time) at `gain`, and at `rate` times its speed
// (under 1: lower and longer). Add a sound here, then bring its file in with tools/import-sounds.mjs.
export const CUES = Object.freeze({
  // the fight
  punch: { files: all('impactPunch_medium'), gain: 0.42 },
  kick: { files: all('impactPunch_heavy'), gain: 0.55, rate: 0.9 },
  knock: { files: all('impactWood_heavy'), gain: 0.5 },
  thud: { files: all('impactSoft_heavy'), gain: 0.36 },
  slam: { files: all('impactPunch_heavy'), gain: 0.5, rate: 0.7 },
  splat: { files: all('impactSoft_medium'), gain: 0.6 },
  crash: { files: all('impactPlate_medium'), gain: 0.42 },
  block: { files: all('impactMetal_medium'), gain: 0.4 },
  perfect: { files: all('impactMetal_light'), gain: 0.32 },
  bell: { files: takes('impactBell_heavy', [0, 1]), gain: 0.36 },
  dud: { files: ['error_008'], gain: 0.14 },
  // the building
  carpet: { files: takes('footstep_carpet', [0, 1, 3]), gain: 0.13 },
  wood: { files: all('footstep_wood'), gain: 0.14 },
  concrete: { files: all('footstep_concrete'), gain: 0.13 },
  tap: { files: takes('switch', [2, 7]), gain: 0.3 },
  door: { files: all('impactWood_medium'), gain: 0.35 },
  // the menus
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

// A second of white noise per context, shared by every noisy sound.
const NOISE = new WeakMap();
function noise(ctx) {
  let buffer = NOISE.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    NOISE.set(ctx, buffer);
  }
  return buffer;
}

// A gain envelope: silent, up to `peak` in `attack` s, then down to silence over `decay` s.
function envelope(ctx, at, peak, attack, decay) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  return gain;
}

// A tone gliding from `from` to `to` Hz over `glide` s.
function tone({ ctx, dest }, at, { type = 'sine', from, to = from, glide = 0.05, peak, attack = 0.002, decay }) {
  const osc = ctx.createOscillator(), gain = envelope(ctx, at, peak, attack, decay);
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, at + glide);
  osc.connect(gain).connect(dest);
  osc.start(at);
  osc.stop(at + attack + decay + 0.02);
}

// A burst of noise through a filter (`filter`: lowpass, highpass or bandpass at `freq` Hz, gliding to `to`).
function hiss({ ctx, dest }, at, { filter = 'bandpass', freq, to = freq, q = 1, peak, attack = 0.002, decay, glide = attack + decay }) {
  const src = ctx.createBufferSource(), biquad = ctx.createBiquadFilter(), gain = envelope(ctx, at, peak, attack, decay);
  src.buffer = noise(ctx);
  biquad.type = filter;
  biquad.Q.value = q;
  biquad.frequency.setValueAtTime(freq, at);
  if (to !== freq) biquad.frequency.exponentialRampToValueAtTime(to, at + glide);
  src.connect(biquad).connect(gain).connect(dest);
  src.start(at, Math.random() * 0.5);
  src.stop(at + attack + decay + 0.02);
}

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
function play(scene, name, { level = 1, delay = 0, p = pitch() } = {}) {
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
  punch: ['punch'], kick: ['kick'], headbutt: ['knock', 'thud'], pizza: ['splat'], macbook: ['crash'],
  bellow: ['slam', 'thud'], grapple: ['slam', 'thud'], squisher: ['slam', 'thud'], takedown: ['slam', 'thud'], sprintSlam: ['slam', 'thud'],
};

export function hitSound(scene, move, level = 1) {
  for (const cue of HITS[move] ?? []) play(scene, cue, { level });
}

// The swing: air rising through the wind-up to its peak as the strike starts, and gone by the time the
// strike ends. Heavier moves sound lower. The Bellow is a sound wave of its own: a rumble that swells
// with its wind-up. `elapsed`: how far into the attack it already is (an online player's swing shows up
// a few frames late), so it lines up with what's drawn.
export function whoosh(scene, move, level = 1, elapsed = 0) {
  const spec = ATTACKS[move], o = out(scene, level);
  if (!spec || !o) return;
  const [windup, active] = spec.frames, p = pitch();
  if (move === 'guzzle') {
    // A short tab crack followed by the can's fizz.
    if (elapsed >= 180) return;
    if (elapsed < 40) hiss(o, o.t, { filter: 'highpass', freq: 3700 * p, peak: 0.22 * level, decay: 0.022 });
    hiss(o, o.t, { freq: 2700 * p, to: 1500 * p, q: 0.75, peak: 0.11 * level, decay: (180 - elapsed) / 1000 });
    return;
  }
  const rise = Math.max(0.02, (windup - elapsed) / 1000), fall = Math.max(0.04, active / 1000 + 0.03);
  if (elapsed >= windup + active) return;
  if (spec.radial) {
    tone(o, o.t, { type: 'sawtooth', from: 55 * p, to: 110 * p, glide: rise + fall, peak: 0.12 * level, attack: rise, decay: fall + 0.15 });
    hiss(o, o.t, { filter: 'lowpass', freq: 300 * p, to: 1200 * p, peak: 0.2 * level, attack: rise, decay: fall + 0.15 });
    return;
  }
  const low = { punch: 700, kick: 450, headbutt: 380 }[move] ?? 320;
  hiss(o, o.t, { freq: low * p, to: low * 3.4 * p, q: 1.6, peak: 0.16 * level, attack: rise, decay: fall });
}

export function clank(scene, level = 1) { play(scene, 'block', { level }); }

export function koSting(scene, level = 1) {
  play(scene, 'bell', { level, p: 1 });   // always the same bell
  play(scene, 'thud', { level: level * 0.6, p: 0.8 });
}

export function parryTing(scene, level = 1) { play(scene, 'perfect', { level }); }

export function dudClick(scene) { play(scene, 'dud'); }

export function footstep(scene, surface, level = 1) { play(scene, surface, { level }); }

export function showerTap(scene, level = 1) { play(scene, 'tap', { level }); }

export function doorOpen(scene) { play(scene, 'door'); }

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
// loop's end into the 20 ms before its start, once per decoded song. Returns the loop's ends, on whole samples.
const SEAMLESS = new WeakSet();
export function seamless(buffer, song) {
  const rate = buffer.sampleRate, [start, end] = songLoop(song).map((t) => Math.round(t * rate)), n = Math.round(0.02 * rate);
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
  [src.loopStart, src.loopEnd] = seamless(buffer, song);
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
  const o = out(ui);
  if (!o) return;
  hiss(o, o.t, { freq: 500, to: 2600, q: 1.1, peak: 0.16, attack: 0.07, decay: 0.09 });
  play(ui, 'slam', { delay: 0.07, level: 0.8 });
}

// Ready to fight: a rising chime, then the punch lands.
export function pickReady() {
  uiSound('confirm');
  play(ui, 'slam', { delay: 0.09 });
}
