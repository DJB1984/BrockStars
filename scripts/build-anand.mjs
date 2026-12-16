// Draw Anand's PixelForge layers on the shared standard combat poses.
import fs from 'node:fs';
import { ATTACKS } from '../src/combat/rules.js';

const source = 'sprites/titus';
const target = 'sprites/anand';
const size = 64;
const spec = JSON.parse(fs.readFileSync(source + '/sprite.json', 'utf8'));
spec.name = 'anand';
spec.palette = {
  ...spec.palette,
  k: '#201922', s: '#c68051', S: '#9a553b', a: '#de9b67',
  h: '#3a2c2e', H: '#523a36', e: '#241d24', E: '#b09583',
  p: '#754b39', P: '#a57558', q: '#51372e', C: '#d9b99a',
  u: '#e4d2b7', U: '#b7a38f', v: '#857263',
  j: '#555361', J: '#716b77', l: '#383643',
  r: '#a52436', R: '#e34d4d', W: '#f8edd9',
};
delete spec.groups.Takedown;
for (const name of Object.keys(spec.animations)) {
  if (name.startsWith('takedown_')) delete spec.animations[name];
}

const heads = {
  front: [
    '......kkkkkk.....',
    '....kkhHHhhkk....',
    '...khHHhhhhehk...',
    '..khHhhhheeehhk..',
    '..khhheeehhhhhk..',
    '..kheeehaaaahhk..',
    '..kehaaaaassshk..',
    '.kSksssssSsskeSk.',
    '.kSkkkkkskkkkkSk.',
    '.kskWEskskEsWksk.',
    '.kskekskskeksksk.',
    '..kskkkSaSkkkSk..',
    '..kassssSSsssSk..',
    '...ksssSeessSk...',
    '...kassssssSSk...',
    '....kkSSSSSkk....',
    '......kkkkk......',
  ],
  back: [
    '......kkkkkk.....',
    '....kkhHHhhkk....',
    '...khHHhhhhehk...',
    '..khHhhhheeehhk..',
    '..khhhhehhhhhhk..',
    '..khhehhhhheehk..',
    '..khehhhheeeehk..',
    '.kSkhhhhheeehkSk.',
    '.kSkehhheeeehkSk.',
    '.kskehhhhheehksk.',
    '.kskehhheeeehksk.',
    '..keeeeeheeeehk..',
    '..keeeeeeeeeehk..',
    '...keeeeeeeehk...',
    '...kkSSSSSSkk....',
    '.....ksssSk......',
    '......kkkk.......',
  ],
  side: [
    '......kkkkkk.....',
    '....kkhHHhhkkk...',
    '...khHHhhhhehhk..',
    '..khHhhhheeehhhk.',
    '..khhheeeehheehk.',
    '..kheeehaaaahkk..',
    '..kehhhaaaaask...',
    '..kehhssssessk...',
    '..kehksskkkkkkk..',
    '..kehSekEWsksk...',
    '...khsSkeWsksk...',
    '...khsSskkksask..',
    '...keSSsssssSSk..',
    '....keSsssseek...',
    '....kSSssssSSk...',
    '.....kkSSSSkk....',
    '.......kkkk......',
  ],
};

const grid = () => Array.from({ length: size }, () => Array(size).fill('.'));
function paint(canvas, left, top, rows, keepGrip = false) {
  for (const [dy, row] of rows.entries()) {
    for (const [dx, color] of [...row].entries()) {
      const x = left + dx, y = top + dy;
      if (color === '.' || canvas[y]?.[x] === undefined) continue;
      if (keepGrip && dy >= 5 && dy <= 7 && 'sS'.includes(canvas[y][x])) continue;
      canvas[y][x] = color;
    }
  }
  return canvas;
}

const soda = [
  '.kkkkk.',
  'kWEWWWk',
  'kRRRRrk',
  'kRWWRrk',
  'kRWRrrk',
  'kWWRrrk',
  'kRRrrrk',
  'kEUUUEk',
  '.kkkkk.',
];
const carriedCan = {
  front_arms: [16, 27],
  front_walk_arms_a: [14, 26],
  front_walk_arms_b: [19, 26],
  front_walk_arms_mid: [16, 27],
  back_arms: [42, 27],
  back_walk_arms_a: [44, 26],
  back_walk_arms_b: [38, 26],
  back_walk_arms_mid: [42, 27],
  side_arm: [40, 21],
  side_walk_arm_back: [26, 27],
  side_walk_arm_fwd: [39, 24],
  side_walk_arm_mid: [32, 27],
  combat_front_other_arm: [17, 20],
  combat_back_alt_other_arm: [40, 20],
};

const bentSleeve = [
  '...kkk..............',
  '..kgmmk.............',
  '..kgmmk.............',
  '.kgmmmk.............',
  '.kgmmmk......kkkk...',
  '.kgmmmk....kksassk..',
  '.kgmmmk..kkgmsassSk.',
  '.kgmmmkkkgmmmsasSSk.',
  '..kgmmmmmmmmmmssk...',
  '..kdmmmmmmmmddkk....',
  '...kdddddddkkk......',
  '....kkkkkkk.........',
];

function bodyLayer(name, showCan = true) {
  const rows = name === 'side_arm'
    ? paint(grid(), 25, 20, bentSleeve)
    : fs.readFileSync(source + '/frames/' + name + '.txt', 'utf8').trimEnd().split(/\r?\n/).map(row => [...row]);
  const torso = name.endsWith('_torso');
  const trousers = /_(legs?|kick)(?:_|$)/.test(name);
  if (name === 'front_torso') rows[29][rows[29].indexOf('k', 27)] = 'm';
  if (name === 'side_torso') {
    const bellyEdge = [37, 38, 38, 39, 39, 40, 40, 40, 39, 38, 37];
    for (const [i, edge] of bellyEdge.entries()) {
      const y = i + 25;
      rows[y].fill(y >= 33 ? 'd' : 'm', rows[y].lastIndexOf('k'), edge);
      rows[y][edge] = 'k';
    }
  }
  if (name === 'front_torso' || name === 'back_torso') {
    const shoulderInset = [1, 2, 3, 3, 3, 2, 2, 1];
    for (const [i, inset] of shoulderInset.entries()) {
      const row = rows[i + 19];
      const left = row.indexOf('k'), right = row.lastIndexOf('k');
      row.fill('.', left, left + inset);
      row.fill('.', right - inset + 1, right + 1);
      row[left + inset] = row[right - inset] = 'k';
    }
    const waistOutset = [1, 2, 3, 4, 4, 4, 3, 2, 1];
    for (const [i, outset] of waistOutset.entries()) {
      const y = i + 27;
      const left = rows[y].indexOf('k');
      const right = rows[y].lastIndexOf('k');
      rows[y].fill(y === 35 ? 'k' : 'g', left - outset + 1, left + 1);
      rows[y].fill(y === 35 ? 'k' : 'd', right, right + outset);
      rows[y][left - outset] = rows[y][right + outset] = 'k';
    }
  }
  if (/^(front|back)_(?:walk_)?arms(?:_|$)/.test(name)) {
    for (let y = 20; y < 38; y++) {
      const row = rows[y];
      const inset = y <= 22 ? 5 : 4;
      rows[y] = Array(size).fill('.');
      for (const [x, color] of row.entries()) {
        if (color !== '.') rows[y][x + (x < 32 ? inset : -inset)] = color;
      }
    }
  }
  const canvas = rows.map((row, y) => row.map((color, x) => {
    if (trousers) {
      if (y >= 49 && /[nD]/.test(color)) return y === 50 ? 'U' : 'l';
      return ({ g: 'J', m: 'j', d: 'l' })[color] ?? color;
    }
    if (!'gmdwtT'.includes(color) || name.startsWith('fx_')) return color;
    const sweatshirt = torso && (
      (name === 'front_torso' && Math.abs(x - 32) <= (y >= 29 && y <= 33 ? 5 : y >= 27 ? 4 : 3))
      || (name === 'side_torso' && x >= (y >= 26 ? 35 : 33))
      || (name === 'back_torso' && y <= 24 && Math.abs(x - 32) <= 4 - Math.floor((y - 19) / 2))
    );
    if (sweatshirt) {
      if (name === 'front_torso') {
        if (y >= 22 && y <= 27 && (x === 30 || x === 34)) return y === 27 ? 'v' : 'U';
        if (y === 34 || (y >= 30 && y <= 32 && (x === 58 - y || x === 6 + y))) return 'U';
        return 'u';
      }
      if (y >= 31 && x === 36) return 'U';
      return color === 'd' || color === 'T' ? 'U' : 'u';
    }
    const vertical = (x + 2) % 6 < 3;
    const horizontal = (y + 2) % 6 < 3;
    return vertical && horizontal ? (color === 'd' ? 'P' : 'C')
      : vertical || horizontal ? (color === 'd' ? 'p' : 'P') : (color === 'd' ? 'q' : 'p');
  }));
  const grip = carriedCan[name];
  if (showCan && grip) paint(canvas, ...grip, soda, true);
  return canvas;
}

const frames = new Set();
function collect(frame) {
  if (typeof frame === 'string') {
    frames.add(frame);
    return;
  }
  if (frame.from) collect(frame.from);
  for (const layer of frame.layers ?? []) collect(layer);
}
for (const animation of Object.values(spec.animations)) animation.frames.forEach(collect);

const layers = new Map();
for (const name of frames) {
  const face = /^(?:(front|back|side)_head|hit_(front|back|side)_headbutt)$/.exec(name);
  if (face) {
    const view = face[1] ?? face[2];
    layers.set(name, paint(grid(), view === 'side' ? 25 : 24, 4, heads[view]));
  } else if (!name.includes('takedown_fall') && !name.startsWith('takedown_on_back')) {
    layers.set(name, bodyLayer(name));
  }
}

function standing(view) {
  const canvas = grid();
  const order = {
    front: ['torso', 'arms', 'head'],
    back: ['torso', 'arms', 'head'],
    side: ['torso', 'head', 'arm'],
  };
  for (const part of ['legs_stand', ...order[view]]) {
    paint(canvas, 0, 0, layers.get(view + '_' + part));
  }
  return canvas;
}

function pose(canvas, sourcePoint) {
  return grid().map((row, y) => row.map((_, x) => {
    const [sx, sy] = sourcePoint(x, y);
    return canvas[Math.round(sy)]?.[Math.round(sx)] ?? '.';
  }));
}

for (const view of ['front', 'back', 'side']) {
  const upright = standing(view);
  for (const [name, amount] of [['lean', 0.4], ['collapse', 0.9]]) {
    const angle = amount * Math.PI / 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const fall = pose(upright, (x, y) => view === 'side'
      ? [32 + (x - 32) * cos - (y - 36) * sin, 29 + (x - 32) * sin + (y - 36) * cos]
      : [x, 52 + (y - 52) / (1 - amount * (view === 'back' ? 0.8 : 0.6))]);
    layers.set('combat_' + view + '_takedown_fall_' + name, fall);
  }
}
const front = standing('front');
const onBack = pose(front, (x, y) => [64 - x, 28 - (y - 29) / 0.84]);
layers.set('takedown_on_back', onBack);
layers.set('takedown_on_back_down', pose(front, (x, y) => [x, 28 + (y - 34) / 0.84]));
layers.set('takedown_on_back_side', pose(onBack, (x, y) => [y, 63 - x]));

// The hand stays empty through anticipation. The game reveals the selected object at release.
const throwingArms = {
  front: [
    [17, 15, [
      '..kkkk.......',
      '.kassSk......',
      '.kaassk......',
      '..kssSk......',
      '..kPPpk......',
      '..kPCpk...kk.',
      '..kPCPk.kkPpk',
      '..kPPPPkPCPpk',
      '...kPPPPCCPpk',
      '...kpPpPPPpqk',
      '....kppppqkk.',
      '.....kkkkk...',
    ]],
    [22, 20, [
      '..kkkk........',
      '.kPppPk.......',
      'kPCPPPpk......',
      'kPCCPPpk......',
      'kPPPPpPk......',
      '.kppPCPpk.....',
      '..kPPCPPpkk...',
      '...kPPppkassk.',
      '....kppksaask.',
      '.....kkksassSk',
      '.......kssksk.',
      '........ksksk.',
      '.........k.k..',
    ]],
    [22, 21, [
      '..kkkk..........',
      '.kPppPk.........',
      'kPCPPPpk........',
      'kPCCPPpk........',
      '.kPPPPppk.......',
      '..kppPCPpk......',
      '...kPPCCPpk.....',
      '....kppPPppk....',
      '.....kkkPPpqk...',
      '........kassSk..',
      '.........ksassk.',
      '..........kssSk.',
      '...........kkk..',
    ]],
  ],
  back: [
    [35, 19, ['.kk.......', 'kPpkk..kk.', 'kPPpPkkask', '.kppPpsaSk', '..kppkssSk', '...kkkkkk.']],
    [37, 12, ['......kkk.', '.....kassk', '....ksasSk', '....ksSSk.', '...kPPpk..', '..kPppqk..', '.kPPPqk...', 'kPpppk....', 'kppqk.....', '.kkk......']],
    [37, 16, ['....kkk...', '...kassk..', '...ksSSk..', '..kPppk...', '.kPppqk...', 'kPPpqk....', 'kppqk.....', '.kkk......']],
  ],
  side: [
    [21, 17, ['..kkkk.......', '.kassSk......', 'kasasSk......', 'kssSSk.......', '.kPPpk....kk.', '.kPpPpkkkkPpk', '..kpPPPPpPppk', '...kpppqppqk.', '....kkkkkkk..']],
    [30, 18, ['...............kkkk.', '.............kkassSk', '...........kkPksasSk', '........kkkPPppkSSk.', '......kkPPPpppqkkk..', '...kkkPpPPpqqkk.....', '..kPPPpppqkkk.......', '.kPpPppqkk..........', 'kppqqkk.............', '.kkkk...............']],
    [29, 21, ['..kkkk...........', '.kPpPpkk.........', 'kPpPPpPpkk..kkkk.', 'kppqppPPPpkkassSk', '.kkqqppppqksasSk.', '...kkkkkkqkSSSk..', '.........kkkkk...']],
  ],
};
const [windup, release, follow, recovery] = ATTACKS.randomThrow.frames;
const frontThrowSwing = 'throw_front_swing';
layers.set(frontThrowSwing, paint(grid(), 20, 16, [
  '......kkkk...',
  '.....kassSk..',
  '....ksassSk..',
  '...kPpsSSk...',
  '..kPCPpkk....',
  '.kPCCPpk.kkk.',
  'kPPPPpkkkPppk',
  'kPppPPPPCPPpk',
  '.kppPPPPppqk.',
  '..kkppqqkkk..',
  '....kkkk.....',
]));
frames.add(frontThrowSwing);
spec.groups['Random Throw'] = ['randomThrow_*'];
for (const [direction, view] of [['down', 'front'], ['up', 'back'], ['side', 'side']]) {
  const [shadow, legs] = spec.animations['idle_' + direction].frames[0].layers;
  const support = 'throw_' + view + '_support';
  const settle = 'throw_' + view + '_settle';
  const arms = view + (view === 'side' ? '_arm' : '_arms');
  const resting = bodyLayer(arms, false);
  const farArm = view === 'side' ? grid() : resting.map(row => row.map((color, x) =>
    (view === 'front' ? x >= 32 : x < 32) ? color : '.'));
  layers.set(support, farArm);
  layers.set(settle, resting);
  frames.add(support);
  frames.add(settle);
  const [ready, toss, coast] = throwingArms[view].map(([left, top, art], i) => {
    const name = 'throw_' + view + '_arm_' + i;
    layers.set(name, paint(grid(), left, top, art));
    frames.add(name);
    return name;
  });
  const poseFrame = (arm, duration, offset, bothArms = false) => ({
    layers: [
      shadow,
      direction === 'down' && !bothArms ? 'front_walk_legs_a' : legs,
      { layers: [view + '_torso', ...(bothArms ? [] : [support]), view + '_head', arm], offset },
    ],
    duration,
  });
  const anticipation = [
    poseFrame(ready, 90, [0, 1]),
    poseFrame(ready, windup - 90, direction === 'side' ? [-2, 1] : [0, 2]),
  ];
  if (direction === 'down') {
    const swingDuration = 40;
    anticipation[1] = poseFrame(ready, windup - 90 - swingDuration, [-1, 1]);
    anticipation.push(poseFrame(frontThrowSwing, swingDuration, [0, 1]));
  }
  spec.animations['randomThrow_' + direction] = { loop: false, frames: [
    ...anticipation,
    poseFrame(toss, release, direction === 'side' ? [2, 0] : [0, direction === 'up' ? -2 : 2]),
    poseFrame(coast, follow, direction === 'side' ? [1, 0] : [0, 1]),
    poseFrame(settle, recovery, [0, 0], true),
  ] };
}

fs.mkdirSync(target + '/frames', { recursive: true });
function writeChanged(file, content) {
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== content) fs.writeFileSync(file, content);
}
for (const name of frames) {
  const rows = layers.get(name).map(row => row.join(''));
  writeChanged(target + '/frames/' + name + '.txt', rows.join('\n') + '\n');
}
writeChanged(target + '/sprite.json', JSON.stringify(spec, null, 2) + '\n');
