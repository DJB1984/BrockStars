// The leaderboard's lettering and digits as pixel art: neon tubes for its titles, LEDs for its numbers, from the
// same five by seven letters as the BRAWLERS sign (scripts/build-basement.mjs). Two hex digits a row, 16 = left.
const GLYPHS = {
  A: '0e11111f111111', B: '1e11111e11111e', C: '0f10101010100f', D: '1e11111111111e', E: '1f10101e10101f',
  L: '1010101010101f', O: '0e11111111110e', R: '1e11111e141211', S: '0f10100e01011e',
  0: '0e11111111110e', 1: '040c040404040e', 2: '0e11010204081f', 3: '1e01010e01011e', 4: '02060a121f0202',
  5: '1f10101e01011e', 6: '0e10101e11110e', 7: '1f010204080808', 8: '0e11110e11110e', 9: '0e11110f01010e',
};
// The board's colors (palettes/game.json): glow to core, plum, magenta, hot pink, salmon, white.
const TUBE = ['#68386c', '#b55088', '#ff0044', '#f6757a', '#ffffff'];

// [column, row] of every lit dot.
/** @param {string} text @returns {[number, number][]} */
const dots = (text) => [...text].flatMap((c, i) => GLYPHS[c].match(/../g).flatMap((bits, y) =>
  [0, 1, 2, 3, 4].filter((x) => parseInt(bits, 16) & (16 >> x)).map((x) => /** @type {[number, number]} */ ([i * 6 + x, y]))));

// One path per color, each a pixel tighter than the glow around it. `dot`: how many pixels wide a tube is.
/** @param {string} text */
export function neonSign(text, dot = 3, colors = TUBE) {
  const glow = colors.length - 1, lit = dots(text);
  return {
    width: (text.length * 6 - 1) * dot + 6 + glow * 2, height: 7 * dot + glow * 2,
    layers: colors.map((fill, i) => {
      const out = glow - i, size = dot + out * 2;
      // it leans: each row sits a pixel left of the one above
      return { fill, d: lit.map(([x, y]) => `M${x * dot + 6 - y + i} ${y * dot + i}h${size}v${size}h${-size}z`).join('') };
    }),
  };
}

/** @param {number} value */
export function ledDigits(value) {
  const text = String(value);
  return { width: text.length * 6 - 1, height: 7, d: dots(text).map(([x, y]) => `M${x} ${y}h1v1h-1z`).join('') };
}
