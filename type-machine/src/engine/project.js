// Sequence data + project schema.
// A project is plain JSON: it is what gets autosaved, saved locally and
// imported/exported. Everything the engine needs is derived from it.

import { CORE } from './colors.js';

export const PROJECT_VERSION = 1;
export const DEFAULT_FONT = 'Inter Tight';

export const FORMATS = {
  mobile: { id: 'mobile', label: '9:16', name: 'Mobile', width: 1080, height: 1920 },
  desktop: { id: 'desktop', label: '16:9', name: 'Desktop', width: 1920, height: 1080 },
};

export const PRESETS = ['slam', 'stretch', 'shift', 'punch', 'slide', 'repeat', 'cut'];
export const PRESET_INFO = {
  slam: 'Oversized type snaps into position',
  stretch: 'Horizontal / vertical distortion',
  shift: 'Character ticker between words — reference motion',
  punch: 'Rapid aggressive scaling',
  slide: 'Lines enter and exit across the canvas',
  repeat: 'Rhythmic duplication across the canvas',
  cut: 'Instant cuts between words and colours',
};

let idCounter = 0;
export const uid = () => Date.now().toString(36) + (idCounter++).toString(36) + Math.random().toString(36).slice(2, 6);

export function defaultTypo() {
  return {
    font: DEFAULT_FONT,
    weight: 700,
    size: 100, // % of auto-fit size (fit on) or px at canvas resolution / 4 (fit off)
    tracking: -7, // % of em
    lineHeight: 85, // % of em
    scaleX: 100,
    scaleY: 100,
    align: 'center',
    fit: true,
    autoBreak: true,
    uppercase: true,
  };
}

export function defaultMotion() {
  return {
    inDur: 0.35,
    hold: 0.9,
    outDur: 0.25,
    speed: 1,
    intensity: 60,
    ease: 'expo',
    direction: 'left',
    entry: 'animate',
    exit: 'animate',
  };
}

export function defaultFormatOverride() {
  return { text: '', offsetX: 0, offsetY: 0, size: 100 };
}

export function makeSequence(partial = {}) {
  return {
    id: uid(),
    text: 'NEW WORDS',
    preset: 'slam',
    ...partial,
    typo: { ...defaultTypo(), ...(partial.typo || {}) },
    motion: { ...defaultMotion(), ...(partial.motion || {}) },
    colors: { fg: CORE.volt, bg: CORE.black, invert: false, ...(partial.colors || {}) },
    formats: {
      mobile: { ...defaultFormatOverride(), ...((partial.formats || {}).mobile || {}) },
      desktop: { ...defaultFormatOverride(), ...((partial.formats || {}).desktop || {}) },
    },
  };
}

export function demoProject() {
  return {
    version: PROJECT_VERSION,
    name: 'Untitled campaign',
    format: 'mobile',
    fps: 30,
    gap: 0,
    cycle: { mode: 'off', beat: 0.5 },
    fonts: [],
    layers: [], // reserved for PNG / SVG artwork (not implemented yet)
    sequences: [
      makeSequence({
        text: 'HEY DOOM', preset: 'slam',
        colors: { fg: CORE.volt, bg: CORE.black },
        motion: { inDur: 0.3, hold: 1.0, outDur: 0.2, intensity: 70, ease: 'power4', exit: 'cut' },
      }),
      makeSequence({
        text: 'NO RULES', preset: 'stretch',
        colors: { fg: CORE.black, bg: CORE.orange },
        motion: { inDur: 0.45, hold: 0.9, outDur: 0.3, intensity: 65, ease: 'expo' },
      }),
      makeSequence({
        text: 'NO PARTICULAR ORDER', preset: 'shift',
        colors: { fg: CORE.orange, bg: CORE.black },
        motion: { inDur: 0.22, hold: 1.1, outDur: 0.12, intensity: 60, ease: 'none' },
      }),
      makeSequence({
        text: 'BLANKO®', preset: 'punch',
        colors: { fg: CORE.black, bg: CORE.volt },
        motion: { inDur: 0.3, hold: 1.2, outDur: 0.35, intensity: 70, ease: 'expo' },
      }),
    ],
  };
}

export function seqDuration(seq) {
  const m = seq.motion;
  const i = m.entry === 'cut' ? 0 : m.inDur;
  const o = m.exit === 'cut' ? 0 : m.outDur;
  return Math.max(0.1, (i + m.hold + o) / Math.max(0.1, m.speed));
}

export function totalDuration(project) {
  const seqs = project.sequences;
  if (!seqs.length) return 1;
  return seqs.reduce((a, s) => a + seqDuration(s), 0) + project.gap * seqs.length;
}

// Upgrade / sanitise anything loaded from storage or imported JSON.
export function normalizeProject(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.sequences)) throw new Error('Not a TYPE MACHINE project');
  const base = demoProject();
  const p = {
    ...base,
    ...raw,
    version: PROJECT_VERSION,
    format: FORMATS[raw.format] ? raw.format : 'mobile',
    fps: raw.fps === 60 ? 60 : 30,
    gap: Number.isFinite(raw.gap) ? raw.gap : 0,
    cycle: { ...base.cycle, ...(raw.cycle || {}) },
    fonts: Array.isArray(raw.fonts) ? raw.fonts.filter((f) => f && f.family && f.data) : [],
    layers: Array.isArray(raw.layers) ? raw.layers : [],
  };
  p.sequences = raw.sequences.map((s) => makeSequence({ ...s, id: s.id || uid() }));
  return p;
}
