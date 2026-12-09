import * as THREE from 'three';
import { bend } from './bend.js';

/**
 * A 3 × 2 panel sheet of paper, simulated as one continuous subdivided
 * surface. Printed front and back are separate meshes offset by half the
 * paper thickness along the deformed surface normal, joined at the outline
 * by a thin edge ribbon so the stock reads as a physical thickness.
 *
 * The sheet is rebuilt on the CPU from its rest (flat) coordinates every
 * time a fold parameter changes, so the printed artwork stays continuous
 * across every crease: UVs never move, only the surface does.
 */

export const W = 3;
export const H = 2;
export const THICKNESS = 0.0022;

/** Fold lines, in the order they are made when folding the map away. */
export const FOLD_LINES = {
  A: { n: [-1, 0], p: 0.5, R0: 0.0045, Rs: 0.055 }, // left panel over the centre
  B: { n: [1, 0], p: 0.5, R0: 0.009, Rs: 0.055 },   // right panel over both
  C: { n: [0, -1], p: 0, R0: 0.021, Rs: 0.075 },     // bottom half up over the top
};

function axis(min, max, lines, coarse, fine, zone) {
  const v = [];
  for (let t = min; t <= max + 1e-9; t += coarse) v.push(t);
  for (const l of lines) for (let t = l - zone; t <= l + zone + 1e-9; t += fine) v.push(t);
  v.push(min, max, ...lines);
  v.sort((a, b) => a - b);
  const out = [];
  for (const t of v) {
    if (t < min - 1e-9 || t > max + 1e-9) continue;
    if (out.length && t - out[out.length - 1] < fine * 0.5) continue;
    out.push(t);
  }
  out[out.length - 1] = max;
  return Float32Array.from(out);
}

export class PaperSheet {
  constructor({ front, back, edge }) {
    this.xs = axis(-W / 2, W / 2, [-0.5, 0.5], 1 / 56, 0.0035, 0.11);
    this.ys = axis(-H / 2, H / 2, [0], 1 / 56, 0.0035, 0.13);
    const nx = (this.nx = this.xs.length);
    const ny = (this.ny = this.ys.length);
    const n = nx * ny;

    this.base = new Float32Array(n * 3);
    this.norm = new Float32Array(n * 3);
    this.folds = {
      A: { ...FOLD_LINES.A, theta: 0, kappa: 0 },
      B: { ...FOLD_LINES.B, theta: 0, kappa: 0 },
      C: { ...FOLD_LINES.C, theta: 0, kappa: 0 },
      curl: { n: [0.7071, -0.7071], p: 9, theta: 0, R0: 0.085, Rs: 0, kappa: 0 },
    };
    this.bbox = { minX: 0, maxX: 0, minY: 0, maxY: 0, maxZ: 0 };

    // Shared topology
    const index = [];
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
        index.push(a, b, d, a, d, c);
      }
    }
    const uvF = new Float32Array(n * 2);
    const uvB = new Float32Array(n * 2);
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        const u = (this.xs[i] + W / 2) / W;
        const v = (this.ys[j] + H / 2) / H;
        uvF[k * 2] = u; uvF[k * 2 + 1] = v;
        // The reverse is printed as seen from behind: mirror horizontally.
        uvB[k * 2] = 1 - u; uvB[k * 2 + 1] = v;
      }
    }

    const mk = (uv) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setIndex(index);
      return g;
    };
    this.frontGeo = mk(uvF);
    this.backGeo = mk(uvB);

    // Perimeter ribbon (paper edge)
    const per = [];
    for (let i = 0; i < nx; i++) per.push(i);
    for (let j = 1; j < ny; j++) per.push(j * nx + nx - 1);
    for (let i = nx - 2; i >= 0; i--) per.push((ny - 1) * nx + i);
    for (let j = ny - 2; j > 0; j--) per.push(j * nx);
    this.per = per;
    const m = per.length;
    const eg = new THREE.BufferGeometry();
    eg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    eg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(m * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const eIndex = [];
    for (let k = 0; k < m; k++) {
      const k2 = (k + 1) % m;
      const a = k * 2, b = k * 2 + 1, c = k2 * 2, d = k2 * 2 + 1;
      eIndex.push(a, c, b, b, c, d);
    }
    eg.setIndex(eIndex);
    this.edgeGeo = eg;

    this.group = new THREE.Group();
    this.front = new THREE.Mesh(this.frontGeo, front);
    this.back = new THREE.Mesh(this.backGeo, back);
    this.edge = new THREE.Mesh(this.edgeGeo, edge);
    for (const mesh of [this.front, this.back, this.edge]) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
    this._o = { s: 0, z: 0 };
    this._p = new Float32Array(3);
    this.update();
  }

  /** Deform a rest-space point through every active fold. */
  deform(x, y, out) {
    let z = 0;
    const o = this._o;
    const F = this.folds;
    for (const key of ['A', 'B', 'C', 'curl']) {
      const f = F[key];
      if (f.theta === 0 && f.kappa === 0) continue;
      const nX = f.n[0], nY = f.n[1];
      const s = x * nX + y * nY;
      if (s <= f.p) continue;
      const R = f.R0 + f.Rs * Math.sin(f.theta);
      bend(s, z, f.p, f.theta, R, f.kappa, o);
      const ds = o.s - s;
      x += nX * ds;
      y += nY * ds;
      z = o.z;
    }
    out[0] = x; out[1] = y; out[2] = z;
    return out;
  }

  update() {
    const { xs, ys, nx, ny, base, norm } = this;
    const p = this._p;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, maxZ = 0;
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const k = (j * nx + i) * 3;
        this.deform(xs[i], ys[j], p);
        base[k] = p[0]; base[k + 1] = p[1]; base[k + 2] = p[2];
        if (p[0] < minX) minX = p[0];
        if (p[0] > maxX) maxX = p[0];
        if (p[1] < minY) minY = p[1];
        if (p[1] > maxY) maxY = p[1];
        if (p[2] > maxZ) maxZ = p[2];
      }
    }
    Object.assign(this.bbox, { minX, maxX, minY, maxY, maxZ });

    // Normals from central differences across the grid.
    for (let j = 0; j < ny; j++) {
      const j0 = Math.max(0, j - 1), j1 = Math.min(ny - 1, j + 1);
      for (let i = 0; i < nx; i++) {
        const i0 = Math.max(0, i - 1), i1 = Math.min(nx - 1, i + 1);
        const a = (j * nx + i0) * 3, b = (j * nx + i1) * 3;
        const c = (j0 * nx + i) * 3, d = (j1 * nx + i) * 3;
        const ux = base[b] - base[a], uy = base[b + 1] - base[a + 1], uz = base[b + 2] - base[a + 2];
        const vx = base[d] - base[c], vy = base[d + 1] - base[c + 1], vz = base[d + 2] - base[c + 2];
        let nX = uy * vz - uz * vy, nY = uz * vx - ux * vz, nZ = ux * vy - uy * vx;
        const l = Math.hypot(nX, nY, nZ) || 1;
        const k = (j * nx + i) * 3;
        norm[k] = nX / l; norm[k + 1] = nY / l; norm[k + 2] = nZ / l;
      }
    }

    const h = THICKNESS / 2;
    const fp = this.frontGeo.attributes.position.array;
    const bp = this.backGeo.attributes.position.array;
    for (let k = 0; k < base.length; k++) {
      fp[k] = base[k] + norm[k] * h;
      bp[k] = base[k] - norm[k] * h;
    }
    this.frontGeo.attributes.normal.array.set(norm);
    this.backGeo.attributes.normal.array.set(norm);
    this.frontGeo.attributes.position.needsUpdate = true;
    this.frontGeo.attributes.normal.needsUpdate = true;
    this.backGeo.attributes.position.needsUpdate = true;
    this.backGeo.attributes.normal.needsUpdate = true;

    // Edge ribbon
    const per = this.per, m = per.length;
    const ep = this.edgeGeo.attributes.position.array;
    const en = this.edgeGeo.attributes.normal.array;
    for (let q = 0; q < m; q++) {
      const k = per[q] * 3;
      const kp = per[(q + m - 1) % m] * 3, kn = per[(q + 1) % m] * 3;
      const tx = base[kn] - base[kp], ty = base[kn + 1] - base[kp + 1], tz = base[kn + 2] - base[kp + 2];
      const nX = norm[k], nY = norm[k + 1], nZ = norm[k + 2];
      let ox = ty * nZ - tz * nY, oy = tz * nX - tx * nZ, oz = tx * nY - ty * nX;
      const l = Math.hypot(ox, oy, oz) || 1;
      ox /= l; oy /= l; oz /= l;
      const e = q * 6;
      ep[e] = base[k] + nX * h; ep[e + 1] = base[k + 1] + nY * h; ep[e + 2] = base[k + 2] + nZ * h;
      ep[e + 3] = base[k] - nX * h; ep[e + 4] = base[k + 1] - nY * h; ep[e + 5] = base[k + 2] - nZ * h;
      en[e] = en[e + 3] = ox; en[e + 1] = en[e + 4] = oy; en[e + 2] = en[e + 5] = oz;
    }
    this.edgeGeo.attributes.position.needsUpdate = true;
    this.edgeGeo.attributes.normal.needsUpdate = true;
  }

  /** World-ish (group-local) position of a printed point on the front face. */
  surfacePoint(x, y, out = new THREE.Vector3()) {
    const p = this.deform(x, y, [0, 0, 0]);
    const e = 0.002;
    const a = this.deform(x + e, y, [0, 0, 0]);
    const b = this.deform(x, y + e, [0, 0, 0]);
    const ux = a[0] - p[0], uy = a[1] - p[1], uz = a[2] - p[2];
    const vx = b[0] - p[0], vy = b[1] - p[1], vz = b[2] - p[2];
    const nX = uy * vz - uz * vy, nY = uz * vx - ux * vz, nZ = ux * vy - uy * vx;
    const l = Math.hypot(nX, nY, nZ) || 1;
    const h = THICKNESS / 2 + 0.0005;
    return out.set(p[0] + (nX / l) * h, p[1] + (nY / l) * h, p[2] + (nZ / l) * h);
  }
}
