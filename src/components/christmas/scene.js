/*
 * Christmas hero scene: turns the drawings from art.js into coloured characters and animates them.
 *
 *   const scene = createChristmasScene(canvas, { theme: "dark", colors: "festive" });
 *   scene.setTheme("light"); scene.setColors("blue"); scene.setText("Feliz Natal"); scene.destroy();
 *
 * An element with [data-xmas-greeting] reserves the space for the greeting (greeting.js).
 *
 * The canvas fills its parent. An element with [data-lion-avoid] inside the parent is
 * treated as text: the scene fades behind it, as the lion does.
 * The moon and the falling snow are not drawn here: they cover the whole site
 * (SiteMoon.tsx, SiteSnow.tsx).
 *
 * A click on the sleigh drops Santa into the chimney; he jumps back on a later pass. The first
 * time (per tab) most of the presents spill out under the tree and Santa loses his coat to the
 * snowman. A click on the lamp switches it off and on.
 *
 * Static parts are turned into characters once and cached; each frame only composes the
 * cached images, which keeps the animation light.
 */

import { ChristmasArt as Art } from "./art";
import { TAU, asciify, clamp, h2, makeCanvas, makeGlow, pick, rand, shimmerSprite } from "./ascii";
import { createGreeting } from "./greeting";

const FLIGHT_SECONDS = 16; // seconds for the sleigh to cross the screen
const FLIGHT_PAUSE = 2.5; // pause before the next pass

// Santa after a click on the sleigh, in seconds
const FALL = 1.5; // from the seat into the chimney
const STUCK = 1.6; // legs kicking out of the chimney
const SINK = 0.45; // slides down
const WAIT = 1; // shortest stay in the house
const JUMP = 1.1; // back into the sleigh
const HURRY = 2.3; // the reindeer speed up while the sleigh is empty
const SPILL_GAP = 0.14; // between two presents leaving the sack
const COAT = 2.2; // the coat drifts down to the snowman

const KEPT = [0, 2, 3, 4]; // the presents that are under the tree from the start
const SEEN_KEY = "xmas-santa"; // sessionStorage: the first drop has been shown
const LAMP_KEY = "xmas-lamp"; // localStorage: "off" while switched off

// storage may be blocked (private mode), and then nothing is remembered
function recall(store, key) {
  try {
    return window[store].getItem(key);
  } catch {
    return null;
  }
}
function remember(store, key, value) {
  try {
    window[store].setItem(key, value);
  } catch {
    /* ignore */
  }
}
const lerp = (a, b, u) => a + (b - a) * u;

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ theme?: string, colors?: string, text?: string, avoid?: Element | null, greeting?: Element | null }} [options]
 */
export function createChristmasScene(canvas, options = {}) {
  const host = canvas.parentElement;
  const ctx = canvas.getContext("2d");
  const avoidEl = options.avoid || host.querySelector("[data-lion-avoid]");
  const slot = options.greeting || host.querySelector("[data-xmas-greeting]");
  const greeting = slot ? createGreeting(options.text || "Merry Christmas") : null;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let theme = options.theme === "light" ? "light" : "dark";
  let colors = options.colors === "blue" ? "blue" : "festive";

  let W = 0; // everything below is in device pixels
  let H = 0;
  let dpr = 1;
  let small = false;
  let cw = 4;
  let ch = 7;
  let font = "monospace";
  let avoid = null;
  let textZone = null;
  let avoidSize = [0, 0];
  let S = null; // sprites and everything that depends on the size
  let t = 0;
  let last = performance.now();
  let raf = 0;
  let timer = 0;
  let shimmerClock = 0;
  let visible = true;
  let alive = true;

  const santa = { x: null, pass: 0 }; // the sleigh on its way across the screen
  // phase: riding, falling, stuck, sinking, inside, jumping
  const fall = { phase: "riding", age: 0, from: { x: 0, y: 0 } };
  let sleighAt = null; // where the sleigh was drawn last
  let hurry = 1;
  let flash = 0; // the windows light up when Santa drops in
  let puffs = [];
  let follow = null; // page scroll made to show the landing

  const seen = recall("sessionStorage", SEEN_KEY) === "1";
  // without motion there is nothing to watch, so all the presents are there from the start
  let spill = seen || reduced ? "done" : "waiting"; // waiting, falling, done
  let spillAge = 0;
  let coat = seen ? "snowman" : "santa"; // who has it: santa, falling, snowman
  let coatAge = 0;
  let coatFrom = { x: 0, y: 0 };
  let firstDrop = false;
  let bare = false; // Santa rides without his coat until the next pass
  let lampOn = recall("localStorage", LAMP_KEY) !== "off";
  let pointer = null;
  let trail = [];
  let smoke = [];
  let glints = [];
  let trailAcc = 0;
  let smokeAcc = 0;
  let glintAcc = 0;
  const stats = { frameMs: 0, buildMs: 0 };

  /** Runs a painter into a rectangle of the scene and turns the result into characters. */
  function sprite(x, y, w, h, paint, opts = {}) {
    const bx = Math.round(x);
    const by = Math.round(y);
    const src = makeCanvas(w, h);
    const sc = src.getContext("2d", { willReadFrequently: true });
    const meta = paint(sc, src.width, src.height) || {};
    const a = asciify(src, {
      cw: opts.cw || cw, ch: opts.ch || ch, under: opts.under, kind: opts.kind, softDim: opts.softDim, detail: opts.detail, solid: opts.solid,
      theme, colors, font, zone: opts.tree ? textZone : avoid,
      x: opts.free ? undefined : bx, y: by,
    });
    return { x: bx, y: by, w: src.width, h: src.height, meta, ...a };
  }

  /* ---------- layout ---------- */
  function measureAvoid(hr) {
    if (!avoidEl) return null;
    const r = avoidEl.getBoundingClientRect();
    const pad = 10;
    return {
      l: (r.left - hr.left - pad) * dpr,
      t: (r.top - hr.top - pad) * dpr,
      r: (r.right - hr.left + pad) * dpr,
      b: (r.bottom - hr.top + pad) * dpr,
    };
  }
  // small text changes (typewriter, line wrapping) do not rebuild the scene
  const sizeOfAvoid = () => {
    if (!avoidEl) return [0, 0];
    const r = avoidEl.getBoundingClientRect();
    return [r.width, r.height];
  };
  const avoidChanged = () => sizeOfAvoid().some((v, i) => Math.abs(v - avoidSize[i]) > 48);

  function layout() {
    const started = performance.now();
    const hr = host.getBoundingClientRect();
    const cssW = Math.max(1, hr.width);
    const cssH = Math.max(1, hr.height);
    const prevW = W;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.round(cssW * dpr);
    H = Math.round(cssH * dpr);
    canvas.width = W;
    canvas.height = H;
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    small = cssW < 700;
    cw = Math.max(3, Math.round((small ? 2.6 : 3.1) * dpr));
    ch = Math.round(cw * 1.7);
    const mono = getComputedStyle(document.body).getPropertyValue("--font-jetbrains").trim();
    font = `${mono || '"JetBrains Mono"'}, ui-monospace, Consolas, monospace`;
    avoid = measureAvoid(hr);
    textZone = avoid;
    if (avoid && slot && avoidEl.contains(slot)) {
      textZone = { ...avoid, b: Math.min(avoid.b, (slot.getBoundingClientRect().top - hr.top) * dpr) };
    }
    avoidSize = sizeOfAvoid();

    let treeH;
    let tx;
    let groundH;
    let freeTop = 0;
    if (small) {
      freeTop = avoid ? avoid.b : H * 0.55;
      const room = clamp(H - freeTop, 240 * dpr, H * 0.72);
      freeTop = H - room;
      treeH = Math.min(room * 0.98, W * 1.08);
      tx = W * 0.46;
      groundH = Math.max(30 * dpr, treeH * 0.1);
    } else {
      treeH = Math.min(H * 0.94, W * (H > W ? 0.72 : 0.58)); // larger tree on a portrait tablet
      tx = W * 0.705;
      groundH = Math.max(38 * dpr, H * 0.095);
    }
    const treeW = treeH * 0.7;
    const floor = H - groundH * 0.45;

    const s = {};
    const fcw = Math.max(2, Math.round(2.2 * dpr));
    const fine = { cw: fcw, ch: Math.round(fcw * 1.65), free: true, under: 0.78 };
    const ncw = Math.max(3, Math.round((small ? 2.3 : 2.45) * dpr));
    // foreground: smaller glyphs and opaque, so nothing shows through
    const near = { cw: ncw, ch: Math.round(ncw * 1.7), solid: true };
    const farH = treeH * 0.36;
    s.far = sprite(0, H - farH - groundH * 0.35, W, farH, Art.far, { under: theme === "light" ? 0.3 : colors === "blue" ? 0.22 : 0.34 });

    const firs = small
      ? [[0.03, 0.44], [0.15, 0.3], [0.86, 0.5], [0.975, 0.62]]
      : [[0.022, 0.31], [0.066, 0.21], [0.215, 0.17], [0.375, 0.3], [0.425, 0.4], [0.932, 0.57], [0.99, 0.44]];
    s.firs = firs.map(([fx, fh], i) => {
      const h = treeH * fh;
      const w = h * 0.54;
      const sp = sprite(W * fx - w / 2, H - groundH * 0.6 - h, w, h, (c, a, b) => Art.fir(c, a, b, 100 + i * 17));
      sp.phase = i * 1.7;
      return sp;
    });

    const houseW = treeW * (small ? 0.44 : 0.68);
    const houseH = houseW * 0.82;
    const houseY = H - groundH * 0.55 - houseH;
    let houseX = small ? Math.max(0, tx - treeW * 0.38 - houseW * 0.82) : tx - treeW * 0.39 - houseW;
    // if the cottage reaches under the text, push it right, partly behind the tree
    if (!small && avoid && houseY < avoid.b) {
      houseX = Math.max(houseX, Math.min(avoid.r - 24 * dpr, houseX + houseW * 0.36));
    }
    s.house = sprite(houseX, houseY, houseW, houseH, Art.house, { ...near, under: 0.6, softDim: true });

    const fenceH = groundH * 0.95;
    s.fences = small
      ? []
      : [
          // the left one runs under the greeting up to the cottage
          sprite(0, H - groundH * 0.55 - fenceH, Math.max(W * 0.12, houseX + houseW * 0.1), fenceH, Art.fence, { softDim: true }),
          sprite(W * 0.875, H - groundH * 0.55 - fenceH, W * 0.125, fenceH, Art.fence),
        ];

    s.tree = sprite(tx - treeW / 2, floor - treeH, treeW, treeH, Art.tree, {
      ...near, detail: true, tree: true, under: theme === "dark" ? 0.55 : 0.6,
    });

    const starD = treeH * 0.19;
    s.star = sprite(0, 0, starD, starD, Art.star, { ...fine, kind: "star" });

    const giftW = treeW * 1.1;
    const giftH = treeH * 0.155;
    const giftX = tx - giftW / 2;
    const giftY = H - groundH * 0.28 - giftH;
    const pile = { ...near, under: 0.75 };
    s.gifts = sprite(giftX, giftY, giftW, giftH, Art.gifts, pile);
    s.giftsKept = sprite(giftX, giftY, giftW, giftH, (c, a, b) => Art.gifts(c, a, b, KEPT), pile);
    // the rest one by one, each with room for its bow, at the place where it will stay
    s.spill = Art.GIFTS.map(([x, gw, gh], i) => ({ x, gw, gh, i }))
      .filter(({ i }) => !KEPT.includes(i))
      .map(({ x, gw, gh, i }) => {
        const w = gw * giftW;
        const h = gh * giftH;
        const side = w * 0.3;
        const top = h * 0.5;
        return sprite(giftX + x * giftW - side, giftY + giftH * 0.98 - h - top, w + side * 2, h + top + giftH * 0.02,
          (c) => Art.present(c, i, side, top, w, h), pile);
      });

    const manH = treeH * (small ? 0.3 : 0.37);
    const manW = manH * 0.8;
    const manX = small ? Math.min(W - manW * 0.55, tx + treeW * 0.5 + manW * 0.15) : tx + treeW * 0.5 + manW * 0.33;
    s.snowman = sprite(manX - manW / 2, H - groundH * 0.28 - manH, manW, manH, Art.snowman, { ...near, under: 0.72 });

    const lampH = treeH * 0.5;
    const lampW = lampH * 0.3;
    const lampX = small ? W - lampW * 0.36 : Math.min(W - lampW * 0.55, manX + manW / 2 + lampW * 0.4);
    s.lamp = sprite(lampX - lampW / 2, H - groundH * 0.35 - lampH, lampW, lampH, Art.lamp, { ...near, under: 0.6 });
    s.lampOff = sprite(lampX - lampW / 2, H - groundH * 0.35 - lampH, lampW, lampH, (c, a, b) => Art.lamp(c, a, b, false), { ...near, under: 0.6 });

    s.ground = sprite(0, H - groundH, W, groundH, Art.ground, { kind: "ground" });

    /* sleigh and reindeer (finer cells, so the silhouettes read) */
    const k = clamp(cssW / 1440, 0.56, 1.15) * dpr;
    const flyer = { ...fine, kind: "flyer", solid: true };
    const deerW = 92 * k;
    const deerH = 74 * k;
    s.k = k;
    s.deer = Array.from({ length: 6 }, (_, i) =>
      sprite(0, 0, deerW, deerH, (c, a, b) => Art.reindeer(c, a, b, i / 6), flyer));
    const him = { ...flyer, kind: "santa" };
    const sleigh = (rider) => sprite(0, 0, 156 * k, 92 * k, (c, a, b) => Art.sleigh(c, a, b, rider), him);
    s.sleigh = sleigh(true);
    s.sleighBare = sleigh("bare");
    s.sleighEmpty = sleigh(false);
    const figures = (without) => [0, 1].map((pose) => sprite(0, 0, 58 * k, 80 * k, (c, a, b) => Art.santa(c, a, b, pose, without), him));
    s.santa = figures(false);
    s.santaBare = figures(true);
    // the coat is as big as the snowman needs; it starts small, as worn by Santa
    s.coat = sprite(manX - manH * 0.28, H - groundH * 0.28 - manH * 0.62, manH * 0.56, manH * 0.34, Art.coat, flyer);
    s.coatSmall = (30 * k) / s.coat.w;
    s.deerOff = [0, 1, 2, 3].map((i) => (78 + 56 + i * 82) * k);
    s.teamLen = s.deerOff[3] + deerW / 2 + s.sleigh.w / 2;
    s.flightY = small ? 52 * dpr : Math.max(H * 0.105, s.sleigh.h * 0.72);
    s.flightAmp = small ? 12 * dpr : H * 0.038;
    s.freeTop = freeTop;
    // on a portrait tablet the greeting must not run into the tree
    s.textLimit = !small && H > W ? tx - treeW * 0.16 : 0;
    s.treeH = treeH;

    s.glow = {
      gold: makeGlow("255,196,84"),
      red: makeGlow("255,60,60"),
      cyan: makeGlow("120,215,255"),
    };

    if (santa.x === null) santa.x = W * 0.3;
    else if (prevW > 1) santa.x *= W / prevW;
    S = s;
    trail = [];
    smoke = [];
    glints = [];
    puffs = [];
    stats.buildMs = performance.now() - started;
  }

  /* ---------- glyph shimmer ---------- */
  function shimmer() {
    shimmerSprite(S.tree, 0.018);
    shimmerSprite(presents(), 0.01);
    shimmerSprite(S.snowman, 0.012);
    shimmerSprite(S.house, 0.008);
    shimmerSprite(rider(), 0.04);
    for (const f of S.firs) shimmerSprite(f, 0.01);
    shimmerSprite(S.ground, 0.004);
  }

  const rider = () => (fall.phase !== "riding" ? S.sleighEmpty : bare ? S.sleighBare : S.sleigh);
  const presents = () => (spill === "done" ? S.gifts : S.giftsKept);

  /* ---------- sway ---------- */
  function sway(sp, localY, amp, speed, phase) {
    if (reduced) return 0;
    const k = Math.max(0, 1 - localY / sp.h) ** 1.3;
    return amp * k * (Math.sin(t * speed + phase + localY * 0.004 / dpr) + 0.35 * Math.sin(t * speed * 2.3 + phase * 2 + localY * 0.016 / dpr));
  }
  function drawSway(sp, amp, speed, phase) {
    const strip = sp.ch * 2;
    const c = sp.canvas;
    for (let y = 0; y < c.height; y += strip) {
      const h = Math.min(strip, c.height - y);
      const dx = Math.round(sway(sp, y + h / 2, amp, speed, phase));
      ctx.drawImage(c, 0, y, c.width, h, sp.x + dx, sp.y + y, c.width, h);
    }
  }
  const put = (sp) => ctx.drawImage(sp.canvas, sp.x, sp.y);

  function glow(img, x, y, r, a) {
    if (a <= 0) return;
    const dark = theme === "dark";
    ctx.globalCompositeOperation = dark ? "lighter" : "source-over";
    ctx.globalAlpha = clamp(dark ? a : a * 0.45, 0, 1);
    ctx.drawImage(img, x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }
  function text(ch_, x, y, size, color, a) {
    ctx.globalAlpha = clamp(a, 0, 1);
    ctx.fillStyle = color;
    ctx.font = `700 ${Math.max(4, Math.round(size))}px ${font}`;
    ctx.fillText(ch_, x, y);
    ctx.globalAlpha = 1;
  }

  /* ---------- sleigh ---------- */
  function flight(dt) {
    hurry += ((fall.phase === "riding" ? 1 : HURRY) - hurry) * Math.min(1, dt * 3);
    const speed = ((W + S.teamLen) / FLIGHT_SECONDS) * hurry;
    santa.x += speed * dt;
    if (santa.x - S.sleigh.w / 2 > W + 20 * dpr) {
      santa.x = -S.teamLen - speed * FLIGHT_PAUSE;
      santa.pass++;
      bare = false; // he found another coat
    }
    const k = S.k;
    const base = S.flightY * (1 + 0.1 * Math.sin(santa.pass * 2.2));
    const path = (x) => base + S.flightAmp * Math.sin((x / W) * TAU * 1.1 + 0.6 + santa.pass * 1.9);
    const place = (x, bobbing, tilt) => ({
      x,
      y: path(x) + bobbing,
      a: Math.atan((path(x + 6) - path(x - 6)) / 12) * 0.9 + tilt,
    });
    const toWorld = (m, sp, p) => {
      const lx = p.x - sp.w / 2;
      const ly = p.y - sp.h / 2;
      const c = Math.cos(m.a);
      const s = Math.sin(m.a);
      return { x: m.x + lx * c - ly * s, y: m.y + lx * s + ly * c };
    };

    const sl = place(santa.x, Math.sin(t * 3.1) * 1.8 * k, 0);
    const team = S.deerOff.map((off, i) => {
      const gallop = t * 9 + i * 1.4;
      const frame = Math.floor((t * 1.6 + i * 0.23) * S.deer.length) % S.deer.length;
      const m = place(santa.x + off, Math.sin(gallop) * 3.6 * k, Math.sin(gallop + 1.3) * 0.05);
      m.sp = S.deer[reduced ? 1 : frame];
      return m;
    });

    // reins
    const reinColor = colors === "blue" ? "#8fdcff" : theme === "dark" ? "#e6b866" : "#8a5a20";
    let from = toWorld(sl, S.sleigh, S.sleigh.meta.rein);
    for (const m of team) {
      const to = toWorld(m, m.sp, m.sp.meta.collar);
      const n = Math.max(1, Math.round(Math.hypot(to.x - from.x, to.y - from.y) / (4.5 * k)));
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        text("-", from.x + (to.x - from.x) * u, from.y + (to.y - from.y) * u + Math.sin(u * Math.PI) * 4 * k, 9 * k, reinColor, 0.8);
      }
      from = to;
    }

    const blit = (m, sp) => {
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.a);
      ctx.drawImage(sp.canvas, -sp.w / 2, -sp.h / 2);
      ctx.restore();
    };
    blit(sl, rider());
    for (const m of team) blit(m, m.sp);
    sleighAt = { x: sl.x, y: sl.y };
    const seat = toWorld(sl, S.sleigh, S.sleigh.meta.seat);

    // red nose of the lead reindeer
    const lead = team[team.length - 1];
    const nose = toWorld(lead, lead.sp, lead.sp.meta.nose);
    glow(S.glow.red, nose.x, nose.y, 17 * k, 0.75 + 0.25 * Math.sin(t * 5));
    ctx.fillStyle = "#ff3b47";
    ctx.beginPath();
    ctx.arc(nose.x, nose.y, 3.4 * k, 0, TAU);
    ctx.fill();

    // trail of sparks
    if (!reduced) {
      trailAcc += dt * 46;
      const tail = toWorld(sl, S.sleigh, { x: S.sleigh.w * 0.08, y: S.sleigh.h * 0.82 });
      while (trailAcc >= 1) {
        trailAcc--;
        const life = rand(0.7, 2);
        trail.push({
          x: tail.x + rand(-6, 6) * k, y: tail.y + rand(-7, 5) * k,
          vx: -rand(8, 55) * k, vy: rand(-8, 24) * k,
          life, max: life, g: pick("*+·.'*·"), size: rand(7, 14) * k,
          white: Math.random() < 0.35,
        });
      }
    }
    const gold = theme === "dark" ? "#ffd56a" : "#b9801c";
    const white = colors === "blue" ? "#3db4ff" : theme === "dark" ? "#fff8e0" : "#c8952c";
    for (let i = trail.length - 1; i >= 0; i--) {
      const p = trail[i];
      p.life -= dt;
      if (p.life <= 0) {
        trail.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      text(p.g, p.x, p.y, p.size, p.white ? white : gold, (p.life / p.max) * 0.9);
    }
    return { seat, speed, sack: toWorld(sl, S.sleigh, { x: S.sleigh.w * 0.24, y: S.sleigh.h * 0.42 }) };
  }

  /* ---------- Santa falls into the chimney and jumps back ---------- */
  const mouth = () => ({ x: S.house.x + S.house.meta.chimney.x, y: S.house.y + S.house.h * 0.145 });

  /** Santa on his own. Whatever is below clipY is inside the chimney. */
  function figure(x, y, angle, pose, clipY) {
    const sp = (bare ? S.santaBare : S.santa)[pose];
    ctx.save();
    if (clipY !== undefined) {
      ctx.beginPath();
      ctx.rect(0, 0, W, clipY);
      ctx.clip();
    }
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.drawImage(sp.canvas, -sp.w / 2, -sp.h / 2);
    ctx.restore();
  }

  // the middle of Santa when he is head first in the chimney
  const stuckY = () => mouth().y - S.santa[0].h * 0.08;

  /** Drawn with the house, so whatever stands in front of the cottage also hides the legs. */
  function santaInChimney() {
    const { phase, age } = fall;
    if (phase !== "stuck" && phase !== "sinking") return;
    const m = mouth();
    const down = phase === "sinking" ? (age / SINK) * S.santa[0].h * 0.55 : 0;
    const kick = phase === "stuck" ? age : 0;
    figure(m.x, stuckY() + down, Math.PI + Math.sin(kick * 13) * 0.14, Math.floor(kick / 0.14) % 2, m.y);
  }

  /** Where Santa is on the way from the chimney to the seat, which moves. */
  function jumpPoint(u, seat) {
    const m = mouth();
    const lift = Math.min(m.y, seat.y) - 90 * S.k;
    const mid = (m.x + seat.x) / 2;
    return { x: lerp(lerp(m.x, mid, u), lerp(mid, seat.x, u), u), y: lerp(lerp(m.y, lift, u), lerp(lift, seat.y, u), u) };
  }

  /** In the air, in front of everything. */
  function santaInAir(seat) {
    const { phase, age, from } = fall;
    if (phase !== "falling" && phase !== "jumping") return;
    const m = mouth();
    const k = S.k;
    if (phase === "falling") {
      const u = clamp(age / FALL, 0, 1);
      const x0 = from.x * W;
      const y0 = from.y * H;
      const turn = m.x >= x0 ? 1 : -1;
      // a hop out of the sleigh, then faster and faster, ending upside down
      const y = lerp(y0, stuckY(), u * u) - 50 * k * 4 * u * (1 - u);
      figure(lerp(x0, m.x, u), y, turn * u * 3 * Math.PI, Math.floor(age / 0.16) % 2, u > 0.85 ? m.y : undefined);
    } else {
      const u = clamp(age / JUMP, 0, 1);
      const { x, y } = jumpPoint(u, seat);
      figure(x, y, Math.sin(u * Math.PI) * 0.45 * (seat.x >= m.x ? 1 : -1), Math.floor(age / 0.18) % 2, u < 0.15 ? m.y : undefined);
    }
  }

  /* ---------- presents and coat ---------- */
  /** Draws the presents that are on their way down; the pile itself is drawn with the scene. */
  function fallingPresents(dt, sack) {
    if (spill !== "falling") return;
    spillAge += dt;
    let landed = 0;
    S.spill.forEach((sp, n) => {
      const age = spillAge - 0.15 - n * SPILL_GAP;
      if (age < 0) return;
      const home = { x: sp.x + sp.w / 2, y: sp.y + sp.h / 2 };
      // leaves the sack where the sleigh is at that moment
      if (!sp.from) sp.from = { x: clamp(sack.x, 0, W) / W, y: sack.y / H };
      const u = clamp(age / clamp((home.y - sp.from.y * H) / (420 * dpr), 1, 1.7), 0, 1);
      const x = lerp(sp.from.x * W, home.x, u);
      const y = lerp(sp.from.y * H, home.y, u * u) - 40 * S.k * 4 * u * (1 - u);
      if (u >= 1) {
        landed++;
        if (!sp.down) {
          sp.down = true;
          burst({ x: home.x, y: sp.y + sp.h }, 6, 0.45);
        }
      }
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((n % 2 ? 1 : -1) * (1 - u) * TAU);
      ctx.drawImage(sp.canvas, -sp.w / 2, -sp.h / 2);
      ctx.restore();
    });
    if (landed === S.spill.length) spill = "done";
  }

  /** Santa's coat on its way down to the snowman, swinging like a leaf. */
  function fallingCoat(dt) {
    if (coat !== "falling") return;
    coatAge += dt;
    const sp = S.coat;
    const u = clamp(coatAge / COAT, 0, 1);
    const swing = Math.sin(u * Math.PI * 4) * (1 - u);
    const x = lerp(coatFrom.x * W, sp.x + sp.w / 2, u * u * (3 - 2 * u)) + swing * 34 * S.k;
    const y = lerp(coatFrom.y * H, sp.y + sp.h / 2, u * u) - 30 * S.k * 4 * u * (1 - u);
    const scale = lerp(S.coatSmall, 1, u);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(swing * 0.8);
    ctx.drawImage(sp.canvas, (-sp.w / 2) * scale, (-sp.h / 2) * scale, sp.canvas.width * scale, sp.canvas.height * scale);
    ctx.restore();
    if (u >= 1) {
      coat = "snowman";
      burst({ x: sp.x + sp.w / 2, y: sp.y }, 10, 0.6);
      followBack();
    }
  }

  /** A cloud of soot and snow, out of the chimney or where something lands. */
  function burst(from = mouth(), count = 26, strength = 1) {
    const k = S.k;
    for (let i = 0; i < count; i++) {
      const life = rand(0.6, 1.4) * Math.max(0.6, strength);
      puffs.push({
        x: from.x + rand(-9, 9) * k, y: from.y,
        vx: rand(-70, 70) * k * strength, vy: -rand(25, 120) * k * strength,
        life, max: life, g: pick("@#%*oO°"), size: rand(9, 18) * k * Math.max(0.7, strength), tone: (Math.random() * 3) | 0,
      });
    }
  }
  function soot(dt) {
    const colorsOf = theme === "dark" ? ["#aab6c8", "#e4eefb", "#6f7a8c"] : ["#3f4b5e", "#6c84a3", "#55607a"];
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i];
      p.life -= dt;
      if (p.life <= 0) {
        puffs.splice(i, 1);
        continue;
      }
      p.vy += 110 * S.k * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      text(p.g, p.x, p.y, p.size, colorsOf[p.tone], (p.life / p.max) * 0.9);
    }
  }

  const setPhase = (phase) => {
    fall.phase = phase;
    fall.age = 0;
  };

  // on a phone the cottage is below the first screen, so the page goes down with Santa
  function followDown() {
    const y = canvas.getBoundingClientRect().top + mouth().y / dpr;
    if (y < innerHeight - 60) return;
    const from = scrollY;
    const to = Math.min(from + y - innerHeight * 0.6, document.documentElement.scrollHeight - innerHeight);
    scrollTo({ top: to, behavior: "smooth" });
    follow = { from, to };
  }
  // and back up with him, unless the visitor has scrolled in the meantime
  function followBack() {
    if (follow && Math.abs(scrollY - follow.to) < 12) scrollTo({ top: follow.from, behavior: "smooth" });
    follow = null;
  }

  function stepFall(dt, seat, speed) {
    flash = Math.max(0, flash - dt / 2);
    if (fall.phase === "riding") return;
    fall.age += dt;
    const { phase, age } = fall;
    if (phase === "falling" && age >= FALL) setPhase("stuck");
    else if (phase === "stuck" && age >= STUCK) setPhase("sinking");
    else if (phase === "sinking" && age >= SINK) {
      setPhase("inside");
      burst();
      flash = 1;
    } else if (phase === "inside" && age >= WAIT) {
      // jump early enough to meet the sleigh just past the chimney
      const lead = seat.x - mouth().x;
      if (lead >= -speed * JUMP * 0.8 && lead <= speed * JUMP * 0.2) {
        setPhase("jumping");
        burst();
        // the first time the page stays down until the coat is on the snowman
        if (!firstDrop) followBack();
      }
    } else if (phase === "jumping") {
      // the coat comes off in mid air
      if (firstDrop && coat === "santa" && age >= JUMP * 0.3) {
        const p = jumpPoint(age / JUMP, seat);
        coatFrom = { x: p.x / W, y: p.y / H };
        coat = "falling";
        coatAge = 0;
        bare = true;
      }
      if (age >= JUMP) setPhase("riding");
    }
  }

  /** The pointer in scene pixels, or null over a link or a button. */
  function inScene({ x, y, target }) {
    if (!S || (target instanceof Element && target.closest("a, button, input, summary, label"))) return null;
    const r = canvas.getBoundingClientRect();
    return { x: (x - r.left) * dpr, y: (y - r.top) * dpr };
  }
  // both targets are at least 44 x 44 CSS px for a finger
  /** Is this pointer over the sleigh, so that a click drops Santa? */
  function onSleigh(point) {
    if (reduced || !sleighAt || fall.phase !== "riding") return false;
    const p = inScene(point);
    if (!p || sleighAt.x < 0 || sleighAt.x > W) return false;
    const halfW = Math.max(S.sleigh.w * 0.55, 22 * dpr);
    const halfH = Math.max(S.sleigh.h * 0.55, 22 * dpr);
    return Math.abs(p.x - sleighAt.x) < halfW && Math.abs(p.y - sleighAt.y) < halfH;
  }
  function onLamp(point) {
    const p = inScene(point);
    if (!p) return false;
    const l = S.lamp;
    return Math.abs(p.x - (l.x + l.w / 2)) < Math.max(l.w / 2, 22 * dpr) && p.y > l.y && p.y < l.y + l.h;
  }
  const at = (e) => ({ x: e.clientX, y: e.clientY, target: e.target });
  // the sleigh moves under a resting mouse, so this also runs with every frame
  const showCursor = () => {
    const value = pointer && (onSleigh(pointer) || onLamp(pointer)) ? "pointer" : "";
    if (host.style.cursor !== value) host.style.cursor = value;
  };
  const onClick = (e) => {
    if (!onSleigh(at(e))) {
      if (!onLamp(at(e))) return;
      lampOn = !lampOn;
      remember("localStorage", LAMP_KEY, lampOn ? "on" : "off");
      if (reduced) frame(performance.now(), true);
      return;
    }
    firstDrop = spill === "waiting";
    if (firstDrop) {
      spill = "falling";
      spillAge = 0;
      remember("sessionStorage", SEEN_KEY, "1");
    }
    const sp = S.sleigh;
    // kept as a share of the scene, so a resize during the fall does no harm
    fall.from = { x: (sleighAt.x + sp.meta.seat.x - sp.w / 2) / W, y: (sleighAt.y + sp.meta.seat.y - sp.h / 2) / H };
    setPhase("falling");
    showCursor();
    followDown();
  };
  const onMove = (e) => {
    pointer = e.pointerType === "mouse" ? at(e) : null;
    showCursor();
  };
  const onLeave = () => {
    pointer = null;
    showCursor();
  };

  /* ---------- smoke, lights, star ---------- */
  function chimney(dt) {
    const h = S.house;
    // no smoke while Santa is in the way
    if (!reduced && fall.phase !== "stuck" && fall.phase !== "sinking") {
      smokeAcc += dt;
      if (smokeAcc > 0.34) {
        smokeAcc = 0;
        smoke.push({ x: h.x + h.meta.chimney.x, y: h.y + h.meta.chimney.y, age: 0, ph: rand(0, TAU), g: pick("o0@8~°") });
      }
    }
    const color = theme === "dark" ? "#a9bdd6" : "#6c84a3";
    for (let i = smoke.length - 1; i >= 0; i--) {
      const p = smoke[i];
      p.age += dt;
      if (p.age > 5) {
        smoke.splice(i, 1);
        continue;
      }
      p.y -= 17 * dpr * dt;
      p.x += (Math.sin(p.age * 1.7 + p.ph) * 9 + p.age * 3.2) * dpr * dt;
      const size = (7 + p.age * 2.6) * dpr * (small ? 0.75 : 1);
      const a = 0.6 * (1 - p.age / 5) * Math.min(1, p.age * 3);
      text(p.g, p.x, p.y, size, color, a);
      text("°", p.x + size * 0.55, p.y + size * 0.25, size * 0.8, color, a * 0.7);
    }
  }

  const lightPalette = () =>
    colors === "blue"
      ? ["#b6edff", "#ffd86a", "#4fc3ff", "#ffffff", "#8fdcff"]
      : theme === "dark"
        ? ["#ff5560", "#ffd84d", "#5cf07a", "#62b6ff", "#ff8ad4"]
        : ["#d61f2c", "#c98a00", "#1c8a3a", "#1a62c4", "#c02a8a"];

  // the garland hangs between the posts along the whole fence
  function fenceLights() {
    // blue bulbs vanish on a blue fence, so gold dominates here
    const palette = colors === "blue" ? ["#ffd86a", "#ffffff", "#ffab3d", "#b6edff", "#ffd86a"] : lightPalette();
    const wire = theme === "dark" ? "#4aa564" : "#2f7a46";
    let n = 0;
    for (const f of S.fences) {
      const { posts, hook } = f.meta;
      const rad = Math.max(cw * 0.95, f.h * 0.062);
      // point on the swag between two posts, relative to the fence
      const arc = (i, u) => [posts[i - 1] + (posts[i] - posts[i - 1]) * u, hook + f.h * 0.26 * 4 * u * (1 - u)];
      // the wire never changes, so it is drawn once per rebuild
      if (!f.wire) {
        f.wire = makeCanvas(f.w, f.h);
        const g = f.wire.getContext("2d");
        g.font = `700 ${Math.round(cw * 2.6)}px ${font}`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillStyle = wire;
        g.globalAlpha = 0.9;
        for (let i = 1; i < posts.length; i++) {
          const steps = Math.max(4, Math.round((posts[i] - posts[i - 1]) / (cw * 1.6)));
          for (let k = 0; k <= steps; k++) g.fillText(k % 2 ? "~" : "-", ...arc(i, k / steps));
        }
      }
      ctx.drawImage(f.wire, f.x, f.y);
      for (let i = 1; i < posts.length; i++) {
        for (const u of [0.22, 0.5, 0.78]) {
          const [ax, ay] = arc(i, u);
          const x = f.x + ax;
          const y = f.y + ay;
          const a = 0.5 + 0.5 * Math.sin(t * (1.4 + h2(n, 3, 5) * 2) + n * 1.9);
          const color = palette[n % palette.length];
          ctx.fillStyle = color;
          ctx.globalAlpha = 0.12 + a * 0.26;
          ctx.beginPath();
          ctx.arc(x, y + rad * 0.6, rad * (1.7 + a * 0.7), 0, TAU);
          ctx.fill();
          ctx.globalAlpha = 0.6 + a * 0.4;
          ctx.beginPath();
          ctx.arc(x, y + rad * 0.6, rad, 0, TAU);
          ctx.fill();
          text("*", x, y + rad * 0.8, rad * 2.5, "#ffffff", a * 0.8);
          n++;
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  function bulbs() {
    const tree = S.tree;
    const amp = S.treeH * 0.0065;
    const size = cw * 3;
    const palette = lightPalette();
    tree.meta.lights.forEach((b, i) => {
      const x = tree.x + b.x + sway(tree, b.y, amp, 1.35, 0);
      const y = tree.y + b.y;
      const a = 0.5 + 0.5 * Math.sin(t * (1.2 + h2(i, 7, 1) * 3) + h2(i, 9, 2) * TAU);
      ctx.globalAlpha = 0.18 + a * 0.3;
      ctx.fillStyle = palette[b.c];
      ctx.beginPath();
      ctx.arc(x, y, cw * (0.9 + a * 0.5), 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
      text(a > 0.75 ? "*" : "•", x, y, cw * (2 + a), palette[b.c], 0.4 + a * 0.6);
    });
    tree.meta.bulbs.forEach((b, i) => {
      const x = tree.x + b.x + sway(tree, b.y, amp, 1.35, 0);
      const y = tree.y + b.y;
      const a = 0.6 + 0.4 * Math.sin(t * (1.6 + h2(i, 1, 2) * 2.4) + h2(i, 3, 4) * TAU);
      const cool = colors === "blue" && i % 3 === 0;
      glow(cool ? S.glow.cyan : S.glow.gold, x, y, size * 1.5, a * 0.42);
      text("*", x, y + size * 0.12, size * (0.7 + a * 0.3), cool ? "#d8f6ff" : theme === "dark" ? "#fff0b0" : "#c07f10", 0.35 + a * 0.65);
    });
  }

  function sparkleOrnaments(dt) {
    const tree = S.tree;
    if (!reduced) {
      glintAcc += dt;
      if (glintAcc > 0.28) {
        glintAcc = 0;
        const o = tree.meta.ornaments[(Math.random() * tree.meta.ornaments.length) | 0];
        if (o) glints.push({ o, age: 0 });
      }
    }
    for (let i = glints.length - 1; i >= 0; i--) {
      const g = glints[i];
      g.age += dt;
      if (g.age > 0.7) {
        glints.splice(i, 1);
        continue;
      }
      const a = Math.sin((g.age / 0.7) * Math.PI);
      const x = tree.x + g.o.x + sway(tree, g.o.y, S.treeH * 0.0065, 1.35, 0);
      text("+", x, tree.y + g.o.y, cw * (2 + a * 3), theme === "dark" ? "#ffffff" : "#1f5f9a", a);
    }
  }

  function topStar() {
    const tree = S.tree;
    const st = S.star;
    const x = tree.x + tree.meta.star.x + sway(tree, tree.meta.star.y, S.treeH * 0.0065, 1.35, 0);
    const y = tree.y + tree.meta.star.y;
    const pulse = reduced ? 0 : Math.sin(t * 2.4);
    const d = st.w;
    glow(S.glow.gold, x, y, d * (0.95 + pulse * 0.1), 0.55 + pulse * 0.15);
    const rays = ["|", "/", "-", "\\", "|", "/", "-", "\\"];
    const color = theme === "dark" ? "#ffe08a" : "#c68a14";
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU - Math.PI / 2;
      if (k % 2 === 0) continue; // the straight rays are already part of the star drawing
      const long = 0.62 + 0.1 * Math.sin((reduced ? 0 : t * 3) + k * 2);
      for (let r = d * 0.34; r < d * long; r += cw * 1.9) {
        text(rays[k], x + Math.cos(a) * r, y + Math.sin(a) * r, cw * 2.3, color, 0.95 * (1 - (r - d * 0.34) / (d * long - d * 0.34 + 1)));
      }
    }
    const s = 1 + pulse * 0.05;
    ctx.drawImage(st.canvas, x - (st.w * s) / 2, y - (st.h * s) / 2, st.canvas.width * s, st.canvas.height * s);
  }

  /* ---------- greeting ---------- */
  function drawGreeting(still, part) {
    if (!greeting) return;
    const hr = host.getBoundingClientRect();
    const r = slot.getBoundingClientRect();
    const rect = { x: Math.round((r.left - hr.left) * dpr), y: Math.round((r.top - hr.top) * dpr), w: r.width * dpr, h: r.height * dpr };
    let maxRight = S.textLimit;
    if (!small && !maxRight && S.house.y < rect.y + rect.h) maxRight = S.house.x + S.house.w * 0.08;
    greeting[part](
      ctx,
      rect,
      t,
      // with a fence, the garland hangs on it instead of under the greeting
      {
        theme, colors, font, reduced: still,
        garland: S.fences.length === 0,
        maxBottom: S.fences.length ? S.fences[0].y + S.fences[0].h * 0.2 : 0,
        maxRight,
      },
    );
  }

  /* ---------- frame ---------- */
  function frame(now, still) {
    if (!S) return;
    const started = performance.now();
    const dt = still ? 0 : clamp((now - last) / 1000, 0, 0.05);
    last = now;
    t += dt;
    shimmerClock += dt;
    if (shimmerClock > 0.11) {
      shimmerClock = 0;
      shimmer();
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.globalAlpha = theme === "light" ? 0.24 : colors === "blue" ? 0.75 : 1;
    put(S.far);
    ctx.globalAlpha = 1;
    const { seat, speed, sack } = flight(dt);

    ctx.globalAlpha = theme === "dark" ? 0.7 : 0.6;
    S.firs.forEach((f) => drawSway(f, f.h * 0.012, 1.1, f.phase));
    ctx.globalAlpha = 1;

    put(S.house);
    const house = S.house;
    house.meta.windows.forEach((w, i) => {
      const flicker = 0.34 + 0.07 * Math.sin(t * 7 + i * 3) * Math.sin(t * 2.9 + i);
      glow(S.glow.gold, house.x + w.x, house.y + w.y, w.r * 1.5, flicker);
      if (flash > 0) glow(S.glow.gold, house.x + w.x, house.y + w.y, w.r * 2.6, flash * (0.55 + 0.45 * Math.sin(t * 17 + i * 2)));
    });
    chimney(dt);
    santaInChimney();
    S.fences.forEach(put);
    drawGreeting(still, "backdrop");
    fenceLights();
    put(S.ground);

    drawSway(S.tree, S.treeH * 0.0065, 1.35, 0);
    bulbs();
    sparkleOrnaments(dt);
    topStar();

    const lamp = S.lamp;
    put(lampOn ? lamp : S.lampOff);
    const lx = lamp.x + lamp.meta.light.x;
    const ly = lamp.y + lamp.meta.light.y;
    if (lampOn) glow(S.glow.gold, lx, ly, lamp.h * 0.27, 0.66 + 0.06 * Math.sin(t * 6) * Math.sin(t * 1.7));
    put(S.snowman);
    if (coat === "snowman") put(S.coat);
    put(presents());
    if (lampOn) glow(S.glow.gold, lx, S.ground.y + S.ground.h * 0.35, lamp.h * 0.24, 0.16);
    drawGreeting(still, "draw");

    fallingPresents(dt, sack);
    fallingCoat(dt);
    santaInAir(seat);
    soot(dt);
    stepFall(dt, seat, speed);
    showCursor();

    stats.frameMs = stats.frameMs * 0.95 + (performance.now() - started) * 0.05;
  }

  /* ---------- start and stop ---------- */
  function loop(now) {
    if (!alive) return;
    if (visible && !document.hidden) frame(now);
    else last = now;
    raf = requestAnimationFrame(loop);
  }

  function rebuild() {
    if (!alive) return;
    layout();
    if (reduced) {
      t = 1.3;
      frame(performance.now(), true);
    }
  }
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(rebuild, 140);
  };

  let ro = null;
  let io = null;
  const start = () => {
    if (!alive) return;
    rebuild();
    let size = `${host.clientWidth}x${host.clientHeight}`;
    ro = new ResizeObserver(() => {
      const next = `${host.clientWidth}x${host.clientHeight}`;
      if (next === size && !avoidChanged()) return;
      size = next;
      schedule();
    });
    ro.observe(host);
    if (avoidEl) ro.observe(avoidEl);
    io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
    });
    io.observe(host);
    // the canvas lets the mouse through, so the clicks are taken from the section
    host.addEventListener("click", onClick);
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerleave", onLeave);
    last = performance.now();
    if (!reduced) raf = requestAnimationFrame(loop);
  };

  // next/font renames the family, so the real name is read from the CSS variable
  const family = getComputedStyle(document.body).getPropertyValue("--font-jetbrains").trim() || '"JetBrains Mono"';
  const fonts = document.fonts
    ? Promise.race([document.fonts.load(`800 12px ${family}`), new Promise((r) => setTimeout(r, 1500))])
    : Promise.resolve();
  fonts.then(start, start);

  return {
    stats,
    setTheme(next) {
      const value = next === "light" ? "light" : "dark";
      if (value === theme) return;
      theme = value;
      if (S) rebuild();
    },
    setText(next) {
      if (!greeting) return;
      greeting.setText(next, t);
      if (reduced && S) requestAnimationFrame(rebuild);
    },
    setColors(next) {
      const value = next === "blue" ? "blue" : "festive";
      if (value === colors) return;
      colors = value;
      if (S) rebuild();
    },
    destroy() {
      alive = false;
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      if (ro) ro.disconnect();
      if (io) io.disconnect();
      host.removeEventListener("click", onClick);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
      host.style.cursor = "";
    },
  };
}
