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

// ---- uppercase --------------------------------------------------------------
{
  const R = L + 0.40;                       // right stem for H-width caps
  const ORX = 0.255, OCY = CAP / 2, ORY = OCY - W + O, OCX = SB + W + ORX; // round caps
  const EN = L + 0.33;                      // E/F/L bar reach

  // A: apex + legs + crossbar (crossbar endpoints computed on the legs)
  {
    const ax = 0.285, lx = 0.048, rx = 0.522, by = 0.215;
    const t = (TOP - by) / (TOP - BOT);
    const cxl = ax + (lx - ax) * t, cxr = ax + (rx - ax) * t;
    g["A"] = { adv: adv(rx), prims: [
      seg(ax, TOP, lx, BOT), seg(ax, TOP, rx, BOT), seg(cxl, by, cxr, by),
    ]};
  }
  {
    const mid = 0.375, bx = 0.26;
    const ty = (TOP + mid) / 2, tr = (TOP - mid) / 2;
    const by = (mid + BOT) / 2, br = (mid - BOT) / 2;
    g["B"] = { adv: adv(bx + br + 0.0), prims: [
      seg(L, BOT, L, TOP),
      seg(L, TOP, bx, TOP), ...arc(bx, ty, 0.135, tr, 90, -90), seg(bx, mid, L, mid),
      seg(L, mid, bx, mid), ...arc(bx, by, 0.165, br, 90, -90), seg(bx, BOT, L, BOT),
    ]};
  }
  g["C"] = { adv: adv(OCX + ORX * 0.94), prims: arc(OCX, OCY, ORX, ORY, 42, 318) };
  {
    const dx = 0.235, r = OCY - W;
    g["D"] = { adv: adv(dx + 0.26), prims: [
      seg(L, BOT, L, TOP), seg(L, TOP, dx, TOP), seg(L, BOT, dx, BOT),
      ...arc(dx, OCY, 0.26, r, 90, -90),
    ]};
  }
  g["E"] = { adv: adv(EN), prims: [
    seg(L, BOT, L, TOP), seg(L, TOP, EN, TOP), seg(L, 0.365, EN - 0.03, 0.365), seg(L, BOT, EN, BOT),
  ]};
  g["F"] = { adv: adv(EN) - 0.01, prims: [
    seg(L, BOT, L, TOP), seg(L, TOP, EN, TOP), seg(L, 0.36, EN - 0.03, 0.36),
  ]};
  g["G"] = { adv: adv(OCX + ORX), prims: [
    ...arc(OCX, OCY, ORX, ORY, 42, 360),
    seg(OCX + ORX - 0.17, OCY, OCX + ORX, OCY),
  ]};
  g["H"] = { adv: adv(R), prims: [
    seg(L, BOT, L, TOP), seg(R, BOT, R, TOP), seg(L, 0.355, R, 0.355),
  ]};
  g["I"] = { adv: adv(L), prims: [seg(L, BOT, L, TOP)] };
  {
    const jx = 0.315, r = 0.125, cy = 0.045 + 0.155;
    g["J"] = { adv: adv(jx), prims: [
      seg(jx, TOP, jx, cy), ...arc(jx - r, cy, r, cy - BOT, 0, -180),
    ]};
  }
  g["K"] = { adv: adv(R) - 0.015, prims: [
    seg(L, BOT, L, TOP), seg(L + 0.005, 0.32, 0.445, TOP), seg(0.19, 0.395, 0.475, BOT),
  ]};
  g["L"] = { adv: adv(EN) - 0.01, prims: [seg(L, BOT, L, TOP), seg(L, BOT, EN, BOT)] };
  {
    const R2 = L + 0.50, mx = (L + R2) / 2;
    g["M"] = { adv: adv(R2), prims: [
      seg(L, BOT, L, TOP), seg(R2, BOT, R2, TOP),
      seg(L, TOP, mx, 0.135), seg(R2, TOP, mx, 0.135),
    ]};
  }
  g["N"] = { adv: adv(R), prims: [
    seg(L, BOT, L, TOP), seg(R, BOT, R, TOP), seg(L, TOP, R, BOT),
  ]};
  g["O"] = { adv: adv(OCX + ORX), prims: ring(OCX, OCY, ORX, ORY) };
  {
    const mid = 0.33, px = 0.26, cy = (TOP + mid) / 2, r = (TOP - mid) / 2;
    g["P"] = { adv: adv(px + r * 1.0), prims: [
      seg(L, BOT, L, TOP),
      seg(L, TOP, px, TOP), ...arc(px, cy, 0.155, r, 90, -90), seg(px, mid, L, mid),
    ]};
    g["R"] = { adv: adv(0.485) - 0.01, prims: [
      ...g["P"].prims, seg(px + 0.01, mid, 0.485, BOT),
    ]};
  }
  g["Q"] = { adv: adv(OCX + ORX), prims: [
    ...ring(OCX, OCY, ORX, ORY),
    seg(OCX + 0.075, 0.155, OCX + 0.245, -0.045),
  ]};
  {
    const scx = 0.245, my = 0.36;
    const tcy = (TOP + my) / 2, tr = (TOP - my) / 2;
    const bcy = (my + BOT) / 2, br = (my - BOT) / 2;
    g["S"] = { adv: adv(scx + 0.155 + 0.0), prims: [
      ...arc(scx, tcy, 0.145, tr, 30, 270),
      ...arc(scx, bcy, 0.16, br, 90, -142),
    ]};
  }
  {
    const tw = 0.475, tx = SB + tw / 2 + W;
    g["T"] = { adv: 2 * (SB + W) + tw, prims: [
      seg(SB + W, TOP, SB + W + tw, TOP), seg(tx, BOT, tx, TOP),
    ]};
  }
  {
    const cy = 0.045 + 0.175;
    g["U"] = { adv: adv(R), prims: [
      seg(L, TOP, L, cy), seg(R, TOP, R, cy),
      ...arc((L + R) / 2, cy, (R - L) / 2, cy - BOT, 180, 360),
    ]};
  }
  g["V"] = { adv: adv(0.525), prims: [
    seg(0.052, TOP, 0.2885, BOT), seg(0.525, TOP, 0.2885, BOT),
  ]};
  {
    const p = [0.048, 0.208, 0.368, 0.528, 0.688];
    g["W"] = { adv: adv(p[4]), prims: [
      seg(p[0], TOP, p[1], BOT), seg(p[2], 0.545, p[1], BOT),
      seg(p[2], 0.545, p[3], BOT), seg(p[4], TOP, p[3], BOT),
    ]};
  }
  g["X"] = { adv: adv(0.50), prims: [
    seg(0.055, TOP, 0.50, BOT), seg(0.50, TOP, 0.055, BOT),
  ]};
  g["Y"] = { adv: adv(0.51), prims: [
    seg(0.052, TOP, 0.281, 0.315), seg(0.51, TOP, 0.281, 0.315), seg(0.281, 0.315, 0.281, BOT),
  ]};
  g["Z"] = { adv: adv(0.475), prims: [
    seg(0.065, TOP, 0.46, TOP), seg(0.46, TOP, 0.065, BOT), seg(0.065, BOT, 0.475, BOT),
  ]};
}

// ---- lowercase --------------------------------------------------------------
{
  const R = L + 0.30;                        // right stem for n/h/u
  const AY = 0.28;                           // arch spring height
  const ORX = 0.185, OCY = XH / 2, ORY = OCY - W + O, OCX = SB + W + ORX;
  const DOTY = 0.645;                        // i/j dot center

  const nArch = (l, r) => [
    ...arc((l + r) / 2, AY, (r - l) / 2, XT - AY + O, 180, 0),
    seg(r, BOT, r, AY),
  ];

  {
    const acx = 0.222, R2 = L + 0.295;
    g["a"] = { adv: adv(R2), prims: [
      ...arc(acx, 0.315, R2 - acx, XT - 0.315, 180, 0),   // top hood
      seg(R2, 0.33, R2, BOT),                             // right stem
      ...arc(acx, 0.152, 0.146, 0.152 - BOT, 38, 360),    // bowl
    ]};
  }
  g["b"] = { adv: adv(L + 2 * ORX), prims: [
    seg(L, BOT, L, AT), ...ring(L + ORX, OCY, ORX, ORY),
  ]};
  g["c"] = { adv: adv(OCX + ORX * 0.92), prims: arc(OCX, OCY, ORX, ORY, 45, 315) };
  g["d"] = { adv: adv(L + 2 * ORX), prims: [
    seg(L + 2 * ORX, BOT, L + 2 * ORX, AT), ...ring(L + ORX, OCY, ORX, ORY),
  ]};
  g["e"] = { adv: adv(OCX + ORX), prims: [
    ...arc(OCX, OCY, ORX, ORY, 0, 330),
    seg(OCX - ORX, OCY, OCX + ORX, OCY),
  ]};
  {
    const fx = 0.185, rh = 0.135, yh = 0.545;
    g["f"] = { adv: adv(fx + 0.135) - 0.02, prims: [
      seg(fx, BOT, fx, yh), ...arc(fx + rh, yh, rh, AT - yh, 180, 60),
      seg(0.052, 0.455, fx + 0.135, 0.455),
    ]};
  }
  {
    const R2 = L + 2 * ORX, rg = 0.15, hy = -0.045;
    g["g"] = { adv: adv(R2), prims: [
      ...ring(L + ORX, OCY, ORX, ORY),
      seg(R2, XT, R2, hy), ...arc(R2 - rg, hy, rg, hy - DB, 0, -180),
    ]};
  }
  g["h"] = { adv: adv(R), prims: [seg(L, BOT, L, AT), ...nArch(L, R)] };
  g["i"] = { adv: adv(L), prims: [seg(L, BOT, L, XT), dt(L, DOTY, 1.1)] };
  {
    const jx = 0.185, rj = 0.125, hy = -0.045;
    g["j"] = { adv: adv(jx) - 0.02, prims: [
      seg(jx, XT, jx, hy), ...arc(jx - rj, hy, rj, hy - DB, 0, -180),
      dt(jx, DOTY, 1.1),
    ]};
  }
  g["k"] = { adv: adv(0.39) - 0.015, prims: [
    seg(L, BOT, L, AT), seg(L + 0.005, 0.235, 0.365, XT), seg(0.175, 0.30, 0.39, BOT),
  ]};
  g["l"] = { adv: adv(L), prims: [seg(L, BOT, L, AT)] };
  {
    const M1 = L + 0.26, M2 = L + 0.52;
    g["m"] = { adv: adv(M2), prims: [
      seg(L, BOT, L, XT), ...nArch(L, M1), ...nArch(M1, M2),
    ]};
  }
  g["n"] = { adv: adv(R), prims: [seg(L, BOT, L, XT), ...nArch(L, R)] };
  g["o"] = { adv: adv(OCX + ORX), prims: ring(OCX, OCY, ORX, ORY) };
  g["p"] = { adv: adv(L + 2 * ORX), prims: [
    seg(L, DB, L, XT), ...ring(L + ORX, OCY, ORX, ORY),
  ]};
  g["q"] = { adv: adv(L + 2 * ORX), prims: [
    seg(L + 2 * ORX, DB, L + 2 * ORX, XT), ...ring(L + ORX, OCY, ORX, ORY),
  ]};
  g["r"] = { adv: adv(L + 0.145 + 0.09) - 0.02, prims: [
    seg(L, BOT, L, XT), ...arc(L + 0.145, 0.305, 0.145, XT - 0.305 + O, 180, 55),
  ]};
  {
    const scx = 0.185, my = 0.255;
    const tcy = (XT + my) / 2, tr = (XT - my) / 2 + O;
    const bcy = (my + BOT) / 2, br = (my - BOT) / 2 + O;
    g["s"] = { adv: adv(scx + 0.12), prims: [
      ...arc(scx, tcy, 0.108, tr, 30, 270),
      ...arc(scx, bcy, 0.12, br, 90, -142),
    ]};
  }
  {
    const tx = 0.16, rt = 0.12, hy = BOT + 0.115;
    g["t"] = { adv: adv(tx + rt) - 0.02, prims: [
      seg(tx, 0.615, tx, hy), ...arc(tx + rt, hy, rt, hy - BOT, 180, 305),
      seg(0.05, 0.455, tx + 0.135, 0.455),
    ]};
  }
  {
    const cy = BOT + 0.155;
    g["u"] = { adv: adv(R), prims: [
      seg(L, XT, L, cy), ...arc((L + R) / 2, cy, (R - L) / 2, cy - BOT + O, 180, 360),
      seg(R, XT, R, BOT),
    ]};
  }
  g["v"] = { adv: adv(0.36), prims: [
    seg(0.05, XT, 0.205, BOT), seg(0.36, XT, 0.205, BOT),
  ]};
  {
    const p = [0.045, 0.16, 0.275, 0.39, 0.505];
    g["w"] = { adv: adv(p[4]), prims: [
      seg(p[0], XT, p[1], BOT), seg(p[2], 0.38, p[1], BOT),
      seg(p[2], 0.38, p[3], BOT), seg(p[4], XT, p[3], BOT),
    ]};
  }
  g["x"] = { adv: adv(0.365), prims: [
    seg(0.05, XT, 0.365, BOT), seg(0.365, XT, 0.05, BOT),
  ]};
  {
    // straight-tail y: right stroke runs x-height -> descender; left stroke meets it
    const x0 = 0.05, x1 = 0.36, xe = 0.115;
    const t = (XT - 0.03) / (XT - DB), mx = x1 + (xe - x1) * t;
    g["y"] = { adv: adv(x1), prims: [
      seg(x0, XT, mx, 0.03), seg(x1, XT, xe, DB),
    ]};
  }
  g["z"] = { adv: adv(0.36), prims: [
    seg(0.06, XT, 0.35, XT), seg(0.35, XT, 0.06, BOT), seg(0.06, BOT, 0.36, BOT),
  ]};
}

// ---- digits (uniform advance, tabular) --------------------------------------
{
  const DA = 0.52, CX = DA / 2; // all digits share advance; center at CX
  g["0"] = { adv: DA, prims: ring(CX, CAP / 2, 0.185, CAP / 2 - W + O) };
  g["1"] = { adv: DA, prims: [
    seg(CX + 0.02, TOP, CX + 0.02, BOT), seg(CX + 0.02, TOP, 0.115, 0.52),
  ]};
  g["2"] = { adv: DA, prims: [
    ...arc(CX - 0.025, 0.505, 0.155, TOP - 0.505, 162, 0),
    qb(CX + 0.13, 0.505, CX + 0.10, 0.20, 0.075, BOT),
    seg(0.075, BOT, DA - 0.075, BOT),
  ]};
  {
    const my = 0.37;
    const tcy = (TOP + my) / 2, bcy = (my + BOT) / 2;
    g["3"] = { adv: DA, prims: [
      ...arc(CX - 0.02, tcy, 0.15, (TOP - my) / 2, 150, -90),
      ...arc(CX - 0.02, bcy, 0.165, (my - BOT) / 2, 90, -150),
    ]};
  }
  {
    const vx = CX + 0.095, by = 0.205;
    g["4"] = { adv: DA, prims: [
      seg(vx, TOP, 0.055, by), seg(0.055, by, DA - 0.045, by), seg(vx, TOP, vx, BOT),
    ]};
  }
  g["5"] = { adv: DA, prims: [
    seg(0.10, TOP, DA - 0.10, TOP), seg(0.10, TOP, 0.09, 0.40),
    ...arc(CX - 0.02, 0.235, 0.175, 0.235 - BOT, 128, -160),
  ]};
  {
    const cy = 0.195, ry = cy - BOT + O;
    g["6"] = { adv: DA, prims: [
      ...ring(CX - 0.02, cy, 0.165, ry),
      ...arc(CX + 0.155, cy + 0.02, 0.34, 0.46, 100, 176),
    ]};
  }
  g["7"] = { adv: DA, prims: [
    seg(0.06, TOP, DA - 0.06, TOP), seg(DA - 0.06, TOP, 0.145, BOT),
  ]};
  {
    const ty = 0.505, by = 0.20;
    g["8"] = { adv: DA, prims: [
      ...ring(CX, ty, 0.135, TOP + O - ty),
      ...ring(CX, by, 0.16, by - BOT + O),
    ]};
  }
  {
    const cy = CAP - 0.195, ry = TOP + O - cy;
    g["9"] = { adv: DA, prims: [
      ...ring(CX + 0.02, cy, 0.165, ry),
      ...arc(CX - 0.155, cy - 0.02, 0.34, 0.46, 280, 356),
    ]};
  }
}

// ---- punctuation -------------------------------------------------------------
{
  const DW = 1.15;                 // dot weight multiplier
  const P = SB + W * DW;           // dot center x
  const advd = 2 * P;
  const comma = (x, y) => [dt(x, y, DW), qb(x + 0.01, y - 0.03, x + 0.005, y - 0.10, x - 0.045, y - 0.145, 0.7, 0.55)];
  g["."] = { adv: advd, prims: [dt(P, W * DW)] };
  g[","] = { adv: advd, prims: comma(P, W * DW) };
  g[":"] = { adv: advd, prims: [dt(P, W * DW), dt(P, 0.42)] };
  g[";"] = { adv: advd, prims: [dt(P, 0.42, DW), ...comma(P, W * DW)] };
  g["!"] = { adv: advd, prims: [dt(P, W * DW), seg(P, 0.26, P, TOP, 1.05, 1.1)] };
  {
    const qx = 0.19, cy = 0.525;
    g["?"] = { adv: 0.42, prims: [
      ...arc(qx, cy, 0.145, TOP - cy, 155, -35),
      qb(qx + 0.145 * Math.cos(-0.611), cy + (TOP - cy) * Math.sin(-0.611), qx + 0.04, 0.30, qx + 0.005, 0.245),
      dt(qx + 0.005, W * DW, DW),
    ]};
  }
  g["'"] = { adv: advd, prims: [seg(P, 0.545, P, TOP + 0.005, 0.9, 1.0)] };
  g['"'] = { adv: advd + 0.115, prims: [
    seg(P, 0.545, P, TOP + 0.005, 0.9, 1.0), seg(P + 0.115, 0.545, P + 0.115, TOP + 0.005, 0.9, 1.0),
  ]};
  {
    const r = 0.20, k = 0.34; // parens: shallow arcs
    g["("] = { adv: 0.31, prims: arc(0.077 + k, 0.25, k, 0.52, 128, 232) };
    g[")"] = { adv: 0.31, prims: arc(0.233 - k, 0.25, k, 0.52, -52, 52) };
  }
  g["["] = { adv: 0.30, prims: [
    seg(0.085, -0.09, 0.085, 0.66), seg(0.085, 0.66, 0.225, 0.66), seg(0.085, -0.09, 0.225, -0.09),
  ]};
  g["]"] = { adv: 0.30, prims: [
    seg(0.215, -0.09, 0.215, 0.66), seg(0.215, 0.66, 0.075, 0.66), seg(0.215, -0.09, 0.075, -0.09),
  ]};
  g["-"] = { adv: 0.36, prims: [seg(0.075, 0.26, 0.285, 0.26)] };
  g["_"] = { adv: 0.46, prims: [seg(0.045, -0.11, 0.415, -0.11)] };
  g["+"] = { adv: 0.50, prims: [seg(0.08, 0.26, 0.42, 0.26), seg(0.25, 0.09, 0.25, 0.43)] };
  g["="] = { adv: 0.50, prims: [seg(0.08, 0.17, 0.42, 0.17), seg(0.08, 0.35, 0.42, 0.35)] };
  g["/"] = { adv: 0.36, prims: [seg(0.045, -0.06, 0.315, 0.72)] };
  g["\\"] = { adv: 0.36, prims: [seg(0.045, 0.72, 0.315, -0.06)] };
  g["*"] = { adv: 0.40, prims: [0, 60, 120].map((a) => {
    const r = 0.115, x = 0.20, y = 0.545;
    const c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180);
    return seg(x - r * c, y - r * s, x + r * c, y + r * s, 0.85, 0.85);
  })};
  g["#"] = { adv: 0.56, prims: [
    seg(0.155, 0.02, 0.235, 0.68), seg(0.325, 0.02, 0.405, 0.68),
    seg(0.075, 0.245, 0.475, 0.245), seg(0.085, 0.455, 0.485, 0.455),
  ]};
  {
    // %: two rings + slash
    g["%"] = { adv: 0.72, prims: [
      ...ring(0.175, 0.545, 0.105, 0.105), ...ring(0.545, 0.155, 0.105, 0.105),
      seg(0.155, 0.02, 0.565, 0.68),
    ]};
  }
  {
    // &: bottom-heavy double loop + leg
    g["&"] = { adv: 0.62, prims: [
      ...ring(0.235, 0.51, 0.115, 0.135),
      ...arc(0.235, 0.185, 0.175, 0.185 - BOT, 55, 415),
      seg(0.30, 0.29, 0.545, BOT),
    ]};
  }
  {
    // @: ring + outer arc
    const cx = 0.36, cy = 0.27;
    g["@"] = { adv: 0.76, prims: [
      ...ring(cx, cy, 0.115, 0.115),
      seg(cx + 0.115, 0.385, cx + 0.115, 0.20),
      ...arc(cx + 0.115 - 0.09, 0.20, 0.09, 0.115, 0, -80),
      ...arc(cx, cy, 0.30, 0.30, 15, 345),
    ]};
  }
  g["<"] = { adv: 0.48, prims: [seg(0.40, 0.44, 0.085, 0.26), seg(0.085, 0.26, 0.40, 0.08)] };
  g[">"] = { adv: 0.48, prims: [seg(0.08, 0.44, 0.395, 0.26), seg(0.395, 0.26, 0.08, 0.08)] };
}

// ---- kerning (em adjustments for problem pairs) -----------------------------
const kern = {};
const K = (lefts, rights, v) => {
  for (const a of lefts) for (const b of rights) kern[a + b] = v;
};
K("T", "aceorsuvwyz", -0.062); K("T", ".,", -0.05);
K("Y", "aceoqsu", -0.055); K("Y", ".,", -0.06);
K("V", "aceoq", -0.038); K("VWvw", ".,", -0.05);
K("W", "aceoq", -0.025);
K("FP", "aceoq", -0.025); K("FP", ".,", -0.09);
K("L", "TVWY", -0.05); K("A", "TVWY", -0.05);
K("TVWY", "A", -0.05);
K("r", ".,", -0.045);
K("f", ".,", -0.03);

export const font = {
  name: "Fieldline",
  metrics: { cap: CAP, xh: XH, asc: ASC, desc: DESC, weight: W, linegap: 1.3, space: 0.26 },
  kern,
  glyphs: g,
};
