// Rebuild Mark's combat poses from his Pixel Forge parts, then run pixelforge export mark.
import fs from 'node:fs';
import { ATTACKS } from '../src/combat/rules.js';

const root = new URL('../sprites/mark/', import.meta.url);
const file = new URL('sprite.json', root);
const sprite = JSON.parse(fs.readFileSync(file, 'utf8'));
const { animations } = sprite;
Object.assign(sprite.roles, { 'hit_*': 'hit', 'fx_*': 'none' });
sprite.hit_pad = 1;
Object.assign(sprite.groups, {
  Punch: ['punch_*'], Kick: ['kick_*'], Headbutt: ['headbutt_*'],
  Block: ['block_*'], Reactions: ['hurt_*', 'stunned_*', 'grappled_*', 'knockdown_*'],
  Squisher: ['squisher_*', 'grapple_overlay_*'],
});

const part = (part, x, y, flip) => ({ part, at: [x, y], flip });
const shift = (layers, x, y) => layers.map(({ at, ...p }) => ({ ...p, at: [at[0] + x, at[1] + y] }));
const mirror = layers => ({ layers, flip: 'h' });
const shade = layers => ({ layers, replace: { g: 'G', w: 'g', P: 'p', t: 'P', s: 'S', a: 's', m: 'd', c: 'm', C: 'c' } });
const frame = (layers, duration, active = false) => ({ layers, duration, ...(active && { active }) });
const fist = (x, y) => part('fist', x, y);
const attack = (name, dir, poses, alt = false) => {
  const [windup, active, recoil, settle] = ATTACKS[name].frames;
  const [start, hit, pull, guard] = poses;
  // The first 40 ms of the punch show a streak. The fist stays live through the rest of contact.
  const strike = name === 'punch'
    ? [frame(hit(true), 40, true), frame(hit(false), active - 40, true)]
    : [frame(hit, active, true)];
  animations[name + (alt ? '_alt_' : '_') + dir] = { loop: false, frames: [
    frame(start, windup), ...strike, frame(pull, recoil), frame(guard, settle),
  ] };
};

// Rotate the assembled pose around the hips and trim transparent margins.
function fallingPose(view, parts, angle, drop) {
  const grid = () => Array.from({ length: 64 }, () => Array(64).fill('.'));
  const pose = grid(), rotated = grid();
  const path = name => new URL('parts/' + name + '.txt', root);
  for (const { part, at: [x, y], flip, replace } of parts) {
    const rows = fs.readFileSync(path(part), 'utf8').trimEnd().split(/\r?\n/);
    rows.forEach((row, j) => [...row].forEach((c, i) => {
      if (c !== '.') pose[y+j][x+(flip === 'h' ? row.length-1-i : i)] = replace?.[c] ?? c;
    }));
  }
  const radians = (view === 'back' ? 1 : -1) * angle * Math.PI / 180;
  const cos = Math.cos(radians), sin = Math.sin(radians);
  let left = 64, top = 64, right = 0, bottom = 0;
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const dx = x - 32, dy = y - 31 - drop;
    const c = pose[Math.round(31 - dx*sin + dy*cos)]?.[Math.round(32 + dx*cos + dy*sin)];
    if (!c || c === '.') continue;
    rotated[y][x] = c;
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  const name = view + '_fall_' + angle;
  const rows = rotated.slice(top, bottom+1).map(row => row.slice(left, right+1).join(''));
  fs.writeFileSync(path(name), rows.join('\n') + '\n');
  return part(name, left, top);
}

for (const [dir, view] of [['down', 'front'], ['up', 'back'], ['side', 'side']]) {
  const side = dir === 'side', up = dir === 'up';
  const [shadow, legL, legR, ...rest] = animations['idle_' + dir].frames[0].layers;
  const legs = [shadow, legL, legR];
  const torso = rest.find(p => p.part === view + '_torso');
  const head = rest.find(p => p.part === view + '_head');
  // A head is only a striking surface in the active headbutt pose.
  const hitHead = 'hit_' + head.part;
  if (up) fs.copyFileSync(new URL('parts/' + head.part + '.txt', root), new URL('parts/' + hitHead + '.txt', root));
  const guard = side ? [part('side_guard', 28, 25), fist(40, 22)]
    : up ? [part('guard', 36, 23), fist(39, 18)] : [part('guard', 35, 24), fist(34, 22)];
  const far = arm => shade(shift(arm, 1, -3));

  // Keep the part and highlights in Mark's hair in place when he changes hands.
  function upper(arm = guard, alt = false, dx = 0, dy = 0, face = head) {
    const body = shift([torso, face], dx, dy);
    const active = shift(arm, dx, dy), other = shift(guard, dx, dy);
    if (side) {
      if (alt) return [far(active), ...body, ...shift([part('cock', 25, 24), fist(34, 25)], dx, dy)];
      return [far(shift(other, -2, 3)), ...body, ...active];
    }
    const arms = alt ? [mirror(shift(arm, -dx, dy)), ...other] : [mirror(shift(guard, -dx, dy)), ...active];
    return up ? [...arms, ...body] : [...body, ...arms];
  }
  const ready = [...legs, ...upper()];
  animations['block_' + dir] = { loop: true, frames: [frame(ready, 300)] };

  const chamber = side ? [part('cock', 24, 24), fist(31, 24)]
    : up ? [part('guard', 35, 25), fist(39, 22)] : [part('guard', 35, 24), fist(39, 24)];
  const contact = side ? [part('cross', 26, 24), part('hit_cross', 48, 25)]
    : up ? [part('drive_up', 39, 14), part('hit_fist', 39, 9)]
      : [part('drive_down', 37, 23), part('hit_fist', 35, 36)];
  const streak = side ? part('fx_cross', 36, 23) : part('fx_vertical', 48, up ? 12 : 28, up ? 'v' : undefined);
  const recoil = side ? [part('retract', 26, 24), fist(42, 26)]
    : up ? [part('drive_up', 39, 19), fist(39, 15)] : [part('guard', 36, 24), fist(37, 30)];
  for (const alt of [false, true]) {
    attack('punch', dir, [
      [...legs, ...upper(chamber, alt, side ? -2 : 0, up ? 1 : -1)],
      flash => [...legs, ...upper(flash ? [streak, ...contact] : contact, alt, side ? 2 : 0, side ? 0 : up ? -1 : 2)],
      [...legs, ...upper(recoil, alt)], ready,
    ], alt);

    const knee = side ? [part('high_knee', 28, 30), part('boot', 38, 39)]
      : [part('knee', 32, 33), part('boot', 33, 42)];
    const extension = side ? [part('high_kick', 28, 30), part('hit_toe', 51, 28)]
      : up ? [part('extend_up', 34, 26), part('hit_heel', 42, 21)]
        : [part('extend_down', 32, 34), part('hit_sole', 33, 46)];
    function kick(limb, extended = false) {
      if (side) {
        const body = upper(guard, false, extended ? -4 : -1, extended ? 1 : 0);
        return alt ? [shadow, shade(shift(limb, -1, -3)), legR, ...body] : [shadow, legL, ...body, ...limb];
      }
      const foot = alt ? [mirror(limb)] : limb;
      const lean = extended ? 4 : 1;
      const arms = up && extended ? shift(guard, -5, -1) : guard;
      const body = upper(arms, alt, alt ? lean : -lean, extended ? 1 : 0);
      return [shadow, alt ? legR : legL, ...(up ? [...foot, ...body] : [...body, ...foot])];
    }
    attack('kick', dir, [kick(knee), kick(extension, true), kick(shift(knee, 0, 2)), ready], alt);
  }

  function butt(x, y, live = false) {
    const face = { ...head, part: live ? hitHead : head.part };
    const [tilt] = shift([face], x, y);
    const lean = side ? Math.round(x / 3) : 0;
    if (up) return [...legs, part('neck', 28, 20), ...upper(guard, false, 0, live ? -2 : 0, tilt)];
    if (side) {
      const arm = live ? part('trail', 22, 23) : part('side_arm', 26, 23);
      return [...legs, ...shift([torso, arm, tilt], lean, 0)];
    }
    const arms = shift(guard, live ? 2 : 0, 0);
    return [...legs, torso, mirror(arms), ...arms, tilt];
  }
  attack('headbutt', dir, [
    side ? butt(-3, -1) : butt(0, up ? 3 : -2),
    side ? butt(7, 4, true) : butt(0, up ? -3 : 9, true),
    side ? butt(1, 1) : butt(0, up ? -2 : 2), side ? [...legs, ...rest] : ready,
  ]);

  // Spread his arms, catch with open palms, then pulse the hands inwards twice.
  // The overlay sits in front of the captive, who is 18px across or 15px up/down.
  const [windup, catchMs, squeeze, recovery] = ATTACKS.squisher.frames;
  const both = arm => [...arm, mirror(arm)];
  const open = side
    ? [shade([part('cross', 27, 20), part('hit_palm', 47, 16)]), torso, head,
        part('cock', 24, 24), part('hit_palm', 33, 21)]
    : [torso, ...both([part('squeeze_arm', 13, 21, 'v'), part('hit_palm', 12, 16)]), head];
  function palms(press) {
    const n = press ? 2 : 0;
    if (side) return [part('hit_palm', 35+n, 27), part('hit_palm', 56-n, 27, 'h')];
    const y = up ? 13 : 39;
    return both([part('hit_palm', 16+n, y)]);
  }
  function grip(press) {
    const arms = side
      ? [shade([part('cross', 28, 23), part('cross', 38, 25)]), torso, head, part('squeeze_side', 26, 26)]
      : [torso, ...both([part('squeeze_arm', 15, up ? 16 : 26, up ? 'v' : undefined)]), head];
    return [...legs, ...arms, ...palms(press)];
  }
  const pulse = (press) => {
    const arms = side ? [part('squeeze_side', 26, 26)]
      : both([part('squeeze_arm', 15, up ? 16 : 26, up ? 'v' : undefined)]);
    const sparks = side ? [part('fx_press', 38, 25), part('fx_press', 54, 25)]
      : both([part('fx_press', 17, up ? 11 : 37)]);
    return frame([...arms, ...palms(press), ...(press ? sparks : [])], squeeze / 4);
  };
  animations['squisher_' + dir] = { loop: false, frames: [
    frame(ready, windup / 2), frame([...legs, ...open], windup / 2),
    frame(grip(false), catchMs, true), frame(grip(true), squeeze),
    frame(ready, recovery),
  ] };
  animations['grapple_overlay_' + dir] = { loop: true, frames: [pulse(false), pulse(true)] };

  // The KO controller freezes frame four. Reuse the fall in reverse to stand up.
  const fall = (angle, drop) => fallingPose(view, [legL, legR, ...rest], angle, drop);
  const lean = fall(22, 2), folding = fall(58, 6), down = fall(90, 10);
  animations['knockdown_' + dir] = { loop: false, frames: [
    frame([lean], 80), frame([folding], 70), frame([down], 70),
    frame(shift([down], 0, -1), 80), frame([down], 900), frame([lean], 150), frame([...legs, ...rest], 150),
  ] };

  const reaction = (dx, dy, x, y) => [...legs, ...shift(rest.slice(0, -1), dx, dy), ...shift([head], x, y)];
  animations['hurt_' + dir] = { loop: false, frames: [
    frame(reaction(side ? -2 : 0, -1, side ? -4 : 0, -3), 90),
    frame(reaction(0, 0, side ? -2 : 0, -2), 260),
  ] };
  animations['stunned_' + dir] = { loop: true, frames: [
    frame(reaction(0, 0, 1, 1), 220), frame(reaction(0, 0, -1, 2), 220),
  ] };
  animations['grappled_' + dir] = { loop: true, frames: [
    frame(reaction(0, 2, side ? 4 : 0, 7), 180),
  ] };
}

// Keep individual part placements on one line, like the movement frames.
const json = JSON.stringify(sprite, null, 2).replace(/\{\n\s+"part": [^{}]*?(?:"replace": \{[^{}]+\}[^{}]*?)?\}/g,
  entry => JSON.stringify(JSON.parse(entry)));
fs.writeFileSync(file, json + '\n');
