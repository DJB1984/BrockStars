# Multiplayer

Players' browsers play each other directly (WebRTC). The host's browser is the hub: joiners connect to
it, send where they are ~15 times a second, and get everyone back. The web host only serves the game and
`net.php`, a small PHP script that lists rooms and passes the connection handshake. No game traffic goes
through it, so it runs on HostGator's Hatchling plan with nothing else to pay for.

Everyone plays one shared game: the lobby's **Play** button joins room `BROCK` (`WORLD_ROOM`), and whichever
browser gets there first is its hub. When the hub's tab closes, the others reconnect within a second or two
and one of them takes over (`net.stay`). Private games still work (`net.host`, `net.join`), but their
controls (Host, Join by code, Games on your Wi-Fi) are hidden: set `PRIVATE_GAMES` in `src/ui/FindGame.tsx`
to bring them back. The home screen shows how many are in the shared game (`net.php?action=world`).

| | |
|---|---|
| `server/net.php` | matchmaking: rooms, join codes, games on your network, the handshake |
| `src/net/session.js` | `net`: host / join / quick / stay, the WebRTC connections, everyone's state |
| `src/net/remotes.js` | draws the other players in the level (smoothed, with name tags) |
| `src/ui/` | the start screen: name and Play (the shared game), then the fighter |

## The game server

With one player's browser as the hub, everyone's game is only as good as that player's upload and Wi-Fi. The game
server takes the hub's place for the shared game: a Cloudflare Durable Object that runs the same combat rules
(`RoomCombat`) and talks to every player over a WebSocket. It's used only when the site is built with its address
(`VITE_GAME_SERVER`); without one, everything works as described above. Private games are always hosted by a player.

| | |
|---|---|
| `src/net/roomServer.js` | one room: who's in it, their latest state, the 20-a-second clock, what each player is sent. Knows nothing about Cloudflare |
| `src/net/wire.js` | the messages: a fighter's state with timers as moments on the server's clock, so only changes are sent. Bump `PROTOCOL` when old tabs can't play with a new server |
| `src/net/serverLink.js` | the player's side: when to send, the server's clock, how far behind to draw the others |
| `server/worker/` | the Cloudflare part: addresses, who may connect (`ALLOWED_ORIGINS`), starting and stopping a room's clock |

**On this computer:** `npm run server` in one terminal, `npm run dev:server` in another, then http://localhost:5173.
No Cloudflare account needed.

**Going live:**
1. `npx wrangler login` (once per computer), then `npm run server:deploy`. It prints the server's address.
2. Put `VITE_GAME_SERVER=<that address>` in `.env.production`, then build and upload the site as usual.
3. Everyone refreshes: tabs on the old build are in a separate, player-hosted game.

Deploy the server first when both change. Deploying it restarts the room: everyone reconnects and scores start over.
To go back to player hosting, remove the line from `.env.production`, then build and upload.

**Staying free:** the free plan allows 100,000 requests a day, with 20 messages from players counting as one and
messages to players free. Players send about 10 messages a second walking and 1 standing still. Past the limit the
server refuses connections until midnight UTC; it never bills. Measured with bots that rarely stand still:

| players | to each player | free play a day |
|---|---|---|
| 5 | 0.02 Mbps | ~13 hours |
| 20 | 0.1 Mbps | ~3.4 hours |
| 50 | 0.3 Mbps | ~1.5 hours |

**Smoothness:** each position carries when it was true, worked out from the sender's clock, so a late message doesn't
make anyone hop. The others are drawn 80 to 260 ms behind, as little as the connection allows, and keep walking up to
100 ms when an update is late. A player who falls 3 seconds behind is sent nothing more until they catch up, then
everything that changed at once. Only players on your level are sent in full.

**Tests:** `npm test` includes the room (`tests/room-server.test.mjs`). With both servers above running,
`npm run test:server` plays two browsers from the lobby to a KO, `npm run test:load -- 20` measures a crowd of bots on
bad connections, and `tests/playwright-via-server.mjs` runs the hosted two-browser tests through the server.

## Running it

| command | what | URL |
|---|---|---|
| `npm run local` | test server: straight into Brock, no lobby. Every open tab joins room `LOCAL`, and other devices on your Wi-Fi can open the Network URL it prints | http://localhost:8001 |
| `npm run dev` | the real flow with the lobby | http://localhost:5173 |
| `npm run "dev build"` | opens the local playtest in your browser with its own matchmaking rooms and the regular fighter picker | http://localhost:5174 |
| `npm run preview` | builds `dist/` and serves it with PHP, exactly what goes on HostGator | http://localhost:8002 |
| `npm run package` | builds `dist/` and zips it into `brockstars-site.zip` for cPanel's File Manager | |

Use `pnpm run "dev build"` if you use pnpm. The dev build uses the current checkout, including uncommitted
game code and files in `export/`. Run `pixelforge export` after editing assets in `sprites/` or `levels/`,
then reload the dev build to test them. For sparring, open `http://localhost:5174/?practice=1&character=clayton`.
In a Dev Build match, use **Menu → Cooldowns**. The host controls the setting for the room. In Combat Practice,
click **Cooldowns** or press **T**. With cooldowns off, you can use another move as soon as the current one ends.

The Vite dev servers need PHP: set `PHP_BIN` to its executable path, place a portable Windows copy at
`node_modules/php-runtime/php.exe`, or install PHP on the PATH (`php -v`). The portable copy is local to
this checkout and may be removed by `npm ci`. The PHP preview command needs PHP on the PATH.
Without PHP, use Play solo; hosting and joining require matchmaking. URL options: `?level=brock3`
or `?solo` skip the lobby (playtests use `?level`), `?quick` acts like `npm run local`, `?character=titus`.
In the browser console, `brockNet` shows the session (`brockNet.role`, `brockNet.players`).

## Deploying to HostGator

`dist/` is the whole site: upload its contents into the site's folder. `net.php` creates a `net-data/`
folder next to itself for the rooms (with an `.htaccess` that keeps it private). The site must be HTTPS.

The live site is https://brockstars.brookslanding.com, a subdomain whose document root is
`/home/brooksl2/public_html/website_1215fb1d` (HostGator picked that name).

- Over SFTP (works without shell access; the deploy key is in `~/.claude/deploy-hostgator.defaults.json`):
  `npm run build`, then upload into `public_html/website_1215fb1d/` (`sftp -P 2222 ... brooksl2@brookslanding.com`)
  **in this order**: `art-*` and `assets` (`put -r`), `.htaccess` (`put -r dist/*` skips it), `net.php`, and
  `index.html` last. Uploading `index.html` is what releases the update, so everything it names must already be
  there. Don't upload `dist/net-data/`. Old `art-*` folders and old files in `assets/` can be deleted now and then.
- Or by hand: `npm run package`, then in cPanel's File Manager upload `brockstars-site.zip` into
  that folder and Extract it.

## Everyone on the same version

Players in one game must run the same build, or they see different art, maps and rules. Three things ensure it:

- **New files get new addresses.** `npm run build` puts `export/` in `art-<hash>/`, as Vite does for the code in
  `assets/`, so a browser can't mix new code with saved art. `.htaccess` makes it check `index.html` every time.
- **The server only accepts the current build.** The build stamps an id into `index.html`, every `net.php` request
  carries it, and `net.php` compares it with the `index.html` beside it. An old page can't host, join or keep a
  room open; a room opened by an old build counts as closed.
- **Old pages update themselves** (`src/net/version.js`). An open tab notices a deploy within 15 seconds (the host
  within one), says so for 4 seconds and reloads to the home screen, even mid-fight. So deploy between fights.

What a player's browser still saves is theirs alone: name, volume and keys.
The dev servers have no build id and skip all of this. `npm run test:version` tests it against a real build.

## When players can't connect

Players find each other with free STUN servers (Google, Cloudflare). That works on most home networks. Some
networks (campus Wi-Fi especially) block direct connections between devices; the joiner then sees "This
network may block direct connections between devices." The fix is a TURN relay: when two players can't
reach each other, their traffic goes through it instead (the relay is tried only after a direct connection
fails, so home games stay direct).

Cloudflare's TURN is free for the first 1,000 GB a month, which is far more than this game uses, and it
listens on port 443 over TLS, which campus firewalls let through like ordinary HTTPS:

1. In the Cloudflare dashboard, open **Realtime → TURN Server** and create a TURN key. Copy its
   **Turn Token ID** and **API Token** (the token is shown once).
2. On the server, create `net.config.php` next to `net.php` (deploys don't overwrite it):
   ```php
   <?php return ['cloudflare' => ['key_id' => 'TURN_TOKEN_ID', 'token' => 'API_TOKEN']];
   ```
`net.php` asks Cloudflare for credentials that last a day and gives them to players for 12 hours (cached
in `net-data/turn.json`), so the API token never reaches a browser. If Cloudflare can't be reached it logs
`[net] Cloudflare TURN: ...` to the PHP error log and waits 5 minutes before trying again. Players still get
STUN in the meantime. To check it, host a game and run `brockNet.ice` in the browser console: it should
list `turn.cloudflare.com`.

Any other TURN server works too, with fixed credentials:

```php
<?php return [['urls' => 'turn:relay.example.com:3478', 'username' => 'user', 'credential' => 'pass']];
```

## Limits

- The host's tab is the game. In the shared game and on `npm run local`, another tab takes over when it
  closes (everyone blinks out for a second or two); a private hosted game ends for everyone. A hidden host tab gets throttled by the browser, so others see it update slowly.
- Up to 16 players in the shared game and 8 in a private one. The hub sends every player to every other
  player, so its upload grows with the square of the players. The game server takes 50. Players walk through each other; items aren't shared yet.
- Rooms close 15 seconds after the host stops checking in.

## Shared combat

Mason and Titus can fight other players in the same level: C punches, X kicks, Z headbutts,
and holding V blocks every side but the one behind you (or WASD with J, K, L and I, picked in the menu's
Controls). The host checks attack
range, timing, cooldowns, and blocking, then shares damage, health, hit effects, and knockback.
Each attack can hit each opponent once. Health regenerates after 45 seconds without damage;
a knockout respawns the player after a short pause. Other players' name tags display their health.

Each hit the host shares names its move (`punch`, `grapple`...) and how far and how long the victim slides, and
the snapshot says which way a staggered fighter flinched (`hurtFacing`). Every screen then makes the hit felt
the same way (`src/combat/hitFeel.js`): the two fighters freeze for a moment, the victim shakes in its hurt pose,
a spark pops at the contact point, and only the two people in the fight feel the camera shake. A swing that
connects with nobody swishes instead.

Combat commands and results use an ordered, reliable WebRTC channel. Movement still sends about
15 snapshots a second. Older open tabs reload themselves after a deploy.
Movement remains client-controlled.

**Lag compensation.** Every screen draws the other players about 110 ms in the past (`DELAY_MS` in
`src/net/remotes.js`), so the host doesn't judge an attack against where people are now: it keeps a second of
everyone's positions and judges it against where they stood at the moment the attacker's screen showed. Each
snapshot carries the host's clock (`t`), each remote position remembers the snapshot it came from, and an
attack command carries `seen`, the host time the attacker was looking at (`RemotePlayers.seenTime()`). The host
rewinds that far, at most `MAX_REWIND` (300 ms), with `TOLERANCE` (40 ms) either side for the smoothing
(`src/net/combat.js`). Clients still never send damage; they do say when they saw the world, which a cheater
could stretch by up to 300 ms. Among friends that's the right trade: a swing that clearly connected and then
missed feels worse than the rare hit just after someone stepped out of range.

**Your own hits feel instant.** When your swing visibly reaches another player on your screen, the freeze and
spark play right away (`Level.predictHit`); the host's answer, a round trip later, brings only the damage and
isn't felt a second time. If the host disagrees, the damage just doesn't happen.

**Reading the fight** (`src/combat/fightMarks.js`): a ring at everyone's feet (amber for you, red for the
others) with a second, pulsing ring while their Super is ready (the snapshot's `<move>Cooldown`); a white glint
as a headbutt or a Super winds up (their hit zones stay hidden); a block shows only its pose, and a blocked hit flashes
blue. A hit from someone you can't see puts a red arrow on your screen's edge, pointing
at them. The HUD shows every move's cooldown, and a move pressed too early wiggles its keycap and clicks.

**Controls that forgive** (`src/combat/rules.js`, `src/net/combat.js`): a press made up to `BUFFER_MS` (150 ms)
before a fighter is free fires the moment it is, on the client and again on the host, which holds a command that
arrives a moment before it thinks the last move ended. A tap with no arrow held turns toward the nearest opponent
(`aimFacing`); the facing chosen is the one sent. A hit in the first 120 ms of a block (`BLOCK.perfect`) does no
damage: the host sends that hit (`perfect`) and a `parry` hit that staggers the attacker. A dodge is built but
hidden (`DODGE.enabled` in `src/combat/rules.js`): when on, a `dodge` command makes the host ignore hits on that
player for 150 ms, and its snapshot carries `dodge` so the others draw the afterimages. A player held in a Grapple or stunned by a Bellow sends `mash` on each
fresh press; the host takes 120 ms off the hold (never under 600 ms) or 150 ms off the stun (never under 1 s),
counts presses no closer than 50 ms, and won't let anyone grab a freed player again for a second.

**A KO counts** (`src/combat/match.js`, timings in `KO`). The host judges a KO when a hit empties someone's
health: it credits the last player who damaged them within `KO.credit` (5 s), even if a hazard or a shower
finished them, and with nobody that recent it counts only as a fall. Each fighter keeps the session's tally
(`score`: KOs, falls, and the streak of KOs since their last fall); ending a streak of `KO.streak` (3) or more is
worth a bonus KO. The hit carries `ko`, every snapshot carries each fighter's `ko` (who, which way, time left),
`safe` and `score` plus the `leader`, and `kos` lists the KOs since the last snapshot. Every screen gives the KO
hit a 250 ms freeze, the heavy spark and a big "KO!"; the body lies in its knockdown pose and fades out. The
victim's screen dims with "KO'd by Mason". After `KO.respawn` (2 s) they're back at the level's spawn in the
same scene, blinking and untouchable for `KO.safe` (1.5 s), which their own swing ends early. The HUD shows a
kill feed under the leaderboard button (top right), and the leaderboard, with the online count, when you tap it or hold Tab; name tags carry a small
crown for the leader and, small and dim beside the name, a streak of 3 or more. The tally lives on the host:
when the hub's tab closes, the new hub starts everyone at zero.

Run `npm test` for combat rules and host authority checks, and `npm run test:multiplayer` against
`npm run dev` to exercise two browser clients (Playwright and Chrome/Chromium required).
`npm run test:hitfeel` and `npm run test:hitfeel:multiplayer` check that hits land and misses swish, solo and online.
`npm run test:readable` and `npm run test:readable:multiplayer` check the rings, telegraphs, keycaps and
dud presses, and online the `seen` time, the predicted hit felt once, and the off-screen arrow.
`npm run test:controls` and `npm run test:controls:multiplayer` check the buffer, tap aim, perfect and three-sided
blocks, mashing out, both keyboard layouts and touch taps, solo and online.
`npm run test:match` checks the KO, the respawn in place, spawn safety, the kill feed, the crown, streaks and the
scores, solo and online.
