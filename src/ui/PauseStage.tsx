import { useEffect, useRef, useState } from 'react';
import { fighter } from '../fighters.js';
import { Burst } from './burst';
import { Sprite, spriteFrame } from './Sprite';

// Your fighter on the menu: the pick screen's burst (burst.ts) behind them, their name under their feet. The
// stage is whatever size the layout gives it, and the fighter is drawn at the biggest whole scale that fits.

const PIXEL = 4;          // screen pixels per burst pixel
const FRAME_MS = 45;
const NAME_ROOM = 0.17;   // the share of the stage's height under the feet, for the name (.pause-fighter in hud.css)
const SLASH = 18;         // and px more when the stage is on top, over its slanted edge

type Fit = { crop: [number, number, number, number]; tall: number };

export function PauseStage({ id }: { id: string }) {
  const f = fighter(id);
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [fit, setFit] = useState<Fit | null>(null);

  useEffect(() => {
    const el = root.current!;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    let live = true;
    spriteFrame(f.id).then((s) => {
      if (!live || !s) return;
      const y = Math.max(0, s.body.y - 2), tall = s.origin[1] + 1 - y;
      setFit({ crop: [8, y, 48, tall], tall });
    }).catch(() => {});
    return () => { live = false; };
  }, [f.id]);

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    const w = Math.ceil(size.w / PIXEL), h = Math.ceil(size.h / PIXEL);
    if (!ctx || !w || !h) return;
    canvas.current!.width = w;
    canvas.current!.height = h;
    const burst = new Burst(w, h), still = matchMedia('(prefers-reduced-motion: reduce)').matches, start = performance.now();
    const paint = () => {
      burst.paint(f.id, f.color, Math.round(w * 0.47), Math.round(h * 0.46), Math.round(Math.min(w, h) * 0.42), performance.now() - start, still, [0, 0, w, h]);
      ctx.drawImage(burst.canvas, 0, 0);
    };
    paint();
    if (still) return;
    const timer = setInterval(paint, FRAME_MS);
    return () => clearInterval(timer);
  }, [f.id, f.color, size.w, size.h]);

  const room = size.h * (1 - NAME_ROOM) - (innerHeight >= innerWidth ? SLASH : 0);
  const scale = fit ? Math.max(1, Math.floor(Math.min(room / fit.tall, size.w * 0.9 / 48))) : 1;
  return (
    <div ref={root} className="pause-stage" aria-hidden="true">
      <canvas ref={canvas} className="pause-burst" />
      {fit && size.h > 0 && <Sprite id={f.id} scale={scale} crop={fit.crop} className="pause-fighter" />}
      <span className="pause-name">{f.name}</span>
    </div>
  );
}
