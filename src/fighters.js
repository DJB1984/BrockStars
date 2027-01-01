// The playable roster: the game (Level.js) and the fighter select screen (src/ui) both read it, so what the
// stat card says is what the fighter does. Add a fighter here once its sprite is exported: the select screen
// makes room for them by itself.
//   color    UI accent and default fighter select background
//   selectBackground  optional slice and burst color independent of the UI accent
//   speed    walk speed in px/s (the world is drawn at 2x)
//   trait    the design doc's word for the speed
//   special  the design doc's special ability; `ready: false` until it's built. `anim` and `icon`
//            (src/ui/Icon.tsx) are how the select screen shows it
import { CHARACTER_STATS } from './characters.js';

export const FIGHTERS = [
  {
    id: 'mason', name: 'Mason', fullName: 'Mason Risner', trait: 'Faster', color: '#ffa31a',
    special: { name: 'Grapple', anim: 'grapple_down', icon: 'grapple', text: 'Traps a foe in a headlock', ready: true },
  },
  {
    id: 'titus', name: 'Titus', fullName: 'Titus Webster', trait: 'Normal', color: '#14b89c',
    special: { name: 'Leg Sweep', anim: 'takedown_down', icon: 'takedown', text: 'Sweeps a foe to the floor', ready: true },
  },
  {
    id: 'james', name: 'James', fullName: 'James Ricci', trait: 'Slow', color: '#62c43a',
    special: { name: 'Bellow', anim: 'bellow_down', icon: 'bellow', text: 'Stuns nearby opponents', ready: true },
  },
  {
    id: 'clayton', name: 'Clayton', fullName: 'Clayton Stanley', trait: 'Fast', color: '#3f8cff',
    special: { name: 'Enraged', anim: 'enraged_activate_down', icon: 'enraged', text: 'Boosts speed and power', ready: true },
  },
  {
    id: 'bigred', name: 'Big Red', fullName: 'Nick Marinari', trait: 'Slightly slow', color: '#ff5522',
    special: { name: 'Sprint Slam', anim: 'sprintSlam_down', icon: 'takedown', text: 'Rushes in and stuns', ready: true },
  },
  {
    id: 'anand', name: 'Anand', fullName: 'Anand Nedungadi', trait: 'Normal', color: '#ea4c86',
    special: { name: 'Random Throw', anim: 'randomThrow_down', icon: 'randomThrow', text: 'Lobs pizza, soda, or a laptop', ready: true },
  },
  {
    id: 'tj', name: 'TJ', fullName: 'TJ', trait: 'Fast', color: '#a565ff',
    special: { name: 'Personal Conduct', anim: 'personalConduct_down', icon: 'personalConduct', text: 'A purple pulse disables attacks and blocks within 2 tiles for 30 seconds.', ready: true },
  },
  {
    id: 'ben', name: 'Big Ben', fullName: 'Big Ben', trait: 'Slow', color: '#24b9ea',
    special: { name: 'Guzzle', anim: 'guzzle_down', icon: 'guzzle', text: 'Drinks a Diet Coke to halve damage from other players for 10s.', ready: true },
  },
  {
    id: 'mark', name: 'Mark', fullName: 'Mark', trait: 'Normal', color: '#f2d21f',
    special: { name: 'Squisher', anim: 'squisher_down', icon: 'squisher', text: '15 damage. Target takes 25% more damage for 10s.', ready: true },
  },
  {
    id: 'davis', name: 'Davis', fullName: 'Davis Brooks', trait: 'Normal', color: '#798be8', selectBackground: '#000000',
    special: { name: 'Smoke Bomb', anim: 'smokeBomb_down', icon: 'smokeBomb', text: 'Drops a smoke bomb and turns invisible for 10s.', ready: true },
  },
].map(f => ({ ...f, ...CHARACTER_STATS[f.id] }));

export const FIGHTER_IDS = FIGHTERS.map((f) => f.id);
export const fighter = (id) => FIGHTERS.find((f) => f.id === id) ?? FIGHTERS[0];
