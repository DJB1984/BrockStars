import { useEffect, useState, type CSSProperties } from 'react';

// Plays a pixelforge export (export/<id>.png + .json, served from the site root) at a whole-number scale,
// so the select screen shows the same frames the game does.

type Rect = { x: number; y: number; w: number; h: number };
type Sheet = {
  frames: Record<string, { frame: Rect; duration: number }>;
  meta: {
    size: { w: number; h: number };
    frameTags: { name: string; from: number; to: number }[];
    pixelforge?: { origin: [number, number]; body: Rect };   // feet, and the box the character stands in
  };
};

const sheets = new Map<string, Promise<Sheet>>();
// The game already loaded these sheets before opening the lobby. Reuse them so
// confirming a fighter never depends on a second network request for the preview.
export function registerSpriteSheet(id: string, sheet: Sheet) {
  sheets.set(id, Promise.resolve(sheet));
}

const loadSheet = (id: string) => {
  let p = sheets.get(id);
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}${id}.json`).then((r) => {
      if (!r.ok) throw new Error(`${id}.json: ${r.status}`);
      return r.json() as Promise<Sheet>;
    });
    sheets.set(id, p);
  }
  return p;
};

// Where the character stands in its frame: the feet (origin) and the body box.
export const spriteFrame = (id: string) => loadSheet(id).then((s) => s.meta.pixelforge);

// Frame the head and torso of the first idle pose, ending at the waist.
const portraits = new Map<string, Promise<string>>();
export function spritePortrait(id: string) {
  let p = portraits.get(id);
  if (!p) {
    const img = new Image();
    img.src = `${import.meta.env.BASE_URL}${id}.png`;
    p = Promise.all([loadSheet(id), img.decode()]).then(([sheet]) => {
      const tag = sheet.meta.frameTags.find((t) => t.name === `${id}_idle_down`);
      const { x, y, w, h } = sheet.frames[String(tag?.from ?? 0)].frame;
      const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, x, y, w, h, 0, 0, w, h);
      const pixels = ctx.getImageData(0, 0, w, h);
      let left = w, top = h, right = 0, bottom = 0;
      for (let row = 0; row < h; row++) {
        for (let col = 0; col < w; col++) {
          if (!pixels.data[(row * w + col) * 4 + 3]) continue;
          left = Math.min(left, col);
          top = Math.min(top, row);
          right = Math.max(right, col + 1);
          bottom = Math.max(bottom, row + 1);
        }
      }
      if (right > left && bottom > top) {
        canvas.width = right - left;
        canvas.height = Math.ceil((bottom - top) * 0.62);
        ctx.putImageData(pixels, -left, -top);
      }
      return canvas.toDataURL();
    });
    portraits.set(id, p);
  }
  return p;
}

type Props = {
  id: string;
  anim?: string;           // tag without the sprite prefix: 'idle_down', 'punch_down'
  scale: number;
  loop?: boolean;
  crop?: [number, number, number, number];   // show only this part of the frame (x, y, w, h)
  onEnd?: () => void;
  className?: string;
  style?: CSSProperties;
  label?: string;
};

export function Sprite({ id, anim = 'idle_down', scale, loop = true, crop, onEnd, className, style, label }: Props) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    let live = true;
    loadSheet(id).then((s) => live && setSheet(s)).catch(() => live && setSheet(null));
    return () => { live = false; };
  }, [id]);

  const tag = sheet?.meta.frameTags.find((t) => t.name === `${id}_${anim}`);
  const from = tag?.from ?? 0, to = tag?.to ?? 0;

  useEffect(() => {
    setIndex(0);
    if (!sheet) return;
    let i = 0, timer = 0;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const step = () => {
      const frame = sheet.frames[String(from + i)];
      timer = window.setTimeout(() => {
        if (from + i >= to) {
          if (!loop) { onEnd?.(); return; }
          i = 0;
        } else i += 1;
        setIndex(i);
        step();
      }, frame?.duration ?? 150);
    };
    if (reduced && loop) return;   // hold the first frame
    if (reduced && !loop) { timer = window.setTimeout(() => onEnd?.(), 0); return () => clearTimeout(timer); }
    step();
    return () => clearTimeout(timer);
    // onEnd is read when the animation ends; restarting for a new callback would replay it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet, from, to, loop]);

  const frame = sheet?.frames[String(from + index)]?.frame;
  const [cx, cy, cw, ch] = crop ?? [0, 0, frame?.w ?? 64, frame?.h ?? 64];
  const box: CSSProperties = { width: cw * scale, height: ch * scale, ...style };
  if (!sheet || !frame) return <div className={className} style={box} role="img" aria-label={label} />;
  return (
    <div
      className={className}
      role="img"
      aria-label={label}
      style={{
        ...box,
        backgroundImage: `url(${import.meta.env.BASE_URL}${id}.png)`,
        backgroundRepeat: 'no-repeat',
        backgroundSize: `${sheet.meta.size.w * scale}px ${sheet.meta.size.h * scale}px`,
        backgroundPosition: `${-(frame.x + cx) * scale}px ${-(frame.y + cy) * scale}px`,
        imageRendering: 'pixelated',
      }}
    />
  );
}
