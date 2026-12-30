import { BODY, DIRECTIONS } from './rules.js';
import { wallBetween } from './walls.js';

export const ANAND_THROW = Object.freeze({
  range: 6 * 16,
  speed: 288,
  puddleRadius: 24,
  puddleDuration: 6000,
  burnChance: 0.2,
  burnDamage: 5,
  burnTicks: 5,
  tickInterval: 1000,
});

const OBJECTS = Object.freeze({
  pizza: { radius: 5, damage: 20 },
  soda: { radius: 4, damage: 0 },
  macbook: { radius: 6, damage: 15 },
});
const KINDS = Object.keys(OBJECTS);
const TICK_HIT = { unblockable: true, stagger: 0, knockback: 0 };

// The visible arc sits above this ground-plane path. Both wall and fighter collision use
// the path, so a fast projectile cannot cross either between simulation updates.
function travel(projectile, distance, targets, walls) {
  const [dx, dy] = DIRECTIONS[projectile.facing];
  const radius = OBJECTS[projectile.kind].radius + BODY;
  let previous = { x: projectile.x, y: projectile.y };
  let covered = projectile.distance;
  const steps = Math.max(1, Math.ceil(distance - covered));
  const step = (distance - covered) / steps;
  for (let i = 0; i < steps; i++) {
    covered += step;
    const point = { x: previous.x + dx * step, y: previous.y + dy * step };
    if (wallBetween(walls, previous, point)) return { point: previous, distance: covered - step, landed: true };
    let target, nearest = radius;
    for (const candidate of targets) {
      if (candidate.id === projectile.source || candidate.invulnerable) continue;
      const separation = Math.hypot(point.x - candidate.x, point.y - candidate.y);
      if (separation > nearest || (target && separation === nearest) || wallBetween(walls, point, candidate)) continue;
      nearest = separation;
      target = candidate;
    }
    if (target) return { point, distance: covered, landed: true, target };
    previous = point;
  }
  return { point: previous, distance, landed: distance >= ANAND_THROW.range };
}

// A scene runs this for local play. In a room, only the host runs it and shares the visible state.
// Each candidate has an id, position, and life token. The adapters own damage, blocks, and KO credit.
export class AnandThrows {
  constructor(random = Math.random) {
    this.random = random;
    this.nextId = 0;
    this.projectiles = [];
    this.puddles = [];
    this.burns = new Map();
    this.impacts = [];
  }

  release({ source, level, x, y, facing }, now) {
    const kind = KINDS[Math.floor(this.random() * KINDS.length)];
    this.projectiles.push({ id: ++this.nextId, source, level, kind, x, y, facing, start: now, distance: 0 });
  }

  update(now, { targets, walls, hit }) {
    for (const projectile of this.projectiles) {
      const { source, level, kind, start, facing } = projectile;
      const distance = Math.min(ANAND_THROW.range, (now - start) * ANAND_THROW.speed / 1000);
      if (distance <= projectile.distance) continue;
      const result = travel(projectile, distance, targets(level, source), walls(level));
      Object.assign(projectile, result.point, { distance: result.distance, landed: result.landed });
      if (!result.landed) continue;
      const { point, target } = result;
      const at = start + result.distance * 1000 / ANAND_THROW.speed;
      let explosion = false;
      if (kind === 'soda') {
        this.puddles.push({ id: projectile.id, source, level, ...point, start: at,
          expires: at + ANAND_THROW.puddleDuration, exposure: new Map() });
      } else if (target) {
        const [dx, dy] = DIRECTIONS[facing];
        const from = { x: target.x - dx * BODY, y: target.y - dy * BODY };
        const spec = { damage: OBJECTS[kind].damage, stagger: 180, knockback: 6, slide: 115, projectile: true };
        const outcome = hit({ target, source, kind, from, spec, at });
        if (kind === 'macbook' && outcome?.damage && this.random() < ANAND_THROW.burnChance) {
          explosion = true;
          if (!outcome.ko) this.burns.set(target.id, { source, level, life: target.life, next: at + ANAND_THROW.tickInterval, left: ANAND_THROW.burnTicks });
        }
      }
      this.impacts.push({ id: projectile.id, source, level, kind, ...point, explosion });
    }
    this.projectiles = this.projectiles.filter(projectile => !projectile.landed);

    for (const puddle of this.puddles) {
      const { level, source, exposure, expires, start } = puddle;
      const finish = Math.min(now, expires);
      const inside = new Set();
      const wall = walls(level);
      for (const target of targets(level, source)) {
        if (target.id === source || Math.hypot(target.x - puddle.x, target.y - puddle.y) > ANAND_THROW.puddleRadius
            || wallBetween(wall, puddle, target)) continue;
        inside.add(target.id);
        let timer = exposure.get(target.id);
        if (!timer || timer.life !== target.life) {
          // An existing puddle starts counting when this fighter enters it. A newly
          // created one counts from the landing within this simulation update.
          const entry = puddle.updated ? now : start;
          timer = { life: target.life, next: entry + ANAND_THROW.tickInterval, damage: 3 };
          exposure.set(target.id, timer);
        }
        while (timer.next <= finish) {
          const outcome = hit({ target, source, kind: 'poison', from: null, spec: { ...TICK_HIT, damage: timer.damage }, at: timer.next });
          timer.damage = Math.min(9, timer.damage + 3);
          timer.next += ANAND_THROW.tickInterval;
          if (outcome?.ko) { exposure.delete(target.id); break; }
        }
      }
      for (const id of exposure.keys()) if (!inside.has(id)) exposure.delete(id);
      puddle.updated = true;
    }
    this.puddles = this.puddles.filter(puddle => now < puddle.expires);

    for (const [id, burn] of this.burns) {
      const target = targets(burn.level, burn.source).find(candidate => candidate.id === id && candidate.life === burn.life);
      if (!target) { this.burns.delete(id); continue; }
      while (burn.left && burn.next <= now) {
        const outcome = hit({ target, source: burn.source, kind: 'burn', from: null,
          spec: { ...TICK_HIT, damage: ANAND_THROW.burnDamage }, at: burn.next });
        burn.next += ANAND_THROW.tickInterval;
        burn.left--;
        if (outcome?.ko) { burn.left = 0; break; }
      }
      if (!burn.left) this.burns.delete(id);
    }
  }

  snapshot(now) {
    return {
      projectiles: this.projectiles.map(({ id, source, kind, level, x, y, facing, distance }) => ({ id, source, kind, level, x, y, facing, distance })),
      puddles: this.puddles.map(({ id, source, level, x, y, expires }) => ({ id, source, level, x, y, left: expires - now })),
      burns: [...this.burns].map(([id, { level }]) => ({ id, level })),
      impacts: this.impacts.splice(0),
    };
  }
}
