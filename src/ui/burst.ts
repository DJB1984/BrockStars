// The burst of energy behind the highlighted fighter on the pick screen (PickCanvas.ts), worked out pixel by
// pixel at the art's own resolution, like a tiny shader: razor-sharp spikes around a white-hot middle, a glow in
// flat steps, streaks of light rushing outward and embers drifting up. It explodes on a pick, then keeps going.
// Each fighter's burst is shaped by their id, so a new one gets their own.

const TURN = 2048;            // steps in a full circle
const POP_MS = 260, SHARD_MS = 520;
const CRACKLE_MS = 90;        // how often the spikes flicker
const STEP_MS = 45;           // how often the streaks move on
const STREAKS = 256, SHARDS = 26, EMBERS = 22;

type Rgb = [number, number, number];
type Point = [number, number];
type Spark = { a: number; far: number; size: number; css: string };
type Blast = {
  tones: { deep: number; dim: number; glow: number; halo: number; edge: number; hot: number; core: number };
  edges: Float32Array[]; sparks: Spark[];
};

const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const mix = (a: Rgb, b: Rgb, t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t)) as Rgb;
const pack = ([r, g, b]: Rgb) => (255 << 24 | b << 16 | g << 8 | r) >>> 0;
const NIGHT = rgb('#0b151b'), WHITE = rgb('#fffdf4');

function random(seed: string) {
  let s = [...seed].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 2147483647, 7) || 7;
  return () => ((s = (s * 48271) % 2147483647) / 2147483647);
}

// Thin spikes, a few of them much longer than the rest, standing on a rough core.
function spikes(rand: () => number) {
  const count = 11 + Math.floor(rand() * 4), points: Point[] = [], spin = rand();
  for (let i = 0; i < count; i++) {
    const at = (i + spin + (rand() - 0.5) * 0.4) / count, half = (0.16 + rand() * 0.14) / count;
    const long = i % 3 === 0 ? 1.45 + rand() * 0.55 : 0.75 + rand() * 0.4;
    points.push([at - half, 0.44 + rand() * 0.08], [at, long], [at + half, 0.44 + rand() * 0.08]);
  }
  return points;
}

// The reach at every angle, with a straight side from each point to the next (interpolating the radius would
// bend them into petals).
function outline(points: Point[], jitter: () => number) {
  const edge = new Float32Array(TURN);
  const at = points.map(([a, r]) => ({ a, r: r * (1 + (jitter() - 0.5) * 0.24) }));
  at.push({ a: at[0].a + 1, r: at[0].r });
  for (let i = 0; i + 1 < at.length; i++) {
    const [p, q] = [at[i], at[i + 1]].map(({ a, r }) => [Math.cos(a * 2 * Math.PI) * r, Math.sin(a * 2 * Math.PI) * r]);
    const cross = p[0] * q[1] - p[1] * q[0];
    for (let n = Math.floor(at[i].a * TURN); n <= Math.ceil(at[i + 1].a * TURN); n++) {
      const t = Math.min(at[i + 1].a, Math.max(at[i].a, n / TURN)) * 2 * Math.PI;
      edge[((n % TURN) + TURN) % TURN] = cross / (Math.cos(t) * (q[1] - p[1]) - Math.sin(t) * (q[0] - p[0]));
    }
  }
  return edge;
}

// One lane of light per slice of the circle: how fast it runs, where it starts, how long and how bright it is.
const streaks = (() => {
  const rand = random('streaks');
  return Array.from({ length: STREAKS }, () => ({ speed: 0.5 + rand() * 0.9, from: rand(), long: rand() < 0.5 ? 0.14 + rand() * 0.4 : 0, bright: rand() < 0.2 }));
})();

export class Burst {
  readonly canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d')!;
  private image!: ImageData;
  private pixels!: Uint32Array;
  private angles!: Uint16Array;     // every offset from the centre, so no trigonometry while it plays
  private dists!: Float32Array;
  private blasts = new Map<string, Blast>();
  private heads = new Float32Array(STREAKS);

  constructor(private w: number, private h: number) {
    this.canvas.width = w;
    this.canvas.height = h;
    this.image = this.ctx.createImageData(w, h);
    this.pixels = new Uint32Array(this.image.data.buffer);
    const span = 2 * w + 1;
    this.angles = new Uint16Array(span * (2 * h + 1));
    this.dists = new Float32Array(this.angles.length);
    for (let y = -h; y <= h; y++) {
      for (let x = -w; x <= w; x++) {
        const i = (y + h) * span + x + w;
        this.angles[i] = Math.floor((Math.atan2(y, x) / (2 * Math.PI) + 1) * TURN) % TURN;
        this.dists[i] = Math.hypot(x, y);
      }
    }
  }

  // Which picture shows `ms` after the hit: repaint when it changes.
  static step(ms: number, still: boolean) {
    if (still) return -1;
    return ms < SHARD_MS ? Math.floor(ms / 16) : 1000 + Math.floor(ms / STEP_MS);
  }

  private blast(id: string, accent: string) {
    let blast = this.blasts.get(id);
    if (!blast) {
      const rand = random(id), points = spikes(rand), base = rgb(accent);
      const hot = mix(base, WHITE, 0.55), css = [WHITE, base, hot].map((c) => `rgb(${c.join(' ')})`);
      blast = {
        tones: {
          deep: pack(mix(base, NIGHT, 0.8)), dim: pack(mix(base, NIGHT, 0.62)), glow: pack(mix(base, NIGHT, 0.5)),
          halo: pack(mix(base, NIGHT, 0.28)), edge: pack(base), hot: pack(hot), core: pack(WHITE),
        },
        edges: [0, 1, 2, 3, 4].map(() => outline(points, rand)),
        sparks: Array.from({ length: Math.max(SHARDS, EMBERS) }, (_, i) => ({ a: (i + rand()) / SHARDS * 2 * Math.PI, far: 1 + rand() * 1.6, size: 2 + Math.floor(rand() * 4), css: css[i % 3] })),
      };
      this.blasts.set(id, blast);
    }
    return blast;
  }

  // Paints the burst around (cx, cy), `radius` pixels to its middling spikes, `ms` after the hit, over the
  // box (x0, y0)-(x1, y1).
  paint(id: string, accent: string, cx: number, cy: number, radius: number, ms: number, still: boolean, [x0, y0, x1, y1]: [number, number, number, number]) {
    const { w, h, pixels, angles, dists, heads } = this, { tones, edges, sparks } = this.blast(id, accent);
    const { deep, dim, glow, halo, edge: outer, hot, core } = tones;
    const edge = edges[still ? 0 : Math.floor(ms / CRACKLE_MS) % edges.length];
    const back = still ? 0 : Math.min(1, ms / POP_MS) - 1;
    const size = radius * (1 + 3.4 * back ** 3 + 2.4 * back ** 2);        // past full size, then settles
    const flash = still ? 0 : Math.max(0, 1 - ms / 200);                  // whiter for the first instant
    const inner = 0.4 + flash * 0.5, middle = 0.68 + flash * 0.3;
    const t = still ? 0.4 : Math.floor(ms / STEP_MS) * STEP_MS / 1000, rush = still ? 0 : 1.2 * (1 - (1 - Math.min(1, ms / 700)) ** 2);
    streaks.forEach((s, i) => { heads[i] = s.from - (t + rush) * s.speed; });
    const far = 1 / Math.max(w, h) * 1.4, lane = STREAKS / TURN;
    const left = Math.max(0, x0), right = Math.min(w, x1), top = Math.max(0, y0), bottom = Math.min(h, y1);
    cx = Math.max(0, Math.min(w, cx));
    cy = Math.max(0, Math.min(h, cy));

    for (let y = top; y < bottom; y++) {
      let i = (y - cy + h) * (2 * w + 1) + left - cx + w;
      for (let x = left; x < right; x++, i++) {
        const a = angles[i], d = dists[i], reach = edge[a] * size;
        let color;
        if (d < reach) color = d < reach * inner ? core : d < reach * middle ? hot : outer;
        else {
          color = d < reach * 0.6 + size * 0.42 ? halo : d < reach * 0.6 + size * 0.85 ? glow : d < reach * 0.5 + size * 1.5 ? dim : deep;
          const n = Math.floor(a * lane), streak = streaks[n];
          if (streak.long) {
            const p = d * far + heads[n];
            if (p - Math.floor(p) < streak.long) color = streak.bright ? hot : color === halo ? outer : halo;
          }
        }
        pixels[y * w + x] = color;
      }
    }
    this.ctx.putImageData(this.image, 0, 0, left, top, Math.max(0, right - left), Math.max(0, bottom - top));
    if (still) return;

    const { ctx } = this;
    if (ms < SHARD_MS) {
      const p = ms / SHARD_MS, out = 1 - (1 - p) ** 3;
      for (const { a, far: reach, size: big, css } of sparks) {
        const s = Math.ceil((big + 2) * (1 - p)), r = radius * (0.3 + reach * out);
        ctx.fillStyle = css;
        ctx.fillRect(Math.round(cx + Math.cos(a) * r - s / 2), Math.round(cy + Math.sin(a) * r - s / 2), s, s);
      }
    }
    // embers, each on its own endless climb
    for (let i = 0; i < EMBERS; i++) {
      const { a, far: speed, size: big, css } = sparks[i], p = (t * speed * 0.32 + a) % 1;
      const x = cx + Math.cos(a * 5) * radius * 1.5 + Math.sin(t * 2 + a * 9) * 4, y = cy + radius * (1.3 - p * 2.9), s = Math.max(1, Math.round((big - 1) * (1 - p)));
      ctx.fillStyle = css;
      ctx.fillRect(Math.round(x), Math.round(y), s, s);
    }
  }
}
