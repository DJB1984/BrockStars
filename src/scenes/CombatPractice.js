import Phaser from 'phaser';
import { addPixelforgePlayer, pixelforgeFeel, installPixelforgePlay, drawPixelforgeBoxes, playFacing } from '../../export/pixelforge.js';
import { TitusCombat } from '../combat/TitusCombat.js';
import { HitFeel } from '../combat/hitFeel.js';
import { FightMarks } from '../combat/fightMarks.js';
import { AnandThrowEffects } from '../combat/anandThrowEffects.js';
import { CHARACTERS, isCharacter } from '../characters.js';
import { HealthPool, directionTo, ATTACKS, DODGE } from '../combat/rules.js';
import { DEV_BUILD } from '../devBuild.js';
import { net } from '../net/session.js';
import { isTjLocked } from '../tjUnlock.js';

export class CombatPractice extends Phaser.Scene {
  constructor() { super('combat-practice'); }
  create() {
    const requested = new URLSearchParams(location.search).get('character');
    const character = isCharacter(requested) && !isTjLocked(requested) ? requested : 'titus';
    const stats = CHARACTERS[character];
    this.characterLabel = stats.name;
    this.physics.world.setBounds(24, 100, 592, 200);
    this.cameras.main.setBackgroundColor('#171c29');
    const floor = this.add.graphics().setDepth(-5000);   // under the rings fightMarks.js draws at the feet
    floor.fillStyle(0x242d3e).fillRoundedRect(24, 90, 592, 220, 8);
    floor.lineStyle(1, 0x303c50);
    for (let x=40; x<616; x+=24) floor.lineBetween(x,100,x,300);
    for (let y=108; y<300; y+=24) floor.lineBetween(24,y,616,y);
    floor.lineStyle(2,0x52657c).strokeRoundedRect(24,90,592,220,8);
    const text = (x,y,value,size=12,color='#edf0f5') => this.add.text(x,y,value,{fontFamily:'monospace',fontSize:`${size}px`,color}).setDepth(200000);
    text(24,14,`${this.characterLabel.toUpperCase()} / COMBAT PRACTICE`,16,'#f0bb7e');
    this.special = Object.entries(ATTACKS).find(([, spec]) => spec.character === character);
    const spec = this.special?.[1];
    const specialText = spec ? `  S ${spec.label ?? this.special[0]}${spec.damage ? ` ${spec.damage}` : ''}` : '';
    text(24,38,`C Punch ${stats.punch}  X Kick ${stats.kick}  Z Headbutt ${stats.headbutt}  Hold V Block${specialText}${DODGE.enabled ? '  Shift Dodge' : ''}`,10);
    this.status=text(24,58,'',11);
    if (DEV_BUILD) {
      this.cooldownControl = text(24, 74, this.cooldownLabel(), 11, '#f0bb7e').setInteractive({ useHandCursor: true });
      const key = this.input.keyboard.addKey('T');
      const toggle = () => this.toggleCooldowns();
      this.cooldownControl.on('pointerdown', toggle);
      key.on('down', toggle);
      this.events.once('shutdown', () => key.off('down', toggle));
    }
    this.message=text(24,320,'Approach the partner to test your attacks.',11,'#aabbd1');
    text(24,340,'Arrows Move   P Sparring on/off   R Reset   B Hitboxes',10,'#aabbd1');
    this.feel=pixelforgeFeel(this);
    this.player=addPixelforgePlayer(this,280,220,character,{speed:stats.speed});
    this.partner=addPixelforgePlayer(this,character === 'tj' ? 308 : 345,220,'titus',{speed:CHARACTERS.titus.speed});
    this.partner.controller.override={};
    this.health=new HealthPool();
    this.partnerHealth=new HealthPool();
    const report=(target,attack,result) => {
      if (result?.perfect) this.message.setText(`${target===this.player?this.characterLabel:'Partner'}: perfect block! The ${attack} bounced off.`);
      if (result?.damage) this.message.setText(`${target===this.player?this.characterLabel:'Partner'}: ${result.blocked?'blocked ':''}${attack}, -${result.damage} HP${result.stagger?' / staggered':''}`);
    };
    this.hitFeel=new HitFeel(this,{me:()=>this.player});
    const landed=(attacker)=>(target,attack,result)=>{report(target,attack,result);this.hitFeel.land(attacker,target,attack,result);};
    const onWhiff=(sprite,move,facing)=>this.hitFeel.whiff(sprite,move,facing);
    const combatOptions = { onWhiff, cooldownsEnabled: () => net.cooldownsEnabled,
      onLaunch: (...args) => this.throwEffects.launch(...args),
      onConduct: (pulse) => this.marks.conductPulse(pulse) };
    this.combat=new TitusCombat(this,this.player,{...combatOptions,health:this.health,targets:()=>[this.partner],onHit:landed(this.player)});
    this.partnerCombat=new TitusCombat(this,this.partner,{...combatOptions,health:this.partnerHealth,targets:()=>[this.player],onHit:landed(this.partner)});
    this.throwEffects = new AnandThrowEffects(this, {
      fighters: () => [this.player, this.partner],
      onHit: (attacker, target, move, result, origin) => {
        report(target, move, result);
        this.hitFeel.land(attacker, target, move, result, { origin });
      },
    });
    for(const c of [this.combat,this.partnerCombat]) c.sprite.on('pixelforge-attack',()=>{if(c.rules.attack)this.hitFeel.swing(c.sprite,c.rules.attack.name);});
    // Rings, "MASH!" and wind-up telegraphs for both fighters, as in a level.
    const superReady = ({ rules }) => {
      const move = Object.keys(ATTACKS).find(name => ATTACKS[name].character === rules.character);
      return !!move && rules.health.value > 0 && !rules.attackLockRemaining(this.time.now) && !rules.isCoolingDown(move, this.time.now)
        && !(move === 'enraged' && rules.isEnraged(this.time.now))
        && !(move === 'guzzle' && (rules.attack?.name === move || rules.guzzleRemaining(this.time.now)));
    };
    const marked=(c,mine)=>({sprite:c.sprite,mine,alive:c.rules.health.value>0,superReady:superReady(c),
      guzzling:c.rules.guzzleRemaining(this.time.now)>0,
      attackLocked:!!c.rules.attackLockRemaining(this.time.now),mash:c.rules.canMashHold||this.time.now<c.rules.stunUntil});
    this.marks=new FightMarks(this,()=>[marked(this.combat,true),marked(this.partnerCombat,false)]);
    this.marks.follow(this.combat);this.marks.follow(this.partnerCombat);
    this.player.controller.facing='right';
    this.partner.controller.facing='left';
    playFacing(this.player,'idle','right');
    playFacing(this.partner,'idle','left');
    this.labels=[text(40,108,'',11),text(420,108,'',11,'#b1d4ff')];
    this.sparring=false;
    this.nextStrike=0;
    this.strikeIndex=0;
    this.controls=this.input.keyboard.addKeys('P,R,B');
    this.debug=this.add.graphics().setDepth(199999);
    installPixelforgePlay(this,{name:'combat-practice',player:this.player},{extra:()=>({health:this.health.value,partnerHealth:this.partnerHealth.value,combat:this.combat.snapshot(),partnerCombat:this.partnerCombat.snapshot(),sparring:this.sparring})});
  }
  cooldownLabel() { return `Cooldowns ${net.cooldownsEnabled ? 'ON' : 'OFF'} (T)`; }
  toggleCooldowns() {
    net.setDevCooldowns(!net.cooldownsEnabled);
    this.cooldownControl.setText(this.cooldownLabel());
  }
  update(time,delta) {
    this.health.update(delta); this.partnerHealth.update(delta);
    if (Phaser.Input.Keyboard.JustDown(this.controls.P)) { this.sparring=!this.sparring; this.nextStrike=time+600; }
    if (Phaser.Input.Keyboard.JustDown(this.controls.R)) { this.scene.restart(); return; }
    if (Phaser.Input.Keyboard.JustDown(this.controls.B)) this.showBoxes=!this.showBoxes;
    const dx=this.player.x-this.partner.x,dy=this.player.y-this.partner.y;
    const invisible = this.combat.rules.smokeRemaining(time) > 0;
    if (!invisible && !this.partnerCombat.rules.attack && !this.partnerCombat.rules.block) this.partner.controller.facing=directionTo(dx,dy)??'left';
    const input={};
    if (this.sparring && !invisible && this.health.value>0 && this.partnerHealth.value>0 && time>=this.nextStrike && Math.hypot(dx,dy)<42) {
      input[['punch','kick','headbutt'][this.strikeIndex++%3]]=true;
      this.nextStrike=time+2000;
    }
    this.partner.controller.override=this.partnerKeys??input;   // a test drives the partner by setting partnerKeys
    const c=this.combat.snapshot();
    const block=c.blocking?`Blocking ${c.blockFacing} ${(c.blockRemaining/1000).toFixed(1)}s`:c.blockCooldown?`Block ready in ${(c.blockCooldown/1000).toFixed(1)}s`:'Block ready';
    const left = this.special ? c.cooldowns[this.special[0]] : 0;
    const special = c.smokeRemaining ? ` | Invisible ${(c.smokeRemaining/1000).toFixed(1)}s`
      : c.guzzleRemaining ? ` | Guzzle active ${(c.guzzleRemaining/1000).toFixed(1)}s`
      : this.special ? ` | S ${left ? `${(left/1000).toFixed(1)}s` : 'Ready'}` : '';
    const attack = ATTACKS[c.attack]?.label ?? c.attack;
    const bruise = this.partnerCombat.rules.bruiseRemaining(time);
    const status = bruise ? '  |  Bruised +25% ' + (bruise/1000).toFixed(1) + 's' : '';
    this.status.setText(`${block} | Sparring ${this.sparring?'ON':'OFF'} | ${c.stunRemaining ? `Stunned ${(c.stunRemaining/1000).toFixed(1)}s / healing blocked` : c.held ? 'In headlock' : c.knockdownRemaining ? 'Knocked down' : attack??'Ready'}${special}${status}`);
    [this.combat,this.partnerCombat].forEach(({rules},i)=>{
      const {health}=rules, locked=rules.attackLockRemaining(time);
      this.labels[i].setText(`${i?'Partner':this.characterLabel} ${Math.round(health.value*10)/10}/${health.max}${locked ? ` | PC ${Math.ceil(locked/1000)}s` : ''}`);
    });
    if (!this.health.value || !this.partnerHealth.value) this.message.setText('0 HP reached. Press R to reset this practice session.');
    this.debug.clear();
    if (this.showBoxes) {
      drawPixelforgeBoxes(this.debug,[this.player,this.partner]);
      this.combat.drawReach(this.debug);this.partnerCombat.drawReach(this.debug);
    }
  }
}
