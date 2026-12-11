import React, { useEffect, useRef } from 'react';

// Live preview: the same Engine.renderAt() used by the exporter, drawn into a
// canvas scaled to fit the stage. Typography is vector, so it is identical to
// the full-resolution export at any preview size.
export default function Preview({ engine, clock }) {
  const wrap = useRef(null);
  const canvas = useRef(null);
  const engineRef = useRef(engine);
  engineRef.current = engine;

  useEffect(() => {
    const cv = canvas.current;
    const ctx = cv.getContext('2d', { alpha: false });
    let raf = 0;
    let last = performance.now();
    let size = { w: 0, h: 0, dpr: 1 };

    const fit = () => {
      const e = engineRef.current;
      if (!e || !wrap.current) return;
      const { width: W, height: H } = e.format;
      const box = wrap.current.getBoundingClientRect();
      const pad = 28;
      const s = Math.min((box.width - pad * 2) / W, (box.height - pad * 2) / H);
      const w = Math.max(10, Math.floor(W * s));
      const h = Math.max(10, Math.floor(H * s));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (w !== size.w || h !== size.h || dpr !== size.dpr) {
        size = { w, h, dpr };
        cv.style.width = w + 'px';
        cv.style.height = h + 'px';
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
      }
    };
    const ro = new ResizeObserver(fit);
    ro.observe(wrap.current);

    const loop = (now) => {
      const e = engineRef.current;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (e) {
        fit();
        clock.duration = e.duration;
        if (clock.playing) {
          let t = clock.t + dt;
          if (t >= e.duration) {
            if (clock.loop) t = t % e.duration;
            else { t = e.duration - 1e-4; clock.playing = false; }
          }
          clock.set(t);
        }
        ctx.setTransform(cv.width / e.format.width, 0, 0, cv.height / e.format.height, 0, 0);
        e.renderAt(ctx, Math.min(clock.t, e.duration - 1e-4));
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [clock]);

  return (
    <div className="stage" ref={wrap}>
      <canvas ref={canvas} className="preview" />
    </div>
  );
}
