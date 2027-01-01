// Balance profiles from the November 18 notes. Speeds are relative to normal (140 px/s).
const profile = (name, health, punch, kick, headbutt, speedMultiplier = 1) => Object.freeze({
  name, health, punch, kick, headbutt, speedMultiplier, speed: Math.round(140 * speedMultiplier),
  kickCooldown: 5000, headbuttCooldown: 10000, blockDuration: 3000,
});

// Keep upcoming characters separate from the roster with finished game assets.
export const CHARACTER_STATS = Object.freeze({
  mason: profile('Mason', 105, 3, 7, 9, 1.15),
  titus: profile('Titus', 135, 4, 9, 10),
  james: profile('James', 190, 5, 8, 15, 115 / 140),
  ben: profile('Big Ben', 185, 6, 7, 12, 0.7),
  clayton: profile('Clayton', 115, 5, 7, 9, 1.1),
  anand: profile('Anand', 130, 3, 6, 9),
  tj: profile('TJ', 100, 2, 4, 7, 1.15),
  bigred: profile('Big Red', 150, 5, 8, 14, 0.95),
  mark: profile('Mark', 125, 4, 7, 10, 145 / 140),
  davis: profile('Davis', 120, 3, 7, 10),
});
export const characterStats = (id) => CHARACTER_STATS[id] ?? CHARACTER_STATS.titus;
export const CHARACTERS = Object.freeze(Object.fromEntries(
  ['titus', 'mason', 'james', 'clayton', 'bigred', 'anand', 'tj', 'ben', 'mark', 'davis'].map(id => [id, CHARACTER_STATS[id]]),
));
export const isCharacter = (id) => Object.hasOwn(CHARACTERS, id);
