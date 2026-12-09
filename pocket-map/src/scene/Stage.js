import * as THREE from 'three';
import gsap from 'gsap';
import { PaperSheet, W, H } from '../paper/PaperSheet.js';

const PI = Math.PI;
/** Creases never relax completely: the opened sheet keeps a little memory. */
const REST_OPEN = { A: 0.024, B: 0.018, C: 0.032 };
const ORDER_FOLD = ['A', 'B', 'C'];
const ORDER_UNFOLD = ['C', 'B', 'A'];
const FOV = 26;
const ZOOM_MIN = 1;
const ZOOM_MAX = 3.4;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt));
const smooth = (t) => t * t * (3 - 2 * t);

/** Second-order follower: gives each crease mass, momentum and resistance. */
class Hinge {
  constructor(v) {
    this.x = v;
    this.v = 0;
    this.k = 0; // smoothed flex
  }
  step(target, dt) {
    const stiffness = 150;
    const damping = 2 * 0.74 * Math.sqrt(stiffness);
    let a = stiffness * (target - this.x) - damping * this.v;
    // Crease memory: the fold resists leaving its closed position, then lets go,
    // and draws the paper back in during the last few degrees of closing.
    a += 70 * Math.exp(-(PI - this.x) / 0.07);
    this.v += a * dt;
    this.x += this.v * dt;
    // Contact with the stack (π) or the table (0): real impacts bounce, small ones rest.
    if (this.x > PI) { this.x = PI; if (this.v > 0) this.v = this.v > 0.6 ? -this.v * 0.18 : 0; }
    if (this.x < 0) { this.x = 0; if (this.v < 0) this.v = this.v < -0.6 ? -this.v * 0.25 : 0; }
  }
}

export class Stage {
  constructor(container, { faces, landmarks, overlay, onState, onSelect, onZoom }) {
    this.container = container;
    this.landmarks = landmarks; // [{ id, x, y }]
    this.overlay = overlay;     // { pin, hover, card } DOM nodes
    this.onState = onState || (() => {});
    this.onSelect = onSelect || (() => {});
    this.onZoom = onZoom || (() => {});

    const renderer = (this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setClearColor(0x0c0c0d, 1);
    container.appendChild(renderer.domElement);

    const scene = (this.scene = new THREE.Scene());
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 60);

    // Light: one soft key from upper left, a broad fill. Monochrome throughout.
    const key = new THREE.DirectionalLight(0xffffff, 2.3);
    key.position.set(-2.6, 3.4, 7.5);
    key.castShadow = true;
    const isSmall = Math.min(window.innerWidth, window.innerHeight) < 700;
    key.shadow.mapSize.set(isSmall ? 2048 : 4096, isSmall ? 2048 : 4096);
    Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 2.0, bottom: -2.0, near: 2, far: 16 });
    key.shadow.bias = -0.00035;
    key.shadow.normalBias = 0.0025;
    key.shadow.radius = 4;
    scene.add(key, key.target);
    this.key = key;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3a3a, 1.55));

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.42, color: 0x000000 }));
    ground.position.z = -0.004;
    ground.receiveShadow = true;
    scene.add(ground);

    const anisotropy = renderer.capabilities.getMaxAnisotropy();
    this.anisotropy = anisotropy;
    const grain = makeGrainNormal();
    const paper = { roughness: 0.88, metalness: 0, normalMap: grain, normalScale: new THREE.Vector2(0.22, 0.22) };
    this.matFront = new THREE.MeshStandardMaterial({ ...paper, side: THREE.FrontSide });
    this.matBack = new THREE.MeshStandardMaterial({ ...paper, side: THREE.BackSide });
    this.matEdge = new THREE.MeshStandardMaterial({ color: 0x4a4a4e, roughness: 1, side: THREE.DoubleSide });
    this.setFaces(faces);

    this.sheet = new PaperSheet({ front: this.matFront, back: this.matBack, edge: this.matEdge });
    scene.add(this.sheet.group);

    // Fold state
    this.target = { A: PI, B: PI, C: PI, lift: 0, hover: 0 };
    this.hinges = { A: new Hinge(PI), B: new Hinge(PI), C: new Hinge(PI) };
    this.lift = 0;
    this.curl = { amt: 0, target: 0, n: [0.7071, -0.7071], s0: 0 };
    this.state = 'folded';
    this.timeline = null;

    // View (user zoom / pan applies only when open)
    this.view = { zoom: 1, panX: 0, panY: 0 };
    this.cam = { x: 0, y: 0.5, dist: 6, tilt: 0.22, zoom: 1 };
    this.panVel = { x: 0, y: 0 };
    this.pointer = { x: 0, y: 0, inside: false, ndc: new THREE.Vector2(), sheet: null };
    this.drag = null;
    this.pinch = null;
    this.hoverId = null;
    this.selectedId = null;
    this.debug = { freeze: false };

    this._raycaster = new THREE.Raycaster();
    this._plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this._v = new THREE.Vector3();
    this._lastKey = '';

    this.resize();
    this._ro = new ResizeObserver(() => this.resize());
    this._ro.observe(container);
    this.bindEvents();
    this._t = performance.now();
    this._raf = requestAnimationFrame(this.tick);
    this.snapCamera();
  }

  /* ---------------------------------------------------------------- */
  setFaces({ front, back }) {
    const mk = (canvas) => {
      const t = new THREE.CanvasTexture(canvas);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = this.anisotropy;
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      return t;
    };
    this.matFront.map?.dispose();
    this.matBack.map?.dispose();
    this.matFront.map = mk(front);
    this.matBack.map = mk(back);
    this.matFront.needsUpdate = this.matBack.needsUpdate = true;
  }

  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.w = w; this.h = h;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = w + 'px';
    this.renderer.domElement.style.height = h + 'px';
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Camera distance at which a rect of size rw × rh fills `fill` of the view. */
  fitDistance(rw, rh, fill) {
    const t = Math.tan((FOV * PI) / 360);
    const dh = rh / (2 * t * fill);
    const dw = rw / (2 * t * this.camera.aspect * fill);
    return Math.max(dh, dw);
  }

  get openness() {
    const h = this.hinges;
    return 1 - (h.A.x + h.B.x + h.C.x) / (3 * PI);
  }

  /* ---------------------------------------------------------------- */
  /* Choreography                                                      */
  /* ---------------------------------------------------------------- */

  unfold() {
    if (this.state === 'open' || this.state === 'unfolding') return;
    this.setState('unfolding');
    this.timeline?.kill();
    const T = this.target;
    const tl = gsap.timeline({ onComplete: () => (this._awaitRest = 'open') });
    tl.to(T, { lift: 1, duration: 0.55, ease: 'power2.out' }, 0);
    let at = 0.18;
    for (const k of ORDER_UNFOLD) {
      const dist = Math.abs(T[k] - REST_OPEN[k]) / PI;
      const dur = 0.25 + 0.95 * dist;
      tl.to(T, { [k]: REST_OPEN[k], duration: dur, ease: 'power2.inOut' }, at);
      at += dur * 0.82;
    }
    tl.to(T, { lift: 0, duration: 0.9, ease: 'power2.inOut' }, Math.max(0.6, at - 0.45));
    this.timeline = tl;
  }

  fold() {
    if (this.state === 'folded' || this.state === 'folding') return;
    this.select(null);
    this.setState('folding');
    this.timeline?.kill();
    const T = this.target;
    const tl = gsap.timeline({ onComplete: () => (this._awaitRest = 'folded') });
    // First put the map back to its natural framing, then fold.
    const needsReset = Math.abs(this.view.zoom - 1) > 0.01 || Math.hypot(this.view.panX, this.view.panY) > 0.01;
    let at = 0;
    if (needsReset) {
      tl.to(this.view, { zoom: 1, panX: 0, panY: 0, duration: 0.7, ease: 'power3.inOut' }, 0);
      at = 0.55;
    }
    tl.to(T, { lift: 1, duration: 0.5, ease: 'power2.out' }, at);
    at += 0.12;
    for (const k of ORDER_FOLD) {
      const dist = Math.abs(PI - T[k]) / PI;
      const dur = 0.25 + 0.9 * dist;
      tl.to(T, { [k]: PI, duration: dur, ease: 'power2.inOut' }, at);
      at += dur * 0.86;
    }
    tl.to(T, { lift: 0, duration: 0.8, ease: 'power2.inOut' }, at - 0.2);
    this.timeline = tl;
  }

  toggle() {
    if (this.state === 'folded' || this.state === 'folding') this.unfold();
    else this.fold();
  }

  setState(s) {
    if (this.state === s) return;
    this.state = s;
    this.onState(s);
  }

  /* ---------------------------------------------------------------- */
  /* View                                                              */
  /* ---------------------------------------------------------------- */

  zoomBy(f, sx = this.w / 2, sy = this.h / 2) {
    if (this.state !== 'open') return;
    const before = this.screenToPlane(sx, sy, true);
    const z0 = this.view.zoom;
    const z1 = clamp(z0 * f, ZOOM_MIN, ZOOM_MAX);
    if (z1 === z0) return;
    this.view.zoom = z1;
    if (before) {
      // Keep the paper under the cursor fixed while the camera moves in.
      const base = this.baseFrame();
      const cx = base.x + this.view.panX, cy = base.y + this.view.panY;
      const k = 1 - z0 / z1;
      this.view.panX += (before.x - cx) * k;
      this.view.panY += (before.y - cy) * k;
    }
    this.clampPan();
    this.onZoom(this.view.zoom);
  }

  resetView() {
    gsap.to(this.view, { zoom: 1, panX: 0, panY: 0, duration: 0.7, ease: 'power3.inOut', onUpdate: () => this.onZoom(this.view.zoom) });
  }

  clampPan() {
    const z = this.view.zoom;
    const lx = (W / 2) * (1 - 1 / z) + 0.12 * (z - 1);
    const ly = (H / 2) * (1 - 1 / z) + 0.12 * (z - 1);
    this.view.panX = clamp(this.view.panX, -lx, lx);
    this.view.panY = clamp(this.view.panY, -ly, ly);
  }

  baseFrame() {
    const b = this.sheet.bbox;
    return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2, w: b.maxX - b.minX, h: b.maxY - b.minY };
  }

  targetCamera() {
    const f = this.baseFrame();
    const open = this.openness;
    const fullDist = this.fitDistance(W, H, this.w < 700 ? 0.92 : 0.8);
    // Physical scale is kept: the camera eases in a little when the map is
    // folded so the packet has presence, but never rescales the paper itself.
    const dist = fullDist * (0.78 + 0.22 * smooth(clamp(open * 1.15, 0, 1)));
    const isOpen = this.state === 'open' || (this.state === 'folding' && open > 0.97);
    const zoom = isOpen ? this.view.zoom : 1;
    const px = isOpen ? this.view.panX : 0;
    const py = isOpen ? this.view.panY : 0;
    const tilt = 0.05 + 0.2 * (1 - smooth(clamp(open, 0, 1))) - 0.02 * (zoom - 1);
    return { x: f.x + px, y: f.y + py, dist: dist / zoom, tilt: Math.max(0.0, tilt) };
  }

  snapCamera() {
    Object.assign(this.cam, this.targetCamera());
    this.applyCamera();
  }

  applyCamera() {
    const { x, y, dist, tilt } = this.cam;
    const par = this.state === 'folded' ? this.parallax || { x: 0, y: 0 } : { x: 0, y: 0 };
    const ty = tilt + par.y * 0.03;
    const tx = par.x * 0.03;
    this.camera.position.set(x + Math.sin(tx) * dist, y - Math.sin(ty) * dist, Math.cos(ty) * Math.cos(tx) * dist);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(x, y, 0);
  }

  /* ---------------------------------------------------------------- */
  /* Frame loop                                                        */
  /* ---------------------------------------------------------------- */

  tick = (now) => {
    this._raf = requestAnimationFrame(this.tick);
    let dt = clamp((now - this._t) / 1000, 0, 0.05);
    this._t = now;
    if (this.debug.freeze || this.debug.manual) dt = 0;
    this.simulate(dt);
  };

  /** Deterministic stepping for capture and tests: advances choreography and physics. */
  advance(seconds, fps = 60) {
    this.debug.manual = true;
    const n = Math.round(seconds * fps);
    for (let i = 0; i < n; i++) {
      if (this.timeline) {
        this.timeline.pause();
        this.timeline.time(Math.min(this.timeline.duration(), this.timeline.time() + 1 / fps));
      }
      this.simulate(1 / fps, i < n - 1);
    }
  }

  simulate(dt, skipRender = false) {

    // Hinges, integrated in small fixed steps for stability
    const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) for (const k of ORDER_FOLD) this.hinges[k].step(this.target[k], h);

    const F = this.sheet.folds;
    for (const k of ORDER_FOLD) {
      const hg = this.hinges[k];
      const L = 1;
      const lo = (-hg.x / L) * 0.9, hi = ((PI - hg.x) / L) * 0.9;
      const kTarget = clamp(-hg.v * 0.12, lo, hi);
      hg.k = damp(hg.k, kTarget, 18, dt);
      hg.k = clamp(hg.k, lo, hi);
      F[k].theta = hg.x;
      F[k].kappa = Math.abs(hg.k) < 1e-4 ? 0 : hg.k;
    }

    // Corner lift under the cursor when the map is open
    const c = this.curl;
    c.amt = damp(c.amt, this.state === 'open' && !this.drag && this.view.zoom < 1.25 ? c.target : 0, 9, dt);
    if (c.amt > 0.002) {
      const corner = c.corner;
      const n = c.n;
      const sCorner = corner[0] * n[0] + corner[1] * n[1];
      F.curl.n = n;
      F.curl.p = sCorner - (0.07 + 0.2 * c.amt);
      F.curl.theta = 1.85 * c.amt;
    } else {
      F.curl.theta = 0;
      F.curl.p = 99;
    }

    // Lift: the packet is picked up off the table while it is being handled
    const liftT = Math.max(this.target.lift, this.target.hover * 0.22);
    this.lift = damp(this.lift, liftT, 6, dt);
    const g = this.sheet.group;
    g.position.z = this.lift * 0.12;
    g.rotation.x = -this.lift * 0.045;
    g.rotation.y = this.lift * 0.02;

    const key = `${F.A.theta.toFixed(5)}${F.B.theta.toFixed(5)}${F.C.theta.toFixed(5)}${F.A.kappa.toFixed(4)}${F.B.kappa.toFixed(4)}${F.C.kappa.toFixed(4)}${F.curl.theta.toFixed(4)}${F.curl.p.toFixed(4)}`;
    if (key !== this._lastKey) {
      this.sheet.update();
      this._lastKey = key;
      this._boundsDirty = true;
    }

    // Settle detection
    if (this._awaitRest) {
      const still = ORDER_FOLD.every((k) => Math.abs(this.hinges[k].v) < 0.03 && Math.abs(this.hinges[k].x - this.target[k]) < 0.01);
      if (still && this.lift < 0.05) {
        this.setState(this._awaitRest);
        this._awaitRest = null;
      }
    }

    // Pan inertia
    if (!this.drag && (Math.abs(this.panVel.x) > 1e-4 || Math.abs(this.panVel.y) > 1e-4)) {
      this.view.panX += this.panVel.x * dt;
      this.view.panY += this.panVel.y * dt;
      this.panVel.x *= Math.exp(-dt * 5.5);
      this.panVel.y *= Math.exp(-dt * 5.5);
      this.clampPan();
    }

    // Parallax on the folded packet
    if (this.state === 'folded') {
      const tp = this.pointer.inside ? { x: (this.pointer.x / this.w - 0.5) * 2, y: (this.pointer.y / this.h - 0.5) * 2 } : { x: 0, y: 0 };
      this.parallax = this.parallax || { x: 0, y: 0 };
      this.parallax.x = damp(this.parallax.x, tp.x, 3, dt);
      this.parallax.y = damp(this.parallax.y, tp.y, 3, dt);
    }

    const tc = this.targetCamera();
    const userDriven = this.state === 'open';
    const lam = userDriven ? 14 : 3.2;
    this.cam.x = damp(this.cam.x, tc.x, lam, dt);
    this.cam.y = damp(this.cam.y, tc.y, lam, dt);
    this.cam.dist = damp(this.cam.dist, tc.dist, userDriven ? 12 : 2.6, dt);
    this.cam.tilt = damp(this.cam.tilt, tc.tilt, 3, dt);
    this.applyCamera();

    // Keep the shadow frustum on the paper
    this.key.position.set(this.cam.x - 2.6, this.cam.y + 3.4, 7.5);
    this.key.target.position.set(this.cam.x, this.cam.y, 0);

    if (skipRender) return;
    this.renderer.render(this.scene, this.camera);
    this.updateOverlay();
  }

  /* ---------------------------------------------------------------- */
  /* Overlay (pins, cards)                                             */
  /* ---------------------------------------------------------------- */

  project(x, y) {
    const p = this.sheet.surfacePoint(x, y, this._v);
    this.sheet.group.localToWorld(p);
    p.project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.w, y: (-p.y * 0.5 + 0.5) * this.h };
  }

  updateOverlay() {
    const o = this.overlay;
    if (!o) return;
    const show = this.state === 'open';
    const place = (el, id) => {
      if (!el) return;
      const lm = id && this.landmarks.find((l) => l.id === id);
      if (!lm || !show) {
        el.dataset.visible = 'false';
        return;
      }
      const s = this.project(lm.x, lm.y);
      el.dataset.visible = 'true';
      el.style.setProperty('--x', `${s.x.toFixed(1)}px`);
      el.style.setProperty('--y', `${s.y.toFixed(1)}px`);
      const a = el === o.card && el.firstElementChild;
      if (a) {
        // Keep the card inside the viewport, preferring to sit above the pin.
        const cw = a.offsetWidth, ch = a.offsetHeight;
        const left = clamp(s.x - cw / 2, 12, Math.max(12, this.w - cw - 12));
        el.style.setProperty('--dx', `${(left - s.x).toFixed(1)}px`);
        el.dataset.below = s.y - ch - 48 < 12 ? 'true' : 'false';
      }
    };
    place(o.hover, this.hoverId !== this.selectedId ? this.hoverId : null);
    place(o.pin, this.selectedId);
    place(o.card, this.selectedId);
  }

  select(id) {
    if (this.selectedId === id) return;
    this.selectedId = id;
    this.onSelect(id);
  }

  /* ---------------------------------------------------------------- */
  /* Input                                                             */
  /* ---------------------------------------------------------------- */

  screenToPlane(sx, sy, ignoreGroup = false) {
    const ndc = new THREE.Vector2((sx / this.w) * 2 - 1, -(sy / this.h) * 2 + 1);
    this._raycaster.setFromCamera(ndc, this.camera);
    const p = new THREE.Vector3();
    if (!this._raycaster.ray.intersectPlane(this._plane, p)) return null;
    if (!ignoreGroup) this.sheet.group.worldToLocal(p);
    return p;
  }

  hitSheet(sx, sy) {
    const ndc = new THREE.Vector2((sx / this.w) * 2 - 1, -(sy / this.h) * 2 + 1);
    this._raycaster.setFromCamera(ndc, this.camera);
    if (this._boundsDirty) {
      this.sheet.frontGeo.computeBoundingSphere();
      this.sheet.backGeo.computeBoundingSphere();
      this._boundsDirty = false;
    }
    return this._raycaster.intersectObjects([this.sheet.front, this.sheet.back], false).length > 0;
  }

  pickLandmark(sx, sy) {
    let best = null, bd = 18;
    for (const l of this.landmarks) {
      const s = this.project(l.x, l.y);
      const d = Math.hypot(s.x - sx, s.y - sy);
      if (d < bd) { bd = d; best = l.id; }
    }
    return best;
  }

  bindEvents() {
    const el = this.renderer.domElement;
    el.style.touchAction = 'none';
    const pts = new Map();

    const local = (e) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };

    el.addEventListener('pointerdown', (e) => {
      const p = local(e);
      pts.set(e.pointerId, p);
      el.setPointerCapture(e.pointerId);
      if (pts.size === 2 && this.state === 'open') {
        const [a, b] = [...pts.values()];
        this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: this.view.zoom };
        this.drag = null;
        return;
      }
      this.drag = { x: p.x, y: p.y, sx: p.x, sy: p.y, t: performance.now(), moved: 0, vx: 0, vy: 0 };
      this.panVel.x = this.panVel.y = 0;
    });

    el.addEventListener('pointermove', (e) => {
      const p = local(e);
      this.pointer.x = p.x; this.pointer.y = p.y; this.pointer.inside = true;
      if (pts.has(e.pointerId)) pts.set(e.pointerId, p);

      if (this.pinch && pts.size === 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const target = clamp(this.pinch.z * (d / this.pinch.d), ZOOM_MIN, ZOOM_MAX);
        this.zoomBy(target / this.view.zoom, (a.x + b.x) / 2, (a.y + b.y) / 2);
        return;
      }

      if (this.drag) {
        const dx = p.x - this.drag.x, dy = p.y - this.drag.y;
        this.drag.moved += Math.abs(dx) + Math.abs(dy);
        const now = performance.now();
        const dtm = Math.max(1, now - this.drag.t) / 1000;
        this.drag.x = p.x; this.drag.y = p.y; this.drag.t = now;
        if (this.state === 'open' && this.drag.moved > 3) {
          const upp = (2 * Math.tan((FOV * PI) / 360) * this.cam.dist) / this.h;
          this.view.panX -= dx * upp;
          this.view.panY += dy * upp;
          this.clampPan();
          this.drag.vx = damp(this.drag.vx, (-dx * upp) / dtm, 20, dtm);
          this.drag.vy = damp(this.drag.vy, (dy * upp) / dtm, 20, dtm);
          el.style.cursor = 'grabbing';
        }
        return;
      }
      this.updateHover(p);
    });

    const end = (e) => {
      const p = local(e);
      pts.delete(e.pointerId);
      if (this.pinch) {
        if (pts.size < 2) this.pinch = null;
        this.drag = null;
        return;
      }
      const d = this.drag;
      this.drag = null;
      el.style.cursor = '';
      if (!d) return;
      if (d.moved < 6) this.click(p);
      else if (this.state === 'open' && performance.now() - d.t < 80) {
        this.panVel.x = d.vx; this.panVel.y = d.vy;
      }
      this.updateHover(p);
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('pointerleave', () => {
      this.pointer.inside = false;
      this.curl.target = 0;
      this.target.hover = 0;
      this.setHover(null);
    });

    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (this.state !== 'open') return;
      const p = local(e);
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      if (e.ctrlKey || Math.abs(dy) > 0) this.zoomBy(Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0022)), p.x, p.y);
    }, { passive: false });

    this._onKey = (e) => {
      if (e.target && /input|textarea|button/i.test(e.target.tagName) && e.key !== 'Escape') return;
      if (e.key === 'Escape') this.select(null);
      else if (e.key === 'f' || e.key === 'F') this.toggle();
      else if (e.key === '+' || e.key === '=') this.zoomBy(1.4);
      else if (e.key === '-' || e.key === '_') this.zoomBy(1 / 1.4);
      else if (e.key === '0') this.resetView();
      else if (e.key.startsWith('Arrow') && this.state === 'open') {
        const s = 0.18 / this.view.zoom;
        if (e.key === 'ArrowLeft') this.view.panX -= s;
        if (e.key === 'ArrowRight') this.view.panX += s;
        if (e.key === 'ArrowUp') this.view.panY += s;
        if (e.key === 'ArrowDown') this.view.panY -= s;
        this.clampPan();
      } else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', this._onKey);
  }

  updateHover(p) {
    const el = this.renderer.domElement;
    if (this.state === 'folded') {
      const over = this.hitSheet(p.x, p.y);
      this.target.hover = over ? 1 : 0;
      el.style.cursor = over ? 'pointer' : '';
      return;
    }
    this.target.hover = 0;
    if (this.state !== 'open') {
      el.style.cursor = '';
      this.setHover(null);
      return;
    }
    const id = this.pickLandmark(p.x, p.y);
    this.setHover(id);
    el.style.cursor = id ? 'pointer' : this.view.zoom > 1.01 ? 'grab' : '';

    // Corner lift
    const q = this.screenToPlane(p.x, p.y);
    let best = null;
    if (q) {
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        const cx = (sx * W) / 2, cy = (sy * H) / 2;
        const d = Math.hypot(q.x - cx, q.y - cy);
        if (q.x * sx <= W / 2 + 0.02 && q.y * sy <= H / 2 + 0.02 && (!best || d < best.d)) best = { d, corner: [cx, cy], n: [sx * 0.7071, sy * 0.7071] };
      }
    }
    if (best && best.d < 0.42 && !id) {
      if (!this.curl.corner || this.curl.amt < 0.02) { this.curl.corner = best.corner; this.curl.n = best.n; }
      if (this.curl.corner[0] === best.corner[0] && this.curl.corner[1] === best.corner[1]) this.curl.target = smooth(1 - best.d / 0.42);
      else this.curl.target = 0;
    } else this.curl.target = 0;
  }

  setHover(id) {
    if (this.hoverId === id) return;
    this.hoverId = id;
  }

  click(p) {
    if (this.state === 'folded' || this.state === 'folding') {
      if (this.hitSheet(p.x, p.y)) this.unfold();
      return;
    }
    if (this.state !== 'open') return;
    const id = this.pickLandmark(p.x, p.y);
    this.select(id);
  }

  dispose() {
    cancelAnimationFrame(this._raf);
    this._ro.disconnect();
    window.removeEventListener('keydown', this._onKey);
    this.timeline?.kill();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

/** Fine paper tooth as a tiling normal map. */
function makeGrainNormal() {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  const hgt = new Float32Array(s * s);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < s * s; i++) hgt[i] = rnd();
  // blur once for fibre-like softness
  const b = new Float32Array(s * s);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    let a = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) a += hgt[((y + dy + s) % s) * s + ((x + dx + s) % s)];
    b[y * s + x] = a / 9;
  }
  const img = g.createImageData(s, s);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const hx = b[y * s + ((x + 1) % s)] - b[y * s + ((x - 1 + s) % s)];
    const hy = b[((y + 1) % s) * s + x] - b[((y - 1 + s) % s) * s + x];
    const nx = -hx * 2, ny = -hy * 2, nz = 1;
    const l = Math.hypot(nx, ny, nz);
    const i = (y * s + x) * 4;
    img.data[i] = ((nx / l) * 0.5 + 0.5) * 255;
    img.data[i + 1] = ((ny / l) * 0.5 + 0.5) * 255;
    img.data[i + 2] = ((nz / l) * 0.5 + 0.5) * 255;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(30, 20);
  return t;
}
