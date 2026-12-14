/*
 * Artwork of the Christmas hero scene, drawn in code (no image files).
 * Each painter draws into its own 0..w x 0..h rectangle with plain canvas graphics,
 * and scene.js then turns those drawings into coloured characters.
 */
const TAU = Math.PI * 2;

/** Seeded randomness: the scene looks the same on every visit. */
function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- small helpers ---------- */
function line(c, x1, y1, x2, y2, color, width) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.stroke();
}
function oval(c, x, y, rx, ry, fill, rot) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, TAU);
  c.fill();
}
function poly(c, pts, fill) {
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
  c.fill();
}
function grad(c, x0, y0, x1, y1, stops) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  for (let i = 0; i < stops.length; i += 2) g.addColorStop(stops[i], stops[i + 1]);
  return g;
}
function radial(c, x, y, r0, x1, y1, r1, stops) {
  const g = c.createRadialGradient(x, y, r0, x1, y1, r1);
  for (let i = 0; i < stops.length; i += 2) g.addColorStop(stops[i], stops[i + 1]);
  return g;
}
/** Point and direction on a quadratic curve. */
function bez(x0, y0, cx, cy, x1, y1, t) {
  const u = 1 - t;
  return {
    x: u * u * x0 + 2 * u * t * cx + t * t * x1,
    y: u * u * y0 + 2 * u * t * cy + t * t * y1,
    a: Math.atan2(2 * u * (cy - y0) + 2 * t * (y1 - cy), 2 * u * (cx - x0) + 2 * t * (x1 - cx)),
  };
}

const PINE_MAIN = {
  deep: "#0a2415",
  dark: "#13402a",
  needles: ["#1e5a35", "#27743e", "#349048", "#49aa53", "#6cc660", "#a4e382"],
  snow: ["#f4fbff", "#cfe6e4"],
};
const PINE_BACK = {
  deep: "#08191c",
  dark: "#0e2c2c",
  needles: ["#11332f", "#174238", "#1f5445", "#2c6a55", "#3d8268", "#57997c"],
  snow: ["#c5dcee", "#8fb0c9"],
};

/**
 * Fir foliage: tiers from bottom to top, each with needle branches and snow.
 * s: scale of needle thickness and length.
 */
function foliage(c, o) {
  const { cx, top, bottom, half, tiers, s, pal, snow, R } = o;
  const H = bottom - top;
  const th = (H / tiers) * 2.05;
  for (let i = 0; i < tiers; i++) {
    const f = i / tiers;
    const y = bottom - (H - th * 0.55) * f;
    const hw = half * (1 - f * 0.9) * (0.92 + R() * 0.13);
    const apex = Math.max(top, y - th * 1.05);

    // shadow cast on the branches below, so the tiers read apart
    if (i > 0) {
      c.fillStyle = "rgba(1,10,7,0.62)";
      c.beginPath();
      c.moveTo(cx, apex + th * 0.4);
      c.quadraticCurveTo(cx + hw * 0.3, y - th * 0.2, cx + hw * 0.98, y + th * 0.22);
      c.quadraticCurveTo(cx, y + th * 0.3, cx - hw * 0.98, y + th * 0.22);
      c.quadraticCurveTo(cx - hw * 0.3, y - th * 0.2, cx, apex + th * 0.4);
      c.fill();
    }

    // dark tier base with a jagged bottom
    const teeth = Math.max(4, Math.round(hw / (13 * s)) * 2);
    c.fillStyle = grad(c, 0, apex, 0, y, [0, pal.deep, 1, pal.dark]);
    c.beginPath();
    c.moveTo(cx, apex);
    c.quadraticCurveTo(cx + hw * 0.22, y - th * 0.3, cx + hw * 0.94, y + th * 0.08);
    for (let k = 1; k < teeth; k++) {
      const u = 1 - (2 * k) / teeth;
      const dip = k % 2 ? -th * 0.13 : th * 0.06;
      c.lineTo(cx + u * hw * 0.94, y + Math.abs(u) * th * 0.1 + dip - th * 0.04 + (R() - 0.5) * 4 * s);
    }
    c.lineTo(cx - hw * 0.94, y + th * 0.08);
    c.quadraticCurveTo(cx - hw * 0.22, y - th * 0.3, cx, apex);
    c.fill();

    // branches
    const n = Math.max(3, Math.round(hw / (10.5 * s)));
    for (let j = 0; j < n; j++) {
      const u = Math.max(-1, Math.min(1, -1 + (2 * (j + 0.5)) / n + (R() - 0.5) * (1 / n)));
      const au = Math.abs(u);
      const tx = cx + u * hw * 1.02 + (R() - 0.5) * 6 * s;
      const ty = y + th * (0.12 * au - 0.07) + (R() - 0.5) * th * 0.14;
      const sx = cx + u * hw * 0.2;
      const sy = Math.max(apex + th * 0.1, y - th * (0.72 - 0.34 * au));
      const mx = (sx + tx) / 2 + u * hw * 0.08;
      const my = (sy + ty) / 2 - th * 0.07;
      const len = Math.hypot(tx - sx, ty - sy);
      const steps = Math.max(4, Math.round(len / (3.4 * s)));
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        const p = bez(sx, sy, mx, my, tx, ty, t);
        for (let side = -1; side <= 1; side += 2) {
          const a = p.a + side * (0.7 + R() * 0.6);
          const L = (12 - 4.5 * t) * s * (0.65 + R() * 0.65);
          const up = Math.sin(a) < 0 ? 1.4 : 0;
          const shade = Math.min(5, Math.floor(t * 2 + up + R() * R() * 2.6));
          line(c, p.x, p.y, p.x + Math.cos(a) * L, p.y + Math.sin(a) * L, pal.needles[shade], 2 * s);
        }
        if (t > 0.45 && R() < snow * (0.22 + 0.5 * (t - 0.45))) {
          oval(c, p.x + (R() - 0.5) * 5 * s, p.y - (1.5 + R() * 3) * s, (2 + R() * 3) * s, (1 + R() * 1.3) * s,
            pal.snow[R() < 0.6 ? 0 : 1], (R() - 0.5) * 0.7);
        }
      }
      if (R() < snow * 0.75) {
        c.strokeStyle = pal.snow[0];
        c.lineWidth = 3.2 * s;
        c.beginPath();
        for (let k = 0; k <= 4; k++) {
          const p = bez(sx, sy, mx, my, tx, ty, 0.68 + k * 0.075);
          if (k) c.lineTo(p.x, p.y - 4 * s);
          else c.moveTo(p.x, p.y - 4 * s);
        }
        c.stroke();
      }
      // light branch tip
      oval(c, tx, ty, 4.2 * s, 2.4 * s, pal.needles[5], u * 0.45);
      if (R() < snow) oval(c, tx - u * 2 * s, ty - 2.6 * s, 4.4 * s, 1.9 * s, pal.snow[0], u * 0.4);
    }
  }
}

/* ---------- ornaments ---------- */
const GLASS = {
  red: [0, "#ffc2b5", 0.35, "#f0303c", 1, "#8a0a1c"],
  gold: [0, "#fff6c9", 0.35, "#ffc93c", 1, "#a86a0c"],
  blue: [0, "#d6ecff", 0.35, "#3f86f0", 1, "#142f80"],
  silver: [0, "#ffffff", 0.4, "#c9d8ee", 1, "#63779a"],
  purple: [0, "#f3d4ff", 0.35, "#b04ae0", 1, "#4d1470"],
};

function ball(c, x, y, r, color, pattern) {
  oval(c, x + r * 0.12, y + r * 0.3, r * 1.18, r * 1.18, "rgba(2,12,8,0.62)");
  c.fillStyle = "#e8c46a";
  c.fillRect(x - r * 0.3, y - r * 1.36, r * 0.6, r * 0.45);
  oval(c, x, y, r, r, radial(c, x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r * 1.05, GLASS[color]));
  if (pattern) {
    c.save();
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.clip();
    if (pattern === "band") {
      c.strokeStyle = "#ffe9a0";
      c.lineWidth = r * 0.22;
      c.beginPath();
      for (let i = 0; i <= 8; i++) {
        const px = x - r + (i / 4) * r;
        const py = y + (i % 2 ? -r * 0.18 : r * 0.2);
        if (i) c.lineTo(px, py);
        else c.moveTo(px, py);
      }
      c.stroke();
    } else {
      for (let i = -1; i <= 1; i++) {
        oval(c, x + i * r * 0.56, y + r * 0.08, r * 0.15, r * 0.15, "#ffffff");
        oval(c, x + i * r * 0.5 + r * 0.28, y + r * 0.52, r * 0.1, r * 0.1, "#ffffff");
      }
    }
    c.restore();
  }
  oval(c, x - r * 0.36, y - r * 0.4, r * 0.27, r * 0.2, "#ffffff", -0.6);
  c.strokeStyle = "rgba(255,255,255,0.45)";
  c.lineWidth = r * 0.13;
  c.beginPath();
  c.arc(x, y, r * 0.76, 0.25, 1.35);
  c.stroke();
}

function bow(c, x, y, k, main, light) {
  poly(c, [x - k * 0.1, y, x - k * 0.62, y + k * 0.9, x - k * 0.28, y + k * 0.74, x - k * 0.08, y + k * 0.92], main);
  poly(c, [x + k * 0.1, y, x + k * 0.62, y + k * 0.9, x + k * 0.28, y + k * 0.74, x + k * 0.08, y + k * 0.92], main);
  for (let side = -1; side <= 1; side += 2) {
    c.fillStyle = main;
    c.beginPath();
    c.moveTo(x, y);
    c.bezierCurveTo(x + side * k * 0.45, y - k * 0.85, x + side * k * 1.15, y - k * 0.6, x + side * k * 0.95, y);
    c.bezierCurveTo(x + side * k * 0.9, y + k * 0.42, x + side * k * 0.35, y + k * 0.28, x, y);
    c.fill();
    oval(c, x + side * k * 0.6, y - k * 0.2, k * 0.24, k * 0.11, light, side * -0.35);
  }
  oval(c, x, y, k * 0.2, k * 0.22, light);
}

function bell(c, x, y, k) {
  const body = () => {
    c.beginPath();
    c.moveTo(x - k * 0.95, y + k * 0.62);
    c.bezierCurveTo(x - k * 0.5, y + k * 0.3, x - k * 0.75, y - k * 0.95, x, y - k * 0.95);
    c.bezierCurveTo(x + k * 0.75, y - k * 0.95, x + k * 0.5, y + k * 0.3, x + k * 0.95, y + k * 0.62);
    c.closePath();
  };
  c.save();
  c.translate(k * 0.14, k * 0.22);
  body();
  c.fillStyle = "rgba(2,12,8,0.6)";
  c.fill();
  c.restore();
  oval(c, x, y + k * 0.8, k * 0.22, k * 0.22, "#ffb52e");
  body();
  c.fillStyle = grad(c, x - k, 0, x + k, 0, [0, "#b87a0e", 0.35, "#fff2a8", 0.65, "#ffc43a", 1, "#94600a"]);
  c.fill();
  line(c, x - k * 0.9, y + k * 0.6, x + k * 0.9, y + k * 0.6, "#fff0a0", k * 0.2);
  bow(c, x, y - k * 1.02, k * 0.55, "#e3232f", "#ff9a90");
}

function cane(c, x, y, k, dir) {
  const path = () => {
    c.beginPath();
    c.moveTo(x, y + k * 1.2);
    c.lineTo(x, y - k * 0.5);
    c.arc(x + dir * k * 0.5, y - k * 0.5, k * 0.5, dir > 0 ? Math.PI : 0, dir > 0 ? TAU : Math.PI, dir < 0);
    c.lineTo(x + dir * k, y - k * 0.15);
  };
  c.lineCap = "round";
  c.strokeStyle = "rgba(2,12,8,0.65)";
  c.lineWidth = k * 0.62;
  path();
  c.stroke();
  c.strokeStyle = "#ffffff";
  c.lineWidth = k * 0.4;
  path();
  c.stroke();
  c.lineCap = "butt";
  c.strokeStyle = "#f0303c";
  c.setLineDash([k * 0.3, k * 0.34]);
  path();
  c.stroke();
  c.setLineDash([]);
  c.lineCap = "round";
}

function starlet(c, x, y, r) {
  const pts = (rr, dx, dy) => {
    const p = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU - Math.PI / 2;
      const d = i % 2 ? rr * 0.46 : rr;
      p.push(x + dx + Math.cos(a) * d, y + dy + Math.sin(a) * d);
    }
    return p;
  };
  poly(c, pts(r * 1.2, r * 0.12, r * 0.22), "rgba(2,12,8,0.62)");
  poly(c, pts(r, 0, 0), radial(c, x, y, 0, x, y, r, [0, "#fffdf0", 0.45, "#ffd84d", 1, "#e8960f"]));
}

function pinecone(c, x, y, k) {
  oval(c, x + k * 0.1, y + k * 0.2, k * 0.72, k * 1.08, "rgba(2,12,8,0.6)");
  oval(c, x, y, k * 0.62, k, "#5e3418");
  for (let row = -3; row <= 3; row++) {
    const half = Math.sqrt(1 - (row / 3.6) ** 2) * k * 0.62;
    for (let i = -1; i <= 1; i++) {
      oval(c, x + i * half * 0.62 + (row % 2 ? k * 0.1 : 0), y + row * k * 0.27, k * 0.2, k * 0.12, "#c08450");
    }
  }
  oval(c, x, y - k * 0.86, k * 0.45, k * 0.2, "#f4fbff");
}

function icicle(c, x, y, k) {
  poly(c, [x - k * 0.34, y - k * 0.7, x + k * 0.34, y - k * 0.7, x, y + k * 1.4], grad(c, x - k * 0.34, 0, x + k * 0.34, 0, [0, "#7fb8ea", 0.45, "#ffffff", 1, "#8cc4f0"]));
  oval(c, x, y - k * 0.72, k * 0.36, k * 0.18, "#eaf6ff");
}

/* ---------- lush foliage of the main tree: tiers of separate boughs with twigs ---------- */
function lushFoliage(c, o) {
  const { cx, top, bottom, half, tiers, s, R } = o;
  const pal = PINE_MAIN;
  const H = bottom - top;
  const th = (H / tiers) * 1.86;
  const strokeAll = (segments, color, width) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = "round";
    c.beginPath();
    for (let i = 0; i < segments.length; i += 4) {
      c.moveTo(segments[i], segments[i + 1]);
      c.lineTo(segments[i + 2], segments[i + 3]);
    }
    c.stroke();
  };
  let small = 1; // smaller snow on the small upper tiers
  const clump = (x, y, rx, ry, rot) => {
    oval(c, x, y + ry * 0.55 * small, rx * small, ry * small, "#86b4d4", rot);
    oval(c, x, y - ry * 0.15 * small, rx * 0.86 * small, ry * 0.8 * small, "#f6fcff", rot);
  };

  for (let i = 0; i < tiers; i++) {
    const f = i / tiers;
    const y = bottom - (H - th * 0.55) * f;
    const hw = half * (1 - f * 0.9) * (0.93 + R() * 0.11);
    const apex = Math.max(top, y - th * 1.05);
    small = Math.min(1, 0.3 + hw / (170 * s));

    // shadow on the branches below
    if (i > 0) {
      c.fillStyle = "rgba(0,8,7,0.7)";
      c.beginPath();
      c.moveTo(cx, apex + th * 0.4);
      c.quadraticCurveTo(cx + hw * 0.3, y - th * 0.2, cx + hw * 0.94, y + th * 0.3);
      c.quadraticCurveTo(cx, y + th * 0.42, cx - hw * 0.94, y + th * 0.3);
      c.quadraticCurveTo(cx - hw * 0.3, y - th * 0.2, cx, apex + th * 0.4);
      c.fill();
    }
    // dark core
    c.fillStyle = grad(c, 0, apex, 0, y, [0, "#0f3420", 1, "#1b5434"]);
    c.beginPath();
    c.moveTo(cx, apex);
    c.quadraticCurveTo(cx + hw * 0.08, y - th * 0.18, cx + hw * 0.66, y + th * 0.02);
    c.quadraticCurveTo(cx, y - th * 0.08, cx - hw * 0.66, y + th * 0.02);
    c.quadraticCurveTo(cx - hw * 0.08, y - th * 0.18, cx, apex);
    c.fill();

    // boughs: outer ones first, then towards the middle (those lie on top)
    const n = Math.max(3, Math.round(hw / (30 * s)) + 2);
    const us = Array.from({ length: n }, (_, j) =>
      Math.max(-1, Math.min(1, -1 + (2 * (j + 0.5)) / n + (R() - 0.5) * (0.9 / n))));
    us.sort((a, b) => Math.abs(b) - Math.abs(a));
    for (const u of us) {
      const au = Math.abs(u);
      const tx = cx + u * hw * (0.96 + R() * 0.14);
      const ty = y + th * (0.14 * au - 0.06) + (R() - 0.5) * th * 0.16;
      const sx = cx + u * hw * 0.06;
      const sy = Math.max(apex + th * 0.06, y - th * (0.78 - 0.14 * au));
      const mx = (sx + tx) / 2 - u * hw * 0.04;
      const my = (sy + ty) / 2 + th * 0.24 * au + th * 0.02;

      c.strokeStyle = "rgba(0,12,9,0.6)";
      c.lineWidth = 13 * s;
      c.beginPath();
      c.moveTo(sx, sy + 7 * s);
      c.quadraticCurveTo(mx, my + 9 * s, tx, ty + 8 * s);
      c.stroke();

      const shades = [[], [], [], [], [], []];
      const stems = [];
      const snow = [];
      const len = Math.hypot(tx - sx, ty - sy);
      const steps = Math.max(3, Math.round(len / (8.5 * s)));
      let prev = { x: sx, y: sy };
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        const p = bez(sx, sy, mx, my, tx, ty, t);
        stems.push(prev.x, prev.y, p.x, p.y);
        prev = p;
        for (let side = -1; side <= 1; side += 2) {
          const a = p.a + side * (0.72 + R() * 0.36);
          const L = (27 - 19 * t) * s * (0.7 + R() * 0.55);
          const ex = p.x + Math.cos(a) * L;
          const ey = p.y + Math.sin(a) * L + 3.5 * s;
          const up = Math.sin(a) < 0;
          stems.push(p.x, p.y, ex, ey);
          const m = Math.max(2, Math.round(L / (3.8 * s)));
          for (let q = 1; q <= m; q++) {
            const v = q / m;
            const nx = p.x + (ex - p.x) * v;
            const ny = p.y + (ey - p.y) * v;
            for (let ns = -1; ns <= 1; ns += 2) {
              const na = a + ns * (0.65 + R() * 0.45);
              const nl = (7.5 - 2.5 * v) * s * (0.75 + R() * 0.55);
              // light on top, dark underneath, for volume
              const shade = Math.max(0, Math.min(5, Math.floor((up ? 2.5 : 0.7) + v * 1.5 + t * 1.1 + R() * 0.9 - 0.4)));
              shades[shade].push(nx, ny, nx + Math.cos(na) * nl, ny + Math.sin(na) * nl);
            }
          }
          if (up && au > 0.5 && t > 0.6 && R() < 0.14) snow.push(ex, ey - 2 * s, (2.6 + R() * 2.4) * s, (1.6 + R() * 1.1) * s, a);
        }
      }
      strokeAll(stems, "#1f5a37", 2.6 * s);
      shades.forEach((seg, k) => strokeAll(seg, pal.needles[k], 1.8 * s));
      for (let k = 0; k < snow.length; k += 5) clump(snow[k], snow[k + 1], snow[k + 2], snow[k + 3], snow[k + 4] * 0.3);
      // raised light tip and snow cap
      const hook = [];
      for (let k = 0; k < 7; k++) {
        const a = (u < 0 ? Math.PI : 0) - (u < 0 ? -1 : 1) * (0.1 + k * 0.17);
        hook.push(tx, ty, tx + Math.cos(a) * (13 - k) * s, ty + Math.sin(a) * (13 - k) * s);
      }
      strokeAll(hook, pal.needles[4], 2 * s);
      oval(c, tx, ty, 4.6 * s, 2.6 * s, pal.needles[5], u * 0.45);
      // snow only on the outer ends: further in, the tier shadow would turn it grey
      if (au > 0.34 && R() < 0.86) {
        for (let k = 0; k < 4; k++) {
          const p = bez(sx, sy, mx, my, tx, ty, 0.74 + k * 0.08);
          clump(p.x, p.y - 5 * s, (6.8 - k * 0.6) * s, (3.4 - k * 0.22) * s, u * 0.35);
        }
      }
    }
  }
}

/* ---------- main tree ---------- */
function tree(c, w, h) {
  const R = rng(7);
  const s = h / 640;
  const cx = w / 2;
  const top = h * 0.085;
  const bottom = h * 0.935;
  const half = w * 0.43;
  const halfAt = (y) => half * Math.min(1, Math.max(0.05, ((y - top) / (bottom - top)) * 0.98 + 0.02));

  // trunk
  c.fillStyle = grad(c, cx - w * 0.06, 0, cx + w * 0.06, 0, [0, "#3b2313", 0.4, "#8a5a30", 1, "#2c190d"]);
  c.fillRect(cx - w * 0.055, bottom - 10 * s, w * 0.11, h - bottom + 10 * s);

  lushFoliage(c, { cx, top, bottom, half, tiers: 10, s, R });

  // volume: left side in shadow, right side lit by the moon
  c.globalCompositeOperation = "source-atop";
  c.fillStyle = grad(c, cx - half, 0, cx + half, 0,
    [0, "rgba(0,6,16,0.4)", 0.45, "rgba(0,0,0,0)", 0.75, "rgba(120,220,180,0.06)", 1, "rgba(170,240,230,0.2)"]);
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = "source-over";

  // golden garlands with lights
  const bulbs = [];
  const swags = 5;
  for (let k = 0; k < swags; k++) {
    const yl = h * (0.855 - k * 0.14);
    const yr = yl - h * 0.09;
    const dir = k % 2 ? -1 : 1;
    const x0 = cx - dir * halfAt(yl) * 0.9;
    const x1 = cx + dir * halfAt(yr) * 0.9;
    const mx = cx - dir * halfAt(yl) * 0.08;
    const my = (yl + yr) / 2 + h * 0.055;
    for (const [color, width] of [["rgba(2,14,9,0.75)", 8.5], ["#d8931f", 4], ["#ffd766", 1.8]]) {
      c.strokeStyle = color;
      c.lineWidth = width * s;
      c.beginPath();
      c.moveTo(x0, yl);
      c.quadraticCurveTo(mx, my, x1, yr);
      c.stroke();
    }
    const n = Math.max(3, Math.round(Math.hypot(x1 - x0, yr - yl) / (30 * s)));
    for (let i = 0; i <= n; i++) {
      const p = bez(x0, yl, mx, my, x1, yr, i / n);
      bulbs.push({ x: p.x, y: p.y + 2 * s });
      oval(c, p.x, p.y + 2 * s, 3.8 * s, 3.8 * s, "#ffcf5a");
    }
  }

  // ornaments, kept apart from each other
  const placed = [];
  for (let tries = 0; tries < 2500 && placed.length < 32; tries++) {
    const y = top + h * 0.075 + Math.sqrt(R()) * (bottom - top - h * 0.1);
    const x = cx + (R() * 2 - 1) * halfAt(y) * 0.84;
    if (placed.some((p) => Math.hypot(p.x - x, p.y - y) < 49 * s)) continue;
    placed.push({ x, y });
  }
  const kinds = ["red", "bow", "gold", "bell", "blue", "red", "cane", "silver", "star", "red", "gold", "cone", "purple", "bow", "blue", "ice"];
  const ornaments = [];
  placed.forEach((p, i) => {
    const kind = kinds[i % kinds.length];
    const k = s * (p.y < h * 0.36 ? 0.98 : 1.28);
    if (kind !== "bow") line(c, p.x, p.y - 17 * k, p.x, p.y - 6 * k, "rgba(255,226,150,0.85)", 1.5 * k);
    if (kind === "bow") {
      bow(c, p.x, p.y + 1.5 * k, 20 * k, "rgba(2,14,9,0.7)", "rgba(2,14,9,0.7)");
      bow(c, p.x, p.y, 17 * k, "#f02a36", "#ffd34d");
    } else if (kind === "bell") bell(c, p.x, p.y, 10.5 * k);
    else if (kind === "cane") cane(c, p.x, p.y, 12.5 * k, i % 2 ? 1 : -1);
    else if (kind === "star") starlet(c, p.x, p.y, 12.5 * k);
    else if (kind === "cone") pinecone(c, p.x, p.y, 11 * k);
    else if (kind === "ice") icicle(c, p.x, p.y, 10 * k);
    else {
      const r = (kind === "red" ? 11.5 : 10) * k;
      ball(c, p.x, p.y, r, kind, i % 5 === 0 ? "band" : i % 7 === 4 ? "dots" : null);
      ornaments.push({ x: p.x - r * 0.3, y: p.y - r * 0.3 });
    }
  });

  // small coloured lights (they blink in scene.js)
  const lights = [];
  for (let tries = 0; tries < 900 && lights.length < 30; tries++) {
    const y = top + h * 0.05 + Math.sqrt(R()) * (bottom - top - h * 0.07);
    const x = cx + (R() * 2 - 1) * halfAt(y) * 0.92;
    if (placed.some((p) => Math.hypot(p.x - x, p.y - y) < 24 * s) || lights.some((p) => Math.hypot(p.x - x, p.y - y) < 40 * s)) continue;
    lights.push({ x, y, c: lights.length % 5 });
  }

  return { bulbs, lights, ornaments, star: { x: cx, y: top + h * 0.012 }, s };
}

/* ---------- small background firs ---------- */
function fir(c, w, h, seed) {
  const R = rng(seed);
  const s = Math.max(0.35, h / 430);
  c.fillStyle = "#2a1c12";
  c.fillRect(w / 2 - w * 0.04, h * 0.88, w * 0.08, h * 0.12);
  foliage(c, {
    cx: w / 2, top: h * 0.02, bottom: h * 0.93, half: w * 0.47,
    tiers: Math.max(5, Math.round(h / (34 * s))), s, pal: PINE_BACK, snow: 0.85, R,
  });
}

/* ---------- star ---------- */
function star(c, w, h) {
  const x = w / 2;
  const y = h / 2;
  const r = w / 2;
  oval(c, x, y, r * 0.55, r * 0.55, radial(c, x, y, 0, x, y, r * 0.55,
    [0, "rgba(255,226,130,0.9)", 0.5, "rgba(255,190,60,0.35)", 1, "rgba(255,190,60,0)"]));
  const points = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU - Math.PI / 2;
    let d = r * 0.17;
    if (i % 4 === 0) d = i === 0 || i === 8 ? r : r * 0.82;
    else if (i % 2 === 0) d = r * 0.5;
    points.push(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  poly(c, points, radial(c, x, y, 0, x, y, r, [0, "#ffffff", 0.25, "#fff0a8", 0.7, "#ffc23c", 1, "#e08a10"]));
  oval(c, x, y, r * 0.2, r * 0.2, "#ffffff");
}

/* ---------- gifts ---------- */
const BOX = {
  red: ["#ef3340", "#9c0f1f"],
  green: ["#3aa84e", "#155a2a"],
  gold: ["#ffc23e", "#a86b10"],
  white: ["#eef6ff", "#8ea6c4"],
  blue: ["#3d7fe0", "#173f86"],
};

function gift(c, x, y, w, h, color, ribbon, pattern) {
  const [hi, lo] = BOX[color];
  const [rhi] = BOX[ribbon];
  c.fillStyle = "rgba(2,8,12,0.55)";
  c.fillRect(x - 2, y - 2, w + 4, h + 4);
  c.fillStyle = grad(c, x, y, x + w, y + h, [0, hi, 1, lo]);
  c.fillRect(x, y, w, h);
  if (pattern) {
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    const step = Math.max(6, h * 0.22);
    if (pattern === "stripes") {
      for (let d = -h; d < w + h; d += step * 1.5) line(c, x + d, y + h, x + d + h, y, "rgba(255,255,255,0.4)", step * 0.36);
    } else {
      let row = 0;
      for (let py = y + step * 0.5; py < y + h; py += step, row++) {
        for (let px = x + step * (row % 2 ? 1 : 0.5); px < x + w; px += step) oval(c, px, py, step * 0.19, step * 0.19, "rgba(255,255,255,0.75)");
      }
    }
    c.restore();
  }
  c.fillStyle = rhi;
  c.fillRect(x + w * 0.41, y, w * 0.18, h);
  c.fillStyle = grad(c, 0, y, 0, y + h * 0.24, [0, hi, 1, lo]);
  c.fillRect(x - w * 0.05, y, w * 1.1, h * 0.24);
  c.fillStyle = rhi;
  c.fillRect(x + w * 0.41, y, w * 0.18, h * 0.24);
  bow(c, x + w / 2, y - Math.min(w, h) * 0.06, Math.min(w * 0.34, h * 0.42), rhi, "#fff3c4");
}

// x, width, height (as shares of the pile), colour, ribbon, pattern
const GIFTS = [
  [0.09, 0.12, 0.5, "green", "gold", null],
  [0.24, 0.15, 0.62, "red", "gold", "dots"],
  [0.42, 0.17, 0.72, "red", "white", null],
  [0.62, 0.15, 0.58, "gold", "red", "stripes"],
  [0.78, 0.12, 0.52, "white", "blue", "dots"],
  [0.01, 0.09, 0.32, "gold", "red", "stripes"],
  [0.18, 0.1, 0.34, "white", "red", null],
  [0.34, 0.13, 0.4, "green", "white", "dots"],
  [0.54, 0.16, 0.46, "red", "gold", null],
  [0.72, 0.1, 0.33, "blue", "gold", "stripes"],
  [0.88, 0.1, 0.38, "red", "gold", "dots"],
];

function present(c, i, x, y, w, h) {
  const [, , , color, ribbon, pattern] = GIFTS[i];
  gift(c, x, y, w, h, color, ribbon, pattern);
}

/** The pile under the tree; "only" keeps the listed presents. */
function gifts(c, w, h, only) {
  const floor = h * 0.98;
  GIFTS.forEach(([x, gw, gh], i) => {
    if (!only || only.includes(i)) present(c, i, x * w, floor - gh * h, gw * w, gh * h);
  });
}

/* ---------- snowman ---------- */
function snowman(c, w, h) {
  const x = w / 2;
  const s = h / 200;
  const body = (cy, r) =>
    oval(c, x, cy, r, r * 0.97, radial(c, x - r * 0.4, cy - r * 0.45, r * 0.05, x, cy, r * 1.08,
      [0, "#ffffff", 0.55, "#dcebfa", 1, "#6f8fb8"]));

  oval(c, x, h * 0.965, h * 0.27, h * 0.035, "#7391b8");
  // twig arms
  for (let side = -1; side <= 1; side += 2) {
    const x0 = x + side * h * 0.12;
    const x1 = x + side * h * 0.36;
    line(c, x0, h * 0.52, x1, h * 0.39, "#a9713c", 4.4 * s);
    line(c, x + side * h * 0.27, h * 0.45, x + side * h * 0.34, h * 0.48, "#a9713c", 3 * s);
    line(c, x1 - side * h * 0.035, h * 0.403, x1 - side * h * 0.02, h * 0.33, "#a9713c", 3 * s);
  }
  body(h * 0.76, h * 0.215);
  body(h * 0.505, h * 0.15);
  body(h * 0.3, h * 0.112);

  // scarf
  c.fillStyle = "#e3232f";
  c.beginPath();
  c.ellipse(x, h * 0.396, h * 0.105, h * 0.034, 0, 0, TAU);
  c.fill();
  poly(c, [x + h * 0.03, h * 0.4, x + h * 0.11, h * 0.405, x + h * 0.14, h * 0.6, x + h * 0.055, h * 0.585], "#c81a28");
  for (let i = 0; i < 3; i++) line(c, x + h * (0.05 + i * 0.005), h * (0.45 + i * 0.05), x + h * (0.125 + i * 0.006), h * (0.458 + i * 0.05), "#ffd9d2", 3.2 * s);

  // face and buttons
  oval(c, x - h * 0.045, h * 0.27, 4.2 * s, 4.2 * s, "#0b111c");
  oval(c, x + h * 0.035, h * 0.27, 4.2 * s, 4.2 * s, "#0b111c");
  for (let i = 0; i < 5; i++) oval(c, x - h * 0.05 + i * h * 0.024, h * 0.352 + Math.sin((i / 4) * Math.PI) * h * 0.014, 2 * s, 2 * s, "#16202f");
  poly(c, [x - h * 0.01, h * 0.29, x - h * 0.17, h * 0.325, x - h * 0.01, h * 0.33], "#ff8a1f");
  for (let i = 0; i < 3; i++) oval(c, x - h * 0.005, h * (0.47 + i * 0.06), 4.6 * s, 4.6 * s, "#101826");

  // hat
  c.fillStyle = grad(c, x - h * 0.09, 0, x + h * 0.09, 0, [0, "#2c3750", 0.35, "#6b7c9e", 1, "#242d42"]);
  c.fillRect(x - h * 0.082, h * 0.055, h * 0.164, h * 0.15);
  oval(c, x, h * 0.205, h * 0.138, h * 0.024, "#5a6a8c");
  c.fillStyle = "#e3232f";
  c.fillRect(x - h * 0.084, h * 0.157, h * 0.168, h * 0.035);
  oval(c, x - h * 0.01, h * 0.055, h * 0.083, h * 0.015, "#f4fbff");
}

/* ---------- lamp post with a wreath ---------- */
function lamp(c, w, h, lit = true) {
  const x = w / 2;
  const s = h / 300;
  c.fillStyle = grad(c, x - w * 0.07, 0, x + w * 0.07, 0, [0, "#3c4a66", 0.4, "#93a5c6", 1, "#2e3952"]);
  c.fillRect(x - w * 0.055, h * 0.23, w * 0.11, h * 0.77);
  c.fillRect(x - w * 0.14, h * 0.88, w * 0.28, h * 0.035);
  poly(c, [x - w * 0.13, h * 0.93, x + w * 0.13, h * 0.93, x + w * 0.21, h, x - w * 0.21, h], "#56668a");
  c.fillRect(x - w * 0.16, h * 0.23, w * 0.32, h * 0.022);
  // lantern
  poly(c, [x - w * 0.23, h * 0.09, x + w * 0.23, h * 0.09, x + w * 0.15, h * 0.225, x - w * 0.15, h * 0.225],
    radial(c, x, h * 0.16, 0, x, h * 0.16, w * 0.3, lit ? [0, "#fffbe0", 0.45, "#ffd35a", 1, "#e08f1c"] : [0, "#5b6b8c", 0.6, "#34405c", 1, "#222b41"]));
  line(c, x, h * 0.09, x, h * 0.225, "#4a3a20", 3 * s);
  line(c, x - w * 0.23, h * 0.09, x - w * 0.15, h * 0.225, "#6c7ea2", 4 * s);
  line(c, x + w * 0.23, h * 0.09, x + w * 0.15, h * 0.225, "#6c7ea2", 4 * s);
  poly(c, [x - w * 0.3, h * 0.092, x + w * 0.3, h * 0.092, x + w * 0.07, h * 0.042, x - w * 0.07, h * 0.042], "#566789");
  oval(c, x, h * 0.043, w * 0.2, h * 0.017, "#eef7ff");
  oval(c, x, h * 0.022, w * 0.045, h * 0.014, "#93a5c6");
  // wreath
  const R = rng(31);
  const wy = h * 0.37;
  const wr = w * 0.27;
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * TAU;
    const px = x + Math.cos(a) * wr;
    const py = wy + Math.sin(a) * wr;
    for (let j = 0; j < 2; j++) {
      const b = a + Math.PI / 2 + (R() - 0.5) * 2;
      line(c, px, py, px + Math.cos(b) * 9 * s, py + Math.sin(b) * 9 * s, PINE_MAIN.needles[2 + Math.floor(R() * 4)], 2.6 * s);
    }
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3;
    oval(c, x + Math.cos(a) * wr, wy + Math.sin(a) * wr, 2.6 * s, 2.6 * s, "#ff5560");
  }
  bow(c, x, wy + wr, w * 0.2, "#e3232f", "#ff8a80");
  return { light: { x, y: h * 0.155 } };
}

/* ---------- cottage ---------- */
function house(c, w, h) {
  const R = rng(11);
  const s = w / 300;
  const logs = (x0, x1, y0, y1) => {
    const lh = h * 0.045;
    let i = 0;
    for (let y = y0; y < y1; y += lh, i++) {
      const hh = Math.min(lh, y1 - y);
      c.fillStyle = grad(c, 0, y, 0, y + hh, [0, i % 2 ? "#a5683a" : "#8f562e", 0.6, "#6a3d20", 1, "#2e190c"]);
      c.fillRect(x0, y, x1 - x0, hh);
      oval(c, x0, y + hh / 2, 4 * s, hh * 0.45, "#c08a55");
      oval(c, x1, y + hh / 2, 4 * s, hh * 0.45, "#c08a55");
    }
  };
  const snowRoof = (x0, y0, px, py, x1, y1, t) => {
    c.strokeStyle = "#4a2a17";
    c.lineCap = "round";
    c.lineJoin = "round";
    c.lineWidth = t * 1.5;
    c.beginPath();
    c.moveTo(x0, y0 + t * 0.55);
    c.lineTo(px, py + t * 0.55);
    c.lineTo(x1, y1 + t * 0.55);
    c.stroke();
    c.strokeStyle = "#9dbbdc";
    c.lineWidth = t * 1.25;
    c.beginPath();
    c.moveTo(x0, y0);
    c.lineTo(px, py);
    c.lineTo(x1, y1);
    c.stroke();
    c.strokeStyle = "#f4faff";
    c.lineWidth = t * 0.65;
    c.beginPath();
    c.moveTo(x0, y0 - t * 0.3);
    c.lineTo(px, py - t * 0.3);
    c.lineTo(x1, y1 - t * 0.3);
    c.stroke();
    // icicles along the roof edges
    for (let i = 0; i <= 18; i++) {
      const u = i / 18;
      const left = u < 0.5;
      const k = left ? u * 2 : (u - 0.5) * 2;
      const ix = left ? x0 + (px - x0) * k : px + (x1 - px) * k;
      const iy = (left ? y0 + (py - y0) * k : py + (y1 - py) * k) + t * 1.05;
      line(c, ix, iy, ix, iy + (3 + R() * 10) * s, "#bfe0ff", 1.8 * s);
    }
  };
  const win = (x, y, ww, wh) => {
    c.fillStyle = "#3a1f0e";
    c.fillRect(x - ww / 2 - 4 * s, y - wh / 2 - 4 * s, ww + 8 * s, wh + 8 * s);
    c.fillStyle = radial(c, x, y, 0, x, y, Math.max(ww, wh) * 0.8, [0, "#fff6c2", 0.5, "#ffc84a", 1, "#e8861c"]);
    c.fillRect(x - ww / 2, y - wh / 2, ww, wh);
    line(c, x, y - wh / 2, x, y + wh / 2, "#5a3114", 3.4 * s);
    line(c, x - ww / 2, y, x + ww / 2, y, "#5a3114", 3.4 * s);
    c.fillStyle = "#f4faff";
    c.fillRect(x - ww / 2 - 6 * s, y + wh / 2 + 3 * s, ww + 12 * s, 5 * s);
  };

  // chimney
  c.fillStyle = grad(c, w * 0.54, 0, w * 0.63, 0, [0, "#a4573a", 1, "#5a2a1c"]);
  c.fillRect(w * 0.54, h * 0.15, w * 0.085, h * 0.25);
  for (let y = h * 0.19; y < h * 0.38; y += h * 0.04) line(c, w * 0.54, y, w * 0.625, y, "#3b1a10", 2 * s);
  oval(c, w * 0.582, h * 0.145, w * 0.06, h * 0.025, "#f4faff");

  // extension
  logs(w * 0.62, w * 0.93, h * 0.66, h * 0.95);
  poly(c, [w * 0.62, h * 0.67, w * 0.79, h * 0.49, w * 0.94, h * 0.67], "#6c3f22");
  snowRoof(w * 0.6, h * 0.66, w * 0.79, h * 0.47, w * 0.965, h * 0.66, h * 0.04);
  win(w * 0.79, h * 0.78, w * 0.12, h * 0.13);

  // main house
  logs(w * 0.09, w * 0.66, h * 0.55, h * 0.96);
  poly(c, [w * 0.08, h * 0.56, w * 0.375, h * 0.2, w * 0.67, h * 0.56], "#7a4827");
  for (let x = w * 0.13; x < w * 0.64; x += w * 0.04) {
    const top = h * 0.2 + (Math.abs(x - w * 0.375) / (w * 0.295)) * h * 0.36;
    line(c, x, top, x, h * 0.55, "#4a2a17", 2.2 * s);
  }
  line(c, w * 0.09, h * 0.55, w * 0.66, h * 0.55, "#2e190c", 6 * s);
  snowRoof(w * 0.035, h * 0.545, w * 0.375, h * 0.15, w * 0.715, h * 0.545, h * 0.05);

  win(w * 0.375, h * 0.41, w * 0.1, h * 0.12);
  win(w * 0.185, h * 0.74, w * 0.115, h * 0.15);
  win(w * 0.555, h * 0.74, w * 0.115, h * 0.15);

  // door
  c.fillStyle = "#3f2210";
  c.fillRect(w * 0.31, h * 0.68, w * 0.12, h * 0.28);
  c.fillStyle = grad(c, w * 0.32, 0, w * 0.42, 0, [0, "#9a5c2e", 1, "#5e3419"]);
  c.fillRect(w * 0.322, h * 0.695, w * 0.096, h * 0.265);
  oval(c, w * 0.4, h * 0.83, 3.4 * s, 3.4 * s, "#ffd35a");
  oval(c, w * 0.37, h * 0.735, w * 0.028, w * 0.028, "#2f8a45");
  oval(c, w * 0.37, h * 0.735, w * 0.013, w * 0.013, "#5e3419");

  // snow along the walls
  for (let i = 0; i < 12; i++) {
    oval(c, w * (0.06 + i * 0.082), h * 0.975, w * (0.05 + R() * 0.03), h * 0.03, i % 2 ? "#dcebfa" : "#b7d0ec");
  }

  return {
    chimney: { x: w * 0.582, y: h * 0.12 },
    windows: [
      { x: w * 0.375, y: h * 0.41, r: w * 0.13 },
      { x: w * 0.185, y: h * 0.74, r: w * 0.16 },
      { x: w * 0.555, y: h * 0.74, r: w * 0.16 },
      { x: w * 0.79, y: h * 0.78, r: w * 0.15 },
    ],
  };
}

/* ---------- fence ---------- */
function fence(c, w, h) {
  // posts at both ends, so the garland covers the whole fence
  const edge = h * 0.14;
  const spans = Math.max(1, Math.round((w - edge * 2) / Math.max(12, h * 0.85)));
  const step = (w - edge * 2) / spans;
  const posts = [];
  for (let k = 0; k < 2; k++) {
    const y = h * (0.42 + k * 0.28);
    line(c, 0, y, w, y + h * 0.02, "#8a5a33", h * 0.11);
    line(c, 0, y - h * 0.06, w, y - h * 0.04, "#eaf5ff", h * 0.05);
  }
  for (let i = 0; i <= spans; i++) {
    const x = edge + i * step;
    posts.push(x);
    c.fillStyle = grad(c, x - h * 0.09, 0, x + h * 0.09, 0, [0, "#b07a48", 1, "#4f2f19"]);
    c.fillRect(x - h * 0.08, h * 0.16, h * 0.16, h * 0.84);
    oval(c, x, h * 0.15, h * 0.13, h * 0.08, "#f4faff");
  }
  return { posts, hook: h * 0.2 };
}

/* ---------- moon ---------- */
function moon(c, w, h) {
  const x = w / 2;
  const y = h / 2;
  const r = w * 0.46;
  oval(c, x, y, r, r, radial(c, x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r, [0, "#fffdf0", 0.6, "#f2e6b4", 1, "#b3a272"]));
  const R = rng(5);
  for (let i = 0; i < 11; i++) {
    const a = R() * TAU;
    const d = Math.sqrt(R()) * r * 0.72;
    const cr = r * (0.07 + R() * 0.15);
    oval(c, x + Math.cos(a) * d, y + Math.sin(a) * d, cr, cr * 0.85, "rgba(140,124,80,0.45)", R());
  }
}

/* ---------- distant hills and forest ---------- */
function far(c, w, h) {
  const R = rng(21);
  c.fillStyle = grad(c, 0, 0, 0, h, [0, "#1b3352", 1, "#0a1626"]);
  c.beginPath();
  c.moveTo(0, h);
  for (let i = 0; i <= 60; i++) {
    const x = (i / 60) * w;
    c.lineTo(x, h * (0.34 + 0.16 * Math.sin((i / 60) * 11 + 1) + 0.08 * Math.sin((i / 60) * 29)));
  }
  c.lineTo(w, h);
  c.fill();
  const step = Math.max(6, h * 0.11);
  for (let x = 0; x < w; x += step * (0.6 + R() * 0.7)) {
    const th = h * (0.22 + R() * 0.3);
    const tw = th * 0.45;
    const base = h * (0.86 + R() * 0.1);
    for (let k = 0; k < 3; k++) {
      const y = base - (k * th) / 4.2;
      const half = (tw / 2) * (1 - k * 0.24);
      poly(c, [x - half, y, x, y - th * 0.46, x + half, y], k === 2 ? "#1d4a4c" : "#133638");
      line(c, x - half * 0.7, y - th * 0.09, x, y - th * 0.43, "#5c87a0", Math.max(1, h * 0.008));
    }
  }
}

/* ---------- snow on the ground ---------- */
function ground(c, w, h) {
  const R = rng(41);
  const drift = (base, amp, freq, phase, colors) => {
    const yAt = (x) => h * (base + amp * Math.sin((x / w) * freq + phase) + amp * 0.45 * Math.sin((x / w) * freq * 2.7 + phase * 2));
    c.fillStyle = grad(c, 0, h * (base - amp), 0, h, colors);
    c.beginPath();
    c.moveTo(0, h);
    for (let i = 0; i <= 90; i++) c.lineTo((i / 90) * w, yAt((i / 90) * w));
    c.lineTo(w, h);
    c.fill();
    c.strokeStyle = "#c4d9f2";
    c.lineWidth = Math.max(2, h * 0.045);
    c.beginPath();
    for (let i = 0; i <= 90; i++) {
      const x = (i / 90) * w;
      if (i) c.lineTo(x, yAt(x));
      else c.moveTo(x, yAt(x));
    }
    c.stroke();
  };
  drift(0.3, 0.13, 17, 0.6, [0, "#7e9bc4", 0.55, "#344d78", 1, "#0d172c"]);
  drift(0.62, 0.1, 11, 3.1, [0, "#7391bb", 0.6, "#243760", 1, "#081020"]);
  const n = Math.round(w / 11);
  for (let i = 0; i < n; i++) {
    oval(c, R() * w, h * (0.5 + R() * 0.4), 1 + R() * 3, 0.8 + R() * 1.4, "#a9c4e6");
  }
}

/* ---------- reindeer (facing right) ---------- */
function reindeer(c, w, h, phase) {
  const k = w / 100;
  const swing = Math.sin(phase * TAU);
  c.save();
  c.scale(k, h / 80);

  const leg = (hx, hy, a, bend, color) => {
    const kx = hx + Math.sin(a) * 14;
    const ky = hy + Math.cos(a) * 14;
    const fx = kx + Math.sin(a + bend) * 13;
    const fy = ky + Math.cos(a + bend) * 13;
    line(c, hx, hy, kx, ky, color, 5.4);
    line(c, kx, ky, fx, fy, color, 3.8);
    oval(c, fx, fy, 2.8, 2.4, "#ffd98a");
  };
  const bend = 0.25 + 0.85 * (0.5 - swing / 2);
  leg(58, 49, 0.3 + swing * 0.7, -bend, "#8d5a31");
  leg(30, 49, -0.3 - swing * 0.7, bend, "#8d5a31");

  oval(c, 44, 43, 25, 13.5, radial(c, 40, 36, 2, 44, 43, 27, [0, "#e0a468", 0.6, "#b4743f", 1, "#80502a"]));
  oval(c, 46, 50, 17, 5.5, "#eac08a");
  oval(c, 20, 37, 5, 6, "#f7e3c2", -0.5);
  poly(c, [56, 34, 70, 14, 82, 22, 68, 48], "#b87a44");
  oval(c, 78, 20, 11, 8, "#c4854c", 0.25);
  oval(c, 88, 24, 6.5, 5, "#dca36a", 0.2);
  poly(c, [70, 16, 61, 9, 72, 11], "#d29158");
  oval(c, 80, 17.5, 1.9, 1.9, "#101420");

  const horn = "#ffe6b0";
  line(c, 73, 13, 64, 2, horn, 3.2);
  line(c, 68, 7, 58, 8, horn, 2.6);
  line(c, 66, 4.5, 68, 0, horn, 2.6);
  line(c, 78, 12, 80, 1, horn, 3.2);
  line(c, 79, 6, 87, 2, horn, 2.6);
  line(c, 79, 4, 73, 0, horn, 2.4);

  line(c, 66, 31, 69, 46, "#e3232f", 5);
  for (let i = 0; i < 3; i++) oval(c, 66.6 + i * 1.3, 33 + i * 6, 2, 2, "#ffd34d");

  leg(63, 49, 0.45 + swing * 0.75, -bend, "#b4743f");
  leg(35, 49, -0.45 - swing * 0.75, bend, "#b4743f");
  c.restore();
  return { nose: { x: 94 * k, y: 24 * (h / 80) }, collar: { x: 66 * k, y: 40 * (h / 80) } };
}

/* ---------- Santa on his own: falling, stuck in the chimney and jumping back ---------- */
const SKIN = "#f6c49c";

/** Boxer shorts with red dots, "rw" to each side of x, from y down. */
function shorts(c, x, y, rw, depth) {
  poly(c, [x - rw, y, x + rw, y, x + rw * 0.85, y + depth, x + rw * 0.12, y + depth, x, y + depth * 0.55, x - rw * 0.12, y + depth, x - rw * 0.85, y + depth], "#ffffff");
  [[-0.62, 0.3], [-0.2, 0.22], [0.26, 0.34], [0.66, 0.24], [-0.46, 0.72], [0.5, 0.74], [0.04, 0.5]].forEach(([dx, dy]) =>
    oval(c, x + dx * rw, y + dy * depth, rw * 0.11, rw * 0.11, "#e3232f"));
}

/** Santa's coat, open in front, sized for the snowman who ends up in it. */
function coat(c, w, h) {
  c.save();
  c.scale(w / 100, h / 80);
  const red = "#d81f2b";
  // sleeves along the twig arms
  for (const [x0, x1] of [[31, 7], [69, 93]]) {
    line(c, x0, 30, x1, 16, red, 15);
    line(c, x1, 16, x1 + (x1 < 50 ? -3 : 3), 14, "#ffffff", 17);
  }
  // the two front halves, with the white trim and what is left of the belt
  for (const side of [-1, 1]) {
    const px = (d) => 50 + side * d;
    poly(c, [px(7), 9, px(22), 8, px(31), 30, px(36), 74, px(11), 76], red);
    line(c, px(7), 10, px(11), 75, "#ffffff", 5.5);
    line(c, px(11), 75, px(36), 73, "#ffffff", 7);
    line(c, px(9), 52, px(33), 52, "#2a1a14", 7);
    oval(c, px(14), 8, 9, 5.5, "#ffffff");
  }
  c.fillStyle = "#ffd34d";
  c.fillRect(55, 47, 9, 10);
  c.restore();
}

/* ---------- Santa on his own: the drawing ---------- */
function santa(c, w, h, pose, bare = false) {
  c.save();
  c.scale(w / 100, h / 140);
  const hands = pose ? [[9, 76], [91, 76]] : [[13, 40], [87, 40]];
  const feet = pose ? [[43, 126], [76, 116]] : [[24, 122], [76, 122]];

  // legs and boots
  [[40, feet[0]], [60, feet[1]]].forEach(([hip, [x, y]]) => {
    line(c, hip, 94, x, y, bare ? SKIN : "#c3141f", bare ? 11 : 15);
    line(c, x, y - 4, x, y + 1, "#ffffff", 16);
    oval(c, x + (x < 50 ? -3 : 3), y + 8, 11, 7.5, "#3a2418");
  });

  // arms and mittens
  [[32, hands[0]], [68, hands[1]]].forEach(([shoulder, [x, y]]) => {
    line(c, shoulder, 66, x, y, bare ? SKIN : "#e3232f", bare ? 10 : 13);
    oval(c, x, y, 7.5, 7.5, "#ffffff");
    oval(c, x + (x < 50 ? -4 : 4), y - 1, 6.5, 6.5, "#2f8a45");
  });

  if (bare) {
    // belly and polka dot shorts
    oval(c, 50, 76, 22, 25, radial(c, 42, 66, 2, 50, 76, 30, [0, "#ffd9b8", 1, "#d9996f"]));
    oval(c, 50, 82, 2.4, 2.8, "#a86a48");
    shorts(c, 50, 90, 24, 17);
  } else {
    // coat and belt
    oval(c, 50, 78, 24, 27, radial(c, 42, 66, 2, 50, 78, 30, [0, "#ff4a50", 1, "#a30f1f"]));
    line(c, 50, 62, 50, 104, "#ffffff", 5);
    line(c, 29, 89, 71, 89, "#2a1a14", 8);
    c.fillStyle = "#ffd34d";
    c.fillRect(44, 84, 12, 10);
  }

  // head, beard and hat
  oval(c, 50, 37, 13, 13, SKIN);
  oval(c, 50, 52, 17, 13, "#ffffff");
  oval(c, 44, 46, 8, 4, "#eef6ff");
  oval(c, 56, 46, 8, 4, "#eef6ff");
  oval(c, 45, 35, 2.2, 2.6, "#1a2030");
  oval(c, 55, 35, 2.2, 2.6, "#1a2030");
  oval(c, 50, 42, 4, 3.4, "#ef8a76");
  c.fillStyle = "#e3232f";
  c.beginPath();
  c.moveTo(35, 27);
  c.quadraticCurveTo(48, 0, 78, 12);
  c.quadraticCurveTo(64, 14, 65, 27);
  c.fill();
  line(c, 35, 27, 65, 27, "#ffffff", 7);
  oval(c, 79, 13, 7, 7, "#ffffff");
  c.restore();
}

/* ---------- sleigh with Santa (facing right) ---------- */
function sleigh(c, w, h, rider = true) {
  const k = w / 170;
  const ky = h / 100;
  c.save();
  c.scale(k, ky);

  // sack and boxes
  oval(c, 40, 46, 24, 21, radial(c, 34, 36, 2, 40, 46, 27, [0, "#d0a262", 1, "#6d4a22"]));
  c.fillStyle = "#3aa84e";
  c.fillRect(20, 24, 14, 13);
  c.fillStyle = "#3d7fe0";
  c.fillRect(42, 16, 13, 13);
  line(c, 27, 24, 27, 37, "#ffd34d", 3);
  line(c, 42, 22, 55, 22, "#ffffff", 3);

  // Santa
  if (rider) {
    const bare = rider === "bare";
    if (bare) {
      oval(c, 87, 43, 14, 17, radial(c, 82, 34, 2, 87, 43, 20, [0, "#ffd9b8", 1, "#d9996f"]));
      oval(c, 92, 47, 1.6, 1.8, "#a86a48");
      shorts(c, 87, 51, 18, 15);
    } else {
      oval(c, 88, 50, 17, 19, radial(c, 82, 40, 2, 88, 50, 21, [0, "#ff4a50", 1, "#a30f1f"]));
      line(c, 74, 56, 103, 56, "#2a1a14", 5);
      c.fillStyle = "#ffd34d";
      c.fillRect(91, 53, 7, 7);
    }
    oval(c, 93, 26, 9, 9, SKIN);
    oval(c, 96, 34, 10, 9, "#ffffff");
    oval(c, 100, 30, 5, 2.6, "#eef6ff");
    oval(c, 97, 24, 1.6, 1.6, "#1a2030");
    c.fillStyle = "#e3232f";
    c.beginPath();
    c.moveTo(83, 21);
    c.quadraticCurveTo(92, 3, 103, 20);
    c.quadraticCurveTo(84, 9, 71, 14);
    c.quadraticCurveTo(78, 16, 83, 21);
    c.fill();
    line(c, 83, 20, 103, 20, "#ffffff", 5);
    oval(c, 70, 14, 5, 5, "#ffffff");
    line(c, 96, 43, 118, 47, bare ? SKIN : "#e3232f", 8);
    if (!bare) line(c, 114, 46.5, 116, 46.8, "#ffffff", 9);
    oval(c, 122, 48, 4.5, 4, "#3a2418");
  }

  // sleigh body
  c.fillStyle = grad(c, 0, 48, 0, 82, [0, "#f2303a", 1, "#8d0b1a"]);
  c.beginPath();
  c.moveTo(10, 46);
  c.quadraticCurveTo(24, 42, 34, 56);
  c.quadraticCurveTo(70, 68, 112, 58);
  c.quadraticCurveTo(126, 56, 130, 48);
  c.quadraticCurveTo(152, 42, 150, 58);
  c.quadraticCurveTo(142, 74, 124, 80);
  c.lineTo(34, 80);
  c.quadraticCurveTo(14, 72, 10, 46);
  c.fill();
  c.strokeStyle = "#ffd34d";
  c.lineWidth = 3.4;
  c.stroke();
  c.beginPath();
  c.moveTo(34, 71);
  c.quadraticCurveTo(80, 76, 130, 66);
  c.stroke();

  // runners
  line(c, 46, 80, 42, 91, "#d9a02c", 4);
  line(c, 108, 80, 112, 91, "#d9a02c", 4);
  c.strokeStyle = "#ffcb45";
  c.lineWidth = 5;
  c.beginPath();
  c.moveTo(14, 90);
  c.quadraticCurveTo(20, 93, 34, 93);
  c.lineTo(132, 93);
  c.quadraticCurveTo(164, 92, 164, 74);
  c.quadraticCurveTo(163, 66, 154, 69);
  c.stroke();
  c.restore();
  return { rein: { x: 123 * k, y: 48 * ky }, seat: { x: 90 * k, y: 40 * ky } };
}

export const ChristmasArt = {
  rng, tree, fir, star, gifts, GIFTS, present, snowman, lamp, house, fence, moon, far, ground, reindeer, sleigh, santa, coat,
};
