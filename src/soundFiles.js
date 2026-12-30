import { SOUND_FILES, SONGS, soundKey, startMusic } from './sound.js';
import lobbySong from './music/zap-beat.mp3?url';
import fightSong from './music/district-four.mp3?url';

// The recordings in src/sounds, each built into the site like any other asset (Vite gives it a hashed address).
const URLS = import.meta.glob('./sounds/*.{ogg,wav,mp3}', { eager: true, query: '?url', import: 'default' });

// Queues the lobby's song and every sound CUES names (call in preload). Phaser takes the first format the browser plays: the .ogg, or
// the .wav where there's no Ogg; some are only .mp3, which they all play. A sound that fails to load is only missing: the game plays on without it.
export function queueSounds(scene) {
  if (!scene.sound.context) return;
  scene.load.audio(SONGS.lobby.key, lobbySong);
  for (const name of SOUND_FILES) scene.load.audio(soundKey(name), ['ogg', 'wav', 'mp3'].map((type) => URLS[`./sounds/${name}.${type}`]).filter(Boolean));
}

// The fight's song is long (2.7 MB), so nothing waits for it: it loads behind the lobby and joins in when it's ready.
export async function loadFightSong({ sound, cache }) {
  if (!sound.context || cache.audio.has(SONGS.fight.key)) return;
  try {
    const response = await fetch(fightSong);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    cache.audio.add(SONGS.fight.key, await sound.context.decodeAudioData(await response.arrayBuffer()));
    startMusic();
  } catch (e) { console.warn(`[sound] no music in the levels: ${e.message}`); }
}
