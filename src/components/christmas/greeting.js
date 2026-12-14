/*
 * Christmas greeting in large ASCII letters. Each "pixel" of a letter is two characters, with snow
 * on top; a garland is drawn underneath when the scene shows no fence (phones). The text comes from
 * the caller (i18n), and when it changes it "decrypts" from zeros and ones.
 */
// pixel font: 7 rows, "#" = pixel. Only the letters of the three greetings are defined.
const FONT = {
  A: ".###.|#...#|#...#|#####|#...#|#...#|#...#",
  B: "####.|#...#|#...#|####.|#...#|#...#|####.",
  C: ".###.|#...#|#....|#....|#....|#...#|.###.",
  E: "#####|#....|#....|####.|#....|#....|#####",
  F: "#####|#....|#....|####.|#....|#....|#....",
  H: "#...#|#...#|#...#|#####|#...#|#...#|#...#",
  I: "###|.#.|.#.|.#.|.#.|.#.|###",
  L: "#....|#....|#....|#....|#....|#....|#####",
  M: "#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#",
  N: "#...#|##..#|#.#.#|#.#.#|#..##|#...#|#...#",
  O: ".###.|#...#|#...#|#...#|#...#|#...#|.###.",
  P: "####.|#...#|#...#|####.|#....|#....|#....",
  R: "####.|#...#|#...#|####.|#.#..|#..#.|#...#",
  S: ".####|#....|#....|.###.|....#|....#|####.",
  T: "#####|..#..|..#..|..#..|..#..|..#..|..#..",
  Y: "#...#|#...#|.#.#.|..#..|..#..|..#..|..#..",
  Z: "#####|....#|...#.|..#..|.#...|#....|#####",
  "Г": "#####|#....|#....|#....|#....|#....|#....",
  "Д": "..###.|.#..#.|.#..#.|.#..#.|.#..#.|######|#....#",
  "З": ".###.|#...#|....#|..##.|....#|#...#|.###.",
  "И": "#...#|#...#|#..##|#.#.#|##..#|#...#|#...#",
  "Л": "..###|.#..#|.#..#|.#..#|.#..#|.#..#|#...#",
  "Щ": "#..#..#.|#..#..#.|#..#..#.|#..#..#.|#..#..#.|########|.......#",
};
// Cyrillic letters that look the same as Latin ones
const SAME = { "А": "A", "В": "B", "О": "O", "Р": "P", "С": "C", "І": "I" };

const FACE = {
  festive: {
    dark: ["#fff6c4", "#ffe680", "#ffd04d", "#ffb234", "#ff8b34", "#ff5f3e", "#f0363d"],
    light: ["#b7830a", "#b57204", "#bd5a08", "#c2400f", "#bb2817", "#a3171d", "#870f20"],
  },
  blue: {
    dark: ["#ffffff", "#e4f9ff", "#b9eeff", "#8fdeff", "#63caff", "#3db4ff", "#2a96e0"],
    light: ["#3c86c8", "#2c76ba", "#1e68ab", "#135a9b", "#0f4a85", "#0b3a6b", "#06284d"],
  },
};
const SHADOW = {
  festive: { dark: "#8c1428", light: "#d9a58c" },
  blue: { dark: "#14497f", light: "#a9cdea" },
};
const BULBS = {
  festive: ["#ff4b55", "#ffd34d", "#4fd66a", "#4da3ff", "#ff7ac8"],
  blue: ["#b6edff", "#ffd34d", "#3db4ff", "#ffffff", "#8fdcff"],
};

function hash(x, y, z) {
  let n = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Turns the text (stacked words or a single line) into a list of pixels. */
function build(text, single) {
  const words = text.trim().toUpperCase().split(/\s+/);
  const lines = single ? [words.join(" ")] : words;
  const pixels = [];
  let units = 0;
  let letter = 0;
  lines.forEach((word, line) => {
    let x = 0;
    for (const ch of word) {
      if (ch === " ") {
        x += 3;
        continue;
      }
      const glyph = FONT[SAME[ch] || ch];
      if (!glyph) continue; // a letter missing from the font is skipped instead of crashing
      const rows = glyph.split("|");
      const has = (cx, cy) => cy >= 0 && cy < rows.length && rows[cy][cx] === "#";
      for (let y = 0; y < rows.length; y++) {
        for (let cx = 0; cx < rows[y].length; cx++) {
          if (!has(cx, y)) continue;
          pixels.push({
            x: x + cx, y: line * 9 + y, row: y, letter,
            top: !has(cx, y - 1), bottom: !has(cx, y + 1),
            h: hash(x + cx, line * 9 + y, letter + 1),
          });
        }
      }
      x += rows[0].length + 1;
      letter++;
    }
    units = Math.max(units, x - 1);
  });
  return { pixels, units, height: lines.length * 9 - 2 };
}

export function createGreeting(initial) {
  let text = initial;
  const both = () => ({ two: build(text, false), one: build(text, true) });
  let models = both();
  let start = null;

  // maxBottom: the fence starts below this line. If the stacked words do not fit
  // above it (short screens), the greeting becomes a single line.
  const place = (rect, maxBottom, maxRight) => {
    const room = maxRight ? Math.min(rect.w, maxRight - rect.x) : rect.w;
    const fit = (model) => {
      const p = Math.max(4, Math.floor(Math.min(room / (model.units + 1), rect.h / (model.height + 2.8))));
      return { model, p, x0: rect.x + p * 0.3, y0: rect.y + p * 0.8, width: model.units * p };
    };
    const two = fit(models.two);
    if (!maxBottom) return two; // no fence (phones): always stacked
    const one = fit(models.one);
    const fits = two.y0 + two.model.height * two.p <= maxBottom;
    return fits && two.p >= one.p ? two : one;
  };

  return {
    setText(next, time) {
      if (!next || next === text) return;
      text = next;
      models = both();
      start = time;
    },
    /** Soft shade behind the greeting, so the background does not hurt legibility. */
    backdrop(ctx, rect, t, env) {
      if (rect.w < 40 || rect.h < 30) return;
      const { model, p, x0, y0, width } = place(rect, env.maxBottom, env.maxRight);
      ctx.save();
      ctx.translate(x0 + width / 2, y0 + (p * model.height) / 2);
      ctx.scale(width * 0.6, p * model.height * 0.7);
      const back = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      const bg = env.theme === "dark" ? "2,6,13" : "238,245,255";
      back.addColorStop(0, `rgba(${bg},0.82)`);
      back.addColorStop(0.65, `rgba(${bg},0.6)`);
      back.addColorStop(1, `rgba(${bg},0)`);
      ctx.fillStyle = back;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },
    /** rect in device pixels; env: { theme, colors, font, reduced, garland, maxBottom, maxRight } */
    draw(ctx, rect, t, env) {
      const { theme, colors, font, reduced, garland } = env;
      if (rect.w < 40 || rect.h < 30) return;
      if (start === null) start = t + 0.2;
      const { model, p, x0, y0, width } = place(rect, env.maxBottom, env.maxRight);
      const face = FACE[colors][theme];
      const age = (px) => (reduced ? 9 : t - start - px.letter * 0.06 - px.h * 0.35);
      const bob = (letter) => (reduced ? 0 : Math.round(Math.sin(t * 1.7 + letter * 0.55) * p * 0.2));
      const dark = theme === "dark";

      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      ctx.font = `800 ${p}px ${font}`;
      const two = (ch1, ch2, x, y) => {
        ctx.fillText(ch1, x + p * 0.27, y + p * 0.5);
        ctx.fillText(ch2, x + p * 0.73, y + p * 0.5);
      };

      // shadow
      ctx.fillStyle = SHADOW[colors][theme];
      for (const px of model.pixels) {
        if (age(px) < 0) continue;
        two("/", "/", x0 + px.x * p + p * 0.5, y0 + px.y * p + bob(px.letter) + p * 0.42);
      }

      // letters
      const tick = reduced ? 0 : t * 1.6;
      for (const px of model.pixels) {
        const a = age(px);
        if (a < -0.3) continue;
        const x = x0 + px.x * p;
        const y = y0 + px.y * p + bob(px.letter);
        if (a < 0) {
          const bit = hash(px.x, px.y, (t * 14) | 0);
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = dark ? "#3db4ff" : "#0f4a85";
          two(bit < 0.5 ? "0" : "1", bit < 0.25 ? "1" : "0", x, y);
          ctx.globalAlpha = 1;
          continue;
        }
        const color = a < 0.12 ? (dark ? "#ffffff" : "#06284d") : face[px.row];
        const set = "#@8&$%#0#8";
        const k = (px.h * 97 + tick + px.h * 3) | 0;
        ctx.fillStyle = color;
        ctx.globalAlpha = dark ? 0.5 : 0.92;
        ctx.fillRect(x, y, p, p);
        ctx.globalAlpha = 1;
        // light theme: solid letter with light glyphs inside, otherwise it looks washed out
        if (!dark) ctx.fillStyle = "rgba(255,255,255,0.34)";
        two(set[k % set.length], set[(k * 7 + 3) % set.length], x, y);
      }

      // snow on the top edges and small icicles below
      for (const px of model.pixels) {
        if (age(px) < 0.15) continue;
        const x = x0 + px.x * p;
        const y = y0 + px.y * p + bob(px.letter);
        if (px.top) {
          ctx.fillStyle = dark ? "#f4fbff" : "#7fa9d6";
          ctx.fillRect(x - p * 0.04, y - p * 0.12, p * 1.08, p * (0.2 + px.h * 0.2));
          if (px.h < 0.3) ctx.fillText(px.h < 0.15 ? "*" : "~", x + p * 0.5, y - p * 0.16);
        }
        if (px.bottom && px.h > 0.82) {
          ctx.fillStyle = dark ? "#bfe4ff" : "#6f9ccc";
          ctx.fillText("'", x + p * 0.5, y + p * 1.35);
        }
      }

      // shine sweeping across the letters
      if (!reduced) {
        const band = ((t * 0.34) % 2.6) - 0.4;
        ctx.fillStyle = "#ffffff";
        for (const px of model.pixels) {
          const d = Math.abs((px.x + px.y * 0.45) / (model.units + 8) - band);
          if (d > 0.035 || age(px) < 0.2) continue;
          ctx.globalAlpha = (1 - d / 0.035) * 0.9;
          two("#", "#", x0 + px.x * p, y0 + px.y * p + bob(px.letter));
        }
        ctx.globalAlpha = 1;

        // sparkles
        const n = Math.floor(t * 2.4);
        const spark = model.pixels[Math.floor(hash(n, 5, 9) * model.pixels.length)];
        if (spark && age(spark) > 0.2) {
          ctx.globalAlpha = Math.sin(((t * 2.4) % 1) * Math.PI);
          ctx.fillStyle = dark ? "#ffffff" : "#c07f10";
          ctx.font = `800 ${p * 2.4}px ${font}`;
          ctx.fillText("+", x0 + spark.x * p + p * 0.5, y0 + spark.y * p + bob(spark.letter));
          ctx.font = `800 ${p}px ${font}`;
          ctx.globalAlpha = 1;
        }
      }

      // garland under the greeting
      const ly = y0 + p * (model.height + 1.2);
      const bulbs = BULBS[colors];
      for (let i = 0; garland && i * p <= width - p; i++) {
        const x = x0 + i * p + p * 0.5;
        const y = ly + Math.sin(i * 0.8) * p * 0.35;
        if (i % 3 === 1) {
          const on = reduced ? 1 : 0.45 + 0.55 * Math.max(0, Math.sin(t * 3 + i * 1.9));
          ctx.globalAlpha = on;
          ctx.fillStyle = bulbs[(i / 3) % bulbs.length | 0];
          ctx.beginPath();
          ctx.arc(x, y + p * 0.5, p * 0.36, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillText("*", x, y + p * 0.6);
          ctx.globalAlpha = 1;
        } else {
          ctx.fillStyle = dark ? "#3f9a58" : "#2f7a46";
          ctx.fillText(i % 2 ? "~" : "-", x, y);
        }
      }
      ctx.restore();
    },
  };
}
