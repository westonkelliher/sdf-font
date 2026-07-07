# sdf-font — Fieldline

A font *defined* by signed distance fields: every glyph is a skeleton of
**line segments + quadratic béziers** (plus dots); the letterform is the set of
points within `weight` of the skeleton, evaluated live in a WebGL2 fragment
shader. No outlines, no rasterized atlas.

Payoffs: resolution independence, a real weight axis (distance offset),
outline / glow / italic for free — one distance field, many styles.

## Run
```
./start.sh                 # serve + open specimen (sliders: weight/outline/glow/italic/size)
node test/verify.mjs       # headless-chrome pixel-readback verification (12 checks)
node tools/rast.mjs "Hno"  # ASCII proof of any glyph, no browser
```

## Layout
- `font/glyphs.mjs` — 87 glyph skeletons (data) + metrics + kerning; `font/helpers.mjs` builders
- `core/sdf.mjs` — CPU mirror of the shader SDF math
- `src/renderer.mjs` — WebGL2: prims packed in an RGBA32F texture, instanced quads
- `src/theme.mjs` — all colors, OKLCH → sRGB
- `test/` — in-page pixel tests + headless runner
