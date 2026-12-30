import { playFacing } from '../export/pixelforge.js';
import { releaseTouch } from './combat/touch.js';
import { state } from './game.js';
import { net } from './net/session.js';
import { hud } from './ui/bridge.ts';

const REACH = 20;
const COOLDOWN = 30_000;
const FADE = 180;
const WALK_TIME = 1440;
const BACKGROUND = 0x181425;
const STEPS = 9;
const TREAD = 23;
const RISE = 10;
const BOTTOM = 87;
const FIRST_STEP = -104;
const LAST_STEP = FIRST_STEP + (STEPS - 1) * TREAD;
const TOP = BOTTOM - (STEPS - 1) * RISE;
const floorLabel = level => level === 'brock_basement' ? 'Basement' : `Floor ${level.replace(/^brock/, '')}`;

export class StairTravel {
  constructor(scene) {
    this.scene = scene;
    this.readyAt = 0;
    this.travel = null;
    this.selection = null;
  }

  create(arriving) {
    const scene = this.scene;
    this.stairs = scene.level.objects.filter(object => object.type === 'stairs');
    this.travel = null;
    this.selection = null;
    const button = () => scene.add.text(0, 0, '', {
      fontFamily: 'monospace', fontSize: '10px', color: '#ffffff',
      backgroundColor: '#272338', padding: { x: 5, y: 3 },
    }).setOrigin(0.5, 1).setDepth(11000).setVisible(false).setInteractive({ useHandCursor: true });
    this.prompt = button();
    this.prompt.on('pointerdown', () => this.interact());
    this.up = button().on('pointerdown', () => this.choose('up'));
    this.down = button().on('pointerdown', () => this.choose('down'));
    if (arriving) {
      this.readyAt = performance.now() + COOLDOWN;
      scene.cameras.main.fadeIn(FADE, 24, 20, 37);
    }
  }

  get active() { return this.travel !== null || this.selection !== null; }

  cooldownRemaining() {
    return net.cooldownsEnabled ? Math.max(0, this.readyAt - performance.now()) : 0;
  }

  nearby() {
    const player = this.scene.level.player;
    return player?.active && this.stairs.find(stair => Math.hypot(stair.x - player.x, stair.y - player.y) <= REACH);
  }

  canTravel() {
    const { scene } = this;
    if (scene.inLobby || scene.koed || state.health <= 0 || !scene.level.player?.active) return false;
    const { rules, controller } = scene.combat;
    const now = scene.time.now;
    return !rules.attack && !rules.block && !rules.dodge && !rules.heldBy
      && now >= Math.max(rules.stunUntil, rules.staggerUntil, rules.knockedDownUntil, controller.stunnedUntil ?? 0);
  }

  // Return true when E belongs to a stairwell, including during its cooldown.
  interact() {
    if (this.travel) return true;
    if (this.selection) {
      this.closeSelection();
      return true;
    }
    const stair = this.nearby();
    if (!stair) return false;
    if (!this.canTravel() || this.cooldownRemaining()) return true;

    const routes = this.routes(stair);
    if (routes.length === 0) return true;
    this.stopPlayer();
    if (routes.length === 1) this.depart(routes[0]);
    else {
      this.selection = routes;
      this.up.setPosition(stair.x, stair.y - 88).setText(`[↑] ${floorLabel(routes[0].to)}`).setVisible(true);
      this.down.setPosition(stair.x, stair.y - 70).setText(`[↓] ${floorLabel(routes[1].to)}`).setVisible(true);
      this.prompt.setPosition(stair.x, stair.y - 52).setText('[E] Cancel').setVisible(true);
    }
    return true;
  }

  routes(stair) {
    const scene = this.scene;
    const routes = [{ to: stair.to, direction: stair.props?.direction }];
    if (stair.props?.down) routes.push({ to: stair.props.down, direction: 'down' });
    return routes.flatMap(route => {
      const destination = scene.cache.tilemap.get(route.to)?.data.pixelforge?.objects?.find(object =>
        object.type === 'stairs' && object.name === stair.name
        && (object.to === scene.levelName || object.props?.down === scene.levelName));
      return destination ? [{ ...route, destination }] : [];
    });
  }

  closeSelection() {
    this.selection = null;
    this.up.setVisible(false);
    this.down.setVisible(false);
    this.prompt.setVisible(false);
  }

  choose(direction) {
    const route = this.selection?.find(option => option.direction === direction);
    if (!route || !this.canTravel() || this.cooldownRemaining()) return;
    this.closeSelection();
    this.depart(route);
  }

  stopPlayer() {
    const scene = this.scene;
    const player = scene.level.player;
    player.body.setVelocity(0, 0);
    playFacing(player, 'idle', player.controller.facing);
    scene.combat.rules.buffered = null;
    releaseTouch();
  }

  depart(route) {
    const scene = this.scene;
    hud.set({ visible: false });
    this.prompt.setVisible(false);
    this.travel = {
      ...route, start: scene.time.now,
      cutscene: makeCutscene(scene, scene.level.player, route.direction, route.to),
    };
  }

  update(time) {
    const travel = this.travel;
    if (travel) {
      // A hit at the departure landing can interrupt travel before the fighter gets away.
      if (!this.canTravel()) {
        travel.cutscene.destroy();
        this.travel = null;
        hud.set({ visible: true });
        return;
      }
      this.scene.footsteps.track(travel.cutscene.walker, true, 'concrete');
      if (travel.cutscene.frame(time - travel.start)) {
        const { x, y } = travel.destination;
        this.scene.scene.restart({ level: travel.to, playerPosition: [x, y], arrivingByStairs: true });
      }
      return;
    }
    if (this.selection) {
      if (!this.canTravel() || !this.nearby() || this.cooldownRemaining()) this.closeSelection();
      return;
    }
    const stair = this.nearby();
    this.prompt.setVisible(!!stair && this.canTravel());
    if (!this.prompt.visible) return;
    const seconds = Math.ceil(this.cooldownRemaining() / 1000);
    const direction = stair.props?.direction === 'up' ? 'upstairs' : 'downstairs';
    const action = stair.props?.down ? '[E] Choose floor' : `[E] Go ${direction}`;
    this.prompt.setPosition(stair.x, stair.y - 52)
      .setText(seconds > 0 ? `Stairs ready in ${seconds}s` : action);
  }
}

function makeCutscene(scene, player, direction, destination) {
  const cover = scene.add.rectangle(0, 0, 1, 1, BACKGROUND).setOrigin(0).setScrollFactor(0).setDepth(210000);
  const stage = scene.add.container().setScrollFactor(0).setDepth(210001);
  const landing = scene.add.graphics();
  landing.fillStyle(0x262b44).fillRect(-176, -76, 352, 190);
  landing.fillStyle(0x3a4466).fillRect(-171, -72, 342, 176);
  landing.lineStyle(1, 0x262b44);
  for (let y = -54; y <= 100; y += 18) landing.lineBetween(-171, y, 171, y);

  // Doors at both ends, with the handrail running between the landings.
  for (const [x, y] of [[-164, BOTTOM], [120, TOP]]) {
    landing.fillStyle(0x262b44).fillRect(x, y - 64, 44, 64);
    landing.fillStyle(0x193c3e).fillRect(x + 4, y - 59, 36, 59);
    landing.fillStyle(0x3e8948).fillRect(x + 5, y - 57, 34, 3);
  }
  landing.lineStyle(3, 0x8b9bb4).lineBetween(FIRST_STEP, BOTTOM - 28, LAST_STEP, TOP - 28);
  for (let step = 0; step < STEPS; step++) {
    const x = FIRST_STEP + step * TREAD, y = BOTTOM - step * RISE;
    if (step % 2 === 0) landing.fillStyle(0x5a6988).fillRect(x, y - 28, 3, 28);
    landing.fillStyle(0x262b44).fillRect(x, y, TREAD, 100 - y);
    landing.fillStyle(0x8b9bb4).fillRect(x, y, TREAD, 3);
  }
  landing.fillStyle(0x8b9bb4).fillRect(-164, BOTTOM, 60, 3).fillRect(LAST_STEP + TREAD, TOP, 61, 3);
  stage.add(landing);

  const walker = scene.add.sprite(0, 0, player.texture.key).setOrigin(player.originX, player.originY);
  const ascending = direction === 'up';
  playFacing(walker, 'walk', ascending ? 'right' : 'left');
  stage.add(walker);

  const floor = scene.add.text(0, -93, `Brock Hall  /  ${floorLabel(destination)}`, {
    fontFamily: 'monospace', fontSize: '13px', color: '#e5eff0',
  }).setOrigin(0.5);
  stage.add(floor);

  const clamp = value => Math.max(0, Math.min(1, value));
  const frame = elapsed => {
    const { width, height } = scene.scale;
    cover.setSize(width, height).setAlpha(clamp(elapsed / FADE));
    stage.setPosition(Math.round(width / 2), Math.round(height / 2))
      .setScale(Math.min(1, width / 368, height / 230))
      .setAlpha(Math.min(clamp(elapsed / FADE), clamp((WALK_TIME + 2 * FADE - elapsed) / FADE)));
    const progress = clamp((elapsed - FADE) / WALK_TIME);
    const x = Math.round(-144 + 287 * (ascending ? progress : 1 - progress));
    const step = Math.max(0, Math.min(STEPS - 1, Math.floor((x - FIRST_STEP) / TREAD)));
    walker.setPosition(x, BOTTOM - step * RISE);
    return elapsed >= WALK_TIME + 2 * FADE;
  };
  frame(0);
  return { walker, frame, destroy: () => { cover.destroy(); stage.destroy(); } };
}
