// MP4 rendering pipeline — browser half.
// Deterministic: every frame is produced by seeking the shared timeline to
// i / fps and drawing it at full resolution into an offscreen canvas (no UI).
// Each frame is snapshotted as a lossless PNG (exact canvas pixels) and
// streamed in ordered batches to the local FFmpeg service, which encodes
// H.264 High / yuv420p / BT.709 / +faststart.

import { Engine } from './engine.js';
import { FORMATS } from './project.js';
import { ensureProjectFonts } from './typography.js';

export async function checkEncoder() {
  try {
    const r = await fetch('/api/health');
    const j = await r.json();
    return j.ok ? { ok: true, version: j.ffmpeg } : { ok: false, error: 'FFmpeg not found' };
  } catch {
    return { ok: false, error: 'Export service offline — run the app with `npm run dev` or `npm start`' };
  }
}

async function post(url, body, headers) {
  const json = !(body instanceof Blob);
  const r = await fetch(url, {
    method: 'POST',
    headers: json ? { 'Content-Type': 'application/json' } : { 'Content-Type': 'application/octet-stream', ...headers },
    body: json ? JSON.stringify(body) : body,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status);
  return j;
}

// toBlob copies the bitmap synchronously, so one canvas can be re-rendered
// immediately while previous frames are still being PNG-encoded.
const toPNG = (canvas) => new Promise((resolve, reject) =>
  canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Frame encode failed'))), 'image/png'));

export function makeFrameCanvas(formatId) {
  const F = FORMATS[formatId];
  const canvas = document.createElement('canvas');
  canvas.width = F.width;
  canvas.height = F.height;
  const ctx = canvas.getContext('2d', { alpha: false });
  return { canvas, ctx, F };
}

/**
 * @param {object} o
 * @param {object} o.project
 * @param {'mobile'|'desktop'} o.formatId
 * @param {30|60} o.fps
 * @param {number} o.duration seconds (timeline loops to fill if longer)
 * @param {string} o.filename
 * @param {(p:{frame:number,total:number,phase:string})=>void} o.onProgress
 * @param {AbortSignal} o.signal
 */
export async function exportMP4({ project, formatId, fps, duration, filename, onProgress, signal, download = true }) {
  await ensureProjectFonts(project);
  const engine = new Engine(project, formatId);
  const { canvas, ctx, F } = makeFrameCanvas(formatId);
  const total = Math.max(1, Math.round(duration * fps));
  const { id } = await post('/api/export/start', { width: F.width, height: F.height, fps, filename, frames: total });
  const BATCH = 8;
  let encoding = [];
  let pending = null;

  const flush = async (upTo) => {
    const blobs = await Promise.all(encoding);
    encoding = [];
    if (pending) await pending; // keep one upload in flight while rendering continues
    pending = post(`/api/export/${id}/frames`, new Blob(blobs, { type: 'application/octet-stream' }), { 'X-Frame-Count': String(blobs.length) });
    onProgress && onProgress({ frame: upTo, total, phase: 'render' });
  };

  const cancel = async () => { try { await fetch(`/api/export/${id}/cancel`, { method: 'POST' }); } catch {} };
  try {
    for (let i = 0; i < total; i++) {
      if (signal && signal.aborted) throw new DOMException('Export cancelled', 'AbortError');
      engine.renderAt(ctx, i / fps);
      encoding.push(toPNG(canvas));
      if (encoding.length === BATCH || i === total - 1) await flush(i + 1);
    }
    if (pending) await pending;
    if (signal && signal.aborted) throw new DOMException('Export cancelled', 'AbortError');
    onProgress && onProgress({ frame: total, total, phase: 'encode' });
    const res = await post(`/api/export/${id}/finish`, {});
    if (download) {
      const a = document.createElement('a');
      a.href = res.url;
      a.download = filename.endsWith('.mp4') ? filename : filename + '.mp4';
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
    onProgress && onProgress({ frame: total, total, phase: 'done' });
    return { ...res, id };
  } catch (e) {
    if (pending) pending.catch(() => {}); // in-flight upload will fail once the job is cancelled
    await cancel();
    throw e;
  } finally {
    engine.dispose();
  }
}
