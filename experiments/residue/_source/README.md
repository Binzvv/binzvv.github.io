# Residue — experiment 01

*Easy to use. Difficult to forget.*

A page that remembers you. It does not animate, it accumulates.

## Behaviour

- **First visit.** The words are a ghost: white on grey, barely there.
  The statement and the ledger are the only things in black.
- **Presence.** Time on the page inks every letter a little, but only so much.
  Beyond that, ink goes where you stay: the letters near a resting pointer,
  or near the last touch, take on more of this visit. Nothing follows the
  pointer, and nothing is drawn at it.
- **Return.** Each visit writes the words again over the last ones, slightly
  out of register, like a hand going over something it doesn't want to lose.
  Letters you lingered on wear in. Letters you passed by stay faint.
  On arrival, past visits come back in the order they happened.
- **Ledger.** First seen, last seen and visit number. Precise and factual.
  A return within 30 minutes continues the same visit.
- **Forget.** One button. It asks once, focuses *No*, and *Escape* backs
  out. *Yes* lets the visits go, newest first, then begins again at visit 001.

Everything is stored in `localStorage` on this device (`residue.record.v1`).
Nothing leaves the browser.

## Structure

```
src/
  App.jsx              composition root: the only file that knows both layers
  system/              precise, predictable: record, ledger, type, layout
    memory.js          the record (read, write, compact, forget)
    Ledger.jsx
    system.css
  expression/          allowed to misbehave: lettering and how it remembers
    glyphs.js          PLACEHOLDER lettering: replace this
    composition.js     hand-placed positions, landscape and portrait
    retrace.js         per-visit offsets, seeded and stable
    presence.js        where ink goes, and how fast
    Residue.jsx        rendering, plus arrival and forgetting choreography
    expression.css
```

The layers share one thing, the record. The expression layer reads all of it
and writes only the ink of the live pass.

## Replacing the placeholder lettering

1. Draw each letter of `DIFFICULTTOFORGET` (D I F C U L T O R G E, with
   alternates welcome later) and export each as a single filled SVG path.
2. Scale each to a cap height of 140 units, origin top-left.
3. In `src/expression/glyphs.js`, set each entry to `{ width, d, kind: 'fill' }`,
   set `PLACEHOLDER = false`, and change `signature` so old ink is discarded.
4. Adjust `composition.js` if the new proportions want different placements.

## Tuning

| What | Where |
| --- | --- |
| ghost strength, ink per visit | `GHOST`, `PASS` in `Residue.jsx` |
| how quickly attention inks a letter | `ATTENTION` in `presence.js` |
| how much time alone can ink | `AMBIENT`, `AMBIENT_LIMIT` in `presence.js` |
| how far attention reaches | `reach` in `composition.js` |
| how far each retrace drifts | `retrace()` in `retrace.js` |
| what counts as the same visit | `SAME_VISIT_MS` in `memory.js` |

## Build

```
npm install
npm run dev      # local
npm run build    # writes ../index.html and ../assets/
```

The built page is served from `/experiments/residue/`. This `_source` folder
is ignored by GitHub Pages because its name begins with an underscore.
