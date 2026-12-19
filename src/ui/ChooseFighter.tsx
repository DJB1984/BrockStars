import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { FIGHTERS } from '../fighters.js';
import { isTjLocked } from '../tjUnlock.js';
import { characterAttack, BLOCK } from '../combat/rules.js';
import { net, type Session } from './session';
import { Sprite, preloadSprite, spriteTop } from './Sprite';
import { Icon, Platform } from './Icon';

// Phase two: the fighter stands on the left (arrows or ← → to switch), their stats sit on a card on the
// right, and FIGHT! drops you into the level. Unlocked fighters can be picked by several players at once.

type Fighter = (typeof FIGHTERS)[number];

// UI-only: each fighter's color behind them on the stage, taken from their sprite
const ACCENT: Record<string, string> = { mason: '#f0a040', titus: '#e8d0a8', clayton: '#a8b7df', bigred: '#ef8536', anand: '#d3a47e', tj: '#ad7be7', ben: '#819bc8' };
const MAX_SPEED = 200;
const MAX_DAMAGE = 15;

const moves = (id: string) => ['punch', 'kick', 'headbutt'].map(name => ({
  name: name[0].toUpperCase() + name.slice(1),
  damage: characterAttack(id, name).damage,
}));

type Props = { session: Session; initialId: string; onFight: (id: string) => void; onBack: () => void };

export function ChooseFighter({ session, initialId, onFight, onBack }: Props) {
  const start = Math.max(0, FIGHTERS.findIndex((f) => f.id === initialId));
  const [index, setIndex] = useState(start);
  const [dir, setDir] = useState<'left' | 'right' | 'none'>('none');
  const [fighting, setFighting] = useState(false);
  const [count, setCount] = useState(net.count);
  const { scale, rosterScale } = useStageScale();
  const f: Fighter = FIGHTERS[index];
  const locked = isTjLocked(f.id);

  useEffect(() => { FIGHTERS.forEach((x) => preloadSprite(x.id)); }, []);

  useEffect(() => {
    const update = () => setCount(net.count);
    net.on('players', update);
    return () => { net.off('players', update); };
  }, [session.mode]);

  const go = useCallback((step: number) => {
    if (fighting) return;
    setDir(step > 0 ? 'right' : 'left');
    setIndex((i) => (i + step + FIGHTERS.length) % FIGHTERS.length);
  }, [fighting]);

  const pick = (i: number) => {
    if (fighting || i === index) return;
    setDir(i > index ? 'right' : 'left');
    setIndex(i);
  };

  const fight = useCallback(() => {
    if (fighting || locked) return;
    setFighting(true);
  }, [fighting, locked]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { e.preventDefault(); go(-1); }
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { e.preventDefault(); go(1); }
      else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); fight(); }
      else if (e.key === 'Escape') onBack();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [go, fight, onBack]);

  const speedCells = Math.round((f.speed / MAX_SPEED) * 10);
  const stageStyle = {
    '--accent': ACCENT[f.id] ?? '#f0a040',
    '--name-length': f.fullName.length,
  } as CSSProperties;

  return (
    <main className={`pick${fighting ? ' is-fighting' : ''}`} style={stageStyle}>
      <header className="pick-head">
        <button type="button" className="btn btn-pine btn-small back" onClick={onBack} disabled={fighting}>
          <span className="btn-face"><Icon name="back" size={2} /> Back</span>
        </button>
        <h1 className="pick-title">Choose your fighter</h1>
        <RoomBadge session={session} count={count} />
      </header>

      <section className="stage" aria-roledescription="carousel" aria-label="Fighters">
        <div className="stage-rays" aria-hidden="true" />
        <button type="button" className="arrow arrow-left btn btn-amber" onClick={() => go(-1)} aria-label="Previous fighter" disabled={fighting}>
          <span className="btn-face"><Icon name="right" size={4} flip /></span>
        </button>

        <div className="stage-spot">
          <div className="stage-floor" aria-hidden="true">
            <Platform w={44} h={10} size={scale} top="#304048" fill="#182830" rim="#12212a" />
          </div>
          <div key={`${f.id}-${fighting}`} className={`stage-fighter enter-${dir}`}>
            <Sprite
              id={f.id}
              anim={fighting ? 'punch_down' : 'idle_down'}
              loop={!fighting}
              onEnd={() => onFight(f.id)}
              scale={scale}
              className="stage-sprite"
              label={f.fullName}
            />
          </div>
        </div>

        <button type="button" className="arrow arrow-right btn btn-amber" onClick={() => go(1)} aria-label="Next fighter" disabled={fighting}>
          <span className="btn-face"><Icon name="right" size={4} /></span>
        </button>

        <div key={f.id} className="stage-name" aria-live="polite">
          <span className="stage-name-big">{f.fullName}</span>
        </div>

        <ol className="roster" aria-label="Roster">
          {FIGHTERS.map((x, i) => (
            <li key={x.id}>
              <button
                type="button"
                className={`roster-slot${i === index ? ' is-on' : ''}`}
                aria-pressed={i === index}
                aria-label={isTjLocked(x.id) ? `${x.name} (locked)` : x.name}
                onClick={() => pick(i)}
                disabled={fighting}
              >
                <RosterFace id={x.id} scale={rosterScale} />
                {isTjLocked(x.id) && <span className="roster-lock" aria-hidden="true"><Icon name="lock" size={1} /></span>}
              </button>
            </li>
          ))}
        </ol>
      </section>

      <aside className="card px-panel" aria-label={`${f.name}’s stats`}>
        <div key={f.id} className="card-body">
          <div className="card-head">
            <h2 className="card-name">{f.fullName}</h2>
          </div>
          {locked && <p className="card-unlock"><Icon name="lock" size={2} /> Visit TJ’s apartment on Floor 1 to learn how to unlock him.</p>}

          <dl className="stats">
            <div className="stat">
              <dt>Speed</dt>
              <dd>
                <Meter cells={speedCells} />
                <span className="stat-num">{f.speed}</span>
              </dd>
            </div>
            <div className="stat">
              <dt>Health</dt>
              <dd>
                <Meter cells={10} tone="green" />
                <span className="stat-num">{f.health}</span>
              </dd>
            </div>
          </dl>

          <ul className="moves" aria-label="Moves">
            {moves(f.id).map((m) => (
              <li key={m.name} className="move">
                <span className="move-name">{m.name}</span>
                <span className="dmg" aria-label={`${m.damage} damage`}>
                  {Array.from({ length: MAX_DAMAGE }, (_, i) => <i key={i} className={i < m.damage ? 'on' : ''} />)}
                </span>
                <span className="move-num">{m.damage}</span>
              </li>
            ))}
            <li className="move">
              <span className="move-name">Block <small>hold</small></span>
              <span className="move-note"><span className="long">Takes </span>{Math.round(BLOCK.reduction * 100)}% less<span className="long"> damage</span></span>
            </li>
            <li className="move move-super">
              <span className="move-name">{f.special.name}</span>
              <span className="move-note">{f.special.ready ? f.special.text : 'Coming soon'}</span>
            </li>
          </ul>
        </div>
      </aside>

      <footer className="pick-go">
        <button type="button" className="btn btn-ember btn-huge fight" onClick={fight} disabled={fighting || locked}>
          <span className="btn-face">{locked ? 'Locked' : 'Fight!'}</span>
        </button>
      </footer>

      {fighting && <div className="flash" aria-hidden="true" />}
    </main>
  );
}

// The fighter on the stage, at a whole-number scale so the pixels stay square: big on a desktop, smaller on
// a phone, and on a phone held sideways whatever fits the screen's height, so nothing has to scroll.
const NARROW = '(max-width: 860px)';
const COMPACT_ROSTER = '(max-width: 640px), (860px < width <= 940px)';
const SIDEWAYS = '(orientation: landscape) and (max-height: 500px)';   // lobby.css's sideways-phone layout
const stageScale = () => {
  if (matchMedia(SIDEWAYS).matches) {
    const scale = innerWidth <= 620 || innerHeight < 340 ? 2 : innerHeight < 420 ? 3 : 4;
    return { scale, rosterScale: 1 };
  }
  return { scale: matchMedia(NARROW).matches ? 4 : 6, rosterScale: matchMedia(COMPACT_ROSTER).matches ? 1 : 2 };
};
// A fighter's head and shoulders for the roster, from 2px above the top of their head, so a taller fighter
// (James is 64x80, with a bigger head) is framed the same way as the 64x64 ones.
function RosterFace({ id, scale }: { id: string; scale: number }) {
  const [top, setTop] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    spriteTop(id).then((row) => live && setTop(Math.max(0, row - 2))).catch(() => live && setTop(2));
    return () => { live = false; };
  }, [id]);
  if (top === null) return <div style={{ width: 32 * scale, height: 26 * scale }} />;
  return <Sprite id={id} scale={scale} crop={[16, top, 32, 26]} />;
}

function useStageScale() {
  const [stage, setStage] = useState(stageScale);
  useEffect(() => {
    const update = () => setStage(stageScale());
    addEventListener('resize', update);
    return () => removeEventListener('resize', update);
  }, []);
  return stage;
}

function Meter({ cells, tone = 'gold' }: { cells: number; tone?: 'gold' | 'green' }) {
  return (
    <span className={`meter meter-${tone}`} aria-hidden="true">
      {Array.from({ length: 10 }, (_, i) => (
        <i key={i} className={i < cells ? 'on' : ''} style={{ '--i': i } as CSSProperties} />
      ))}
    </span>
  );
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
        <span className="room-badge-code">Brock</span>
        <span className="room-badge-count">{count} online</span>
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
