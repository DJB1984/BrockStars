// Build Clayton's editable layers from the shared Titus motion rig.
// Run node scripts/build-clayton.mjs from the game root, then pixelforge export clayton.
import fs from 'node:fs';
import path from 'node:path';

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
  { legs: ['back_kick_support', 'back_kick_extend', 'hit_back_kick'], lean: [-3, -1], tuckGuard: true },
  { legs: ['back_kick_support', 'back_kick_lower'], lean: [-1, 0] },
  { legs: ['back_legs_stand'], lean: [0, 0] },
];
spec.animations.kick_up.frames.forEach((frame, index) => {
  const { legs, lean, tuckGuard } = rearKickPoses[index];
  const upperBody = tuckGuard ? rearKickUpperBody.map(layer =>
    layer.startsWith('combat_back_guard_') ? { from: layer, offset: [-3, -2] } : layer
  ) : rearKickUpperBody;
  frame.layers = ['back_shadow', ...legs, { from: { layers: upperBody }, offset: lean }];
});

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
  back_kick_extend: [32, 24, [
    '........kkkk..', '........kttk..', '.......ksssSk.', '.......ksssSk.',
    '......ksssSk..', '.....ksssSSk..', '.....ksssSk...', '....kNPPQk....',
    '...kNPPPQk....', '..kNPPPQk.....', '.kNPPPQk......', 'kNPPPQk.......',
    'kPPQQk........', '.kkkk.........',
  ]],
  hit_back_kick: [40, 20, [
    '..kkkk..', '.knnnDk.', '.knnDDk.', 'knnnnDk.', 'kwWWWk..', '.kkkk...',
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
for (const name of names) {
  const canvas = layers[name];
  fs.writeFileSync(path.join(target, 'frames', name + '.txt'), canvas.map(row => row.join('')).join('\n') + '\n');
}
fs.writeFileSync(path.join(target, 'sprite.json'), JSON.stringify(spec, null, 2) + '\n');
console.log('Clayton: ' + names.size + ' editable layers across ' + Object.keys(spec.animations).length + ' animations.');
