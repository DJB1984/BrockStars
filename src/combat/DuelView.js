import { characterStats } from '../characters.js';
import { drawPower, drawThrows, specialStatus } from './duelEffects.js';
import { CENTER, LANE, laneX } from './basementRing.js';
import { BRUISE_TINT } from './enragedVisuals.js';
import { smokeOutline } from './smokeVisuals.js';
import './duel.css';

// The ring uses Canvas2D instead of Phaser's sprite renderer. Cache the same
// multiplicative tint per frame, including the hands drawn over a captive.
const bruisedFrames = new WeakMap();
function drawFrame(g, sprite, frame, bruised) {
  const { cutX, cutY, cutWidth: w, cutHeight: h } = frame;
  const x = -sprite.displayOriginX, y = -sprite.displayOriginY;
  if (!bruised) return g.drawImage(frame.source.image, cutX, cutY, w, h, x, y, w, h);
  let canvas = bruisedFrames.get(frame);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(frame.source.image, cutX, cutY, w, h, 0, 0, w, h);
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = '#' + BRUISE_TINT.toString(16).padStart(6, '0');
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(frame.source.image, cutX, cutY, w, h, 0, 0, w, h);
    bruisedFrames.set(frame, canvas);
  }
  g.drawImage(canvas, x, y);
}

// Project the live Phaser frames onto the ring apron. Combat, cooldowns and
// network prediction continue to run in the level, including for spectators.
export class DuelView {
  constructor(scene, net) {
    this.scene = scene;
    this.net = net;
    this.canvas = document.createElement('canvas');
    this.canvas.width = 640;
    this.canvas.height = 360;
    this.canvas.className = 'duel-view';
    this.ctx = this.canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.effects = [];
    this.impacts = [];
    const combat = snap => {
      if (!this.ids) return;
      for (const shot of snap.anandThrows?.impacts ?? []) {
        if (this.ids.includes(shot.source)) this.impacts.push({ ...shot, at: performance.now() });
      }
      for (const hit of snap.hits) {
        if (this.ids.includes(hit.target)) this.effects.push({ ...hit, at: performance.now() });
      }
      if (!snap.duel && !this.finish && snap.kos.some(k => this.ids.includes(k.victim))) {
        this.finish = performance.now() + 950;
      }
    };
    net.on('combat', combat);
    scene.events.once('shutdown', () => {
      net.off('combat', combat);
      this.canvas.remove();
    });
  }

  canHit(id) {
    const duel = this.net.combatState.duel;
    return !duel || duel.ids.includes(id) === duel.ids.includes(this.net.id);
  }

  update() {
    const { net, scene } = this;
    const duel = net.active && net.combatState.duel;
    const side = duel ? duel.ids.indexOf(net.id) : -1;
    const p = scene.level.player;
    const spectating = duel && side < 0 && scene.benches?.seat;
    if (spectating && !scene.inLobby) {
      this.ids = duel.ids;
      this.elapsed = duel.elapsed;
      this.finish = 0;
      this.facing = null;
      this.frozen = false;
      if (!this.canvas.isConnected) document.getElementById('game').append(this.canvas);
    } else if (side >= 0 && !scene.inLobby) {
      this.finish = 0;
      if (!this.ids && duel.elapsed < 0) {
        scene.combat.revive();
        scene.combat.rules.block = scene.combat.rules.dodge = null;
        scene.combat.swing = null;
      }
      this.ids = duel.ids;
      this.elapsed = duel.elapsed;
      this.facing = side ? 'left' : 'right';
      this.frozen = duel.elapsed < 0;
      // The host pulls a captive closer than the normal walking limit.
      const self = net.combatState.fighters[net.id];
      const charging = self?.attack?.name === 'sprintSlam';
      const x = this.frozen || charging ? duel.x[side] : self?.held?.x ?? laneX(p.x, side, duel.x[1-side]);
      if (this.frozen || p.x !== x || p.y !== LANE) p.body.reset(x, LANE);
      if (this.frozen) {
        p.controller.facing = this.facing;
        p.setFlipX(!!side).play(p.texture.key + '_idle_side', true);
      }
      if (!this.canvas.isConnected) document.getElementById('game').append(this.canvas);
    } else {
      this.facing = null;
      this.frozen = false;
      if (!this.ids || scene.inLobby || !net.active || !(this.finish > performance.now())) {
        this.ids = null;
        this.finish = 0;
        if (this.canvas.isConnected) this.canvas.remove();
        return;
      }
    }
    const pair = this.ids.map(id => id === net.id ? p : scene.remotes.shown.get(id)?.sprite);
    if (pair.every(s => s?.active)) this.draw(pair);
  }

  text(str, x, y, size, color, align='center', max=640) {
    const g = this.ctx;
    g.font = 'italic bold ' + size + 'px "Jersey 10", Impact, sans-serif';
    g.textAlign = align;
    g.lineJoin = 'round';
    g.lineWidth = Math.max(2, size/9);
    g.strokeStyle = '#100f21';
    g.strokeText(str,x,y,max);
    g.fillStyle = color;
    g.fillText(str,x,y,max);
  }

  stage() {
    const g = this.ctx;
    const rect = (x,y,w,h,c) => {g.fillStyle=c; g.fillRect(x,y,w,h);};
    rect(0,0,640,360,'#111123');
    for (let y=70;y<244;y+=10) for (let x=-24;x<640;x+=32) {
      rect(x+(y%20 ? 16:0),y,31,9,'#242039');
    }
    for (const side of [0,1]) {
      g.save();
      if (side) { g.translate(640,0); g.scale(-1,1); }
      const color = side ? '#2ce8f5':'#ff2459';
      for (const x of [14,116,193]) {
        rect(x,48,16,185,'#0e1124');
        rect(x+2,48,2,185,'#514363');
        for (let y=65;y<220;y+=26) rect(x+6,y,4,16,color);
      }
      for (let y=80;y<142;y+=14) {
        rect(0,y,204,10,'#16132c');
        rect(0,y+1,204,2,'#514465');
      }
      g.globalAlpha=0.12;
      g.fillStyle=color;
      g.beginPath(); g.moveTo(45,48); g.lineTo(99,48); g.lineTo(320,256); g.lineTo(78,256); g.fill();
      g.globalAlpha=1;
      for (let x=36;x<113;x+=16) {
        rect(x,70,15,10,color); rect(x+2,72,11,6,'white');
      }
      g.restore();
    }
    const sign = this.scene.textures.get('brawl_neon').get(0);
    g.shadowColor='#e61f78'; g.shadowBlur=22;
    g.drawImage(sign.source.image,sign.cutX,sign.cutY,sign.cutWidth,sign.cutHeight,200,74,240,60);
    g.shadowBlur=0;
    for (let y=158;y<229;y+=21) {
      rect(0,y,640,6,'#090e21');
      rect(0,y,640,3,y===158?'#ec3460':y===179?'#a9b8cd':'#2287d7');
    }
    for (let x of [10,610]) {
      rect(x,142,20,100,'#0e0e22');
      rect(x+2,144,16,94,x===10?'#ac2145':'#106399');
      for (let y=150;y<240;y+=21) rect(x-2,y,24,5,'#191529');
    }
    const floor = g.createLinearGradient(0,228,0,330);
    floor.addColorStop(0,'#45486e'); floor.addColorStop(0.7,'#939bbb'); floor.addColorStop(1,'#50547d');
    rect(0,228,640,102,floor);
    g.strokeStyle='#63688d';
    for(let x=-80;x<740;x+=80) {
      g.beginPath();g.moveTo(320+(x-320)*0.56,228);g.lineTo(x,330);g.stroke();
    }
    for (const y of [240,259,292,328]) rect(0,y,640,1,'#63688d');
    rect(0,330,640,30,'#121327');
    rect(0,331,320,3,'#ff2459'); rect(320,331,320,3,'#2ce8f5');
    for(let i=0;i<640;i+=12)rect(i,337,7,2,'#3b3c58');
  }

  draw(pair) {
    const g = this.ctx, snap = this.net.combatState;
    const now = performance.now();
    if (!this.backdrop) {
      this.stage();
      this.backdrop = document.createElement('canvas');
      this.backdrop.width=640; this.backdrop.height=360;
      this.backdrop.getContext('2d').drawImage(this.canvas,0,0);
    }
    g.drawImage(this.backdrop,0,0);
    const positions = pair.map((s,i) => {
      const f = snap.fighters[this.ids[i]];
      return snap.duel && (this.frozen || f?.attack?.name === 'sprintSlam')
        ? snap.duel.x[i] : f?.held?.x ?? s.x;
    });
    // Lock the camera to the ring. Each fighter's screen position depends only on their own feet.
    const scale = 2.5;
    const project = x => Math.round(320 + (x - CENTER) * 1.5);
    const seconds = Math.max(0,Math.floor(this.elapsed/1000));
    const clock = Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
    this.text(clock,320,34,29,'#ffcf58');
    this.text('KO',320,49,15,'#fff');
    // Draw the far arm behind the captive on either side of the ring.
    const order = snap.fighters[this.ids[0]]?.held?.move === 'squisher' ? [1,0] : [0,1];
    order.forEach(i => {
      const s = pair[i];
      const id = this.ids[i], f = snap.fighters[id];
      if (!f) return;
      // Keep the captive between Mark's palms at sprite scale, even though the ring compresses distances.
      const x = f.held?.move === 'squisher'
        ? project(positions[1-i]) + (positions[i] - positions[1-i]) * scale
        : project(positions[i]);
      const key = s.texture.key;
      const ratio = f.health/f.maxHealth;
      const color = i?'#35e6ff':'#ff4166';
      const frame = this.frozen ? this.scene.anims.get(key+'_idle_side').frames[0].frame : s.frame;
      const flip = f.held ? f.held.facing === 'left' : i === 1;
      if (!f.smokeBomb) {
        g.fillStyle='#25244188'; g.beginPath(); g.ellipse(x,291,14*scale,3*scale,0,0,Math.PI*2); g.fill();
        drawPower(g,f,x,now);
        g.save(); g.translate(x,291); g.scale(flip?-scale:scale,scale);
        drawFrame(g, s, frame, f.bruise);
        g.restore();
      } else if (id === this.net.id) {
        g.save(); g.translate(x,291); g.scale(flip?-scale:scale,scale);
        g.fillStyle = '#ff3838b3';
        for (const [dx,dy] of smokeOutline(s)) g.fillRect(dx,dy,1,1);
        g.restore();
      }
      if (s.smokeCloud?.active) {
        g.save(); g.translate(project(s.smokeCloud.x),291); g.scale(scale,scale);
        drawFrame(g, s.smokeCloud, s.smokeCloud.frame, false);
        g.restore();
      }
      const bx = i?353:55, px=i?586:8;
      g.fillStyle=color; g.fillRect(px,9,46,46);
      g.fillStyle='#161528'; g.fillRect(px+2,11,42,42);
      const portrait = this.scene.anims.get(key+'_idle_down')?.frames[0].frame;
      if (portrait) g.drawImage(portrait.source.image,portrait.cutX+18,portrait.cutY+3,28,28,px+2,11,42,42);
      g.fillStyle='#edf5fc';g.fillRect(bx,12,232,16);
      g.fillStyle='#441d3e';g.fillRect(bx+2,14,228,12);
      const width = Math.round(228*ratio), start=bx+2+(i?0:228-width);
      g.fillStyle=ratio<0.25?'#fd395d':'#ffac31';g.fillRect(start,14,width,12);
      g.fillStyle='#ffeb87';g.fillRect(start,14,width,4);
      const align = i?'right':'left', tx=i?581:59;
      this.text(characterStats(key).name.toUpperCase(),tx,45,20,color,align,110);
      this.text(this.scene.nameOf(id),tx,59,15,'white',align,166);
      this.text(f.health+' / '+f.maxHealth,i?355:285,43,13,'white',i?'left':'right');
      g.fillStyle=color;g.fillRect(i?487:55,62,98,2);
    });
    const gap = Math.abs(positions[0]-positions[1]);
    pair.forEach((sprite,i) => {
      const f = snap.fighters[this.ids[i]];
      if (!f) return;
      const hidden = snap.fighters[this.ids[1-i]]?.smokeBomb;
      const status = specialStatus(sprite.texture.key,f,hidden ? null : gap,snap.cooldownsEnabled);
      const color = f.stun || f.held || f.attackLock ? '#ffe17b' : i ? '#6cfaff' : '#ff91a3';
      this.text(status,i?626:14,97,16,color,i?'right':'left',174);
      if (f.bruise) this.text('BRUISED +25%  /  ' + Math.ceil(f.bruise/1000) + 's',
        i?626:14,116,15,'#ff92c7',i?'right':'left',174);
      const overlay = sprite.grappleOverlay;
      if (f.grapple && overlay?.visible) {
        const frame=overlay.frame;
        g.save();
        g.translate(project(positions[i]),291);
        g.scale(i?-scale:scale,scale);
        drawFrame(g, sprite, frame, f.bruise);
        g.restore();
      }
    });
    if (snap.anandThrows) drawThrows(this,snap.anandThrows,project,now);
    this.effects = this.effects.filter(h=>now-h.at<220);
    for (const hit of this.effects) {
      const i = this.ids.indexOf(hit.target);
      if (i<0 || snap.fighters[hit.target]?.smokeBomb) continue;
      const x=project(pair[i].x)+(i?-16:16), t=(now-hit.at)/220;
      g.save();g.globalAlpha=1-t;
      g.translate(x,206);g.fillStyle=hit.damage?'#fff98b':'#63faff';
      for(let j=0;j<10;j++){g.rotate(Math.PI/5);g.fillRect(5+t*44,0,25*(1-t),3);}
      g.restore();
    }
    const call = this.finish ? 'K.O.!' : this.elapsed < -550 ? 'ROUND 1' : this.elapsed < 220 ? 'FIGHT!' : '';
    if (call) {
      const fill = g.createLinearGradient(0,146,0,202);
      fill.addColorStop(0,'white'); fill.addColorStop(0.6,'#ffe470'); fill.addColorStop(1,'#ff6537');
      g.save();g.translate(320,177);g.rotate(-0.055);
      g.fillStyle='#d52a52';g.beginPath();
      for(let j=0;j<36;j++){
        const a=j*Math.PI/18, r=j%2?0.68:1;
        g.lineTo(Math.cos(a)*149*r,Math.sin(a)*53*r);
      }
      g.fill();g.restore();
      this.text(call,320,201,76,fill,'center',270);
    }
  }
}
