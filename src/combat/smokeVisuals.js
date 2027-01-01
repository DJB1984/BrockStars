import { spawnPixelforgeFx } from '../../export/pixelforge.js';
import { SMOKE_BOMB } from './rules.js';

// Trace the opaque edge of the actual pose, excluding its translucent floor shadow.
// The normal Phaser view and the basement canvas share one trace per atlas frame.
const edges = new WeakMap();
export function smokeOutline(sprite) {
  const key = sprite.anims.currentAnim?.key ?? '';
  const dir = key.split('_').at(-1);
  // The last cast frames contain only smoke. Show Davis standing inside it.
  const frame = key.startsWith('davis_smokeBomb_')
    ? sprite.scene.anims.get('davis_idle_' + dir).frames[0].frame : sprite.frame;
  if (edges.has(frame)) return edges.get(frame);
  const { cutX, cutY, cutWidth: w, cutHeight: h } = frame;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(frame.source.image, cutX, cutY, w, h, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const solid = (x,y) => x >= 0 && x < w && y >= 0 && y < h && pixels[(y*w+x)*4+3] > 200;
  const edge = [];
  for (let y=0; y<h; y++) for (let x=0; x<w; x++) {
    if (solid(x,y) && !(solid(x-1,y) && solid(x+1,y) && solid(x,y-1) && solid(x,y+1))) {
      edge.push([x - sprite.displayOriginX, y - sprite.displayOriginY]);
    }
  }
  edges.set(frame, edge);
  return edge;
}

// The puff stays where the bomb fell. Entering a room mid-effect must not
// announce an invisible fighter's new position.
export function updateSmoke(sprite, remaining, mine, seen = true) {
  const hidden = remaining > 0;
  if (!hidden && !sprite.smoked) return;
  const scene = sprite.scene;
  if (hidden && !sprite.smoked && seen && remaining > SMOKE_BOMB.duration - 300) {
    sprite.smokeCloud = spawnPixelforgeFx(scene, sprite.x, sprite.y, 'davis', 'smokeCloud', { depth: sprite.depth + 2 });
  }
  sprite.smoked = hidden;
  if (!mine) return;
  if (!hidden) {
    sprite.smokeEdge?.setVisible(false);
    if (!scene.koed) {
      sprite.setAlpha(1);
      scene.selfBar?.setVisible(true);
    }
    return;
  }
  sprite.setAlpha(0);
  scene.selfBar?.setVisible(false);
  const ink = sprite.smokeEdge ??= scene.add.graphics();
  const outline = smokeOutline(sprite);
  if (ink.trace !== outline) {
    ink.trace = outline;
    ink.clear().fillStyle(0xff3838, 0.7);
    for (const [x,y] of outline) ink.fillRect(x,y,1,1);
  }
  ink.setVisible(sprite.visible).setPosition(sprite.x,sprite.y).setDepth(sprite.depth+1)
    .setScale(sprite.flipX ? -sprite.scaleX : sprite.scaleX, sprite.scaleY);
}
