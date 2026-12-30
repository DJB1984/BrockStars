import { DurableObject } from 'cloudflare:workers';
import { RoomServer } from '../../src/net/roomServer.js';
import { TICK_MS } from '../../src/net/wire.js';
import { registerLevelWalls } from '../../src/combat/walls.js';
import { registerLevelShowers } from '../../src/showers.js';
import brock1 from '../../export/levels/brock1.json';
import brock2 from '../../export/levels/brock2.json';
import brock3 from '../../export/levels/brock3.json';
import basement from '../../export/levels/brock_basement.json';

// The game server on Cloudflare (MULTIPLAYER.md, "The game server"). The Worker answers two addresses and
// passes them to a Durable Object, one per room, which keeps that room's game in memory (roomServer.js):
//   GET /world             → {players}: how many are in the shared game
//   GET /room/<ROOM>       a WebSocket: play in that room
// It must stay on the free plan: 100,000 requests a day, where 20 messages from players count as one and
// messages to players are free. So only our own site may connect (ALLOWED_ORIGINS in wrangler.jsonc), only the
// rooms below exist, and an empty room stops its clock so Cloudflare can put it away.

const ROOMS = ['BROCK', 'LOCAL'];   // the shared game, and `npm run local`
const COUNT_MS = 5000;              // the player count may be this old

for (const [name, data] of Object.entries({ brock1, brock2, brock3, brock_basement: basement })) {
  registerLevelWalls(name, data);
  registerLevelShowers(name, data);
}

let world = { players: 0, at: -Infinity };

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') ?? '', allowed = env.ALLOWED_ORIGINS.split(',');
    if (!allowed.includes('*') && !allowed.includes(origin)) return new Response('Not from here.', { status: 403 });
    const { pathname } = new URL(request.url), room = pathname.match(/^\/room\/([A-Z0-9]+)$/)?.[1];
    if (pathname === '/world') {
      if (Date.now() - world.at > COUNT_MS) world = { players: await env.ROOMS.getByName('BROCK').count(), at: Date.now() };
      return Response.json({ players: world.players }, { headers: { 'Access-Control-Allow-Origin': origin || '*', Vary: 'Origin', 'Cache-Control': 'no-store' } });
    }
    if (!ROOMS.includes(room)) return new Response('Not found.', { status: 404 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('This address is for the game.', { status: 426 });
    return env.ROOMS.getByName(room).fetch(request);
  },
};

export class Room extends DurableObject {
  game = null;
  timer = null;

  count() { return this.game?.count ?? 0; }

  fetch() {
    const [client, socket] = Object.values(new WebSocketPair());
    socket.accept();
    this.game ??= new RoomServer();
    const { game } = this, id = game.join(socket, Date.now());
    const left = () => { game.leave(id); this.rest(); };
    socket.addEventListener('message', (e) => game.message(id, e.data, Date.now()));
    socket.addEventListener('close', left);
    socket.addEventListener('error', left);
    this.timer ??= setInterval(() => { game.tick(Date.now()); this.rest(); }, TICK_MS);
    return new Response(null, { status: 101, webSocket: client });
  }

  // Nobody left: stop the clock and forget the game, so an empty room costs nothing.
  rest() {
    if (!this.game || this.game.size) return;
    clearInterval(this.timer);
    this.timer = this.game = null;
  }
}
