// Where the fighter pick's slices are: diagonal strips across the whole screen, side by side when the screen
// is wide and stacked when it's tall (a phone held upright). When a bigger roster would make them too thin to
// tap or read, they split into two lanes or more. The canvas (PickCanvas.ts) paints them and ChooseFighter
// puts a button over each one, both from the same numbers.
//   main   the axis the slices are laid out along: x when wide, y when tall
//   cross  the other one: the slices lean by `skew` px from one end of it to the other, like a "/"

export type PickBox = {
  width: number; height: number;                  // CSS px
  head: number;                                   // height of the bar with Back and the title
  pad: { left: number; right: number; bottom: number };   // clear of notches and the home bar
};
// One slice: its extent along main (at mid-screen, before the lean) and the part of cross its lane covers.
export type Slice = { lane: number; from: number; to: number; top: number; bottom: number; first: boolean; last: boolean };
export type PickLayout = {
  tall: boolean; main: number; cross: number; start: number; skew: number;
  lanes: number; perLane: number; slices: Slice[];
};

const LEAN = 0.14;
const WIDE = { tall: 2.6, wide: 3.1 };   // how many slices the highlighted one is worth
const THUMB = 50, NAME = 30;             // the thinnest a slice may rest: a thumb (CSS px), or a name (canvas px)

// The art's scale on this screen: CSS px to a canvas pixel.
export const artUnit = (width: number, height: number) =>
  Math.max(2, Math.round(Math.min(Math.max(width, height) / 427, Math.min(width, height) / 253)));

// `active` is the highlighted slice, which is wider than the rest. Widening it never moves it out from under
// the finger or cursor that highlighted it: its old place is always inside its new one.
export function pickLayout({ width, height, head, pad }: PickBox, count: number, active: number): PickLayout {
  const tall = width < height;
  const main = tall ? height : width, cross = tall ? width : height;
  const skew = cross * LEAN, start = tall ? head : 0;
  const from = start + Math.max(skew / 4, tall ? 0 : pad.left);
  const to = main - Math.max(skew / 4, tall ? pad.bottom : pad.right);
  const wide = tall ? WIDE.tall : WIDE.wide;
  const fits = Math.max(1, Math.floor((to - from) / (tall ? THUMB : NAME * artUnit(width, height)) - (wide - 1)));
  const lanes = Math.ceil(count / fits), perLane = Math.ceil(count / lanes);
  const above = tall ? 0 : head, laneSize = (cross - above) / lanes;

  const slices = Array.from({ length: count }, (_, i): Slice => {
    const lane = Math.floor(i / perLane), place = i % perLane;
    const n = Math.min(perLane, count - lane * perLane), wider = Math.floor(active / perLane) === lane ? active % perLane : -1;
    const step = (to - from) / (wider < 0 ? n : n - 1 + wide);
    const edge = (p: number) => from + step * (p + (wider >= 0 && p > wider ? wide - 1 : 0));
    const first = place === 0, last = place === n - 1;
    return {
      lane, first, last,
      from: first ? start : edge(place), to: last ? main : edge(place + 1),
      top: lane ? above + lane * laneSize : 0, bottom: above + (lane + 1) * laneSize,
    };
  });
  return { tall, main, cross, start, skew, lanes, perLane, slices };
}

// How far a slice's edge is from its middle at `c` px along the cross axis.
export const lean = (l: PickLayout, c: number) => l.skew * (0.5 - c / l.cross);

export function sliceAt(l: PickLayout, x: number, y: number) {
  const [m, c] = l.tall ? [y, x] : [x, y];
  if (m < l.start || m > l.main) return -1;
  const at = m - lean(l, c);
  return l.slices.findIndex((s) => c >= s.top && c <= s.bottom && (s.first || at >= s.from) && (s.last || at < s.to));
}

// The button over a slice: its bounding box, and the slanted shape inside it.
export function sliceShape(l: PickLayout, { from, to, top, bottom, first, last }: Slice) {
  const clamp = (v: number) => Math.min(l.main, Math.max(l.start, v));
  const near = first ? [l.start, l.start] : [clamp(from + lean(l, top)), clamp(from + lean(l, bottom))];
  const far = last ? [l.main, l.main] : [clamp(to + lean(l, top)), clamp(to + lean(l, bottom))];
  const begin = Math.min(...near), size = Math.max(...far) - begin, depth = bottom - top;
  const corners = [[near[0], 0], [far[0], 0], [far[1], depth], [near[1], depth]]
    .map(([m, c]) => (l.tall ? `${c}px ${m - begin}px` : `${m - begin}px ${c}px`));
  return {
    ...(l.tall ? { left: top, top: begin, width: depth, height: size } : { left: begin, top, width: size, height: depth }),
    clipPath: `polygon(${corners.join(', ')})`,
  };
}
