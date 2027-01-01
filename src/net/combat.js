import { BasementRing, duelSpec } from '../combat/basementRing.js';
import { ShowerWorld, SHOWER } from '../showers.js';
import { ATTACKS, CombatRules, DIRECTIONS, MASH, directionTo, attackOrigin, attackTargets, targetOrder, extendPath } from '../combat/rules.js';
import { levelWalls } from '../combat/walls.js';

import { GrappleHold, grapplePosition, grabbable } from '../combat/grapple.js';
import { KO, newScore, leaderOf } from '../combat/match.js';
import { AnandThrows } from '../combat/anandThrows.js';

// Lag compensation. Everyone draws the other players a little in the past (remotes.js), so the host keeps
// HISTORY_MS of each fighter's positions and judges an attack against where its victims stood at the moment
// the attacker was looking at: the host time the attacker's screen showed (`seen`, sent with the command).
// A claim older than MAX_REWIND isn't believed past that, and TOLERANCE either side of the moment absorbs the
// smoothing between snapshots. A victim can now and then be hit just after stepping out of range on their own
// screen: fairer than a swing that clearly connected and missed.
export const HISTORY_MS = 1000, MAX_REWIND = 300, TOLERANCE = 40;

// Where a fighter stood at host time t, between the two history samples around it.
export function positionAt(history, t, current) {
  if (!history?.length || t >= history.at(-1).t) return current;
  if (t <= history[0].t) return history[0];
  let i = history.length - 1;
  while (history[i - 1].t > t) i--;
  const a = history[i - 1], b = history[i], u = (t - a.t) / Math.max(1, b.t - a.t);
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
}

// Only the host runs this clock. Clients send actions (with when they saw the world), never damage.
// walls(level) gives a level's wall grid (walls.js), so nobody is hit through a wall.
// A KO (match.js): the fighter lies there for KO.respawn ms, then comes back with full health and KO.safe ms
// untouchable (an attack of their own ends that early). The last player to damage them within KO.credit ms
// gets the KO, even if a hazard finished it. Each fighter keeps the session's tally (KOs, falls, the streak
// of KOs since their last fall); ending a streak of KO.streak or more is worth a bonus KO. Every snapshot
// carries the tallies, each fighter's KO and safe time, and the leader; `kos` lists the KOs since the last one.
export class RoomCombat {
  constructor({ walls = levelWalls, cooldownsEnabled = () => true, random = Math.random } = {}) {
    this.fighters = new Map();
    this.ring = new BasementRing();
    this.last = null;
    this.events = [];
    this.kos = [];
    this.conductPulses = [];
    this.showerActivations = [];
    this.walls = walls;
    this.cooldownsEnabled = cooldownsEnabled;
    this.showers = new ShowerWorld();
    this.anandThrows = new AnandThrows(random);
  }

  sync(players, now, connected = Object.keys(players)) {
    const members = new Set(connected);
    for (const [id, fighter] of this.fighters) {
      if (!members.has(id)) this.fighters.delete(id);
      else fighter.present = false;
    }
    for (const [id, position] of Object.entries(players)) {
      let f = this.fighters.get(id);
      if (!f) {
        f = { id, rules: new CombatRules(undefined, position.char ?? 'titus', this.cooldownsEnabled), life: 0, respawnAt: null, action: null, lastCommand: 0, score: newScore(), safeUntil: 0 };
        this.fighters.set(id, f);
      }
      f.position = { ...position };
      if (f.rules.stunUntil > now) {
        if (f.stunAnchor?.level !== position.level) f.stunAnchor = { x:position.x, y:position.y, level:position.level };
        Object.assign(f.position, { x:f.stunAnchor.x, y:f.stunAnchor.y });
      }
      if (f.rules.character !== (position.char ?? 'titus')) { f.rules.attack = null; f.action = null; }
      f.rules.setCharacter(position.char ?? 'titus');
      f.present = true;
      if (f.level !== position.level) {
        f.rules.advanceSelfCast(now);
        f.rules.attack = null; f.action = null; f.rules.block = null;
        f.level = position.level;
      }
    }
    this.ring.sync(this.fighters, now);
  }

  command(id, command, now) {
    const f = this.fighters.get(id);
    if (!f?.present || !command || !Number.isSafeInteger(command.n) || command.n <= f.lastCommand) return;
    f.lastCommand = command.n;
    if (this.ring.locked && this.ring.entrants.includes(id)) {
      if (now < this.ring.starts) return;
      command = { ...command, facing: this.ring.entrants[0] === id ? 'right' : 'left' };
    }
    const r = f.rules;
    r.advanceEnraged(now);
    if (command.action === 'release') { f.blockHeld = false; if (r.block) r.endBlock(now); return; }
    if (command.action === 'mash') { this.mash(f, now); return; }
    if (command.action === 'interact') {
      if (r.health.value > 0 && !r.heldBy && now >= r.stunUntil && now >= (f.interactReady ?? 0)) {
        if (this.showers.toggle(f.level, f.position, shower => {
          this.showerActivations.push({ player: id, level: f.level, shower });
        })) f.interactReady = now + 250;
      }
      return;
    }
    if (command.action === 'hazard') {
      if (now >= (f.hazardReady ?? 0)) {
        f.hazardReady = now + 1000;
        this.damage(id, null, ATTACKS.punch, null, now);
      }
      return;
    }
    if (!DIRECTIONS[command.facing] || ![...r.moves(), 'block', 'dodge'].includes(command.action)) return;
    this.expire(f, now);
    if (r.attackLockRemaining(now)) return;
    if (command.action === 'block') f.blockHeld = true;
    // How far back the attacker saw everyone else: judged against that moment, within MAX_REWIND.
    const rewind = Number.isFinite(command.seen) ? Math.min(MAX_REWIND, Math.max(0, now - command.seen)) : 0;
    f.want = { facing: command.facing, rewind };
    r.previous = {}; // these are distinct key presses, not a held input stream
    this.act(f, { [command.action]: true, limb: command.limb }, now);
  }

  // Run the fighter's rules on a press (or none: a buffered one, retried each tick until BUFFER_MS runs out, as
  // a press can arrive a moment before the host thinks the last move is over). A block counts as held until its
  // release comes.
  act(f, input, now) {
    const r = f.rules;
    r.update(now, { ...input, block: !!input.block || !!f.blockHeld }, f.want?.facing ?? 'down');
    if (r.attack && !f.action) {
      f.action = { ...r.attack, start: now, checked: now, struck: new Set(), path: [{ x: f.position.x, y: f.position.y }], rewind: f.want?.rewind ?? 0 };
      f.safeUntil = 0;   // swinging gives up the spawn safety
    }
  }

  // A press from someone held or stunned: the hold or the stun ends sooner (MASH). Presses closer than MASH.gap
  // count once, so a key-repeat or a macro can't do better than fast fingers.
  mash(f, now) {
    if (now < (f.mashReady ?? 0)) return;
    f.mashReady = now + MASH.gap;
    if (f.rules.heldBy) f.rules.heldBy.mash(now);
    else f.rules.shakeOff(now);
  }

  expire(f, now) {
    this.releaseConduct(f, now);
    this.releaseThrow(f, now);
    if (f.action && now >= f.action.start + ATTACKS[f.action.name].frames.reduce((a,b) => a+b, 0)) {
      f.rules.advanceSelfCast(now);
      f.rules.finishAttack(); f.action = null;
    }
    if (f.rules.block && now >= f.rules.block.until) f.rules.endBlock(now);
  }

  releaseConduct(f, now) {
    const action = f.action;
    if (action?.name !== 'personalConduct' || action.released || !f.present || f.rules.health.value <= 0) return;
    const spec = ATTACKS.personalConduct, release = action.start + spec.frames[0];
    if (now < release) return;
    action.released = true;
    const { x, y } = positionAt(f.history, release, f.position);
    const origin = { x, y };
    this.conductPulses.push({ ...origin, level: f.level, release });
    const candidates = [...this.fighters.values()].filter(other => other !== f && other.present
      && this.ring.canHit(f.id, other.id) && other.level === f.level && other.rules.health.value > 0 && release >= other.safeUntil)
      .map(other => {
        const { x, y } = positionAt(other.history, release, other.position);
        return { fighter: other, x, y };
      });
    for (const { fighter } of attackTargets(origin, candidates, action.facing, spec, [], this.walls(f.level))) {
      fighter.rules.lockAttacks(now, release + spec.disarm, release);
      fighter.action = null;
      fighter.blockHeld = false;
      fighter.hold?.hold.cancel(now);
    }
  }

  releaseThrow(f, now) {
    const action = f.action;
    if (action?.name !== 'randomThrow' || action.released || !f.present || f.rules.health.value <= 0) return;
    const release = action.start + ATTACKS.randomThrow.frames[0];
    if (now < release) return;
    action.released = true;
    const { x, y } = positionAt(f.history, release, f.position);
    this.anandThrows.release({ source: f.id, level: f.level, x, y, facing: action.facing }, release);
  }

  advanceThrows(now) {
    this.anandThrows.update(now, {
      walls: this.walls,
      targets: (level, source) => [...this.fighters.values()].filter(f => f.present && this.ring.canHit(source, f.id) && f.level === level
        && f.rules.health.value > 0 && now >= f.safeUntil)
        .map(f => ({ id: f.id, life: f.life, x: f.position.x, y: f.position.y, invulnerable: now < (f.rules.invulnerableUntil ?? 0) })),
      hit: ({ target, source, kind, spec, from, at }) => this.damage(target.id, source, spec, from, now, kind, at),
    });
  }

  // `move` names the attack (punch, grapple...) so clients can make the hit feel right; null for hazards.
  // `contact`: the earliest moment in this tick the swing could have connected (for the perfect-block window).
  damage(targetId, sourceId, spec, from, now, move = null, contact = now, hitPosition = null) {
    const f = this.fighters.get(targetId);
    if (now < f.safeUntil) return;   // just back from a KO
    // A blocked grab must use the same contact position for both block checks, even after rewind.
    const p = hitPosition ?? f.position;
    const fromPlayer = sourceId != null && sourceId !== targetId;
    const result = f.rules.receive(spec, from ? directionTo(from.x-p.x, from.y-p.y) : null, now, contact, fromPlayer);
    // A perfect block: no damage, and the attacker is staggered (both told, so both screens feel it).
    const attacker = sourceId && this.fighters.get(sourceId);
    if (result.perfect) {
      this.events.push({ target: targetId, source: sourceId, from, move, ...result });
      if (!attacker || spec.projectile) return result;
      attacker.action = null;
      const parry = attacker.rules.parried(now);
      this.events.push({ target: sourceId, source: targetId, from: { x: p.x, y: p.y }, move: 'parry', ...parry });
      return result;
    }
    if (!result.damage) {
      if (result.blocked && spec.bruise) this.events.push({ target: targetId, source: sourceId, from, move, ...result });
      return result;
    }
    if (result.stun) f.stunAnchor = { x:p.x, y:p.y, level:f.level };
    if (result.stagger) { f.action = null; f.rules.heldBy?.cancel(now); }
    this.events.push({ target: targetId, source: sourceId, from, move, ...result });
    if (sourceId && sourceId !== targetId && this.fighters.has(sourceId)) f.lastHit = { by: sourceId, at: now };
    if (result.ko) this.knockOut(targetId, from ? directionTo(from.x-p.x, from.y-p.y) : null, move, now);
    return result;
  }

  // Credit the KO, keep the tally and start the respawn clock. The last player to hurt them within KO.credit
  // (the one who just hit them, or before a hazard finished them) gets it; ending a long streak earns one more.
  knockOut(id, facing, move, now) {
    const f = this.fighters.get(id);
    if (f.respawnAt !== null) return;
    const byId = f.lastHit && now - f.lastHit.at <= KO.credit && this.fighters.has(f.lastHit.by) ? f.lastHit.by : null;
    const by = byId && this.fighters.get(byId);
    const ended = f.score.streak >= KO.streak ? f.score.streak : 0;
    f.score.falls++;
    f.score.streak = 0;
    if (by) {
      by.score.kos += ended ? 2 : 1;
      by.score.streak++;
      by.score.at = now;
    }
    f.respawnAt = now + KO.respawn;
    f.ko = { by: byId, facing: facing ?? 'down' };
    f.lastHit = null;
    this.kos.push({ victim: id, by: byId, move, ended, victimName: f.position?.name ?? '', byName: by?.position?.name ?? '' });
  }

  updateGrapples(now) {
    // Captives and holders use host positions, regardless of incoming movement snapshots.
    for (const [id, f] of this.fighters) {
      if (!f.hold) continue;
      const { hold, targetId, anchor, level, character } = f.hold;
      const victim = this.fighters.get(targetId);
      if (!this.ring.canHit(id, targetId) || !f.present || !victim?.present || f.level !== level || victim.level !== level || victim.rules !== hold.target || victim.rules.character !== character) hold.cancel(now);
      const state = hold.update(now);
      if (state === 'holding') {
        Object.assign(f.position, anchor);
        Object.assign(victim.position, grapplePosition(anchor, hold.attack.facing, hold.attack.name));
      } else {
        f.hold = null;
        if (state === 'damage') {
          const move = hold.attack.name;
          this.damage(targetId, id, f.rules.attackSpec(move), anchor, now, move, move === 'squisher' ? hold.until : now);
        }
        // Mashed out early: the holder goes straight to the recovery instead of choking the air.
        const frames = ATTACKS.grapple.frames, total = frames.reduce((a, b) => a + b, 0);
        if (hold.mashed && f.action?.name === 'grapple') f.action.start = Math.min(f.action.start, now - (total - frames[3]));
      }
    }
    // A disconnected holder must not leave a surviving player permanently captured.
    for (const f of this.fighters.values()) {
      if (f.rules.heldBy && !this.fighters.get(f.heldSource)?.hold) f.rules.heldBy.cancel(now);
    }
  }

  tick(players, now, connected) {
    this.sync(players, now, connected);
    for (const f of this.fighters.values()) {
      const h = (f.history ??= []);
      if (h.length && f.level !== h.at(-1).level) h.length = 0;   // a door: the old level's positions are gone
      h.push({ t: now, x: f.position.x, y: f.position.y, level: f.level });
      while (h.length > 2 && h[1].t < now - HISTORY_MS) h.shift();
    }
    const delta = this.last === null ? 0 : Math.max(0, now-this.last);
    this.last = now;
    for (const f of this.fighters.values()) {
      f.rules.health.update(delta);
      if (f.respawnAt !== null && now >= f.respawnAt) {
        f.rules = new CombatRules(undefined, f.position.char ?? 'titus', this.cooldownsEnabled); f.action = null; f.blockHeld = false; f.respawnAt = null; f.life++;
        f.ko = null; f.safeUntil = now + KO.safe;
      }
    }
    this.showers.update(delta);
    this.updateGrapples(now);
    for (const f of this.fighters.values()) this.releaseConduct(f, now);
    for (const f of this.fighters.values()) f.rules.advanceEnraged(now);
    // A press that came in while the fighter was still busy here fires as soon as it's free.
    for (const f of this.fighters.values()) {
      if (!f.present || !f.rules.buffered) continue;
      this.expire(f, now);
      f.rules.previous = { block: !!f.blockHeld };
      this.act(f, {}, now);
    }
    for (const [id, f] of this.fighters) {
      if (f.present && f.rules.health.value > 0 && this.showers.burning(f.level, f.position)) {
        f.burn = (f.burn ?? 0) + delta;
        while (f.burn >= SHOWER.interval && f.rules.health.value > 0) {
          this.damage(id, null, { damage: SHOWER.damage, unblockable: true, knockback: 0 }, null, now);
          f.burn -= SHOWER.interval;
        }
      } else f.burn = 0;
    }
    for (const [id, f] of this.fighters) {
      const a = f.action;
      this.releaseThrow(f, now);
      if (a && !ATTACKS[a.name].self && !ATTACKS[a.name].projectile && !ATTACKS[a.name].disarm && f.present && f.rules.health.value > 0) {
        const frames = ATTACKS[a.name].frames, begin = a.start + frames[0], end = begin + frames[1];
        const contact = Math.max(begin, a.checked);
        const base = f.rules.attackSpec(a.name, contact);
        const spec = this.ring.locked && this.ring.entrants.includes(id) ? duelSpec(base) : base;
        // Every snapshot from the wind-up on, so a lunge through someone between checks still lands.
        if (a.checked <= end) extendPath(a.path, f.position);
        // Intersect the whole tick interval so a 60ms punch cannot fall between 66ms snapshots.
        if (now >= begin && a.checked <= end) {
          const p = f.position;
          const others = [...this.fighters].filter(([target, other]) => target!==id && this.ring.canHit(id, target) && other.present && !a.struck.has(target) && other.level===f.level && other.rules.health.value > 0 && now >= other.safeUntil && (!spec.hold || grabbable(other.rules, now)));
          // Everyone where the attacker saw them (and a moment either side), or where they are now with no rewind.
          const found = new Map();
          for (const t of a.rewind ? [now - a.rewind, now - a.rewind - TOLERANCE, now - a.rewind + TOLERANCE] : [now]) {
            const candidates = others.map(([id, other]) => ({ id, ...positionAt(other.history, t, other.position) }));
            for (const o of attackTargets(p, candidates, a.facing, spec, a.path, this.walls(f.level))) if (!found.has(o.id)) found.set(o.id, o);
          }
          const hit = [...found.values()].sort((u, v) => targetOrder(u, v, p, a.facing, spec));
          for (const other of hit) {
            if (a.struck.size >= (spec.maxTargets ?? Infinity)) break;
            const target = other.id;
            a.struck.add(target);
            const victim = this.fighters.get(target);
            if (spec.hold && !victim.rules.blocks(directionTo(p.x-other.x, p.y-other.y), now)) {
              const hold = new GrappleHold(f.rules, victim.rules, f.rules.attack, now, contact);
              victim.action = null;
              victim.heldSource = id;
              f.hold = { hold, targetId: target, anchor: { x:p.x, y:p.y }, level: f.level, character: victim.rules.character };
            } else this.damage(target, id, spec, attackOrigin({x:p.x,y:p.y}, victim.position, a.facing, spec), now, a.name, contact, spec.hold ? other : null);
          }
        }
        a.checked = now;
      }
    }
    this.updateGrapples(now);
    for (const f of this.fighters.values()) this.expire(f, now);
    this.advanceThrows(now);
    for (const f of this.fighters.values()) f.rules.advanceSelfCast(now);
    const fighters = Object.fromEntries([...this.fighters].map(([id,f]) => [id, {
      health: f.rules.health.value, maxHealth: f.rules.health.max, life: f.life,
      attack: f.action ? { name: f.action.name, facing: f.action.facing, elapsed: now - f.action.start, limb: f.action.limb } : null,
      block: f.rules.block?.facing ?? null,
      stun: Math.max(0, f.rules.stunUntil-now),
      attackLock: f.rules.attackLockRemaining(now),
      stunPosition: now < f.rules.stunUntil ? { x:f.position.x, y:f.position.y } : null,
      stunFacing: f.rules.health.stunFacing ?? null,
      healingBlockedFor: f.rules.health.healingBlockedFor ?? 0,
      bellowCooldown: Math.max(0, (f.rules.readyAt.bellow ?? 0)-now),
      sprintSlamCooldown: f.rules.cooldownRemaining('sprintSlam', now, true),
      randomThrowCooldown: f.rules.cooldownRemaining('randomThrow', now, true),
      personalConductCooldown: f.rules.cooldownRemaining('personalConduct', now, true),
      guzzle: f.rules.guzzleRemaining(now),
      guzzleCooldown: f.rules.cooldownRemaining('guzzle', now, true),
      smokeBomb: f.rules.smokeRemaining(now),
      smokeBombCooldown: f.rules.cooldownRemaining('smokeBomb', now, true),
      stagger: Math.max(0, f.rules.staggerUntil-now),
      knockdown: Math.max(0, f.rules.knockedDownUntil-now),
      knockdownFacing: f.rules.knockdownFacing ?? null,
      hurtFacing: f.rules.hurtFacing ?? null,
      bruise: f.rules.bruiseRemaining(now),
      squisherCooldown: f.rules.cooldownRemaining('squisher', now, true),
      grappleCooldown: Math.max(0, (f.rules.readyAt.grapple ?? 0)-now),
      grapple: f.hold ? { target: f.hold.targetId, ...f.hold.anchor, facing: f.hold.hold.attack.facing } : null,
      held: f.rules.heldBy ? { move: f.rules.heldBy.attack.name, source: f.heldSource, ...f.position, facing: f.rules.heldBy.attack.facing } : null,
      takedownCooldown: Math.max(0, (f.rules.readyAt.takedown ?? 0)-now),
      enraged: f.rules.health.value > 0 ? Math.max(0, (f.rules.health.enragedUntil ?? 0) - now) : 0,
      enragedCooldown: f.rules.cooldownRemaining('enraged', now, true),
      ko: f.respawnAt !== null ? { ...f.ko, left: Math.max(0, f.respawnAt - now) } : null,
      safe: Math.max(0, f.safeUntil - now),
      score: { kos: f.score.kos, falls: f.score.falls, streak: f.score.streak },
    }]));
    const leader = leaderOf([...this.fighters].map(([id, f]) => [id, f.score]));
    const conductPulses = this.conductPulses.splice(0).map(({ release, ...pulse }) => ({ ...pulse, elapsed: now - release }));
    if (this.kos.length) this.ring.sync(this.fighters, now);
    return { fighters, ring: [...this.ring.entrants], duel: this.ring.snapshot(now), hits: this.events.splice(0), kos: this.kos.splice(0), conductPulses, leader, showers: this.showers.levels,
      showerActivations: this.showerActivations.splice(0),
      anandThrows: this.anandThrows.snapshot(now), cooldownsEnabled: this.cooldownsEnabled() };
  }
}
