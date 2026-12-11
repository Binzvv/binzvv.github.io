// Responsive composition engine.
// Given a sequence and an output format it chooses line breaks, size and
// position. One creative engine, two formats: the 9:16 and 16:9 layouts are
// composed independently (not cropped or stretched), and each format keeps its
// own manual overrides (copy/line breaks, size, position).

import { FORMATS } from './project.js';
import { measureLine, capRatio } from './typography.js';

const REF = 100; // reference size for fitting

export function formatMargins(W, H) {
  return { mx: Math.round(W * 0.05), my: Math.round(H * 0.05) };
}

export function sourceText(seq, formatId) {
  const o = seq.formats[formatId];
  let t = o && o.text && o.text.trim() ? o.text : seq.text;
  t = String(t || '').replace(/\r/g, '');
  if (seq.typo.uppercase) t = t.toUpperCase();
  return t;
}

// Balanced partition of words into k lines (minimise the widest line).
function partitions(words, widthOf, maxLines) {
  const n = words.length;
  const out = [];
  for (let k = 1; k <= Math.min(n, maxLines); k++) {
    // dp[i][j]: best max width for first i words in j lines
    const dp = Array.from({ length: n + 1 }, () => new Array(k + 1).fill(Infinity));
    const cut = Array.from({ length: n + 1 }, () => new Array(k + 1).fill(0));
    dp[0][0] = 0;
    for (let j = 1; j <= k; j++) {
      for (let i = j; i <= n; i++) {
        for (let s = j - 1; s < i; s++) {
          const w = Math.max(dp[s][j - 1], widthOf(words.slice(s, i).join(' ')));
          if (w < dp[i][j]) { dp[i][j] = w; cut[i][j] = s; }
        }
      }
    }
    const lines = [];
    let i = n;
    for (let j = k; j >= 1; j--) { const s = cut[i][j]; lines.unshift(words.slice(s, i).join(' ')); i = s; }
    out.push(lines);
  }
  return out;
}

function blockMetrics(lines, typo, size) {
  const cap = capRatio(typo) * size;
  const adv = (typo.lineHeight / 100) * size;
  const widths = lines.map((l) => measureLine(l, typo, size).width);
  const w = Math.max(1, ...widths);
  const h = cap + Math.max(0, lines.length - 1) * adv;
  return { w, h, cap, adv };
}

function fitSize(lines, typo, W, H) {
  const { mx, my } = formatMargins(W, H);
  const m = blockMetrics(lines, typo, REF);
  const sx = typo.scaleX / 100;
  const sy = typo.scaleY / 100;
  const byW = (W - 2 * mx) / (m.w * sx);
  const byH = (H - 2 * my) / (m.h * sy);
  return REF * Math.min(byW, byH);
}

export function chooseLines(seq, formatId) {
  const { width: W, height: H } = FORMATS[formatId];
  const text = sourceText(seq, formatId);
  const typo = seq.typo;
  const manual = text.split('\n').map((l) => l.trim()).filter((l, i, a) => l.length || (i > 0 && i < a.length - 1));
  if (!manual.length) return [''];
  const words = manual.length === 1 ? manual[0].split(/\s+/).filter(Boolean) : [];
  if (!typo.autoBreak || manual.length > 1 || words.length < 2) return manual;
  const widthOf = (s) => measureLine(s, typo, REF).width;
  const cands = partitions(words, widthOf, 6);
  let best = cands[0];
  let bestSize = -1;
  for (const c of cands) {
    // slight preference for fewer lines unless more lines are clearly bigger
    const s = fitSize(c, typo, W, H) * (1 - 0.04 * (c.length - 1));
    if (s > bestSize) { bestSize = s; best = c; }
  }
  return best;
}

// Full layout for a sequence (or a sub-text, used by the Cut preset).
export function layoutSequence(seq, formatId, linesOverride) {
  const F = FORMATS[formatId];
  const W = F.width, H = F.height;
  const typo = seq.typo;
  const o = seq.formats[formatId];
  const lines = linesOverride || chooseLines(seq, formatId);
  let size;
  if (typo.fit) size = fitSize(lines, typo, W, H) * (typo.size / 100) * (o.size / 100);
  else size = typo.size * 4 * (o.size / 100);
  size = Math.max(4, size);

  const sx = typo.scaleX / 100;
  const sy = typo.scaleY / 100;
  const m = blockMetrics(lines, typo, size);
  const { mx } = formatMargins(W, H);
  const offX = (o.offsetX / 100) * W;
  const offY = (o.offsetY / 100) * H;
  const blockW = m.w * sx;
  const blockH = m.h * sy;
  let anchor;
  if (typo.align === 'left') anchor = mx + offX;
  else if (typo.align === 'right') anchor = W - mx + offX;
  else anchor = W / 2 + offX;
  const cy = H / 2 + offY;
  const top = cy - blockH / 2;
  const blockCx = typo.align === 'left' ? anchor + blockW / 2 : typo.align === 'right' ? anchor - blockW / 2 : anchor;

  const out = lines.map((text, i) => {
    const ml = measureLine(text, typo, size);
    const w = ml.width * sx;
    const cx = typo.align === 'left' ? anchor + w / 2 : typo.align === 'right' ? anchor - w / 2 : anchor;
    return { text, width: ml.width, cx, cy: top + (m.cap / 2 + i * m.adv) * sy };
  });

  return {
    W, H, formatId, typo, size, sx, sy, cap: m.cap, adv: m.adv,
    blockW, blockH, cx: blockCx, cy, align: typo.align, anchor,
    lines: out,
  };
}

// Line x-centre for arbitrary text on a given line (used by text-changing presets).
export function lineCx(layout, width) {
  const w = width * layout.sx;
  if (layout.align === 'left') return layout.anchor + w / 2;
  if (layout.align === 'right') return layout.anchor - w / 2;
  return layout.anchor;
}
