// WebGL2 renderer: evaluates glyph SDFs (skeleton + weight offset) per fragment.
// Prims are packed into an RGBA32F texture, 3 texels per prim:
//   t0 = (type, w0, w1, 0)   type 1=seg 2=qbez 3=dot 4=cut
//   t1 = seg:(x0,y0,x1,y1)  qbez:(x0,y0,cx,cy)  dot:(x,y,_,_)  cut:(px,py,nx,ny)
//   t2 = qbez:(x1,y1,0,0)   others unused
const TEXW = 1024;

const VS = `#version 300 es
layout(location=0) in vec2 quad;
layout(location=1) in vec3 pen;    // pen x,y (px), px-per-em
layout(location=2) in vec4 bbox;   // glyph bbox (em)
layout(location=3) in vec2 prim;   // offset, count
uniform vec2 u_view;
uniform float u_pad;               // quad padding (em)
uniform float u_shear;             // italic
out vec2 v_em;
flat out vec2 v_prim;
flat out float v_scale;
void main() {
  vec2 em = mix(bbox.xy - u_pad, bbox.zw + u_pad, quad);
  v_em = em;
  v_prim = prim;
  v_scale = pen.z;
  vec2 px = pen.xy + vec2(em.x + u_shear * em.y, -em.y) * pen.z;
  gl_Position = vec4((px / u_view * 2.0 - 1.0) * vec2(1, -1), 0, 1);
}`;

const FS = `#version 300 es
precision highp float;
uniform sampler2D u_font;
uniform sampler2D u_rows;  // per-row glyph table: (primOff, primCount, dxEm, dyEm)
uniform int u_mode;        // 0 = instance per glyph, 1 = instance per row
uniform float u_weight;    // half stroke width (em)
uniform float u_outline;   // outline half width (em); 0 = fill
uniform float u_glow;      // glow strength 0..1
uniform vec3 u_fill, u_ocol, u_gcol;
in vec2 v_em;
flat in vec2 v_prim;
flat in float v_scale;
out vec4 frag;

vec4 fetch(int i) { return texelFetch(u_font, ivec2(i % ${TEXW}, i / ${TEXW}), 0); }
float dot2(vec2 v) { return dot(v, v); }

vec2 sdSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-12), 0.0, 1.0);
  return vec2(length(pa - ba * h), h);
}
vec2 sdBez(vec2 pos, vec2 A, vec2 B, vec2 C) { // A start, B control, C end
  vec2 a = B - A, b = A - 2.0*B + C, c = a * 2.0, d = A - pos;
  float bb = dot(b, b);
  if (bb < 1e-12) return sdSeg(pos, A, C);
  float kk = 1.0 / bb;
  float kx = kk * dot(a, b);
  float ky = kk * (2.0 * dot(a, a) + dot(d, b)) / 3.0;
  float kz = kk * dot(d, a);
  float p = ky - kx * kx, p3 = p * p * p;
  float q = kx * (2.0 * kx * kx - 3.0 * ky) + kz;
  float h = q * q + 4.0 * p3;
  float bestD = 1e9, bestT = 0.0;
  if (h >= 0.0) {
    h = sqrt(h);
    vec2 x = (vec2(h, -h) - q) / 2.0;
    vec2 uv = sign(x) * pow(abs(x), vec2(1.0 / 3.0));
    float t = clamp(uv.x + uv.y - kx, 0.0, 1.0);
    bestD = length(d + (c + b * t) * t); bestT = t;
  } else {
    float z = sqrt(-p);
    float v = acos(q / (p * z * 2.0)) / 3.0;
    float m = cos(v), n = sin(v) * 1.732050808;
    float t0 = clamp((m + m) * z - kx, 0.0, 1.0);
    float t1 = clamp((-n - m) * z - kx, 0.0, 1.0);
    float d0 = length(d + (c + b * t0) * t0);
    float d1 = length(d + (c + b * t1) * t1);
    if (d0 < d1) { bestD = d0; bestT = t0; } else { bestD = d1; bestT = t1; }
  }
  return vec2(bestD, bestT);
}

float glyphDist(vec2 p, int off, int n) {
  float d = 1e9;
  for (int i = 0; i < n; i++) {
    vec4 t0 = fetch((off + i) * 3);
    vec4 t1 = fetch((off + i) * 3 + 1);
    int ty = int(t0.x);
    if (ty == 1) {
      vec2 r = sdSeg(p, t1.xy, t1.zw);
      d = min(d, r.x - u_weight * mix(t0.y, t0.z, r.y));
    } else if (ty == 2) {
      vec4 t2 = fetch((off + i) * 3 + 2);
      vec2 r = sdBez(p, t1.xy, t1.zw, t2.xy);
      d = min(d, r.x - u_weight * mix(t0.y, t0.z, r.y));
    } else if (ty == 3) {
      d = min(d, length(p - t1.xy) - u_weight * t0.y);
    } else if (ty == 4) {
      d = max(d, dot(p - t1.xy, t1.zw));
    }
  }
  return d;
}

void main() {
  float d;                            // em units; skeleton offset already applied
  if (u_mode == 1) {
    // union all glyphs of the row: each glyph keeps its own cuts, then min
    int roff = int(v_prim.x), rn = int(v_prim.y);
    d = 1e9;
    for (int i = 0; i < rn; i++) {
      vec4 g = texelFetch(u_rows, ivec2((roff + i) % ${TEXW}, (roff + i) / ${TEXW}), 0);
      d = min(d, glyphDist(v_em - g.zw, int(g.x), int(g.y)));
    }
  } else {
    d = glyphDist(v_em, int(v_prim.x), int(v_prim.y));
  }
  float aa = 0.75 / v_scale;          // ~0.75px smoothing, in em
  vec3 col = vec3(0.0);
  float alpha = 0.0;
  if (u_outline > 0.0) {
    float od = abs(d) - u_outline;
    alpha = smoothstep(aa, -aa, od);
    col = u_ocol * alpha;
  } else {
    alpha = smoothstep(aa, -aa, d);
    col = u_fill * alpha;
  }
  if (u_glow > 0.0) {
    float g = u_glow * exp(-max(d, 0.0) * 18.0);
    col += u_gcol * g * (1.0 - alpha);
    alpha = max(alpha, g);
  }
  frag = vec4(col, alpha);            // premultiplied
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
    throw new Error(gl.getShaderInfoLog(s));
  return s;
}

export function buildFont(font) {
  // flatten all glyph prims into one float array + per-glyph table
  const table = {};
  const prims = [];
  for (const [ch, gl_] of Object.entries(font.glyphs)) {
    const off = prims.length / 12;
    let x0 = 9, y0 = 9, x1 = -9, y1 = -9;
    const pt = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
    for (const p of gl_.prims) {
      if (p[0] === "s") {
        prims.push(1, p[5], p[6], 0, p[1], p[2], p[3], p[4], 0, 0, 0, 0);
        pt(p[1], p[2]); pt(p[3], p[4]);
      } else if (p[0] === "q") {
        prims.push(2, p[7], p[8], 0, p[1], p[2], p[3], p[4], p[5], p[6], 0, 0);
        pt(p[1], p[2]); pt(p[3], p[4]); pt(p[5], p[6]);
      } else if (p[0] === "d") {
        prims.push(3, p[3], p[3], 0, p[1], p[2], 0, 0, 0, 0, 0, 0);
        pt(p[1], p[2]);
      }
    }
    for (const c of gl_.cuts || []) prims.push(4, 0, 0, 0, c[0], c[1], c[2], c[3], 0, 0, 0, 0);
    const count = prims.length / 12 - off;
    table[ch] = { off, count, adv: gl_.adv, bbox: [x0, y0, x1, y1] };
  }
  const texels = prims.length / 4;
  const rows = Math.ceil(texels / TEXW);
  const data = new Float32Array(TEXW * rows * 4);
  data.set(prims);
  return { table, data, rows, metrics: font.metrics, kern: font.kern || {} };
}

export class SdfTextRenderer {
  constructor(canvas, built, themeRgb) {
    const gl = (this.gl = canvas.getContext("webgl2", { premultipliedAlpha: true, alpha: false }));
    if (!gl) throw new Error("webgl2 unavailable");
    if (!gl.getExtension("EXT_color_buffer_float")) { /* only needed for float FBO; not used */ }
    this.built = built;
    this.theme = themeRgb;
    const prog = (this.prog = gl.createProgram());
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    // font texture
    this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, TEXW, built.rows, 0, gl.RGBA, gl.FLOAT, built.data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    // per-row glyph table texture (uploaded per draw in row mode)
    this.rowTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.rowTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1, 1, 0, gl.RGBA, gl.FLOAT, new Float32Array(4));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    // unit quad
    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.inst = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
    for (let i = 1; i <= 3; i++) gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 36, 0);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 36, 12);
    gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 36, 28);
    for (let i = 1; i <= 3; i++) gl.vertexAttribDivisor(i, 1);
    this.u = {};
    for (const n of ["u_view", "u_pad", "u_shear", "u_font", "u_rows", "u_mode", "u_weight", "u_outline", "u_glow", "u_fill", "u_ocol", "u_gcol"])
      this.u[n] = gl.getUniformLocation(prog, n);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  // layout text; returns Float32Array of instances (9 floats each) + count.
  // perRow: one instance per line; instances point into a row glyph table
  // (4 floats per glyph: primOff, primCount, dxEm, dyEm) returned as `rows`.
  layout(runs, perRow = false) {
    if (perRow) return this.layoutRows(runs);
    // runs: [{text, x, y, size, tracking?}]  y = baseline of first line (px)
    const m = this.built.metrics;
    const out = [];
    for (const r of runs) {
      let px = r.x, py = r.y, prev = "";
      const tr = r.tracking || 0;
      for (const ch of r.text) {
        if (ch === "\n") { px = r.x; py += (r.lineHeight || m.linegap) * r.size; prev = ""; continue; }
        if (ch === " ") { px += m.space * r.size; prev = ""; continue; }
        const gi = this.built.table[ch];
        if (!gi) { px += m.space * r.size; prev = ""; continue; }
        px += (this.built.kern[prev + ch] || 0) * r.size;
        out.push(px, py, r.size, gi.bbox[0], gi.bbox[1], gi.bbox[2], gi.bbox[3], gi.off, gi.count);
        px += (gi.adv + tr) * r.size;
        prev = ch;
      }
    }
    return { data: new Float32Array(out), count: out.length / 9 };
  }

  layoutRows(runs) {
    const m = this.built.metrics;
    const inst = [], rows = [];
    for (const r of runs) {
      let px = r.x, py = r.y, prev = "", line = null;
      const tr = r.tracking || 0;
      const flush = () => {
        if (line) inst.push(line.ox, line.oy, r.size, line.x0, line.y0, line.x1, line.y1, line.off, line.n);
        line = null;
      };
      for (const ch of r.text) {
        if (ch === "\n") { flush(); px = r.x; py += (r.lineHeight || m.linegap) * r.size; prev = ""; continue; }
        if (ch === " ") { px += m.space * r.size; prev = ""; continue; }
        const gi = this.built.table[ch];
        if (!gi) { px += m.space * r.size; prev = ""; continue; }
        px += (this.built.kern[prev + ch] || 0) * r.size;
        if (!line) line = { ox: px, oy: py, off: rows.length / 4, n: 0, x0: 9, y0: 9, x1: -9, y1: -9 };
        const dx = (px - line.ox) / r.size, dy = (line.oy - py) / r.size; // em, y-up
        rows.push(gi.off, gi.count, dx, dy);
        line.n++;
        line.x0 = Math.min(line.x0, gi.bbox[0] + dx); line.x1 = Math.max(line.x1, gi.bbox[2] + dx);
        line.y0 = Math.min(line.y0, gi.bbox[1] + dy); line.y1 = Math.max(line.y1, gi.bbox[3] + dy);
        px += (gi.adv + tr) * r.size;
        prev = ch;
      }
      flush();
    }
    return { data: new Float32Array(inst), count: inst.length / 9, rows: new Float32Array(rows) };
  }

  measure(text, size, tracking = 0) {
    const m = this.built.metrics;
    let w = 0, prev = "";
    for (const ch of text) {
      w += (ch === " " ? m.space : (this.built.table[ch]?.adv ?? m.space) + tracking + (this.built.kern[prev + ch] || 0)) * size;
      prev = ch === " " ? "" : ch;
    }
    return w;
  }

  draw(runs, opts = {}) {
    const gl = this.gl, t = this.theme;
    const perRow = !!opts.perRow;
    const { data, count, rows } = this.layout(runs, perRow);
    const c = gl.canvas;
    gl.viewport(0, 0, c.width, c.height);
    if (opts.clear !== false) {
      const bg = opts.bg || t.bg.rgb;
      gl.clearColor(bg[0], bg[1], bg[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    if (!count) return;
    gl.useProgram(this.prog);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.rowTex);
    if (perRow && rows.length) {
      const h = Math.ceil(rows.length / 4 / TEXW);
      const rdata = new Float32Array(TEXW * h * 4);
      rdata.set(rows);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, TEXW, h, 0, gl.RGBA, gl.FLOAT, rdata);
    }
    gl.uniform1i(this.u.u_rows, 1);
    gl.uniform1i(this.u.u_mode, perRow ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.uniform1i(this.u.u_font, 0);
    gl.uniform2f(this.u.u_view, c.width, c.height);
    const weight = opts.weight ?? this.built.metrics.weight;
    const outline = opts.outline ?? 0;
    const glow = opts.glow ?? 0;
    gl.uniform1f(this.u.u_pad, weight + outline + (glow > 0 ? 0.22 : 0.03) + 0.06);
    gl.uniform1f(this.u.u_shear, opts.shear ?? 0);
    gl.uniform1f(this.u.u_weight, weight);
    gl.uniform1f(this.u.u_outline, outline);
    gl.uniform1f(this.u.u_glow, glow);
    gl.uniform3fv(this.u.u_fill, opts.fill || t.ink.rgb);
    gl.uniform3fv(this.u.u_ocol, opts.ocol || t.outline.rgb);
    gl.uniform3fv(this.u.u_gcol, opts.gcol || t.glow.rgb);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  }
}
