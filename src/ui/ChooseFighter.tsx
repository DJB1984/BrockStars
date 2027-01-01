import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react';
import { FIGHTERS } from '../fighters.js';
import { isTjLocked } from '../tjUnlock.js';
import { characterAttack, BLOCK } from '../combat/rules.js';
import { music, pickTick, pickSlam, pickReady, uiSound } from '../sound.js';
import { net, type Session } from './session';
import { PickCanvas } from './PickCanvas';
import { pickLayout, sliceAt, sliceShape, type PickBox } from './pickLayout';
import { Icon, type IconName } from './Icon';

// Choose a fighter: a wall of diagonal slices, one for each (PickCanvas.ts paints it all). Highlighting one
// widens it. Picking one lets it take over the screen, with its stats, its special and the Ready to fight!
// banner. On a touch screen, sliding a finger over the wall highlights and letting go picks.
// The wall reads everything from FIGHTERS, and pickLayout.ts makes room for as many as it lists.

const BASIC_MOVES = [
  { id: 'punch', label: 'Punch' },
  { id: 'kick', label: 'Kick' },
  { id: 'headbutt', label: 'Headbutt' },
] as const;
const TOP_HEALTH = Math.max(...FIGHTERS.map((f) => f.health));
const TOP_SPEED = Math.max(...FIGHTERS.map((f) => f.speed));
const SLIDE = 10;             // px a finger moves before it's a slide, not a tap
const SWIPE = 40;
const TAP_THROUGH_MS = 350;   // the banner opens under the finger that picked: ignore that same tap
const STEP: Record<string, [number, number]> = {
  arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0], arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
};

type Props = { session: Session; initialId: string; onFight: (id: string) => void; onBack: () => void };

export function ChooseFighter({ session, initialId, onFight, onBack }: Props) {
  const [active, setActive] = useState(() => Math.max(0, FIGHTERS.findIndex((f) => f.id === initialId)));
  const [open, setOpen] = useState(false);
  const [fighting, setFighting] = useState(false);
  const [count, setCount] = useState(net.count);
  const [box, setBox] = useState<PickBox | null>(null);
  const root = useRef<HTMLElement>(null);
  const head = useRef<HTMLElement>(null);
  const wall = useRef<HTMLOListElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const name = useRef<HTMLDivElement>(null);
  const fightButton = useRef<HTMLButtonElement>(null);
  const painter = useRef<PickCanvas | null>(null);
  const cursor = useRef<string | null>(null);
  const touch = useRef<{ x: number; y: number; slid: boolean } | null>(null);
  const openedByTouch = useRef(0);
  const f = FIGHTERS[active];
  const locked = isTjLocked(f.id);
  const layout = box && pickLayout(box, FIGHTERS.length, active);

  useEffect(() => music('lobby'), []);

  useEffect(() => {
    const update = () => setCount(net.count);
    net.on('players', update);
    return () => { net.off('players', update); };
  }, []);

  useEffect(() => {
    const p = new PickCanvas(canvas.current!, FIGHTERS.map((fighter) => ({
      id: fighter.id, name: fighter.name, accent: fighter.selectBackground ?? fighter.color ?? '#f0a040',
      special: fighter.special.anim ?? 'punch_down', locked: isTjLocked(fighter.id),
    })));
    painter.current = p;
    return () => { painter.current = null; p.destroy(); };
  }, []);

  const measure = useCallback(() => {
    if (!root.current || !head.current) return;
    const style = getComputedStyle(head.current);
    setBox({
      width: root.current.clientWidth, height: root.current.clientHeight, head: head.current.offsetHeight,
      pad: { left: parseFloat(style.paddingLeft), right: parseFloat(style.paddingRight), bottom: safeBottom() },
    });
  }, []);
  useLayoutEffect(() => {
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root.current!);
    observer.observe(head.current!);
    return () => observer.disconnect();
  }, [measure]);

  useLayoutEffect(() => {
    if (!box) return;
    const rect = (el: HTMLElement | null) => el && { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
    const place = () => {
      const at = rect(name.current);
      painter.current?.update({
        box, active, open, stage: rect(stage.current),
        name: at && { ...at, align: getComputedStyle(name.current!).textAlign === 'left' ? 'left' : 'center' },
      });
    };
    place();
    if (!open || !stage.current) return;
    // the stats can change height, and the stage takes what's left
    const observer = new ResizeObserver(place);
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, [box, active, open]);

  useEffect(() => { if (open) fightButton.current?.focus({ preventScroll: true }); }, [open]);

  useEffect(() => {
    if (!fighting) return;
    const timer = setTimeout(() => onFight(f.id), painter.current?.fight() ?? 0);
    return () => clearTimeout(timer);
    // one fight, for the fighter who was open when it started
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fighting]);

  const highlight = (i: number) => {
    if (i < 0 || i === active || open) return;
    pickTick();
    setActive(i);
  };
  const pick = (i: number) => {
    if (i < 0 || fighting) return;
    pickSlam();
    cursor.current = null;
    setActive(i);
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    requestAnimationFrame(() => wall.current?.querySelectorAll('button')[active]?.focus({ preventScroll: true }));
  };
  const back = () => {
    if (fighting) return;
    uiSound('back');
    (open ? close : onBack)();
  };
  const turn = (by: number) => pick((active + by + FIGHTERS.length) % FIGHTERS.length);
  // The arrows turn as the finger lands: phones can drop the click of a quick second tap. A click without a
  // pointer is the keyboard's.
  const turner = (by: number) => ({
    onPointerDown: (event: PointerEvent) => { if (event.button === 0) turn(by); },
    onClick: (event: MouseEvent) => { if (event.detail === 0) turn(by); },
  });
  const fight = () => {
    if (fighting || locked || !open) return;
    if (performance.now() - openedByTouch.current < TAP_THROUGH_MS) return;
    pickReady();
    setFighting(true);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || fighting || event.target instanceof HTMLInputElement) return;
      const key = event.key.toLowerCase(), step = STEP[key];
      if (key === 'escape') back();
      else if (key === 'enter' && event.repeat) event.preventDefault();   // still held from the pick
      else if (key === 'enter' && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault();
        if (open) fight(); else pick(active);
      } else if (step && layout) {
        event.preventDefault();
        const [along, across] = layout.tall ? [step[1], step[0]] : step;
        const by = along || across * (layout.lanes > 1 && !open ? layout.perLane : 1);
        if (open) turn(Math.sign(by));
        else {
          const next = (active + by + FIGHTERS.length) % FIGHTERS.length;
          highlight(next);
          wall.current?.querySelectorAll('button')[next]?.focus({ preventScroll: true });
        }
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  // The slice under the pointer. The browser also reports moves when the wall shifts under a resting mouse;
  // those don't count, or they'd fight the arrow keys.
  const under = (event: PointerEvent) => {
    const at = root.current!.getBoundingClientRect();
    return layout ? sliceAt(layout, event.clientX - at.left, event.clientY - at.top) : -1;
  };
  const onWallDown = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' || !event.isPrimary) return;
    touch.current = { x: event.clientX, y: event.clientY, slid: false };
    highlight(under(event));
  };
  const onWallMove = (event: PointerEvent) => {
    if (!event.isPrimary) return;
    if (event.pointerType === 'mouse') {
      const at = `${event.clientX},${event.clientY}`, rested = cursor.current === null || cursor.current === at;
      cursor.current = at;
      if (!rested) highlight(under(event));
      return;
    }
    const start = touch.current;
    if (!start) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > SLIDE) start.slid = true;
    if (start.slid) highlight(under(event));
  };
  const onWallUp = (event: PointerEvent) => {
    const start = touch.current;
    touch.current = null;
    if (start && event.isPrimary) openedByTouch.current = performance.now();
    if (start?.slid) pick(under(event));   // a tap arrives as the button's click
  };

  const onStageUp = (event: PointerEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!start || fighting) return;
    const dx = event.clientX - start.x, dy = event.clientY - start.y, far = Math.abs(dx) > Math.abs(dy) ? dx : dy;
    if (Math.abs(far) > SWIPE) turn(far < 0 ? 1 : -1);
    else if (Math.abs(far) < SLIDE) painter.current?.replay();
  };

  const at = (by: number) => FIGHTERS[(active + by + FIGHTERS.length) % FIGHTERS.length].name;
  return (
    <main ref={root} className={`pick${open ? ' is-open' : ''}${fighting ? ' is-fighting' : ''}`} style={{ '--accent': f.color } as CSSProperties}>
      <canvas ref={canvas} className="pick-canvas" aria-hidden="true" />

      {!open && layout && (
        <ol
          ref={wall} className="pick-wall" aria-label="Fighter roster"
          onPointerDown={onWallDown} onPointerMove={onWallMove} onPointerUp={onWallUp} onPointerCancel={() => { touch.current = null; }}
        >
          {FIGHTERS.map((fighter, i) => (
            <li key={fighter.id}>
              <button
                type="button" data-sound="none" className="pick-slice" style={sliceShape(layout, layout.slices[i])}
                aria-current={i === active || undefined}
                aria-label={isTjLocked(fighter.id) ? `${fighter.name} (locked)` : fighter.name}
                onFocus={() => highlight(i)} onClick={() => pick(i)}
              />
            </li>
          ))}
        </ol>
      )}

      <header ref={head} className="pick-head">
        <button type="button" data-sound="none" className="btn btn-pine btn-small" onClick={back} disabled={fighting}>
          <span className="btn-face"><Icon name="back" size={2} /> {open ? 'Fighters' : 'Back'}</span>
        </button>
        <h1 className="pick-title">Choose your fighter</h1>
        <RoomBadge session={session} count={count} />
      </header>

      {open && (
        <section className="take" aria-label={f.name}>
          <span className="pick-announcement" role="status">{f.fullName}</span>
          <div
            ref={stage} className="take-stage" aria-hidden="true"
            onPointerDown={(e) => { touch.current = { x: e.clientX, y: e.clientY, slid: false }; }}
            onPointerUp={onStageUp} onPointerCancel={() => { touch.current = null; }}
          />
          <div ref={name} className="take-name" aria-hidden="true" />
          <button type="button" data-sound="none" className="btn btn-pine take-turn take-prev" {...turner(-1)} aria-label={`Previous fighter: ${at(-1)}`} disabled={fighting}>
            <span className="btn-face"><Icon name="right" size={3} flip /></span>
          </button>
          <button type="button" data-sound="none" className="btn btn-pine take-turn take-next" {...turner(1)} aria-label={`Next fighter: ${at(1)}`} disabled={fighting}>
            <span className="btn-face"><Icon name="right" size={3} /></span>
          </button>
          <FighterStats key={f.id} fighter={f} locked={locked} />
          <button ref={fightButton} type="button" data-sound="none" className="take-fight" onClick={fight} disabled={fighting || locked}>
            <span>{locked ? 'Locked' : 'Ready to fight!'}</span>
          </button>
        </section>
      )}
    </main>
  );
}

// The special is the headline, on a slab in the fighter's color; then how tough and fast they are, and how hard
// each move hits.
function FighterStats({ fighter, locked }: { fighter: (typeof FIGHTERS)[number]; locked: boolean }) {
  const { special } = fighter;
  return (
    <aside className="take-stats" aria-label={`${fighter.name}’s stats`}>
      <div className="take-special">
        <h2><Icon name={locked ? 'lock' : (special.icon ?? 'star') as IconName} size={3} /> {locked ? '???' : special.name}</h2>
        <p>{locked ? 'Unlock TJ in his Floor 1 apartment.' : special.text}</p>
      </div>
      <dl className="take-meters">
        <Meter label="Health" value={locked ? null : fighter.health} top={TOP_HEALTH} />
        <Meter label="Speed" value={locked ? null : fighter.speed} top={TOP_SPEED} />
      </dl>
      <dl className="take-moves">
        {BASIC_MOVES.map((move) => (
          <div key={move.id}>
            <dt><Icon name={move.id} size={2} /> {move.label}</dt>
            <dd>{locked ? '??' : characterAttack(fighter.id, move.id).damage}</dd>
          </div>
        ))}
        <div><dt><Icon name="block" size={2} /> Block</dt><dd>{locked ? '??' : Math.round(BLOCK.reduction * 100) + '%'}</dd></div>
      </dl>
    </aside>
  );
}

function Meter({ label, value, top }: { label: string; value: number | null; top: number }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {value === null
          ? <span className="take-bar mystery" aria-hidden="true" />
          : <span className="take-bar" style={{ '--fill': value / top } as CSSProperties} aria-hidden="true" />}
        {value ?? '???'}
      </dd>
    </div>
  );
}

// The home bar's height, which only CSS knows.
function safeBottom() {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;height:env(safe-area-inset-bottom)';
  document.body.append(probe);
  const height = probe.offsetHeight;
  probe.remove();
  return height;
}

function RoomBadge({ session, count }: { session: Session; count: number }) {
  if (session.mode === 'solo') {
    return (
      <div className="room-badge">
        <span className="room-badge-label">Playing</span>
        <span className="room-badge-code">Solo</span>
      </div>
    );
  }
  if (session.mode === 'world') {
    return (
      <div className="room-badge">
        <div className="pick-online px-panel" role="status">
          <i className="online-dot" aria-hidden="true" />
          <span><b>{count}</b> online</span>
        </div>
      </div>
    );
  }
  return (
    <div className="room-badge">
      <span className="room-badge-label">{session.mode === 'host' ? 'Friends join with' : 'Room'}</span>
      <span className="room-badge-code">{session.room}</span>
      <span className="room-badge-count"><Icon name="person" size={2} /> {count} in game</span>
    </div>
  );
}
