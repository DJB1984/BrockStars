// Brings sounds into the game from downloaded packs: copies the files src/sound.js plays (CUES) into src/sounds/
// as they are (.ogg), and makes a .wav of each for browsers that can't play Ogg (older iPhones): mono, with the
// silent end cut off. Adding a sound: name its file in CUES, run this on the pack's folder, commit src/sounds/.
//   PLAYWRIGHT_MODULE=<playwright's index.mjs> node tools/import-sounds.mjs FOLDER [FOLDER...]
// (Playwright's Chromium does the decoding.)
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOUND_FILES as ALL } from '../src/sound.js';

const OUT = fileURLToPath(new URL('../src/sounds/', import.meta.url));
const SOUND_FILES = ALL.filter((name) => !existsSync(join(OUT, `${name}.mp3`)));   // those are cut-sounds.mjs's
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const found = new Map(process.argv.slice(2).flatMap((dir) => readdirSync(dir, { recursive: true })
  .filter((f) => f.endsWith('.ogg')).map((f) => [f.split(/[\\/]/).pop().slice(0, -4), join(dir, f)])));

mkdirSync(OUT, { recursive: true });
for (const f of readdirSync(OUT)) if (/\.(ogg|wav)$/.test(f) && !SOUND_FILES.includes(f.slice(0, -4))) rmSync(join(OUT, f));
for (const [name, path] of found) if (SOUND_FILES.includes(name)) copyFileSync(path, join(OUT, `${name}.ogg`));
const missing = SOUND_FILES.filter((name) => !existsSync(join(OUT, `${name}.ogg`)));
if (missing.length) throw new Error(`Not in these folders or src/sounds: ${missing.join(', ')}`);

const browser = await chromium.launch(), page = await browser.newPage();
for (const name of SOUND_FILES) {
  const wav = await page.evaluate(async (ogg) => {
    const ctx = new OfflineAudioContext(1, 1, 44100);
    const a = await ctx.decodeAudioData(Uint8Array.from(atob(ogg), (c) => c.charCodeAt(0)).buffer);
    const channels = Array.from({ length: a.numberOfChannels }, (_, i) => a.getChannelData(i));
    const mono = channels[0].map((_, i) => channels.reduce((sum, c) => sum + c[i], 0) / channels.length);
    let end = mono.length;
    while (end > 1 && Math.abs(mono[end - 1]) < 0.004) end--;
    const v = new DataView(new ArrayBuffer(44 + end * 2));
    const text = (at, s) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
    text(0, 'RIFF'); v.setUint32(4, 36 + end * 2, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true);
    v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 44100, true); v.setUint32(28, 88200, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, end * 2, true);
    for (let i = 0; i < end; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, mono[i])) * 32767, true);
    let s = '';
    for (const b of new Uint8Array(v.buffer)) s += String.fromCharCode(b);
    return btoa(s);
  }, readFileSync(join(OUT, `${name}.ogg`)).toString('base64'));
  writeFileSync(join(OUT, `${name}.wav`), Buffer.from(wav, 'base64'));
}
await browser.close();
console.log(`${SOUND_FILES.length} sounds in src/sounds`);
