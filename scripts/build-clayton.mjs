// Build Clayton's editable layers from the shared Titus motion rig.
// Run node scripts/build-clayton.mjs from the game root, then pixelforge export clayton.
import fs from 'node:fs';
import path from 'node:path';
import { ATTACKS } from '../src/combat/rules.js';

const source = 'sprites/titus';
const target = 'sprites/clayton';
const size = 64;
const spec = JSON.parse(fs.readFileSync(path.join(source, 'sprite.json'), 'utf8'));
spec.name = 'clayton';
spec.palette = {
  k: '#1c1824', z: '#18142555',
  s: '#edaf7b', S: '#bc7956', a: '#f8c695', e: '#322633',
  b: '#9c623d', B: '#603922', h: '#c18a56',
  g: '#9ba6c6', m: '#727e9f', d: '#505c7c',
  N: '#444e70', P: '#2d3653', Q: '#222943',
  D: '#545665', n: '#262836', t: '#343549',
  W: '#edeff4', w: '#c5ccd9', T: '#8c96af',
};
for (const [name, animation] of Object.entries(spec.animations)) {
  if (name.startsWith('takedown_')) delete spec.animations[name];
  if (name.startsWith('walk_')) animation.fps = 9;
}
delete spec.groups?.Takedown;

// Clayton's higher hairline needs a little more clearance on the front flinch.
spec.animations.hurt_down.frames[0].layers.at(-1).offset = [0, -2];

spec.animations.stunned_up.frames.forEach((frame, index) => {
  frame.layers[frame.layers.length - 1].offset = [0, index];
});

// Seen from behind, the kicking leg points into the scene and is foreshortened.
// The support foot stays planted as Clayton transfers his weight and lowers the kick.
const rearKickUpperBody = [
  'combat_back_other_arm', 'combat_back_guard_arm', 'combat_back_guard_fist', 'back_torso', 'back_head',
];
const rearKickPoses = [
  { legs: ['back_kick_support', 'back_kick_chamber'], lean: [-1, 0] },
  { legs: ['back_kick_support', 'back_kick_extend', 'hit_back_kick'], lean: [-3, 0], tuckGuard: true },
  { legs: ['back_kick_support', 'back_kick_lower'], lean: [-1, 0] },
  { legs: ['back_legs_stand'], lean: [0, 0] },
];
for (const [name, alternate] of [['kick_up', false], ['kick_alt_up', true]]) {
  const flip = from => alternate ? { from, flip: 'h' } : from;
  spec.animations[name].frames.forEach((frame, index) => {
    const { legs, lean: [x, y], tuckGuard } = rearKickPoses[index];
    const upperBody = rearKickUpperBody.map(layer => {
      const arm = layer.startsWith('combat_back_');
      const from = arm ? flip(layer) : layer;
      return tuckGuard && layer.startsWith('combat_back_guard_')
        ? { from, offset: [alternate ? 4 : -4, -2] } : from;
    });
    const lowerBody = index === rearKickPoses.length - 1 ? legs : legs.map(flip);
    frame.layers = ['back_shadow', ...lowerBody, { from: { layers: upperBody }, offset: [alternate ? -x : x, y] }];
  });
}

const grid = () => Array.from({ length: size }, () => Array(size).fill('.'));
const layers = {};
const put = (canvas, x, y, color) => {
  if (canvas[y]?.[x] !== undefined) canvas[y][x] = color;
};
function paint(canvas, x, y, rows) {
  for (const [dy, row] of rows.entries()) {
    for (const [dx, color] of [...row].entries()) {
      if (color !== '.') put(canvas, x + dx, y + dy, color);
    }
  }
}
function band(canvas, x, y, width, color) {
  for (let dx = 0; dx < width; dx++) put(canvas, x + dx, y, color);
}

const heads = {
  front: [23, [
    '.....kk.kkk.kk.....',
    '...kkhbkbBhkBkk....',
    '..khbhhhbhbhbhBk...',
    '.kbbbhBhbBhbBbhBk..',
    '.khbBhbbhbbbhbBBk..',
    'kbhbhbBbhBbhBbBBk..',
    'kbbbbBBbbbBBbbBBk..',
    'kBBbkaaaaaaakBBBk..',
    '.kBksaaassssskBkk..',
    'kSksBBssssBBsSkSk..',
    'kSksWeassWesSSkSk..',
    '.kkssesssseSsskk...',
    '..kasssaSsssSSk....',
    '..kassssSsssSSk....',
    '...kassBssBSSk.....',
    '...kSaaSSSSSSk.....',
    '....kkSSSSkk.......',
  ]],
  back: [24, [
    '.....kk.kkk.kk.....',
    '...kkhbkbBhkBkk....',
    '..khbhhhbhbhbhBk...',
    '.kbbbhBhbBhbBbhBk..',
    '.khbBhbbhbbbhbBBk..',
    'kbhbhbBbhBbhBbBBk..',
    'kbbbbBBbbbBBbbBBk..',
    'kbhhbbhbbbhbbBBBk..',
    'kbbhbbBhbBbbBBBBk..',
    'kSbbBBBBBbBBBBBSk..',
    'kSBBBBbbBBBBBBBSk..',
    '.kkBBBBBBBBBBBkk...',
    '..kBBbBBBBBBBk.....',
    '..kBBBBBBBBBBk.....',
    '...kkSSSSSSkk......',
    '.....kssssSk.......',
    '......kkkk.........',
  ]],
  side: [24, [
    '.....kk.kkk.kk......',
    '...kkhbkbBhkBkk.....',
    '..khbhhhbhbhbhBk....',
    '.kbbbhBhbBhbBbhBk...',
    '.khbBhbbhbbbhbBBBk..',
    'kbhbhbBbhBbhBbBBBk..',
    'kbbbbBBbbbBBbBBkk...',
    'kBBbbbhbbBBskaak....',
    'kBBbBBBBBskasssk....',
    'kBBBBSsBsssaBBsk....',
    'kBBBBSsSsssWessk....',
    '.kBBBSSSsssssssak...',
    '.kBBBBSSssssssssSk..',
    '..kBBBSsssassSSkk...',
    '...kBSSssssBssSk....',
    '....kkSSssssSSk.....',
    '......kkSSSSkk......',
  ]],
};

function headLayer(view) {
  const [left, rows] = heads[view];
  const canvas = grid();
  paint(canvas, left, 4, rows);
  return canvas;
}

function shirt(canvas, view) {
  // Remove the jacket's zipper. Shade the tee and set the small chest print.
  for (const [y, row] of canvas.entries()) {
    for (let x = 0; x < size; x++) {
      if ('wtT'.includes(row[x]) || (view === 'front' && y === 29 && x === 31)) row[x] = 'm';
    }
  }
  if (view === 'front') {
    band(canvas, 24, 26, 16, 'T');
    paint(canvas, 26, 25, ['..www.w.w..', '..w...w.w..', '..www.www..']);
    paint(canvas, 23, 18, ['.kkk.......kkk.', 'kwWWk.....kWWwk', 'kwWWk..k..kWWwk', 'kwWwk.ktk.kwWwk', '.kwk..kkk..kwk.']);
    paint(canvas, 26, 28, ['..d........', '...dd......', '.....ddd...']);
  } else if (view === 'side') {
    paint(canvas, 27, 18, ['kkk.....kkk.', '.wWkk..kwWWk', '..twWkkkwWWk', '....twkkwWwk', '.......kwwk.', '........kk..']);
    paint(canvas, 36, 25, ['ww', 'w.']);
  } else {
    paint(canvas, 25, 18, ['.kk........kk.', 'kwwkkkkkkkkwwk', 'kWwWWWWWWWWwWk', '.kkttttttttkk.']);
  }
}

function recolorArm(canvas, name) {
  const isWalk = !name.startsWith('combat_');
  const far = name.includes('farm') || name.endsWith('_other_arm') || name.startsWith('back_');
  const sidePunch = name === 'combat_side_punch_arm';
  const armTop = canvas.findIndex(row => row.some(color => color !== '.'));
  for (const [y, row] of canvas.entries()) {
    for (const [x, color] of row.entries()) {
      if (!'gmdw'.includes(color)) continue;
      const bare = sidePunch ? x >= 38 : y >= (isWalk ? armTop + 5 : Math.max(23, armTop + 5));
      if (bare) row[x] = color === 'd' || far ? 'S' : color === 'g' ? 'a' : 's';
      else if (color === 'w') row[x] = 'g';
    }
  }
}

function recolorLeg(canvas, name) {
  const sideKick = name === 'combat_side_kick_leg';
  const shorts = { g: 'N', m: 'P', d: 'Q' };
  const skin = { g: 'a', m: 's', d: 'S' };
  for (const [y, row] of canvas.entries()) {
    for (const [x, color] of row.entries()) {
      if (color === 'n' || color === 'D') {
        const below = canvas[y + 1]?.[x];
        row[x] = below === 'k' || below === '.' ? (color === 'D' ? 'w' : 'W') : color;
      } else if (Object.hasOwn(shorts, color)) {
        const pastShorts = sideKick ? x > 36 : y >= 41;
        const pastShin = !sideKick && y >= 47 && !name.includes('raised');
        row[x] = pastShin ? 't' : pastShorts ? skin[color] : shorts[color];
        if (!pastShorts && color === 'g' && (y >= 36 || sideKick)) row[x] = 'T';
      }
    }
  }
  if (name === 'front_legs_stand' || name.startsWith('front_walk_legs')) {
    for (const x of [30, 33]) {
      for (let y = 36; y < 39; y++) {
        if (['P', 'N', 'Q', 'k'].includes(canvas[y][x])) put(canvas, x, y, y === 38 ? 'w' : 'W');
      }
    }
  }
}

function widenStance(canvas) {
  // Open up the stance below the shorts to show two planted sneakers from the front.
  for (let y = 40; y <= 51; y++) {
    const row = [...canvas[y]];
    const step = y < 44 ? 1 : 2;
    for (let x = 0; x < size; x++) {
      const sourceX = x < 32 ? x + step : x - step;
      canvas[y][x] = (sourceX < 32) === (x < 32) ? row[sourceX] : '.';
    }
  }
}

function usedLayers() {
  const names = new Set();
  function collect(frame) {
    if (typeof frame === 'string') {
      names.add(frame);
      return;
    }
    if (frame.from) collect(frame.from);
    for (const layer of frame.layers ?? []) collect(layer);
  }
  for (const animation of Object.values(spec.animations)) animation.frames.forEach(collect);
  return names;
}

const rearKickArt = {
  back_kick_chamber: [32, 31, [
    'kkkkkkk...', 'kNNPPQk...', 'kNNPPQkk..', 'kPNPPPQk..',
    '.kNPPPQk..', '.kTPPPQk..', '..ksssSk..', '..ksssSk..',
    '...kssSk..', '...ktttk..', '...kDnnk..', '...kwwwk..',
    '....kkk...',
  ]],
  back_kick_extend: [33, 25, [
    '.....kkkk...', '....kttttk..', '....ksssSk..', '....ksssSk..',
    '...ksssSk...', '...ksssSk...', '..kNPPQk....', '..kNPPQk....',
    '.kNPPPQk....', '.kNPPPQk....', 'kNPPPQk.....', 'kPPQQk......',
    '.kkkk.......',
  ]],
  hit_back_kick: [38, 23, [
    '..kkkk.', '.knnDnk', '.knnDnk', 'knnnDk.', 'kwWWWk.', '.kkkk..',
  ]],
  back_kick_lower: [32, 31, [
    'kkkkkkk...', 'kNNPPQk...', 'kNNPPQkk..', 'kPNPPPQk..',
    '.kNPPPQk..', '.kTPPPQk..', '.kPPPPQk..', '..ksssSk..',
    '..ksssSk..', '..ksssSk..', '...kssSk..', '...ktttk..',
    '...ktttk..', '...kDnnnk.', '...kWWWWk.', '....kkkk..',
  ]],
};
const names = usedLayers();
for (const name of names) {
  if (Object.hasOwn(rearKickArt, name) || name === 'back_kick_support') continue;
  const head = name.match(/^(?:(front|back|side)_head|hit_(front|back|side)_headbutt)$/);
  if (head) {
    layers[name] = headLayer(head[1] ?? head[2]);
    continue;
  }
  if (name.includes('takedown_fall') || name.startsWith('takedown_on_back')) continue;
  const canvas = fs.readFileSync(path.join(source, 'frames', name + '.txt'), 'utf8')
    .trimEnd().split(/\r?\n/).map(row => [...row]);
  if (name.endsWith('_torso')) shirt(canvas, name.split('_')[0]);
  else if (name.includes('_arm')) recolorArm(canvas, name);
  else if (/_(legs?|shoe|kick)(?:_|$)/.test(name)) {
    recolorLeg(canvas, name);
    if (/^(front|back)_legs_stand$/.test(name)) widenStance(canvas);
  }
  layers[name] = canvas;
}

// Extend the legs by two rows inside the existing canvas. Keep footfall and shadow
// on the original 32,52 anchor, including during each walk cycle.
for (const [name, canvas] of Object.entries(layers)) {
  if (name.endsWith('_shadow')) continue;
  const taller = grid();
  for (const [y, row] of canvas.entries()) {
    const outputY = y - Number(y <= 42) - Number(y <= 38);
    if (outputY >= 0) taller[outputY] = [...row];
    if (y === 38 || y === 42) taller[outputY + 1] = [...row];
  }
  layers[name] = taller;
}

// These poses are drawn on Clayton's finished canvas. Use the idle left leg
// so the planted shoe stays in the same place even when the kick ends.
layers.back_kick_support = layers.back_legs_stand.map(row =>
  row.map((color, x) => x < 32 ? color : '.'));
for (const [name, [x, y, rows]] of Object.entries(rearKickArt)) {
  const canvas = grid();
  paint(canvas, x, y, rows);
  layers[name] = canvas;
}

function standing(view) {
  const result = grid();
  const arm = view === 'side' ? 'arm' : 'arms';
  const order = view === 'back' ? [arm, 'torso', 'head'] : ['torso', arm, 'head'];
  for (const part of ['legs_stand', ...order]) {
    layers[view + '_' + part].forEach((row, y) => paint(result, 0, y, [row]));
  }
  return result;
}

// A red palette with separate values for the outline, clothes, skin and headphones.
// The same swap also works on the walk poses so the cue reads in motion.
Object.assign(spec.palette, {
  j: '#301724', J: '#4b1b30', u: '#6b253d', U: '#98394e',
  r: '#c15565', R: '#e17661', A: '#ff9b80', I: '#ffcfbd',
});
const enragedColors = {
  k: 'j', e: 'J', n: 'J', t: 'J', Q: 'J', B: 'u', P: 'u', d: 'u',
  N: 'U', D: 'U', m: 'U', b: 'U', h: 'r', g: 'r', T: 'r',
  S: 'r', s: 'R', a: 'A', w: 'A', W: 'I',
};

function armStroke(canvas, start, end, radius, color) {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  for (let y = Math.floor(Math.min(start[1], end[1]) - radius); y <= Math.ceil(Math.max(start[1], end[1]) + radius); y++) {
    for (let x = Math.floor(Math.min(start[0], end[0]) - radius); x <= Math.ceil(Math.max(start[0], end[0]) + radius); x++) {
      const along = ((x - start[0]) * dx + (y - start[1]) * dy) / (dx * dx + dy * dy);
      const t = Math.max(0, Math.min(1, along));
      if (Math.hypot(x - start[0] - t * dx, y - start[1] - t * dy) <= radius) put(canvas, x, y, color);
    }
  }
}

function tapArm(shoulder, elbow, fingers, shaded) {
  const canvas = grid();
  const cuff = [
    Math.round((shoulder[0] + elbow[0]) / 2),
    Math.round((shoulder[1] + elbow[1]) / 2),
  ];
  armStroke(canvas, shoulder, elbow, 3.6, 'k');
  armStroke(canvas, elbow, fingers, 2.6, 'k');
  armStroke(canvas, shoulder, elbow, 2.6, 'S');
  armStroke(canvas, elbow, fingers, 1.6, shaded ? 'S' : 's');
  armStroke(canvas, shoulder, cuff, 3.2, 'k');
  armStroke(canvas, shoulder, cuff, 2.2, shaded ? 'd' : 'm');
  put(canvas, shoulder[0] - 1, shoulder[1] - 1, 'g');
  put(canvas, fingers[0], fingers[1] - 1, 'a');
  return canvas;
}

const tapPoses = {
  down: { view: 'front', shoulder: [19, 21], lift: [[16, 29], [24, 24]], tap: [[16, 25], [24, 17]], sparks: [[20, 16], [22, 12], [25, 13]] },
  up: { view: 'back', shoulder: [44, 21], lift: [[47, 29], [40, 24]], tap: [[47, 25], [39, 17]], sparks: [[43, 16], [41, 12], [38, 13]] },
  side: { view: 'side', shoulder: [30, 22], lift: [[35, 28], [39, 24]], tap: [[34, 26], [36, 19]], sparks: [[39, 18], [40, 17], [41, 16]] },
};
const [tapWindup, tapFlash, tapLower, tapSettle] = ATTACKS.enraged.frames;
const liftTime = 120;
spec.groups ??= {};
spec.groups.Enraged = ['enraged_activate_*', 'enraged_walk_*'];
for (const [facing, pose] of Object.entries(tapPoses)) {
  const { view, shoulder, lift, tap, sparks } = pose;
  const rest = view + '_enraged_rest_arm';
  const raised = view + '_enraged_raise_arm';
  const contact = view + '_enraged_tap_arm';
  const spark = 'fx_' + view + '_enraged_tap';
  const base = [view + '_shadow', view + '_legs_stand', view + '_torso', view + '_head'];
  if (view !== 'side') {
    layers[rest] = layers[view + '_arms'].map(row =>
      row.map((color, x) => (view === 'front' ? x >= 32 : x < 32) ? color : '.'));
    base.splice(view === 'back' ? 2 : 3, 0, rest);
  }
  layers[raised] = tapArm(shoulder, ...lift, view === 'back');
  layers[contact] = tapArm(shoulder, ...tap, view === 'back');
  layers[spark] = grid();
  for (const [index, [x, y]] of sparks.entries()) put(layers[spark], x, y, index === 0 ? 'I' : 'A');
  const idle = spec.animations['idle_' + facing].frames[0].layers;
  spec.animations['enraged_activate_' + facing] = { loop: false, frames: [
    { layers: [...base, raised], duration: liftTime },
    { layers: [...base, contact], duration: tapWindup - liftTime },
    { layers: [...base, contact, spark], replace: enragedColors, duration: tapFlash },
    { layers: [...base, raised], replace: enragedColors, duration: tapLower },
    { layers: idle, replace: enragedColors, duration: tapSettle },
  ] };
  const walk = spec.animations['walk_' + facing];
  spec.animations['enraged_walk_' + facing] = {
    ...walk,
    frames: walk.frames.map(frame => ({ ...frame, replace: enragedColors })),
  };
}

function sample(canvas, inverse) {
  return Array.from({ length: size }, (_, y) => Array.from({ length: size }, (_, x) => {
    const [sx, sy] = inverse(x, y);
    return canvas[Math.round(sy)]?.[Math.round(sx)] ?? '.';
  }));
}

for (const view of ['front', 'back', 'side']) {
  const upright = standing(view);
  for (const [pose, amount] of [['lean', 0.4], ['collapse', 0.9]]) {
    const angle = amount * Math.PI / 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    layers['combat_' + view + '_takedown_fall_' + pose] = sample(upright, (x, y) => {
      if (view !== 'side') return [x, 52 + (y - 52) / (1 - amount * (view === 'back' ? 0.8 : 0.6))];
      return [32 + (x - 32) * cos - (y - 36) * sin, 29 + (x - 32) * sin + (y - 36) * cos];
    });
  }
}
const front = standing('front');
layers.takedown_on_back = sample(front, (x, y) => [64 - x, 28 - (y - 29) / 0.84]);
layers.takedown_on_back_down = sample(front, (x, y) => [x, 28 + (y - 34) / 0.84]);
layers.takedown_on_back_side = sample(layers.takedown_on_back, (x, y) => [y, 63 - x]);

fs.mkdirSync(path.join(target, 'frames'), { recursive: true });
const allNames = usedLayers();
for (const name of allNames) {
  const canvas = layers[name];
  fs.writeFileSync(path.join(target, 'frames', name + '.txt'), canvas.map(row => row.join('')).join('\n') + '\n');
}
fs.writeFileSync(path.join(target, 'sprite.json'), JSON.stringify(spec, null, 2) + '\n');
console.log('Clayton: ' + allNames.size + ' editable layers across ' + Object.keys(spec.animations).length + ' animations.');
