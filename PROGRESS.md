# PROGRESS

## State: complete + verified (2026-07-07)
- Fieldline: rounded monoline sans, 87 glyphs (A-Z a-z 0-9 punctuation), kerning table.
- Glyph = SDF skeleton (seg / quad-bézier / dot, per-prim width mults, optional half-plane cuts — cuts unused so far).
- WebGL2 specimen at `./start.sh` (port 8402); sliders weight/outline/glow/italic/size.
- `node test/verify.mjs`: 12/12 PASS (nonblank, pairwise-distinct, weight axis, outline, shear, 4 metric checks, silhouette IoU 0.64 vs system sans, kerning). Screenshot artifact `out/specimen.png`.

## Possible next steps
- Second style: contrast (thin horizontals) via per-prim width mults; or flat terminals via cuts.
- More kern pairs; hinting-ish gamma at tiny sizes; smooth-min joins at junctions.
- l vs I differentiation (tailed l) if Il1 ambiguity bothers.
