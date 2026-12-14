/*
 * Turns a drawing into coloured characters. Shared by the hero scene (scene.js) and the
 * moon that stays on every page (SiteMoon.tsx).
 */

export const TAU = Math.PI * 2;
const RAMP = [".'`", ":;,", "1li!", "01", "70/", "{}<>+", "=*?%", "#$&", "@8WM"];

/* ---------- colours ---------- */
const BLUE = {
  dark: [[0, [12, 40, 70]], [0.2, [42, 124, 192]], [0.45, [61, 180, 255]], [0.75, [182, 237, 255]], [1, [255, 255, 255]]],
  light: [[0, [6, 40, 77]], [0.25, [15, 74, 133]], [0.5, [60, 134, 200]], [0.75, [120, 170, 215]], [1, [155, 192, 228]]],
};
const SNOW_LIGHT = [[0.4, [62, 92, 134]], [0.7, [104, 140, 186]], [1, [146, 178, 218]]];

const GROUND_LIGHT = [[0, [146, 176, 212]], [1, [184, 208, 238]]];

function mix(stops, v) {
  if (v <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    const [p1, c1] = stops[i];
    if (v <= p1) {
      const [p0, c0] = stops[i - 1];
      const k = (v - p0) / (p1 - p0);
      return [c0[0] + (c1[0] - c0[0]) * k, c0[1] + (c1[1] - c0[1]) * k, c0[2] + (c1[2] - c0[2]) * k];
    }
  }
  return stops[stops.length - 1][1];
}

/** Cell colour for the current palette and theme. */
function tone(r, g, b, colors, theme, kind) {
  const L = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const flyer = kind === "flyer" || kind === "santa";
  // Santa's face and, without his coat, the rest of him stay skin coloured in both palettes
  if (kind === "santa" && r > 180 && b > 100 && b < 195 && r - g > 22 && r - g < 80 && g - b > 10 && g - b < 65) {
    // deeper than drawn: the lift of the night theme would turn it white
    return theme === "dark" ? [r * 0.82, g * 0.7, b * 0.62] : [r, g * 0.93, b * 0.9];
  }
  // warm light (bulbs, windows, gold); the reindeer brown must not fall in here
  const warm = flyer
    ? r > 235 && g > 185 && b < 130
    : r > 220 && g > 125 && b < 150 && r - b > 100;
  const red = r > 105 && r > g * 1.9 && r > b * 1.6;
  if (colors === "blue") {
    if (warm) return theme === "dark" ? [r, g, b] : [r * 0.78, g * 0.56, b * 0.3];
    // Santa stays red in the blue palette too
    if (red && flyer) return theme === "dark" ? [r, g, b] : [r * 0.84, g * 0.84, b * 0.88];
    let v = L;
    if (red) v = theme === "dark" ? 0.56 + L * 0.3 : 0.2;
    else if (theme === "dark") v = Math.min(1, L * 1.05);
    return mix(BLUE[theme], v);
  }
  if (theme === "light") {
    if (kind === "moon" || kind === "star") return [r * 0.93, g * 0.74, b * 0.3];
    if (kind === "ground") return mix(GROUND_LIGHT, L);
    const max = Math.max(r, g, b);
    const sat = max ? (max - Math.min(r, g, b)) / max : 0;
    if (sat < 0.3 && L > 0.4) return mix(SNOW_LIGHT, L);
    return [r * 0.84, g * 0.84, b * 0.88];
  }
  return [r, g, b];
}

/* ---------- helpers ---------- */
export function h2(x, y, z) {
  let n = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (s) => s[(Math.random() * s.length) | 0];
export function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}
export function makeGlow(rgb) {
  const c = makeCanvas(128, 128);
  const g = c.getContext("2d");
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, `rgba(${rgb},0.95)`);
  gr.addColorStop(0.3, `rgba(${rgb},0.38)`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  return c;
}

/* ---------- turning a drawing into characters ---------- */
/**
 * @param {HTMLCanvasElement} src the drawing
 * @param {object} o cw, ch: cell size; theme, colors, font; kind: colour rules;
 *   zone: rectangle to fade behind (with x, y: position of the drawing);
 *   softDim, detail, solid, under: how the cells are filled
 */
export function asciify(src, o) {
  const cellW = o.cw;
  const cellH = o.ch;
  const { theme, colors, font, zone } = o;
  const w = src.width;
  const h = src.height;
  const data = src.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const cols = Math.ceil(w / cellW);
  const rows = Math.ceil(h / cellH);
  const n = cols * rows;
  const sr = new Float64Array(n);
  const sg = new Float64Array(n);
  const sb = new Float64Array(n);
  const sa = new Float64Array(n);
  for (let y = 0; y < h; y++) {
    const row = ((y / cellH) | 0) * cols;
    let p = y * w * 4;
    for (let x = 0; x < w; x++, p += 4) {
      const a = data[p + 3];
      if (!a) continue;
      const i = row + ((x / cellW) | 0);
      sr[i] += data[p] * a;
      sg[i] += data[p + 1] * a;
      sb[i] += data[p + 2] * a;
      sa[i] += a;
    }
  }
  const cov = new Float32Array(n);
  for (let i = 0; i < n; i++) cov[i] = sa[i] / (255 * cellW * cellH);
  const at = (x, y) => cov[clamp(y, 0, rows - 1) * cols + clamp(x, 0, cols - 1)];
  let lum = null;
  if (o.detail) {
    lum = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      if (sa[i]) lum[i] = (cov[i] * (0.299 * sr[i] + 0.587 * sg[i] + 0.114 * sb[i])) / (sa[i] * 255);
    }
  }
  const lumAt = (x, y) => lum[clamp(y, 0, rows - 1) * cols + clamp(x, 0, cols - 1)];

  const out = makeCanvas(cols * cellW, rows * cellH);
  const g = out.getContext("2d");
  g.font = `800 ${(cellW / 0.6) * 1.12}px ${font}`;
  g.textAlign = "center";
  g.textBaseline = "middle";

  const cells = [];
  const dark = theme === "dark";
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const idx = j * cols + i;
      let c = cov[idx];
      if (c < 0.2) continue;

      // fade behind the text
      if (zone && o.x !== undefined) {
        const px = o.x + (i + 0.5) * cellW;
        const py = o.y + (j + 0.5) * cellH;
        if (px > zone.l && px < zone.r && py > zone.t && py < zone.b) {
          if (!o.softDim && h2(i, j, 5) < 0.62) continue;
          c *= o.softDim ? 0.82 : 0.55;
        }
      }

      const r = sr[idx] / sa[idx];
      const gg = sg[idx] / sa[idx];
      const b = sb[idx] / sa[idx];
      const L = (0.299 * r + 0.587 * gg + 0.114 * b) / 255;

      // directional glyphs on outlines make the shapes read better
      const gx = at(i + 1, j - 1) + 2 * at(i + 1, j) + at(i + 1, j + 1) - at(i - 1, j - 1) - 2 * at(i - 1, j) - at(i - 1, j + 1);
      const gy = at(i - 1, j + 1) + 2 * at(i, j + 1) + at(i + 1, j + 1) - at(i - 1, j - 1) - 2 * at(i, j - 1) - at(i + 1, j - 1);
      let set;
      let edge = false;
      if (Math.hypot(gx, gy) > 1.7 && cov[idx] < 0.85) {
        edge = true;
        const angle = Math.atan2((Math.abs(gy) * cellW) / cellH, Math.abs(gx));
        if (angle > 1.1) set = gy > 0 ? "_" : "-";
        else if (angle < 0.32) set = "|";
        else set = gx * gy > 0 ? "/" : "\\";
      } else {
        const k = theme === "dark" ? clamp((L - 0.05) / 0.82, 0, 0.999) : clamp(1.08 - L, 0.14, 0.999);
        set = RAMP[(k * RAMP.length) | 0];
        if (lum && gg > r * 1.12 && gg > b * 1.04) {
          const lx = lumAt(i + 1, j - 1) + 2 * lumAt(i + 1, j) + lumAt(i + 1, j + 1) - lumAt(i - 1, j - 1) - 2 * lumAt(i - 1, j) - lumAt(i - 1, j + 1);
          const ly = lumAt(i - 1, j + 1) + 2 * lumAt(i, j + 1) + lumAt(i + 1, j + 1) - lumAt(i - 1, j - 1) - 2 * lumAt(i, j - 1) - lumAt(i + 1, j - 1);
          if (Math.hypot(lx, ly) > 0.34) {
            const angle = Math.atan2((Math.abs(ly) * cellW) / cellH, Math.abs(lx));
            if (angle > 1.12) set = "=~";
            else if (angle < 0.3) set = "|!";
            else set = lx * ly > 0 ? "/7" : "\\1";
          }
        }
      }

      const [tr, tg, tb] = tone(r, gg, b, colors, theme, o.kind);
      const lift = dark ? (colors === "blue" ? 1.14 : 1.28) : 0.74;
      const add = dark ? (colors === "blue" ? 10 : 20) : 0;
      const green = gg > r * 1.12 && gg > b * 1.04;
      const glow = clamp((L - 0.08) * 5, 0, 1);
      const solidness = o.detail && !green && c > 0.6 ? 0.9 : o.under || (dark ? 0.46 : 0.5);
      const cell = {
        back: o.solid ? `rgba(${dark ? "2,6,13" : "238,245,255"},${Math.min(1, c * 1.15).toFixed(3)})` : null,
        x: i * cellW,
        y: j * cellH,
        set,
        edge,
        glyph: set[(h2(i, j, 3) * set.length) | 0],
        under: `rgba(${tr | 0},${tg | 0},${tb | 0},${(c * solidness).toFixed(3)})`,
        color: `rgb(${Math.min(255, tr * lift + add * glow) | 0},${Math.min(255, tg * lift + add * glow) | 0},${Math.min(255, tb * lift + add * glow) | 0})`,
        a: Math.min(1, c * 1.25),
      };
      cells.push(cell);
      paintCell(g, cell, cellW, cellH);
    }
  }
  return { canvas: out, g, cells, cw: cellW, ch: cellH };
}

function paintCell(g, cell, cellW, cellH) {
  g.globalAlpha = 1;
  if (cell.back) {
    g.fillStyle = cell.back;
    g.fillRect(cell.x, cell.y, cellW, cellH);
  }
  g.fillStyle = cell.under;
  g.fillRect(cell.x, cell.y, cellW, cellH);
  g.globalAlpha = cell.a;
  g.fillStyle = cell.color;
  g.fillText(cell.glyph, cell.x + cellW / 2, cell.y + cellH / 2);
  g.globalAlpha = 1;
}

/* ---------- glyph shimmer ---------- */
export function shimmerSprite(sp, share) {
  const count = Math.ceil(sp.cells.length * share);
  for (let i = 0; i < count; i++) {
    const cell = sp.cells[(Math.random() * sp.cells.length) | 0];
    if (!cell || cell.edge || cell.set.length < 2) continue;
    cell.glyph = pick(cell.set);
    // clip to the cell, so glyph edges do not accumulate
    sp.g.save();
    sp.g.beginPath();
    sp.g.rect(cell.x, cell.y, sp.cw, sp.ch);
    sp.g.clip();
    sp.g.clearRect(cell.x, cell.y, sp.cw, sp.ch);
    paintCell(sp.g, cell, sp.cw, sp.ch);
    sp.g.restore();
  }
}
