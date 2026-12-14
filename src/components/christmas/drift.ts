/** Outline of the snow lying on a card of a given width. Used by SnowCap.tsx. */

const RADIUS = 16; // corner radius of .card

/** Small seeded random generator, so a card keeps its shape. */
function random(seed: string) {
  let a = 2166136261;
  for (let i = 0; i < seed.length; i++) a = Math.imul(a ^ seed.charCodeAt(i), 16777619);
  return (min: number, max: number) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return min + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (max - min);
  };
}

/** Splits a length into pieces of roughly the given size. */
function cuts(from: number, to: number, min: number, max: number, rnd: ReturnType<typeof random>) {
  const xs = [from];
  while (to - xs[xs.length - 1] > max) xs.push(xs[xs.length - 1] + rnd(min, max));
  // the rest is shared with the last piece, so there is no tiny one at the end
  if (xs.length > 1 && to - xs[xs.length - 1] < min) xs.pop();
  xs.push(to);
  return xs;
}

const n = (v: number) => Math.round(v * 10) / 10;

export function drift(width: number, top: number, seed: string) {
  const rnd = random(seed);
  const R = RADIUS;
  // the ends of the snow rest on the rounded corners, a little below the edge
  const endX = 2.5;
  const endY = top + 7.5;

  /* upper side, left to right: a row of soft mounds */
  const xs = cuts(R, width - R, 34, 78, rnd);
  let y = top - rnd(7, 9);
  let body = `M${endX} ${endY} C${-1} ${top + 1} ${R * 0.35} ${n(y)} ${R} ${n(y)}`;
  const glints: [number, number][] = [];
  for (let i = 1; i < xs.length; i++) {
    const x0 = xs[i - 1];
    const x1 = xs[i];
    const next = i === xs.length - 1 ? top - rnd(7, 9) : top - rnd(4, 9);
    const lift = rnd(2.5, 6.5);
    const step = x1 - x0;
    body += ` C${n(x0 + step * 0.22)} ${n(y - lift)} ${n(x1 - step * 0.28)} ${n(next - lift)} ${n(x1)} ${n(next)}`;
    if (rnd(0, 1) < 0.3) glints.push([n(x0 + step * 0.45), n((y + next) / 2 - lift * 0.2)]);
    y = next;
  }
  body += ` C${n(width - R * 0.35)} ${n(y)} ${width + 1} ${top + 1} ${n(width - endX)} ${endY}`;

  /* lower side, right to left: waves and a few rounded drips */
  body += ` Q${n(width - R * 0.45)} ${top + 1} ${n(width - R * 1.4)} ${top + 3}`;
  const back = cuts(R * 1.4, width - R * 1.4, 30, 82, rnd).reverse();
  let yb = top + 3;
  for (let i = 1; i < back.length; i++) {
    const x0 = back[i - 1];
    const x1 = back[i];
    const next = top + rnd(1.5, 4);
    if (x0 - x1 > 34 && rnd(0, 1) < 0.34) {
      // a drip: down, round at the bottom, up again
      const mid = x1 + (x0 - x1) * rnd(0.3, 0.7);
      const deep = top + rnd(7, 10);
      body += ` Q${n((x0 + mid + 7) / 2)} ${n(yb + 1)} ${n(mid + 7)} ${n(yb)}`;
      body += ` C${n(mid + 4)} ${n(yb)} ${n(mid + 5)} ${n(deep)} ${n(mid)} ${n(deep)}`;
      body += ` C${n(mid - 5)} ${n(deep)} ${n(mid - 4)} ${n(next)} ${n(mid - 7)} ${n(next)}`;
      body += ` Q${n((mid - 7 + x1) / 2)} ${n(next - 1.5)} ${n(x1)} ${n(next)}`;
    } else {
      body += ` Q${n((x0 + x1) / 2)} ${n(top + rnd(0, 6))} ${n(x1)} ${n(next)}`;
    }
    yb = next;
  }
  body += ` Q${R * 0.45} ${top + 1} ${endX} ${endY}Z`;

  /* a few icicles, away from the left side where the card's title starts */
  const icicles: string[] = [];
  const count = Math.max(1, Math.round(width / 240));
  const from = Math.min(96, width * 0.4);
  const span = (width - R * 1.5 - from) / count;
  for (let i = 0; i < count; i++) {
    const x = from + span * i + rnd(span * 0.15, span * 0.85);
    const len = rnd(8, 12);
    const y0 = top + 1;
    icicles.push(
      `M${n(x - 2.6)} ${y0} Q${n(x - 0.9)} ${n(y0 + len * 0.45)} ${n(x)} ${n(y0 + len)} Q${n(x + 0.9)} ${n(y0 + len * 0.45)} ${n(x + 2.6)} ${y0}Z`,
    );
  }

  return { body, icicles, glints };
}
