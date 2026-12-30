import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const localPhp = fileURLToPath(new URL('./node_modules/php-runtime/php.exe', import.meta.url));
const phpCommand = process.env.PHP_BIN || (existsSync(localPhp) ? localPhp : 'php');

// Multiplayer matchmaking is server/net.php. The dev servers run it with PHP's built-in server and proxy
// /net.php to it; the build copies it into dist/, next to the game, for the web host.
function matchmaking(phpPort, devBuild) {
  return {
    name: 'brockstars-matchmaking',
    configureServer(server) {
      const env = devBuild ? { ...process.env, BROCKSTARS_DEV_BUILD: '1' } : process.env;
      const php = spawn(phpCommand, ['-S', `127.0.0.1:${phpPort}`, '-t', 'server'], { stdio: 'ignore', windowsHide: true, env });
      php.on('error', (error) => server.config.logger.warn(`  Matchmaking could not start: ${error.message}. Install PHP or set PHP_BIN to its executable path.`));
      const stop = () => php.kill();
      server.httpServer?.once('close', stop);
      process.once('exit', stop);
      process.once('SIGHUP', () => { stop(); process.exit(); });   // the terminal window was closed
    },
    writeBundle(options) { copyFileSync('server/net.php', `${options.dir}/net.php`); },
  };
}

// So that every player runs the same thing after a deploy, whatever their browser saved from before:
// - export/ goes into dist/art-<hash of its contents>/. New art has a new address, like Vite's own assets/.
// - index.html, which names all of those, gets a build id that changes whenever any of them does. net.php turns
//   away pages with another id, and they reload (src/net/version.js).
// - .htaccess files tell browsers to ask about index.html every time and to keep the hashed files.
const shortHash = (...parts) => parts.reduce((h, p) => h.update(p), createHash('sha256')).digest('hex').slice(0, 12);
const NOT_ART = ['gallery.html', 'pixelforge.js'];   // for people, and bundled into the game

function artFolder() {
  const files = readdirSync('export', { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && !NOT_ART.includes(f.name)).map((f) => join(f.parentPath, f.name)).sort();
  return `art-${shortHash(...files.flatMap((f) => [f, readFileSync(f)]))}`;
}

const cacheRule = (value) => `<IfModule mod_headers.c>\nHeader set Cache-Control "${value}"\n</IfModule>\n`;
const KEEP = cacheRule('public, max-age=31536000, immutable');

function versionedBuild(art) {
  return {
    name: 'brockstars-versioned-build',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (html) => [{ tag: 'meta', attrs: { name: 'brockstars-build', content: shortHash(html) }, injectTo: 'head-prepend' }],
    },
    writeBundle({ dir }) {
      cpSync('export', join(dir, art), { recursive: true, filter: (from) => !NOT_ART.some((n) => from.endsWith(n)) });
      writeFileSync(join(dir, art, '.htaccess'), KEEP);
      writeFileSync(join(dir, 'assets', '.htaccess'), KEEP);
      writeFileSync(join(dir, '.htaccess'), `<Files "index.html">\n${cacheRule('no-cache')}</Files>\n`);
    },
  };
}

// The dev servers serve export/ (what `pixelforge export` writes) as the site root: export/knight.png is
// /knight.png. src/art.js tells the game which of the two it is.
// `npm run local` (mode "quick") is the test server: port 8001, open to the LAN, straight into the level.
export default defineConfig(({ mode, command }) => {
  const art = command === 'build' ? artFolder() : '';
  const devBuild = mode === 'dev-build';
  const port = devBuild ? 5174 : mode === 'quick' ? 8001 : 5173;
  return {
    base: './',
    publicDir: 'export',
    define: { __ART__: JSON.stringify(art && `${art}/`) },
    server: { port, strictPort: devBuild, host: mode === 'quick' ? true : undefined, proxy: { '/net.php': `http://127.0.0.1:${port + 1000}` } },
    plugins: [react(), matchmaking(port + 1000, devBuild), versionedBuild(art)],
    build: { outDir: 'dist', copyPublicDir: false, assetsInlineLimit: 0, chunkSizeWarningLimit: 2000 },
  };
});
