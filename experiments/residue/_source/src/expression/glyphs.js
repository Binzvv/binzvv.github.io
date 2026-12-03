/*
 * EXPRESSION — PLACEHOLDER LETTERING.
 *
 * Rough single-line skeletons standing in for authored artwork. They exist
 * only to establish behaviour. Replace this file; nothing else needs to
 * change as long as the exports keep their shape:
 *
 *   letterforms[char] = { width, d, kind }
 *     width  advance in letter units (cap height is always 140)
 *     d      SVG path data in a 0..width × 0..140 box
 *     kind   'stroke' (centre line, drawn with a pen width) or
 *            'fill'   (closed outlines, e.g. traced brush lettering)
 *
 * For authored artwork: one filled path per letter, cap height scaled to
 * 140, set kind to 'fill', PLACEHOLDER to false, and bump the signature
 * so stored ink from the placeholder is not carried over.
 */

export const PLACEHOLDER = true;
export const signature = 'placeholder-01';
export const sequence = 'DIFFICULTTOFORGET';

// Centre-line skeletons, deliberately imprecise. [x, y] in letter units.
const skeletons = {
  D: { width: 100, strokes: [[[12, 2], [10, 70], [13, 139]], [[9, 4], [58, 6], [91, 46], [90, 98], [58, 134], [11, 137]]] },
  I: { width: 30, strokes: [[[16, 0], [13, 72], [15, 140]]] },
  F: { width: 88, strokes: [[[13, 1], [11, 74], [14, 140]], [[10, 3], [52, 0], [86, 4]], [[12, 70], [44, 66], [68, 69]]] },
  C: { width: 96, strokes: [[[91, 24], [66, 3], [30, 7], [8, 56], [14, 112], [48, 139], [92, 120]]] },
  U: { width: 96, strokes: [[[9, 1], [7, 62], [12, 112], [42, 139], [74, 128], [89, 86], [88, 0]]] },
  L: { width: 84, strokes: [[[13, 0], [11, 72], [10, 138], [46, 140], [82, 136]]] },
  T: { width: 96, strokes: [[[2, 6], [50, 1], [95, 4]], [[47, 4], [50, 74], [48, 140]]] },
  O: { width: 100, strokes: [[[54, 2], [20, 16], [5, 70], [22, 126], [58, 140], [91, 108], [97, 52], [76, 10], [46, 4]]] },
  R: { width: 92, strokes: [[[12, 140], [11, 70], [13, 1]], [[11, 3], [60, 2], [86, 30], [76, 62], [14, 72]], [[42, 70], [66, 104], [90, 140]]] },
  G: { width: 98, strokes: [[[92, 26], [64, 2], [26, 10], [6, 66], [20, 122], [56, 140], [90, 124], [93, 82], [54, 80]]] },
  E: { width: 90, strokes: [[[86, 4], [44, 0], [12, 2], [10, 70], [12, 137], [50, 140], [88, 136]], [[12, 68], [46, 64], [72, 67]]] },
};

// Catmull-Rom through the points, as cubic Béziers: a pen, not a ruler.
function stroke(points) {
  const f = (n) => n.toFixed(1);
  if (points.length === 2) return `M${f(points[0][0])} ${f(points[0][1])}L${f(points[1][0])} ${f(points[1][1])}`;
  let d = `M${f(points[0][0])} ${f(points[0][1])}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d;
}

export const letterforms = Object.fromEntries(
  Object.entries(skeletons).map(([char, { width, strokes }]) => [
    char,
    { width, kind: 'stroke', d: strokes.map(stroke).join('') },
  ]),
);
