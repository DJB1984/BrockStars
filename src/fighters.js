// The playable roster: the game (Level.js) and the fighter select screen (src/ui) both read it, so what the
// stat card says is what the fighter does. Add a fighter here once its sprite is exported.
//   speed    walk speed in px/s (the world is drawn at 2x)
//   trait    the design doc's word for the speed
//   special  the design doc's special ability; `ready: false` until it's built
import { CHARACTER_STATS } from './characters.js';

export const FIGHTERS = [
  {
    id: 'mason', name: 'Mason', fullName: 'Mason Risner', trait: 'Fast',
    special: { name: 'Grapple', text: 'Traps a foe in a headlock', ready: true },
  },
  {
    id: 'titus', name: 'Titus', fullName: 'Titus Webster', trait: 'Normal',
    special: { name: 'Leg Sweep', text: 'Sweeps a foe to the floor', ready: true },
  },
  {
    id: 'james', name: 'James', fullName: 'James Ricci', trait: 'Slow',
    special: { name: 'Bellow', text: 'Stuns nearby opponents', ready: true },
  },
  {
    id: 'clayton', name: 'Clayton', fullName: 'Clayton Stanley', trait: 'Faster',
    special: { name: 'Enraged', text: 'Boosts speed and power', ready: true },
  },
  {
    id: 'bigred', name: 'Big Red', fullName: 'Nick Marinari', trait: 'Slightly slow',
    special: { name: 'Sprint Slam', text: 'Rushes in and stuns', ready: true },
  },
  {
    id: 'anand', name: 'Anand', fullName: 'Anand Nedungadi', trait: 'Normal',
    special: { name: 'Random Throw', text: 'Lobs pizza, soda, or a laptop', ready: true },
  },
  {
    id: 'tj', name: 'TJ', fullName: 'TJ', trait: 'Fast',
    special: { name: 'Personal Conduct', text: 'A purple pulse disables nearby opponents’ attacks and blocks for 30 seconds. 2-tile radius, 45-second cooldown.', ready: true },
  },
  {
    id: 'ben', name: 'Big Ben', fullName: 'Big Ben', trait: 'Slow',
    special: { name: 'Guzzle', text: 'Drinks a Diet Coke to halve damage from other players for 10s. 30s cooldown.', ready: true },
  },
  {
    id: 'mark', name: 'Mark', fullName: 'Mark', trait: 'Normal',
    special: { name: 'Squisher', text: '15 damage. Target takes 25% more damage for 10s.', ready: true },
  },
].map(f => ({ ...f, ...CHARACTER_STATS[f.id] }));

export const FIGHTER_IDS = FIGHTERS.map((f) => f.id);
export const fighter = (id) => FIGHTERS.find((f) => f.id === id) ?? FIGHTERS[0];
