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
      { bg: [0, 0, 0], fill: [1, 1, 1], weight: opts.weight ?? font.metrics.weight,
        outline: opts.outline ?? 0, glow: 0, shear: opts.shear ?? 0, perRow: opts.perRow ?? false });
    gl.readPixels(0, 0, SZ, SZ, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    // stats (note: readPixels rows are bottom-up; flip y)
    let cov = 0, minx = SZ, miny = SZ, maxx = -1, maxy = -1, cx = 0, cyTop = 0, nTop = 0, cyBot = 0, nBot = 0;
    const grid = new Float32Array(144); // 12x12 signature
    const inked = new Uint8Array(SZ * SZ);
    for (let ry = 0; ry < SZ; ry++) {
      const y = SZ - 1 - ry;
      for (let x = 0; x < SZ; x++) {
        if (buf[(ry * SZ + x) * 4] > 60) {
          inked[y * SZ + x] = 1; cov++; cx += x;
          if (x < minx) minx = x; if (x > maxx) maxx = x;
          if (y < miny) miny = y; if (y > maxy) maxy = y;
          grid[Math.floor(y / (SZ / 12)) * 12 + Math.floor(x / (SZ / 12))]++;
          if (y < SZ / 2) { cyTop += x; nTop++; } else { cyBot += x; nBot++; }
        }
      }
    }
    return { cov, grid, inked, bbox: [minx, miny, maxx, maxy],
      topCx: nTop ? cyTop / nTop : 0, botCx: nBot ? cyBot / nBot : 0 };
  }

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

  // 9. per-row instancing renders the same ink as per-glyph (non-overlapping text)
  const pgA = render("nx", { size: 70 });
  const prA = render("nx", { size: 70, perRow: true });
  let diff9 = 0;
  for (let i = 0; i < SZ * SZ; i++) if (pgA.inked[i] !== prA.inked[i]) diff9++;
  check("perrow_matches_perglyph", diff9 < pgA.cov * 0.03, `cov=${pgA.cov} diffpx=${diff9}`);

  // 10. per-row union: overlapping outlines merge (interior arcs vanish → less ink)
  const ov = { outline: 0.012, tracking: -0.3, size: 70 };
  const sep = render("oo", ov);
  const uni = render("oo", { ...ov, perRow: true });
  check("perrow_outline_union", uni.cov < sep.cov * 0.97 && uni.cov > 100,
    `perglyph=${sep.cov} perrow=${uni.cov}`);

  res.glyphCount = chars.length;
  return res;
}
