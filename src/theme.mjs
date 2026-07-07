// Theme — all colors defined here as OKLCH, converted to sRGB for CSS + WebGL.
// No color literals anywhere else in the project.

function oklchToSrgb(L, C, Hdeg) {
  const h = (Hdeg * Math.PI) / 180;
  const a = C * Math.cos(h), b = C * Math.sin(h);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
  let r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  let g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  let bb = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  const gam = (x) => {
    x = Math.min(1, Math.max(0, x));
    return x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
  };
  return [gam(r), gam(g), gam(bb)];
}

const def = {
  bg:      [0.185, 0.018, 265],
  panel:   [0.24,  0.022, 265],
  panelHi: [0.30,  0.026, 265],
  ink:     [0.93,  0.012, 90],
  inkDim:  [0.68,  0.02,  265],
  accent:  [0.78,  0.13,  75],   // warm amber
  accent2: [0.72,  0.11,  200],  // cool cyan
  glow:    [0.75,  0.15,  75],
  outline: [0.85,  0.05,  75],
  guide:   [0.42,  0.04,  265],
  relief:  [0.64,  0.008, 265],  // neutral clay for topography shading
  shadow:  [0.10,  0.012, 265],  // topography cast shadow
};

export const theme = {};       // { name: {rgb:[r,g,b], css:"rgb(...)"} }
for (const [k, v] of Object.entries(def)) {
  const rgb = oklchToSrgb(...v);
  theme[k] = { rgb, css: `rgb(${rgb.map((x) => Math.round(x * 255)).join(",")})` };
}

export function applyCssVars(root = document.documentElement) {
  for (const [k, v] of Object.entries(theme)) root.style.setProperty(`--${k}`, v.css);
}
