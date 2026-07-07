// "Fieldline" — a rounded monoline sans defined entirely by SDF skeletons.
// Each glyph is a skeleton of segments / quadratic beziers / dots; the ink is
// every point within (weight × widthMul) of the skeleton. Weight IS the
// variable-font axis. Metrics/skeleton coords are em units, baseline y=0.
import { seg, qb, dt, arc, ring, cut } from "./helpers.mjs";

// ---- style constants -------------------------------------------------------
const W = 0.045;      // default half stroke width (stroke = 0.09 em)
const CAP = 0.70, XH = 0.50, ASC = 0.72, DESC = -0.20;
const O = 0.012;      // round-shape overshoot
const SB = 0.032;     // side bearing (to ink edge)
const L = SB + W;     // typical left stem center x
// metric-touching skeleton extents (ink reaches the line at default weight)
const TOP = CAP - W, BOT = W, XT = XH - W, AT = ASC - W, DB = DESC + W;

const g = {}; // glyphs

// helper: advance for a glyph whose rightmost skeleton x is `right`
const adv = (right) => +(right + W + SB).toFixed(3);

// ---- uppercase (starter set) ----------------------------------------------
{
  const R = L + 0.40; // right stem center for H-width caps
  g["H"] = { adv: adv(R), prims: [
    seg(L, BOT, L, TOP), seg(R, BOT, R, TOP), seg(L, 0.34, R, 0.34),
  ]};
  const orx = 0.255, ocy = CAP / 2, ory = ocy - W + O, ocx = SB + W + orx;
  g["O"] = { adv: adv(ocx + orx), prims: ring(ocx, ocy, orx, ory) };
}

// ---- lowercase (starter set) ----------------------------------------------
{
  const R = L + 0.30; // right stem for n
  const ay = 0.28;    // arch spring height
  g["n"] = { adv: adv(R), prims: [
    seg(L, BOT, L, XT),
    ...arc((L + R) / 2, ay, (R - L) / 2, XT - ay + O, 180, 0),
    seg(R, BOT, R, ay),
  ]};
  const orx = 0.185, ocy = XH / 2, ory = ocy - W + O, ocx = SB + W + orx;
  g["o"] = { adv: adv(ocx + orx), prims: ring(ocx, ocy, orx, ory) };
  g["l"] = { adv: adv(L), prims: [seg(L, BOT, L, AT)] };
  const ecx = SB + W + orx, ecy = XH / 2;
  g["e"] = { adv: adv(ecx + orx), prims: [
    ...arc(ecx, ecy, orx, ory, 0, 330),
    seg(ecx - orx, ecy, ecx + orx, ecy),
  ]};
}

export const font = {
  name: "Fieldline",
  metrics: { cap: CAP, xh: XH, asc: ASC, desc: DESC, weight: W, linegap: 1.3, space: 0.26 },
  glyphs: g,
};
