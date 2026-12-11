// Motion engine — one shared GSAP timeline drives both the live preview and
// the frame-by-frame MP4 export. `engine.renderAt(ctx, t)` is the single
// source of truth for what any frame looks like.

import { gsap } from 'gsap';
import { FORMATS, seqDuration } from './project.js';
import { layoutSequence } from './composition.js';
import { PRESET_IMPL, EASES } from './presets.js';
import { resolveColors } from './colors.js';
import { drawFrame } from './renderer.js';

export class Engine {
  constructor(project, formatId) {
    this.project = project;
    this.formatId = formatId;
    this.format = FORMATS[formatId];
    this.build();
  }

  build() {
    const { project, formatId } = this;
    const W = this.format.width, H = this.format.height;
    if (this.tl) this.tl.kill();
    const tl = gsap.timeline({ paused: true });
    const layouts = project.sequences.map((s) => layoutSequence(s, formatId));
    const items = [];
    let t = 0;
    project.sequences.forEach((seq, i) => {
      const n = project.sequences.length;
      const m = seq.motion;
      const dur = seqDuration(seq);
      const layout = layouts[i];
      const entryAnim = m.entry !== 'cut';
      const exitAnim = m.exit !== 'cut';
      const inD = entryAnim ? m.inDur : 0;
      const outD = exitAnim ? m.outDur : 0;
      const ease = EASES[m.ease] || EASES.expo;
      const words = layout.lines.map((l) => l.text).join(' ').split(/\s+/).filter(Boolean);

      const st = {
        inR: entryAnim ? 0 : 1, outR: 0, wave: 0, pulse: 0, shake: 0, flash: 0,
        tick: entryAnim ? 0 : 1, tickOut: 0, step: entryAnim ? 0 : 1, stepOut: 0,
        lines: layout.lines.map((l) => ({ inP: entryAnim ? 0 : 1, outP: 0, len: Array.from(l.text).length + 3 })),
        words,
        rings: 0,
      };
      if (seq.preset === 'repeat') {
        const horiz = m.direction === 'left' || m.direction === 'right';
        const period = horiz ? layout.blockW + layout.size * 0.25 * layout.sx : layout.blockH + (layout.adv - layout.cap) * layout.sy;
        st.rings = Math.min(24, Math.max(1, Math.ceil(((horiz ? W : H) / 2) / Math.max(10, period)) + 1));
      }
      if (seq.preset === 'cut') st.step = entryAnim && words.length > 1 ? 0 : words.length;

      const ctx = {
        W, H, I: Math.max(0, Math.min(1, m.intensity / 100)),
        inD, outD, hold: m.hold, outAt: inD + m.hold,
        easeIn: ease[0], easeOut: ease[1], easeInAlt: ease[1],
        direction: m.direction, entryAnim, exitAnim,
      };
      const preset = PRESET_IMPL[seq.preset] || PRESET_IMPL.slam;
      const sub = gsap.timeline();
      preset.build(sub, st, ctx);
      sub.set({}, {}, inD + m.hold + outD); // pin natural length
      sub.timeScale(Math.max(0.1, m.speed));
      tl.add(sub, t);

      const soloLayouts = seq.preset === 'cut' ? words.map((w) => layoutSequence(seq, formatId, [w])) : null;
      items.push({
        seq, index: i, start: t, end: t + dur, st, preset, layout, soloLayouts,
        ctx: {
          ...ctx, layout, soloLayouts,
          prevLines: layouts[(i - 1 + n) % n].lines.map((l) => l.text),
          nextLines: layouts[(i + 1) % n].lines.map((l) => l.text),
        },
      });
      t += dur + project.gap;
    });
    const total = Math.max(0.1, t);
    tl.set({}, {}, total);
    this.tl = tl;
    this.items = items;
    this.duration = total;
    // Prime: render the whole timeline once so every tween records its start values.
    tl.time(total, true);
    tl.time(0, true);
  }

  itemAt(t) {
    for (const it of this.items) if (t >= it.start && t < it.end) return it;
    return null;
  }

  // Render time t (seconds) into a 2D context whose transform maps
  // canvas-format pixels (1080×1920 / 1920×1080) to the target surface.
  renderAt(ctx, t) {
    const d = this.duration;
    let time = ((t % d) + d) % d;
    this.tl.time(time, true);
    const it = this.itemAt(time);
    const W = this.format.width, H = this.format.height;
    if (!it) {
      // gap between sequences: hold the next sequence's background
      const next = this.items.find((x) => x.start >= time) || this.items[0];
      const col = next ? resolveColors(next.seq, next.index, this.project.cycle, 0, false) : { bg: '#080808' };
      ctx.fillStyle = col.bg;
      ctx.fillRect(0, 0, W, H);
      return null;
    }
    const instr = it.preset.apply(it.st, it.ctx);
    const local = time - it.start;
    const colors = resolveColors(it.seq, it.index, this.project.cycle, local, instr.invert);
    drawFrame(ctx, W, H, instr.solo || it.layout, instr, colors);
    return it;
  }

  dispose() { if (this.tl) this.tl.kill(); }
}
