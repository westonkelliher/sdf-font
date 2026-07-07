#!/usr/bin/env node
// CPU rasterizer for fast glyph iteration.
// usage: node tools/rast.mjs "Hno" [--h 36] [--weight 0.045]
import { glyphDist } from "../core/sdf.mjs";
import { font } from "../font/glyphs.mjs";

const args = process.argv.slice(2);
let text = "H", H = 34, weight = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--h") H = +args[++i];
  else if (args[i] === "--weight") weight = +args[++i];
  else text = args[i];
}
weight = weight ?? font.metrics.weight;

const top = font.metrics.asc + 0.06, bot = font.metrics.desc - 0.06;
const rows = H;
const scale = rows / (top - bot); // px per em
const SH = ["  ", "..", "::", "==", "##"]; // 2 chars per sample for aspect

for (const ch of text) {
  const g = font.glyphs[ch];
  if (!g) { console.log(`(no glyph '${ch}')`); continue; }
  const cols = Math.ceil(g.adv * scale) + 2;
  const lines = [];
  for (let r = 0; r < rows; r++) {
    const y = top - ((r + 0.5) / rows) * (top - bot);
    let line = "";
    for (let c = 0; c < cols; c++) {
      const x = (c + 0.5) / scale - 0.03;
      const d = glyphDist(g, x, y, weight);
      // coverage estimate from distance (px units)
      const cov = Math.min(1, Math.max(0, 0.5 - d * scale));
      line += SH[Math.round(cov * 4)];
      // baseline / metric guides on empty cells
      if (cov === 0) {
        const near = (v) => Math.abs(y - v) < 0.5 / scale;
        if (near(0) || near(font.metrics.cap) || near(font.metrics.xh))
          line = line.slice(0, -2) + " _";
      }
    }
    lines.push(line);
  }
  console.log(`--- '${ch}' adv=${g.adv} ---`);
  console.log(lines.join("\n"));
}
