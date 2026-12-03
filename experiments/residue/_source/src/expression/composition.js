/*
 * EXPRESSION — composition. Hand-placed, not computed.
 *
 * DIFFICULT falls across the top half as one broken diagonal; TO and FOR
 * sit under the horizon; GET steps down and runs off the right edge.
 * The bottom-left is left open for the ledger.
 *
 * Each placement: [x, y, scale, rotation°] in viewBox units, in the order
 * of `sequence` (D I F F I C U L T  T O  F O R  G E T).
 */
import { letterforms, sequence } from './glyphs.js';

const CAP = 140;

const landscape = {
  viewBox: [0, 0, 1600, 1000],
  align: 'xMidYMid slice',
  reach: 240, // how far attention carries, in viewBox units
  marks: [
    [-40, 10, 1.85, -5], [178, 34, 1.85, 3], [262, 18, 1.85, -2], [440, 70, 1.85, 5], [640, 94, 1.85, -3],
    [724, 118, 1.85, 2], [925, 152, 1.85, -4], [1122, 136, 1.85, 3], [1316, 178, 2.05, -2],
    [64, 548, 2.0, 4], [268, 566, 2.0, -3],
    [806, 532, 1.9, -4], [985, 556, 1.9, 2], [1188, 536, 1.9, -2],
    [1052, 768, 2.0, 3], [1268, 798, 2.0, -3], [1452, 758, 2.15, 6],
  ],
};

const portrait = {
  viewBox: [0, 0, 1000, 1600],
  align: 'xMinYMid slice', // crop from the right: the word always starts on screen
  reach: 210,
  marks: [
    [-30, 60, 1.7, -5], [156, 92, 1.7, 3], [236, 70, 1.7, -2], [400, 122, 1.7, 5], [576, 152, 1.7, -3],
    [96, 420, 1.7, 2], [278, 452, 1.7, -4], [468, 438, 1.7, 3], [640, 488, 1.8, -2],
    [36, 852, 1.8, 4], [226, 872, 1.8, -3],
    [520, 842, 1.6, -4], [668, 866, 1.6, 2], [836, 846, 1.6, -2],
    [372, 1150, 1.9, 3], [574, 1180, 1.9, -3], [770, 1140, 2.0, 6],
  ],
};

function resolve({ viewBox, align, reach, marks }) {
  const placements = marks.map(([x, y, s, r], i) => {
    const char = sequence[i];
    const w = letterforms[char].width;
    return { char, x, y, s, r, w, cx: x + (w * s) / 2, cy: y + (CAP * s) / 2 };
  });
  return { viewBox: viewBox.join(' '), align, reach, placements };
}

export const compositions = { landscape: resolve(landscape), portrait: resolve(portrait) };
export { CAP };
