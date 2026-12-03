/*
 * EXPRESSION — the residue.
 *
 * Three layers of the same words, white on grey:
 *   ghost    the words as written, barely there, before anyone has visited
 *   settled  visits old enough to have merged into the ghost
 *   passes   one retrace per visit, each as dark as that visit's attention
 *
 * The only motion is choreography around memory: on arrival the page
 * recalls past visits in the order they happened, and when asked to
 * forget, it lets them go newest first. Everything else is state.
 */
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import { letterforms } from './glyphs.js';
import { compositions } from './composition.js';
import { attend } from './presence.js';
import { place, retrace } from './retrace.js';
import { usePortrait, prefersReducedMotion } from './media.js';

const GHOST = 0.12; // opacity of the words before any visit
const PASS = 0.34;
const PEN = 15; // stroke width for 'stroke' letterforms, in letter units (cap height 140) // opacity of one fully attended visit
const settled = (sum) => 1 - (1 - GHOST) * Math.pow(1 - PASS, sum);
const passOpacity = (v) => (v * PASS).toFixed(3);

const Residue = forwardRef(function Residue({ record }, ref) {
  const composition = usePortrait() ? compositions.portrait : compositions.landscape;
  const { placements } = composition;
  const { passes } = record;
  const liveIndex = passes.length - 1;

  const svg = useRef(null);
  const base = useRef(null);
  const passGroups = useRef([]);
  const live = useRef([]);

  // Presence writes ink into the live pass and shows it directly.
  useEffect(
    () =>
      attend({
        svg: svg.current,
        placements,
        reach: composition.reach,
        ink: passes[liveIndex].ink,
        onInk: (i, v) => {
          const el = live.current[i];
          if (el) el.style.opacity = passOpacity(v);
        },
      }),
    [composition, record],
  );

  // Arrival: the ghost surfaces, then past visits return in order.
  useLayoutEffect(() => {
    if (prefersReducedMotion()) return undefined;
    const past = passGroups.current.slice(0, liveIndex).filter(Boolean);
    const tl = gsap.timeline();
    tl.fromTo(base.current, { opacity: 0 }, { opacity: 1, duration: 1.2, ease: 'sine.out' });
    if (past.length) {
      tl.fromTo(
        past,
        { opacity: 0 },
        { opacity: 1, duration: 0.7, ease: 'sine.out', stagger: Math.min(0.14, 1.6 / past.length) },
        0.5,
      );
    }
    return () => tl.kill();
  }, []);

  // Forgetting: newest first, back to the ghost, then nothing.
  useImperativeHandle(ref, () => ({
    release() {
      if (prefersReducedMotion()) return Promise.resolve();
      const all = [...passGroups.current.filter(Boolean)].reverse();
      return new Promise((resolve) => {
        gsap
          .timeline({ onComplete: resolve })
          .to(all, { opacity: 0, duration: 0.6, ease: 'sine.in', stagger: Math.min(0.08, 1 / all.length) })
          .to(base.current, { opacity: 0, duration: 0.6, ease: 'sine.in' }, '>-0.2');
      });
    },
  }));

  const chars = [...new Set(placements.map((p) => p.char))];

  return (
    <svg
      ref={svg}
      className="residue"
      viewBox={composition.viewBox}
      preserveAspectRatio={composition.align}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        {chars.map((c) => {
          const lf = letterforms[c];
          return lf.kind === 'fill' ? (
            <path key={c} id={`lf-${c}`} d={lf.d} fill="currentColor" />
          ) : (
            <path
              key={c}
              id={`lf-${c}`}
              d={lf.d}
              fill="none"
              stroke="currentColor"
              strokeWidth={PEN}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          );
        })}
      </defs>

      <g ref={base}>
        {placements.map((p, i) => (
          <use key={i} href={`#lf-${p.char}`} transform={place(p)} opacity={settled(record.settled[i]).toFixed(3)} />
        ))}
      </g>

      {passes.map((pass, k) => (
        <g key={`${pass.at}-${pass.seed}`} ref={(el) => (passGroups.current[k] = el)}>
          {placements.map((p, i) => (
            <use
              key={i}
              href={`#lf-${p.char}`}
              transform={place(p, retrace(pass.seed, i))}
              style={{ opacity: passOpacity(pass.ink[i]) }}
              ref={k === liveIndex ? (el) => (live.current[i] = el) : undefined}
            />
          ))}
        </g>
      ))}
    </svg>
  );
});

export default Residue;
