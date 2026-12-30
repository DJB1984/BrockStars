// Runs a two-browser test through the game server instead of a hosted game: set PLAYWRIGHT_MODULE to this file and
// REAL_PLAYWRIGHT to the real one, with `npm run server` and `npm run dev:server` running. Hosting and joining both
// become joining the shared LOCAL room. (Tests that reach into brockNet.arena need a hosted game.)
const real = await import(process.env.REAL_PLAYWRIGHT ?? 'playwright');
export const chromium = { async launch(options) {
  const browser = await real.chromium.launch(options), newContext = browser.newContext.bind(browser);
  browser.newContext = async (o) => {
    const context = await newContext(o);
    await context.addInitScript(() => {
      let net;
      Object.defineProperty(window, 'brockNet', { get: () => net, set: (v) => {
        net = v;
        net.host = net.join = ({ name, level }) => net.quick({ name, level, room: 'LOCAL' });
      } });
    });
    return context;
  };
  return browser;
} };
