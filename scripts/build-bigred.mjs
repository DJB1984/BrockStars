// Build Big Red's editable PixelForge layers from the standard Titus motion rig.
import fs from 'node:fs';
import path from 'node:path';
import { ATTACKS } from '../src/combat/rules.js';

const source = 'sprites/titus';
const target = 'sprites/bigred';
const size = 64;
const spec = JSON.parse(fs.readFileSync(path.join(source, 'sprite.json'), 'utf8'));
spec.name = 'bigred';
spec.class = 'tall_topdown';
spec.palette = {
  k: '#1c1720', z: '#18142555',
  s: '#efb18a', S: '#be785c', a: '#f9c49a', e: '#783c32',
  b: '#a7431b', B: '#67281a', h: '#cd6026', H: '#ef8536',
  l: '#142239', L: '#204974', i: '#3484b1', I: '#aadbef',
  g: '#6f6940', m: '#514d31', d: '#353425', w: '#867e51',
  t: '#9f977a', T: '#29291f', n: '#252329', D: '#51494a',
  c: '#c49a63', C: '#a67b4b', q: '#765339', W: '#fff0d7',
  f: '#c49a6370', F: '#c49a6335',
};
for (const name of Object.keys(spec.animations)) {
  if (name.startsWith('takedown_')) delete spec.animations[name];
}
delete spec.groups.Takedown;

const heads = {
  front: [
    '.......kkk..kk......',
    '....kkkhhhkkhhk.....',
    '...kbhhHHhhhbhhk....',
    '..khHhhbbbHHhbhhk...',
    '.kbhhhbhhhbbhHhBkk..',
    'kbhhBhhbhhBbbhhBBk..',
    '.kbbhhBBhhBbhhBBk...',
    '.kBBhBaaBbaabBBBk...',
    '.kBSBaaasssaasBBk...',
    '.kSkkllllkllllkkSk..',
    '.kSklIiLLkIiLlkSk...',
    '..kskLiLlkLiLlkSk...',
    '..kasskksskksSSk....',
    '...kasssaSSssSk.....',
    '...kassWeWssSSk.....',
    '....kasssssSSk......',
    '.....kkSSSSkk.......',
  ],
  back: [
    '.......kkk..kk......',
    '....kkkhhhkkhhk.....',
    '...kbhhHHhhhbhhk....',
    '..khHhhbbbHHhbhhk...',
    '.kbhhhbhhhbbhHhBkk..',
    'kbhhBhhbhhBbbhhBBk..',
    '.kbbhhBBhhBbhhBBk...',
    '.khBhbbbhhhbbbBBk...',
    '.kbbhhBBbbhBBbBBk...',
    '.kSbhbBBhbbBbbBSk...',
    '.kSBBbBbbbBBBBBSk...',
    '..kBBBBbhBBBBBBk....',
    '..kBBbbBBBBBBBk.....',
    '...kBBBBBBBBBk......',
    '....kkSSSSSkk.......',
    '.....kssssSk........',
    '......kkkkk.........',
  ],
  side: [
    '.......kkk..kk......',
    '....kkkhhhkkhhk.....',
    '...kbhhHHhhhbhhk....',
    '..khHhhbbbHHhbhhk...',
    '.kbhhhbhhhbbhHhBkk..',
    'kbhhBhhbhhBbbhhBBk..',
    '.kbbhhBBhhBbhhBBk...',
    '.kBhhbBbbBbaahBkk...',
    '.kBBbbBBSsaaassk....',
    '.kBBBBBSkllllllkk...',
    '..kBBSsskkkIiLLlk...',
    '..kBBSaSSskLiLlk....',
    '...kBBSSsssskkask...',
    '...kBBSSsassssSk....',
    '....kBSSssseWWk.....',
    '.....kSSssssSSk.....',
    '......kkSSSSkk......',
  ],
};

const grid = () => Array.from({ length: size }, () => Array(size).fill('.'));
const put = (canvas, x, y, color) => {
  if (canvas[y]?.[x] !== undefined) canvas[y][x] = color;
};
function head(view) {
  const canvas = grid();
  const left = view === 'side' ? 24 : 23;
  heads[view].forEach((row, y) => [...row].forEach((color, x) => put(canvas, x + left, y + 4, color)));
  return canvas;
}

function paintRows(canvas, left, top, rows) {
  rows.forEach((row, y) => [...row].forEach((color, x) => put(canvas, x + left, y + top, color)));
  return canvas;
}

const sidePullover = [
  '....kkkkkkkk........',
  '..kkddgggwwwk.......',
  '.kdggmmmmmmwtk......',
  '.kdggmmmmmmmtk......',
  'kdgggmmmmmmmmtk.....',
  'kdggmmmmmmmmmmmk....',
  'kdggmmmmmmmmmmgk....',
  'kdggmmmmmmmmmmgmk...',
  'kdggmmmmmmmmmmgmk...',
  'kdgmmmmmmmmmmgmmmk..',
  'kdgmmmmmmmmmmgmmmk..',
  'kdgmmmmmmmmmmgmmmk..',
  '.kdmmmmmmmmmmgmmmk..',
  '.kdmmmmmmddmmmmmdk..',
  '.kdmmmmmddmmmmmdk...',
  '.kdmmmmddddmmmddk...',
  '..kddddddddddddk....',
  '...kkkkkkkkkkkk.....',
];

function buildBodyLayer(name) {
  const sourceGrid = fs.readFileSync(path.join(source, 'frames', name + '.txt'), 'utf8')
    .trimEnd().split(/\r?\n/);
  const canvas = grid();
  const pants = /_(legs?|shoe|kick)(?:_|$)/.test(name);
  const torso = name.endsWith('_torso');
  const width = name.endsWith('_shadow') ? 1.05 : pants ? 0.98 : 0.91;
  for (const [y, row] of sourceGrid.entries()) {
    for (const [x, original] of [...row].entries()) {
      let color = original;
      if (pants) color = ({ g: 'c', m: 'C', d: 'q', w: 'c' })[color] ?? color;
      // Keep the short zipper at the collar and close the remainder of the pullover.
      if (torso && y >= 27) color = ({ w: 'g', t: 'm', T: 'd' })[color] ?? color;
      if (color === '.') continue;
      const left = Math.round(32 + (x - 32) * width);
      const right = Math.round(32 + (x + 1 - 32) * width);
      for (let px = left; px < right; px++) put(canvas, px, y, color);
    }
  }
  if (/^(front|back)_legs_stand$/.test(name)) {
    for (let y = 39; y <= 51; y++) {
      const row = [...canvas[y]];
      const spread = y >= 44 ? 2 : 1;
      for (let x = 0; x < size; x++) {
        const originalX = x < 32 ? x + spread : x - spread;
        canvas[y][x] = (originalX < 32) === (x < 32) ? row[originalX] : '.';
      }
    }
    for (const [x, y] of [[26, 43], [25, 44], [25, 45], [38, 44], [39, 45], [38, 47]]) {
      if ('cC'.includes(canvas[y][x])) put(canvas, x, y, 'q');
    }
  }
  if (name === 'side_torso') {
    return paintRows(grid(), 25, 18, sidePullover.map(row => row.slice(0, 13) + row.slice(15)));
  }
  return canvas;
}

const usedLayers = new Set();
function collect(entry) {
  if (typeof entry === 'string') {
    usedLayers.add(entry);
    return;
  }
  if (entry.from) collect(entry.from);
  for (const layer of entry.layers ?? []) collect(layer);
}
for (const animation of Object.values(spec.animations)) animation.frames.forEach(collect);

const layers = new Map();
for (const name of usedLayers) {
  const headMatch = /^(?:(front|back|side)_head|hit_(front|back|side)_headbutt)$/.exec(name);
  if (headMatch) layers.set(name, head(headMatch[1] ?? headMatch[2]));
  else if (!name.includes('takedown_fall') && !name.startsWith('takedown_on_back')) {
    layers.set(name, buildBodyLayer(name));
  }
}

function standing(view) {
  const canvas = grid();
  const arms = view === 'side' ? 'arm' : 'arms';
  const upper = view === 'back' ? [arms, 'torso'] : ['torso', arms];
  for (const part of ['legs_stand', ...upper, 'head']) {
    layers.get(view + '_' + part).forEach((row, y) => row.forEach((color, x) => {
      if (color !== '.') put(canvas, x, y, color);
    }));
  }
  return canvas;
}

function pose(canvas, inverse) {
  return grid().map((row, y) => row.map((_, x) => {
    const [sx, sy] = inverse(x, y);
    return canvas[Math.round(sy)]?.[Math.round(sx)] ?? '.';
  }));
}

for (const view of ['front', 'back', 'side']) {
  const upright = standing(view);
  for (const [name, amount] of [['lean', 0.4], ['collapse', 0.9]]) {
    const angle = amount * Math.PI / 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    layers.set('combat_' + view + '_takedown_fall_' + name, pose(upright, (x, y) => (
      view === 'side'
        ? [32 + (x - 32) * cos - (y - 36) * sin, 29 + (x - 32) * sin + (y - 36) * cos]
        : [x, 52 + (y - 52) / (1 - amount * (view === 'back' ? 0.8 : 0.6))]
    )));
  }
}
const front = standing('front');
const onBack = pose(front, (x, y) => [64 - x, 28 - (y - 29) / 0.84]);
layers.set('takedown_on_back', onBack);
layers.set('takedown_on_back_down', pose(front, (x, y) => [x, 28 + (y - 34) / 0.84]));
layers.set('takedown_on_back_side', pose(onBack, (x, y) => [y, 63 - x]));

const [windup, dash, recovery, settle] = ATTACKS.sprintSlam.frames;
spec.groups['Sprint Slam'] = ['sprintSlam_*'];
for (const [direction, view] of [['down', 'front'], ['up', 'back'], ['side', 'side']]) {
  const idle = spec.animations['idle_' + direction].frames[0].layers;
  const guard = spec.animations['block_' + direction].frames[0].layers;
  const stride = spec.animations['walk_' + direction].frames;
  const dust = 'fx_' + view + '_slam_dust';
  const prints = {
    down: [24, 42, ['...F......F...', '.Ff..F..F..fF.', 'F......F....F.']],
    up: [23, 51, ['.Ff..F....FfF.', 'F.......F.....']],
    side: [12, 49, ['.FF..FF.....', 'F...FfffF...', '.......FF...']],
  };
  layers.set(dust, paintRows(grid(), ...prints[direction]));
  usedLayers.add(dust);
  const torso = view + '_torso';
  const contact = 'hit_' + view + '_slam_torso';
  layers.set(contact, layers.get(torso));
  usedLayers.add(contact);
  const contactLayers = names => names.map(name => name === torso ? contact : name);
  const sprint = (index, lean, duration) => {
    const [shadow, legs, upper] = stride[index].layers;
    return { layers: [shadow, dust, legs, { layers: contactLayers(upper.layers), offset: lean }], duration, active: true };
  };
  const lean = direction === 'side' ? [5, 2] : [0, direction === 'up' ? -4 : 4];
  const shoulder = direction === 'side' ? [6, 3] : [direction === 'up' ? -2 : 2, direction === 'up' ? -4 : 4];
  const [shadow, legs, { layers: upper }] = guard;
  let slam = contactLayers(upper);
  if (direction === 'side') {
    const arm = 'hit_side_slam_shoulder';
    layers.set(arm, paintRows(grid(), 29, 21, [
      '...kkkk.....', '..kgmmmk....', '.kggmmmkk...',
      '.kgmmmmmkk..', '.kgmmmmdssk.', '..kdmmmdSSk.',
      '...kddddkk..', '....kkkk....',
    ]));
    usedLayers.add(arm);
    slam = [...slam.filter(name => name !== 'combat_side_guard_fist' && name !== 'combat_side_guard_arm'), arm];
  }
  spec.animations['sprintSlam_' + direction] = { loop: false, frames: [
    { layers: [shadow, legs, { layers: upper, offset: direction === 'side' ? [-2, 3] : [0, 3] }], duration: windup },
    sprint(0, lean, 55),
    sprint(2, lean, 55),
    { layers: [shadow, dust, stride[2].layers[1], { layers: slam, offset: shoulder }], duration: dash - 110, active: true },
    { layers: guard, duration: recovery },
    { layers: idle, duration: settle },
  ] };
}

// Match James's height and foot anchor, stretching the legs more than the torso.
function tallY(y) {
  if (y <= 24) return y + 6;
  if (y <= 40) return 30 + (y - 24) * 1.25;
  if (y <= 52) return 50 + (y - 40) * 1.5;
  return y + 16;
}

fs.mkdirSync(path.join(target, 'frames'), { recursive: true });
for (const name of usedLayers) {
  const rows = Array(80).fill('.'.repeat(size));
  layers.get(name).forEach((row, y) => rows.fill(row.join(''), Math.round(tallY(y)), Math.round(tallY(y + 1))));
  fs.writeFileSync(path.join(target, 'frames', name + '.txt'), rows.join('\n') + '\n');
}
fs.writeFileSync(path.join(target, 'sprite.json'), JSON.stringify(spec, null, 2) + '\n');
console.log('Big Red: ' + usedLayers.size + ' editable layers across ' + Object.keys(spec.animations).length + ' animations.');
