// Authoring helpers — these produce plain data (the glyph format is data, not code).

export const seg = (x0, y0, x1, y1, w0 = 1, w1 = w0) => ["s", x0, y0, x1, y1, w0, w1];
export const qb = (x0, y0, cx, cy, x1, y1, w0 = 1, w1 = w0) => ["q", x0, y0, cx, cy, x1, y1, w0, w1];
export const dt = (x, y, w = 1) => ["d", x, y, w];

// Elliptical arc as quadratic beziers. Angles in degrees, CCW. Splits so each
// piece spans <= 60deg (radial error < 0.2%). Returns array of prims.
export function arc(cx, cy, rx, ry, a0, a1, w0 = 1, w1 = w0) {
  const out = [];
  const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / 60));
  for (let i = 0; i < n; i++) {
    const s = (a0 + ((a1 - a0) * i) / n) * (Math.PI / 180);
    const e = (a0 + ((a1 - a0) * (i + 1)) / n) * (Math.PI / 180);
    const m = (s + e) / 2, k = 1 / Math.cos((e - s) / 2);
    const ws = w0 + ((w1 - w0) * i) / n, we = w0 + ((w1 - w0) * (i + 1)) / n;
    out.push([
      "q",
      cx + rx * Math.cos(s), cy + ry * Math.sin(s),
      cx + rx * Math.cos(m) * k, cy + ry * Math.sin(m) * k,
      cx + rx * Math.cos(e), cy + ry * Math.sin(e),
      ws, we,
    ]);
  }
  return out;
}

// full ellipse ring
export const ring = (cx, cy, rx, ry, w = 1) => arc(cx, cy, rx, ry, 0, 360, w, w);

// cut: half-plane removal. Keep side where n·(P-p) <= 0. n need not be unit — we normalize.
export function cut(px, py, nx, ny) {
  const l = Math.hypot(nx, ny);
  return [px, py, nx / l, ny / l];
}
