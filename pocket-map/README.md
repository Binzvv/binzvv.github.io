# Pocket Map — San Francisco

An interactive prototype of a folding paper pocket map. The sheet is one
continuous, subdivided 3D surface that folds and unfolds the way paper does.
It is not a set of flipping cards.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static build in dist/ (relative paths, any sub-path)
```

URL flags: `?test` starts with the calibration print. `?open` unfolds on load.

## Using it

1. Click (or tap) the folded packet to unfold it.
2. Drag to pan. Scroll or pinch to zoom. `+`, `−` and `0` also work.
3. Click a landmark to drop a pin and open its card. `Esc` closes the card.
4. Move the pointer near a corner to lift it.
5. Press **Fold** (or `F`) to fold the map back into its cover.
6. Press `T` to swap the artwork for the calibration print.

## How the paper works

- **One surface.** `PaperSheet` builds a ~46k-vertex grid over the 3 × 2 panel
  sheet. The grid is denser near the three crease lines. Every frame, each
  vertex is mapped from its flat rest position through the active folds.
  UVs never change, so the artwork stays continuous across every crease.
- **Cylindrical creases** (`paper/bend.js`). Paper past a fold line wraps
  around a cylinder, then continues as a flap. The bend radius is tight at
  rest and softens while a fold is moving. Layers that are already stacked
  bend on smaller inner radii, so the folded packet nests and never
  intersects itself.
- **Flex.** The flap has its own curvature. It comes from the hinge's angular
  velocity, so the free edge trails behind the crease. It is clamped so it
  never passes through the table or the stack.
- **Mass and resistance.** GSAP sets the order and timing of the folds. Each
  crease follows its GSAP target through a damped spring with "crease
  memory": it sticks briefly before opening and snaps shut when closing. It
  also bounces slightly off the table and off the stack. The opened sheet
  keeps small residual angles at the creases, as real paper does.
- **Thickness and shading.** The front and back faces are separate meshes,
  offset by half the paper thickness along the deformed normals. An edge
  ribbon joins them. A soft directional shadow map handles self-shadowing
  between layers, and a fine normal map adds paper tooth.
- **Print layout.** The reverse is composed as seen from behind. The cover is
  printed upside down, because the last fold turns it over a horizontal
  crease. The calibration print (`T`) was used to check this.

## Data accuracy

| Data | Accuracy |
| --- | --- |
| 13 landmark positions and the walk's 5 stops | **Surveyed.** WGS 84 coordinates; card distances are great-circle. |
| Coastline, islands, lakes | Illustrative, hand-simplified. |
| Terrain (stipple, contours) | Illustrative. A smooth surface fitted to approximate summit heights, plus noise. |
| Parks, street grids, bridges, route line | Illustrative. |
| Sunrise and sunset times | Approximate, mid-month. |

Every dataset in `src/map/data.js` carries an `accuracy` flag. The same
distinction is printed on the sheet and shown under "About the data" in the
interface. Not for navigation.

## Layout

```
src/paper/bend.js        crease maths
src/paper/PaperSheet.js  deformable sheet, thickness, edge
src/scene/Stage.js       renderer, lights, hinges, GSAP choreography, camera, input
src/map/data.js          geography and copy, with accuracy flags
src/map/artwork.js       prints both faces (dithered terrain, contours, labels, key, cover)
src/map/testTexture.js   calibration print
src/App.jsx              React UI: fold button, zoom, card, data note
```
