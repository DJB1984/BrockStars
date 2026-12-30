// Cuts the sounds in src/sounds/*.mp3 out of longer recordings: each one a few hundred ms of a CC0 file (public
// domain, no credit needed), mixed to mono, faded at both ends, brought to the same peak. Where they came from:
//   opengameart.org/content/  swishes-sound-pack (artisticdude), male-gruntyelling-sounds (HaelDB),
//     40-cc0-water-splash-slime-sfx, 25-cc0-bang-firework-sfx, 80-cc0-creature-sfx, 100-cc0-sfx-2 (rubberduck)
//   freesound.org/s/          418988 can_b (Robotter112), 368711 gulp_a (Mikes-MultiMedia), 538422 whistle_a
//     (Rosa-Orenes256), 139972 crowd_a (jessepash), 333405 crowd_c (jayfrosting), 843333 roar_a (SPAudiobooks),
//     punch_<id>: 560324-560328 (JakeEaton), 118513 (thefsoundman), 517744 (danlucaz),
//     399183 (janbezouska)
//   PLAYWRIGHT_MODULE=<playwright's index.mjs> LAMEJS_MODULE=<@breezystack/lamejs> node tools/cut-sounds.mjs FOLDER
// FOLDER holds the unpacked downloads. (Playwright's Chromium decodes them, lamejs makes the .mp3.)
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// name: [file, from s, to s, fade out s, loop s, drive]. Drive saturates it: more body behind the same peak.
const CUTS = {
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((n) => [`swish_${n}`, [`swish-${n}.wav`, 0, 0.2, 0.02]])),
  punch_1: ['punch_560324.mp3', 0.37, 0.62, 0.12, 0, 2.5], punch_2: ['punch_560325.mp3', 0.34, 0.6, 0.12, 0, 2.5],
  punch_3: ['punch_560326.mp3', 0.31, 0.56, 0.12, 0, 2.5], punch_4: ['punch_560327.mp3', 0.37, 0.62, 0.12, 0, 2.5],
  punch_5: ['punch_560328.mp3', 0.32, 0.57, 0.12, 0, 2.5],
  body: ['punch_118513.mp3', 0.045, 0.26, 0.12],
  crack_1: ['punch_517744.mp3', 0.462, 0.72, 0.14, 0, 2.5], crack_2: ['punch_399183.mp3', 0.1, 0.36, 0.14, 0, 2.5],
  hurt_1: ['1yell1.wav', 0.31, 0.62, 0.08], hurt_2: ['1yell9.wav', 0.25, 0.48, 0.08], hurt_3: ['1yell15.wav', 0.28, 0.48, 0.05],
  hurt_4: ['3yell3.wav', 0.25, 0.55, 0.1], hurt_5: ['3yell4.wav', 0.24, 0.6, 0.12], hurt_6: ['3grunt4.wav', 0.26, 0.48, 0.05],
  ko_1: ['yell7.wav', 0.18, 0.78, 0.12], ko_2: ['3yell8.wav', 0.17, 0.8, 0.2], ko_3: ['1yell4.wav', 0.1, 0.7, 0.1],
  cough_1: ['cough_01.ogg', 0.02, 0.4, 0.08], cough_2: ['cough_02.ogg', 0, 0.33, 0.08],
  roar: ['roar_a.mp3', 0.86, 2.1, 0.15], rage: ['yell4.wav', 0.47, 1.4, 0.3],
  can: ['can_b.mp3', 0.1, 0.45, 0.1], gulp: ['gulp_a.mp3', 0.29, 0.62, 0.12], whistle: ['whistle_a.mp3', 0, 0.4, 0.08],
  splash_1: ['splash_04.ogg', 0.18, 0.55, 0.12], splash_2: ['splash_08.ogg', 0, 0.6, 0.2],
  boom: ['cannon_02.ogg', 0, 1.1, 0.4], sizzle: ['sfx100v2_air_03.ogg', 0, 0.27, 0.05],
  crowd_1: ['crowd_a.mp3', 0.05, 4.5, 2], crowd_2: ['crowd_c.mp3', 0, 4.6, 1.5],
  shower: ['loop_water_02.ogg', 0.5, 5, 0, 4],   // loops every 4 s: the half second after that is a copy of its start
};
const RATE = 44100;
const [, , folder] = process.argv, OUT = fileURLToPath(new URL('../src/sounds/', import.meta.url));
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const { Mp3Encoder } = await import(process.env.LAMEJS_MODULE ?? '@breezystack/lamejs');
const found = new Map(readdirSync(folder, { recursive: true }).map((f) => [f.split(/[\\/]/).pop(), join(folder, f)]));
const browser = await chromium.launch(), page = await browser.newPage();
for (const [name, [file, from, to, fade, loop = 0, drive = 0]] of Object.entries(CUTS)) {
  if (!found.has(file)) throw new Error(`${file} isn't in ${folder}`);
  const pcm = await page.evaluate(async ([data, from, to, fade, loop, drive, rate]) => {
    const a = await new OfflineAudioContext(1, 1, rate).decodeAudioData(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer);
    const start = Math.round(from * rate), n = Math.min(a.length, Math.round(to * rate)) - start, out = new Float32Array(n);
    for (let c = 0; c < a.numberOfChannels; c++) a.getChannelData(c).subarray(start, start + n).forEach((v, i) => { out[i] += v / a.numberOfChannels; });
    if (loop) {
      const L = loop * rate, X = 0.1 * rate;
      for (let i = L; i < n; i++) { const t = Math.min(1, (i - L) / X); out[i] = out[i] * Math.cos(t * Math.PI / 2) + out[i - L] * Math.sin(t * Math.PI / 2); }
    }
    let peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    if (drive) { out.forEach((v, i) => { out[i] = Math.tanh(v / peak * drive); }); peak = Math.tanh(drive); }
    const tail = fade * rate, head = loop ? 0 : 0.003 * rate;
    const pcm = Array.from(out, (v, i) => Math.round(v / peak * 0.89 * 32767 * Math.min(1, head ? i / head : 1, tail ? (n - i) / tail : 1)));
    return pcm;
  }, [readFileSync(found.get(file)).toString('base64'), from, to, fade, loop, drive, RATE]);
  const encoder = new Mp3Encoder(1, RATE, 96), samples = Int16Array.from(pcm), parts = [];
  for (let i = 0; i < samples.length; i += 1152) parts.push(Buffer.from(encoder.encodeBuffer(samples.subarray(i, i + 1152))));
  parts.push(Buffer.from(encoder.flush()));
  writeFileSync(join(OUT, `${name}.mp3`), Buffer.concat(parts));
}
await browser.close();
console.log(`${Object.keys(CUTS).length} sounds cut into src/sounds`);
