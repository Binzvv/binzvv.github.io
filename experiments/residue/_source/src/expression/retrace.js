/*
 * EXPRESSION — retracing.
 *
 * Every visit writes the words again over the last time, the way a hand
 * goes over something it doesn't want to lose. No two passes land in
 * exactly the same place. The offsets come from the pass's seed, so a
 * pass always lands where it landed before.
 */
import { CAP } from './composition.js';

function mulberry32(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STILL = { dx: 0, dy: 0, dr: 0, ds: 0 };

export function retrace(seed, index) {
  const r = mulberry32((seed ^ Math.imul(index + 1, 2654435761)) >>> 0);
  return { dx: (r() - 0.5) * 18, dy: (r() - 0.5) * 18, dr: (r() - 0.5) * 4, ds: (r() - 0.5) * 0.04 };
}

export function place(p, j = STILL) {
  const s = p.s * (1 + j.ds);
  const f = (n, d = 1) => n.toFixed(d);
  return `translate(${f(p.x + j.dx)} ${f(p.y + j.dy)}) rotate(${f(p.r + j.dr, 2)} ${f((p.w * s) / 2)} ${f((CAP * s) / 2)}) scale(${f(s, 3)})`;
}
