import { ATTACKS, BODY } from './rules.js';
import { ANAND_THROW } from './anandThrows.js';
import { duelSpec } from './basementRing.js';
import { fighter } from '../fighters.js';

const specials = Object.entries(ATTACKS).filter(([,spec]) => spec.character);
const seconds = ms => Math.ceil(ms / 1000) + 's';

// A ready melee move can still miss. Use the same reach as the host, including
// the target's body for directional attacks and the run-up for Sprint Slam.
export function specialStatus(character, state, gap, cooldowns) {
  if (state.ko) return '';
  if (state.held?.move === 'squisher') return 'SQUEEZED!';
  if (state.held) return 'HELD  /  MASH TO ESCAPE';
  if (state.stun) return 'STUNNED  /  MASH  ' + seconds(state.stun);
  if (state.knockdown) return 'DOWN  ' + seconds(state.knockdown);
  if (state.attackLock) return 'DISARMED  ' + seconds(state.attackLock);
  if (state.smokeBomb) return 'INVISIBLE  /  ' + seconds(state.smokeBomb);
  if (state.guzzle) return 'GUZZLE  /  HALF DAMAGE  ' + seconds(state.guzzle);
  if (state.enraged) return 'ENRAGED  ' + seconds(state.enraged);
  const entry = specials.find(([,spec]) => spec.character === character);
  if (!entry) return '';
  const [name, base] = entry, spec = duelSpec(base);
  const label = fighter(character).special.name.toUpperCase();
  if (state.attack?.name === name) return label + (state.grapple ? '  /  HOLD' : '!');
  const remaining = state[name+'Cooldown'];
  if (cooldowns && remaining > 0) return label + '  /  ' + seconds(remaining);
  const reach = spec.projectile ? ANAND_THROW.range : spec.reach + (spec.radial ? 0 : BODY) + (spec.dash ?? 0);
  // Hide range hints when the opponent is invisible.
  return label + (spec.self || gap === null || gap <= reach ? '  /  READY' : '  /  MOVE CLOSER');
}

export function drawPower(g, f, x, now) {
  g.save();
  g.translate(x,291);
  if (f.guzzle || f.enraged) {
    const color = f.guzzle ? '#54f6ff' : '#ff5639';
    g.shadowBlur = 9;
    g.shadowColor = g.strokeStyle = g.fillStyle = color;
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(0,0,35,7,0,0,2*Math.PI);
    g.stroke();
    for (let i=0;i<12;i++) {
      const t = (now/850+i/12)%1;
      g.globalAlpha = 1-t;
      g.fillRect(Math.sin(i*31+now/400)*32,-t*115,3,f.guzzle?3:10);
    }
  }
  if (f.stun) {
    g.fillStyle='#ffdf4b';
    for (let i=0;i<3;i++) {
      const t=now/220+i*2*Math.PI/3, a=Math.cos(t)*24, b=-127+Math.sin(t)*5;
      g.fillRect(a-5,b-1,11,3);
      g.fillRect(a-1,b-5,3,11);
    }
  }
  const attack=f.attack, spec=ATTACKS[attack?.name];
  if (spec?.radial) {
    const age=attack.elapsed-spec.frames[0];
    g.strokeStyle=spec.disarm?'#e584ff':'#ffdf59';
    g.lineWidth=3;
    for (const lag of [0,80,160]) {
      const t=(age-lag)/300;
      if (t<0 || t>1) continue;
      g.globalAlpha=1-t;
      g.beginPath();
      g.ellipse(0,-54,5+t*spec.reach*1.5,12+t*55,0,0,Math.PI*2);
      g.stroke();
    }
  }
  if (spec?.dash && attack.elapsed < spec.frames[0]+spec.frames[1]) {
    const dir=attack.facing==='right'?1:-1;
    g.fillStyle='#ffad37';
    for (let i=0;i<6;i++) g.fillRect(-dir*15,-33-i*10,-dir*(23+((i*13+now/6)%33)),2);
  }
  g.restore();
}

export function drawThrows(view, state, project, now) {
  const {ctx:g, ids, scene} = view;
  g.save();
  for (const puddle of state.puddles) {
    if (!ids.includes(puddle.source)) continue;
    g.fillStyle='#65df65';
    g.beginPath();
    g.ellipse(project(puddle.x),291,ANAND_THROW.puddleRadius*1.5,6,0,0,Math.PI*2);
    g.fill();
    g.fillStyle='#e0ff98';
    for (let i=0;i<7;i++) g.fillRect(project(puddle.x)+i*9-27,288-(now/40+3*i)%15,3,3);
  }
  view.impacts = view.impacts.filter(shot => now-shot.at < 300);
  for (const shot of [...state.projectiles,...view.impacts]) {
    if (!ids.includes(shot.source)) continue;
    const frame = scene.textures.get('anand_objects').get(shot.kind);
    const t = shot.distance / ANAND_THROW.range;
    const age = shot.at ? (now-shot.at)/300 : 0;
    g.save();
    g.translate(project(shot.x),shot.at ? 229+age*48 : 218-38*Math.sin(t*Math.PI));
    if (shot.at) {
      g.globalAlpha=1-age;
      g.fillStyle=shot.explosion?'#ff731c':shot.kind==='soda'?'#89ec62':'#fff183';
      for (let k=0;k<10;k++) { g.rotate(Math.PI/5); g.fillRect(8+age*40,0,10,4); }
    }
    g.rotate(shot.at ? age*6 : t*7);
    g.scale(2,2);
    g.drawImage(frame.source.image,frame.cutX,frame.cutY,frame.cutWidth,frame.cutHeight,
      -frame.cutWidth/2,-frame.cutHeight/2,frame.cutWidth,frame.cutHeight);
    g.restore();
  }
  g.restore();
}
