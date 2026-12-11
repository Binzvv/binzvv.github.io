// Typography engine — font loading and kerning-aware glyph measurement.
// All typography is drawn glyph-by-glyph on canvas so tracking, scaling and
// per-line distortion are identical in the live preview and the MP4 export.

import { DEFAULT_FONT } from './project.js';

const BASE = (import.meta.env && import.meta.env.BASE_URL) || './';
const loadedCustom = new Map(); // family -> FontFace

let builtinPromise = null;
export function loadBuiltinFonts() {
  if (builtinPromise) return builtinPromise;
  const tight = new FontFace(DEFAULT_FONT, `url(${BASE}fonts/InterTight-Variable.woff2) format("woff2")`, {
    weight: '100 900', style: 'normal',
  });
  const inter = new FontFace('Inter', `url(${BASE}fonts/Inter-Medium.woff2) format("woff2")`, {
    weight: '500', style: 'normal',
  });
  builtinPromise = Promise.all([tight.load(), inter.load()]).then((faces) => {
    faces.forEach((f) => document.fonts.add(f));
  });
  return builtinPromise;
}

export function base64FromBuffer(buf) {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function bufferFromBase64(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out.buffer;
}

// Register a font stored in the project ({family, data: base64}).
export async function registerFont(font) {
  if (loadedCustom.has(font.family)) return loadedCustom.get(font.family);
  const face = new FontFace(font.family, bufferFromBase64(font.data), { weight: '100 900', style: 'normal' });
  await face.load();
  document.fonts.add(face);
  loadedCustom.set(font.family, face);
  clearMeasureCache();
  return face;
}

export async function ensureProjectFonts(project) {
  await loadBuiltinFonts();
  for (const f of project.fonts || []) {
    try { await registerFont(f); } catch (e) { console.warn('Font failed', f.family, e); }
  }
  const wanted = new Set();
  for (const s of project.sequences) wanted.add(`${s.typo.weight} 100px "${s.typo.font}"`);
  await Promise.all([...wanted].map((w) => document.fonts.load(w).catch(() => null)));
}

// Read an uploaded TTF / OTF / WOFF2 file into a project font entry.
export async function fontFromFile(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (!['ttf', 'otf', 'woff2', 'woff'].includes(ext)) throw new Error('Use a TTF, OTF or WOFF2 file');
  const buf = await file.arrayBuffer();
  const family = file.name.replace(/\.[^.]+$/, '').replace(/[^\w -]+/g, ' ').trim() || 'Custom';
  return { family, data: base64FromBuffer(buf), format: ext };
}

// ---------------------------------------------------------------- measuring

let mctx = null;
function ctx() {
  if (!mctx) mctx = document.createElement('canvas').getContext('2d');
  return mctx;
}
const cache = new Map();
export function clearMeasureCache() { cache.clear(); }

export function fontString(typo, size) {
  return `${typo.weight} ${size}px "${typo.font}", "${DEFAULT_FONT}", sans-serif`;
}

export function glyphs(text) { return Array.from(text); }

// Width + per-glyph x positions (kerning preserved, tracking added).
export function measureLine(text, typo, size) {
  const key = typo.font + '|' + typo.weight + '|' + typo.tracking + '|' + size + '|' + text;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = ctx();
  c.font = fontString(typo, size);
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  const g = glyphs(text);
  const track = (typo.tracking / 100) * size;
  const xs = [];
  let prefix = '';
  for (let i = 0; i < g.length; i++) {
    const withG = c.measureText(prefix + g[i]).width;
    const only = c.measureText(g[i]).width;
    xs.push(withG - only + i * track);
    prefix += g[i];
  }
  const raw = g.length ? c.measureText(text).width : 0;
  const width = g.length ? raw + (g.length - 1) * track : 0;
  const res = { text, glyphs: g, xs, width };
  if (cache.size > 4000) cache.clear();
  cache.set(key, res);
  return res;
}

// Cap height ratio of a font/weight (used for optical vertical centring).
export function capRatio(typo) {
  const key = 'cap|' + typo.font + '|' + typo.weight;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = ctx();
  c.font = fontString(typo, 1000);
  const m = c.measureText('H');
  const r = (m.actualBoundingBoxAscent || 720) / 1000;
  cache.set(key, r);
  return r;
}
