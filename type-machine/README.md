# BLANKO® TYPE MACHINE — V.01

A local kinetic-typography studio. Type your words, art-direct them, set the motion, and export finished H.264 MP4s for 9:16 and 16:9.

THE FUTURE DOESN'T COME WITH INSTRUCTIONS.

---

## Setup

1. Install Node.js 18 or newer (https://nodejs.org).
2. Open a terminal in this `type-machine` folder.
3. Install dependencies:
   ```bash
   npm install
   ```
   This also downloads a private FFmpeg binary (`ffmpeg-static`, with libx264). You don't need to install FFmpeg yourself.
4. Start the studio:
   ```bash
   npm run dev
   ```
5. Open http://localhost:5173.

Use `npm start` instead for the production build. It builds the app, then serves it with the export service at http://localhost:4747.

### If the export dialog says "ENCODER OFFLINE"

1. Make sure the app was started with `npm run dev` or `npm start`. Opening the HTML file directly won't work, because the encoder runs in the local server.
2. If `ffmpeg-static` failed to download, install FFmpeg yourself (macOS: `brew install ffmpeg`), then restart.
3. To use a specific FFmpeg binary, set `FFMPEG_PATH=/path/to/ffmpeg` before `npm run dev`.

---

## Using it

1. **Copy:** type in the Copy box (top left). Press Enter for a manual line break. In the sequence strip, `/` also makes a line break.
2. **Typography:** set font, weight, size, tracking, leading, Scale X/Y, alignment, fit-to-canvas, auto line breaks and uppercase. Use **+ Font** to upload TTF, OTF or WOFF2 files. Fonts are embedded in the project.
3. **Composition:** each format keeps its own overrides: line breaks, size and X/Y position. Switch between 9:16 and 16:9 at the top. Nothing is lost when you switch.
4. **Colour:** pick type and ground colours from the swatches, or enter any hex value. You can also use the combos, Invert and Swap. **Auto cycle** recolours every sequence (Per seq), or flips colours on a beat (On beat).
5. **Motion:** pick a preset, then adjust intensity, speed, in/hold/out timing, easing, direction and entry/exit (Animate or hard Cut). **Seq delay** adds a pause between sequences.
6. **Sequences:** add, duplicate, delete and reorder sequences (arrows or drag). Click a card to edit it. Type a total duration on a card to change its hold time.
7. **Playback:**
   - Space: play/pause
   - ← / →: step one frame
   - Home: restart
   - Drag the timeline to scrub
   - LOOP: toggle seamless looping
8. **Save:**
   - Your work autosaves continuously, so a refresh loses nothing.
   - **Save** / **Open** keep named projects in the browser.
   - **JSON** exports the project file; **Import** loads one.
9. **Export MP4:** choose a filename, format, 30 or 60 FPS and a duration (the animation loops if the duration is longer). Then click Render MP4. The file downloads when it's done. Cancel stops it at any time.

### Motion presets

| Preset  | Behaviour |
|---------|-----------|
| Slam    | Oversized type (up to 6×) accelerates into place, with an impact shake and a 2-frame colour flash |
| Stretch | Lines unfold from zero height while compressing horizontally, breathe in counter-phase during the hold, then flatten out |
| Shift   | The reference motion. Words change by stepping characters through a ticker (PROJECT → OJECT → ECTH → ETH → THE), cutting mid-step with the colours |
| Punch   | Overshooting scale-in, a pulse every half second, then a zoom out through the camera |
| Slide   | Lines enter and leave in a direction (←, →, ↑, ↓ or alternating), stretched along the motion |
| Repeat  | The block repeats outward ring by ring until it fills the canvas, scrolls seamlessly, then collapses |
| Cut     | Each word hard-cuts in alone, at full size with alternating inversion, then the full composition lands |

---

## Reference analysis (from the supplied video)

The reference is 6 s at 30 fps, 2160×1440. What it shows:

- **Composition:** three stacked lines, centred, set in a grotesk bold with leading tight enough that lines nearly touch. Each line is as wide as its word allows.
- **Rhythm:** a hard cut every 30 frames (1 s). Background and type colour change on the same frame, with no fades.
- **Word change:** the middle line never fades. It steps characters through a ticker, 1–2 characters per frame (PROJEC → PROJECT, PROJECT → OJECT → ECTH → ETH → THE).
- **Cut timing:** the colour and outer-line cut lands in the middle of that ticker step, so the new colours show a half-formed word (MEET / ETH / EDITORS). This is the `Shift` preset: its entry starts at 40% of the ticker and its exit runs to 40%.
- **Re-centring:** the line re-centres on every step.

---

## MP4 export pipeline

1. The exporter seeks the **same GSAP timeline** the preview uses to `frame / fps` for every frame. It draws each frame at full resolution into an offscreen canvas, so no interface is ever captured.
2. Each frame is snapshotted as a **lossless PNG** and streamed in ordered batches to the local service (`server/exportService.js`).
3. FFmpeg encodes the result: `libx264 · High profile · yuv420p · BT.709 tags · CRF 14 · +faststart`, with level 4.0 at 30 fps and 4.2 at 60 fps. This plays in QuickTime and on iPhone, and uploads to Instagram.

There is no screen recording and no WebM.

**Verification:**

1. Run `npm run dev` in one terminal.
2. Run `npm test` in another. This needs Playwright with Chromium (`npm i -D playwright && npx playwright install chromium`).

The test exports all four combinations (9:16 and 16:9, each at 30 and 60 fps) through the real pipeline, then checks:

- codec, profile, pixel format, size, fps and colour tags
- exact frame count
- fast-start (the moov atom comes before mdat)
- a PSNR comparison of decoded frames against the engine's own render of the same frames

Latest result: all four passed, with PSNR between 36 and 42 dB. The only difference is the normal 4:2:0 chroma at hard colour edges.

---

## Architecture

```
src/engine/
  project.js      sequence data, project schema, defaults, demo, normalise/migrate
  typography.js   font loading (built-in + uploaded), kerning-aware glyph measurement
  composition.js  responsive composition: auto line breaks, fit, alignment, per-format overrides
  presets.js      motion presets: GSAP tween builders + pure state → draw-instruction mappers
  engine.js       the shared timeline: builds one paused GSAP timeline, renderAt(ctx, t)
  renderer.js     draws a frame (flat fills, glyph-by-glyph, transforms, repeats)
  colors.js       colour system: core palette, combos, cycling, inversion
  exporter.js     MP4 pipeline (browser half)
  storage.js      IndexedDB autosave, named local projects, JSON download
server/
  exportService.js  MP4 pipeline (FFmpeg half), used by the Vite dev server and serve.js
  serve.js          standalone local server for `npm start`
src/ui/           React interface (panels, preview, transport, timeline, sequence editor, export dialog)
```

**Artwork layers (later):** projects already carry an empty `layers` array, and `renderer.drawFrame` has one place where a pass can draw transparent PNG or SVG artwork, above or below the type. Because the preview and the exporter both go through `Engine.renderAt`, artwork added there appears in both automatically. No engine rebuild is needed.

Fonts: Inter Tight and Inter are bundled locally under the SIL Open Font License (`public/fonts/OFL.txt`).
