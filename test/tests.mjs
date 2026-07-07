// In-page verification: render glyphs via the real WebGL pipeline and assert on pixels.
const SZ = 160, GS = 100, PX = 30, PY = 118; // canvas, glyph size, pen pos

export async function runTests(font, theme, buildFont, SdfTextRenderer) {
  const cv = document.createElement("canvas");
  cv.width = SZ; cv.height = SZ;
  const R = new SdfTextRenderer(cv, buildFont(font), theme);
  const gl = R.gl;
  const buf = new Uint8Array(SZ * SZ * 4);

  function render(ch, opts = {}) {
    R.draw([{ text: ch, x: PX, y: PY, size: opts.size || GS, tracking: opts.tracking || 0 }],
      { bg: opts.bg || [0, 0, 0], fill: [1, 1, 1], weight: opts.weight ?? font.metrics.weight,
        outline: opts.outline ?? 0, glow: 0, shear: opts.shear ?? 0, merge: opts.merge ?? false,
        clump: opts.clump ?? 0, wobble: opts.wobble ?? 0, bevel: opts.bevel ?? 0.75,
        shadow: opts.shadow ?? 0, topo: opts.topo ?? false,
        mouseLight: opts.mouseLight ?? false, mouse: opts.mouse,
        light: opts.light, time: opts.time ?? 0 });
    gl.readPixels(0, 0, SZ, SZ, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    // stats (note: readPixels rows are bottom-up; flip y)
    let cov = 0, minx = SZ, miny = SZ, maxx = -1, maxy = -1, cx = 0, cyTop = 0, nTop = 0, cyBot = 0, nBot = 0;
    const grid = new Float32Array(144); // 12x12 signature
    const inked = new Uint8Array(SZ * SZ);
    const red = new Uint8Array(SZ * SZ);
    for (let ry = 0; ry < SZ; ry++) {
      const y = SZ - 1 - ry;
      for (let x = 0; x < SZ; x++) {
        red[y * SZ + x] = buf[(ry * SZ + x) * 4];
        if (buf[(ry * SZ + x) * 4] > 60) {
          inked[y * SZ + x] = 1; cov++; cx += x;
          if (x < minx) minx = x; if (x > maxx) maxx = x;
          if (y < miny) miny = y; if (y > maxy) maxy = y;
          grid[Math.floor(y / (SZ / 12)) * 12 + Math.floor(x / (SZ / 12))]++;
          if (y < SZ / 2) { cyTop += x; nTop++; } else { cyBot += x; nBot++; }
        }
      }
    }
    return { cov, grid, inked, red, bbox: [minx, miny, maxx, maxy],
      topCx: nTop ? cyTop / nTop : 0, botCx: nBot ? cyBot / nBot : 0 };
  }
  // mean/std of red channel over a pixel mask
  function maskStats(red, mask) {
    let n = 0, s = 0, s2 = 0;
    for (let i = 0; i < SZ * SZ; i++) if (mask[i]) { n++; s += red[i]; s2 += red[i] * red[i]; }
    const mean = n ? s / n : 0;
    return { n, mean, std: n ? Math.sqrt(Math.max(0, s2 / n - mean * mean)) : 0 };
  }
  function morph(mask, iters, grow) { // erode (grow=0) / dilate (grow=1) ~1px per iter
    let m = mask;
    for (let k = 0; k < iters; k++) {
      const o = new Uint8Array(SZ * SZ);
      for (let y = 1; y < SZ - 1; y++) for (let x = 1; x < SZ - 1; x++) {
        const i = y * SZ + x;
        const hit = grow
          ? m[i] || m[i - 1] || m[i + 1] || m[i - SZ] || m[i + SZ]
          : m[i] && m[i - 1] && m[i + 1] && m[i - SZ] && m[i + SZ];
        o[i] = hit ? 1 : 0;
      }
      m = o;
    }
    return m;
  }
  const erode = (m, n) => morph(m, n, 0), dilate = (m, n) => morph(m, n, 1);

  const chars = Object.keys(font.glyphs);
  const res = { pass: true, checks: {} };
  const check = (name, ok, detail) => {
    res.checks[name] = { ok, detail };
    if (!ok) res.pass = false;
  };

  // 1. every glyph rasterizes (nonblank)
  const stats = {};
  let blank = [];
  for (const ch of chars) {
    stats[ch] = render(ch);
    if (stats[ch].cov < 40) blank.push(ch);
  }
  check("all_glyphs_nonblank", blank.length === 0, blank.join("") || `${chars.length} glyphs ok`);

  // 2. pairwise distinctness of signatures
  const allow = new Set(["I|l", "l|I"]); // grotesque sans: I and l are both plain stems
  const worst = { d: 1, pair: "" };
  const bad = [];
  for (let i = 0; i < chars.length; i++)
    for (let j = i + 1; j < chars.length; j++) {
      const a = stats[chars[i]], b = stats[chars[j]];
      let diff = 0;
      for (let k = 0; k < 144; k++) diff += Math.abs(a.grid[k] - b.grid[k]);
      const d = diff / Math.max(a.cov, b.cov);
      const key = chars[i] + "|" + chars[j];
      if (d < worst.d && !allow.has(key)) { worst.d = d; worst.pair = key; }
      if (d < 0.05 && !allow.has(key)) bad.push(key + ":" + d.toFixed(3));
    }
  check("glyphs_distinct", bad.length === 0,
    bad.slice(0, 8).join(" ") || `closest pair ${worst.pair} d=${worst.d.toFixed(3)}`);

  // 3. weight axis actually changes coverage
  const light = render("o", { weight: 0.025 }).cov;
  const bold = render("o", { weight: 0.08 }).cov;
  check("weight_axis", bold > light * 1.5, `light=${light} bold=${bold}`);

  // 4. outline mode punches out the interior of strokes
  const fill = render("O");
  const outl = render("O", { outline: 0.014 });
  let interior = 0;
  for (let i = 0; i < SZ * SZ; i++) if (fill.inked[i] && !outl.inked[i]) interior++;
  check("outline_mode", interior > fill.cov * 0.25 && outl.cov > 100,
    `fillcov=${fill.cov} outlinecov=${outl.cov} punched=${interior}`);

  // 5. italic shear tilts the glyph
  const it = render("H", { shear: 0.25 });
  check("italic_shear", it.topCx - it.botCx > 6, `topCx-botCx=${(it.topCx - it.botCx).toFixed(1)}`);

  // 6. metrics: measured ink extents match declared metrics
  const m = font.metrics;
  const capH = (s) => (PY - (SZ - 1 - s.bbox[3] === 0 ? 0 : 0)) - s.bbox[1]; // top of ink above baseline
  const H = stats["H"], x = stats["x"], l = stats["l"], gg = stats["g"];
  const capMeas = (PY - H.bbox[1]) / GS, xhMeas = (PY - x.bbox[1]) / GS;
  const ascMeas = (PY - l.bbox[1]) / GS, descMeas = (PY - gg.bbox[3]) / GS;
  check("metric_cap", Math.abs(capMeas - m.cap) < 0.03, capMeas.toFixed(3));
  check("metric_xh", Math.abs(xhMeas - m.xh) < 0.03, xhMeas.toFixed(3));
  check("metric_asc", Math.abs(ascMeas - m.asc) < 0.03, ascMeas.toFixed(3));
  check("metric_desc", Math.abs(descMeas - m.desc) < 0.04, descMeas.toFixed(3));

  // 7. silhouette sanity vs a real sans (soft legibility check, bbox-normalized IoU)
  const iou = {};
  const c2 = document.createElement("canvas");
  c2.width = SZ; c2.height = SZ;
  const ctx = c2.getContext("2d", { willReadFrequently: true });
  const refSig = (ch) => {
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, SZ, SZ);
    ctx.fillStyle = "#fff"; ctx.font = "100px sans-serif"; ctx.fillText(ch, PX, PY);
    const d = ctx.getImageData(0, 0, SZ, SZ).data;
    const ink = new Uint8Array(SZ * SZ);
    let bb = [SZ, SZ, -1, -1];
    for (let y = 0; y < SZ; y++) for (let xx = 0; xx < SZ; xx++)
      if (d[(y * SZ + xx) * 4] > 60) {
        ink[y * SZ + xx] = 1;
        bb = [Math.min(bb[0], xx), Math.min(bb[1], y), Math.max(bb[2], xx), Math.max(bb[3], y)];
      }
    return { ink, bb };
  };
  const normGrid = (ink, bb) => {
    const g = new Float32Array(400);
    const w = Math.max(1, bb[2] - bb[0]), h = Math.max(1, bb[3] - bb[1]);
    for (let y = bb[1]; y <= bb[3]; y++) for (let xx = bb[0]; xx <= bb[2]; xx++)
      if (ink[y * SZ + xx])
        g[Math.min(19, Math.floor(((y - bb[1]) / h) * 20)) * 20 + Math.min(19, Math.floor(((xx - bb[0]) / w) * 20))]++;
    const mx = Math.max(...g);
    return g.map((v) => v / mx);
  };
  let iouSum = 0;
  const iouSet = ["A", "B", "E", "H", "R", "n", "o", "e", "a", "s", "g", "k", "2", "5"];
  for (const ch of iouSet) {
    const mine = normGrid(stats[ch].ink ?? stats[ch].inked, stats[ch].bbox);
    const ref = refSig(ch);
    const rg = normGrid(ref.ink, ref.bb);
    let inter = 0, uni = 0;
    for (let k = 0; k < 400; k++) { inter += Math.min(mine[k], rg[k]); uni += Math.max(mine[k], rg[k]); }
    iou[ch] = +(inter / uni).toFixed(3);
    iouSum += inter / uni;
  }
  const iouMean = iouSum / iouSet.length;
  check("silhouette_vs_reference", iouMean > 0.4, { mean: +iouMean.toFixed(3), ...iou });

  // 8. kerning shortens problem pairs
  const kerned = R.measure("To", 100), unkerned = R.measure("T", 100) + R.measure("o", 100);
  check("kerning", kerned < unkerned - 3, `To=${kerned.toFixed(1)} vs T+o=${unkerned.toFixed(1)}`);

  // 9. merge mode renders the same ink as per-glyph (non-overlapping text)
  const pgA = render("nx", { size: 70 });
  const prA = render("nx", { size: 70, merge: true });
  let diff9 = 0;
  for (let i = 0; i < SZ * SZ; i++) if (pgA.inked[i] !== prA.inked[i]) diff9++;
  check("merge_matches_perglyph", diff9 < pgA.cov * 0.03, `cov=${pgA.cov} diffpx=${diff9}`);

  // 10. merge union: overlapping outlines merge (interior arcs vanish → less ink)
  const ov = { outline: 0.012, tracking: -0.3, size: 70 };
  const sep = render("oo", ov);
  const uni = render("oo", { ...ov, merge: true });
  check("merge_outline_union", uni.cov < sep.cov * 0.97 && uni.cov > 100,
    `perglyph=${sep.cov} merge=${uni.cov}`);

  // 10b. pixel ownership leaves no seams: overlapping fill matches per-glyph
  const fs = render("oo", { tracking: -0.3, size: 70 });
  const fm = render("oo", { tracking: -0.3, size: 70, merge: true });
  let seam = 0;
  for (let i = 0; i < SZ * SZ; i++) if (fs.inked[i] !== fm.inked[i]) seam++;
  check("merge_fill_seamless", seam < fs.cov * 0.02, `cov=${fs.cov} diffpx=${seam}`);

  // 11. clump (smooth-min) bulges the union between glyphs in merge mode
  const c0 = render("oo", { size: 70, tracking: -0.05, merge: true });
  const c1 = render("oo", { size: 70, tracking: -0.05, merge: true, clump: 0.2 });
  check("clump_smin", c1.cov > c0.cov + 30, `min=${c0.cov} smin=${c1.cov}`);

  // 11b. gradient-normalized AA: the clump bulge's soft edge band stays ~1px
  // wide, like a plain hard-min edge (soft pixels per perimeter pixel)
  const band = (r) => {
    let soft = 0, per = 0;
    for (let y = 1; y < SZ - 1; y++) for (let x = 1; x < SZ - 1; x++) {
      const i = y * SZ + x;
      if (r.red[i] > 20 && r.red[i] < 235) soft++;
      if (r.inked[i] && !(r.inked[i - 1] && r.inked[i + 1] && r.inked[i - SZ] && r.inked[i + SZ])) per++;
    }
    return soft / Math.max(per, 1);
  };
  const b0 = band(c0), b1 = band(c1);
  check("aa_band_1px", b1 < 2 && b1 < b0 * 1.35,
    `plain=${b0.toFixed(2)} clump=${b1.toFixed(2)} soft-px per edge-px`);

  // masks shared by the topo checks: flat 'O' core (plateau) and rim (bevel zone)
  const flat = render("O");
  const core = new Uint8Array(SZ * SZ);
  for (let i = 0; i < SZ * SZ; i++) core[i] = flat.red[i] >= 250 ? 1 : 0;
  const plateau = erode(core, 3);                    // safely inside the bevel
  const rim = new Uint8Array(SZ * SZ);
  for (let i = 0; i < SZ * SZ; i++) rim[i] = flat.inked[i] && !plateau[i] ? 1 : 0;
  // 12. topography mesa: flat plateau; bevel rim brighter windward. Uses the
  // convex stem 'l' — position splits fail on glyphs with counters ('O'),
  // where leeward *inner* edges face the light and cancel the asymmetry.
  const BV = 2; // test bevel (px): band wide enough to dominate the rim mask
  const flatL = render("l");
  const coreL = new Uint8Array(SZ * SZ);
  for (let i = 0; i < SZ * SZ; i++) coreL[i] = flatL.red[i] >= 250 ? 1 : 0;
  const platL = erode(coreL, 3);                       // sd < -3px: inside the bevel
  const dilL = dilate(flatL.inked, BV);                // out to the bevel base
  const cxL = (flatL.bbox[0] + flatL.bbox[2]) / 2;
  // mid-gray BACKGROUND: blind emboss must leave every flat pixel at exactly bg
  const topoL = render("l", { topo: true, bevel: BV, bg: [0.5, 0.5, 0.5] });
  const pS = maskStats(topoL.red, platL);
  // vertical stem: the light's x-component lights the left flank, darkens the
  // right — split the bevel band by x only (y-position says nothing about the
  // outward normal on a tall shape)
  let wS = 0, wN = 0, eS = 0, eN = 0;
  for (let i = 0; i < SZ * SZ; i++) if (dilL[i] && !platL[i]) {
    const dx = i % SZ - cxL;
    if (dx < -3) { wS += topoL.red[i]; wN++; }
    else if (dx > 3) { eS += topoL.red[i]; eN++; }
  }
  // far-corner bg sample: plateau (h=1) must match untouched bg (h=0) exactly
  let bgS = 0, bgN = 0;
  for (let y = 2; y < 12; y++) for (let x = 2; x < 12; x++) { bgS += topoL.red[y * SZ + x]; bgN++; }
  const bgMean = bgS / bgN;
  const rimAsym = wS / Math.max(wN, 1) - eS / Math.max(eN, 1);
  check("topo_blind_emboss", pS.n > 60 && pS.std < 3 && Math.abs(pS.mean - bgMean) < 3 &&
    rimAsym > 40,
    `plateau n=${pS.n} mean=${pS.mean.toFixed(1)} bg=${bgMean.toFixed(1)} std=${pS.std.toFixed(1)} rimAsym=${rimAsym.toFixed(1)}`);

  // 13. bevel width: wider bevel = wider sloped band (pixels off the plateau shade)
  const slopeN = (b) => {
    const r = render("O", { topo: true, bevel: b, bg: [0.5, 0.5, 0.5] });
    let n = 0;
    for (let i = 0; i < SZ * SZ; i++) if (Math.abs(r.red[i] - 127.5) > 25) n++;
    return n;
  };
  const s075 = slopeN(0.75), s5 = slopeN(5);
  check("bevel_width", s5 > s075 * 1.5 && s075 > 30, `bevel0.75=${s075}px bevel5=${s5}px`);

  // 14. mouse light: opposite mouse positions flip the rim shading
  const lit = (mx) => render("O", { topo: true, mouseLight: true, mouse: [mx, PY], bg: [0.5, 0.5, 0.5] });
  const La = lit(0), Lb = lit(SZ);
  let ldiff = 0, ln = 0;
  for (let i = 0; i < SZ * SZ; i++) if (rim[i]) { ldiff += Math.abs(La.red[i] - Lb.red[i]); ln++; }
  check("mouse_light", ln > 0 && ldiff / ln > 10, `rim meandiff=${(ldiff / ln).toFixed(1)}`);

  // 15. cast shadow: on a gray bg, dark pixels (shadow + dark flank) pile up on
  // the side away from the light, and flip with it ('l' again: convex)
  const darkSides = (light) => {
    const r = render("l", { topo: true, bevel: 4, shadow: 20, bg: [0.6, 0.6, 0.6], light });
    let left = 0, right = 0;
    for (let i = 0; i < SZ * SZ; i++) if (r.red[i] < 110) {
      const dx = i % SZ - cxL;
      if (dx > 4) right++; else if (dx < -4) left++;
    }
    return { left, right };
  };
  const sA = darkSides([-0.55, -0.7, 0.62]);           // light upper-left → dark right
  const sB = darkSides([0.55, 0.7, 0.62]);             // light lower-right → dark left
  check("cast_shadow", sA.right > 150 && sA.left < sA.right * 0.3 &&
    sB.left > 150 && sB.right < sB.left * 0.3,
    `A l/r=${sA.left}/${sA.right} | B l/r=${sB.left}/${sB.right}`);

  // 16. wobble distorts the field
  const w0 = render("H"), w1 = render("H", { wobble: 0.04, time: 0.8 });
  let wd = 0;
  for (let i = 0; i < SZ * SZ; i++) if (w0.inked[i] !== w1.inked[i]) wd++;
  check("wobble", w1.cov > 100 && wd > w0.cov * 0.04, `cov=${w0.cov} diffpx=${wd}`);

  // 17. effects stack: merge union + clump + topo mesa + wobble
  const st = render("no", { size: 70, merge: true, clump: 0.15, topo: true,
    wobble: 0.02, time: 0.5, bevel: 3, bg: [0.5, 0.5, 0.5] });
  let stN = 0;
  for (let i = 0; i < SZ * SZ; i++) if (Math.abs(st.red[i] - 127.5) > 20) stN++;
  check("effects_stack", stN > 150, `offbg=${stN}`);

  res.glyphCount = chars.length;
  return res;
}
