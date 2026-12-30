import { ANAND_THROW, AnandThrows } from './anandThrows.js';
import { DIRECTIONS } from './rules.js';
import { levelWalls, wallBetween } from './walls.js';
import { hearing, landThrow } from '../sound.js';

const ATLAS = 'anand_objects';
const EMPTY = { projectiles: [], puddles: [], burns: [], impacts: [] };
const COLORS = {
  pizza: [0xbe4a2f, 0xfeae34, 0xfee761],
  soda: [0x265c42, 0x63c74d, 0xc6f77b],
  macbook: [0x5a6988, 0xc0cbdc, 0xffffff],
  explosion: [0xa22633, 0xf77622, 0xfee761],
};
const BURST_MS = 360;
const HAND = { left: [-20, -32], right: [20, -32], up: [12, -38], down: [-12, -20] };

// Scene-local casts use this scene's actual fighters. Online the same renderer reads the host's
// snapshots, with the host responsible for every object roll, collision, and damage tick.
export class AnandThrowEffects {
  constructor(scene, { fighters, online = () => false, spriteFor = () => null, onHit = () => {} }) {
    this.scene = scene;
    this.fighters = fighters;
    this.online = online;
    this.spriteFor = spriteFor;
    this.onHit = onHit;
    this.level = scene.levelName ?? scene.sys.settings.key;
    this.throws = new AnandThrows();
    this.received = EMPTY;
    this.state = EMPTY;
    this.flight = new Map();
    this.puddleRows = new Map();
    this.bursts = [];
    this.floor = scene.add.graphics().setDepth(-4050);
    this.sparks = scene.add.graphics().setDepth(99990);
    scene.events.on('postupdate', this.update, this);
    scene.events.once('shutdown', () => scene.events.off('postupdate', this.update, this));
  }

  launch(sprite, facing, now) {
    if (!this.online()) this.throws.release({ source: sprite, level: this.level, x: sprite.x, y: sprite.y, facing }, now);
  }

  accept(snapshot = EMPTY) {
    this.received = snapshot;
    this.receivedAt = this.scene.time.now;
    this.addImpacts(snapshot.impacts);
  }

  addImpacts(impacts) {
    for (const impact of impacts) {
      if (impact.level !== this.level || !this.visible(impact.x, impact.y)) continue;
      landThrow(this.scene, impact, hearing(this.scene, impact));
      const image = this.scene.add.image(impact.x, impact.y - 9, ATLAS, impact.kind).setDepth(impact.y + 2);
      this.bursts.push({ ...impact, image, start: this.scene.time.now });
    }
  }

  visible(x, y) { return this.scene.rooms?.canSee(x, y) ?? true; }

  localTargets(now) {
    return this.fighters().filter(sprite => sprite?.active && !sprite.safe && !sprite.combat?.knockedOut
      && (sprite.combat?.rules.health.value ?? sprite.actor?.hp ?? 0) > 0
      && (sprite !== this.scene.level?.player || now >= this.scene.safeUntil))
      .map(sprite => ({ id: sprite, life: sprite.combat?.life ?? 0, x: sprite.x, y: sprite.y,
        invulnerable: now < (sprite.combat?.rules.invulnerableUntil ?? 0) }));
  }

  applyHit({ target, source, kind, from, spec }) {
    const sprite = target.id;
    const origin = from ?? sprite;
    const result = sprite.combat?.receive(origin, spec, undefined, !!source?.combat && source !== sprite) ?? sprite.actor?.hit(origin, spec);
    this.onHit(source, sprite, kind, result, from);
    return result && { ...result, ko: (sprite.combat?.rules.health.value ?? sprite.actor?.hp) <= 0 };
  }

  update() {
    const now = this.scene.time.now, online = this.online();
    if (online) this.state = this.received;
    else {
      this.throws.update(now, {
        walls: levelWalls,
        targets: () => this.localTargets(now),
        hit: event => this.applyHit(event),
      });
      this.state = this.throws.snapshot(now);
      this.addImpacts(this.state.impacts);
    }
    this.drawFlight(online && this.receivedAt !== undefined ? Math.min(40, now - this.receivedAt) : 0);
    this.drawPuddles(now);
    this.drawSparks(now);
  }

  drawFlight(ahead) {
    const drawn = new Set(), walls = levelWalls(this.level);
    for (const projectile of this.state.projectiles) {
      if (projectile.level !== this.level) continue;
      const [dx, dy] = DIRECTIONS[projectile.facing];
      const extra = Math.min(ahead * ANAND_THROW.speed / 1000, ANAND_THROW.range - projectile.distance);
      let { x, y, distance } = projectile;
      const predicted = { x: x + dx * extra, y: y + dy * extra };
      if (extra && !wallBetween(walls, projectile, predicted)) {
        ({ x, y } = predicted);
        distance += extra;
      }
      if (!this.visible(x, y)) continue;
      drawn.add(projectile.id);
      let image = this.flight.get(projectile.id);
      if (!image) {
        image = this.scene.add.image(x, y, ATLAS, projectile.kind);
        this.flight.set(projectile.id, image);
      }
      const progress = distance / ANAND_THROW.range;
      const [handX, handY] = HAND[projectile.facing], handBlend = (1 - progress) ** 3;
      const rise = -5 * progress - 10 * Math.sin(Math.PI * progress);
      image.setPosition(Math.round(x + handX * handBlend), Math.round(y + handY * handBlend + rise))
        .setDepth(y + 1).setAngle(distance * (projectile.kind === 'pizza' ? 4 : 5) * (dx || 1));
    }
    for (const [id, image] of this.flight) if (!drawn.has(id)) {
      image.destroy();
      this.flight.delete(id);
    }
  }

  drawPuddles(now) {
    this.floor.clear();
    const drawn = new Set(), walls = levelWalls(this.level), radius = ANAND_THROW.puddleRadius;
    for (const puddle of this.state.puddles) {
      if (puddle.level !== this.level) continue;
      drawn.add(puddle.id);
      const x = Math.round(puddle.x), y = Math.round(puddle.y);
      let pixels = this.puddleRows.get(puddle.id);
      if (!pixels) {
        pixels = [];
        for (let dy = -radius; dy < radius; dy += 2) {
          for (let dx = -radius; dx < radius; dx += 2) {
            const distance = Math.hypot(dx + 1, dy + 1);
            if (distance > radius || wallBetween(walls, puddle, { x: x + dx + 1, y: y + dy + 1 })) continue;
            pixels.push([dx, dy, distance]);
          }
        }
        this.puddleRows.set(puddle.id, pixels);
      }
      const alpha = Math.min(1, puddle.left / 500);
      for (const [dx, dy, distance] of pixels) {
        const ripple = Math.floor(distance - now / 125) % 13 === 0;
        const color = distance > radius - 3 ? 0x39704d : ripple ? 0x92d653 : 0x599f47;
        this.floor.fillStyle(color, alpha * (ripple ? 0.8 : 0.64)).fillRect(x + dx, y + dy, 2, 2);
      }
    }
    for (const id of this.puddleRows.keys()) if (!drawn.has(id)) this.puddleRows.delete(id);
  }

  drawSparks(now) {
    const g = this.sparks;
    g.clear();
    this.bursts = this.bursts.filter(burst => {
      const age = now - burst.start, progress = age / BURST_MS;
      if (progress >= 1) { burst.image.destroy(); return false; }
      burst.image.setAlpha(Math.max(0, 1 - age / 100)).setY(burst.y - 10 + age / 24).setAngle(age * 2);
      const colors = COLORS[burst.explosion ? 'explosion' : burst.kind], spread = burst.explosion ? 27 : 14;
      for (let i = 0; i < (burst.explosion ? 16 : 10); i++) {
        const angle = i * 2.4 + burst.id, distance = (0.4 + (i % 4) / 4) * spread * progress;
        const x = Math.round(burst.x + Math.cos(angle) * distance);
        const y = Math.round(burst.y + Math.sin(angle) * distance * 0.5 - Math.sin(Math.PI * progress) * (4 + i % 8));
        g.fillStyle(colors[i % colors.length], 1 - progress).fillRect(x, y, 2 + (i % 2), 2);
      }
      return true;
    });
    for (const { id, level } of this.state.burns) {
      const sprite = typeof id === 'object' ? id : this.spriteFor(id);
      if (level !== this.level || !sprite?.active || !sprite.visible) continue;
      for (let i = 0; i < 7; i++) {
        const rise = ((now / 20 + i * 7) % 29);
        const x = Math.round(sprite.x + Math.sin(i * 2 + rise / 9) * 8);
        const y = Math.round(sprite.y - 5 - rise);
        g.fillStyle(COLORS.explosion[i % COLORS.explosion.length], 1 - rise / 36).fillRect(x, y, rise < 15 ? 3 : 2, rise < 15 ? 4 : 2);
      }
    }
  }
}
