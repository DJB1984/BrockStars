import { SOUND_FILES, soundKey } from './sound.js';

// The recordings in src/sounds, each built into the site like any other asset (Vite gives it a hashed address).
const URLS = import.meta.glob('./sounds/*.{ogg,wav}', { eager: true, query: '?url', import: 'default' });

// Queues every sound CUES names (call in preload). Phaser takes the first format the browser plays: the .ogg, or
// the .wav where there's no Ogg. A sound that fails to load is only missing: the game plays on without it.
export function queueSounds(scene) {
  if (!scene.sound.context) return;
  for (const name of SOUND_FILES) scene.load.audio(soundKey(name), ['ogg', 'wav'].map((type) => URLS[`./sounds/${name}.${type}`]));
}
