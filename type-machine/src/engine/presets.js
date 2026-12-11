// Motion presets.
// Each preset has two halves:
//   build(tl, st, ctx)  — adds GSAP tweens that drive plain progress values
//                          on the sequence state object (inP, outP, wave …)
//   apply(st, ctx)      — turns that state into draw instructions
// GSAP owns time, easing and staggering; apply() is a pure function of state,
// so seeking the shared timeline gives identical frames in preview and export.

const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

export const EASES = {
  expo: ['expo.out', 'expo.in'],
  power4: ['power4.out', 'power4.in'],
  power2: ['power2.out', 'power2.in'],
  circ: ['circ.out', 'circ.in'],
  back: ['back.out(2.2)', 'back.in(2.2)'],
  elastic: ['elastic.out(1,0.45)', 'power3.in'],
  steps: ['steps(5)', 'steps(5)'],
  none: ['none', 'none'],
};
export const EASE_LABELS = {
  expo: 'Expo', power4: 'Power 4', power2: 'Power 2', circ: 'Circ', back: 'Back', elastic: 'Elastic', steps: 'Steps', none: 'Linear',
};

const FRAME = 1 / 30;

// ------------------------------------------------------------------ helpers

function lineTweens(tl, st, c) {
  const n = st.lines.length;
  if (c.inD > 0) {
    const stag = Math.min(0.07, (c.inD * 0.35) / Math.max(1, n - 1));
    const d = Math.max(0.01, c.inD - stag * (n - 1));
    tl.fromTo(st.lines, { inP: 0 }, { inP: 1, duration: d, ease: c.easeIn, stagger: stag, immediateRender: false }, 0);
    tl.fromTo(st, { inR: 0 }, { inR: 1, duration: c.inD, ease: 'none', immediateRender: false }, 0);
  }
  if (c.outD > 0) {
    const stag = Math.min(0.05, (c.outD * 0.3) / Math.max(1, n - 1));
    const d = Math.max(0.01, c.outD - stag * (n - 1));
    tl.fromTo(st.lines, { outP: 0 }, { outP: 1, duration: d, ease: c.easeOut, stagger: stag, immediateRender: false }, c.outAt);
    tl.fromTo(st, { outR: 0 }, { outR: 1, duration: c.outD, ease: 'none', immediateRender: false }, c.outAt);
  }
}

function flash(tl, st, at, frames = 2) {
  tl.set(st, { flash: 1 }, at);
  tl.set(st, { flash: 0 }, at + frames * FRAME);
}

function dirVec(direction, i) {
  switch (direction) {
    case 'right': return [1, 0];
    case 'up': return [0, -1];
    case 'down': return [0, 1];
    case 'alternate': return i % 2 === 0 ? [-1, 0] : [1, 0];
    case 'left':
    default: return [-1, 0];
  }
}

function blank(st) {
  return {
    block: { dx: 0, dy: 0, sx: 1, sy: 1 },
    lines: st.lines.map(() => ({ dx: 0, dy: 0, sx: 1, sy: 1, text: null, hidden: false })),
    invert: st.flash > 0.5,
    repeat: null,
    solo: null,
  };
}

// ------------------------------------------------------------------ presets

const slam = {
  build(tl, st, c) {
    lineTweens(tl, st, { ...c, easeIn: c.easeInAlt });
    if (c.inD > 0) {
      tl.fromTo(st, { shake: 1 }, { shake: 0, duration: 0.32, ease: 'power2.out', immediateRender: false }, c.inD * 0.92);
      if (c.I > 0.35) flash(tl, st, c.inD * 0.92, 2);
    }
  },
  apply(st, c) {
    const r = blank(st);
    const big = 1 + 5 * c.I;
    st.lines.forEach((ls, i) => {
      const s = lerp(big, 1, ls.inP);
      r.lines[i].sx = s; r.lines[i].sy = s;
      const q = ls.outP;
      if (q > 0) { r.lines[i].dy += q * c.H * 1.15; r.lines[i].sy *= 1 + q * c.I * 1.5; }
    });
    if (st.shake > 0) {
      const a = st.shake * c.I;
      r.block.dx = Math.sin(st.shake * 41) * a * c.W * 0.018;
      r.block.dy = Math.cos(st.shake * 57) * a * c.H * 0.012;
    }
    return r;
  },
};

const stretch = {
  build(tl, st, c) {
    lineTweens(tl, st, c);
    if (c.hold > 0.05) {
      const cycles = Math.max(1, Math.round(c.hold / 0.45));
      const half = c.hold / (cycles * 2);
      tl.fromTo(st, { wave: 0 }, { wave: 1, duration: half, ease: 'power2.inOut', yoyo: true, repeat: cycles * 2 - 1, immediateRender: false }, c.inD);
    }
  },
  apply(st, c) {
    const r = blank(st);
    st.lines.forEach((ls, i) => {
      const p = ls.inP;
      let sx = lerp(1 + 2.6 * c.I, 1, p);
      let sy = lerp(0.0, 1, p);
      const w = st.wave * (i % 2 === 0 ? 1 : -0.7);
      sx *= 1 + 0.22 * c.I * w;
      sy *= 1 - 0.1 * c.I * w;
      const q = ls.outP;
      sx *= 1 + 3.2 * c.I * q;
      sy *= 1 - q;
      r.lines[i].sx = sx; r.lines[i].sy = Math.max(0, sy);
      r.lines[i].hidden = sy <= 0.002;
    });
    return r;
  },
};

// The reference motion: words change by stepping characters through a
// ticker string (PROJECT → OJECT → ECTH → ETH → THE) while colours and the
// surrounding lines hard-cut mid-step.
function tickerWindow(a, b, p) {
  if (a === b) return b;
  const s = a + b;
  const L = Array.from(a).length;
  const M = Array.from(b).length;
  const g = Array.from(s);
  const start = Math.round(p * L);
  const end = Math.round(L + p * M);
  return g.slice(start, Math.max(start, end)).join('');
}

const shift = {
  build(tl, st, c) {
    const per = 1 + Math.round((1 - c.I) * 1.5); // chars per step
    const maxLen = Math.max(1, ...st.lines.map((l) => l.len));
    const steps = Math.max(2, Math.ceil(maxLen / per));
    if (c.inD > 0) tl.fromTo(st, { tick: 0 }, { tick: 1, duration: c.inD, ease: `steps(${steps})`, immediateRender: false }, 0);
    if (c.outD > 0) tl.fromTo(st, { tickOut: 0 }, { tickOut: 1, duration: c.outD, ease: `steps(${Math.max(2, Math.round(steps * 0.5))})`, immediateRender: false }, c.outAt);
  },
  apply(st, c) {
    const r = blank(st);
    const cur = c.layout.lines.map((l) => l.text);
    cur.forEach((text, i) => {
      if (c.entryAnim && st.tick < 1) {
        const prev = c.prevLines[i] || '';
        r.lines[i].text = tickerWindow(prev, text, 0.4 + 0.6 * st.tick);
      } else if (c.exitAnim && st.tickOut > 0) {
        const next = c.nextLines[i] || '';
        r.lines[i].text = tickerWindow(text, next, 0.4 * st.tickOut);
      }
    });
    return r;
  },
};

const punch = {
  build(tl, st, c) {
    lineTweens(tl, st, c);
    if (c.inD > 0 && c.I > 0.5) flash(tl, st, 0, 2);
    const beat = 0.5;
    const n = Math.floor((c.hold - 0.1) / beat);
    if (n >= 1) {
      tl.fromTo(st, { pulse: 1 }, { pulse: 0, duration: beat, ease: 'expo.out', repeat: n - 1, immediateRender: false }, c.inD + beat);
    }
  },
  apply(st, c) {
    const r = blank(st);
    st.lines.forEach((ls, i) => {
      const p = ls.inP;
      const s = p + Math.sin(clamp01(p) * Math.PI) * 0.35 * c.I;
      r.lines[i].sx = s; r.lines[i].sy = s;
      r.lines[i].hidden = s <= 0.001;
    });
    const pulse = 1 + 0.12 * c.I * (st.pulse || 0);
    const out = 1 + 9 * c.I * (st.lines[0] ? st.lines.reduce((a, l) => Math.max(a, l.outP), 0) : 0);
    r.block.sx = pulse * out; r.block.sy = pulse * out;
    return r;
  },
};

const slide = {
  build(tl, st, c) {
    lineTweens(tl, st, c);
    if (c.hold > 0.05) tl.fromTo(st, { wave: 0 }, { wave: 1, duration: c.hold, ease: 'none', immediateRender: false }, c.inD);
  },
  apply(st, c) {
    const r = blank(st);
    const L = c.layout;
    st.lines.forEach((ls, i) => {
      const [vx, vy] = dirVec(c.direction, i);
      const lw = (L.lines[i] ? L.lines[i].width : 0) * L.sx;
      const dist = vx ? c.W * 0.55 + lw * 0.55 : c.H * 0.55 + L.cap * L.sy;
      const p = ls.inP, q = ls.outP;
      const off = (1 - p) * dist * -1 + q * dist; // enter against direction, exit along it
      r.lines[i].dx = vx * off;
      r.lines[i].dy = vy * off;
      const drift = (st.wave - 0.5) * c.I * 0.035;
      r.lines[i].dx += vx * drift * c.W;
      r.lines[i].dy += vy * drift * c.H;
      const speed = Math.max(1 - p, q);
      if (vx) r.lines[i].sx = 1 + 0.9 * c.I * speed;
      else r.lines[i].sy = 1 + 0.9 * c.I * speed;
    });
    return r;
  },
};

const repeat = {
  build(tl, st, c) {
    const rings = st.rings;
    if (c.inD > 0) tl.fromTo(st, { step: 0 }, { step: 1, duration: c.inD, ease: `steps(${rings})`, immediateRender: false }, 0);
    if (c.hold > 0.05) {
      const periods = 1 + Math.round(c.I * 3);
      tl.fromTo(st, { wave: 0 }, { wave: periods, duration: c.hold, ease: 'none', immediateRender: false }, c.inD);
    }
    if (c.outD > 0) tl.fromTo(st, { stepOut: 0 }, { stepOut: 1, duration: c.outD, ease: `steps(${rings})`, immediateRender: false }, c.outAt);
  },
  apply(st, c) {
    const r = blank(st);
    const L = c.layout;
    const horizontal = c.direction === 'left' || c.direction === 'right';
    const sign = c.direction === 'left' || c.direction === 'up' ? -1 : 1;
    const period = horizontal ? L.blockW + L.size * 0.25 * L.sx : L.blockH + (L.adv - L.cap) * L.sy;
    const visible = Math.round(st.rings * (c.entryAnim ? st.step : 1) * (1 - (st.stepOut || 0)));
    const frac = (st.wave || 0) % 1;
    r.repeat = { horizontal, period, rings: st.rings, visible, offset: sign * frac * period };
    return r;
  },
};

const cut = {
  build(tl, st, c) {
    const n = st.words.length;
    if (c.inD > 0 && n > 1) tl.fromTo(st, { step: 0 }, { step: n, duration: c.inD, ease: `steps(${n})`, immediateRender: false }, 0);
    else st.step = n;
    if (c.outD > 0) tl.fromTo(st, { stepOut: 0 }, { stepOut: 3, duration: c.outD, ease: 'steps(3)', immediateRender: false }, c.outAt);
    if (c.I > 0.5 && c.hold > 0.3) flash(tl, st, c.inD + c.hold * 0.5, 2);
  },
  apply(st, c) {
    const r = blank(st);
    const n = st.words.length;
    if (c.entryAnim && n > 1 && st.step < n) {
      const k = Math.floor(st.step);
      r.solo = c.soloLayouts[k];
      r.invert = k % 2 === 1;
    }
    if (c.exitAnim && st.stepOut > 0 && st.stepOut < 3) r.invert = Math.floor(st.stepOut) % 2 === 0;
    if (st.flash > 0.5) r.invert = !r.invert;
    return r;
  },
};

export const PRESET_IMPL = { slam, stretch, shift, punch, slide, repeat, cut };
