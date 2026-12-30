import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { FIGHTERS } from '../fighters.js';
import { isTjLocked } from '../tjUnlock.js';
import { characterAttack, BLOCK } from '../combat/rules.js';
import { net, type Session } from './session';
import { Sprite, spriteFrame, spritePortrait } from './Sprite';
import { FighterBurst, FIGHTER_BURST_DURATION } from './FighterBurst';
import { Icon } from './Icon';

const ACCENT: Record<string, string> = {
  mason: '#f0a040', titus: '#e8d0a8', james: '#a4c47c', clayton: '#a8b7df',
  bigred: '#ef8536', anand: '#d3a47e', tj: '#c4a1ed', ben: '#a1b8df', mark: '#a5bff5',
};
const BASIC_MOVES = [
  { id: 'punch', label: 'Punch' },
  { id: 'kick', label: 'Kick' },
  { id: 'headbutt', label: 'Headbutt' },
];
const HORIZONTAL_KEYS = ['arrowleft', 'arrowright', 'a', 'd'];
// The largest idle and punch frames extend 22px from center and 59px above the foot anchor.
const PREVIEW_WIDTH = 44;
const PREVIEW_HEADROOM = 59;
const SOLE_DEPTH = 2;
const PREVIEW_MARGIN = 8;

type Props = { session: Session; initialId: string; onFight: (id: string) => void; onBack: () => void };

export function ChooseFighter({ session, initialId, onFight, onBack }: Props) {
  const [index, setIndex] = useState(() => Math.max(0, FIGHTERS.findIndex(f => f.id === initialId)));
  const [fighting, setFighting] = useState(false);
  const [count, setCount] = useState(net.count);
  const [scale, setScale] = useState(() => previewScale(null));
  const [burst, setBurst] = useState(0);
  const roster = useRef<HTMLOListElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const f = FIGHTERS[index];
  const locked = isTjLocked(f.id);

  useEffect(() => {
    const update = () => setCount(net.count);
    net.on('players', update);
    return () => { net.off('players', update); };
  }, []);

  useEffect(() => {
    const preview = stage.current;
    if (!preview) return;
    const resize = () => setScale(previewScale(preview));
    const observer = new ResizeObserver(resize);
    observer.observe(preview);
    addEventListener('resize', resize);
    return () => {
      observer.disconnect();
      removeEventListener('resize', resize);
    };
  }, []);

  const fight = () => {
    if (!fighting && !locked) setFighting(true);
  };

  const select = (position: number) => {
    setIndex(position);
    setBurst(previous => previous + 1);
  };

  const navigate = (key: string, position: number, moveFocus = false) => {
    const grid = roster.current;
    if (!grid) return;
    const columns = Number(getComputedStyle(grid).getPropertyValue('--roster-columns'));
    let step = 0;
    if (key === 'arrowleft' || key === 'a') step = -1;
    if (key === 'arrowright' || key === 'd') step = 1;
    if (key === 'arrowup' && columns < FIGHTERS.length) step = -columns;
    if (key === 'arrowdown' && columns < FIGHTERS.length) step = columns;
    if (!step) return;

    const next = (position + step + FIGHTERS.length) % FIGHTERS.length;
    select(next);
    if (moveFocus) grid.querySelectorAll('button')[next]?.focus();
  };

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || fighting || event.target instanceof HTMLInputElement) return;
      const key = event.key.toLowerCase();
      if (key === 'escape') {
        onBack();
      } else if (key === 'enter' && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault();
        fight();
      } else if (HORIZONTAL_KEYS.includes(key)) {
        event.preventDefault();
        navigate(key, index);
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  const onRosterKey = (event: KeyboardEvent<HTMLButtonElement>, position: number) => {
    const key = event.key.toLowerCase();
    if (fighting || ![...HORIZONTAL_KEYS, 'arrowup', 'arrowdown'].includes(key)) return;
    event.preventDefault();
    navigate(key, position, true);
  };

  return (
    <main className="pick" style={{
      '--accent': ACCENT[f.id],
      '--snap-duration': `${FIGHTER_BURST_DURATION}ms`,
    } as CSSProperties}>
      <header className="pick-head">
        <button type="button" className="btn btn-pine btn-small" onClick={onBack} disabled={fighting}>
          <span className="btn-face"><Icon name="back" size={2} /> Back</span>
        </button>
        <h1 className="pick-title">Choose your fighter</h1>
        <RoomBadge session={session} count={count} />
      </header>

      <ol className="roster" aria-label="Fighter roster" ref={roster}
        style={{ '--fighter-count': FIGHTERS.length } as CSSProperties}>
        {FIGHTERS.map((fighter, i) => {
          const unavailable = isTjLocked(fighter.id);
          return (
            <li key={fighter.id}>
              <button
                type="button"
                className={`roster-slot${unavailable ? ' is-locked' : ''}`}
                style={{ '--portrait-accent': ACCENT[fighter.id] } as CSSProperties}
                aria-pressed={i === index}
                aria-label={unavailable ? `${fighter.name} (locked)` : undefined}
                onClick={() => select(i)}
                onKeyDown={event => onRosterKey(event, i)}
                disabled={fighting}
              >
                <div className="roster-art" aria-hidden="true">
                  <RosterPortrait id={fighter.id} />
                </div>
                <span className="roster-name">{fighter.name}</span>
                {unavailable && <span className="roster-lock" aria-hidden="true"><Icon name="lock" size={1} /></span>}
              </button>
            </li>
          );
        })}
      </ol>

      <section className="pick-preview" aria-labelledby={`pick-name-${f.id}`}>
        <div className="pick-stage" ref={stage} aria-hidden="true">
          <FighterBurst key={`burst-${burst}`} color={ACCENT[f.id]} />
          <FighterPreview key={`preview-${burst}`} id={f.id} scale={scale} fighting={fighting} onEnd={() => onFight(f.id)} />
        </div>

        <div className="pick-profile">
          <span className="pick-announcement" role="status">{f.fullName}</span>
          <div className="pick-stats">
            {FIGHTERS.map(fighter => {
              const active = fighter.id === f.id;
              return <FighterStats key={active ? `${fighter.id}-${burst}` : fighter.id} fighter={fighter} active={active} />;
            })}
          </div>

          <button type="button" className="btn btn-ember btn-big fight" onClick={fight} disabled={fighting || locked}>
            <span className="btn-face">{locked ? 'Locked' : 'Fight!'}</span>
          </button>
        </div>
      </section>
    </main>
  );
}

function FighterStats({ fighter, active }: { fighter: (typeof FIGHTERS)[number]; active: boolean }) {
  return (
    <div className="pick-stats-sheet" aria-hidden={!active}>
      <h2 className="pick-name" id={`pick-name-${fighter.id}`}>{fighter.fullName}</h2>
      <dl className="pick-summary">
        <div><dt>Health</dt><dd>{fighter.health}</dd></div>
        <div><dt>Speed</dt><dd>{fighter.speed}</dd></div>
        <div className="pick-special"><dt>Special move</dt><dd>{fighter.special.name}</dd></div>
      </dl>
      <div className="pick-moves">
        <dl className="pick-damage">
          {BASIC_MOVES.map(move => (
            <div key={move.id}>
              <dt>{move.label}</dt>
              <dd>{characterAttack(fighter.id, move.id).damage} dmg</dd>
            </div>
          ))}
          <div><dt>Block <small>hold</small></dt><dd>{Math.round(BLOCK.reduction * 100)}% less damage</dd></div>
        </dl>
        {isTjLocked(fighter.id) && (
          <p className="pick-unlock"><Icon name="lock" size={2} /> Unlock TJ in his Floor 1 apartment.</p>
        )}
      </div>
    </div>
  );
}

function previewScale(stage: HTMLDivElement | null) {
  const preview = fittedScale(stage);
  if (matchMedia('(orientation: landscape) and (max-height: 500px), (orientation: landscape) and (pointer: coarse) and (max-height: 740px)').matches) {
    return preview;
  }
  if (matchMedia('(orientation: landscape) and (max-height: 740px)').matches) {
    return Math.min(preview, 3);
  }
  if (innerWidth < 650) return preview;
  if (innerWidth < 850) return Math.min(preview, 4);
  return Math.min(preview, innerHeight < 900 ? 5 : 6);
}

function fittedScale(stage: HTMLDivElement | null) {
  if (!stage) return 2;
  const widthLimit = (stage.clientWidth - 2 * PREVIEW_MARGIN) / PREVIEW_WIDTH;
  const heightLimit = (stage.clientHeight - 2 * PREVIEW_MARGIN) / (PREVIEW_HEADROOM + SOLE_DEPTH);
  return Math.max(1, Math.floor(Math.min(widthLimit, heightLimit, 6)));
}

function FighterPreview({ id, scale, fighting, onEnd }: { id: string; scale: number; fighting: boolean; onEnd: () => void }) {
  const [feet, setFeet] = useState(52);
  useEffect(() => {
    let live = true;
    spriteFrame(id).then(frame => {
      if (live && frame) setFeet(frame.origin[1]);
    }).catch(() => {});
    return () => { live = false; };
  }, [id]);

  const spriteCenter = (feet - (PREVIEW_HEADROOM - SOLE_DEPTH) / 2) * scale;
  return (
    <div className="pick-actor" style={{
      '--sprite-center': `${spriteCenter}px`,
      // The starting scale leaves room for this slide inside the preview margin.
      '--fighter-slide': `${6 + 3 * scale}px`,
    } as CSSProperties}>
      <Sprite id={id} anim={fighting ? 'punch_down' : 'idle_down'} scale={scale} loop={!fighting} onEnd={onEnd} />
    </div>
  );
}

function RosterPortrait({ id }: { id: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let live = true;
    spritePortrait(id).then(url => live && setSrc(url)).catch(() => {});
    return () => { live = false; };
  }, [id]);
  return src ? <img alt="" src={src} /> : null;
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
