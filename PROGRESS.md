# PROGRESS

## State: complete + verified (2026-07-07)
- Fieldline: rounded monoline sans, 87 glyphs (A-Z a-z 0-9 punctuation), kerning table.
- Glyph = SDF skeleton (seg / quad-bézier / dot, per-prim width mults, optional half-plane cuts — cuts unused so far).
- WebGL2 specimen at `./start.sh` (port 8402); sliders weight/outline/glow/italic/size.
- `node test/verify.mjs`: 18/18 PASS (nonblank, pairwise-distinct, weight axis, outline, shear, 4 metric checks, silhouette IoU 0.64 vs system sans, kerning, per-row union, + effects below). Screenshot artifact `out/specimen.png`.
- Stackable shader effects (field stage: clump smooth-min in row mode, animated wobble; shade stage: topography relief w/ fixed or mouse light, contour isolines). URL params override controls, e.g. `?perRow=1&clump=0.14&topo=1&contour=0.5`.

## Possible next steps
- Second style: contrast (thin horizontals) via per-prim width mults; or flat terminals via cuts.
- More kern pairs; hinting-ish gamma at tiny sizes; smooth-min joins at junctions.
- l vs I differentiation (tailed l) if Il1 ambiguity bothers.
