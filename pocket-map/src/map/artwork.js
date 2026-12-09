/**
 * Prints both faces of the pocket map onto canvases.
 *
 * Design units: the sheet is 3000 × 2000 "du" (1000 per panel), y down.
 * The front carries the map; the reverse is composed as seen from behind
 * (mirrored left↔right relative to the front), holding the key, notes and
 * cover. The cover is printed upside-down because the last fold turns it
 * over a horizontal crease.
 */
import {
  COAST, LAKES, PARKS, HILLS, STREET_GRIDS, BRIDGES, LANDMARKS, ROUTE, SUN, byId,
} from './data.js';
import { toSheet, KM_PER_UNIT, SCALE_DENOM, lineLengthKm } from './projection.js';

const DW = 3000, DH = 2000;
const GX = 1200, GY = 800; // analysis field over the sheet
const KM_PER_CELL = (3 / GX) * KM_PER_UNIT;
const FONT = 'Inter, "Helvetica Neue", Helvetica, Arial, sans-serif';

const INK = '242,242,238';
const PAPER = [40, 40, 42];
const WATER = [27, 27, 29];

/* ------------------------------------------------------------------ */
/* Geometry helpers                                                    */
/* ------------------------------------------------------------------ */

const du = (lon, lat) => {
  const [x, y] = toSheet(lon, lat);
  return [(x + 1.5) * 1000, (1 - y) * 1000];
};

function pathOf(ctx, ring, close = true) {
  ring.forEach(([lon, lat], i) => {
    const [X, Y] = du(lon, lat);
    if (i === 0) ctx.moveTo(X, Y);
    else ctx.lineTo(X, Y);
  });
  if (close) ctx.closePath();
}

/** Smooth a polyline (Chaikin) for drawing — keeps hand-made shapes soft. */
function chaikin(pts, iters = 2, closed = true) {
  let p = pts;
  for (let k = 0; k < iters; k++) {
    const out = [];
    const n = p.length;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const a = p[i], b = p[(i + 1) % n];
      out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
      out.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    if (!closed) { out.unshift(p[0]); out.push(p[n - 1]); }
    p = out;
  }
  return p;
}

const LAND = COAST.land.map((r) => chaikin(r, 2));
const LAKE_RINGS = LAKES.items.map((r) => chaikin(r, 2));
const PARK_RINGS = PARKS.items.map((r) => chaikin(r, 1));

/* ------------------------------------------------------------------ */
/* Noise                                                               */
/* ------------------------------------------------------------------ */

function hash(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < 4; i++) { s += a * vnoise(x * f, y * f); f *= 2.03; a *= 0.5; }
  return s;
}

/* ------------------------------------------------------------------ */
/* Analysis field: land mask, distances, elevation, hillshade          */
/* ------------------------------------------------------------------ */

function chamfer(src, wantInside) {
  // Distance (in cells) from each cell to the nearest cell where src !== wantInside.
  const INF = 1e9;
  const d = new Float32Array(GX * GY);
  for (let i = 0; i < d.length; i++) d[i] = src[i] === wantInside ? INF : 0;
  const a = 1, b = Math.SQRT2;
  for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) {
    const i = y * GX + x;
    let v = d[i];
    if (v === 0) continue;
    if (x > 0) v = Math.min(v, d[i - 1] + a);
    if (y > 0) {
      v = Math.min(v, d[i - GX] + a);
      if (x > 0) v = Math.min(v, d[i - GX - 1] + b);
      if (x < GX - 1) v = Math.min(v, d[i - GX + 1] + b);
    }
    d[i] = v;
  }
  for (let y = GY - 1; y >= 0; y--) for (let x = GX - 1; x >= 0; x--) {
    const i = y * GX + x;
    let v = d[i];
    if (v === 0) continue;
    if (x < GX - 1) v = Math.min(v, d[i + 1] + a);
    if (y < GY - 1) {
      v = Math.min(v, d[i + GX] + a);
      if (x < GX - 1) v = Math.min(v, d[i + GX + 1] + b);
      if (x > 0) v = Math.min(v, d[i + GX - 1] + b);
    }
    d[i] = v;
  }
  return d;
}

let FIELD = null;
function field() {
  if (FIELD) return FIELD;
  const c = document.createElement('canvas');
  c.width = GX; c.height = GY;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.setTransform(GX / DW, 0, 0, GY / DH, 0, 0);
  g.fillStyle = '#fff';
  for (const r of LAND) { g.beginPath(); pathOf(g, r); g.fill(); }
  g.fillStyle = '#000';
  for (const r of LAKE_RINGS) { g.beginPath(); pathOf(g, r); g.fill(); }
  const px = g.getImageData(0, 0, GX, GY).data;
  const land = new Uint8Array(GX * GY);
  for (let i = 0; i < land.length; i++) land[i] = px[i * 4] > 127 ? 1 : 0;

  const toCoast = chamfer(land, 1); // inside land: cells to water
  const toLand = chamfer(land, 0);  // inside water: cells to land

  const hills = HILLS.items.map((h) => {
    const [a, b] = h.line ? [du(...h.line[0]), du(...h.line[1])] : [du(...h.at), du(...h.at)];
    return { ax: a[0], ay: a[1], bx: b[0], by: b[1], h: h.h, s: (h.r * 1000) / KM_PER_UNIT };
  });
  const elev = new Float32Array(GX * GY);
  for (let gy = 0; gy < GY; gy++) for (let gx = 0; gx < GX; gx++) {
    const i = gy * GX + gx;
    if (!land[i]) continue;
    const X0 = ((gx + 0.5) / GX) * DW, Y0 = ((gy + 0.5) / GY) * DH;
    // Domain warp breaks the symmetry of the seed shapes into spurs and valleys.
    const X = X0 + 70 * (fbm(X0 / 260 + 3.1, Y0 / 260) - 0.5) + 22 * (fbm(X0 / 70, Y0 / 70 + 5) - 0.5);
    const Y = Y0 + 70 * (fbm(X0 / 260, Y0 / 260 + 7.7) - 0.5) + 22 * (fbm(X0 / 70 + 2, Y0 / 70) - 0.5);
    let acc = 0;
    for (const h of hills) {
      const vx = h.bx - h.ax, vy = h.by - h.ay;
      const L2 = vx * vx + vy * vy;
      const t = L2 > 0 ? Math.max(0, Math.min(1, ((X - h.ax) * vx + (Y - h.ay) * vy) / L2)) : 0;
      const d2 = (X - h.ax - t * vx) ** 2 + (Y - h.ay - t * vy) ** 2;
      const v = h.h * Math.exp(-d2 / (2 * h.s * h.s));
      acc += v * v * v;
    }
    let e = Math.cbrt(acc);
    const ridged = 1 - Math.abs(2 * fbm(X0 / 120 + 11, Y0 / 120) - 1);
    e *= 0.82 + 0.3 * ridged;
    e += 22 * (fbm(X0 / 180, Y0 / 180) - 0.5) + 7 * (fbm(X0 / 45 + 9, Y0 / 45) - 0.5) + 10;
    const coastKm = toCoast[i] * KM_PER_CELL;
    const fall = Math.min(1, coastKm / 0.45);
    elev[i] = Math.max(0, e * fall * (2 - fall));
  }

  // Hillshade (light from the north-west, 40° up)
  const shade = new Float32Array(GX * GY);
  const cellM = KM_PER_CELL * 1000;
  const az = (315 * Math.PI) / 180, alt = (40 * Math.PI) / 180;
  const lx = Math.cos(alt) * Math.sin(az), ly = Math.cos(alt) * Math.cos(az), lz = Math.sin(alt);
  for (let gy = 1; gy < GY - 1; gy++) for (let gx = 1; gx < GX - 1; gx++) {
    const i = gy * GX + gx;
    if (!land[i]) continue;
    const ex = ((elev[i + 1] - elev[i - 1]) / (2 * cellM)) * 2.6;
    const ey = ((elev[i - GX] - elev[i + GX]) / (2 * cellM)) * 2.6; // north up
    const l = Math.hypot(ex, ey, 1);
    shade[i] = (-ex * lx - ey * ly + lz) / l - lz;
  }
  FIELD = { land, toCoast, toLand, elev, shade };
  return FIELD;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

/* ------------------------------------------------------------------ */
/* Front: the map                                                      */
/* ------------------------------------------------------------------ */

function paperPass(img, w, h, k, isFront) {
  const F = field();
  const d = img.data;
  for (let y = 0; y < h; y++) {
    const gy = Math.min(GY - 1, ((y / h) * GY) | 0);
    for (let x = 0; x < w; x++) {
      const gx = Math.min(GX - 1, ((x / w) * GX) | 0);
      const base = isFront && !F.land[gy * GX + gx] ? WATER : PAPER;
      const n = (hash(x, y) - 0.5) * 7 + (vnoise(x / (60 * k), y / (60 * k)) - 0.5) * 5;
      const i = (y * w + x) * 4;
      d[i] = base[0] + n; d[i + 1] = base[1] + n; d[i + 2] = base[2] + n + 0.6; d[i + 3] = 255;
    }
  }
}

function dot(img, w, h, cx, cy, r, a) {
  const d = img.data;
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(w - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(h - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dd = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
    const cov = Math.max(0, Math.min(1, r - dd + 0.5)) * a;
    if (cov <= 0) continue;
    const i = (y * w + x) * 4;
    d[i] += (242 - d[i]) * cov; d[i + 1] += (242 - d[i + 1]) * cov; d[i + 2] += (238 - d[i + 2]) * cov;
  }
}

/** Ordered-dither stipple for terrain, ripple stipple for water. */
function stipplePass(img, w, h, k) {
  const F = field();
  const cell = 8 * k; // px
  const cols = Math.floor(w / cell), rows = Math.floor(h / cell);
  for (let cj = 0; cj < rows; cj++) {
    for (let ci = 0; ci < cols; ci++) {
      const cx = (ci + 0.5) * cell, cy = (cj + 0.5) * cell;
      const gx = Math.min(GX - 1, ((cx / w) * GX) | 0), gy = Math.min(GY - 1, ((cy / h) * GY) | 0);
      const i = gy * GX + gx;
      const thr = BAYER[(cj & 3) * 4 + (ci & 3)];
      if (F.land[i]) {
        const e = F.elev[i];
        let t = 0.9 * Math.pow(e / 290, 1.1) + 1.5 * F.shade[i];
        t = Math.max(0, Math.min(0.94, t - 0.05));
        if (t > thr) dot(img, w, h, cx, cy, 1.6 * k, 0.66);
      } else {
        const dkm = F.toLand[i] * KM_PER_CELL;
        if (dkm < 0.12 || dkm > 2.4) continue;
        const band = ((dkm - 0.12) % 0.34) / 0.34;
        if (band < 0.2 && (ci + cj) % 2 === 0) dot(img, w, h, cx, cy, 1.25 * k, 0.42 * (1 - dkm / 2.6));
      }
    }
  }
}

function contours(ctx) {
  const F = field();
  const s = 3; // subsample
  const nx = Math.floor(GX / s), ny = Math.floor(GY / s);
  const E = new Float32Array(nx * ny);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    let a = 0;
    for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) a += F.elev[(y * s + dy) * GX + x * s + dx];
    E[y * nx + x] = a / (s * s);
  }
  const sx = DW / nx, sy = DH / ny;
  for (let level = 50; level <= 300; level += 50) {
    ctx.beginPath();
    for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
      const a = E[y * nx + x], b = E[y * nx + x + 1], c = E[(y + 1) * nx + x + 1], d = E[(y + 1) * nx + x];
      const code = (a > level) | ((b > level) << 1) | ((c > level) << 2) | ((d > level) << 3);
      if (code === 0 || code === 15) continue;
      const lerp = (p, q) => (level - p) / (q - p);
      const T = [(x + lerp(a, b)) * sx, y * sy];
      const R = [(x + 1) * sx, (y + lerp(b, c)) * sy];
      const B = [(x + lerp(d, c)) * sx, (y + 1) * sy];
      const L = [x * sx, (y + lerp(a, d)) * sy];
      const seg = (p, q) => { ctx.moveTo(p[0] + sx / 2, p[1] + sy / 2); ctx.lineTo(q[0] + sx / 2, q[1] + sy / 2); };
      switch (code) {
        case 1: case 14: seg(L, T); break;
        case 2: case 13: seg(T, R); break;
        case 3: case 12: seg(L, R); break;
        case 4: case 11: seg(R, B); break;
        case 6: case 9: seg(T, B); break;
        case 7: case 8: seg(L, B); break;
        case 5: seg(L, T); seg(R, B); break;
        case 10: seg(T, R); seg(L, B); break;
      }
    }
    ctx.strokeStyle = `rgba(${INK},${level % 100 === 0 ? 0.26 : 0.16})`;
    ctx.lineWidth = level % 100 === 0 ? 1.9 : 1.4;
    ctx.stroke();
  }
}

function parks(ctx) {
  for (const r of PARK_RINGS) {
    ctx.save();
    ctx.beginPath(); pathOf(ctx, r); ctx.clip();
    const xs = r.map((p) => du(...p)[0]), ys = r.map((p) => du(...p)[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    ctx.fillStyle = 'rgba(16,16,17,0.35)';
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.fillStyle = `rgba(${INK},0.34)`;
    const sp = 6.5;
    for (let y = Math.floor(y0 / sp) * sp; y < y1; y += sp) {
      const off = (Math.round(y / sp) % 2) * sp * 0.5;
      for (let x = Math.floor(x0 / sp) * sp + off; x < x1; x += sp) ctx.fillRect(x - 0.9, y - 0.9, 1.8, 1.8);
    }
    ctx.restore();
    ctx.beginPath(); pathOf(ctx, r);
    ctx.strokeStyle = `rgba(${INK},0.32)`; ctx.lineWidth = 1.4; ctx.stroke();
  }
}

function streets(ctx) {
  const unitPerKm = 1000 / KM_PER_UNIT;
  ctx.save();
  ctx.beginPath();
  for (const r of LAND) pathOf(ctx, r);
  ctx.clip();
  for (const g of STREET_GRIDS.items) {
    ctx.save();
    ctx.beginPath();
    pathOf(ctx, g.clip);
    for (const p of PARK_RINGS) pathOf(ctx, p);
    ctx.clip('evenodd');
    const pts = g.clip.map((p) => du(...p));
    const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    ctx.translate(cx, cy);
    ctx.rotate((-g.angle * Math.PI) / 180);
    const ext = 700, dx = g.dx * unitPerKm, dy = g.dy * unitPerKm;
    ctx.beginPath();
    for (let x = -ext; x <= ext; x += dx) { ctx.moveTo(x, -ext); ctx.lineTo(x, ext); }
    for (let y = -ext; y <= ext; y += dy) { ctx.moveTo(-ext, y); ctx.lineTo(ext, y); }
    ctx.strokeStyle = `rgba(${INK},0.075)`;
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath(); pathOf(ctx, STREET_GRIDS.market, false);
  ctx.strokeStyle = `rgba(${INK},0.28)`; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.restore();
}

function coast(ctx) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const r of LAND) pathOf(ctx, r);
  ctx.strokeStyle = `rgba(${INK},0.86)`;
  ctx.lineWidth = 3;
  ctx.stroke();
  for (const r of LAKE_RINGS) {
    ctx.beginPath(); pathOf(ctx, r);
    ctx.fillStyle = `rgb(${WATER.join(',')})`; ctx.fill();
    ctx.strokeStyle = `rgba(${INK},0.7)`; ctx.lineWidth = 2; ctx.stroke();
  }
}

function bridges(ctx) {
  for (const b of BRIDGES.items) {
    ctx.beginPath(); pathOf(ctx, b.line, false);
    ctx.strokeStyle = `rgba(${WATER.join(',')},1)`; ctx.lineWidth = 9; ctx.stroke();
    ctx.strokeStyle = `rgba(${INK},0.9)`; ctx.lineWidth = 2.6; ctx.stroke();
  }
}

function route(ctx) {
  const pts = chaikin(ROUTE.line, 2, false);
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath(); pathOf(ctx, pts, false);
  ctx.strokeStyle = 'rgba(24,24,26,0.92)'; ctx.lineWidth = 11; ctx.stroke();
  ctx.setLineDash([13, 9]);
  ctx.strokeStyle = `rgba(${INK},0.96)`; ctx.lineWidth = 4.2; ctx.stroke();
  ctx.restore();
}

function label(ctx, text, X, Y, side, size = 31, weight = 500, alpha = 0.95) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  const w = ctx.measureText(text).width;
  let x = X, y = Y;
  const gap = 15;
  if (side === 'r') { x = X + gap; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; }
  if (side === 'l') { x = X - gap; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; }
  if (side === 't') { y = Y - gap - 2; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; }
  if (side === 'b') { y = Y + gap + 2; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; }
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(30,30,32,0.9)';
  ctx.lineWidth = 9;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = `rgba(${INK},${alpha})`;
  ctx.fillText(text, x, y);
  return w;
}

function landmarks(ctx) {
  for (const l of LANDMARKS.items) {
    const [X, Y] = du(...l.at);
    ctx.beginPath();
    if (l.ring) {
      ctx.arc(X, Y, 8, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(24,24,26,1)'; ctx.fill();
      ctx.strokeStyle = `rgba(${INK},0.95)`; ctx.lineWidth = 3; ctx.stroke();
    } else {
      ctx.arc(X, Y, 10, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(24,24,26,1)'; ctx.fill();
      ctx.beginPath(); ctx.arc(X, Y, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${INK},1)`; ctx.fill();
    }
    label(ctx, l.name, X, Y, l.label);
  }
  // Placenames (unmarked areas), set lighter
  const areas = [
    ['Pacific Ocean', -122.548, 37.745, 0.4], ['San Francisco Bay', -122.36, 37.775, 0.4],
    ['Marin Headlands', -122.52, 37.833, 0.42], ['Richmond', -122.478, 37.779, 0.4], ['Sunset', -122.48, 37.749, 0.4],
    ['Mission', -122.415, 37.756, 0.4], ['SoMa', -122.403, 37.778, 0.4], ['Presidio', -122.463, 37.796, 0.4],
    ['Bayview', -122.39, 37.729, 0.4], ['Oakland', -122.312, 37.806, 0.4],
  ];
  for (const [t, lon, lat, a] of areas) {
    const [X, Y] = du(lon, lat);
    ctx.save();
    ctx.font = `400 ${t.includes(' ') && t.length > 12 ? 26 : 24}px ${FONT}`;
    ctx.letterSpacing = '3px';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = `rgba(${INK},${a})`;
    ctx.fillText(t.toUpperCase(), X, Y);
    ctx.restore();
  }
}

function marginalia(ctx) {
  // Graticule ticks on the sheet edge (true geographic positions)
  ctx.save();
  ctx.strokeStyle = `rgba(${INK},0.45)`; ctx.lineWidth = 1.6;
  ctx.fillStyle = `rgba(${INK},0.42)`; ctx.font = `400 17px ${FONT}`;
  for (let m = 33; m >= 18; m -= 3) {
    const lon = -(122 + m / 60);
    const [X] = du(lon, 37.77);
    if (X < 30 || X > DW - 30) continue;
    ctx.beginPath(); ctx.moveTo(X, 0); ctx.lineTo(X, 22); ctx.moveTo(X, DH); ctx.lineTo(X, DH - 22); ctx.stroke();
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(`122°${m}′W`, X + 6, 8);
  }
  for (let m = 43; m <= 50; m += 2) {
    const lat = 37 + m / 60;
    const [, Y] = du(-122.43, lat);
    if (Y < 30 || Y > DH - 30) continue;
    ctx.beginPath(); ctx.moveTo(0, Y); ctx.lineTo(22, Y); ctx.moveTo(DW, Y); ctx.lineTo(DW - 22, Y); ctx.stroke();
    ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
    ctx.fillText(`37°${m}′N`, DW - 8, Y - 5);
  }
  ctx.restore();

  // Title block
  ctx.save();
  ctx.fillStyle = `rgba(${INK},0.97)`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.font = `600 56px ${FONT}`;
  ctx.letterSpacing = '-0.5px';
  ctx.fillText('San Francisco', 70, 1802);
  ctx.letterSpacing = '0px';
  ctx.font = `400 25px ${FONT}`;
  ctx.fillStyle = `rgba(${INK},0.55)`;
  ctx.fillText(`Walking map · 1 : ${SCALE_DENOM.toLocaleString('en-US').replace(/,/g, ' ')}`, 72, 1846);
  // Scale bar
  const kmDu = 1000 / KM_PER_UNIT;
  const x0 = 72, y0 = 1905;
  ctx.strokeStyle = `rgba(${INK},0.7)`; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + 2 * kmDu, y0);
  for (let i = 0; i <= 2; i++) { ctx.moveTo(x0 + i * kmDu, y0 - 8); ctx.lineTo(x0 + i * kmDu, y0 + 2); }
  ctx.stroke();
  ctx.fillStyle = `rgba(${INK},0.75)`;
  ctx.fillRect(x0, y0 - 5, kmDu, 5);
  ctx.font = `400 19px ${FONT}`; ctx.fillStyle = `rgba(${INK},0.5)`;
  ctx.textAlign = 'center';
  ['0', '1', '2 km'].forEach((t, i) => ctx.fillText(t, x0 + i * kmDu + (i === 2 ? 14 : 0), y0 + 30));
  ctx.restore();

  // North arrow
  ctx.save();
  ctx.translate(2905, 95);
  ctx.fillStyle = `rgba(${INK},0.85)`;
  ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(12, 14); ctx.lineTo(0, 6); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = `rgba(${INK},0.85)`; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(-12, 14); ctx.lineTo(0, 6); ctx.closePath(); ctx.stroke();
  ctx.font = `500 19px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('N', 0, 40);
  ctx.restore();

  // Data note
  ctx.save();
  ctx.font = `400 17px ${FONT}`;
  ctx.fillStyle = `rgba(${INK},0.4)`;
  ctx.textAlign = 'right';
  ctx.fillText('Landmark positions: surveyed, WGS 84.', DW - 60, DH - 82);
  ctx.fillText('Coastline, terrain, parks, streets and route line: illustrative. Not for navigation.', DW - 60, DH - 58);
  ctx.restore();
}

function creaseWear(ctx) {
  ctx.save();
  for (const [x0, y0, x1, y1] of [[1000, 0, 1000, DH], [2000, 0, 2000, DH], [0, 1000, DW, 1000]]) {
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
    ctx.strokeStyle = 'rgba(255,255,255,0.035)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 1; ctx.stroke();
  }
  ctx.restore();
}

function drawFront(W) {
  const H = Math.round((W * 2) / 3);
  const k = W / DW;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H);
  paperPass(img, W, H, k, true);
  stipplePass(img, W, H, k);
  ctx.putImageData(img, 0, 0);
  ctx.setTransform(k, 0, 0, k, 0, 0);
  streets(ctx);
  contours(ctx);
  parks(ctx);
  coast(ctx);
  bridges(ctx);
  route(ctx);
  landmarks(ctx);
  marginalia(ctx);
  creaseWear(ctx);
  return c;
}

/* ------------------------------------------------------------------ */
/* Reverse: key, notes, cover                                          */
/* ------------------------------------------------------------------ */

function wrap(ctx, text, maxW) {
  const words = text.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

function para(ctx, text, x, y, maxW, size = 27, lh = 40, alpha = 0.72) {
  ctx.font = `400 ${size}px ${FONT}`;
  ctx.fillStyle = `rgba(${INK},${alpha})`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const lines = wrap(ctx, text, maxW);
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lh));
  return y + lines.length * lh;
}

function heading(ctx, text, x, y, size = 36) {
  ctx.font = `600 ${size}px ${FONT}`;
  ctx.fillStyle = `rgba(${INK},0.95)`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

function small(ctx, text, x, y, alpha = 0.45, align = 'left', size = 19) {
  ctx.font = `500 ${size}px ${FONT}`;
  ctx.letterSpacing = '2px';
  ctx.fillStyle = `rgba(${INK},${alpha})`;
  ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillText(text.toUpperCase(), x, y);
  ctx.letterSpacing = '0px';
}

const PAD = 92;

function panelGoodToKnow(ctx) {
  // top: notes
  small(ctx, 'Before you go', PAD, 120);
  heading(ctx, 'Good to know', PAD, 178);
  let y = 250;
  for (const t of [
    'Fog rolls in most summer afternoons. Bring a layer, even in July.',
    'Muni Metro runs under Market Street; buses cover the rest.',
    'Cable cars take cash or a Clipper card.',
    'The hills are steep. This walk keeps to one big climb.',
  ]) {
    ctx.fillStyle = `rgba(${INK},0.4)`; ctx.fillRect(PAD, y - 12, 14, 2);
    y = para(ctx, t, PAD + 34, y, 1000 - PAD * 2 - 34) + 18;
  }
  // bottom: sun
  const top = 1000;
  small(ctx, 'Daylight', PAD, top + 120);
  heading(ctx, 'Sun', PAD, top + 178);
  ctx.font = `500 21px ${FONT}`;
  ctx.fillStyle = `rgba(${INK},0.45)`;
  ctx.fillText('Month', PAD, top + 250); ctx.fillText('Rise', PAD + 260, top + 250); ctx.fillText('Set', PAD + 440, top + 250);
  ctx.fillStyle = `rgba(${INK},0.15)`; ctx.fillRect(PAD, top + 268, 1000 - 2 * PAD, 2);
  SUN.rows.forEach(([m, r, s], i) => {
    const yy = top + 318 + i * 50;
    ctx.font = `400 27px ${FONT}`; ctx.fillStyle = `rgba(${INK},0.8)`;
    ctx.fillText(m, PAD, yy); ctx.fillText(r, PAD + 260, yy); ctx.fillText(s, PAD + 440, yy);
  });
  para(ctx, 'Mid-month, approximate local clock time. Fog permitting.', PAD, top + 670, 700, 21, 30, 0.42);
}

function panelKey(ctx) {
  small(ctx, 'Legend', PAD, 120);
  heading(ctx, 'Key', PAD, 178);
  const items = [
    ['walk', 'The walk'], ['place', 'Place'], ['ring', 'Island or lake'], ['coast', 'Shoreline'],
    ['contour', 'Contours, 50 m'], ['park', 'Park'], ['terrain', 'Terrain, low to high'], ['street', 'Street grid'],
  ];
  items.forEach(([kind, text], i) => {
    const y = 262 + i * 66;
    const x = PAD, sx = x + 8, ex = x + 96;
    ctx.save();
    ctx.strokeStyle = `rgba(${INK},0.9)`; ctx.fillStyle = `rgba(${INK},0.95)`;
    if (kind === 'walk') { ctx.setLineDash([13, 9]); ctx.lineWidth = 4.2; ctx.beginPath(); ctx.moveTo(sx, y); ctx.lineTo(ex, y); ctx.stroke(); }
    if (kind === 'place') { ctx.beginPath(); ctx.arc(sx + 44, y, 7, 0, 7); ctx.fill(); }
    if (kind === 'ring') { ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(sx + 44, y, 8, 0, 7); ctx.stroke(); }
    if (kind === 'coast') { ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sx, y + 8); ctx.bezierCurveTo(sx + 30, y - 16, sx + 60, y + 16, ex, y - 6); ctx.stroke(); }
    if (kind === 'contour') { ctx.globalAlpha = 0.45; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(sx, y); ctx.bezierCurveTo(sx + 30, y - 12, sx + 60, y + 12, ex, y); ctx.stroke(); }
    if (kind === 'park') { ctx.globalAlpha = 0.5; for (let a = 0; a < 15; a++) for (let b = 0; b < 4; b++) ctx.fillRect(sx + a * 6.5 + (b % 2) * 3, y - 10 + b * 6.5, 1.8, 1.8); }
    if (kind === 'terrain') {
      ctx.globalAlpha = 0.6;
      for (let a = 0; a < 12; a++) for (let b = 0; b < 3; b++) {
        if (a / 12 > BAYER[(b & 3) * 4 + (a & 3)]) { ctx.beginPath(); ctx.arc(sx + a * 8, y - 8 + b * 8, 1.6, 0, 7); ctx.fill(); }
      }
    }
    if (kind === 'street') { ctx.globalAlpha = 0.3; ctx.lineWidth = 1.3; ctx.beginPath(); for (let a = 0; a < 4; a++) { ctx.moveTo(sx + a * 28, y - 12); ctx.lineTo(sx + a * 28, y + 12); } ctx.moveTo(sx, y - 4); ctx.lineTo(ex, y - 4); ctx.stroke(); }
    ctx.restore();
    ctx.font = `400 27px ${FONT}`; ctx.fillStyle = `rgba(${INK},0.78)`;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + 140, y + 1);
    ctx.textBaseline = 'alphabetic';
  });

  const top = 1000;
  const km = lineLengthKm(ROUTE.line);
  small(ctx, 'Route', PAD, top + 120);
  heading(ctx, 'The walk', PAD, top + 178);
  para(ctx, ROUTE.name, PAD, top + 222, 800, 25, 34, 0.5);
  let y = para(ctx,
    'From the Ferry Building up Market Street to Dolores Park, then the climb to Twin Peaks, the steep part. After that it is downhill through Golden Gate Park to the sea.',
    PAD, top + 292, 1000 - 2 * PAD);
  y += 16;
  ROUTE.stops.forEach((id, i) => {
    const yy = y + i * 42;
    ctx.font = `500 23px ${FONT}`; ctx.fillStyle = `rgba(${INK},0.45)`; ctx.fillText(String(i + 1), PAD, yy);
    ctx.font = `400 25px ${FONT}`; ctx.fillStyle = `rgba(${INK},0.8)`; ctx.fillText(byId[id].name, PAD + 40, yy);
  });
  ctx.fillStyle = `rgba(${INK},0.15)`; ctx.fillRect(PAD, top + 884, 1000 - 2 * PAD, 2);
  ctx.font = `500 23px ${FONT}`; ctx.fillStyle = `rgba(${INK},0.7)`;
  ctx.fillText(`${km.toFixed(1)} km`, PAD, top + 924);
  ctx.fillText('About 4 hours', PAD + 220, top + 924);
  ctx.fillText('Climb ≈ 280 m', PAD + 480, top + 924);
}

function panelColophon(ctx) {
  small(ctx, 'Pocket Map 01', PAD, 120);
  heading(ctx, 'About this map', PAD, 178);
  let y = para(ctx,
    `Scale 1 : ${SCALE_DENOM.toLocaleString('en-US').replace(/,/g, ' ')}. Sheet 54 × 36 cm, folded to 18 × 18 cm.`,
    PAD, 250, 1000 - 2 * PAD);
  y = para(ctx,
    'Landmark positions are surveyed (WGS 84). Coastline, terrain, parks, street grids and the route line are illustrative and simplified. Not for navigation.',
    PAD, y + 18, 1000 - 2 * PAD);
  para(ctx, 'Set in Inter. Printed in white on graphite stock.', PAD, y + 18, 1000 - 2 * PAD, 27, 40, 0.45);
}

function miniMap(ctx, cx, cy, size) {
  // A dithered thumbnail of the peninsula, drawn from the same field.
  const F = field();
  const [X0, Y0] = du(-122.522, 37.836);
  const [X1, Y1] = du(-122.352, 37.704);
  const sw = X1 - X0, sh = Y1 - Y0;
  const s = size / Math.max(sw, sh);
  const ox = cx - (sw * s) / 2, oy = cy - (sh * s) / 2;
  const cell = 9;
  ctx.save();
  ctx.fillStyle = `rgba(${INK},0.85)`;
  for (let y = oy; y < oy + sh * s; y += cell) {
    for (let x = ox; x < ox + sw * s; x += cell) {
      const X = X0 + (x - ox) / s, Y = Y0 + (y - oy) / s;
      const gx = Math.min(GX - 1, Math.max(0, ((X / DW) * GX) | 0));
      const gy = Math.min(GY - 1, Math.max(0, ((Y / DH) * GY) | 0));
      const i = gy * GX + gx;
      if (!F.land[i]) continue;
      const ci = Math.round((x - ox) / cell), cj = Math.round((y - oy) / cell);
      const t = 0.3 + 0.7 * Math.min(1, F.elev[i] / 220) + F.shade[i];
      if (t > BAYER[(cj & 3) * 4 + (ci & 3)]) { ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 7); ctx.fill(); }
    }
  }
  ctx.beginPath();
  ctx.rect(ox - 4, oy - 4, sw * s + 8, sh * s + 8);
  ctx.clip();
  ctx.translate(ox - X0 * s, oy - Y0 * s);
  ctx.scale(s, s);
  ctx.beginPath(); for (const r of LAND) pathOf(ctx, r);
  ctx.strokeStyle = `rgba(${INK},0.75)`; ctx.lineWidth = 2.2 / s; ctx.stroke();
  ctx.beginPath(); pathOf(ctx, chaikin(ROUTE.line, 2, false), false);
  ctx.setLineDash([9 / s, 6 / s]); ctx.strokeStyle = `rgba(${INK},1)`; ctx.lineWidth = 3 / s; ctx.stroke();
  ctx.restore();
}

function panelCover(ctx) {
  small(ctx, 'Pocket Map', PAD, 120, 0.5);
  small(ctx, '01', 1000 - PAD, 120, 0.5, 'right');
  miniMap(ctx, 500, 440, 520);
  ctx.font = `600 70px ${FONT}`;
  ctx.letterSpacing = '-1px';
  ctx.fillStyle = `rgba(${INK},0.97)`;
  ctx.textAlign = 'left';
  ctx.fillText('San Francisco', PAD, 850);
  ctx.letterSpacing = '0px';
  ctx.font = `400 27px ${FONT}`;
  ctx.fillStyle = `rgba(${INK},0.5)`;
  ctx.fillText(`Walking map · 1 : ${SCALE_DENOM.toLocaleString('en-US').replace(/,/g, ' ')}`, PAD, 900);
}

function drawBack(W) {
  const H = Math.round((W * 2) / 3);
  const k = W / DW;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H);
  paperPass(img, W, H, k, false);
  ctx.putImageData(img, 0, 0);
  ctx.setTransform(k, 0, 0, k, 0, 0);

  // Panel order as seen from behind: [front col 2] [front col 1] [front col 0]
  const at = (col, row, fn, rotate = false) => {
    ctx.save();
    ctx.translate(col * 1000, row * 1000);
    if (rotate) { ctx.translate(1000, 1000); ctx.rotate(Math.PI); }
    fn(ctx);
    ctx.restore();
  };
  at(0, 0, panelKey);           // spans both rows of the left panel
  at(1, 0, panelColophon);
  at(1, 1, panelCover, true);   // turned over by the last fold
  at(2, 0, panelGoodToKnow);    // spans both rows of the right panel

  creaseWear(ctx);
  return c;
}

/* ------------------------------------------------------------------ */

function pickResolution() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl');
    const max = gl ? gl.getParameter(gl.MAX_TEXTURE_SIZE) : 4096;
    const small = Math.min(screen.width, screen.height) < 700;
    if (!small && max >= 8192) return 6144;
    return Math.min(4096, max);
  } catch {
    return 4096;
  }
}

export async function drawMapFaces() {
  const W = pickResolution();
  await new Promise((r) => setTimeout(r, 0));
  const front = drawFront(W);
  await new Promise((r) => setTimeout(r, 0));
  const back = drawBack(Math.min(W, 3072));
  return { front, back };
}
