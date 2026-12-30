import { ART } from '../art.js';
import { loadSheet, type Sheet } from './Sprite';
import { Burst } from './burst';
import { artUnit, lean, pickLayout, type PickBox, type PickLayout, type Slice } from './pickLayout';

// Paints the fighter pick on one low-resolution canvas (a canvas pixel is `unit` CSS px), so the slanted
// edges, bursts, names and sprites are all real pixels. It's stored at twice that (FINE), so sprites and names
// can also be drawn at half steps, 1.5 canvas pixels to one of theirs, and stay crisp. The slices' edges are springs: highlighting a fighter
// widens their slice, opening one pushes the others off the screen, and going from one open fighter to the
// next wipes across. It only repaints when something moved.

export type PickFighter = { id: string; name: string; accent: string; special: string; locked: boolean };
type Rect = { x: number; y: number; w: number; h: number };
export type PickScene = {
  box: PickBox;
  active: number;
  open: boolean;
  stage: Rect | null;                                   // where the open fighter stands, CSS px
  name: (Rect & { align: 'left' | 'center' }) | null;   // where their name goes
};

type Spring = { at: number; v: number; to: number };
type Strip = { from: Spring; to: Spring; top: Spring; bottom: Spring };
type Pose = { x: Spring; y: Spring; s: Spring };
type Text = { white: HTMLCanvasElement; ink: HTMLCanvasElement; w: number; h: number; art: Map<string, HTMLCanvasElement> };
type Actor = { sheet: Sheet; image: CanvasImageSource; origin: [number, number]; anim: string; start: number; tall: number; cut: Map<string, HTMLCanvasElement> };

const INK = '#12212a', WHITE = '#f8f8f8';
const WIPE = ['#b83028', '#d86830', '#f0a040', INK];    // the badge's sunset
const WIPE_MS = 260, SPECIAL_DELAY = 280, SLAM_MS = 120;
const FINE = 2;
const TALL = 59;       // a fighter's height in sprite px, until their sheet has loaded
const FACE = 26;       // how much of them, from the top, is face

const half = (v: number) => Math.floor(v * 2 + 1e-6) / 2;
const clampTo = (min: number, v: number, max: number) => Math.max(min, Math.min(max, v));
const spring = (at: number): Spring => ({ at, v: 0, to: at });
const mix = (a: string, b: string, t: number) => {
  const at = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `rgb(${[0, 1, 2].map((i) => Math.round(at(a, i) * (1 - t) + at(b, i) * t)).join(' ')})`;
};
const canvasOf = (width: number, height: number) => Object.assign(document.createElement('canvas'), { width, height });

export class PickCanvas {
  private ctx: CanvasRenderingContext2D;
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private unit = 2;
  private w = 1;
  private h = 1;
  private layout!: PickLayout;
  private runs: { c: number; n: number; off: number }[] = [];
  private shades = new Map<string, CanvasPattern>();
  private strips: Strip[] = [];
  private poses: Pose[] = [];
  private actors: (Actor | null)[];
  private burst!: Burst;
  private texts = new Map<string, Text>();
  private scene: PickScene | null = null;
  private hotAt = 0;          // when the current slice was highlighted or opened: its burst starts then
  private specialAt = 0;
  private fightAt = 0;
  private wipeAt = 0;
  private last = 0;
  private painted = '';
  private request = 0;
  private dead = false;

  constructor(private canvas: HTMLCanvasElement, private fighters: PickFighter[]) {
    this.ctx = canvas.getContext('2d')!;
    this.actors = fighters.map(() => null);
    fighters.forEach((f, i) => { this.load(f, i).catch(() => {}); });
    document.fonts.load('80px "Jersey 10"').catch(() => {}).then(() => { this.texts.clear(); this.painted = ''; });
    this.request = requestAnimationFrame(this.tick);
  }

  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.request);
  }

  private async load(f: PickFighter, i: number) {
    const image = new Image();
    image.src = `${ART}${f.id}.png`;
    const [sheet] = await Promise.all([loadSheet(f.id), image.decode()]);
    if (this.dead) return;
    let source: CanvasImageSource = image;
    if (f.locked) {   // only their outline until they're unlocked
      const dark = canvasOf(image.width, image.height), ctx = dark.getContext('2d')!;
      ctx.drawImage(image, 0, 0);
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = INK;
      ctx.fillRect(0, 0, dark.width, dark.height);
      source = dark;
    }
    this.actors[i] = { sheet, image: source, origin: sheet.meta.pixelforge?.origin ?? [32, 52], anim: 'idle_down', start: performance.now(), tall: this.measure(sheet, image, f.id), cut: new Map() };
    if (this.scene) this.update(this.scene);
    this.painted = '';
  }

  // How far the idle pose reaches above the feet.
  private measure(sheet: Sheet, image: HTMLImageElement, id: string) {
    const tag = sheet.meta.frameTags.find((t) => t.name === `${id}_idle_down`), { x, y, w, h } = sheet.frames[String(tag?.from ?? 0)].frame;
    const ctx = canvasOf(w, h).getContext('2d')!;
    ctx.drawImage(image, x, y, w, h, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);
    let first = 3;
    while (first < data.length && !data[first]) first += 4;
    return (sheet.meta.pixelforge?.origin[1] ?? 52) - Math.floor((first - 3) / 4 / w);
  }

  update(next: PickScene) {
    const now = performance.now(), prev = this.scene;
    const { width, height } = next.box;
    if (!width || !height) return;
    const resized = !prev || prev.box.width !== width || prev.box.height !== height || prev.box.head !== next.box.head;
    this.layout = pickLayout(next.box, this.fighters.length, next.active);
    if (resized) this.resize(width, height);
    this.scene = next;

    const switched = !prev || prev.active !== next.active, turned = !prev || prev.open !== next.open;
    const strips = this.fighters.map((_, i) => this.stripFor(i, next));
    if (!prev) {
      const { hi } = this.reach;   // the wall sweeps in from the far side
      this.strips = strips.map((t, i) => ({ from: spring(this.layout.slices[i].first ? t.from : hi), to: spring(hi), top: spring(t.top), bottom: spring(t.bottom) }));
    }
    strips.forEach((t, i) => {
      for (const side of ['from', 'to', 'top', 'bottom'] as const) this.strips[i][side].to = t[side];
    });

    const poses = this.fighters.map((_, i) => this.poseFor(i, next));
    if (!prev) this.poses = poses.map((p) => ({ x: spring(p.x), y: spring(p.y), s: spring(p.s) }));
    poses.forEach((p, i) => {
      const pose = this.poses[i];
      // Already open: the next fighter is revealed by the wipe, sliding the last few pixels into place.
      const wiped = next.open && prev?.open && switched && i === next.active;
      if (wiped) {
        const from = next.active > prev.active ? 26 : -26;
        pose.x = spring(p.x + (this.layout.tall ? 0 : from));
        pose.y = spring(p.y + (this.layout.tall ? from : 0));
        pose.s = spring(p.s);
      }
      pose.x.to = p.x; pose.y.to = p.y; pose.s.to = p.s;
    });
    if (this.reduced || (resized && prev)) this.settle();

    if (switched || turned) {
      this.hotAt = now;
      this.actors.forEach((a) => { if (a) { a.anim = 'idle_down'; a.start = now; } });
      this.specialAt = next.open ? now + SPECIAL_DELAY : 0;
    }
    this.painted = '';
  }

  // Do the open fighter's special again.
  replay() {
    if (this.scene?.open && !this.fightAt) { this.specialAt = performance.now(); this.hotAt = this.specialAt; }
  }

  // Throws the punch, then the sunset wipes the screen. Returns how long that takes.
  fight() {
    if (this.reduced || !this.scene) return 0;
    const actor = this.actors[this.scene.active], now = performance.now();
    this.fightAt = now;
    this.hotAt = now;   // the blast goes off again behind the punch
    this.specialAt = 0;
    let swing = 200;
    if (actor) {
      actor.anim = 'punch_down';
      actor.start = now;
      const { frames, total } = this.clip(actor);
      swing = total - frames[frames.length - 1].duration;
    }
    this.wipeAt = now + swing;
    return swing + WIPE_MS;
  }

  private resize(width: number, height: number) {
    const u = this.unit = artUnit(width, height);
    const w = this.w = Math.ceil(width / u), h = this.h = Math.ceil(height / u);
    this.canvas.width = w * FINE;
    this.canvas.height = h * FINE;
    this.canvas.style.width = `${w * u}px`;
    this.canvas.style.height = `${h * u}px`;

    const { tall } = this.layout, cross = tall ? w : h;
    this.runs = [];
    for (let c = 0; c < cross; c++) {
      const off = Math.round(lean(this.layout, c * u) / u), run = this.runs[this.runs.length - 1];
      if (run?.off === off) run.n++;
      else this.runs.push({ c, n: 1, off });
    }

    this.shades.clear();
    this.burst = new Burst(w, h);
  }

  // A stepped shadow under the names, across one lane: along its bottom when wide, on its right when tall.
  private shade(top: number, bottom: number) {
    const key = `${top}:${bottom}`, { tall } = this.layout, size = tall ? this.w : this.h;
    let pattern = this.shades.get(key);
    if (pattern) return pattern;
    const tile = tall ? canvasOf(size, 4) : canvasOf(4, size), ctx = tile.getContext('2d')!;
    ctx.fillStyle = INK;
    for (let c = top; c < bottom; c++) {
      const depth = Math.max(0, ((c - top) / (bottom - top) - 0.45) / 0.55);
      ctx.globalAlpha = Math.ceil(depth * 5) * 0.13;
      ctx.fillRect(tall ? c : 0, tall ? 0 : c, tall ? 1 : 4, tall ? 4 : 1);
    }
    pattern = this.ctx.createPattern(tile, 'repeat')!;
    this.shades.set(key, pattern);
    return pattern;
  }

  // Just past either end of the screen, whatever the lean.
  private get reach() {
    const { skew, main } = this.layout, u = this.unit;
    return { lo: -Math.ceil(skew / u) - 8, hi: Math.ceil((main + skew) / u) + 8 };
  }

  private get reachAcross() { return Math.ceil(this.layout.skew / this.unit / 2) + 1; }

  // Where slice `i` belongs, in canvas pixels: on the wall, filling the screen, or pushed off it.
  private stripFor(i: number, { active, open }: PickScene) {
    const u = this.unit, { lo, hi } = this.reach, slice = this.layout.slices[i], cross = this.layout.tall ? this.w : this.h;
    const wall = {
      from: slice.first ? lo : Math.round(slice.from / u), to: slice.last ? hi : Math.round(slice.to / u),
      top: Math.round(slice.top / u), bottom: slice.lane === this.layout.lanes - 1 ? cross : Math.round(slice.bottom / u),
    };
    if (!open) return wall;
    if (i === active) return { from: lo, to: hi, top: 0, bottom: cross };
    const lane = this.layout.slices[active].lane;
    if (slice.lane !== lane) return { ...wall, top: slice.lane < lane ? 0 : cross, bottom: slice.lane < lane ? 0 : cross };
    return { top: 0, bottom: cross, ...(i < active ? { from: lo, to: lo } : { from: hi, to: hi }) };
  }

  // Where fighter `i` stands (their feet) and how big, in canvas pixels.
  private poseFor(i: number, { box, active, open, stage }: PickScene) {
    const u = this.unit, { tall, slices } = this.layout, slice = slices[i], hot = i === active;
    const body = this.actors[i]?.tall ?? TALL;
    if (open && hot && stage) {
      const s = clampTo(1, half(Math.min((stage.h / u - 3) / (TALL + 2), stage.w / u / 52)), 7);
      return { x: Math.round((stage.x + stage.w / 2) / u), y: Math.round((stage.y + stage.h) / u) - 2 * s, s };
    }
    if (tall) {
      const x = Math.round((slice.top + (slice.bottom - slice.top) * 0.27) / u);
      const { from, size } = this.band(slice, x, box);
      if (hot) {
        const s = clampTo(1.5, half((size - 10) / 30), 4);
        return { x, s, y: Math.round(from + 6 + body * s) };
      }
      const s = clampTo(1, half(size / (FACE - 2)), 3);
      return { x, s, y: Math.round(from + size / 2 + (body - FACE / 2) * s) };
    }
    const top = Math.max(slice.top, box.head) / u, room = slice.bottom / u - top - 24;
    const big = Math.max(1, half(room / (TALL + 2))), s = hot ? big : Math.max(1, big - (big < 3 ? 0.5 : 1));
    const y = Math.round(top + (room + TALL * s) / 2);
    return { x: this.centre(slice, y - (body - FACE / 2) * s, box), y, s };
  }

  // The part of a stacked slice that shows at `x`, in canvas pixels.
  private band({ from, to, first, last }: Slice, x: number, { head, pad }: PickBox) {
    const u = this.unit, off = lean(this.layout, x * u);
    const top = first ? head : from + off, bottom = last ? this.layout.main - pad.bottom : to + off;
    return { from: top / u, size: (bottom - top) / u };
  }

  // The middle of a side-by-side slice at height `y`, keeping to the part that's on the screen.
  private centre({ from, to, first, last }: Slice, y: number, { pad }: PickBox) {
    const u = this.unit, off = lean(this.layout, y * u);
    const left = Math.max(first ? 0 : from + off, pad.left * 0.6);
    const right = Math.min(last ? this.layout.main : to + off, this.layout.main - pad.right * 0.6);
    return Math.round((left + right) / 2 / u);
  }

  private get springs() { return [...this.strips.flatMap((t) => [t.from, t.to, t.top, t.bottom]), ...this.poses.flatMap((p) => [p.x, p.y, p.s])]; }
  private settle() { for (const s of this.springs) { s.at = s.to; s.v = 0; } }

  private move(dt: number) {
    let moving = false;
    for (const s of this.springs) {
      if (s.at === s.to) continue;
      moving = true;
      for (let left = dt; left > 0; left -= 1 / 240) {
        const t = Math.min(left, 1 / 240);
        s.v += ((s.to - s.at) * 420 - s.v * 34) * t;
        s.at += s.v * t;
      }
      if (Math.abs(s.to - s.at) < 0.04 && Math.abs(s.v) < 2) { s.at = s.to; s.v = 0; }
    }
    return moving;
  }

  private clip(actor: Actor) {
    const { frameTags } = actor.sheet.meta, id = this.fighters[this.actors.indexOf(actor)].id;
    const tag = frameTags.find((t) => t.name === `${id}_${actor.anim}`) 
      ?? frameTags.find((t) => t.name === `${id}_idle_down`) ?? frameTags[0];
    const frames = [];
    for (let i = tag.from; i <= tag.to; i++) frames.push(actor.sheet.frames[String(i)]);
    return { frames, total: frames.reduce((sum, f) => sum + f.duration, 0) };
  }

  // One frame, cut out of the sheet: drawing from a whole sheet, megabytes big, stalls the canvas.
  private cut({ image, cut }: Actor, { x, y, w, h }: Rect) {
    const key = `${x},${y}`;
    let frame = cut.get(key);
    if (!frame) {
      frame = canvasOf(w, h);
      frame.getContext('2d')!.drawImage(image, x, y, w, h, 0, 0, w, h);
      cut.set(key, frame);
    }
    return frame;
  }

  private frame(actor: Actor, now: number, still: boolean) {
    let { frames, total } = this.clip(actor);
    let t = Math.max(0, now - actor.start);
    if (t >= total && actor.anim !== 'idle_down') {
      if (this.fightAt) t = total - 1;   // hold the punch under the wipe
      else {
        actor.anim = 'idle_down';
        actor.start = now;
        ({ frames, total } = this.clip(actor));
        t = 0;
      }
    }
    if (still) return 0;
    t %= total;
    let i = 0;
    while (t >= frames[i].duration) t -= frames[i++].duration;
    return i;
  }

  private tick = (now: number) => {
    if (this.dead) return;
    this.request = requestAnimationFrame(this.tick);
    const scene = this.scene;
    if (!scene) return;
    const moving = this.move(Math.min(0.05, (now - (this.last || now)) / 1000));
    this.last = now;
    const hero = this.actors[scene.active];
    if (this.specialAt && now >= this.specialAt) {
      this.specialAt = 0;
      if (hero && !this.reduced && !this.fighters[scene.active].locked) { hero.anim = this.fighters[scene.active].special; hero.start = now; }
    }
    const frame = hero ? this.frame(hero, now, this.reduced || this.fighters[scene.active].locked) : 0;
    const burst = Burst.step(now - this.hotAt, this.reduced);
    const slam = this.reduced ? 0 : Math.max(0, 2 - Math.floor((now - this.hotAt) / (SLAM_MS / 2)));
    const wiping = this.wipeAt > 0 && now >= this.wipeAt;
    const key = `${hero?.anim}:${frame}:${burst}:${slam}`;
    if (!moving && !wiping && key === this.painted) return;
    this.painted = key;
    this.paint(scene, frame, now - this.hotAt, slam);
    if (wiping) this.wipe(Math.min(1, (now - this.wipeAt) / WIPE_MS));
  };

  // A leaning strip, `from` to `to` along the main axis, over `top` to `bottom` across it.
  private slab(from: number, to: number, top: number, bottom: number, path = new Path2D()) {
    const { tall } = this.layout;
    for (const run of this.runs) {
      const c = Math.max(run.c, top), n = Math.min(run.c + run.n, bottom) - c;
      if (n <= 0) continue;
      if (tall) path.rect(c, from + run.off, n, to - from);
      else path.rect(from + run.off, c, to - from, n);
    }
    return path;
  }

  private paint(scene: PickScene, frame: number, since: number, slam: number) {
    const { ctx } = this, cross = this.layout.tall ? this.w : this.h, { lo, hi } = this.reach;
    ctx.setTransform(FINE, 0, 0, FINE, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, this.w, this.h);
    // the highlighted slice goes last, over any gap a spring leaves
    const order = this.fighters.map((_, i) => i).filter((i) => i !== scene.active).concat(scene.active);
    for (const i of order) {
      const f = this.fighters[i], hot = i === scene.active, pose = this.poses[i], slice = this.layout.slices[i];
      const [from, to, top, bottom] = (['from', 'to', 'top', 'bottom'] as const).map((side) => Math.round(this.strips[i][side].at));
      if (to <= from || bottom <= top || to <= lo || from >= hi) continue;
      ctx.fillStyle = mix(f.accent, INK, hot ? 0.7 : 0.45);
      const shape = this.slab(from, to, top, bottom);
      ctx.fill(shape);
      ctx.save();
      ctx.clip(shape);
      const x = Math.round(pose.x.at), y = Math.round(pose.y.at), s = pose.s.at;
      if (hot) {
        const lean = this.reachAcross, bounds: [number, number, number, number] = this.layout.tall
          ? [top, from - lean, bottom, to + lean] : [from - lean, top, to + lean, bottom];
        this.burst.paint(f.id, f.accent, x, Math.round(y - 31 * s), Math.round(35 * s + 8), Math.max(0, since), this.reduced, bounds);
        ctx.drawImage(this.burst.canvas, 0, 0);
      }
      if (!scene.open) {
        ctx.fillStyle = this.shade(Math.round(slice.top / this.unit), Math.round(slice.bottom / this.unit));
        ctx.fillRect(0, 0, this.w, this.h);
      }
      if (hot && scene.open) this.title(f.name, scene, slam);
      const actor = this.actors[i];
      if (actor) {
        const image = this.cut(actor, this.clip(actor).frames[hot ? frame : 0].frame), { width: w, height: h } = image;
        ctx.drawImage(image, half(x - actor.origin[0] * s), half(y - actor.origin[1] * s), half(w * s), half(h * s));
      }
      if (!scene.open) this.label(f, slice, hot, scene.box);
      ctx.restore();

      const lit = hot && !scene.open;
      for (const [thick, color] of lit ? [[2, INK], [1, WHITE]] as const : [[1, INK]] as const) {
        ctx.fillStyle = color;
        const edge = this.slab(from - thick, from + thick, top, bottom);
        this.slab(to - thick, to + thick, top, bottom, edge);
        if (this.layout.lanes > 1) for (const c of [top, bottom]) if (c > 0 && c < cross) this.slab(from, to, c - thick, c + thick, edge);
        ctx.fill(edge);
      }
    }
  }

  // Resting names share one size: the one the longest name fits at.
  private get widest() { return Math.max(...this.fighters.map((f) => this.text(f.name.toUpperCase()).w)); }
  private get thinnest() { return Math.min(...this.layout.slices.map((s) => s.to - s.from)) / this.unit - 6; }

  private label(f: PickFighter, slice: Slice, hot: boolean, box: PickBox) {
    const u = this.unit, text = this.text(f.name.toUpperCase()), lane = slice.bottom - slice.top;
    const fit = (width: number, most: number) => clampTo(0.5, half(width / text.w), most);
    if (this.layout.tall) {
      const k = fit(lane / u * (hot ? 0.7 : 0.58), hot ? 2.5 : 1.5), x = Math.round((slice.top + lane * (hot ? 0.62 : 0.7)) / u);
      const { from, size } = this.band(slice, x, box);
      this.write(text, x, Math.round(hot ? from + size - text.h * k / 2 - 9 : from + size / 2), k, 1);
      return;
    }
    const pad = slice.lane === this.layout.lanes - 1 ? Math.round(box.pad.bottom / u / 2) : 0;
    const k = hot ? fit((slice.to - slice.from) / u - 16, clampTo(1, half(lane / u * 0.014), 3)) : clampTo(0.5, half(this.thinnest / this.widest), 1);
    const y = Math.round(slice.bottom / u) - 8 - pad - Math.round(text.h * k / 2);
    this.write(text, this.centre(slice, y, box), y, k, 1);
  }

  private title(name: string, { name: box }: PickScene, slam: number) {
    if (!box) return;
    const u = this.unit, text = this.text(name.toUpperCase());
    const k = Math.max(1, half(Math.min((box.w / u - 14) / text.w, (box.h / u - 8) / text.h)));
    const x = box.align === 'left' ? box.x / u + 3 + text.w * k / 2 : (box.x + box.w / 2) / u;
    this.write(text, Math.round(x), Math.round((box.y + box.h / 2) / u), k + slam, k > 2 ? 2 : 1);
  }

  // Text centred on (x, y), `k` canvas pixels to a font pixel, with a `rim` px outline and a drop underneath.
  private write(text: Text, x: number, y: number, k: number, rim: number) {
    const { white, ink, w, h } = text, key = `${k}:${rim}`;
    let art = text.art.get(key);
    if (!art) {   // outlined once, then reused every frame
      art = canvasOf((w * k + 2 * rim) * FINE, (h * k + 3 * rim) * FINE);
      const ctx = art.getContext('2d')!;
      ctx.scale(FINE, FINE);
      ctx.imageSmoothingEnabled = false;
      for (let dx = 0; dx <= 2 * rim; dx += rim) {
        for (let dy = 0; dy <= 3 * rim; dy += rim) ctx.drawImage(ink, dx, dy, w * k, h * k);
      }
      ctx.drawImage(white, rim, rim, w * k, h * k);
      text.art.set(key, art);
    }
    this.ctx.drawImage(art, half(x - w * k / 2) - rim, half(y - h * k / 2) - rim, art.width / FINE, art.height / FINE);
  }

  // Jersey 10's pixels are 75 units of its 1400-unit em. Draw each one 8 px wide and sample its middle, so
  // they come out whole.
  private text(value: string) {
    let text = this.texts.get(value);
    if (text) return text;
    const zoom = 8, big = canvasOf(1, 1), g = big.getContext('2d', { willReadFrequently: true })!, font = `${1400 / 75 * zoom}px "Jersey 10", sans-serif`;
    g.font = font;
    big.width = Math.ceil(g.measureText(value).width) + 2 * zoom;
    big.height = 14 * zoom;
    g.font = font;
    g.fillText(value, zoom, 11 * zoom);   // the baseline, on the grid
    const { data } = g.getImageData(0, 0, big.width, big.height), dots: [number, number][] = [];
    for (let y = 0; y < 14; y++) {
      for (let x = 0; x * zoom + zoom / 2 < big.width; x++) {
        if (data[((y * zoom + zoom / 2) * big.width + x * zoom + zoom / 2) * 4 + 3] > 127) dots.push([x, y]);
      }
    }
    const xs = dots.map((d) => d[0]), ys = dots.map((d) => d[1]);
    const left = Math.min(...xs), top = Math.min(...ys), w = Math.max(...xs) - left + 1, h = Math.max(...ys) - top + 1;
    const stamp = (color: string) => {
      const c = canvasOf(w, h), ctx = c.getContext('2d')!;
      ctx.fillStyle = color;
      for (const [x, y] of dots) ctx.fillRect(x - left, y - top, 1, 1);
      return c;
    };
    text = { white: stamp(WHITE), ink: stamp(INK), w, h, art: new Map() };
    this.texts.set(value, text);
    return text;
  }

  // Brick, ember, amber and then dark slashes chase each other across everything.
  private wipe(t: number) {
    const span = this.layout.tall ? this.h : this.w, reach = Math.ceil(this.layout.skew / this.unit);
    WIPE.forEach((color, i) => {
      const p = Math.max(0, Math.min(1, (t * 1.45 - i * 0.15)));
      const to = Math.round(-reach + (span + 2 * reach) * (1 - (1 - p) ** 2));
      this.ctx.fillStyle = color;
      if (p > 0) this.ctx.fill(this.slab(-reach * 2, to, 0, this.layout.tall ? this.w : this.h));
    });
  }
}
