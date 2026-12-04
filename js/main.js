/* ==========================================================================
   NIKE POWERS BATTERSEA — ARCHIVE REIMAGINED
   Motion system: GSAP + ScrollTrigger, native scrolling throughout.
   ========================================================================== */
(() => {
  'use strict';

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const RM = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reduce = () => RM.matches;
  const hasGSAP = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';
  const body = document.body;

  if (!hasGSAP) {               // graceful static fallback
    body.classList.add('is-ignited');
    $('#ignition').classList.add('is-done');
    initLightbox(null);
    return;
  }

  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });
  gsap.defaults({ ease: 'expo.out' });

  /* ------------------------------------------------------------------------
     Pixel Swoosh renderer — samples the supplied Swoosh artwork into a grid
     ------------------------------------------------------------------------ */
  const swooshImg = new Image();
  swooshImg.src = 'assets/img/swoosh-mask.png';
  const swooshReady = swooshImg.decode ? swooshImg.decode().catch(() => {}) : new Promise(r => (swooshImg.onload = r));

  class PixelSwoosh {
    constructor(canvas, { widthFn }) {
      this.c = canvas;
      this.ctx = canvas.getContext('2d');
      this.widthFn = widthFn;
      this.cache = new Map();
      this.state = { cell: 24, lit: 1, flicker: 0, color: '#efeae3', flash: 0, bg: '#000', dot: 0 };
      this.resize();
    }
    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const r = this.c.getBoundingClientRect();
      this.w = r.width; this.h = r.height; this.dpr = dpr;
      this.c.width = Math.round(r.width * dpr);
      this.c.height = Math.round(r.height * dpr);
      this.cache.clear();
    }
    grid(cell) {
      const sw = this.widthFn(this.w, this.h);
      const key = Math.round(cell * 10) + ':' + Math.round(sw);
      if (this.cache.has(key)) return this.cache.get(key);
      const gw = Math.max(3, Math.round(sw / cell));
      const gh = Math.max(2, Math.round(gw * swooshImg.naturalHeight / swooshImg.naturalWidth));
      const off = document.createElement('canvas');
      off.width = gw; off.height = gh;
      const o = off.getContext('2d');
      o.drawImage(swooshImg, 0, 0, gw, gh);
      const d = o.getImageData(0, 0, gw, gh).data;
      const cells = [];
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
        const a = d[(y * gw + x) * 4 + 3];
        if (a > 96) {
          // deterministic pseudo-random ignition order, biased left → right like a current
          const n = Math.sin((x * 12.9898 + y * 78.233) * 43758.5453) % 1;
          cells.push({ x, y, r: (Math.abs(n) * 0.55) + (x / gw) * 0.45 });
        }
      }
      const g = { gw, gh, cs: sw / gw, sw, sh: (sw / gw) * gh, cells };
      this.cache.set(key, g);
      return g;
    }
    draw() {
      const { ctx, dpr, w, h } = this;
      const s = this.state;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = s.bg; ctx.fillRect(0, 0, w, h);
      if (!swooshImg.naturalWidth) return;
      const g = this.grid(s.cell);
      const ox = Math.round((w - g.sw) / 2), oy = Math.round((h - g.sh) / 2 - h * 0.02);
      const gap = g.cs > 6 ? Math.max(1, g.cs * 0.08) : 0;
      ctx.fillStyle = s.color;
      for (const c of g.cells) {
        if (c.r > s.lit) continue;
        if (s.flicker && Math.random() < s.flicker) continue;
        ctx.fillRect(ox + c.x * g.cs, oy + c.y * g.cs, Math.ceil(g.cs - gap), Math.ceil(g.cs - gap));
      }
      if (s.dot) {                                    // the red pixel — a nod to the river reflection on p.05
        ctx.fillStyle = '#ed220b';
        const ds = Math.max(4, Math.round(g.cs));
        ctx.fillRect(ox + g.sw + ds * 1.5, oy + g.sh - ds * 1.2, ds, ds);
      }
      if (s.flash) { ctx.fillStyle = `rgba(239,234,227,${s.flash})`; ctx.fillRect(0, 0, w, h); }
    }
  }

  /* ------------------------------------------------------------------------
     HUD — section index, theme cut, progress counter
     ------------------------------------------------------------------------ */
  const hudIdx = $('.hud__idx'), hudName = $('.hud__name'), hudPct = $('.hud__pct');
  $$('[data-hud]').forEach(sec => {
    const [idx, name] = sec.dataset.hud.split('|');
    ScrollTrigger.create({
      trigger: sec, start: 'top 50%', end: 'bottom 50%',
      onToggle: self => {
        if (!self.isActive) return;
        hudIdx.textContent = idx; hudName.textContent = name;
        body.dataset.theme = sec.dataset.theme;
      }
    });
  });
  ScrollTrigger.create({
    start: 0, end: 'max',
    onUpdate: self => { hudPct.textContent = String(Math.round(self.progress * 100)).padStart(3, '0'); }
  });

  /* ------------------------------------------------------------------------
     01 — IGNITION
     ------------------------------------------------------------------------ */
  const ign = $('#ignition');
  const ignCanvas = $('.ignition__canvas');
  const ignSwoosh = new PixelSwoosh(ignCanvas, { widthFn: (w, h) => Math.min(w * 0.56, h * 1.1, 620) });
  const readV = $('.ignition__v'), readState = $('.ignition__state');
  const cut = $('.ignition__cut'), cutWord = $('.ignition__cut span');
  const lines = $$('.title__line > span');
  const notes = $$('.ignition__note > span');

  function revealTitle(tl, at) {
    tl.set(cut, { autoAlpha: 0 }, at)
      .to(lines, { yPercent: 0, y: 0, duration: 1.05, stagger: 0.085, ease: 'expo.out' }, at)
      .fromTo(lines, { skewY: 7 }, { skewY: 0, duration: 1.05, stagger: 0.085, ease: 'expo.out' }, at)
      .set('.ignition__swoosh', { visibility: 'visible' }, at + 0.3)
      .to(notes, { clipPath: 'inset(0 0% 0 0)', duration: 0.6, stagger: 0.08, ease: 'power4.inOut' }, at + 0.45)
      .add(() => body.classList.add('is-ignited'), at + 0.2);
  }

  function finishIgnition() {
    ign.classList.add('is-done');
    body.classList.add('is-ignited');
    gsap.set(lines, { yPercent: 0, y: 0, skewY: 0 });
    gsap.set(notes, { clipPath: 'inset(0 0% 0 0)' });
    gsap.set('.ignition__swoosh', { visibility: 'visible' });
  }

  let introTl;
  function playIgnition() {
    if (reduce()) { finishIgnition(); return; }
    const S = ignSwoosh.state;
    Object.assign(S, { cell: 30, lit: 0, flicker: 0, flash: 0 });
    gsap.set(lines, { yPercent: 105 });
    const draw = () => ignSwoosh.draw();
    const volts = { v: 0 };
    const steps = [30, 22, 15, 10, 6, 4, 2.4, 1.4];

    introTl = gsap.timeline({ onComplete: () => ign.classList.add('is-done') });
    introTl
      .add(() => { readState.textContent = 'Initialising'; draw(); })
      .to(volts, { v: 240, duration: 2.5, ease: 'power2.in', onUpdate: () => { readV.textContent = String(Math.round(volts.v)).padStart(3, '0'); } }, 0)
      // current runs through the grid — cells ignite, flickering
      .to(S, { lit: 1.02, duration: 1.15, ease: 'power1.inOut', onUpdate: draw }, 0.35)
      .to(S, { flicker: 0.35, duration: 0.5, ease: 'none', yoyo: true, repeat: 1, onUpdate: draw }, 0.35)
      .add(() => { readState.textContent = 'Live'; }, 1.4)
      // resolution steps up — hard jumps, no smoothing
      .to({ i: 0 }, {
        i: steps.length - 1, duration: 0.95, ease: `steps(${steps.length - 1})`,
        onUpdate() { S.cell = steps[Math.round(this.targets()[0].i)]; draw(); }
      }, 1.5)
      // hold, then overexpose for two frames
      .to(S, { flash: 1, duration: 0.06, ease: 'none', onUpdate: draw }, 2.7)
      // HARD CUT to red
      .add(() => { $('.ignition__black').style.display = 'none'; cut.style.visibility = 'visible'; }, 2.78);

    // A24-style single-word cuts, then the composed title
    const words = ['Nike', 'Powers', 'Battersea'];
    words.forEach((wd, i) => introTl.add(() => { cutWord.textContent = wd; }, 2.78 + i * 0.2));
    revealTitle(introTl, 2.78 + words.length * 0.2);

    const skip = () => { if (introTl && introTl.progress() < 1) { introTl.progress(1); finishIgnition(); } detach(); };
    const opts = { passive: true, once: true };
    const detach = () => { ['wheel', 'touchstart', 'keydown'].forEach(e => window.removeEventListener(e, skip)); };
    ['wheel', 'touchstart', 'keydown'].forEach(e => window.addEventListener(e, skip, opts));
    $('.ignition__skip').addEventListener('click', skip);
  }

  swooshReady.then(() => {
    ignSwoosh.resize();
    if (window.scrollY > innerHeight * 0.5) finishIgnition(); else playIgnition();
  });

  /* ------------------------------------------------------------------------
     Scroll choreography (responsive via matchMedia)
     ------------------------------------------------------------------------ */
  const mm = gsap.matchMedia();

  mm.add({
    desktop: '(min-width: 900px)',
    mobile: '(max-width: 899px)',
    motion: '(prefers-reduced-motion: no-preference)',
  }, ctx => {
    const { desktop, motion } = ctx.conditions;
    if (!motion) { finishIgnition(); return; }

    /* 01 → out: title shears apart, red field held */
    gsap.timeline({ scrollTrigger: { trigger: ign, start: 'top top', end: 'bottom top', scrub: 0.4 } })
      .to('.title__line--1', { xPercent: -14, ease: 'none' }, 0)
      .to('.title__line--2', { xPercent: 9, ease: 'none' }, 0)
      .to('.title__line--3', { xPercent: -5, ease: 'none' }, 0)
      .to('.ignition__red', { yPercent: 28, ease: 'none' }, 0);

    /* 02 — TWO ICONS: slit → monument */
    const lanesG = $('.track__lanes');
    lanesG.innerHTML = '';
    const NS = 'http://www.w3.org/2000/svg';
    const cx = 875, cy = 450, L = desktop ? 330 : 120;
    for (let i = 0; i < 8; i++) {
      const hgt = 150 + i * 30;
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', `M${cx - L} ${cy - hgt} H${cx + L} A${hgt} ${hgt} 0 0 1 ${cx + L} ${cy + hgt} H${cx - L} A${hgt} ${hgt} 0 0 1 ${cx - L} ${cy - hgt}`);
      p.setAttribute('pathLength', '1');
      p.style.strokeDasharray = '1 1';
      p.style.strokeDashoffset = '1';
      lanesG.appendChild(p);
      const t = document.createElementNS(NS, 'text');
      t.setAttribute('x', cx - L - hgt - 6); t.setAttribute('y', cy + 4);
      t.setAttribute('text-anchor', 'end');
      t.textContent = String(i + 1);
      lanesG.appendChild(t);
    }
    const lanePaths = $$('path', lanesG), laneNums = $$('text', lanesG);

    const clipStart = desktop ? 'inset(50% 41.3% 50% 50.7%)' : 'inset(50% 38% 50% 47%)';
    const clipSlit = desktop ? 'inset(6% 41.3% 6% 50.7%)' : 'inset(18% 38% 18% 47%)';

    gsap.set('.monument', { clipPath: clipStart });
    gsap.set('.monument img', { scale: 1.45 });
    gsap.set('.icons__type > span', { yPercent: 110 });
    gsap.set(laneNums, { autoAlpha: 0 });
    gsap.set(['.icons__label > span', '.icons__caption > span'], { clipPath: 'inset(0 100% 0 0)' });

    const icons = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: { trigger: '.icons__stage', start: 'top top', end: '+=320%', pin: true, scrub: 0.5, anticipatePin: 1 }
    });
    icons
      .to('.monument', { clipPath: clipSlit, duration: 1, ease: 'power3.inOut' }, 0)
      .to('.icons__type > span', { yPercent: 0, duration: 0.8, stagger: 0.25, ease: 'power3.out' }, 0.45)
      .to('.icons__label > span', { clipPath: 'inset(0 0% 0 0)', duration: 0.4, stagger: 0.3 }, 0.9)
      .to(lanePaths, { strokeDashoffset: 0, duration: 1.1, stagger: 0.07, ease: 'power2.inOut' }, 1.1)
      .to(laneNums, { autoAlpha: 1, duration: 0.01, stagger: 0.07 }, 1.1)
      .to({}, { duration: 0.5 })                                  // stillness
      // monument breaks open to full bleed
      .addLabel('open')
      .to('.monument', { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.6, ease: 'power4.inOut' }, 'open')
      .to('.monument img', { scale: 1, duration: 1.9, ease: 'power2.inOut' }, 'open')
      .to('.icons__type--l', { xPercent: -140, duration: 1.4, ease: 'power3.in' }, 'open')
      .to('.icons__type--r', { xPercent: 140, duration: 1.4, ease: 'power3.in' }, 'open')
      .to('.track', { scale: 2.6, duration: 1.6, ease: 'power3.in', transformOrigin: '54.7% 50%' }, 'open')
      .to('.icons__label > span', { clipPath: 'inset(0 0 0 100%)', duration: 0.3 }, 'open')
      .to('.icons__caption > span', { clipPath: 'inset(0 0% 0 0)', duration: 0.5 }, 'open+=1.4')
      .to({}, { duration: 0.8 });

    /* interlude — stillness, then the lanes sprint */
    gsap.from('.dormant__quote', {
      clipPath: 'inset(0 0 100% 0)', duration: 1.2, ease: 'power4.inOut',
      scrollTrigger: { trigger: '.dormant__quote', start: 'top 72%' }
    });
    gsap.from('.lanes i', {
      scaleX: 0, ease: 'power3.out', stagger: 0.06,
      scrollTrigger: { trigger: '.lanes', start: 'top 85%', end: 'bottom 55%', scrub: 0.3 }
    });

    /* pixel edge: black blocks dissolve into concrete — a deliberate pixel cut */
    const edge = $('.pixel-edge');
    const cols = desktop ? 16 : 8, rows = 5;
    edge.style.setProperty('--pc', cols);
    edge.innerHTML = '<i></i>'.repeat(cols * rows);
    const blocks = $$('i', edge);
    // block probability falls off with depth so the edge reads as dissolving
    blocks.forEach((b, i) => { const r = Math.floor(i / cols); if (Math.random() < r / rows * 0.9) b.style.visibility = 'hidden'; });
    gsap.to(blocks, {
      scaleY: 0, ease: 'none',
      stagger: { each: 0.02, from: 'random' },
      scrollTrigger: { trigger: '.culture', start: 'top 85%', end: 'top 5%', scrub: true }
    });

    /* 03 — CULTURE */
    const split = $('.split');
    if (!split.dataset.done) {
      split.innerHTML = split.textContent.split('').map(c => `<span class="ch">${c}</span>`).join('');
      split.dataset.done = '1';
    }
    gsap.from('.split .ch', {
      yPercent: 105, duration: 1.1, stagger: 0.05, ease: 'expo.out',
      scrollTrigger: { trigger: '.culture__title', start: 'top 82%' }
    });
    gsap.from('.culture__num', {
      rotate: -200, scale: 0.4, duration: 1.2, ease: 'expo.out',
      scrollTrigger: { trigger: '.culture__head', start: 'top 60%' }
    });

    // staggered image reveals — direction alternates, image counter-scales inside its mask
    $$('.culture .reveal').forEach((fig, i) => {
      const dirs = ['inset(100% 0 0 0)', 'inset(0 100% 0 0)', 'inset(0 0 100% 0)', 'inset(0 0 0 100%)'];
      const inner = $('.reveal__inner', fig), img = $('img', fig), cap = $('figcaption', fig);
      gsap.timeline({ scrollTrigger: { trigger: fig, start: 'top 86%' } })
        .from(inner, { clipPath: dirs[i % 4], duration: 1.15, ease: 'expo.inOut' }, 0)
        .from(img, { scale: 1.35, duration: 1.6, ease: 'expo.out' }, 0.1)
        .from(cap, { clipPath: 'inset(0 100% 0 0)', duration: 0.5, ease: 'power4.inOut' }, 0.7);
    });
    // restrained parallax
    [['.culture__portrait img', -6], ['.culture__table', -18], ['.contact__f--2', -14], ['.contact__f--4', -22], ['.contact__f--6', -10], ['.culture__copy--a', -8]].forEach(([sel, y]) => {
      gsap.to(sel, { yPercent: y, ease: 'none', scrollTrigger: { trigger: sel, start: 'top bottom', end: 'bottom top', scrub: true } });
    });
    $$('.culture__copy').forEach(c => {
      gsap.from(c.children, {
        clipPath: 'inset(0 0 100% 0)', y: 24, duration: 0.9, stagger: 0.12, ease: 'power4.out',
        scrollTrigger: { trigger: c, start: 'top 80%' }
      });
    });
    gsap.from('.culture__intro', {
      clipPath: 'inset(0 100% 0 0)', duration: 1, ease: 'power4.inOut',
      scrollTrigger: { trigger: '.culture__intro', start: 'top 88%' }
    });
    // stillness: a single line, cut in
    gsap.from('.still span', {
      autoAlpha: 0, duration: 0.01, stagger: 0.45,
      scrollTrigger: { trigger: '.still', start: 'top 55%' }
    });

    /* 04 — ARCHIVE: horizontal gallery driven by vertical scroll (desktop) */
    if (desktop) {
      const track = $('.archive__track');
      const dist = () => Math.max(0, track.scrollWidth - innerWidth);
      const horiz = gsap.to(track, {
        x: () => -dist(), ease: 'none',
        scrollTrigger: {
          trigger: '.archive__pin', start: 'top top', end: () => '+=' + dist(),
          pin: true, scrub: 0.6, invalidateOnRefresh: true, anticipatePin: 1,
          onUpdate: s => gsap.set('.archive__progress i', { scaleX: s.progress })
        }
      });
      $$('.plate').forEach((plate, i) => {
        gsap.from(plate, {
          clipPath: i % 2 ? 'inset(100% 0 0 0)' : 'inset(0 0 100% 0)', ease: 'power3.out',
          scrollTrigger: { trigger: plate, containerAnimation: horiz, start: 'left 105%', end: 'left 55%', scrub: true }
        });
        gsap.fromTo($('img', plate), { xPercent: 6 }, {
          xPercent: -6, ease: 'none',
          scrollTrigger: { trigger: plate, containerAnimation: horiz, start: 'left right', end: 'right left', scrub: true }
        });
      });
      gsap.from('.archive__title span', {
        yPercent: 100, clipPath: 'inset(0 0 100% 0)', duration: 1, stagger: 0.08,
        scrollTrigger: { trigger: '.archive', start: 'top 60%' }
      });
    } else {
      $$('.plate').forEach((plate, i) => {
        gsap.from(plate, {
          clipPath: i % 2 ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)', duration: 1.1, ease: 'expo.inOut',
          scrollTrigger: { trigger: plate, start: 'top 85%' }
        });
      });
    }

    /* 05 — SIGNATURE: the swoosh de-resolves into a pixel signature */
    const sig = new PixelSwoosh($('.signature__canvas'), { widthFn: (w, h) => Math.min(w * (desktop ? 0.3 : 0.6), 380) });
    const SS = sig.state;
    Object.assign(SS, { cell: 1.2, lit: 0, dot: 0 });
    const sigSteps = [1.2, 2, 3.5, 6, 9, 13, 18, 13, 9];
    swooshReady.then(() => { sig.resize(); sig.draw(); });
    const sigTl = gsap.timeline({
      scrollTrigger: { trigger: '.signature__stage', start: 'top 80%', end: 'top top', scrub: 0.3 },
      onUpdate: () => sig.draw()
    });
    sigTl
      .to(SS, { lit: 1.02, duration: 0.4, ease: 'none' }, 0)
      .to({ i: 0 }, {
        i: sigSteps.length - 1, duration: 1, ease: `steps(${sigSteps.length - 1})`,
        onUpdate() { SS.cell = sigSteps[Math.round(this.targets()[0].i)]; }
      }, 0.2)
      .set(SS, { dot: 1 }, 1.15);
    // the single red pixel blinks like a cursor once the signature has settled
    const blink = gsap.to(SS, { dot: 0, duration: 0.01, repeat: -1, yoyo: true, repeatDelay: 0.55, paused: true, onRepeat: () => sig.draw() });
    ScrollTrigger.create({
      trigger: '.signature__stage', start: 'top top', end: 'bottom top',
      onToggle: s => (s.isActive ? blink.play() : blink.pause())
    });
    gsap.from('.credit > *', {
      clipPath: 'inset(0 0 100% 0)', duration: 0.9, stagger: 0.1, ease: 'power4.out',
      scrollTrigger: { trigger: '.credit', start: 'top 85%' }
    });

    const onResize = () => { ignSwoosh.resize(); ignSwoosh.draw(); sig.resize(); sig.draw(); };
    window.addEventListener('resize', onResize);

    return () => {               // cleanup when breakpoint changes
      window.removeEventListener('resize', onResize);
      blink.kill();
    };
  });

  /* Reduced-motion: static signature */
  mm.add('(prefers-reduced-motion: reduce)', () => {
    const sig = new PixelSwoosh($('.signature__canvas'), { widthFn: (w) => Math.min(w * 0.4, 380) });
    Object.assign(sig.state, { cell: 9, lit: 1.1, dot: 1 });
    swooshReady.then(() => { sig.resize(); sig.draw(); });
    const r = () => { sig.resize(); sig.draw(); };
    window.addEventListener('resize', r);
    return () => window.removeEventListener('resize', r);
  });

  initLightbox(gsap);

  /* ------------------------------------------------------------------------
     LIGHTBOX — full-screen inspection with pixel-wipe transitions
     ------------------------------------------------------------------------ */
  function initLightbox(g) {
    const plates = $$('.plate');
    const lb = $('.lightbox'), scroller = $('.lightbox__scroller'), img = $('.lightbox__img');
    const count = $('.lightbox__count'), cap = $('.lightbox__cap');
    const main = $('#main');
    const wipe = $('.pixel-wipe');
    let idx = 0, lastFocus = null, busy = false;

    const cols = () => (innerWidth < 900 ? 8 : 16);
    const buildWipe = () => {
      const c = cols(), r = Math.ceil(c * innerHeight / innerWidth);
      wipe.style.setProperty('--pc', c);
      wipe.innerHTML = '<i></i>'.repeat(c * r);
      return $$('i', wipe);
    };

    const pixelCut = (mid) => {
      if (!g || reduce()) { mid(); return Promise.resolve(); }
      const cells = buildWipe();
      return new Promise(res => {
        g.timeline({ onComplete: () => { wipe.innerHTML = ''; res(); } })
          .to(cells, { scale: 1, duration: 0.18, ease: 'steps(2)', stagger: { each: 0.0025, from: 'random' } })
          .add(mid)
          .to(cells, { scale: 0, duration: 0.18, ease: 'steps(2)', stagger: { each: 0.0025, from: 'random' } }, '+=0.06');
      });
    };

    const pad = n => String(n).padStart(2, '0');
    const load = i => {
      idx = (i + plates.length) % plates.length;
      const p = plates[idx];
      setZoom(false);
      img.src = p.dataset.full;
      img.width = +p.dataset.w; img.height = +p.dataset.h;
      img.alt = $('img', p).alt;
      count.textContent = `${pad(idx + 1)} / ${pad(plates.length)}`;
      cap.textContent = p.dataset.caption;
    };

    const open = i => {
      if (busy) return; busy = true;
      lastFocus = document.activeElement;
      pixelCut(() => {
        load(i);
        lb.hidden = false;
        main.inert = true;
        document.documentElement.style.overflow = 'hidden';
        $('.lightbox__close').focus({ preventScroll: true });
      }).then(() => (busy = false));
    };
    const close = () => {
      if (busy || lb.hidden) return; busy = true;
      pixelCut(() => {
        lb.hidden = true;
        main.inert = false;
        document.documentElement.style.overflow = '';
        img.removeAttribute('src');
        if (lastFocus) lastFocus.focus({ preventScroll: true });
      }).then(() => (busy = false));
    };
    const step = d => {
      if (busy) return;
      if (!g || reduce()) { load(idx + d); return; }
      g.timeline()
        .to(img, { clipPath: d > 0 ? 'inset(0 100% 0 0)' : 'inset(0 0 0 100%)', duration: 0.22, ease: 'power4.in' })
        .add(() => load(idx + d))
        .fromTo(img, { clipPath: d > 0 ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0%)', duration: 0.4, ease: 'expo.out' });
    };

    /* inspect mode: native-resolution view, pans with pointer (desktop) or native scroll (touch) */
    let zoomed = false;
    function setZoom(on, ev) {
      zoomed = on;
      lb.classList.toggle('is-zoomed', on);
      if (!on) { img.style.width = ''; return; }
      const fitted = img.getBoundingClientRect();
      const target = Math.max(img.naturalWidth || +img.width, fitted.width * 2);
      img.style.width = target + 'px';
      // centre on the point that was clicked
      const rx = ev ? (ev.clientX - fitted.left) / fitted.width : 0.5;
      const ry = ev ? (ev.clientY - fitted.top) / fitted.height : 0.5;
      requestAnimationFrame(() => {
        scroller.scrollLeft = rx * scroller.scrollWidth - scroller.clientWidth / 2;
        scroller.scrollTop = ry * scroller.scrollHeight - scroller.clientHeight / 2;
      });
    }
    img.addEventListener('click', e => setZoom(!zoomed, e));
    scroller.addEventListener('pointermove', e => {
      if (!zoomed || e.pointerType !== 'mouse') return;
      const r = scroller.getBoundingClientRect();
      scroller.scrollLeft = ((e.clientX - r.left) / r.width) * (scroller.scrollWidth - scroller.clientWidth);
      scroller.scrollTop = ((e.clientY - r.top) / r.height) * (scroller.scrollHeight - scroller.clientHeight);
    });

    // swipe to browse (only when not inspecting)
    let sx = 0, sy = 0;
    scroller.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    scroller.addEventListener('touchend', e => {
      if (zoomed || e.changedTouches.length !== 1) return;
      const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) step(dx < 0 ? 1 : -1);
    }, { passive: true });

    plates.forEach((p, i) => p.addEventListener('click', () => open(i)));
    $('.lightbox__close').addEventListener('click', close);
    $('.lightbox__next').addEventListener('click', () => step(1));
    $('.lightbox__prev').addEventListener('click', () => step(-1));
    document.addEventListener('keydown', e => {
      if (lb.hidden) return;
      if (e.key === 'Escape') { if (zoomed) setZoom(false); else close(); }
      else if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'Tab') {        // keep focus inside the dialog
        const f = $$('button', lb);
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  }

  // refresh measurements once fonts and images settle
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => ScrollTrigger.refresh());
  window.addEventListener('load', () => ScrollTrigger.refresh());
})();
