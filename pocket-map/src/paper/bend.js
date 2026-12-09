/**
 * Cylindrical bend of a sheet about a straight fold line.
 *
 * Working in a 2D cross-section: `s` is the in-plane coordinate measured
 * along the fold normal, `h` the height of the point above the sheet's
 * base plane (non-zero for layers already stacked by earlier folds).
 *
 * Material past the fold line (s > p) wraps round a cylinder of radius R
 * for an arc of length θR, then continues as a flap. The flap is not rigid:
 * it carries a constant curvature κ (the "flex") so the free edge can lag
 * behind or lead the crease, as real paper does when moved through air.
 *
 * Layers at height h follow the same curve, offset along its normal —
 * inner layers take a tighter radius, so a folded stack nests instead of
 * intersecting.
 */
export function bend(s, h, p, theta, R, kappa, out) {
  const d = s - p;
  if (d <= 0) {
    out.s = s;
    out.z = h;
    return;
  }
  const arc = theta * R;
  let bs, bz, a;
  if (d <= arc) {
    const phi = d / R;
    bs = p + R * Math.sin(phi);
    bz = R - R * Math.cos(phi);
    a = phi;
  } else {
    const st = Math.sin(theta);
    const ct = Math.cos(theta);
    bs = p + R * st;
    bz = R - R * ct;
    const e = d - arc;
    if (Math.abs(kappa) < 1e-5) {
      bs += e * ct;
      bz += e * st;
      a = theta;
    } else {
      a = theta + kappa * e;
      bs += (Math.sin(a) - st) / kappa;
      bz += (ct - Math.cos(a)) / kappa;
    }
  }
  out.s = bs - h * Math.sin(a);
  out.z = bz + h * Math.cos(a);
}
