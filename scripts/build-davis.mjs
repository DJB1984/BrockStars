// Run node scripts/build-davis.mjs, then pixelforge export davis.
// Use the short-sleeve version of the shared rig, including its alternate limbs.
import fs from 'node:fs';
import { ATTACKS } from '../src/combat/rules.js';

const source = 'sprites/clayton';
const dest = 'sprites/davis';
const spec = JSON.parse(fs.readFileSync(source + '/sprite.json', 'utf8'));
spec.name = 'davis';
spec.palette = {
  k: '#191624', z: '#18142555',
  a: '#ffdaac', s: '#ffb783', S: '#d77e56', r: '#9d4f37',
  h: '#523537', b: '#2e1e1e', B: '#211617',
  L: '#424550', C: '#23242b', c: '#121319', u: '#08090f',
  e: '#242135', F: '#424558', f: '#89747a', l: '#bde2f4',
  g: '#99d29b', m: '#6fb37c', d: '#42845e', t: '#2a5648',
  N: '#5978a1', P: '#3d577e', Q: '#283b5d', q: '#1d2841',
  W: '#fffaf1', w: '#ced2df', n: '#9298ac', D: '#626781',
};
delete spec.groups.Enraged;
for (const key of Object.keys(spec.animations)) {
  if (key.startsWith('enraged_')) delete spec.animations[key];
  if (key.startsWith('walk_')) spec.animations[key].fps = 8;
}

const grid = () => Array.from({ length: 64 }, () => Array(64).fill('.'));
function draw(x, y, rows) {
  const canvas = grid();
  rows.forEach((row, dy) => canvas[y + dy].splice(x, row.length, ...row));
  return canvas;
}

// The dark upper rims and lighter lower rims leave the eyes readable at game scale.
const layers = {
  front_head: draw(22, 2, [
    '.......kkkkkk.......',
    '.....kkLLLLCCkk.....',
    '....kLLLCCCCCCCk....',
    '...kLLCCCCCWCCCCk...',
    '..kCLCCCWCWWCCCCck..',
    '..kCLCCWCWCCWCCCck..',
    '..kcCCccccccccCCuk..',
    '..kuckLLLLLCCCCkuk..',
    '.kBkcCkkkkkkkkCukBk.',
    'khbkkSSaaaaaaSSkkbbk',
    '.kBkeFFFesskFFFekBk.',
    '.ksklWewkkkkweWlkSk.',
    '.kSsfawessSsswafSSk.',
    '..kkSffffsSffffSkk..',
    '...kasrssasSsrSSk...',
    '....kasWWWWWWsSk....',
    '....kSasrwwrsSSk....',
    '.....kSasssssSk.....',
    '......kkSSSSkk......',
    '........kkkk........',
  ]),
  side_head: draw(22, 2, [
    '.......kkkkkk.........',
    '.....kkLLLLCCkk.......',
    '....kLLLCCCCCCCk......',
    '...kLLCCcCCCCCCCk.....',
    '..kCLCCcCCCCCCWCck....',
    '..kCLCCcCCCCCWWCck....',
    '..kcCCcCCCCcccccckkk..',
    '..kucccuuucCLLLLCCCCk.',
    '.kBhhbBBkkkkkkkkkkkkkk',
    'kbhbbBBbBBSSSaaak.....',
    '.kBBbbSSbkkkFFFFkk....',
    '..kBBsaSkkssklWewk....',
    '..kBBsSSBssskawesk....',
    '...kBBSSsssasffffsk...',
    '...kBBBSsssssssaSSk...',
    '....kBBSssssrWWkkk....',
    '.....kBSsassswwSk.....',
    '......kSSsassssk......',
    '.......kkSSSSkk.......',
    '.........kkkk.........',
  ]),
  back_head: draw(22, 3, [
    '.......kkkkkk.......',
    '.....kkLLLLCCkk.....',
    '....kLLLCCcCCCCk....',
    '...kLLCCCCcCCCcck...',
    '..kCLCCCCCcCCCCcck..',
    '..kCLCCCcuuucCCcck..',
    '..kcCCCukBBBkuCcck..',
    '..kcCCukBbbbBkucck..',
    '..kuccCCCCucucucuk..',
    '.kbhbbuuuuuuuubbhBk.',
    'khbbhhbbbbbbbbbBbbBk',
    '.kSbbbbbBbbBBbBBBsk.',
    '.kSBBbbBBbBBBBBBBsk.',
    '..kkBBBbBBBBBBBBkk..',
    '....kBBbBBBBBBBk....',
    '.....kkBBSBBkkk.....',
    '.......kSSSSk.......',
    '.......kkkkkk.......',
  ]),
  front_torso: draw(24, 18, [
    '.....kkkkkk.....',
    '...kkSSSSSSkk...',
    '..kggksssskmmk..',
    '.kggmmkkkkmmmdk.',
    'kggmmmmddmmmmmdk',
    'kgmmmmmmmmWmmmdk',
    '.kgmmmmmmWmWmdk.',
    '.kgmmmmmWwmwWdk.',
    '.kgmmmmmmmmmmdk.',
    '.kgmmmmmmmmmdmk.',
    '.kgmmmmmmmmdmdk.',
    '..kmmmmmmddmdk..',
    '..kgmmmddmmmdk..',
    '..kmmddmmmmmdk..',
    '..kdmmmmmddmdk..',
    '..kddddddddddk..',
    '...kkkkkkkkkk...',
  ]),
  side_torso: draw(26, 18, [
    '....kkkkkk..',
    '...kgkSSSSk.',
    '..kgmmkssSk.',
    '.kgmmmmkkdk.',
    'kgmmmmmmmmdk',
    'kgmmmmmmmWdk',
    'kgmmmmmmWmwk',
    'kdmmmmmmwmwk',
    '.kdmmmmmmmdk',
    '.kdmmmmmmmdk',
    '.kdmmmmddmdk',
    '.kdmmddmmmk.',
    '.kdddmmmmdk.',
    '.kdmmmmmdmk.',
    '.kdmmmddmdk.',
    '.kddddddddk.',
    '..kkkkkkkk..',
  ]),
  back_torso: draw(24, 18, [
    '.....kkkkkk.....',
    '...kkSSSSSSkk...',
    '..kggkkkkkkmmk..',
    '.kgggmmddmmmmdk.',
    'kggmmmmmmmmmmmdk',
    'kgmmmmmmmmmmmmdk',
    '.kgmmmmmmmmmmdk.',
    '.kgmmmmmmmmmmdk.',
    '.kgmmmmmmmmmmdk.',
    '.kgmmmmmmmmmmdk.',
    '.kgmmmmmmmmmmdk.',
    '..kmmmmmmmmmdk..',
    '..kgmmmmmmmmdk..',
    '..kmmmmmmddmdk..',
    '..kmmmdddmmmdk..',
    '..kddddddddddk..',
    '...kkkkkkkkkk...',
  ]),
};

// A short blink after three breaths. Keep the smile for the walk and switch
// to a grimace when hit, held or down.
for (const [dir, view] of [['down', 'front'], ['side', 'side']]) {
  const blink = structuredClone(layers[view + '_head']);
  for (const x of view === 'front' ? [26,34] : [35]) {
    blink[13].splice(x, 4, ...'lass');
    blink[14].splice(x, 4, ...'feef');
  }
  layers[view + '_blink'] = blink;
  const hurt = structuredClone(blink);
  if (view === 'front') {
    hurt[16].splice(28, 8, ...'sassassS');
    hurt[17].splice(28, 8, ...'asrrrrsS');
    hurt[18].splice(28, 8, ...'arswwsrS');
  } else {
    hurt[17].splice(34, 3, ...'rrr');
    hurt[18].splice(34, 3, ...'ssS');
  }
  layers[view + '_hurt'] = hurt;
  const expression = (frame, face) => JSON.parse(JSON.stringify(frame,
    (_, value) => value === view + '_head' ? view + '_' + face : value));
  const idle = spec.animations['idle_' + dir];
  const [up, down] = idle.frames;
  idle.frames = [up, down, up, down, up, { ...down, duration: 340 },
    { ...expression(down, 'blink'), duration: 110 }];
  for (const action of ['hurt', 'stunned', 'grappled']) {
    const anim = spec.animations[action + '_' + dir];
    anim.frames = expression(anim.frames, 'hurt');
  }
}

// Keep the cap on the contact layer so only the active headbutt frames hit.
for (const view of ['front', 'back', 'side']) {
  layers['hit_' + view + '_headbutt'] = layers[view + '_head'];
}
// Bring his face past his guard at the peak of the lunge.
for (const frame of spec.animations.headbutt_side.frames.slice(1, 3)) {
  const [head] = frame.layers.splice(4, 1);
  frame.layers.push(head);
}
const names = new Set();
function collect(frame) {
  if (typeof frame === 'string') return names.add(frame);
  if (frame.from) collect(frame.from);
  frame.layers?.forEach(collect);
}
for (const anim of Object.values(spec.animations)) anim.frames.forEach(collect);

function jeans(canvas) {
  const denim = { a: 'N', s: 'P', S: 'Q', T: 'N', t: 'Q', w: 'P', W: 'P' };
  for (const [y, row] of canvas.entries()) {
    for (const [x, pixel] of row.entries()) {
      if (pixel === 'W' || pixel === 'w') {
        if (y >= 41 || row.includes('n')) continue;
      }
      let color = denim[pixel] ?? pixel;
      if (pixel === 'n' && row[x-1] === 'D') color = 'W';
      if (color === 'P' && row[x-1] === 'k') color = 'N';
      if (color === 'P' && row[x+1] === 'k') color = 'Q';
      if (y === 42 && color === 'N') color = 'P';
      if (y === 43 && color === 'P' && row[x+1] === 'Q') color = 'Q';
      row[x] = color;
    }
  }
}
for (const name of names) {
  if (layers[name] || name.includes('takedown_')) continue;
  const canvas = fs.readFileSync(source + '/frames/' + name + '.txt', 'utf8')
    .trimEnd().split(/\r?\n/).map(row => [...row]);
  if (/_(legs?|shoe|kick)(_|$)/.test(name)) jeans(canvas);
  // Viewed from behind, a punch extends upward from the sleeve.
  if (/^combat_back_(alt_)?(punch|return)_arm$/.test(name)) {
    const forearm = { g: 'a', m: 's', d: 'S' };
    const sleeve = { a: 'g', s: 'm', S: 'd' };
    for (const [y, row] of canvas.entries()) {
      const colors = y < 18 ? forearm : sleeve;
      canvas[y] = row.map(c => colors[c] ?? c);
    }
  }
  layers[name] = canvas;
}

// Fit the shared arm, hand and walking poses to the narrower shoulders and hips.
// Retain both outline pixels when a coloured run loses a column.
function narrow(canvas, ratio) {
  return canvas.map(row => {
    const result = Array(64).fill('.');
    for (const match of row.join('').matchAll(/[^.]+/g)) {
      const start = Math.round(32 + (match.index - 32) * ratio);
      const end = Math.round(32 + (match.index + match[0].length - 32) * ratio);
      for (let x = start; x < end; x++) {
        const t = (x - start) / Math.max(1, end - start - 1);
        result[x] = match[0][Math.round(t * (match[0].length - 1))];
      }
    }
    return result;
  });
}
for (const [name, canvas] of Object.entries(layers)) {
  if (/side/.test(name)) {
    if (name.includes('walk_') || name.includes('hurt_')) layers[name] = narrow(canvas, 0.84);
  } else if (!/head|blink|hurt$|torso|shadow/.test(name)) {
    const fitted = narrow(canvas, 0.75);
    // The relaxed shoulder line sits two pixels lower than the original rig.
    // Move the fists and punch streaks with their arms.
    layers[name] = /arm|fist|punch/.test(name)
      ? [...grid().slice(0, 2), ...fitted.slice(0, -2)] : fitted;
  }
}

// Sloping shoulders, long relaxed arms, thumbs tucked against the jeans.
const arm = [
  '...kkk.', '..kggmk', '.kgmmmk', '.kgmmmk', 'kgmmmdk',
  'kddddkk', '.kasSk.', '.kasSk.', '.kasSk.', 'kassk..',
  'kassk..', 'kassk..', 'kassk..', '.kassk.', '.kassk.',
  '.kasSsk', '.kssrSk', '..kSSk.', '...kk..',
];
for (const view of ['front', 'back']) {
  const arms = grid();
  arm.forEach((row,i) => [...row].forEach((c,x) => {
    const far = ({ a: 's', g: 'm', m: 'd', s: x < 3 ? 'S' : 's' })[c] ?? c;
    arms[i+20][20+x] = c;
    arms[i+20][43-x] = far;
  }));
  layers[view + '_arms'] = arms;
  layers[view + '_walk_arms_mid'] = arms;
}

// Stagger the feet in profile. The rear sneaker stays down during a kick.
layers.side_legs_stand = draw(26, 32, [
  '..kkkkkkk...', '..kNPPPQk...', '..kNPPPQk...',
  '..kNPPPQk...', '..kNPPPQk...', '..kNPPPQk...',
  '..kNPPPQkk..', '..kNPPQkQk..', '.kNPPPQkQk..',
  '.kNPPQkQQk..', '.kPPQQkPQk..', '.kNPPQkPQk..',
  '.kNPPQkPPQk.', 'kNPPQkQPPQk.', 'kNPPQkQQQQk.',
  'kNPPQkkDnwkk', 'kPPQQkknwwwk', 'knwWnkkwwwwk',
  'kwwWWWkkkkk.', '.kkkkk......',
]);
layers.combat_side_support_leg = layers.side_legs_stand.map((row,y) =>
  row.map((c,x) => y >= 38 && x > row.indexOf('k', 29) && y < 51 ? '.' : c));
layers.side_arm = draw(28, 20, [
  '..kkk...', '.kggmk..', 'kgmmmk..', 'kgmmmk..',
  'kmmmmdk.', 'kddddk..', 'kasSk...', 'kasSk...',
  'kasSk...', 'kasSk...', 'kasSk...', '.kasSk..',
  '.kasSk..', '..kassk.', '..kasSk.', '..kssrsk',
  '...ksSk.', '....kk..',
]);
layers.side_walk_arm_mid = layers.side_arm;

// Keep the side punch at full extension with a narrower sleeve and knuckles.
const fist = ['.kkkk.', 'kaassk', 'ksssSk', 'ksSsSk', '.kSSk.', '..kk..'];
layers.hit_side_punch = draw(47, 20, fist);
layers.combat_side_punch_arm = draw(28, 20, [
  '..kkkkkkkkkkkkkkkkkk.',
  '.kgggggaaaaaaaaaaassk',
  'kgmmmmmsssssssssssssk',
  'kmmmmmdssssssssssssSk',
  '.kddddSSSSSSSSSSSSSk.',
  '..kkkkkkkkkkkkkkkkk..',
]);
layers.combat_side_chamber_fist = draw(34, 17, fist);
layers.combat_side_guard_fist = draw(38, 16, fist);
layers.combat_side_return_fist = draw(41, 20, fist);
layers.combat_side_guard_arm = draw(28, 19, [
  '..kkk.....kkk.', '.kggmk...kasSk', 'kgmmmk..kasSk.',
  'kmmmdk.kasSk..', 'kdddk.kasSk...', 'kasSkkasSk....',
  '.kassasSk.....', '.kasssSk......', '..kssSk.......',
  '...kkk........',
]);
layers.combat_side_chamber_arm = draw(28, 19, [
  '..kkk...kk.', '.kggmk.kask', 'kgmmmkkasSk',
  'kmmmdkasSk.', 'kdddkasSk..', 'kassasSk...',
  'kasssSk....', 'ksssSk.....', '.kSSk......', '..kk.......',
]);
layers.combat_side_return_arm = draw(28, 19, [
  '..kkk...........', '.kggmk..........', 'kgmmmk.......kk.',
  'kmmmdk....kkkask', 'kdddk..kkkassSSk', 'kasSkkkassSSSkk.',
  '.kassassSSSkk...', '..ksssSSSkk.....', '...kSSSkk.......', '....kkk.........',
]);

// Slim jeans and light sneaker toes.
const stand = draw(24, 32, [
  '...kkkkkkkkkk...',
  '..kNNPPPPPPQQk..',
  '..kNPPPPPPPPQk..',
  '..kNPPPqqPPPQk..',
  '..kNPPQkkNPPQk..',
  '..kNPPQkkNPPQk..',
  '..kNPPQkkNPPQk..',
  '..kNPPQkkNPPQk..',
  '.kNPPQk..kNPPQk.',
  '.kNPPQk..kNPPQk.',
  '.kPQQQk..kQPPQk.',
  '.kNPPQk..kNQQQk.',
  '.kNPPQk..kNPPQk.',
  '.kNPPQk..kNPPQk.',
  '.kNPPQk..kNPPQk.',
  '.kPPQQk..kPPQQk.',
  '.knwWnk..knWwnk.',
  'knWWWnk..knWWWnk',
  'kWWWWWk..kWWWWWk',
  '.kkkkk....kkkkk.',
]);
layers.front_legs_stand = stand;
layers.back_legs_stand = stand.map((row,y) => y === 48 || y === 49
  ? row.map(c => ({ W: 'n', w: 'D', n: 'w' })[c] ?? c) : row);
for (const [view, name] of [['front', 'combat_front_support_leg'], ['back','back_kick_support']]) {
  layers[name] = layers[view + '_legs_stand'].map(row => row.map((c,x) => x < 32 ? c : '.'));
}

// Rebuild the prone poses from Davis's own silhouette and outfit.
function sample(canvas, inverse) {
  return grid().map((row,y) => row.map((_,x) => {
    const [sx, sy] = inverse(x, y);
    return canvas[Math.round(sy)]?.[Math.round(sx)] ?? '.';
  }));
}
function standing(view) {
  const result = grid();
  const arms = view === 'side' ? 'arm' : 'arms';
  const order = view === 'back' ? [arms, 'torso'] : ['torso', arms];
  for (const part of ['legs_stand', ...order, view === 'back' ? 'head' : 'hurt']) {
    layers[view + '_' + part].forEach((row,y) => row.forEach((c,x) => {
      if (c !== '.') result[y][x] = c;
    }));
  }
  return result;
}
for (const view of ['front', 'back', 'side']) {
  const upright = standing(view);
  for (const [pose, amount] of [['lean', 0.4], ['collapse', 0.9]]) {
    const angle = amount * Math.PI / 2;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    layers['combat_' + view + '_takedown_fall_' + pose] = sample(upright, (x,y) => {
      if (view !== 'side') return [x, 52 + (y - 52) / (1 - amount * (view === 'back' ? 0.8 : 0.6))];
      return [32 + (x - 32) * cos - (y - 36) * sin, 29 + (x - 32) * sin + (y - 36) * cos];
    });
  }
}
const front = standing('front');
layers.takedown_on_back = sample(front, (x,y) => [64 - x, 28 - (y - 29) / 0.84]);
layers.takedown_on_back_down = sample(front, (x,y) => [x, 28 + (y - 34) / 0.84]);
layers.takedown_on_back_side = sample(layers.takedown_on_back, (x,y) => [y, 63 - x]);

// Smoke Bomb: draw, raise, throw, impact. The separate cloud stays behind
// when Davis moves. The cast also includes its first puffs for fighter select.
Object.assign(spec.palette, {
  V: '#424963', v: '#6e7c99', R: '#a3b6c9', H: '#d5e4e9', I: '#f6fffc',
  Y: '#ffca54', O: '#ee6e35',
});
layers.fx_bomb = draw(28, 26, [
  '......Y.O', '.....OYO.', '...kkO.Y.', '...nDk...',
  '..kkkkk..', '.kvDVuuk.', 'knvVVuuuk', 'kVVVuuuuk',
  'kYYYYOOOk', 'kVVuuuuuk', '.kuuuuuk.', '..kkkkk..',
]);
function disk(canvas, x, y, r, color) {
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    if (i*i+j*j <= r*r+r/2 && canvas[y+j]?.[x+i] !== undefined) canvas[y+j][x+i] = color;
  }
}
function throwingArm(shoulder, elbow, wrist) {
  const arm = grid();
  function line([x,y], [u,v], radius, color) {
    const count = Math.max(Math.abs(x-u), Math.abs(y-v));
    for (let i=0; i<=count; i++) disk(arm, Math.round(x+(u-x)*i/count), Math.round(y+(v-y)*i/count), radius, color);
  }
  for (const edge of [1,0]) {
    line(shoulder, elbow, 1+edge, edge ? 'k' : 'S');
    line(elbow, wrist, 1+edge, edge ? 'k' : 's');
    disk(arm, ...wrist, 2+edge, edge ? 'k' : 's');
  }
  const cuff = shoulder.map((v,i) => Math.round((v+elbow[i])/2));
  line(shoulder,cuff,3,'k');
  line(shoulder,cuff,2,'m');
  arm[shoulder[1]-1][shoulder[0]-1] = 'g';
  arm[wrist[1]-1][wrist[0]] = 'a';
  return arm;
}
const [windup, ...burst] = ATTACKS.smokeBomb.frames;
const puffs = [
  // x, y and radius at full bloom
  [13,36,10], [49,30,10], [31,15,12], [22,27,11], [41,23,10],
  [18,44,10], [46,43,11], [31,34,14], [32,47,9],
];
const cloud = [...burst, 100, 100].map((duration, i) => {
  const canvas = grid(), name = 'fx_smoke_' + i;
  const spread = [0.35,0.77,1,1.18,1.34][i], size = [0.52,0.94,1,0.62,0.24][i];
  for (const [u,v,radius] of puffs) {
    const x = Math.round(32+(u-32)*spread), y = Math.round(50+(v-50)*spread);
    const r = Math.round(radius*size);
    disk(canvas,x,y,r,'V');
    disk(canvas,x,y-1,r-1,'v');
    disk(canvas,x-1,y-2,r-2,'R');
    if (r >= 5) {
      disk(canvas,x-2,y-3,r-4,'H');
      disk(canvas,x-3,y-r+2,1,'I');
    }
  }
  if (i < 2) for (const sign of [-1,1]) {
    for (let j=0; j<7; j++) disk(canvas,32+sign*(12+6*i+j),49-j,0,'Y');
    disk(canvas,32+sign*(14+7*i),34-i*9,1,'I');
  }
  layers[name] = canvas;
  return { from: name, duration };
});
spec.groups['Smoke Bomb'] = ['smokeBomb_*','smokeCloud'];
// Shoulder, then elbow / wrist / bomb centre for each pose.
const throws = {
  down: ['front',[40,23],[[44,30,39,32,39,29],[47,22,46,15,46,12],[45,29,39,34,38,37],[43,30,37,33,33,49]]],
  up: ['back',[40,23],[[45,30,43,33,44,30],[47,22,46,15,46,12],[46,29,42,33,42,36],[44,29,40,32,37,48]]],
  side: ['side',[31,23],[[28,30,34,32,36,29],[39,24,45,16,46,13],[40,28,44,34,44,37],[38,30,41,34,37,49]]],
};
for (const [dir,[view,shoulder,poses]] of Object.entries(throws)) {
  const rest = view + '_smoke_rest';
  if (view !== 'side') layers[rest] = layers[view+'_arms'].map(row => row.map((c,x) => x<32 ? c : '.'));
  const frames = poses.map(([ex,ey,wx,wy,bx,by],i) => {
    const arm = view + '_throw_' + i;
    layers[arm] = throwingArm(shoulder,[ex,ey],[wx,wy]);
    const body = [view+'_torso', ...(view === 'side' ? [] : [rest]), view+'_head',arm];
    return { duration: [90,120,75,windup-285][i], layers: [
      view+'_shadow', view+'_legs_stand', { layers: body, offset: [0,[0,-1,1,2][i]] },
      { from: 'fx_bomb', offset: [bx-32,by-33] },
    ] };
  });
  spec.animations['smokeBomb_'+dir] = { loop: false, frames: [...frames, ...cloud.slice(0,3)] };
}
spec.animations.smokeCloud = { loop: false, frames: cloud };
for (const anim of Object.values(spec.animations)) anim.frames.forEach(collect);

fs.mkdirSync(dest + '/frames', { recursive: true });
for (const name of names) {
  fs.writeFileSync(dest + '/frames/' + name + '.txt', layers[name].map(row => row.join('')).join('\n') + '\n');
}
fs.writeFileSync(dest + '/sprite.json', JSON.stringify(spec, null, 2) + '\n');
console.log('Davis: ' + names.size + ' layers, ' + Object.keys(spec.animations).length + ' animations.');
