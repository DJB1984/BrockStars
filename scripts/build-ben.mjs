// Draw Big Ben on the shared top-down movement and combat poses.
import fs from 'node:fs';
import { ATTACKS } from '../src/combat/rules.js';

const source = new URL('../sprites/titus/', import.meta.url);
const target = new URL('../sprites/ben/', import.meta.url);
const size = 64;
const spec = JSON.parse(fs.readFileSync(new URL('sprite.json', source), 'utf8'));
spec.name = 'ben';
spec.palette = {
  k: '#211b25', z: '#18142555',
  s: '#f0b185', S: '#ba785f', a: '#ffd0a3',
  b: '#99512e', B: '#633622', h: '#c77940',
  c: '#384b74', C: '#576e9a', v: '#27344f',
  g: '#b38c76', m: '#98725f', d: '#755446', w: '#cfaa90',
  j: '#53505b', J: '#64616b', l: '#3f3b47',
  n: '#d8bfac', D: '#f1dfc9', t: '#a99387',
  f: '#e9c8a77a',
  o: '#c3cbd2', O: '#edf2f4', r: '#bc263b',
  i: '#267af34d', I: '#299aff9a', W: '#80d8ffe6',
};
delete spec.groups.Takedown;
for (const name of Object.keys(spec.animations)) {
  if (name.startsWith('takedown_')) delete spec.animations[name];
}

const heads = {
  front: [22, 10, [
    '......kkkkkkkk......',
    '....kkCCCCcccckk....',
    '...kCCCCcccccvcvk...',
    '..kCCCcccvvvcccvvk..',
    '..kCCccvkhhhkvvvvk..',
    '..kCccvkhhbbBkvvvk..',
    '..kccvvCCCCCCvvvvk..',
    '.kbkvaaaaaaaaaavkbk.',
    'kbhkassssssssskhhBbk',
    'kBskkkkkkkkkkkkksBbk',
    '.kSkDkskaskkDskkSBk.',
    '.kBkhsskasksskhhBBk.',
    '..kbhkkhhShkkhbbBk..',
    '..kbhhhbBssBhhbbBk..',
    '...kbhhhhbbhbbBBk...',
    '....kkbbhbbbBBkk....',
    '......kkkkkkkk......',
  ]],
  back: [22, 10, [
    '......kkkkkkkk......',
    '....kkCCCCcccckk....',
    '...kCCCCccccccvvk...',
    '..kCCCcccvcccccvvk..',
    '..kCCcccvccccccvvk..',
    '..kCcccvccccccvvvk..',
    '..kccccccccccvvvvk..',
    '..kcccvvvvvvvvvvvk..',
    '.kbkkcccccccccckkbk.',
    '.kSkkkCCCCcccvkkkSk.',
    '.kSbkkkcccccckkkBSk.',
    '..kBhBkkkkkkBBbBBk..',
    '..kBhhhbbbbbbbbBBk..',
    '...kBbbbbbbbbbBBk...',
    '....kkBBBBBBBBkk....',
    '......kSSSSSSk......',
    '.......kkkkkk.......',
  ]],
  side: [20, 10, [
    '........kkkkkkk........',
    '......kkCCCCccckk......',
    '.....kCCCCcccccvvk.....',
    '....kCCCccccccccvvk....',
    '....kCCcvcccccccvvk....',
    '....kCcvcccvvccccvk....',
    '...kkcccvvvvCCCCvvk....',
    '.kkCCcvvvvbbbaassak....',
    'kccccvvvvbhbsaaaassk...',
    '.kkkkkkkkbksSkkkkkkkk..',
    '.....kbBhkSSksDskSsk...',
    '.....kBBbksSbksskSsak..',
    '......kBBbBbhhhhkhSsk..',
    '.......kBBbhhhhbssBk...',
    '........kBBbhhhbbBk....',
    '.........kkBBBBBBk.....',
    '...........kkkkkk......',
  ]],
};

const torsos = {
  front: [18, 23, [
    '......kkkkkkkkkkkkkkkk......',
    '....kkgggmmddddddmmggmkk....',
    '...kgggwwgggmmmmmmggmmdmk...',
    '..kggwgggggggggggmmmmmmddk..',
    '..kgggggggggggggggmmmmdddk..',
    '..kgmgggggggggggmmmmmmmmdk..',
    '..kgmgggggggggggmmmmmmdmdk..',
    '.kgmgggmgmmmmmmgmmmmmmmmddk.',
    '.kgmggmggggggggmmmmmmmmdddk.',
    '.kgmggggggggggggmmmmmmmdddk.',
    '.kgmggggggggggggmmmmmmmdddk.',
    '.kmmgggggggggmmmmmmmmmddddk.',
    '..kmmmmgggmmmmmmmmmmmmdddk..',
    '..kdmmmmmmmmmmmmmmmmdddddk..',
    '...kkddmmmmmmmmmmmddddkk....',
    '.....kkmmddddddddddmkk......',
    '.......kkkkkkkkkkkk.........',
  ]],
  back: [18, 23, [
    '......kkkkkkkkkkkkkkkk......',
    '....kkgggmmddddddmmggmkk....',
    '...kgggggmmmmmmmmgggmmdmk...',
    '..kgggggggggggggmmmmmmmddk..',
    '..kggggggggggggggmmmmmmddk..',
    '..kgmgggggggggmmmmmmmmdddk..',
    '..kgmgggggggggmmmmmmmmdddk..',
    '.kgmmgggggggggmmmmmmmmmmddk.',
    '.kgmggggggggggmmmmmmmmmmddk.',
    '.kgmggggggggggmmmmmmmmddddk.',
    '.kgmggggggggggmmmmmmmmddddk.',
    '.kmmgggggggggmmmmmmmmmddddk.',
    '..kmmgggggmmmmmmmmmmddmmkk..',
    '..kdmmmmmmmmmmmmmmmmdddddk..',
    '...kkddmmmmmmmmmmmddddkk....',
    '.....kkmmddddddddddmkk......',
    '.......kkkkkkkkkkkk.........',
  ]],
  side: [22, 23, [
    '....kkkkkkkkkkkk.......',
    '..kkdmmmmmggggddkk.....',
    '.kddmmggggggggggmdk....',
    'kddmgggmmggggggggmdk...',
    'kddmgggmmmmgggggggmk...',
    'kddmggggmmggggggggmdk..',
    'kddmmmmmmggggggggggmdk.',
    'kddmmmmmmmgggggggggmdk.',
    'kddmmmmmmmmgggggggggmdk',
    'kddmmmmmmmmggggggggmmdk',
    'kddmmmmmmmggggggggmmddk',
    '.kdmmmmmmmmgggggmmmmddk',
    '.kddmmmmmmggggmmmmddddk',
    '..kdmmmmmmmmmmmmmdddkk.',
    '..kddddmmmmmmddddddk...',
    '...kkmdddddddddmmkk....',
    '.....kkkkkkkkkkkk......',
  ]],
};

const grid = () => Array.from({ length: size }, () => Array(size).fill('.'));

function paint(canvas, left, top, rows) {
  for (const [dy, row] of rows.entries()) {
    for (const [dx, color] of [...row].entries()) {
      const x = left + dx, y = top + dy;
      if (color !== '.' && canvas[y]?.[x] !== undefined) canvas[y][x] = color;
    }
  }
  return canvas;
}

function sourceLayer(name) {
  const rows = fs.readFileSync(new URL('frames/' + name + '.txt', source), 'utf8');
  return rows.trimEnd().split(/\r?\n/);
}

const frontLeg = [
  '..kkkkkk..',
  '.kJJjjjlk.',
  '.kJJjjjlk.',
  '.kJjjjjlk.',
  '.kJjjjjlk.',
  '.kjjjjllk.',
  '.kllllllk.',
  '..kassSk..',
  '..ksssSk..',
  '..ksssSk..',
  '..kDDDtk..',
  '..kDDntk..',
  '..kntktk..',
  '.kDDnnDDk.',
  '.kDnnnnntk',
  '..kkkkkkk.',
];

const sideLeg = [
  '..kkkkkk....',
  '.kJJjjjlk...',
  '.kJJjjjlk...',
  '.kJJjjjlk...',
  '.kJjjjjlk...',
  '.kjjjjllk...',
  '.kllllllk...',
  '..ksssSk....',
  '..ksssSk....',
  '..ksssSk....',
  '..kDDDDk....',
  '..ktnDDk....',
  '..ktnnDnk...',
  '..kttknDnkk.',
  '..kDnnnnnntk',
  '...kkkkkkkk.',
];

function legs(view, left, right) {
  const canvas = grid();
  const art = view === 'side' ? sideLeg : frontLeg;
  const shaded = { J: 'j', j: 'l', a: 's', s: 'S', D: 'n', n: 't' };
  const pair = [left, right].filter(Boolean);
  if (view !== 'side') pair.sort((a, b) => a[1] - b[1] || b[0] - a[0]);
  for (const [index, [x, y]] of pair.entries()) {
    const far = pair.length === 2 && index === 0;
    const rows = far ? art.map(row => row.replace(/[JjasDn]/g, color => shaded[color])) : art;
    paint(canvas, x, 36 + y, rows);
  }
  return canvas;
}

function sleeves(name, rows) {
  const canvas = grid();
  const vertical = /front|back/.test(name);
  const resting = /^(front|back)_(?:walk_)?arms/.test(name);
  for (const [y, row] of rows.entries()) {
    for (const [x, color] of [...row].entries()) {
      if (color === '.') continue;
      const inset = resting ? (y <= 22 ? 0 : 1) : 2;
      const dx = vertical ? (x < 32 ? -inset : inset) : 0;
      let shade = color;
      if (name.startsWith('fx_')) shade = 'f';
      if (name.includes('_farm_')) shade = { t: 'd', d: 'm' }[color] ?? color;
      if (resting && y === 31 && 'gm'.includes(color)) shade = 'd';
      canvas[y + 5][x + dx] = shade;
    }
  }
  return canvas;
}

function shorts(name, rows) {
  const canvas = grid();
  const vertical = /front|back/.test(name);
  const sideKick = /side_kick/.test(name);
  const backKick = /back_kick/.test(name);
  for (const [y, row] of rows.entries()) {
    for (const [x, color] of [...row].entries()) {
      if (color === '.') continue;
      const dx = vertical ? (x < 32 ? -2 : 2) : 0;
      let shade = { g: 'J', m: 'j', d: 'l' }[color] ?? color;
      if ('gmd'.includes(color)) {
        const shin = sideKick ? x >= 39 : backKick ? y <= 34 : name.includes('kick') ? y >= 45
          : name.includes('back') ? y >= 36 : name.includes('side') ? x >= 36 : y >= 42;
        if (shin) shade = color === 'd' ? 'S' : 's';
        if (shin && (sideKick ? x >= 43 : backKick ? y <= 30 : name.includes('kick') && y >= 50)) {
          shade = color === 'd' ? 't' : 'D';
        }
      }
      canvas[y][x + dx] = shade;
    }
  }
  return canvas;
}

const layers = new Map();
for (const [view, head] of Object.entries(heads)) {
  const art = paint(grid(), ...head);
  layers.set(view + '_head', art);
  layers.set('hit_' + view + '_headbutt', art);
  layers.set(view + '_torso', paint(grid(), ...torsos[view]));
  const strides = view === 'side'
    ? { stand: [[23, -2], [27, 0]], a: [[30, -2], [21, 0]], b: [[20, -2], [31, 0]],
        pass_a: [[24, -3], [28, 0]], pass_b: [[30, -4], [27, 0]] }
    : { stand: [[22, 0], [32, 0]], a: [[21, 0], [32, -2]], b: [[22, -2], [33, 0]],
        pass_a: [[22, 0], [31, -4]], pass_b: [[23, -4], [32, 0]] };
  for (const [step, feet] of Object.entries(strides)) {
    const name = step === 'stand' ? view + '_legs_stand' : view + '_walk_legs_' + step;
    layers.set(name, legs(view, ...feet));
  }
  const support = view === 'side' ? legs(view, null, [27, 0]) : legs(view, [22, 0], null);
  layers.set('combat_' + view + '_support_leg', support);
}

const can = {
  upright: [
    '.kkkk.',
    'kOOOok',
    'kOooOk',
    'kOrrrk',
    'kOrrok',
    'kOroOk',
    'kOooOk',
    '.kkkk.',
  ],
  tilted: [
    '....kkk.',
    '..kkOOok',
    'kkOrrOok',
    'kOrrOokk',
    'kOoOokk.',
    '.kkkk...',
  ],
};

// The can rises with the fist. At the mouth the silver top angles toward his face.
const drink = {
  front: {
    hold: [35, 25, [
      '.....kkkk...',
      '....kgmmmk..',
      '...kgmmmmmk.',
      '.kkgmmmmmdk.',
      'kasskmmmmdk.',
      'ksasskmmmdk.',
      'ksSSkgmmddk.',
      '.kkkmmdddkk.',
      '...kkkkkk...',
    ], 33, 24, 'upright'],
    raise: [34, 24, [
      '..kkkk...kkk.',
      '.kassSk.kgmdk',
      '.kaasskkgmmdk',
      '..kSSkgmmmmdk',
      '...kgmmmmmddk',
      '....kmmddddk.',
      '.....kkkkkk..',
    ], 33, 19, 'upright'],
    sip: [34, 22, [
      '..kkkk.......',
      '.kassSk......',
      '.ksassSk.....',
      '..kSSkgmk.kk.',
      '...kgmmmkkgdk',
      '....kgmmmmdk.',
      '.....kmdddk..',
      '......kkkk...',
    ], 32, 19, 'tilted'],
  },
  back: {
    hold: [38, 25, [
      '.kkkk.......',
      'kgmmmk......',
      'kgmmmmdk....',
      '.kmmmmdmk...',
      '.kmmmmdkSk..',
      '..kmmmdsaSk.',
      '...kkddSSk..',
      '.....kkkk...',
    ], 44, 23, 'upright'],
    raise: [40, 23, [
      '....kkkk...',
      '...kassSk..',
      '...ksassk..',
      '..kgkSSk...',
      '.kgmmmmdk..',
      'kgmmmmddk..',
      '.kddddkk...',
      '..kkkk.....',
    ], 44, 18, 'upright'],
    sip: [39, 20, [
      '....kkkk...',
      '...kassSk..',
      '...ksassk..',
      '..kgkSSk...',
      '.kgmmmmdk..',
      'kgmmmddk...',
      '.kddkkk....',
      '..kk.......',
    ], 39, 15, 'tilted'],
  },
  side: {
    hold: [26, 24, [
      '..kkkk.............',
      '.kgmmmk............',
      'kgmmmmmk...........',
      'kgmmmmmk....kkk....',
      '.kgmmmmk...kassk...',
      '.kgmmmmkkkkassSk...',
      '..kgmmmmgmmkSSk....',
      '...kmmmmmmddkk.....',
      '....kkkkkkkk.......',
    ], 40, 24, 'upright'],
    raise: [27, 22, [
      '............kkkk...',
      '...........kassSk..',
      '..kkkk.....kaassk..',
      '.kgmmmk...kgkSSk...',
      'kgmmmmk..kgmmmdk...',
      'kgmmmmkkkgmmmdk....',
      '.kgmmmmgmmmmdk.....',
      '..kmmmmmmmddk......',
      '...kkkkkkkkk.......',
    ], 39, 17, 'upright'],
    sip: [27, 21, [
      '...............kkk..',
      '..............kassk.',
      '.............kaassSk',
      '..kkkk......kgkSSSk.',
      '.kgmmmk....kgmmmdk..',
      'kgmmmmk...kgmmmdk...',
      'kgmmmmkkkkgmmmdk....',
      '.kgmmmgmmmmmdk......',
      '..kmmmmmddkkk.......',
      '...kkkkkkk..........',
    ], 39, 19, 'tilted'],
  },
};

const [windup, swallow, lower, settle] = ATTACKS.guzzle.frames;
const pull = 160, lift = 160;
const drinkGlow = {
  hold: ['I', 'i'],
  raise: ['W', 'I', 'i'],
  sip: ['W', 'I', 'i'],
  swallow: ['W', 'I', 'i'],
  lower: ['I', 'i'],
};

// Trace the current pose so the halo follows the cap, fist, and can in every facing.
function outlineGlow(body, colors) {
  const radius = colors.length;
  const limit = radius * radius;
  return body.map((row, y) => row.map((pixel, x) => {
    if (pixel !== '.') return '.';
    let nearest = limit + 1;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const distance = dx * dx + dy * dy;
        const source = body[y + dy]?.[x + dx];
        if (source && source !== '.' && distance < nearest) nearest = distance;
      }
    }
    return colors[Math.ceil(Math.sqrt(nearest)) - 1] ?? '.';
  }));
}

spec.groups.Guzzle = ['guzzle_*'];
for (const [direction, view] of [['down', 'front'], ['up', 'back'], ['side', 'side']]) {
  const idle = spec.animations['idle_' + direction].frames[0];
  const [shadow, feet] = idle.layers;
  const support = [];
  if (view !== 'side') {
    const name = view + '_drink_support';
    const resting = view + '_arms';
    layers.set(name, sleeves(resting, sourceLayer(resting)).map(row => row.map((color, x) => x < 32 ? color : '.')));
    support.push(name);
  }
  for (const [stage, [x, y, arm, canX, canY, angle]] of Object.entries(drink[view])) {
    const canvas = paint(grid(), x, y, arm);
    paint(canvas, canX, canY, can[angle]);
    layers.set(view + '_drink_' + stage, canvas);
  }
  const drinking = (phase, duration, headOffset = [0, 0]) => {
    const stage = phase === 'swallow' ? 'sip' : phase === 'lower' ? 'raise' : phase;
    const head = view + '_head', hand = view + '_drink_' + stage;
    const body = [feet, view + '_torso', ...support];
    const silhouette = grid();
    for (const part of body) paint(silhouette, 0, 0, layers.get(part));
    paint(silhouette, ...headOffset, layers.get(head));
    paint(silhouette, 0, 0, layers.get(hand));
    const glow = 'fx_' + view + '_guzzle_' + phase;
    layers.set(glow, outlineGlow(silhouette, drinkGlow[phase]));
    return { layers: [shadow, glow, ...body, { from: head, offset: headOffset }, hand], duration };
  };
  const tilt = view === 'side' ? [-1, -1] : [0, -1];
  spec.animations['guzzle_' + direction] = { loop: false, frames: [
    drinking('hold', pull),
    drinking('raise', lift),
    drinking('sip', windup - pull - lift, tilt),
    drinking('swallow', swallow, [tilt[0], tilt[1] - 1]),
    drinking('lower', lower),
    { layers: idle.layers, duration: settle },
  ] };
}

function frameNames(frame) {
  if (typeof frame === 'string') return [frame];
  return [...(frame.from ? frameNames(frame.from) : []), ...(frame.layers ?? []).flatMap(frameNames)];
}

const referenced = new Set(Object.values(spec.animations).flatMap(anim => anim.frames.flatMap(frameNames)));
for (const name of referenced) {
  if (layers.has(name) || name.includes('_fall_') || name.startsWith('takedown_on_back')) continue;
  const rows = sourceLayer(name);
  if (name.endsWith('_shadow')) {
    layers.set(name, paint(grid(), -2, 0, rows.map(row => row.replace(/z+/, shadow => shadow + 'zzzz'))));
  } else if (/(?:_legs?(?:_|$)|_kick$|_shoe$)/.test(name)) {
    layers.set(name, shorts(name, rows));
  } else {
    layers.set(name, sleeves(name, rows));
  }
}

function pose(canvas, sourcePoint) {
  return grid().map((row, y) => row.map((_, x) => {
    const [sx, sy] = sourcePoint(x, y);
    return canvas[Math.round(sy)]?.[Math.round(sx)] ?? '.';
  }));
}

function sideFall(canvas, amount) {
  const angle = amount * Math.PI / 2;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return pose(canvas, (x, y) => {
    const dx = x - 32, dy = y - (31 + 6 * amount);
    return [32 + dx * cos - dy * sin, 31 + dx * sin + dy * cos];
  });
}

function frontFall(canvas, amount) {
  const angle = amount * Math.PI / 6;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return pose(canvas, (x, y) => {
    const dx = x - 32, dy = y - (31 + 8 * amount);
    return [32 + dx * cos - dy * sin, 31 + (dx * sin + dy * cos) / (1 - 0.28 * amount)];
  });
}

const standing = {};
for (const [direction, view] of [['down', 'front'], ['up', 'back'], ['side', 'side']]) {
  const [shadow, ...body] = frameNames(spec.animations['idle_' + direction].frames[0]);
  const upright = grid();
  for (const part of body) paint(upright, 0, 0, layers.get(part));
  standing[view] = upright;

  for (const [name, amount] of [['lean', 0.32], ['collapse', 0.72]]) {
    let fall;
    if (view === 'side') fall = sideFall(upright, amount);
    else if (view === 'front') fall = frontFall(upright, amount);
    else fall = pose(upright, (x, y) => [x, 52 + (y - 52 - 2 * amount) / (1 - 0.83 * amount)]);
    layers.set('combat_' + view + '_takedown_fall_' + name, fall);
  }
  let rise;
  if (view === 'side') rise = sideFall(upright, 0.43);
  else if (view === 'front') rise = frontFall(upright, 0.35);
  else rise = pose(upright, (x, y) => [x, 52 + (y - 52) / 0.78]);
  const riseName = view + '_get_up';
  layers.set(riseName, rise);
  referenced.add(riseName);
  spec.animations['knockdown_' + direction].frames[5] = { layers: [shadow, riseName], duration: 150 };
}
const onBack = pose(standing.front, (x, y) => [63 - x, 31 - (y - 30) / 0.84]);
layers.set('takedown_on_back', onBack);
const spread = grid();
for (const part of ['front_legs_stand', 'front_torso', 'hurt_front_arm_l_snap', 'hurt_front_arm_r_snap', 'front_head']) {
  paint(spread, 0, 0, layers.get(part));
}
layers.set('takedown_on_back_down', frontFall(spread, 1));
layers.set('takedown_on_back_side', sideFall(standing.side, 1));

fs.mkdirSync(new URL('frames/', target), { recursive: true });
for (const name of referenced) {
  const rows = layers.get(name).map(row => row.join(''));
  fs.writeFileSync(new URL('frames/' + name + '.txt', target), rows.join('\n') + '\n');
}
fs.writeFileSync(new URL('sprite.json', target), JSON.stringify(spec, null, 2) + '\n');
