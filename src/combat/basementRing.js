import { ATTACKS, BODY } from './rules.js';

// Coordinates are feet positions on the mat in scripts/build-basement.mjs.
export const BASEMENT = 'brock_basement';
export const CENTER = 576, LANE = 400;
const left = CENTER-176, right = CENTER+176, top = LANE-104, bottom = LANE+96;
export function onMat({ x, y }) {
  return x >= left && x <= right && y >= top && y <= bottom;
}

// The host and local movement use the same limits, including after knockback or throws.
export function ringLimit(point, inside) {
  const { x, y } = point;
  if (inside) return {
    x: Math.max(left, Math.min(right, x)),
    y: Math.max(top, Math.min(bottom, y)),
  };
  const distances = [x - (left-28), right+28 - x, y - (top-24), bottom+32 - y];
  const nearest = Math.min(...distances);
  if (nearest <= 0) return point;
  return [{ x: left-28, y }, { x: right+28, y }, { x, y: top-24 }, { x, y: bottom+32 }][distances.indexOf(nearest)];
}

export const INTRO = 1700;

const spacing = BODY * 2;
// The charge stops at body contact. Its normal six-pixel hitbox falls three
// pixels short there because the side-view lane prevents any overlap.
export function duelSpec(spec) {
  return spec.dash ? { ...spec, reach: Math.max(spec.reach, spacing - BODY) } : spec;
}

export function laneX(x, side, opponent) {
  return side === 0 ? Math.max(left, Math.min(x, opponent - spacing))
    : Math.min(right, Math.max(x, opponent + spacing));
}

export class BasementRing {
  entrants = [];
  // The host revives a player before their first new position arrives. Ignore
  // stale coordinates from the KO until the host sees them off the mat.
  awaitingExit = new Set();
  get locked() { return this.entrants.length === 2; }

  canHit(a, b) {
    return !this.locked || this.entrants.includes(a) === this.entrants.includes(b);
  }

  snapshot(now) {
    if (!this.locked) return null;
    return { ids: [...this.entrants], elapsed: now - this.starts, x: [...this.x] };
  }

  sync(fighters, now) {
    for (const id of this.awaitingExit) {
      const f = fighters.get(id);
      if (!f || f.level !== BASEMENT || (f.present && f.rules.health.value > 0 && !onMat(f.position))) {
        this.awaitingExit.delete(id);
      }
    }
    for (const [id, f] of fighters) {
      if (f.level === BASEMENT && f.rules.health.value <= 0) this.awaitingExit.add(id);
    }
    const eligible = f => f?.present && f.level === BASEMENT && f.rules.health.value > 0
      && !this.awaitingExit.has(f.id);
    const locked = this.locked;
    this.entrants = this.entrants.filter(id => {
      const f = fighters.get(id);
      return eligible(f) && (locked || onMat(f.position));
    });
    if (!this.locked && !locked) {
      for (const [id, f] of fighters) {
        if (eligible(f) && onMat(f.position) && !this.entrants.includes(id)) this.entrants.push(id);
        if (this.locked) break;
      }
    }
    if (this.locked) {
      if (!locked) {
        this.starts = now + INTRO;
        this.x = [CENTER-118, CENTER+118];
        for (const id of this.entrants) {
          const f = fighters.get(id);
          f.hold?.hold.cancel(now);
          f.hold = f.action = f.stunAnchor = null;
          f.rules.health.reset();
          f.rules.attack = f.rules.block = f.rules.buffered = f.rules.dodge = null;
          f.rules.knockedDownUntil = f.rules.staggerUntil = 0;
          f.blockHeld = false;
          f.history = [];
          f.safeUntil = this.starts;
          f.lastHit = null;
        }
      }
      if (now >= this.starts) {
        // Compute a charge from the host clock. A slow frame may skip the entire
        // active window, and clients can be several snapshots behind the impact.
        const points = this.entrants.map(id => fighters.get(id).position.x);
        const [a,b] = this.entrants.map((id, side) => {
          const action = fighters.get(id).action;
          const spec = ATTACKS[action?.name];
          if (!spec?.dash) return points[side];
          if (action.stopX != null) return action.stopX;
          const [windup, duration] = spec.frames;
          const fraction = Math.min(1, Math.max(0, (now-action.start-windup)/duration));
          const end = action.path[0].x + (side ? -1 : 1) * spec.dash * fraction;
          const x = laneX(end,side,points[1-side]);
          if (fraction === 1 || end !== x) action.stopX = x;
          return x;
        });
        const mid = Math.max(left + BODY, Math.min(right - BODY, (a+b)/2));
        this.x = [laneX(a,0,mid+BODY), laneX(b,1,mid-BODY)];
      }
      for (const [id, f] of fighters) {
        if (!eligible(f)) continue;
        const side = this.entrants.indexOf(id);
        Object.assign(f.position, side < 0 ? ringLimit(f.position, false) : { x:this.x[side], y:LANE });
      }
    }
  }
}
