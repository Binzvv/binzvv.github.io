// Frame renderer — draws one frame from a layout + preset instructions.
// Flat fills only. Artwork layers (PNG/SVG) can later be drawn here between
// background and type (or above) by adding a `layers` pass; the engine already
// carries project.layers through untouched.

import { fontString, measureLine } from './typography.js';
import { lineCx } from './composition.js';

const DEF = { dx: 0, dy: 0, sx: 1, sy: 1, text: null, hidden: false };

function drawBlock(ctx, L, instr, ox, oy) {
  const b = instr.block;
  ctx.save();
  ctx.translate(L.cx + b.dx + ox, L.cy + b.dy + oy);
  ctx.scale(b.sx, b.sy);
  ctx.translate(-L.cx, -L.cy);
  for (let i = 0; i < L.lines.length; i++) {
    const line = L.lines[i];
    const li = (instr.solo ? null : instr.lines[i]) || DEF;
    if (li.hidden) continue;
    const text = li.text != null ? li.text : line.text;
    if (!text) continue;
    const m = measureLine(text, L.typo, L.size);
    const cx = li.text != null ? lineCx(L, m.width) : line.cx;
    const sx = L.sx * li.sx;
    const sy = L.sy * li.sy;
    if (Math.abs(sx) < 1e-4 || Math.abs(sy) < 1e-4) continue;
    ctx.save();
    ctx.translate(cx + li.dx, line.cy + li.dy);
    ctx.scale(sx, sy);
    const x0 = -m.width / 2;
    const y0 = L.cap / 2;
    for (let j = 0; j < m.glyphs.length; j++) {
      const g = m.glyphs[j];
      if (g !== ' ') ctx.fillText(g, x0 + m.xs[j], y0);
    }
    ctx.restore();
  }
  ctx.restore();
}

export function drawFrame(ctx, W, H, layout, instr, colors) {
  ctx.fillStyle = colors.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = colors.fg;
  ctx.font = fontString(layout.typo, layout.size);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  if ('fontKerning' in ctx) ctx.fontKerning = 'normal';

  const rep = instr.repeat;
  if (rep) {
    const R = rep.rings + 1;
    for (let k = -R; k <= R; k++) {
      if (Math.abs(k) > rep.visible && k !== 0) continue;
      const d = k * rep.period + rep.offset;
      drawBlock(ctx, layout, instr, rep.horizontal ? d : 0, rep.horizontal ? 0 : d);
    }
  } else {
    drawBlock(ctx, layout, instr, 0, 0);
  }
}
