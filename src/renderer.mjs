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
layout(location=4) in vec3 lnb;    // left neighbor: offset, count (0 = none), dx (em)
layout(location=5) in vec3 rnb;    // right neighbor: same
uniform vec2 u_view;
uniform float u_pad;               // quad padding (em)
uniform float u_shear;             // italic
out vec2 v_em;
out vec2 v_px;
flat out vec2 v_prim;
flat out vec3 v_lnb;
flat out vec3 v_rnb;
flat out float v_scale;
void main() {
  vec2 em = mix(bbox.xy - u_pad, bbox.zw + u_pad, quad);
  v_em = em;
  v_prim = prim;
  v_lnb = lnb;
  v_rnb = rnb;
  v_scale = pen.z;
  vec2 px = pen.xy + vec2(em.x + u_shear * em.y, -em.y) * pen.z;
  v_px = px;
  gl_Position = vec4((px / u_view * 2.0 - 1.0) * vec2(1, -1), 0, 1);
}`;

const FS = `#version 300 es
precision highp float;
uniform sampler2D u_font;
uniform float u_shear;     // italic (needed to map canvas-px offsets back to em)
uniform int u_mode;        // 0 = plain per-glyph, 1 = union with left+right neighbors
uniform float u_weight;    // half stroke width (em)
uniform float u_outline;   // outline half width (em); 0 = fill
uniform float u_glow;      // glow strength 0..1
uniform vec3 u_fill, u_ocol, u_gcol;
uniform float u_smink;     // smooth-min k (em) between glyphs in merge mode; 0 = hard min
uniform int u_topo;        // 1 = heightmap relief shading (no fill color)
uniform int u_lightMouse;  // 1 = light angle from pixel toward u_mouse; 0 = u_light
uniform vec3 u_light;      // directional light, canvas space (x right, y down; z unused)
uniform vec2 u_mouse;      // mouse (canvas px, y-down)
uniform float u_shlen;     // cast shadow length (px); 0 = off
uniform float u_time;      // seconds (wobble animation)
uniform float u_wobble;    // field distortion amplitude (em)
uniform float u_bevel;     // topo height-ramp half-width (px); plateau inside
uniform vec3 u_scol, u_shcol; // topo highlight, topo shadow/darken
in vec2 v_em;
in vec2 v_px;
flat in vec2 v_prim;
flat in vec3 v_lnb;
flat in vec3 v_rnb;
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

float smin(float a, float b, float k) { // polynomial smooth min (k > 0)
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

// The whole field stage (wobble distortion + self/neighbor union), reusable so
// the cast shadow can sample the same field at an offset point. p in em,
// ppx = matching canvas-px point (wobble anchor in merge mode).
float field(vec2 p, vec2 ppx, out bool own) {
  own = true;
  if (u_wobble > 0.0) {
    // merge mode samples the noise in canvas space so neighboring instances
    // displace the shared field identically (glyph-local frames disagree)
    vec2 q = u_mode == 1 ? ppx / v_scale : p;
    p += u_wobble * vec2(
      sin(q.y * 13.0 + u_time * 2.1) + 0.5 * sin(q.x * 27.0 - u_time * 1.4),
      sin(q.x * 15.0 + u_time * 1.7) + 0.5 * sin(q.y * 24.0 + u_time * 1.2));
  }
  float d = glyphDist(p, int(v_prim.x), int(v_prim.y));
  if (u_mode == 1) {
    // union self with immediate left/right glyphs (each keeps its own cuts);
    // the nearest glyph owns the pixel so overlaps draw exactly once.
    float eps = 0.5 / v_scale;        // ~half px; ties double-draw (opaque) not drop
    float dSelf = d;
    if (v_lnb.y > 0.5) {
      float gd = glyphDist(p - vec2(v_lnb.z, 0.0), int(v_lnb.x), int(v_lnb.y));
      if (gd < dSelf - eps) own = false;
      d = u_smink > 0.0 ? smin(d, gd, u_smink) : min(d, gd);
    }
    if (v_rnb.y > 0.5) {
      float gd = glyphDist(p - vec2(v_rnb.z, 0.0), int(v_rnb.x), int(v_rnb.y));
      if (gd < dSelf - eps) own = false;
      d = u_smink > 0.0 ? smin(d, gd, u_smink) : min(d, gd);
    }
  }
  return d;
}

// heightmap sample at a canvas-px offset from this fragment (topo mode)
float hgt(vec2 opx) {
  bool o;
  vec2 dem = vec2(opx.x + u_shear * opx.y, -opx.y) / v_scale; // px -> em
  float d2 = field(v_em + dem, v_px + opx, o);
  float sd2 = u_outline > 0.0 ? abs(d2) - u_outline : d2;
  float bw = u_bevel / v_scale;
  return smoothstep(bw, -bw, sd2);
}

void main() {
  bool own;
  float d = field(v_em, v_px, own);   // em units; skeleton offset already applied
  // ---- shade stage (effects here only change how the field becomes color) ----
  float sd = u_outline > 0.0 ? abs(d) - u_outline : d;
  // smin/wobble flatten the field gradient, so a fixed field-space AA band
  // smears across >1px on screen. Normalize by the actual screen-space
  // gradient: sdpx is true signed pixels near the zero contour. Only edge
  // alphas use it — glow falloff and the topo ramp keep the raw field (far
  // from the contour the local gradient lies, e.g. on equidistant ridges).
  vec2 gsd = vec2(dFdx(sd), dFdy(sd));
  float gm = max(length(gsd), 1e-5);
  float sdpx = sd / gm;
  float alpha;
  vec3 col;
  if (u_topo == 1) {
    // Heightmap emboss — NO paint. h = render intensity (0 flat outside,
    // 1 flat plateau, ramp across +-u_bevel px). Gradient by difference of
    // offset height samples (DoG); shade = dot(gradient, light angle) — angle
    // only. Flat areas (g = 0), plateau and bg alike, stay pure background;
    // slopes only lighten or darken whatever the bg is. Blind emboss.
    float bw = u_bevel / v_scale;     // em
    float hC = smoothstep(bw, -bw, sd);             // this pixel's height
    float e = u_bevel;                              // sample offset (px)
    vec2 g = 0.5 * vec2(hgt(vec2(e, 0.0)) - hgt(vec2(-e, 0.0)),
                        hgt(vec2(0.0, e)) - hgt(vec2(0.0, -e)));
    vec2 Ldir = u_lightMouse == 1
      ? normalize(u_mouse - v_px)
      : normalize(u_light.xy);
    float s = dot(-g, Ldir) * 2.2;                  // + = slope faces the light
    float hl = clamp(s, 0.0, 1.0) * 0.22;           // faint sheen toward u_scol
    float dk = clamp(-s, 0.0, 1.0) * 0.8;           // darken toward u_shcol
    float sh = 0.0;
    if (u_shlen > 0.0) {
      // cast shadow: march toward the light; anything taller on the way
      // shades this pixel. Plateau (hC = 1) can't be shadowed by equal height.
      for (int j = 1; j <= 4; j++)
        sh = max(sh, hgt(Ldir * u_shlen * 0.25 * float(j)));
      sh *= 0.55 * (1.0 - hC);
    }
    dk = 1.0 - (1.0 - dk) * (1.0 - sh);             // slope dark + cast shadow
    // premultiplied over bg: bg*(1-dk) survives, darken tints toward u_shcol,
    // highlight adds on top
    col = u_scol * hl * (1.0 - dk) + u_shcol * dk;
    alpha = dk;
  } else {
    alpha = smoothstep(0.75, -0.75, sdpx);
    col = (u_outline > 0.0 ? u_ocol : u_fill) * alpha;
  }
  if (u_glow > 0.0) {
    float g = u_glow * exp(-max(d, 0.0) * 18.0);
    col += u_gcol * g * (1.0 - alpha);
    alpha = max(alpha, g);
  }
  frag = own ? vec4(col, alpha) : vec4(0.0);  // premultiplied; non-owners stay
                                              // live for valid derivatives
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
    for (let i = 1; i <= 5; i++) gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 60, 0);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 60, 12);
    gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 60, 28);
    gl.vertexAttribPointer(4, 3, gl.FLOAT, false, 60, 36);
    gl.vertexAttribPointer(5, 3, gl.FLOAT, false, 60, 48);
    for (let i = 1; i <= 5; i++) gl.vertexAttribDivisor(i, 1);
    this.u = {};
    for (const n of ["u_view", "u_pad", "u_shear", "u_font", "u_mode", "u_weight", "u_outline", "u_glow", "u_fill", "u_ocol", "u_gcol",
      "u_smink", "u_topo", "u_lightMouse", "u_light", "u_mouse", "u_shlen", "u_time", "u_wobble", "u_bevel", "u_scol", "u_shcol"])
      this.u[n] = gl.getUniformLocation(prog, n);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  // layout text; returns Float32Array of instances (15 floats each) + count:
  // pen(3) bbox(4) prim(2) left(off,count,dxEm) right(off,count,dxEm).
  // Neighbors are the adjacent glyphs in the same word (spaces and newlines
  // break the chain); count 0 = none. Only used by the shader in merge mode.
  layout(runs) {
    // runs: [{text, x, y, size, tracking?}]  y = baseline of first line (px)
    const m = this.built.metrics;
    const out = [];
    let word = [];
    const flush = () => {
      for (let i = 0; i < word.length; i++) {
        const a = word[i], l = word[i - 1], r = word[i + 1];
        out.push(a.px, a.py, a.size, a.gi.bbox[0], a.gi.bbox[1], a.gi.bbox[2], a.gi.bbox[3],
          a.gi.off, a.gi.count,
          l ? l.gi.off : 0, l ? l.gi.count : 0, l ? (l.px - a.px) / a.size : 0,
          r ? r.gi.off : 0, r ? r.gi.count : 0, r ? (r.px - a.px) / a.size : 0);
      }
      word = [];
    };
    for (const r of runs) {
      let px = r.x, py = r.y, prev = "";
      const tr = r.tracking || 0;
      for (const ch of r.text) {
        if (ch === "\n") { flush(); px = r.x; py += (r.lineHeight || m.linegap) * r.size; prev = ""; continue; }
        if (ch === " ") { flush(); px += m.space * r.size; prev = ""; continue; }
        const gi = this.built.table[ch];
        if (!gi) { flush(); px += m.space * r.size; prev = ""; continue; }
        px += (this.built.kern[prev + ch] || 0) * r.size;
        word.push({ px, py, size: r.size, gi });
        px += (gi.adv + tr) * r.size;
        prev = ch;
      }
      flush();
    }
    return { data: new Float32Array(out), count: out.length / 15 };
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
    const merge = !!opts.merge;
    const weight = opts.weight ?? this.built.metrics.weight;
    const outline = opts.outline ?? 0;
    const glow = opts.glow ?? 0;
    const clump = opts.clump ?? 0, wobble = opts.wobble ?? 0;
    const bevel = opts.bevel ?? 0.75;      // px
    const shadowLen = opts.shadow ?? 12;   // px
    // topo quads must also hold the bevel base + the cast shadow reach,
    // converted at the smallest glyph size in this draw
    const minSize = opts.topo ? Math.min(...runs.map((r) => r.size)) : 1;
    const pad = weight + outline + (glow > 0 ? 0.22 : 0.03) + 0.06
      + wobble * 1.6 + clump * 0.5 + (opts.topo ? (bevel + shadowLen + 2) / minSize : 0);
    const { data, count } = this.layout(runs);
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
    gl.uniform1i(this.u.u_mode, merge ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.uniform1i(this.u.u_font, 0);
    gl.uniform2f(this.u.u_view, c.width, c.height);
    gl.uniform1f(this.u.u_pad, pad);
    gl.uniform1f(this.u.u_shear, opts.shear ?? 0);
    gl.uniform1f(this.u.u_weight, weight);
    gl.uniform1f(this.u.u_outline, outline);
    gl.uniform1f(this.u.u_glow, glow);
    gl.uniform3fv(this.u.u_fill, opts.fill || t.ink.rgb);
    gl.uniform3fv(this.u.u_ocol, opts.ocol || t.outline.rgb);
    gl.uniform3fv(this.u.u_gcol, opts.gcol || t.glow.rgb);
    gl.uniform1f(this.u.u_smink, clump);
    gl.uniform1i(this.u.u_topo, opts.topo ? 1 : 0);
    gl.uniform1i(this.u.u_lightMouse, opts.mouseLight ? 1 : 0);
    gl.uniform3fv(this.u.u_light, opts.light || [-0.55, -0.7, 0.62]);
    gl.uniform2fv(this.u.u_mouse, opts.mouse || [0, 0]);
    gl.uniform1f(this.u.u_shlen, opts.topo ? shadowLen : 0);
    gl.uniform1f(this.u.u_time, opts.time ?? 0);
    gl.uniform1f(this.u.u_wobble, wobble);
    gl.uniform1f(this.u.u_bevel, bevel);
    gl.uniform3fv(this.u.u_scol, opts.scol || t.ink.rgb);
    gl.uniform3fv(this.u.u_shcol, opts.shcol || t.shadow.rgb);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  }
}
