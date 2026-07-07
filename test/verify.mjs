#!/usr/bin/env node
// Headless verification: serve the site, load ?test=1 in headless Chrome,
// parse the in-page pixel-readback test results. Also saves a specimen screenshot.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const run = promisify(execFile);
import { extname, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const MIME = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css" };

const server = createServer(async (req, res) => {
  try {
    const path = req.url.split("?")[0];
    const file = join(root, path === "/" ? "index.html" : path);
    res.setHeader("Content-Type", MIME[extname(file)] || "application/octet-stream");
    res.end(await readFile(file));
  } catch { res.statusCode = 404; res.end("nope"); }
});
await new Promise((r) => server.listen(0, r));
const port = server.address().port;

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
const flags = [
  "--headless=new", "--disable-gpu", "--use-angle=swiftshader-webgl",
  "--enable-unsafe-swiftshader", "--hide-scrollbars", "--virtual-time-budget=15000",
  "--no-first-run", "--disable-extensions", "--disable-background-networking",
  "--user-data-dir=" + mkdtempSync(join(tmpdir(), "sdf-font-chrome-")),
];
const { stdout: out } = await run("google-chrome",
  [...flags, "--dump-dom", `http://127.0.0.1:${port}/?test=1`],
  { encoding: "utf8", timeout: 90000, maxBuffer: 32 * 1024 * 1024 });

const title = (out.match(/<title>([^<]*)<\/title>/) || [])[1];
const body = (out.match(/<div id="test-results"[^>]*>([\s\S]*?)<\/div>/) || [])[1] || "";
const decoded = body.replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
let results = null;
try { results = JSON.parse(decoded); } catch { }

console.log("title:", title);
if (results) {
  for (const [k, v] of Object.entries(results.checks))
    console.log(` ${v.ok ? "PASS" : "FAIL"} ${k}: ${typeof v.detail === "object" ? JSON.stringify(v.detail) : v.detail}`);
  console.log(`glyphs: ${results.glyphCount}`);
} else console.log("no results parsed; raw:", decoded.slice(0, 800));

// screenshot artifact of the real specimen page
try {
  await run("google-chrome", [...flags, "--screenshot=" + join(root, "out", "specimen.png"),
    "--window-size=1360,980", `http://127.0.0.1:${port}/`],
    { encoding: "utf8", timeout: 90000 });
  console.log("screenshot: out/specimen.png");
} catch (e) { console.log("screenshot failed (nonfatal)"); }

server.close();
process.exit(title === "PASS" && results?.pass ? 0 : 1);
