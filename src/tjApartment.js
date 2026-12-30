import { playFacing } from '../export/pixelforge.js';
import { state } from './game.js';
import { tjUnlock } from './tjUnlock.js';
import { hud } from './ui/bridge.ts';
import { play, uiSound } from './sound.js';

const DOOR_REACH = 22, TALK_REACH = 24;
const MEETING = [
  'You made it to every floor, proved yourself in combat, and got a whole bathroom running. Nice work.',
  'You earned your place on the roster. You can pick me next time you choose a fighter.',
];

export class TjApartment {
  constructor(scene) {
    this.scene = scene;
    this.door = scene.level.props.find(sprite => sprite.pixelforgeObject?.prop === 'brock1_apartment_door'
      && sprite.pixelforgeObject?.type === 'locked_door');
    this.tj = scene.level.sprites.find(sprite => sprite.pixelforgeObject?.type === 'tj_meeting');
    this.open = false;
    this.dialog = null;
    if (this.tj) {
      if (this.tj.body) this.tj.body.enable = false;
      this.tj.setVisible(false);
      playFacing(this.tj, 'idle', 'left');
    }
    if (this.door && this.tj) {
      this.prompt = scene.add.text(0, 0, '', {
        fontFamily: 'monospace', fontSize: '10px', color: '#ffffff',
        backgroundColor: '#272338', padding: { x: 5, y: 3 },
      }).setOrigin(0.5, 1).setDepth(11000).setVisible(false).setInteractive({ useHandCursor: true });
      this.prompt.on('pointerdown', () => this.interact());
    }
    scene.events.once('shutdown', () => this.closeDialog());
  }

  target() {
    const { player } = this.scene.level;
    if (!this.prompt || !player?.active || this.scene.inLobby || this.scene.stairs.active || state.health <= 0) return null;
    if (this.open) {
      return this.tj.visible && Math.hypot(player.x - this.tj.x, player.y - this.tj.y) <= TALK_REACH ? this.tj : null;
    }
    const { left, right, top, bottom } = this.door.body;
    const dx = player.x - Math.max(left, Math.min(right, player.x));
    const dy = player.y - Math.max(top, Math.min(bottom, player.y));
    return Math.hypot(dx, dy) <= DOOR_REACH ? this.door : null;
  }

  interact() {
    if (this.dialog) return true;
    const target = this.target();
    if (!target) return false;
    if (!this.scene.combat || !this.scene.stairs.canTravel()) return true;
    if (target === this.tj) {
      if (tjUnlock.unlocked) this.show({ kind: 'meeting', text: 'Good to see you again. I’ll see you out there.', last: true });
      else this.show({ kind: 'meeting', text: MEETING[0], last: false });
    } else if (tjUnlock.canEnter) {
      this.open = true;
      play(this.scene, 'door');
      this.door.body.enable = false;
      this.door.setVisible(false);
      this.prompt.setVisible(false);
    } else {
      this.show({ kind: 'hint', tasks: tjUnlock.checklist() });
    }
    return true;
  }

  show(dialog) {
    this.scene.stairs.stopPlayer();
    this.prompt.setVisible(false);
    this.dialog = dialog;
    hud.set({ tjDialog: dialog });
  }

  continueDialog() {
    if (!this.dialog) return;
    if (this.dialog.kind === 'hint' || this.target() !== this.tj) {
      this.closeDialog();
      return;
    }
    if (!this.dialog.last) {
      this.show({ kind: 'meeting', text: MEETING[1], last: true });
      return;
    }
    this.closeDialog();
    if (tjUnlock.finishMeeting()) {
      hud.toast('TJ is now available in the fighter selector.');
      uiSound('unlock');
    }
  }

  closeDialog() {
    if (!this.dialog) return;
    this.dialog = null;
    hud.set({ tjDialog: null });
  }

  update() {
    const { scene, tj, door } = this;
    if (tj) tj.setVisible(this.open && scene.rooms.canSee(tj.x, tj.y));
    if (this.dialog && (scene.inLobby || state.health <= 0 || !this.target())) this.closeDialog();
    if (!this.dialog && hud.get().visible && !scene.koed && tjUnlock.takeInvitation()) {
      hud.toast('Private message from TJ. Meet me at my apartment on Floor 1.');
      uiSound('message');
    }
    if (!this.prompt) return;
    const target = this.dialog ? null : this.target();
    this.prompt.setVisible(!!target);
    if (target === tj) this.prompt.setPosition(tj.x, tj.y - 66).setText('[E] Talk to TJ');
    else if (target === door) this.prompt.setPosition(door.x, door.y - 87)
      .setText(tjUnlock.canEnter ? '[E] Open apartment' : '[E] Apartment hints');
  }
}
