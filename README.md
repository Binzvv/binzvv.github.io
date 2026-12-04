# Nike Powers Battersea — Archive Reimagined

An experimental, cinematic web exhibition built from the original **Nike × Battersea Power Station** publication artwork. It is an archival project reinterpreted through contemporary web technology: an independent digital exhibition, not a conventional case study.

> The original publication artwork is presented as supplied. Some details are cropped for this presentation. This is not an official Nike or Battersea Power Station website. Nike and the Swoosh are trademarks of Nike, Inc. All original artwork, marks and photography remain the property of their respective owners.

---

## The sequence

| # | Chapter | What happens |
|---|---------|--------------|
| 01 | **Ignition** | Black screen. The supplied Swoosh is sampled into a pixel grid on `<canvas>`. Cells ignite like a current, the resolution steps up in hard jumps, the screen overexposes for two frames, then cuts to Nike red. Single-word A24-style cuts (NIKE / POWERS / BATTERSEA) lead into the composed title, revealed through clipping masks. Scrolling, a tap or a key press jumps to the end. |
| 02 | **Two icons** | Pinned, scroll-scrubbed architecture. The Power Station spread opens as a narrow vertical slit centred on the chimney, flanked by TWO / ICONS. Red running-track lanes draw around it, then the slit breaks open to full bleed and shows the original spread. Next comes a still interlude quoting the original copy, and lanes that sprint across the screen. |
| 03 | **Culture** | A block-pixel dissolve into warm concrete. CULTURE is set letter by letter. The opener photograph, workshop contact sheet and full Culture spread are revealed through directional masks, with restrained parallax. The copy is quoted from the original publication. |
| 04 | **The physical archive** | Desktop: a horizontal gallery driven by vertical scrolling,. Mobile: a natural vertical editorial layout. Any plate opens a full-screen inspector with a pixel-wipe transition. Click or tap to view at native resolution and pan, use the arrow keys or swipe to browse, and press Esc to close. Plates keep their original proportions. |
| 05 | **Signature** | Minimal black. The Swoosh de-resolves into a pixel signature, with a single blinking red pixel (a nod to the red light in the river on p.05). The archival credit separates the original project from this reinterpretation. |

## Asset audit

Five source files were supplied. There were no exact duplicates and no GIFs. The pixelated Swoosh is generated at runtime from the supplied Swoosh artwork, so no new imagery is introduced.

| Source | Content | Used as |
|--------|---------|---------|
| `1.jpg` (1280×859) | Culture spread | Full plate, plus crops: opener photo, workbench, six workshop frames |
| `2.webp` (2000×1442) | "We are bringing an icon back to life" spread | Full plate, plus the full-bleed monument image (page border trimmed) |
| `3.webp` (2000×1200) | White Swoosh on Nike red | Plate, plus the alpha mask that drives both pixel canvases |
| `4.png` (1920×1080) | Typography system sheet | Plate. It also set the type direction (see below) |
| `5.webp` (2000×1200) | Cover mockup on yellow | Plate, plus the social share image |

All derivatives are in `assets/img/` as WebP, with responsive `srcset` sizes where it helps.

### Typography
The original system uses **Timmons NY**, **Futura ND Condensed Nike** and **F37Fed Rounded**, which are not licensed for web embedding. The site uses one open-source family, **Inter Tight** ([rsms/inter-tight](https://github.com/rsms/inter-tight), SIL Open Font License 1.1). It is self-hosted as the official variable WOFF2 from Google Fonts, and its licence ships beside it at `assets/fonts/inter-tight/OFL.txt`.

| Role | Weight | Setting |
|------|--------|---------|
| Display, hero and section headings | Black 900 | uppercase, tracking −0.06em, line height 0.86 |
| Body copy | Regular 400 | |
| Small annotations and captions | Medium 500 | sentence case |

Display sizes are derived from measured word widths (for example, "BATTERSEA" is 5.44em at −0.06em), so every headline fits within the viewport at any size. The A24-style cut words are fitted to the screen at runtime.

## Structure

```
index.html            single page, semantic sections 01–05
css/main.css          all styling, responsive + reduced-motion rules
js/main.js            motion system (GSAP + ScrollTrigger), pixel renderer, inspector
assets/img/           optimised artwork derivatives
assets/fonts/         self-hosted WOFF2 (OFL)
assets/vendor/        GSAP 3 + ScrollTrigger (vendored, no CDN dependency)
```

## Technical notes

- **Native scrolling.** There is no scroll hijacking or smooth-scroll library. Everything is ScrollTrigger on the real scroll position.
- **Responsive choreography.** `gsap.matchMedia()` builds separate timelines for desktop (≥900px) and mobile, and tears them down cleanly on breakpoint changes.
- **Reduced motion.** With `prefers-reduced-motion: reduce` there are no pins, scrubs or intro. Every section is laid out statically, the full monument image is shown, and the signature is drawn once.
- **No-JS / no-GSAP fallback.** Content stays visible and the archive inspector still works.
- **Images.** Width and height attributes are set to avoid layout shift. Images use `loading="lazy"` and `decoding="async"` below the fold, and the hero assets are preloaded.
- **Accessibility.** The inspector is a modal dialog with focus trapping and returns focus on close. Keyboard controls are ←, → and Esc. Alt text describes each original artwork.
- All paths are relative, with no build step and no backend.

## Run locally

```bash
python3 -m http.server 8080
```

Then open <http://localhost:8080>. Use a server rather than `file://` so the canvas can read the Swoosh mask.

## Deploy

- **GitHub Pages:** push to the publishing branch (e.g. `main`). A `.nojekyll` file is included, so files are served as-is.
- **Netlify:** drag-and-drop the folder, or connect the repo with no build command and publish directory `/`.

## Credits

- **Original project:** Nike × Battersea Power Station. Printed publication and brand artwork.
- **This version:** a contemporary digital reinterpretation of that archive.
- Motion: [GSAP](https://gsap.com) (standard "no charge" licence). Font: Inter Tight (SIL Open Font License 1.1).
