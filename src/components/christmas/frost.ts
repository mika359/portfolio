/** Ice crystals growing out of a card's corner. Used by SnowCap.tsx. */

export const FROST = 56; // the size of the drawing
const RADIUS = 16; // corner radius of .card

/** Small seeded random generator, so a card keeps its pattern. */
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

/** One path: a few fern-like needles with side branches, starting on the rounded edge. */
export function frost(seed: string) {
  const rnd = random(seed);
  let d = "";
  const line = (x: number, y: number, angle: number, length: number) => {
    const x1 = x + Math.cos(angle) * length;
    const y1 = y + Math.sin(angle) * length;
    d += `M${x.toFixed(1)} ${y.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}`;
  };
  /** A needle with pairs of shorter needles leaving it, shorter towards the tip. */
  const fern = (x: number, y: number, angle: number, length: number) => {
    line(x, y, angle, length);
    for (let s = length * 0.22; s < length * 0.9; s += rnd(4.5, 7)) {
      const bx = x + Math.cos(angle) * s;
      const by = y + Math.sin(angle) * s;
      const twig = (length - s) * rnd(0.3, 0.5);
      line(bx, by, angle - 0.85, twig);
      line(bx, by, angle + 0.85, twig);
    }
  };

  // on the arc of the corner, pointing inwards
  const corner = RADIUS * (1 - Math.SQRT1_2) + 1;
  fern(corner, corner, Math.PI / 4 + rnd(-0.12, 0.12), rnd(24, 34));
  // along the two edges
  fern(RADIUS, 1.5, rnd(0.18, 0.4), rnd(20, 34));
  fern(1.5, RADIUS, Math.PI / 2 - rnd(0.18, 0.4), rnd(20, 34));
  fern(rnd(34, 44), 1.5, rnd(0.8, 1.3), rnd(7, 12));
  fern(1.5, rnd(34, 44), Math.PI / 2 - rnd(0.8, 1.3), rnd(7, 12));
  return d;
}
