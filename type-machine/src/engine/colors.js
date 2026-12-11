// Colour system — flat, bold, graphic. No gradients, no alpha.

export const CORE = {
  volt: '#CEFF00',
  orange: '#FF5000',
  black: '#080808',
};

export const SWATCHES = [
  { name: 'Volt', hex: CORE.volt },
  { name: 'Orange', hex: CORE.orange },
  { name: 'Black', hex: CORE.black },
  { name: 'White', hex: '#F4F4F0' },
];

// Combinations used by automatic colour cycling (fg / bg).
export const COMBOS = [
  { fg: CORE.volt, bg: CORE.black },
  { fg: CORE.black, bg: CORE.orange },
  { fg: CORE.orange, bg: CORE.black },
  { fg: CORE.black, bg: CORE.volt },
  { fg: CORE.volt, bg: CORE.orange },
  { fg: CORE.orange, bg: CORE.volt },
];

export function normalizeHex(v, fallback = CORE.black) {
  if (typeof v !== 'string') return fallback;
  let s = v.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(s)) s = s.split('').map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(s)) return fallback;
  return '#' + s.toUpperCase();
}

// Resolve the colours a sequence uses at a given local time.
// `cycle` is the project-level automatic colour cycling configuration.
export function resolveColors(seq, index, cycle, localTime, flashInvert) {
  let fg = seq.colors.fg;
  let bg = seq.colors.bg;
  if (cycle && cycle.mode === 'sequence') {
    const c = COMBOS[index % COMBOS.length];
    fg = c.fg; bg = c.bg;
  } else if (cycle && cycle.mode === 'beat') {
    const beat = Math.max(0.05, cycle.beat || 0.5);
    const k = Math.floor((localTime + 1e-6) / beat);
    if (k % 2 === 1) { const t = fg; fg = bg; bg = t; }
  }
  let inv = !!seq.colors.invert;
  if (flashInvert) inv = !inv;
  if (inv) { const t = fg; fg = bg; bg = t; }
  return { fg, bg };
}
