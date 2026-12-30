import Phaser from 'phaser';
import project from '../pixelforge.json';
import { Boot } from './scenes/Boot.js';
import { Level } from './scenes/Level.js';
import { CombatPractice } from './scenes/CombatPractice.js';
import { followSoundSettings, uiClicks } from './sound.js';
import { DEV_BUILD } from './devBuild.js';
import { BUILD } from './net/version.js';
import { call } from './net/signal.js';

// The screen fills the browser window: the game's size is the window divided by "zoom" from pixelforge.json
// (default 3), how many screen pixels each game pixel gets. Whole zooms keep the pixels square, so the size is
// rounded up and the last row/column of game pixels may run a little off the edge. It's rounded up to an even
// size, too: an odd one puts the camera's centre on half a pixel, and then the tiles snap to whole pixels but
// the room shadows (Graphics) don't, leaving a 1px unshaded sliver down a room's right (or bottom) edge.
const zoom = project.zoom ?? 3;
const even = (n) => Math.ceil(n / 2) * 2;
const fit = () => [even(window.innerWidth / zoom), even(window.innerHeight / zoom)];
const [width, height] = fit();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width,
  height,
  zoom,
  pixelArt: true,
  backgroundColor: '#181425',
  physics: {
    default: 'arcade',
    // the side view falls; the player's own gravity is set by its controller (`gravity` in playerOptions)
    arcade: { gravity: { x: 0, y: project.view === 'side' ? 900 : 0 } },
  },
  scene: [Boot, Level, CombatPractice],
});

// The menu's Volume and Mute (sound.js), for every sound the game makes.
followSoundSettings(game.sound);
uiClicks();

// Follow the window. Cameras that filled the old size grow with it (Phaser's camera manager does that).
window.addEventListener('resize', () => game.scale.resize(...fit()));

// Notice a new deploy, whatever the player is doing: call() reloads the page when net.php says it's outdated.
if (BUILD) {
  const check = () => { call('version').catch(() => { /* offline: the next check will tell */ }); };
  check();
  setInterval(check, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
}

if (import.meta.env.DEV) window.pixelforgeGame = game;
if (DEV_BUILD) document.title = 'BrockStars | Dev Build';
