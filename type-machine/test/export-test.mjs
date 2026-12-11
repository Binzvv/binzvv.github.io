// End-to-end MP4 export test.
// Requires: the dev server running (`npm run dev`), Playwright with Chromium,
// and ffprobe/ffmpeg (ffmpeg-static is used if present).
//
//   npm run dev            # in one terminal
//   npm test               # in another
//
// For both formats × both frame rates it exports a real MP4 through the app's
// own pipeline, then verifies codec / profile / pixel format / size / fps /
// frame count / fast-start, and compares decoded frames against the engine's
// render of the same frame (PSNR).

import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch {
  try { ({ chromium } = require(require.resolve('playwright', { paths: [process.env.NODE_PATH || '', '/usr/lib/node_modules', '/usr/local/lib/node_modules'] }))); } catch {
    console.error('Playwright not found. Install it with: npm i -D playwright && npx playwright install chromium');
    process.exit(1);
  }
}

const URL = process.env.TM_URL || 'http://localhost:5173/';
const OUT = process.env.TM_TEST_OUT || path.join(os.tmpdir(), 'tm-export-test');
fs.mkdirSync(OUT, { recursive: true });

let FFMPEG = 'ffmpeg';
try { FFMPEG = require('ffmpeg-static') || 'ffmpeg'; } catch {}
const FFPROBE = 'ffprobe';

function probe(file) {
  const j = JSON.parse(execFileSync(FFPROBE, ['-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', file]).toString());
  return { s: j.streams.find((x) => x.codec_type === 'video'), f: j.format };
}

// moov atom before mdat => fast start
function isFastStart(file) {
  const buf = fs.readFileSync(file);
  let off = 0; const order = [];
  while (off + 8 <= buf.length) {
    let size = buf.readUInt32BE(off);
    const type = buf.toString('latin1', off + 4, off + 8);
    if (size === 1) size = Number(buf.readBigUInt64BE(off + 8));
    order.push(type);
    if (size < 8) break;
    off += size;
  }
  return order.indexOf('moov') !== -1 && order.indexOf('moov') < order.indexOf('mdat');
}

function decodeFrame(file, n, w, h) {
  return execFileSync(FFMPEG, [
    '-v', 'error', '-i', file,
    '-vf', `select=eq(n\\,${n}),scale=in_color_matrix=bt709:in_range=tv:out_range=pc,format=rgb24`,
    '-frames:v', '1', '-f', 'rawvideo', 'pipe:1',
  ], { maxBuffer: w * h * 3 + 1024 });
}

function psnr(rgba, rgb) {
  let se = 0; const n = rgb.length / 3;
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    for (let k = 0; k < 3; k++) { const d = rgba[j + k] - rgb[i * 3 + k]; se += d * d; }
  }
  const mse = se / (n * 3);
  return mse === 0 ? 99 : 10 * Math.log10((255 * 255) / mse);
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
page.on('pageerror', (e) => console.error('PAGE ERROR', e.message));
await page.goto(URL);
await page.waitForFunction(() => window.__TM && window.__TM.engine);
await page.evaluate(() => { window.__TM.clock.playing = false; });

const results = [];
let failed = false;
for (const formatId of ['mobile', 'desktop']) {
  for (const fps of [30, 60]) {
    const t0 = Date.now();
    const res = await page.evaluate(async ({ formatId, fps }) => {
      const { project, exportMP4, Engine } = window.__TM;
      const dur = new Engine(project, formatId).duration;
      const r = await exportMP4({ project, formatId, fps, duration: dur, filename: `test-${formatId}-${fps}`, download: false });
      return { ...r, duration: dur };
    }, { formatId, fps });
    const file = path.join(OUT, `test-${formatId}-${fps}.mp4`);
    const resp = await page.request.get(new globalThis.URL(res.url, URL).toString());
    fs.writeFileSync(file, await resp.body());
    const { s, f } = probe(file);
    const [W, H] = formatId === 'mobile' ? [1080, 1920] : [1920, 1080];
    const expectFrames = Math.round(res.duration * fps);

    // compare a spread of frames against the engine's own render
    const picks = [0, 0.13, 0.31, 0.5, 0.62, 0.77, 0.93].map((x) => Math.min(expectFrames - 1, Math.round(x * expectFrames)));
    const scores = [];
    for (const n of picks) {
      const b64 = await page.evaluate(({ formatId, n, fps }) => {
        const { project, Engine } = window.__TM;
        const e = new Engine(project, formatId);
        const c = document.createElement('canvas'); c.width = e.format.width; c.height = e.format.height;
        const ctx = c.getContext('2d', { alpha: false, willReadFrequently: true });
        e.renderAt(ctx, n / fps);
        const d = ctx.getImageData(0, 0, c.width, c.height).data;
        let s = ''; for (let i = 0; i < d.length; i += 0x8000) s += String.fromCharCode.apply(null, d.subarray(i, i + 0x8000));
        return btoa(s);
      }, { formatId, n, fps });
      const ref = Buffer.from(b64, 'base64');
      const dec = decodeFrame(file, n, W, H);
      scores.push(psnr(ref, dec));
    }

    const checks = {
      codec: s.codec_name === 'h264',
      profile: /High/.test(s.profile),
      pix_fmt: s.pix_fmt === 'yuv420p',
      size: s.width === W && s.height === H,
      fps: s.r_frame_rate === `${fps}/1`,
      frames: Number(s.nb_read_frames) === expectFrames,
      faststart: isFastStart(file),
      bt709: s.color_space === 'bt709' || s.color_primaries === 'bt709',
      match: Math.min(...scores) > 30,
    };
    const ok = Object.values(checks).every(Boolean);
    if (!ok) failed = true;
    results.push({
      file, ok, secs: ((Date.now() - t0) / 1000).toFixed(1),
      detail: `${s.codec_name} ${s.profile} ${s.pix_fmt} ${s.width}x${s.height} ${s.r_frame_rate} frames=${s.nb_read_frames}/${expectFrames} ${(Number(f.size) / 1048576).toFixed(2)}MB dur=${Number(f.duration).toFixed(3)}s`,
      psnr: scores.map((x) => x.toFixed(1)).join(' '),
      checks,
    });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${formatId} ${fps}fps  ${results.at(-1).detail}  PSNR[${results.at(-1).psnr}]  (${results.at(-1).secs}s)`);
    if (!ok) console.log('   ', checks);
  }
}
await browser.close();
console.log(failed ? '\nEXPORT TEST FAILED' : `\nALL EXPORTS PASSED — files in ${OUT}`);
process.exit(failed ? 1 : 0);
