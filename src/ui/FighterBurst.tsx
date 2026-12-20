import { useEffect, useRef } from 'react';

const SIZE = 144;
const CENTER = SIZE / 2;
const FRAME_MS = 40;
const LAST_FRAME = 8;
export const FIGHTER_BURST_DURATION = FRAME_MS * LAST_FRAME;
type Point = readonly [number, number];

const STAR: readonly Point[] = [
  [-8, -24], [16, -87], [15, -31], [63, -54], [37, -17], [91, -32], [49, -6],
  [94, 7], [44, 8], [71, 40], [29, 26], [44, 79], [14, 43], [3, 88], [-9, 41],
  [-39, 77], [-27, 31], [-80, 57], [-47, 16], [-96, 22], [-48, -2], [-89, -25],
  [-36, -20], [-64, -63], [-22, -30], [-21, -82],
];
const RAY_ANGLES = [7, 23, 39, 57, 81, 104, 124, 143, 159, 177, 193, 208, 226, 248, 270, 292, 316, 336, 351];

function radialPoint(degrees: number, distance: number): Point {
  const radians = degrees * Math.PI / 180;
  return [Math.cos(radians) * distance, Math.sin(radians) * distance];
}

// Fill whole pixels along each scanline so the angled edges stay hard when enlarged.
function fillPixels(ctx: CanvasRenderingContext2D, points: readonly Point[], scale = 1) {
  const vertices = points.map(([x, y]) => [CENTER + x * scale, CENTER + y * scale]);
  const top = Math.max(0, Math.floor(Math.min(...vertices.map(([, y]) => y))));
  const bottom = Math.min(SIZE, Math.ceil(Math.max(...vertices.map(([, y]) => y))));
  for (let y = top; y < bottom; y++) {
    const scan = y + 0.5;
    const crossings: number[] = [];
    vertices.forEach(([x1, y1], i) => {
      const [x2, y2] = vertices[(i + 1) % vertices.length];
      if ((y1 <= scan && scan < y2) || (y2 <= scan && scan < y1)) {
        crossings.push(x1 + (x2 - x1) * (scan - y1) / (y2 - y1));
      }
    });
    crossings.sort((a, b) => a - b);
    for (let i = 0; i + 1 < crossings.length; i += 2) {
      const left = Math.ceil(crossings[i] - 0.5);
      const right = Math.ceil(crossings[i + 1] - 0.5);
      ctx.fillRect(left, y, right - left, 1);
    }
  }
}

function drawBurst(ctx: CanvasRenderingContext2D, color: string, frame: number) {
  const progress = frame / LAST_FRAME;
  const spread = 0.27 + 0.73 * (1 - (1 - progress) ** 3);
  ctx.clearRect(0, 0, SIZE, SIZE);

  RAY_ANGLES.forEach((angle, i) => {
    const length = 55 + (i % 4) * 13;
    ctx.fillStyle = i % 3 === 0 ? '#fff2d3' : color;
    ctx.globalAlpha = i % 3 === 0 ? 0.72 : 0.58;
    fillPixels(ctx, [
      radialPoint(angle - 1.5, length * spread),
      radialPoint(angle, 18 * spread),
      radialPoint(angle + 1.1, length * spread),
    ]);
  });

  ctx.fillStyle = color;
  ctx.globalAlpha = 0.75;
  fillPixels(ctx, STAR, spread);
  ctx.fillStyle = '#fff2d3';
  ctx.globalAlpha = 0.42;
  fillPixels(ctx, STAR, spread * 0.72);
  ctx.globalAlpha = 0.45;
  fillPixels(ctx, STAR, spread * 0.46);

  ctx.globalAlpha = 1;
  RAY_ANGLES.forEach((angle, i) => {
    const [x, y] = radialPoint(angle + 6, (35 + (i % 5) * 8) * spread);
    const left = Math.round(CENTER + x);
    const top = Math.round(CENTER + y);
    ctx.fillStyle = i % 3 === 0 ? '#fff2d3' : color;
    ctx.fillRect(left, top, i % 2 ? 3 : 2, i % 2 ? 1 : 2);
    if (i % 5 === 0) ctx.fillRect(left + 1, top - 1, 1, 4);
  });
}

export function FighterBurst({ color }: { color: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      drawBurst(ctx, color, LAST_FRAME);
      return;
    }

    let painted = 0;
    let request = 0;
    const start = performance.now();
    drawBurst(ctx, color, painted);
    const animate = (now: number) => {
      const frame = Math.min(LAST_FRAME, Math.floor((now - start) / FRAME_MS));
      if (frame > painted) {
        drawBurst(ctx, color, frame);
        painted = frame;
      }
      if (painted < LAST_FRAME) request = requestAnimationFrame(animate);
    };
    request = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(request);
  }, [color]);

  return <canvas ref={canvas} className="pick-burst" width={SIZE} height={SIZE} />;
}
