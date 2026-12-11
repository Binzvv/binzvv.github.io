// MP4 rendering pipeline — server half.
// The browser renders every frame deterministically and streams each one here
// as a lossless PNG (exact canvas pixels, ~100x smaller than raw RGBA). FFmpeg encodes them to H.264 / yuv420p / +faststart.
// No screen recording, no WebM, no re-wrapping.

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

function resolveFfmpeg() {
  const candidates = [];
  if (process.env.FFMPEG_PATH) candidates.push(process.env.FFMPEG_PATH);
  try {
    const p = require('ffmpeg-static');
    if (p) candidates.push(p);
  } catch { /* optional */ }
  candidates.push('ffmpeg');
  for (const bin of candidates) {
    try {
      const r = spawnSync(bin, ['-hide_banner', '-encoders'], { encoding: 'utf8' });
      if (r.status === 0 && /libx264/.test(r.stdout)) {
        const v = spawnSync(bin, ['-version'], { encoding: 'utf8' });
        return { bin, version: (v.stdout || '').split('\n')[0] };
      }
    } catch { /* try next */ }
  }
  return null;
}

const FFMPEG = resolveFfmpeg();
const OUT_DIR = process.env.TM_EXPORT_DIR || path.join(os.tmpdir(), 'blanko-type-machine-exports');
fs.mkdirSync(OUT_DIR, { recursive: true });

const jobs = new Map();
const cancelled = new Set(); // ids of cancelled jobs, so late uploads are acknowledged quietly

function json(res, code, body) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let s = '';
    req.setEncoding('utf8');
    req.on('data', (c) => (s += c));
    req.on('end', () => {
      try { resolve(s ? JSON.parse(s) : {}); } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

function safeName(name) {
  const base = String(name || 'blanko-type-machine')
    .replace(/\.mp4$/i, '')
    .replace(/[^a-zA-Z0-9._ -]+/g, '-')
    .trim()
    .slice(0, 120);
  return (base || 'blanko-type-machine') + '.mp4';
}

function startJob({ width, height, fps, filename, frames }) {
  width = Math.round(width); height = Math.round(height); fps = Math.round(fps);
  const ok = [[1080, 1920], [1920, 1080]].some(([w, h]) => w === width && h === height);
  if (!ok) throw new Error('Unsupported size ' + width + 'x' + height);
  if (fps !== 30 && fps !== 60) throw new Error('Unsupported fps ' + fps);

  const id = crypto.randomBytes(8).toString('hex');
  const outPath = path.join(OUT_DIR, id + '.mp4');
  const level = fps === 60 ? '4.2' : '4.0';
  const args = [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png',
    '-i', 'pipe:0',
    '-an',
    '-vf', `scale=${width}:${height}:out_color_matrix=bt709:out_range=tv,format=yuv420p`,
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '14', '-tune', 'animation',
    '-profile:v', 'high', '-level:v', level,
    '-pix_fmt', 'yuv420p',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv',
    '-r', String(fps), '-g', String(fps * 2),
    '-movflags', '+faststart',
    '-metadata', 'title=' + safeName(filename).replace(/\.mp4$/, ''),
    outPath,
  ];
  const proc = spawn(FFMPEG.bin, args, { stdio: ['pipe', 'ignore', 'pipe'] });
  const job = {
    id, outPath, filename: safeName(filename), width, height, fps,
    expected: frames || 0, received: 0, touched: Date.now(), proc, stderr: '', done: false, code: null,
  };
  proc.stderr.on('data', (d) => { job.stderr += d.toString(); });
  proc.stdin.on('error', () => { /* surfaced via exit code */ });
  job.exited = new Promise((resolve) => proc.on('close', (code) => { job.done = true; job.code = code; resolve(code); }));
  jobs.set(id, job);
  return job;
}

function cleanup(job, wasCancelled) {
  if (wasCancelled) { cancelled.add(job.id); if (cancelled.size > 200) cancelled.clear(); }
  try { job.proc.kill('SIGKILL'); } catch {}
  fs.rm(job.outPath, { force: true }, () => {});
  jobs.delete(job.id);
}

// Pipe an incoming request body (one or more PNG frames) into ffmpeg stdin,
// respecting back-pressure so memory stays flat even for 60 fps exports.
function pipeFrames(req, job) {
  job.touched = Date.now();
  const count = Number(req.headers['x-frame-count']) || 0;
  return new Promise((resolve, reject) => {
    req.on('data', (chunk) => {
      if (!job.proc.stdin.write(chunk)) {
        req.pause();
        job.proc.stdin.once('drain', () => req.resume());
      }
    });
    req.on('end', () => {
      job.received += count;
      resolve();
    });
    req.on('error', reject);
  });
}

// Kill encoders whose browser went away mid-export (tab closed, reload…).
setInterval(() => {
  const now = Date.now();
  for (const job of jobs.values()) if (!job.done && now - job.touched > 120000) cleanup(job, true);
}, 30000).unref();

export function exportMiddleware() {
  return async function (req, res, next) {
    const url = new URL(req.url, 'http://local');
    if (!url.pathname.startsWith('/api/')) return next && next();
    try {
      if (url.pathname === '/api/health') {
        return json(res, 200, { ok: !!FFMPEG, ffmpeg: FFMPEG ? FFMPEG.version : null, encoder: 'libx264' });
      }
      if (!FFMPEG) return json(res, 500, { error: 'FFmpeg with libx264 not found. Run `npm install` or install FFmpeg (brew install ffmpeg).' });

      if (url.pathname === '/api/export/start' && req.method === 'POST') {
        const body = await readJson(req);
        const job = startJob(body);
        return json(res, 200, { id: job.id });
      }
      const m = url.pathname.match(/^\/api\/export\/([a-f0-9]+)\/(frames|finish|file|cancel)$/);
      if (!m) return json(res, 404, { error: 'Not found' });
      const job = jobs.get(m[1]);
      if (!job && cancelled.has(m[1])) { req.resume(); return json(res, 200, { cancelled: true }); }
      if (!job) return json(res, 404, { error: 'Unknown export job' });
      const action = m[2];

      if (action === 'frames' && req.method === 'POST') {
        if (job.done) return json(res, 500, { error: 'Encoder stopped: ' + job.stderr.slice(-500) });
        await pipeFrames(req, job);
        return json(res, 200, { received: job.received });
      }
      if (action === 'finish' && req.method === 'POST') {
        job.proc.stdin.end();
        const code = await job.exited;
        if (code !== 0) {
          const err = job.stderr.slice(-800);
          cleanup(job);
          return json(res, 500, { error: 'FFmpeg failed (' + code + '): ' + err });
        }
        const size = fs.statSync(job.outPath).size;
        return json(res, 200, { frames: job.received, size, url: `/api/export/${job.id}/file` });
      }
      if (action === 'file' && req.method === 'GET') {
        if (!job.done || job.code !== 0) return json(res, 409, { error: 'Not ready' });
        const stat = fs.statSync(job.outPath);
        res.statusCode = 200;
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Content-Length', stat.size);
        res.setHeader('Content-Disposition', `attachment; filename="${job.filename}"`);
        const s = fs.createReadStream(job.outPath);
        s.pipe(res);
        // keep the file around briefly so a retry can re-download, then purge
        s.on('close', () => setTimeout(() => cleanup(job), 10 * 60 * 1000));
        return;
      }
      if (action === 'cancel') {
        cleanup(job, true);
        return json(res, 200, { cancelled: true });
      }
      return json(res, 405, { error: 'Method not allowed' });
    } catch (e) {
      return json(res, 500, { error: String(e && e.message || e) });
    }
  };
}

export const ffmpegInfo = FFMPEG;
