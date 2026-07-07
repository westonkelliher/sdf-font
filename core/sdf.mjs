// Core SDF evaluation for glyphs — CPU mirror of the GLSL shader.
// A glyph is a skeleton of primitives; ink = points within (weight * widthMul) of the skeleton.
// Primitive encodings (plain arrays, first element is type):
//   ["s", x0,y0, x1,y1, w0,w1]        line segment, width multipliers lerped along it
//   ["q", x0,y0, cx,cy, x1,y1, w0,w1] quadratic bezier, width multipliers lerped by t
//   ["d", x,y, w]                     dot (zero-length stroke), width multiplier w
// Glyph: { adv, prims: [...], cuts?: [[px,py,nx,ny],...] }  cut: remove half-plane n·(P-p) > 0

const dot2 = (ax, ay, bx, by) => ax * bx + ay * by;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// returns [distanceToSegment, t]
export function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax, pay = py - ay, bax = bx - ax, bay = by - ay;
  const h = clamp(dot2(pax, pay, bax, bay) / (dot2(bax, bay, bax, bay) || 1e-12), 0, 1);
  const dx = pax - bax * h, dy = pay - bay * h;
  return [Math.sqrt(dx * dx + dy * dy), h];
}

// Quadratic bezier: returns [distance, t]  (iq-style analytic closest point)
export function sdBezier(px, py, ax, ay, bx, by, cx, cy) {
  // a = start, b = control, c = end
  let a_x = bx - ax, a_y = by - ay;               // A - control-start
  let b_x = ax - 2 * bx + cx, b_y = ay - 2 * by + cy;
  let c_x = a_x * 2, c_y = a_y * 2;
  let d_x = ax - px, d_y = ay - py;
  const bb = dot2(b_x, b_y, b_x, b_y);
  if (bb < 1e-12) {
    // degenerate: control at midpoint → straight segment
    return sdSegment(px, py, ax, ay, cx, cy);
  }
  const kk = 1 / bb;
  const kx = kk * dot2(a_x, a_y, b_x, b_y);
  const ky = kk * (2 * dot2(a_x, a_y, a_x, a_y) + dot2(d_x, d_y, b_x, b_y)) / 3;
  const kz = kk * dot2(d_x, d_y, a_x, a_y);
  const p = ky - kx * kx;
  const p3 = p * p * p;
  const q = kx * (2 * kx * kx - 3 * ky) + kz;
  let h = q * q + 4 * p3;
  let bestD = Infinity, bestT = 0;
  const evalAt = (t) => {
    t = clamp(t, 0, 1);
    const qx = d_x + (c_x + b_x * t) * t, qy = d_y + (c_y + b_y * t) * t;
    const dd = Math.sqrt(qx * qx + qy * qy);
    if (dd < bestD) { bestD = dd; bestT = t; }
  };
  if (h >= 0) {
    h = Math.sqrt(h);
    const x0 = (h - q) / 2, x1 = (-h - q) / 2;
    const uv0 = Math.cbrt(x0), uv1 = Math.cbrt(x1);
    evalAt(uv0 + uv1 - kx);
  } else {
    const z = Math.sqrt(-p);
    const v = Math.acos(q / (p * z * 2)) / 3;
    const m = Math.cos(v), n = Math.sin(v) * 1.7320508075688772;
    evalAt((m + m) * z - kx);
    evalAt((-n - m) * z - kx);
  }
  return [bestD, bestT];
}

const lerp = (a, b, t) => a + (b - a) * t;

// Signed distance of glyph ink at point (x,y). weight = half stroke width (em units).
export function glyphDist(glyph, x, y, weight) {
  let d = Infinity;
  for (const p of glyph.prims) {
    if (p[0] === "s") {
      const [dd, t] = sdSegment(x, y, p[1], p[2], p[3], p[4]);
      d = Math.min(d, dd - weight * lerp(p[5], p[6], t));
    } else if (p[0] === "q") {
      const [dd, t] = sdBezier(x, y, p[1], p[2], p[3], p[4], p[5], p[6]);
      d = Math.min(d, dd - weight * lerp(p[7], p[8], t));
    } else if (p[0] === "d") {
      const dx = x - p[1], dy = y - p[2];
      d = Math.min(d, Math.sqrt(dx * dx + dy * dy) - weight * p[3]);
    }
  }
  if (glyph.cuts) {
    for (const c of glyph.cuts) {
      // remove region where n·(P - p) > 0
      d = Math.max(d, (x - c[0]) * c[2] + (y - c[1]) * c[3]);
    }
  }
  return d;
}
