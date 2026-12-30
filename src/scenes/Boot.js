import { registerLevelShowers } from '../showers.js';
import Phaser from 'phaser';
import { queuePixelforgeIndex, createPixelforgeAll, PIXELFORGE_INDEX } from '../../export/pixelforge.js';
import index from '../../export/index.json';
import { registerSpriteSheet } from '../ui/Sprite.tsx';
import { showLobby } from '../ui/mount.tsx';
import { net } from '../net/session.js';
import { registerLevelWalls } from '../combat/walls.js';

// The room every tab of the local test server (`npm run local`) shares.
const QUICK_ROOM = 'LOCAL';

// Loads everything `pixelforge export` wrote (export/index.json lists it) with a progress bar, makes every
// animation, then starts the fighter at their marked spawn. Without one, use the "start" level or Brock's
// third floor. An explicit ?level=NAME starts in that level for playtests.
// Before the level, the lobby (src/ui) puts the player in the shared game (net.stay, WORLD_ROOM). It's skipped:
//   on the local test server (`npm run local`, or ?quick): straight into the level, joining room LOCAL in
//     the background, so every open tab plays together;
//   with ?level=NAME (playtests) or ?solo: straight into the level, alone.
export class Boot extends Phaser.Scene {
  constructor() { super('boot'); }

  preload() {
    const { width, height } = this.scale;
    const w = Math.round(width / 2), x = Math.round((width - w) / 2), y = Math.round(height / 2);
    this.add.rectangle(x, y, w, 6).setOrigin(0, 0.5).setStrokeStyle(1, 0x5a6988);
    const bar = this.add.rectangle(x + 1, y, 0, 4, 0xfeae34).setOrigin(0, 0.5);
    this.load.on('progress', (p) => { bar.width = Math.round((w - 2) * p); });
    // Bundle the roster and use versioned map URLs so cached exports from an
    // earlier release can't omit new fighters or their spawn markers.
    const maps = import.meta.glob('../../export/levels/*.json', { eager: true, query: '?url', import: 'default' });
    this.cache.json.add(PIXELFORGE_INDEX, index);
    queuePixelforgeIndex(this, { ...index, levels: [] }, '');
    for (const name of index.levels) {
      this.load.tilemapTiledJSON(name, maps[`../../export/levels/${name}.json`]);
    }
  }

  async create() {
    createPixelforgeAll(this);
    for (const id of index.sprites) {
      const sheet = this.cache.json.get(id);
      if (sheet) registerSpriteSheet(id, sheet);
    }
    const levels = this.cache.json.get(PIXELFORGE_INDEX)?.levels ?? [];
    // every level's walls, for hits: the host resolves fights in levels it isn't standing in
    for (const name of levels) {
      const data = this.cache.tilemap.get(name)?.data;
      registerLevelWalls(name, data);
      registerLevelShowers(name, data);
    }
    if (new URLSearchParams(location.search).get('practice') === '1') {
      this.scene.start('combat-practice');
      return;
    }
    const params = new URLSearchParams(location.search);
    const asked = params.get('level');
    const first = [asked, 'start', 'brock3'].find((n) => levels.includes(n)) ?? levels[0];
    if (!first) {
      this.add.text(8, 8, 'No levels yet.\nRun: pixelforge new-level start\nthen: pixelforge export',
                    { fontFamily: 'monospace', fontSize: '10px', color: '#c0cbdc' });
      return;
    }
    let character = params.get('character') ?? undefined;
    if (import.meta.env.MODE === 'quick' || params.has('quick')) {
      autoJoin(first);
    } else if (!asked && !params.has('solo')) {
      ({ character } = await showLobby({ level: first, character, sound: this.sound }));
    }
    this.scene.start('level', { level: first, character, useFighterSpawn: true, restrictToLevel: levels.includes(asked) });
  }
}

// Joins room LOCAL, or opens it if no other tab has; when the hosting tab closes, one of the tabs left
// takes over as host (net.stay).
function autoJoin(level) {
  const name = (() => { try { return localStorage.getItem('brockstars.name'); } catch { return null; } })()
    || `Player ${10 + (crypto.getRandomValues(new Uint8Array(1))[0] % 90)}`;
  net.stay({ name, level, room: QUICK_ROOM })
    .then(() => console.info(`[net] ${net.role === 'host' ? 'hosting' : 'joined'} room ${net.room} as ${name}`))
    .catch((e) => console.warn(`[net] playing solo: ${e.message}`));
}
