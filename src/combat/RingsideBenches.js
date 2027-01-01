// Seats follow the Pixel Forge props, so moving a bench moves both interaction points.
export class RingsideBenches {
  constructor(scene, net) {
    this.scene = scene;
    this.net = net;
    this.seats = scene.level.objects.filter(o => o.prop?.startsWith('brawl_bench_')).flatMap(o => {
      const west = o.prop.endsWith('_west');
      return [25,64].map(dy => ({
        id: o.id + '-' + dy, x: o.x + (west ? 24 : 20), y: o.y + dy + 8, west,
      }));
    });
    const button = this.button = document.createElement('button');
    button.className = 'bench-prompt';
    button.hidden = true;
    button.onclick = () => { button.blur(); this.interact(); };
    document.getElementById('game').append(button);
    scene.events.once('shutdown', () => button.remove());
    this.poses = new Map();
  }

  occupied(seat, simultaneous = false) {
    return this.net.active && Object.entries(this.net.players).some(([id,p]) =>
      p.level === this.scene.levelName && p.seat === seat.id && (!simultaneous || id < this.net.id));
  }

  nearest() {
    const {scene} = this, p = scene.level.player;
    if (!scene.stairs.canTravel() || scene.stairs.active || scene.stairs.nearby() || scene.duel.facing) return;
    const distance = s => Math.hypot(p.x - s.x, p.y - s.y);
    return this.seats.filter(s => distance(s) <= 34 && !this.occupied(s))
      .sort((a,b) => distance(a)-distance(b))[0];
  }

  interact() {
    if (this.seat) {
      this.stand();
      return true;
    }
    const seat = this.nearest();
    if (!seat) return false;
    this.seat = seat;
    this.button.classList.add("seated");
    const p = this.scene.level.player;
    p.body.reset(seat.x, seat.y);
    p.controller.facing = seat.west ? 'right' : 'left';
    p.setFlipX(!seat.west).play(p.texture.key + '_idle_side');
    return true;
  }

  stand() {
    if (!this.seat) return;
    const {x,y,west} = this.seat;
    this.seat = null;
    this.button.classList.remove("seated");
    this.scene.level.player.body.reset(x + (west ? 28 : -28), y);
  }

  update() {
    const {scene,net,button} = this;
    if (this.seat && (!scene.stairs.canTravel() || scene.combat.push || this.occupied(this.seat,true))) this.stand();
    const candidate = this.seat || this.nearest();
    button.hidden = !candidate || scene.inLobby;
    if (!button.hidden) {
      const label = this.seat ? '[E] Stand up' : '[E] Sit & watch';
      if (button.textContent !== label) button.textContent = label;
    }

    // Draw bent knees and boots below the side-facing idle pose for every seated avatar.
    const sitting = new Set();
    const pose = (sprite, seat) => {
      if (!seat || !sprite?.active || !sprite.visible || sprite.smoked) return;
      sitting.add(sprite);
      if (!this.poses.has(sprite)) {
        const legs = scene.add.graphics();
        const bar = (x,y,w,h,color) => legs.fillStyle(color).fillRect(x,y,w,h);
        bar(-6,-18,12,9,0x181425);
        bar(-5,-17,10,7,0x262b44);
        for (const [x,y] of [[-4,-15],[-7,-13]]) {
          bar(x,y,18,6,0x181425); bar(x+12,y,6,11,0x181425); bar(x+12,y+8,10,4,0x181425);
          bar(x+1,y+1,16,3,0x3a4466); bar(x+13,y+2,4,6,0x3a4466);
          bar(x+14,y+9,6,1,0x8b9bb4);
        }
        sprite.setCrop(0,0,sprite.width,sprite.displayOriginY-16);
        this.poses.set(sprite,legs);
      }
      this.poses.get(sprite).setPosition(sprite.x,sprite.y).setScale(seat.west ? 1 : -1,1).setDepth(sprite.depth+0.1);
    };
    pose(scene.level.player,this.seat);
    for (const [id,remote] of scene.remotes.shown) {
      const seatId = net.players[id]?.seat;
      if (seatId) pose(remote.sprite,this.seats.find(s => s.id === seatId));
    }
    for (const [sprite,legs] of this.poses) if (!sitting.has(sprite)) {
      if (sprite.active) sprite.setCrop();
      legs.destroy();
      this.poses.delete(sprite);
    }
  }
}
