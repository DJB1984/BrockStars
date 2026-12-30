import { footstep, hearing } from './sound.js';

// What each floor tile (sprites/dorm) sounds like underfoot. Anything else (the stairs, say) is hard floor.
const SURFACES = { rug: 'carpet', hall: 'carpet', bathroom_carpet: 'carpet', wood: 'wood', concrete: 'concrete', bathroom_floor: 'concrete' };
const OWN = 1, OTHERS = 0.6;
const GAP = 160;   // ms: tapping an arrow restarts the walk, but feet don't land faster than this

// The floor at a world point: the topmost layer with a floor tile there.
export function surfaceAt(layers, x, y) {
  for (const layer of Object.values(layers ?? {}).reverse()) {
    const surface = SURFACES[layer.getTileAtWorldXY?.(x, y)?.properties?.name];
    if (surface) return surface;
  }
  return 'concrete';
}

// A step each time a walking sprite's foot lands: every walk is contact, pass, contact, pass, so on its odd
// frames. Yours are quiet, and everyone else's quieter, fading with distance and silent behind walls.
export class Footsteps {
  constructor(scene) {
    this.scene = scene;
    this.last = new WeakMap();   // sprite -> { frame, at }
  }

  // Call every frame for each fighter. `surface` overrides the floor under them.
  track(sprite, mine = false, surface = null) {
    const { scene } = this, anims = sprite?.anims, was = this.last.get(sprite) ?? { frame: null, at: -Infinity };
    if (!anims) return;
    const walking = anims.isPlaying && !sprite.hitFreeze && anims.currentAnim?.key.includes('_walk_');
    const frame = walking ? anims.currentFrame.index : null;
    if (frame === was.frame) return;
    const now = scene.time.now, lands = frame !== null && frame % 2 === 1 && now - was.at >= GAP;
    this.last.set(sprite, { frame, at: lands ? now : was.at });
    if (!lands) return;
    const level = hearing(scene, sprite, mine) * (mine ? OWN : OTHERS);
    if (level > 0) footstep(scene, surface ?? surfaceAt(scene.level?.layers, sprite.x, sprite.y), level);
  }
}
