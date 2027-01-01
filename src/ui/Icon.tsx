// Pixel icons drawn on the same grid as the frames: x is the ink (currentColor).

const ICONS = {
  right: [
    'x....',
    'xx...',
    'xxx..',
    'xxxx.',
    'xxxxx',
    'xxxx.',
    'xxx..',
    'xx...',
    'x....',
  ],
  back: [
    '...x.',
    '..xx.',
    '.xxx.',
    'xxxx.',
    '.xxx.',
    '..xx.',
    '...x.',
  ],
  star: [
    '...x...',
    '...x...',
    '..xxx..',
    'xxxxxxx',
    '..xxx..',
    '...x...',
    '...x...',
  ],
  randomThrow: [
    '..xxx..',
    '.x...x.',
    '.....x.',
    '....x..',
    '...x...',
    '.......',
    '...x...',
  ],
  personalConduct: [
    '..xxxx..',
    '.x....x.',
    'x....x.x',
    'x...x..x',
    'x..x...x',
    'x.x....x',
    '.x....x.',
    '..xxxx..',
  ],
  squisher: [
    '..x.....x..',
    '.xx..o..xx.',
    'xxx.x.x.xxx',
    'xoox.x.xoox',
    'xxox.x.xoxx',
    'xxx.x.x.xxx',
    '.xx..o..xx.',
    '..x.....x..',
  ],
  smokeBomb: [
    '........x..',
    '......xx..x',
    '.....x..x..',
    '....xxx....',
    '..xxxxxxx..',
    '.xxooxxxxx.',
    '.xxoxxxxxx.',
    '.xxxxxxxxx.',
    '..xxxxxxx..',
    '....xxx....',
  ],
  guzzle: [
    '..xxxxx..',
    '.xoxooox.',
    'xxxxxxxxx',
    'xo......x',
    'xoo.oo..x',
    'x..oo...x',
    'x.oo..o.x',
    'x......ox',
    'xxxxxxxxx',
    '.xxxxxxx.',
  ],
  person: [
    '.xxx.',
    '.xxx.',
    '..x..',
    'xxxxx',
    '.xxx.',
    '.x.x.',
  ],
  // the moves, for the HUD and the touch buttons (o is a half-tone shade of the ink)
  // a fist seen from the front: four knuckles, the thumb folded across, the wrist
  punch: [
    '.xx.xx.xx.x.',
    'xxxxxxxxxxxx',
    'xxxxxxxxxxxx',
    'x..x..x..xxx',
    'xxxxxxxxxxxx',
    'xxx......xxx',
    '.xxxxxxxxxx.',
    '..xxxxxxxx..',
    '...xxxxxx...',
    '...xxxxxx...',
  ],
  kick: [
    '.xxxo....',
    '.xxxo....',
    '.xxxo....',
    '.xxxo....',
    '.xxxxx...',
    '.xxxxxxx.',
    '.xxxxxxxx',
    'oooooooo.',
  ],
  // an angry head from the front, like the fist: half-tone hair, brows down, a gritted mouth
  // (drawn in dark lines, which the keys' 3px outline fills in; any gap under ~3 cells fills the same way)
  headbutt: [
    '...oooooo...',
    '.oooooooooo.',
    'oooooooooooo',
    'xxxxxxxxxxxx',
    'x..xxxxxx..x',
    'xxx..xx..xxx',
    'xxxx.xx.xxxx',
    'xxxxxxxxxxxx',
    'xxx......xxx',
    '.xxxxxxxxxx.',
    '..xxxxxxxx..',
    '...xxxxxx...',
  ],
  block: [
    'xxxxxxxxx',
    'xxxxoxxxx',
    'xxxxoxxxx',
    'xoooooooo',
    'xxxxoxxxo',
    '.xxxoxxo.',
    '..xxoxo..',
    '...xoo...',
    '....o....',
  ],
  // the Super: a lightning bolt
  takedown: [
    '.....xxx',
    '....xxx.',
    '...xxx..',
    '..xxx...',
    '.xxxxxxx',
    'xxxxxxx.',
    '...xxx..',
    '..xxx...',
    '.xxx....',
    '.xx.....',
    'x.......',
  ],
  bellow: [
    '...x....x...',
    '..x......x..',
    '.x..x..x..x.',
    'x..x....x..x',
    'x..x.xx.x..x',
    'x..x.xx.x..x',
    'x..x....x..x',
    '.x..x..x..x.',
    '..x......x..',
    '...x....x...',
  ],
  enraged: [
    '...xxxx...',
    '..xx..xx..',
    '.x......x.',
    '.x......x.',
    'xxx....xxx',
    'xox....xox',
    'xox....xox',
    'xxx....xxx',
  ],
  grapple: [
    '..xxxxx..',
    '.x.....x.',
    'x.......x',
    'x.......x',
    '.x.....x.',
    '..xxxxx..',
    '....x....',
    '.....x...',
    '......xx.',
  ],
  // the dodge: a double chevron, fast forward
  dodge: [
    'xx...xx....',
    '.xx...xx...',
    '..xx...xx..',
    '...xx...xx.',
    '....xx...xx',
    '...xx...xx.',
    '..xx...xx..',
    '.xx...xx...',
    'xx...xx....',
  ],
  lock: [
    '..xxxxx..',
    '.xx...xx.',
    '.x.....x.',
    '.x.....x.',
    'xxxxxxxxx',
    'xxxxxxxxx',
    'xxxxoxxxx',
    'xxxxoxxxx',
    'xxxxxxxxx',
  ],
  menu: [
    'xxxxxxx',
    'xxxxxxx',
    '.......',
    'xxxxxxx',
    'xxxxxxx',
    '.......',
    'xxxxxxx',
    'xxxxxxx',
  ],
  close: [
    'xx...xx',
    'xxx.xxx',
    '.xxxxx.',
    '..xxx..',
    '.xxxxx.',
    'xxx.xxx',
    'xx...xx',
  ],
} as const;

export type IconName = keyof typeof ICONS;

type Props = { name: IconName; size: number; flip?: boolean; rotate?: number; className?: string };

// `size` is the screen size of one grid pixel
export function Icon({ name, size, flip, rotate, className }: Props) {
  const rows: readonly string[] = ICONS[name];
  const w = rows[0].length, h = rows.length;
  const transform = [flip && 'scaleX(-1)', rotate && `rotate(${rotate}deg)`].filter(Boolean).join(' ');
  return (
    <svg
      className={className}
      width={w * size}
      height={h * size}
      viewBox={`0 0 ${w} ${h}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
      style={transform ? { transform } : undefined}
    >
      {rows.flatMap((row, y) => [...row].map((c, x) => (c === 'x' || c === 'o'
        ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="currentColor" opacity={c === 'o' ? 0.5 : undefined} />
        : null)))}
    </svg>
  );
}
