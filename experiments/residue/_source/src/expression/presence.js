/*
 * EXPRESSION — presence.
 *
 * Time on the page leaves a little ink everywhere, but only so much.
 * Beyond that, ink goes where a person stays: wherever the pointer rests,
 * or wherever a finger last touched. Nothing follows the pointer and
 * nothing is drawn at it; the letters near it simply take on more of
 * this visit.
 *
 * Without a pointer (keyboard, assistive tech) the ambient share still
 * accrues, so every visit leaves something.
 */

const AMBIENT = 0.0025; // per second, about 0.3 after two minutes
const AMBIENT_LIMIT = 0.35; // time alone cannot ink a letter beyond this
const ATTENTION = 0.1; // per second at the centre of attention
const TOUCH_LINGER = 6000; // ms a touch keeps counting as presence

export function attend({ svg, placements, reach, ink, onInk }) {
  let x = 0;
  let y = 0;
  let present = false;
  let until = Infinity;

  const locate = (e) => {
    const m = svg.getScreenCTM();
    if (!m) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    x = p.x;
    y = p.y;
    present = true;
    until = e.pointerType === 'mouse' ? Infinity : performance.now() + TOUCH_LINGER;
  };
  const leave = () => (present = false);
  const out = (e) => {
    if (!e.relatedTarget) leave();
  };

  window.addEventListener('pointermove', locate, { passive: true });
  window.addEventListener('pointerdown', locate, { passive: true });
  document.addEventListener('mouseout', out);
  window.addEventListener('blur', leave);

  const spread = 2 * reach * reach;
  let last = performance.now();
  let frame = requestAnimationFrame(function tick(now) {
    frame = requestAnimationFrame(tick);
    const dt = Math.min((now - last) / 1000, 0.25);
    last = now;
    if (document.visibilityState !== 'visible') return;
    if (present && now > until) present = false;

    for (let i = 0; i < ink.length; i++) {
      const v = ink[i];
      if (v >= 1) continue;
      let gain = v < AMBIENT_LIMIT ? AMBIENT : 0;
      if (present) {
        const dx = placements[i].cx - x;
        const dy = placements[i].cy - y;
        gain += ATTENTION * Math.exp(-(dx * dx + dy * dy) / spread);
      }
      if (gain > 0) {
        ink[i] = Math.min(1, v + gain * dt);
        onInk(i, ink[i]);
      }
    }
  });

  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('pointermove', locate);
    window.removeEventListener('pointerdown', locate);
    document.removeEventListener('mouseout', out);
    window.removeEventListener('blur', leave);
  };
}
