import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { BLOCK, DODGE } from '../combat/rules.js';
import { KO } from '../combat/match.js';
import { hud, touch, actions, releaseTouch, type Basic, type DevCooldowns, type HudState, type HitArrow, type KillLine, type KnockedOut, type NetBadge, type ScoreRow, type TjDialog, type TouchButton } from './bridge';
import { CROWN, FLAME, badgePixels } from './badges.js';
import { neonSign, ledDigits } from './neon.js';
import { installFrames } from './pixel';
import { PauseStage } from './PauseStage';
import { fighter } from '../fighters.js';
import { Icon, type IconName } from './Icon';
import { canFullscreen, toggleFullscreen, useFullscreen } from './fullscreen';
import { LAYOUTS, keyLabel, layoutId, onLayout, setLayout } from '../controls.js';
import { onSound, setSound, soundSettings, uiSound } from '../sound.js';

type Layout = (typeof LAYOUTS)[keyof typeof LAYOUTS];
const useLayout = (): [keyof typeof LAYOUTS, Layout] => {
  const id = useSyncExternalStore(onLayout, layoutId) as keyof typeof LAYOUTS;
  return [id, LAYOUTS[id]];
};

// Left-to-right positions on a QWERTY keyboard, including the stagger between I and J/K.
const DESKTOP_ATTACK_ORDER = {
  arrows: ['headbutt', 'kick', 'punch', 'block'],
  wasd: ['punch', 'block', 'kick', 'headbutt'],
} as const;

// The HUD over a level: the menu button (Esc) top left (a full-screen menu: Resume, Change fighter, Controls,
// Full screen on and off, Volume, Leave game), the leaderboard's button top right, and at the bottom every move as a keycap (Punch, Kick,
// Headbutt, Block, the Super) that stays pushed down until the move is back. A move pressed too early
// wiggles its cap. A hit from someone you can't see flashes an arrow at the screen's edge, pointing at them.
// Online, a kill feed runs under the leaderboard button. The leaderboard, with who's online, is its own screen in the basement's neon: tap
// that button, or hold Tab. KO'd, the screen dims and says who did it until you're back.
// On touch screens the bottom becomes the controls: a Brawl Stars movement circle on the left, the five
// moves on the right, filling the same way as they come back.

type Phase = 'ready' | 'holding' | 'cooldown' | 'locked';
type Timer = { phase: Phase; endsAt: number; duration: number };
type Tone = 'ember' | 'brick' | 'amber' | 'cream' | 'pine';

const TOUCH_QUERY = '(hover: none) and (pointer: coarse)';

export function Hud() {
  const root = useRef<HTMLDivElement>(null);
  const s = useSyncExternalStore(hud.subscribe, hud.get);
  const [menu, setMenu] = useState<null | 'main' | 'controls' | 'scores'>(null);
  const menuNow = useRef(menu);
  menuNow.current = menu;
  const [board, setBoard] = useState(false);   // Tab held
  const touchMode = useTouchScreen();
  const [layout, keys] = useLayout();

  useEffect(() => { if (root.current) installFrames(root.current); }, []);

  useEffect(() => {
    if (!s.visible) { setMenu(null); releaseTouch(); return; }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (hud.get().tjDialog) { uiSound('back'); actions.closeTjDialog(); return; }
      uiSound(menuNow.current ? 'back' : 'open');
      setMenu((m) => (m ? null : 'main'));
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [s.visible]);

  // Hold Tab for the scores (online). Over the level Tab never moves the browser's focus; in the menu it does.
  useEffect(() => {
    if (!s.visible || !s.net.active || menu) { setBoard(false); return; }
    const down = (e: KeyboardEvent) => { if (e.key === 'Tab') { e.preventDefault(); setBoard(true); } };
    const up = (e: KeyboardEvent) => { if (e.key === 'Tab') setBoard(false); };
    const off = () => setBoard(false);
    addEventListener('keydown', down);
    addEventListener('keyup', up);
    addEventListener('blur', off);
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', off); };
  }, [s.visible, s.net.active, menu]);

  // Out of the online game, there's no leaderboard to look at.
  useEffect(() => { if (!s.net.active) setMenu((m) => (m === 'scores' ? null : m)); }, [s.net.active]);

  const shield = shieldTimer(s);
  const special = superTimer(s);
  const moves = { punch: moveTimer(s, 'punch'), kick: moveTimer(s, 'kick'), headbutt: moveTimer(s, 'headbutt') };
  const dodge: Timer = { phase: 'cooldown', endsAt: s.dodge.endsAt, duration: s.dodge.duration };
  const dud = (move: string) => (s.dud?.move === move ? s.dud.id : 0);
  const superDud = s.dud && !['punch', 'kick', 'headbutt', 'block'].includes(s.dud.move) ? s.dud.id : 0;
  const desktopAttacks = {
    punch: { label: 'Punch', tone: 'ember', timer: moves.punch },
    kick: { label: 'Kick', tone: 'ember', timer: moves.kick, count: true },
    headbutt: { label: 'Headbutt', tone: 'brick', timer: moves.headbutt, count: true },
    block: { label: 'Block', tone: 'cream', timer: shield },
  } as const;

  return (
    <div ref={root} className={`hud${touchMode ? ' is-touch' : ''}${menu === 'main' || menu === 'controls' ? ' is-paused' : ''}`} hidden={!s.visible}>
      {s.visible && (
        <>
          <header className="hud-top">
            <button type="button" data-sound="open" className="btn btn-pine btn-small hud-menu" onClick={() => setMenu('main')} aria-haspopup="dialog">
              <span className="btn-face"><Icon name="menu" size={3} /> Menu</span>
            </button>
            {s.net.active && (
              <div className="hud-side">
                <BoardButton onOpen={() => setMenu('scores')} />
                <KillFeed feed={s.feed} />
              </div>
            )}
          </header>

          <KoScreen ko={s.ko} />
          {s.conductEndsAt > 0 && !s.ko && (
            <div className="hud-conduct" role="status">
              <Icon name="personalConduct" size={2} /> Personal Conduct
              <span aria-hidden="true"><Seconds endsAt={s.conductEndsAt} className="hud-conduct-seconds" />s</span>
            </div>
          )}
          <Toast toast={s.toast} />
          <HitArrows arrow={s.hitArrow} />
          {board && !menu && s.net.active && (
            <section className="hud-board neon-board" aria-label="Leaderboard">
              <div className="neon-head"><NeonTitle /></div>
              <Online net={s.net} />
              <Scoreboard rows={s.scores} />
            </section>
          )}

          {touchMode ? (
            <TouchControls shield={shield} special={special} moves={moves} dodge={dodge} dud={dud} superDud={superDud} superName={s.super.name} superIcon={superIcon(s)} />
          ) : (
            <div className="hud-keys">
              {DODGE.enabled && <MoveKey icon="dodge" tone="pine" label="Dodge" keyLabel={keyLabel(keys.dodge)} timer={dodge} />}
              {DESKTOP_ATTACK_ORDER[layout].map((move) => (
                <MoveKey key={move} icon={move} keyLabel={keyLabel(keys[move])} dud={dud(move)} {...desktopAttacks[move]} />
              ))}
              <MoveKey icon={superIcon(s)} tone="amber" label={s.super.name} keyLabel={s.super.locked ? undefined : keyLabel(keys.super)} timer={special} dud={superDud} count />
            </div>
          )}

          {s.tjDialog && <TjConversation dialog={s.tjDialog} />}
          {menu === 'scores' && s.net.active && !s.tjDialog && <ScoreScreen rows={s.scores} net={s.net} onClose={() => setMenu(null)} />}
          {menu && menu !== 'scores' && !s.tjDialog && (
            <Menu
              character={s.character}
              view={menu}
              onView={setMenu}
              onClose={() => setMenu(null)}
              superName={s.super.name}
              superLocked={s.super.locked}
              superKey={s.super.key}
              superIconName={superIcon(s)}
              touchFirst={touchMode}
              devCooldowns={s.devCooldowns}
            />
          )}
        </>
      )}
    </div>
  );
}

function TjConversation({ dialog }: { dialog: TjDialog }) {
  const primary = useRef<HTMLButtonElement>(null);
  useEffect(() => primary.current?.focus(), []);
  return (
    <>
      <div className="hud-scrim" />
      <section className="hud-dialog px-panel tj-dialog" role="dialog" aria-modal="true" aria-labelledby="tj-dialog-title">
        <h2 className="hud-title" id="tj-dialog-title">{dialog.kind === 'hint' ? 'TJ’s apartment' : 'TJ'}</h2>
        {dialog.kind === 'hint' ? (
          <ul className="tj-tasks" aria-label="Apartment requirements">
            {dialog.tasks.map(task => (
              <li key={task.label} className={task.done ? 'is-complete' : undefined}>
                <span>{task.label}</span>
                <strong>{task.done ? '✓ ' : ''}{task.value}</strong>
              </li>
            ))}
          </ul>
        ) : <p className="tj-dialog-text">{dialog.text}</p>}
        <div className="tj-dialog-actions">
          {dialog.kind === 'meeting' && (
            <button type="button" data-sound="back" className="btn btn-pine" onClick={actions.closeTjDialog}>
              <span className="btn-face">Leave</span>
            </button>
          )}
          <button type="button" ref={primary} className="btn btn-amber" onClick={actions.continueTjDialog}>
            <span className="btn-face">{dialog.kind === 'hint' ? 'Close' : dialog.last ? 'Finish' : 'Continue'}</span>
          </button>
        </div>
      </section>
    </>
  );
}

const superIcon = (s: HudState) => (fighter(s.character).special.icon ?? 'star') as IconName;

function shieldTimer(s: HudState): Timer {
  return s.shield.phase === 'ready' ? { phase: 'ready', endsAt: 0, duration: 1 } : s.shield;
}

function moveTimer(s: HudState, move: Basic): Timer {
  return { phase: 'cooldown', endsAt: s.moves[move].endsAt, duration: s.moves[move].duration };
}

function superTimer(s: HudState): Timer {
  if (s.super.locked) return { phase: 'locked', endsAt: 0, duration: 1 };
  if (s.super.activeUntil) return { phase: 'holding', endsAt: s.super.activeUntil, duration: s.super.activeDuration ?? 1 };
  return { phase: 'cooldown', endsAt: s.super.endsAt, duration: s.super.duration };
}

// ---- keycaps ---------------------------------------------------------------------------------------

type MoveKeyProps = {
  icon: IconName;
  tone: Tone;
  label: string;
  keyLabel?: string;
  timer?: Timer;
  count?: boolean;            // show whole seconds while it cools (the long Super cooldown)
  hold?: TouchButton;         // a touch button: holding it holds this input down
  dud?: number;               // counts up each time the move is pressed while cooling: the cap wiggles
  style?: CSSProperties;
  className?: string;
};

// A move as a chunky pixel keycap. Used, it drops onto its lip and stays down while the move cools; the
// badge's sunset rises inside it (brick, ember, amber), and it pops back up with a flash when it's ready.
// Block held up drains a cream bar instead, over the three seconds a block can last. Pressed while it's down,
// it shakes its head: a quick side-to-side wiggle (the game clicks at the same time).
// Short cooldowns like punch come back without the pop, which would flash on every mashed punch.
function MoveKey({ icon, tone, label, keyLabel, timer, count, hold, dud = 0, style, className = '' }: MoveKeyProps) {
  const phase = usePhase(timer);
  const [pops, setPops] = useState(0);
  const last = useRef(phase);
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (phase === 'ready' && (last.current === 'cooldown' || last.current === 'holding') && (timer?.duration ?? 0) >= 1000) setPops((n) => n + 1);
    last.current = phase;
  }, [phase]);
  useEffect(() => {
    if (!dud) return;
    const cap = el.current?.querySelector('.mk-cap');
    cap?.animate([0, -3, 3, -2, 2, 0].map((x) => ({ translate: `${x}px 0` })), { duration: 240, easing: 'steps(6, end)' });
  }, [dud]);

  const [pressed, handlers] = useHold(hold);
  const down = pressed || phase === 'cooldown' || phase === 'holding' || phase === 'locked';
  const Tag = (hold ? 'button' : 'div') as 'div';

  return (
    <Tag
      ref={el}
      {...(hold ? { type: 'button' as const, 'aria-label': label } : {})}
      {...handlers}
      className={`mk mk-${tone} is-${phase}${down ? ' is-down' : ''}${className ? ` ${className}` : ''}`}
      style={style}
    >
      <span key={pops} className={`mk-cap${pops ? ' is-pop' : ''}`}>
        {timer && phase === 'cooldown' && <Fill key={`fill-${timer.endsAt}`} className="mk-fill" timer={timer} />}
        {timer && phase === 'holding' && <Fill key={`drain-${timer.endsAt}`} className="mk-drain" timer={timer} />}
        <Icon name={phase === 'locked' ? 'lock' : icon} size={hold ? 3 : 4} className="mk-icon" />
        {count && timer && (phase === 'cooldown' || phase === 'holding') && timer.duration >= 3000 && <Seconds key={`secs-${timer.endsAt}`} endsAt={timer.endsAt} />}
        {pops > 0 && <span className="mk-flash" aria-hidden="true" />}
      </span>
      {phase === 'locked' && <span className="mk-soon">Soon</span>}
      {keyLabel && <kbd className="key mk-key">{keyLabel}</kbd>}
    </Tag>
  );
}

// The timer's phase, re-rendered when its deadline passes.
function usePhase(timer?: Timer): Phase {
  const [, tick] = useState(0);
  const endsAt = timer?.endsAt ?? 0;
  const wait = endsAt - performance.now();
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => tick((n) => n + 1), wait + 16);
    return () => clearTimeout(t);
  }, [endsAt, wait > 0]);
  if (!timer || timer.phase === 'ready' || timer.phase === 'locked') return timer?.phase ?? 'ready';
  return wait > 0 ? timer.phase : 'ready';
}

// A CSS animation already partway through: the delay is fixed when it mounts (keyed on the deadline), so
// later renders of the HUD never restart or skip it.
function Fill({ timer, className }: { timer: Timer; className: string }) {
  const [style] = useState(() => {
    const elapsed = Math.max(0, timer.duration - (timer.endsAt - performance.now()));
    return { '--dur': `${timer.duration}ms`, '--delay': `${-elapsed}ms` } as CSSProperties;
  });
  return <span className={className} style={style} aria-hidden="true" />;
}

function Seconds({ endsAt, className = 'mk-count' }: { endsAt: number; className?: string }) {
  const left = () => Math.max(0, Math.ceil((endsAt - performance.now()) / 1000));
  const [n, setN] = useState(left);
  useEffect(() => {
    const t = setInterval(() => setN(left()), 100);
    return () => clearInterval(t);
  }, [endsAt]);
  return <span className={className}>{n}</span>;
}

// Pointer handlers that hold a touch input down. Each button captures its own finger, so a thumb on the
// movement circle and one on a move work together. A tap shorter than a frame or two is held a moment longer, so
// the game still sees the press. A tap on an attack swings at the nearest opponent (TitusCombat's aim).
function useHold(name?: TouchButton) {
  const [pressed, setPressed] = useState(false);
  const since = useRef(0);
  const finger = useRef<number | null>(null);
  if (!name) return [false, {}] as const;
  const end = (e: ReactPointerEvent<HTMLElement>) => {
    if (finger.current !== e.pointerId) return;
    finger.current = null;
    setPressed(false);
    setTimeout(() => { if (finger.current === null) touch[name] = false; }, Math.max(0, 60 - (performance.now() - since.current)));
  };
  return [pressed, {
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      e.preventDefault();
      if (finger.current !== null) return;
      finger.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
      since.current = performance.now();
      touch[name] = true;
      setPressed(true);
    },
    onPointerUp: end,
    onPointerCancel: end,
    onLostPointerCapture: end,
    onContextMenu: (e: { preventDefault(): void }) => e.preventDefault(),
  }] as const;
}

// ---- touch controls --------------------------------------------------------------------------------

type TouchProps = { shield: Timer; special: Timer; moves?: Record<Basic, Timer>; dodge?: Timer; dud?: (move: string) => number; superDud?: number;
  superName: string; superIcon: IconName; demo?: boolean };

// Offsets from Punch (the right thumb's home), in button units: an arc of moves around it, each sized by how
// often it's pressed: Punch biggest, then Kick and the Super, Block, Headbutt, and the small Dodge tucked just
// up-left of Punch (while the dodge is on: DODGE.enabled). A tap on an attack swings at the nearest opponent.
const EVERY_KEY: { name: TouchButton; label: string; icon?: IconName; tone: Tone; cx: number; cy: number; s: number }[] = [
  { name: 'punch', label: 'Punch', icon: 'punch', tone: 'ember', cx: 0, cy: 0, s: 1.45 },
  { name: 'dodge', label: 'Dodge', icon: 'dodge', tone: 'pine', cx: -0.95, cy: -0.85, s: 0.8 },
  { name: 'kick', label: 'Kick', icon: 'kick', tone: 'ember', cx: -1.6, cy: 0.1, s: 1.1 },
  { name: 'headbutt', label: 'Headbutt', icon: 'headbutt', tone: 'brick', cx: -1.95, cy: -1.15, s: 1 },
  { name: 'takedown', label: 'Super', tone: 'amber', cx: 0.05, cy: -1.6, s: 1.1 },
  { name: 'block', label: 'Block', icon: 'block', tone: 'cream', cx: -2.85, cy: 0.15, s: 1.05 },
];
const ARC = EVERY_KEY.filter((b) => b.name !== 'dodge' || DODGE.enabled);

function TouchControls({ shield, special, moves, dodge, dud = () => 0, superDud = 0, superName, superIcon, demo }: TouchProps) {
  return (
    <div className={`touch${demo ? ' is-demo' : ''}`} aria-hidden={demo || undefined}>
      <Stick demo={demo} />
      <div className="arc" role={demo ? undefined : 'group'} aria-label={demo ? undefined : 'Moves'}>
        {ARC.map((b) => {
          const timer = b.name === 'block' ? shield : b.name === 'takedown' ? special : b.name === 'dodge' ? dodge : moves?.[b.name as Basic];
          const style = { '--cx': b.cx, '--cy': b.cy, '--s': b.s } as CSSProperties;
          return (
            <MoveKey
              key={b.name}
              className="arc-key"
              style={style}
              icon={b.icon ?? superIcon}
              tone={b.tone}
              label={b.name === 'takedown' ? superName : b.label}
              timer={timer}
              count={!['punch', 'block', 'dodge'].includes(b.name)}
              dud={b.name === 'takedown' ? superDud : dud(b.name)}
              hold={demo || timer?.phase === 'locked' ? undefined : b.name}
            />
          );
        })}
      </div>
    </div>
  );
}

const DIRS = ['up', 'left', 'right', 'down'] as const;
// atan2 octants, clockwise from right (screen y points down), to the arrow keys they hold
const OCTANTS: (typeof DIRS[number])[][] = [['right'], ['right', 'down'], ['down'], ['down', 'left'], ['left'], ['left', 'up'], ['up'], ['up', 'right']];
const RING = 40, KNOB = 16;   // diameters in pixel-art cells (three screen pixels each)

// Brawl Stars' movement circle: a thumb anywhere on the left half drops the ring under it, and the knob
// follows the thumb inside it. Its direction, eight ways like the arrow keys, walks the fighter; a nudge
// near the middle does nothing. Let go and the ring goes back to rest bottom left, faint, as the hint.
function Stick({ demo }: { demo?: boolean }) {
  const ring = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLSpanElement>(null);
  const finger = useRef<number | null>(null);
  const origin = useRef({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  const hold = (dirs: readonly string[]) => { for (const d of DIRS) touch[d] = dirs.includes(d); };
  const follow = (e: ReactPointerEvent<HTMLDivElement>) => {
    const r = ring.current!, k = knob.current!;
    const travel = (r.offsetWidth - k.offsetWidth) / 2;
    let dx = e.clientX - origin.current.x, dy = e.clientY - origin.current.y;
    const len = Math.hypot(dx, dy);
    if (len > travel) { dx *= travel / len; dy *= travel / len; }
    const snap = (v: number) => Math.round(v / 3) * 3;   // the knob moves on the pixel grid
    k.style.transform = `translate(${snap(dx)}px, ${snap(dy)}px)`;
    hold(len < travel * 0.3 ? [] : OCTANTS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8]);
  };
  const end = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (finger.current !== e.pointerId) return;
    finger.current = null;
    hold([]);
    const r = ring.current!, k = knob.current!;
    r.style.left = r.style.top = '';
    k.style.transform = '';
    setActive(false);
  };

  const handlers = demo ? {} : {
    onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      if (finger.current !== null) return;
      finger.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
      // the ring lands under the thumb, kept whole on the screen
      const z = e.currentTarget.getBoundingClientRect(), half = ring.current!.offsetWidth / 2;
      const x = Math.min(Math.max(e.clientX - z.left, half), z.width - half);
      const y = Math.min(Math.max(e.clientY - z.top, half), z.height - half);
      origin.current = { x: z.left + x, y: z.top + y };
      ring.current!.style.left = `${x}px`;
      ring.current!.style.top = `${y}px`;
      setActive(true);
      follow(e);
    },
    onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => { if (finger.current === e.pointerId) follow(e); },
    onPointerUp: end,
    onPointerCancel: end,
    onLostPointerCapture: end,
    onContextMenu: (e: { preventDefault(): void }) => e.preventDefault(),
  };

  return (
    <div className="stick-zone" {...handlers} role={demo ? undefined : 'group'} aria-label={demo ? undefined : 'Move: touch and drag'}>
      <div ref={ring} className={`stick-ring${active ? ' is-active' : ''}`} aria-hidden="true">
        <Disc d={RING} band />
        <span ref={knob} className="stick-knob"><Disc d={KNOB} /></span>
      </div>
    </div>
  );
}

// A pixel disc: an ink outline, a lit top-left and a shaded bottom-right, like the sprites. `band` makes
// it the joystick's ring: a dark see-through well inside a pine rim.
function Disc({ d, band }: { d: number; band?: boolean }) {
  const rows: { x: number; y: number; w: number; c: string; o?: number }[] = [];
  const r = d / 2;
  for (let y = 0; y < d; y++) {
    let run: { x: number; key: string; c: string; o?: number } | null = null;
    for (let x = 0; x <= d; x++) {
      let c = '', o: number | undefined;
      if (x < d) {
        const dist = Math.hypot(x + 0.5 - r, y + 0.5 - r);
        const lit = x + y < d - 1;   // the top-left half catches the light
        if (dist <= r) {
          if (dist > r - 1) c = '#12212a';
          else if (band) {
            if (dist > r - 4) c = lit ? '#304048' : '#182830';
            else if (dist > r - 5) { c = '#12212a'; o = 0.6; }
            else { c = '#12212a'; o = 0.3; }
          } else {
            const glint = Math.hypot(x + 0.5 - r * 0.62, y + 0.5 - r * 0.62) < r * 0.2;
            c = glint ? '#ffffff' : dist > r - 2.5 ? (lit ? '#f8d890' : '#c8a878') : '#e8d0a8';
          }
        }
      }
      const key = `${c}|${o ?? ''}`;
      if (run && run.key !== key) {
        if (run.c) rows.push({ x: run.x, y, w: x - run.x, c: run.c, o: run.o });
        run = null;
      }
      if (!run) run = { x, key, c, o };
    }
  }
  return (
    <svg viewBox={`0 0 ${d} ${d}`} shapeRendering="crispEdges" aria-hidden="true">
      {rows.map((k, i) => <rect key={i} x={k.x} y={k.y} width={k.w} height={1} fill={k.c} opacity={k.o} />)}
    </svg>
  );
}

// ---- top bar ---------------------------------------------------------------------------------------

// The way into the leaderboard: a small board with its name in neon.
function BoardButton({ onOpen }: { onOpen: () => void }) {
  return (
    <button type="button" data-sound="open" className="hud-scores neon-board" onClick={onOpen} aria-haspopup="dialog" aria-label="Leaderboard">
      <span className="on-wide"><Neon /></span>
      <span className="on-small"><Neon dot={2} colors={SMALL_TUBE} /></span>
    </button>
  );
}

// How many are in the game with you, on the leaderboard; in a private room, its code too.
function Online({ net }: { net: NetBadge }) {
  return (
    <p className="hud-count" role="status" aria-live="polite">
      {net.world || !net.room ? <><b>{net.count}</b> online</> : <>Room <b className="hud-code">{net.room}</b> <b>{net.count}</b> here</>}
    </p>
  );
}

// "LEADERBOARD" in the pink neon tubes of the basement's signs.
const SMALL_TUBE = ['#68386c', '#ff0044', '#ffffff'];   // small letters: a tighter glow, or they fill in
function Neon({ dot, colors }: { dot?: number; colors?: string[] }) {
  const sign = neonSign('LEADERBOARD', dot, colors);
  return (
    <svg className="neon-sign" viewBox={`0 0 ${sign.width} ${sign.height}`} width={sign.width} height={sign.height} shapeRendering="crispEdges" role="img" aria-label="Leaderboard">
      {sign.layers.map((l) => <path key={l.fill} fill={l.fill} d={l.d} />)}
    </svg>
  );
}

const NeonTitle = ({ id }: { id?: string }) => <h2 id={id} className="neon-title"><Neon /></h2>;

// Each hit from someone off screen (or in a dark room): a red pixel arrow on the screen's edge, where the
// line from you toward them leaves the screen, pointing out at them. It blinks and fades in under a second.
function HitArrows({ arrow }: { arrow: HitArrow | null }) {
  const [shown, setShown] = useState<HitArrow[]>([]);
  useEffect(() => {
    if (!arrow) return;
    setShown((list) => [...list.slice(-3), arrow]);
    const t = setTimeout(() => setShown((list) => list.filter((a) => a.id !== arrow.id)), 900);
    return () => clearTimeout(t);
  }, [arrow?.id]);
  return (
    <>
      {shown.map((a) => {
        const w = innerWidth, h = innerHeight, inset = 34;
        const ox = a.from[0] * w, oy = a.from[1] * h, cos = Math.cos(a.angle), sin = Math.sin(a.angle);
        // Along the ray from you, to whichever edge (inset) comes first.
        const reach = Math.min(cos > 0 ? (w - inset - ox) / cos : cos < 0 ? (inset - ox) / cos : Infinity,
                               sin > 0 ? (h - inset - oy) / sin : sin < 0 ? (inset - oy) / sin : Infinity);
        const x = ox + cos * Math.max(0, reach), y = oy + sin * Math.max(0, reach);
        return (
          <span key={a.id} className="hit-arrow" style={{ left: x, top: y, transform: `translate(-50%, -50%) rotate(${a.angle}rad)` }} aria-hidden="true">
            <svg viewBox={`0 0 ${ARROW[0].length} ${ARROW.length}`} shapeRendering="crispEdges">
              {ARROW.flatMap((row, y) => [...row].map((c, x) => c === '.' ? null
                : <rect key={`${x},${y}`} x={x} y={y} width={1} height={1} fill={c === 'k' ? '#12212a' : c === 'w' ? '#ffffff' : '#e43b44'} />))}
            </svg>
          </span>
        );
      })}
    </>
  );
}

// Pointing right (angle 0): ink outline, red inside, a lit edge on top.
const ARROW = [
  'kk.....',
  'kwk....',
  'krwk...',
  'krrrk..',
  'krrrrk.',
  'krrrrrk',
  'krrrrk.',
  'krrrk..',
  'krrk...',
  'krk....',
  'kk.....',
];

// ---- the match ------------------------------------------------------------------------------------

// KO'd: the level dims (after the KO's freeze) and says who did it, with the seconds until you're back.
function KoScreen({ ko }: { ko: KnockedOut | null }) {
  if (!ko) return null;
  return (
    <div className="hud-ko" role="status" style={{ '--delay': `${KO.freeze}ms` } as CSSProperties}>
      <p className="ko-title">{ko.by ? <>KO'd by <b>{ko.by}</b></> : <>KO'd!</>}</p>
      <p className="ko-back">Back in <Seconds endsAt={ko.endsAt} className="ko-secs" /></p>
    </div>
  );
}

// "Mason KO'd Titus", newest on top, each fading out KO.feed after it came. Lines you're in are lit amber.
function KillFeed({ feed }: { feed: KillLine[] }) {
  const [, tick] = useState(0);
  const now = performance.now();
  const shown = feed.filter((l) => now - l.at < KO.feed);
  useEffect(() => {
    if (!shown.length) return;
    const t = setTimeout(() => tick((n) => n + 1), Math.max(0, Math.min(...shown.map((l) => l.at + KO.feed - now))) + 16);
    return () => clearTimeout(t);
  });
  if (!shown.length) return null;
  return (
    <ol className="kill-feed" aria-label="Knockouts" aria-live="polite">
      {[...shown].reverse().map((l) => (
        <li key={l.id} className={`kf-line${l.mine ? ' is-mine' : ''}`}
          style={{ '--life': `${KO.feed}ms`, '--age': `${-(now - l.at)}ms` } as CSSProperties}>
          {l.kind === 'streak' ? <><span className="kf-ended">Streak ended!</span> <b>{l.by}</b> +1</>
            : l.by ? <><b>{l.by}</b> KO'd <b>{l.victim}</b></> : <><b>{l.victim}</b> was KO'd</>}
        </li>
      ))}
    </ol>
  );
}

// The leaderboard on its own: its button opens it. A tap outside it, the X or Esc closes it.
function ScoreScreen({ rows, net, onClose }: { rows: ScoreRow[]; net: NetBadge; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => { close.current?.focus({ preventScroll: true }); }, []);
  return (
    <>
      <div className="hud-scrim" onPointerDown={() => { uiSound('back'); onClose(); }} aria-hidden="true" />
      <section className="hud-dialog neon-board is-scores" role="dialog" aria-modal="true" aria-labelledby="scores-title" onKeyDown={dialogKeys}>
        <div className="neon-head">
          <NeonTitle id="scores-title" />
          <button ref={close} type="button" data-sound="back" className="neon-close" onClick={onClose} aria-label="Close leaderboard">
            <Icon name="close" size={2} />
          </button>
        </div>
        <Online net={net} />
        <Scoreboard rows={rows} />
      </section>
    </>
  );
}

// The session's scores, best first: each player's place, KOs and deaths (LEDs), the leader's crown, and a streak (dim, small)
// once someone has KO.streak KOs without falling. It's built for a crowd: past CROWD players the rows tighten,
// the list scrolls under its column names, and your own row stays pinned in view.
const CROWD = 8;
function Scoreboard({ rows }: { rows: ScoreRow[] }) {
  if (!rows.length) return <p className="board-empty">No scores yet. Land the first KO!</p>;
  return (
    <div className={`board-scroll${rows.length > CROWD ? ' is-crowd' : ''}`} tabIndex={rows.length > CROWD ? 0 : undefined}>
    <table className="board">
      <thead><tr><th scope="col">{rows.length > CROWD ? `${rows.length} players` : 'Player'}</th><th scope="col">KOs</th><th scope="col">Deaths</th></tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id} className={[r.me && 'is-me', r.leader && 'is-leader'].filter(Boolean).join(' ') || undefined}>
            <th scope="row"><span className="board-who">
              <span className="board-crown">{r.leader && <Badge rows={CROWN} label="Leader" />}</span>
              <span className="board-name">{r.name}</span>
              {r.streak >= KO.streak && <span className="board-streak" title={`${r.streak} KO streak`}><Badge rows={FLAME} />{r.streak}</span>}
            </span></th>
            <td><Led value={r.kos} /></td>
            <td><Led value={r.falls} /></td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}

// A number in LEDs on its dark window. The text itself is there for screen readers.
function Led({ value }: { value: number }) {
  const led = ledDigits(value);
  return (
    <span className="led">
      <span className="led-text">{value}</span>
      <svg viewBox={`0 0 ${led.width} ${led.height}`} shapeRendering="crispEdges" aria-hidden="true"><path fill="currentColor" d={led.d} /></svg>
    </span>
  );
}

function Badge({ rows, label }: { rows: string[]; label?: string }) {
  return (
    <svg viewBox={`0 0 ${rows[0].length} ${rows.length}`} shapeRendering="crispEdges" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {badgePixels(rows).map(([x, y, fill]) => <rect key={`${x},${y}`} x={x} y={y} width={1} height={1} fill={fill} />)}
    </svg>
  );
}

function Toast({ toast }: { toast: HudState['toast'] }) {
  const [shown, setShown] = useState<HudState['toast']>(null);
  useEffect(() => {
    if (!toast) return;
    setShown(toast);
    const t = setTimeout(() => setShown((s) => (s?.id === toast.id ? null : s)), 4000);
    return () => clearTimeout(t);
  }, [toast?.id]);
  if (!shown) return null;
  return <div key={shown.id} className="hud-toast px-panel" role="status">{shown.text}</div>;
}

// ---- the menu --------------------------------------------------------------------------------------

// Keys pressed inside a dialog stay in it (the game's keyboard listens on the window), except Esc, which closes
// it, and Tab goes round its controls. The arrow keys step through a menu's choices.
function dialogKeys(e: ReactKeyboardEvent<HTMLElement>) {
  if (e.key === 'Escape') return;
  e.stopPropagation();
  const slider = e.target instanceof HTMLInputElement;
  const step = e.key === 'Tab' ? (e.shiftKey ? -1 : 1)
    : e.key === 'ArrowDown' || (e.key === 'ArrowRight' && !slider) ? 1
    : e.key === 'ArrowUp' || (e.key === 'ArrowLeft' && !slider) ? -1 : 0;
  if (!step || (e.key !== 'Tab' && (e.target as HTMLElement).closest('.is-scores'))) {
    if (step) document.querySelector('.is-scores .board-scroll')?.scrollBy({ top: step * 90 });
    return;
  }
  const stops = [...e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input, [tabindex="0"]')];
  const at = stops.indexOf(document.activeElement as HTMLElement);
  e.preventDefault();
  stops[at < 0 ? (step > 0 ? 0 : stops.length - 1) : (at + step + stops.length) % stops.length]?.focus();
}

// The menu's Volume slider and Mute switch (sound.js), remembered on this device. Moving the slider unmutes.
function SoundRow() {
  const { volume, muted } = useSyncExternalStore(onSound, soundSettings);
  const percent = Math.round(volume * 100);
  return (
    <div className={`hud-sound${muted ? ' is-muted' : ''}`}>
      <label className="hud-sound-label" htmlFor="hud-volume">Volume</label>
      <input id="hud-volume" className="hud-volume" type="range" min={0} max={100} step={5} value={percent}
        style={{ '--fill': `${percent}%` } as CSSProperties} aria-valuetext={muted ? `${percent}%, muted` : `${percent}%`}
        onChange={(e) => setSound({ volume: Number(e.currentTarget.value) / 100, muted: false })} />
      <button type="button" className={`choice hud-mute${muted ? ' is-on' : ''}`} aria-pressed={muted} onClick={() => setSound({ muted: !muted })}>
        Mute
      </button>
    </div>
  );
}

type MenuProps = {
  character: string;
  view: 'main' | 'controls';
  onView: (v: 'main' | 'controls') => void;
  onClose: () => void;
  superName: string;
  superLocked: boolean;
  superKey: string;
  superIconName: IconName;
  touchFirst: boolean;
  devCooldowns: DevCooldowns | null;
};

// The menu takes over the screen like the fighter pick: your fighter in their burst on one side (on top, on a
// phone held upright), the choices as slanted bars on the other. The level shows dimly behind the choices, since
// an online fight doesn't stop for you.
function Menu({ character, view, onView, onClose, superName, superLocked, superIconName, touchFirst, devCooldowns }: MenuProps) {
  const first = useRef<HTMLButtonElement>(null);
  const fullscreen = useFullscreen();
  const [layout, keys] = useLayout();
  useEffect(() => { first.current?.focus({ preventScroll: true }); }, [view]);
  const main = view === 'main';

  return (
    <section className={`pause is-${view}`} role="dialog" aria-modal="true" aria-labelledby="pause-title" tabIndex={-1}
      style={{ '--accent': fighter(character).color } as CSSProperties} onKeyDown={dialogKeys}>
      {main && <PauseStage id={character} />}
      <header className="pause-head">
        {!main && (
          <button ref={first} type="button" data-sound="back" className="btn btn-pine btn-small hud-back" onClick={() => onView('main')}>
            <span className="btn-face"><Icon name="back" size={2} /> Back</span>
          </button>
        )}
        <h2 id="pause-title" className="hud-title">{main ? 'Menu' : 'Controls'}</h2>
        <button type="button" data-sound="back" className="btn btn-pine hud-close" onClick={onClose} aria-label="Close menu">
          <span className="btn-face"><Icon name="close" size={3} /></span>
        </button>
      </header>

      {main ? (
        <nav className="pause-nav" aria-label="Menu">
          <button ref={first} type="button" data-sound="back" className="choice is-resume" onClick={onClose}><span>Resume</span></button>
          <button type="button" className="choice" onClick={() => { onClose(); actions.changeFighter(); }}>Change fighter</button>
          <button type="button" className="choice" onClick={() => onView('controls')}>Controls</button>
          {canFullscreen() && (
            <button type="button" className="choice" onClick={toggleFullscreen} aria-pressed={fullscreen}>
              {fullscreen ? 'Exit full screen' : 'Full screen'}
            </button>
          )}
          {devCooldowns && (
            <button type="button" role="switch" aria-label="Cooldowns" aria-checked={devCooldowns.enabled}
              className="choice" disabled={!devCooldowns.canChange}
              onClick={() => actions.setDevCooldowns(!devCooldowns.enabled)}>
              Cooldowns {devCooldowns.enabled ? 'on' : 'off'}{!devCooldowns.canChange && ' (host)'}
            </button>
          )}
          <button type="button" className="choice is-leave" onClick={() => { onClose(); actions.leave(); }}>Leave game</button>
          <SoundRow />
        </nav>
      ) : (
        <div className="pause-body">
        <div className={`controls${touchFirst ? ' is-touch-first' : ''}`}>
          <section className="controls-keys" aria-labelledby="controls-keys-title">
            <h3 id="controls-keys-title" className="controls-sub">Keyboard</h3>
            <div className="layout-pick" role="radiogroup" aria-label="Keyboard layout">
              {(Object.keys(LAYOUTS) as (keyof typeof LAYOUTS)[]).map((id) => (
                <button key={id} type="button" role="radio" aria-checked={id === layout} className={`btn btn-small ${id === layout ? 'btn-amber' : 'btn-pine'}`}
                  onClick={() => setLayout(id)}>
                  <span className="btn-face">{LAYOUTS[id].name}</span>
                </button>
              ))}
            </div>
            <ul className="keymap">
              <KeyRow keys={layout === 'wasd'
                ? <span className="keymap-arrows">{(['W', 'A', 'S', 'D'] as const).map((k) => <kbd key={k} className="key">{k}</kbd>)}</span>
                : <span className="keymap-arrows">{(['up', 'left', 'down', 'right'] as const).map((d) => (
                  <kbd key={d} className="key" aria-label={`${d} arrow`}><Icon name="right" size={2} rotate={{ up: -90, left: 180, right: 0, down: 90 }[d]} /></kbd>
                ))}</span>} name="Move" note={layout === 'wasd' ? 'Arrows too' : undefined} />
              <KeyRow keys={<kbd className="key">{keyLabel(keys.punch)}</kbd>} icon="punch" name="Punch" note="Tap: hits the nearest" />
              <KeyRow keys={<kbd className="key">{keyLabel(keys.kick)}</kbd>} icon="kick" name="Kick" />
              <KeyRow keys={<kbd className="key">{keyLabel(keys.headbutt)}</kbd>} icon="headbutt" name="Headbutt" />
              <KeyRow keys={<kbd className="key">{keyLabel(keys.block)}</kbd>} icon="block" name="Block" note={`Hold, up to ${BLOCK.duration / 1000}s`} />
              <KeyRow
                keys={superLocked ? <span className="keymap-soon">Soon</span> : <kbd className="key">{keyLabel(keys.super)}</kbd>}
                icon={superIconName}
                name={superName}
                note={superLocked ? 'Not built yet' : 'Super'}
              />
              {DODGE.enabled && <KeyRow keys={<kbd className="key">{keyLabel(keys.dodge)}</kbd>} icon="dodge" name="Dodge" note="With a direction" />}
              <KeyRow keys={<kbd className="key">E</kbd>} name="Interact" note="Toggle nearest shower" />
              <KeyRow keys={<kbd className="key">Esc</kbd>} icon="menu" name="Menu" />
            </ul>
          </section>
          <section className="controls-touch" aria-labelledby="controls-touch-title">
            <h3 id="controls-touch-title" className="controls-sub">Touch</h3>
            <div className="phone" aria-hidden="true">
              <TouchControls
                demo
                shield={{ phase: 'ready', endsAt: 0, duration: 1 }}
                special={superLocked ? { phase: 'locked', endsAt: 0, duration: 1 } : { phase: 'ready', endsAt: 0, duration: 1 }}
                superName={superName}
                superIcon={superIconName}
              />
            </div>
            <p className="controls-note">Move: put your left thumb anywhere on the left half and drag. Fight: right thumb on the moves, with Punch in the corner. A tap swings at the nearest fighter.</p>
          </section>
        </div>
        <p className="controls-note controls-credits">
          Music: “Zap Beat” and “District Four” by Kevin MacLeod (incompetech.com), licensed under Creative Commons:
          By Attribution 4.0 (creativecommons.org/licenses/by/4.0), cut to loop. Sound effects: Kenney (kenney.nl), OpenGameArt and Freesound (CC0).
        </p>
        </div>
      )}
    </section>
  );
}

function KeyRow({ keys, icon, name, note }: { keys: ReactNode; icon?: IconName; name: string; note?: string }) {
  return (
    <li className="keymap-row">
      <span className="keymap-keys">{keys}</span>
      <span className="keymap-name">{icon && <Icon name={icon} size={2} />}{name}</span>
      {note && <span className="keymap-note">{note}</span>}
    </li>
  );
}

function useTouchScreen() {
  const forced = new URLSearchParams(location.search).get('touch');
  const [match, setMatch] = useState(() => matchMedia(TOUCH_QUERY).matches);
  useEffect(() => {
    const mq = matchMedia(TOUCH_QUERY);
    const update = () => setMatch(mq.matches);
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  if (forced === '1') return true;
  if (forced === '0') return false;
  return match;
}
